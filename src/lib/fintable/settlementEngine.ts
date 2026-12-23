// src/lib/fintable/settlementEngine.ts
//
// Deterministyczny silnik rozliczeń budów (WZ ↔ Faktura) dla QDŁATY OS — koszt wykonania: 0 zł.
// Realizuje gotowe funkcje składane w deklaratywnym `SettlementSchema`:
// - LINK_BY_SITE_POOL (np. Ogrodnik — brak numerów WZ na FV, łączenie po budowie + NIP)
// - LINK_BY_EXPLICIT_WZ_REFS (np. CMB — jawne numery WZ wypisane na fakturze + detektor brakujących WZ)
// - MATCH_BY_PRODUCT_CODE / MATCH_BY_LEARNED_ALIAS / MATCH_BY_NAME_AND_AGGREGATE (1:1 oraz suma wielu WZ)
// - DETECT_UNIT_CONVERSION (np. op./pal. ↔ szt. gdy wartość netto jest zgodna)
// - VERIFY_PRICE_WZ_GE_FV (cena WZ >= cena FV = zgodne z rabatem; FV > WZ = alert!)
// - SEPARATE_TRANSPORT_AND_PALLETS (wydzielenie transportu / HDS / kaucji paletowych)

import { deduplicateIncomingDocuments } from './documentDeduplication';
import { extractSiteLabel } from './documentsDatabaseAnalytics';
import { normalizeNip } from './mathEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import type {
  BoundingBox,
  IncomingDocumentLineRow,
  IncomingDocumentRecord,
  SettlementApprovalStage,
  SettlementAuditExplanation,
  SettlementLearnedAlias,
  SettlementLineMatch,
  SettlementLineStatus,
  SettlementMissingWzAlert,
  SettlementOpenWzRemainder,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementRunResult,
  SettlementSchema,
  SettlementSemanticPairHint,
  SettlementTraceStep,
  SettlementUnmatchedWzSummary,
  SettlementVirtualStamp,
  SettlementWzSourceRef,
} from './types';

export const DEFAULT_TRANSPORT_KEYWORDS = [
  'transport',
  'dostawa',
  'dowoz',
  'dowóz',
  'hds',
  'rozladunek',
  'rozładunek',
  'paleta',
  'palety',
  'kaucja',
  'przesylka',
  'przesyłka',
  'kurier',
  'fracht',
];

export const DEFAULT_WZ_REF_PATTERNS = [
  '\\bWZ[A-Z0-9]{0,3}[/-]\\d+[/-]\\d+(?:[/-]\\d+)?(?:[/-][A-Z0-9]+)?\\b',
];

export function normalizeSettlementText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDocNumberKey(docNumber: string): string {
  return String(docNumber || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

function toNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function pickRowField(row: IncomingDocumentLineRow, regex: RegExp): string | number | null {
  for (const [k, v] of Object.entries(row.zWydruku || {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  for (const [k, v] of Object.entries(row.wirtualneWyliczone || {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  return null;
}

export interface NormalizedLineDescriptor {
  documentId: string;
  documentNumber: string;
  issueDate: string;
  lp: number;
  productName: string;
  normalizedName: string;
  tokens: string[];
  code: string;
  quantity: number;
  remainingQuantity: number;
  unit: string;
  unitNetPrice: number | null;
  netValue: number | null;
  bbox?: BoundingBox;
}

export function extractLineDescriptors(
  rec: IncomingDocumentRecord,
  respectRemainingForWz = false
): NormalizedLineDescriptor[] {
  const remainingMap = rec.stanRozliczenia?.pozostalaIloscWgLp;
  return (rec.tabelaPozycji || []).map((row) => {
    const productName = String(
      pickRowField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
        Object.values(row.zWydruku || {}).find((v) => typeof v === 'string' && v.trim().length > 1) ??
        `Pozycja #${row.lp}`
    ).trim();
    const code = String(pickRowField(row, /^kod$|indeks|symbol|gtin|ean|pkwiu/i) ?? '')
      .trim()
      .toUpperCase();
    const qtyRaw = toNum(pickRowField(row, /ilo[śs][ćc]|qty|^szt$/i)) ?? 1;
    const unit = String(
      pickRowField(row, /^(?:j\.?\s*m\.?|jedn\.?(?:\s*miary)?|jednostka(?:\s*miary)?|unit)$/i) ??
        'szt.'
    ).trim();
    const unitNetPrice = toNum(
      pickRowField(row, /cena.*netto|netto.*cena|cena.*jedn|unit.*net/i)
    );
    const netValue = toNum(
      pickRowField(row, /wart.*netto|netto.*wart|^netto$|kwota.*netto/i)
    );
    const computedUnitNet =
      unitNetPrice !== null
        ? unitNetPrice
        : netValue !== null && qtyRaw > 0
          ? round2(netValue / qtyRaw)
          : null;
    const computedNet =
      netValue !== null
        ? netValue
        : computedUnitNet !== null
          ? round2(computedUnitNet * qtyRaw)
          : null;

    const remainingQty =
      respectRemainingForWz && remainingMap && typeof remainingMap[row.lp] === 'number'
        ? Math.max(0, remainingMap[row.lp])
        : qtyRaw;

    const normalizedName = normalizeSettlementText(productName);
    const tokens = normalizedName.split(' ').filter((t) => t.length >= 2);

    return {
      documentId: rec.meta.documentId,
      documentNumber: rec.dokument.numer,
      issueDate:
        resolveDocumentDateKey(rec.dokument.dataWystawienia) ||
        rec.dokument.dataWystawienia ||
        UNREADABLE_DOCUMENT_DATE_LABEL,
      lp: row.lp,
      productName,
      normalizedName,
      tokens,
      code,
      quantity: qtyRaw,
      remainingQuantity: remainingQty,
      unit,
      unitNetPrice: computedUnitNet,
      netValue: computedNet,
      bbox: row.bbox,
    };
  });
}

/**
 * Wyciąga referencyjne numery WZ wypisane na fakturze (np. CMB: `WZT/496/12/2026/DE`).
 */
export function extractWzNumbersFromDocument(
  invoiceDoc: IncomingDocumentRecord,
  schema: SettlementSchema
): string[] {
  const found = new Set<string>();
  const patterns =
    schema.wzRefPatterns && schema.wzRefPatterns.length > 0
      ? schema.wzRefPatterns
      : DEFAULT_WZ_REF_PATTERNS;

  const textChunks: string[] = [];
  const extra = invoiceDoc.polaDodatkowe || {};

  // Priority keys configured in schema
  for (const key of schema.wzRefFieldKeys || []) {
    const val = extra[key];
    if (val !== null && val !== undefined && String(val).trim()) {
      textChunks.push(String(val));
    }
  }
  // Also scan all extra metadata values and line descriptions
  for (const [k, v] of Object.entries(extra)) {
    if (v !== null && v !== undefined && /wz|uwag|opis|dotyczy|dok|ref/i.test(k)) {
      textChunks.push(String(v));
    }
  }
  for (const row of invoiceDoc.tabelaPozycji || []) {
    for (const v of Object.values(row.zWydruku || {})) {
      if (typeof v === 'string' && /wz/i.test(v)) {
        textChunks.push(v);
      }
    }
  }

  const combined = textChunks.join(' ; ');
  for (const pat of patterns) {
    try {
      const rx = new RegExp(pat, 'gi');
      let m: RegExpExecArray | null;
      while ((m = rx.exec(combined)) !== null) {
        const cleaned = normalizeDocNumberKey(m[0]);
        if (cleaned.length >= 4) found.add(cleaned);
      }
    } catch {
      // ignore invalid user regex
    }
  }

  return Array.from(found);
}

function tokenJaccardSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) {
      inter++;
      continue;
    }
    // Polish stem match for words >= 5 chars
    if (t.length >= 5) {
      const stem = t.slice(0, t.length - 2);
      for (const bt of setB) {
        if (bt.startsWith(stem) || (bt.length >= 5 && t.startsWith(bt.slice(0, bt.length - 2)))) {
          inter += 0.85;
          break;
        }
      }
    }
  }
  const union = setA.size + setB.size - Math.min(inter, Math.min(setA.size, setB.size));
  return union > 0 ? inter / union : 0;
}

function isTransportOrPalletLine(name: string, schema: SettlementSchema): boolean {
  if (!schema.completenessPolicy.separateTransportAndPallets) return false;
  const norm = normalizeSettlementText(name);
  const keywords =
    schema.completenessPolicy.transportKeywords && schema.completenessPolicy.transportKeywords.length > 0
      ? schema.completenessPolicy.transportKeywords
      : DEFAULT_TRANSPORT_KEYWORDS;
  return keywords.some((kw) => norm.includes(normalizeSettlementText(kw)));
}

function detectCleanUnitMultiplier(
  wzQty: number,
  wzNet: number | null,
  invQty: number,
  invNet: number | null,
  tolPln: number
): number | null {
  if (wzQty <= 0 || invQty <= 0 || Math.abs(wzQty - invQty) < 0.001) return null;
  if (wzNet === null || invNet === null || wzNet <= 0 || invNet <= 0) return null;
  // Net values should be close (or invoice slightly lower due to discount up to 35%)
  const ratioNet = invNet / wzNet;
  if (ratioNet < 0.6 || ratioNet > 1.05 + tolPln / Math.max(1, wzNet)) return null;

  const qtyRatio = invQty / wzQty;
  const commonMultipliers = [2, 4, 5, 6, 8, 10, 12, 20, 24, 25, 30, 40, 48, 50, 60, 100, 200, 250, 500, 1000];
  for (const m of commonMultipliers) {
    if (Math.abs(qtyRatio - m) < 0.01) return m;
    if (Math.abs(1 / qtyRatio - m) < 0.01) return 1 / m;
  }
  return null;
}

export function buildDefaultPresetSchema(params: {
  supplierNip: string;
  supplierName: string;
  preset: 'OGRODNIK_SITE_POOL' | 'CMB_EXPLICIT_WZ';
}): SettlementSchema {
  const now = new Date().toISOString();
  const normNip = normalizeNip(params.supplierNip) || params.supplierNip;
  if (params.preset === 'CMB_EXPLICIT_WZ') {
    return {
      id: `schema_${normNip || 'supplier'}_explicit_wz`,
      supplierNip: normNip,
      supplierName: params.supplierName,
      scope: 'SUPPLIER_GLOBAL',
      schemaName: `${params.supplierName} — Po numerach WZ z faktury`,
      verbalGuidelines:
        'Dostawca wypisuje na fakturze dokładne numery dokumentów WZ (np. WZT/...). Paruj fakturę wyłącznie ze wskazanymi WZ, alarmuj jeśli którejś WZ brakuje w systemie, porównuj pozycje 1:1 i sprawdzaj ceny.',
      createdByModel: 'gemini-4-hydrogen',
      version: 1,
      createdAtIso: now,
      updatedAtIso: now,
      documentLinking: 'BY_EXPLICIT_WZ_NUMBERS',
      wzRefPatterns: DEFAULT_WZ_REF_PATTERNS,
      wzRefFieldKeys: ['powiazaneWz', 'numeryWz', 'uwagi', 'opis', 'dotyczyWz'],
      dateWindowDays: 60,
      itemMatching: {
        matchByCodeFirst: true,
        allowMultiWzAggregation: true,
        useSmallModelSemanticFallback: true,
        allowUnitConversion: true,
      },
      pricePolicy: {
        mode: 'WZ_CAN_BE_HIGHER',
        tolerancePln: 0.05,
        expectedDiscountAlertThresholdPct: undefined,
      },
      completenessPolicy: {
        requireAllWzItemsOnInvoice: true,
        allowPartialWzSettlement: true,
        separateTransportAndPallets: true,
        transportKeywords: DEFAULT_TRANSPORT_KEYWORDS,
      },
      enabledFunctions: [
        'LINK_BY_EXPLICIT_WZ_REFS',
        'CHECK_MISSING_WZ_REFS',
        'MATCH_BY_PRODUCT_CODE',
        'MATCH_BY_LEARNED_ALIAS',
        'MATCH_BY_NAME_AND_AGGREGATE',
        'DETECT_UNIT_CONVERSION',
        'SMALL_MODEL_SEMANTIC_MATCH',
        'VERIFY_PRICE_WZ_GE_FV',
        'SEPARATE_TRANSPORT_AND_PALLETS',
      ],
      learnedItemAliases: [],
    };
  }

  return {
    id: `schema_${normNip || 'supplier'}_site_pool`,
    supplierNip: normNip,
    supplierName: params.supplierName,
    scope: 'SUPPLIER_GLOBAL',
    schemaName: `${params.supplierName} — Pula WZ z budowy (WZ ≥ FV)`,
    verbalGuidelines:
      'Na fakturze podana jest tylko nazwa budowy bez numerów WZ. Zbierz otwarte WZ tego dostawcy dla tej budowy, porównaj wszystkie pozycje 1:1 / zbiorczo. Cena na WZ może być wyższa niż na fakturze (rabat na FV), ale faktura nie może być droższa niż WZ.',
    createdByModel: 'gemini-4-hydrogen',
    version: 1,
    createdAtIso: now,
    updatedAtIso: now,
    documentLinking: 'BY_SITE_POOL',
    wzRefPatterns: DEFAULT_WZ_REF_PATTERNS,
    wzRefFieldKeys: ['przypisanaBudowa', 'budowaZDokumentu'],
    dateWindowDays: 45,
    itemMatching: {
      matchByCodeFirst: true,
      allowMultiWzAggregation: true,
      useSmallModelSemanticFallback: true,
      allowUnitConversion: true,
    },
    pricePolicy: {
      mode: 'WZ_CAN_BE_HIGHER',
      tolerancePln: 0.05,
      expectedDiscountAlertThresholdPct: 3,
    },
    completenessPolicy: {
      requireAllWzItemsOnInvoice: true,
      allowPartialWzSettlement: true,
      separateTransportAndPallets: true,
      transportKeywords: DEFAULT_TRANSPORT_KEYWORDS,
    },
    enabledFunctions: [
      'LINK_BY_SITE_POOL',
      'MATCH_BY_PRODUCT_CODE',
      'MATCH_BY_LEARNED_ALIAS',
      'MATCH_BY_NAME_AND_AGGREGATE',
      'DETECT_UNIT_CONVERSION',
      'SMALL_MODEL_SEMANTIC_MATCH',
      'VERIFY_PRICE_WZ_GE_FV',
      'SEPARATE_TRANSPORT_AND_PALLETS',
    ],
    learnedItemAliases: [],
  };
}

/**
 * Główny deterministyczny egzekutor rozliczenia (0 zł AI).
 */
export function runDeterministicSettlement(params: {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  schema: SettlementSchema;
  semanticHints?: SettlementSemanticPairHint[];
  executorModel?: string;
}): SettlementRunResult {
  const startedAt = Date.now();
  const { siteName, supplierNip, supplierName, schema } = params;
  const invoices = deduplicateIncomingDocuments(params.invoices);
  const wzDocs = deduplicateIncomingDocuments(params.wzDocs);
  const semanticHints = params.semanticHints || [];
  const trace: SettlementTraceStep[] = [];
  let stepNo = 1;

  const pushTrace = (
    engine: SettlementTraceStep['engine'],
    functionName: string,
    title: string,
    detail: string,
    status: SettlementTraceStep['status'] = 'done',
    durationMs = 1
  ) => {
    trace.push({ stepNo: stepNo++, engine, functionName, title, detail, status, durationMs });
  };

  // Step 1: Select open candidate WZ documents
  const t0 = Date.now();
  const openWzPool = wzDocs.filter((w) => w.stanRozliczenia?.status !== 'ROZLICZONA');
  const wzByNormNumber = new Map<string, IncomingDocumentRecord>();
  for (const w of openWzPool) {
    wzByNormNumber.set(normalizeDocNumberKey(w.dokument.numer), w);
  }

  const missingWzAlerts: SettlementMissingWzAlert[] = [];
  const selectedWzMap = new Map<string, IncomingDocumentRecord>();

  if (schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS' || schema.documentLinking === 'HYBRID') {
    let totalRefsFound = 0;
    for (const inv of invoices) {
      const refs = extractWzNumbersFromDocument(inv, schema);
      totalRefsFound += refs.length;
      for (const refNo of refs) {
        const hit = wzByNormNumber.get(refNo);
        if (hit) {
          selectedWzMap.set(hit.meta.documentId, hit);
        } else {
          // Check if it was already settled earlier
          const settledHit = wzDocs.find(
            (w) => normalizeDocNumberKey(w.dokument.numer) === refNo && w.stanRozliczenia?.status === 'ROZLICZONA'
          );
          if (!settledHit) {
            missingWzAlerts.push({
              invoiceDocumentId: inv.meta.documentId,
              invoiceNumber: inv.dokument.numer,
              missingWzNumber: refNo,
              messagePl: `Faktura ${inv.dokument.numer} powołuje się na dokument ${refNo}, którego brakuje w bazie WZ — sprawdź czy kierowca go wgrał!`,
            });
          }
        }
      }
    }

    if (selectedWzMap.size === 0 && schema.documentLinking === 'HYBRID') {
      for (const w of openWzPool) selectedWzMap.set(w.meta.documentId, w);
    }

    pushTrace(
      'JS_DETERMINISTIC',
      'LINK_BY_EXPLICIT_WZ_REFS',
      'Łączenie dokumentów po numerach WZ z faktury',
      `Odczytano ${totalRefsFound} referencji WZ z ${invoices.length} faktur; dopasowano ${selectedWzMap.size} WZ w bazie${
        missingWzAlerts.length > 0 ? `, wykryto ${missingWzAlerts.length} brakujących WZ!` : '.'
      }`,
      missingWzAlerts.length > 0 ? 'warning' : 'done',
      Math.max(1, Date.now() - t0)
    );
  } else {
    // BY_SITE_POOL (e.g. Ogrodnik)
    const normSite = normalizeSettlementText(siteName);
    for (const w of openWzPool) {
      const wSite = normalizeSettlementText(extractSiteLabel(w));
      if (!normSite || wSite === normSite || wSite.includes(normSite) || normSite.includes(wSite)) {
        selectedWzMap.set(w.meta.documentId, w);
      }
    }
    pushTrace(
      'JS_DETERMINISTIC',
      'LINK_BY_SITE_POOL',
      'Zebranie puli otwartych WZ dla budowy',
      `Dla budowy „${siteName}” (NIP ${supplierNip}) dobrano ${selectedWzMap.size} otwartych WZ oraz ${invoices.length} faktur do porównania 1:1 / zbiorczo.`,
      selectedWzMap.size === 0 ? 'warning' : 'done',
      Math.max(1, Date.now() - t0)
    );
  }

  const selectedWzDocs = Array.from(selectedWzMap.values()).sort((a, b) =>
    compareDocumentDates(a.dokument.dataWystawienia, b.dokument.dataWystawienia)
  );

  // Build mutable WZ line inventory pool
  const wzLinesPool: NormalizedLineDescriptor[] = [];
  for (const w of selectedWzDocs) {
    wzLinesPool.push(...extractLineDescriptors(w, true));
  }

  // Index learned aliases for O(1) lookup
  const aliasByInvNorm = new Map<string, SettlementLearnedAlias[]>();
  for (const al of schema.learnedItemAliases || []) {
    const arr = aliasByInvNorm.get(al.invoiceNameNormalized) || [];
    arr.push(al);
    aliasByInvNorm.set(al.invoiceNameNormalized, arr);
  }

  // Step 2: Match invoice lines against WZ pool
  const t1 = Date.now();
  const lineMatches: SettlementLineMatch[] = [];
  const matchedWzDocIds = new Set<string>();
  const tolPln = schema.pricePolicy.tolerancePln ?? 0.05;

  for (const inv of invoices) {
    const invLines = extractLineDescriptors(inv, false);
    for (const invLine of invLines) {
      // 2a. Check transport / pallet deposit rule
      if (isTransportOrPalletLine(invLine.productName, schema)) {
        lineMatches.push({
          id: `${inv.meta.documentId}_lp_${invLine.lp}`,
          invoiceDocumentId: inv.meta.documentId,
          invoiceNumber: inv.dokument.numer,
          invoiceLineLp: invLine.lp,
          invoiceProductName: invLine.productName,
          invoiceCode: invLine.code || undefined,
          invoiceQuantity: invLine.quantity,
          invoiceUnit: invLine.unit,
          invoiceUnitNetPrice: invLine.unitNetPrice,
          invoiceNetValue: invLine.netValue,
          invoiceBbox: invLine.bbox,
          wzSources: [],
          matchedQuantityTotal: 0,
          wzWeightedUnitNetPrice: null,
          wzTotalNetMatched: null,
          discountNetPln: null,
          discountPct: null,
          matchMethod: 'TRANSPORT_RULE',
          matchConfidence: 0.98,
          status: 'TRANSPORT_OR_PALLET',
          explanationPl:
            'Pozycja sklasyfikowana jako koszt transportu / rozładunku lub kaucja paletowa (osobna ścieżka akceptacji).',
        });
        continue;
      }

      // Find candidate WZ lines for this invoice line
      type ScoredCandidate = {
        wzLine: NormalizedLineDescriptor;
        method: SettlementLineMatch['matchMethod'];
        confidence: number;
        unitMultiplier: number;
        reasonPl?: string;
      };

      const candidates: ScoredCandidate[] = [];

      // 2b. Semantic hints from Flash-Lite / Gemini 4
      const matchingHints = semanticHints.filter(
        (h) => h.invoiceDocumentId === inv.meta.documentId && h.invoiceLineLp === invLine.lp
      );
      for (const hint of matchingHints) {
        const target = wzLinesPool.find(
          (w) =>
            w.documentId === hint.wzDocumentId &&
            w.lp === hint.wzLineLp &&
            w.remainingQuantity > 0.0001
        );
        if (target) {
          candidates.push({
            wzLine: target,
            method: 'FLASH_LITE_SEMANTIC',
            confidence: hint.confidence,
            unitMultiplier: hint.unitMultiplier ?? 1,
            reasonPl: hint.reasonPl,
          });
        }
      }

      // 2c. Exact code match
      if (candidates.length === 0 && schema.itemMatching.matchByCodeFirst && invLine.code) {
        for (const w of wzLinesPool) {
          if (w.remainingQuantity <= 0.0001) continue;
          if (w.code && w.code === invLine.code) {
            candidates.push({
              wzLine: w,
              method: 'CODE_EXACT',
              confidence: 1,
              unitMultiplier: 1,
            });
          }
        }
      }

      // 2d. Learned alias match
      if (candidates.length === 0) {
        const aliases = aliasByInvNorm.get(invLine.normalizedName) || [];
        for (const al of aliases) {
          for (const w of wzLinesPool) {
            if (w.remainingQuantity <= 0.0001) continue;
            if (w.normalizedName === al.wzNameNormalized) {
              candidates.push({
                wzLine: w,
                method: 'LEARNED_ALIAS',
                confidence: 0.97,
                unitMultiplier: al.unitMultiplier ?? 1,
              });
            }
          }
        }
      }

      // 2e. Exact normalized name or high token similarity
      if (candidates.length === 0) {
        for (const w of wzLinesPool) {
          if (w.remainingQuantity <= 0.0001) continue;
          if (w.normalizedName === invLine.normalizedName && w.normalizedName.length > 0) {
            candidates.push({
              wzLine: w,
              method: 'NAME_EXACT',
              confidence: 0.96,
              unitMultiplier: 1,
            });
          } else {
            const sim = tokenJaccardSimilarity(invLine.tokens, w.tokens);
            if (sim >= 0.55) {
              candidates.push({
                wzLine: w,
                method: 'NAME_TOKENS',
                confidence: round2(sim),
                unitMultiplier: 1,
              });
            }
          }
        }
        candidates.sort((a, b) => b.confidence - a.confidence);
      }

      // Allocate quantities from candidates (1:1 or aggregated across multiple WZ)
      const wzSources: SettlementWzSourceRef[] = [];
      let qtyStillNeeded = invLine.quantity;
      let primaryMethod: SettlementLineMatch['matchMethod'] = 'UNMATCHED';
      let primaryConfidence = 0;
      let appliedMultiplier = 1;
      let semanticReason = '';

      for (const cand of candidates) {
        if (qtyStillNeeded <= 0.0001) break;
        if (!schema.itemMatching.allowMultiWzAggregation && wzSources.length >= 1) break;

        let mult = cand.unitMultiplier;
        if (
          mult === 1 &&
          schema.itemMatching.allowUnitConversion &&
          wzSources.length === 0
        ) {
          const detected = detectCleanUnitMultiplier(
            cand.wzLine.remainingQuantity,
            cand.wzLine.netValue,
            qtyStillNeeded,
            invLine.netValue,
            tolPln
          );
          if (detected !== null) {
            mult = detected;
          }
        }

        const availableInInvUnits = cand.wzLine.remainingQuantity * mult;
        const allocInInvUnits = Math.min(qtyStillNeeded, availableInInvUnits);
        const allocInWzUnits = allocInInvUnits / mult;

        if (allocInWzUnits <= 0.0001) continue;

        cand.wzLine.remainingQuantity = Math.max(0, round3(cand.wzLine.remainingQuantity - allocInWzUnits));
        qtyStillNeeded = Math.max(0, round3(qtyStillNeeded - allocInInvUnits));
        matchedWzDocIds.add(cand.wzLine.documentId);

        const isFullWzLine = Math.abs(allocInWzUnits - cand.wzLine.quantity) <= 0.0005;
        const wzNetAlloc =
          cand.wzLine.netValue !== null && cand.wzLine.quantity > 0
            ? isFullWzLine
              ? round2(cand.wzLine.netValue)
              : round2((cand.wzLine.netValue / cand.wzLine.quantity) * allocInWzUnits)
            : cand.wzLine.unitNetPrice !== null
              ? round2(cand.wzLine.unitNetPrice * allocInWzUnits)
              : null;

        wzSources.push({
          wzDocumentId: cand.wzLine.documentId,
          wzNumber: cand.wzLine.documentNumber,
          wzDate: cand.wzLine.issueDate,
          wzLineLp: cand.wzLine.lp,
          wzProductName: cand.wzLine.productName,
          wzCode: cand.wzLine.code || undefined,
          wzQuantityAllocated: round3(allocInWzUnits),
          wzUnit: cand.wzLine.unit,
          wzUnitNetPrice: cand.wzLine.unitNetPrice,
          wzNetAllocated: wzNetAlloc,
          wzBbox: cand.wzLine.bbox,
        });

        if (primaryMethod === 'UNMATCHED') {
          primaryMethod = mult !== 1 && cand.method !== 'LEARNED_ALIAS' ? 'UNIT_CONVERSION' : cand.method;
          primaryConfidence = cand.confidence;
          appliedMultiplier = mult;
          if (cand.reasonPl) semanticReason = cand.reasonPl;
        }
      }

      const matchedQtyTotal = round3(invLine.quantity - qtyStillNeeded);
      const wzTotalNetMatched =
        wzSources.length > 0 && wzSources.every((s) => s.wzNetAllocated !== null)
          ? round2(wzSources.reduce((acc, s) => acc + (s.wzNetAllocated || 0), 0))
          : null;
      const wzWeightedUnitNetPrice =
        wzTotalNetMatched !== null && matchedQtyTotal > 0
          ? round2(wzTotalNetMatched / matchedQtyTotal)
          : null;

      // Evaluate status & price policy
      let status: SettlementLineStatus = 'MATCHED_OK';
      let discountNetPln: number | null = null;
      let discountPct: number | null = null;
      let explanationPl = '';

      if (wzSources.length === 0) {
        status = 'EXTRA_ON_INVOICE_NO_WZ';
        explanationPl =
          'Pozycja z faktury nie ma pokrycia w żadnej otwartej WZ z tej budowy/puli.';
      } else if (qtyStillNeeded > 0.01) {
        status = 'QTY_MISMATCH';
        explanationPl = `Faktura ma ${invLine.quantity} ${invLine.unit}, a na WZ znaleziono tylko ${matchedQtyTotal} ${invLine.unit} (brakuje ${qtyStillNeeded}).`;
      } else if (wzTotalNetMatched !== null && invLine.netValue !== null) {
        // Positive diff = WZ was higher than FV (savings / discount)
        const diffNet = round2(wzTotalNetMatched - invLine.netValue);
        discountNetPln = diffNet;
        discountPct = wzTotalNetMatched > 0 ? round2((diffNet / wzTotalNetMatched) * 100) : 0;

        if (schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER') {
          if (diffNet < -tolPln) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `ALARM CENOWY: na fakturze jest drożej o ${Math.abs(diffNet).toFixed(2)} zł netto niż na WZ (WZ: ${wzTotalNetMatched.toFixed(2)} zł → FV: ${invLine.netValue.toFixed(2)} zł).`;
          } else if (diffNet > tolPln) {
            status = 'MATCHED_WITH_DISCOUNT';
            explanationPl = `Zgodne 1:1 z rabatem na fakturze: oszczędność ${diffNet.toFixed(2)} zł netto (-${discountPct.toFixed(1)}%).`;
          } else {
            status = 'MATCHED_OK';
            explanationPl = 'Zgodne 1:1 co do ilości i ceny netto.';
          }
        } else if (schema.pricePolicy.mode === 'STRICT_1_TO_1') {
          if (Math.abs(diffNet) > tolPln) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `Różnica ceny netto względem WZ: ${diffNet > 0 ? '-' : '+'}${Math.abs(diffNet).toFixed(2)} zł (schemat wymaga 1:1).`;
          } else {
            status = 'MATCHED_OK';
            explanationPl = 'Zgodne ściśle 1:1 (ilość i cena).';
          }
        } else {
          const maxPct = schema.pricePolicy.maxVariancePct ?? 5;
          if (Math.abs(discountPct) > maxPct) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `Odchylenie ceny ${Math.abs(discountPct).toFixed(1)}% przekracza próg schematu (${maxPct}%).`;
          } else {
            status = diffNet > tolPln ? 'MATCHED_WITH_DISCOUNT' : 'MATCHED_OK';
            explanationPl = `Zgodne w progu tolerancji (${discountPct.toFixed(1)}%).`;
          }
        }
      } else {
        status = 'MATCHED_OK';
        explanationPl = 'Sparowano ilościowo z WZ (brak pełnych cen jednostkowych na WZ do porównania).';
      }

      if (semanticReason) {
        explanationPl = `${explanationPl} [AI: ${semanticReason}]`;
      }
      if (appliedMultiplier !== 1) {
        explanationPl = `${explanationPl} [Przelicznik jednostek ×${appliedMultiplier}]`;
      }

      lineMatches.push({
        id: `${inv.meta.documentId}_lp_${invLine.lp}`,
        invoiceDocumentId: inv.meta.documentId,
        invoiceNumber: inv.dokument.numer,
        invoiceLineLp: invLine.lp,
        invoiceProductName: invLine.productName,
        invoiceCode: invLine.code || undefined,
        invoiceQuantity: invLine.quantity,
        invoiceUnit: invLine.unit,
        invoiceUnitNetPrice: invLine.unitNetPrice,
        invoiceNetValue: invLine.netValue,
        invoiceBbox: invLine.bbox,
        wzSources,
        matchedQuantityTotal: matchedQtyTotal,
        wzWeightedUnitNetPrice,
        wzTotalNetMatched,
        discountNetPln,
        discountPct,
        matchMethod: primaryMethod,
        matchConfidence: primaryConfidence,
        ...(appliedMultiplier !== 1 ? { unitMultiplierApplied: appliedMultiplier } : {}),
        status,
        explanationPl,
      });
    }
  }

  // Optional "forgotten typical discount" soft check for WZ_CAN_BE_HIGHER suppliers
  const discountPcts = lineMatches
    .filter((m) => m.status === 'MATCHED_WITH_DISCOUNT' && (m.discountPct || 0) > 2)
    .map((m) => m.discountPct || 0);
  if (
    schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER' &&
    discountPcts.length >= 2 &&
    (schema.pricePolicy.expectedDiscountAlertThresholdPct ?? 0) > 0
  ) {
    const avgDisc = discountPcts.reduce((a, b) => a + b, 0) / discountPcts.length;
    if (avgDisc >= (schema.pricePolicy.expectedDiscountAlertThresholdPct ?? 5)) {
      for (const m of lineMatches) {
        if (m.status === 'MATCHED_OK' && (m.discountPct ?? 0) < 0.5 && (m.invoiceNetValue ?? 0) >= 20) {
          m.status = 'MISSING_TYPICAL_DISCOUNT';
          m.explanationPl = `Cena 1:1 bez rabatu, choć średni rabat na tej fakturze to ${avgDisc.toFixed(1)}% — warto sprawdzić, czy dostawca nie pominął rabatu.`;
        }
      }
    }
  }

  pushTrace(
    'JS_DETERMINISTIC',
    'MATCH_BY_NAME_AND_AGGREGATE',
    'Parowanie pozycji WZ ↔ Faktura i weryfikacja cen',
    `Przeanalizowano ${lineMatches.length} pozycji z faktur: ${
      lineMatches.filter((m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT').length
    } zgodnych, ${
      lineMatches.filter((m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE').length
    } alertów cenowych, ${
      lineMatches.filter((m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ').length
    } pozycji bez WZ.`,
    lineMatches.some(
      (m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' || m.status === 'EXTRA_ON_INVOICE_NO_WZ'
    )
      ? 'warning'
      : 'done',
    Math.max(1, Date.now() - t1)
  );

  // Step 3: Collect remaining open WZ items (not yet invoiced / partially settled)
  const openWzRemainders: SettlementOpenWzRemainder[] = wzLinesPool
    .filter((w) => w.remainingQuantity > 0.001)
    .map((w) => ({
      wzDocumentId: w.documentId,
      wzNumber: w.documentNumber,
      wzDate: w.issueDate,
      wzLineLp: w.lp,
      productName: w.productName,
      code: w.code || undefined,
      originalQuantity: w.quantity,
      settledQuantity: round3(w.quantity - w.remainingQuantity),
      remainingQuantity: round3(w.remainingQuantity),
      unit: w.unit,
      unitNetPrice: w.unitNetPrice,
      remainingNetValue:
        w.unitNetPrice !== null ? round2(w.unitNetPrice * w.remainingQuantity) : null,
      bbox: w.bbox,
    }));

  const totalInvoiceNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.invoiceNetValue ?? 0), 0)
  );
  const totalWzMatchedNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.wzTotalNetMatched ?? 0), 0)
  );
  const totalDiscountSavedNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.discountNetPln ?? 0), 0)
  );
  const averageDiscountPct =
    totalWzMatchedNet > 0 ? round2((totalDiscountSavedNet / totalWzMatchedNet) * 100) : null;

  const priceAlertCount = lineMatches.filter(
    (m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' || m.status === 'QTY_MISMATCH'
  ).length;
  const extraInvoiceLinesCount = lineMatches.filter(
    (m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ'
  ).length;
  const transportLinesCount = lineMatches.filter((m) => m.status === 'TRANSPORT_OR_PALLET').length;
  const discountLinesCount = lineMatches.filter(
    (m) => m.status === 'MATCHED_WITH_DISCOUNT'
  ).length;
  const matchedLinesCount = lineMatches.filter(
    (m) =>
      m.status === 'MATCHED_OK' ||
      m.status === 'MATCHED_WITH_DISCOUNT' ||
      m.status === 'MISSING_TYPICAL_DISCOUNT'
  ).length;

  const overallStatus: SettlementRunResult['summary']['overallStatus'] =
    priceAlertCount > 0 || extraInvoiceLinesCount > 0 || missingWzAlerts.length > 0
      ? 'HAS_ALERTS'
      : openWzRemainders.length > 0 ||
          transportLinesCount > 0 ||
          lineMatches.some((m) => m.status === 'MISSING_TYPICAL_DISCOUNT')
        ? 'NEEDS_REVIEW'
        : 'READY_TO_APPROVE';

  return {
    runId: `settle_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    executedAtIso: new Date().toISOString(),
    siteName,
    supplierNip,
    supplierName,
    schemaId: schema.id,
    schemaName: schema.schemaName,
    executorModel: params.executorModel || 'JS Deterministyczny (0 zł)',
    invoiceIds: invoices.map((i) => i.meta.documentId),
    wzIdsConsidered: selectedWzDocs.map((w) => w.meta.documentId),
    wzIdsMatched: Array.from(matchedWzDocIds),
    lineMatches,
    openWzRemainders,
    missingWzAlerts,
    trace,
    summary: {
      totalInvoiceNet,
      totalWzMatchedNet,
      totalDiscountSavedNet,
      averageDiscountPct,
      matchedLinesCount,
      discountLinesCount,
      priceAlertCount,
      extraInvoiceLinesCount,
      transportLinesCount,
      openWzRemaindersCount: openWzRemainders.length,
      missingWzDocsCount: missingWzAlerts.length,
      overallStatus,
    },
  };
}

/**
 * Zastosowuje zatwierdzone rozliczenie do tablicy IncomingDocumentRecord
 * (zapisuje `stanRozliczenia` na rozliczonych fakturach i WZ, w tym salda częściowe).
 */
export function applyApprovedSettlementToRecords(
  records: IncomingDocumentRecord[],
  run: SettlementRunResult,
  operatorName: string
): IncomingDocumentRecord[] {
  const nowIso = new Date().toISOString();
  const invSet = new Set(run.invoiceIds);
  const wzMatchedSet = new Set(run.wzIdsMatched);

  const remainingByWzId = new Map<string, Record<number, number>>();
  for (const rem of run.openWzRemainders) {
    const cur = remainingByWzId.get(rem.wzDocumentId) || {};
    cur[rem.wzLineLp] = rem.remainingQuantity;
    remainingByWzId.set(rem.wzDocumentId, cur);
  }

  const invNumbers = records
    .filter((r) => invSet.has(r.meta.documentId))
    .map((r) => r.dokument.numer);
  const wzNumbers = records
    .filter((r) => wzMatchedSet.has(r.meta.documentId))
    .map((r) => r.dokument.numer);

  return records.map((rec) => {
    if (invSet.has(rec.meta.documentId)) {
      return {
        ...rec,
        stanRozliczenia: {
          status: 'ROZLICZONA',
          powiazaneDokumenty: wzNumbers,
          powiazaneDokumentyIds: run.wzIdsMatched,
          rozliczonoIso: nowIso,
          rozliczylOperator: operatorName,
          zastosowanySchematId: run.schemaId,
          sumaRabatuNetto: run.summary.totalDiscountSavedNet,
        },
      };
    }
    if (wzMatchedSet.has(rec.meta.documentId)) {
      const remMap = remainingByWzId.get(rec.meta.documentId);
      const hasRemainder = remMap && Object.values(remMap).some((q) => q > 0.01);
      const prevInvNos = rec.stanRozliczenia?.powiazaneDokumenty || [];
      const prevInvIds = rec.stanRozliczenia?.powiazaneDokumentyIds || [];
      return {
        ...rec,
        stanRozliczenia: {
          status: hasRemainder ? 'CZESCIOWO_ROZLICZONA' : 'ROZLICZONA',
          powiazaneDokumenty: Array.from(new Set([...prevInvNos, ...invNumbers])),
          powiazaneDokumentyIds: Array.from(new Set([...prevInvIds, ...run.invoiceIds])),
          rozliczonoIso: nowIso,
          rozliczylOperator: operatorName,
          zastosowanySchematId: run.schemaId,
          ...(remMap ? { pozostalaIloscWgLp: remMap } : {}),
        },
      };
    }
    return rec;
  });
}

export function describeSettlementSchemaMathFunctions(schema: SettlementSchema): Array<{
  code: string;
  formula: string;
  label: string;
}> {
  const fns: Array<{ code: string; formula: string; label: string }> = [
    {
      code: 'LINK_DOCS',
      formula:
        schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'FV.nrWZ ∈ {WZ.numer}'
          : schema.documentLinking === 'HYBRID'
            ? `FV.nrWZ ∪ Pula(Budowa, Dostawca, ±${schema.dateWindowDays} dni)`
            : `Pula(Budowa, Dostawca, ±${schema.dateWindowDays} dni)`,
      label:
        schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'Łączenie po jawnych numerach WZ na fakturze'
          : 'Łączenie z puli otwartych WZ tej samej budowy',
    },
    {
      code: 'QTY_SUM',
      formula: schema.itemMatching.allowMultiWzAggregation
        ? '∑(Ilość_WZ[1..n]) == Ilość_FV'
        : 'Ilość_WZ == Ilość_FV (1:1)',
      label: schema.itemMatching.allowMultiWzAggregation
        ? 'Sumowanie ilości z wielu WZ do jednej pozycji FV'
        : 'Parowanie ilościowe 1 do 1',
    },
    {
      code: 'PRICE_CHECK',
      formula:
        schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER'
          ? 'Cena_FV ≤ Cena_WZ ⇒ Rabat = ∑WZ − ∑FV (OK); Cena_FV > Cena_WZ ⇒ ALERT'
          : schema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
            ? `|Cena_FV − Cena_WZ| ≤ ${schema.pricePolicy.maxVariancePct ?? 2}%`
            : `|Cena_FV − Cena_WZ| ≤ ${schema.pricePolicy.tolerancePln.toFixed(2)} zł`,
      label:
        schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER'
          ? 'Rabat na FV względem WZ jest dozwolony i liczony jako oszczędność'
          : schema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
            ? 'Kontrola odchyłki procentowej ceny'
            : 'Ścisła zgodność cenowa 1:1',
    },
    {
      code: 'NAME_ALIAS',
      formula: `${schema.itemMatching.matchByCodeFirst ? 'Kod → ' : ''}Alias(${schema.learnedItemAliases.length}) → Nazwa${schema.itemMatching.useSmallModelSemanticFallback ? ' → Flash-Lite' : ''}`,
      label: 'Kolejność dopasowania nazw towarów (JS za 0 zł + fallback AI)',
    },
  ];
  if (schema.completenessPolicy.separateTransportAndPallets) {
    fns.push({
      code: 'TRANSPORT',
      formula: 'Pozycja ∈ {transport, HDS, paleta, kaucja} ⇒ osobny wiersz (bez błędu braku WZ)',
      label: 'Wydzielenie usług transportowych i palet',
    });
  }
  return fns;
}

/**
 * Buduje pełny, skategoryzowany raport JSON z rozliczenia (analogiczny do JSON-a WZ/Faktury),
 * gotowy do zapisu w Firestore (`settlement_reports`), audytu przez modele AI oraz obiegu
 * akceptacji z wirtualnymi pieczątkami: Biuro (Monika) → Dyrektor → Prezes.
 */
export function buildSettlementReportRecord(params: {
  run: SettlementRunResult;
  schema: SettlementSchema;
  invoices: IncomingDocumentRecord[];
  allSupplierWzDocs: IncomingDocumentRecord[];
  biuroStamp?: SettlementVirtualStamp | null;
  monthKey?: string;
  routing?: SettlementRoutingInfo | null;
  auditExplanations?: SettlementAuditExplanation[];
}): SettlementReportRecord {
  const {
    run,
    schema,
    invoices,
    allSupplierWzDocs,
    biuroStamp,
    monthKey,
    routing,
    auditExplanations,
  } = params;
  const nowIso = new Date().toISOString();
  const derivedMonthKey =
    (monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : '') ||
    (invoices
      .map((i) => resolveDocumentMonthKey(i.dokument?.dataWystawienia))
      .find((m) => /^\d{4}-\d{2}$/.test(m)) ??
      nowIso.slice(0, 7));

  const matchedWzSet = new Set(run.wzIdsMatched);
  const invById = new Map(invoices.map((i) => [i.meta.documentId, i]));
  const wzById = new Map(allSupplierWzDocs.map((w) => [w.meta.documentId, w]));

  const invoiceNumbers = run.invoiceIds.map((id) => invById.get(id)?.dokument.numer || id);
  const wzNumbersMatched = run.wzIdsMatched.map((id) => wzById.get(id)?.dokument.numer || id);

  // WZ, które w ogóle nie zostały użyte w tym rozliczeniu (pozostają niepołączone)
  const unmatchedWzDocs = allSupplierWzDocs.filter(
    (w) => !matchedWzSet.has(w.meta.documentId) && w.stanRozliczenia?.status !== 'ROZLICZONA'
  );

  const caleNiepolaczoneWz: SettlementUnmatchedWzSummary[] = unmatchedWzDocs.map((w) => {
    const itemsCount = extractLineDescriptors(w, false).length;
    const net = round2(w.podsumowanie?.razemNetto ?? 0);
    const hasExtraOnInv = run.summary.extraInvoiceLinesCount > 0;
    const ocenaAi = hasExtraOnInv
      ? `WZ ${w.dokument.numer} nie połączyła się automatycznie z żadną pozycją faktury, ale na fakturze są pozycje bez WZ — sprawdź, czy towary nie mają całkiem innych nazw lub jednostek (możesz dopisać alias).`
      : `WZ ${w.dokument.numer} (${net.toFixed(2)} zł netto, ${itemsCount} poz.) nie jest objęta tą fakturą — prawdopodobnie dostawca zafakturuje ją na kolejnej fakturze zbiorczej (zostaje otwarta na budowie).`;
    return {
      wzDocumentId: w.meta.documentId,
      wzNumber: w.dokument.numer,
      issueDate: w.dokument.dataWystawienia,
      totalNet: net,
      itemCount: itemsCount,
      ocenaAi,
    };
  });

  // Kategoryzacja wydatków wg kategorii materiałowej z pozycji faktur
  const catMap = new Map<string, { sumaNetto: number; liczbaPozycji: number }>();
  for (const inv of invoices) {
    const descriptors = extractLineDescriptors(inv, false);
    const descByLp = new Map(descriptors.map((d) => [d.lp, d]));
    const rows = Array.isArray(inv.tabelaPozycji) ? inv.tabelaPozycji : [];
    for (const row of rows) {
      const cat = String(
        row.klasyfikacja?.departmentId ||
          row.klasyfikacja?.categoryId ||
          'Materiały budowlane (ogólne)'
      ).trim();
      const val = Number(descByLp.get(row.lp)?.netValue ?? 0);
      const prev = catMap.get(cat) || { sumaNetto: 0, liczbaPozycji: 0 };
      prev.sumaNetto = round2(prev.sumaNetto + (Number.isFinite(val) ? val : 0));
      prev.liczbaPozycji += 1;
      catMap.set(cat, prev);
    }
  }
  const kategorieMaterialow = Array.from(catMap.entries())
    .map(([kategoria, v]) => ({ kategoria, ...v }))
    .sort((a, b) => b.sumaNetto - a.sumaNetto);

  const pozycjeFvBezWz = run.lineMatches.filter((m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ');
  const totalIssues =
    run.summary.priceAlertCount + run.summary.extraInvoiceLinesCount + run.summary.missingWzDocsCount;

  const statusOgolny: SettlementReportRecord['kategoryzacja']['statusOgolny'] =
    totalIssues > 0
      ? 'ALERTY'
      : run.summary.openWzRemaindersCount > 0 || caleNiepolaczoneWz.length > 0
        ? 'CZESCIOWE'
        : 'GOTOWE';

  const wnioskiPl: string[] = [];
  if (run.summary.matchedLinesCount > 0) {
    wnioskiPl.push(
      `Połączono ${run.summary.matchedLinesCount} z ${run.lineMatches.length} pozycji faktury z ${wzNumbersMatched.length} dokumentami WZ (${wzNumbersMatched.join(', ') || 'brak'}).`
    );
  }
  if (run.summary.totalDiscountSavedNet > 0.01) {
    wnioskiPl.push(
      `Dostawca udzielił rabatu na fakturze względem WZ: oszczędność ${run.summary.totalDiscountSavedNet.toFixed(2)} zł netto${
        run.summary.averageDiscountPct !== null ? ` (${run.summary.averageDiscountPct.toFixed(1)}%)` : ''
      } — zgodne ze schematem.`
    );
  }
  if (run.missingWzAlerts.length > 0) {
    wnioskiPl.push(
      `Brakuje ${run.missingWzAlerts.length} dokumentów WZ wskazanych na fakturze (${run.missingWzAlerts.map((a) => a.missingWzNumber).join(', ')}) — trzeba dosłać skan z budowy.`
    );
  }
  if (pozycjeFvBezWz.length > 0) {
    wnioskiPl.push(
      `${pozycjeFvBezWz.length} pozycji na fakturze nie ma pokrycia w wgranych WZ — prawdopodobnie brakuje skanu WZ z budowy lub towar figuruje pod inną nazwą.`
    );
  }
  if (run.summary.priceAlertCount > 0) {
    wnioskiPl.push(
      `Wykryto ${run.summary.priceAlertCount} pozycji, gdzie cena na fakturze jest wyższa niż na WZ lub nie zgadza się ilość — wymaga wyjaśnienia z dostawcą.`
    );
  }
  if (caleNiepolaczoneWz.length > 0) {
    wnioskiPl.push(
      `${caleNiepolaczoneWz.length} dokumentów WZ (${caleNiepolaczoneWz.map((w) => w.wzNumber).join(', ')}) pozostało niepołączonych — nie wchodzą w tę fakturę i przechodzą jako otwarte na kolejną fakturę.`
    );
  } else if (run.openWzRemainders.length > 0) {
    wnioskiPl.push(
      `Zostało ${run.openWzRemainders.length} częściowo rozliczonych pozycji na WZ — przejdą automatycznie na kolejną fakturę.`
    );
  }

  if (auditExplanations && auditExplanations.length > 0) {
    for (const e of auditExplanations) {
      wnioskiPl.push(
        `[Wyjaśnienie audytu AI${e.productName ? ` · ${e.productName}` : ''}]: ${e.explanationPl}`
      );
    }
  }

  const czyCzegosBrakuje = totalIssues > 0;
  const podsumowaniePl = czyCzegosBrakuje
    ? `Wykryto ${totalIssues} nieścisłości (brakujące WZ lub rozbieżności cen/ilości) — sprawdź zaznaczone na czerwono pozycje przed akceptacją.`
    : caleNiepolaczoneWz.length > 0 || run.openWzRemainders.length > 0
      ? `Faktura w 100% pokrywa się ze sparowanymi WZ. Pozostałe ${caleNiepolaczoneWz.length} całe WZ / ${run.openWzRemainders.length} pozycji czekają na kolejną fakturę.`
      : `Wszystkie pozycje faktury i WZ spinają się w 100% bez braków — rozliczenie gotowe do akceptacji Biura i przekazania do Dyrektora.`;

  const rekomendacjaPl = czyCzegosBrakuje
    ? 'Zweryfikuj brakujące WZ z kierownikiem budowy lub poproś dostawcę o korektę ceny przed wysłaniem do Dyrektora.'
    : 'Możesz zaakceptować rozliczenie pieczątką Biura i przekazać je do podpisu Dyrektora.';

  const etap: SettlementApprovalStage = biuroStamp
    ? 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA'
    : 'DO_AKCEPTACJI_BIURA';

  const safeSupplier = normalizeNip(run.supplierNip) || 'supplier';
  return {
    id: `sr_${safeSupplier}_${Date.now().toString(36)}`,
    formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    meta: {
      runId: run.runId,
      monthKey: derivedMonthKey,
      siteName: run.siteName,
      supplierNip: run.supplierNip,
      supplierName: run.supplierName,
      schemaId: schema.id,
      schemaVersion: schema.version,
      schemaName: schema.schemaName,
      executorModel: run.executorModel,
      invoiceIds: run.invoiceIds,
      invoiceNumbers,
      wzIdsMatched: run.wzIdsMatched,
      wzNumbersMatched,
      wzIdsUnmatched: caleNiepolaczoneWz.map((w) => w.wzDocumentId),
      wzNumbersUnmatched: caleNiepolaczoneWz.map((w) => w.wzNumber),
    },
    kategoryzacja: {
      statusOgolny,
      liczbaFaktur: run.invoiceIds.length,
      liczbaWzSparowanych: run.wzIdsMatched.length,
      liczbaWzNiepolaczonych: caleNiepolaczoneWz.length,
      liczbaPozycjiFv: run.lineMatches.length,
      liczbaPozycjiSparowanych: run.summary.matchedLinesCount,
      liczbaPozycjiZRabatem: run.summary.discountLinesCount,
      liczbaProblemow: totalIssues,
      liczbaResztekWz: run.summary.openWzRemaindersCount,
      kategorieMaterialow,
    },
    schematMatematyczny: {
      schema,
      funkcjeMatematyczne: describeSettlementSchemaMathFunctions(schema),
    },
    bilans: {
      sumaFakturNetto: run.summary.totalInvoiceNet,
      sumaSparowanychWzNetto: run.summary.totalWzMatchedNet,
      zaoszczedzonyRabatNetto: run.summary.totalDiscountSavedNet,
      sredniRabatProcent: run.summary.averageDiscountPct,
      roznicaNetto: round2(run.summary.totalWzMatchedNet - run.summary.totalInvoiceNet),
    },
    powiazaniaPozycji: run.lineMatches,
    pozostaleNiepolaczone: {
      brakujaceWzDokumenty: run.missingWzAlerts,
      pozycjeFvBezWz,
      pozostalePozycjeWz: run.openWzRemainders,
      caleNiepolaczoneWz,
    },
    ocenaAi: {
      podsumowaniePl,
      czyCzegosBrakuje,
      wnioskiPl,
      rekomendacjaPl,
    },
    sladWykonania: run.trace,
    ...(auditExplanations && auditExplanations.length > 0
      ? { wyjasnieniaAudytuAi: auditExplanations }
      : {}),
    obiegAkceptacji: {
      etap,
      pieczatki: biuroStamp ? [biuroStamp] : [],
      ...(routing ? { routing } : {}),
    },
  };
}

export interface SettlementSamplePriceDiff {
  productName: string;
  invoiceNumber: string;
  wzNumber: string;
  wzPrice: number;
  fvPrice: number;
  diffPln: number;
  diffPct: number | null;
  cheaperOnInvoice: boolean;
}

export interface SettlementSampleAliasCandidate {
  id: string;
  invoiceProductName: string;
  wzProductName: string;
  invoiceUnit: string;
  wzUnit: string;
  invoiceNet: number | null;
  wzNet: number | null;
  invoiceNumber: string;
  wzNumber: string;
  similarityScore: number;
}

export interface SettlementSampleTransportLine {
  productName: string;
  netValue: number | null;
  invoiceNumber: string;
}

export interface SupplierSettlementSampleProbe {
  detectedWzRefsOnInvoices: string[];
  suggestedLinking: 'BY_EXPLICIT_WZ_NUMBERS' | 'BY_SITE_POOL' | 'HYBRID';
  confidentPairsCount: number;
  totalInvoiceLines: number;
  totalWzLines: number;
  priceDifferenceSamples: SettlementSamplePriceDiff[];
  ambiguousAliasCandidates: SettlementSampleAliasCandidate[];
  transportCandidates: SettlementSampleTransportLine[];
}

export function probeSupplierSettlementSample(
  invoices: IncomingDocumentRecord[],
  wzDocs: IncomingDocumentRecord[]
): SupplierSettlementSampleProbe {
  const probeSchema = buildDefaultPresetSchema({
    supplierNip: '',
    supplierName: '',
    preset: 'CMB_EXPLICIT_WZ',
  });

  const detectedRefsSet = new Set<string>();
  for (const inv of invoices) {
    for (const ref of extractWzNumbersFromDocument(inv, probeSchema)) {
      detectedRefsSet.add(ref);
    }
  }
  const detectedWzRefsOnInvoices = Array.from(detectedRefsSet);
  const suggestedLinking: SupplierSettlementSampleProbe['suggestedLinking'] =
    detectedWzRefsOnInvoices.length > 0 ? 'BY_EXPLICIT_WZ_NUMBERS' : 'BY_SITE_POOL';

  const invLines = invoices.flatMap((inv) => extractLineDescriptors(inv, false));
  const wzLines = wzDocs.flatMap((wz) => extractLineDescriptors(wz, false));

  const transportRx = new RegExp(DEFAULT_TRANSPORT_KEYWORDS.join('|'), 'i');
  const transportCandidates: SettlementSampleTransportLine[] = [];
  const priceDifferenceSamples: SettlementSamplePriceDiff[] = [];
  const ambiguousAliasCandidates: SettlementSampleAliasCandidate[] = [];
  const usedWzKeys = new Set<string>();
  let confidentPairsCount = 0;

  for (const invL of invLines) {
    if (transportRx.test(invL.normalizedName)) {
      transportCandidates.push({
        productName: invL.productName,
        netValue: invL.netValue,
        invoiceNumber: invL.documentNumber,
      });
      continue;
    }

    let bestWz: NormalizedLineDescriptor | null = null;
    let bestScore = 0;
    let matchedByCode = false;

    for (const wzL of wzLines) {
      const wKey = `${wzL.documentId}:${wzL.lp}`;
      if (usedWzKeys.has(wKey)) continue;

      if (invL.code && wzL.code && invL.code === wzL.code) {
        bestWz = wzL;
        bestScore = 1;
        matchedByCode = true;
        break;
      }

      const sim = tokenJaccardSimilarity(invL.tokens, wzL.tokens);
      if (sim > bestScore) {
        bestScore = sim;
        bestWz = wzL;
      }
    }

    if (bestWz && (matchedByCode || bestScore >= 0.5)) {
      usedWzKeys.add(`${bestWz.documentId}:${bestWz.lp}`);
      confidentPairsCount += 1;

      const wzPrice = bestWz.unitNetPrice ?? bestWz.netValue;
      const fvPrice = invL.unitNetPrice ?? invL.netValue;
      if (wzPrice !== null && fvPrice !== null && Math.abs(wzPrice - fvPrice) > 0.01) {
        const diffPln = round2(wzPrice - fvPrice);
        const diffPct = wzPrice > 0 ? round2((diffPln / wzPrice) * 100) : null;
        priceDifferenceSamples.push({
          productName: invL.productName,
          invoiceNumber: invL.documentNumber,
          wzNumber: bestWz.documentNumber,
          wzPrice: round2(wzPrice),
          fvPrice: round2(fvPrice),
          diffPln,
          diffPct,
          cheaperOnInvoice: diffPln > 0,
        });
      }
    } else if (bestWz) {
      const netClose =
        invL.netValue !== null &&
        bestWz.netValue !== null &&
        Math.max(invL.netValue, bestWz.netValue) > 0 &&
        Math.abs(invL.netValue - bestWz.netValue) / Math.max(invL.netValue, bestWz.netValue) <= 0.15;
      if (bestScore >= 0.25 || netClose) {
        ambiguousAliasCandidates.push({
          id: `${invL.documentId}:${invL.lp}__${bestWz.documentId}:${bestWz.lp}`,
          invoiceProductName: invL.productName,
          wzProductName: bestWz.productName,
          invoiceUnit: invL.unit,
          wzUnit: bestWz.unit,
          invoiceNet: invL.netValue,
          wzNet: bestWz.netValue,
          invoiceNumber: invL.documentNumber,
          wzNumber: bestWz.documentNumber,
          similarityScore: round2(bestScore),
        });
      }
    }
  }

  return {
    detectedWzRefsOnInvoices,
    suggestedLinking,
    confidentPairsCount,
    totalInvoiceLines: invLines.length,
    totalWzLines: wzLines.length,
    priceDifferenceSamples: priceDifferenceSamples.slice(0, 6),
    ambiguousAliasCandidates: ambiguousAliasCandidates.slice(0, 6),
    transportCandidates: transportCandidates.slice(0, 6),
  };
}

export interface SettlementSchemaDriftSignal {
  hasDrift: boolean;
  severity: 'NONE' | 'WARNING' | 'CRITICAL';
  reasonPl: string;
  unmatchedRatio: number;
}

export function detectSettlementSchemaDrift(
  run: SettlementRunResult,
  openWzCount: number
): SettlementSchemaDriftSignal {
  if (run.lineMatches.length === 0 || openWzCount === 0) {
    return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio: 0 };
  }

  const nonTransportLines = run.lineMatches.filter(
    (m) => m.status !== 'TRANSPORT_OR_PALLET'
  );
  if (nonTransportLines.length === 0) {
    return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio: 0 };
  }

  const unmatchedCount = run.summary.extraInvoiceLinesCount;
  const unmatchedRatio = round2(unmatchedCount / nonTransportLines.length);

  if (run.summary.matchedLinesCount === 0 && nonTransportLines.length > 0) {
    return {
      hasDrift: true,
      severity: 'CRITICAL',
      reasonPl: `Zapisany schemat nie spiął żadnej pozycji faktury mimo ${openWzCount} dostępnych WZ — dostawca mógł zmienić układ lub zasady fakturowania.`,
      unmatchedRatio: 1,
    };
  }

  if (unmatchedRatio >= 0.4) {
    const pct = Math.round(unmatchedRatio * 100);
    return {
      hasDrift: true,
      severity: unmatchedRatio >= 0.7 ? 'CRITICAL' : 'WARNING',
      reasonPl: `Aż ${pct}% pozycji (${unmatchedCount}/${nonTransportLines.length}) nie spięło się ze starego schematu — warto zaktualizować zasady z AI.`,
      unmatchedRatio,
    };
  }

  return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio };
}
