import {
  evaluateApprovalWorkflow,
  evaluateSitePurchaseRules,
  tryDeterministicConstructionCategory,
  type ExplicitSignatureDecisionInput,
} from './categoryCatalog';
import {
  buildDeterministicDocumentSummary,
  detectDocumentShortage,
  detectMatchingMode,
  extractDocumentSeries,
} from './documentEnrichmentJs';
import { getTemplateLifecycleStatus, getTemplateSchemaVersion } from './incomingRouter';
import { normalizeNip } from './mathEngine';
import type {
  AgentTraceStep,
  CanonicalColumnField,
  ConstructionSite,
  ContractorTemplate,
  ExtractedFinancialDocument,
  FinancialLineItem,
  IncomingDocumentLineRow,
  IncomingDocumentRecord,
  MathVerificationReport,
  OperatorProfile,
  RouterDiagnostics,
  RoutingPath,
} from './types';

function readCanonicalLineValue(
  item: FinancialLineItem,
  field: CanonicalColumnField,
  sourceHeader: string
): string | number | null {
  switch (field) {
    case 'lineNo':
      return item.lineNo ?? null;
    case 'productName':
      return item.productName ?? null;
    case 'codePkwiu': {
      if (item.codePkwiu !== undefined && item.codePkwiu !== null && String(item.codePkwiu).trim() !== '') {
        return item.codePkwiu;
      }
      const custom = item.customFields ?? {};
      const low = sourceHeader.trim().toLowerCase();
      for (const [k, v] of Object.entries(custom)) {
        if (k.trim().toLowerCase() === low) return v;
      }
      return null;
    }
    case 'quantity':
      return item.quantity ?? null;
    case 'unit':
      return item.unit ?? null;
    case 'vatRate':
      return item.vatRateLabel || null;
    case 'unitNetPrice':
      return item.unitNetPrice ?? null;
    case 'unitGrossPrice':
      return item.unitGrossPrice ?? null;
    case 'discountPercent':
      return item.discountPercent ?? null;
    case 'netValue':
      return item.netValue ?? null;
    case 'vatValue':
      return item.vatValue ?? null;
    case 'grossValue':
      return item.grossValue ?? null;
    case 'custom': {
      const custom = item.customFields ?? {};
      if (sourceHeader in custom) return custom[sourceHeader];
      const low = sourceHeader.trim().toLowerCase();
      for (const [k, v] of Object.entries(custom)) {
        if (k.trim().toLowerCase() === low) return v;
      }
      // Also match GTIN / EAN synonym keys inside customFields if header phrasing slightly differed
      if (low.includes('gtin') || /\bean(?:-?\d+)?\b/.test(low)) {
        for (const [k, v] of Object.entries(custom)) {
          const kl = k.trim().toLowerCase();
          if (kl.includes('gtin') || /\bean(?:-?\d+)?\b/.test(kl)) return v;
        }
      }
      return null;
    }
    default:
      return null;
  }
}

function buildDocumentSlug(docNumber: string): string {
  const clean = (docNumber || 'brak')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  return `doc_${stamp}_${clean || 'dok'}`;
}

/**
 * Module 2 — 100% Deterministic Incoming Document JSON Builder (ZERO AI, cost = 0 PLN).
 * Takes the verified Flash extraction + frozen JS math report + Module 1 template reference
 * and assembles one standardized, ERP-ready IncomingDocumentRecord explicitly separating
 * `zWydruku` (Flash printed columns) vs `wirtualneWyliczone` (JS virtual columns),
 * along with line categories, multi-user approval status (`obiegPodpisow`), and
 * boss site purchase rule verification (`kontrolaZasadBudowy`).
 */
export function buildIncomingDocumentRecord(input: {
  document: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  template: ContractorTemplate;
  routingPath: RoutingPath;
  modelStrategy: string;
  routerDiagnostics: RouterDiagnostics;
  processedAtIso?: string;
  uploadedBy?: OperatorProfile | null;
  assignedSite?: ConstructionSite | null;
  canDecideManagerSignature?: boolean;
  explicitSignatureDecision?: ExplicitSignatureDecisionInput | null;
  isDriverUpload?: boolean;
  agentTrace?: AgentTraceStep[];
  totalDurationMs?: number;
}): IncomingDocumentRecord {
  const { document, mathReport, template, routingPath, modelStrategy, routerDiagnostics } = input;
  const processedAtIso = input.processedAtIso ?? new Date().toISOString();

  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const virtualCols = template.columns.filter((c) => c.columnSource === 'VIRTUAL');

  const rawRows: IncomingDocumentLineRow[] = document.lineItems.map((item, idx) => {
    const zWydruku: Record<string, string | number | null> = {};
    const wirtualneWyliczone: Record<string, string | number | null> = {};

    for (const col of printedCols) {
      if (col.canonicalField === 'lineNo') continue;
      zWydruku[col.sourceHeader] = readCanonicalLineValue(
        item,
        col.canonicalField,
        col.sourceHeader
      );
    }

    // Preserve any extra non-standard custom fields read from paper that weren't in template columns
    for (const [extraKey, extraVal] of Object.entries(item.customFields ?? {})) {
      if (!(extraKey in zWydruku)) {
        zWydruku[extraKey] = extraVal;
      }
    }

    for (const vCol of virtualCols) {
      const materialized = item.virtualValues?.[vCol.canonicalField];
      wirtualneWyliczone[vCol.sourceHeader] =
        materialized !== undefined
          ? materialized
          : readCanonicalLineValue(item, vCol.canonicalField, vCol.sourceHeader);
    }

    const klasyfikacja =
      item.categoryAssignment ?? tryDeterministicConstructionCategory(item.productName) ?? undefined;

    return {
      lp: item.lineNo || idx + 1,
      zWydruku,
      wirtualneWyliczone,
      ...(item.bbox ? { bbox: item.bbox } : {}),
      ...(klasyfikacja ? { klasyfikacja } : {}),
    };
  });

  const { rowsWithAlerts: tabelaPozycji, auditSummary: kontrolaZasadBudowy } =
    evaluateSitePurchaseRules(rawRows, input.assignedSite ?? null);

  const obiegPodpisow = evaluateApprovalWorkflow({
    operator: input.uploadedBy ?? null,
    assignedSite: input.assignedSite ?? null,
    timestampIso: processedAtIso,
    templateSignaturePolicy:
      template.extractionRules?.versioning?.signaturePolicy ?? template.signaturePolicy ?? null,
    canDecideManagerSignature: input.canDecideManagerSignature,
    explicitDecision: input.explicitSignatureDecision ?? null,
    isDriverUpload: input.isDriverUpload,
  });

  const polaDodatkowe: Record<string, string | number | boolean | null> = {
    ...(document.customMetadata ?? {}),
  };
  const isSiteConfirmed =
    document.siteMatch?.status === 'AUTO_MATCHED' || document.siteMatch?.status === 'CONFIRMED';
  if (document.siteMatch?.matchedSiteName && isSiteConfirmed) {
    polaDodatkowe.przypisanaBudowa = document.siteMatch.matchedSiteName;
    if (document.siteMatch.matchedSiteId) {
      polaDodatkowe.budowaId = document.siteMatch.matchedSiteId;
    }
    if (document.siteMatch.matchedVia) {
      polaDodatkowe.budowaDopasowanie = document.siteMatch.matchedVia;
    }
    if (document.siteMatch.rawText) {
      polaDodatkowe.budowaZDokumentu = document.siteMatch.rawText;
    }
  } else if (document.siteMatch?.status === 'NEEDS_CONFIRMATION') {
    polaDodatkowe.budowaDoPotwierdzenia = true;
    if (document.siteMatch.rawText) {
      polaDodatkowe.wykrytaLokalizacja = document.siteMatch.rawText;
    }
  } else if (document.siteMatch?.rawText && !('lokalizacjaBudowy' in polaDodatkowe)) {
    polaDodatkowe.wykrytaLokalizacja = document.siteMatch.rawText;
  }

  const passedCount = mathReport.checks.filter((c) => c.passed && c.severity !== 'ERROR').length;

  const record: IncomingDocumentRecord = {
    meta: {
      documentId: buildDocumentSlug(document.documentNumber),
      processedAtIso,
      templateId: template.id,
      templateName: template.templateName,
      templateVersion: getTemplateSchemaVersion(template),
      templateLifecycleStatus: getTemplateLifecycleStatus(template),
      routingPath,
      modelStrategy,
      matcherDiagnostics: routerDiagnostics,
      ...(document.gatekeeperClassification
        ? { klasyfikacjaBramkarza: document.gatekeeperClassification }
        : {}),
    },
    dostawca: {
      nazwa: document.seller.name,
      nip: normalizeNip(document.seller.nip) || document.seller.nip || 'BRAK',
      ...(document.seller.address ? { adres: document.seller.address } : {}),
    },
    nabywca: {
      nazwa: document.buyer.name,
      nip: normalizeNip(document.buyer.nip) || document.buyer.nip || 'BRAK',
      ...(document.buyer.address ? { adres: document.buyer.address } : {}),
    },
    dokument: {
      typ: document.documentType,
      numer: document.documentNumber,
      dataWystawienia: document.issueDate,
      ...(document.deliveryDate ? { dataDostawy: document.deliveryDate } : {}),
      waluta: document.currency || 'PLN',
    },
    tabelaPozycji,
    podsumowanie: {
      razemNetto: document.summary.totalNet ?? mathReport.computedTotalNet ?? null,
      razemVat: document.summary.totalVat ?? mathReport.computedTotalVat ?? null,
      razemBrutto: document.summary.totalGross ?? mathReport.computedTotalGross ?? null,
      koszykiVat: (document.summary.vatBuckets ?? []).map((b) => ({
        stawka: b.vatRateLabel,
        netto: b.netTotal,
        vat: b.vatTotal,
        brutto: b.grossTotal,
      })),
    },
    audytMatematyczny: {
      status: mathReport.documentStatus,
      zdaneTesty: passedCount,
      wszystkieTesty: mathReport.checks.length,
      uzyteSkille: mathReport.activeAuditSkills ?? template.mathProfile?.auditSkillIds ?? [],
      podsumowanie: mathReport.summaryMessage,
    },
    obiegPodpisow,
    kontrolaZasadBudowy,
    polaDodatkowe,
    ...(document.doclingMarkdown ? { doclingMarkdown: document.doclingMarkdown } : {}),
    ...(document.doclingLayoutJson ? { doclingLayoutJson: document.doclingLayoutJson } : {}),
    ...(input.agentTrace && input.agentTrace.length > 0 ? { agentTrace: input.agentTrace } : {}),
    ...(typeof input.totalDurationMs === 'number' && input.totalDurationMs > 0
      ? { totalDurationMs: input.totalDurationMs }
      : {}),
  };

  // Lekkie, 100% deterministyczne wzbogacenia JS (0 ms, 0 zł AI) — bez dociążania promptu OCR
  const series = extractDocumentSeries(record.dokument.numer);
  const shortage = detectDocumentShortage(record);
  const matchingMode = detectMatchingMode(record);
  const summaryJs = buildDeterministicDocumentSummary(record);

  if (series && !('seriaDokumentu' in record.polaDodatkowe)) {
    record.polaDodatkowe.seriaDokumentu = series;
  }
  if (!('czyWystapilBrak' in record.polaDodatkowe)) {
    record.polaDodatkowe.czyWystapilBrak = shortage.hasShortage;
  }
  if (shortage.shortageQty > 0 && !('brakIlosc' in record.polaDodatkowe)) {
    record.polaDodatkowe.brakIlosc = shortage.shortageQty;
  }
  if (!('trybParowania' in record.polaDodatkowe)) {
    record.polaDodatkowe.trybParowania = matchingMode;
  }
  if (!('opisSkrótowyJs' in record.polaDodatkowe)) {
    record.polaDodatkowe.opisSkrótowyJs = summaryJs;
  }

  return record;
}
