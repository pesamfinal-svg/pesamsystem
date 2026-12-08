import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderComplianceCsv,
  buildOrderComplianceReport,
  type SystemOrderRecord,
} from './order-compliance';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';

function makeWz(overrides: Partial<ReconciledDelivery> = {}): ReconciledDelivery {
  return {
    reconciliation_id: 'REC-1',
    metadata: {
      created_at: '2026-11-12T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 99,
      source_wz_id: 'WZ/10/26',
      document_date: '2026-11-12',
      document_category: 'MATERIAL_PURCHASE',
    },
    parties: {
      vendor: { nip: '1111111111', name: 'CMB Dębica' },
      buyer: { nip: '9999999999', name: 'PESAM' },
      target_site: 'SOR Dębica 2026',
      target_site_id: 'site-1',
    },
    driver_audit: {
      verification_method: 'DRIVER_APP_PHOTO_CONFIRMED',
      is_physically_confirmed: true,
      driver_name: 'Jan Kowalski',
    },
    items: [
      {
        lp: 1,
        canonical_id: 'cement',
        raw: { name: 'Cement portlandzki 25kg', quantity: 20, unit: 'szt', unit_price_net: 25, total_net: 500 },
        normalized: { standard_name: 'Cement portlandzki 25kg', quantity: 20, unit: 'szt', unit_price_net: 25, total_net: 500 },
        conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
      },
    ],
    financial_summary: {
      total_net_wz: 500,
      total_vat_wz: 115,
      total_gross_wz: 615,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
    ...overrides,
  };
}

test('Classifies MATCHED_ORDER, ADDON_OR_MINOR (extra items & minor <300), NO_ORDER, and JUSTIFIED_EXCEPTION', () => {
  const orders: SystemOrderRecord[] = [
    {
      id: 'ZAM-1',
      orderId: 'ZAM-2026-11-10',
      siteId: 'site-1',
      siteName: 'SOR Dębica 2026',
      orderedByName: 'Kierownik Marek',
      createdAt: '2026-11-10T08:00:00Z',
      items: [{ name: 'Cement 25kg', quantity: 20 }],
    },
  ];

  // 1. WZ zgodna z zamówieniem (cement 2 dni po zamówieniu)
  const wzMatched = makeWz({ reconciliation_id: 'REC-MATCH' });

  // 2. WZ dokupka (jest zamówienie na budowie w oknie, ale zupełnie inne materiały)
  const wzAddon = makeWz({
    reconciliation_id: 'REC-ADDON',
    metadata: {
      created_at: '2026-11-11T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 99,
      source_wz_id: 'WZ/11/26',
      document_date: '2026-11-11',
    },
    items: [
      {
        lp: 1,
        canonical_id: 'pianka',
        raw: { name: 'Pianka montażowa pistoletowa', quantity: 10, unit: 'szt', unit_price_net: 40, total_net: 400 },
        normalized: { standard_name: 'Pianka montażowa', quantity: 10, unit: 'szt', unit_price_net: 40, total_net: 400 },
        conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
      },
    ],
    financial_summary: {
      total_net_wz: 400,
      total_vat_wz: 92,
      total_gross_wz: 492,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
  });

  // 3. WZ poza systemem (inna budowa bez żadnego zamówienia, kwota >= 300 zł)
  const wzNoOrder = makeWz({
    reconciliation_id: 'REC-PHONE',
    metadata: {
      created_at: '2026-11-15T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 99,
      source_wz_id: 'WZ/99/26',
      document_date: '2026-11-15',
    },
    parties: {
      vendor: { nip: '1111111111', name: 'Bricoman' },
      buyer: { nip: '9999999999', name: 'PESAM' },
      target_site: 'SIM Ryglice',
      target_site_id: 'site-2',
    },
    driver_audit: {
      verification_method: 'NONE',
      is_physically_confirmed: false,
      driver_name: 'Kierowca Telefon',
    },
    financial_summary: {
      total_net_wz: 1200,
      total_vat_wz: 276,
      total_gross_wz: 1476,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
  });

  // 4. Drobny paragon bez zamówienia (< 300 zł) -> ADDON_OR_MINOR
  const minorReceipt: SiteExpenseRecord = {
    id: 'exp-1',
    siteId: 'site-2',
    siteName: 'SIM Ryglice',
    title: 'Taśma malarska',
    amount: 85,
    date: '2026-11-16',
    source_type: 'PARAGON',
    approval_status: 'APPROVED',
    category: 'MATERIAŁY',
    reportedByName: 'Kierowca Telefon',
    createdAt: '2026-11-16T10:00:00Z',
  };

  // 5. Direct KSeF oznaczony jako uzasadniona awaria
  const directInv: KSeFMatchResult & { id?: string } = {
    id: 'inv-direct-1',
    invoice_number: 'FV/2026/11/555',
    invoice_date: '2026-11-18',
    vendor_nip: '2222222222',
    vendor_name: 'Castorama',
    item_matches: [
      {
        ksef_item_name: 'Zawór kulowy awaryjny',
        ksef_quantity: 2,
        ksef_unit: 'szt',
        ksef_price_net: 250,
        ksef_total_net: 500,
        matched_quantity_total: 0,
        missing_quantity: 0,
        matched_deliveries: [],
        match_track: 'UNMATCHED',
        wz_price_net: null,
        variance_pct: null,
        variance_amount: null,
        status: 'UNMATCHED',
      },
    ],
    total_net_ksef: 500,
    total_net_wz_matched: 0,
    overall_status: 'DIRECT_INVOICE_APPROVED',
    billing_bucket: 'DIRECT_NO_WZ',
    target_site: 'SIM Ryglice',
    target_site_id: 'site-2',
    matched_driver_note: {
      note_id: 'n1',
      driver_name: 'Kierowca Telefon',
      raw_text: 'Pękła rura, kupiłem zawór',
    },
  };

  const report = buildOrderComplianceReport({
    orders,
    deliveries: [wzMatched, wzAddon, wzNoOrder],
    invoices: [directInv],
    siteExpenses: [minorReceipt],
    sites: [
      { id: 'site-1', name: 'SOR Dębica 2026' },
      { id: 'site-2', name: 'SIM Ryglice' },
    ],
    selectedMonth: '2026-11',
    justifiedIds: ['inv:inv-direct-1'],
  });

  assert.equal(report.totalPurchases, 5);
  assert.equal(report.matchedCount, 1);
  assert.equal(report.addonOrMinorCount, 2); // wzAddon + minorReceipt
  assert.equal(report.noOrderCount, 1); // wzNoOrder
  assert.equal(report.noOrderNet, 1200);
  assert.equal(report.justifiedCount, 1);
  // Evaluated = 4 (5 - 1 justified), compliant = 3 (1 matched + 2 addon/minor) => 75%
  assert.equal(report.compliancePct, 75);

  // Driver leaderboard: Kierowca Telefon at top due to NO_ORDER
  assert.equal(report.driverStats[0].driverName, 'Kierowca Telefon');
  assert.equal(report.driverStats[0].noOrderCount, 1);
  assert.equal(report.driverStats[0].noOrderNet, 1200);

  // Site leaderboard: SIM Ryglice at top due to NO_ORDER
  assert.equal(report.siteStats[0].siteId, 'site-2');
  assert.equal(report.siteStats[0].noOrderCount, 1);

  // CSV export includes UTF-8 BOM and headers
  const csv = buildOrderComplianceCsv(report);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Kierowca Telefon/);
  assert.match(csv, /SIM Ryglice/);
});
