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
import { normalizePolishKey } from '@/lib/fintable/siteDossierEngine';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  extractDocSignatureStatus,
} from '@/lib/fintable/reportToolsEngine';
import { resolvePackageSignatureState } from '@/lib/fintable/signatureState';
import type { StoredDocumentLinksRecord } from '../signature-decision/route';
import {
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import type {
  DirectorEditHistoryEntry,
  DirectorLineOverride,
  DirectorStandaloneInvoiceRecord,
  IncomingDocumentRecord,
  SettlementApprovalStage,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementVirtualStamp,
  VirtualCostSplitEntry,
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

function sanitizeCustomFields(
  raw: Record<string, unknown> | undefined
): Record<string, string | number | boolean | null> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(raw)) {
    const cleanKey = k.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 48);
    if (!cleanKey) continue;
    if (v === null || v === undefined) {
      out[cleanKey] = null;
    } else if (typeof v === 'boolean') {
      out[cleanKey] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[cleanKey] = v;
    } else if (typeof v === 'string') {
      out[cleanKey] = v.trim().slice(0, 300);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeVirtualSplit(
  raw: VirtualCostSplitEntry[] | undefined
): VirtualCostSplitEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((s) => s && typeof s.siteName === 'string' && s.siteName.trim().length > 0)
    .slice(0, 20)
    .map((s) => ({
      siteName: s.siteName.trim().slice(0, 140),
      amountNet: round2(Math.max(0, Number(s.amountNet) || 0)),
      ...(s.percent !== undefined && Number.isFinite(Number(s.percent))
        ? { percent: round2(Math.max(0, Math.min(100, Number(s.percent)))) }
        : {}),
      ...(s.note?.trim() ? { note: s.note.trim().slice(0, 300) } : {}),
    }))
    .filter((s) => s.amountNet > 0);
  return cleaned.length > 0 ? cleaned : undefined;
}

function stringifyAuditVal(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function buildDirectorEditAuditEntries(
  existing: Record<string, DirectorLineOverride> | undefined,
  cleaned: Record<string, DirectorLineOverride>,
  actorUid: string | null | undefined,
  actorName: string,
  nowIso: string,
  postClose: boolean
): DirectorEditHistoryEntry[] {
  const entries: DirectorEditHistoryEntry[] = [];
  const prevMap = existing ?? {};
  for (const [lineId, nextOv] of Object.entries(cleaned)) {
    const prevOv = prevMap[lineId] ?? {};
    const fields: Array<{ key: string; oldVal: unknown; newVal: unknown }> = [
      { key: 'category', oldVal: prevOv.category, newVal: nextOv.category },
      {
        key: 'reassignedSiteName',
        oldVal: prevOv.reassignedSiteName,
        newVal: nextOv.reassignedSiteName,
      },
      { key: 'directorNote', oldVal: prevOv.directorNote, newVal: nextOv.directorNote },
      { key: 'virtualSplit', oldVal: prevOv.virtualSplit, newVal: nextOv.virtualSplit },
    ];
    for (const f of fields) {
      const oldStr = stringifyAuditVal(f.oldVal);
      const newStr = stringifyAuditVal(f.newVal);
      if (oldStr !== newStr) {
        entries.push({
          id: `hist_${Date.now().toString(36)}_${entries.length}`,
          atIso: nowIso,
          ...(actorUid ? { actorUid } : {}),
          actorName,
          lineId,
          field: f.key,
          oldValue: oldStr.slice(0, 300),
          newValue: newStr.slice(0, 300),
          postClose,
        });
      }
    }
    const prevCf = prevOv.customFields ?? {};
    const nextCf = nextOv.customFields ?? {};
    const cfKeys = new Set([...Object.keys(prevCf), ...Object.keys(nextCf)]);
    for (const ck of cfKeys) {
      const oldStr = stringifyAuditVal(prevCf[ck]);
      const newStr = stringifyAuditVal(nextCf[ck]);
      if (oldStr !== newStr) {
        entries.push({
          id: `hist_${Date.now().toString(36)}_${entries.length}`,
          atIso: nowIso,
          ...(actorUid ? { actorUid } : {}),
          actorName,
          lineId,
          field: `customFields.${ck}`,
          oldValue: oldStr.slice(0, 300),
          newValue: newStr.slice(0, 300),
          postClose,
        });
      }
    }
  }
  return entries;
}

function sanitizeDirectorEditsMap(
  existing: Record<string, DirectorLineOverride> | undefined,
  incoming: Record<string, DirectorLineOverride> | undefined,
  actorName: string,
  nowIso: string
): { cleaned: Record<string, DirectorLineOverride>; targetSites: Set<string> } {
  const cleaned: Record<string, DirectorLineOverride> = { ...(existing ?? {}) };
  const targetSites = new Set<string>();
  for (const [lineId, patch] of Object.entries(incoming ?? {})) {
    if (!patch || typeof patch !== 'object') continue;
    const customFields = sanitizeCustomFields(
      patch.customFields as Record<string, unknown> | undefined
    );
    const virtualSplit = sanitizeVirtualSplit(patch.virtualSplit);
    const reassigned = patch.reassignedSiteName?.trim().slice(0, 140);
    if (reassigned) targetSites.add(reassigned);
    if (virtualSplit) {
      for (const sp of virtualSplit) targetSites.add(sp.siteName);
    }
    cleaned[lineId] = {
      ...(patch.category?.trim() ? { category: patch.category.trim().slice(0, 120) } : {}),
      ...(reassigned ? { reassignedSiteName: reassigned } : {}),
      ...(patch.directorNote?.trim() ? { directorNote: patch.directorNote.trim().slice(0, 500) } : {}),
      ...(customFields ? { customFields } : {}),
      ...(virtualSplit ? { virtualSplit } : {}),
      updatedBy: actorName,
      updatedAtIso: nowIso,
    };
  }
  return { cleaned, targetSites };
}

function extractStandaloneInvoiceLines(doc: IncomingDocumentRecord): DirectorStandaloneInvoiceRecord['lines'] {
  const rawRows = Array.isArray(doc.tabelaPozycji) ? doc.tabelaPozycji : [];
  return rawRows.map((row, idx) => {
    const printed = row.zWydruku ?? {};
    const calc = row.wirtualneWyliczone ?? {};
    const findVal = (re: RegExp): string | number | null => {
      for (const [k, v] of Object.entries(printed)) {
        if (v !== null && v !== undefined && v !== '' && re.test(k)) return v;
      }
      for (const [k, v] of Object.entries(calc)) {
        if (v !== null && v !== undefined && v !== '' && re.test(k)) return v;
      }
      return null;
    };
    const toNum = (v: string | number | null, fallback = 0): number => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string') {
        const n = Number(v.replace(/\s+/g, '').replace(',', '.'));
        if (Number.isFinite(n)) return n;
      }
      return fallback;
    };
    const nameRaw = findVal(/nazwa|towar|us[łl]ug|produkt|opis|pozycja/i);
    const qtyRaw = findVal(/ilo[śs][ćc]|qty/i);
    const unitRaw = findVal(/j\.?m\.?|jedn/i);
    const netRaw = findVal(/warto[śs][ćc].*netto|netto/i);
    const unitPriceRaw = findVal(/cena.*netto|cena/i);
    const grossRaw = findVal(/brutto/i);
    const lpRaw = findVal(/^l\.?p\.?$/i);
    const qty = toNum(qtyRaw, 1);
    const net = round2(toNum(netRaw, 0));
    const unitPrice = unitPriceRaw !== null ? round2(toNum(unitPriceRaw, 0)) : qty > 0 ? round2(net / qty) : net;
    return {
      id: `line_${idx + 1}`,
      lp: Math.max(1, Math.trunc(toNum(lpRaw, idx + 1))),
      productName: String(nameRaw || `Pozycja ${idx + 1}`).trim(),
      quantity: qty,
      unit: String(unitRaw || 'szt').trim(),
      unitPriceNet: unitPrice,
      netValue: net,
      grossValue: grossRaw !== null ? round2(toNum(grossRaw, 0)) : null,
    };
  });
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const includeStandalone = searchParams.get('includeStandaloneInvoices') === '1';

    const snap = await adminDb.collection('settlement_reports').limit(150).get();
    const reports: SettlementReportRecord[] = snap.docs
      .map((d) => ({ ...(d.data() as SettlementReportRecord), id: d.id }))
      .sort((a, b) =>
        String(b.updatedAtIso || b.createdAtIso || '').localeCompare(
          String(a.updatedAtIso || a.createdAtIso || '')
        )
      );

    // Load fintable_documents & document_links for read-time package signature summaries
    // (does NOT alter stored settlement_reports JSON schema or settlementEngine.ts)
    const [docsSnap, linksSnap] = await Promise.all([
      adminDb.collection('fintable_documents').limit(300).get().catch(() => null),
      adminDb.collection('document_links').limit(300).get().catch(() => null),
    ]);

    const docById = new Map<string, IncomingDocumentRecord & { korektyDyrektora?: Record<string, DirectorLineOverride>; _firestoreId?: string }>();
    if (docsSnap) {
      for (const d of docsSnap.docs) {
        const data = d.data() as IncomingDocumentRecord & {
          korektyDyrektora?: Record<string, DirectorLineOverride>;
        };
        const docId = data.meta?.documentId || d.id;
        docById.set(docId, { ...data, _firestoreId: d.id });
        if (d.id !== docId) {
          docById.set(d.id, { ...data, _firestoreId: d.id });
        }
      }
    }

    const linksByInvoiceId = new Map<string, StoredDocumentLinksRecord>();
    if (linksSnap) {
      for (const lDoc of linksSnap.docs) {
        const lData = lDoc.data() as StoredDocumentLinksRecord;
        if (lData?.invoiceDocumentId) {
          linksByInvoiceId.set(lData.invoiceDocumentId, lData);
        }
        if (lDoc.id !== lData?.invoiceDocumentId) {
          linksByInvoiceId.set(lDoc.id, lData);
        }
      }
    }

    const resolveLinkedEntries = (invoiceIds: string[]) => {
      const seen = new Set<string>();
      const out: Array<{
        doc: IncomingDocumentRecord;
        linkedByName: string;
        linkedAtIso: string;
        note?: string;
        siteName?: string;
      }> = [];
      for (const invId of invoiceIds) {
        const linkRec = linksByInvoiceId.get(invId) ?? linksByInvoiceId.get(sanitizeId(invId));
        if (!linkRec?.linkedDocs) continue;
        for (const entry of linkRec.linkedDocs) {
          if (seen.has(entry.documentId)) continue;
          const found = docById.get(entry.documentId) ?? docById.get(sanitizeId(entry.documentId));
          if (!found) continue;
          seen.add(entry.documentId);
          out.push({
            doc: found,
            linkedByName: entry.linkedByName,
            linkedAtIso: entry.linkedAtIso,
            ...(entry.note ? { note: entry.note } : {}),
            siteName: extractSiteLabel(found) || 'Nieprzypisana',
          });
        }
      }
      return out;
    };

    const enrichedReports: SettlementReportRecord[] = reports.map((r) => {
      const invIds = r.meta?.invoiceIds ?? [];
      const wzIds = r.meta?.wzIdsMatched ?? [];
      const invDocs = invIds
        .map((id) => docById.get(id) ?? docById.get(sanitizeId(id)))
        .filter((d): d is IncomingDocumentRecord => Boolean(d));
      const wzDocs = wzIds
        .map((id) => docById.get(id) ?? docById.get(sanitizeId(id)))
        .filter((d): d is IncomingDocumentRecord => Boolean(d));
      const linkedDocs = resolveLinkedEntries(invIds);

      const podpisy = resolvePackageSignatureState({
        invoices: invDocs,
        wzDocs,
        linkedDocs,
      });

      const biuroStamp = [...(r.obiegAkceptacji?.pieczatki ?? [])]
        .reverse()
        .find((p) => p.rola === 'BIURO');

      return {
        ...r,
        podpisy,
        biuroPrzekazalo: biuroStamp
          ? {
              osoba: biuroStamp.osoba,
              czasIso: biuroStamp.czasIso,
              ...(biuroStamp.komentarz ? { komentarz: biuroStamp.komentarz } : {}),
            }
          : null,
      };
    });

    const standaloneInvoices: DirectorStandaloneInvoiceRecord[] = [];
    if (includeStandalone && docsSnap) {
      const settledDocIds = new Set<string>();
      for (const r of reports) {
        for (const id of r.meta?.invoiceIds ?? []) settledDocIds.add(id);
      }
      for (const d of docsSnap.docs) {
        const data = d.data() as IncomingDocumentRecord & {
          korektyDyrektora?: Record<string, DirectorLineOverride>;
        };
        const docType = data.dokument?.typ;
        if (docType !== 'FAKTURA_VAT' && docType !== 'FAKTURA_ZALICZKOWA') continue;
        const docId = data.meta?.documentId || d.id;
        if (settledDocIds.has(docId) || settledDocIds.has(d.id)) continue;
        const hasWzLinked =
          Array.isArray(data.stanRozliczenia?.powiazaneDokumenty) &&
          data.stanRozliczenia!.powiazaneDokumenty.some((n) => /wz/i.test(String(n)));
        if (hasWzLinked) continue;
        const sig = extractDocSignatureStatus(data);
        const linkedDocs = resolveLinkedEntries([docId, d.id]);
        const podpisy = resolvePackageSignatureState({
          invoices: [data],
          linkedDocs,
        });
        const issueDate =
          resolveDocumentDateKey(data.dokument?.dataWystawienia) ||
          String(data.meta?.processedAtIso || '').slice(0, 10);
        const monthKey =
          resolveDocumentMonthKey(data.dokument?.dataWystawienia) || issueDate.slice(0, 7);
        const lines = extractStandaloneInvoiceLines(data);
        standaloneInvoices.push({
          id: d.id,
          documentId: docId,
          invoiceNumber: data.dokument?.numer || d.id,
          issueDate,
          monthKey,
          siteName: extractSiteLabel(data) || 'Nieprzypisana',
          supplierName: data.dostawca?.nazwa || 'Nieznany dostawca',
          supplierNip: data.dostawca?.nip || '',
          totalNet: round2(Number(data.podsumowanie?.razemNetto ?? 0)),
          totalGross: round2(Number(data.podsumowanie?.razemBrutto ?? 0)),
          signed: sig.signed && !sig.notRequired,
          signedBy: sig.signedBy,
          docType,
          lines,
          ...(data.korektyDyrektora ? { korektyDyrektora: data.korektyDyrektora } : {}),
          ...(data.obiegPodpisow ? { obiegPodpisow: data.obiegPodpisow } : {}),
          podpisy,
        });
      }
      standaloneInvoices.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
    }

    const availableMonths = Array.from(
      new Set([
        ...reports
          .map((r) => r.meta?.monthKey || String(r.createdAtIso || '').slice(0, 7))
          .filter((m) => /^\d{4}-\d{2}$/.test(m)),
        ...standaloneInvoices.map((i) => i.monthKey).filter((m) => /^\d{4}-\d{2}$/.test(m)),
      ])
    ).sort((a, b) => b.localeCompare(a));

    return NextResponse.json(
      {
        success: true,
        reports: enrichedReports,
        ...(includeStandalone ? { standaloneInvoices } : {}),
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
        | 'SAVE_DRAFT'
        | 'APPROVE_SITE_BATCH'
        | 'SAVE_SITE_BATCH_DRAFT'
        | 'STAMP_APPROVAL'
        | 'ROUTE_TO_RECIPIENT'
        | 'SAVE_DIRECTOR_EDITS'
        | 'SAVE_DIRECTOR_EDITS_BATCH'
        | 'REOPEN_SITE_DOCUMENTS'
        | 'GENERATE_BOSS_AI_REPORT';
      reportId?: string;
      draftReport?: SettlementReportRecord;
      siteName?: string;
      monthKey?: string;
      reports?: SettlementReportRecord[];
      updatedDocuments?: Array<{
        documentId: string;
        stanRozliczenia: IncomingDocumentRecord['stanRozliczenia'];
      }>;
      updatedContextDocs?: Array<{
        documentId: string;
        protocolPolicy: 'REQUIRED' | 'WARN' | 'NONE';
      }>;
      updatedSchemas?: Array<{ id: string; [key: string]: unknown }>;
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
      directorEdits?: Record<string, DirectorLineOverride>;
      batchItems?: Array<{
        sourceType: 'FV_WZ' | 'FV_NO_WZ';
        sourceId: string;
        directorEdits: Record<string, DirectorLineOverride>;
      }>;
    };

    if (
      (body.action === 'APPROVE_SITE_BATCH' || body.action === 'SAVE_SITE_BATCH_DRAFT') &&
      Array.isArray(body.reports) &&
      body.reports.length > 0
    ) {
      const stripUndef = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(stripUndef);
        if (v && typeof v === 'object') {
          const out: Record<string, unknown> = {};
          for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
            if (val !== undefined) out[k] = stripUndef(val);
          }
          return out;
        }
        return v;
      };
      const isDraft = body.action === 'SAVE_SITE_BATCH_DRAFT';
      const nowIso = new Date().toISOString();
      const siteSlug = sanitizeId(body.siteName || body.reports[0]?.meta?.siteName || 'budowa').toLowerCase();
      const monthSlug = sanitizeId(body.monthKey || body.reports[0]?.meta?.monthKey || nowIso.slice(0, 7)).toLowerCase();
      const siteBatchId = isDraft
        ? `batch_draft_${siteSlug}_${monthSlug}`.slice(0, 120)
        : `batch_${siteSlug}_${monthSlug}_${Date.now().toString(36)}`.slice(0, 120);

      const savedIds: string[] = [];
      const chunkSize = 400;
      const writes: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown>; merge: boolean }> = [];

      for (const incoming of body.reports.slice(0, 60)) {
        const supSlug = sanitizeId(incoming.meta?.supplierNip || incoming.meta?.supplierName || 'sup').toLowerCase();
        const repId = isDraft
          ? `draft_${siteSlug}_${supSlug}_${monthSlug}`.slice(0, 120)
          : sanitizeId(incoming.id || `sr_${supSlug}_${Date.now().toString(36)}`).slice(0, 120);

        const nextReport = stripUndef({
          ...incoming,
          id: repId,
          createdAtIso: incoming.createdAtIso || nowIso,
          updatedAtIso: nowIso,
          meta: {
            ...incoming.meta,
            siteBatchId,
            monthKey: body.monthKey || incoming.meta?.monthKey || nowIso.slice(0, 7),
          },
          obiegAkceptacji: isDraft
            ? { etap: 'ROBOCZE', pieczatki: incoming.obiegAkceptacji?.pieczatki ?? [] }
            : {
                etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA',
                pieczatki: incoming.obiegAkceptacji?.pieczatki ?? [],
                ...(body.assignedToUid
                  ? {
                      routing: {
                        assignedToUid: body.assignedToUid,
                        assignedToName: body.assignedToName || 'Dyrekcja',
                        assignedToRole: body.assignedToRole || 'DYREKTOR',
                        ...(body.assignedToEmail ? { assignedToEmail: body.assignedToEmail } : {}),
                        routedByUid: auth.actor?.uid || 'biuro',
                        routedByName: body.operatorName || auth.actor?.name || 'Biuro',
                        routedAtIso: nowIso,
                        visibleToBoss: true,
                        visibleToUids: [body.assignedToUid, auth.actor?.uid || ''].filter(Boolean),
                        ...(body.note ? { note: body.note } : {}),
                        emailSent: false,
                      },
                    }
                  : incoming.obiegAkceptacji?.routing
                    ? { routing: incoming.obiegAkceptacji.routing }
                    : {}),
              },
        }) as Record<string, unknown>;

        writes.push({
          ref: adminDb.collection('settlement_reports').doc(repId),
          data: nextReport,
          merge: false,
        });
        savedIds.push(repId);
      }

      if (!isDraft) {
        const updatedDocIds = new Set<string>();
        if (Array.isArray(body.updatedDocuments)) {
          for (const u of body.updatedDocuments.slice(0, 300)) {
            if (!u?.documentId || !u.stanRozliczenia) continue;
            const safeDocId = sanitizeId(u.documentId);
            updatedDocIds.add(safeDocId);
            writes.push({
              ref: adminDb.collection('fintable_documents').doc(safeDocId),
              data: stripUndef({ stanRozliczenia: u.stanRozliczenia }) as Record<string, unknown>,
              merge: true,
            });
          }
        }
        // Fallback: when approving a previously saved draft package from the desk (without updatedDocuments),
        // derive stanRozliczenia directly from each approved report's invoiceIds & wzIdsMatched.
        if (updatedDocIds.size === 0) {
          const approverName = String(body.operatorName || auth.actor?.name || 'Biuro').trim();
          for (const incoming of body.reports.slice(0, 60)) {
            const invIds = Array.isArray(incoming.meta?.invoiceIds) ? incoming.meta.invoiceIds : [];
            const wzIds = Array.isArray(incoming.meta?.wzIdsMatched) ? incoming.meta.wzIdsMatched : [];
            const invNumbers = Array.isArray(incoming.meta?.invoiceNumbers) ? incoming.meta.invoiceNumbers : [];
            const wzNumbers = Array.isArray(incoming.meta?.wzNumbersMatched) ? incoming.meta.wzNumbersMatched : [];
            const schemaId = incoming.meta?.schemaId || incoming.schematMatematyczny?.schema?.id || '';
            const totalDiscount = incoming.bilans?.zaoszczedzonyRabatNetto ?? 0;

            for (const invId of invIds) {
              if (!invId) continue;
              const safeId = sanitizeId(invId);
              if (updatedDocIds.has(safeId)) continue;
              updatedDocIds.add(safeId);
              writes.push({
                ref: adminDb.collection('fintable_documents').doc(safeId),
                data: stripUndef({
                  stanRozliczenia: {
                    status: 'ROZLICZONA',
                    powiazaneDokumenty: wzNumbers,
                    powiazaneDokumentyIds: wzIds,
                    rozliczonoIso: nowIso,
                    rozliczylOperator: approverName,
                    ...(schemaId ? { zastosowanySchematId: schemaId } : {}),
                    ...(totalDiscount > 0 ? { sumaRabatuNetto: totalDiscount } : {}),
                  },
                }) as Record<string, unknown>,
                merge: true,
              });
            }
            for (const wzId of wzIds) {
              if (!wzId) continue;
              const safeId = sanitizeId(wzId);
              if (updatedDocIds.has(safeId)) continue;
              updatedDocIds.add(safeId);
              writes.push({
                ref: adminDb.collection('fintable_documents').doc(safeId),
                data: stripUndef({
                  stanRozliczenia: {
                    status: 'ROZLICZONA',
                    powiazaneDokumenty: invNumbers,
                    powiazaneDokumentyIds: invIds,
                    rozliczonoIso: nowIso,
                    rozliczylOperator: approverName,
                    ...(schemaId ? { zastosowanySchematId: schemaId } : {}),
                  },
                }) as Record<string, unknown>,
                merge: true,
              });
            }
          }
        }
      }

      if (Array.isArray(body.updatedContextDocs)) {
        for (const c of body.updatedContextDocs.slice(0, 60)) {
          if (!c?.documentId || !c.protocolPolicy) continue;
          writes.push({
            ref: adminDb.collection('fintable_context_documents').doc(sanitizeId(c.documentId)),
            data: { protocolPolicy: c.protocolPolicy },
            merge: true,
          });
        }
      }

      if (Array.isArray(body.updatedSchemas)) {
        for (const sc of body.updatedSchemas.slice(0, 60)) {
          if (!sc || typeof sc !== 'object' || !sc.id) continue;
          const safeSchemaId = sanitizeId(String(sc.id));
          writes.push({
            ref: adminDb.collection('settlement_schemas').doc(safeSchemaId),
            data: stripUndef({
              ...sc,
              id: safeSchemaId,
              updatedAtIso: nowIso,
            }) as Record<string, unknown>,
            merge: true,
          });
        }
      }

      for (let i = 0; i < writes.length; i += chunkSize) {
        const batch = adminDb.batch();
        for (const w of writes.slice(i, i + chunkSize)) {
          batch.set(w.ref, w.data, { merge: w.merge });
        }
        await batch.commit();
      }

      return NextResponse.json(
        { success: true, siteBatchId, reportIds: savedIds, count: savedIds.length },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'SAVE_DRAFT' && body.draftReport) {
      const incoming = body.draftReport;
      const nowIso = new Date().toISOString();
      const siteSlug = sanitizeId(incoming.meta?.siteName || 'budowa').toLowerCase();
      const supSlug = sanitizeId(incoming.meta?.supplierNip || incoming.meta?.supplierName || 'dostawca').toLowerCase();
      const monthSlug = sanitizeId(incoming.meta?.monthKey || nowIso.slice(0, 7)).toLowerCase();
      const draftId = `draft_${siteSlug}_${supSlug}_${monthSlug}`.slice(0, 120);
      const savedDraft: SettlementReportRecord = {
        ...incoming,
        id: draftId,
        createdAtIso: incoming.createdAtIso || nowIso,
        updatedAtIso: nowIso,
        obiegAkceptacji: {
          etap: 'ROBOCZE',
          pieczatki: incoming.obiegAkceptacji?.pieczatki ?? [],
        },
      };
      await adminDb.collection('settlement_reports').doc(draftId).set(savedDraft, { merge: false });
      return NextResponse.json(
        { success: true, reportId: draftId, report: savedDraft },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'SAVE_DIRECTOR_EDITS_BATCH' && Array.isArray(body.batchItems)) {
      const nowIso = new Date().toISOString();
      const actorName = String(body.operatorName || auth.actor?.name || auth.actor?.email || 'Dyrektor').trim();
      const updatedReports: SettlementReportRecord[] = [];
      const updatedStandaloneIds: Array<{ sourceId: string; korektyDyrektora: Record<string, DirectorLineOverride> }> = [];
      const sitesToRefresh = new Set<string>();

      for (const item of body.batchItems.slice(0, 60)) {
        if (!item?.sourceId || !item.directorEdits) continue;
        const safeId = sanitizeId(item.sourceId);

        if (item.sourceType === 'FV_NO_WZ') {
          const docRef = adminDb.collection('fintable_documents').doc(safeId);
          const snap = await docRef.get().catch(() => null);
          if (!snap?.exists) continue;
          const existingDoc = snap.data() as IncomingDocumentRecord & {
            korektyDyrektora?: Record<string, DirectorLineOverride>;
            historiaKorektDyrektora?: DirectorEditHistoryEntry[];
          };
          const { cleaned, targetSites } = sanitizeDirectorEditsMap(
            existingDoc.korektyDyrektora,
            item.directorEdits,
            actorName,
            nowIso
          );
          const auditDelta = buildDirectorEditAuditEntries(
            existingDoc.korektyDyrektora,
            cleaned,
            auth.actor?.uid,
            actorName,
            nowIso,
            false
          );
          const nextHistory = [
            ...(existingDoc.historiaKorektDyrektora ?? []),
            ...auditDelta,
          ].slice(-300);
          await docRef.set(
            {
              korektyDyrektora: cleaned,
              ...(auditDelta.length > 0 ? { historiaKorektDyrektora: nextHistory } : {}),
            },
            { merge: true }
          );
          const srcSite = extractSiteLabel(existingDoc);
          if (srcSite && srcSite !== 'Nieprzypisana') sitesToRefresh.add(srcSite);
          for (const ts of targetSites) sitesToRefresh.add(ts);
          updatedStandaloneIds.push({ sourceId: safeId, korektyDyrektora: cleaned });
        } else {
          const docRef = adminDb.collection('settlement_reports').doc(safeId);
          const snap = await docRef.get().catch(() => null);
          if (!snap?.exists) continue;
          const existing = snap.data() as SettlementReportRecord;
          const { cleaned, targetSites } = sanitizeDirectorEditsMap(
            existing.korektyDyrektora,
            item.directorEdits,
            actorName,
            nowIso
          );
          const isPostClose =
            existing.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA' ||
            existing.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES';
          const auditDelta = buildDirectorEditAuditEntries(
            existing.korektyDyrektora,
            cleaned,
            auth.actor?.uid,
            actorName,
            nowIso,
            isPostClose
          );
          const nextHistory = [
            ...(existing.historiaKorektDyrektora ?? []),
            ...auditDelta,
          ].slice(-300);
          const updated: SettlementReportRecord = {
            ...existing,
            id: safeId,
            updatedAtIso: nowIso,
            korektyDyrektora: cleaned,
            ...(nextHistory.length > 0 ? { historiaKorektDyrektora: nextHistory } : {}),
          };
          await docRef.set(
            {
              korektyDyrektora: cleaned,
              updatedAtIso: nowIso,
              ...(auditDelta.length > 0 ? { historiaKorektDyrektora: nextHistory } : {}),
            },
            { merge: true }
          );
          if (updated.meta?.siteName) {
            sitesToRefresh.add(updated.meta.siteName);
            await appendSiteKnowledgeBlockInFirestore(updated.meta.siteName, {
              timestampIso: nowIso,
              monthKey: updated.meta.monthKey || nowIso.slice(0, 7),
              eventType: 'SETTLEMENT_STAMPED',
              actor: `${actorName} (DYREKTOR)`,
              summaryPl: `Zapisano zbiorcze korekty Dyrektora w arkuszu rozliczenia (${Object.keys(cleaned).length} poz.).`,
              refs: { settlementReportId: safeId },
              payload: { editedLinesCount: Object.keys(cleaned).length },
            }).catch(() => {});
          }
          for (const ts of targetSites) sitesToRefresh.add(ts);
          updatedReports.push(updated);
        }
      }

      for (const siteName of Array.from(sitesToRefresh).slice(0, 12)) {
        await refreshSiteDossierInFirestore(siteName).catch(() => {});
      }

      return NextResponse.json(
        {
          success: true,
          updatedReports,
          updatedStandalone: updatedStandaloneIds,
          refreshedSites: Array.from(sitesToRefresh),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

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
      const { cleaned: cleanedEdits, targetSites } = sanitizeDirectorEditsMap(
        existing.korektyDyrektora,
        body.directorEdits,
        actorName,
        nowIso
      );

      const isPostClose =
        existing.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA' ||
        existing.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES';
      const auditDelta = buildDirectorEditAuditEntries(
        existing.korektyDyrektora,
        cleanedEdits,
        auth.actor?.uid,
        actorName,
        nowIso,
        isPostClose
      );
      const nextHistory = [
        ...(existing.historiaKorektDyrektora ?? []),
        ...auditDelta,
      ].slice(-300);

      const updated: SettlementReportRecord = {
        ...existing,
        id: safeId,
        updatedAtIso: nowIso,
        korektyDyrektora: cleanedEdits,
        ...(nextHistory.length > 0 ? { historiaKorektDyrektora: nextHistory } : {}),
      };
      await docRef.set(
        {
          korektyDyrektora: cleanedEdits,
          updatedAtIso: nowIso,
          ...(auditDelta.length > 0 ? { historiaKorektDyrektora: nextHistory } : {}),
        },
        { merge: true }
      );

      const sitesToRefresh = new Set<string>(targetSites);
      if (updated.meta?.siteName) {
        sitesToRefresh.add(updated.meta.siteName);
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
      for (const siteName of Array.from(sitesToRefresh).slice(0, 10)) {
        await refreshSiteDossierInFirestore(siteName).catch(() => {});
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

    if (body.action === 'REOPEN_SITE_DOCUMENTS') {
      const targetSiteName = String(body.siteName || '').trim();
      if (!targetSiteName) {
        return NextResponse.json(
          { success: false, error: 'Brak nazwy budowy (siteName).' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const targetNorm = normalizePolishKey(targetSiteName);
      const docsSnap = await adminDb.collection('fintable_documents').limit(450).get();
      const batch = adminDb.batch();
      const reopenedIds: string[] = [];

      for (const d of docsSnap.docs) {
        const data = d.data() as IncomingDocumentRecord;
        const docSite = String(data.polaDodatkowe?.przypisanaBudowa || '').trim();
        if (normalizePolishKey(docSite) !== targetNorm) continue;
        const curStatus = data.stanRozliczenia?.status;
        if (!curStatus || curStatus === 'OTWARTA') continue;

        reopenedIds.push(data.meta?.documentId || d.id);
        batch.set(
          d.ref,
          {
            stanRozliczenia: {
              status: 'OTWARTA',
              powiazaneDokumenty: [],
              rabatNetto: null,
              notatka: `Cofnięto rozliczenie budowy (${new Date().toISOString().slice(0, 10)})`,
            },
          },
          { merge: true }
        );
      }

      if (reopenedIds.length > 0) {
        await batch.commit();
        await refreshSiteDossierInFirestore(targetSiteName).catch(() => {});
      }

      return NextResponse.json(
        {
          success: true,
          reopenedCount: reopenedIds.length,
          documentIds: reopenedIds,
        },
        { headers: NO_STORE_HEADERS }
      );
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
