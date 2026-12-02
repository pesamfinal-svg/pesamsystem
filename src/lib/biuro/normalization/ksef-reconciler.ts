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

function isNameMatching(invoiceName: string, candidateName: string): boolean {
  const kName = invoiceName.toUpperCase().trim();
  const cName = candidateName.toUpperCase().trim();
  if (!kName || !cName) return false;
  if (kName.includes(cName) || cName.includes(kName)) return true;

  const kTokens = kName.split(/[\s,/\-()]+/).filter(t => t.length > 2);
  const cTokens = cName.split(/[\s,/\-()]+/).filter(t => t.length > 2);
  const overlap = kTokens.filter(t => cTokens.includes(t)).length;
  return overlap >= 2;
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

    // 1. Wybierz otwarte WZ tego dostawcy (nieprzypisane jeszcze do innej faktury)
    const openVendorDeliveries = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        const isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
        const isNotMatchedYet =
          !d.financial_summary?.ksef_matched_invoice_no ||
          d.financial_summary.ksef_matched_invoice_no === ksefInvoice.invoice_number;
        const inWindow = isWithinDateWindow(d.metadata?.created_at, ksefInvoice.invoice_date, dateWindowDays);
        return isSameVendor && isNotMatchedYet && inWindow;
      })
      .sort((a, b) => (a.metadata?.created_at || '').localeCompare(b.metadata?.created_at || ''));

    // 2. Obsługa jawnych referencji WZ (np. Lista dokumentów WZ na fakturze CMB)
    const referencedWzNumbers = (ksefInvoice.referenced_wz_numbers || []).filter(Boolean);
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

    // Spłaszcz pozycje z wybranych dostaw (z oznaczeniem dostępnej ilości do alokacji FIFO)
    const candidatePool: Array<{
      deliveryId: string;
      wzNumber: string;
      item: ReconciledItem;
      remainingRawQty: number;
      remainingNormQty: number;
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

        if (rawMatch) cand.remainingRawQty = DeterministicMathEngine.roundUnits(cand.remainingRawQty - takeQty);
        else cand.remainingNormQty = DeterministicMathEngine.roundUnits(cand.remainingNormQty - takeQty);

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
      matched_driver_note: matchedDriverNote,
      target_site: targetSite,
      target_site_id: targetSiteId,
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
