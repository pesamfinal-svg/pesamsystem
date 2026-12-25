// src/lib/fintable/reportToolsEngine.ts
//
// Deterministyczne narzędzia dla Agenta Raportowca (0 zł AI, zero halucynacji liczbowych):
// - audyt podpisów na fakturach i WZ występujących w rozliczeniach,
// - agregacja kosztów wg dostawców, kategorii materiałów, budów i top pozycji,
// - wrapper na istniejący Pobieracz Danych (`executeSiteDataRetriever` z `siteAuditSkills.ts`),
// - podsumowanie drobnych wydatków `site_expenses`,
// - domyślny schemat raportu oraz bezpieczny fallback raportu z blokami wizualnymi.

import { parsePolishNumber } from './mathEngine';
import { executeSiteDataRetriever, type SiteRetrieverOutput } from './siteAuditSkills';
import type {
  DocumentType,
  ExecutiveReportBlock,
  ExecutiveReportSchema,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  ReportAgentToolTrace,
  ReportDataScope,
  SettlementReportRecord,
} from './types';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DocSignatureStatus {
  signed: boolean;
  method: 'DIGITAL' | 'PHYSICAL_VERIFIED' | 'PHYSICAL_DETECTED' | 'NONE';
  signedBy: string | null;
  notRequired?: boolean;
  pendingDecision?: boolean;
  pendingPhysicalReview?: boolean;
  reason?: string;
}

export function extractDocSignatureStatus(doc: IncomingDocumentRecord): DocSignatureStatus {
  const digital = doc.obiegPodpisow?.status;
  if (digital === 'NIE_WYMAGA_PODPISU') {
    return {
      signed: true,
      notRequired: true,
      method: 'DIGITAL',
      signedBy: doc.obiegPodpisow?.decyzjaPrzez?.osoba
        ? `Nie wymaga (${doc.obiegPodpisow.decyzjaPrzez.osoba})`
        : 'Nie wymaga podpisu',
      reason: doc.obiegPodpisow?.powodBrakuWymogu,
    };
  }
  if (digital === 'DO_DECYZJI_BIURA') {
    return {
      signed: false,
      pendingDecision: true,
      method: 'NONE',
      signedBy: null,
    };
  }
  if (digital === 'PODPISANY_AUTOMATYCZNIE' || digital === 'PODPISANY_RECZNIE') {
    return {
      signed: true,
      method: 'DIGITAL',
      signedBy: doc.obiegPodpisow?.podpisal || 'System / Podpis cyfrowy',
    };
  }

  if (doc.weryfikacjaPodpisuFizycznego?.status === 'DOPASOWANO_DO_PRACOWNIKA') {
    return {
      signed: true,
      method: 'PHYSICAL_VERIFIED',
      signedBy: doc.weryfikacjaPodpisuFizycznego.pracownikNazwa || 'Zweryfikowany podpis',
    };
  }

  const matchedPhysical = Array.isArray(doc.fizycznePodpisy)
    ? doc.fizycznePodpisy.find((p) => p.status === 'DOPASOWANO_DO_PRACOWNIKA')
    : undefined;
  if (matchedPhysical) {
    return {
      signed: true,
      method: 'PHYSICAL_VERIFIED',
      signedBy: matchedPhysical.pracownikNazwa || 'Zweryfikowany podpis',
    };
  }

  const pendingPhysicalReview =
    doc.weryfikacjaPodpisuFizycznego?.status === 'OCZEKUJE_NA_ZATWIERDZENIE' ||
    (Array.isArray(doc.fizycznePodpisy) &&
      doc.fizycznePodpisy.some((p) => p.status === 'OCZEKUJE_NA_ZATWIERDZENIE'));

  const anyPhysical =
    (doc.weryfikacjaPodpisuFizycznego &&
      doc.weryfikacjaPodpisuFizycznego.status !== 'ODRZUCONO_PODPIS') ||
    (Array.isArray(doc.fizycznePodpisy) &&
      doc.fizycznePodpisy.some((p) => p.status !== 'ODRZUCONO_PODPIS'));

  if (anyPhysical) {
    return {
      signed: false,
      method: 'PHYSICAL_DETECTED',
      signedBy: null,
      ...(pendingPhysicalReview ? { pendingPhysicalReview: true } : {}),
    };
  }

  return {
    signed: false,
    method: 'NONE',
    signedBy: null,
  };
}

export interface AuditedDocumentEntry {
  documentId: string;
  documentNumber: string;
  docType: DocumentType | 'NIEZNANY';
  supplierName: string;
  siteName: string;
  issueDate: string;
  totalNet: number | null;
  signed: boolean;
  method: DocSignatureStatus['method'] | 'NOT_FOUND';
  signedBy: string | null;
}

export interface SignaturesAuditResult {
  totalInvoices: number;
  signedInvoices: number;
  unsignedInvoices: number;
  totalWz: number;
  signedWz: number;
  unsignedWz: number;
  missingFromDbCount: number;
  signedPercentInvoices: number;
  allSigned: boolean;
  unsignedDocs: AuditedDocumentEntry[];
  signedDocs: AuditedDocumentEntry[];
  missingDocNumbers: string[];
}

export function toolAuditSignatures(
  reports: SettlementReportRecord[],
  allDocs: IncomingDocumentRecord[]
): SignaturesAuditResult {
  const byId = new Map<string, IncomingDocumentRecord>();
  for (const d of allDocs) {
    if (d?.meta?.documentId) {
      byId.set(d.meta.documentId, d);
    }
  }

  const seen = new Set<string>();
  const signedDocs: AuditedDocumentEntry[] = [];
  const unsignedDocs: AuditedDocumentEntry[] = [];
  const missingDocNumbers: string[] = [];

  let totalInvoices = 0;
  let signedInvoices = 0;
  let totalWz = 0;
  let signedWz = 0;

  for (const rep of reports) {
    const siteName = rep.meta.siteName;
    const supplierName = rep.meta.supplierName;

    const invIds = rep.meta.invoiceIds ?? [];
    const invNums = rep.meta.invoiceNumbers ?? [];
    invIds.forEach((docId, idx) => {
      if (seen.has(docId)) return;
      seen.add(docId);
      totalInvoices += 1;

      const doc = byId.get(docId);
      if (!doc) {
        const docNum = invNums[idx] || docId;
        missingDocNumbers.push(docNum);
        unsignedDocs.push({
          documentId: docId,
          documentNumber: docNum,
          docType: 'FAKTURA_VAT',
          supplierName,
          siteName,
          issueDate: rep.createdAtIso.slice(0, 10),
          totalNet: null,
          signed: false,
          method: 'NOT_FOUND',
          signedBy: null,
        });
        return;
      }

      const sig = extractDocSignatureStatus(doc);
      const entry: AuditedDocumentEntry = {
        documentId: docId,
        documentNumber: doc.dokument.numer || invNums[idx] || docId,
        docType: doc.dokument.typ,
        supplierName: doc.dostawca.nazwa || supplierName,
        siteName,
        issueDate: (doc.dokument.dataWystawienia || '').slice(0, 10),
        totalNet: doc.podsumowanie?.razemNetto ?? null,
        signed: sig.signed,
        method: sig.method,
        signedBy: sig.signedBy,
      };
      if (sig.signed) {
        signedInvoices += 1;
        signedDocs.push(entry);
      } else {
        unsignedDocs.push(entry);
      }
    });

    const wzIds = [...(rep.meta.wzIdsMatched ?? []), ...(rep.meta.wzIdsUnmatched ?? [])];
    const wzNums = [...(rep.meta.wzNumbersMatched ?? []), ...(rep.meta.wzNumbersUnmatched ?? [])];
    wzIds.forEach((docId, idx) => {
      if (seen.has(docId)) return;
      seen.add(docId);
      totalWz += 1;

      const doc = byId.get(docId);
      if (!doc) {
        const docNum = wzNums[idx] || docId;
        missingDocNumbers.push(docNum);
        unsignedDocs.push({
          documentId: docId,
          documentNumber: docNum,
          docType: 'WZ',
          supplierName,
          siteName,
          issueDate: rep.createdAtIso.slice(0, 10),
          totalNet: null,
          signed: false,
          method: 'NOT_FOUND',
          signedBy: null,
        });
        return;
      }

      const sig = extractDocSignatureStatus(doc);
      const entry: AuditedDocumentEntry = {
        documentId: docId,
        documentNumber: doc.dokument.numer || wzNums[idx] || docId,
        docType: doc.dokument.typ,
        supplierName: doc.dostawca.nazwa || supplierName,
        siteName,
        issueDate: (doc.dokument.dataWystawienia || '').slice(0, 10),
        totalNet: doc.podsumowanie?.razemNetto ?? null,
        signed: sig.signed,
        method: sig.method,
        signedBy: sig.signedBy,
      };
      if (sig.signed) {
        signedWz += 1;
        signedDocs.push(entry);
      } else {
        unsignedDocs.push(entry);
      }
    });
  }

  const unsignedInvoices = totalInvoices - signedInvoices;
  const unsignedWz = totalWz - signedWz;
  const signedPercentInvoices =
    totalInvoices > 0 ? Math.round((signedInvoices / totalInvoices) * 100) : 100;

  return {
    totalInvoices,
    signedInvoices,
    unsignedInvoices,
    totalWz,
    signedWz,
    unsignedWz,
    missingFromDbCount: missingDocNumbers.length,
    signedPercentInvoices,
    allSigned: unsignedInvoices === 0 && missingDocNumbers.length === 0,
    unsignedDocs,
    signedDocs,
    missingDocNumbers,
  };
}

export interface CostAggregationResult {
  totals: {
    reportCount: number;
    totalInvoiceNet: number;
    totalWzMatchedNet: number;
    totalDiscountSavedNet: number;
    totalAlerts: number;
  };
  bySupplier: Array<{
    supplierName: string;
    invoiceNet: number;
    wzMatchedNet: number;
    discountSavedNet: number;
    reportCount: number;
    alertsCount: number;
  }>;
  byMaterialCategory: Array<{
    category: string;
    net: number;
    itemCount: number;
  }>;
  bySite: Array<{
    siteName: string;
    invoiceNet: number;
    wzMatchedNet: number;
    discountSavedNet: number;
    reportCount: number;
    alertsCount: number;
  }>;
  topItems: Array<{
    productName: string;
    totalQuantity: number;
    unit: string;
    totalNet: number;
    occurrences: number;
    suppliers: string[];
  }>;
}

export function toolAggregateCosts(reports: SettlementReportRecord[]): CostAggregationResult {
  let totalInvoiceNet = 0;
  let totalWzMatchedNet = 0;
  let totalDiscountSavedNet = 0;
  let totalAlerts = 0;

  const supplierMap = new Map<
    string,
    {
      supplierName: string;
      invoiceNet: number;
      wzMatchedNet: number;
      discountSavedNet: number;
      reportCount: number;
      alertsCount: number;
    }
  >();
  const siteMap = new Map<
    string,
    {
      siteName: string;
      invoiceNet: number;
      wzMatchedNet: number;
      discountSavedNet: number;
      reportCount: number;
      alertsCount: number;
    }
  >();
  const catMap = new Map<string, { category: string; net: number; itemCount: number }>();
  const itemMap = new Map<
    string,
    {
      productName: string;
      totalQuantity: number;
      unit: string;
      totalNet: number;
      occurrences: number;
      suppliers: Set<string>;
    }
  >();

  for (const rep of reports) {
    const invNet = Number(rep.bilans?.sumaFakturNetto ?? 0);
    const wzNet = Number(rep.bilans?.sumaSparowanychWzNetto ?? 0);
    const discNet = Number(rep.bilans?.zaoszczedzonyRabatNetto ?? 0);
    const alerts = Number(rep.kategoryzacja?.liczbaProblemow ?? 0);

    totalInvoiceNet = round2(totalInvoiceNet + invNet);
    totalWzMatchedNet = round2(totalWzMatchedNet + wzNet);
    totalDiscountSavedNet = round2(totalDiscountSavedNet + discNet);
    totalAlerts += alerts;

    const supName = rep.meta.supplierName || 'Nieznany dostawca';
    const supEntry = supplierMap.get(supName) ?? {
      supplierName: supName,
      invoiceNet: 0,
      wzMatchedNet: 0,
      discountSavedNet: 0,
      reportCount: 0,
      alertsCount: 0,
    };
    supEntry.invoiceNet = round2(supEntry.invoiceNet + invNet);
    supEntry.wzMatchedNet = round2(supEntry.wzMatchedNet + wzNet);
    supEntry.discountSavedNet = round2(supEntry.discountSavedNet + discNet);
    supEntry.reportCount += 1;
    supEntry.alertsCount += alerts;
    supplierMap.set(supName, supEntry);

    const siteName = rep.meta.siteName || 'Nieprzypisana';
    const siteEntry = siteMap.get(siteName) ?? {
      siteName,
      invoiceNet: 0,
      wzMatchedNet: 0,
      discountSavedNet: 0,
      reportCount: 0,
      alertsCount: 0,
    };
    siteEntry.invoiceNet = round2(siteEntry.invoiceNet + invNet);
    siteEntry.wzMatchedNet = round2(siteEntry.wzMatchedNet + wzNet);
    siteEntry.discountSavedNet = round2(siteEntry.discountSavedNet + discNet);
    siteEntry.reportCount += 1;
    siteEntry.alertsCount += alerts;
    siteMap.set(siteName, siteEntry);

    for (const cat of rep.kategoryzacja?.kategorieMaterialow ?? []) {
      const key = cat.kategoria || 'Materiały budowlane (ogólne)';
      const prev = catMap.get(key) ?? { category: key, net: 0, itemCount: 0 };
      prev.net = round2(prev.net + Number(cat.sumaNetto ?? 0));
      prev.itemCount += Number(cat.liczbaPozycji ?? 0);
      catMap.set(key, prev);
    }

    for (const line of rep.powiazaniaPozycji ?? []) {
      const norm = normalizeKey(line.invoiceProductName);
      if (!norm) continue;
      const prev = itemMap.get(norm) ?? {
        productName: line.invoiceProductName,
        totalQuantity: 0,
        unit: line.invoiceUnit || 'szt.',
        totalNet: 0,
        occurrences: 0,
        suppliers: new Set<string>(),
      };
      prev.totalQuantity = round2(prev.totalQuantity + Number(line.invoiceQuantity ?? 0));
      prev.totalNet = round2(prev.totalNet + Number(line.invoiceNetValue ?? 0));
      prev.occurrences += 1;
      prev.suppliers.add(supName);
      itemMap.set(norm, prev);
    }
  }

  return {
    totals: {
      reportCount: reports.length,
      totalInvoiceNet,
      totalWzMatchedNet,
      totalDiscountSavedNet,
      totalAlerts,
    },
    bySupplier: Array.from(supplierMap.values()).sort((a, b) => b.invoiceNet - a.invoiceNet),
    byMaterialCategory: Array.from(catMap.values()).sort((a, b) => b.net - a.net),
    bySite: Array.from(siteMap.values()).sort((a, b) => b.invoiceNet - a.invoiceNet),
    topItems: Array.from(itemMap.values())
      .map((i) => ({
        productName: i.productName,
        totalQuantity: i.totalQuantity,
        unit: i.unit,
        totalNet: i.totalNet,
        occurrences: i.occurrences,
        suppliers: Array.from(i.suppliers),
      }))
      .sort((a, b) => b.totalNet - a.totalNet)
      .slice(0, 15),
  };
}

export function toolQueryPobieracz(
  allDocs: IncomingDocumentRecord[],
  params: {
    siteName: string;
    monthKey?: string;
    dataScope: ReportDataScope;
    itemKeywords?: string[];
    supplierQuery?: string;
    docTypes?: DocumentType[];
    settlementDocIds?: Set<string>;
    maxRows?: number;
  }
): SiteRetrieverOutput {
  const {
    siteName,
    monthKey,
    dataScope,
    itemKeywords,
    supplierQuery,
    docTypes,
    settlementDocIds,
    maxRows = 50,
  } = params;

  const sourceDocs =
    dataScope === 'CURRENT_SETTLEMENT' && settlementDocIds && settlementDocIds.size > 0
      ? allDocs.filter((d) => settlementDocIds.has(d.meta?.documentId))
      : allDocs;

  const hasKeywords = Array.isArray(itemKeywords) && itemKeywords.length > 0;
  const effectiveMonthKey =
    dataScope === 'MONTH_ALL_DOCS' && monthKey && /^\d{4}-\d{2}$/.test(monthKey)
      ? monthKey
      : undefined;

  return executeSiteDataRetriever(sourceDocs, {
    siteName: siteName || 'ALL',
    datePreset: 'ALL',
    ...(effectiveMonthKey ? { monthKey: effectiveMonthKey } : {}),
    ...(docTypes && docTypes.length > 0 ? { docTypes } : {}),
    ...(supplierQuery ? { supplierQuery } : {}),
    ...(hasKeywords ? { itemKeywords } : {}),
    projection: hasKeywords ? 'LINE_ITEMS' : 'HEADERS_ONLY',
    maxRows,
  });
}

export interface SiteExpenseLike {
  id: string;
  siteName?: string;
  title?: string;
  category?: string;
  amount?: number;
  date?: string;
  notes?: string;
}

export interface SiteExpensesSummaryResult {
  matchedCount: number;
  totalAmount: number;
  items: Array<{
    id: string;
    siteName: string;
    date: string;
    title: string;
    category: string;
    amount: number;
  }>;
}

export function toolSummarizeSiteExpenses(
  expenses: SiteExpenseLike[],
  params: {
    siteNames: string[];
    monthKey?: string;
    dataScope: ReportDataScope;
    keywords?: string[];
  }
): SiteExpensesSummaryResult {
  const siteNormSet = new Set(
    params.siteNames
      .map((s) => normalizeKey(s))
      .filter((s) => s && s !== 'all')
  );
  const kwNorm = (params.keywords ?? []).map((k) => normalizeKey(k)).filter(Boolean);
  const applyMonth =
    params.dataScope === 'MONTH_ALL_DOCS' &&
    Boolean(params.monthKey && /^\d{4}-\d{2}$/.test(params.monthKey));

  const matched: SiteExpensesSummaryResult['items'] = [];
  let totalAmount = 0;

  for (const exp of expenses) {
    const sName = String(exp.siteName || 'Nieprzypisana');
    if (siteNormSet.size > 0 && !siteNormSet.has(normalizeKey(sName))) {
      continue;
    }

    const dateStr = String(exp.date || '').slice(0, 10);
    if (applyMonth && params.monthKey && !dateStr.startsWith(params.monthKey)) {
      continue;
    }

    if (kwNorm.length > 0) {
      const hay = normalizeKey(`${exp.title || ''} ${exp.category || ''} ${exp.notes || ''}`);
      if (!kwNorm.some((kw) => hay.includes(kw))) {
        continue;
      }
    }

    const amount = round2(Number(exp.amount ?? 0));
    totalAmount = round2(totalAmount + amount);
    matched.push({
      id: exp.id,
      siteName: sName,
      date: dateStr,
      title: String(exp.title || 'Wydatek'),
      category: String(exp.category || 'INNE'),
      amount,
    });
  }

  matched.sort((a, b) => b.date.localeCompare(a.date));
  return {
    matchedCount: matched.length,
    totalAmount,
    items: matched.slice(0, 40),
  };
}

export function buildDefaultReportSchema(
  ownerUid: string,
  ownerName: string
): ExecutiveReportSchema {
  const nowIso = new Date().toISOString();
  return {
    id: 'default_executive_schema',
    ownerUid,
    ownerName,
    name: 'Standardowy Raport Zarządczy',
    description:
      'Domyślny schemat sprawdzający podpisy na fakturach, rozkład kosztów wg dostawców, tabelę materiałów oraz rabaty i alerty.',
    scope: 'ALL_SITES',
    siteNames: [],
    isDefault: true,
    tone: 'CONCISE',
    requirements: [
      {
        id: 'req_signatures',
        title: 'Kontrola podpisów na fakturach i WZ',
        kind: 'CHECK_SIGNATURES',
        preferredVisual: 'CHECKLIST_AUDIT',
        dataScope: 'CURRENT_SETTLEMENT',
        instructions: 'Sprawdź, czy wszystkie faktury w rozliczeniach mają podpis cyfrowy lub fizyczny.',
      },
      {
        id: 'req_suppliers',
        title: 'Podział kosztów wg dostawców',
        kind: 'COST_BY_SUPPLIER',
        preferredVisual: 'BAR_CHART',
        dataScope: 'CURRENT_SETTLEMENT',
        instructions: 'Pokaż wartości faktur netto dla poszczególnych dostawców na wykresie słupkowym.',
      },
      {
        id: 'req_materials',
        title: 'Struktura materiałów i top pozycje',
        kind: 'COST_BY_MATERIAL',
        preferredVisual: 'DATA_TABLE',
        dataScope: 'CURRENT_SETTLEMENT',
        instructions: 'Zestaw główne kategorie oraz najdroższe zakupione materiały w tabeli.',
      },
      {
        id: 'req_alerts',
        title: 'Rabaty i wykryte alerty WZ ↔ FV',
        kind: 'DISCOUNTS_AND_ALERTS',
        preferredVisual: 'AUTO',
        dataScope: 'CURRENT_SETTLEMENT',
        instructions: 'Podsumuj oszczędności z rabatów oraz wskaż ewentualne rozbieżności lub brakujące WZ.',
      },
    ],
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdByModel: 'system-default',
  };
}

export function buildDeterministicFallbackReport(params: {
  reports: SettlementReportRecord[];
  signatures: SignaturesAuditResult;
  costs: CostAggregationResult;
  pobieraczFindings: Array<{ label: string; scope: ReportDataScope; output: SiteRetrieverOutput }>;
  expensesFindings?: SiteExpensesSummaryResult | null;
  p2pKpis?: P2pKpisAuditResult | null;
  schema?: ExecutiveReportSchema | null;
  adHocPrompt?: string | null;
  monthKey?: string;
  generatedByUid?: string;
  generatedByName?: string;
  agentTrace: ReportAgentToolTrace[];
}): GeneratedExecutiveReport {
  const {
    reports,
    signatures,
    costs,
    pobieraczFindings,
    expensesFindings,
    p2pKpis,
    schema,
    adHocPrompt,
    monthKey,
    generatedByUid,
    generatedByName,
    agentTrace,
  } = params;

  const siteNames = Array.from(new Set(reports.map((r) => r.meta.siteName).filter(Boolean)));
  const fmtPln = (v: number) =>
    `${v.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;

  const blocks: ExecutiveReportBlock[] = [
    {
      id: 'blk_kpi',
      type: 'KPI_GRID',
      items: [
        {
          label: 'Suma Faktur netto',
          value: fmtPln(costs.totals.totalInvoiceNet),
          sublabel: `${costs.totals.reportCount} rozliczeń`,
          tone: 'indigo',
        },
        {
          label: 'Sparowane WZ netto',
          value: fmtPln(costs.totals.totalWzMatchedNet),
          tone: 'neutral',
        },
        {
          label: 'Zaoszczędzone rabaty',
          value: fmtPln(costs.totals.totalDiscountSavedNet),
          tone: costs.totals.totalDiscountSavedNet > 0 ? 'emerald' : 'neutral',
        },
        {
          label: 'Podpisane faktury',
          value: `${signatures.signedInvoices} / ${signatures.totalInvoices}`,
          sublabel: `${signatures.signedPercentInvoices}% kompletności`,
          tone: signatures.allSigned ? 'emerald' : 'amber',
        },
        {
          label: 'Alerty / Braki',
          value: String(costs.totals.totalAlerts),
          tone: costs.totals.totalAlerts > 0 ? 'rose' : 'emerald',
        },
      ],
    },
    {
      id: 'blk_narrative',
      type: 'NARRATIVE',
      title: 'Podsumowanie zarządcze',
      summary:
        reports.length === 0
          ? 'Brak wybranych rozliczeń do analizy.'
          : `Zestawienie obejmuje ${costs.totals.reportCount} rozliczeń (${siteNames.join(', ')}) na łączną kwotę ${fmtPln(costs.totals.totalInvoiceNet)} netto. Oszczędność z rabatów względem WZ wyniosła ${fmtPln(costs.totals.totalDiscountSavedNet)} netto. Podpisanych faktur: ${signatures.signedInvoices} z ${signatures.totalInvoices}.`,
      bullets: [
        costs.bySupplier.length > 0
          ? `Największy dostawca: ${costs.bySupplier[0].supplierName} (${fmtPln(costs.bySupplier[0].invoiceNet)} netto).`
          : 'Brak danych o dostawcach.',
        signatures.unsignedInvoices > 0
          ? `Uwaga: ${signatures.unsignedInvoices} faktur nie posiada jeszcze potwierdzonego podpisu.`
          : 'Wszystkie faktury w wybranych rozliczeniach są podpisane.',
      ],
      recommendation:
        costs.totals.totalAlerts > 0 || signatures.unsignedInvoices > 0
          ? 'Zweryfikuj niepodpisane faktury oraz alerty cenowe/WZ przed ostatecznym zatwierdzeniem wypłaty.'
          : 'Rozliczenia są spójne finansowo — rekomendowane zatwierdzenie.',
    },
  ];

  // Checklista podpisów
  const sigItems: Array<{
    label: string;
    status: 'PASS' | 'WARN' | 'FAIL' | 'INFO';
    detail: string;
    evidenceDocs?: string[];
  }> = [
    {
      label: 'Podpisy na fakturach',
      status: signatures.unsignedInvoices === 0 ? 'PASS' : 'WARN',
      detail:
        signatures.totalInvoices === 0
          ? 'Brak faktur powiązanych w wybranych rozliczeniach.'
          : `Podpisane: ${signatures.signedInvoices}/${signatures.totalInvoices} (${signatures.signedPercentInvoices}%).`,
      evidenceDocs: signatures.unsignedDocs
        .filter((d) => d.docType === 'FAKTURA_VAT' || d.docType === 'FAKTURA_ZALICZKOWA')
        .map((d) => d.documentNumber)
        .slice(0, 10),
    },
    {
      label: 'Podpisy na dokumentach WZ',
      status: signatures.unsignedWz === 0 ? 'PASS' : 'INFO',
      detail:
        signatures.totalWz === 0
          ? 'Brak dokumentów WZ w zestawie.'
          : `Podpisane WZ: ${signatures.signedWz}/${signatures.totalWz}.`,
    },
    {
      label: 'Spójność kwotowa WZ ↔ FV',
      status: costs.totals.totalAlerts === 0 ? 'PASS' : 'FAIL',
      detail:
        costs.totals.totalAlerts === 0
          ? 'Brak alertów cenowych i brakujących dokumentów WZ.'
          : `Wykryto ${costs.totals.totalAlerts} alertów wymagających weryfikacji.`,
    },
    ...(p2pKpis
      ? [
          {
            label: `Skuteczność dopasowań AI (Match rate: ${p2pKpis.matchRatePct}%)`,
            status: (p2pKpis.humanOverrideRatePct > 25 ? 'WARN' : 'PASS') as 'WARN' | 'PASS',
            detail: `Auto: ${p2pKpis.autoMatchedLines}/${p2pKpis.totalLines} poz. · Poprawki człowieka: ${p2pKpis.humanOverrideLines} (${p2pKpis.humanOverrideRatePct}%) · Korekty Dyrektora: ${p2pKpis.directorOverrideCount}.`,
          },
          {
            label: `Wiek otwartych dokumentów (Aging >30 dni: ${p2pKpis.agingBuckets.days30Plus})`,
            status: (p2pKpis.agingBuckets.days30Plus > 0 ? 'WARN' : 'PASS') as 'WARN' | 'PASS',
            detail: `0–7 dni: ${p2pKpis.agingBuckets.days0_7} · 8–14 dni: ${p2pKpis.agingBuckets.days8_14} · 15–30 dni: ${p2pKpis.agingBuckets.days15_30} · 30+ dni: ${p2pKpis.agingBuckets.days30Plus}.`,
          },
          {
            label: 'Rozdział ról (Segregation of duties)',
            status: (p2pKpis.sodSamePersonCount > 0 ? 'INFO' : 'PASS') as 'INFO' | 'PASS',
            detail:
              p2pKpis.sodSamePersonCount > 0
                ? `${p2pKpis.sodSamePersonCount} dok. wgrane i zatwierdzone przez tę samą osobę (${p2pKpis.sodSamePersonNames.join(', ')}).`
                : 'Rozdział ról zachowany (inne osoby wgrywały i zatwierdzały dokumenty).',
          },
        ]
      : []),
  ];
  blocks.push({
    id: 'blk_checklist',
    type: 'CHECKLIST_AUDIT',
    title: 'Kontrola wymagań i podpisów',
    items: sigItems,
  });

  // Wykres dostawców
  if (costs.bySupplier.length > 0) {
    blocks.push({
      id: 'blk_suppliers_bar',
      type: 'BAR_CHART',
      title: 'Koszty netto wg dostawców',
      subtitle: 'Wartość faktur netto oraz sparowanych WZ (PLN)',
      valueUnit: 'zł',
      data: costs.bySupplier.slice(0, 10).map((s) => ({
        label: s.supplierName,
        value: s.invoiceNet,
        secondaryValue: s.wzMatchedNet,
        secondaryLabel: 'WZ netto',
      })),
    });
  }

  // Tabela kategorii lub pozycji materiałów
  if (costs.topItems.length > 0) {
    blocks.push({
      id: 'blk_items_table',
      type: 'DATA_TABLE',
      title: 'Zestawienie najważniejszych materiałów',
      subtitle: 'Agregacja pozycji z faktur w wybranych rozliczeniach',
      columns: [
        { key: 'productName', label: 'Materiał / Pozycja', align: 'left' },
        { key: 'quantity', label: 'Ilość', align: 'right' },
        { key: 'unit', label: 'J.m.', align: 'center' },
        { key: 'totalNet', label: 'Wartość netto (zł)', align: 'right' },
        { key: 'supplier', label: 'Dostawca', align: 'left' },
      ],
      rows: costs.topItems.slice(0, 12).map((item) => ({
        productName: item.productName,
        quantity: item.totalQuantity,
        unit: item.unit,
        totalNet: item.totalNet,
        supplier: item.suppliers.join(', '),
      })),
    });
  }

  // Wyniki Pobieracza dla słów kluczowych / zapytań ad-hoc
  for (let i = 0; i < pobieraczFindings.length; i += 1) {
    const f = pobieraczFindings[i];
    const items = f.output.lineItems ?? [];
    if (items.length === 0) {
      blocks.push({
        id: `blk_pobieracz_${i}`,
        type: 'CALLOUT_ALERT',
        title: `Pobieracz: ${f.label}`,
        severity: 'INFO',
        message: `Nie znaleziono pasujących pozycji w zakresie "${f.scope}" (przeszukano wg słów kluczowych: ${(f.output.querySpec.itemKeywords ?? []).join(', ') || 'wszystkie'}).`,
      });
    } else {
      blocks.push({
        id: `blk_pobieracz_${i}`,
        type: 'DATA_TABLE',
        title: `Pobieracz: ${f.label} (${items.length} poz.)`,
        subtitle: `Zakres: ${f.scope} · Łącznie netto: ${fmtPln(f.output.totalNet)}`,
        columns: [
          { key: 'date', label: 'Data', align: 'left' },
          { key: 'docNo', label: 'Dokument', align: 'left' },
          { key: 'supplier', label: 'Dostawca', align: 'left' },
          { key: 'product', label: 'Pozycja', align: 'left' },
          { key: 'qty', label: 'Ilość', align: 'right' },
          { key: 'net', label: 'Netto (zł)', align: 'right' },
        ],
        rows: items.slice(0, 20).map((row) => ({
          date: row.issueDate,
          docNo: row.documentNumber,
          supplier: row.supplierName,
          product: row.productName,
          qty: `${row.quantity ?? '—'} ${row.unit}`,
          net: row.netValue ?? 0,
        })),
      });
    }
  }

  if (expensesFindings && expensesFindings.matchedCount > 0) {
    blocks.push({
      id: 'blk_site_expenses',
      type: 'DATA_TABLE',
      title: `Drobne wydatki z placu (${expensesFindings.matchedCount} poz.)`,
      subtitle: `Łącznie: ${fmtPln(expensesFindings.totalAmount)}`,
      columns: [
        { key: 'date', label: 'Data', align: 'left' },
        { key: 'site', label: 'Budowa', align: 'left' },
        { key: 'title', label: 'Tytuł', align: 'left' },
        { key: 'category', label: 'Kategoria', align: 'left' },
        { key: 'amount', label: 'Kwota (zł)', align: 'right' },
      ],
      rows: expensesFindings.items.slice(0, 15).map((e) => ({
        date: e.date,
        site: e.siteName,
        title: e.title,
        category: e.category,
        amount: e.amount,
      })),
    });
  }

  return {
    id: `exec_${Date.now().toString(36)}`,
    generatedAtIso: new Date().toISOString(),
    generatedByUid,
    generatedByName,
    modelUsed: 'deterministic-fallback',
    title: `Raport Zarządczy: ${siteNames.join(', ') || 'Rozliczenia budów'}`,
    subtitle: `${schema?.name || 'Standardowy Raport Zarządczy'}${monthKey ? ` · Okres: ${monthKey}` : ''}`,
    monthKey,
    siteNames,
    reportIds: reports.map((r) => r.id),
    schemaId: schema?.id ?? null,
    schemaName: schema?.name ?? null,
    adHocPrompt: adHocPrompt || null,
    blocks,
    agentTrace,
  };
}

// ============================================================================
// MANIFEST MOŻLIWOŚCI DANYCH DLA MÓZGU + TELEMETRIA OBIEGU + BENCHMARK HISTORYCZNY
// ============================================================================

export const REPORT_DATA_CAPABILITY_MANIFEST = `Dostępne wymiary danych i narzędzia deterministyczne JS (0 halucynacji) dla tego zbioru rozliczeń:
1. AGGREGATE_COSTS (zawsze włączone): sumy FV netto vs WZ netto, rabaty, podział na dostawców, kategorie materiałów, budowy i top pozycje.
2. AUDIT_SIGNATURES: weryfikacja podpisów cyfrowych i fizycznych na wszystkich FV i WZ w tym zbiorze, lista niepodpisanych dokumentów.
3. WORKFLOW_TELEMETRY: kanały wgrania dokumentów (mobile/ANDROID/tablet vs web/DESKTOP), kto ile dokumentów wprowadził, czasy SLA (wystawienie → wgranie, wgranie → podpis, wgranie → rozliczenie Biura), 3 najwolniej podpisywane dokumenty, statystyki OCR (szybka ścieżka vs pełny skan vs Circuit Breaker), liczba dokumentów z notatką kierowcy.
4. HISTORICAL_BENCHMARK: porównanie średnich cen jednostkowych netto w tym zbiorze z wcześniejszymi dokumentami tego samego dostawcy / budowy spoza tego zbioru (wykrywa wzrosty i spadki cen >= 1%).
5. RETRIEVE_SITE_DOCS (Pobieracz): wyszukiwanie konkretnych pozycji/materiałów lub dostawców w zakresie CURRENT_SETTLEMENT, MONTH_ALL_DOCS lub SITE_FULL_HISTORY.
6. CHECK_SITE_EXPENSES: drobne wydatki z placu (paragony / gotówka z kolekcji site_expenses).
7. AUDIT_SITE_RULES (zawsze włączone): sprawdza zapisane na dokumentach naruszenia reguł zakupowych budowy (kontrolaZasadBudowy: ostrzeżenia i blokady, np. zakazane materiały lub kategorie).`;

export interface WorkflowTelemetryResult {
  totalDocsInBundle: number;
  channels: {
    mobileCount: number;
    webCount: number;
    unknownCount: number;
  };
  uploaders: Array<{
    name: string;
    role: string;
    count: number;
  }>;
  sla: {
    avgHoursIssueToUpload: number | null;
    avgHoursUploadToSign: number | null;
    avgHoursUploadToSettlement: number | null;
    slowestToSignDocs: Array<{
      documentNumber: string;
      docType: string;
      hours: number;
      uploadedBy: string;
    }>;
  };
  routingStats: {
    fastPathCount: number;
    heavyScanCount: number;
    circuitBreakerCount: number;
    withDriverNotesCount: number;
  };
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function hoursBetweenIso(startMs: number, endMs: number): number | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  const diffHours = (endMs - startMs) / (1000 * 60 * 60);
  if (diffHours < 0 || !Number.isFinite(diffHours)) return null;
  return diffHours;
}

function avgRounded1(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return round1(sum / values.length);
}

export function toolAnalyzeWorkflowTelemetry(
  reports: SettlementReportRecord[],
  allDocs: IncomingDocumentRecord[]
): WorkflowTelemetryResult {
  const bundleDocIds = new Set<string>();
  const settlementTimeByDocId = new Map<string, number>();

  for (const r of reports) {
    const rMs = Date.parse(r.createdAtIso || '');
    for (const id of [
      ...(r.meta.invoiceIds ?? []),
      ...(r.meta.wzIdsMatched ?? []),
      ...(r.meta.wzIdsUnmatched ?? []),
    ]) {
      bundleDocIds.add(id);
      if (Number.isFinite(rMs)) {
        const prev = settlementTimeByDocId.get(id);
        if (prev === undefined || rMs < prev) {
          settlementTimeByDocId.set(id, rMs);
        }
      }
    }
  }

  const bundleDocs = allDocs.filter((d) => bundleDocIds.has(d.meta.documentId));

  let mobileCount = 0;
  let webCount = 0;
  let unknownCount = 0;
  const uploaderMap = new Map<string, { name: string; role: string; count: number }>();

  const issueToUploadHours: number[] = [];
  const uploadToSignHours: number[] = [];
  const uploadToSettlementHours: number[] = [];
  const signedTurnarounds: Array<{
    documentNumber: string;
    docType: string;
    hours: number;
    uploadedBy: string;
  }> = [];

  let fastPathCount = 0;
  let heavyScanCount = 0;
  let circuitBreakerCount = 0;
  let withDriverNotesCount = 0;

  for (const doc of bundleDocs) {
    const extra = doc.polaDodatkowe ?? {};
    const dev = doc.meta.zrodloUrzadzenia;
    const rawChannel = String(
      extra.zrodloWgrania ?? extra.urzadzenie ?? dev?.deviceType ?? dev?.platform ?? ''
    ).toUpperCase();

    if (
      dev?.deviceType === 'MOBILE' ||
      dev?.deviceType === 'TABLET' ||
      /ANDROID|MOBILE|TABLET|PLAC|TEL|IOS|IPHONE/.test(rawChannel)
    ) {
      mobileCount += 1;
    } else if (dev?.deviceType === 'DESKTOP' || /WEB|DESKTOP|BROWSER|WIN|MAC|LINUX/.test(rawChannel)) {
      webCount += 1;
    } else {
      unknownCount += 1;
    }

    const uploadedByName = String(
      doc.obiegPodpisow?.wprowadzil?.osoba ||
        extra.wprowadzil ||
        doc.obiegPodpisow?.podpisal ||
        'Nieznany'
    ).trim();
    const uploadedByRole = String(
      doc.obiegPodpisow?.wprowadzil?.rola || extra.wprowadzilRola || ''
    ).trim();
    const uploaderKey = normalizeKey(uploadedByName);
    const existingUploader = uploaderMap.get(uploaderKey);
    if (existingUploader) {
      existingUploader.count += 1;
      if (!existingUploader.role && uploadedByRole) existingUploader.role = uploadedByRole;
    } else {
      uploaderMap.set(uploaderKey, {
        name: uploadedByName,
        role: uploadedByRole || 'NIEOKREŚLONA',
        count: 1,
      });
    }

    const uploadIso =
      doc.obiegPodpisow?.wprowadzil?.czasIso ||
      doc.meta.originalSavedAtIso ||
      doc.meta.processedAtIso ||
      '';
    const uploadMs = Date.parse(uploadIso);

    const issueDate = String(doc.dokument.dataWystawienia || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(issueDate) && Number.isFinite(uploadMs)) {
      const issueMs = Date.parse(`${issueDate}T08:00:00.000Z`);
      const h = hoursBetweenIso(issueMs, uploadMs);
      if (h !== null) issueToUploadHours.push(h);
    }

    const signedIso = doc.obiegPodpisow?.podpisanoIso || '';
    if (signedIso && Number.isFinite(uploadMs)) {
      const signMs = Date.parse(signedIso);
      const h = hoursBetweenIso(uploadMs, signMs);
      if (h !== null) {
        uploadToSignHours.push(h);
        signedTurnarounds.push({
          documentNumber: doc.dokument.numer,
          docType: doc.dokument.typ,
          hours: round1(h),
          uploadedBy: uploadedByName,
        });
      }
    }

    const settledMs = settlementTimeByDocId.get(doc.meta.documentId);
    if (settledMs !== undefined && Number.isFinite(uploadMs)) {
      const h = hoursBetweenIso(uploadMs, settledMs);
      if (h !== null) uploadToSettlementHours.push(h);
    }

    if (doc.meta.routingPath === 'FAST_PATH') {
      fastPathCount += 1;
    } else if (doc.meta.routingPath === 'ESCALATED_AFTER_CIRCUIT_BREAKER') {
      circuitBreakerCount += 1;
    } else {
      heavyScanCount += 1;
    }

    if (typeof extra.driverNoteComment === 'string' && extra.driverNoteComment.trim().length > 0) {
      withDriverNotesCount += 1;
    }
  }

  signedTurnarounds.sort((a, b) => b.hours - a.hours);
  const uploaders = Array.from(uploaderMap.values()).sort((a, b) => b.count - a.count);

  return {
    totalDocsInBundle: bundleDocs.length,
    channels: { mobileCount, webCount, unknownCount },
    uploaders,
    sla: {
      avgHoursIssueToUpload: avgRounded1(issueToUploadHours),
      avgHoursUploadToSign: avgRounded1(uploadToSignHours),
      avgHoursUploadToSettlement: avgRounded1(uploadToSettlementHours),
      slowestToSignDocs: signedTurnarounds.slice(0, 3),
    },
    routingStats: {
      fastPathCount,
      heavyScanCount,
      circuitBreakerCount,
      withDriverNotesCount,
    },
  };
}

export interface HistoricalBenchmarkResult {
  historicalDocsAnalyzed: number;
  comparedLinesCount: number;
  priceChanges: Array<{
    productName: string;
    supplierName: string;
    previousUnitNet: number;
    currentUnitNet: number;
    changePercent: number;
    direction: 'UP' | 'DOWN';
  }>;
}

function normNip(raw: string | null | undefined): string {
  return String(raw || '').replace(/\D/g, '');
}

function extractHistoricalRowUnitNet(row: IncomingDocumentRecord['tabelaPozycji'][number]): {
  productName: string;
  unitNet: number | null;
} {
  const combined = { ...(row.wirtualneWyliczone ?? {}), ...(row.zWydruku ?? {}) };
  let productName = '';
  let unitPrice: number | null = null;
  let netValue: number | null = null;
  let qty: number | null = null;

  for (const [k, v] of Object.entries(combined)) {
    const nk = normalizeKey(k);
    if (!productName && /(nazwa|towar|usluga|asortyment|opis)/.test(nk)) {
      productName = String(v ?? '').trim();
    } else if (unitPrice === null && /cena/.test(nk) && /netto/.test(nk)) {
      unitPrice = parsePolishNumber(v as string | number);
    } else if (netValue === null && /(wartosc|wart)/.test(nk) && /netto/.test(nk)) {
      netValue = parsePolishNumber(v as string | number);
    } else if (qty === null && /^ilosc\b|^il\b/.test(nk)) {
      qty = parsePolishNumber(v as string | number);
    }
  }

  if (unitPrice !== null && unitPrice > 0) {
    return { productName, unitNet: unitPrice };
  }
  if (netValue !== null && qty !== null && qty > 0) {
    return { productName, unitNet: netValue / qty };
  }
  return { productName, unitNet: null };
}

export function toolBenchmarkAgainstHistory(
  reports: SettlementReportRecord[],
  allDocs: IncomingDocumentRecord[]
): HistoricalBenchmarkResult {
  const bundleDocIds = new Set<string>();
  const supplierNips = new Set<string>();
  const supplierNames = new Set<string>();
  const siteNames = new Set<string>();

  for (const r of reports) {
    for (const id of [
      ...(r.meta.invoiceIds ?? []),
      ...(r.meta.wzIdsMatched ?? []),
      ...(r.meta.wzIdsUnmatched ?? []),
    ]) {
      bundleDocIds.add(id);
    }
    const nip = normNip(r.meta.supplierNip);
    if (nip.length >= 6) supplierNips.add(nip);
    if (r.meta.supplierName) supplierNames.add(normalizeKey(r.meta.supplierName));
    if (r.meta.siteName) siteNames.add(normalizeKey(r.meta.siteName));
  }

  const historicalDocs = allDocs.filter((doc) => {
    if (bundleDocIds.has(doc.meta.documentId)) return false;
    const docNip = normNip(doc.dostawca?.nip);
    const docSupplier = normalizeKey(doc.dostawca?.nazwa);
    const docSite = normalizeKey(String(doc.polaDodatkowe?.przypisanaBudowa ?? ''));
    return (
      (docNip.length >= 6 && supplierNips.has(docNip)) ||
      (docSupplier.length > 0 && supplierNames.has(docSupplier)) ||
      (docSite.length > 0 && siteNames.has(docSite))
    );
  });

  const histPrices = new Map<string, { sum: number; count: number }>();
  for (const doc of historicalDocs) {
    const supKey = normNip(doc.dostawca?.nip) || normalizeKey(doc.dostawca?.nazwa);
    for (const row of doc.tabelaPozycji ?? []) {
      const { productName, unitNet } = extractHistoricalRowUnitNet(row);
      if (!productName || unitNet === null || !Number.isFinite(unitNet) || unitNet <= 0) continue;
      const mapKey = `${supKey}::${normalizeKey(productName)}`;
      const entry = histPrices.get(mapKey);
      if (entry) {
        entry.sum += unitNet;
        entry.count += 1;
      } else {
        histPrices.set(mapKey, { sum: unitNet, count: 1 });
      }
    }
  }

  const changes: HistoricalBenchmarkResult['priceChanges'] = [];
  let comparedLinesCount = 0;

  for (const r of reports) {
    const supKey = normNip(r.meta.supplierNip) || normalizeKey(r.meta.supplierName);
    for (const line of r.powiazaniaPozycji ?? []) {
      if (
        !line.invoiceProductName ||
        line.invoiceNetValue === null ||
        !Number.isFinite(line.invoiceNetValue) ||
        !line.invoiceQuantity ||
        line.invoiceQuantity <= 0
      ) {
        continue;
      }
      const currentUnitNet = line.invoiceNetValue / line.invoiceQuantity;
      const mapKey = `${supKey}::${normalizeKey(line.invoiceProductName)}`;
      const hist = histPrices.get(mapKey);
      if (!hist || hist.count === 0) continue;

      comparedLinesCount += 1;
      const previousUnitNet = hist.sum / hist.count;
      if (previousUnitNet <= 0) continue;

      const changePercent = ((currentUnitNet - previousUnitNet) / previousUnitNet) * 100;
      if (Math.abs(changePercent) >= 1) {
        changes.push({
          productName: line.invoiceProductName,
          supplierName: r.meta.supplierName,
          previousUnitNet: round2(previousUnitNet),
          currentUnitNet: round2(currentUnitNet),
          changePercent: round1(changePercent),
          direction: changePercent >= 0 ? 'UP' : 'DOWN',
        });
      }
    }
  }

  changes.sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));

  return {
    historicalDocsAnalyzed: historicalDocs.length,
    comparedLinesCount,
    priceChanges: changes.slice(0, 8),
  };
}

export interface SiteRulesAuditResult {
  checkedDocsCount: number;
  docsWithViolationsCount: number;
  warningsCount: number;
  blocksCount: number;
  violations: Array<{
    documentNumber: string;
    docType: DocumentType;
    supplierName: string;
    siteName: string;
    lineLp: number;
    productName: string;
    severity: 'WARNING' | 'BLOCK';
    reason: string;
    naturalRuleText: string;
  }>;
}

export function toolAuditSiteRules(
  reports: SettlementReportRecord[],
  allDocs: IncomingDocumentRecord[]
): SiteRulesAuditResult {
  const bundleDocIds = new Set<string>();
  for (const r of reports) {
    for (const id of [
      ...(r.meta.invoiceIds ?? []),
      ...(r.meta.wzIdsMatched ?? []),
      ...(r.meta.wzIdsUnmatched ?? []),
    ]) {
      bundleDocIds.add(id);
    }
  }

  const bundleDocs = allDocs.filter((d) => bundleDocIds.has(d.meta.documentId));
  let docsWithViolationsCount = 0;
  let warningsCount = 0;
  let blocksCount = 0;
  const violations: SiteRulesAuditResult['violations'] = [];

  for (const doc of bundleDocs) {
    const audit = doc.kontrolaZasadBudowy;
    if (!audit?.maNaruszenia || !Array.isArray(audit.naruszenia) || audit.naruszenia.length === 0) {
      continue;
    }
    docsWithViolationsCount += 1;
    warningsCount += audit.liczbaOstrzezen ?? 0;
    blocksCount += audit.liczbaBlokad ?? 0;
    const siteName = String(doc.polaDodatkowe?.przypisanaBudowa ?? '');
    for (const v of audit.naruszenia) {
      violations.push({
        documentNumber: doc.dokument.numer,
        docType: doc.dokument.typ,
        supplierName: doc.dostawca.nazwa,
        siteName,
        lineLp: v.lineLp,
        productName: v.productName,
        severity: v.severity,
        reason: v.reason,
        naturalRuleText: v.naturalRuleText,
      });
    }
  }

  return {
    checkedDocsCount: bundleDocs.length,
    docsWithViolationsCount,
    warningsCount,
    blocksCount,
    violations: violations.slice(0, 30),
  };
}

export interface P2pKpisAuditResult {
  totalLines: number;
  autoMatchedLines: number;
  humanOverrideLines: number;
  directorOverrideCount: number;
  exceptionLines: number;
  matchRatePct: number;
  humanOverrideRatePct: number;
  exceptionRatePct: number;
  agingBuckets: {
    totalOpenDocs: number;
    days0_7: number;
    days8_14: number;
    days15_30: number;
    days30Plus: number;
  };
  overdueDocs30Plus: Array<{
    documentNumber: string;
    docType: string;
    supplierName: string;
    siteName: string;
    ageDays: number;
  }>;
  sodCheckedDocs: number;
  sodSamePersonCount: number;
  sodSamePersonNames: string[];
}

export function toolAnalyzeP2pKpis(
  reports: SettlementReportRecord[],
  allDocs: IncomingDocumentRecord[]
): P2pKpisAuditResult {
  let totalLines = 0;
  let autoMatchedLines = 0;
  let humanOverrideLines = 0;
  let directorOverrideCount = 0;
  let exceptionLines = 0;

  const siteNamesSet = new Set<string>();
  const bundleDocIds = new Set<string>();
  const approversByReportId = new Map<string, Set<string>>();

  for (const r of reports) {
    if (r.meta.siteName) siteNamesSet.add(r.meta.siteName.toLowerCase());
    directorOverrideCount += Object.keys(r.korektyDyrektora ?? {}).length;

    const approvers = new Set<string>();
    for (const stamp of r.obiegAkceptacji?.pieczatki ?? []) {
      if (stamp.osoba) approvers.add(normalizeKey(stamp.osoba));
    }
    approversByReportId.set(r.id, approvers);

    for (const id of [
      ...(r.meta.invoiceIds ?? []),
      ...(r.meta.wzIdsMatched ?? []),
      ...(r.meta.wzIdsUnmatched ?? []),
    ]) {
      bundleDocIds.add(id);
    }

    for (const m of r.powiazaniaPozycji ?? []) {
      totalLines += 1;
      if (m.matchMethod === 'MANUAL_OVERRIDE') {
        humanOverrideLines += 1;
      } else if ((m.wzSources?.length ?? 0) > 0) {
        autoMatchedLines += 1;
      }
      if (
        m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
        m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
        m.status === 'QTY_MISMATCH'
      ) {
        exceptionLines += 1;
      }
    }
  }

  const matchRatePct =
    totalLines > 0 ? Math.round((autoMatchedLines / totalLines) * 100) : 100;
  const humanOverrideRatePct =
    totalLines > 0 ? Math.round((humanOverrideLines / totalLines) * 100) : 0;
  const exceptionRatePct =
    totalLines > 0 ? Math.round((exceptionLines / totalLines) * 100) : 0;

  // Aging buckets for open (unsettled) docs on these sites
  const nowMs = Date.now();
  let totalOpenDocs = 0;
  let days0_7 = 0;
  let days8_14 = 0;
  let days15_30 = 0;
  let days30Plus = 0;
  const overdueDocs30Plus: P2pKpisAuditResult['overdueDocs30Plus'] = [];

  for (const doc of allDocs) {
    if (doc.stanRozliczenia?.status === 'ROZLICZONA') continue;
    const siteName = String(doc.polaDodatkowe?.przypisanaBudowa ?? '').trim();
    if (siteNamesSet.size > 0 && siteName && !siteNamesSet.has(siteName.toLowerCase())) {
      continue;
    }
    const issueDate = String(doc.dokument.dataWystawienia || '').trim();
    const fallbackIso = doc.meta.originalSavedAtIso || doc.meta.processedAtIso || '';
    const refMs = /^\d{4}-\d{2}-\d{2}$/.test(issueDate)
      ? Date.parse(`${issueDate}T08:00:00.000Z`)
      : Date.parse(fallbackIso);
    if (!Number.isFinite(refMs)) continue;
    const ageDays = Math.max(0, Math.floor((nowMs - refMs) / (1000 * 60 * 60 * 24)));
    totalOpenDocs += 1;
    if (ageDays <= 7) days0_7 += 1;
    else if (ageDays <= 14) days8_14 += 1;
    else if (ageDays <= 30) days15_30 += 1;
    else {
      days30Plus += 1;
      overdueDocs30Plus.push({
        documentNumber: doc.dokument.numer,
        docType: doc.dokument.typ,
        supplierName: doc.dostawca.nazwa,
        siteName: siteName || 'Nieprzypisana',
        ageDays,
      });
    }
  }
  overdueDocs30Plus.sort((a, b) => b.ageDays - a.ageDays);

  // Segregation of duties (SoD): same person uploaded and approved
  let sodCheckedDocs = 0;
  let sodSamePersonCount = 0;
  const sodNames = new Set<string>();
  const allApprovers = new Set<string>();
  for (const set of approversByReportId.values()) {
    for (const a of set) allApprovers.add(a);
  }

  for (const doc of allDocs) {
    if (!bundleDocIds.has(doc.meta.documentId)) continue;
    const uploader = String(
      doc.obiegPodpisow?.wprowadzil?.osoba || doc.polaDodatkowe?.wprowadzil || ''
    ).trim();
    if (!uploader) continue;
    sodCheckedDocs += 1;
    if (allApprovers.has(normalizeKey(uploader))) {
      sodSamePersonCount += 1;
      sodNames.add(uploader);
    }
  }

  return {
    totalLines,
    autoMatchedLines,
    humanOverrideLines,
    directorOverrideCount,
    exceptionLines,
    matchRatePct,
    humanOverrideRatePct,
    exceptionRatePct,
    agingBuckets: {
      totalOpenDocs,
      days0_7,
      days8_14,
      days15_30,
      days30Plus,
    },
    overdueDocs30Plus: overdueDocs30Plus.slice(0, 10),
    sodCheckedDocs,
    sodSamePersonCount,
    sodSamePersonNames: Array.from(sodNames),
  };
}
