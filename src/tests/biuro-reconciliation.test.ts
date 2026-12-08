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

import {
  KSeFReconciler,
  scoreProductNameMatch,
  type KSeFInvoiceInput,
} from '@/lib/biuro/normalization/ksef-reconciler';
import { resolveUnambiguousDiscountMathPairs } from '@/lib/biuro/normalization/invoice-arbiter.agent';
import { GatekeeperAgent } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { KsefWorkerAgent } from '@/lib/biuro/ingestion/workers/ksef.agent';
import { IngestionRouterAgent } from '@/lib/biuro/ingestion/router.agent';
import { buildBossPriceRadarAlerts } from '@/lib/biuro/price-radar.service';
import { buildInvoiceDocId } from '@/lib/biuro/normalization/invoice-id';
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
