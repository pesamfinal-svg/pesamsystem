// src/lib/biuro/normalization/ksef-reconciler.ts
//
// Silnik Uzgadniania Faktur Zbiorczych KSeF / PDF (KSeFReconciler — N-do-1)
// Obsługuje dwa tryby parowania z buforem WZ (`reconciled_deliveries`):
// 1. Jawna lista numerów WZ na fakturze (np. CMB Dębica: WZT/330, WZT/678, WZT/822)
// 2. Agregacja ilościowa po asortymencie (FIFO w oknie dat) gdy faktura nie podaje numerów WZ
// Wykorzystuje reprezentację dwutorową: Match(FV, Tor_RAW) OR Match(FV, Tor_NORMALIZED)

import {
  ReconciledDelivery,
  KSeFMatchResult,
  KSeFMatchedDeliveryRef,
  ReconciledItem,
} from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorBillingMode } from '@/types/biuro/vendorRule.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { DeterministicMathEngine } from './deterministic-math.engine';
import { isCalendarDateInWindow } from './driver-note-matcher';
import { cosineSimilarity } from './item-embedding.service';
import { normalizeAndMatchWzNumber } from '@/lib/biuro/wz-search';
import {
  getPreviousYearMonth,
  getYearMonth,
  resolveInvoiceBillingMonth,
  signedCalendarDaysDiff,
  toWarsawDateKey,
} from '@/lib/biuro/date-utils';

export { normalizeAndMatchWzNumber };

export interface KSeFInvoiceInputItem {
  name: string;
  name_embedding?: number[];
  quantity: number;
  unit: string;
  unit_price_net: number;
  total_net: number;
  vat_rate?: number;
}

export interface KSeFInvoiceInput {
  invoice_number: string;
  invoice_date: string;
  delivery_date?: string | null;
  vendor_nip: string;
  vendor_name?: string;
  buyer_nip?: string | null;
  ksef_id?: string | null;
  target_site_hint?: string | null;
  site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  site_candidate_ids?: string[];
  referenced_wz_numbers?: string[];
  is_correction?: boolean;
  corrected_invoice_number?: string | null;
  items: KSeFInvoiceInputItem[];
  total_net: number;
}

export interface DriverNoteCandidate {
  id: string;
  wz_ref?: string;
  purchase_mode?: 'DIRECT_KSEF' | 'WZ_DELIVERY' | string;
  raw_text: string;
  vendor_hint?: string | null;
  vendor_nip_hint?: string | null;
  site_hint?: string | null;
  site_id?: string | null;
  driver_name?: string;
  event_date?: string;
  declared_line_count?: number | null;
  matched_document_no?: string | null;
  matched_document_type?: 'WZ' | 'FAKTURA' | null;
  created_at_iso?: string;
  items?: Array<{ name: string; quantity?: number | null; unit?: string | null }>;
}

function extractWzLabel(delivery: ReconciledDelivery): string {
  const src = delivery.metadata?.source_wz_id || '';
  if (src && !src.startsWith('ING-')) return src;
  return delivery.reconciliation_id;
}

function doesDeliveryMatchWzNumber(delivery: ReconciledDelivery, wzNumber: string): boolean {
  if (!wzNumber || !wzNumber.trim()) return false;
  const src = (delivery.metadata?.source_wz_id || '').trim();
  if (src && !src.startsWith('ING-')) {
    return normalizeAndMatchWzNumber(src, wzNumber);
  }
  return normalizeAndMatchWzNumber(delivery.reconciliation_id, wzNumber);
}

function isWithinDateWindow(deliveryDateIso: string | undefined, invoiceDateIso: string | undefined, maxDays: number): boolean {
  if (!deliveryDateIso || !invoiceDateIso) return true;
  const dTime = Date.parse(deliveryDateIso);
  const iTime = Date.parse(invoiceDateIso);
  if (Number.isNaN(dTime) || Number.isNaN(iTime)) return true;
  const diffDays = Math.abs(iTime - dTime) / (1000 * 60 * 60 * 24);
  return diffDays <= maxDays;
}

/**
 * Sprawdza kierunek czasu (WZ <= data faktury + max 1 dzień) oraz granice miesiąca rozliczeniowego.
 * Dopuszcza WZ z poprzedniego miesiąca wyłącznie przy fakturach z pierwszych 10 dni kolejnego miesiąca,
 * gdy brak WZ z nowego miesiąca (cykl miesięczny np. 01.11..15.11 -> 10.12).
 */
function isDeliveryInInvoiceMonthAndDirection(params: {
  deliveryDateIso: string | undefined;
  invoiceDateIso: string | undefined;
  invoiceDeliveryDateIso?: string | null;
  billingMonth: string;
  hasCurrentMonthWz: boolean;
  maxDays: number;
}): { eligible: boolean; reason?: 'FUTURE_WZ' | 'OUT_OF_MONTH_WZ' | 'OUT_OF_WINDOW' } {
  const { deliveryDateIso, invoiceDateIso, invoiceDeliveryDateIso, billingMonth, hasCurrentMonthWz, maxDays } = params;
  if (!isWithinDateWindow(deliveryDateIso, invoiceDateIso, maxDays)) {
    return { eligible: false, reason: 'OUT_OF_WINDOW' };
  }

  const wzKey = toWarsawDateKey(deliveryDateIso);
  const invRefKey = toWarsawDateKey(invoiceDeliveryDateIso || invoiceDateIso);
  if (!wzKey || !invRefKey) return { eligible: true };

  // Kierunek czasu (A25, A29): WZ późniejsza niż data faktury (tolerancja +1 dzień) nie wchodzi bez listy WZ
  const diffWzToInv = signedCalendarDaysDiff(wzKey, invRefKey);
  if (!Number.isNaN(diffWzToInv) && diffWzToInv < -1) {
    return { eligible: false, reason: 'FUTURE_WZ' };
  }

  // Granice miesiąca (A23, A25, A27)
  const wzMonth = getYearMonth(wzKey);
  if (!billingMonth || wzMonth === billingMonth) {
    return { eligible: true };
  }

  const prevMonth = getPreviousYearMonth(billingMonth);
  const invDay = Number(invRefKey.slice(8, 10));
  if (wzMonth === prevMonth && invDay <= 10 && !hasCurrentMonthWz) {
    return { eligible: true };
  }

  return { eligible: false, reason: 'OUT_OF_MONTH_WZ' };
}

function canonicalizeTextForMatch(text: string): string {
  return (text || '')
    .toUpperCase()
    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => {
      const m: Record<string, string> = {
        'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
        'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
      };
      return m[ch] || ch;
    })
    // 4,8x35 -> 4.8x35, 100:100 -> 100X100, fi 10 / Ø10 -> FI10, 48MM/50MM -> 48X50, 8L120 -> 8X120
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(?:Ø|Φ|\bFI)\s*(\d+(?:\.\d+)?)/g, 'FI$1')
    .replace(/(\d+(?:\.\d+)?)\s*(?:MM|CM)\s*[/×X*: ]\s*(\d+(?:\.\d+)?)\s*(?:MM|CM)?/g, '$1X$2')
    .replace(/(\d+(?:\.\d+)?)\s*[X×*L:]\s*(\d+(?:\.\d+)?)/g, '$1X$2')
    .replace(/(\d+(?:\.\d+)?)\s+(MM|CM|KG|L)\b/g, '$1$2')
    .trim();
}

// Jednostki, przyimki i słowa ogólne — same w sobie nie mogą przesądzać o dopasowaniu towarów
const UNIT_AND_PREP_NOISE = new Set([
  'SZT', 'SZTUK', 'OP', 'OPAK', 'KPL', 'MB', 'M2', 'M3', 'KG', 'ML', 'MM', 'CM',
  'DO', 'NA', 'ZE', 'OD', 'PO', 'Z', 'W', 'I', 'ORAZ', 'DLA', 'POD', 'BEZ',
]);

const GENERIC_CATEGORY_NOISE = new Set([
  ...UNIT_AND_PREP_NOISE,
  'WORKI', 'WOREK', 'SMIECI', 'SMIEC', 'GRUZ', 'GRUZU',
  'KOLKI', 'KOLEK', 'KOLKOW',
  'WKRETY', 'WKRET', 'WKRETOW', 'SRUBY', 'SRUBA',
  'NOZ', 'NOZYK', 'OSTRZA', 'OSTRZE', 'OSTRZY',
  'WIERTLO', 'WIERTLA', 'WIERTEL',
  'PIANKA', 'PIANA', 'PIANKI', 'PIANY',
  'TARCZA', 'TARCZE', 'TARCZ',
  'KLAMKA', 'KLAMKI', 'WKLADKA', 'WKLADKI',
  'FOLIA', 'FOLII', 'TASMA', 'TASMY',
  'PLYTA', 'PLYTY', 'PROFIL', 'PROFILE', 'LACZNIK', 'LACZNIKI',
  'REKAWICE', 'REKAWICZKI', 'KLEJ', 'SILIKON', 'AKRYL', 'GRUNT', 'FARBA',
  'BARDZO', 'MOCNE', 'MOCNY', 'BUDOWLANY', 'BUDOWLANA', 'UNIWERSALNY', 'UNIWERSALNA',
]);

function tokenizeProductName(canonicalText: string): string[] {
  const rawParts = canonicalText.split(/[\s,\-()]+/).filter(Boolean);
  const tokens: string[] = [];
  for (const part of rawParts) {
    // Zachowaj wymiary typu "30/30" jako jeden token, a inne cięcia po "/" rozbij
    if (/^\d+\/\d+$/.test(part)) {
      tokens.push(part);
    } else {
      for (const sub of part.split('/')) {
        if (sub) tokens.push(sub);
      }
    }
  }
  return tokens.filter(t => t.length > 1);
}

const SITE_STOP_WORDS = new Set([
  'NA', 'DO', 'UL', 'NR', 'PRZY', 'OD', 'ZE', 'WE', 'POD', 'ZA', 'PO',
  'BUDOWA', 'PLAC', 'ULICA', 'DOSTAWA', 'OBIEKT',
]);

function extractSiteTokens(siteText: string): string[] {
  return canonicalizeTextForMatch(siteText)
    .split(/[\s,./\-()]+/)
    .filter(t => t.length >= 2 && !SITE_STOP_WORDS.has(t));
}

export function isDeliveryCompatibleWithInvoiceSite(
  delivery: ReconciledDelivery,
  invoiceSiteHint?: string | null,
  invoiceSiteCandidateIds?: string[]
): { compatible: boolean; isExactSiteMatch: boolean } {
  const invRaw = (invoiceSiteHint || '').trim();
  const hasInvCandidates = Boolean(invoiceSiteCandidateIds && invoiceSiteCandidateIds.length > 0);
  const hasInvSite = Boolean((invRaw && invRaw.toUpperCase() !== 'NIE PRZYPISANO') || hasInvCandidates);
  const delSiteId = delivery.parties?.target_site_id;
  const delRaw = (delivery.parties?.target_site || '').trim();
  const delIsAssigned = Boolean(
    delSiteId ||
    delivery.parties?.site_match_status === 'MATCHED' ||
    (delRaw && delRaw.toUpperCase() !== 'NIE PRZYPISANO')
  );

  // A11: Faktura bez dopisku budowy i bez site_candidate_ids nie może po cichu wciągać WZ przypisanych do budów
  if (!hasInvSite) {
    if (delIsAssigned) {
      return { compatible: false, isExactSiteMatch: false };
    }
    return { compatible: true, isExactSiteMatch: false };
  }

  if (hasInvCandidates && delSiteId) {
    if (invoiceSiteCandidateIds!.includes(delSiteId)) {
      return { compatible: true, isExactSiteMatch: true };
    }
    return { compatible: false, isExactSiteMatch: false };
  }

  if (
    invoiceSiteCandidateIds &&
    invoiceSiteCandidateIds.length > 0 &&
    delivery.parties?.site_candidates &&
    delivery.parties.site_candidates.length > 0
  ) {
    const sharedCandidate = delivery.parties.site_candidates.some(c =>
      invoiceSiteCandidateIds.includes(c.id)
    );
    if (sharedCandidate) {
      return { compatible: true, isExactSiteMatch: Boolean(delSiteId) };
    }
  }

  if (
    delivery.parties?.site_match_status === 'UNMATCHED' ||
    (!delSiteId && delivery.parties?.site_match_status !== 'MATCHED')
  ) {
    return { compatible: true, isExactSiteMatch: false };
  }

  if (!delRaw || delRaw.toUpperCase() === 'NIE PRZYPISANO') {
    // WZ bez przypisanej budowy pozostaje dostępna jako fallback
    return { compatible: true, isExactSiteMatch: false };
  }

  const invCan = canonicalizeTextForMatch(invRaw);
  const delCan = canonicalizeTextForMatch(delRaw);
  if (delCan.includes(invCan) || invCan.includes(delCan)) {
    return { compatible: true, isExactSiteMatch: true };
  }

  const invTokens = extractSiteTokens(invRaw);
  const delTokens = extractSiteTokens(delRaw);
  const shared = invTokens.some(t => delTokens.includes(t));
  if (shared) {
    return { compatible: true, isExactSiteMatch: true };
  }

  // Obie strony mają jawne, ale zupełnie różne nazwy budów (np. MAGAZYN vs SIM RYGLICE)
  return { compatible: false, isExactSiteMatch: false };
}

function getNormPerRawRatio(item: ReconciledItem): number {
  if (item.raw.quantity > 0 && item.normalized.quantity > 0) {
    return item.normalized.quantity / item.raw.quantity;
  }
  if (item.conversion?.multiplier && item.conversion.multiplier > 0) {
    return item.conversion.multiplier;
  }
  return 1;
}

function hasConflictingDimensionTokens(kAll: string[], cAll: string[]): boolean {
  const classes: RegExp[] = [
    /^\d+(?:\.\d+)?L$/,
    /^\d+(?:\.\d+)?MM$/,
    /^\d+(?:\.\d+)?CM$/,
    /^\d+(?:\.\d+)?KG$/,
    /^FI\d+(?:\.\d+)?$/,
    /^\d+(?:\.\d+)?X\d+(?:\.\d+)?$/,
    /^\d+\/\d+$/,
  ];
  for (const rx of classes) {
    const kDims = kAll.filter(t => rx.test(t));
    const cDims = cAll.filter(t => rx.test(t));
    if (kDims.length > 0 && cDims.length > 0) {
      const anyMatch = kDims.some(kd => cDims.includes(kd));
      if (!anyMatch) return true;
    }
  }
  return false;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

function matchTokenOrErpPrefix(a: string, b: string): number {
  if (a === b) return 1.0;
  // Prefiks dla skrótów ERP (np. HYDR <-> HYDROCHL, BIEL <-> BIALE, NIERDZ <-> NIERDZEWNA)
  if (
    a.length >= 4 &&
    b.length >= 4 &&
    /^[A-Z]+$/.test(a) &&
    /^[A-Z]+$/.test(b) &&
    (a.startsWith(b) || b.startsWith(a))
  ) {
    return 0.85;
  }
  // Drobne literówki OCR dla dłuższych tokenów literowych (np. LAWKOMEC <-> LAWKOWIEC)
  if (
    a.length >= 6 &&
    b.length >= 6 &&
    /^[A-Z]+$/.test(a) &&
    /^[A-Z]+$/.test(b) &&
    a[0] === b[0] &&
    levenshteinDistance(a, b) <= 2
  ) {
    return 0.75;
  }
  return 0;
}

export type ProductMatchSource =
  | 'EXACT'
  | 'VENDOR_ALIAS'
  | 'SUBSTRING'
  | 'TOKENS'
  | 'EMBEDDING_ONLY'
  | 'NONE';

export function scoreProductNameMatch(
  invoiceName: string,
  candidateName: string,
  vendorAliases: VendorCatalogItem[] = [],
  invoiceEmbedding?: number[] | null,
  candidateEmbedding?: number[] | null
): { matched: boolean; score: number; matchSource: ProductMatchSource } {
  const kCan = canonicalizeTextForMatch(invoiceName);
  const cCan = canonicalizeTextForMatch(candidateName);
  if (!kCan || !cCan) return { matched: false, score: 0, matchSource: 'NONE' };

  if (kCan === cCan) {
    return { matched: true, score: 1000, matchSource: 'EXACT' };
  }

  // Sprawdź wyuczone aliasy z VendorMemoryAgent (np. aaa <-> aaab) przed regułami tokenowymi
  if (vendorAliases.length > 0) {
    const normKey = (s: string) => s.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').substring(0, 80);
    const kKey = normKey(kCan);
    const cKey = normKey(cCan);
    for (const rule of vendorAliases) {
      const ruleKeys = new Set([
        rule.clean_lookup_key,
        ...(rule.alias_keys || []),
        ...(rule.aliases || []).map(a => normKey(canonicalizeTextForMatch(a))),
      ]);
      if (ruleKeys.has(kKey) && ruleKeys.has(cKey)) {
        return { matched: true, score: 950, matchSource: 'VENDOR_ALIAS' };
      }
    }
  }

  const kAll = tokenizeProductName(kCan);
  const cAll = tokenizeProductName(cCan);

  if (hasConflictingDimensionTokens(kAll, cAll)) {
    return { matched: false, score: 0, matchSource: 'NONE' };
  }

  const kMeaningful = kAll.filter(t => !UNIT_AND_PREP_NOISE.has(t));
  const cMeaningful = cAll.filter(t => !UNIT_AND_PREP_NOISE.has(t));

  const kDistinct = kAll.filter(t => !GENERIC_CATEGORY_NOISE.has(t));
  const cDistinct = cAll.filter(t => !GENERIC_CATEGORY_NOISE.has(t));
  // E9: Kody SKU hurtowni (np. 123456, SKU1234, ART9981) nie powinny dawać kary -120 przy dopasowaniu nazwy
  const isSkuLikeToken = (t: string) =>
    /^\d{5,}$/.test(t) || /^(?:SKU|ART|KOD|IND)[A-Z0-9]*\d{2,}$/.test(t);
  const kDistinctNonSku = kDistinct.filter(t => !isSkuLikeToken(t));
  const cDistinctNonSku = cDistinct.filter(t => !isSkuLikeToken(t));

  if (kCan.includes(cCan) || cCan.includes(kCan)) {
    const matchedDistinct = kDistinct.filter(kd => cDistinct.some(cd => matchTokenOrErpPrefix(kd, cd) > 0)).length;
    const unionCount = Math.max(1, kDistinct.length + cDistinct.length - matchedDistinct);
    const overlapRatio = matchedDistinct / unionCount;
    return { matched: true, score: Math.round(700 + overlapRatio * 200), matchSource: 'SUBSTRING' };
  }

  // Dopasowanie 1-do-1 tokenów wyróżniających (z obsługą skrótów ERP)
  const usedCIdx = new Set<number>();
  let distinctMatchCount = 0;
  let distinctWeightedSum = 0;

  for (const kd of kDistinct) {
    let bestW = 0;
    let bestIdx = -1;
    for (let j = 0; j < cDistinct.length; j++) {
      if (usedCIdx.has(j)) continue;
      const w = matchTokenOrErpPrefix(kd, cDistinct[j]);
      if (w > bestW) {
        bestW = w;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0 && bestW > 0) {
      usedCIdx.add(bestIdx);
      distinctMatchCount++;
      distinctWeightedSum += bestW;
    }
  }

  if (distinctMatchCount === 0) {
    const cos = cosineSimilarity(invoiceEmbedding, candidateEmbedding);
    if (cos >= 0.84) {
      return { matched: true, score: Math.round(520 + (cos - 0.84) * 1000), matchSource: 'EMBEDDING_ONLY' };
    }
    return { matched: false, score: 0, matchSource: 'NONE' };
  }

  const totalOverlap = kMeaningful.filter(km =>
    cMeaningful.some(cm => matchTokenOrErpPrefix(km, cm) > 0)
  ).length;

  const passesThreshold =
    distinctMatchCount >= 2 ||
    (distinctMatchCount >= 1 && totalOverlap >= 2) ||
    (kDistinct.length === 1 && cDistinct.length === 1 && distinctMatchCount === 1);

  if (!passesThreshold) {
    const cos = cosineSimilarity(invoiceEmbedding, candidateEmbedding);
    if (cos >= 0.84) {
      return { matched: true, score: Math.round(520 + (cos - 0.84) * 1000), matchSource: 'EMBEDDING_ONLY' };
    }
    return { matched: false, score: 0, matchSource: 'NONE' };
  }

  const unionDistinct = Math.max(1, kDistinct.length + cDistinct.length - distinctMatchCount);
  const jaccard = distinctWeightedSum / unionDistinct;
  let score = Math.round(400 + jaccard * 400 + distinctMatchCount * 40);

  const unmatchedK = kDistinctNonSku.filter(
    kd => !cDistinct.some(cd => matchTokenOrErpPrefix(kd, cd) > 0)
  ).length;
  const unmatchedC = cDistinctNonSku.filter(
    cd => !kDistinct.some(kd => matchTokenOrErpPrefix(kd, cd) > 0)
  ).length;
  if (unmatchedK > 0 && unmatchedC > 0) {
    score -= 120 * Math.min(unmatchedK, unmatchedC);
  }

  return { matched: true, score, matchSource: 'TOKENS' };
}

/**
 * Ocenia spójność rabatów (FV <= WZ) w kontekście CAŁEJ faktury.
 */
export function evaluateInvoiceDiscountContext(
  itemMatches: KSeFMatchResult['item_matches'],
  policy: BiuroMatchingPolicy = DEFAULT_BIURO_MATCHING_POLICY
): {
  context: NonNullable<KSeFMatchResult['invoice_discount_context']>;
  flaggedAnomalyCount: number;
} {
  const maxStandaloneDiscount = policy.ksef_reconciliation_rules?.max_standalone_discount_pct ?? 25.0;
  const maxDeviationPp = policy.ksef_reconciliation_rules?.discount_outlier_deviation_pp ?? 18.0;

  const discountSamples: number[] = [];
  for (const m of itemMatches) {
    if (
      m.matched_deliveries.length > 0 &&
      typeof m.variance_pct === 'number' &&
      m.variance_pct <= 0
    ) {
      discountSamples.push(Math.abs(m.variance_pct));
    }
  }

  let medianDiscountPct = 0;
  if (discountSamples.length > 0) {
    const sorted = [...discountSamples].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    medianDiscountPct =
      sorted.length % 2 === 1
        ? sorted[mid]
        : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
  }

  let flaggedAnomalyCount = 0;
  for (const m of itemMatches) {
    if (m.status !== 'AUTO_APPROVED') continue;
    if (typeof m.variance_pct !== 'number' || m.variance_pct >= 0) continue;

    const absDisc = Math.abs(m.variance_pct);
    const deviationFromMedian = Math.abs(absDisc - medianDiscountPct);

    const isOutlierWithContext =
      discountSamples.length >= 2 &&
      absDisc > maxStandaloneDiscount &&
      deviationFromMedian > maxDeviationPp;
    const isExtremeSingleLine = discountSamples.length < 2 && absDisc > Math.max(maxStandaloneDiscount, 35.0);

    if (isOutlierWithContext || isExtremeSingleLine) {
      m.status = 'HITL_PRICE_ALERT';
      m.discount_anomaly = true;
      m.alert_reason = `⚠️ Anomalia rabatowa (-${absDisc.toFixed(1)}% przy medianie faktury -${medianDiscountPct.toFixed(1)}%): podejrzenie pomylonego towaru lub przelicznika opakowania (1 op. vs 1 szt.). Wymagana weryfikacja.`;
      flaggedAnomalyCount++;
    }
  }

  return {
    context: {
      median_discount_pct: medianDiscountPct,
      sample_count: discountSamples.length,
      has_consistent_discount: discountSamples.length >= 2 && medianDiscountPct >= 2.0,
    },
    flaggedAnomalyCount,
  };
}

function computePriceTieScore(wzPrice: number, invoicePrice: number, maxVariancePct: number): number {
  if (wzPrice <= 0 || invoicePrice <= 0) return 0;
  const relDiff = Math.abs(wzPrice - invoicePrice) / Math.max(wzPrice, invoicePrice, 0.01);
  if (relDiff <= 0.02) return 100;
  if (relDiff <= maxVariancePct / 100) return 60;
  if (relDiff <= 0.10) return 20;
  return -80;
}

function normalizeUnit(u: string): string {
  const clean = (u || '').toLowerCase().replace(/\./g, '').trim();
  if (clean === 'szt' || clean === 'sztuk' || clean === 'sztuka' || clean === 'pcs') return 'szt';
  if (clean === 'op' || clean === 'opak' || clean === 'opakowanie' || clean === 'pacz') return 'opak';
  if (clean === 'm2' || clean === 'mkw') return 'm2';
  if (clean === 'mb' || clean === 'm') return 'mb';
  return clean;
}

function isNameMatching(invoiceName: string, candidateName: string): boolean {
  return scoreProductNameMatch(invoiceName, candidateName).matched;
}

function tokenizeVendorForMatch(val: string | null | undefined): string[] {
  const cleaned = (val || '')
    .toUpperCase()
    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => {
      const m: Record<string, string> = {
        'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
        'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
      };
      return m[ch] || ch;
    })
    .replace(/\b(SP\.?\s*Z\s*O\.?\s*O\.?|S\.?\s*A\.?|SP\.?\s*K\.?|SPOLKA|FIRMA|HURTOWNIA|SKLAD|BUDOWLANY|P\.?\s*H\.?\s*U\.?|F\.?\s*H\.?\s*U\.?)\b/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();

  return cleaned.split(/\s+/).filter(t => t.length >= 3);
}

const VENDOR_CANONICAL_ALIAS_GROUPS: string[][] = [
  ['BRICOMAN', 'BRICO DEPOT'],
  ['BRICOMARCHE', 'BRICO MARCHE'],
  ['CASTORAMA'],
  ['OGRODNIK'],
  ['CMB'],
  ['SIG'],
  ['LEROY MERLIN', 'LEROY'],
  ['OBI'],
  ['PSB MROWKA', 'MROWKA', 'PSB'],
];

function resolveVendorAliasGroup(val: string | null | undefined): string | null {
  const cleaned = tokenizeVendorForMatch(val).join(' ');
  if (!cleaned) return null;
  for (const group of VENDOR_CANONICAL_ALIAS_GROUPS) {
    if (group.some(alias => cleaned.includes(alias))) {
      return group[0];
    }
  }
  return null;
}

function isVendorHintMatching(vendorHint: string | null | undefined, invoiceVendorName: string | null | undefined): boolean {
  const hintGroup = resolveVendorAliasGroup(vendorHint);
  const invGroup = resolveVendorAliasGroup(invoiceVendorName);
  if (hintGroup && invGroup) {
    return hintGroup === invGroup;
  }
  if (hintGroup || invGroup) {
    // Jeśli jedna strona należy do znanej sieci (np. Bricoman), a druga nie pasuje do tej grupy — nie zgaduj po prefiksie "BRICO"
    const hintTokens = tokenizeVendorForMatch(vendorHint);
    const invTokens = tokenizeVendorForMatch(invoiceVendorName);
    const groupAliases = VENDOR_CANONICAL_ALIAS_GROUPS.find(g => g[0] === (hintGroup || invGroup)) || [];
    const otherTokens = hintGroup ? invTokens : hintTokens;
    return groupAliases.some(alias => otherTokens.join(' ').includes(alias));
  }

  const hintTokens = tokenizeVendorForMatch(vendorHint);
  const invTokens = tokenizeVendorForMatch(invoiceVendorName);
  if (hintTokens.length === 0 || invTokens.length === 0) return false;
  return hintTokens.some(ht => invTokens.includes(ht));
}

function isDriverItemApproxMatching(invoiceItemName: string, noteItemName: string): boolean {
  if (!invoiceItemName || !noteItemName) return false;
  if (isNameMatching(invoiceItemName, noteItemName)) return true;

  const normTokens = (s: string) =>
    canonicalizeTextForMatch(s)
      .split(/\s+/)
      .filter(t => t.length >= 3);

  const invTokens = normTokens(invoiceItemName);
  const noteTokens = normTokens(noteItemName);
  if (invTokens.length === 0 || noteTokens.length === 0) return false;

  return noteTokens.some(nt =>
    invTokens.some(it => {
      if (it === nt) return true;
      const minStem = Math.min(it.length, nt.length);
      if (minStem >= 4 && it.slice(0, 4) === nt.slice(0, 4)) return true;
      return false;
    })
  );
}

function calendarDateDiffDays(dateA: string | null | undefined, dateB: string | null | undefined): number {
  if (!dateA || !dateB) return 999;
  const mA = dateA.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  const mB = dateB.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!mA || !mB) return 999;
  const tA = Date.UTC(+mA[1], +mA[2] - 1, +mA[3]);
  const tB = Date.UTC(+mB[1], +mB[2] - 1, +mB[3]);
  return Math.abs(tA - tB) / (1000 * 60 * 60 * 24);
}

export interface KSeFReconcileOptions {
  /** Zezwala na parowanie faktury zbiorczej bez wpisanej budowy z WZ przypisanymi do różnych budów */
  allowCrossSiteWhenNoInvoiceSite?: boolean;
  /** Jawna lista ID dokumentów wydań/rezerwacji wskazanych przez Agenta-Orkiestratora (omija blokadę referenced_wz_numbers) */
  candidateDeliveryIdsOverride?: string[];
}

export class KSeFReconciler {
  /**
   * Uzgadnia wiersze faktury zbiorczej (PDF / KSeF) ze zbuforowanymi dostawami w `reconciled_deliveries` (N-do-1)
   */
  static reconcileInvoice(params: {
    ksefInvoice: KSeFInvoiceInput;
    deliveries: ReconciledDelivery[];
    driverNotes?: DriverNoteCandidate[];
    policy?: BiuroMatchingPolicy;
    vendorRuleMode?: VendorBillingMode;
    vendorAliases?: VendorCatalogItem[];
    hasVendorWzHistory?: boolean;
    reconcileOptions?: KSeFReconcileOptions;
  }): KSeFMatchResult {
    const {
      ksefInvoice,
      deliveries,
      driverNotes = [],
      policy = DEFAULT_BIURO_MATCHING_POLICY,
      vendorRuleMode,
      vendorAliases = [],
      hasVendorWzHistory,
      reconcileOptions,
    } = params;
    const maxVariance = policy.ksef_reconciliation_rules?.max_price_variance_pct ?? 0.0;
    const autoDiscounts = policy.ksef_reconciliation_rules?.auto_approve_discounts ?? true;
    const dateWindowDays = policy.ksef_reconciliation_rules?.date_window_tolerance_days ?? 45;
    const voiceDateWindowDays = policy.voice_rules?.driver_note_date_window_days ?? 2;

    const sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
    const sanitizedBuyerNip = (ksefInvoice.buyer_nip || '').replace(/\D/g, '');
    const expectedBuyerNip = (policy.ksef_reconciliation_rules?.expected_buyer_nip || '').replace(/\D/g, '');
    const effectiveHasWzHistory =
      hasVendorWzHistory !== undefined
        ? hasVendorWzHistory
        : sanitizedVendorNip
        ? deliveries.some(d => (d.parties?.vendor?.nip || '').replace(/\D/g, '') === sanitizedVendorNip)
        : false;
    const referencedWzNumbers = (ksefInvoice.referenced_wz_numbers || []).filter(Boolean);

    const alerts: NonNullable<KSeFMatchResult['alerts']> = [];
    let requiresHitlReview = false;
    let siteConflict: KSeFMatchResult['site_conflict'] = null;

    // D9: Walidacja NIP nabywcy
    if (expectedBuyerNip && sanitizedBuyerNip && sanitizedBuyerNip !== expectedBuyerNip) {
      requiresHitlReview = true;
      alerts.push({
        code: 'BUYER_NIP_MISMATCH',
        severity: 'HIGH',
        message: `NIP nabywcy na fakturze (${sanitizedBuyerNip}) jest niezgodny z oczekiwanym NIP (${expectedBuyerNip}).`,
      });
    }

    // Wyznacz miesiąc rozliczeniowy faktury i sprawdź czy w nowym miesiącu są już WZ tego dostawcy
    const prelimBillingMonth = resolveInvoiceBillingMonth({
      issueDate: ksefInvoice.invoice_date,
      deliveryDate: ksefInvoice.delivery_date,
      rawHint: ksefInvoice.target_site_hint,
    });
    const hasCurrentMonthWz = Boolean(
      sanitizedVendorNip &&
        prelimBillingMonth &&
        deliveries.some(d => {
          const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
          if (dNip !== sanitizedVendorNip) return false;
          const dDate = d.metadata?.document_date || d.metadata?.created_at;
          return getYearMonth(dDate) === prelimBillingMonth;
        })
    );

    // 1. Wybierz otwarte WZ tego dostawcy (A6: twarda walidacja NIP bez wildcarda przy pustym NIP)
    const overrideIdSet =
      reconcileOptions?.candidateDeliveryIdsOverride && reconcileOptions.candidateDeliveryIdsOverride.length > 0
        ? new Set(reconcileOptions.candidateDeliveryIdsOverride)
        : null;
    const allowCrossSite = Boolean(reconcileOptions?.allowCrossSiteWhenNoInvoiceSite);
    const outOfMonthDeliveries: ReconciledDelivery[] = [];
    const openVendorDeliveries = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        const isSameVendor = Boolean(sanitizedVendorNip && dNip && dNip === sanitizedVendorNip);
        const isFullyBilled =
          d.financial_summary?.billing_status === 'FULLY_BILLED' ||
          (Boolean(d.financial_summary?.ksef_matched_invoice_no) &&
            d.financial_summary.ksef_matched_invoice_no !== ksefInvoice.invoice_number &&
            d.financial_summary?.billing_status !== 'PARTIALLY_BILLED' &&
            d.financial_summary?.billing_status !== 'OPEN');
        const isNotMatchedYet = !isFullyBilled;
        if (!isSameVendor || !isNotMatchedYet) return false;

        if (overrideIdSet) {
          return overrideIdSet.has(d.reconciliation_id);
        }

        if (referencedWzNumbers.length > 0) return true;

        const siteCompat = allowCrossSite
          ? true
          : isDeliveryCompatibleWithInvoiceSite(
              d,
              ksefInvoice.target_site_hint,
              ksefInvoice.site_candidate_ids
            ).compatible;
        if (!siteCompat) return false;

        const dDate = d.metadata?.document_date || d.metadata?.created_at;
        const monthCheck = isDeliveryInInvoiceMonthAndDirection({
          deliveryDateIso: dDate,
          invoiceDateIso: ksefInvoice.invoice_date,
          invoiceDeliveryDateIso: ksefInvoice.delivery_date,
          billingMonth: prelimBillingMonth,
          hasCurrentMonthWz,
          maxDays: dateWindowDays,
        });
        if (!monthCheck.eligible) {
          if (monthCheck.reason === 'OUT_OF_MONTH_WZ') {
            outOfMonthDeliveries.push(d);
          }
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aExact = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
        const bExact = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        return (a.metadata?.created_at || '').localeCompare(b.metadata?.created_at || '');
      });

    // 2. Obsługa jawnych referencji WZ (np. Lista dokumentów WZ na fakturze CMB)
    const foundWzNumbers: string[] = [];
    const missingWzNumbers: string[] = [];

    let candidateDeliveries = openVendorDeliveries;
    if (referencedWzNumbers.length > 0 && !overrideIdSet) {
      const matchedSet = new Set<ReconciledDelivery>();
      for (const wzNo of referencedWzNumbers) {
        const found = openVendorDeliveries.find(d => doesDeliveryMatchWzNumber(d, wzNo));
        if (found) {
          foundWzNumbers.push(wzNo);
          matchedSet.add(found);

          // A5: Wykrywanie konfliktu budowy między wskazaną WZ a jednoznaczną budową na fakturze
          const invSiteIds = (ksefInvoice.site_candidate_ids || []).filter(Boolean);
          const delSiteId = found.parties?.target_site_id;
          const isUnambiguousInvSite =
            ksefInvoice.site_match_status === 'MATCHED' || invSiteIds.length === 1;
          if (isUnambiguousInvSite && invSiteIds.length > 0 && delSiteId && !invSiteIds.includes(delSiteId)) {
            requiresHitlReview = true;
            siteConflict = {
              invoice_site_id: invSiteIds[0],
              invoice_site_name: ksefInvoice.target_site_hint || invSiteIds[0],
              wz_number: wzNo,
              wz_site_id: delSiteId,
              wz_site_name: found.parties?.target_site || delSiteId,
            };
            alerts.push({
              code: 'WZ_SITE_CONFLICT_WITH_INVOICE',
              severity: 'HIGH',
              wz_number: wzNo,
              site_id: delSiteId,
              message: `Konflikt budowy: WZ ${wzNo} jest przypisana do "${found.parties?.target_site || delSiteId}", a faktura wskazuje "${ksefInvoice.target_site_hint || invSiteIds[0]}".`,
            });
          }
        } else {
          missingWzNumbers.push(wzNo);
          // A6: Sprawdź czy WZ istnieje pod INNYM NIP dostawcy
          const wrongVendorMatch = deliveries.find(d => {
            const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
            return doesDeliveryMatchWzNumber(d, wzNo) && (!sanitizedVendorNip || dNip !== sanitizedVendorNip);
          });
          if (wrongVendorMatch) {
            const wrongNip = (wrongVendorMatch.parties?.vendor?.nip || '').replace(/\D/g, '');
            requiresHitlReview = true;
            alerts.push({
              code: 'REFERENCED_WZ_WRONG_VENDOR',
              severity: 'HIGH',
              wz_number: wzNo,
              message: `Wskazana WZ ${wzNo} należy do innego dostawcy (NIP ${wrongNip || 'brak'} zamiast ${sanitizedVendorNip || 'brak'}).`,
            });
          } else {
            // A7: Sprawdź czy WZ tego samego dostawcy została już w pełni rozliczona na innej fakturze
            const alreadyBilledMatch = deliveries.find(d => {
              const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
              return (
                Boolean(sanitizedVendorNip && dNip === sanitizedVendorNip) &&
                doesDeliveryMatchWzNumber(d, wzNo)
              );
            });
            if (alreadyBilledMatch) {
              const prevInv =
                alreadyBilledMatch.financial_summary?.ksef_matched_invoice_no ||
                alreadyBilledMatch.financial_summary?.ksef_matched_invoice_nos?.[0] ||
                'poprzedniej fakturze';
              requiresHitlReview = true;
              alerts.push({
                code: 'DOUBLE_BILLING_ATTEMPT',
                severity: 'HIGH',
                wz_number: wzNo,
                message: `WZ ${wzNo} została już w pełni rozliczona na fakturze ${prevInv}.`,
              });
            }
          }
        }
      }
      candidateDeliveries = Array.from(matchedSet);
    } else if (ksefInvoice.site_match_status === 'AMBIGUOUS') {
      // A12: Zakaz automatycznego sumowania WZ z kandydatów przy niejednoznacznej budowie
      candidateDeliveries = [];
      requiresHitlReview = true;
      alerts.push({
        code: 'AUTO_MATCH_BLOCKED_AMBIGUOUS',
        severity: 'HIGH',
        message: `Niejednoznaczna budowa na fakturze ("${ksefInvoice.target_site_hint || ''}"). Wymagany wybór człowieka przed połączeniem z WZ.`,
      });
    }

    // Spłaszcz pozycje z wybranych dostaw (wspólna pula ilościowa RAW + NORMALIZED na jedną pozycję WZ)
    const candidatePool: Array<{
      deliveryId: string;
      wzNumber: string;
      documentDate: string;
      isExactSiteMatch: boolean;
      item: ReconciledItem;
      remainingRawQty: number;
      remainingNormQty: number;
      normPerRaw: number;
    }> = [];

    for (const d of candidateDeliveries) {
      const wzNumber = extractWzLabel(d);
      const isExactSiteMatch = isDeliveryCompatibleWithInvoiceSite(
        d,
        ksefInvoice.target_site_hint,
        ksefInvoice.site_candidate_ids
      ).isExactSiteMatch;
      const documentDate = d.metadata?.document_date || d.metadata?.created_at || '';
      for (const item of d.items || []) {
        candidatePool.push({
          deliveryId: d.reconciliation_id,
          wzNumber,
          documentDate,
          isExactSiteMatch,
          item,
          remainingRawQty: item.raw.quantity,
          remainingNormQty: item.normalized.quantity,
          normPerRaw: getNormPerRawRatio(item),
        });
      }
    }

    const matchedResults: KSeFMatchResult['item_matches'] = [];
    let matchedTotalNet = 0;
    let hasPriceAlert = false;
    let hasPartial = false;
    let matchedItemsCount = 0;
    let unmatchedItemsCount = 0;

    // E7: Wydzielenie rabatów i upustów na fakturze, aby nie powodowały fałszywego PARTIAL_MATCH
    let invoiceDiscountsNet = 0;
    const regularInvoiceItems: KSeFInvoiceInputItem[] = [];
    for (const item of ksefInvoice.items) {
      const isDiscountLine =
        item.quantity < 0 ||
        item.total_net < 0 ||
        /\b(RABAT|UPUST|BONIFIKATA|SKONTO)\b/i.test(item.name || '');
      if (isDiscountLine && (item.total_net <= 0 || item.quantity < 0)) {
        invoiceDiscountsNet = DeterministicMathEngine.roundCurrency(invoiceDiscountsNet + item.total_net);
      } else {
        regularInvoiceItems.push(item);
      }
    }

    // 3. Przetwarzaj każdy wiersz faktury i agreguj N-do-1 z otwartych WZ
    for (const kItem of regularInvoiceItems) {
      const matchedDeliveries: KSeFMatchedDeliveryRef[] = [];
      let accumulatedQty = 0;
      let weightedPriceSum = 0;
      let primaryTrack: 'RAW' | 'NORMALIZED' | 'UNMATCHED' = 'UNMATCHED';
      let worstVariancePct = 0;
      let priceAlertReason: string | undefined;

      // Zbierz wszystkich pasujących kandydatów i posortuj wg trafności nazwy, ceny i budowy zamiast ślepego FIFO
      const rankedCandidates: Array<{
        cand: (typeof candidatePool)[number];
        track: 'RAW' | 'NORMALIZED';
        nameScore: number;
        matchSource: ProductMatchSource;
        priceTieScore: number;
        wzPrice: number;
      }> = [];

      for (const cand of candidatePool) {
        const rawEval =
          cand.remainingRawQty > 0.001
            ? scoreProductNameMatch(
                kItem.name,
                cand.item.raw.name,
                vendorAliases,
                kItem.name_embedding,
                cand.item.raw.name_embedding
              )
            : { matched: false, score: 0, matchSource: 'NONE' as ProductMatchSource };
        const normEval =
          cand.remainingNormQty > 0.001
            ? scoreProductNameMatch(
                kItem.name,
                cand.item.normalized.standard_name,
                vendorAliases,
                kItem.name_embedding,
                cand.item.normalized.name_embedding || cand.item.raw.name_embedding
              )
            : { matched: false, score: 0, matchSource: 'NONE' as ProductMatchSource };

        if (!rawEval.matched && !normEval.matched) continue;

        const invUnit = normalizeUnit(kItem.unit);
        const rawUnit = normalizeUnit(cand.item.raw.unit);
        const normUnit = normalizeUnit(cand.item.normalized.unit);
        const rawUnitCompat = !invUnit || !rawUnit || rawUnit === invUnit;
        const normUnitCompat = !invUnit || !normUnit || normUnit === invUnit;

        let track: 'RAW' | 'NORMALIZED' | null = null;
        if (rawEval.matched && rawUnitCompat) {
          track = 'RAW';
        } else if ((rawEval.matched || normEval.matched) && normUnitCompat && cand.remainingNormQty > 0.001) {
          track = 'NORMALIZED';
        } else {
          continue;
        }

        const nameScore = track === 'RAW'
          ? rawEval.score
          : Math.max(normEval.matched ? normEval.score : 0, rawEval.matched ? rawEval.score : 0);
        const matchSource: ProductMatchSource =
          track === 'RAW'
            ? rawEval.matchSource
            : normEval.matched && normEval.score >= rawEval.score
            ? normEval.matchSource
            : rawEval.matchSource;
        const wzPrice = track === 'RAW' ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;
        const priceTieScore = computePriceTieScore(wzPrice, kItem.unit_price_net, maxVariance);

        rankedCandidates.push({ cand, track, nameScore, matchSource, priceTieScore, wzPrice });
      }

      rankedCandidates.sort((a, b) => {
        if (Math.abs(a.nameScore - b.nameScore) >= 50) {
          return b.nameScore - a.nameScore;
        }
        if (a.priceTieScore !== b.priceTieScore) {
          return b.priceTieScore - a.priceTieScore;
        }
        if (a.nameScore !== b.nameScore) {
          return b.nameScore - a.nameScore;
        }
        if (a.cand.isExactSiteMatch !== b.cand.isExactSiteMatch) {
          return (b.cand.isExactSiteMatch ? 1 : 0) - (a.cand.isExactSiteMatch ? 1 : 0);
        }
        return a.cand.documentDate.localeCompare(b.cand.documentDate);
      });

      let primaryMatchSource: ProductMatchSource = 'NONE';
      let hasEmbeddingOnlyMatch = false;

      for (const ranked of rankedCandidates) {
        if (accumulatedQty >= kItem.quantity - 0.001) break;

        const { cand, track, wzPrice, matchSource } = ranked;
        const availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
        if (availQty <= 0.001) continue;
        if (primaryMatchSource === 'NONE') primaryMatchSource = matchSource;
        if (matchSource === 'EMBEDDING_ONLY') hasEmbeddingOnlyMatch = true;

        const needed = DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty);
        const takeQty = Math.min(availQty, needed);

        if (track === 'RAW') {
          cand.remainingRawQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingRawQty - takeQty));
          if (cand.remainingRawQty <= 0.001) {
            cand.remainingRawQty = 0;
            cand.remainingNormQty = 0;
          } else {
            const normUsed = DeterministicMathEngine.roundUnits(takeQty * cand.normPerRaw);
            cand.remainingNormQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingNormQty - normUsed));
          }
        } else {
          cand.remainingNormQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingNormQty - takeQty));
          if (cand.remainingNormQty <= 0.001) {
            cand.remainingNormQty = 0;
            cand.remainingRawQty = 0;
          } else {
            const rawUsed = cand.normPerRaw > 0
              ? DeterministicMathEngine.roundUnits(takeQty / cand.normPerRaw)
              : takeQty;
            cand.remainingRawQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingRawQty - rawUsed));
          }
        }

        accumulatedQty = DeterministicMathEngine.roundUnits(accumulatedQty + takeQty);
        weightedPriceSum += wzPrice * takeQty;
        if (primaryTrack === 'UNMATCHED') primaryTrack = track;

        const varianceResult = DeterministicMathEngine.calculatePriceVariance({
          priceWz: wzPrice,
          priceKsef: kItem.unit_price_net,
        });

        if (varianceResult.variancePct > worstVariancePct) {
          worstVariancePct = varianceResult.variancePct;
        }
        const effectiveVarianceForLimit = autoDiscounts
          ? varianceResult.variancePct
          : Math.abs(varianceResult.variancePct);
        const isStrictPriceIncrease =
          maxVariance <= 0 && varianceResult.varianceAmount >= 0.01;
        if (isStrictPriceIncrease || effectiveVarianceForLimit > maxVariance) {
          priceAlertReason = `🚨 Cena na FV wyższa niż na WZ ${cand.wzNumber} (+${varianceResult.varianceAmount.toFixed(2)} zł / +${varianceResult.variancePct}% > limit ${maxVariance}%). Wymagany Re-OCR lub decyzja Biura.`;
        }

        // E6: Walidacja stawki VAT WZ <-> FV
        if (
          typeof kItem.vat_rate === 'number' &&
          typeof cand.item.raw.vat_rate === 'number' &&
          kItem.vat_rate !== cand.item.raw.vat_rate
        ) {
          requiresHitlReview = true;
          alerts.push({
            code: 'VAT_RATE_MISMATCH',
            severity: 'MEDIUM',
            wz_number: cand.wzNumber,
            message: `Niezgodna stawka VAT dla "${kItem.name}": FV ${kItem.vat_rate}% vs WZ ${cand.item.raw.vat_rate}%.`,
          });
        }

        matchedDeliveries.push({
          reconciliation_id: cand.deliveryId,
          wz_number: cand.wzNumber,
          lp: cand.item.lp,
          quantity: takeQty,
          unit_price_net: wzPrice,
          match_track: track,
        });
      }

      const missingQty = Math.max(0, DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty));

      if (matchedDeliveries.length === 0) {
        unmatchedItemsCount++;
        matchedResults.push({
          ksef_item_name: kItem.name,
          ksef_quantity: kItem.quantity,
          ksef_unit: kItem.unit,
          ksef_price_net: kItem.unit_price_net,
          ksef_total_net: kItem.total_net,
          matched_quantity_total: 0,
          missing_quantity: kItem.quantity,
          matched_deliveries: [],
          match_track: 'UNMATCHED',
          wz_price_net: null,
          variance_pct: null,
          variance_amount: null,
          status: 'UNMATCHED',
          alert_reason: 'Brak pasujących pozycji w zbuforowanych dokumentach WZ tego dostawcy.',
        });
        continue;
      }

      matchedItemsCount++;
      const avgWzPrice = DeterministicMathEngine.roundCurrency(weightedPriceSum / accumulatedQty);
      const overallVariance = DeterministicMathEngine.calculatePriceVariance({
        priceWz: avgWzPrice,
        priceKsef: kItem.unit_price_net,
      });

      const matchedNetForItem = DeterministicMathEngine.roundCurrency(accumulatedQty * kItem.unit_price_net);
      matchedTotalNet = DeterministicMathEngine.roundCurrency(matchedTotalNet + matchedNetForItem);

      let status: 'AUTO_APPROVED' | 'PARTIAL_MATCH' | 'HITL_PRICE_ALERT' = 'AUTO_APPROVED';
      let alertReason: string | undefined;

      const effectiveOverallVariance = autoDiscounts
        ? overallVariance.variancePct
        : Math.abs(overallVariance.variancePct);
      const isStrictOverallIncrease =
        maxVariance <= 0 && overallVariance.varianceAmount >= 0.01;
      if (priceAlertReason || isStrictOverallIncrease || effectiveOverallVariance > maxVariance) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        alertReason =
          priceAlertReason ||
          `🚨 Cena na FV wyższa niż na WZ (+${overallVariance.varianceAmount.toFixed(2)} zł / +${overallVariance.variancePct}% > limit ${maxVariance}%).`;
      } else if (hasEmbeddingOnlyMatch) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        requiresHitlReview = true;
        alertReason = `⚠️ Dopasowanie wyłącznie po wektorze (brak wspólnych słów ani wyuczonego aliasu) — zablokowano ciche AUTO_APPROVED, wymaga potwierdzenia Arbitra AI lub Biura.`;
      } else if (missingQty > 0.01) {
        status = 'PARTIAL_MATCH';
        hasPartial = true;
        alertReason = `⚠️ Częściowe pokrycie: zliczono ${accumulatedQty} z ${kItem.quantity} ${kItem.unit} (brakuje ${missingQty} ${kItem.unit} z brakujących WZ).`;
      } else if (overallVariance.isPriceDecrease && autoDiscounts) {
        status = 'AUTO_APPROVED';
        alertReason = `✅ Pokryto 100% ilości (${matchedDeliveries.length} WZ). Cena niższa niż na WZ (rabat -${Math.abs(overallVariance.variancePct)}%).`;
      } else {
        status = 'AUTO_APPROVED';
        alertReason = overallVariance.isIdentical
          ? `✅ 100% zgodności ilościowej (${matchedDeliveries.length} WZ) i cenowej.`
          : `✅ Pokryto 100% ilości (${matchedDeliveries.length} WZ). Odchyłka ceny w tolerancji (${overallVariance.variancePct > 0 ? '+' : ''}${overallVariance.variancePct}%).`;
      }

      matchedResults.push({
        ksef_item_name: kItem.name,
        ksef_quantity: kItem.quantity,
        ksef_unit: kItem.unit,
        ksef_price_net: kItem.unit_price_net,
        ksef_total_net: kItem.total_net,
        matched_reconciled_id: matchedDeliveries[0].reconciliation_id,
        matched_lp: matchedDeliveries[0].lp,
        matched_quantity_total: accumulatedQty,
        missing_quantity: missingQty,
        matched_deliveries: matchedDeliveries,
        match_track: primaryTrack,
        match_source: primaryMatchSource,
        wz_price_net: avgWzPrice,
        variance_pct: overallVariance.variancePct,
        variance_amount: overallVariance.varianceAmount,
        status,
        alert_reason: alertReason,
      });
    }

    const discountEval = evaluateInvoiceDiscountContext(matchedResults, policy);
    if (discountEval.flaggedAnomalyCount > 0) {
      hasPriceAlert = true;
      requiresHitlReview = true;
    }

    let overallStatus: KSeFMatchResult['overall_status'] = 'FULLY_MATCHED';
    let billingBucket: NonNullable<KSeFMatchResult['billing_bucket']> = 'WITH_WZ';
    let matchedDriverNote: KSeFMatchResult['matched_driver_note'];
    let targetSite: string | null = null;
    let targetSiteId: string | null = null;

    // Dziedzicz budowę / magazyn z dopasowanych dokumentów WZ
    if (matchedItemsCount > 0) {
      const usedDeliveryIds = new Set<string>();
      for (const m of matchedResults) {
        for (const ref of m.matched_deliveries || []) {
          usedDeliveryIds.add(ref.reconciliation_id);
        }
      }
      const matchedDels = candidateDeliveries.filter(d => usedDeliveryIds.has(d.reconciliation_id));
      const uniqueSites = Array.from(
        new Set(
          matchedDels
            .map(d => d.parties?.target_site?.trim())
            .filter((s): s is string => Boolean(s && s !== 'Nie przypisano'))
        )
      );
      const uniqueSiteIds = Array.from(
        new Set(
          matchedDels
            .map(d => d.parties?.target_site_id)
            .filter((id): id is string => Boolean(id))
        )
      );
      if (uniqueSites.length > 0) {
        targetSite = uniqueSites.join(', ');
      }
      if (uniqueSiteIds.length === 1) {
        targetSiteId = uniqueSiteIds[0];
      }
    }

    if (matchedItemsCount === 0 && unmatchedItemsCount > 0) {
      // Brak WZ w bazie — ZAWSZE sprawdź czy kierowca zostawił meldunek „zakup bezpośredni / faktura na KSeF”
      // (również gdy vendorRuleMode === 'DIRECT_NO_WZ' / tryb Dokument bezpośredni)
      const noteDiag = this.findMatchingDriverNoteDetailed(ksefInvoice, driverNotes, voiceDateWindowDays);
      if (noteDiag.alerts.length > 0) {
        alerts.push(...noteDiag.alerts);
        if (noteDiag.requiresHitl) requiresHitlReview = true;
      }
      const matchedNote = noteDiag.note;
      if (matchedNote) {
        overallStatus = 'DIRECT_INVOICE_VOICE_CONFIRMED';
        billingBucket = 'DIRECT_NO_WZ';
        matchedDriverNote = {
          note_id: matchedNote.id,
          driver_name: matchedNote.driver_name || 'Kierowca',
          raw_text: matchedNote.raw_text,
          site_hint: matchedNote.site_hint || null,
          vendor_hint: matchedNote.vendor_hint || null,
        };
        targetSite = matchedNote.site_hint || targetSite;
        targetSiteId = matchedNote.site_id || targetSiteId;
      } else if (vendorRuleMode === 'DIRECT_NO_WZ') {
        overallStatus = 'DIRECT_INVOICE_APPROVED';
        billingBucket = 'DIRECT_NO_WZ';
      } else {
        overallStatus = 'MISSING_WZ_ITEMS';
        if (
          vendorRuleMode === 'REQUIRE_WZ_REF' ||
          vendorRuleMode === 'AGGREGATE_WZ_NO_REF' ||
          effectiveHasWzHistory === true
        ) {
          billingBucket = 'WITH_WZ';
        } else {
          billingBucket = 'NEEDS_CLASSIFICATION';
        }
      }
    } else if (hasPriceAlert) {
      overallStatus = 'PRICE_DISCREPANCY';
      billingBucket = 'WITH_WZ';
    } else if (hasPartial || unmatchedItemsCount > 0 || missingWzNumbers.length > 0) {
      // Jeśli faktura NIE wymienia żadnych numerów WZ, a dopasowanie do otwartych WZ tego dostawcy jest niepełne
      // (np. przypadkowa zbieżność 1 drobnej pozycji typu „taśma” z otwartą WZ u dostawcy mieszanego),
      // sprawdź czy kierowca nie zgłosił zakupu bezpośredniego DIRECT_KSEF dla tej faktury.
      let overriddenByDirectNote = false;
      if (referencedWzNumbers.length === 0 && missingWzNumbers.length === 0) {
        const noteDiag = this.findMatchingDriverNoteDetailed(ksefInvoice, driverNotes, voiceDateWindowDays);
        const candNote = noteDiag.note;
        if (candNote && (candNote.items?.length || 0) > 0) {
          const noteHits = (candNote.items || []).filter(ni =>
            ksefInvoice.items.some(ii => isDriverItemApproxMatching(ii.name, ni.name))
          ).length;
          const noteCoverage = noteHits / Math.max(1, candNote.items?.length || 1);
          const wzCoverage = matchedItemsCount / Math.max(1, ksefInvoice.items.length);
          if (noteHits >= 1 && noteCoverage >= 0.5 && noteCoverage > wzCoverage) {
            overriddenByDirectNote = true;
            overallStatus = 'DIRECT_INVOICE_VOICE_CONFIRMED';
            billingBucket = 'DIRECT_NO_WZ';
            matchedDriverNote = {
              note_id: candNote.id,
              driver_name: candNote.driver_name || 'Kierowca',
              raw_text: candNote.raw_text,
              site_hint: candNote.site_hint || null,
              vendor_hint: candNote.vendor_hint || null,
            };
            targetSite = candNote.site_hint || targetSite;
            targetSiteId = candNote.site_id || targetSiteId;
            matchedTotalNet = 0;
            foundWzNumbers.length = 0;
            for (let idx = 0; idx < matchedResults.length; idx++) {
              const prevIt = matchedResults[idx];
              matchedResults[idx] = {
                ...prevIt,
                matched_reconciled_id: undefined,
                matched_lp: undefined,
                matched_quantity_total: 0,
                missing_quantity: prevIt.ksef_quantity,
                matched_deliveries: [],
                match_track: 'UNMATCHED',
                wz_price_net: null,
                variance_pct: null,
                variance_amount: null,
                status: 'UNMATCHED',
              };
            }
          }
        }
      }

      if (!overriddenByDirectNote) {
        overallStatus = 'PARTIAL_MATCH';
        billingBucket = 'WITH_WZ';
      }
    }

    if (siteConflict && overallStatus === 'FULLY_MATCHED') {
      overallStatus = 'PARTIAL_MATCH';
    }

    if (
      outOfMonthDeliveries.length > 0 &&
      (overallStatus === 'MISSING_WZ_ITEMS' || overallStatus === 'PARTIAL_MATCH')
    ) {
      requiresHitlReview = true;
      alerts.push({
        code: 'OUT_OF_MONTH_WZ',
        severity: 'MEDIUM',
        message: `Znaleziono ${outOfMonthDeliveries.length} otwartych WZ tego dostawcy z innego miesiąca (${outOfMonthDeliveries.map(d => extractWzLabel(d)).join(', ')}). Wymagana decyzja człowieka przed dopięciem.`,
      });
    }

    const finalBillingMonth = resolveInvoiceBillingMonth({
      issueDate: ksefInvoice.invoice_date,
      deliveryDate: ksefInvoice.delivery_date,
      rawHint: ksefInvoice.target_site_hint,
      hasCurrentMonthWz,
      hasPreviousMonthWz: outOfMonthDeliveries.some(d => {
        const dt = d.metadata?.document_date || d.metadata?.created_at;
        return getYearMonth(dt) === getPreviousYearMonth(prelimBillingMonth);
      }),
    });

    return {
      invoice_number: ksefInvoice.invoice_number,
      invoice_date: ksefInvoice.invoice_date,
      delivery_date: ksefInvoice.delivery_date || null,
      billing_month: finalBillingMonth,
      vendor_nip: ksefInvoice.vendor_nip,
      vendor_name: ksefInvoice.vendor_name,
      buyer_nip: ksefInvoice.buyer_nip || null,
      ksef_id: ksefInvoice.ksef_id || null,
      referenced_wz_numbers: referencedWzNumbers,
      found_wz_numbers: foundWzNumbers,
      missing_wz_numbers: missingWzNumbers,
      item_matches: matchedResults,
      invoice_discount_context: discountEval.context,
      total_net_ksef: ksefInvoice.total_net,
      total_net_wz_matched: matchedTotalNet,
      ...(invoiceDiscountsNet !== 0 ? { invoice_discounts_net: invoiceDiscountsNet } : {}),
      overall_status: overallStatus,
      billing_bucket: billingBucket,
      has_vendor_wz_history: effectiveHasWzHistory,
      reconciliation_mode: 'TIER1_PRIMARY',
      matched_driver_note: matchedDriverNote,
      target_site: targetSite,
      target_site_id: targetSiteId,
      target_site_hint: ksefInvoice.target_site_hint || null,
      ...(ksefInvoice.site_match_status ? { site_match_status: ksefInvoice.site_match_status } : {}),
      ...(siteConflict ? { site_conflict: siteConflict } : {}),
      ...(requiresHitlReview ? { requires_hitl_review: true } : {}),
      ...(alerts.length > 0 ? { alerts } : {}),
    };
  }

  /**
   * Architektura dwustopniowa:
   * - Najpierw uruchamia Tryb 1 (`reconcileInvoice`).
   * - Jeśli Tryb 1 wykazał PARTIAL_MATCH lub MISSING_WZ_ITEMS, uruchamia Tryb 2 (N-do-M saldo per pozycja + wymiar/aliasy).
   */
  static reconcileWithTier2Fallback(params: {
    ksefInvoice: KSeFInvoiceInput;
    deliveries: ReconciledDelivery[];
    driverNotes?: DriverNoteCandidate[];
    policy?: BiuroMatchingPolicy;
    vendorRuleMode?: VendorBillingMode;
    vendorAliases?: VendorCatalogItem[];
    hasVendorWzHistory?: boolean;
    reconcileOptions?: KSeFReconcileOptions;
  }): KSeFMatchResult {
    const tier1 = this.reconcileInvoice(params);

    if (
      tier1.overall_status !== 'PARTIAL_MATCH' &&
      tier1.overall_status !== 'MISSING_WZ_ITEMS'
    ) {
      return tier1;
    }

    const { ksefInvoice, deliveries, policy = DEFAULT_BIURO_MATCHING_POLICY, vendorAliases = [], reconcileOptions } = params;
    const overrideIdSet =
      reconcileOptions?.candidateDeliveryIdsOverride && reconcileOptions.candidateDeliveryIdsOverride.length > 0
        ? new Set(reconcileOptions.candidateDeliveryIdsOverride)
        : null;
    const allowCrossSite = Boolean(reconcileOptions?.allowCrossSiteWhenNoInvoiceSite);
    const referencedWzNumbers = (ksefInvoice.referenced_wz_numbers || []).filter(Boolean);

    // A12: Gdy budowa na fakturze jest niejednoznaczna i brak listy WZ, nie uruchamiaj automatycznego Trybu 2
    if (ksefInvoice.site_match_status === 'AMBIGUOUS' && referencedWzNumbers.length === 0) {
      return tier1;
    }

    const maxVariance = policy.ksef_reconciliation_rules?.max_price_variance_pct ?? 0.0;
    const autoDiscounts = policy.ksef_reconciliation_rules?.auto_approve_discounts ?? true;
    const dateWindowDays = policy.ksef_reconciliation_rules?.date_window_tolerance_days ?? 45;
    const sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
    const siteHintUpper = (ksefInvoice.target_site_hint || '').toUpperCase().trim();
    const billingMonth = tier1.billing_month || resolveInvoiceBillingMonth({
      issueDate: ksefInvoice.invoice_date,
      deliveryDate: ksefInvoice.delivery_date,
      rawHint: ksefInvoice.target_site_hint,
    });
    const hasCurrentMonthWz = Boolean(
      sanitizedVendorNip &&
        billingMonth &&
        deliveries.some(d => {
          const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
          if (dNip !== sanitizedVendorNip) return false;
          const dDate = d.metadata?.document_date || d.metadata?.created_at;
          return getYearMonth(dDate) === billingMonth;
        })
    );

    // 1. Pobierz wszystkie WZ dostawcy w oknie (twarda walidacja NIP + izolacja budów + filtr referencedWzNumbers!)
    const vendorDeliveries = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        const isSameVendor = Boolean(sanitizedVendorNip && dNip && dNip === sanitizedVendorNip);
        if (!isSameVendor) return false;

        if (overrideIdSet) {
          return overrideIdSet.has(d.reconciliation_id);
        }

        // KRYTYCZNY BUG FIX: Gdy faktura posiada referenced_wz_numbers, Tryb 2 NIE MOŻE dobierać obcych WZ spoza tej listy!
        if (referencedWzNumbers.length > 0) {
          return referencedWzNumbers.some(wzNo => doesDeliveryMatchWzNumber(d, wzNo));
        }

        const dDate = d.metadata?.document_date || d.metadata?.created_at;
        const monthCheck = isDeliveryInInvoiceMonthAndDirection({
          deliveryDateIso: dDate,
          invoiceDateIso: ksefInvoice.invoice_date,
          invoiceDeliveryDateIso: ksefInvoice.delivery_date,
          billingMonth,
          hasCurrentMonthWz,
          maxDays: dateWindowDays,
        });
        if (!monthCheck.eligible) return false;

        const siteCompat = allowCrossSite
          ? true
          : isDeliveryCompatibleWithInvoiceSite(
              d,
              ksefInvoice.target_site_hint,
              ksefInvoice.site_candidate_ids
            ).compatible;
        return siteCompat;
      })
      .sort((a, b) => {
        // Priorytet 1: zgodność budowy jeśli faktura ma target_site_hint
        if (siteHintUpper) {
          const aMatch = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
          const bMatch = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
        }
        const aDate = a.metadata?.document_date || a.metadata?.created_at || '';
        const bDate = b.metadata?.document_date || b.metadata?.created_at || '';
        return aDate.localeCompare(bDate);
      });

    // 1b. WZ tego samego dostawcy z INNYCH budów (wyłącznie do diagnostyki pomyłek przypisania budowy)
    const otherSiteDeliveries = deliveries.filter(d => {
      const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
      const isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
      const dDate = d.metadata?.document_date || d.metadata?.created_at;
      const inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
      const siteCompat = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).compatible;
      return isSameVendor && inWindow && !siteCompat;
    });

    // 1c. WZ tego samego dostawcy spoza okna czasowego (do diagnostyki późnego fakturowania)
    const outOfWindowDeliveries = deliveries.filter(d => {
      const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
      const isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
      const dDate = d.metadata?.document_date || d.metadata?.created_at;
      const inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
      return isSameVendor && !inWindow;
    });

    // 2. Zbuduj pulę pozostałych wolnych ilości per pozycja (odejmując alokacje INNYCH faktur we wspólnej puli RAW/NORMALIZED)
    interface PoolEntry {
      delivery: ReconciledDelivery;
      wzNumber: string;
      documentDate: string;
      isExactSiteMatch: boolean;
      item: ReconciledItem;
      remainingRawQty: number;
      remainingNormQty: number;
      normPerRaw: number;
      totalWzRawQty: number;
      otherInvoicedRawQty: number;
    }

    const pool: PoolEntry[] = [];
    for (const d of vendorDeliveries) {
      const wzNumber = extractWzLabel(d);
      const isExactSiteMatch = isDeliveryCompatibleWithInvoiceSite(
        d,
        ksefInvoice.target_site_hint,
        ksefInvoice.site_candidate_ids
      ).isExactSiteMatch;
      const documentDate = d.metadata?.document_date || d.metadata?.created_at || '';
      for (const item of d.items || []) {
        const otherAllocs = (item.invoice_allocations || []).filter(
          a => a.invoice_number !== ksefInvoice.invoice_number
        );
        const usedRawOther = otherAllocs
          .filter(a => a.match_track === 'RAW')
          .reduce((s, a) => s + a.quantity, 0);
        const usedNormOther = otherAllocs
          .filter(a => a.match_track === 'NORMALIZED')
          .reduce((s, a) => s + a.quantity, 0);

        const normPerRaw = getNormPerRawRatio(item);
        const totalUsedAsRaw = DeterministicMathEngine.roundUnits(
          usedRawOther + (normPerRaw > 0 ? usedNormOther / normPerRaw : usedNormOther)
        );
        const totalUsedAsNorm = DeterministicMathEngine.roundUnits(
          usedNormOther + usedRawOther * normPerRaw
        );

        // Jeśli WZ było wcześniej oznaczone legacy ksef_matched_invoice_no dla INNEJ faktury i nie ma jeszcze invoice_allocations,
        // traktujemy je jako w pełni zużyte tylko jeśli nie ma jawnych alokacji (backward compatibility)
        const legacyLockedByOther =
          Boolean(d.financial_summary?.ksef_matched_invoice_no) &&
          d.financial_summary?.ksef_matched_invoice_no !== ksefInvoice.invoice_number &&
          (!item.invoice_allocations || item.invoice_allocations.length === 0) &&
          d.financial_summary?.billing_status !== 'PARTIALLY_BILLED' &&
          d.financial_summary?.billing_status !== 'OPEN';

        let remRaw = legacyLockedByOther
          ? 0
          : Math.max(0, DeterministicMathEngine.roundUnits(item.raw.quantity - totalUsedAsRaw));
        let remNorm = legacyLockedByOther
          ? 0
          : Math.max(0, DeterministicMathEngine.roundUnits(item.normalized.quantity - totalUsedAsNorm));

        if (remRaw <= 0.001 || remNorm <= 0.001) {
          remRaw = 0;
          remNorm = 0;
        }

        pool.push({
          delivery: d,
          wzNumber,
          documentDate,
          isExactSiteMatch,
          item,
          remainingRawQty: remRaw,
          remainingNormQty: remNorm,
          normPerRaw,
          totalWzRawQty: item.raw.quantity,
          otherInvoicedRawQty: Math.min(item.raw.quantity, totalUsedAsRaw),
        });
      }
    }

    const matchedResults: KSeFMatchResult['item_matches'] = [];
    let matchedTotalNet = 0;
    let hasPriceAlert = false;
    let hasPartial = false;
    let hasUnitMismatch = false;
    let matchedItemsCount = 0;
    let unmatchedItemsCount = 0;
    const balanceRows: NonNullable<KSeFMatchResult['vendor_balance_snapshot']> = [];

    // E7: Wydzielenie rabatów i upustów w Trybie 2
    const regularTier2Items = ksefInvoice.items.filter(item => {
      const isDiscountLine =
        item.quantity < 0 ||
        item.total_net < 0 ||
        /\b(RABAT|UPUST|BONIFIKATA|SKONTO)\b/i.test(item.name || '');
      return !(isDiscountLine && (item.total_net <= 0 || item.quantity < 0));
    });

    for (const kItem of regularTier2Items) {
      const matchedDeliveries: KSeFMatchedDeliveryRef[] = [];
      let accumulatedQty = 0;
      let weightedPriceSum = 0;
      let primaryTrack: 'RAW' | 'NORMALIZED' | 'UNMATCHED' = 'UNMATCHED';
      let worstVariancePct = 0;
      let unitMismatchReason: string | undefined;
      let totalWzForThisItem = 0;
      let totalOtherInvForThisItem = 0;

      const rankedPool: Array<{
        cand: PoolEntry;
        track: 'RAW' | 'NORMALIZED';
        nameScore: number;
        matchSource: ProductMatchSource;
        priceTieScore: number;
        wzPrice: number;
      }> = [];

      for (const cand of pool) {
        const rawEval = scoreProductNameMatch(
          kItem.name,
          cand.item.raw.name,
          vendorAliases,
          kItem.name_embedding,
          cand.item.raw.name_embedding
        );
        const normEval = scoreProductNameMatch(
          kItem.name,
          cand.item.normalized.standard_name,
          vendorAliases,
          kItem.name_embedding,
          cand.item.normalized.name_embedding || cand.item.raw.name_embedding
        );
        if (!rawEval.matched && !normEval.matched) continue;

        totalWzForThisItem += cand.totalWzRawQty;
        totalOtherInvForThisItem += cand.otherInvoicedRawQty;

        const invUnit = normalizeUnit(kItem.unit);
        const rawUnit = normalizeUnit(cand.item.raw.unit);
        const normUnit = normalizeUnit(cand.item.normalized.unit);
        const rawUnitCompat = !invUnit || !rawUnit || rawUnit === invUnit;
        const normUnitCompat = !invUnit || !normUnit || normUnit === invUnit;

        let track: 'RAW' | 'NORMALIZED' | null = null;
        if (rawEval.matched && rawUnitCompat && cand.remainingRawQty > 0.001) {
          track = 'RAW';
        } else if ((rawEval.matched || normEval.matched) && normUnitCompat && cand.remainingNormQty > 0.001) {
          track = 'NORMALIZED';
        } else if (!rawUnitCompat && !normUnitCompat) {
          const suggestedRatio =
            cand.item.raw.unit_price_net > 0 && kItem.unit_price_net > 0
              ? Math.round((cand.item.raw.unit_price_net / kItem.unit_price_net) * 1000) / 1000
              : null;
          unitMismatchReason = `Niezgodność jednostek: WZ ma "${rawUnit}", a faktura "${invUnit}"${
            suggestedRatio && suggestedRatio > 1
              ? ` (sugerowany przelicznik z cen: 1 ${rawUnit} = ${suggestedRatio} ${invUnit})`
              : ''
          }.`;
          continue;
        } else {
          continue;
        }

        const availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
        if (availQty <= 0.001) continue;

        const nameScore = track === 'RAW'
          ? rawEval.score
          : Math.max(normEval.matched ? normEval.score : 0, rawEval.matched ? rawEval.score : 0);
        const matchSource: ProductMatchSource =
          track === 'RAW'
            ? rawEval.matchSource
            : normEval.matched && normEval.score >= rawEval.score
            ? normEval.matchSource
            : rawEval.matchSource;
        const wzPrice = track === 'RAW' ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;
        const priceTieScore = computePriceTieScore(wzPrice, kItem.unit_price_net, maxVariance);

        rankedPool.push({ cand, track, nameScore, matchSource, priceTieScore, wzPrice });
      }

      rankedPool.sort((a, b) => {
        if (Math.abs(a.nameScore - b.nameScore) >= 50) {
          return b.nameScore - a.nameScore;
        }
        if (a.priceTieScore !== b.priceTieScore) {
          return b.priceTieScore - a.priceTieScore;
        }
        if (a.nameScore !== b.nameScore) {
          return b.nameScore - a.nameScore;
        }
        if (a.cand.isExactSiteMatch !== b.cand.isExactSiteMatch) {
          return (b.cand.isExactSiteMatch ? 1 : 0) - (a.cand.isExactSiteMatch ? 1 : 0);
        }
        return a.cand.documentDate.localeCompare(b.cand.documentDate);
      });

      let primaryMatchSource2: ProductMatchSource = 'NONE';
      let hasEmbeddingOnlyMatch2 = false;

      for (const ranked of rankedPool) {
        if (accumulatedQty >= kItem.quantity - 0.001) break;

        const { cand, track, wzPrice, matchSource } = ranked;
        const availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
        if (availQty <= 0.001) continue;
        if (primaryMatchSource2 === 'NONE') primaryMatchSource2 = matchSource;
        if (matchSource === 'EMBEDDING_ONLY') hasEmbeddingOnlyMatch2 = true;

        const needed = DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty);
        const takeQty = Math.min(availQty, needed);

        if (track === 'RAW') {
          cand.remainingRawQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingRawQty - takeQty));
          if (cand.remainingRawQty <= 0.001) {
            cand.remainingRawQty = 0;
            cand.remainingNormQty = 0;
          } else {
            const normUsed = DeterministicMathEngine.roundUnits(takeQty * cand.normPerRaw);
            cand.remainingNormQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingNormQty - normUsed));
          }
        } else {
          cand.remainingNormQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingNormQty - takeQty));
          if (cand.remainingNormQty <= 0.001) {
            cand.remainingNormQty = 0;
            cand.remainingRawQty = 0;
          } else {
            const rawUsed = cand.normPerRaw > 0
              ? DeterministicMathEngine.roundUnits(takeQty / cand.normPerRaw)
              : takeQty;
            cand.remainingRawQty = Math.max(0, DeterministicMathEngine.roundUnits(cand.remainingRawQty - rawUsed));
          }
        }

        accumulatedQty = DeterministicMathEngine.roundUnits(accumulatedQty + takeQty);
        weightedPriceSum += wzPrice * takeQty;
        if (primaryTrack === 'UNMATCHED') primaryTrack = track;

        const varianceResult = DeterministicMathEngine.calculatePriceVariance({
          priceWz: wzPrice,
          priceKsef: kItem.unit_price_net,
        });
        if (varianceResult.variancePct > worstVariancePct) {
          worstVariancePct = varianceResult.variancePct;
        }

        matchedDeliveries.push({
          reconciliation_id: cand.delivery.reconciliation_id,
          wz_number: cand.wzNumber,
          lp: cand.item.lp,
          quantity: takeQty,
          unit_price_net: wzPrice,
          match_track: track,
        });
      }

      const missingQty = Math.max(0, DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty));

      if (totalWzForThisItem > 0) {
        const totalInvoiced = DeterministicMathEngine.roundUnits(totalOtherInvForThisItem + accumulatedQty);
        balanceRows.push({
          item_name: kItem.name,
          total_wz_qty: DeterministicMathEngine.roundUnits(totalWzForThisItem),
          total_invoiced_qty: totalInvoiced,
          remaining_wz_qty: DeterministicMathEngine.roundUnits(Math.max(0, totalWzForThisItem - totalInvoiced)),
          unit: kItem.unit,
        });
      }

      if (matchedDeliveries.length === 0) {
        unmatchedItemsCount++;
        if (unitMismatchReason) hasUnitMismatch = true;

        // Diagnostyka krzyżowa: czy ta pozycja jest na WZ dostawcy przypisanym do INNEJ budowy?
        let crossSiteHintReason: string | undefined;
        if (!unitMismatchReason && otherSiteDeliveries.length > 0) {
          for (const od of otherSiteDeliveries) {
            const odWzNo = extractWzLabel(od);
            const odSite = od.parties?.target_site || 'inna budowa';
            for (const oItem of od.items || []) {
              const otherAllocs = (oItem.invoice_allocations || []).filter(
                a => a.invoice_number !== ksefInvoice.invoice_number
              );
              const usedOther = otherAllocs.reduce((s, a) => s + a.quantity, 0);
              const remOther = oItem.raw.quantity - usedOther;
              if (remOther <= 0.001) continue;

              const rawHit = scoreProductNameMatch(
                kItem.name,
                oItem.raw.name,
                vendorAliases,
                kItem.name_embedding,
                oItem.raw.name_embedding
              );
              const normHit = !rawHit.matched
                ? scoreProductNameMatch(
                    kItem.name,
                    oItem.normalized.standard_name,
                    vendorAliases,
                    kItem.name_embedding,
                    oItem.normalized.name_embedding || oItem.raw.name_embedding
                  )
                : { matched: false, score: 0 };

              if (rawHit.matched || normHit.matched) {
                crossSiteHintReason = `⚠️ Znaleziono na WZ ${odWzNo} (budowa: ${odSite}, wolne: ${remOther} ${oItem.raw.unit}) — kliknij pozycję, aby przepiąć budowę.`;
                break;
              }
            }
            if (crossSiteHintReason) break;
          }
        }

        // Diagnostyka okna czasowego: czy ta pozycja jest na starszej WZ poza oknem dat?
        if (!unitMismatchReason && !crossSiteHintReason && outOfWindowDeliveries.length > 0) {
          for (const owd of outOfWindowDeliveries) {
            const owdWzNo = extractWzLabel(owd);
            const owdDate = (owd.metadata?.document_date || owd.metadata?.created_at || '').slice(0, 10) || '?';
            for (const oItem of owd.items || []) {
              const otherAllocs = (oItem.invoice_allocations || []).filter(
                a => a.invoice_number !== ksefInvoice.invoice_number
              );
              const usedOther = otherAllocs.reduce((s, a) => s + a.quantity, 0);
              const remOther = oItem.raw.quantity - usedOther;
              if (remOther <= 0.001) continue;

              const rawHit = scoreProductNameMatch(
                kItem.name,
                oItem.raw.name,
                vendorAliases,
                kItem.name_embedding,
                oItem.raw.name_embedding
              );
              const normHit = !rawHit.matched
                ? scoreProductNameMatch(
                    kItem.name,
                    oItem.normalized.standard_name,
                    vendorAliases,
                    kItem.name_embedding,
                    oItem.normalized.name_embedding || oItem.raw.name_embedding
                  )
                : { matched: false, score: 0 };

              if (rawHit.matched || normHit.matched) {
                crossSiteHintReason = `⚠️ Znaleziono na starszej WZ ${owdWzNo} z dnia ${owdDate} (poza oknem ${dateWindowDays} dni, wolne: ${remOther} ${oItem.raw.unit}).`;
                break;
              }
            }
            if (crossSiteHintReason) break;
          }
        }

        matchedResults.push({
          ksef_item_name: kItem.name,
          ksef_quantity: kItem.quantity,
          ksef_unit: kItem.unit,
          ksef_price_net: kItem.unit_price_net,
          ksef_total_net: kItem.total_net,
          matched_quantity_total: 0,
          missing_quantity: kItem.quantity,
          matched_deliveries: [],
          match_track: 'UNMATCHED',
          wz_price_net: null,
          variance_pct: null,
          variance_amount: null,
          status: unitMismatchReason ? 'UNIT_MISMATCH' : 'UNMATCHED',
          alert_reason:
            unitMismatchReason ||
            crossSiteHintReason ||
            'Brak pasujących wolnych pozycji w WZ tego dostawcy.',
        });
        continue;
      }

      matchedItemsCount++;
      const avgWzPrice = DeterministicMathEngine.roundCurrency(weightedPriceSum / accumulatedQty);
      const overallVariance = DeterministicMathEngine.calculatePriceVariance({
        priceWz: avgWzPrice,
        priceKsef: kItem.unit_price_net,
      });
      matchedTotalNet = DeterministicMathEngine.roundCurrency(
        matchedTotalNet + DeterministicMathEngine.roundCurrency(accumulatedQty * kItem.unit_price_net)
      );

      let status: 'AUTO_APPROVED' | 'PARTIAL_MATCH' | 'HITL_PRICE_ALERT' = 'AUTO_APPROVED';
      let alertReason: string;
      const effectiveWorst = autoDiscounts ? worstVariancePct : Math.abs(worstVariancePct);
      const effectiveOverall = autoDiscounts ? overallVariance.variancePct : Math.abs(overallVariance.variancePct);
      const isStrictIncrease2 = maxVariance <= 0 && overallVariance.varianceAmount >= 0.01;
      if (isStrictIncrease2 || effectiveWorst > maxVariance || effectiveOverall > maxVariance) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        alertReason = `🚨 Tryb 2: Cena na FV wyższa niż na WZ (+${overallVariance.varianceAmount.toFixed(2)} zł / +${overallVariance.variancePct}% > limit ${maxVariance}%).`;
      } else if (hasEmbeddingOnlyMatch2) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        alertReason = `⚠️ Tryb 2: Dopasowanie wyłącznie po wektorze (brak wspólnych słów / aliasu) — wymaga potwierdzenia Arbitra AI lub Biura.`;
      } else if (missingQty > 0.01) {
        status = 'PARTIAL_MATCH';
        hasPartial = true;
        alertReason = `⚠️ Tryb 2: Pokryto ${accumulatedQty} z ${kItem.quantity} ${kItem.unit} z pozostałych sald WZ (brakuje ${missingQty} ${kItem.unit}).`;
      } else if (overallVariance.isPriceDecrease && autoDiscounts) {
        alertReason = `✅ Tryb 2: Pokryto 100% z pozostałego salda WZ (rabat -${Math.abs(overallVariance.variancePct)}%).`;
      } else {
        alertReason = `✅ Tryb 2: Pokryto 100% z salda WZ (${matchedDeliveries.length} pozycji WZ).`;
      }

      matchedResults.push({
        ksef_item_name: kItem.name,
        ksef_quantity: kItem.quantity,
        ksef_unit: kItem.unit,
        ksef_price_net: kItem.unit_price_net,
        ksef_total_net: kItem.total_net,
        matched_reconciled_id: matchedDeliveries[0].reconciliation_id,
        matched_lp: matchedDeliveries[0].lp,
        matched_quantity_total: accumulatedQty,
        missing_quantity: missingQty,
        matched_deliveries: matchedDeliveries,
        match_track: primaryTrack,
        match_source: primaryMatchSource2,
        wz_price_net: avgWzPrice,
        variance_pct: overallVariance.variancePct,
        variance_amount: overallVariance.varianceAmount,
        status,
        alert_reason: alertReason,
      });
    }

    const discountEval2 = evaluateInvoiceDiscountContext(matchedResults, policy);
    if (discountEval2.flaggedAnomalyCount > 0) {
      hasPriceAlert = true;
    }

    // Zbierz wolnych kandydatów WZ do ręcznego połączenia nazw (aaa <-> aaab) jeśli zostały braki
    const unmatchedWzCandidates: NonNullable<KSeFMatchResult['unmatched_wz_candidates']> = pool
      .filter(p => p.remainingRawQty > 0.001)
      .slice(0, 40)
      .map(p => ({
        reconciliation_id: p.delivery.reconciliation_id,
        wz_number: p.wzNumber,
        document_date: p.delivery.metadata?.document_date || p.delivery.metadata?.created_at || null,
        target_site: p.delivery.parties?.target_site,
        lp: p.item.lp,
        raw_name: p.item.raw.name,
        remaining_qty: p.remainingRawQty,
        unit: p.item.raw.unit,
        unit_price_net: p.item.raw.unit_price_net,
      }));

    let overallStatus: KSeFMatchResult['overall_status'] = 'FULLY_MATCHED';
    if (matchedItemsCount === 0 && unmatchedItemsCount > 0) {
      overallStatus = 'MISSING_WZ_ITEMS';
    } else if (hasPriceAlert) {
      overallStatus = 'PRICE_DISCREPANCY';
    } else if (hasPartial || unmatchedItemsCount > 0 || hasUnitMismatch) {
      overallStatus = 'PARTIAL_MATCH';
    }

    // Dziedzicz budowę z dopasowanych WZ
    let targetSite: string | null = tier1.target_site || null;
    let targetSiteId: string | null = tier1.target_site_id || null;
    if (matchedItemsCount > 0) {
      const usedIds = new Set(
        matchedResults.flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
      );
      const usedDels = vendorDeliveries.filter(d => usedIds.has(d.reconciliation_id));
      const uniqueSites = Array.from(
        new Set(
          usedDels
            .map(d => d.parties?.target_site?.trim())
            .filter((s): s is string => Boolean(s && s !== 'Nie przypisano'))
        )
      );
      const uniqueSiteIds = Array.from(
        new Set(usedDels.map(d => d.parties?.target_site_id).filter((id): id is string => Boolean(id)))
      );
      if (uniqueSites.length > 0) targetSite = uniqueSites.join(', ');
      if (uniqueSiteIds.length === 1) targetSiteId = uniqueSiteIds[0];
    }

    const tier2Improved =
      matchedTotalNet > tier1.total_net_wz_matched + 0.01 ||
      overallStatus === 'FULLY_MATCHED' ||
      (overallStatus === 'PARTIAL_MATCH' && tier1.overall_status === 'MISSING_WZ_ITEMS');

    const hasDiagnosticHints = matchedResults.some(
      m =>
        m.status === 'UNIT_MISMATCH' ||
        (m.status === 'UNMATCHED' && Boolean(m.alert_reason?.startsWith('⚠️')))
    );

    if (!tier2Improved && !hasDiagnosticHints && unmatchedWzCandidates.length === 0) {
      return tier1;
    }

    return {
      ...tier1,
      item_matches: tier2Improved || hasDiagnosticHints ? matchedResults : tier1.item_matches,
      invoice_discount_context: tier2Improved || hasDiagnosticHints ? discountEval2.context : tier1.invoice_discount_context,
      total_net_wz_matched: tier2Improved ? matchedTotalNet : tier1.total_net_wz_matched,
      overall_status: tier2Improved ? overallStatus : tier1.overall_status,
      billing_bucket:
        tier2Improved && overallStatus !== 'MISSING_WZ_ITEMS'
          ? 'WITH_WZ'
          : tier1.billing_bucket,
      has_vendor_wz_history: tier1.has_vendor_wz_history,
      reconciliation_mode: tier2Improved ? 'TIER2_FALLBACK_BALANCE' : 'TIER1_PRIMARY',
      tier1_initial_status: tier1.overall_status,
      tier2_summary_note: tier2Improved
        ? `Tryb 1 wykazał "${tier1.overall_status}", a Tryb 2 (weryfikacja salda N-do-M) przeliczył pozostałe ilości na WZ dostawcy i uzyskał status "${overallStatus}".`
        : undefined,
      vendor_balance_snapshot: balanceRows.length > 0 ? balanceRows : undefined,
      unmatched_wz_candidates: unmatchedWzCandidates.length > 0 ? unmatchedWzCandidates : undefined,
      target_site: targetSite,
      target_site_id: targetSiteId,
      target_site_hint: ksefInvoice.target_site_hint || null,
    };
  }

  /**
   * Rozlicza fakturę korygującą (D4, D5):
   * - częściowa korekta ujemna -> wylicza korektę netto
   * - pełne wyzerowanie -> zwraca listę WZ do przywrócenia do stanu OPEN
   */
  static reconcileCorrectionInvoice(params: {
    correctionInvoice: KSeFInvoiceInput;
    originalInvoice?: KSeFMatchResult | null;
  }): {
    is_full_reversal: boolean;
    delta_net: number;
    corrected_invoice_number: string | null;
    wz_ids_to_restore: string[];
    alerts: NonNullable<KSeFMatchResult['alerts']>;
  } {
    const { correctionInvoice, originalInvoice } = params;
    const deltaNet = DeterministicMathEngine.roundCurrency(correctionInvoice.total_net);
    const origNet = originalInvoice ? Number(originalInvoice.total_net_ksef || 0) : 0;
    const isFullReversal =
      Boolean(originalInvoice && origNet > 0 && Math.abs(origNet + deltaNet) <= 0.05) ||
      (correctionInvoice.items || []).every(it => it.quantity <= 0 && it.total_net <= 0);

    const wzIds = new Set<string>();
    if (isFullReversal && originalInvoice) {
      for (const m of originalInvoice.item_matches || []) {
        for (const ref of m.matched_deliveries || []) {
          if (ref.reconciliation_id) wzIds.add(ref.reconciliation_id);
        }
      }
    }

    const alerts: NonNullable<KSeFMatchResult['alerts']> = [
      {
        code: isFullReversal ? 'CORRECTION_FULL_REVERSAL' : 'CORRECTION_PARTIAL_ADJUSTMENT',
        severity: 'MEDIUM',
        message: isFullReversal
          ? `Pełna korekta zerująca do faktury ${correctionInvoice.corrected_invoice_number || originalInvoice?.invoice_number || '?'}. WZ przywrócone do stanu otwartego.`
          : `Częściowa faktura korygująca (${deltaNet.toFixed(2)} zł netto) do faktury ${correctionInvoice.corrected_invoice_number || originalInvoice?.invoice_number || '?'}.`,
      },
    ];

    return {
      is_full_reversal: isFullReversal,
      delta_net: deltaNet,
      corrected_invoice_number: correctionInvoice.corrected_invoice_number || originalInvoice?.invoice_number || null,
      wz_ids_to_restore: Array.from(wzIds),
      alerts,
    };
  }

  /**
   * Szuka meldunku kierowcy typu „kupiłem w punkcie A na budowę X, faktura na KSeF”
   * z pełną diagnostyką B3, B8-B10, B14-B17, B20-B21.
   */
  public static findMatchingDriverNoteDetailed(
    invoice: KSeFInvoiceInput,
    driverNotes: DriverNoteCandidate[],
    dateWindowDays: number
  ): {
    note: DriverNoteCandidate | null;
    alerts: NonNullable<KSeFMatchResult['alerts']>;
    requiresHitl: boolean;
  } {
    const alerts: NonNullable<KSeFMatchResult['alerts']> = [];
    if (!driverNotes || driverNotes.length === 0) {
      return { note: null, alerts, requiresHitl: false };
    }
    const invoiceNip = (invoice.vendor_nip || '').replace(/\D/g, '');
    const invCandidateIds = (invoice.site_candidate_ids || []).filter(Boolean);
    const invSiteHintCanon = canonicalizeTextForMatch(invoice.target_site_hint || '');

    const scoredCandidates: Array<{ note: DriverNoteCandidate; score: number }> = [];
    let siteMismatchFound: DriverNoteCandidate | null = null;
    let modeMismatchFound: DriverNoteCandidate | null = null;

    for (const note of driverNotes) {
      // B14: Wyklucz meldunki już powiązane z inną fakturą
      if (note.matched_document_no && note.matched_document_no !== invoice.invoice_number) {
        continue;
      }

      const noteDate = note.event_date || note.created_at_iso?.slice(0, 10);
      const isDirectKsef =
        note.purchase_mode === 'DIRECT_KSEF' ||
        note.wz_ref === 'DIRECT_KSEF' ||
        /ksef|na\s+faktur/i.test(note.raw_text || '');

      // B3: Okno dni roboczych (mostek weekendowy piątek -> poniedziałek)
      const inInvoiceWindow = isCalendarDateInWindow(noteDate, invoice.invoice_date, dateWindowDays, {
        allowWeekendBridge: true,
      });
      const inDeliveryWindow = invoice.delivery_date
        ? isCalendarDateInWindow(noteDate, invoice.delivery_date, dateWindowDays, {
            allowWeekendBridge: true,
          })
        : false;
      const inStrictWindow = inInvoiceWindow || inDeliveryWindow;

      // Faktury zbiorcze / koniec miesiąca (np. meldunek 2026-11-06 ↔ FV 2026-11-30):
      // dla meldunków DIRECT_KSEF dopuszczamy ten sam miesiąc (noteDate <= invoiceDate) przy twardym wymogu dostawca + pozycja.
      const invEffectiveDate = invoice.delivery_date || invoice.invoice_date;
      const noteDateKey = toWarsawDateKey(noteDate);
      const invDateKey = toWarsawDateKey(invEffectiveDate);
      const inSameMonthDirectFallback =
        !inStrictWindow &&
        isDirectKsef &&
        Boolean(noteDateKey && invDateKey) &&
        getYearMonth(noteDateKey) === getYearMonth(invDateKey) &&
        noteDateKey! <= invDateKey!;

      if (!inStrictWindow && !inSameMonthDirectFallback) continue;

      const noteNip = (note.vendor_nip_hint || '').replace(/\D/g, '');
      if (noteNip && invoiceNip && noteNip !== invoiceNip) {
        continue;
      }

      const vendorMatches =
        Boolean(noteNip && invoiceNip && noteNip === invoiceNip) ||
        isVendorHintMatching(note.vendor_hint, invoice.vendor_name);

      const itemMatches = (note.items || []).some(ni =>
        invoice.items.some(ii => isDriverItemApproxMatching(ii.name, ni.name))
      );

      if (!isDirectKsef) {
        // B20/B21: Kierowca wybrał WZ_PENDING/WZ_DELIVERY, a przyszła faktura bezpośrednia bez WZ
        if (vendorMatches && (itemMatches || note.wz_ref === 'WZ_PENDING')) {
          modeMismatchFound = note;
        }
        continue;
      }

      // Izolacja budów + B17 (DRIVER_NOTE_SITE_MISMATCH)
      if (note.site_id && invCandidateIds.length > 0 && !invCandidateIds.includes(note.site_id)) {
        if (vendorMatches) siteMismatchFound = note;
        continue;
      }
      if (
        invSiteHintCanon &&
        invSiteHintCanon !== 'NIE PRZYPISANO' &&
        note.site_hint &&
        invCandidateIds.length === 0
      ) {
        const noteSiteCanon = canonicalizeTextForMatch(note.site_hint);
        if (
          noteSiteCanon &&
          !invSiteHintCanon.includes(noteSiteCanon) &&
          !noteSiteCanon.includes(invSiteHintCanon)
        ) {
          if (vendorMatches) siteMismatchFound = note;
          continue;
        }
      }

      // Poza wąskim oknem ±2 dni wymagamy jednoczesnej zgodności dostawcy ORAZ min. 1 pozycji
      const qualifies = inStrictWindow
        ? vendorMatches || itemMatches
        : vendorMatches && itemMatches;

      if (qualifies) {
        const minDayDiff = Math.min(
          calendarDateDiffDays(noteDate, invoice.invoice_date),
          invoice.delivery_date ? calendarDateDiffDays(noteDate, invoice.delivery_date) : 999
        );
        const siteExactBonus =
          note.site_id && invCandidateIds.includes(note.site_id) ? 30 : 0;
        const dayPenalty = inStrictWindow
          ? minDayDiff * 5
          : Math.min(minDayDiff, 10) * 2;
        const score =
          (itemMatches ? 100 : 0) +
          (vendorMatches ? 50 : 0) +
          siteExactBonus -
          dayPenalty;

        scoredCandidates.push({ note, score });
      }
    }

    if (scoredCandidates.length === 0) {
      if (siteMismatchFound) {
        alerts.push({
          code: 'DRIVER_NOTE_SITE_MISMATCH',
          severity: 'MEDIUM',
          message: `Znaleziono meldunek kierowcy od tego dostawcy, ale na inną budowę ("${siteMismatchFound.site_hint || siteMismatchFound.site_id}").`,
        });
      }
      if (modeMismatchFound) {
        alerts.push({
          code: 'DRIVER_MODE_MISMATCH_DETECTED',
          severity: 'MEDIUM',
          message: `Kierowca oznaczył zakup jako WZ (${modeMismatchFound.wz_ref || 'WZ_DELIVERY'}), a wpłynęła faktura bez WZ. Wymagana decyzja Biura.`,
        });
      }
      return { note: null, alerts, requiresHitl: Boolean(siteMismatchFound || modeMismatchFound) };
    }

    scoredCandidates.sort((a, b) => b.score - a.score);
    const best = scoredCandidates[0];

    // B15: Dwa bliźniacze meldunki dwóch kierowców na 1 fakturę -> AMBIGUOUS (pytaj człowieka)
    if (
      scoredCandidates.length >= 2 &&
      scoredCandidates[1].score === best.score &&
      scoredCandidates[1].note.id !== best.note.id
    ) {
      alerts.push({
        code: 'AUTO_MATCH_BLOCKED_AMBIGUOUS',
        severity: 'HIGH',
        message: `Dwa równorzędne meldunki kierowców (${best.note.driver_name || 'Kierowca 1'} i ${scoredCandidates[1].note.driver_name || 'Kierowca 2'}) pasują do faktury ${invoice.invoice_number}. Wymagany wybór człowieka.`,
      });
      return { note: null, alerts, requiresHitl: true };
    }

    // B8, B9, B10: Walidacja ilości, liczby pozycji i ogólności bez zrywania pewnego dopasowania
    const matchedNote = best.note;
    if (
      typeof matchedNote.declared_line_count === 'number' &&
      matchedNote.declared_line_count > 0 &&
      matchedNote.declared_line_count !== invoice.items.length
    ) {
      alerts.push({
        code: 'DRIVER_NOTE_LINE_COUNT_MISMATCH',
        severity: 'INFO',
        message: `Meldunek deklaruje ${matchedNote.declared_line_count} pozycji, a faktura zawiera ${invoice.items.length}.`,
      });
    }

    for (const ni of matchedNote.items || []) {
      const matchingInvItems = invoice.items.filter(ii => isDriverItemApproxMatching(ii.name, ni.name));
      if (matchingInvItems.length > 1) {
        alerts.push({
          code: 'DRIVER_NOTE_GENERIC_MATCH',
          severity: 'INFO',
          message: `Ogólny opis "${ni.name}" w meldunku odpowiada ${matchingInvItems.length} pozycjom na fakturze.`,
        });
      } else if (
        matchingInvItems.length === 1 &&
        typeof ni.quantity === 'number' &&
        ni.quantity > 0 &&
        Math.abs(matchingInvItems[0].quantity - ni.quantity) > 0.01
      ) {
        alerts.push({
          code: 'DRIVER_NOTE_QUANTITY_MISMATCH',
          severity: 'MEDIUM',
          message: `Rozbieżność ilości dla "${ni.name}": meldunek ${ni.quantity} vs faktura ${matchingInvItems[0].quantity}.`,
        });
      }
    }

    return { note: matchedNote, alerts, requiresHitl: false };
  }

  private static findMatchingDriverNote(
    invoice: KSeFInvoiceInput,
    driverNotes: DriverNoteCandidate[],
    dateWindowDays: number
  ): DriverNoteCandidate | null {
    return this.findMatchingDriverNoteDetailed(invoice, driverNotes, dateWindowDays).note;
  }
}
