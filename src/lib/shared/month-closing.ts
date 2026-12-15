// src/lib/biuro/month-closing.ts
//
// Logika zamykania miesiąca księgowego oraz ochrony zamkniętych okresów
// przed spóźnionymi dokumentami (D1, D2, C7).

import type { ReconciledDelivery, KSeFMatchResult } from '@/types/shared/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';
import { getNextYearMonth, getTodayWarsaw, getYearMonth, toWarsawDateKey } from '@/lib/shared/date-utils';
import { isDeliveryOpenOrPartial } from '@/lib/shared/site-cost-ledger';

export interface ClosedMonthRecord {
  month_key: string; // YYYY-MM
  closed_at_warsaw: string;
  closed_by: string;
  snapshot_totals?: {
    invoiced_net: number;
    open_wz_net: number;
    approved_receipts: number;
  };
  notes?: string | null;
}

export interface MonthCloseChecklistDriverNote {
  id: string;
  event_date?: string | null;
  created_at?: string | null;
  driver_name?: string;
  vendor_hint?: string | null;
  site_name?: string | null;
  status?: string;
  matched_document_no?: string | null;
}

export interface MonthCloseChecklistResult {
  month_key: string;
  is_ready_to_close: boolean;
  open_deliveries: Array<{ id: string; wz_number: string; date: string; vendor: string; site: string }>;
  problem_invoices: Array<{ id?: string; invoice_number: string; date: string; status: string; vendor: string }>;
  unmatched_driver_notes: Array<{ id: string; date: string; driver_name: string; vendor_hint: string }>;
  pending_conservator_expenses: Array<{ id: string; date: string; title: string; site: string; amount: number }>;
  blocking_count: number;
}

const PROBLEM_INVOICE_STATUSES = new Set([
  'MISSING_WZ_ITEMS',
  'PARTIAL_MATCH',
  'PRICE_DISCREPANCY',
  'SUBCONTRACTOR_SERVICE_PENDING',
]);

/**
 * Buduje listę kontrolną zamknięcia miesiąca (D1).
 */
export function buildMonthCloseChecklist(params: {
  monthKey: string;
  deliveries: ReconciledDelivery[];
  invoices: Array<KSeFMatchResult & { id?: string; billing_month?: string | null }>;
  driverNotes: MonthCloseChecklistDriverNote[];
  siteExpenses: SiteExpenseRecord[];
}): MonthCloseChecklistResult {
  const { monthKey, deliveries, invoices, driverNotes, siteExpenses } = params;

  const open_deliveries: MonthCloseChecklistResult['open_deliveries'] = [];
  for (const d of deliveries || []) {
    const docDate = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
    if (getYearMonth(docDate) !== monthKey) continue;
    if (isDeliveryOpenOrPartial(d)) {
      open_deliveries.push({
        id: d.reconciliation_id,
        wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
        date: docDate,
        vendor: d.parties?.vendor?.name || d.parties?.vendor?.nip || '',
        site: d.parties?.target_site || 'Nie przypisano',
      });
    }
  }

  const problem_invoices: MonthCloseChecklistResult['problem_invoices'] = [];
  for (const inv of invoices || []) {
    const invMonth = inv.billing_month || getYearMonth(inv.invoice_date);
    if (invMonth !== monthKey) continue;
    const isNeedsClass =
      inv.billing_bucket === 'NEEDS_CLASSIFICATION' ||
      (!inv.target_site_id && inv.overall_status === 'MISSING_WZ_ITEMS');
    if (PROBLEM_INVOICE_STATUSES.has(inv.overall_status) || isNeedsClass) {
      problem_invoices.push({
        ...(inv.id ? { id: inv.id } : {}),
        invoice_number: inv.invoice_number,
        date: toWarsawDateKey(inv.invoice_date) || '',
        status: isNeedsClass ? 'NEEDS_CLASSIFICATION' : inv.overall_status,
        vendor: inv.vendor_name || inv.vendor_nip || '',
      });
    }
  }

  const unmatched_driver_notes: MonthCloseChecklistResult['unmatched_driver_notes'] = [];
  for (const note of driverNotes || []) {
    const noteDate = toWarsawDateKey(note.event_date || note.created_at) || '';
    if (getYearMonth(noteDate) !== monthKey) continue;
    if (!note.matched_document_no && note.status !== 'MATCHED') {
      unmatched_driver_notes.push({
        id: note.id,
        date: noteDate,
        driver_name: note.driver_name || 'Kierowca',
        vendor_hint: note.vendor_hint || '',
      });
    }
  }

  const pending_conservator_expenses: MonthCloseChecklistResult['pending_conservator_expenses'] = [];
  for (const exp of siteExpenses || []) {
    const expDate = toWarsawDateKey(exp.date || exp.createdAt) || '';
    if (getYearMonth(expDate) !== monthKey) continue;
    const isCashOrManual =
      !exp.source_type || exp.source_type === 'PARAGON' || exp.source_type === 'MANUAL';
    if (exp.approval_status === 'PENDING_CONSERVATOR' && isCashOrManual) {
      pending_conservator_expenses.push({
        id: exp.id,
        date: expDate,
        title: exp.title,
        site: exp.siteName || exp.siteId,
        amount: Number(exp.amount || 0),
      });
    }
  }

  const blocking_count =
    open_deliveries.length +
    problem_invoices.length +
    unmatched_driver_notes.length +
    pending_conservator_expenses.length;

  return {
    month_key: monthKey,
    is_ready_to_close: blocking_count === 0,
    open_deliveries,
    problem_invoices,
    unmatched_driver_notes,
    pending_conservator_expenses,
    blocking_count,
  };
}

export interface PostCloseImpactResult {
  document_month: string;
  is_closed_month: boolean;
  post_close_adjustment: boolean;
  alert_code: 'CLOSED_MONTH_DOCUMENT' | null;
  alert_message: string | null;
  effective_accounting_month: string;
}

/**
 * Sprawdza, czy dokument (WZ, faktura, paragon) z datą z zamkniętego miesiąca
 * wpadł po zamknięciu okresu (D2, C7).
 * Zwraca flagę post_close_adjustment oraz najbliższy otwarty okres rozliczeniowy.
 */
export function evaluatePostCloseImpact(params: {
  documentDate: string | null | undefined;
  closedMonths: string[];
  currentOpenMonth?: string;
}): PostCloseImpactResult {
  const docKey = toWarsawDateKey(params.documentDate) || getTodayWarsaw();
  const docMonth = getYearMonth(docKey);
  const closedSet = new Set(params.closedMonths || []);

  if (!closedSet.has(docMonth)) {
    return {
      document_month: docMonth,
      is_closed_month: false,
      post_close_adjustment: false,
      alert_code: null,
      alert_message: null,
      effective_accounting_month: docMonth,
    };
  }

  let candidate = params.currentOpenMonth || getNextYearMonth(docMonth);
  let guard = 0;
  while (closedSet.has(candidate) && guard < 24) {
    candidate = getNextYearMonth(candidate);
    guard += 1;
  }

  return {
    document_month: docMonth,
    is_closed_month: true,
    post_close_adjustment: true,
    alert_code: 'CLOSED_MONTH_DOCUMENT',
    alert_message: `Dokument z datą z zamkniętego miesiąca (${docMonth}). Zaksięgowano jako korektę w otwartym okresie ${candidate} bez mutacji zamkniętych sum.`,
    effective_accounting_month: candidate,
  };
}
