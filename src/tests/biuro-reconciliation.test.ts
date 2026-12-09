// src/tests/biuro-reconciliation.test.ts
//
// Kompletna bateria testów regresyjnych modułu Biuro & Plac (PESAM):
// 1. Twarda asymetryczna zasada cenowa: +0.01 zł na FV > WZ NIGDY nie daje AUTO_APPROVED.
// 2. Kontekst rabatowy całej faktury: spójny rabat -10% przechodzi na zielono, ale pojedyncza
//    anomalia -75% przy reszcie 0% zostaje zablokowana (podejrzenie błędu opakowania/produktu).
// 3. Scenariusz „Ogrodnik” (brak numerów WZ, brak EAN, 2 ceny 15 zł i 17 zł + rabat -10% -> 13.50 i 15.30).
// 4. Pamięć dostawcy (`vendorAliases`) działa już w Trybie 1 (`reconcileInvoice`).
// 5. Koniec niebezpiecznych AUTO_APPROVED z samego embeddingu i utwardzenie wymiarów (100:100, fi 10, CM).
// 6. Gatekeeper v2: twarda matematyka każdego wiersza (nawet przy kompensacji sumy końcowej).
// 7. Pełny parser KSeF XML FA(2)/FA(3): Fa.WZ, DodatkowyOpis, Podmiot3, wszystkie stawki VAT, brak P_19.
// 8. Router PDF -> jeden spójny Vision (koniec FastPath), Radar Cen dla Szefa i unikalny klucz faktur NIP__NR.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  KSeFReconciler,
  scoreProductNameMatch,
  type KSeFInvoiceInput,
} from '@/lib/biuro/normalization/ksef-reconciler';
import {
  resolveUnambiguousDiscountMathPairs,
  runAutonomousInvoiceArbiter,
} from '@/lib/biuro/normalization/invoice-arbiter.agent';
import { GatekeeperAgent } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { KsefWorkerAgent } from '@/lib/biuro/ingestion/workers/ksef.agent';
import { IngestionRouterAgent } from '@/lib/biuro/ingestion/router.agent';
import { buildBossPriceRadarAlerts } from '@/lib/biuro/price-radar.service';
import { buildInvoiceDocId } from '@/lib/biuro/normalization/invoice-id';
import { runAutonomousReconciliationOrchestrator } from '@/lib/biuro/normalization/reconciliation-orchestrator.agent';
import { simulateGlobalPairingSeriesDeterministic } from '@/lib/biuro/normalization/reconciliation-tools';
import { calculateSiteBiuroCostLedger } from '@/lib/biuro/site-cost-ledger';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';

function makeWz(params: {
  id: string;
  wzNo: string;
  nip: string;
  siteId: string;
  siteName: string;
  date?: string;
  items: Array<{
    lp: number;
    name: string;
    qty: number;
    unit?: string;
    price: number;
    embedding?: number[];
  }>;
}): ReconciledDelivery {
  const totalNet = params.items.reduce((s, it) => s + it.qty * it.price, 0);
  return {
    reconciliation_id: params.id,
    metadata: {
      created_at: `${params.date || '2026-12-02'}T10:00:00.000Z`,
      status: 'AUTO_RECONCILED',
      confidence_score: 1.0,
      source_wz_id: params.wzNo,
      document_date: params.date || '2026-12-02',
    },
    parties: {
      vendor: { nip: params.nip, name: 'Ogrodnik Hurtownia' },
      buyer: { nip: '8720004013', name: 'PESAM' },
      target_site: params.siteName,
      target_site_id: params.siteId,
      site_match_status: 'MATCHED',
    },
    driver_audit: {
      verification_method: 'DRIVER_APP_PHOTO_CONFIRMED',
      is_physically_confirmed: true,
    },
    items: params.items.map(it => ({
      lp: it.lp,
      canonical_id: `MAT-${it.lp}`,
      raw: {
        name: it.name,
        ...(it.embedding ? { name_embedding: it.embedding } : {}),
        quantity: it.qty,
        unit: it.unit || 'szt',
        unit_price_net: it.price,
        total_net: Math.round(it.qty * it.price * 100) / 100,
        vat_rate: 23,
      },
      normalized: {
        standard_name: it.name,
        ...(it.embedding ? { name_embedding: it.embedding } : {}),
        quantity: it.qty,
        unit: (it.unit as 'szt') || 'szt',
        unit_price_net: it.price,
        total_net: Math.round(it.qty * it.price * 100) / 100,
      },
      conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
    })),
    financial_summary: {
      total_net_wz: Math.round(totalNet * 100) / 100,
      total_vat_wz: Math.round(totalNet * 0.23 * 100) / 100,
      total_gross_wz: Math.round(totalNet * 1.23 * 100) / 100,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
  };
}

test('1. Twarda zasada cenowa: FV > WZ nawet o +0.01 zł NIGDY nie daje cichego AUTO_APPROVED', () => {
  const wz = makeWz({
    id: 'REC-1',
    wzNo: 'WZ/100/12/2026',
    nip: '1234567890',
    siteId: 'site-ryglice',
    siteName: 'Ryglice',
    items: [{ lp: 1, name: 'Klej Atlas Plus 25kg', qty: 10, price: 40.0 }],
  });

  const inv: KSeFInvoiceInput = {
    invoice_number: 'FV/100/12/2026',
    invoice_date: '2026-12-05',
    vendor_nip: '1234567890',
    target_site_hint: 'Ryglice',
    site_candidate_ids: ['site-ryglice'],
    items: [{ name: 'Klej Atlas Plus 25kg', quantity: 10, unit: 'szt', unit_price_net: 40.01, total_net: 400.1 }],
    total_net: 400.1,
  };

  const res = KSeFReconciler.reconcileInvoice({
    ksefInvoice: inv,
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });

  assert.equal(res.overall_status, 'PRICE_DISCREPANCY');
  assert.equal(res.item_matches[0].status, 'HITL_PRICE_ALERT');
});

test('2. Kontekst rabatowy: spójny rabat -10% wchodzi na zielono, ale pojedyncza anomalia -75% jest blokowana', () => {
  const wz = makeWz({
    id: 'REC-2',
    wzNo: 'WZ/200/12/2026',
    nip: '1234567890',
    siteId: 'site-ryglice',
    siteName: 'Ryglice',
    items: [
      { lp: 1, name: 'Pianka Tytan 750ml', qty: 5, price: 30.0 },
      { lp: 2, name: 'Silikon Ceresit biały', qty: 4, price: 25.0 },
      { lp: 3, name: 'Taśma tynkarska 48mm', qty: 10, price: 20.0 },
      { lp: 4, name: 'Wkręty 4.8x35 op. 200 szt', qty: 1, price: 100.0 },
    ],
  });

  // Scenariusz A: wszystkie pozycje mają spójny rabat -10%
  const invConsistent: KSeFInvoiceInput = {
    invoice_number: 'FV/200A/12/2026',
    invoice_date: '2026-12-05',
    vendor_nip: '1234567890',
    target_site_hint: 'Ryglice',
    site_candidate_ids: ['site-ryglice'],
    items: [
      { name: 'Pianka Tytan 750ml', quantity: 5, unit: 'szt', unit_price_net: 27.0, total_net: 135.0 },
      { name: 'Silikon Ceresit biały', quantity: 4, unit: 'szt', unit_price_net: 22.5, total_net: 90.0 },
      { name: 'Taśma tynkarska 48mm', quantity: 10, unit: 'szt', unit_price_net: 18.0, total_net: 180.0 },
      { name: 'Wkręty 4.8x35 op. 200 szt', quantity: 1, unit: 'szt', unit_price_net: 90.0, total_net: 90.0 },
    ],
    total_net: 495.0,
  };

  const resA = KSeFReconciler.reconcileInvoice({
    ksefInvoice: invConsistent,
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });
  assert.equal(resA.overall_status, 'FULLY_MATCHED');
  assert.ok(resA.item_matches.every(m => m.status === 'AUTO_APPROVED'));

  // Scenariusz B: 3 pozycje mają 0% rabatu, a 1 pozycja ma nagły spadek -75% (podejrzenie błędu opakowania)
  const invOutlier: KSeFInvoiceInput = {
    invoice_number: 'FV/200B/12/2026',
    invoice_date: '2026-12-05',
    vendor_nip: '1234567890',
    target_site_hint: 'Ryglice',
    site_candidate_ids: ['site-ryglice'],
    items: [
      { name: 'Pianka Tytan 750ml', quantity: 5, unit: 'szt', unit_price_net: 30.0, total_net: 150.0 },
      { name: 'Silikon Ceresit biały', quantity: 4, unit: 'szt', unit_price_net: 25.0, total_net: 100.0 },
      { name: 'Taśma tynkarska 48mm', quantity: 10, unit: 'szt', unit_price_net: 20.0, total_net: 200.0 },
      { name: 'Wkręty 4.8x35 op. 200 szt', quantity: 1, unit: 'szt', unit_price_net: 25.0, total_net: 25.0 },
    ],
    total_net: 475.0,
  };

  const resB = KSeFReconciler.reconcileInvoice({
    ksefInvoice: invOutlier,
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });
  assert.equal(resB.overall_status, 'PRICE_DISCREPANCY');
  assert.equal(resB.item_matches[3].status, 'HITL_PRICE_ALERT');
  assert.equal(resB.item_matches[3].discount_anomaly, true);
});

test('3. Scenariusz „Ogrodnik”: 2 ceny tego samego towaru (15 zł i 17 zł) rozstrzygnięte wspólnym rabatem -10%', () => {
  const wz = makeWz({
    id: 'REC-OGR-1',
    wzNo: 'WZ/OGR/1',
    nip: '9998887776',
    siteId: 'site-ryglice',
    siteName: 'Ryglice',
    items: [
      { lp: 1, name: 'Zaprawa tynkarska 25kg', qty: 10, price: 20.0 },
      { lp: 2, name: 'Grunt uniwersalny 5L', qty: 4, price: 50.0 },
      { lp: 3, name: 'Paca PCV', qty: 1, price: 15.0 },
      { lp: 4, name: 'Paca PCV', qty: 1, price: 17.0 },
    ],
  });

  const inv: KSeFInvoiceInput = {
    invoice_number: 'FV/OGR/12/2026',
    invoice_date: '2026-12-06',
    vendor_nip: '9998887776',
    target_site_hint: 'Ryglice',
    site_candidate_ids: ['site-ryglice'],
    items: [
      { name: 'Zaprawa tynkarska 25kg', quantity: 10, unit: 'szt', unit_price_net: 18.0, total_net: 180.0 },
      { name: 'Grunt uniwersalny 5L', quantity: 4, unit: 'szt', unit_price_net: 45.0, total_net: 180.0 },
      { name: 'Paca Stalco', quantity: 1, unit: 'szt', unit_price_net: 13.5, total_net: 13.5 },
      { name: 'Paca Stalco', quantity: 1, unit: 'szt', unit_price_net: 15.3, total_net: 15.3 },
    ],
    total_net: 388.8,
  };

  const baseRes = KSeFReconciler.reconcileInvoice({
    ksefInvoice: inv,
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });

  assert.equal(baseRes.invoice_discount_context?.median_discount_pct, 10);
  const resolved = resolveUnambiguousDiscountMathPairs(
    baseRes,
    [
      {
        reconciliation_id: 'REC-OGR-1',
        wz_number: 'WZ/OGR/1',
        document_date: '2026-12-02',
        site_id: 'site-ryglice',
        site_name: 'Ryglice',
        same_site: true,
        lp: 3,
        raw_name: 'Paca PCV',
        remaining_qty: 1,
        unit: 'szt',
        unit_price_net: 15.0,
      },
      {
        reconciliation_id: 'REC-OGR-1',
        wz_number: 'WZ/OGR/1',
        document_date: '2026-12-02',
        site_id: 'site-ryglice',
        site_name: 'Ryglice',
        same_site: true,
        lp: 4,
        raw_name: 'Paca PCV',
        remaining_qty: 1,
        unit: 'szt',
        unit_price_net: 17.0,
      },
    ],
    DEFAULT_BIURO_MATCHING_POLICY
  );

  assert.equal(resolved.autoResolvedIndices.length, 2);
  assert.equal(resolved.autoResolvedIndices[0].cand.unit_price_net, 15.0);
  assert.equal(resolved.autoResolvedIndices[1].cand.unit_price_net, 17.0);
});

test('4. Wyuczone aliasy dostawcy (vendorAliases) działają od razu w Trybie 1 (reconcileInvoice)', () => {
  const wz = makeWz({
    id: 'REC-ALIAS',
    wzNo: 'WZ/ALIAS/1',
    nip: '9998887776',
    siteId: 'site-ryglice',
    siteName: 'Ryglice',
    items: [{ lp: 1, name: 'Paca PCV', qty: 2, price: 15.0 }],
  });

  const vendorAliases: VendorCatalogItem[] = [
    {
      vendor_nip: '9998887776',
      vendor_raw_name: 'Paca PCV',
      clean_lookup_key: 'PACA_PCV',
      aliases: ['Paca Stalco'],
      alias_keys: ['PACA_STALCO'],
      vendor_invoiced_unit: 'szt',
      canonical_product_id: 'MAT-PACA',
      canonical_name: 'Paca PCV',
      pesam_accounting_unit: 'szt',
      conversion_rule: { multiplier: 1, formula: '1:1', operation: 'STATIC' },
      confidence_score: 1.0,
      learned_source: 'HUMAN_VERIFIED',
      usage_count: 1,
      last_used_at: '2026-12-01T00:00:00.000Z',
    },
  ];

  const res = KSeFReconciler.reconcileInvoice({
    ksefInvoice: {
      invoice_number: 'FV/ALIAS/1',
      invoice_date: '2026-12-06',
      vendor_nip: '9998887776',
      target_site_hint: 'Ryglice',
      site_candidate_ids: ['site-ryglice'],
      items: [{ name: 'Paca Stalco', quantity: 2, unit: 'szt', unit_price_net: 15.0, total_net: 30.0 }],
      total_net: 30.0,
    },
    deliveries: [wz],
    vendorAliases,
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });

  assert.equal(res.overall_status, 'FULLY_MATCHED');
  assert.equal(res.item_matches[0].status, 'AUTO_APPROVED');
  assert.equal(res.item_matches[0].match_source, 'VENDOR_ALIAS');
});

test('5. Wymiary (100:100 vs 130:130, fi 10 vs fi 12, CM) oraz zakaz cichego AUTO_APPROVED z samego embeddingu', () => {
  assert.equal(scoreProductNameMatch('Kratka 100:100', 'Kratka 100x100').matched, true);
  assert.equal(scoreProductNameMatch('Kratka 100:100', 'Kratka 130:130').matched, false);
  assert.equal(scoreProductNameMatch('Pręt żebrowany fi 10', 'Pręt żebrowany fi 12').matched, false);
  assert.equal(scoreProductNameMatch('Listwa 10 cm', 'Listwa 15 cm').matched, false);

  // Dopasowanie wyłącznie po wektorze (bez wspólnych tokenów wyróżniających) nie może wejść w ciche AUTO_APPROVED
  const fakeEmb = [1, 0, 0, 0];
  const wz = makeWz({
    id: 'REC-EMB',
    wzNo: 'WZ/EMB/1',
    nip: '1234567890',
    siteId: 'site-ryglice',
    siteName: 'Ryglice',
    items: [{ lp: 1, name: 'Element alfa', qty: 1, price: 50.0, embedding: fakeEmb }],
  });

  const res = KSeFReconciler.reconcileInvoice({
    ksefInvoice: {
      invoice_number: 'FV/EMB/1',
      invoice_date: '2026-12-06',
      vendor_nip: '1234567890',
      target_site_hint: 'Ryglice',
      site_candidate_ids: ['site-ryglice'],
      items: [{ name: 'Produkt beta', name_embedding: fakeEmb, quantity: 1, unit: 'szt', unit_price_net: 50.0, total_net: 50.0 }],
      total_net: 50.0,
    },
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
  });

  assert.equal(res.item_matches[0].match_source, 'EMBEDDING_ONLY');
  assert.equal(res.item_matches[0].status, 'HITL_PRICE_ALERT');
  assert.equal(res.overall_status, 'PRICE_DISCREPANCY');
});

test('6. Gatekeeper v2 wykrywa błąd matematyki wiersza nawet przy kompensacji sumy końcowej', () => {
  const payload: CanonicalIngestPayload = {
    meta: {
      ingest_id: 'ING-TEST',
      timestamp: '2026-12-08T10:00:00.000Z',
      source_type: 'SCAN_VISION',
      processed_by_agent: 'Agent-Vision',
      fallback_occurred: false,
      cost_usd: 0.001,
      confidence_score: 0.9,
      execution_time_ms: 100,
    },
    document: {
      type: 'WZ',
      number: 'WZ/1/12/2026',
      issue_date: '2026-12-08',
      seller: { name: 'Hurtownia', nip: '1234567890' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      target_site_hint: 'Ryglice',
    },
    items: [
      // Błędy +20 zł i -20 zł znoszą się w sumie dokumentu (200 zł), ale wiersze są matematycznie błędne!
      { lp: 1, raw_name: 'Pozycja A', quantity: 10, raw_unit: 'szt', unit_price_net: 10.0, total_net: 120.0, vat_rate: 23 },
      { lp: 2, raw_name: 'Pozycja B', quantity: 10, raw_unit: 'szt', unit_price_net: 10.0, total_net: 80.0, vat_rate: 23 },
    ],
    totals: { total_net: 200.0, total_vat: 46.0, total_gross: 246.0, currency: 'PLN' },
  };

  const verdict = GatekeeperAgent.validate(payload);
  assert.equal(verdict.isValid, false);
  assert.deepEqual(verdict.invalidRowLps, [1, 2]);
});

test('7. Pełny parser KSeF XML FA(2)/FA(3): czyta Fa.WZ, DodatkowyOpis, stawki 23%+8% i ignoruje P_19', async () => {
  const sampleKsefXml = `<?xml version="1.0" encoding="UTF-8"?>
<Faktura xmlns="http://crd.gov.pl/wzor/2023/06/29/12648/">
  <Naglowek><NumerKSeF>8722410651-20261205-ABC123-01</NumerKSeF></Naglowek>
  <Podmiot1><DaneIdentyfikacyjne><NIP>8722410651</NIP><Nazwa>CMB DĘBICA SP. Z O.O.</Nazwa></DaneIdentyfikacyjne></Podmiot1>
  <Podmiot2><DaneIdentyfikacyjne><NIP>8720004013</NIP><Nazwa>PESAM SP. Z O.O.</Nazwa></DaneIdentyfikacyjne></Podmiot2>
  <Fa>
    <KodWaluty>PLN</KodWaluty>
    <P_1>2026-12-05</P_1>
    <P_2>FV/1/12/2026</P_2>
    <P_6>2026-12-04</P_6>
    <P_13_1>100.00</P_13_1>
    <P_14_1>23.00</P_14_1>
    <P_13_2>50.00</P_13_2>
    <P_14_2>4.00</P_14_2>
    <P_15>177.00</P_15>
    <P_19>1</P_19>
    <RodzajFaktury>VAT</RodzajFaktury>
    <DodatkowyOpis><Klucz>Budowa</Klucz><Wartosc>SIM Ryglice</Wartosc></DodatkowyOpis>
    <WZ>WZT/330/12/2026/DE</WZ>
    <WZ>WZT/331/12/2026/DE</WZ>
    <FaWiersz>
      <NrWierszaFa>1</NrWierszaFa>
      <P_7>Płyta OSB-3 1250x2500</P_7>
      <P_8A>szt</P_8A>
      <P_8B>2</P_8B>
      <P_9A>50.00</P_9A>
      <P_11>100.00</P_11>
      <P_12>23</P_12>
    </FaWiersz>
    <FaWiersz>
      <NrWierszaFa>2</NrWierszaFa>
      <P_7>Usługa budowlana 8%</P_7>
      <P_8A>szt</P_8A>
      <P_8B>1</P_8B>
      <P_9B>54.00</P_9B>
      <P_11A>54.00</P_11A>
      <P_12>8</P_12>
    </FaWiersz>
  </Fa>
</Faktura>`;

  const payload = await KsefWorkerAgent.process(Buffer.from(sampleKsefXml, 'utf-8'), 'ksef.xml');
  assert.equal(payload.document.target_site_hint, 'SIM Ryglice');
  assert.equal(payload.document.site_hint_source, 'KSEF_DODATKOWY_OPIS');
  assert.deepEqual(payload.document.referenced_wz_numbers, ['WZT/330/12/2026/DE', 'WZT/331/12/2026/DE']);
  assert.equal(payload.totals.total_net, 150);
  assert.equal(payload.totals.total_vat, 27);
  assert.equal(payload.items[1].unit_price_net, 50);
  assert.equal(payload.items[1].total_net, 50);
});

test('8. Router PDF -> zawsze Agent-Vision, unikalny klucz faktur NIP__NR i Radar Cen dla Szefa', async () => {
  const pdfRoute = await IngestionRouterAgent.inspect(Buffer.from('%PDF-1.7 test'), 'faktura.pdf', 'application/pdf');
  assert.equal(pdfRoute.targetAgent, 'Agent-Vision');

  const idA = buildInvoiceDocId('1111111111', 'FV/1/12/2026');
  const idB = buildInvoiceDocId('2222222222', 'FV/1/12/2026');
  assert.notEqual(idA, idB);

  const radarAlerts = buildBossPriceRadarAlerts([
    {
      invoice_number: 'FV/A',
      invoice_date: '2026-12-01',
      vendor_nip: '1234567890',
      vendor_name: 'Ogrodnik',
      target_site: 'Budowa A',
      total_net_ksef: 140,
      total_net_wz_matched: 140,
      overall_status: 'FULLY_MATCHED',
      item_matches: [
        {
          ksef_item_name: 'Zaprawa tynkarska 25kg',
          ksef_quantity: 10,
          ksef_unit: 'szt',
          ksef_price_net: 14.0,
          ksef_total_net: 140,
          matched_quantity_total: 10,
          missing_quantity: 0,
          matched_deliveries: [],
          match_track: 'RAW',
          wz_price_net: 14.0,
          variance_pct: 0,
          variance_amount: 0,
          status: 'AUTO_APPROVED',
        },
      ],
    },
    {
      invoice_number: 'FV/B',
      invoice_date: '2026-12-04',
      vendor_nip: '1234567890',
      vendor_name: 'Ogrodnik',
      target_site: 'Budowa B',
      total_net_ksef: 220,
      total_net_wz_matched: 220,
      overall_status: 'FULLY_MATCHED',
      item_matches: [
        {
          ksef_item_name: 'Zaprawa tynkarska 25kg',
          ksef_quantity: 10,
          ksef_unit: 'szt',
          ksef_price_net: 22.0,
          ksef_total_net: 220,
          matched_quantity_total: 10,
          missing_quantity: 0,
          matched_deliveries: [],
          match_track: 'RAW',
          wz_price_net: 22.0,
          variance_pct: 0,
          variance_amount: 0,
          status: 'AUTO_APPROVED',
        },
      ],
    },
  ]);

  assert.equal(radarAlerts.length, 1);
  assert.equal(radarAlerts[0].kind, 'CROSS_SITE_SPREAD');
  assert.equal(radarAlerts[0].diff_pln, 8);
});

test('Paczka plików test-paczki-monika (01..07): wszystkie JSON i XML KSeF przechodzą Gatekeepera i dają oczekiwany wynik Wyroczni', async () => {
  const packDir = path.join(process.cwd(), 'test-paczki-monika');
  const readPack = (name: string) => fs.readFileSync(path.join(packDir, name));

  const files = [
    '01_WZ_Ogrodnik_2_Ceny_Pacy.json',
    '02_KSeF_FV_Ogrodnik_Rabat10_AutoZielone.xml',
    '03_WZ_Hurtownia_Pod_KSeF_Bez_Budowy.json',
    '04_KSeF_FV_Bez_Budowy_Zadanie_Dla_Moniki.xml',
    '05_WZ_Pod_Test_Podwyzki_1_Grosz.json',
    '06_KSeF_FV_Podwyzka_1_Grosz_Blokada_Messenger.xml',
    '07_KSeF_FV_Pod_Meldunek_Kierowcy_Srubex.xml',
  ];

  const payloads = new Map<string, CanonicalIngestPayload>();
  for (const fname of files) {
    const payload = await KsefWorkerAgent.process(readPack(fname), fname);
    const gk = GatekeeperAgent.validate(payload);
    assert.equal(gk.isValid, true, `Plik ${fname} nie przeszedł Gatekeepera: ${gk.reason}`);
    payloads.set(fname, payload);
  }

  // 1) 01 + 02: Ogrodnik (-10% + 2 ceny pacy 15/17 -> 13.50/15.30) -> FULLY_MATCHED (622.80 zł)
  const p01 = payloads.get('01_WZ_Ogrodnik_2_Ceny_Pacy.json')!;
  const p02 = payloads.get('02_KSeF_FV_Ogrodnik_Rabat10_AutoZielone.xml')!;
  const wz01 = makeWz({
    id: 'REC_MANUAL_01',
    wzNo: p01.document.number!,
    nip: p01.document.seller.nip!,
    siteId: 'e2e_site_beta_tuchow',
    siteName: '[TEST] Beta Dom Kultury Tuchów',
    date: p01.document.issue_date!,
    items: p01.items.map(it => ({
      lp: it.lp,
      name: it.raw_name,
      qty: it.quantity,
      unit: it.raw_unit,
      price: it.unit_price_net!,
    })),
  });
  let res02 = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: p02.document.number!,
      invoice_date: p02.document.issue_date!,
      vendor_nip: p02.document.seller.nip!,
      vendor_name: p02.document.seller.name || '',
      target_site_hint: p02.document.target_site_hint,
      site_candidate_ids: ['e2e_site_beta_tuchow'],
      referenced_wz_numbers: p02.document.referenced_wz_numbers || [],
      items: p02.items.map(it => ({
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit,
        unit_price_net: it.unit_price_net!,
        total_net: it.total_net!,
      })),
      total_net: p02.totals.total_net!,
    },
    deliveries: [wz01],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  res02.target_site_id = 'e2e_site_beta_tuchow';
  res02.target_site = '[TEST] Beta Dom Kultury Tuchów';
  const arb02 = await runAutonomousInvoiceArbiter({
    result: res02,
    deliveries: [wz01],
    allowLlmCall: false,
    persistAliases: false,
  });
  assert.equal(arb02.updatedResult.overall_status, 'FULLY_MATCHED');
  assert.equal(arb02.updatedResult.total_net_wz_matched, 622.8);

  // 2) 03 + 04: KSeF bez budowy -> MISSING_WZ_ITEMS z podpowiedzią WZ/MANUAL/03 -> po wyborze budowy przez Monikę: FULLY_MATCHED (760.00 zł)
  const p03 = payloads.get('03_WZ_Hurtownia_Pod_KSeF_Bez_Budowy.json')!;
  const p04 = payloads.get('04_KSeF_FV_Bez_Budowy_Zadanie_Dla_Moniki.xml')!;
  const wz03 = makeWz({
    id: 'REC_MANUAL_03',
    wzNo: p03.document.number!,
    nip: p03.document.seller.nip!,
    siteId: 'e2e_site_beta_tuchow',
    siteName: '[TEST] Beta Dom Kultury Tuchów',
    date: p03.document.issue_date!,
    items: p03.items.map(it => ({
      lp: it.lp,
      name: it.raw_name,
      qty: it.quantity,
      unit: it.raw_unit,
      price: it.unit_price_net!,
    })),
  });
  const res04Before = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: p04.document.number!,
      invoice_date: p04.document.issue_date!,
      vendor_nip: p04.document.seller.nip!,
      vendor_name: p04.document.seller.name || '',
      target_site_hint: p04.document.target_site_hint,
      site_candidate_ids: [],
      referenced_wz_numbers: [],
      items: p04.items.map(it => ({
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit,
        unit_price_net: it.unit_price_net!,
        total_net: it.total_net!,
      })),
      total_net: p04.totals.total_net!,
    },
    deliveries: [wz03],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  assert.equal(res04Before.overall_status, 'MISSING_WZ_ITEMS');
  const arb04Before = await runAutonomousInvoiceArbiter({
    result: res04Before,
    deliveries: [wz03],
    allowLlmCall: false,
    persistAliases: false,
  });
  assert.equal(arb04Before.updatedResult.arbiter_diagnosis?.pending_decisions?.[0]?.suggested_wz_number, 'WZ/MANUAL/03');

  // Monika wybiera budowę [TEST] Beta Dom Kultury Tuchów:
  const res04AfterMonika = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: p04.document.number!,
      invoice_date: p04.document.issue_date!,
      vendor_nip: p04.document.seller.nip!,
      vendor_name: p04.document.seller.name || '',
      target_site_hint: '[TEST] Beta Dom Kultury Tuchów',
      site_candidate_ids: ['e2e_site_beta_tuchow'],
      referenced_wz_numbers: [],
      items: p04.items.map(it => ({
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit,
        unit_price_net: it.unit_price_net!,
        total_net: it.total_net!,
      })),
      total_net: p04.totals.total_net!,
    },
    deliveries: [wz03],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  assert.equal(res04AfterMonika.overall_status, 'FULLY_MATCHED');
  assert.equal(res04AfterMonika.total_net_wz_matched, 760);

  // 3) 05 + 06: +0.01 zł -> PRICE_DISCREPANCY
  const p05 = payloads.get('05_WZ_Pod_Test_Podwyzki_1_Grosz.json')!;
  const p06 = payloads.get('06_KSeF_FV_Podwyzka_1_Grosz_Blokada_Messenger.xml')!;
  const wz05 = makeWz({
    id: 'REC_MANUAL_05',
    wzNo: p05.document.number!,
    nip: p05.document.seller.nip!,
    siteId: 'e2e_site_alfa_debica',
    siteName: '[TEST] Alfa Szpital Dębica',
    date: p05.document.issue_date!,
    items: p05.items.map(it => ({
      lp: it.lp,
      name: it.raw_name,
      qty: it.quantity,
      unit: it.raw_unit,
      price: it.unit_price_net!,
    })),
  });
  const res06 = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: p06.document.number!,
      invoice_date: p06.document.issue_date!,
      vendor_nip: p06.document.seller.nip!,
      vendor_name: p06.document.seller.name || '',
      target_site_hint: p06.document.target_site_hint,
      site_candidate_ids: ['e2e_site_alfa_debica'],
      referenced_wz_numbers: p06.document.referenced_wz_numbers || [],
      items: p06.items.map(it => ({
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit,
        unit_price_net: it.unit_price_net!,
        total_net: it.total_net!,
      })),
      total_net: p06.totals.total_net!,
    },
    deliveries: [wz05],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  assert.equal(res06.overall_status, 'PRICE_DISCREPANCY');

  // 4) 07: FV KSeF Śrubex -> spina się z oczekującym meldunkiem kierowcy Marka Nowaka (DIRECT_INVOICE_VOICE_CONFIRMED, 195.00 zł)
  const p07 = payloads.get('07_KSeF_FV_Pod_Meldunek_Kierowcy_Srubex.xml')!;
  const res07 = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: p07.document.number!,
      invoice_date: p07.document.issue_date!,
      vendor_nip: p07.document.seller.nip!,
      vendor_name: p07.document.seller.name || '',
      target_site_hint: p07.document.target_site_hint,
      site_candidate_ids: [],
      referenced_wz_numbers: [],
      items: p07.items.map(it => ({
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit,
        unit_price_net: it.unit_price_net!,
        total_net: it.total_net!,
      })),
      total_net: p07.totals.total_net!,
    },
    deliveries: [],
    driverNotes: [
      {
        id: 'e2e_note_unmatched_waiting',
        driver_name: 'Marek Nowak',
        event_date: '2026-12-08',
        site_id: 'e2e_site_alfa_debica',
        site_hint: '[TEST] Alfa Szpital Dębica',
        vendor_hint: 'Sklep Metalowy Śrubex',
        vendor_nip_hint: '8729904404',
        purchase_mode: 'DIRECT_KSEF',
        wz_ref: 'DIRECT_KSEF',
        raw_text: 'Kupiłem tarcze do cięcia betonu 230mm, faktura poszła na KSeF',
        items: [{ name: 'Tarcza diamentowa 230mm', quantity: 3, unit: 'szt' }],
        matched_document_no: null,
      },
    ],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: false,
  });
  assert.equal(res07.overall_status, 'DIRECT_INVOICE_VOICE_CONFIRMED');
  assert.equal(res07.target_site_id, 'e2e_site_alfa_debica');
});

test('14. Scenariusz 3: Faktura zbiorcza wielobudowowa + doliczony transport -> rozbicie na budowy co do grosza i alert Sprawdź dla Moniki', async () => {
  const wzSiteA = makeWz({
    id: 'REC_MULTI_A',
    wzNo: 'WZ/MULTI/01',
    nip: '8722410651',
    siteId: 'site_ryglice',
    siteName: 'SIM Ryglice',
    date: '2026-12-02',
    items: [{ lp: 1, name: 'Płyta OSB-3 12mm', qty: 10, unit: 'szt', price: 40.0 }], // 400 zł
  });
  const wzSiteB = makeWz({
    id: 'REC_MULTI_B',
    wzNo: 'WZ/MULTI/02',
    nip: '8722410651',
    siteId: 'site_tuchow',
    siteName: 'CZP Tuchów',
    date: '2026-12-03',
    items: [{ lp: 1, name: 'Profil CD60 3m', qty: 30, unit: 'szt', price: 20.0 }], // 600 zł
  });

  const ksefInput: KSeFInvoiceInput = {
    invoice_number: 'FV/MULTI/2026/99',
    invoice_date: '2026-12-08',
    vendor_nip: '8722410651',
    vendor_name: 'CMB Dębica',
    target_site_hint: null,
    site_candidate_ids: [],
    referenced_wz_numbers: [],
    items: [
      { name: 'Płyta OSB-3 12mm', quantity: 10, unit: 'szt', unit_price_net: 36.0, total_net: 360.0 }, // -10%
      { name: 'Profil CD60 3m', quantity: 30, unit: 'szt', unit_price_net: 18.0, total_net: 540.0 },   // -10%
      { name: 'Transport HDS dostawa', quantity: 1, unit: 'usł', unit_price_net: 100.0, total_net: 100.0 },
    ],
    total_net: 1000.0,
  };

  // Krok 1 (z ochroną A11) nie paruje bez budowy, a Orkiestrator odblokowuje pulę cross-site
  const rawStep1 = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: ksefInput,
    deliveries: [wzSiteA, wzSiteB],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  assert.equal(rawStep1.overall_status, 'MISSING_WZ_ITEMS');

  const orch = await runAutonomousReconciliationOrchestrator({
    initialResult: rawStep1,
    ksefInvoiceInput: ksefInput,
    deliveries: [wzSiteA, wzSiteB],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    allowLlmCall: false,
    persistAliases: false,
  });

  const res = orch.updatedResult;
  assert.equal(res.is_multi_site, true);
  assert.deepEqual(new Set(res.allocated_site_ids), new Set(['site_ryglice', 'site_tuchow']));
  assert.equal(res.pending_monika_alert, true);
  assert.ok(res.monika_alert_reasons?.includes('MULTI_SITE_SPLIT'));
  assert.ok(res.monika_alert_reasons?.includes('TRANSPORT_DECISION'));

  // Suma podziału na budowy === 1000.00 zł (360 + 40 transport = 400 zł Ryglice; 540 + 60 transport = 600 zł Tuchów)
  const allocRyglice = res.site_allocations?.find(a => a.site_id === 'site_ryglice');
  const allocTuchow = res.site_allocations?.find(a => a.site_id === 'site_tuchow');
  assert.equal(allocRyglice?.allocated_net, 400.0);
  assert.equal(allocTuchow?.allocated_net, 600.0);

  // Księga kosztów dla każdej budowy liczy dokładnie jej udział, a UNASSIGNED ma 0 zł!
  const ledgerRyglice = calculateSiteBiuroCostLedger({
    siteId: 'site_ryglice',
    deliveries: [],
    invoices: [res],
    siteExpenses: [],
  });
  const ledgerTuchow = calculateSiteBiuroCostLedger({
    siteId: 'site_tuchow',
    deliveries: [],
    invoices: [res],
    siteExpenses: [],
  });
  const ledgerUnassigned = calculateSiteBiuroCostLedger({
    siteId: 'UNASSIGNED',
    deliveries: [],
    invoices: [res],
    siteExpenses: [],
  });
  assert.equal(ledgerRyglice.invoicedWithWzNet, 400.0);
  assert.equal(ledgerTuchow.invoicedWithWzNet, 600.0);
  assert.equal(ledgerUnassigned.grandTotalCost, 0);
});

test('15. Scenariusz 4: Rezerwacja Odbiorcy (RO-WZ) + brakujący numer WZT na fakturze + rabat -30% (>20%) -> spięcie i alert Sprawdź', async () => {
  const reservationDoc = makeWz({
    id: 'REC_CMB_RO_4154',
    wzNo: 'RO-WZ/4154/2026/DE',
    nip: '8722410651',
    siteId: 'site_ryglice',
    siteName: 'SIM Ryglice',
    date: '2026-09-08',
    items: [
      {
        lp: 1,
        name: 'KLIMAS METALOWY KOŁEK ROZP. WKRĘT MET 6 X 50 OP. 100 SZT',
        qty: 4,
        unit: 'opak',
        price: 75.28,
      },
    ],
  });
  reservationDoc.metadata.raw_document_title = 'Rezerwacja Odbiorcy';
  reservationDoc.metadata.delivery_nature = 'PRE_INVOICE_RESERVATION_OR_ORDER';

  const ksefInput: KSeFInvoiceInput = {
    invoice_number: 'FV/CMB/2026/771',
    invoice_date: '2026-09-15',
    vendor_nip: '8722410651',
    vendor_name: 'CMB Dębica',
    target_site_hint: 'SIM Ryglice',
    site_candidate_ids: ['site_ryglice'],
    // ERP wygenerował wewnętrzny numer WZT, którego PESAM nigdy nie dostał na papierze!
    referenced_wz_numbers: ['WZT/981/09/2026/DE'],
    items: [
      {
        name: 'KLIMAS METALOWY KOŁEK ROZP. WKRĘT MET 6 X 50 OP. 100 SZT',
        quantity: 4,
        unit: 'opak',
        unit_price_net: 52.7, // rabat ~30% (> 20%)
        total_net: 210.8,
      },
    ],
    total_net: 210.8,
  };

  const step1 = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: ksefInput,
    deliveries: [reservationDoc],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });
  // Krok 1 (sztywny po numerze WZ) zgłasza brak WZT/981
  assert.equal(step1.overall_status, 'MISSING_WZ_ITEMS');

  const orch = await runAutonomousReconciliationOrchestrator({
    initialResult: step1,
    ksefInvoiceInput: ksefInput,
    deliveries: [reservationDoc],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    allowLlmCall: false,
    persistAliases: false,
  });

  const res = orch.updatedResult;
  assert.equal(res.overall_status, 'FULLY_MATCHED');
  assert.equal(res.total_net_wz_matched, 210.8);
  assert.equal(res.resolved_pre_invoice_links?.[0]?.matched_doc_number, 'RO-WZ/4154/2026/DE');
  // Ponieważ rabat przekracza 20% i spięto rezerwację, faktura idzie do alertów Sprawdź Moniki na kliknięcie OK!
  assert.equal(res.pending_monika_alert, true);
  assert.ok(res.monika_alert_reasons?.includes('DISCOUNT_OVER_20_PCT'));
  assert.ok(res.monika_alert_reasons?.includes('PRE_INVOICE_DOC_MATCHED'));
});

test('16. Globalny symulator Serii Dopasowań blokuje podwójne zużycie tej samej pozycji WZ i podwyżkę +0.01 zł', () => {
  const wz = makeWz({
    id: 'REC_SIM_1',
    wzNo: 'WZ/SIM/1',
    nip: '8722410651',
    siteId: 'site_ryglice',
    siteName: 'SIM Ryglice',
    date: '2026-12-01',
    items: [{ lp: 1, name: 'Kołek rozporowy 10x100', qty: 5, unit: 'opak', price: 40.0 }],
  });

  const baseInv = KSeFReconciler.reconcileWithTier2Fallback({
    ksefInvoice: {
      invoice_number: 'FV/SIM/1',
      invoice_date: '2026-12-05',
      vendor_nip: '8722410651',
      target_site_hint: 'SIM Ryglice',
      site_candidate_ids: ['site_ryglice'],
      items: [
        { name: 'DIVA 10x100', quantity: 5, unit: 'opak', unit_price_net: 40.01, total_net: 200.05 }, // +0.01 zł podwyżka!
      ],
      total_net: 200.05,
    },
    deliveries: [wz],
    policy: DEFAULT_BIURO_MATCHING_POLICY,
    hasVendorWzHistory: true,
  });

  // Próba pobrania 6 opak z WZ (gdzie wolne jest tylko 5) musi zostać odrzucona (zero ujemnych sald!)
  const badOverdraw = simulateGlobalPairingSeriesDeterministic(
    {
      invoiceResult: baseInv,
      deliveries: [wz],
      driverNotes: [],
      vendorAliases: [],
      policy: DEFAULT_BIURO_MATCHING_POLICY,
      usedWebSearch: false,
      usedPythonSandbox: false,
      lastPythonStdout: null,
      webSearchNotes: new Map(),
      validatedProposals: [],
    },
    {
      label: 'Test Overdraw',
      rationale_pl: 'Test',
      assignments: [
        {
          invoice_item_index: 0,
          semantic_explanation_pl: 'Diva 10x100 = kołek 10x100',
          allocations: [{ reconciliation_id: 'REC_SIM_1', lp: 1, quantity: 6, match_track: 'RAW' }],
        },
      ],
    }
  );
  assert.equal(badOverdraw.ok, false);

  // Próba sparowania 5 opak przy cenie +0.01 zł powyżej WZ przechodzi symulację, ale MUSI dać PRICE_DISCREPANCY i PRICE_INCREASE!
  const priceAlertSim = simulateGlobalPairingSeriesDeterministic(
    {
      invoiceResult: baseInv,
      deliveries: [wz],
      driverNotes: [],
      vendorAliases: [],
      policy: DEFAULT_BIURO_MATCHING_POLICY,
      usedWebSearch: true,
      usedPythonSandbox: false,
      lastPythonStdout: null,
      webSearchNotes: new Map([['DIVA 10x100', 'Kołek rozporowy 10x100 mm']]),
      validatedProposals: [],
    },
    {
      label: 'Wariant A',
      rationale_pl: 'Rozpoznano DIVA 10x100 jako kołek rozporowy 10x100',
      assignments: [
        {
          invoice_item_index: 0,
          semantic_explanation_pl: 'Diva 10x100 = kołek 10x100 (podwyżka +0.01 zł)',
          allocations: [{ reconciliation_id: 'REC_SIM_1', lp: 1, quantity: 5, match_track: 'RAW' }],
        },
      ],
    }
  );
  assert.equal(priceAlertSim.ok, true);
  assert.equal(priceAlertSim.simulatedResult?.overall_status, 'PRICE_DISCREPANCY');
  assert.equal(priceAlertSim.simulatedResult?.pending_monika_alert, true);
  assert.ok(priceAlertSim.simulatedResult?.monika_alert_reasons?.includes('PRICE_INCREASE'));
});
