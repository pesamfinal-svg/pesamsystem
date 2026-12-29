// src/app/api/fintable/os/report-agent/route.ts
//
// Agent Raportowiec (Tool-Driven Report Composer):
// 1. Faza 1 — Planer Narzędzi (Flash-Lite): analizuje aktywny ExecutiveReportSchema oraz opcjonalne
//    polecenie ad-hoc (np. „czy budowa zamawiała regipsy?”) i układa plan wywołań Pobieracza / audytu podpisów / agregacji.
// 2. Faza 2 — Wykonanie Deterministyczne (0 zł AI): uruchamia `toolAuditSignatures`, `toolAggregateCosts`,
//    `toolQueryPobieracz` (wrapper na `executeSiteDataRetriever` z `siteAuditSkills.ts`) i `toolSummarizeSiteExpenses`.
// 3. Faza 3 — Kompozytor Raportu (Gemini): na bazie WYŁĄCZNIE zweryfikowanych wyników narzędzi układa
//    bloki wizualne (`KPI_GRID`, `NARRATIVE`, `BAR_CHART`, `PIE_CHART`, `DATA_TABLE`, `CHECKLIST_AUDIT`, `CALLOUT_ALERT`).

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { deduplicateIncomingDocuments } from '@/lib/fintable/documentDeduplication';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  summarizeContextDocsForSettlement,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { normalizePolishKey } from '@/lib/fintable/siteDossierEngine';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  REPORT_DATA_CAPABILITY_MANIFEST,
  buildDefaultReportSchema,
  buildDeterministicFallbackReport,
  toolAggregateCosts,
  toolAnalyzeP2pKpis,
  toolAnalyzeWorkflowTelemetry,
  toolAuditSignatures,
  toolAuditSiteRules,
  toolBenchmarkAgainstHistory,
  toolQueryPobieracz,
  toolSummarizeSiteExpenses,
  type SiteExpenseLike,
} from '@/lib/fintable/reportToolsEngine';
import {
  appendSiteKnowledgeBlockInFirestore,
  getSiteDossierFromFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import type { SiteRetrieverOutput } from '@/lib/fintable/siteAuditSkills';
import type {
  ExecutiveReportBlock,
  ExecutiveReportSchema,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  ReportAgentToolTrace,
  ReportDataScope,
  SettlementReportRecord,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 90;

const HISTORY_COLLECTION = 'executive_ai_reports';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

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

interface PlannerOutput {
  runSignaturesAudit: boolean;
  runCostAggregation: boolean;
  runWorkflowTelemetry: boolean;
  runHistoricalBenchmark: boolean;
  includeSiteExpenses: boolean;
  editorialFocus: string[];
  pobieraczQueries: Array<{
    label: string;
    siteName: string;
    dataScope: ReportDataScope;
    itemKeywords: string[];
    supplierQuery?: string;
  }>;
}

const VALID_BLOCK_TYPES = new Set([
  'KPI_GRID',
  'NARRATIVE',
  'BAR_CHART',
  'PIE_CHART',
  'DATA_TABLE',
  'CHECKLIST_AUDIT',
  'CALLOUT_ALERT',
]);

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const siteFilter = (searchParams.get('site') || '').trim();
    const monthFilter = (searchParams.get('month') || '').trim();

    const snap = await adminDb.collection(HISTORY_COLLECTION).limit(120).get().catch(() => null);
    let reports: GeneratedExecutiveReport[] = [];
    if (snap) {
      for (const d of snap.docs) {
        reports.push({ ...(d.data() as GeneratedExecutiveReport), id: d.id });
      }
    }
    reports.sort((a, b) =>
      String(b.generatedAtIso || '').localeCompare(String(a.generatedAtIso || ''))
    );

    if (siteFilter && siteFilter !== 'ALL') {
      reports = reports.filter((r) =>
        (r.siteNames ?? []).some((s) => s.trim().toLowerCase() === siteFilter.toLowerCase())
      );
    }
    if (monthFilter && monthFilter !== 'ALL') {
      reports = reports.filter((r) => r.monthKey === monthFilter);
    }

    return NextResponse.json(
      { success: true, reports: reports.slice(0, 100) },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/report-agent GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać historii raportów AI.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      reportIds?: string[];
      schemaId?: string | null;
      inlineSchema?: ExecutiveReportSchema | null;
      adHocPrompt?: string;
      saveToHistory?: boolean;
    };

    const adHocPrompt = String(body.adHocPrompt || '').trim().slice(0, 600);
    const saveToHistory = body.saveToHistory !== false;

    // 1. Pobierz wybrane rozliczenia
    const srSnap = await adminDb.collection('settlement_reports').limit(150).get();
    let reports: SettlementReportRecord[] = srSnap.docs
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

    if (reports.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Brak wybranych rozliczeń do wygenerowania raportu.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // 2. Załaduj aktywny schemat raportu
    let activeSchema: ExecutiveReportSchema = buildDefaultReportSchema(
      auth.actor.uid || 'anonymous',
      auth.actor.name || auth.actor.email || 'Użytkownik'
    );
    if (body.inlineSchema && Array.isArray(body.inlineSchema.requirements)) {
      activeSchema = body.inlineSchema;
    } else if (body.schemaId && body.schemaId !== 'default_executive_schema') {
      const schSnap = await adminDb
        .collection('executive_report_schemas')
        .doc(sanitizeId(body.schemaId))
        .get()
        .catch(() => null);
      if (schSnap?.exists) {
        activeSchema = { ...(schSnap.data() as ExecutiveReportSchema), id: schSnap.id };
      }
    }

    const siteNames = Array.from(new Set(reports.map((r) => r.meta.siteName).filter(Boolean)));
    const monthKey =
      reports.map((r) => r.meta.monthKey).find((m) => m && /^\d{4}-\d{2}$/.test(m)) ||
      String(reports[0].createdAtIso || '').slice(0, 7);

    const settlementDocIds = new Set<string>();
    for (const r of reports) {
      for (const id of r.meta.invoiceIds ?? []) settlementDocIds.add(id);
      for (const id of r.meta.wzIdsMatched ?? []) settlementDocIds.add(id);
      for (const id of r.meta.wzIdsUnmatched ?? []) settlementDocIds.add(id);
    }

    const ai = createGeminiClient();
    const agentTrace: ReportAgentToolTrace[] = [];

    // 3. FAZA 1: Mądry Mózg — Planer Narzędzi (zawsze ocenia manifest danych i dobiera kąty analizy)
    const plan: PlannerOutput = {
      runSignaturesAudit:
        activeSchema.requirements.some((r) => r.kind === 'CHECK_SIGNATURES') ||
        /podpis/i.test(adHocPrompt),
      runCostAggregation: true,
      runWorkflowTelemetry: true,
      runHistoricalBenchmark: true,
      includeSiteExpenses:
        activeSchema.requirements.some(
          (r) => r.kind === 'SITE_EXPENSES_CHECK' || r.includeSiteExpenses
        ) || /paragon|drobne|wydatek|gotowk/i.test(adHocPrompt),
      editorialFocus: [],
      pobieraczQueries: [],
    };

    for (const reqItem of activeSchema.requirements) {
      if (reqItem.kind === 'RETRIEVER_KEYWORD_CHECK' && reqItem.keywords?.length) {
        plan.pobieraczQueries.push({
          label: reqItem.title,
          siteName: siteNames.length === 1 ? siteNames[0] : 'ALL',
          dataScope: reqItem.dataScope || 'CURRENT_SETTLEMENT',
          itemKeywords: reqItem.keywords,
        });
      }
    }

    const tBrain = Date.now();
    const supplierNames = Array.from(new Set(reports.map((r) => r.meta.supplierName).filter(Boolean)));
    const totalInvoicesInBundle = reports.reduce((s, r) => s + (r.meta.invoiceIds?.length ?? 0), 0);
    const totalWzInBundle = reports.reduce(
      (s, r) => s + (r.meta.wzIdsMatched?.length ?? 0) + (r.meta.wzIdsUnmatched?.length ?? 0),
      0
    );
    const totalBundleNet = reports.reduce((s, r) => s + (r.bilans?.sumaFakturNetto ?? 0), 0);

    const plannerPrompt = `Jesteś Mądrym Mózgiem (Planerem Narzędzi) dla Agenta Raportowca PESAM.
Oceniasz konkretny zbiór rozliczeń i decydujesz, jakie deterministyczne narzędzia JS uruchomić oraz na czym ma się skupić Pisarz (Flash) w raporcie.

${REPORT_DATA_CAPABILITY_MANIFEST}

Kontekst tego zbioru dokumentów:
- Budowy: ${JSON.stringify(siteNames)}
- Dostawcy: ${JSON.stringify(supplierNames)}
- Miesiąc: ${monthKey}
- Liczba raportów rozliczeniowych: ${reports.length} (FV: ${totalInvoicesInBundle}, WZ: ${totalWzInBundle}, łączna suma FV netto: ${totalBundleNet.toFixed(2)} zł)
- Schemat raportu: "${activeSchema.name}"
- Dodatkowe polecenie / intencja (adHocPrompt): ${adHocPrompt ? `"${adHocPrompt}"` : '(brak — standardowy raport po rozliczeniu)'}

Zadanie:
1. Zdecyduj, które narzędzia warto uruchomić: \`runSignaturesAudit\`, \`runWorkflowTelemetry\`, \`runHistoricalBenchmark\`, \`includeSiteExpenses\`.
2. Ułóż 2–4 krótkie wytyczne redakcyjne (\`editorialFocus\`) dla Pisarza, co ciekawego ma wydobyć z danych (np. udział wgrań z telefonu vs web, czasy SLA podpisów, odchylenia cen względem historii, braki podpisów).
3. Jeśli \`adHocPrompt\` pyta o konkretny materiał/usługę, utwórz zapytanie w \`pobieraczQueries\` z rozwiniętą listą synonimów i odpowiednim \`dataScope\` (domyślnie CURRENT_SETTLEMENT).

Zwróć wyłącznie poprawny JSON:
{
  "runSignaturesAudit": true/false,
  "runWorkflowTelemetry": true/false,
  "runHistoricalBenchmark": true/false,
  "includeSiteExpenses": true/false,
  "editorialFocus": ["wytyczna 1", "wytyczna 2"],
  "pobieraczQueries": [
    {
      "label": "Krótki opis czego szukamy",
      "siteName": "${siteNames.length === 1 ? siteNames[0] : 'ALL'}",
      "dataScope": "CURRENT_SETTLEMENT" | "MONTH_ALL_DOCS" | "SITE_FULL_HISTORY",
      "itemKeywords": ["slowo1", "slowo2"],
      "supplierQuery": ""
    }
  ]
}`;

    let brainModelUsed = 'fallback-default';
    let brainSucceeded = false;
    const plannerErrors: string[] = [];
    for (const model of ['gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-3.5-flash']) {
      try {
        const pRes = await ai.models.generateContent({
          model,
          contents: plannerPrompt,
          config: { temperature: 0.1, responseMimeType: 'application/json' },
        });
        const parsedPlan = parseJsonObject(pRes.text || '');
        if (!parsedPlan) {
          plannerErrors.push(`${model}: niepoprawny JSON`);
          continue;
        }
        if (parsedPlan) {
          brainModelUsed = model;
          brainSucceeded = true;
          if (typeof parsedPlan.runSignaturesAudit === 'boolean') {
            plan.runSignaturesAudit = plan.runSignaturesAudit || parsedPlan.runSignaturesAudit;
          }
          if (typeof parsedPlan.runWorkflowTelemetry === 'boolean') {
            plan.runWorkflowTelemetry = parsedPlan.runWorkflowTelemetry;
          }
          if (typeof parsedPlan.runHistoricalBenchmark === 'boolean') {
            plan.runHistoricalBenchmark = parsedPlan.runHistoricalBenchmark;
          }
          if (parsedPlan.includeSiteExpenses === true) plan.includeSiteExpenses = true;
          if (Array.isArray(parsedPlan.editorialFocus)) {
            plan.editorialFocus = parsedPlan.editorialFocus
              .map(String)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 6);
          }
          if (Array.isArray(parsedPlan.pobieraczQueries)) {
            for (const q of parsedPlan.pobieraczQueries.slice(0, 4)) {
              const qObj = q as Record<string, unknown>;
              const kws = Array.isArray(qObj.itemKeywords)
                ? qObj.itemKeywords.map(String).filter(Boolean).slice(0, 15)
                : [];
              const sup = typeof qObj.supplierQuery === 'string' ? qObj.supplierQuery.trim() : '';
              if (kws.length === 0 && !sup) continue;
              const scopeRaw = String(qObj.dataScope || 'CURRENT_SETTLEMENT');
              const validScope: ReportDataScope =
                scopeRaw === 'SITE_FULL_HISTORY'
                  ? 'SITE_FULL_HISTORY'
                  : scopeRaw === 'MONTH_ALL_DOCS'
                    ? 'MONTH_ALL_DOCS'
                    : 'CURRENT_SETTLEMENT';
              plan.pobieraczQueries.push({
                label: String(qObj.label || adHocPrompt.slice(0, 60)),
                siteName: String(qObj.siteName || (siteNames.length === 1 ? siteNames[0] : 'ALL')),
                dataScope: validScope,
                itemKeywords: kws,
                ...(sup ? { supplierQuery: sup } : {}),
              });
            }
          }
          break;
        }
      } catch (err) {
        plannerErrors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const chosenAngles = [
      'AGGREGATE_COSTS',
      ...(plan.runSignaturesAudit ? ['AUDIT_SIGNATURES'] : []),
      ...(plan.runWorkflowTelemetry ? ['WORKFLOW_TELEMETRY'] : []),
      ...(plan.runHistoricalBenchmark ? ['HISTORICAL_BENCHMARK'] : []),
      ...(plan.includeSiteExpenses ? ['CHECK_SITE_EXPENSES'] : []),
      ...(plan.pobieraczQueries.length > 0 ? [`RETRIEVE_SITE_DOCS(${plan.pobieraczQueries.length})`] : []),
    ];
    agentTrace.push({
      tool: 'BRAIN_PLANNER',
      title: `Mózg / Planer (${brainModelUsed})`,
      detail: `Wybrane narzędzia: ${chosenAngles.join(', ')}${plan.editorialFocus.length > 0 ? ` · Wytyczne: ${plan.editorialFocus.join(' | ')}` : ''}${!brainSucceeded && plannerErrors.length > 0 ? ` · Powód fallbacku: ${plannerErrors.join('; ')}` : ''}`,
      matchedCount: chosenAngles.length,
      durationMs: Math.max(1, Date.now() - tBrain),
      status: brainSucceeded ? 'OK' : 'WARN',
    });

    // 4. FAZA 2: Wykonanie Deterministyczne (0 zł AI)
    const tDossier = Date.now();
    const existingDossiers = (
      await Promise.all(
        siteNames.slice(0, 5).map((sn) => getSiteDossierFromFirestore(sn).catch(() => null))
      )
    ).filter((d): d is NonNullable<typeof d> => d !== null);

    if (existingDossiers.length > 0) {
      agentTrace.push({
        tool: 'READ_SITE_DOSSIER',
        title: 'Odczyt Żywej Teczki JSON Budowy',
        detail: `Załadowano teczki dla ${existingDossiers.length} budów (${existingDossiers
          .map((d) => `${d.meta.siteName}: ${d.indeksMaterialow.length} mat., ${Object.keys(d.miesiace).length} mies.`)
          .join(' · ')})`,
        matchedCount: existingDossiers.length,
        durationMs: Math.max(1, Date.now() - tDossier),
        status: 'OK',
      });
    }

    const needsDocs = true;
    const [docsSnap, contextDocsSnap, expensesSnap] = await Promise.all([
      needsDocs ? adminDb.collection('fintable_documents').limit(450).get().catch(() => null) : Promise.resolve(null),
      adminDb.collection('fintable_context_documents').limit(200).get().catch(() => null),
      plan.includeSiteExpenses
        ? adminDb.collection('site_expenses').limit(300).get().catch(() => null)
        : Promise.resolve(null),
    ]);

    const rawDocs: IncomingDocumentRecord[] = [];
    if (docsSnap) {
      for (const d of docsSnap.docs) {
        const raw = d.data() as IncomingDocumentRecord;
        rawDocs.push({
          ...raw,
          meta: {
            ...raw.meta,
            documentId: raw.meta?.documentId || d.id,
          },
        });
      }
    }
    const allDocs = deduplicateIncomingDocuments(rawDocs);

    // 4a0. Umowy, aneksy, protokoły (fintable_context_documents) + nowe pola audytowe z rozliczeń i FV
    const tContracts = Date.now();
    const normSiteNames = new Set(siteNames.map((sn) => normalizePolishKey(sn)));
    const matchedContextIds = new Set<string>();
    for (const r of reports) {
      for (const cid of r.meta.contextDocIdsMatched ?? []) {
        if (cid) matchedContextIds.add(cid);
      }
    }
    const allContextDocs: ContextDocumentRecord[] = contextDocsSnap
      ? contextDocsSnap.docs.map((d) => {
          const raw = d.data() as ContextDocumentRecord;
          return { ...raw, meta: { ...raw.meta, documentId: raw.meta?.documentId || d.id } };
        })
      : [];
    const relevantContextDocs = allContextDocs.filter((cd) => {
      const cdSiteNorm = normalizePolishKey(
        cd.budowa?.przypisanaBudowa || cd.budowa?.surowyTekstZBudowy || ''
      );
      return normSiteNames.has(cdSiteNorm) || matchedContextIds.has(cd.meta.documentId);
    });
    const contractsSummary = summarizeContextDocsForSettlement(relevantContextDocs, 20).map(
      (summary, idx) => {
        const rawDoc = relevantContextDocs[idx];
        const blanks = rawDoc ? normalizeContractBlankFields(rawDoc) : [];
        return {
          ...summary,
          protocolPolicy: rawDoc ? getContractProtocolPolicy(rawDoc) : 'WARN',
          niewypelnionePolaCount: blanks.filter((b) => !String(b.value ?? '').trim()).length,
        };
      }
    );
    const contractProgressSummary = reports.flatMap((r) =>
      (r.postepUmow ?? []).map((cp) => ({
        raportId: r.id,
        budowa: r.meta.siteName,
        ...cp,
      }))
    );
    const protocolRemindersSummary = reports.flatMap((r) =>
      (r.przypomnieniaProtokolow ?? []).map((pr) => ({
        raportId: r.id,
        budowa: r.meta.siteName,
        dostawca: r.meta.supplierName,
        faktura: pr.invoiceNumber || null,
        wyjasnienie: pr.messagePl || pr.missingWzNumber || 'Brak protokołu odbioru',
      }))
    );
    const operationalWarningsSummary = reports.flatMap((r) =>
      (r.uwagiKontraktoweIHistoryczne ?? []).map((w) => ({
        raportId: r.id,
        budowa: r.meta.siteName,
        dostawca: r.meta.supplierName,
        rodzaj: w.kind,
        waznosc: w.severity,
        tytul: w.titlePl,
        szczegoly: w.detailPl,
        faktura: w.invoiceNumber || null,
        umowa: w.contractNumber || null,
      }))
    );
    const biuroMathApprovals = allDocs
      .filter((d) => {
        const acc = d.audytMatematyczny?.zaakceptowanoPrzezBiuro;
        if (!acc?.osoba) return false;
        const docSiteNorm = normalizePolishKey(
          String(d.polaDodatkowe?.przypisanaBudowa || '')
        );
        return settlementDocIds.has(d.meta.documentId) || normSiteNames.has(docSiteNorm);
      })
      .map((d) => ({
        documentId: d.meta.documentId,
        numer: d.dokument.numer || d.meta.documentId,
        dostawca: d.dostawca?.nazwa || 'Nieznany dostawca',
        osoba: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.osoba,
        rola: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.rola || null,
        czasIso: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.czasIso,
        notatka: d.audytMatematyczny!.zaakceptowanoPrzezBiuro!.notatka || null,
      }));
    agentTrace.push({
      tool: 'READ_CONTRACTS_AND_AUDITS',
      title: 'Umowy, protokoły i audyty rozliczeń',
      detail: `Umowy/protokoły: ${contractsSummary.length} · Postęp etapów: ${contractProgressSummary.length} · Przypomnienia o protokołach: ${protocolRemindersSummary.length} · Uwagi kontraktowe/cenowe: ${operationalWarningsSummary.length} · Akceptacje mat. Biura: ${biuroMathApprovals.length}`,
      matchedCount:
        contractsSummary.length +
        protocolRemindersSummary.length +
        operationalWarningsSummary.length +
        biuroMathApprovals.length,
      durationMs: Math.max(1, Date.now() - tContracts),
      status:
        operationalWarningsSummary.some((w) => w.waznosc === 'WARNING') ||
        protocolRemindersSummary.length > 0
          ? 'WARN'
          : 'OK',
    });

    // 4a. Agregacja kosztów
    const tCosts = Date.now();
    const costs = toolAggregateCosts(reports);
    agentTrace.push({
      tool: 'AGGREGATE_COSTS',
      title: 'Agregacja kosztów i materiałów',
      detail: `Rozliczenia: ${costs.totals.reportCount} · Dostawcy: ${costs.bySupplier.length} · Top pozycje: ${costs.topItems.length} · Suma netto: ${costs.totals.totalInvoiceNet.toFixed(2)} zł`,
      matchedCount: costs.totals.reportCount,
      durationMs: Math.max(1, Date.now() - tCosts),
      status: 'OK',
    });

    // 4b. Audyt podpisów
    const tSig = Date.now();
    const signatures = toolAuditSignatures(reports, allDocs);
    agentTrace.push({
      tool: 'AUDIT_SIGNATURES',
      title: 'Audyt podpisów (cyfrowe + fizyczne)',
      detail: `Faktury podpisane: ${signatures.signedInvoices}/${signatures.totalInvoices} (${signatures.signedPercentInvoices}%) · WZ podpisane: ${signatures.signedWz}/${signatures.totalWz}`,
      matchedCount: signatures.totalInvoices + signatures.totalWz,
      durationMs: Math.max(1, Date.now() - tSig),
      status: signatures.unsignedInvoices > 0 ? 'WARN' : 'OK',
    });

    // 4b2. Telemetria obiegu (kanały mobile vs web, SLA podpisu/rozliczenia, OCR)
    let workflowTelemetry = null;
    if (plan.runWorkflowTelemetry) {
      const tTel = Date.now();
      workflowTelemetry = toolAnalyzeWorkflowTelemetry(reports, allDocs);
      agentTrace.push({
        tool: 'WORKFLOW_TELEMETRY',
        title: 'Telemetria obiegu i SLA',
        detail: `Dok.: ${workflowTelemetry.totalDocsInBundle} · Mobile: ${workflowTelemetry.channels.mobileCount}, Web: ${workflowTelemetry.channels.webCount} · Śr. czas do podpisu: ${workflowTelemetry.sla.avgHoursUploadToSign ?? '—'} h`,
        matchedCount: workflowTelemetry.totalDocsInBundle,
        durationMs: Math.max(1, Date.now() - tTel),
        status: 'OK',
      });
    }

    // 4b3. Benchmark historyczny cen jednostkowych
    let historicalBenchmark = null;
    if (plan.runHistoricalBenchmark) {
      const tBench = Date.now();
      historicalBenchmark = toolBenchmarkAgainstHistory(reports, allDocs);
      agentTrace.push({
        tool: 'HISTORICAL_BENCHMARK',
        title: 'Benchmark historyczny cen',
        detail: `Przeanalizowano ${historicalBenchmark.historicalDocsAnalyzed} starszych dok. · Porównano ${historicalBenchmark.comparedLinesCount} poz. · Zmiany >=1%: ${historicalBenchmark.priceChanges.length}`,
        matchedCount: historicalBenchmark.priceChanges.length,
        durationMs: Math.max(1, Date.now() - tBench),
        status: historicalBenchmark.priceChanges.some((c) => c.direction === 'UP' && c.changePercent >= 5)
          ? 'WARN'
          : 'OK',
      });
    }

    // 4b4. Kontrola reguł zakupowych budowy (kontrolaZasadBudowy na FV/WZ w zbiorze)
    const tRules = Date.now();
    const siteRulesAudit = toolAuditSiteRules(reports, allDocs);
    agentTrace.push({
      tool: 'AUDIT_SITE_RULES',
      title: 'Kontrola reguł zakupowych budowy',
      detail:
        siteRulesAudit.violations.length > 0
          ? `Wykryto ${siteRulesAudit.violations.length} naruszeń (${siteRulesAudit.blocksCount} blokad, ${siteRulesAudit.warningsCount} ostrzeżeń) na ${siteRulesAudit.docsWithViolationsCount} dok.`
          : `Sprawdzono ${siteRulesAudit.checkedDocsCount} dok. — brak naruszeń reguł budowy.`,
      matchedCount: siteRulesAudit.violations.length,
      durationMs: Math.max(1, Date.now() - tRules),
      status:
        siteRulesAudit.blocksCount > 0
          ? 'ERROR'
          : siteRulesAudit.warningsCount > 0
            ? 'WARN'
            : 'OK',
    });

    // 4b5. Wskaźniki P2P (Aging 0-7/8-14/15-30/30+, Match rate / Human override rate, Rozdział ról)
    const tP2p = Date.now();
    const p2pKpis = toolAnalyzeP2pKpis(reports, allDocs);
    agentTrace.push({
      tool: 'P2P_KPIS',
      title: 'Wskaźniki P2P (Aging, Match Rate, Role)',
      detail: `Match rate AI: ${p2pKpis.matchRatePct}% (poprawki człowieka: ${p2pKpis.humanOverrideRatePct}%) · Otwarte >30 dni: ${p2pKpis.agingBuckets.days30Plus} dok. · Rozdział ról (ta sama osoba): ${p2pKpis.sodSamePersonCount} dok.`,
      matchedCount: p2pKpis.totalLines,
      durationMs: Math.max(1, Date.now() - tP2p),
      status:
        p2pKpis.agingBuckets.days30Plus > 0 || p2pKpis.humanOverrideRatePct > 25
          ? 'WARN'
          : 'OK',
    });

    // 4c. Pobieracz Danych (`executeSiteDataRetriever`)
    const pobieraczFindings: Array<{
      label: string;
      scope: ReportDataScope;
      output: SiteRetrieverOutput;
    }> = [];

    for (const pq of plan.pobieraczQueries.slice(0, 5)) {
      const tPob = Date.now();
      const output = toolQueryPobieracz(allDocs, {
        siteName: pq.siteName,
        monthKey,
        dataScope: pq.dataScope,
        itemKeywords: pq.itemKeywords,
        supplierQuery: pq.supplierQuery,
        settlementDocIds,
        maxRows: 40,
      });
      pobieraczFindings.push({ label: pq.label, scope: pq.dataScope, output });
      agentTrace.push({
        tool: 'RETRIEVE_SITE_DOCS',
        title: `Pobieracz: ${pq.label}`,
        detail: `Zakres: ${pq.dataScope} · Budowa: ${pq.siteName} · Słowa: [${pq.itemKeywords.join(', ')}] → znaleziono ${output.matchedLineCount} poz. w ${output.matchedDocCount} dok.`,
        matchedCount: output.matchedLineCount,
        durationMs: Math.max(1, Date.now() - tPob),
        status: 'OK',
      });
    }

    // 4d. Drobne wydatki z placu (site_expenses)
    let expensesFindings = null;
    if (plan.includeSiteExpenses && expensesSnap) {
      const tExp = Date.now();
      const expList: SiteExpenseLike[] = expensesSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          siteName: String(data.siteName || ''),
          title: String(data.title || ''),
          category: String(data.category || 'INNE'),
          amount: Number(data.amount ?? 0),
          date: String(data.date || data.createdAt || ''),
          notes: String(data.notes || ''),
        };
      });
      const adHocKeywords = plan.pobieraczQueries.flatMap((q) => q.itemKeywords);
      expensesFindings = toolSummarizeSiteExpenses(expList, {
        siteNames,
        monthKey,
        dataScope: adHocKeywords.length > 0 ? 'SITE_FULL_HISTORY' : 'MONTH_ALL_DOCS',
        keywords: adHocKeywords.length > 0 ? adHocKeywords : undefined,
      });
      agentTrace.push({
        tool: 'CHECK_SITE_EXPENSES',
        title: 'Drobne wydatki z placu (site_expenses)',
        detail: `Znaleziono ${expensesFindings.matchedCount} wydatków na łączną kwotę ${expensesFindings.totalAmount.toFixed(2)} zł`,
        matchedCount: expensesFindings.matchedCount,
        durationMs: Math.max(1, Date.now() - tExp),
        status: 'OK',
      });
    }

    // 5. FAZA 3: Kompozytor Raportu (Gemini składa bloki wizualne na zweryfikowanych danych)
    const tComp = Date.now();
    const auditExplanations = reports.flatMap((r) =>
      (r.wyjasnieniaAudytuAi ?? []).map((e) => ({
        raportId: r.id,
        budowa: r.meta.siteName,
        dostawca: r.meta.supplierName,
        pozycja: e.productName || null,
        faktura: e.invoiceNumber || null,
        werdykt: e.verdict || null,
        wyjasnienie: e.explanationPl,
        dodal: e.addedBy,
      }))
    );
    const verifiedToolBundle = {
      okres: monthKey,
      budowy: siteNames,
      schemat: {
        nazwa: activeSchema.name,
        styl: activeSchema.tone,
        wymagania: activeSchema.requirements,
      },
      polecenieAdHoc: adHocPrompt || null,
      koszty: costs,
      podpisy: {
        zasadaOcenyPodpisow:
          'Dla pakietów FV + WZ / dokumenty wspierające liczą się podpisy na WZ/dokumentach (faktura z KSeF nie musi mieć podpisu kierownika). Dokument oznaczony jako NIE_WYMAGA_PODPISU nie jest brakiem podpisu.',
        totalInvoices: signatures.totalInvoices,
        signedInvoices: signatures.signedInvoices,
        unsignedInvoices: signatures.unsignedInvoices,
        signedPercentInvoices: signatures.signedPercentInvoices,
        totalWz: signatures.totalWz,
        signedWz: signatures.signedWz,
        unsignedDocs: signatures.unsignedDocs.slice(0, 20),
      },
      wynikiPobieracza: pobieraczFindings.map((f) => ({
        tytul: f.label,
        zakres: f.scope,
        znalezionePozycje: f.output.matchedLineCount,
        znalezioneDokumenty: f.output.matchedDocCount,
        lacznieNetto: f.output.totalNet,
        pozycje: (f.output.lineItems ?? []).slice(0, 25),
      })),
      drobneWydatkiZPlacu: expensesFindings,
      telemetriaObiegu: workflowTelemetry,
      porownanieHistoryczne: historicalBenchmark,
      kontrolaRegulBudowy: siteRulesAudit,
      wskaznikiP2p: p2pKpis,
      wyjasnieniaAudytuBiura: auditExplanations,
      umowyIProtokoly: contractsSummary,
      postepUmow: contractProgressSummary,
      przypomnieniaProtokolow: protocolRemindersSummary,
      uwagiKontraktoweIHistoryczne: operationalWarningsSummary,
      akceptacjeMatematyczneBiura: biuroMathApprovals,
      wytyczneMozgu: plan.editorialFocus,
      teczkiBudow: existingDossiers.map((d) => ({
        budowa: d.meta.siteName,
        bilansCalkowity: d.bilansCalkowity,
        liczbaMiesiecy: Object.keys(d.miesiace).length,
        liczbaUmowIProtokolow: d.umowyIProtokoly?.length ?? 0,
        ostatnieWnioskiAi: d.wiedzaZRaportowAi.slice(0, 3),
        sekcjeDodatkowe: Object.values(d.sekcjeDodatkowe || {}).map((s) => ({
          klucz: s.taxonomyKey,
          nazwa: s.label,
          liczbaWpisow: s.entries.length,
          ostatnieWpisy: (s.entries || []).slice(0, 8).map((e) => ({
            tytul: e.title,
            podsumowanie: e.summary,
            ...(e.klasyfikacjaBramkarza
              ? { kategoriaBramkarza: e.klasyfikacjaBramkarza.categoryLabel }
              : {}),
            ...(e.extractedFields ? { dane: e.extractedFields } : {}),
          })),
        })),
      })),
    };

    const composerPrompt = `Jesteś Agentem Raportowcem w systemie PESAM / QDŁATY OS.
Twoje zadanie: złożyć profesjonalny, wizualny raport zarządczy po polsku dla Dyrektora i Szefa (Prezesa) w oparciu o WYŁĄCZNIE zweryfikowane dane z narzędzi poniżej.

ŻELAZNE ZASADY:
1. NIE wymyślaj żadnej liczby, kwoty, numeru dokumentu ani dostawcy — używaj wyłącznie danych z JSON poniżej.
2. Stosuj się do wymagań ze schematu użytkownika (\`schemat.wymagania\`), ewentualnego \`polecenieAdHoc\` oraz wytycznych redakcyjnych Mózgu (\`wytyczneMozgu\`).
3. Zawsze uwzględnij standardowy rdzeń KPI i kontroli podpisów ORAZ wpleć ciekawe wnioski operacyjne z \`telemetriaObiegu\` (np. udział wgrań z telefonu vs web, czasy SLA, najwolniej podpisywane dokumenty) i \`porownanieHistoryczne\` (zmiany cen względem wcześniejszych dostaw), jeśli są dostępne w danych.
4. Jeśli w danych występuje \`wyjasnieniaAudytuBiura\` (niepuste), MUSISZ je wyraźnie przywołać w raporcie (np. w \`CHECKLIST_AUDIT\`, \`CALLOUT_ALERT\` lub \`NARRATIVE\`), aby Dyrektor i Szef dokładnie widzieli, dlaczego dana rozbieżność została zweryfikowana i zaakceptowana przez Biuro.
5. Jeśli \`kontrolaRegulBudowy.violations\` zawiera naruszenia, MUSISZ je wyraźnie pokazać w \`CALLOUT_ALERT\` (CRITICAL dla BLOCK, WARNING dla WARNING) oraz w \`CHECKLIST_AUDIT\` z numerami dokumentów i nazwami pozycji.
6. Jeśli w danych występują \`umowyIProtokoly\`, \`postepUmow\`, \`przypomnieniaProtokolow\`, \`uwagiKontraktoweIHistoryczne\` lub \`akceptacjeMatematyczneBiura\`, uwzględnij je w raporcie (np. budżet/postęp etapów umów, terminy obowiązywania, gwarancję, kaucję gwarancyjną, kary umowne, rozliczenia zatwierdzone bez protokołu odbioru, ostrzeżenia o podwyżkach cen >5% względem historii oraz ręczne akceptacje matematyczne Biura).
7. Dobieraj najlepsze bloki wizualne:
   - \`KPI_GRID\` na górze (4–5 kluczowych liczb: Suma FV netto, WZ netto, Rabaty, Podpisane FV, Alerty).
   - \`NARRATIVE\` (krótkie podsumowanie zarządcze, kluczowe wnioski, 1 konkretna rekomendacja decyzyjna).
   - \`CHECKLIST_AUDIT\` dla kontroli podpisów i spełnienia wymagań schematu (status: "PASS" | "WARN" | "FAIL" | "INFO", z numerami dokumentów w \`evidenceDocs\`).
   - \`BAR_CHART\` lub \`PIE_CHART\` do porównania dostawców, budów lub kategorii materiałów (pole \`data\`: [{ label, value, secondaryValue?, secondaryLabel? }]).
   - \`DATA_TABLE\` do zestawienia materiałów, niepodpisanych faktur oraz wyników Pobieracza (np. znalezione regipsy z datą, dokumentem, ilością, wartością netto).
   - \`CALLOUT_ALERT\` gdy trzeba wyraźnie odpowiedzieć na pytanie ad-hoc (np. "TAK — znaleziono regipsy" albo "NIE — nie zamawiano regipsów") lub zwrócić uwagę na ryzyko.

ZWERYFIKOWANE DANE Z NARZĘDZI (JSON):
${JSON.stringify(verifiedToolBundle).slice(0, 28_000)}

Zwróć WYŁĄCZNIE poprawny obiekt JSON:
{
  "title": "Krótki tytuł raportu",
  "subtitle": "Podtytuł z okresem i budowami",
  "blocks": [
    {
      "id": "b1",
      "type": "KPI_GRID",
      "items": [{ "label": "Suma Faktur netto", "value": "123,45 zł", "tone": "indigo" }]
    },
    {
      "id": "b2",
      "type": "NARRATIVE",
      "title": "Podsumowanie zarządcze",
      "summary": "...",
      "bullets": ["..."],
      "recommendation": "..."
    },
    {
      "id": "b3",
      "type": "BAR_CHART",
      "title": "Koszty wg dostawców",
      "valueUnit": "zł",
      "data": [{ "label": "Dostawca", "value": 100.5 }]
    },
    {
      "id": "b4",
      "type": "DATA_TABLE",
      "title": "Szczegóły",
      "columns": [{ "key": "col1", "label": "Nazwa", "align": "left" }],
      "rows": [{ "col1": "wartość" }]
    },
    {
      "id": "b5",
      "type": "CHECKLIST_AUDIT",
      "title": "Kontrola wymagań",
      "items": [{ "label": "Podpisy na fakturach", "status": "PASS", "detail": "...", "evidenceDocs": [] }]
    },
    {
      "id": "b6",
      "type": "CALLOUT_ALERT",
      "title": "Wniosek",
      "severity": "SUCCESS",
      "message": "..."
    }
  ]
}`;

    let finalReport: GeneratedExecutiveReport | null = null;
    const composerErrors: string[] = [];

    for (const model of ['gemini-3.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-pro-preview']) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: composerPrompt,
          config: {
            temperature: 0.15,
            responseMimeType: 'application/json',
          },
        });
        const parsed = parseJsonObject(res.text || '');
        const rawBlocks = Array.isArray(parsed?.blocks) ? parsed!.blocks : [];
        const validBlocks = rawBlocks.filter(
          (b): b is ExecutiveReportBlock =>
            Boolean(b && typeof b === 'object' && VALID_BLOCK_TYPES.has(String((b as { type?: string }).type)))
        );
        if (!parsed || validBlocks.length === 0) {
          composerErrors.push(`${model}: brak poprawnych bloków JSON`);
          continue;
        }
        if (parsed && validBlocks.length > 0) {
          agentTrace.push({
            tool: 'COMPOSE_REPORT',
            title: `Kompozycja wizualna (${model})`,
            detail: `Złożono ${validBlocks.length} bloków raportu na bazie zweryfikowanych danych.`,
            matchedCount: validBlocks.length,
            durationMs: Math.max(1, Date.now() - tComp),
            status: 'OK',
          });
          finalReport = {
            id: `exec_${Date.now().toString(36)}`,
            generatedAtIso: new Date().toISOString(),
            generatedByUid: auth.actor.uid || undefined,
            generatedByName: auth.actor.name || auth.actor.email || undefined,
            modelUsed: model,
            title: String(parsed.title || `Raport Zarządczy: ${siteNames.join(', ')}`),
            subtitle: String(
              parsed.subtitle || `${activeSchema.name} · Okres: ${monthKey}`
            ),
            monthKey,
            siteNames,
            reportIds: reports.map((r) => r.id),
            schemaId: activeSchema.id,
            schemaName: activeSchema.name,
            adHocPrompt: adHocPrompt || null,
            blocks: validBlocks.map((b, idx) => ({ ...b, id: b.id || `blk_${idx + 1}` })),
            agentTrace,
          };
          break;
        }
      } catch (err) {
        composerErrors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (!finalReport) {
      agentTrace.push({
        tool: 'COMPOSE_REPORT',
        title: 'Kompozycja deterministyczna (fallback)',
        detail: `Model AI nie zwrócił bloków — użyto niezawodnego składu deterministycznego.${composerErrors.length > 0 ? ` (${composerErrors.join('; ')})` : ''}`,
        durationMs: Math.max(1, Date.now() - tComp),
        status: 'WARN',
      });
      finalReport = buildDeterministicFallbackReport({
        reports,
        signatures,
        costs,
        pobieraczFindings,
        expensesFindings,
        p2pKpis,
        schema: activeSchema,
        adHocPrompt,
        monthKey,
        generatedByUid: auth.actor.uid || undefined,
        generatedByName: auth.actor.name || auth.actor.email || undefined,
        agentTrace,
      });
    }

    if (saveToHistory) {
      await adminDb
        .collection(HISTORY_COLLECTION)
        .doc(sanitizeId(finalReport.id))
        .set(finalReport, { merge: true })
        .catch(() => {});
    }

    // Zaktualizuj Żywą Teczkę JSON każdej budowy objętej raportem (0 zł, fail-soft)
    const adHocCallout = adHocPrompt
      ? finalReport.blocks.find((b) => b.type === 'CALLOUT_ALERT')
      : undefined;
    for (const sn of siteNames.slice(0, 5)) {
      await appendSiteKnowledgeBlockInFirestore(sn, {
        timestampIso: finalReport.generatedAtIso,
        monthKey: finalReport.monthKey || finalReport.generatedAtIso.slice(0, 7),
        eventType: 'AI_REPORT_GENERATED',
        actor: auth.actor.name || auth.actor.email || 'Agent Raportowiec',
        summaryPl: `Wygenerowano raport AI „${finalReport.title}”${adHocPrompt ? ` (ad-hoc: „${adHocPrompt.slice(0, 90)}”)` : ''}.`,
        refs: { aiReportId: finalReport.id },
        payload: {
          modelUsed: finalReport.modelUsed,
          blocksCount: finalReport.blocks.length,
          ...(adHocPrompt ? { adHocPrompt } : {}),
        },
      }).catch(() => {});
      await refreshSiteDossierInFirestore(sn, {
        extraAiReport: finalReport,
        ...(adHocPrompt
          ? {
              customEntry: {
                sectionKeyOrLabel:
                  pobieraczFindings.length > 0 ? 'material_checks' : adHocPrompt.slice(0, 48),
                allowCreateNewSection: false,
                entry: {
                  source: 'AI_REPORT',
                  title: `Raport AI (ad-hoc): ${adHocPrompt.slice(0, 90)}`,
                  summary:
                    adHocCallout && adHocCallout.type === 'CALLOUT_ALERT'
                      ? adHocCallout.message
                      : `Wykonano sprawdzenie ad-hoc w raporcie „${finalReport.title}”.`,
                  monthKey,
                  evidenceDocs:
                    adHocCallout && adHocCallout.type === 'CALLOUT_ALERT'
                      ? adHocCallout.evidenceDocs
                      : undefined,
                  createdBy: auth.actor.name || auth.actor.email || 'Agent Raportowiec',
                },
              },
            }
          : {}),
      }).catch(() => {});
    }

    return NextResponse.json(
      { success: true, report: finalReport },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/report-agent POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd generowania raportu przez Agenta Raportowca.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
