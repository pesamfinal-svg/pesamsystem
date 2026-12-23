import { formatCategoryFullLabel } from './categoryCatalog';
import { extractSiteLabel } from './documentsDatabaseAnalytics';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import type {
  ConstructionSite,
  DocumentType,
  FunctionItemHit,
  FunctionSignatureHit,
  FunctionSummaryRow,
  IncomingDocumentRecord,
  OperatorRole,
  PhysicalSignatureVerification,
  RelativeDateRange,
  SafeFieldPredicate,
  SafePredicateField,
  WorkspaceFunction,
  WorkspaceFunctionExecutionResult,
  WorkspaceFunctionSpec,
  WorkspaceParamKey,
  WorkspacePivotMatrix,
  WorkspaceStackedSeriesPoint,
} from './types';

function normalizePolish(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function pickField(
  row: { zWydruku: Record<string, string | number | null>; wirtualneWyliczone: Record<string, string | number | null> },
  regex: RegExp
): string | number | null {
  for (const [k, v] of Object.entries(row.zWydruku)) {
    if (v !== null && v !== '' && regex.test(k)) return v;
  }
  for (const [k, v] of Object.entries(row.wirtualneWyliczone)) {
    if (v !== null && v !== '' && regex.test(k)) return v;
  }
  return null;
}

function matchesKeywordFlex(haystack: string, keyword: string): boolean {
  const h = normalizePolish(haystack);
  const k = normalizePolish(keyword);
  if (!k) return true;
  if (h.includes(k)) return true;
  // Simple Polish inflection stem match for words >= 5 chars (e.g. "styropianem" -> "styropia", "worki" -> "work")
  if (k.length >= 5) {
    const stem = k.slice(0, Math.max(4, k.length - 2));
    if (h.includes(stem)) return true;
  }
  return false;
}

function matchesAnyKeyword(haystack: string, keywords?: string[]): boolean {
  if (!keywords || keywords.length === 0) return true;
  return keywords.some((kw) => matchesKeywordFlex(haystack, kw));
}

function isDocumentSigned(rec: IncomingDocumentRecord): boolean {
  const st = rec.obiegPodpisow?.status;
  return st === 'PODPISANY_AUTOMATYCZNIE' || st === 'PODPISANY_RECZNIE';
}

function getAllDocumentSignatures(rec: IncomingDocumentRecord): PhysicalSignatureVerification[] {
  const list: PhysicalSignatureVerification[] = [];
  if (Array.isArray(rec.fizycznePodpisy) && rec.fizycznePodpisy.length > 0) {
    list.push(...rec.fizycznePodpisy);
  }
  if (rec.weryfikacjaPodpisuFizycznego) {
    const primary = rec.weryfikacjaPodpisuFizycznego;
    const already = list.some(
      (s) =>
        s.zweryfikowanoIso === primary.zweryfikowanoIso &&
        s.wycinekEtykieta === primary.wycinekEtykieta
    );
    if (!already) list.unshift(primary);
  }
  return list;
}

function matchesSignerName(haystack: string, query: string): boolean {
  const h = normalizePolish(haystack);
  const q = normalizePolish(query);
  if (!q) return true;
  if (!h) return false;
  if (h.includes(q)) return true;
  // Handle Polish genitive/declension (e.g. "Wacka" -> "wac", "Moniki" -> "monik", "Marka" -> "mar")
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  return tokens.some((tok) => {
    const stem = tok.length >= 5 ? tok.slice(0, tok.length - 2) : tok.slice(0, 3);
    return h.includes(stem);
  });
}

function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveRelativeDateBounds(
  preset: RelativeDateRange,
  now: Date = new Date()
): { from: string; to: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = formatYmd(today);
  switch (preset) {
    case 'TODAY':
      return { from: to, to };
    case 'LAST_7_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return { from: formatYmd(start), to };
    }
    case 'LAST_30_DAYS': {
      const start = new Date(today);
      start.setDate(start.getDate() - 29);
      return { from: formatYmd(start), to };
    }
    case 'THIS_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: formatYmd(start), to };
    }
    case 'LAST_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: formatYmd(start), to: formatYmd(end) };
    }
    case 'THIS_YEAR': {
      const start = new Date(today.getFullYear(), 0, 1);
      return { from: formatYmd(start), to };
    }
  }
}

export function applyRuntimeParamOverrides(
  spec: WorkspaceFunctionSpec,
  overrides?: Partial<Record<WorkspaceParamKey, unknown>>
): WorkspaceFunctionSpec {
  if (!overrides || Object.keys(overrides).length === 0) return spec;
  const next: WorkspaceFunctionSpec = { ...spec };

  if ('siteQuery' in overrides) {
    const val = String(overrides.siteQuery ?? '').trim();
    next.siteQuery = val || undefined;
  }
  if ('supplierQuery' in overrides) {
    const val = String(overrides.supplierQuery ?? '').trim();
    next.supplierQuery = val || undefined;
  }
  if ('docTypes' in overrides) {
    const raw = overrides.docTypes;
    if (Array.isArray(raw)) {
      const list = raw.map((x) => String(x).trim()).filter(Boolean) as DocumentType[];
      next.docTypes = list.length > 0 ? list : undefined;
    } else if (typeof raw === 'string') {
      next.docTypes = raw.trim() && raw !== 'ALL' ? [raw.trim() as DocumentType] : undefined;
    }
  }
  if ('relativeDateRange' in overrides) {
    const val = String(overrides.relativeDateRange ?? '').trim();
    next.relativeDateRange = val && val !== 'ALL' ? (val as RelativeDateRange) : undefined;
  }
  if ('dateFrom' in overrides) {
    const val = String(overrides.dateFrom ?? '').trim();
    next.dateFrom = val || undefined;
  }
  if ('dateTo' in overrides) {
    const val = String(overrides.dateTo ?? '').trim();
    next.dateTo = val || undefined;
  }
  if ('minGross' in overrides) {
    const raw = overrides.minGross;
    if (raw === '' || raw === null || raw === undefined) {
      next.minGross = undefined;
    } else {
      const n = Number(String(raw).replace(',', '.'));
      next.minGross = Number.isFinite(n) ? n : undefined;
    }
  }
  if ('maxGross' in overrides) {
    const raw = overrides.maxGross;
    if (raw === '' || raw === null || raw === undefined) {
      next.maxGross = undefined;
    } else {
      const n = Number(String(raw).replace(',', '.'));
      next.maxGross = Number.isFinite(n) ? n : undefined;
    }
  }
  if ('keywords' in overrides) {
    const raw = overrides.keywords;
    if (Array.isArray(raw)) {
      const list = raw.map((x) => String(x).trim()).filter(Boolean);
      next.keywords = list.length > 0 ? list : undefined;
    } else if (typeof raw === 'string') {
      const list = raw
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      next.keywords = list.length > 0 ? list : undefined;
    }
  }
  if ('approvalStatus' in overrides) {
    const val = String(overrides.approvalStatus ?? '').trim();
    next.approvalStatus = (val || 'ALL') as WorkspaceFunctionSpec['approvalStatus'];
  }
  if ('physicalSignatureStatus' in overrides) {
    const val = String(overrides.physicalSignatureStatus ?? '').trim();
    next.physicalSignatureStatus = (val || 'ALL') as WorkspaceFunctionSpec['physicalSignatureStatus'];
  }
  if ('settlementStatus' in overrides) {
    const val = String(overrides.settlementStatus ?? '').trim();
    next.settlementStatus = (val || 'ALL') as WorkspaceFunctionSpec['settlementStatus'];
  }

  return next;
}

function readSafePredicateField(
  rec: IncomingDocumentRecord,
  field: SafePredicateField
): string | number | null {
  switch (field) {
    case 'dokument.typ':
      return rec.dokument.typ;
    case 'dokument.numer':
      return rec.dokument.numer;
    case 'dokument.dataWystawienia':
      return rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10);
    case 'dostawca.nazwa':
      return rec.dostawca.nazwa;
    case 'dostawca.nip':
      return rec.dostawca.nip;
    case 'podsumowanie.razemNetto':
      return rec.podsumowanie.razemNetto ?? null;
    case 'podsumowanie.razemBrutto':
      return rec.podsumowanie.razemBrutto ?? null;
    case 'obiegPodpisow.status':
      return rec.obiegPodpisow?.status ?? 'OCZEKUJE_NA_PODPIS';
    case 'obiegKorekty.status':
      return rec.obiegKorekty?.status ?? 'BRAK';
    case 'stanRozliczenia.status':
      return rec.stanRozliczenia?.status ?? 'OTWARTA';
    case 'audytMatematyczny.status':
      return rec.audytMatematyczny.status;
    case 'polaDodatkowe.przypisanaBudowa':
      return extractSiteLabel(rec);
  }
}

function evaluateSafePredicate(
  rec: IncomingDocumentRecord,
  pred: SafeFieldPredicate
): boolean {
  const actual = readSafePredicateField(rec, pred.field);
  if (pred.op === 'IS_EMPTY') {
    return actual === null || actual === undefined || String(actual).trim() === '';
  }
  if (pred.op === 'IS_NOT_EMPTY') {
    return actual !== null && actual !== undefined && String(actual).trim() !== '';
  }
  const target = pred.value;
  if (target === undefined) return true;

  if (pred.op === 'GT' || pred.op === 'GTE' || pred.op === 'LT' || pred.op === 'LTE') {
    const aNum = toNumberOrNull(actual);
    const tNum = toNumberOrNull(target);
    if (aNum === null || tNum === null) {
      const aStr = String(actual ?? '');
      const tStr = String(target);
      if (pred.op === 'GT') return aStr > tStr;
      if (pred.op === 'GTE') return aStr >= tStr;
      if (pred.op === 'LT') return aStr < tStr;
      return aStr <= tStr;
    }
    if (pred.op === 'GT') return aNum > tNum;
    if (pred.op === 'GTE') return aNum >= tNum;
    if (pred.op === 'LT') return aNum < tNum;
    return aNum <= tNum;
  }

  const aNorm = normalizePolish(String(actual ?? ''));
  const tNorm = normalizePolish(String(target));
  if (pred.op === 'EQ') return aNorm === tNorm;
  if (pred.op === 'NEQ') return aNorm !== tNorm;
  if (pred.op === 'CONTAINS') return matchesKeywordFlex(String(actual ?? ''), String(target));
  return true;
}

function getRecordIssueDate(rec: IncomingDocumentRecord): string {
  return resolveDocumentDateKey(rec.dokument.dataWystawienia);
}

function getIsoWeekKey(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return UNREADABLE_DOCUMENT_DATE_LABEL;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-T${String(weekNo).padStart(2, '0')}`;
}

function resolveGroupKey(
  rec: IncomingDocumentRecord,
  groupBy: NonNullable<WorkspaceFunctionSpec['groupBy']>
): { key: string; sublabel?: string } {
  const dateStr = getRecordIssueDate(rec);
  switch (groupBy) {
    case 'SITE':
      return { key: extractSiteLabel(rec) };
    case 'SUPPLIER':
      return {
        key: rec.dostawca.nazwa || 'Nieznany dostawca',
        sublabel: rec.dostawca.nip ? `NIP ${rec.dostawca.nip}` : undefined,
      };
    case 'MONTH':
      return { key: resolveDocumentMonthKey(rec.dokument.dataWystawienia) || UNREADABLE_DOCUMENT_DATE_LABEL };
    case 'WEEK':
      return { key: getIsoWeekKey(dateStr) };
    case 'DAY':
      return { key: dateStr || UNREADABLE_DOCUMENT_DATE_LABEL };
    case 'DOC_TYPE':
      return { key: rec.dokument.typ };
    case 'SETTLEMENT_STATUS':
      return { key: rec.stanRozliczenia?.status ?? 'OTWARTA' };
    case 'SIGNATURE_STATUS': {
      const sigs = getAllDocumentSignatures(rec);
      if (sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA')) {
        return { key: 'Zweryfikowany fizyczny' };
      }
      if (sigs.some((s) => s.status === 'OCZEKUJE_NA_ZATWIERDZENIE')) {
        return { key: 'Do zatwierdzenia Tak/Nie' };
      }
      if (isDocumentSigned(rec)) {
        return { key: 'Podpisany w obiegu' };
      }
      return { key: 'Bez podpisu' };
    }
    case 'CATEGORY': {
      const firstCat = rec.tabelaPozycji.find((r) => r.klasyfikacja?.categoryId)?.klasyfikacja
        ?.categoryId;
      return {
        key: firstCat ? formatCategoryFullLabel(firstCat) : 'Bez kategorii',
        sublabel: firstCat,
      };
    }
    case 'NONE':
    default:
      return { key: extractSiteLabel(rec) };
  }
}

function buildStackedSeriesFromDocs(
  records: IncomingDocumentRecord[],
  groupBy: WorkspaceFunctionSpec['groupBy'] = 'SITE'
): WorkspaceStackedSeriesPoint[] {
  const effectiveGroup = groupBy && groupBy !== 'NONE' ? groupBy : 'SITE';
  const map = new Map<string, WorkspaceStackedSeriesPoint>();
  for (const rec of records) {
    const { key } = resolveGroupKey(rec, effectiveGroup);
    const cur = map.get(key) ?? {
      label: key,
      signedGross: 0,
      unsignedGross: 0,
      settledGross: 0,
      openGross: 0,
      count: 0,
    };
    const gross = rec.podsumowanie.razemBrutto ?? 0;
    const sigs = getAllDocumentSignatures(rec);
    const hasVerifiedSig =
      isDocumentSigned(rec) || sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA');
    if (hasVerifiedSig) cur.signedGross += gross;
    else cur.unsignedGross += gross;

    const settled = rec.stanRozliczenia?.status === 'ROZLICZONA';
    if (settled) cur.settledGross += gross;
    else cur.openGross += gross;

    cur.count += 1;
    map.set(key, cur);
  }
  const list = Array.from(map.values()).map((pt) => ({
    ...pt,
    signedGross: Number(pt.signedGross.toFixed(2)),
    unsignedGross: Number(pt.unsignedGross.toFixed(2)),
    settledGross: Number(pt.settledGross.toFixed(2)),
    openGross: Number(pt.openGross.toFixed(2)),
  }));
  if (effectiveGroup === 'MONTH' || effectiveGroup === 'WEEK' || effectiveGroup === 'DAY') {
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }
  return list.sort((a, b) => b.signedGross + b.unsignedGross - (a.signedGross + a.unsignedGross));
}

function buildPivotMatrixFromDocs(records: IncomingDocumentRecord[]): WorkspacePivotMatrix {
  const cells: Record<string, Record<string, number>> = {};
  const rowTotals = new Map<string, number>();
  const colSet = new Set<string>();

  for (const rec of records) {
    const rowKey = extractSiteLabel(rec);
    const monthKey = resolveDocumentMonthKey(rec.dokument.dataWystawienia) || UNREADABLE_DOCUMENT_DATE_LABEL;
    colSet.add(monthKey);
    const gross = rec.podsumowanie.razemBrutto ?? 0;
    if (!cells[rowKey]) cells[rowKey] = {};
    cells[rowKey][monthKey] = Number(((cells[rowKey][monthKey] ?? 0) + gross).toFixed(2));
    rowTotals.set(rowKey, (rowTotals.get(rowKey) ?? 0) + gross);
  }

  const rowHeaders = Array.from(rowTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([k]) => k);
  const colHeaders = Array.from(colSet).sort((a, b) => a.localeCompare(b));
  return { rowHeaders, colHeaders, cells };
}

function filterDocumentsBySpec(
  records: IncomingDocumentRecord[],
  spec: WorkspaceFunctionSpec
): IncomingDocumentRecord[] {
  const dateBounds = spec.relativeDateRange
    ? resolveRelativeDateBounds(spec.relativeDateRange)
    : null;
  const effectiveFrom = spec.dateFrom || dateBounds?.from;
  const effectiveTo = spec.dateTo || dateBounds?.to;

  return records.filter((rec) => {
    if (spec.docTypes && spec.docTypes.length > 0 && !spec.docTypes.includes(rec.dokument.typ)) {
      return false;
    }
    if (effectiveFrom || effectiveTo) {
      const issueDate = getRecordIssueDate(rec);
      if (effectiveFrom && (!issueDate || issueDate < effectiveFrom)) return false;
      if (effectiveTo && (!issueDate || issueDate > effectiveTo)) return false;
    }
    if (spec.settlementStatus && spec.settlementStatus !== 'ALL') {
      const st = rec.stanRozliczenia?.status ?? 'OTWARTA';
      if (st !== spec.settlementStatus) return false;
    }
    if (spec.supplierQuery) {
      const supText = `${rec.dostawca.nazwa} ${rec.dostawca.nip}`;
      if (!matchesKeywordFlex(supText, spec.supplierQuery)) return false;
    }
    if (spec.siteQuery) {
      const siteLabel = extractSiteLabel(rec);
      const extraText = `${siteLabel} ${Object.values(rec.polaDodatkowe ?? {}).join(' ')}`;
      if (!matchesKeywordFlex(extraText, spec.siteQuery)) return false;
    }
    if (spec.approvalStatus === 'UNSIGNED' && isDocumentSigned(rec)) return false;
    if (spec.approvalStatus === 'SIGNED' && !isDocumentSigned(rec)) return false;
    if (
      spec.approvalStatus === 'QUESTIONED' &&
      rec.obiegPodpisow?.status !== 'ZAKWESTIONOWANY'
    ) {
      return false;
    }

    const sigs = getAllDocumentSignatures(rec);
    if (spec.physicalSignatureStatus === 'VERIFIED') {
      if (!sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA')) return false;
    } else if (spec.physicalSignatureStatus === 'UNVERIFIED') {
      if (sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA')) return false;
    } else if (spec.physicalSignatureStatus === 'PENDING_APPROVAL') {
      if (!sigs.some((s) => s.status === 'OCZEKUJE_NA_ZATWIERDZENIE')) return false;
    } else if (spec.physicalSignatureStatus === 'REJECTED') {
      if (!sigs.some((s) => s.status === 'ODRZUCONO_PODPIS')) return false;
    }

    if (spec.signerQuery) {
      const hasSigner = sigs.some((s) =>
        matchesSignerName(
          `${s.pracownikNazwa ?? ''} ${s.wzorzecEtykieta ?? ''} ${s.wycinekEtykieta ?? ''}`,
          spec.signerQuery!
        )
      );
      if (!hasSigner) return false;
    }

    if (spec.minSignatureScore !== undefined) {
      if (!sigs.some((s) => s.score >= spec.minSignatureScore!)) return false;
    }
    if (spec.maxSignatureScore !== undefined) {
      if (!sigs.some((s) => s.score <= spec.maxSignatureScore!)) return false;
    }

    if (spec.onlyWithAlerts && !rec.kontrolaZasadBudowy?.maNaruszenia) return false;
    if (
      spec.onlyMathErrors &&
      rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE'
    ) {
      return false;
    }
    const gross = rec.podsumowanie.razemBrutto ?? 0;
    if (spec.minGross !== undefined && gross < spec.minGross) return false;
    if (spec.maxGross !== undefined && gross > spec.maxGross) return false;

    if (spec.customPredicates && spec.customPredicates.length > 0) {
      for (const pred of spec.customPredicates) {
        if (!evaluateSafePredicate(rec, pred)) return false;
      }
    }

    if (spec.kind === 'SEARCH_DOCUMENTS' && spec.keywords && spec.keywords.length > 0) {
      const docHaystack = [
        rec.dokument.numer,
        rec.dokument.typ,
        rec.dostawca.nazwa,
        rec.dostawca.nip,
        extractSiteLabel(rec),
        ...sigs.map((s) => `${s.pracownikNazwa ?? ''} ${s.wzorzecEtykieta ?? ''}`),
        ...rec.tabelaPozycji.map((r) => String(pickField(r, /nazwa|towar|produkt|opis|asortyment/i) ?? '')),
      ].join(' ');
      if (!matchesAnyKeyword(docHaystack, spec.keywords)) return false;
    }
    return true;
  });
}

/**
 * Deterministic 0-PLN executor for any compiled WorkspaceFunction (bookmark or live widget).
 */
export function executeWorkspaceFunction(
  fn: WorkspaceFunction,
  records: IncomingDocumentRecord[],
  _sites: ConstructionSite[] = []
): WorkspaceFunctionExecutionResult {
  const started = Date.now();
  const { spec } = fn;
  const limit = spec.limit && spec.limit > 0 ? spec.limit : 40;

  if (spec.kind === 'SEARCH_ITEMS') {
    const candidateDocs = filterDocumentsBySpec(records, { ...spec, keywords: undefined });
    const hits: FunctionItemHit[] = [];

    for (const rec of candidateDocs) {
      const siteLabel = extractSiteLabel(rec);
      for (const row of rec.tabelaPozycji) {
        const productName = String(
          pickField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
            Object.values(row.zWydruku).find((v) => typeof v === 'string' && v.trim().length > 1) ??
            `Pozycja #${row.lp}`
        );
        const codeText = String(pickField(row, /kod|indeks|pkwiu|symbol/i) ?? '');
        const catId = row.klasyfikacja?.categoryId ?? '';
        const catLabel = catId ? formatCategoryFullLabel(catId) : '';

        if (spec.categoryPrefix && !catId.startsWith(spec.categoryPrefix)) continue;

        const itemHaystack = `${productName} ${codeText} ${catId} ${catLabel} ${row.klasyfikacja?.usageTag ?? ''}`;
        if (!matchesAnyKeyword(itemHaystack, spec.keywords)) continue;

        const qty = toNumberOrNull(pickField(row, /ilo[śs][ćc]|qty|szt/i));
        const unit = String(pickField(row, /^j\.?m\.?$|jedn/i) ?? 'szt.');
        const net = toNumberOrNull(
          pickField(row, /wart.*netto|netto.*wart|^netto$|kwota.*netto/i)
        );
        const gross = toNumberOrNull(
          pickField(row, /wart.*brutto|brutto.*wart|^brutto$|kwota.*brutto/i)
        );

        if (spec.minGross !== undefined && (gross ?? 0) < spec.minGross) continue;
        if (spec.maxGross !== undefined && (gross ?? 0) > spec.maxGross) continue;

        hits.push({
          documentId: rec.meta.documentId,
          documentNumber: rec.dokument.numer,
          documentType: rec.dokument.typ,
          issueDate: rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10),
          supplierName: rec.dostawca.nazwa,
          siteLabel,
          lineLp: row.lp,
          productName,
          quantity: qty,
          unit,
          netValue: net,
          grossValue: gross,
          categoryLabel: catId ? `${catId} ${catLabel}` : undefined,
          bbox: row.bbox,
        });
      }
    }

    const trimmed = hits.slice(0, limit);
    const totalNet = trimmed.reduce((s, h) => s + (h.netValue ?? 0), 0);
    const totalGross = trimmed.reduce((s, h) => s + (h.grossValue ?? 0), 0);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        hits.length === 0
          ? 'Brak pasujących pozycji w bazie dokumentów.'
          : `Znaleziono ${hits.length} ${hits.length === 1 ? 'pozycję' : hits.length < 5 ? 'pozycje' : 'pozycji'} w dokumentach.`,
      totalNet: Number(totalNet.toFixed(2)),
      totalGross: Number(totalGross.toFixed(2)),
      items: trimmed,
    };
  }

  if (spec.kind === 'SITE_SUMMARY') {
    const filtered = filterDocumentsBySpec(records, spec);
    const bySite = new Map<string, FunctionSummaryRow>();
    for (const rec of filtered) {
      const label = extractSiteLabel(rec);
      const cur = bySite.get(label) ?? {
        label,
        docCount: 0,
        unsignedCount: 0,
        alertCount: 0,
        totalNet: 0,
        totalGross: 0,
      };
      cur.docCount += 1;
      if (!isDocumentSigned(rec)) cur.unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia) {
        cur.alertCount += rec.kontrolaZasadBudowy.naruszenia.length;
      }
      // Avoid double-counting WZ documents that are already settled/matched to an Invoice (FV)
      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        cur.totalNet += rec.podsumowanie.razemNetto ?? 0;
        cur.totalGross += rec.podsumowanie.razemBrutto ?? 0;
      }
      bySite.set(label, cur);
    }
    const rows = Array.from(bySite.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: `Zestawienie ${rows.length} budów (${filtered.length} dok.).`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SUPPLIER_SUMMARY') {
    const filtered = filterDocumentsBySpec(records, spec);
    const bySup = new Map<string, FunctionSummaryRow>();
    for (const rec of filtered) {
      const key = rec.dostawca.nip || rec.dostawca.nazwa;
      const cur = bySup.get(key) ?? {
        label: rec.dostawca.nazwa,
        sublabel: rec.dostawca.nip ? `NIP ${rec.dostawca.nip}` : undefined,
        docCount: 0,
        unsignedCount: 0,
        alertCount: 0,
        totalNet: 0,
        totalGross: 0,
      };
      cur.docCount += 1;
      if (!isDocumentSigned(rec)) cur.unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia) {
        cur.alertCount += rec.kontrolaZasadBudowy.naruszenia.length;
      }
      // Avoid double-counting WZ documents that are already settled/matched to an Invoice (FV)
      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        cur.totalNet += rec.podsumowanie.razemNetto ?? 0;
        cur.totalGross += rec.podsumowanie.razemBrutto ?? 0;
      }
      bySup.set(key, cur);
    }
    const rows = Array.from(bySup.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: `Zestawienie ${rows.length} dostawców (${filtered.length} dok.).`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SEARCH_SIGNATURES') {
    const candidateDocs = filterDocumentsBySpec(records, {
      ...spec,
      keywords: undefined,
      signerQuery: undefined,
      physicalSignatureStatus: undefined,
      minSignatureScore: undefined,
      maxSignatureScore: undefined,
    });
    const sigHits: FunctionSignatureHit[] = [];
    const matchedDocIds = new Set<string>();

    for (const rec of candidateDocs) {
      const sigs = getAllDocumentSignatures(rec);
      const siteLabel = extractSiteLabel(rec);
      for (const sig of sigs) {
        if (spec.physicalSignatureStatus === 'VERIFIED' && sig.status !== 'DOPASOWANO_DO_PRACOWNIKA') {
          continue;
        }
        if (
          spec.physicalSignatureStatus === 'PENDING_APPROVAL' &&
          sig.status !== 'OCZEKUJE_NA_ZATWIERDZENIE'
        ) {
          continue;
        }
        if (spec.physicalSignatureStatus === 'REJECTED' && sig.status !== 'ODRZUCONO_PODPIS') {
          continue;
        }
        if (
          spec.physicalSignatureStatus === 'UNVERIFIED' &&
          sig.status === 'DOPASOWANO_DO_PRACOWNIKA'
        ) {
          continue;
        }
        if (
          spec.signerQuery &&
          !matchesSignerName(
            `${sig.pracownikNazwa ?? ''} ${sig.wzorzecEtykieta ?? ''} ${sig.wycinekEtykieta ?? ''}`,
            spec.signerQuery
          )
        ) {
          continue;
        }
        if (spec.minSignatureScore !== undefined && sig.score < spec.minSignatureScore) {
          continue;
        }
        if (spec.maxSignatureScore !== undefined && sig.score > spec.maxSignatureScore) {
          continue;
        }
        sigHits.push({
          documentId: rec.meta.documentId,
          documentNumber: rec.dokument.numer,
          documentType: rec.dokument.typ,
          issueDate: rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10),
          supplierName: rec.dostawca.nazwa,
          siteLabel,
          totalGross: rec.podsumowanie.razemBrutto,
          verification: sig,
        });
        matchedDocIds.add(rec.meta.documentId);
      }
    }

    sigHits.sort((a, b) => b.verification.score - a.verification.score);
    const trimmedHits = sigHits.slice(0, limit);
    const matchedDocs = candidateDocs.filter((d) => matchedDocIds.has(d.meta.documentId));
    const totalNet = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemNetto ?? 0), 0);
    const totalGross = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemBrutto ?? 0), 0);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        trimmedHits.length === 0
          ? spec.signerQuery
            ? `Brak zapisanych podpisów fizycznych dla „${spec.signerQuery}”. Otwórz skan WZ i uruchom Lupę AI, aby przypisać podpis do JSON dokumentu.`
            : 'Brak zapisanych podpisów fizycznych spełniających wybrane kryteria.'
          : `Znaleziono ${trimmedHits.length} ${
              trimmedHits.length === 1 ? 'podpis fizyczny' : trimmedHits.length < 5 ? 'podpisy fizyczne' : 'podpisów fizycznych'
            } w JSON dokumentów.`,
      totalNet: Number(totalNet.toFixed(2)),
      totalGross: Number(totalGross.toFixed(2)),
      signatureHits: trimmedHits,
      documents: matchedDocs,
    };
  }

  if (spec.kind === 'CATEGORY_SUMMARY') {
    const candidateDocs = filterDocumentsBySpec(records, { ...spec, keywords: undefined });
    const byCat = new Map<string, FunctionSummaryRow>();

    for (const rec of candidateDocs) {
      for (const row of rec.tabelaPozycji) {
        const productName = String(
          pickField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
            Object.values(row.zWydruku).find((v) => typeof v === 'string' && v.trim().length > 1) ??
            `Pozycja #${row.lp}`
        );
        const catId = row.klasyfikacja?.categoryId ?? '';
        const catLabel = catId ? formatCategoryFullLabel(catId) : 'Bez kategorii';
        if (spec.categoryPrefix && !catId.startsWith(spec.categoryPrefix)) continue;

        const haystack = `${productName} ${catId} ${catLabel} ${row.klasyfikacja?.usageTag ?? ''}`;
        if (!matchesAnyKeyword(haystack, spec.keywords)) continue;

        const net =
          toNumberOrNull(pickField(row, /wart.*netto|netto.*wart|^netto$|kwota.*netto/i)) ?? 0;
        const gross =
          toNumberOrNull(pickField(row, /wart.*brutto|brutto.*wart|^brutto$|kwota.*brutto/i)) ??
          net;

        // When specific keywords are given, group by product name for a sharp material ranking; otherwise group by category
        const groupKey =
          spec.keywords && spec.keywords.length > 0 ? productName.slice(0, 56) : catLabel;
        const cur = byCat.get(groupKey) ?? {
          label: groupKey,
          sublabel: spec.keywords && spec.keywords.length > 0 ? catLabel : catId || undefined,
          docCount: 0,
          unsignedCount: 0,
          alertCount: 0,
          totalNet: 0,
          totalGross: 0,
        };
        cur.docCount += 1;
        cur.totalNet += net;
        cur.totalGross += gross;
        byCat.set(groupKey, cur);
      }
    }

    const rows = Array.from(byCat.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        rows.length === 0
          ? 'Brak pozycji pasujących do rankingu materiałów.'
          : `Ranking ${rows.length} ${
              spec.keywords && spec.keywords.length > 0 ? 'materiałów' : 'kategorii zakupowych'
            }.`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SYSTEM_ACTION') {
    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: fn.summary || fn.name,
      totalNet: 0,
      totalGross: 0,
      actionNotice: fn.summary,
    };
  }

  // Default: SEARCH_DOCUMENTS
  const allMatchedDocs = filterDocumentsBySpec(records, spec);
  const sortFactor = spec.sortDir === 'asc' ? 1 : -1;
  const sortedDocs = [...allMatchedDocs].sort((a, b) => {
    switch (spec.sortBy) {
      case 'gross':
        return ((a.podsumowanie.razemBrutto ?? 0) - (b.podsumowanie.razemBrutto ?? 0)) * sortFactor;
      case 'net':
        return ((a.podsumowanie.razemNetto ?? 0) - (b.podsumowanie.razemNetto ?? 0)) * sortFactor;
      case 'label':
        return a.dokument.numer.localeCompare(b.dokument.numer, 'pl') * sortFactor;
      case 'date':
      default:
        return compareDocumentDates(a.dokument.dataWystawienia, b.dokument.dataWystawienia) * sortFactor;
    }
  });
  const matchedDocs = sortedDocs.slice(0, limit);
  const totalNet = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemNetto ?? 0), 0);
  const totalGross = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemBrutto ?? 0), 0);

  const wantsStacked =
    spec.preferredView === 'CHART_STACKED_BAR' ||
    Boolean(spec.uiBlocks?.some((b) => b.type === 'CHART_STACKED_BAR'));
  const wantsPivot =
    spec.preferredView === 'PIVOT_MATRIX' ||
    Boolean(spec.uiBlocks?.some((b) => b.type === 'PIVOT_MATRIX'));

  let summaryRows: FunctionSummaryRow[] | undefined;
  if (spec.groupBy && spec.groupBy !== 'NONE') {
    const byGroup = new Map<string, FunctionSummaryRow>();
    for (const rec of allMatchedDocs) {
      const { key, sublabel } = resolveGroupKey(rec, spec.groupBy);
      const cur = byGroup.get(key) ?? {
        label: key,
        sublabel,
        docCount: 0,
        unsignedCount: 0,
        alertCount: 0,
        totalNet: 0,
        totalGross: 0,
      };
      cur.docCount += 1;
      if (!isDocumentSigned(rec)) cur.unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia) {
        cur.alertCount += rec.kontrolaZasadBudowy.naruszenia.length;
      }
      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        cur.totalNet += rec.podsumowanie.razemNetto ?? 0;
        cur.totalGross += rec.podsumowanie.razemBrutto ?? 0;
      }
      byGroup.set(key, cur);
    }
    const isTimeAxis =
      spec.groupBy === 'MONTH' || spec.groupBy === 'WEEK' || spec.groupBy === 'DAY';
    summaryRows = Array.from(byGroup.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => (isTimeAxis ? a.label.localeCompare(b.label) : b.totalGross - a.totalGross))
      .slice(0, limit);
  }

  return {
    fn,
    executedAtIso: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    headline:
      matchedDocs.length === 0
        ? 'Brak dokumentów spełniających kryteria.'
        : `Znaleziono ${matchedDocs.length} ${matchedDocs.length === 1 ? 'dokument' : matchedDocs.length < 5 ? 'dokumenty' : 'dokumentów'}.`,
    totalNet: Number(totalNet.toFixed(2)),
    totalGross: Number(totalGross.toFixed(2)),
    documents: matchedDocs,
    ...(summaryRows ? { summaryRows } : {}),
    ...(wantsStacked ? { stackedSeries: buildStackedSeriesFromDocs(allMatchedDocs, spec.groupBy) } : {}),
    ...(wantsPivot ? { pivotMatrix: buildPivotMatrixFromDocs(allMatchedDocs) } : {}),
  };
}

/**
 * Built-in starter functions seeded for different user roles (Szef vs Biuro/Monika vs Kierownik).
 * Users can pin/unpin any of these AND create unlimited new ones via the Function Builder Agent!
 */
export const DEFAULT_WORKSPACE_FUNCTIONS: WorkspaceFunction[] = [
  {
    id: 'fn_builtin_unsigned_wz',
    name: 'WZ oczekujące na podpis',
    summary: 'Dokumenty WZ, które nie zostały jeszcze podpisane przez kierownika budowy.',
    sourcePrompt: 'Pokaż WZ oczekujące na podpis kierownika',
    commandTriggers: ['wz bez podpisu', 'niepodpisane wz', 'oczekujace na podpis', 'do podpisu'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      docTypes: ['WZ'],
      approvalStatus: 'UNSIGNED',
      limit: 20,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss'],
    defaultForRoles: ['SZEF', 'KIEROWNIK'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_site_costs',
    name: 'Koszty według budów',
    summary: 'Zestawienie łącznych kosztów netto/brutto i brakujących podpisów na każdej budowie.',
    sourcePrompt: 'Pokaż podsumowanie kosztów na budowach',
    commandTriggers: ['koszty budow', 'podsumowanie budow', 'ile wydalismy na budowach'],
    spec: {
      kind: 'SITE_SUMMARY',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss'],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_all_recent_docs',
    name: 'Ostatnie dokumenty (WZ i FV)',
    summary: 'Bieżąca lista wszystkich spływających dokumentów do rozliczenia w biurze.',
    sourcePrompt: 'Pokaż wszystkie ostatnie dokumenty WZ i FV',
    commandTriggers: ['ostatnie dokumenty', 'pokaz wszystkie dokumenty', 'lista dokumentow'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      approvalStatus: 'ALL',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_office'],
    defaultForRoles: ['BIURO', 'ZAOPATRZENIE'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_supplier_spend',
    name: 'Wydatki u dostawców',
    summary: 'Suma zakupów i liczba dokumentów w podziale na hurtownie i kontrahentów.',
    sourcePrompt: 'Pokaż zestawienie wydatków u dostawców',
    commandTriggers: ['wydatki u dostawcow', 'zestawienie dostawcow', 'hurtownie'],
    spec: {
      kind: 'SUPPLIER_SUMMARY',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_office', 'op_procurement'],
    defaultForRoles: ['BIURO', 'ZAOPATRZENIE'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_rule_alerts',
    name: 'Alerty zasad zakupowych',
    summary: 'Dokumenty zawierające pozycje naruszające wytyczne zakupowe szefa.',
    sourcePrompt: 'Pokaż dokumenty z alertami zasad budowy',
    commandTriggers: ['alerty zasad', 'naruszenia zasad', 'niezgodne zakupy'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      onlyWithAlerts: true,
      limit: 20,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_signature_approvals',
    name: 'Podpisy fizyczne do zatwierdzenia',
    summary: 'Kolejka decyzyjna Tak/Nie dla odręcznych podpisów ze strefy niepewności (np. 0.72–0.90).',
    sourcePrompt: 'Pokaż fizyczne podpisy oczekujące na zatwierdzenie Tak/Nie',
    commandTriggers: [
      'podpisy do zatwierdzenia',
      'zatwierdzanie podpisow',
      'kolejka podpisow fizycznych',
    ],
    spec: {
      kind: 'SEARCH_SIGNATURES',
      physicalSignatureStatus: 'PENDING_APPROVAL',
      preferredView: 'DECISION_QUEUE',
      limit: 25,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss', 'op_office'],
    defaultForRoles: ['SZEF', 'BIURO', 'KIEROWNIK'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_category_ranking',
    name: 'Ranking materiałów i kategorii',
    summary: 'Wykres rankingowy wydatków brutto według kategorii materiałów budowlanych.',
    sourcePrompt: 'Pokaż wykres rankingowy wydatków według kategorii materiałów',
    commandTriggers: ['ranking materialow', 'ranking kategorii', 'wykres kategorii'],
    spec: {
      kind: 'CATEGORY_SUMMARY',
      preferredView: 'CHART_RANKING',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
];

export function isFunctionVisibleToOperator(
  fn: WorkspaceFunction,
  operatorId: string,
  operatorRole?: OperatorRole
): boolean {
  if (fn.scope === 'SHARED') return true;
  if (fn.ownerOperatorId === operatorId) return true;
  if (Array.isArray(fn.sharedWithUids) && fn.sharedWithUids.includes(operatorId)) return true;
  if (
    operatorRole &&
    Array.isArray(fn.sharedWithRoles) &&
    fn.sharedWithRoles.includes(operatorRole)
  ) {
    return true;
  }
  return false;
}

/**
 * Fast 0-PLN local matching of a user command against saved functions OR instant system actions
 * before calling the AI Function Builder Agent.
 */
export function matchSavedFunctionOrInstantAction(
  query: string,
  savedFunctions: WorkspaceFunction[],
  activeOperatorId: string,
  activeOperatorRole?: OperatorRole
): WorkspaceFunction | null {
  const norm = normalizePolish(query);
  if (!norm) return null;

  // 1. Instant upload command (0 zł AI)
  if (
    /^(wgraj|dodaj|zaladuj|zeskanuj|wrzuc)\s+(nowy\s+)?(dokument|skan|plik|pdf|wz|fakture|fv)\b/.test(
      norm
    )
  ) {
    return {
      id: `act_upload_${Date.now()}`,
      name: 'Wgraj nowy dokument',
      summary: 'Otwiera okno wyboru pliku PDF / skanu do analizy AI.',
      sourcePrompt: query,
      commandTriggers: ['wgraj nowy dokument'],
      spec: { kind: 'SYSTEM_ACTION', actionType: 'UPLOAD_DOCUMENT' },
      scope: 'PERSONAL',
      ownerOperatorId: activeOperatorId,
      pinnedByOperatorIds: [],
      createdAtIso: new Date().toISOString(),
      createdByModel: '0 zł AI (akcja natychmiastowa)',
    };
  }

  // 2. Exact/trigger match against user's saved bookmarks & shared functions (0 zł AI)
  const visible = savedFunctions.filter((f) =>
    isFunctionVisibleToOperator(f, activeOperatorId, activeOperatorRole)
  );
  for (const fn of visible) {
    if (normalizePolish(fn.name) === norm || normalizePolish(fn.sourcePrompt) === norm) {
      return fn;
    }
    for (const trigger of fn.commandTriggers) {
      const nt = normalizePolish(trigger);
      if (nt.length >= 4 && (norm === nt || (norm.includes(nt) && norm.length <= nt.length + 14))) {
        return fn;
      }
    }
  }

  return null;
}

export function getPinnedFunctionsForOperator(
  functions: WorkspaceFunction[],
  operatorId: string,
  operatorRole: OperatorRole,
  hasCustomizedPins: boolean
): WorkspaceFunction[] {
  const explicitlyPinned = functions.filter((f) => f.pinnedByOperatorIds.includes(operatorId));
  if (explicitlyPinned.length > 0 || hasCustomizedPins) {
    return explicitlyPinned;
  }
  return functions.filter((f) => f.defaultForRoles?.includes(operatorRole)).slice(0, 3);
}
