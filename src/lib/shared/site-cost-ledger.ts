// src/lib/biuro/site-cost-ledger.ts
//
// Wspólne, czyste funkcje obliczania kosztów budów, podsumowania paragonów/napraw
// oraz generowania wierszy eksportu CSV (jedno źródło prawdy dla UI i API).

import type { ReconciledDelivery, KSeFMatchResult } from '@/types/shared/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';
import { isSiteExpenseApprovedForCost } from '@/types/shared/siteExpense.types';
import { getYearMonth } from '@/lib/shared/date-utils';

export interface SiteExpensesSummary {
  approvedTotal: number;
  pendingTotal: number;
  rejectedTotal: number;
  approvedCashReceiptsTotal: number;
  approvedRepairLinkedToDocsTotal: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
}

const REPAIR_LINKED_SOURCE_TYPES = new Set([
  'WZ_REPAIR',
  'FV_REPAIR',
  'KSEF_VOICE_REPAIR',
]);

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/**
 * Deterministyczny parser polskich kwot walutowych (C5):
 * "1 250,50 zł" -> 1250.5
 * "-120,00 PLN" -> -120
 * "149.99"      -> 149.99
 */
export function parsePolishCurrencyAmount(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? round2(raw) : 0;
  }
  const str = String(raw || '').trim();
  if (!str) return 0;
  // Usuń walutę i białe spacje (w tym twarde spacje \u00A0)
  let cleaned = str
    .replace(/(?:zł|pln|eur|€)/gi, '')
    .replace(/[\s\u00A0]+/g, '')
    .trim();
  // Jeśli zawiera zarówno kropkę jak i przecinek (np. 1.250,50), usuń kropkę tysięczną i zamień przecinek na kropkę
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? round2(num) : 0;
}

/**
 * Podsumowuje wydatki z kolekcji `site_expenses`.
 * REJECTED i PENDING_CONSERVATOR nigdy nie wchodzą do zatwierdzonych sum.
 * Wydatki naprawcze powiązane z dokumentami (WZ_REPAIR, FV_REPAIR, KSEF_VOICE_REPAIR)
 * są zliczane osobno od paragonów gotówkowych (PARAGON, MANUAL), aby nie podwajać kosztów faktur/WZ.
 */
export function summarizeSiteExpenses(expenses: SiteExpenseRecord[]): SiteExpensesSummary {
  let approvedTotal = 0;
  let pendingTotal = 0;
  let rejectedTotal = 0;
  let approvedCashReceiptsTotal = 0;
  let approvedRepairLinkedToDocsTotal = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  for (const exp of expenses || []) {
    const amount = Number.isFinite(Number(exp.amount)) ? Number(exp.amount) : 0;
    const status = exp.approval_status;

    if (status === 'REJECTED') {
      rejectedTotal += amount;
      rejectedCount += 1;
      continue;
    }

    if (status === 'PENDING_CONSERVATOR') {
      pendingTotal += amount;
      pendingCount += 1;
      continue;
    }

    // APPROVED lub brak pola (stare rekordy sprzed wdrożenia akceptacji)
    if (isSiteExpenseApprovedForCost(exp)) {
      approvedTotal += amount;
      approvedCount += 1;

      if (exp.source_type && REPAIR_LINKED_SOURCE_TYPES.has(exp.source_type)) {
        approvedRepairLinkedToDocsTotal += amount;
      } else {
        approvedCashReceiptsTotal += amount;
      }
    }
  }

  return {
    approvedTotal: round2(approvedTotal),
    pendingTotal: round2(pendingTotal),
    rejectedTotal: round2(rejectedTotal),
    approvedCashReceiptsTotal: round2(approvedCashReceiptsTotal),
    approvedRepairLinkedToDocsTotal: round2(approvedRepairLinkedToDocsTotal),
    approvedCount,
    pendingCount,
    rejectedCount,
  };
}

/**
 * Oblicza pozostałą nierozliczoną wartość netto (remaining_net) dla WZ.
 * Dla PARTIALLY_BILLED liczy sumę po pozycjach: (raw.quantity - billed_raw_qty) * raw.unit_price_net.
 * Dla FULLY_BILLED zwraca 0.
 */
export function getDeliveryRemainingNet(delivery: ReconciledDelivery): number {
  const summary = delivery.financial_summary;
  if (!summary) return 0;

  if (summary.billing_status === 'FULLY_BILLED') {
    return 0;
  }

  const hasAnyInvoice =
    Boolean(summary.ksef_matched_invoice_no) ||
    (summary.ksef_matched_invoice_nos?.length || 0) > 0;

  if (summary.billing_status === 'PARTIALLY_BILLED' || (hasAnyInvoice && summary.billing_status !== 'OPEN')) {
    const items = delivery.items || [];
    if (
      items.length > 0 &&
      items.some(
        it =>
          typeof it.remaining_quantity === 'number' ||
          typeof it.billed_quantity === 'number' ||
          typeof it.billed_raw_qty === 'number' ||
          (it.invoice_allocations?.length || 0) > 0
      )
    ) {
      let remaining = 0;
      for (const it of items) {
        const rawQty = Number(it.raw?.quantity || 0);
        let remQty: number;
        if (typeof it.remaining_quantity === 'number' && Number.isFinite(it.remaining_quantity)) {
          // Najbardziej wiarygodne pole (uwzględnia zarówno tor RAW jak i NORMALIZED z przelicznikiem)
          remQty = Math.max(0, it.remaining_quantity);
        } else if (typeof it.billed_quantity === 'number' && Number.isFinite(it.billed_quantity)) {
          remQty = Math.max(0, rawQty - it.billed_quantity);
        } else {
          const billedRaw =
            typeof it.billed_raw_qty === 'number'
              ? it.billed_raw_qty
              : (it.invoice_allocations || []).reduce((acc, a) => acc + (Number(a.quantity) || 0), 0);
          remQty = Math.max(0, rawQty - billedRaw);
        }
        const unitPrice = Number(it.raw?.unit_price_net || 0);
        remaining += remQty * unitPrice;
      }
      return round2(remaining);
    }
    // Jeśli ma status PARTIALLY_BILLED bez alokacji na pozycjach, ale nie ma danych ilościowych,
    // a nie jest FULLY_BILLED, zwróć total_net_wz jako konserwatywne przybliżenie tylko gdy billing_status === 'PARTIALLY_BILLED'
    if (summary.billing_status === 'PARTIALLY_BILLED') {
      return round2(Number(summary.total_net_wz || 0));
    }
    return 0;
  }

  if (!hasAnyInvoice || summary.billing_status === 'OPEN') {
    return round2(Number(summary.total_net_wz || 0));
  }

  return 0;
}

export function isDeliveryOpenOrPartial(delivery: ReconciledDelivery): boolean {
  return getDeliveryRemainingNet(delivery) > 0.009 || (
    delivery.financial_summary?.billing_status !== 'FULLY_BILLED' &&
    !delivery.financial_summary?.ksef_matched_invoice_no &&
    (delivery.financial_summary?.ksef_matched_invoice_nos?.length || 0) === 0
  );
}

export interface SiteBiuroCostLedgerInput {
  siteId: string;
  deliveries: ReconciledDelivery[];
  invoices: Array<KSeFMatchResult & { id?: string; post_close_adjustment?: boolean }>;
  siteExpenses: SiteExpenseRecord[];
  closedMonths?: string[];
}

export interface SiteBiuroCostLedgerResult {
  siteId: string;
  invoicedWithWzNet: number;
  directAndSubcontractorsNet: number;
  needsClassificationNet: number;
  openWzRemainingNet: number;
  approvedStandaloneReceiptsTotal: number;
  approvedRepairLinkedToDocsTotal: number;
  pendingExpensesTotal: number;
  rejectedExpensesTotal: number;
  grandTotalCost: number;
  expensesSummary: SiteExpensesSummary;
  closedMonthAdjustmentsCount: number;
}

function classifyInvoiceBucketForLedger(inv: KSeFMatchResult): 'WITH_WZ' | 'DIRECT_NO_WZ' | 'SUBCONTRACTOR' | 'NEEDS_CLASSIFICATION' {
  if (inv.billing_bucket) return inv.billing_bucket;
  if (
    inv.invoice_category === 'SUBCONTRACTOR_SERVICE' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED'
  ) {
    return 'SUBCONTRACTOR';
  }
  if (
    inv.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
    inv.overall_status === 'DIRECT_INVOICE_APPROVED'
  ) {
    return 'DIRECT_NO_WZ';
  }
  if (
    inv.overall_status === 'FULLY_MATCHED' ||
    inv.overall_status === 'PARTIAL_MATCH' ||
    inv.overall_status === 'PRICE_DISCREPANCY' ||
    (inv.found_wz_numbers?.length || 0) > 0 ||
    (inv.referenced_wz_numbers?.length || 0) > 0
  ) {
    return 'WITH_WZ';
  }
  return 'NEEDS_CLASSIFICATION';
}

/**
 * Zwraca dokładną kwotę netto z faktury przypadającą na konkretną budowę (`siteId`)
 * lub na koszyk `UNASSIGNED`. Dla faktury wielobudowowej (`site_allocations`) pobiera wyłącznie jej udział.
 */
export function getInvoiceNetForSite(
  inv: KSeFMatchResult,
  siteId: string
): { included: boolean; netAmount: number; sharePct: number | null; wzNumbersForSite: string[] } {
  const allocations = inv.site_allocations;
  if (Array.isArray(allocations) && allocations.length > 0 && (inv.is_multi_site || allocations.length > 1)) {
    if (siteId === 'UNASSIGNED') {
      const unassignedAlloc = allocations.find(a => !a.site_id);
      if (unassignedAlloc && Math.abs(unassignedAlloc.allocated_net) > 0.004) {
        return {
          included: true,
          netAmount: round2(unassignedAlloc.allocated_net),
          sharePct: unassignedAlloc.share_pct,
          wzNumbersForSite: unassignedAlloc.wz_numbers || [],
        };
      }
      return { included: false, netAmount: 0, sharePct: null, wzNumbersForSite: [] };
    }
    const alloc = allocations.find(a => a.site_id === siteId);
    if (alloc) {
      return {
        included: true,
        netAmount: round2(alloc.allocated_net),
        sharePct: alloc.share_pct,
        wzNumbersForSite: alloc.wz_numbers || [],
      };
    }
    return { included: false, netAmount: 0, sharePct: null, wzNumbersForSite: [] };
  }

  const singleSiteId = inv.target_site_id || inv.suggested_site_id || null;
  if (siteId === 'UNASSIGNED') {
    if (!singleSiteId) {
      return {
        included: true,
        netAmount: round2(Number(inv.total_net_ksef || 0)),
        sharePct: 100,
        wzNumbersForSite: inv.found_wz_numbers || [],
      };
    }
    return { included: false, netAmount: 0, sharePct: null, wzNumbersForSite: [] };
  }

  if (singleSiteId === siteId) {
    return {
      included: true,
      netAmount: round2(Number(inv.total_net_ksef || 0)),
      sharePct: 100,
      wzNumbersForSite: inv.found_wz_numbers || [],
    };
  }

  return { included: false, netAmount: 0, sharePct: null, wzNumbersForSite: [] };
}

/**
 * Oblicza kompletny rejestr kosztów budowy dla Biura / Zamknięcia Budowy.
 * Zapewnia brak podwójnego liczenia (naprawy powiązane z dokumentami nie powiększają grandTotalCost),
 * obsługuje wielobudowowe rozbicie faktur zbiorczych (`site_allocations`)
 * oraz uwzględnia pozostałą nierozliczoną wartość WZ o statusie PARTIALLY_BILLED.
 */
export function calculateSiteBiuroCostLedger(input: SiteBiuroCostLedgerInput): SiteBiuroCostLedgerResult {
  const { siteId, deliveries, invoices, siteExpenses, closedMonths = [] } = input;
  const closedSet = new Set(closedMonths);

  const siteDeliveries = (deliveries || []).filter(d => d.parties?.target_site_id === siteId);
  const filteredExpenses = (siteExpenses || []).filter(exp => exp.siteId === siteId);

  let invoicedWithWzNet = 0;
  let directAndSubcontractorsNet = 0;
  let needsClassificationNet = 0;
  let closedMonthAdjustmentsCount = 0;

  for (const inv of invoices || []) {
    const share = getInvoiceNetForSite(inv, siteId);
    if (!share.included) continue;
    const net = share.netAmount;
    const bucket = classifyInvoiceBucketForLedger(inv);
    if (bucket === 'WITH_WZ') {
      invoicedWithWzNet += net;
    } else if (bucket === 'DIRECT_NO_WZ' || bucket === 'SUBCONTRACTOR') {
      directAndSubcontractorsNet += net;
    } else {
      needsClassificationNet += net;
    }

    if (inv.post_close_adjustment || (inv.invoice_date && closedSet.has(getYearMonth(inv.invoice_date)))) {
      closedMonthAdjustmentsCount += 1;
    }
  }

  let openWzRemainingNet = 0;
  for (const del of siteDeliveries) {
    openWzRemainingNet += getDeliveryRemainingNet(del);
  }

  const expensesSummary = summarizeSiteExpenses(filteredExpenses);
  const approvedStandaloneReceiptsTotal = expensesSummary.approvedCashReceiptsTotal;

  const grandTotalCost = round2(
    invoicedWithWzNet +
      directAndSubcontractorsNet +
      needsClassificationNet +
      openWzRemainingNet +
      approvedStandaloneReceiptsTotal
  );

  return {
    siteId,
    invoicedWithWzNet: round2(invoicedWithWzNet),
    directAndSubcontractorsNet: round2(directAndSubcontractorsNet),
    needsClassificationNet: round2(needsClassificationNet),
    openWzRemainingNet: round2(openWzRemainingNet),
    approvedStandaloneReceiptsTotal: round2(approvedStandaloneReceiptsTotal),
    approvedRepairLinkedToDocsTotal: expensesSummary.approvedRepairLinkedToDocsTotal,
    pendingExpensesTotal: expensesSummary.pendingTotal,
    rejectedExpensesTotal: expensesSummary.rejectedTotal,
    grandTotalCost,
    expensesSummary,
    closedMonthAdjustmentsCount,
  };
}

export interface SiteCostExportRow {
  sourceKind: 'INVOICE' | 'OPEN_WZ' | 'SITE_EXPENSE';
  documentNumber: string;
  date: string;
  vendorName: string;
  category: string;
  netAmount: number;
  status: string;
  includedInGrandTotal: boolean;
  notes: string;
}

/**
 * Buduje ujednolicone wiersze eksportu (CSV i widok ekranu) dla wybranej budowy.
 */
export function buildSiteCostExportRows(input: SiteBiuroCostLedgerInput): SiteCostExportRow[] {
  const { siteId, deliveries, invoices, siteExpenses } = input;
  const rows: SiteCostExportRow[] = [];

  for (const inv of invoices || []) {
    const share = getInvoiceNetForSite(inv, siteId);
    if (!share.included) continue;
    const isMulti = Boolean(inv.is_multi_site && (inv.site_allocations?.length || 0) > 1);
    const multiNote = isMulti
      ? `Udział ${share.sharePct ?? ''}% z faktury zbiorczej ${round2(inv.total_net_ksef || 0).toFixed(2)} zł${
          share.wzNumbersForSite.length > 0 ? ` (WZ: ${share.wzNumbersForSite.join(', ')})` : ''
        }`
      : inv.target_site_hint || '';
    rows.push({
      sourceKind: 'INVOICE',
      documentNumber: inv.invoice_number,
      date: inv.invoice_date || '',
      vendorName: inv.vendor_name || inv.vendor_nip || '',
      category: classifyInvoiceBucketForLedger(inv),
      netAmount: share.netAmount,
      status: inv.overall_status,
      includedInGrandTotal: true,
      notes: multiNote,
    });
  }

  for (const del of deliveries || []) {
    if (del.parties?.target_site_id !== siteId) continue;
    const rem = getDeliveryRemainingNet(del);
    if (rem <= 0.009) continue;
    rows.push({
      sourceKind: 'OPEN_WZ',
      documentNumber: del.metadata?.source_wz_id || del.reconciliation_id,
      date: del.metadata?.document_date || del.metadata?.created_at?.slice(0, 10) || '',
      vendorName: del.parties?.vendor?.name || del.parties?.vendor?.nip || '',
      category: del.financial_summary?.billing_status === 'PARTIALLY_BILLED' ? 'PARTIAL_WZ_REMAINING' : 'OPEN_WZ',
      netAmount: rem,
      status: del.financial_summary?.billing_status || 'OPEN',
      includedInGrandTotal: true,
      notes: del.parties?.raw_site_hint || '',
    });
  }

  for (const exp of siteExpenses || []) {
    if (exp.siteId !== siteId) continue;
    const isApproved = isSiteExpenseApprovedForCost(exp);
    const isRepairLinked = Boolean(exp.source_type && REPAIR_LINKED_SOURCE_TYPES.has(exp.source_type));
    rows.push({
      sourceKind: 'SITE_EXPENSE',
      documentNumber: exp.linked_doc_no || exp.id,
      date: exp.date || '',
      vendorName: exp.vendor_name || exp.reportedByName || '',
      category: exp.source_type || exp.category || 'PARAGON',
      netAmount: round2(Number(exp.amount || 0)),
      status: exp.approval_status || 'APPROVED',
      includedInGrandTotal: isApproved && !isRepairLinked,
      notes: exp.title || exp.notes || '',
    });
  }

  rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return rows;
}
