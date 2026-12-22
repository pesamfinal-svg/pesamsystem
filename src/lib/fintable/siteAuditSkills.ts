// src/lib/fintable/siteAuditSkills.ts
//
// Bezpieczny, deklaratywny Pobieracz Danych (JSON-DSL) + skille audytu zasad budowy.
// ZASADA BEZPIECZEŃSTWA: Zapisane skille to wyłącznie zwalidowany schemat JSON
// (`SiteRetrieverQuerySpec` + `SiteAuditEvaluationRule`) — NIGDY dowolny kod JS.

import { getDepartmentIdFromCategory } from './categoryCatalog';
import { extractSiteLabel } from './documentsDatabaseAnalytics';
import { parsePolishNumber } from './mathEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import type { DocumentType, IncomingDocumentRecord } from './types';

export type SiteRetrieverDatePreset =
  | 'TODAY'
  | 'LAST_7_DAYS'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'LAST_90_DAYS'
  | 'ALL';

export type SiteRetrieverProjection = 'SUMMARY_ONLY' | 'HEADERS_ONLY' | 'LINE_ITEMS';

export type SiteAuditEvaluationKind =
  | 'MAX_TOTAL_NET'
  | 'MAX_TOTAL_GROSS'
  | 'FORBID_ANY_MATCH'
  | 'MAX_UNIT_PRICE'
  | 'SEMANTIC_CHECK_LITE';

export interface SiteRetrieverQuerySpec {
  siteName: string;
  datePreset: SiteRetrieverDatePreset;
  monthKey?: string; // opcjonalny filtr YYYY-MM
  docTypes?: DocumentType[];
  supplierQuery?: string;
  itemKeywords?: string[];
  departmentIds?: string[];
  onlyUnsettledWz?: boolean;
  projection: SiteRetrieverProjection;
  maxRows: number;
}

export interface SiteAuditEvaluationRule {
  kind: SiteAuditEvaluationKind;
  thresholdPln?: number;
  semanticQuestion?: string;
}

export interface SiteAuditSkill {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  naturalRuleText: string;
  querySpec: SiteRetrieverQuerySpec;
  evaluation: SiteAuditEvaluationRule;
  successCount: number;
  lastRunAtIso?: string;
  lastPassed?: boolean;
  lastSeverity?: 'OK' | 'WARNING' | 'VIOLATION';
  lastSummaryPl?: string;
  createdAtIso: string;
  createdByModel?: string;
}

export interface SiteRetrieverHeaderRow {
  documentId: string;
  documentNumber: string;
  docType: DocumentType;
  issueDate: string;
  supplierName: string;
  siteLabel: string;
  totalNet: number | null;
  totalGross: number | null;
  settlementStatus?: string;
  signatureStatus?: 'SIGNED' | 'UNSIGNED';
  signedByName?: string | null;
  hasPhysicalSignature?: boolean;
}

export interface SiteRetrieverLineRow {
  documentId: string;
  documentNumber: string;
  issueDate: string;
  supplierName: string;
  lineLp: number;
  productName: string;
  quantity: number | null;
  unit: string;
  unitNetPrice: number | null;
  netValue: number | null;
  grossValue: number | null;
  departmentId?: string;
}

export interface SiteRetrieverOutput {
  querySpec: SiteRetrieverQuerySpec;
  matchedDocCount: number;
  matchedLineCount: number;
  totalNet: number;
  totalGross: number;
  truncated: boolean;
  headers?: SiteRetrieverHeaderRow[];
  lineItems?: SiteRetrieverLineRow[];
  payloadBytesEstimate: number;
}

export interface SiteAuditFinding {
  documentId: string;
  documentNumber: string;
  issueDate: string;
  supplierName: string;
  productName?: string;
  amountPln?: number;
  reason: string;
}

export interface SiteAuditResult {
  skillId?: string;
  ruleText: string;
  passed: boolean;
  severity: 'OK' | 'WARNING' | 'VIOLATION';
  engineUsed: 'DETERMINISTIC_DSL' | 'LITE_CLASSIFIER';
  summaryPl: string;
  retrieverStats: {
    matchedDocCount: number;
    matchedLineCount: number;
    totalNet: number;
    totalGross: number;
    truncated: boolean;
    projection: SiteRetrieverProjection;
  };
  findings: SiteAuditFinding[];
  proposedSkill?: Omit<SiteAuditSkill, 'id' | 'successCount' | 'createdAtIso'>;
}

const VALID_DATE_PRESETS: ReadonlySet<string> = new Set([
  'TODAY',
  'LAST_7_DAYS',
  'THIS_MONTH',
  'LAST_MONTH',
  'LAST_90_DAYS',
  'ALL',
]);

const VALID_PROJECTIONS: ReadonlySet<string> = new Set([
  'SUMMARY_ONLY',
  'HEADERS_ONLY',
  'LINE_ITEMS',
]);

const VALID_EVALUATION_KINDS: ReadonlySet<string> = new Set([
  'MAX_TOTAL_NET',
  'MAX_TOTAL_GROSS',
  'FORBID_ANY_MATCH',
  'MAX_UNIT_PRICE',
  'SEMANTIC_CHECK_LITE',
]);

const VALID_DOC_TYPES: ReadonlySet<string> = new Set([
  'FAKTURA_VAT',
  'FAKTURA_ZALICZKOWA',
  'WZ',
  'PARAGON',
  'KOREKTA',
  'RACHUNEK',
  'PROFORMA',
  'INNY',
]);

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim();
}

function readRowField(
  row: IncomingDocumentRecord['tabelaPozycji'][number],
  regex: RegExp
): string | number | null {
  for (const [k, v] of Object.entries(row.zWydruku ?? {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  for (const [k, v] of Object.entries(row.wirtualneWyliczone ?? {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  return null;
}

function toNum(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const parsed = parsePolishNumber(String(val));
  return parsed !== null && Number.isFinite(parsed) ? parsed : null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Ścisły walidator deklaratywnego skilla JSON — odrzuca nieznane pola,
 * nieprawidłowe enumy i zaciska `maxRows` do bezpiecznego zakresu `1..120`.
 */
export function validateAndNormalizeSkillSpec(
  raw: unknown,
  fallbackSiteId: string,
  fallbackSiteName: string
):
  | {
      ok: true;
      value: Omit<SiteAuditSkill, 'id' | 'successCount' | 'createdAtIso'>;
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Nieprawidłowy obiekt skilla JSON.' };
  }
  const obj = raw as Record<string, unknown>;
  const rawQuery = (obj.querySpec ?? {}) as Record<string, unknown>;
  const rawEval = (obj.evaluation ?? {}) as Record<string, unknown>;

  const datePreset = String(rawQuery.datePreset || 'THIS_MONTH').toUpperCase();
  if (!VALID_DATE_PRESETS.has(datePreset)) {
    return { ok: false, error: `Nieobsługiwany okres datePreset: ${datePreset}` };
  }

  const projection = String(rawQuery.projection || 'LINE_ITEMS').toUpperCase();
  if (!VALID_PROJECTIONS.has(projection)) {
    return { ok: false, error: `Nieobsługiwana projekcja projection: ${projection}` };
  }

  const evalKind = String(rawEval.kind || '').toUpperCase();
  if (!VALID_EVALUATION_KINDS.has(evalKind)) {
    return { ok: false, error: `Nieobsługiwany typ reguły evaluation.kind: ${evalKind}` };
  }

  const rawMaxRows = Number(rawQuery.maxRows ?? 50);
  const clampedMaxRows = Number.isFinite(rawMaxRows)
    ? Math.max(1, Math.min(120, Math.round(rawMaxRows)))
    : 50;

  const docTypes = Array.isArray(rawQuery.docTypes)
    ? rawQuery.docTypes
        .map((d) => String(d).toUpperCase())
        .filter((d): d is DocumentType => VALID_DOC_TYPES.has(d))
    : undefined;

  const itemKeywords = Array.isArray(rawQuery.itemKeywords)
    ? rawQuery.itemKeywords
        .map((k) => String(k).trim())
        .filter((k) => k.length >= 2)
        .slice(0, 12)
    : undefined;

  const departmentIds = Array.isArray(rawQuery.departmentIds)
    ? rawQuery.departmentIds
        .map((k) => String(k).trim())
        .filter((k) => k.length >= 2)
        .slice(0, 10)
    : undefined;

  const supplierQuery =
    typeof rawQuery.supplierQuery === 'string' && rawQuery.supplierQuery.trim()
      ? rawQuery.supplierQuery.trim().slice(0, 80)
      : undefined;

  const thresholdPln =
    rawEval.thresholdPln !== undefined && rawEval.thresholdPln !== null && rawEval.thresholdPln !== ''
      ? Number(rawEval.thresholdPln)
      : undefined;

  if (
    (evalKind === 'MAX_TOTAL_NET' || evalKind === 'MAX_TOTAL_GROSS' || evalKind === 'MAX_UNIT_PRICE') &&
    (thresholdPln === undefined || !Number.isFinite(thresholdPln) || thresholdPln < 0)
  ) {
    return {
      ok: false,
      error: `Dla reguły ${evalKind} wymagana jest nieujemna liczba thresholdPln.`,
    };
  }

  const siteName =
    typeof rawQuery.siteName === 'string' && rawQuery.siteName.trim()
      ? rawQuery.siteName.trim().slice(0, 120)
      : fallbackSiteName;

  const naturalRuleText =
    typeof obj.naturalRuleText === 'string' && obj.naturalRuleText.trim()
      ? obj.naturalRuleText.trim().slice(0, 500)
      : '';
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 100)
      : naturalRuleText.slice(0, 60) || 'Skill audytu budowy';

  const querySpec: SiteRetrieverQuerySpec = {
    siteName,
    datePreset: datePreset as SiteRetrieverDatePreset,
    ...(typeof rawQuery.monthKey === 'string' && /^\d{4}-\d{2}$/.test(rawQuery.monthKey.trim())
      ? { monthKey: rawQuery.monthKey.trim() }
      : {}),
    ...(docTypes && docTypes.length > 0 ? { docTypes } : {}),
    ...(supplierQuery ? { supplierQuery } : {}),
    ...(itemKeywords && itemKeywords.length > 0 ? { itemKeywords } : {}),
    ...(departmentIds && departmentIds.length > 0 ? { departmentIds } : {}),
    ...(typeof rawQuery.onlyUnsettledWz === 'boolean'
      ? { onlyUnsettledWz: rawQuery.onlyUnsettledWz }
      : {}),
    projection: projection as SiteRetrieverProjection,
    maxRows: clampedMaxRows,
  };

  const evaluation: SiteAuditEvaluationRule = {
    kind: evalKind as SiteAuditEvaluationKind,
    ...(thresholdPln !== undefined && Number.isFinite(thresholdPln)
      ? { thresholdPln: round2(thresholdPln) }
      : {}),
    ...(typeof rawEval.semanticQuestion === 'string' && rawEval.semanticQuestion.trim()
      ? { semanticQuestion: rawEval.semanticQuestion.trim().slice(0, 300) }
      : {}),
  };

  return {
    ok: true,
    value: {
      siteId:
        typeof obj.siteId === 'string' && obj.siteId.trim()
          ? obj.siteId.trim().slice(0, 120)
          : fallbackSiteId,
      siteName,
      name,
      naturalRuleText,
      querySpec,
      evaluation,
      ...(typeof obj.createdByModel === 'string' && obj.createdByModel.trim()
        ? { createdByModel: obj.createdByModel.trim().slice(0, 80) }
        : {}),
    },
  };
}

function matchesDatePreset(
  issueDate: string | undefined,
  preset: SiteRetrieverDatePreset,
  nowMs: number
): boolean {
  if (preset === 'ALL') return true;
  const day = resolveDocumentDateKey(issueDate);
  if (!day) return false;
  const now = new Date(nowMs);
  const todayStr = now.toISOString().slice(0, 10);
  const thisMonth = todayStr.slice(0, 7);

  if (preset === 'TODAY') return day === todayStr;
  if (preset === 'THIS_MONTH') return day.slice(0, 7) === thisMonth;
  if (preset === 'LAST_MONTH') {
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const prevMonth = prev.toISOString().slice(0, 7);
    return day.slice(0, 7) === prevMonth;
  }
  if (preset === 'LAST_7_DAYS') {
    const cutoff = new Date(nowMs - 7 * 86_400_000).toISOString().slice(0, 10);
    return day >= cutoff;
  }
  if (preset === 'LAST_90_DAYS') {
    const cutoff = new Date(nowMs - 90 * 86_400_000).toISOString().slice(0, 10);
    return day >= cutoff;
  }
  return true;
}

/**
 * Deterministyczny Pobieracz Danych w pamięci RAM (omija ograniczenia Composite Index w Firestore).
 * Zwraca wyłącznie kompaktowy podzbiór danych zgodny z `projection`.
 */
export function executeSiteDataRetriever(
  records: IncomingDocumentRecord[],
  querySpec: SiteRetrieverQuerySpec,
  nowMs: number = Date.now()
): SiteRetrieverOutput {
  const targetSiteNorm = normalizeText(querySpec.siteName);
  const supplierNorm = querySpec.supplierQuery ? normalizeText(querySpec.supplierQuery) : '';
  const keywordsNorm = (querySpec.itemKeywords ?? []).map((k) => normalizeText(k)).filter(Boolean);
  const deptSet = new Set(querySpec.departmentIds ?? []);
  const docTypeSet = querySpec.docTypes?.length ? new Set(querySpec.docTypes) : null;

  const matchedHeaders: SiteRetrieverHeaderRow[] = [];
  const matchedLines: SiteRetrieverLineRow[] = [];
  let totalNet = 0;
  let totalGross = 0;

  for (const rec of records) {
    const siteLabel = extractSiteLabel(rec);
    if (targetSiteNorm && targetSiteNorm !== 'all' && normalizeText(siteLabel) !== targetSiteNorm) {
      continue;
    }

    const issueDateKey = resolveDocumentDateKey(rec.dokument.dataWystawienia);
    const issueMonthKey = resolveDocumentMonthKey(rec.dokument.dataWystawienia);
    if (querySpec.monthKey && /^\d{4}-\d{2}$/.test(querySpec.monthKey)) {
      if (issueMonthKey !== querySpec.monthKey) {
        continue;
      }
    } else if (!matchesDatePreset(issueDateKey, querySpec.datePreset, nowMs)) {
      continue;
    }

    if (docTypeSet && !docTypeSet.has(rec.dokument.typ)) {
      continue;
    }

    if (supplierNorm && !normalizeText(`${rec.dostawca.nazwa} ${rec.dostawca.nip}`).includes(supplierNorm)) {
      continue;
    }

    if (querySpec.onlyUnsettledWz) {
      if (rec.dokument.typ !== 'WZ' || rec.stanRozliczenia?.status === 'ROZLICZONA') {
        continue;
      }
    }

    const hasLineFilter = keywordsNorm.length > 0 || deptSet.size > 0;
    const recLines: SiteRetrieverLineRow[] = [];

    for (const row of rec.tabelaPozycji ?? []) {
      const productName = String(
        readRowField(row, /nazwa|towar|produkt|us[łl]ug|opis|asortyment/i) ??
          `Pozycja #${row.lp}`
      );
      const code = String(readRowField(row, /^kod$|indeks|symbol|gtin|ean|pkwiu/i) ?? '');
      const deptId =
        row.klasyfikacja?.departmentId ||
        (row.klasyfikacja?.categoryId ? getDepartmentIdFromCategory(row.klasyfikacja.categoryId) : undefined);

      if (deptSet.size > 0 && (!deptId || !deptSet.has(deptId))) {
        continue;
      }
      if (keywordsNorm.length > 0) {
        const hay = normalizeText(`${productName} ${code}`);
        if (!keywordsNorm.some((kw) => hay.includes(kw))) {
          continue;
        }
      }

      const qty = toNum(readRowField(row, /ilo[sś][cć]|^il\.?$/i));
      const unit = String(readRowField(row, /^jm\.?$|^j\.m\.?$|jedn/i) ?? 'szt.');
      const unitNet = toNum(readRowField(row, /cena.*netto|^cena$/i));
      const lineNet = toNum(readRowField(row, /wart.*netto|^netto$/i));
      const lineGross = toNum(readRowField(row, /wart.*brutto|^brutto$/i));

      recLines.push({
        documentId: rec.meta.documentId,
        documentNumber: rec.dokument.numer,
        issueDate: issueDateKey || UNREADABLE_DOCUMENT_DATE_LABEL,
        supplierName: rec.dostawca.nazwa,
        lineLp: row.lp,
        productName,
        quantity: qty,
        unit,
        unitNetPrice: unitNet,
        netValue: lineNet,
        grossValue: lineGross,
        ...(deptId ? { departmentId: deptId } : {}),
      });
    }

    // Jeśli filtr dotyczy konkretnych pozycji / działów, dokument liczy się tylko gdy ma pasujące pozycje
    if (hasLineFilter && recLines.length === 0) {
      continue;
    }

    const headerNet = hasLineFilter
      ? round2(recLines.reduce((s, l) => s + (l.netValue ?? 0), 0))
      : round2(rec.podsumowanie.razemNetto ?? 0);
    const headerGross = hasLineFilter
      ? round2(recLines.reduce((s, l) => s + (l.grossValue ?? 0), 0))
      : round2(rec.podsumowanie.razemBrutto ?? 0);

    totalNet = round2(totalNet + headerNet);
    totalGross = round2(totalGross + headerGross);

    const digitalSigned =
      rec.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE' ||
      rec.obiegPodpisow?.status === 'PODPISANY_RECZNIE';
    const physicalMatch =
      rec.weryfikacjaPodpisuFizycznego?.status === 'DOPASOWANO_DO_PRACOWNIKA' ||
      (Array.isArray(rec.fizycznePodpisy) &&
        rec.fizycznePodpisy.some((p) => p.status === 'DOPASOWANO_DO_PRACOWNIKA'));
    const hasAnyPhysical =
      physicalMatch || (Array.isArray(rec.fizycznePodpisy) && rec.fizycznePodpisy.length > 0);
    const signedByName =
      rec.obiegPodpisow?.podpisal ||
      rec.weryfikacjaPodpisuFizycznego?.pracownikNazwa ||
      rec.fizycznePodpisy?.find((p) => p.pracownikNazwa)?.pracownikNazwa ||
      null;

    matchedHeaders.push({
      documentId: rec.meta.documentId,
      documentNumber: rec.dokument.numer,
      docType: rec.dokument.typ,
      issueDate: issueDateKey || UNREADABLE_DOCUMENT_DATE_LABEL,
      supplierName: rec.dostawca.nazwa,
      siteLabel,
      totalNet: headerNet,
      totalGross: headerGross,
      settlementStatus: rec.stanRozliczenia?.status,
      signatureStatus: digitalSigned || physicalMatch ? 'SIGNED' : 'UNSIGNED',
      signedByName,
      hasPhysicalSignature: hasAnyPhysical,
    });

    matchedLines.push(...recLines);
  }

  const maxRows = Math.max(1, Math.min(120, querySpec.maxRows || 50));
  let truncated = false;
  let headers: SiteRetrieverHeaderRow[] | undefined;
  let lineItems: SiteRetrieverLineRow[] | undefined;

  if (querySpec.projection === 'HEADERS_ONLY') {
    truncated = matchedHeaders.length > maxRows;
    headers = matchedHeaders.slice(0, maxRows);
  } else if (querySpec.projection === 'LINE_ITEMS') {
    truncated = matchedLines.length > maxRows;
    lineItems = matchedLines.slice(0, maxRows);
  }

  const estimateObj = {
    matchedDocCount: matchedHeaders.length,
    matchedLineCount: matchedLines.length,
    totalNet,
    totalGross,
    ...(headers ? { headers } : {}),
    ...(lineItems ? { lineItems } : {}),
  };

  return {
    querySpec,
    matchedDocCount: matchedHeaders.length,
    matchedLineCount: matchedLines.length,
    totalNet,
    totalGross,
    truncated,
    ...(headers ? { headers } : {}),
    ...(lineItems ? { lineItems } : {}),
    payloadBytesEstimate: JSON.stringify(estimateObj).length,
  };
}

/**
 * Deterministyczna ocena wyniku Pobieracza za 0 zł.
 * Zwraca `null` wyłącznie dla `SEMANTIC_CHECK_LITE` (sygnał do odpalenia `LITE_CLASSIFIER`).
 */
export function evaluateSiteAuditDeterministically(
  output: SiteRetrieverOutput,
  evaluation: SiteAuditEvaluationRule,
  ruleText: string
): SiteAuditResult | null {
  const stats = {
    matchedDocCount: output.matchedDocCount,
    matchedLineCount: output.matchedLineCount,
    totalNet: output.totalNet,
    totalGross: output.totalGross,
    truncated: output.truncated,
    projection: output.querySpec.projection,
  };

  if (evaluation.kind === 'SEMANTIC_CHECK_LITE') {
    return null;
  }

  if (evaluation.kind === 'MAX_TOTAL_NET') {
    const limit = evaluation.thresholdPln ?? 0;
    const passed = output.totalNet <= limit;
    return {
      ruleText,
      passed,
      severity: passed ? 'OK' : 'VIOLATION',
      engineUsed: 'DETERMINISTIC_DSL',
      summaryPl: passed
        ? `OK: suma netto ${output.totalNet.toFixed(2)} PLN mieści się w limicie ${limit.toFixed(2)} PLN (${output.matchedDocCount} dok.).`
        : `Naruszenie: suma netto ${output.totalNet.toFixed(2)} PLN przekracza limit ${limit.toFixed(2)} PLN o ${(output.totalNet - limit).toFixed(2)} PLN.`,
      retrieverStats: stats,
      findings: passed
        ? []
        : (output.headers ?? []).slice(0, 10).map((h) => ({
            documentId: h.documentId,
            documentNumber: h.documentNumber,
            issueDate: h.issueDate,
            supplierName: h.supplierName,
            amountPln: h.totalNet ?? 0,
            reason: `Składa się na przekroczenie limitu netto (${limit.toFixed(2)} PLN).`,
          })),
    };
  }

  if (evaluation.kind === 'MAX_TOTAL_GROSS') {
    const limit = evaluation.thresholdPln ?? 0;
    const passed = output.totalGross <= limit;
    return {
      ruleText,
      passed,
      severity: passed ? 'OK' : 'VIOLATION',
      engineUsed: 'DETERMINISTIC_DSL',
      summaryPl: passed
        ? `OK: suma brutto ${output.totalGross.toFixed(2)} PLN mieści się w limicie ${limit.toFixed(2)} PLN (${output.matchedDocCount} dok.).`
        : `Naruszenie: suma brutto ${output.totalGross.toFixed(2)} PLN przekracza limit ${limit.toFixed(2)} PLN o ${(output.totalGross - limit).toFixed(2)} PLN.`,
      retrieverStats: stats,
      findings: passed
        ? []
        : (output.headers ?? []).slice(0, 10).map((h) => ({
            documentId: h.documentId,
            documentNumber: h.documentNumber,
            issueDate: h.issueDate,
            supplierName: h.supplierName,
            amountPln: h.totalGross ?? 0,
            reason: `Składa się na przekroczenie limitu brutto (${limit.toFixed(2)} PLN).`,
          })),
    };
  }

  if (evaluation.kind === 'FORBID_ANY_MATCH') {
    const hasMatch =
      output.querySpec.projection === 'LINE_ITEMS'
        ? output.matchedLineCount > 0
        : output.matchedDocCount > 0;
    const findings: SiteAuditFinding[] =
      output.querySpec.projection === 'LINE_ITEMS'
        ? (output.lineItems ?? []).slice(0, 20).map((l) => ({
            documentId: l.documentId,
            documentNumber: l.documentNumber,
            issueDate: l.issueDate,
            supplierName: l.supplierName,
            productName: l.productName,
            amountPln: l.grossValue ?? l.netValue ?? undefined,
            reason: 'Wykryto pozycję objętą zakazem / warunkiem zasady.',
          }))
        : (output.headers ?? []).slice(0, 20).map((h) => ({
            documentId: h.documentId,
            documentNumber: h.documentNumber,
            issueDate: h.issueDate,
            supplierName: h.supplierName,
            amountPln: h.totalGross ?? h.totalNet ?? undefined,
            reason: 'Wykryto dokument objęty warunkiem zasady.',
          }));

    return {
      ruleText,
      passed: !hasMatch,
      severity: hasMatch ? 'VIOLATION' : 'OK',
      engineUsed: 'DETERMINISTIC_DSL',
      summaryPl: hasMatch
        ? `Naruszenie: znaleziono ${output.matchedLineCount || output.matchedDocCount} pasujących wpisów (${output.totalGross.toFixed(2)} PLN brutto).`
        : 'OK: nie znaleziono żadnych naruszeń spełniających warunek zasady.',
      retrieverStats: stats,
      findings,
    };
  }

  // MAX_UNIT_PRICE
  const maxUnit = evaluation.thresholdPln ?? 0;
  const overLines = (output.lineItems ?? []).filter(
    (l) => typeof l.unitNetPrice === 'number' && l.unitNetPrice > maxUnit
  );
  const passed = overLines.length === 0;
  return {
    ruleText,
    passed,
    severity: passed ? 'OK' : 'VIOLATION',
    engineUsed: 'DETERMINISTIC_DSL',
    summaryPl: passed
      ? `OK: żadna z ${output.matchedLineCount} sprawdzonych pozycji nie przekracza ceny jednostkowej ${maxUnit.toFixed(2)} PLN netto.`
      : `Naruszenie: ${overLines.length} poz. przekracza cenę jednostkową ${maxUnit.toFixed(2)} PLN netto.`,
    retrieverStats: stats,
    findings: overLines.slice(0, 20).map((l) => ({
      documentId: l.documentId,
      documentNumber: l.documentNumber,
      issueDate: l.issueDate,
      supplierName: l.supplierName,
      productName: l.productName,
      amountPln: l.unitNetPrice ?? undefined,
      reason: `Cena jedn. netto ${l.unitNetPrice?.toFixed(2)} PLN > limit ${maxUnit.toFixed(2)} PLN.`,
    })),
  };
}
