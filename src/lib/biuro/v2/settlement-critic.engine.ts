// src/lib/biuro/v2/settlement-critic.engine.ts
//
// Krytyk Rozliczenia 0 zł (100% deterministyczny matematyczny strażnik na końcu Cebuli A2A):
// - Sprawdza salda każdego WZ/Rezerwacji (brak podwójnej alokacji tego samego towaru),
// - Sprawdza limity kwotowe Umów/Zleceń (`agreed_total_net - used_net_amount`, np. Firma Ryszard),
// - Twardo blokuje jakąkolwiek podwyżkę ceny ponad WZ lub przekroczenie limitu Umowy choćby o +0,01 zł,
// - Pilnuje spójności rabatu całej faktury (wykrywa anomalie typu -75% przy reszcie -10%),
// - Decyduje, czy propozycja wymaga 1-kliku Moniki w Messengerze (gdy powstaje nowy mostek między
//   rozbieżnymi nazwami/embeddingami lub pierwsze spięcie pod nową Umowę).

import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import type {
  BiuroGraphNode,
  ProposedBridgeRecord,
  ProposedItemOrContractLink,
} from '@/types/biuro/knowledgeGraph.types';
import {
  DEFAULT_BIURO_MATCHING_POLICY,
  type BiuroMatchingPolicy,
} from '@/types/biuro/matchingPolicy.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

export interface SettlementCriticVerdict {
  approved: boolean;
  hasPriceIncreaseBlock: boolean;
  requiresMonikaOneClickBridge: boolean;
  /** Miękkie uwagi dla Moniki (nie blokują propozycji Mózgu, tylko kierują ją na 1-klik potwierdzenia) */
  softWarningsForMonika: string[];
  errors: string[];
  unmatchedInvoiceLps: number[];
  remainingInvoiceGapNet: number;
  verifiedBridgesToLearn: ProposedBridgeRecord[];
}

export function validateSettlementProposalDeterministic(params: {
  invoiceNode: BiuroGraphNode;
  targetNodes: BiuroGraphNode[];
  proposedLinks: ProposedItemOrContractLink[];
  vendorRule?: VendorNaturalRule | null;
  policy?: BiuroMatchingPolicy;
}): SettlementCriticVerdict {
  const {
    invoiceNode,
    targetNodes,
    proposedLinks,
    vendorRule,
    policy = DEFAULT_BIURO_MATCHING_POLICY,
  } = params;

  const errors: string[] = [];
  const softWarningsForMonika: string[] = [];
  let hasPriceIncreaseBlock = false;
  let requiresMonikaOneClickBridge = false;
  const verifiedBridgesToLearn: ProposedBridgeRecord[] = [];

  const targetById = new Map(targetNodes.map(t => [t.node_id, t]));
  const invItems = invoiceNode.items || [];
  const invItemByLp = new Map(invItems.map(it => [it.lp, it]));

  // Śledzenie wolnych sald w tej symulacji (ochrona przed podwójną alokacją na torze RAW i NORMALIZED!)
  const remainingItemRawQty = new Map<string, number>();
  const remainingItemNormQty = new Map<string, number>();
  const remainingContractNet = new Map<string, number>();

  for (const t of targetNodes) {
    if (t.accounting_group === 'CONTRACT_AGREEMENT') {
      const terms = t.spatial_and_situational_map?.contract_terms;
      const limit = terms?.agreed_total_net ?? t.financial_and_threads_summary?.printed_total_net ?? 0;
      const used = terms?.used_net_amount || 0;
      remainingContractNet.set(t.node_id, Math.max(0, DeterministicMathEngine.roundCurrency(limit - used)));
    } else {
      for (const it of t.items || []) {
        const remRaw = it.billing_allocation_state?.remaining_raw_qty ?? it.raw_from_paper.quantity;
        const remNorm = it.billing_allocation_state?.remaining_norm_qty ?? it.normalized_pesam?.quantity ?? remRaw;
        remainingItemRawQty.set(`${t.node_id}#${it.lp}`, remRaw);
        remainingItemNormQty.set(`${t.node_id}#${it.lp}`, remNorm);
      }
    }
  }

  const allocatedQtyByInvLp = new Map<number, number>();
  const invLpTrackMap = new Map<number, 'RAW' | 'NORMALIZED' | 'CONTRACT'>();
  const observedDiscounts: Array<{ lp: number; pct: number; isHardCodeOrExactRef: boolean }> = [];

  for (const link of proposedLinks) {
    const invItem = invItemByLp.get(link.invoice_item_lp);
    if (!invItem) {
      errors.push(`Propozycja odwołuje się do nieistniejącego wiersza faktury Lp ${link.invoice_item_lp}.`);
      continue;
    }

    const tgtNode = targetById.get(link.target_node_id);
    if (!tgtNode) {
      errors.push(`Brak węzła docelowego ${link.target_node_id} w puli rozliczenia.`);
      continue;
    }

    // Przypadek 1: Spięcie z Umową / Zleceniem (np. Firma Ryszard)
    if (tgtNode.accounting_group === 'CONTRACT_AGREEMENT' || link.track === 'CONTRACT') {
      const remNet = remainingContractNet.get(tgtNode.node_id) ?? 0;
      const neededNet = DeterministicMathEngine.roundCurrency(
        link.allocated_net > 0 ? link.allocated_net : invItem.raw_from_paper.total_net || 0
      );
      const excess = DeterministicMathEngine.roundCurrency(neededNet - remNet);

      // Twarda blokada przekroczenia limitu Umowy nawet o +0.01 zł!
      if (excess >= 0.01) {
        hasPriceIncreaseBlock = true;
        errors.push(
          `BLOKADA UMOWY (+${excess.toFixed(2)} zł): kwota z faktury (${neededNet.toFixed(2)} zł) przekracza pozostały limit umowy „${tgtNode.parties_and_site_context?.document_number || tgtNode.node_id}” (${remNet.toFixed(2)} zł).`
        );
        continue;
      }

      remainingContractNet.set(
        tgtNode.node_id,
        Math.max(0, DeterministicMathEngine.roundCurrency(remNet - neededNet))
      );
      allocatedQtyByInvLp.set(
        link.invoice_item_lp,
        (allocatedQtyByInvLp.get(link.invoice_item_lp) || 0) + link.allocated_qty
      );

      if (link.match_reason !== 'LEARNED_BRIDGE') {
        requiresMonikaOneClickBridge = true;
        const terms = tgtNode.spatial_and_situational_map?.contract_terms;
        verifiedBridgesToLearn.push({
          vendorNip: invoiceNode.vendor_nip || '',
          invoiceDocId: invoiceNode.origin_and_file.source_doc_id,
          invoiceNodeId: invoiceNode.node_id,
          invoiceItemLp: invItem.lp,
          invoiceRawName: invItem.raw_from_paper.raw_name,
          targetNodeId: tgtNode.node_id,
          targetDocId: tgtNode.origin_and_file.source_doc_id,
          targetItemLp: null,
          targetRawName:
            terms?.scope_description ||
            tgtNode.accounting_classification.raw_document_title ||
            'Umowa',
          allocatedQty: link.allocated_qty,
          allocatedNet: neededNet,
          track: 'CONTRACT',
          bridgeKind: 'SERVICE_TO_CONTRACT',
          webSearchProof: link.web_search_proof || null,
        });
      }
      continue;
    }

    // Przypadek 2: Spięcie z pozycją WZ / Rezerwacji
    if (link.target_item_lp == null) {
      errors.push(`Brak numeru pozycji target_item_lp dla dokumentu ${tgtNode.node_id}.`);
      continue;
    }

    const tgtItem = tgtNode.items.find(it => it.lp === link.target_item_lp);
    if (!tgtItem) {
      errors.push(`Nie znaleziono pozycji Lp ${link.target_item_lp} w dokumencie ${tgtNode.node_id}.`);
      continue;
    }

    // Reguła Moniki (np. CMB = REQUIRE_WZ_REF) to priorytet dla zielonego automatu, a NIE ślepa blokada!
    // Jeśli brakuje WZ o tym numerze, ale w Grafie jest dokument zastępczy (np. CMR albo potwierdzenie
    // odbioru 30 palet pustaków przez kierownika) o zgodnej ilości i cenie FV <= CMR -> przepuszczamy
    // propozycję Mózgu na 1-klik do Moniki z wyraźną notatką zamiast ją odrzucać.
    let matchedByExplicitWzRef = false;
    if (
      vendorRule?.wz_mode === 'REQUIRE_WZ_REF' &&
      (invoiceNode.parties_and_site_context?.referenced_wz_numbers?.length || 0) > 0
    ) {
      const tgtNo = (tgtNode.parties_and_site_context?.document_number || '').toLowerCase();
      const refs = (invoiceNode.parties_and_site_context?.referenced_wz_numbers || []).map(r => r.toLowerCase());
      matchedByExplicitWzRef = Boolean(tgtNo && refs.some(r => r.includes(tgtNo) || tgtNo.includes(r)));
      if (!matchedByExplicitWzRef) {
        requiresMonikaOneClickBridge = true;
        softWarningsForMonika.push(
          `Brak WZ o numerze z faktury (${invoiceNode.parties_and_site_context?.referenced_wz_numbers?.join(', ')}), ale dopasowano dokument zastępczy „${tgtNode.accounting_classification.raw_document_title || tgtNo || tgtNode.node_id}” (zgodna ilość, towar i cena FV <= dokument) — wymaga potwierdzenia 1 klikiem.`
        );
      }
    }

    // Kontrola wolnego salda ilości (brak podwójnej alokacji! Obsługuje RAW oraz NORMALIZED)
    const poolKey = `${tgtNode.node_id}#${tgtItem.lp}`;
    const isNormTrack = link.track === 'NORMALIZED';
    const remQty = isNormTrack
      ? remainingItemNormQty.get(poolKey) ?? 0
      : remainingItemRawQty.get(poolKey) ?? 0;
    if (link.allocated_qty <= 0 || link.allocated_qty > remQty + 0.001) {
      errors.push(
        `Podwójna alokacja lub brak wolnego salda (${isNormTrack ? 'tor NORMALIZED' : 'tor RAW'}) na ${tgtNode.parties_and_site_context?.document_number || tgtNode.node_id} poz. ${tgtItem.lp}: żądano ${link.allocated_qty}, dostępne ${remQty}.`
      );
      continue;
    }

    // Twarda blokada podwyżki ceny nawet o +0.01 zł!
    const invPrice =
      link.track === 'NORMALIZED'
        ? invItem.normalized_pesam.unit_price_net
        : invItem.raw_from_paper.unit_price_net;
    const wzPrice =
      link.track === 'NORMALIZED'
        ? tgtItem.normalized_pesam.unit_price_net
        : tgtItem.raw_from_paper.unit_price_net;

    if (typeof invPrice === 'number' && typeof wzPrice === 'number' && wzPrice > 0) {
      const priceDiff = DeterministicMathEngine.roundCurrency(invPrice - wzPrice);
      const maxAllowedIncreasePct = policy.ksef_reconciliation_rules?.max_price_variance_pct ?? 0;
      const variance = DeterministicMathEngine.calculatePriceVariance({
        priceWz: wzPrice,
        priceKsef: invPrice,
      });

      if (priceDiff >= 0.01 && variance.variancePct > maxAllowedIncreasePct) {
        hasPriceIncreaseBlock = true;
        errors.push(
          `BLOKADA CENY (+${priceDiff.toFixed(2)} zł / +${variance.variancePct}%): na FV poz. ${invItem.lp} „${invItem.raw_from_paper.raw_name}” cena ${invPrice.toFixed(2)} zł > WZ ${wzPrice.toFixed(2)} zł.`
        );
        continue;
      }

      observedDiscounts.push({
        lp: invItem.lp,
        pct: variance.variancePct,
        isHardCodeOrExactRef:
          link.match_reason === 'GTIN_EXACT' ||
          (matchedByExplicitWzRef && link.match_reason === 'EXACT_WZ_REF_AND_NAME'),
      });
    }

    // Odejmij saldo w symulacji na obu torach (proporcjonalnie między RAW i NORMALIZED)
    const curRaw = remainingItemRawQty.get(poolKey) ?? 0;
    const curNorm = remainingItemNormQty.get(poolKey) ?? 0;
    const tgtRawTotal = tgtItem.raw_from_paper.quantity || 0;
    const tgtNormTotal = tgtItem.normalized_pesam?.quantity || tgtRawTotal;
    const normPerRaw = tgtRawTotal > 0 && tgtNormTotal > 0 ? tgtNormTotal / tgtRawTotal : 1;

    if (isNormTrack) {
      const nextNorm = Math.max(0, DeterministicMathEngine.roundUnits(curNorm - link.allocated_qty));
      const rawDelta = normPerRaw > 0 ? link.allocated_qty / normPerRaw : link.allocated_qty;
      const nextRaw = Math.max(0, DeterministicMathEngine.roundUnits(curRaw - rawDelta));
      remainingItemNormQty.set(poolKey, nextNorm);
      remainingItemRawQty.set(poolKey, nextRaw);
    } else {
      const nextRaw = Math.max(0, DeterministicMathEngine.roundUnits(curRaw - link.allocated_qty));
      const normDelta = link.allocated_qty * normPerRaw;
      const nextNorm = Math.max(0, DeterministicMathEngine.roundUnits(curNorm - normDelta));
      remainingItemRawQty.set(poolKey, nextRaw);
      remainingItemNormQty.set(poolKey, nextNorm);
    }

    invLpTrackMap.set(link.invoice_item_lp, link.track);
    allocatedQtyByInvLp.set(
      link.invoice_item_lp,
      DeterministicMathEngine.roundUnits((allocatedQtyByInvLp.get(link.invoice_item_lp) || 0) + link.allocated_qty)
    );

    // Czy to nowe połączenie semantyczne/eliminacyjne albo dokument zastępczy (np. CMR zamiast WZ w CMB)?
    if (
      link.match_reason === 'ELIMINATION_AND_MATH' ||
      link.match_reason === 'WEB_VERIFIED_SEMANTIC' ||
      (vendorRule?.wz_mode === 'REQUIRE_WZ_REF' && !matchedByExplicitWzRef)
    ) {
      requiresMonikaOneClickBridge = true;
      verifiedBridgesToLearn.push({
        vendorNip: invoiceNode.vendor_nip || '',
        invoiceDocId: invoiceNode.origin_and_file.source_doc_id,
        invoiceNodeId: invoiceNode.node_id,
        invoiceItemLp: invItem.lp,
        invoiceRawName: invItem.raw_from_paper.raw_name,
        targetNodeId: tgtNode.node_id,
        targetDocId: tgtNode.origin_and_file.source_doc_id,
        targetItemLp: tgtItem.lp,
        targetRawName: tgtItem.raw_from_paper.raw_name,
        allocatedQty: link.allocated_qty,
        allocatedNet:
          link.allocated_net > 0 ? link.allocated_net : invItem.raw_from_paper.total_net || 0,
        track: link.track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW',
        bridgeKind: 'MATERIAL_ITEM_ALIAS',
        webSearchProof: link.web_search_proof || null,
      });
    }
  }

  // Kontrola wybiórczego rabatu na pojedynczej pozycji:
  // - Dla twardych spięć (GTIN lub nr WZ + dokładna nazwa w CMB): przepuszczamy bez blokady (FV <= WZ).
  // - Dla pozostałych dopasowań: NIE odrzucamy propozycji Mózgu jako błędu (żeby nie zniknęła!),
  //   tylko kierujemy na 1-klik potwierdzenia Moniki z wyraźnym ostrzeżeniem.
  if (observedDiscounts.length >= 3) {
    const sortedPct = observedDiscounts.map(d => d.pct).sort((a, b) => a - b);
    const medianPct = sortedPct[Math.floor(sortedPct.length / 2)];
    const anomalyThreshold = policy.ksef_reconciliation_rules?.max_standalone_discount_pct ?? 25;
    const outlierDeviationPp = policy.ksef_reconciliation_rules?.discount_outlier_deviation_pp ?? 18;
    for (const d of observedDiscounts) {
      if (!d.isHardCodeOrExactRef && d.pct < -anomalyThreshold && Math.abs(d.pct - medianPct) > outlierDeviationPp) {
        requiresMonikaOneClickBridge = true;
        softWarningsForMonika.push(
          `Wybiórczy większy rabat w poz. ${d.lp} (${d.pct}% przy medianie faktury ${medianPct}%) — sprawdź 1 klikiem, czy jednostka/opakowanie się zgadza.`
        );
      }
    }
  }

  const unmatchedInvoiceLps: number[] = [];
  let remainingInvoiceGapNet = 0;
  for (const invItem of invItems) {
    const allocQty = allocatedQtyByInvLp.get(invItem.lp) || 0;
    const trackUsed = invLpTrackMap.get(invItem.lp);
    const expectedInvQty =
      trackUsed === 'NORMALIZED' && invItem.normalized_pesam?.quantity > 0
        ? invItem.normalized_pesam.quantity
        : invItem.raw_from_paper.quantity;

    if (allocQty + 0.001 < expectedInvQty) {
      unmatchedInvoiceLps.push(invItem.lp);
      const ratio =
        expectedInvQty > 0
          ? (expectedInvQty - allocQty) / expectedInvQty
          : 1;
      remainingInvoiceGapNet = DeterministicMathEngine.roundCurrency(
        remainingInvoiceGapNet + (invItem.raw_from_paper.total_net || 0) * ratio
      );
    }
  }

  const approved = errors.length === 0 && !hasPriceIncreaseBlock && unmatchedInvoiceLps.length === 0;

  return {
    approved,
    hasPriceIncreaseBlock,
    requiresMonikaOneClickBridge,
    softWarningsForMonika,
    errors,
    unmatchedInvoiceLps,
    remainingInvoiceGapNet,
    verifiedBridgesToLearn,
  };
}
