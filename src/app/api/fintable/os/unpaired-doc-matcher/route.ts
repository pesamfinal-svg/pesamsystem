// src/app/api/fintable/os/unpaired-doc-matcher/route.ts
//
// ETAP 2 (poza silnikiem rozliczeń WZ↔FV!):
// Asystent „Człowiek + AI” dla pozostałych, niesparowanych faktur.
// Przeszukuje dokumenty (INNY, PROFORMA, PARAGON, wolne WZ) na TEJ oraz na WSZYSTKICH INNYCH budowach
// (wykrywając m.in. dokumenty rezerwacji oraz możliwe pomyłki w przypisaniu budowy).
// NIGDY nie spina automatycznie — zwraca wyłącznie propozycje do decyzji człowieka.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { extractDocSignatureStatus } from '@/lib/fintable/reportToolsEngine';
import type {
  DocumentType,
  IncomingDocumentRecord,
  SettlementReportRecord,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function normText(v: string): string {
  return String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeDocItems(doc: IncomingDocumentRecord): Set<string> {
  const tokens = new Set<string>();
  for (const row of doc.tabelaPozycji ?? []) {
    for (const val of Object.values(row.zWydruku ?? {})) {
      if (typeof val !== 'string') continue;
      for (const tok of normText(val).split(' ')) {
        if (tok.length >= 3) tokens.add(tok);
      }
    }
  }
  return tokens;
}

function daysDiff(a?: string, b?: string): number | null {
  if (!a || !b) return null;
  const da = Date.parse(a);
  const db = Date.parse(b);
  if (Number.isNaN(da) || Number.isNaN(db)) return null;
  return Math.abs(Math.round((da - db) / 86_400_000));
}

export interface UnpairedMatchCandidate {
  documentId: string;
  documentNumber: string;
  docType: DocumentType;
  supplierName: string;
  supplierNip: string;
  siteName: string;
  sameSite: boolean;
  issueDate: string;
  totalNet: number | null;
  totalGross: number | null;
  signed: boolean;
  signedBy: string | null;
  score: number;
  reasonPl: string;
  aiRecommended: boolean;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      invoiceDocumentId?: string;
      searchQuery?: string;
    };
    const invoiceDocId = String(body.invoiceDocumentId || '').trim();
    const searchQuery = normText(String(body.searchQuery || '').trim());

    if (!invoiceDocId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane invoiceDocumentId.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const [docsSnap, reportsSnap] = await Promise.all([
      adminDb.collection('fintable_documents').limit(350).get(),
      adminDb.collection('settlement_reports').limit(200).get().catch(() => null),
    ]);

    const settledWzIds = new Set<string>();
    if (reportsSnap) {
      for (const rDoc of reportsSnap.docs) {
        const rep = rDoc.data() as SettlementReportRecord;
        for (const wzId of rep.meta?.wzIdsMatched ?? []) settledWzIds.add(wzId);
      }
    }

    const allDocs: Array<{ id: string; rec: IncomingDocumentRecord }> = [];
    for (const d of docsSnap.docs) {
      const rec = d.data() as IncomingDocumentRecord;
      allDocs.push({ id: rec.meta?.documentId || d.id, rec });
    }

    const targetEntry = allDocs.find(
      (e) => e.id === invoiceDocId || e.rec.meta?.documentId === invoiceDocId
    );
    if (!targetEntry) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono wskazanej faktury.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const inv = targetEntry.rec;
    const invNip = normalizeNip(inv.dostawca?.nip || '');
    const invSupplierNorm = normText(inv.dostawca?.nazwa || '');
    const invSite = extractSiteLabel(inv) || 'Nieprzypisana';
    const invSiteNorm = normText(invSite);
    const invNet =
      typeof inv.podsumowanie?.razemNetto === 'number' ? inv.podsumowanie.razemNetto : null;
    const invGross =
      typeof inv.podsumowanie?.razemBrutto === 'number' ? inv.podsumowanie.razemBrutto : null;
    const invDate = inv.dokument?.dataWystawienia || '';
    const invTokens = tokenizeDocItems(inv);

    const allowedTypes = new Set<DocumentType>(['INNY', 'PROFORMA', 'PARAGON', 'WZ', 'RACHUNEK']);

    const preScored: UnpairedMatchCandidate[] = [];
    for (const { id, rec } of allDocs) {
      if (id === targetEntry.id) continue;
      const docType = (rec.dokument?.typ || 'INNY') as DocumentType;
      if (!allowedTypes.has(docType)) continue;
      if (docType === 'WZ' && (settledWzIds.has(id) || rec.stanRozliczenia?.status === 'ROZLICZONA')) {
        continue;
      }

      const candSite = extractSiteLabel(rec) || 'Nieprzypisana';
      const candNum = rec.dokument?.numer || id;
      const candSupplier = rec.dostawca?.nazwa || 'Nieznany dostawca';
      const candNip = normalizeNip(rec.dostawca?.nip || '');
      const candNet =
        typeof rec.podsumowanie?.razemNetto === 'number' ? rec.podsumowanie.razemNetto : null;
      const candGross =
        typeof rec.podsumowanie?.razemBrutto === 'number' ? rec.podsumowanie.razemBrutto : null;
      const candDate = rec.dokument?.dataWystawienia || '';

      if (searchQuery) {
        const hay = normText(`${candNum} ${candSupplier} ${candSite} ${docType}`);
        if (!hay.includes(searchQuery)) continue;
      }

      let score = 0;
      const reasons: string[] = [];

      if (invNip && candNip && invNip === candNip) {
        score += 40;
        reasons.push('ten sam NIP dostawcy');
      } else if (invSupplierNorm && normText(candSupplier).includes(invSupplierNorm.slice(0, 8))) {
        score += 24;
        reasons.push('zbliżona nazwa dostawcy');
      }

      const sameSite = Boolean(invSiteNorm && normText(candSite) === invSiteNorm);
      if (sameSite) {
        score += 18;
      }

      if (invGross !== null && candGross !== null && invGross > 0) {
        const diff = Math.abs(invGross - candGross);
        if (diff <= 0.1) {
          score += 36;
          reasons.push('identyczna kwota brutto');
        } else if (diff / invGross <= 0.05) {
          score += 20;
          reasons.push('zbliżona kwota brutto (±5%)');
        }
      } else if (invNet !== null && candNet !== null && invNet > 0) {
        const diff = Math.abs(invNet - candNet);
        if (diff <= 0.1) {
          score += 32;
          reasons.push('identyczna kwota netto');
        } else if (diff / invNet <= 0.05) {
          score += 16;
          reasons.push('zbliżona kwota netto (±5%)');
        }
      }

      const dDiff = daysDiff(invDate, candDate);
      if (dDiff !== null && dDiff <= 14) {
        score += 12;
        reasons.push(`data w odstępie ${dDiff} dni`);
      } else if (dDiff !== null && dDiff <= 45) {
        score += 5;
      }

      // Item overlap
      const candTokens = tokenizeDocItems(rec);
      let overlap = 0;
      for (const t of invTokens) if (candTokens.has(t)) overlap += 1;
      if (overlap >= 2) {
        score += Math.min(24, overlap * 6);
        reasons.push(`zbieżne słowa w pozycjach (${overlap})`);
      }

      // Slight boost for reservation / INNY / PROFORMA documents
      if (docType === 'INNY' || docType === 'PROFORMA') {
        score += 6;
      }

      if (!searchQuery && score < 18) continue;

      if (!sameSite && score >= 25) {
        reasons.push(`uwaga: inna budowa (${candSite}) — możliwa pomyłka przypisania`);
      }

      const sig = extractDocSignatureStatus(rec);
      preScored.push({
        documentId: id,
        documentNumber: candNum,
        docType,
        supplierName: candSupplier,
        supplierNip: candNip || rec.dostawca?.nip || '',
        siteName: candSite,
        sameSite,
        issueDate: candDate,
        totalNet: candNet,
        totalGross: candGross,
        signed: sig.signed && !sig.notRequired,
        signedBy: sig.signedBy,
        score,
        reasonPl: reasons.length > 0 ? reasons.join(', ') : `Dokument ${docType} (${candSite})`,
        aiRecommended: false,
      });
    }

    preScored.sort((a, b) => b.score - a.score);
    const shortlist = preScored.slice(0, searchQuery ? 25 : 15);
    let usedAi = false;

    if (!searchQuery && shortlist.length > 0) {
      try {
        const ai = createGeminiClient();
        const prompt = `Jesteś asystentem księgowości (Etap 2 po silniku WZ↔FV).
Szukasz dokumentu wspierającego (np. dokumentu rezerwacji typu INNY, proformy, paragonu lub zagubionej WZ) dla niesparowanej faktury — także na INNYCH budowach, bo mogło dojść do pomyłki przy przypisaniu budowy.

FAKTURA:
${JSON.stringify({
  numer: inv.dokument?.numer,
  dostawca: inv.dostawca?.nazwa,
  nip: invNip,
  budowa: invSite,
  data: invDate,
  netto: invNet,
  brutto: invGross,
  pozycje: (inv.tabelaPozycji ?? []).slice(0, 8).map((r) => r.zWydruku),
})}

KANDYDACI (z tej i innych budów):
${JSON.stringify(
  shortlist.map((c) => ({
    documentId: c.documentId,
    numer: c.documentNumber,
    typ: c.docType,
    dostawca: c.supplierName,
    budowa: c.siteName,
    taSamaBudowa: c.sameSite,
    data: c.issueDate,
    netto: c.totalNet,
    brutto: c.totalGross,
    podpisany: c.signed,
    score: c.score,
  }))
)}

Wybierz max 5 najbardziej prawdopodobnych dopasowań (puste jeśli żaden nie pasuje) i napisz po 1 krótkim zdaniu po polsku dlaczego pasuje. Jeśli taSamaBudowa=false, zaznacz możliwą pomyłkę w budowie.
Zwróć wyłącznie JSON:
{ "matches": [ { "documentId": "...", "reasonPl": "..." } ] }`;

        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash-lite',
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: { responseMimeType: 'application/json', temperature: 0.1 },
        });
        const parsed = extractJsonObject(resp.text || '');
        const matches = Array.isArray(parsed?.matches) ? parsed.matches : [];
        if (matches.length > 0) {
          usedAi = true;
          const byId = new Map(shortlist.map((c) => [c.documentId, c]));
          const order: UnpairedMatchCandidate[] = [];
          const seen = new Set<string>();
          for (const m of matches) {
            const obj = m as { documentId?: string; reasonPl?: string };
            const id = String(obj?.documentId || '');
            const cand = byId.get(id);
            if (!cand || seen.has(id)) continue;
            seen.add(id);
            order.push({
              ...cand,
              aiRecommended: true,
              reasonPl: String(obj.reasonPl || cand.reasonPl).slice(0, 260),
            });
          }
          for (const c of shortlist) {
            if (!seen.has(c.documentId)) order.push(c);
          }
          return NextResponse.json(
            {
              success: true,
              invoiceSite: invSite,
              usedAi: true,
              candidates: order.slice(0, 12),
            },
            { headers: NO_STORE_HEADERS }
          );
        }
      } catch {
        // Fallback to deterministic pre-scoring silently
      }
    }

    return NextResponse.json(
      {
        success: true,
        invoiceSite: invSite,
        usedAi,
        candidates: shortlist,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/unpaired-doc-matcher POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się wyszukać pasujących dokumentów.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
