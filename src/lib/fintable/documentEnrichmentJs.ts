// src/lib/fintable/documentEnrichmentJs.ts
//
// 100% deterministyczne wzbogacenia JS (0 ms, 0 zł AI) na gotowych rekordach `IncomingDocumentRecord`.
// Nie modyfikuje i nie dociąża promptów modeli Flash podczas OCR.

import { getDepartmentById, getDepartmentIdFromCategory, tryDeterministicConstructionCategory } from './categoryCatalog';
import { parsePolishNumber } from './mathEngine';
import type {
  ColumnInterpretationRule,
  ContractorBusinessRole,
  ContractorTemplate,
  IncomingDocumentRecord,
} from './types';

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

function toFiniteNum(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const parsed = parsePolishNumber(String(val));
  return parsed !== null && Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Wyciąga serię dokumentu z numeru, np.:
 * - "WZP/1621/2026/D" -> "WZP"
 * - "FA/3063/2026/D"  -> "FA"
 * - "FV-12/2026"      -> "FV"
 */
export function extractDocumentSeries(docNumber: string | null | undefined): string | null {
  const clean = String(docNumber ?? '').trim().toUpperCase();
  if (!clean) return null;
  const match = clean.match(/^([A-ZŁŚŻŹĆŃ]{2,6})[\s/-]/);
  return match ? match[1] : null;
}

/**
 * Normalizuje nazwę kolumny (bez polskich znaków, małe litery, pojedyncze spacje),
 * żeby dopasowywać reguły interpretacji niezależnie od wielkości liter i ogonków.
 */
export function normalizeColumnKey(header: string): string {
  return String(header ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

const STANDARD_COLUMN_KEY_RE =
  /^(lp|l p|poz|pozycja|nr|kod|indeks|symbol|pkwiu|cn|gtin|ean|nazwa|towar|usluga|asortyment|opis|ilosc|il|jm|j m|jednostka|cena|wartosc|wart|netto|brutto|vat|stawka|kwota|podatek|odchyl|rabat|upust|znizka|waluta|uwagi|komentarz|data|nr partii|seria|waga)\b|\b(netto|brutto|vat|rabat|upust|sprzed|cenach|towaru|uslugi|jednostk|kreskow)/i;

const AMBIGUOUS_COLUMN_KEY_RE =
  /\b(brak|niedobor|doslani|zwrot|kaucj|reklamacj|roznic|korekta|zaleg|niedost|rezerw|stan\s*mag)\b/i;

export interface UnresolvedAmbiguousColumn {
  columnKey: string;
  sourceHeader: string;
  sampleValues: string[];
  isShortageLike: boolean;
}

/**
 * Wykrywa wyłącznie nietypowe / niejednoznaczne kolumny (np. "Brak", "Niedobór", "Kaucja",
 * albo nieznane kolumny liczbowe spoza standardu), które NIE mają jeszcze zapisanej
 * interpretacji we wzorcu tego dostawcy.
 * Standardowe kolumny (Lp, Kod, Nazwa, Ilość, Jm, Cena/Wartość Netto/Brutto, VAT, Rabat)
 * NIGDY nie wywołują pytania do człowieka.
 */
export function detectUnresolvedAmbiguousColumns(
  record: IncomingDocumentRecord,
  template?: ContractorTemplate | null
): UnresolvedAmbiguousColumn[] {
  const savedRules = template?.extractionRules?.columnInterpretations ?? [];
  const resolvedKeys = new Set(savedRules.map((r) => normalizeColumnKey(r.columnKey || r.sourceHeader)));

  const byKey = new Map<
    string,
    { sourceHeader: string; sampleValues: string[]; hasNumeric: boolean; isShortageLike: boolean }
  >();

  for (const row of record.tabelaPozycji ?? []) {
    for (const [rawHeader, val] of Object.entries(row.zWydruku ?? {})) {
      const key = normalizeColumnKey(rawHeader);
      if (!key || resolvedKeys.has(key)) continue;

      const isShortageLike = /^brak$|^niedobor$|^ilosc\s*brak/.test(key);
      const isExplicitlyAmbiguous = AMBIGUOUS_COLUMN_KEY_RE.test(key);
      if (!isExplicitlyAmbiguous && STANDARD_COLUMN_KEY_RE.test(key)) continue;

      const strVal = val === null || val === undefined ? '' : String(val).trim();
      const numVal = strVal ? parsePolishNumber(strVal) : null;
      const isNum = numVal !== null && Number.isFinite(numVal);

      if (!isExplicitlyAmbiguous && !isNum) continue;

      const existing = byKey.get(key);
      if (existing) {
        if (strVal && existing.sampleValues.length < 4 && !existing.sampleValues.includes(strVal)) {
          existing.sampleValues.push(strVal);
        }
        if (isNum) existing.hasNumeric = true;
      } else {
        byKey.set(key, {
          sourceHeader: rawHeader.trim(),
          sampleValues: strVal ? [strVal] : [],
          hasNumeric: isNum,
          isShortageLike,
        });
      }
    }
  }

  const out: UnresolvedAmbiguousColumn[] = [];
  for (const [columnKey, entry] of byKey.entries()) {
    if (entry.sampleValues.length === 0) continue;
    out.push({
      columnKey,
      sourceHeader: entry.sourceHeader,
      sampleValues: entry.sampleValues,
      isShortageLike: entry.isShortageLike,
    });
  }
  return out;
}

/**
 * Wykrywa opcjonalną kolumnę "Brak" na dokumentach hurtowni (np. KC-Firma / Ogrodnik),
 * z poszanowaniem zapisanej interpretacji w schemacie dostawcy (`columnInterpretations`).
 * Jeśli użytkownik oznaczył kolumnę jako wewnętrzny zapis dostawcy (`IGNORE_INTERNAL`),
 * alarm o braku jest wyciszany.
 */
export function detectDocumentShortage(
  record: IncomingDocumentRecord,
  template?: ContractorTemplate | null
): {
  hasShortage: boolean;
  shortageQty: number;
  shortageValue: number;
  ignoredByRule?: ColumnInterpretationRule;
} {
  const savedRules = template?.extractionRules?.columnInterpretations ?? [];
  const ruleByKey = new Map<string, ColumnInterpretationRule>();
  for (const r of savedRules) {
    ruleByKey.set(normalizeColumnKey(r.columnKey || r.sourceHeader), r);
  }

  let shortageQty = 0;
  let shortageValue = 0;
  let foundColumn = false;
  let ignoredByRule: ColumnInterpretationRule | undefined;

  for (const row of record.tabelaPozycji ?? []) {
    for (const [k, v] of Object.entries(row.zWydruku ?? {})) {
      const normalizedKey = k.trim().toLowerCase();
      const canonicalKey = normalizeColumnKey(k);
      if (/^brak$|^niedob[oó]r$|^ilo[sś][cć]\s*brak/.test(normalizedKey)) {
        const rule = ruleByKey.get(canonicalKey);
        if (rule && rule.interpretation !== 'ACTUAL_SHORTAGE') {
          ignoredByRule = rule;
          continue;
        }
        foundColumn = true;
        const num = toFiniteNum(v);
        if (num > 0) shortageQty += num;
      } else if (/warto[sś][cć]\s*brak|brak\s*wart/.test(normalizedKey)) {
        const rule = ruleByKey.get(canonicalKey);
        if (rule && rule.interpretation !== 'ACTUAL_SHORTAGE') {
          ignoredByRule = rule;
          continue;
        }
        foundColumn = true;
        const num = toFiniteNum(v);
        if (num > 0) shortageValue += num;
      }
    }
  }

  // Fallback: jeśli wcześniejszy proces zapisał już flagę w polaDodatkowe (i brak reguły ignorowania)
  const extra = record.polaDodatkowe ?? {};
  const extraFlag =
    !ignoredByRule &&
    (extra.czyWystapilBrak === true || extra.hasBackorderOrShortage === true);
  if (extraFlag && shortageQty === 0 && typeof extra.brakIlosc === 'number') {
    shortageQty = extra.brakIlosc;
  }

  const roundedQty = Math.round(shortageQty * 1000) / 1000;
  const roundedVal = Math.round(shortageValue * 100) / 100;
  return {
    hasShortage: (foundColumn && (roundedQty > 0 || roundedVal > 0)) || extraFlag,
    shortageQty: roundedQty,
    shortageValue: roundedVal,
    ...(ignoredByRule ? { ignoredByRule } : {}),
  };
}

/**
 * Określa tryb parowania dokumentu z fakturą:
 * - EXACT_VALUE_AND_CODE: dokument ma ceny/wartości netto lub kody towaru dostawcy
 * - QUANTITY_ONLY: WZ bez wyceny (parowanie po nazwach i ilościach)
 */
export function detectMatchingMode(
  record: IncomingDocumentRecord
): 'EXACT_VALUE_AND_CODE' | 'QUANTITY_ONLY' {
  const hasTotals =
    typeof record.podsumowanie?.razemNetto === 'number' &&
    record.podsumowanie.razemNetto > 0;
  const hasLinePrices = (record.tabelaPozycji ?? []).some((row) => {
    const net = toFiniteNum(readRowField(row, /netto|brutto|cena/i));
    return net > 0;
  });
  const hasCodes = (record.tabelaPozycji ?? []).some((row) => {
    const code = readRowField(row, /^kod$|indeks|symbol|gtin|ean|pkwiu/i);
    return code !== null && String(code).trim().length >= 3 && String(code).trim().toLowerCase() !== 'brak';
  });

  if (hasTotals || (hasLinePrices && hasCodes) || hasLinePrices) {
    return 'EXACT_VALUE_AND_CODE';
  }
  return 'QUANTITY_ONLY';
}

export type WzLogisticsSubtype =
  | 'WZ_Z_CENAMI'
  | 'WZ_ILOSCIOWA'
  | 'CMR_LIST_PRZEWOZOWY'
  | 'KWIT_WAGOWY';

/**
 * Klasyfikuje dokument typu `WZ` na zamknięty podtyp logistyczny
 * bez zmiany głównego enuma `DocumentType`.
 */
export function detectWzLogisticsSubtype(
  record: IncomingDocumentRecord
): WzLogisticsSubtype | null {
  if (record.dokument?.typ !== 'WZ') return null;

  const haystack = [
    record.dokument.numer ?? '',
    record.meta?.templateName ?? '',
    String(record.polaDodatkowe?.podtypKod ?? ''),
  ]
    .join(' ')
    .toUpperCase();

  if (/\bCMR\b|LIST\s*PRZEWOZOWY/.test(haystack)) {
    return 'CMR_LIST_PRZEWOZOWY';
  }
  if (/KWIT\s*WAGOWY|WAGOW|POTWIERDZENIE\s*WAGI/.test(haystack)) {
    return 'KWIT_WAGOWY';
  }
  if (detectMatchingMode(record) === 'QUANTITY_ONLY') {
    return 'WZ_ILOSCIOWA';
  }
  return 'WZ_Z_CENAMI';
}

/**
 * Generuje krótki, 1-zdaniowy ludzki opis dokumentu na bazie kategorii i pierwszych pozycji (0 zł AI).
 */
export function buildDeterministicDocumentSummary(record: IncomingDocumentRecord): string {
  const rows = record.tabelaPozycji ?? [];
  if (rows.length === 0) {
    return `${record.dokument.typ} bez rozpoznanych pozycji tabeli.`;
  }

  const deptCounts = new Map<string, number>();
  const sampleNames: string[] = [];

  for (const row of rows) {
    const rawName = String(
      readRowField(row, /nazwa|towar|produkt|us[łl]ug|opis|asortyment/i) ?? ''
    ).trim();
    if (rawName && sampleNames.length < 3) {
      const compact = rawName.length > 34 ? `${rawName.slice(0, 32).trim()}…` : rawName;
      if (!sampleNames.includes(compact)) sampleNames.push(compact);
    }

    const catId =
      row.klasyfikacja?.categoryId ??
      (rawName ? tryDeterministicConstructionCategory(rawName)?.categoryId : undefined) ??
      null;
    if (catId && catId !== '99.02') {
      const deptId = getDepartmentIdFromCategory(catId);
      const shortName = getDepartmentById(deptId).shortName;
      deptCounts.set(shortName, (deptCounts.get(shortName) ?? 0) + 1);
    }
  }

  const topDepts = Array.from(deptCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([label]) => label);

  const countSuffix = `${rows.length} ${rows.length === 1 ? 'poz.' : 'poz.'}`;
  const samplesPart = sampleNames.length > 0 ? ` (${sampleNames.join(', ')})` : '';
  if (topDepts.length > 0) {
    return `${topDepts.join(' i ')}${samplesPart} — ${countSuffix}`;
  }
  return `${sampleNames.join(', ') || 'Pozycje dokumentu'} — ${countSuffix}`;
}

/**
 * Klucz identyfikacji kontrahenta do nadpisywania roli Dostawca / Podwykonawca.
 */
export function getContractorRoleKey(record: IncomingDocumentRecord): string {
  const nip = String(record.dostawca?.nip ?? '').replace(/\D+/g, '');
  if (nip.length >= 8) return `nip:${nip}`;
  return `name:${String(record.dostawca?.nazwa ?? 'nieznany').trim().toLowerCase()}`;
}

/**
 * Automatycznie wnioskuje rolę kontrahenta na podstawie udziału pozycji usługowych (`USLUGA` / dział `99.01`),
 * z poszanowaniem ewentualnego ręcznego przełącznika użytkownika (`overrides`).
 */
export function inferContractorBusinessRole(
  recordsForContractor: IncomingDocumentRecord[],
  overrides?: Record<string, ContractorBusinessRole>
): ContractorBusinessRole {
  if (recordsForContractor.length === 0) return 'DOSTAWCA_MATERIALOW';
  const key = getContractorRoleKey(recordsForContractor[0]);
  if (overrides && overrides[key]) {
    return overrides[key];
  }

  let totalItems = 0;
  let serviceItems = 0;

  for (const rec of recordsForContractor) {
    for (const row of rec.tabelaPozycji ?? []) {
      totalItems += 1;
      const rawName = String(readRowField(row, /nazwa|towar|us[łl]ug|opis/i) ?? '').toLowerCase();
      const isServiceByCat =
        row.klasyfikacja?.itemType === 'USLUGA' ||
        row.klasyfikacja?.categoryId === '99.01';
      const isServiceByText =
        /\b(robocizn|us[łl]ug|monta[żz]|podwykon|wykonanie|prace\s+bud|wynajem\s+ekipy|rozbi[oó]rk)\b/i.test(
          rawName
        );
      if (isServiceByCat || isServiceByText) {
        serviceItems += 1;
      }
    }
  }

  if (totalItems === 0) return 'DOSTAWCA_MATERIALOW';
  const ratio = serviceItems / totalItems;
  if (ratio >= 0.65) return 'PODWYKONAWCA_USLUG';
  if (ratio >= 0.15) return 'MIESZANY';
  return 'DOSTAWCA_MATERIALOW';
}

export type DocumentOriginKind =
  | 'AUTO_SIGNED_MANAGER'
  | 'DRIVER_WAITING_MANAGER'
  | 'BIURO_NEEDS_REVIEW'
  | 'SIGNED'
  | 'UNSIGNED';

export interface DocumentOriginStatusInfo {
  kind: DocumentOriginKind;
  label: string;
  shortLabel: string;
  badgeClass: string;
  needsBiuro: boolean;
  isFromDriver: boolean;
  isSigned: boolean;
}

/**
 * Zwraca jednolity status pochodzenia i obiegu dokumentu (Kierowca -> Kierownik -> Księgowa).
 */
export function getDocumentOriginStatus(record: IncomingDocumentRecord): DocumentOriginStatusInfo {
  const pola = record.polaDodatkowe ?? {};
  const obieg = record.obiegPodpisow;
  const isFromDriver = pola.zrodloTerenowe === 'DRIVER_APP';
  const needsSchema = Boolean(pola.needsSchemaBuilding);
  const biuroConfirm =
    Boolean(pola.biuroNeedsConfirmation) || pola.aiProcessingStatus === 'NEEDS_BIURO_CONFIRMATION';
  const needsCorrection = record.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ';
  const hasMathError = record.audytMatematyczny?.status === 'BŁĄD_DO_WERYFIKACJI';
  const needsBiuro = needsSchema || biuroConfirm || needsCorrection || hasMathError;

  const isAutoSigned = obieg?.status === 'PODPISANY_AUTOMATYCZNIE';
  const isSigned = isAutoSigned || obieg?.status === 'PODPISANY_RECZNIE';

  if (needsBiuro) {
    const label = needsSchema
      ? 'Nowy schemat (Biuro)'
      : needsCorrection
        ? 'Korekta księgowa'
        : hasMathError
          ? 'Błąd matematyczny (Biuro)'
          : 'Do weryfikacji Biura';
    return {
      kind: 'BIURO_NEEDS_REVIEW',
      label,
      shortLabel: 'Do księgowej',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      needsBiuro: true,
      isFromDriver,
      isSigned,
    };
  }

  if (isAutoSigned) {
    return {
      kind: 'AUTO_SIGNED_MANAGER',
      label: 'Wgrane przez kierownika (auto-podpis)',
      shortLabel: 'Auto-podpis',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      needsBiuro: false,
      isFromDriver,
      isSigned: true,
    };
  }

  if (isSigned) {
    return {
      kind: 'SIGNED',
      label: 'Podpisany',
      shortLabel: 'Podpisany',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      needsBiuro: false,
      isFromDriver,
      isSigned: true,
    };
  }

  if (isFromDriver) {
    return {
      kind: 'DRIVER_WAITING_MANAGER',
      label: 'Od kierowcy — czeka na kierownika',
      shortLabel: 'Czeka na kierownika',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      needsBiuro: false,
      isFromDriver: true,
      isSigned: false,
    };
  }

  return {
    kind: 'UNSIGNED',
    label: 'Oczekuje na podpis',
    shortLabel: 'Bez podpisu',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    needsBiuro: false,
    isFromDriver: false,
    isSigned: false,
  };
}
