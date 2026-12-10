// src/tests/biuro-v2-graph-reconciliation.test.ts
//
// Kompletny zestaw testów jednostkowych i integracyjnych dla Trybu Alternatywnego V2:
// 1. Walidacja sumy kontrolnej GTIN/EAN (GS1 mod 10) i ekstrakcja wymiarów.
// 2. Odporność na pomyłkę kafelka kierownika (hasStrongInvoiceOrContractContentSignals).
// 3. Autoklasyfikator Grupy Księgowej (CERTAIN vs szara strefa EITHER_OR_ASK_MONIKA z 2 opcjami).
// 4. Słownik aliasów budów per NIP z WZ kierowców ("TC", "ściana na Stomilu" -> podpowiedź na FV "STOMIL").
// 5. Scenariusz Ogrodnik 9/10 + proces eliminacji "Diva 10x100" <-> "Kołek rozp. Fischer 10x100"
//    + zapis trwałego Mostka Embeddingów (2. faktura spina się już w Warstwie 0 zł!).
// 6. Scenariusz Pierścienia Kontrahenta "Firma Ryszard" (Umowa bez kodu budowy i bez WZ)
//    + twarda blokada przekroczenia limitu umowy nawet o +0,01 zł.
// 7. Twarda blokada podwyżki ceny na WZ (+0,01 zł) oraz blokada podwójnej alokacji.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractDimensionsTokens,
  validateGtinChecksum,
} from '@/lib/biuro/normalization/gtin-validator';
import {
  hasStrongInvoiceOrContractContentSignals,
  resolveDocKindFromModes,
} from '@/lib/biuro/doc-kind-resolver';
import { classifyAccountingGroupV2 } from '@/lib/biuro/v2/accounting-group-classifier';
import {
  matchInvoicePhraseAgainstVendorAliases,
  normalizeVendorSitePhrase,
} from '@/lib/biuro/vendor-site-aliases.service';
import { computeDeterministicEdgesBetweenInvoiceAndTargets } from '@/lib/biuro/graph/graph-thread-builder';
import { runBiuroPreReconcilerWorker } from '@/lib/biuro/v2/biuro-a2a-workers';
import { validateSettlementProposalDeterministic } from '@/lib/biuro/v2/settlement-critic.engine';
import { auditDocumentSumAndLocateSuspectLps } from '@/lib/biuro/v2/document-sum-auditor';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
  BiuroGraphNode,
  GraphNodeItem,
  VendorEmbeddingBridge,
  VendorSiteAliasRecord,
} from '@/types/biuro/knowledgeGraph.types';

function makeGraphItem(params: {
  lp: number;
  name: string;
  qty: number;
  unit?: string;
  price: number;
  gtin?: string | null;
  dim?: string | null;
  embedding?: number[];
}): GraphNodeItem {
  const total = Math.round(params.qty * params.price * 100) / 100;
  return {
    lp: params.lp,
    raw_from_paper: {
      raw_name: params.name,
      gtin: params.gtin ?? null,
      gtin_checksum_valid: params.gtin ? validateGtinChecksum(params.gtin).valid : null,
      quantity: params.qty,
      unit: params.unit || 'op.',
      unit_price_net: params.price,
      total_net: total,
      vat_rate: 23,
    },
    normalized_pesam: {
      standard_name: params.name,
      quantity: params.qty,
      unit: params.unit || 'op.',
      unit_price_net: params.price,
      total_net: total,
      conversion_formula: '1:1',
    },
    semantic_and_context: {
      contextual_meaning_pl: null,
      category: 'zamocowania',
      brand_or_model: null,
      dimensions_normalized: params.dim ?? extractDimensionsTokens(params.name),
      pack_qty: null,
      pack_unit: null,
      ...(params.embedding ? { embedding_256d: params.embedding } : {}),
    },
    zero_cost_math_audit: {
      row_math_ok: true,
      formula_checked: `${params.qty} * ${params.price.toFixed(2)} = ${total.toFixed(2)}`,
      blind_reocr_repaired: false,
    },
    billing_allocation_state: {
      billed_raw_qty: 0,
      remaining_raw_qty: params.qty,
      remaining_norm_qty: params.qty,
      invoice_allocations: [],
    },
  };
}

function makeGraphNode(params: {
  nodeId: string;
  group: BiuroGraphNode['accounting_group'];
  docNo: string;
  nip: string;
  siteId?: string | null;
  siteName?: string | null;
  items: GraphNodeItem[];
  contractLimit?: number;
  contractScope?: string;
  docEmbedding?: number[];
}): BiuroGraphNode {
  const sum = Math.round(params.items.reduce((s, i) => s + (i.raw_from_paper.total_net || 0), 0) * 100) / 100;
  const totalNet = params.contractLimit ?? sum;
  return {
    node_id: params.nodeId,
    schema_version: '2.0',
    enrichment_status: 'ENRICHED_V2',
    updated_at: '2026-12-09T22:00:00.000Z',
    vendor_nip: params.nip,
    resolved_site_id: params.siteId ?? null,
    accounting_group: params.group,
    billing_status: 'OPEN',
    detected_categories: ['zamocowania'],
    origin_and_file: {
      source_collection: params.group === 'WZ_DELIVERY' ? 'reconciled_deliveries' : 'reconciled_invoices',
      source_doc_id: params.nodeId,
      source_origin: 'BIURO_UPLOAD',
      files: { preview_storage_path: null, mime_type: 'application/pdf' },
    },
    accounting_classification: {
      group: params.group,
      raw_document_title: params.group === 'CONTRACT_AGREEMENT' ? 'Umowa o roboty budowlane' : params.group,
      is_paper_from_field: false,
      certainty: 'CERTAIN',
      asked_monika: false,
      evidence_summary_pl: 'Test fixture',
      payment_signals: {},
    },
    parties_and_site_context: {
      document_number: params.docNo,
      document_number_tokens: [],
      issue_date: '2026-12-09',
      referenced_wz_numbers: [],
      vendor: {
        nip: params.nip,
        nip_checksum_valid: true,
        ocr_raw_name: 'Test Vendor',
        canonical_name: 'Test Vendor',
      },
      buyer: { nip: '8730000000', name: 'PESAM' },
      site_resolution: {
        declared_site_id: params.siteId ?? null,
        declared_site_name: params.siteName ?? null,
        declared_by_role: params.siteId ? 'MANAGER_APP_PICKER' : 'NONE',
        printed_site_hint_on_paper: params.siteName ?? null,
        has_site_conflict: false,
      },
    },
    spatial_and_situational_map: {
      spatial_map_summary: 'Test map',
      table_header_row0: ['Lp', 'Nazwa', 'Ilość', 'J.m.', 'Cena netto', 'Wartość netto'],
      outside_table_observations: [],
      contract_terms:
        params.group === 'CONTRACT_AGREEMENT'
          ? {
              scope_description: params.contractScope || 'Wykonanie zbrojenia na budowie',
              agreed_total_net: params.contractLimit ?? 15000,
              used_net_amount: 0,
            }
          : null,
      ...(params.docEmbedding ? { doc_summary_embedding_256d: params.docEmbedding } : {}),
    },
    items: params.items,
    financial_and_threads_summary: {
      currency: 'PLN',
      calculated_total_net: totalNet,
      printed_total_net: totalNet,
      open_unbilled_net: totalNet,
      billing_status: 'OPEN',
      linked_threads_preview: { known_vendor_bridges_applicable: [] },
    },
  };
}

test('V2.1: Walidator GTIN/EAN wykrywa brakującą cyfrę i przestawione cyfry', () => {
  const validEan = validateGtinChecksum('5906150390525');
  assert.equal(validEan.valid, true);
  assert.equal(validEan.normalized, '5906150390525');

  // Ucięta 13. cyfra z testu na prawdziwej fakturze FA/3061/2026/D (12 znaków z błędną sumą)
  const truncated = validateGtinChecksum('590150390525');
  assert.equal(truncated.valid, false);

  // Przestawione cyfry w EAN-13
  const swapped = validateGtinChecksum('5906150390552');
  assert.equal(swapped.valid, false);

  assert.equal(extractDimensionsTokens('Diva 10x100'), '10x100');
  assert.equal(extractDimensionsTokens('Kołek rozp. Fischer SX Ø10×100 mm'), '10x100');
});

test('V2.2: Pomyłkowe kliknięcie kafelka WZ przez kierownika nie nadpisuje faktury przelewowej', () => {
  const paperInvoicePayload: CanonicalIngestPayload = {
    meta: {
      ingest_id: 'ING-TEST-1',
      timestamp: '2026-12-09T20:00:00Z',
      source_type: 'SCAN_VISION',
      processed_by_agent: 'Agent-Vision',
      fallback_occurred: false,
      cost_usd: 0.001,
      confidence_score: 0.95,
      execution_time_ms: 1100,
    },
    document: {
      type: 'FAKTURA',
      raw_document_title: 'Faktura VAT',
      number: 'FV/120/12/2026',
      issue_date: '2026-12-09',
      seller: { name: 'Ogrodnik Sp. z o.o.', nip: '8722410651' },
      buyer: { name: 'PESAM', nip: '8730000000' },
      target_site_hint: 'Tuchów',
      payment_signals: {
        has_amount_due_label: true,
        payment_method: 'TRANSFER',
        has_bank_account_iban: true,
        has_vat_rate_breakdown: true,
      },
    },
    items: [
      {
        lp: 1,
        raw_name: 'Cement 25kg',
        quantity: 10,
        raw_unit: 'szt',
        unit_price_net: 25,
        total_net: 250,
        vat_rate: 23,
      },
    ],
    totals: { total_net: 250, total_vat: 57.5, total_gross: 307.5, currency: 'PLN' },
  };

  const check = hasStrongInvoiceOrContractContentSignals(paperInvoicePayload);
  assert.equal(check.overrideType, 'FAKTURA');

  const resolvedKind = resolveDocKindFromModes({
    payload: paperInvoicePayload,
    driverSubmissionMode: 'WZ', // Kierownik pomylił się i kliknął kafelek WZ!
  });
  assert.notEqual(resolvedKind, 'WZ');
  assert.equal(resolvedKind, 'FAKTURA_BEZ_WZ');
});

test('V2.3: Autoklasyfikator rozpoznaje pewne dokumenty i pyta Monikę wyłącznie w szarej strefie (2 opcje)', () => {
  // Przypadek A: Faktura przelewowa + otwarte WZ w bazie -> CERTAIN FINAL_INVOICE_FOR_WZ
  const certainFinal = classifyAccountingGroupV2({
    rawDocType: 'FAKTURA',
    rawDocTitle: 'Faktura VAT',
    sourceOrigin: 'DRIVER_APP',
    hasKsefId: false,
    referencedWzNumbers: [],
    paymentSignals: {
      has_amount_due_label: true,
      amount_due_gross: 1283.91,
      payment_method: 'TRANSFER',
      has_bank_account_iban: true,
      has_vat_rate_breakdown: true,
    },
    hasContractTerms: false,
    openVendorDeliveriesCount: 2,
    openVendorContractsCount: 0,
  });
  assert.equal(certainFinal.certainty, 'CERTAIN');
  assert.equal(certainFinal.group, 'FINAL_INVOICE_FOR_WZ');
  assert.equal(certainFinal.is_paper_from_field, true);

  // Przypadek B: Faktura przelewowa bez nr WZ i bez otwartych WZ/Umów -> EITHER_OR_ASK_MONIKA (dokładnie 2 opcje!)
  const grayArea = classifyAccountingGroupV2({
    rawDocType: 'FAKTURA',
    rawDocTitle: 'Faktura VAT',
    sourceOrigin: 'BIURO_UPLOAD',
    hasKsefId: false,
    referencedWzNumbers: [],
    paymentSignals: {
      has_amount_due_label: true,
      payment_method: 'TRANSFER',
      has_bank_account_iban: true,
      has_vat_rate_breakdown: true,
    },
    hasContractTerms: false,
    openVendorDeliveriesCount: 0,
    openVendorContractsCount: 0,
  });
  assert.equal(grayArea.certainty, 'EITHER_OR_ASK_MONIKA');
  assert.equal(grayArea.either_or_choices?.length, 2);

  // Przypadek C: Zwykła WZ z podpisami -> CERTAIN WZ_DELIVERY
  const certainWz = classifyAccountingGroupV2({
    rawDocType: 'WZ',
    rawDocTitle: 'Wydanie zewnętrzne',
    sourceOrigin: 'DRIVER_APP',
    hasKsefId: false,
    referencedWzNumbers: [],
    paymentSignals: { has_release_signatures: true },
    hasContractTerms: false,
    openVendorDeliveriesCount: 0,
    openVendorContractsCount: 0,
  });
  assert.equal(certainWz.certainty, 'CERTAIN');
  assert.equal(certainWz.group, 'WZ_DELIVERY');
});

test('V2.4: Aliasy z WZ kierowców ("TC", "ściana na Stomilu") podpowiadają budowę na Fakturze Końcowej ("STOMIL")', () => {
  assert.equal(normalizeVendorSitePhrase('TC'), 'TC'); // krótkie 2-znakowe kody per NIP są obsługiwane!

  const learnedFromDrivers: VendorSiteAliasRecord[] = [
    {
      id: '8722410651__TC',
      vendor_nip: '8722410651',
      raw_vendor_phrase: 'TC',
      canonical_phrase: 'TC',
      target_site_id: 'site_debica_hb400',
      target_site_name: 'Dębica Ściana HB 400',
      source: 'LEARNED_FROM_DRIVER_WZ',
      confirmed_by_biuro: false,
      evidence_wz_numbers: ['WZP/1/2026'],
      usage_count: 2,
      updated_at: '2026-12-09T20:00:00Z',
    },
    {
      id: '8722410651__SCIANA_NA_STOMILU',
      vendor_nip: '8722410651',
      raw_vendor_phrase: 'ściana na Stomilu',
      canonical_phrase: 'SCIANA NA STOMILU',
      target_site_id: 'site_debica_hb400',
      target_site_name: 'Dębica Ściana HB 400',
      source: 'LEARNED_FROM_DRIVER_WZ',
      confirmed_by_biuro: false,
      evidence_wz_numbers: ['WZP/2/2026'],
      usage_count: 3,
      updated_at: '2026-12-09T20:05:00Z',
    },
  ];

  // Faktura Końcowa dostawcy przychodzi z opisem "STOMIL" -> podpowiedź z WZ kierowców!
  const matchStomil = matchInvoicePhraseAgainstVendorAliases('STOMIL', learnedFromDrivers);
  assert.equal(matchStomil.status, 'SUGGESTED_FROM_DRIVER_WZ');
  assert.equal(matchStomil.record?.target_site_id, 'site_debica_hb400');

  // Faktura Końcowa z kodem "TC" -> również podpowiedź dla tego samego dostawcy
  const matchTc = matchInvoicePhraseAgainstVendorAliases('TC', learnedFromDrivers);
  assert.equal(matchTc.status, 'SUGGESTED_FROM_DRIVER_WZ');
  assert.equal(matchTc.record?.target_site_id, 'site_debica_hb400');
});

test('V2.5: Ogrodnik 9/10 + eliminacja Diva 10x100 <-> Kołek Fischer + trwały mostek na kolejną fakturę', () => {
  const nip = '8722410651';
  const wzItems: GraphNodeItem[] = [];
  const invItems: GraphNodeItem[] = [];

  // 9 zgodnych pozycji (z równym rabatem -10% na fakturze)
  for (let i = 1; i <= 9; i++) {
    wzItems.push(makeGraphItem({ lp: i, name: `Wkręt montażowy 6x${50 + i * 10}`, qty: 10, price: 20.0 }));
    invItems.push(makeGraphItem({ lp: i, name: `Wkręt montażowy 6x${50 + i * 10}`, qty: 10, price: 18.0 }));
  }

  // 10. pozycja: sprzeczne nazwy i rozbieżne embeddingi, ale ta sama ilość (5), wymiar 10x100 i rabat -10% (40.50 vs 45.00)!
  wzItems.push(
    makeGraphItem({
      lp: 10,
      name: 'Kołek rozp. Fischer 10x100',
      qty: 5,
      price: 45.0,
      embedding: [1, 0, 0, 0],
    })
  );
  invItems.push(
    makeGraphItem({
      lp: 10,
      name: 'Diva 10x100',
      qty: 5,
      price: 40.5,
      embedding: [0, 1, 0, 0], // celowo ortogonalny/sprzeczny embedding (cosine = 0)!
    })
  );

  const wzNode = makeGraphNode({
    nodeId: 'GN_DEL_WZ44',
    group: 'WZ_DELIVERY',
    docNo: 'WZ/44/2026',
    nip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: wzItems,
  });

  const invNode = makeGraphNode({
    nodeId: 'GN_INV_FV3061',
    group: 'FINAL_INVOICE_FOR_WZ',
    docNo: 'FA/3061/2026/D',
    nip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: invItems,
  });

  // PRZEBIEG 1 (przed zapisaniem mostka): Warstwa 0 zł spina 9/10 i wyłania 10. parę jako kandydata eliminacji (-10%!)
  const pre1 = runBiuroPreReconcilerWorker({
    invoiceNode: invNode,
    twoRingTargets: [wzNode],
    bridges: [],
  });
  assert.equal(pre1.matchedRatio, '9/10');
  assert.equal(pre1.medianMatchedDiscountPct, -10);
  assert.deepEqual(pre1.unmatchedInvoiceLps, [10]);
  assert.equal(pre1.eliminationCandidates.length, 1);
  assert.equal(pre1.eliminationCandidates[0].targetName, 'Kołek rozp. Fischer 10x100');
  assert.equal(pre1.eliminationCandidates[0].matchesConsistentDiscount, true);

  // Krytyk 0 zł akceptuje propozycję Mózgu dla 10. pozycji, ale wymaga 1-kliku Moniki i buduje mostek do zapisu
  const critic1 = validateSettlementProposalDeterministic({
    invoiceNode: invNode,
    targetNodes: [wzNode],
    proposedLinks: [
      ...pre1.deterministicLinks,
      {
        invoice_item_lp: 10,
        target_node_id: wzNode.node_id,
        target_item_lp: 10,
        allocated_qty: 5,
        allocated_net: 202.5,
        track: 'RAW',
        match_reason: 'WEB_VERIFIED_SEMANTIC',
        web_search_proof: 'Diva 10x100 to kołek rozporowy 10x100',
      },
    ],
  });
  assert.equal(critic1.approved, true);
  assert.equal(critic1.requiresMonikaOneClickBridge, true);
  assert.equal(critic1.verifiedBridgesToLearn.length, 1);

  // PRZEBIEG 2 (po zapisaniu trwałego mostka przez Monikę): kolejna faktura spina się 10/10 w Warstwie 0 zł!
  const savedBridge: VendorEmbeddingBridge = {
    id: '8722410651__DIVA_10X100__KOLEK_ROZP_FISCHER_10X100',
    vendor_nip: nip,
    invoice_raw_name: 'Diva 10x100',
    invoice_clean_key: 'DIVA_10X100',
    invoice_embedding_256d: [0, 1, 0, 0],
    target_raw_name: 'Kołek rozp. Fischer 10x100',
    target_clean_key: 'KOLEK_ROZP_FISCHER_10X100',
    target_embedding_256d: [1, 0, 0, 0],
    bridge_kind: 'MATERIAL_ITEM_ALIAS',
    approved_by: 'MONIKA_ONE_CLICK',
    usage_count: 1,
    created_at: '2026-12-09T22:00:00Z',
    updated_at: '2026-12-09T22:00:00Z',
  };

  const pre2 = runBiuroPreReconcilerWorker({
    invoiceNode: invNode,
    twoRingTargets: [wzNode],
    bridges: [savedBridge],
  });
  assert.equal(pre2.matchedRatio, '10/10');
  assert.equal(pre2.unmatchedInvoiceLps.length, 0);

  const critic2 = validateSettlementProposalDeterministic({
    invoiceNode: invNode,
    targetNodes: [wzNode],
    proposedLinks: pre2.deterministicLinks,
  });
  assert.equal(critic2.approved, true);
  assert.equal(critic2.requiresMonikaOneClickBridge, false); // Zielony automat 0 zł!
});

test('V2.6: Pierścień Kontrahenta „Firma Ryszard” — Umowa bez kodu budowy i twarda blokada +0,01 zł', () => {
  const ryszardNip = '6851234567';
  const contractNode = makeGraphNode({
    nodeId: 'GN_CON_RYSZARD_1',
    group: 'CONTRACT_AGREEMENT',
    docNo: 'UMOWA/ZBR/2026',
    nip: ryszardNip,
    siteId: null, // Brak wpisanego kodu budowy na umowie!
    items: [],
    contractLimit: 15000.0,
    contractScope: 'Wykonanie zbrojenia stropu — Firma Ryszard',
    docEmbedding: [0.8, 0.6, 0, 0],
  });

  const okInvoiceNode = makeGraphNode({
    nodeId: 'GN_INV_RYSZARD_OK',
    group: 'DIRECT_INVOICE_NO_WZ',
    docNo: 'FV/RYSZARD/1',
    nip: ryszardNip,
    siteId: 'site_tuchow',
    items: [makeGraphItem({ lp: 1, name: 'Roboty zbrojarskie wg umowy', qty: 1, unit: 'usł', price: 15000.0 })],
    docEmbedding: [0.81, 0.59, 0, 0],
  });

  const edges = computeDeterministicEdgesBetweenInvoiceAndTargets({
    invoiceNode: okInvoiceNode,
    candidateTargets: [contractNode],
    bridges: [],
  });
  assert.equal(edges.length, 1);
  assert.equal(edges[0].edge_kind, 'CONTRACT_SCOPE_AND_AMOUNT');
  assert.equal(edges[0].math_facts.is_price_increase, false);

  const okVerdict = validateSettlementProposalDeterministic({
    invoiceNode: okInvoiceNode,
    targetNodes: [contractNode],
    proposedLinks: [
      {
        invoice_item_lp: 1,
        target_node_id: contractNode.node_id,
        target_item_lp: null,
        allocated_qty: 1,
        allocated_net: 15000.0,
        track: 'CONTRACT',
        match_reason: 'CONTRACT_SCOPE_MATCH',
      },
    ],
  });
  assert.equal(okVerdict.approved, true);
  assert.equal(okVerdict.hasPriceIncreaseBlock, false);

  // Przekroczenie limitu umowy Ryszarda o zaledwie +0,01 zł -> TWARDA BLOKADA!
  const overInvoiceNode = makeGraphNode({
    nodeId: 'GN_INV_RYSZARD_OVER',
    group: 'DIRECT_INVOICE_NO_WZ',
    docNo: 'FV/RYSZARD/2',
    nip: ryszardNip,
    siteId: 'site_tuchow',
    items: [makeGraphItem({ lp: 1, name: 'Roboty zbrojarskie wg umowy', qty: 1, unit: 'usł', price: 15000.01 })],
    docEmbedding: [0.81, 0.59, 0, 0],
  });

  const blockedVerdict = validateSettlementProposalDeterministic({
    invoiceNode: overInvoiceNode,
    targetNodes: [contractNode],
    proposedLinks: [
      {
        invoice_item_lp: 1,
        target_node_id: contractNode.node_id,
        target_item_lp: null,
        allocated_qty: 1,
        allocated_net: 15000.01,
        track: 'CONTRACT',
        match_reason: 'CONTRACT_SCOPE_MATCH',
      },
    ],
  });
  assert.equal(blockedVerdict.approved, false);
  assert.equal(blockedVerdict.hasPriceIncreaseBlock, true);
});

test('V2.7: Krytyk sumy dokumentu wyłapuje spójny wewnętrznie błąd poz. 15 (2×11,98=23,96 vs wydruk 1 283,91 zł)', () => {
  // Realny przypadek z FA/3061/2026/D (Ogrodnik): str. 1 = 1140,28 zł, str. 2 poz. 10..16 z błędną poz. 15 (23,96 zamiast 11,98)
  const itemsWithBadRow15 = [
    { lp: 1, quantity: 1, unit_price_net: 1140.28, total_net: 1140.28 },
    { lp: 10, quantity: 1, unit_price_net: 8.5, total_net: 8.5 },
    { lp: 11, quantity: 1, unit_price_net: 7.58, total_net: 7.58 },
    { lp: 12, quantity: 1, unit_price_net: 29.28, total_net: 29.28 },
    { lp: 13, quantity: 1, unit_price_net: 46.2, total_net: 46.2 },
    { lp: 14, quantity: 1, unit_price_net: 27.03, total_net: 27.03 },
    { lp: 15, quantity: 2, unit_price_net: 11.98, total_net: 23.96 }, // wewnętrznie spójne 2 * 11.98 = 23.96!
    { lp: 16, quantity: 1, unit_price_net: 13.06, total_net: 13.06 },
  ];

  const auditBefore = auditDocumentSumAndLocateSuspectLps({
    items: itemsWithBadRow15,
    printedTotalNet: 1283.91,
  });

  assert.equal(auditBefore.hasDocumentSumMismatch, true);
  assert.equal(auditBefore.calculatedTotalNet, 1295.89);
  assert.equal(auditBefore.deltaPln, 11.98);
  assert.deepEqual(auditBefore.matchedByDeltaPriceLps, [15]);
  assert.deepEqual(auditBefore.suspectLps, [15]);

  // Po naprawie Ślepym Re-OCR z Wierszem 0 (poz. 15 -> 1 * 11.98 = 11.98):
  const itemsRepaired = itemsWithBadRow15.map(it =>
    it.lp === 15 ? { ...it, quantity: 1, total_net: 11.98 } : it
  );
  const auditAfter = auditDocumentSumAndLocateSuspectLps({
    items: itemsRepaired,
    printedTotalNet: 1283.91,
  });
  assert.equal(auditAfter.hasDocumentSumMismatch, false);
  assert.equal(auditAfter.calculatedTotalNet, 1283.91);
  assert.equal(auditAfter.deltaPln, 0);

  // Również drobna 3-groszowa literówka OCR (10,71 zamiast 10,74 -> delta -0,03 zł) MUSI zostać wykryta (>= 0,01 zł)!
  const minorTypoAudit = auditDocumentSumAndLocateSuspectLps({
    items: [
      { lp: 1, quantity: 1, unit_price_net: 100.0, total_net: 100.0 },
      { lp: 2, quantity: 1, unit_price_net: 10.71, total_net: 10.71 },
    ],
    printedTotalNet: 110.74,
  });
  assert.equal(minorTypoAudit.hasDocumentSumMismatch, true);
  assert.equal(minorTypoAudit.deltaPln, -0.03);
  assert.equal(minorTypoAudit.suspectLps.length > 0, true);
});

test('V2.8: CMB (REQUIRE_WZ_REF) + brak WZ w bazie, ale jest CMR/potwierdzenie 30 palet pustaków z rabatem -> nie blokuje, kieruje na 1-klik Moniki', () => {
  const cmbNip = '8721112233';
  const cmrNode = makeGraphNode({
    nodeId: 'GN_DEL_CMR_PUSTAKI',
    group: 'WZ_DELIVERY',
    docNo: 'CMR/88/2026',
    nip: cmbNip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: [
      makeGraphItem({
        lp: 1,
        name: 'Potwierdzenie odbioru: 30 palet pustaków ceramicznych Porotherm',
        qty: 30,
        unit: 'pal',
        price: 500.0,
      }),
    ],
  });
  cmrNode.accounting_classification.raw_document_title = 'List przewozowy CMR / Potwierdzenie odbioru';

  const cmbInvoice = makeGraphNode({
    nodeId: 'GN_INV_CMB_999',
    group: 'FINAL_INVOICE_FOR_WZ',
    docNo: 'FV/CMB/999/2026',
    nip: cmbNip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: [
      makeGraphItem({
        lp: 1,
        name: 'Pustak ceramiczny Porotherm 25 P+W (paleta)',
        qty: 30,
        unit: 'pal',
        price: 450.0, // -10% rabat na FV względem CMR
      }),
    ],
  });
  cmbInvoice.parties_and_site_context.referenced_wz_numbers = ['WZT/999/12/2026'];

  const verdict = validateSettlementProposalDeterministic({
    invoiceNode: cmbInvoice,
    targetNodes: [cmrNode],
    vendorRule: {
      vendor_name_pattern: 'CMB',
      vendor_nip: cmbNip,
      rule_text_pl: 'Rozliczenie po numerach WZ z faktury',
      wz_mode: 'REQUIRE_WZ_REF',
      split_by_site: true,
      is_active: true,
    },
    proposedLinks: [
      {
        invoice_item_lp: 1,
        target_node_id: cmrNode.node_id,
        target_item_lp: 1,
        allocated_qty: 30,
        allocated_net: 13500.0,
        track: 'RAW',
        match_reason: 'WEB_VERIFIED_SEMANTIC',
      },
    ],
  });

  // Krytyk NIE blokuje tego dopasowania (approved: true), ale wymaga 1-kliku Moniki z jasną notatką o CMR!
  assert.equal(verdict.approved, true);
  assert.equal(verdict.hasPriceIncreaseBlock, false);
  assert.equal(verdict.requiresMonikaOneClickBridge, true);
  assert.equal(verdict.softWarningsForMonika.length > 0, true);
});

test('V2.9: Krytyk pilnuje sald na torze NORMALIZED (1 op. WZ = 10 szt. na FV) i blokuje podwójną alokację', () => {
  const nip = '8722410651';
  const wzItem = makeGraphItem({
    lp: 1,
    name: 'Kołek szybkiego montażu 8x80 (op. 10 szt)',
    qty: 1,
    unit: 'op.',
    price: 50.0,
  });
  wzItem.normalized_pesam = {
    standard_name: 'Kołek szybkiego montażu 8x80',
    quantity: 10,
    unit: 'szt',
    unit_price_net: 5.0,
    total_net: 50.0,
    conversion_formula: '1 op. = 10 szt',
  };
  wzItem.billing_allocation_state = {
    billed_raw_qty: 0,
    remaining_raw_qty: 1,
    remaining_norm_qty: 10,
    invoice_allocations: [],
  };

  const wzNode = makeGraphNode({
    nodeId: 'GN_DEL_NORM_1',
    group: 'WZ_DELIVERY',
    docNo: 'WZP/NORM/1',
    nip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: [wzItem],
  });

  const invOk = makeGraphNode({
    nodeId: 'GN_INV_NORM_OK',
    group: 'FINAL_INVOICE_FOR_WZ',
    docNo: 'FV/NORM/1',
    nip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: [
      makeGraphItem({
        lp: 1,
        name: 'Kołek szybkiego montażu 8x80',
        qty: 10,
        unit: 'szt',
        price: 5.0,
      }),
    ],
  });

  // 10 szt. z FV na torze NORMALIZED mieści się w remaining_norm_qty = 10 (mimo że remaining_raw_qty = 1 op.!)
  const okVerdict = validateSettlementProposalDeterministic({
    invoiceNode: invOk,
    targetNodes: [wzNode],
    proposedLinks: [
      {
        invoice_item_lp: 1,
        target_node_id: wzNode.node_id,
        target_item_lp: 1,
        allocated_qty: 10,
        allocated_net: 50.0,
        track: 'NORMALIZED',
        match_reason: 'EXACT_WZ_REF_AND_NAME',
      },
    ],
  });
  assert.equal(okVerdict.approved, true);
  assert.equal(okVerdict.unmatchedInvoiceLps.length, 0);
  assert.equal(okVerdict.errors.length, 0);

  // Próba zużycia 11 szt. na torze NORMALIZED (ponad saldo 10 szt.) -> twardy błąd Krytyka!
  const invOver = makeGraphNode({
    nodeId: 'GN_INV_NORM_OVER',
    group: 'FINAL_INVOICE_FOR_WZ',
    docNo: 'FV/NORM/2',
    nip,
    siteId: 'site_tuchow',
    siteName: 'Tuchów',
    items: [
      makeGraphItem({
        lp: 1,
        name: 'Kołek szybkiego montażu 8x80',
        qty: 11,
        unit: 'szt',
        price: 5.0,
      }),
    ],
  });

  const overVerdict = validateSettlementProposalDeterministic({
    invoiceNode: invOver,
    targetNodes: [wzNode],
    proposedLinks: [
      {
        invoice_item_lp: 1,
        target_node_id: wzNode.node_id,
        target_item_lp: 1,
        allocated_qty: 11,
        allocated_net: 55.0,
        track: 'NORMALIZED',
        match_reason: 'EXACT_WZ_REF_AND_NAME',
      },
    ],
  });
  assert.equal(overVerdict.approved, false);
  assert.equal(overVerdict.errors.some(e => e.includes('brak wolnego salda')), true);
});

