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

export interface KSeFInvoiceInputItem {
  name: string;
  quantity: number;
  unit: string;
  unit_price_net: number;
  total_net: number;
  vat_rate?: number;
}

export interface KSeFInvoiceInput {
  invoice_number: string;
  invoice_date: string;
  vendor_nip: string;
  vendor_name?: string;
  ksef_id?: string | null;
  target_site_hint?: string | null;
  referenced_wz_numbers?: string[];
  items: KSeFInvoiceInputItem[];
  total_net: number;
}

export interface DriverNoteCandidate {
  id: string;
  wz_ref?: string;
  purchase_mode?: 'DIRECT_KSEF' | 'WZ_DELIVERY' | string;
  raw_text: string;
  vendor_hint?: string | null;
  site_hint?: string | null;
  site_id?: string | null;
  driver_name?: string;
  created_at_iso?: string;
  items?: Array<{ name: string; quantity: number; unit: string }>;
}

function normalizeDocRef(val: string): string {
  return (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractWzLabel(delivery: ReconciledDelivery): string {
  const src = delivery.metadata?.source_wz_id || '';
  if (src && !src.startsWith('ING-')) return src;
  return delivery.reconciliation_id;
}

function doesDeliveryMatchWzNumber(delivery: ReconciledDelivery, wzNumber: string): boolean {
  const target = normalizeDocRef(wzNumber);
  if (!target) return false;
  const recIdNorm = normalizeDocRef(delivery.reconciliation_id);
  const srcNorm = normalizeDocRef(delivery.metadata?.source_wz_id || '');
  return recIdNorm.includes(target) || srcNorm === target || srcNorm.includes(target);
}

function isWithinDateWindow(deliveryDateIso: string | undefined, invoiceDateIso: string | undefined, maxDays: number): boolean {
  if (!deliveryDateIso || !invoiceDateIso) return true;
  const dTime = Date.parse(deliveryDateIso);
  const iTime = Date.parse(invoiceDateIso);
  if (Number.isNaN(dTime) || Number.isNaN(iTime)) return true;
  const diffDays = Math.abs(iTime - dTime) / (1000 * 60 * 60 * 24);
  return diffDays <= maxDays;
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
    // 4,8x35 -> 4.8x35 oraz 4.8 x 35 -> 4.8x35
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d+(?:\.\d+)?)\s*[X×*]\s*(\d+(?:\.\d+)?)/g, '$1X$2')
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
  'BUDOWA', 'PLAC', 'UL', 'ULICA', 'DOSTAWA', 'OBIEKT', 'NR', 'NA', 'DO', 'PRZY',
]);

function extractSiteTokens(siteText: string): string[] {
  return canonicalizeTextForMatch(siteText)
    .split(/[\s,./\-()]+/)
    .filter(t => t.length >= 3 && !SITE_STOP_WORDS.has(t));
}

function isDeliveryCompatibleWithInvoiceSite(
  delivery: ReconciledDelivery,
  invoiceSiteHint?: string | null
): { compatible: boolean; isExactSiteMatch: boolean } {
  const invRaw = (invoiceSiteHint || '').trim();
  if (!invRaw || invRaw.toUpperCase() === 'NIE PRZYPISANO') {
    return { compatible: true, isExactSiteMatch: false };
  }

  const delRaw = (delivery.parties?.target_site || '').trim();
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

function isNameMatchingTier2(
  invoiceName: string,
  candidateName: string,
  vendorAliases: VendorCatalogItem[] = []
): boolean {
  const kCan = canonicalizeTextForMatch(invoiceName);
  const cCan = canonicalizeTextForMatch(candidateName);
  if (!kCan || !cCan) return false;

  // Sprawdź wyuczone aliasy z VendorMemoryAgent (np. aaa <-> aaab) przed regułami tokenowymi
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
      return true;
    }
  }

  return isNameMatching(invoiceName, candidateName);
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
  const kCan = canonicalizeTextForMatch(invoiceName);
  const cCan = canonicalizeTextForMatch(candidateName);
  if (!kCan || !cCan) return false;
  if (kCan.includes(cCan) || cCan.includes(kCan)) return true;

  const kAll = tokenizeProductName(kCan);
  const cAll = tokenizeProductName(cCan);

  const kMeaningful = kAll.filter(t => !UNIT_AND_PREP_NOISE.has(t));
  const cMeaningful = cAll.filter(t => !UNIT_AND_PREP_NOISE.has(t));

  const kDistinct = kAll.filter(t => !GENERIC_CATEGORY_NOISE.has(t));
  const cDistinct = cAll.filter(t => !GENERIC_CATEGORY_NOISE.has(t));

  const distinctOverlap = kDistinct.filter(t => cDistinct.includes(t)).length;
  // Wymagaj dopasowania przynajmniej jednego słowa/kodu wyróżniającego
  if (distinctOverlap === 0) return false;

  const totalOverlap = kMeaningful.filter(t => cMeaningful.includes(t)).length;
  return (
    distinctOverlap >= 2 ||
    (distinctOverlap >= 1 && totalOverlap >= 2) ||
    (kDistinct.length === 1 && cDistinct.length === 1 && distinctOverlap === 1)
  );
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
  }): KSeFMatchResult {
    const { ksefInvoice, deliveries, driverNotes = [], policy = DEFAULT_BIURO_MATCHING_POLICY, vendorRuleMode } = params;
    const maxVariance = policy.ksef_reconciliation_rules?.max_price_variance_pct ?? 5.0;
    const autoDiscounts = policy.ksef_reconciliation_rules?.auto_approve_discounts ?? true;
    const dateWindowDays = policy.ksef_reconciliation_rules?.date_window_tolerance_days ?? 35;

    const sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
    const referencedWzNumbers = (ksefInvoice.referenced_wz_numbers || []).filter(Boolean);

    // 1. Wybierz otwarte WZ tego dostawcy (nieprzypisane jeszcze do innej faktury, z izolacją budów)
    const openVendorDeliveries = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        const isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
        const isNotMatchedYet =
          !d.financial_summary?.ksef_matched_invoice_no ||
          d.financial_summary.ksef_matched_invoice_no === ksefInvoice.invoice_number;
        const inWindow = isWithinDateWindow(d.metadata?.created_at, ksefInvoice.invoice_date, dateWindowDays);
        const siteCompat =
          referencedWzNumbers.length > 0 ||
          isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint).compatible;
        return isSameVendor && isNotMatchedYet && inWindow && siteCompat;
      })
      .sort((a, b) => {
        const aExact = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint).isExactSiteMatch ? 0 : 1;
        const bExact = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint).isExactSiteMatch ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        return (a.metadata?.created_at || '').localeCompare(b.metadata?.created_at || '');
      });

    // 2. Obsługa jawnych referencji WZ (np. Lista dokumentów WZ na fakturze CMB)
    const foundWzNumbers: string[] = [];
    const missingWzNumbers: string[] = [];

    let candidateDeliveries = openVendorDeliveries;
    if (referencedWzNumbers.length > 0) {
      const matchedSet = new Set<ReconciledDelivery>();
      for (const wzNo of referencedWzNumbers) {
        const found = openVendorDeliveries.find(d => doesDeliveryMatchWzNumber(d, wzNo));
        if (found) {
          foundWzNumbers.push(wzNo);
          matchedSet.add(found);
        } else {
          missingWzNumbers.push(wzNo);
        }
      }
      candidateDeliveries = Array.from(matchedSet);
    }

    // Spłaszcz pozycje z wybranych dostaw (wspólna pula ilościowa RAW + NORMALIZED na jedną pozycję WZ)
    const candidatePool: Array<{
      deliveryId: string;
      wzNumber: string;
      item: ReconciledItem;
      remainingRawQty: number;
      remainingNormQty: number;
      normPerRaw: number;
    }> = [];

    for (const d of candidateDeliveries) {
      const wzNumber = extractWzLabel(d);
      for (const item of d.items || []) {
        candidatePool.push({
          deliveryId: d.reconciliation_id,
          wzNumber,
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

    // 3. Przetwarzaj każdy wiersz faktury i agreguj N-do-1 z otwartych WZ
    for (const kItem of ksefInvoice.items) {
      const matchedDeliveries: KSeFMatchedDeliveryRef[] = [];
      let accumulatedQty = 0;
      let weightedPriceSum = 0;
      let primaryTrack: 'RAW' | 'NORMALIZED' | 'UNMATCHED' = 'UNMATCHED';
      let worstVariancePct = 0;
      let worstVarianceAmount = 0;
      let priceAlertReason: string | undefined;

      for (const cand of candidatePool) {
        if (accumulatedQty >= kItem.quantity - 0.001) break;

        const rawMatch = cand.remainingRawQty > 0.001 && isNameMatching(kItem.name, cand.item.raw.name);
        const normMatch = !rawMatch && cand.remainingNormQty > 0.001 && isNameMatching(kItem.name, cand.item.normalized.standard_name);

        if (!rawMatch && !normMatch) continue;

        const track: 'RAW' | 'NORMALIZED' = rawMatch ? 'RAW' : 'NORMALIZED';
        const availQty = rawMatch ? cand.remainingRawQty : cand.remainingNormQty;
        const wzPrice = rawMatch ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;

        const needed = DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty);
        const takeQty = Math.min(availQty, needed);

        if (rawMatch) {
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
          worstVarianceAmount = varianceResult.varianceAmount;
        }
        if (varianceResult.variancePct > maxVariance) {
          priceAlertReason = `🚨 Przekroczono limit tolerancji ceny (+${varianceResult.variancePct}% > ${maxVariance}%) względem WZ ${cand.wzNumber}.`;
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

      if (priceAlertReason || overallVariance.variancePct > maxVariance) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        alertReason =
          priceAlertReason ||
          `🚨 Przekroczono limit tolerancji ceny (+${overallVariance.variancePct}% > ${maxVariance}%).`;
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
        wz_price_net: avgWzPrice,
        variance_pct: overallVariance.variancePct,
        variance_amount: overallVariance.varianceAmount,
        status,
        alert_reason: alertReason,
      });
    }

    let overallStatus: KSeFMatchResult['overall_status'] = 'FULLY_MATCHED';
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
      if (vendorRuleMode === 'DIRECT_NO_WZ') {
        overallStatus = 'DIRECT_INVOICE_APPROVED';
      } else {
        // Brak WZ w bazie — sprawdź czy kierowca zostawił meldunek „zakup bezpośredni / faktura na KSeF”
        const matchedNote = this.findMatchingDriverNote(ksefInvoice, driverNotes, dateWindowDays);
        if (matchedNote) {
          overallStatus = 'DIRECT_INVOICE_VOICE_CONFIRMED';
          matchedDriverNote = {
            note_id: matchedNote.id,
            driver_name: matchedNote.driver_name || 'Kierowca',
            raw_text: matchedNote.raw_text,
            site_hint: matchedNote.site_hint || null,
            vendor_hint: matchedNote.vendor_hint || null,
          };
          targetSite = matchedNote.site_hint || null;
          targetSiteId = matchedNote.site_id || null;
        } else {
          overallStatus = 'MISSING_WZ_ITEMS';
        }
      }
    } else if (hasPriceAlert) {
      overallStatus = 'PRICE_DISCREPANCY';
    } else if (hasPartial || unmatchedItemsCount > 0 || missingWzNumbers.length > 0) {
      overallStatus = 'PARTIAL_MATCH';
    }

    return {
      invoice_number: ksefInvoice.invoice_number,
      invoice_date: ksefInvoice.invoice_date,
      vendor_nip: ksefInvoice.vendor_nip,
      vendor_name: ksefInvoice.vendor_name,
      ksef_id: ksefInvoice.ksef_id || null,
      referenced_wz_numbers: referencedWzNumbers,
      found_wz_numbers: foundWzNumbers,
      missing_wz_numbers: missingWzNumbers,
      item_matches: matchedResults,
      total_net_ksef: ksefInvoice.total_net,
      total_net_wz_matched: matchedTotalNet,
      overall_status: overallStatus,
      reconciliation_mode: 'TIER1_PRIMARY',
      matched_driver_note: matchedDriverNote,
      target_site: targetSite,
      target_site_id: targetSiteId,
      target_site_hint: ksefInvoice.target_site_hint || null,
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
  }): KSeFMatchResult {
    const tier1 = this.reconcileInvoice(params);

    if (
      tier1.overall_status !== 'PARTIAL_MATCH' &&
      tier1.overall_status !== 'MISSING_WZ_ITEMS'
    ) {
      return tier1;
    }

    const { ksefInvoice, deliveries, policy = DEFAULT_BIURO_MATCHING_POLICY, vendorAliases = [] } = params;
    const maxVariance = policy.ksef_reconciliation_rules?.max_price_variance_pct ?? 5.0;
    const autoDiscounts = policy.ksef_reconciliation_rules?.auto_approve_discounts ?? true;
    const dateWindowDays = policy.ksef_reconciliation_rules?.date_window_tolerance_days ?? 35;
    const sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
    const siteHintUpper = (ksefInvoice.target_site_hint || '').toUpperCase().trim();

    // 1. Pobierz wszystkie WZ dostawcy w oknie (wg daty dokumentu lub created_at), włączając częściowo rozliczone i z izolacją budów
    const vendorDeliveries = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        const isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
        const dDate = d.metadata?.document_date || d.metadata?.created_at;
        const inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
        const siteCompat = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint).compatible;
        return isSameVendor && inWindow && siteCompat;
      })
      .sort((a, b) => {
        // Priorytet 1: zgodność budowy jeśli faktura ma target_site_hint
        if (siteHintUpper) {
          const aMatch = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint).isExactSiteMatch ? 0 : 1;
          const bMatch = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint).isExactSiteMatch ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
        }
        const aDate = a.metadata?.document_date || a.metadata?.created_at || '';
        const bDate = b.metadata?.document_date || b.metadata?.created_at || '';
        return aDate.localeCompare(bDate);
      });

    // 2. Zbuduj pulę pozostałych wolnych ilości per pozycja (odejmując alokacje INNYCH faktur we wspólnej puli RAW/NORMALIZED)
    interface PoolEntry {
      delivery: ReconciledDelivery;
      wzNumber: string;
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

    for (const kItem of ksefInvoice.items) {
      const matchedDeliveries: KSeFMatchedDeliveryRef[] = [];
      let accumulatedQty = 0;
      let weightedPriceSum = 0;
      let primaryTrack: 'RAW' | 'NORMALIZED' | 'UNMATCHED' = 'UNMATCHED';
      let worstVariancePct = 0;
      let unitMismatchReason: string | undefined;
      let totalWzForThisItem = 0;
      let totalOtherInvForThisItem = 0;

      for (const cand of pool) {
        const rawNameOk = isNameMatchingTier2(kItem.name, cand.item.raw.name, vendorAliases);
        const normNameOk = !rawNameOk && isNameMatchingTier2(kItem.name, cand.item.normalized.standard_name, vendorAliases);
        if (!rawNameOk && !normNameOk) continue;

        totalWzForThisItem += cand.totalWzRawQty;
        totalOtherInvForThisItem += cand.otherInvoicedRawQty;

        if (accumulatedQty >= kItem.quantity - 0.001) continue;

        const track: 'RAW' | 'NORMALIZED' = rawNameOk ? 'RAW' : 'NORMALIZED';
        const availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
        if (availQty <= 0.001) continue;

        const candUnit = normalizeUnit(track === 'RAW' ? cand.item.raw.unit : cand.item.normalized.unit);
        const invUnit = normalizeUnit(kItem.unit);
        if (candUnit && invUnit && candUnit !== invUnit && cand.item.conversion.multiplier === 1) {
          unitMismatchReason = `Niezgodność jednostek: WZ ma "${candUnit}", a faktura "${invUnit}" (brak reguły przeliczeniowej).`;
          continue;
        }

        const wzPrice = track === 'RAW' ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;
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
          alert_reason: unitMismatchReason || 'Brak pasujących wolnych pozycji w WZ tego dostawcy.',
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
      if (worstVariancePct > maxVariance || overallVariance.variancePct > maxVariance) {
        status = 'HITL_PRICE_ALERT';
        hasPriceAlert = true;
        alertReason = `🚨 Tryb 2: Przekroczono tolerancję ceny (+${overallVariance.variancePct}% > ${maxVariance}%).`;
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
        wz_price_net: avgWzPrice,
        variance_pct: overallVariance.variancePct,
        variance_amount: overallVariance.varianceAmount,
        status,
        alert_reason: alertReason,
      });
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

    if (!tier2Improved && unmatchedWzCandidates.length === 0) {
      return tier1;
    }

    return {
      ...tier1,
      item_matches: tier2Improved ? matchedResults : tier1.item_matches,
      total_net_wz_matched: tier2Improved ? matchedTotalNet : tier1.total_net_wz_matched,
      overall_status: tier2Improved ? overallStatus : tier1.overall_status,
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
   * Szuka meldunku kierowcy typu „kupiłem w punkcie A na budowę X, faktura na KSeF”
   */
  private static findMatchingDriverNote(
    invoice: KSeFInvoiceInput,
    driverNotes: DriverNoteCandidate[],
    dateWindowDays: number
  ): DriverNoteCandidate | null {
    if (!driverNotes || driverNotes.length === 0) return null;
    const vendorUpper = (invoice.vendor_name || '').toUpperCase();

    for (const note of driverNotes) {
      const isDirectKsef =
        note.purchase_mode === 'DIRECT_KSEF' ||
        note.wz_ref === 'DIRECT_KSEF' ||
        /ksef|na\s+faktur/i.test(note.raw_text || '');
      if (!isDirectKsef) continue;

      if (!isWithinDateWindow(note.created_at_iso, invoice.invoice_date, dateWindowDays)) continue;

      const vHint = (note.vendor_hint || '').toUpperCase().trim();
      const vendorMatches =
        Boolean(vHint && vendorUpper && (vendorUpper.includes(vHint) || vHint.includes(vendorUpper)));

      const itemMatches = (note.items || []).some(ni =>
        invoice.items.some(ii => isNameMatching(ii.name, ni.name))
      );

      if (vendorMatches || itemMatches) {
        return note;
      }
    }

    return null;
  }
}
