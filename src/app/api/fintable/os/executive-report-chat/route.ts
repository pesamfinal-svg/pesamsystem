// src/app/api/fintable/os/executive-report-chat/route.ts
//
// Kontekstowy Chatbot dla wygenerowanego Raportu AI (`executive_ai_reports`).
// - GET  ?reportId=... : pobiera powiązane rozliczenia, dokumenty FV/WZ i umowy/protokoły
//                        do otwarcia istniejących przeglądarek (`ReportSettlementDeskTab`, `DocumentQuickPreviewPane`).
// - POST               : odpowiada na pytanie Dyrektora / Szefa na bazie WSZYSTKICH realnych danych
//                        raportu, Księgi Budowy (`site_dossiers`), umów i audytów; zwraca też
//                        klikalne akcje UI (`OPEN_PAIRING`, `OPEN_DOCUMENT`, `OPEN_CONTRACT`),
//                        interaktywną listę dokumentów oraz opcjonalny `suggestedBlock` do dopięcia do raportu.
//                        Zapisuje historię rozmowy w `executive_ai_reports/{reportId}.chatHistory`.
// - PATCH              : dopisuje lub usuwa blok z `executive_ai_reports/{reportId}.blocks`,
//                        dzięki czemu zmiany trafiają bezpośrednio do JSON-a raportu, druku A4 i PDF.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { deduplicateIncomingDocuments } from '@/lib/fintable/documentDeduplication';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { extractDocSignatureStatus } from '@/lib/fintable/reportToolsEngine';
import { getSiteDossierFromFirestore } from '@/lib/fintable/server/siteDossierServer';
import { normalizePolishKey } from '@/lib/fintable/siteDossierEngine';
import type {
  ExecutiveReportBlock,
  ExecutiveReportChatAction,
  ExecutiveReportChatDocumentItem,
  ExecutiveReportChatMessage,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const HISTORY_COLLECTION = 'executive_ai_reports';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

const VALID_BLOCK_TYPES = new Set([
  'KPI_GRID',
  'NARRATIVE',
  'BAR_CHART',
  'PIE_CHART',
  'DATA_TABLE',
  'CHECKLIST_AUDIT',
  'CALLOUT_ALERT',
]);

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeSuggestedBlock(raw: unknown): ExecutiveReportBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const type = String(b.type || '');
  if (!VALID_BLOCK_TYPES.has(type)) return null;
  const id = String(b.id || `chat_${Date.now().toString(36)}`);

  if (type === 'KPI_GRID') {
    if (!Array.isArray(b.items) || b.items.length === 0) return null;
    const items = b.items
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
      .map((it) => ({
        label: String(it.label || 'Wskaźnik'),
        value: String(it.value ?? '—'),
        ...(it.sublabel ? { sublabel: String(it.sublabel) } : {}),
        ...(it.tone
          ? {
              tone: (['indigo', 'emerald', 'amber', 'rose', 'neutral'].includes(String(it.tone))
                ? String(it.tone)
                : 'neutral') as 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose',
            }
          : {}),
      }));
    if (items.length === 0) return null;
    return { id, type: 'KPI_GRID', ...(b.title ? { title: String(b.title) } : {}), items };
  }

  if (type === 'NARRATIVE') {
    const title = String(b.title || 'Komentarz z analizy').trim();
    const summary = String(b.summary || '').trim();
    if (!summary) return null;
    return {
      id,
      type: 'NARRATIVE',
      title,
      summary,
      ...(Array.isArray(b.bullets) ? { bullets: b.bullets.map((x) => String(x)).filter(Boolean) } : {}),
      ...(b.recommendation ? { recommendation: String(b.recommendation) } : {}),
    };
  }

  if (type === 'CALLOUT_ALERT') {
    const title = String(b.title || 'Uwaga').trim();
    const message = String(b.message || '').trim();
    if (!message) return null;
    const sev = String(b.severity || 'INFO');
    const severity = (
      ['INFO', 'SUCCESS', 'WARNING', 'CRITICAL'].includes(sev) ? sev : 'INFO'
    ) as 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
    return {
      id,
      type: 'CALLOUT_ALERT',
      title,
      severity,
      message,
      ...(Array.isArray(b.evidenceDocs)
        ? { evidenceDocs: b.evidenceDocs.map((x) => String(x)).filter(Boolean) }
        : {}),
    };
  }

  if (type === 'CHECKLIST_AUDIT') {
    if (!Array.isArray(b.items) || b.items.length === 0) return null;
    const items = b.items
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
      .map((it) => {
        const st = String(it.status || 'INFO');
        const status = (
          ['PASS', 'WARN', 'FAIL', 'INFO'].includes(st) ? st : 'INFO'
        ) as 'PASS' | 'WARN' | 'FAIL' | 'INFO';
        return {
          label: String(it.label || 'Pozycja kontrolna'),
          status,
          detail: String(it.detail || ''),
          ...(Array.isArray(it.evidenceDocs)
            ? { evidenceDocs: it.evidenceDocs.map((x) => String(x)).filter(Boolean) }
            : {}),
        };
      });
    if (items.length === 0) return null;
    return { id, type: 'CHECKLIST_AUDIT', title: String(b.title || 'Kontrola'), items };
  }

  if (type === 'DATA_TABLE') {
    if (!Array.isArray(b.columns) || b.columns.length === 0 || !Array.isArray(b.rows)) return null;
    const columns = b.columns
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && c.key))
      .map((c) => ({
        key: String(c.key),
        label: String(c.label || c.key),
        ...(c.align === 'left' || c.align === 'right' || c.align === 'center'
          ? { align: c.align as 'left' | 'right' | 'center' }
          : {}),
      }));
    if (columns.length === 0) return null;
    const rows = b.rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => {
        const cleanRow: Record<string, string | number | null> = {};
        for (const col of columns) {
          const val = r[col.key];
          cleanRow[col.key] =
            typeof val === 'number' || typeof val === 'string' || val === null
              ? val
              : val === undefined
                ? null
                : String(val);
        }
        return cleanRow;
      });
    return {
      id,
      type: 'DATA_TABLE',
      title: String(b.title || 'Zestawienie'),
      ...(b.subtitle ? { subtitle: String(b.subtitle) } : {}),
      columns,
      rows,
    };
  }

  if (type === 'BAR_CHART' || type === 'PIE_CHART') {
    if (!Array.isArray(b.data) || b.data.length === 0) return null;
    const data = b.data
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
      .map((d) => ({
        label: String(d.label || '—'),
        value: Number(d.value ?? 0),
        ...(d.secondaryValue !== undefined ? { secondaryValue: Number(d.secondaryValue) } : {}),
        ...(d.secondaryLabel ? { secondaryLabel: String(d.secondaryLabel) } : {}),
      }))
      .filter((d) => Number.isFinite(d.value));
    if (data.length === 0) return null;
    return {
      id,
      type,
      title: String(b.title || 'Wykres'),
      ...(b.valueUnit ? { valueUnit: String(b.valueUnit) } : {}),
      data,
    };
  }

  return null;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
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

async function loadReportBundle(reportId: string) {
  const cleanId = sanitizeId(reportId);
  const repSnap = await adminDb.collection(HISTORY_COLLECTION).doc(cleanId).get();
  if (!repSnap.exists) return null;

  const report = {
    ...(repSnap.data() as GeneratedExecutiveReport),
    id: repSnap.id,
  } as GeneratedExecutiveReport;

  const reportIds = Array.isArray(report.reportIds) ? report.reportIds : [];
  const siteNames = Array.isArray(report.siteNames) ? report.siteNames : [];
  const normSiteNames = new Set(siteNames.map((s) => normalizePolishKey(s)));

  const [srSnap, docsSnap, ctxSnap, dossiers] = await Promise.all([
    adminDb.collection('settlement_reports').limit(200).get().catch(() => null),
    adminDb.collection('fintable_documents').limit(450).get().catch(() => null),
    adminDb.collection('fintable_context_documents').limit(200).get().catch(() => null),
    Promise.all(
      siteNames.slice(0, 5).map((sn) => getSiteDossierFromFirestore(sn).catch(() => null))
    ),
  ]);

  const allSettlements: SettlementReportRecord[] = srSnap
    ? srSnap.docs.map((d) => ({ ...(d.data() as SettlementReportRecord), id: d.id }))
    : [];

  let settlements: SettlementReportRecord[] = [];
  if (reportIds.length > 0) {
    const idSet = new Set(reportIds);
    settlements = allSettlements.filter((s) => idSet.has(s.id));
  }
  if (settlements.length === 0 && normSiteNames.size > 0) {
    settlements = allSettlements.filter((s) => normSiteNames.has(normalizePolishKey(s.meta?.siteName || '')));
  }

  const rawDocs: IncomingDocumentRecord[] = docsSnap
    ? docsSnap.docs.map((d) => {
        const raw = d.data() as IncomingDocumentRecord;
        return { ...raw, meta: { ...raw.meta, documentId: raw.meta?.documentId || d.id } };
      })
    : [];
  const allDocs = deduplicateIncomingDocuments(rawDocs);

  const docIdsInSettlements = new Set<string>();
  const docToSettlement = new Map<string, string>();
  const matchedCtxIds = new Set<string>();

  for (const s of settlements) {
    for (const id of s.meta.invoiceIds ?? []) {
      docIdsInSettlements.add(id);
      if (!docToSettlement.has(id)) docToSettlement.set(id, s.id);
    }
    for (const id of s.meta.wzIdsMatched ?? []) {
      docIdsInSettlements.add(id);
      if (!docToSettlement.has(id)) docToSettlement.set(id, s.id);
    }
    for (const id of s.meta.wzIdsUnmatched ?? []) {
      docIdsInSettlements.add(id);
      if (!docToSettlement.has(id)) docToSettlement.set(id, s.id);
    }
    for (const cid of s.meta.contextDocIdsMatched ?? []) {
      if (cid) matchedCtxIds.add(cid);
    }
  }

  const linkedDocs = allDocs.filter((d) => {
    if (docIdsInSettlements.has(d.meta.documentId)) return true;
    const siteNorm = normalizePolishKey(String(d.polaDodatkowe?.przypisanaBudowa || ''));
    return normSiteNames.size > 0 && normSiteNames.has(siteNorm);
  });

  const allContextDocs: ContextDocumentRecord[] = ctxSnap
    ? ctxSnap.docs.map((d) => {
        const raw = d.data() as ContextDocumentRecord;
        return { ...raw, meta: { ...raw.meta, documentId: raw.meta?.documentId || d.id } };
      })
    : [];

  const linkedContextDocs = allContextDocs.filter((cd) => {
    if (matchedCtxIds.has(cd.meta.documentId)) return true;
    const cdSiteNorm = normalizePolishKey(
      cd.budowa?.przypisanaBudowa || cd.budowa?.surowyTekstZBudowy || ''
    );
    return normSiteNames.size > 0 && normSiteNames.has(cdSiteNorm);
  });

  const validDossiers = dossiers.filter((d): d is NonNullable<typeof d> => d !== null);

  return {
    report,
    settlements,
    linkedDocs,
    allDocs,
    linkedContextDocs,
    docToSettlement,
    validDossiers,
  };
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const reportId = url.searchParams.get('reportId') || '';
    if (!reportId) {
      return NextResponse.json(
        { success: false, error: 'Brak parametru reportId.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const bundle = await loadReportBundle(reportId);
    if (!bundle) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono raportu.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        settlements: bundle.settlements,
        documents: bundle.linkedDocs,
        contextDocuments: bundle.linkedContextDocs,
        chatHistory: bundle.report.chatHistory ?? [],
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/executive-report-chat GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd pobierania danych raportu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      reportId?: string;
      question?: string;
      saveToReport?: boolean;
    };

    const reportId = sanitizeId(body.reportId || '');
    const question = String(body.question || '').trim().slice(0, 1000);
    if (!reportId || !question) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pola: reportId oraz question.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const bundle = await loadReportBundle(reportId);
    if (!bundle) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono raportu.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const {
      report,
      settlements,
      linkedDocs,
      allDocs,
      linkedContextDocs,
      docToSettlement,
      validDossiers,
    } = bundle;

    // Przygotuj zwięzłe indeksy ID do twardej walidacji (obejmuje też dokumenty z innych budów!)
    const settlementById = new Map(settlements.map((s) => [s.id, s]));
    const docById = new Map(allDocs.map((d) => [d.meta.documentId, d]));
    const ctxById = new Map(linkedContextDocs.map((c) => [c.meta.documentId, c]));

    // Deterministyczna wyszukiwarka pozycji (WZ + FV) ze WSZYSTKICH budów i dat w PESAM (0 zł AI)
    const STOP_WORDS = new Set([
      'czy', 'jak', 'jaka', 'jakie', 'jaki', 'ile', 'kiedy', 'gdzie', 'oraz', 'albo',
      'dla', 'przez', 'przy', 'pod', 'nad', 'bez', 'jest', 'byly', 'bylo', 'byla',
      'budow', 'budowa', 'budowy', 'budowach', 'wszystkich', 'innych', 'cena', 'ceny',
      'cen', 'towar', 'towaru', 'material', 'materialy', 'faktura', 'faktury', 'faktur',
      'dokument', 'dokumenty', 'data', 'daty', 'rozne', 'sprawdz', 'porownaj', 'pokaz',
      'historia', 'historii', 'netto', 'brutto', 'vat', 'pln',
    ]);
    const queryTokens = normalizePolishKey(question)
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

    const reportProductTokens = new Set<string>();
    for (const d of linkedDocs) {
      for (const row of d.tabelaPozycji ?? []) {
        const nameVal = Object.entries(row.zWydruku || {}).find(([k]) =>
          /nazwa|towar|uslug|opis/i.test(k)
        )?.[1];
        if (typeof nameVal === 'string') {
          for (const tok of normalizePolishKey(nameVal).split(/\s+/)) {
            if (tok.length >= 4 && !STOP_WORDS.has(tok)) reportProductTokens.add(tok);
          }
        }
      }
    }

    const extractRowSummary = (d: IncomingDocumentRecord) =>
      (d.tabelaPozycji ?? []).map((row) => {
        const z = row.zWydruku || {};
        const pick = (re: RegExp) => {
          for (const [k, v] of Object.entries(z)) {
            if (re.test(k) && v !== null && v !== undefined && String(v).trim() !== '') return v;
          }
          return null;
        };
        const towar = String(
          pick(/nazwa|towar|uslug|opis/i) ??
            Object.values(z).find((v) => typeof v === 'string' && v.trim().length > 2) ??
            '—'
        );
        const ilosc = pick(/ilo[śs][ćc]|qty/i);
        const jm = pick(/^(?:j\.?\s*m\.?|jedn|unit)/i);
        const cenaNetto = pick(/cena.*netto|netto.*cena|cena.*jedn/i);
        const wartoscNetto = pick(/^(?!.*\bvat\b).*(?:wart.*netto|netto.*wart|^netto$)/i);
        return {
          documentId: d.meta.documentId,
          budowa: String(d.polaDodatkowe?.przypisanaBudowa || 'Nieprzypisana'),
          data: d.dokument.dataWystawienia || '',
          typ: d.dokument.typ,
          numer: d.dokument.numer,
          dostawca: d.dostawca?.nazwa || '—',
          towar,
          ilosc,
          jm,
          cenaNetto,
          wartoscNetto,
        };
      });

    const allLineItemsAcrossSites = allDocs.flatMap(extractRowSummary);
    const matchedCrossSiteLines = allLineItemsAcrossSites
      .filter((item) => {
        const hay = normalizePolishKey(
          `${item.towar} ${item.dostawca} ${item.budowa} ${item.numer} ${item.typ} ${item.data}`
        );
        if (queryTokens.length > 0 && queryTokens.some((tok) => hay.includes(tok))) {
          return true;
        }
        if (reportProductTokens.size > 0) {
          for (const tok of reportProductTokens) {
            if (hay.includes(tok)) return true;
          }
        }
        return false;
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
      .slice(0, 60);

    const allSitesOverviewMap = new Map<
      string,
      { budowa: string; fv: number; wz: number; razemNetto: number }
    >();
    for (const d of allDocs) {
      const site = String(d.polaDodatkowe?.przypisanaBudowa || 'Nieprzypisana');
      const cur = allSitesOverviewMap.get(site) ?? { budowa: site, fv: 0, wz: 0, razemNetto: 0 };
      if (d.dokument.typ === 'WZ') cur.wz += 1;
      else cur.fv += 1;
      cur.razemNetto =
        Math.round((cur.razemNetto + Number(d.podsumowanie?.razemNetto ?? 0)) * 100) / 100;
      allSitesOverviewMap.set(site, cur);
    }

    const docsCatalog: ExecutiveReportChatDocumentItem[] = linkedDocs.slice(0, 80).map((d) => {
      const sig = extractDocSignatureStatus(d);
      return {
        documentId: d.meta.documentId,
        docType: d.dokument.typ,
        documentNumber: d.dokument.numer || d.meta.documentId,
        supplierName: d.dostawca?.nazwa || 'Nieznany dostawca',
        issueDate: d.dokument.dataWystawienia || '—',
        totalNet: d.podsumowanie?.razemNetto ?? null,
        signed: sig.signed,
        signedLabel: sig.signed ? sig.signedBy || 'Podpisany' : 'Brak podpisu',
        ...(docToSettlement.get(d.meta.documentId)
          ? { settlementReportId: docToSettlement.get(d.meta.documentId) }
          : {}),
      };
    });

    const ctxCatalog: ExecutiveReportChatDocumentItem[] = linkedContextDocs.slice(0, 30).map((c) => ({
      documentId: c.meta.documentId,
      docType: c.dokument.typ,
      documentNumber: c.dokument.numer || c.meta.documentId,
      supplierName: c.dostawca?.nazwa || 'Nieznany wykonawca',
      issueDate: c.dokument.dataWystawienia || '—',
      totalNet: c.warunkiFinansowe?.limitKwotyNetto ?? null,
      signed: true,
      signedLabel: `Protokół: ${getContractProtocolPolicy(c)}`,
      isContextDoc: true,
      ...(c.meta.storagePath ? { storagePath: c.meta.storagePath } : {}),
    }));

    const fullContext = {
      dostepneZrodlaIPojecia: {
        ksiegaWiedzyBudowy:
          'Księga wiedzy (Żywa Teczka JSON Budowy, site_dossiers): automatycznie aktualizowana kronika każdej budowy. Gromadzi bilans kosztów, rabaty, historię miesięcy, indeks materiałów, podpisane faktury, umowy/protokoły, przypomnienia oraz łańcuch wiedzy (zabezpieczony przed cichą podmianą wpisów).',
        sparowanieFvWz:
          'Sparowanie FV ↔ WZ: porównanie pozycji faktury z dokumentami wydania WZ (albo etapami umowy/rezerwacjami). Pokazuje czy na fakturze naliczono rabat, czy cena jest wyższa niż na WZ i które WZ są jeszcze bez faktury.',
        umowyIProtokoly:
          'Umowy, aneksy i protokoły (fintable_context_documents): przechowywane osobno jako dokumenty niekosztowe (ksiegujJakoKoszt=false). Dostarczają limit budżetu, stawki, terminy płatności, gwarancję, kaucję, kary umowne oraz wymagania dotyczące protokołów odbioru.',
        akceptacjaMatematycznaBiura:
          'Akceptacja matematyczna Biura: ręczne potwierdzenie pracownika Biura, gdy OCR/system zgłosił rozbieżność rachunkową na dokumencie (np. zaokrąglenie lub inny sposób liczenia), ale skan jest poprawny.',
        przypomnieniaProtokolow:
          'Przypomnienia o protokołach: rozliczenia zatwierdzone przez Biuro mimo braku wgranego protokołu odbioru (polityka „Przypominaj”).',
        uwagiKontraktoweIHistoryczne:
          'Uwagi kontraktowe i historyczne: automatyczne ostrzeżenia 0 zł AI (inny termin płatności niż w umowie, zbliżający się koniec umowy, przekroczenie limitu, naruszenie reguł budowy lub podwyżka ceny >5% względem historii).',
      },
      raport: {
        id: report.id,
        title: report.title,
        subtitle: report.subtitle,
        monthKey: report.monthKey,
        siteNames: report.siteNames,
        schemaName: report.schemaName,
        adHocPrompt: report.adHocPrompt,
        blocksCount: report.blocks.length,
        blocksSummary: report.blocks.map((b) => ({
          id: b.id,
          type: b.type,
          title: 'title' in b ? b.title : b.type,
        })),
      },
      rozliczenia: settlements.slice(0, 20).map((s) => ({
        settlementReportId: s.id,
        siteName: s.meta.siteName,
        supplierName: s.meta.supplierName,
        monthKey: s.meta.monthKey,
        invoiceIds: s.meta.invoiceIds ?? [],
        invoiceNumbers: s.meta.invoiceNumbers ?? [],
        wzIdsMatched: s.meta.wzIdsMatched ?? [],
        wzNumbersMatched: s.meta.wzNumbersMatched ?? [],
        wzNumbersUnmatched: s.meta.wzNumbersUnmatched ?? [],
        bilans: s.bilans,
        etapAkceptacji: s.obiegAkceptacji?.etap,
        przykladowePowiazania: (s.powiazaniaPozycji ?? []).slice(0, 18).map((p) => ({
          lineId: p.id,
          invoiceDocumentId: p.invoiceDocumentId,
          invoiceNumber: p.invoiceNumber,
          product: p.invoiceProductName,
          fvNet: p.invoiceNetValue,
          wzNet: p.wzTotalNetMatched,
          discountPln: p.discountNetPln,
          status: p.status,
        })),
        postepUmow: s.postepUmow ?? [],
        przypomnieniaProtokolow: s.przypomnieniaProtokolow ?? [],
        uwagiKontraktoweIHistoryczne: s.uwagiKontraktoweIHistoryczne ?? [],
        wyjasnieniaAudytuAi: s.wyjasnieniaAudytuAi ?? [],
      })),
      dokumentyFinansowe: docsCatalog,
      umowyIProtokoly: linkedContextDocs.slice(0, 20).map((c) => {
        const blanks = normalizeContractBlankFields(c);
        return {
          contextDocumentId: c.meta.documentId,
          typ: c.dokument.typ,
          numer: c.dokument.numer,
          dostawca: c.dostawca?.nazwa,
          okresOd: c.dokument.okresOd,
          okresDo: c.dokument.okresDo,
          limitNetto: c.warunkiFinansowe?.limitKwotyNetto,
          terminPlatnosciDni: c.warunkiFinansowe?.terminPlatnosciDni,
          kaucja: c.warunkiFinansowe?.kaucjaGwarancyjna,
          gwarancjaMiesiace: c.warunkiFinansowe?.gwarancjaMiesiace,
          karaDziennaProcent: c.warunkiFinansowe?.karaDziennaProcent,
          protocolPolicy: getContractProtocolPolicy(c),
          niewypelnionePola: blanks.filter((b) => !String(b.value ?? '').trim()).length,
          storagePath: c.meta.storagePath || null,
          streszczenie: c.streszczeniePl,
        };
      }),
      akceptacjeMatematyczneBiura: linkedDocs
        .filter((d) => Boolean(d.audytMatematyczny?.zaakceptowanoPrzezBiuro?.osoba))
        .map((d) => ({
          documentId: d.meta.documentId,
          numer: d.dokument.numer,
          osoba: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.osoba,
          notatka: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.notatka || null,
          czasIso: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.czasIso,
        })),
      ksiegaWiedzyBudow: validDossiers.map((d) => ({
        budowa: d.meta.siteName,
        bilansCalkowity: d.bilansCalkowity,
        liczbaMiesiecy: Object.keys(d.miesiace).length,
        liczbaDokumentowWRejestrze: d.rejestrDokumentow?.length ?? 0,
        liczbaUmowIProtokolow: d.umowyIProtokoly?.length ?? 0,
        liczbaBlokowLancuchaWiedzy: d.lancuchWiedzy?.totalBlocks ?? 0,
        ostatnieWnioskiAi: d.wiedzaZRaportowAi.slice(0, 3).map((w) => w.title),
        sekcjeDodatkowe: Object.values(d.sekcjeDodatkowe || {}).map((s) => s.label),
      })),
      wyszukiwarkaWszystkichBudowPESAM: {
        lacznieDokumentowWBazie: allDocs.length,
        budowyWBazie: Array.from(allSitesOverviewMap.values()).slice(0, 30),
        dopasowanePozycjeZeWszystkichBudowIDat: matchedCrossSiteLines,
      },
    };

    const existingHistory = Array.isArray(report.chatHistory) ? report.chatHistory : [];
    const shortHistory = existingHistory.slice(-8).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 400),
    }));

    const prompt = `Jesteś interaktywnym Asystentem Raportu AI w systemie PESAM / QDŁATY OS. Rozmawiasz z Dyrektorem lub Szefem (Prezesem), który czyta właśnie konkretny raport.

TWOJE ZADANIA:
1. Odpowiadaj konkretnie, zwięźle i po ludzku po polsku WYŁĄCZNIE na podstawie danych JSON poniżej.
   WAŻNE: Masz pełny wgląd w \`wyszukiwarkaWszystkichBudowPESAM\` (wszystkie WZ i FV ze WSZYSTKICH budów, dostawców i dat w systemie PESAM — do 450 dokumentów)! Gdy użytkownik pyta o historię cen, ten sam towar na innych budowach, różne daty lub WZ z całej firmy — korzystaj z \`wyszukiwarkaWszystkichBudowPESAM.dopasowanePozycjeZeWszystkichBudowIDat\` oraz \`budowyWBazie\` i podawaj konkretne daty, budowy, numery dokumentów i ceny netto!
2. Jeśli użytkownik (np. Szef) pyta do jakich danych masz dostęp, co możesz pokazać, albo czym jest np. „Księga wiedzy”, „Łańcuch wiedzy”, „Sparowanie FV–WZ”, „Przypomnienie o protokole” czy „Akceptacja matematyczna Biura” — wyjaśnij to krótko i przejrzyście na bazie \`dostepneZrodlaIPojecia\` oraz podaj konkretne liczby z tego raportu (ile jest faktur, WZ, umów, rozliczeń, wpisów w księdze wiedzy).
3. Jeśli użytkownik prosi o pokazanie sparowania faktury z dokumentami/WZ -> zwróć akcję \`OPEN_PAIRING\` z prawdziwym \`settlementReportId\` (i opcjonalnie \`invoiceId\`, \`lineId\`).
4. Jeśli użytkownik prosi o podgląd konkretnej faktury/WZ/rezerwacji -> zwróć akcję \`OPEN_DOCUMENT\` z prawdziwym \`documentId\`.
5. Jeśli użytkownik prosi o podgląd umowy / aneksu / protokołu -> zwróć akcję \`OPEN_CONTRACT\` z prawdziwym \`contextDocumentId\`.
6. Jeśli użytkownik prosi o listę dokumentów (np. „pokaż listę dokumentów z tego rozliczenia”, „pokaż niepodpisane”) -> zwróć \`documentIdsForList\` z prawdziwymi ID z \`dokumentyFinansowe\` i/lub \`umowyIProtokoly\`.
7. Jeśli odpowiedź zawiera przydatne zestawienie, tabelę, ostrzeżenie lub listę kontrolną, którą Dyrektor mógłby chcieć dopiąć do raportu dla Szefa (do PDF), zwróć również \`suggestedBlock\` (poprawny blok raportu: \`DATA_TABLE\`, \`CHECKLIST_AUDIT\`, \`CALLOUT_ALERT\`, \`NARRATIVE\` lub \`BAR_CHART\`). Jeśli to krótkie pytanie objaśniające — ustaw \`suggestedBlock: null\`.
8. NIE wymyślaj żadnego ID, kwoty ani numeru dokumentu.

DANE (JSON):
${JSON.stringify(fullContext).slice(0, 32_000)}

OSTATNIA ROZMOWA:
${JSON.stringify(shortHistory)}

PYTANIE UŻYTKOWNIKA: ${question}

Zwróć WYŁĄCZNIE poprawny obiekt JSON:
{
  "answer": "konkretna odpowiedź po polsku",
  "dataSourcesUsed": ["Rozliczenia FV-WZ", "Księga wiedzy budowy"],
  "actions": [
    {
      "type": "OPEN_PAIRING",
      "label": "Pokaż sparowanie FV ↔ WZ: ...",
      "settlementReportId": "...",
      "invoiceId": "...",
      "subtitle": "..."
    }
  ],
  "documentIdsForList": ["id_1", "id_2"],
  "suggestedBlock": null
}
Jeśli zwracasz \`suggestedBlock\`, MUSI mieć dokładny format jednego z typów:
- DATA_TABLE: { "type": "DATA_TABLE", "title": "...", "columns": [{ "key": "k1", "label": "Kolumna", "align": "left" }], "rows": [{ "k1": "wartość" }] }
- CHECKLIST_AUDIT: { "type": "CHECKLIST_AUDIT", "title": "...", "items": [{ "label": "...", "status": "PASS|WARN|FAIL|INFO", "detail": "...", "evidenceDocs": [] }] }
- CALLOUT_ALERT: { "type": "CALLOUT_ALERT", "title": "...", "severity": "INFO|SUCCESS|WARNING|CRITICAL", "message": "..." }
- NARRATIVE: { "type": "NARRATIVE", "title": "...", "summary": "...", "bullets": ["..."] }
- BAR_CHART: { "type": "BAR_CHART", "title": "...", "valueUnit": "zł", "data": [{ "label": "...", "value": 100 }] }`;

    const ai = createGeminiClient();
    let parsed: Record<string, unknown> | null = null;
    for (const model of ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite']) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.15,
            responseMimeType: 'application/json',
          },
        });
        const candidate = parseJsonObject(res.text || '');
        if (candidate && typeof candidate.answer === 'string' && candidate.answer.trim()) {
          parsed = candidate;
          break;
        }
      } catch {
        // fallback do kolejnego modelu
      }
    }

    if (!parsed) {
      return NextResponse.json(
        { success: false, error: 'Model AI nie zwrócił poprawnej odpowiedzi.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    // Twarda walidacja akcji przeciwko realnym ID z Firestore
    const validActions: ExecutiveReportChatAction[] = [];
    const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
    for (const a of rawActions) {
      if (!a || typeof a !== 'object') continue;
      const obj = a as Record<string, unknown>;
      const t = String(obj.type || '');
      if (t === 'OPEN_PAIRING') {
        const srId = String(obj.settlementReportId || '');
        if (settlementById.has(srId)) {
          validActions.push({
            type: 'OPEN_PAIRING',
            label: String(obj.label || `Otwórz sparowanie FV ↔ WZ`).slice(0, 100),
            settlementReportId: srId,
            ...(obj.invoiceId && docById.has(String(obj.invoiceId))
              ? { invoiceId: String(obj.invoiceId) }
              : {}),
            ...(obj.wzId && docById.has(String(obj.wzId)) ? { wzId: String(obj.wzId) } : {}),
            ...(obj.lineId ? { lineId: String(obj.lineId) } : {}),
            ...(obj.subtitle ? { subtitle: String(obj.subtitle).slice(0, 120) } : {}),
          });
        }
      } else if (t === 'OPEN_DOCUMENT') {
        const dId = String(obj.documentId || '');
        if (docById.has(dId)) {
          const doc = docById.get(dId)!;
          validActions.push({
            type: 'OPEN_DOCUMENT',
            label: String(obj.label || `Podgląd: ${doc.dokument.numer}`).slice(0, 100),
            documentId: dId,
            documentNumber: doc.dokument.numer,
            ...(typeof obj.highlightLp === 'number' ? { highlightLp: obj.highlightLp } : {}),
            ...(obj.subtitle ? { subtitle: String(obj.subtitle).slice(0, 120) } : {}),
          });
        }
      } else if (t === 'OPEN_CONTRACT') {
        const cId = String(obj.contextDocumentId || '');
        if (ctxById.has(cId)) {
          const ctx = ctxById.get(cId)!;
          validActions.push({
            type: 'OPEN_CONTRACT',
            label: String(obj.label || `Umowa: ${ctx.dokument.numer}`).slice(0, 100),
            contextDocumentId: cId,
            contractNumber: ctx.dokument.numer,
            ...(ctx.meta.storagePath ? { storagePath: ctx.meta.storagePath } : {}),
            ...(obj.subtitle ? { subtitle: String(obj.subtitle).slice(0, 120) } : {}),
          });
        }
      }
    }

    // Twarda walidacja listy dokumentów
    const rawDocIds = Array.isArray(parsed.documentIdsForList) ? parsed.documentIdsForList : [];
    const catalogById = new Map<string, ExecutiveReportChatDocumentItem>();
    for (const item of [...docsCatalog, ...ctxCatalog]) {
      catalogById.set(item.documentId, item);
    }
    const documentsList: ExecutiveReportChatDocumentItem[] = [];
    const seenListIds = new Set<string>();
    for (const rid of rawDocIds) {
      const id = String(rid || '');
      if (id && catalogById.has(id) && !seenListIds.has(id)) {
        seenListIds.add(id);
        documentsList.push(catalogById.get(id)!);
      }
    }

    // Twarda walidacja proponowanego bloku do raportu (gwarancja pełnej zgodności ze schematem PDF/UI)
    const suggestedBlock = sanitizeSuggestedBlock(parsed.suggestedBlock);

    const nowIso = new Date().toISOString();
    const userMsg: ExecutiveReportChatMessage = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      text: question,
      createdAtIso: nowIso,
      authorName: auth.actor.name || auth.actor.email || 'Użytkownik',
    };
    const assistantMsg: ExecutiveReportChatMessage = {
      id: `a_${(Date.now() + 1).toString(36)}`,
      role: 'assistant',
      text: String(parsed.answer).trim(),
      createdAtIso: new Date().toISOString(),
      ...(validActions.length > 0 ? { actions: validActions.slice(0, 8) } : {}),
      ...(documentsList.length > 0 ? { documentsList: documentsList.slice(0, 30) } : {}),
      ...(suggestedBlock ? { suggestedBlock } : {}),
      ...(Array.isArray(parsed.dataSourcesUsed) && parsed.dataSourcesUsed.length > 0
        ? {
            dataSourcesUsed: parsed.dataSourcesUsed
              .map((s) => String(s || '').trim())
              .filter(Boolean)
              .slice(0, 6),
          }
        : {}),
    };

    const nextHistory = [...existingHistory, userMsg, assistantMsg].slice(-40);
    if (body.saveToReport !== false) {
      await adminDb
        .collection(HISTORY_COLLECTION)
        .doc(reportId)
        .set({ chatHistory: stripUndefinedDeep(nextHistory) }, { merge: true });
    }

    return NextResponse.json(
      {
        success: true,
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        chatHistory: nextHistory,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/executive-report-chat POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd podczas rozmowy z Asystentem Raportu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      reportId?: string;
      operation?: 'ADD_BLOCK' | 'REMOVE_BLOCK';
      block?: ExecutiveReportBlock;
      blockId?: string;
      messageId?: string;
    };

    const reportId = sanitizeId(body.reportId || '');
    if (!reportId) {
      return NextResponse.json(
        { success: false, error: 'Brak reportId.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docRef = adminDb.collection(HISTORY_COLLECTION).doc(reportId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono raportu.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const current = {
      ...(snap.data() as GeneratedExecutiveReport),
      id: snap.id,
    } as GeneratedExecutiveReport;

    let nextBlocks = [...(current.blocks ?? [])];
    let nextChatHistory = [...(current.chatHistory ?? [])];

    if (body.operation === 'ADD_BLOCK') {
      const sanitizedBlock = sanitizeSuggestedBlock(body.block);
      if (!sanitizedBlock) {
        return NextResponse.json(
          { success: false, error: 'Nieprawidłowy lub niekompletny blok raportu.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const blockId = sanitizedBlock.id.startsWith('chat_')
        ? sanitizedBlock.id
        : `chat_${Date.now().toString(36)}`;
      const blockToAdd: ExecutiveReportBlock = { ...sanitizedBlock, id: blockId };
      nextBlocks.push(blockToAdd);
      if (body.messageId) {
        nextChatHistory = nextChatHistory.map((m) =>
          m.id === body.messageId ? { ...m, addedBlockId: blockId } : m
        );
      }
      await docRef.set(
        stripUndefinedDeep({
          blocks: nextBlocks,
          chatHistory: nextChatHistory,
        }),
        { merge: true }
      );
    } else if (body.operation === 'REMOVE_BLOCK') {
      if (!body.blockId) {
        return NextResponse.json(
          { success: false, error: 'Brak blockId.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      nextBlocks = nextBlocks.filter((b) => b.id !== body.blockId);
      nextChatHistory = nextChatHistory.map((m) =>
        m.addedBlockId === body.blockId ? { ...m, addedBlockId: null } : m
      );
      await docRef.set(
        stripUndefinedDeep({
          blocks: nextBlocks,
          chatHistory: nextChatHistory,
        }),
        { merge: true }
      );
    } else {
      return NextResponse.json(
        { success: false, error: 'Nieznana operacja.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updatedReport: GeneratedExecutiveReport = {
      ...current,
      blocks: nextBlocks,
      chatHistory: nextChatHistory,
    };

    return NextResponse.json(
      { success: true, report: updatedReport },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/executive-report-chat PATCH] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd aktualizacji raportu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
