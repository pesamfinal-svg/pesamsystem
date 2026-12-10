import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClusterConstellationModel,
  buildInvoiceConstellationModel,
  buildSiteConstellationModel,
  buildWzConstellationModel,
  computeConstellationGeometry,
  doesInvoiceBelongToConstellationSite,
  getInvoiceBillingMonth,
  paginateConstellationNodes,
  resolveDefaultBillingMonth,
  type ConstellationDriverNoteInput,
} from './invoice-constellation';
import { calculateSiteBiuroCostLedger, getDeliveryRemainingNet } from './site-cost-ledger';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';

function makeInvoice(overrides: Partial<KSeFMatchResult & { id?: string }> = {}): KSeFMatchResult & { id?: string } {
  return {
    id: overrides.id || overrides.invoice_number || 'inv-1',
    invoice_number: 'FV/2026/11/001',
    invoice_date: '2026-11-15',
    vendor_nip: '1234567890',
    vendor_name: 'CMB Dębica',
    item_matches: [
      {
        ksef_item_name: 'Cement 25kg',
        ksef_quantity: 10,
        ksef_unit: 'szt',
        ksef_price_net: 20,
        ksef_total_net: 200,
        matched_quantity_total: 10,
        missing_quantity: 0,
        matched_deliveries: [],
        match_track: 'RAW',
        wz_price_net: 20,
        variance_pct: 0,
        variance_amount: 0,
        status: 'AUTO_APPROVED',
      },
    ],
    total_net_ksef: 200,
    total_net_wz_matched: 200,
    overall_status: 'FULLY_MATCHED',
    billing_bucket: 'WITH_WZ',
    target_site: 'SOR Dębica 2026',
    target_site_id: 'site-1',
    ...overrides,
  };
}

function makeDelivery(overrides: Partial<ReconciledDelivery> = {}): ReconciledDelivery {
  return {
    reconciliation_id: 'REC-WZ-1',
    metadata: {
      created_at: '2026-11-10T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 98,
      source_wz_id: 'WZ/101/26',
      document_date: '2026-11-10',
    },
    parties: {
      vendor: { nip: '1234567890', name: 'CMB Dębica' },
      buyer: { nip: '9999999999', name: 'PESAM' },
      target_site: 'SOR Dębica 2026',
      target_site_id: 'site-1',
    },
    driver_audit: {
      verification_method: 'NONE',
      is_physically_confirmed: false,
    },
    items: [
      {
        lp: 1,
        canonical_id: 'cement-25',
        raw: { name: 'Cement 25kg', quantity: 10, unit: 'szt', unit_price_net: 20, total_net: 200 },
        normalized: { standard_name: 'Cement 25kg', quantity: 10, unit: 'szt', unit_price_net: 20, total_net: 200 },
        conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
      },
    ],
    financial_summary: {
      total_net_wz: 200,
      total_vat_wz: 46,
      total_gross_wz: 246,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
    ...overrides,
  };
}

test('getInvoiceBillingMonth follows billing_month || delivery_date || invoice_date and resolveDefaultBillingMonth picks open month', () => {
  const inv1 = makeInvoice({
    invoice_number: 'FV/1',
    invoice_date: '2026-12-03',
    delivery_date: '2026-11-29',
    billing_month: null,
  });
  const inv2 = makeInvoice({
    invoice_number: 'FV/2',
    invoice_date: '2026-12-05',
    billing_month: '2026-10',
  });

  assert.equal(getInvoiceBillingMonth(inv1), '2026-11');
  assert.equal(getInvoiceBillingMonth(inv2), '2026-10');

  const chosen = resolveDefaultBillingMonth({
    invoices: [inv1, inv2],
    deliveries: [],
    closedMonths: ['2026-10', '2026-12'],
    currentMonth: '2026-12',
  });
  assert.equal(chosen, '2026-11');
});

test('Level 1 site model matches calculateSiteBiuroCostLedger, separates receipts vs FV repairs, and shows driver note on WZ', () => {
  const inv = makeInvoice({
    invoice_number: 'FV/2026/11/100',
    total_net_ksef: 1000,
    found_wz_numbers: ['WZ/101/26'],
    post_close_adjustment: true,
  });
  const partialWz = makeDelivery({
    reconciliation_id: 'REC-WZ-101',
    metadata: {
      created_at: '2026-11-08T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 99,
      source_wz_id: 'WZ/101/26',
      document_date: '2026-11-08',
    },
    items: [
      {
        lp: 1,
        canonical_id: 'a',
        raw: { name: 'Płyta GK', quantity: 10, unit: 'szt', unit_price_net: 50, total_net: 500 },
        normalized: { standard_name: 'Płyta GK', quantity: 10, unit: 'szt', unit_price_net: 50, total_net: 500 },
        conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
        billed_raw_qty: 6,
      },
    ],
    financial_summary: {
      total_net_wz: 500,
      total_vat_wz: 115,
      total_gross_wz: 615,
      ksef_matched_invoice_no: 'FV/2026/11/100',
      ksef_matched_invoice_nos: ['FV/2026/11/100'],
      billing_status: 'PARTIALLY_BILLED',
      budget_status: 'CHARGED_TO_SITE',
    },
  });
  const looseWz = makeDelivery({
    reconciliation_id: 'REC-WZ-125',
    metadata: {
      created_at: '2026-11-12T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 95,
      source_wz_id: 'WZ/125/26',
      document_date: '2026-11-12',
    },
    financial_summary: {
      total_net_wz: 300,
      total_vat_wz: 69,
      total_gross_wz: 369,
      billing_status: 'OPEN',
      budget_status: 'CHARGED_TO_SITE',
    },
  });
  const driverNotes: ConstellationDriverNoteInput[] = [
    {
      id: 'note-1',
      driver_name: 'Tomasz Zieliński',
      event_date: '2026-11-12',
      site_id: 'site-1',
      matched_document_no: 'WZ/125/26',
      raw_text: 'Odebrałem cement',
    },
  ];
  const expenses: SiteExpenseRecord[] = [
    {
      id: 'exp-receipt-ok',
      siteId: 'site-1',
      siteName: 'SOR Dębica 2026',
      title: 'Klej montażowy',
      amount: 150,
      date: '2026-11-14',
      source_type: 'PARAGON',
      approval_status: 'APPROVED',
      category: 'MATERIAŁY',
      reportedByName: 'Jan',
      createdAt: '2026-11-14T10:00:00Z',
    },
    {
      id: 'exp-receipt-pending',
      siteId: 'site-1',
      siteName: 'SOR Dębica 2026',
      title: 'Wkręty',
      amount: 90,
      date: '2026-11-15',
      source_type: 'PARAGON',
      approval_status: 'PENDING_CONSERVATOR',
      category: 'MATERIAŁY',
      reportedByName: 'Jan',
      createdAt: '2026-11-15T10:00:00Z',
    },
    {
      id: 'exp-fv-repair',
      siteId: 'site-1',
      siteName: 'SOR Dębica 2026',
      title: 'Pasek klinowy',
      amount: 120,
      date: '2026-11-15',
      source_type: 'FV_REPAIR',
      linked_doc_type: 'FAKTURA',
      linked_doc_no: 'FV/2026/11/100',
      approval_status: 'PENDING_CONSERVATOR',
      category: 'NAPRAWA',
      reportedByName: 'Jan',
      createdAt: '2026-11-15T10:00:00Z',
    },
  ];

  const ledger = calculateSiteBiuroCostLedger({
    siteId: 'site-1',
    deliveries: [partialWz, looseWz],
    invoices: [inv],
    siteExpenses: expenses,
    closedMonths: ['2026-11'],
  });
  // 1000 (FV) + 200 (partialWz remaining) + 300 (looseWz) + 150 (approved receipt) = 1650
  assert.equal(ledger.grandTotalCost, 1650);

  const smartModel = buildSiteConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    invoices: [inv],
    deliveries: [partialWz, looseWz],
    driverNotes,
    siteExpenses: expenses,
    siteMode: 'SMART_FLOW',
    selectedMonth: '2026-11',
    closedMonths: ['2026-11'],
  });

  assert.equal(smartModel.center.isClosedMonth, true);
  assert.equal(smartModel.center.secondaryMetricValue.replace(/\s+/g, ''), '1650,00zł');
  // Partial WZ hidden in SMART_FLOW, FV_REPAIR excluded from Level 1
  assert.equal(smartModel.nodes.some(n => n.wzNumber === 'WZ/101/26'), false);
  assert.equal(smartModel.nodes.some(n => n.repairExpenseId === 'exp-fv-repair'), false);
  const looseWzNode = smartModel.nodes.find(n => n.wzNumber === 'WZ/125/26');
  assert.ok(looseWzNode);
  assert.match(looseWzNode.metaHint || '', /Meld\. Tomasz Zieliński/);

  const partialModel = buildSiteConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    invoices: [inv],
    deliveries: [partialWz, looseWz],
    driverNotes,
    siteExpenses: expenses,
    siteMode: 'INCLUDE_PARTIAL_WZ',
    selectedMonth: '2026-11',
  });
  assert.equal(partialModel.nodes.some(n => n.wzNumber === 'WZ/101/26'), true);
});

test('Auto-clustering kicks in above 10 docs, BY_VENDOR groups FV + loose WZ, and PROBLEMS_ONLY filters alerts', () => {
  const invoices = Array.from({ length: 12 }, (_, idx) =>
    makeInvoice({
      id: `inv-${idx + 1}`,
      invoice_number: `FV/2026/11/${idx + 1}`,
      vendor_name: idx < 6 ? 'CMB Dębica' : 'Bricoman',
      total_net_ksef: 100 * (idx + 1),
      overall_status: idx === 0 ? 'MISSING_WZ_ITEMS' : 'FULLY_MATCHED',
    })
  );
  const looseWz = makeDelivery({
    reconciliation_id: 'REC-LOOSE-1',
    parties: {
      vendor: { nip: '1234567890', name: 'CMB Dębica' },
      buyer: { nip: '9999999999', name: 'PESAM' },
      target_site: 'SOR Dębica 2026',
      target_site_id: 'site-1',
    },
  });

  const typeModel = buildSiteConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    invoices,
    deliveries: [looseWz],
    groupingMode: 'BY_TYPE',
    selectedMonth: '2026-11',
  });
  assert.equal(typeModel.center.groupingUsed, 'CLUSTERS');
  assert.equal(typeModel.nodes.every(n => n.kind === 'CLUSTER'), true);
  assert.equal(typeModel.nodes[0].clusterKind, 'PROBLEMS');

  const vendorModel = buildSiteConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    invoices,
    deliveries: [looseWz],
    groupingMode: 'BY_VENDOR',
    selectedMonth: '2026-11',
  });
  assert.equal(vendorModel.nodes.length, 2);
  const cmbCluster = vendorModel.nodes.find(n => n.vendorName === 'CMB Dębica');
  assert.ok(cmbCluster);
  assert.match(cmbCluster.subtitle, /6 FV · 1 luźne WZ/);

  const clusterDrill = buildClusterConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    clusterKind: 'VENDOR',
    clusterLabel: cmbCluster.title,
    vendorKey: cmbCluster.vendorKey,
    invoices,
    deliveries: [looseWz],
    selectedMonth: '2026-11',
  });
  assert.equal(clusterDrill.center.kind, 'CLUSTER');
  assert.equal(clusterDrill.nodes.length, 7);

  const problemsModel = buildSiteConstellationModel({
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    invoices,
    deliveries: [looseWz],
    groupingMode: 'PROBLEMS_ONLY',
    selectedMonth: '2026-11',
  });
  assert.equal(problemsModel.nodes.length, 2); // 1 missing WZ invoice + 1 loose WZ
});

test('Level 2 shows cross-month WZ with date, no EMPTY_SLOT, and marks shared WZ repair cost', () => {
  const prevMonthWz = makeDelivery({
    reconciliation_id: 'REC-OCT-1',
    metadata: {
      created_at: '2026-10-29T10:00:00Z',
      status: 'AUTO_RECONCILED',
      confidence_score: 99,
      source_wz_id: 'WZ/OCT/99',
      document_date: '2026-10-29',
    },
    financial_summary: {
      total_net_wz: 500,
      total_vat_wz: 115,
      total_gross_wz: 615,
      ksef_matched_invoice_nos: ['FV/2026/11/200', 'FV/2026/11/201'],
      billing_status: 'FULLY_BILLED',
      budget_status: 'CHARGED_TO_SITE',
    },
  });
  const invNov = makeInvoice({
    invoice_number: 'FV/2026/11/200',
    invoice_date: '2026-11-04',
    billing_month: '2026-11',
    found_wz_numbers: ['WZ/OCT/99'],
    item_matches: [
      {
        ksef_item_name: 'Cement 25kg',
        ksef_quantity: 5,
        ksef_unit: 'szt',
        ksef_price_net: 20,
        ksef_total_net: 100,
        matched_quantity_total: 5,
        missing_quantity: 0,
        matched_deliveries: [
          {
            reconciliation_id: 'REC-OCT-1',
            wz_number: 'WZ/OCT/99',
            lp: 1,
            quantity: 5,
            unit_price_net: 20,
            match_track: 'RAW',
          },
        ],
        match_track: 'RAW',
        wz_price_net: 20,
        variance_pct: 0,
        variance_amount: 0,
        status: 'AUTO_APPROVED',
      },
    ],
  });
  const sharedRepair: SiteExpenseRecord = {
    id: 'exp-shared',
    siteId: 'site-1',
    siteName: 'SOR Dębica 2026',
    title: 'Uszczelka koparki',
    amount: 75,
    date: '2026-10-29',
    source_type: 'WZ_REPAIR',
    linked_doc_type: 'WZ',
    linked_doc_no: 'WZ/OCT/99',
    approval_status: 'PENDING_CONSERVATOR',
    category: 'NAPRAWA',
    reportedByName: 'Jan',
    createdAt: '2026-10-29T10:00:00Z',
  };

  const model = buildInvoiceConstellationModel(invNov, {
    deliveries: [prevMonthWz],
    siteExpenses: [sharedRepair],
  });

  // No EMPTY_SLOT
  assert.equal(model.nodes.some(n => (n.kind as string) === 'EMPTY_SLOT'), false);

  const wzNode = model.nodes.find(n => n.wzNumber === 'WZ/OCT/99');
  assert.ok(wzNode);
  assert.equal(wzNode.isFromOtherMonth, true);
  assert.match(wzNode.subtitle, /2026-10-29/);

  const repNode = model.nodes.find(n => n.repairExpenseId === 'exp-shared');
  assert.ok(repNode);
  assert.match(repNode.metaHint || '', /Wspólny koszt z WZ\/OCT\/99/);

  // Level 3 WZ shows linked invoice
  const wzModel = buildWzConstellationModel(prevMonthWz, { invoices: [invNov] });
  assert.equal(wzModel.nodes.some(n => n.invoiceNumber === 'FV/2026/11/200'), true);
});

test('Orbit pagination limits page size to 10 and 2-ring geometry has zero overlap for 12 nodes', () => {
  const nodes = Array.from({ length: 24 }, (_, idx) => ({
    id: `n-${idx}`,
    kind: 'INVOICE' as const,
    title: `FV/${idx}`,
    subtitle: 'Vendor',
    badgeText: '1 poz.',
    itemsCount: 1,
    amountNet: 100,
    statusTone: idx === 0 ? ('danger' as const) : ('ok' as const),
    blinking: idx === 0,
    priorityScore: idx === 0 ? 100 : 15,
    items: [],
  }));

  const p1 = paginateConstellationNodes(nodes, 1, 10);
  assert.equal(p1.pageNodes.length, 10);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 10);
  assert.equal(p1.pageNodes[0].id, 'n-0');

  const p3 = paginateConstellationNodes(nodes, 3, 10);
  assert.equal(p3.pageNodes.length, 4);
  assert.equal(p3.startIndex, 21);
  assert.equal(p3.endIndex, 24);

  const geom = computeConstellationGeometry(nodes.slice(0, 12));
  assert.equal(geom.positioned.length, 12);
  // All cards have positive depthOffsetZ
  assert.equal(geom.positioned.every(p => p.depthOffsetZ > 0), true);
  // Check pairwise center distance > 110px to avoid card collisions
  for (let i = 0; i < geom.positioned.length; i++) {
    for (let j = i + 1; j < geom.positioned.length; j++) {
      const a = geom.positioned[i];
      const b = geom.positioned[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist > 110, `Nodes ${i} and ${j} too close: ${dist.toFixed(1)}px`);
    }
  }

  // Hierarchical vertical tiers on Level 3 (WZ): Invoice ABOVE WZ, Driver Note BELOW WZ
  const wzHier = computeConstellationGeometry(
    [
      {
        id: 'inv-top',
        kind: 'INVOICE',
        title: 'FA/350',
        subtitle: 'Vendor',
        badgeText: '1 poz.',
        itemsCount: 1,
        amountNet: 348,
        statusTone: 'ok',
        blinking: false,
        priorityScore: 15,
        items: [],
      },
      {
        id: 'note-bottom',
        kind: 'DRIVER_NOTE',
        title: 'Meldunek',
        subtitle: 'Plac',
        badgeText: 'Kierowca',
        itemsCount: 1,
        amountNet: null,
        statusTone: 'info',
        blinking: false,
        priorityScore: 30,
        items: [],
      },
    ],
    { centerKind: 'WZ' }
  );
  assert.equal(wzHier.layoutMode, 'HIERARCHICAL');
  const invPos = wzHier.positioned.find(p => p.node.id === 'inv-top')!;
  const notePos = wzHier.positioned.find(p => p.node.id === 'note-bottom')!;
  assert.ok(invPos.y < wzHier.cy, 'Invoice should be above WZ center');
  assert.ok(notePos.y > wzHier.cy, 'Driver note should be below WZ center');
});

test('getDeliveryRemainingNet does not double-count NORMALIZED track items where billed_raw_qty is 0', () => {
  const normPartialWz = makeDelivery({
    reconciliation_id: 'REC-NORM-1',
    items: [
      {
        lp: 1,
        canonical_id: 'papa-m2',
        raw: { name: 'Papa rolka', quantity: 5, unit: 'rol', unit_price_net: 100, total_net: 500 },
        normalized: { standard_name: 'Papa m2', quantity: 50, unit: 'm2', unit_price_net: 10, total_net: 500 },
        conversion: { multiplier: 10, formula: '1 rol = 10 m2', source: 'VENDOR_PROFILE_CACHE' },
        billed_raw_qty: 0,
        billed_norm_qty: 50,
        billed_quantity: 5,
        remaining_quantity: 0,
        invoice_allocations: [
          { invoice_number: 'FV/1', quantity: 50, match_track: 'NORMALIZED', allocated_at: '2026-11-20T10:00:00Z' },
        ],
      },
      {
        lp: 2,
        canonical_id: 'lepik',
        raw: { name: 'Lepik 10kg', quantity: 2, unit: 'szt', unit_price_net: 80, total_net: 160 },
        normalized: { standard_name: 'Lepik 10kg', quantity: 2, unit: 'szt', unit_price_net: 80, total_net: 160 },
        conversion: { multiplier: 1, formula: '1:1', source: 'DEFAULT_1TO1' },
        billed_raw_qty: 0,
        billed_norm_qty: 0,
        billed_quantity: 0,
        remaining_quantity: 2,
        invoice_allocations: [],
      },
    ],
    financial_summary: {
      total_net_wz: 660,
      total_vat_wz: 151.8,
      total_gross_wz: 811.8,
      ksef_matched_invoice_no: 'FV/1',
      ksef_matched_invoice_nos: ['FV/1'],
      billing_status: 'PARTIALLY_BILLED',
      budget_status: 'CHARGED_TO_SITE',
    },
  });

  // Only item 2 (2 * 80 = 160) should remain unbilled — item 1 (500) was fully billed via NORMALIZED track!
  assert.equal(getDeliveryRemainingNet(normPartialWz), 160);
});

test('doesInvoiceBelongToConstellationSite includes multi-site invoices on each allocated site instead of hiding them in UNASSIGNED', () => {
  const known = new Set(['site-1', 'site-2']);
  const multiInv = makeInvoice({
    target_site_id: null,
    target_site: 'Wiele budów (2)',
    is_multi_site: true,
    site_allocations: [
      {
        site_id: 'site-1',
        site_name: 'TC Dębica',
        allocated_net: 120,
        allocated_wz_net: 120,
        share_pct: 60,
        wz_numbers: ['WZP/1/2026/D'],
        reconciliation_ids: ['REC-1'],
        items_count: 1,
      },
      {
        site_id: 'site-2',
        site_name: 'Budowa 2',
        allocated_net: 80,
        allocated_wz_net: 80,
        share_pct: 40,
        wz_numbers: ['WZP/2/2026/D'],
        reconciliation_ids: ['REC-2'],
        items_count: 1,
      },
    ],
  });

  assert.equal(doesInvoiceBelongToConstellationSite(multiInv, 'site-1', known), true);
  assert.equal(doesInvoiceBelongToConstellationSite(multiInv, 'site-2', known), true);
  assert.equal(doesInvoiceBelongToConstellationSite(multiInv, 'UNASSIGNED', known), false);

  const unassignedInv = makeInvoice({ target_site_id: null, suggested_site_id: null, is_multi_site: false });
  assert.equal(doesInvoiceBelongToConstellationSite(unassignedInv, 'UNASSIGNED', known), true);
  assert.equal(doesInvoiceBelongToConstellationSite(unassignedInv, 'site-1', known), false);
});
