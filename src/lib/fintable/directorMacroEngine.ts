// src/lib/fintable/directorMacroEngine.ts
//
// Deterministyczny silnik Arkusza Zarządczego Dyrekcji i Szefa.
// Łączy pakiety FV↔WZ (SettlementReportRecord) oraz faktury bez WZ (DirectorStandaloneInvoiceRecord)
// w jednolity zbiór wierszy i bezpiecznie wykonuje receptury makr (bez eval()).

import { evaluateSafeExpression, type EvalScope, type EvalValue } from './safeExpressionEvaluator';
import type {
  DirectorCustomColumnDef,
  DirectorLineOverride,
  DirectorMacroHighlightColor,
  DirectorMacroStep,
  DirectorStandaloneInvoiceRecord,
  SettlementReportRecord,
  VirtualCostSplitEntry,
} from './types';

export type DirectorRowSourceType = 'FV_WZ' | 'FV_NO_WZ';

export interface DirectorSheetRow {
  rowKey: string; // unikalny klucz: `${sourceType}:${sourceId}:${lineId}`
  sourceType: DirectorRowSourceType;
  sourceId: string; // settlementReportId lub documentId
  documentId?: string;
  lineId: string;
  siteName: string; // oryginalna budowa
  effectiveSiteName: string; // po ewentualnym przepisaniu Dyrektora
  supplierName: string;
  monthKey: string;
  invoiceNumber: string;
  invoiceLineLp: number;
  productName: string;
  wzSummary: string;
  wzCount: number;
  wzNumbers: string[];
  wzQuantity: number;
  wzUnit: string;
  wzBreakdown: Array<{ wzNumber: string; quantity: number; unit: string; net: number }>;
  baseDocKind?: 'WZ' | 'UMOWA' | 'REZERWACJA' | 'NONE';
  isUnpricedBase?: boolean;
  quantity: number;
  unit: string;
  unitPrice: number;
  fvNet: number;
  wzNet: number;
  diff: number;
  status: string;
  category: string;
  directorNote: string;
  virtualSplit?: VirtualCostSplitEntry[];
  customFields: Record<string, string | number | boolean | null>;
  isEdited: boolean;
  computed: Record<string, EvalValue>;
  highlightColor?: DirectorMacroHighlightColor;
}

export interface DirectorGroupedRow {
  groupKey: string;
  groupValues: Record<string, string>;
  rowCount: number;
  aggregations: Record<string, number>;
  rows: DirectorSheetRow[];
}

export interface DirectorComputedColumnMeta {
  columnKey: string;
  label: string;
  format: 'currency' | 'number' | 'percent' | 'text' | 'boolean';
  expression: string;
}

export interface DirectorMacroExecutionResult {
  rows: DirectorSheetRow[];
  totalInputRows: number;
  computedColumns: DirectorComputedColumnMeta[];
  grouped: {
    groupFields: string[];
    aggregations: Array<{
      field: string;
      op: 'sum' | 'avg' | 'min' | 'max' | 'count';
      as: string;
      label: string;
      format?: 'currency' | 'number' | 'percent';
    }>;
    groups: DirectorGroupedRow[];
  } | null;
  visibleColumns: string[] | null;
  warnings: string[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function roundQty(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function normalizeText(val: unknown): string {
  return String(val ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim();
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function makeDirectorRowKey(
  sourceType: DirectorRowSourceType,
  sourceId: string,
  lineId: string
): string {
  return `${sourceType}:${sourceId}:${lineId}`;
}

export function buildUnifiedDirectorRows(params: {
  reports: SettlementReportRecord[];
  standaloneInvoices?: DirectorStandaloneInvoiceRecord[];
  draftEditsBySource?: Record<string, Record<string, DirectorLineOverride>>;
}): DirectorSheetRow[] {
  const rows: DirectorSheetRow[] = [];
  const drafts = params.draftEditsBySource ?? {};

  for (const r of params.reports) {
    const sourceKey = `FV_WZ:${r.id}`;
    const savedEdits = r.korektyDyrektora ?? {};
    const draftEdits = drafts[sourceKey] ?? drafts[r.id] ?? {};
    const monthKey = r.meta.monthKey || String(r.createdAtIso || '').slice(0, 7);
    const primaryDocId = r.meta.invoiceIds?.[0];

    for (const m of r.powiazaniaPozycji ?? []) {
      const ov: DirectorLineOverride = {
        ...(savedEdits[m.id] ?? {}),
        ...(draftEdits[m.id] ?? {}),
      };
      const sources = m.wzSources ?? [];
      const hasContractSource = sources.some(
        (s) =>
          s.wzDocumentId?.startsWith('ctx_') ||
          s.sourceDocType === 'UMOWA' ||
          s.sourceDocType === 'ANEKS' ||
          s.sourceDocType === 'ZLECENIE' ||
          s.sourceDocType === 'OFERTA_WARUNKI'
      );
      const hasCommercialSource = sources.some(
        (s) =>
          s.sourceDocType === 'INNY' ||
          s.sourceDocType === 'PROFORMA' ||
          s.sourceDocType === 'PARAGON'
      );
      const baseDocKind: 'WZ' | 'UMOWA' | 'REZERWACJA' | 'NONE' = hasContractSource
        ? 'UMOWA'
        : hasCommercialSource
          ? 'REZERWACJA'
          : sources.length > 0
            ? 'WZ'
            : 'NONE';
      const isUnpricedBase =
        (baseDocKind === 'UMOWA' || baseDocKind === 'REZERWACJA') &&
        (m.wzTotalNetMatched === null || m.wzTotalNetMatched === undefined);
      const fvNet = round2(Number(m.invoiceNetValue ?? 0));
      const wzNet = isUnpricedBase ? 0 : round2(Number(m.wzTotalNetMatched ?? 0));
      const diff = isUnpricedBase ? 0 : round2(fvNet - wzNet);
      const qty = Number(m.invoiceQuantity ?? 0);
      const unitPrice = qty > 0 ? round2(fvNet / qty) : fvNet;
      const category = ov.category ?? '';
      const effectiveSiteName = ov.reassignedSiteName?.trim() || r.meta.siteName;
      const directorNote = ov.directorNote ?? '';
      const customFields = { ...(ov.customFields ?? {}) };
      const hasCustom = Object.values(customFields).some(
        (v) => v !== null && v !== undefined && String(v).trim() !== ''
      );
      const hasSplit = Array.isArray(ov.virtualSplit) && ov.virtualSplit.length > 0;
      const isEdited = Boolean(
        category.trim() ||
          (ov.reassignedSiteName && ov.reassignedSiteName !== r.meta.siteName) ||
          directorNote.trim() ||
          hasCustom ||
          hasSplit
      );
      const wzNumbers = (m.wzSources ?? []).map((s) => s.wzNumber);
      const wzSummary = (m.wzSources ?? [])
        .map((s) => `${s.wzNumber} (${s.wzQuantityAllocated} ${s.wzUnit})`)
        .join(', ');
      const wzBreakdown = (m.wzSources ?? []).map((s) => ({
        wzNumber: s.wzNumber,
        quantity: roundQty(Number(s.wzQuantityAllocated ?? 0)),
        unit: s.wzUnit || m.invoiceUnit || 'szt',
        net: round2(Number(s.wzNetAllocated ?? 0)),
      }));
      const wzQuantity = roundQty(
        wzBreakdown.reduce((sum, item) => sum + item.quantity, 0)
      );
      const wzUnit = wzBreakdown[0]?.unit || m.invoiceUnit || 'szt';

      rows.push({
        rowKey: makeDirectorRowKey('FV_WZ', r.id, m.id),
        sourceType: 'FV_WZ',
        sourceId: r.id,
        documentId: primaryDocId,
        lineId: m.id,
        siteName: r.meta.siteName,
        effectiveSiteName,
        supplierName: r.meta.supplierName,
        monthKey,
        invoiceNumber: m.invoiceNumber || r.meta.invoiceNumbers[0] || r.id,
        invoiceLineLp: m.invoiceLineLp,
        productName: m.invoiceProductName,
        wzSummary,
        wzCount: wzNumbers.length,
        wzNumbers,
        wzQuantity,
        wzUnit,
        wzBreakdown,
        baseDocKind,
        isUnpricedBase,
        quantity: qty,
        unit: m.invoiceUnit || 'szt',
        unitPrice,
        fvNet,
        wzNet,
        diff,
        status: m.status,
        category,
        directorNote,
        virtualSplit: hasSplit ? ov.virtualSplit : undefined,
        customFields,
        isEdited,
        computed: {},
      });
    }
  }

  for (const inv of params.standaloneInvoices ?? []) {
    const sourceKey = `FV_NO_WZ:${inv.documentId}`;
    const savedEdits = inv.korektyDyrektora ?? {};
    const draftEdits = drafts[sourceKey] ?? drafts[inv.documentId] ?? {};
    const sourceLines =
      inv.lines.length > 0
        ? inv.lines
        : [
            {
              id: 'line_1',
              lp: 1,
              productName: `Faktura bez WZ ${inv.invoiceNumber}`,
              quantity: 1,
              unit: 'kpl',
              unitPriceNet: inv.totalNet,
              netValue: inv.totalNet,
            },
          ];

    for (const line of sourceLines) {
      const ov: DirectorLineOverride = {
        ...(savedEdits[line.id] ?? {}),
        ...(draftEdits[line.id] ?? {}),
      };
      const fvNet = round2(Number(line.netValue ?? 0));
      const qty = Number(line.quantity ?? 0);
      const unitPrice =
        line.unitPriceNet !== null && Number.isFinite(line.unitPriceNet)
          ? round2(line.unitPriceNet)
          : qty > 0
            ? round2(fvNet / qty)
            : fvNet;
      const category = ov.category ?? '';
      const effectiveSiteName = ov.reassignedSiteName?.trim() || inv.siteName;
      const directorNote = ov.directorNote ?? '';
      const customFields = { ...(ov.customFields ?? {}) };
      const hasCustom = Object.values(customFields).some(
        (v) => v !== null && v !== undefined && String(v).trim() !== ''
      );
      const hasSplit = Array.isArray(ov.virtualSplit) && ov.virtualSplit.length > 0;
      const isEdited = Boolean(
        category.trim() ||
          (ov.reassignedSiteName && ov.reassignedSiteName !== inv.siteName) ||
          directorNote.trim() ||
          hasCustom ||
          hasSplit
      );

      rows.push({
        rowKey: makeDirectorRowKey('FV_NO_WZ', inv.documentId, line.id),
        sourceType: 'FV_NO_WZ',
        sourceId: inv.documentId,
        documentId: inv.documentId,
        lineId: line.id,
        siteName: inv.siteName,
        effectiveSiteName,
        supplierName: inv.supplierName,
        monthKey: inv.monthKey,
        invoiceNumber: inv.invoiceNumber,
        invoiceLineLp: line.lp,
        productName: line.productName,
        wzSummary: 'Bez WZ',
        wzCount: 0,
        wzNumbers: [],
        wzQuantity: 0,
        wzUnit: line.unit || 'szt',
        wzBreakdown: [],
        quantity: qty,
        unit: line.unit || 'szt',
        unitPrice,
        fvNet,
        wzNet: 0,
        diff: fvNet,
        status: 'NO_WZ',
        category,
        directorNote,
        virtualSplit: hasSplit ? ov.virtualSplit : undefined,
        customFields,
        isEdited,
        computed: {},
      });
    }
  }

  return rows;
}

export function readDirectorRowField(row: DirectorSheetRow, field: string): EvalValue {
  if (field.startsWith('custom.')) {
    const key = field.slice(7);
    return row.customFields[key] ?? null;
  }
  if (field.startsWith('custom_')) {
    const key = field.slice(7);
    return row.customFields[key] ?? null;
  }
  if (field.startsWith('computed.')) {
    const key = field.slice(9);
    return row.computed[key] ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(row.computed, field)) {
    return row.computed[field] ?? null;
  }

  switch (field) {
    case 'sourceType':
      return row.sourceType;
    case 'siteName':
      return row.siteName;
    case 'effectiveSiteName':
    case 'site':
      return row.effectiveSiteName;
    case 'supplierName':
    case 'supplier':
      return row.supplierName;
    case 'monthKey':
    case 'month':
      return row.monthKey;
    case 'invoiceNumber':
      return row.invoiceNumber;
    case 'invoiceLineLp':
    case 'lp':
      return row.invoiceLineLp;
    case 'productName':
    case 'product':
      return row.productName;
    case 'wzSummary':
    case 'wz':
      return row.wzSummary;
    case 'wzCount':
      return row.wzCount;
    case 'wzQuantity':
      return row.wzQuantity;
    case 'quantity':
      return row.quantity;
    case 'unit':
      return row.unit;
    case 'unitPrice':
      return row.unitPrice;
    case 'fvNet':
      return row.fvNet;
    case 'wzNet':
      return row.wzNet;
    case 'diff':
      return row.diff;
    case 'status':
      return row.status;
    case 'category':
      return row.category;
    case 'directorNote':
    case 'note':
      return row.directorNote;
    case 'isEdited':
      return row.isEdited;
    default:
      if (Object.prototype.hasOwnProperty.call(row.customFields, field)) {
        return row.customFields[field] ?? null;
      }
      return null;
  }
}

function buildEvalScope(row: DirectorSheetRow): EvalScope {
  const scope: EvalScope = {
    sourceType: row.sourceType,
    siteName: row.siteName,
    effectiveSiteName: row.effectiveSiteName,
    site: row.effectiveSiteName,
    supplierName: row.supplierName,
    supplier: row.supplierName,
    monthKey: row.monthKey,
    invoiceNumber: row.invoiceNumber,
    invoiceLineLp: row.invoiceLineLp,
    lp: row.invoiceLineLp,
    productName: row.productName,
    product: row.productName,
    wzSummary: row.wzSummary,
    wzCount: row.wzCount,
    wzQuantity: row.wzQuantity,
    quantity: row.quantity,
    unit: row.unit,
    unitPrice: row.unitPrice,
    fvNet: row.fvNet,
    wzNet: row.wzNet,
    diff: row.diff,
    status: row.status,
    category: row.category,
    directorNote: row.directorNote,
    isEdited: row.isEdited,
  };
  for (const [k, v] of Object.entries(row.customFields)) {
    scope[`custom_${k}`] = v;
    scope[`custom.${k}`] = v;
  }
  for (const [k, v] of Object.entries(row.computed)) {
    scope[k] = v;
    scope[`computed.${k}`] = v;
  }
  return scope;
}

function matchesCondition(
  actual: EvalValue,
  operator: string,
  target: string | number | boolean | string[] | undefined
): boolean {
  if (operator === 'is_empty') {
    return actual === null || actual === undefined || String(actual).trim() === '';
  }
  if (operator === 'is_not_empty') {
    return actual !== null && actual !== undefined && String(actual).trim() !== '';
  }
  if (operator === 'in') {
    const list = Array.isArray(target) ? target.map(normalizeText) : [normalizeText(target)];
    return list.includes(normalizeText(actual));
  }
  if (operator === 'contains') {
    return normalizeText(actual).includes(normalizeText(target));
  }
  if (operator === 'not_contains') {
    return !normalizeText(actual).includes(normalizeText(target));
  }
  if (operator === 'gt' || operator === 'gte' || operator === 'lt' || operator === 'lte') {
    const aNum = toFiniteNumber(actual);
    const tNum = toFiniteNumber(target);
    if (aNum === null || tNum === null) return false;
    if (operator === 'gt') return aNum > tNum;
    if (operator === 'gte') return aNum >= tNum;
    if (operator === 'lt') return aNum < tNum;
    return aNum <= tNum;
  }
  if (operator === 'eq' || operator === 'neq') {
    const aNum = toFiniteNumber(actual);
    const tNum = toFiniteNumber(target);
    const equal =
      aNum !== null && tNum !== null
        ? Math.abs(aNum - tNum) <= 0.0001
        : normalizeText(actual) === normalizeText(target);
    return operator === 'eq' ? equal : !equal;
  }
  return true;
}

export const DIRECTOR_STANDARD_FIELDS: Array<{
  key: string;
  label: string;
  type: 'text' | 'number' | 'currency' | 'boolean';
}> = [
  { key: 'sourceType', label: 'Źródło (FV↔WZ / FV bez WZ)', type: 'text' },
  { key: 'effectiveSiteName', label: 'Budowa (efektywna)', type: 'text' },
  { key: 'siteName', label: 'Budowa (źródłowa)', type: 'text' },
  { key: 'supplierName', label: 'Dostawca', type: 'text' },
  { key: 'monthKey', label: 'Miesiąc', type: 'text' },
  { key: 'invoiceNumber', label: 'Nr faktury', type: 'text' },
  { key: 'invoiceLineLp', label: 'Lp', type: 'number' },
  { key: 'productName', label: 'Pozycja / Materiał', type: 'text' },
  { key: 'wzSummary', label: 'Podpięte WZ', type: 'text' },
  { key: 'wzCount', label: 'Liczba WZ', type: 'number' },
  { key: 'wzQuantity', label: 'Ilość WZ (suma)', type: 'number' },
  { key: 'quantity', label: 'Ilość FV', type: 'number' },
  { key: 'unit', label: 'J.m.', type: 'text' },
  { key: 'unitPrice', label: 'Cena jedn. netto', type: 'currency' },
  { key: 'fvNet', label: 'FV netto (zł)', type: 'currency' },
  { key: 'wzNet', label: 'WZ netto (zł)', type: 'currency' },
  { key: 'diff', label: 'Różnica FV−WZ (zł)', type: 'currency' },
  { key: 'status', label: 'Status parowania', type: 'text' },
  { key: 'category', label: 'Kategoria (Dyrektor)', type: 'text' },
  { key: 'directorNote', label: 'Notatka Dyrektora', type: 'text' },
  { key: 'isEdited', label: 'Czy zmienione', type: 'boolean' },
];

export function describeAvailableDirectorFields(customColumns: DirectorCustomColumnDef[]): string {
  const std = DIRECTOR_STANDARD_FIELDS.map((f) => `- ${f.key} (${f.type}): ${f.label}`).join('\n');
  const cust =
    customColumns.length > 0
      ? '\nWłasne kolumny użytkownika:\n' +
        customColumns
          .map((c) => `- custom.${c.key} (${c.type}): ${c.label}${c.options?.length ? ` [opcje: ${c.options.join(', ')}]` : ''}`)
          .join('\n')
      : '';
  return `${std}${cust}`;
}

export function executeDirectorMacro(
  inputRows: DirectorSheetRow[],
  steps: DirectorMacroStep[]
): DirectorMacroExecutionResult {
  const warnings: string[] = [];
  let rows: DirectorSheetRow[] = inputRows.map((r) => ({
    ...r,
    computed: { ...r.computed },
    highlightColor: undefined,
  }));
  const computedColumns: DirectorComputedColumnMeta[] = [];
  let grouped: DirectorMacroExecutionResult['grouped'] = null;
  let visibleColumns: string[] | null = null;

  for (const step of steps) {
    switch (step.type) {
      case 'computed_column': {
        computedColumns.push({
          columnKey: step.columnKey,
          label: step.label,
          format: step.format,
          expression: step.expression,
        });
        let stepErrored = false;
        for (const row of rows) {
          try {
            const val = evaluateSafeExpression(step.expression, buildEvalScope(row));
            row.computed[step.columnKey] = val;
          } catch (err) {
            row.computed[step.columnKey] = null;
            if (!stepErrored) {
              warnings.push(
                `Błąd w kolumnie "${step.label}": ${err instanceof Error ? err.message : 'nieznany błąd'}`
              );
              stepErrored = true;
            }
          }
        }
        break;
      }

      case 'filter': {
        rows = rows.filter((row) =>
          matchesCondition(readDirectorRowField(row, step.field), step.operator, step.value)
        );
        break;
      }

      case 'highlight': {
        for (const row of rows) {
          if (matchesCondition(readDirectorRowField(row, step.field), step.operator, step.value)) {
            row.highlightColor = step.color;
          }
        }
        break;
      }

      case 'sort': {
        const dir = step.direction === 'desc' ? -1 : 1;
        rows.sort((a, b) => {
          const av = readDirectorRowField(a, step.field);
          const bv = readDirectorRowField(b, step.field);
          const aNum = toFiniteNumber(av);
          const bNum = toFiniteNumber(bv);
          if (aNum !== null && bNum !== null) {
            return (aNum - bNum) * dir;
          }
          return String(av ?? '').localeCompare(String(bv ?? ''), 'pl') * dir;
        });
        break;
      }

      case 'group_by': {
        const map = new Map<string, DirectorGroupedRow>();
        for (const row of rows) {
          const groupValues: Record<string, string> = {};
          const parts: string[] = [];
          for (const gf of step.groupFields) {
            const raw = readDirectorRowField(row, gf);
            const str = raw === null || raw === undefined || String(raw).trim() === '' ? '(brak)' : String(raw);
            groupValues[gf] = str;
            parts.push(`${gf}=${str}`);
          }
          const gKey = parts.join('||');
          let bucket = map.get(gKey);
          if (!bucket) {
            bucket = {
              groupKey: gKey,
              groupValues,
              rowCount: 0,
              aggregations: {},
              rows: [],
            };
            map.set(gKey, bucket);
          }
          bucket.rows.push(row);
          bucket.rowCount += 1;
        }

        const groups: DirectorGroupedRow[] = Array.from(map.values()).map((bucket) => {
          const aggs: Record<string, number> = {};
          for (const agg of step.aggregations) {
            if (agg.op === 'count') {
              aggs[agg.as] = bucket.rowCount;
              continue;
            }
            const nums = bucket.rows
              .map((r) => toFiniteNumber(readDirectorRowField(r, agg.field)))
              .filter((n): n is number => n !== null);
            if (nums.length === 0) {
              aggs[agg.as] = 0;
              continue;
            }
            const roundAgg =
              agg.field === 'quantity' || agg.field === 'wzQuantity' || agg.format === 'number'
                ? roundQty
                : round2;
            if (agg.op === 'sum') aggs[agg.as] = roundAgg(nums.reduce((s, n) => s + n, 0));
            else if (agg.op === 'avg') aggs[agg.as] = roundAgg(nums.reduce((s, n) => s + n, 0) / nums.length);
            else if (agg.op === 'min') aggs[agg.as] = roundAgg(Math.min(...nums));
            else if (agg.op === 'max') aggs[agg.as] = roundAgg(Math.max(...nums));
          }
          return { ...bucket, aggregations: aggs };
        });

        grouped = {
          groupFields: step.groupFields,
          aggregations: step.aggregations,
          groups,
        };
        break;
      }

      case 'select_columns': {
        visibleColumns = step.visibleColumns;
        break;
      }
    }
  }

  return {
    rows,
    totalInputRows: inputRows.length,
    computedColumns,
    grouped,
    visibleColumns,
    warnings,
  };
}
