// src/app/api/fintable/os/settlement-reports/route.ts
//
// API dla Pulpitu „Akceptacja Rozliczeń” (Biuro → Dyrektor → Prezes)
// oraz generatora „AI Raport dla Szefa” na bazie zapisanych JSON-ów `settlement_reports`.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import type {
  SettlementApprovalStage,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementVirtualStamp,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const snap = await adminDb.collection('settlement_reports').limit(150).get();
    const reports: SettlementReportRecord[] = snap.docs
      .map((d) => ({ ...(d.data() as SettlementReportRecord), id: d.id }))
      .sort((a, b) =>
        String(b.updatedAtIso || b.createdAtIso || '').localeCompare(
          String(a.updatedAtIso || a.createdAtIso || '')
        )
      );

    const availableMonths = Array.from(
      new Set(
        reports
          .map((r) => r.meta?.monthKey || String(r.createdAtIso || '').slice(0, 7))
          .filter((m) => /^\d{4}-\d{2}$/.test(m))
      )
    ).sort((a, b) => b.localeCompare(a));

    return NextResponse.json(
      {
        success: true,
        reports,
        currentUserUid: auth.actor.uid || '',
        availableMonths,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/settlement-reports GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać raportów rozliczeń.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?:
        | 'STAMP_APPROVAL'
        | 'ROUTE_TO_RECIPIENT'
        | 'SAVE_DIRECTOR_EDITS'
        | 'GENERATE_BOSS_AI_REPORT';
      reportId?: string;
      stampRole?: 'BIURO' | 'DYREKTOR' | 'PREZES';
      operatorName?: string;
      decision?: 'ZAAKCEPTOWANO' | 'UWAGI';
      comment?: string;
      reportIds?: string[];
      assignedToUid?: string;
      assignedToName?: string;
      assignedToRole?: string;
      assignedToEmail?: string;
      note?: string;
      sendEmail?: boolean;
      directorEdits?: Record<
        string,
        {
          category?: string;
          reassignedSiteName?: string;
          directorNote?: string;
          updatedBy?: string;
          updatedAtIso?: string;
        }
      >;
    };

    if (body.action === 'SAVE_DIRECTOR_EDITS' && body.reportId) {
      const safeId = sanitizeId(body.reportId);
      const docRef = adminDb.collection('settlement_reports').doc(safeId);
      const snap = await docRef.get();
      if (!snap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono wskazanego raportu rozliczenia.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const existing = snap.data() as SettlementReportRecord;
      const nowIso = new Date().toISOString();
      const actorName = String(body.operatorName || auth.actor?.name || auth.actor?.email || 'Dyrektor').trim();
      const incomingEdits = body.directorEdits ?? {};
      const cleanedEdits: Record<
        string,
        {
          category?: string;
          reassignedSiteName?: string;
          directorNote?: string;
          updatedBy?: string;
          updatedAtIso?: string;
        }
      > = { ...(existing.korektyDyrektora ?? {}) };

      for (const [lineId, patch] of Object.entries(incomingEdits)) {
        if (!patch || typeof patch !== 'object') continue;
        cleanedEdits[lineId] = {
          ...(patch.category?.trim() ? { category: patch.category.trim().slice(0, 120) } : {}),
          ...(patch.reassignedSiteName?.trim()
            ? { reassignedSiteName: patch.reassignedSiteName.trim().slice(0, 140) }
            : {}),
          ...(patch.directorNote?.trim()
            ? { directorNote: patch.directorNote.trim().slice(0, 500) }
            : {}),
          updatedBy: actorName,
          updatedAtIso: nowIso,
        };
      }

      const updated: SettlementReportRecord = {
        ...existing,
        id: safeId,
        updatedAtIso: nowIso,
        korektyDyrektora: cleanedEdits,
      };
      await docRef.set({ korektyDyrektora: cleanedEdits, updatedAtIso: nowIso }, { merge: true });

      if (updated.meta?.siteName) {
        await appendSiteKnowledgeBlockInFirestore(updated.meta.siteName, {
          timestampIso: nowIso,
          monthKey: updated.meta.monthKey || nowIso.slice(0, 7),
          eventType: 'SETTLEMENT_STAMPED',
          actor: `${actorName} (DYREKTOR)`,
          summaryPl: `Zapisano korekty Dyrektora w arkuszu rozliczenia (${Object.keys(cleanedEdits).length} poz. z kategoriami/budowami/notatkami).`,
          refs: { settlementReportId: safeId },
          payload: { editedLinesCount: Object.keys(cleanedEdits).length },
        }).catch(() => {});
      }

      return NextResponse.json({ success: true, report: updated }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'ROUTE_TO_RECIPIENT') {
      const targetIds = Array.isArray(body.reportIds) && body.reportIds.length > 0
        ? body.reportIds
        : body.reportId
          ? [body.reportId]
          : [];
      const assignedToUid = String(body.assignedToUid || '').trim();
      const assignedToName = String(body.assignedToName || '').trim();
      const assignedToRole = String(body.assignedToRole || '').trim();
      const assignedToEmail = String(body.assignedToEmail || '').trim();
      const note = String(body.note || '').trim().slice(0, 600);

      if (targetIds.length === 0 || !assignedToUid || !assignedToName) {
        return NextResponse.json(
          { success: false, error: 'Wymagane: co najmniej jedno rozliczenie oraz odbiorca.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const nowIso = new Date().toISOString();
      const routedByUid = auth.actor.uid || 'unknown';
      const routedByName = String(body.operatorName || auth.actor.name || auth.actor.email || 'Biuro').trim();

      let emailSent = false;
      const updatedReports: SettlementReportRecord[] = [];

      for (const rawId of targetIds.slice(0, 25)) {
        const safeId = sanitizeId(rawId);
        const docRef = adminDb.collection('settlement_reports').doc(safeId);
        const snap = await docRef.get();
        if (!snap.exists) continue;
        const existing = snap.data() as SettlementReportRecord;
        const prevVisible = Array.isArray(existing.obiegAkceptacji?.routing?.visibleToUids)
          ? existing.obiegAkceptacji.routing!.visibleToUids
          : [];
        const routing: SettlementRoutingInfo = {
          assignedToUid,
          assignedToName,
          assignedToRole: assignedToRole || 'DYREKTOR',
          ...(assignedToEmail ? { assignedToEmail } : {}),
          routedByUid,
          routedByName,
          routedAtIso: nowIso,
          visibleToBoss: true,
          visibleToUids: Array.from(new Set([...prevVisible, assignedToUid, routedByUid])),
          ...(note ? { note } : {}),
          emailSent: false,
        };
        const updated: SettlementReportRecord = {
          ...existing,
          id: safeId,
          updatedAtIso: nowIso,
          obiegAkceptacji: {
            etap: existing.obiegAkceptacji?.etap || 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA',
            pieczatki: existing.obiegAkceptacji?.pieczatki || [],
            routing,
          },
        };
        await docRef.set(updated, { merge: true });
        if (updated.meta?.siteName) {
          await appendSiteKnowledgeBlockInFirestore(updated.meta.siteName, {
            timestampIso: nowIso,
            monthKey: updated.meta.monthKey || nowIso.slice(0, 7),
            eventType: 'SETTLEMENT_ROUTED',
            actor: routedByName,
            summaryPl: `Przekazano rozliczenie (${updated.meta.supplierName}) do: ${assignedToName} (${assignedToRole || 'DYREKTOR'}).`,
            refs: { settlementReportId: safeId },
            payload: {
              assignedToUid,
              assignedToName,
              assignedToRole: assignedToRole || 'DYREKTOR',
              ...(note ? { note } : {}),
            },
          }).catch(() => {});
        }
        updatedReports.push(updated);
      }

      if (body.sendEmail && assignedToEmail && updatedReports.length > 0) {
        const emailUser = process.env.EMAIL_USER;
        const emailPass = process.env.EMAIL_PASS;
        if (emailUser && emailPass) {
          try {
            const transporter = nodemailer.createTransport({
              service: 'gmail',
              auth: { user: emailUser, pass: emailPass },
            });
            const origin = new URL(req.url).origin;
            const first = updatedReports[0];
            const link = `${origin}/dashboard/biuro?tab=approvals&reportId=${encodeURIComponent(first.id)}`;
            const listHtml = updatedReports
              .map(
                (r) =>
                  `<li><b>${r.meta.siteName}</b> — ${r.meta.supplierName} (${Number(r.bilans?.sumaFakturNetto ?? 0).toFixed(2)} zł netto)</li>`
              )
              .join('');
            await transporter.sendMail({
              from: `"Rozliczenia PESAM" <${emailUser}>`,
              to: assignedToEmail,
              subject: `Nowe rozliczenie do akceptacji (${updatedReports.length}) — ${first.meta.siteName}`,
              html: `
                <div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a">
                  <h2 style="margin:0 0 8px">Nowe rozliczenie przekazane do akceptacji</h2>
                  <p style="font-size:13px;color:#475569">
                    <b>${routedByName}</b> przekazał(a) Ci rozliczenie do przeglądu i podpisu (widoczne również dla Szefa/Prezesa):
                  </p>
                  <ul style="font-size:13px;line-height:1.6">${listHtml}</ul>
                  ${note ? `<p style="font-size:13px;background:#f8fafc;border-left:3px solid #10b981;padding:8px 12px"><i>„${note}”</i></p>` : ''}
                  <p style="margin-top:16px">
                    <a href="${link}" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:13px">
                      Otwórz rozliczenie i AI Raport →
                    </a>
                  </p>
                </div>`,
            });
            emailSent = true;
            for (const rep of updatedReports) {
              if (rep.obiegAkceptacji?.routing) {
                rep.obiegAkceptacji.routing.emailSent = true;
                await adminDb
                  .collection('settlement_reports')
                  .doc(rep.id)
                  .set(
                    { obiegAkceptacji: { routing: { emailSent: true } } },
                    { merge: true }
                  )
                  .catch(() => {});
              }
            }
          } catch (mailErr) {
            console.warn('[settlement-reports ROUTE_TO_RECIPIENT] Email failed (fail-soft):', mailErr);
          }
        } else {
          console.warn('[settlement-reports ROUTE_TO_RECIPIENT] Brak EMAIL_USER/EMAIL_PASS — pomijam wysyłkę e-mail.');
        }
      }

      return NextResponse.json(
        { success: true, reports: updatedReports, emailSent },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'STAMP_APPROVAL' && body.reportId) {
      const safeId = sanitizeId(body.reportId);
      const docRef = adminDb.collection('settlement_reports').doc(safeId);
      const snap = await docRef.get();
      if (!snap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono wskazanego raportu rozliczenia.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const existing = snap.data() as SettlementReportRecord;
      const nowIso = new Date().toISOString();
      const role =
        body.stampRole === 'PREZES'
          ? 'PREZES'
          : body.stampRole === 'DYREKTOR'
            ? 'DYREKTOR'
            : 'BIURO';
      const decision: 'ZAAKCEPTOWANO' | 'UWAGI' =
        body.decision === 'UWAGI' ? 'UWAGI' : 'ZAAKCEPTOWANO';

      const newStamp: SettlementVirtualStamp = {
        rola: role,
        osoba: String(body.operatorName || auth.actor?.email || role).trim(),
        czasIso: nowIso,
        decyzja: decision,
        ...(body.comment?.trim() ? { komentarz: body.comment.trim().slice(0, 600) } : {}),
      };

      const prevStamps = Array.isArray(existing.obiegAkceptacji?.pieczatki)
        ? existing.obiegAkceptacji.pieczatki
        : [];
      const nextStamps = [...prevStamps, newStamp];

      let nextStage: SettlementApprovalStage = existing.obiegAkceptacji?.etap || 'DO_AKCEPTACJI_BIURA';
      if (decision === 'UWAGI') {
        nextStage = 'DO_AKCEPTACJI_BIURA';
      } else if (role === 'BIURO') {
        nextStage = 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA';
      } else if (role === 'DYREKTOR') {
        nextStage = 'PODPISANE_DYREKTOR_DO_PREZESA';
      } else if (role === 'PREZES') {
        nextStage = 'ZATWIERDZONE_PREZES';
      }

      const updated: SettlementReportRecord = {
        ...existing,
        id: safeId,
        updatedAtIso: nowIso,
        obiegAkceptacji: {
          etap: nextStage,
          pieczatki: nextStamps,
          ...(existing.obiegAkceptacji?.routing
            ? { routing: existing.obiegAkceptacji.routing }
            : {}),
        },
      };

      await docRef.set(updated, { merge: true });
      if (updated.meta?.siteName) {
        await appendSiteKnowledgeBlockInFirestore(updated.meta.siteName, {
          timestampIso: nowIso,
          monthKey: updated.meta.monthKey || nowIso.slice(0, 7),
          eventType: 'SETTLEMENT_STAMPED',
          actor: `${newStamp.osoba} (${newStamp.rola})`,
          summaryPl: `Pieczątka ${newStamp.rola}: ${newStamp.decyzja}${newStamp.komentarz ? ` — „${newStamp.komentarz}”` : ''}.`,
          refs: { settlementReportId: safeId },
          payload: {
            rola: newStamp.rola,
            decyzja: newStamp.decyzja,
            etap: nextStage,
            ...(newStamp.komentarz ? { komentarz: newStamp.komentarz } : {}),
          },
        }).catch(() => {});
        await refreshSiteDossierInFirestore(updated.meta.siteName).catch(() => {});
      }
      return NextResponse.json({ success: true, report: updated }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'GENERATE_BOSS_AI_REPORT') {
      const snap = await adminDb.collection('settlement_reports').limit(100).get();
      let reports: SettlementReportRecord[] = snap.docs
        .map((d) => ({ ...(d.data() as SettlementReportRecord), id: d.id }))
        .sort((a, b) =>
          String(b.updatedAtIso || b.createdAtIso || '').localeCompare(
            String(a.updatedAtIso || a.createdAtIso || '')
          )
        );

      if (Array.isArray(body.reportIds) && body.reportIds.length > 0) {
        const allow = new Set(body.reportIds);
        reports = reports.filter((r) => allow.has(r.id));
      }

      const totalInvoiceNet = round2(
        reports.reduce((acc, r) => acc + Number(r.bilans?.sumaFakturNetto ?? 0), 0)
      );
      const totalWzMatchedNet = round2(
        reports.reduce((acc, r) => acc + Number(r.bilans?.sumaSparowanychWzNetto ?? 0), 0)
      );
      const totalDiscountSavedNet = round2(
        reports.reduce((acc, r) => acc + Number(r.bilans?.zaoszczedzonyRabatNetto ?? 0), 0)
      );
      const totalAlerts = reports.reduce(
        (acc, r) => acc + Number(r.kategoryzacja?.liczbaProblemow ?? 0),
        0
      );

      const compactInput = reports.slice(0, 25).map((r) => ({
        id: r.id,
        budowa: r.meta.siteName,
        dostawca: r.meta.supplierName,
        etap: r.obiegAkceptacji?.etap,
        pieczatki: (r.obiegAkceptacji?.pieczatki || []).map((p) => `${p.rola}: ${p.osoba} (${p.decyzja})`),
        faktury: r.meta.invoiceNumbers,
        wzSparowane: r.meta.wzNumbersMatched,
        wzNiepolaczone: r.meta.wzNumbersUnmatched,
        bilans: r.bilans,
        problemy: r.kategoryzacja.liczbaProblemow,
        ocenaAi: r.ocenaAi?.podsumowaniePl,
      }));

      let aiNarrative = {
        tytul: `AI Raport Zarządczy Rozliczeń (${reports.length} rozliczeń)`,
        podsumowanieZarzad:
          reports.length === 0
            ? 'Brak zapisanych rozliczeń do podsumowania.'
            : `Zestawienie obejmuje ${reports.length} rozliczeń na łączną kwotę ${totalInvoiceNet.toFixed(2)} zł netto (zaoszczędzony rabat względem WZ: ${totalDiscountSavedNet.toFixed(2)} zł netto).`,
        kluczoweWnioski: reports.slice(0, 4).map(
          (r) =>
            `${r.meta.siteName} / ${r.meta.supplierName}: FV ${r.bilans.sumaFakturNetto.toFixed(2)} zł netto (rabat ${r.bilans.zaoszczedzonyRabatNetto.toFixed(2)} zł, etap: ${r.obiegAkceptacji.etap}).`
        ),
        ryzykaIAlerty:
          totalAlerts > 0
            ? [`Wykryto łącznie ${totalAlerts} alertów (brakujące WZ lub rozbieżności cenowe) wymagających uwagi przed wypłatą.`]
            : ['Brak krytycznych alertów cenowych ani brakujących dokumentów WZ w wybranych rozliczeniach.'],
        rekomendacjaDecyzyjna:
          totalAlerts > 0
            ? 'Zatwierdź czyste rozliczenia, a pozycje z alertami cofnij do Biura z uwagą.'
            : 'Wszystkie wybrane rozliczenia są spójne — rekomendowane zatwierdzenie i przekazanie do płatności.',
      };
      let modelUsed = 'deterministic-fallback';

      if (reports.length > 0) {
        const ai = createGeminiClient();
        const prompt = `Jesteś Asystentem Zarządu (AI Raport dla Szefa / Prezesa) w firmie budowlanej PESAM (system QDŁATY OS).
Przygotuj zwięzły, konkretny, biznesowy raport po polsku na podstawie poniższych zaakceptowanych/oczekujących rozliczeń budów (WZ ↔ Faktura).

DANE ZBIORCZE:
- Liczba rozliczeń: ${reports.length}
- Łączna suma faktur netto: ${totalInvoiceNet} PLN
- Łączna suma sparowanych WZ netto: ${totalWzMatchedNet} PLN
- Łączny zaoszczędzony rabat (WZ - FV): ${totalDiscountSavedNet} PLN
- Łączna liczba alertów: ${totalAlerts}

SZCZEGÓŁY ROZLICZEŃ (JSON):
${JSON.stringify(compactInput)}

Zwróć wyłącznie poprawny obiekt JSON:
{
  "tytul": "Krótki tytuł raportu dla Zarządu",
  "podsumowanieZarzad": "2-3 zdania konkretnego podsumowania finansowego dla Dyrektora i Prezesa",
  "kluczoweWnioski": ["Wniosek 1", "Wniosek 2", "Wniosek 3"],
  "ryzykaIAlerty": ["Ryzyko lub informacja że brak ryzyk"],
  "rekomendacjaDecyzyjna": "1 konkretne zdanie co powinien zrobić Dyrektor / Prezes"
}`;

        for (const model of ['gemini-4-hydrogen', 'gemini-3.5-flash', 'gemini-3.1-pro-preview']) {
          try {
            const res = await ai.models.generateContent({
              model,
              contents: prompt,
              config: { temperature: 0.2, responseMimeType: 'application/json' },
            });
            const raw = (res.text || '').trim();
            const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
            const parsed = JSON.parse(cleaned) as typeof aiNarrative;
            if (parsed?.podsumowanieZarzad) {
              aiNarrative = {
                tytul: String(parsed.tytul || aiNarrative.tytul),
                podsumowanieZarzad: String(parsed.podsumowanieZarzad),
                kluczoweWnioski: Array.isArray(parsed.kluczoweWnioski)
                  ? parsed.kluczoweWnioski.map(String).slice(0, 6)
                  : aiNarrative.kluczoweWnioski,
                ryzykaIAlerty: Array.isArray(parsed.ryzykaIAlerty)
                  ? parsed.ryzykaIAlerty.map(String).slice(0, 6)
                  : aiNarrative.ryzykaIAlerty,
                rekomendacjaDecyzyjna: String(
                  parsed.rekomendacjaDecyzyjna || aiNarrative.rekomendacjaDecyzyjna
                ),
              };
              modelUsed = model;
              break;
            }
          } catch {
            // try next model
          }
        }
      }

      return NextResponse.json(
        {
          success: true,
          generatedAtIso: new Date().toISOString(),
          modelUsed,
          totals: {
            reportCount: reports.length,
            totalInvoiceNet,
            totalWzMatchedNet,
            totalDiscountSavedNet,
            totalAlerts,
          },
          narrative: aiNarrative,
          reportsIncluded: compactInput,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Nieznana akcja w settlement-reports.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/settlement-reports POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd przetwarzania raportu rozliczeń.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
