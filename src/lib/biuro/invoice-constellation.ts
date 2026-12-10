// src/lib/biuro/invoice-constellation.ts
//
// Czyste funkcje domenowe i geometria dla wielopoziomowej Mapy Powiązań (3D/2D):
// Poziom 1: Budowa (bezpośrednie dokumenty <= 10 lub automatyczne Klastry > 10)
// Poziom 1.5: Klaster (Typ strumienia lub Dostawca)
// Poziom 2: Faktura KSeF (wszystkie podpięte WZ także z poprzedniego miesiąca, braki, meldunek, naprawy)
// Poziom 3: Dokument WZ (wszystkie faktury KSeF, meldunek/audyt, naprawy, nierozliczona reszta)

import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import {
  getInvoiceStatusMeta,
  isDirectNoWzInvoice,
  isNeedsClassificationInvoice,
  isSubcontractorInvoice,
  isWithWzInvoice,
} from '@/lib/biuro/document-labels';
import {
  calculateSiteBiuroCostLedger,
  getDeliveryRemainingNet,
  getInvoiceNetForSite,
  isDeliveryOpenOrPartial,
} from '@/lib/biuro/site-cost-ledger';
import { getTodayWarsaw, getYearMonth } from '@/lib/biuro/date-utils';

export type ConstellationLevelKind = 'SITE' | 'CLUSTER' | 'INVOICE' | 'WZ';

export type ConstellationNodeKind =
  | 'CLUSTER'
  | 'INVOICE'
  | 'WZ'
  | 'RECEIPT'
  | 'MISSING_ITEMS'
  | 'PRICE_ALERT'
  | 'DRIVER_NOTE'
  | 'REPAIR_EXPENSE';

export type SiteConstellationMode = 'SMART_FLOW' | 'INCLUDE_PARTIAL_WZ';

export type SiteGroupingMode = 'BY_TYPE' | 'BY_VENDOR' | 'PROBLEMS_ONLY';

export type ConstellationClusterKind =
  | 'PROBLEMS'
  | 'INVOICES_WITH_WZ'
  | 'DIRECT_KSEF'
  | 'SUBCONTRACTORS'
  | 'LOOSE_WZ'
  | 'RECEIPTS'
  | 'DRIVER_NOTES'
  | 'VENDOR';

export interface ConstellationDriverNoteInput {
  id: string;
  driver_name?: string | null;
  event_date?: string | null;
  created_at_iso?: string | null;
  site_id?: string | null;
  site_hint?: string | null;
  vendor_hint?: string | null;
  purchase_mode?: string | null;
  wz_ref?: string | null;
  items?: Array<{ name: string; quantity?: number | null; unit?: string | null }>;
  raw_text?: string | null;
  purpose_note?: string | null;
  is_repair_expense?: boolean;
  matched_document_no?: string | null;
  matched_document_type?: string | null;
}

export type ConstellationDrillTarget =
  | {
      level: 'CLUSTER';
      clusterId: string;
      clusterKind: ConstellationClusterKind;
      label: string;
      vendorKey?: string;
    }
  | { level: 'INVOICE'; invoiceKey: string; label: string }
  | { level: 'WZ'; reconciliationId: string; label: string };

export interface ConstellationLinePreview {
  name: string;
  quantity: number | string;
  unit: string;
  unitPriceNet?: number | null;
  totalNet: number;
  tag?: string;
  alertReason?: string;
}

export interface ConstellationNodeData {
  id: string;
  kind: ConstellationNodeKind;
  title: string;
  subtitle: string;
  metaHint?: string;
  badgeText: string;
  itemsCount: number;
  amountNet: number | null;
  statusTone: 'ok' | 'warning' | 'danger' | 'info' | 'muted';
  blinking: boolean;
  priorityScore: number;
  date?: string | null;
  vendorName?: string;
  vendorKey?: string;
  hasDriverNote?: boolean;
  postCloseAdjustment?: boolean;
  isFromOtherMonth?: boolean;
  clusterKind?: ConstellationClusterKind;
  clusterCount?: number;
  reconciliationId?: string;
  wzNumber?: string;
  invoiceNumber?: string;
  driverNoteId?: string;
  repairExpenseId?: string;
  drillTarget?: ConstellationDrillTarget;
  items: ConstellationLinePreview[];
}

export interface ConstellationCenterRow {
  lp: number;
  nodeId?: string;
  name: string;
  sublabel: string;
  rightBadge: string;
  rightTone: 'ok' | 'warning' | 'danger' | 'info' | 'muted';
  totalNet: number | null;
  isProblem?: boolean;
  hasDriverNote?: boolean;
  date?: string | null;
  vendorName?: string;
  postCloseAdjustment?: boolean;
  drillTarget?: ConstellationDrillTarget;
}

export interface ConstellationCenterData {
  kind: ConstellationLevelKind;
  superTitle: string;
  title: string;
  subtitle: string;
  metaLine: string;
  badgeText: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  drawerSummaryLeftLabel: string;
  drawerSummaryLeftValue: string;
  drawerSummaryRightLabel: string;
  drawerSummaryRightValue: string;
  rowsHeading: string;
  coveragePct: number;
  hasDiscrepancy: boolean;
  discrepancyReasons: string[];
  billingMonth?: string | 'ALL';
  isClosedMonth?: boolean;
  closedMonthAdjustmentsCount?: number;
  postCloseAdjustment?: boolean;
  groupingUsed?: 'DIRECT' | 'CLUSTERS';
  totalRawItemsCount?: number;
  allRows: ConstellationCenterRow[];
}

export interface UnifiedConstellationModel {
  center: ConstellationCenterData;
  nodes: ConstellationNodeData[];
}

export interface PositionedConstellationNode {
  node: ConstellationNodeData;
  x: number;
  y: number;
  ring: 1 | 2;
  angleRad: number;
  connectorPath: string;
  depthOffsetZ: number;
}

export interface ConstellationLayoutResult {
  width: number;
  height: number;
  cx: number;
  cy: number;
  layoutMode: 'RADIAL' | 'HIERARCHICAL';
  positioned: PositionedConstellationNode[];
}

export interface ConstellationPageResult {
  pageNodes: ConstellationNodeData[];
  page: number;
  totalPages: number;
  totalCount: number;
  startIndex: number;
  endIndex: number;
}

export const DEFAULT_CLUSTER_THRESHOLD = 10;
export const DEFAULT_ORBIT_PAGE_SIZE = 10;

const REPAIR_LINKED_SOURCE_TYPES = new Set([
  'WZ_REPAIR',
  'FV_REPAIR',
  'KSEF_VOICE_REPAIR',
]);

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function formatPlnShort(n: number): string {
  return `${round2(n).toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function getInvoiceUniqueKey(
  inv: Pick<KSeFMatchResult, 'invoice_number'> & { id?: string }
): string {
  return inv.id || inv.invoice_number;
}

/**
 * Spójne mapowanie site_id z BiuroSitesTreePanel (nieznane lub puste ID trafia do UNASSIGNED).
 */
export function resolveConstellationSiteKey(
  rawSiteId: string | null | undefined,
  knownSiteIds: Set<string>
): string {
  return rawSiteId && knownSiteIds.has(rawSiteId) ? rawSiteId : 'UNASSIGNED';
}

/**
 * Sprawdza, czy faktura należy do danej budowy w widoku Mapy / Paska budów.
 * Wspiera faktury zbiorcze wielobudowowe (`is_multi_site` + `site_allocations`),
 * dzięki czemu nie znikają z poszczególnych budów i nie wpadają sztucznie do `UNASSIGNED`.
 */
export function doesInvoiceBelongToConstellationSite(
  inv: Pick<KSeFMatchResult, 'target_site_id' | 'suggested_site_id' | 'is_multi_site' | 'site_allocations'>,
  siteId: string,
  knownSiteIds: Set<string>
): boolean {
  if (inv.is_multi_site && Array.isArray(inv.site_allocations) && inv.site_allocations.length > 0) {
    return inv.site_allocations.some(
      alloc => resolveConstellationSiteKey(alloc.site_id, knownSiteIds) === siteId
    );
  }
  return resolveConstellationSiteKey(inv.target_site_id || inv.suggested_site_id, knownSiteIds) === siteId;
}

/**
 * Miesiąc rozliczeniowy faktury (zgodnie z month-closing.ts / final-audit.agent.ts):
 * billing_month || getYearMonth(delivery_date || invoice_date)
 */
export function getInvoiceBillingMonth(
  inv: Pick<KSeFMatchResult, 'billing_month' | 'delivery_date' | 'invoice_date'>
): string {
  if (inv.billing_month && /^\d{4}-\d{2}$/.test(inv.billing_month)) {
    return inv.billing_month;
  }
  return getYearMonth(inv.delivery_date || inv.invoice_date);
}

export function getDeliveryBillingMonth(d: ReconciledDelivery): string {
  return getYearMonth(d.metadata?.document_date || d.metadata?.created_at);
}

export function getDriverNoteBillingMonth(n: ConstellationDriverNoteInput): string {
  return getYearMonth(n.event_date || n.created_at_iso);
}

export function getExpenseBillingMonth(e: SiteExpenseRecord): string {
  return getYearMonth(e.date || e.createdAt);
}

/**
 * Zbiera posortowaną malejąco (najnowsze na górze) listę dostępnych miesięcy rozliczeniowych YYYY-MM.
 */
export function collectAvailableBillingMonths(opts: {
  invoices?: Array<KSeFMatchResult & { id?: string }>;
  deliveries?: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  currentMonth?: string;
}): string[] {
  const months = new Set<string>();
  const currentMonth = opts.currentMonth || getYearMonth(getTodayWarsaw());
  if (currentMonth) months.add(currentMonth);

  for (const cm of opts.closedMonths || []) {
    if (/^\d{4}-\d{2}$/.test(cm)) months.add(cm);
  }
  for (const inv of opts.invoices || []) {
    const m = getInvoiceBillingMonth(inv);
    if (m) months.add(m);
  }
  for (const d of opts.deliveries || []) {
    const m = getDeliveryBillingMonth(d);
    if (m) months.add(m);
  }
  for (const n of opts.driverNotes || []) {
    const m = getDriverNoteBillingMonth(n);
    if (m) months.add(m);
  }
  for (const e of opts.siteExpenses || []) {
    const m = getExpenseBillingMonth(e);
    if (m) months.add(m);
  }

  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

/**
 * Wybiera domyślny miesiąc rozliczeniowy:
 * bieżący miesiąc (jeśli nie jest zamknięty) lub ostatni otwarty miesiąc z dostępnych.
 */
export function resolveDefaultBillingMonth(opts: {
  invoices?: Array<KSeFMatchResult & { id?: string }>;
  deliveries?: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  currentMonth?: string;
}): string {
  const currentMonth = opts.currentMonth || getYearMonth(getTodayWarsaw());
  const closedSet = new Set(opts.closedMonths || []);
  const available = collectAvailableBillingMonths({ ...opts, currentMonth });

  if (currentMonth && !closedSet.has(currentMonth)) {
    // Jeśli w bieżącym miesiącu są dane lub nie ma innych otwartych, wybierz bieżący;
    // w przeciwnym razie sprawdź czy istnieje nowszy/ostatni otwarty miesiąc z danymi.
    const hasDataInCurrent =
      (opts.invoices || []).some(i => getInvoiceBillingMonth(i) === currentMonth) ||
      (opts.deliveries || []).some(d => getDeliveryBillingMonth(d) === currentMonth) ||
      (opts.driverNotes || []).some(n => getDriverNoteBillingMonth(n) === currentMonth) ||
      (opts.siteExpenses || []).some(e => getExpenseBillingMonth(e) === currentMonth);
    if (hasDataInCurrent) return currentMonth;
  }

  const latestOpenWithData = available.find(m => {
    if (closedSet.has(m)) return false;
    return (
      (opts.invoices || []).some(i => getInvoiceBillingMonth(i) === m) ||
      (opts.deliveries || []).some(d => getDeliveryBillingMonth(d) === m) ||
      (opts.driverNotes || []).some(n => getDriverNoteBillingMonth(n) === m) ||
      (opts.siteExpenses || []).some(e => getExpenseBillingMonth(e) === m)
    );
  });

  if (latestOpenWithData) return latestOpenWithData;
  const anyOpen = available.find(m => !closedSet.has(m));
  return anyOpen || currentMonth || available[0] || '';
}

function normalizeVendorKey(nameOrNip: string | null | undefined): { key: string; label: string } {
  const clean = (nameOrNip || '').trim();
  if (!clean) {
    return { key: '__OTHER__', label: 'Pozostali / Bez dostawcy' };
  }
  const key = clean
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,]/g, '');
  return { key, label: clean };
}

function computePriorityScore(
  statusTone: ConstellationNodeData['statusTone'],
  blinking: boolean
): number {
  if (statusTone === 'danger' && blinking) return 100;
  if (statusTone === 'danger') return 85;
  if (statusTone === 'warning' && blinking) return 75;
  if (statusTone === 'warning') return 55;
  if (statusTone === 'info' && blinking) return 45;
  if (statusTone === 'info') return 30;
  if (statusTone === 'ok') return 15;
  return 5;
}

function sortNodesByPriority(nodes: ConstellationNodeData[]): ConstellationNodeData[] {
  return [...nodes].sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    const amtDiff = (b.amountNet ?? 0) - (a.amountNet ?? 0);
    if (Math.abs(amtDiff) > 0.009) return amtDiff;
    return (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title);
  });
}

function isProblemNode(node: ConstellationNodeData): boolean {
  return node.statusTone === 'danger' || node.statusTone === 'warning' || node.blinking;
}

export function getWzDriverNoteSummary(
  delivery: ReconciledDelivery | undefined,
  driverNotes: ConstellationDriverNoteInput[] = []
): { hasNote: boolean; label: string; driverName?: string } {
  if (!delivery) {
    return { hasNote: false, label: 'Brak podglądu WZ' };
  }
  const wzNo = (delivery.metadata?.source_wz_id || delivery.reconciliation_id || '').toUpperCase();
  const matchedNote = driverNotes.find(
    n =>
      n.matched_document_no === delivery.reconciliation_id ||
      n.matched_document_no === delivery.metadata?.source_wz_id ||
      (n.wz_ref && n.wz_ref.toUpperCase() === wzNo)
  );
  if (matchedNote) {
    const drv = matchedNote.driver_name || delivery.driver_audit?.driver_name || 'kierowca';
    return { hasNote: true, label: `🎙️ Meld. ${drv}`, driverName: drv };
  }
  if (
    delivery.driver_audit?.driver_audio_text ||
    delivery.driver_audit?.is_physically_confirmed
  ) {
    const drv = delivery.driver_audit?.driver_name || 'kierowca';
    return { hasNote: true, label: `🎙️ Meld. ${drv}`, driverName: drv };
  }
  return { hasNote: false, label: '⚠️ Brak meldunku' };
}

function isExpenseLinkedToDocument(
  exp: SiteExpenseRecord,
  invoices: Array<KSeFMatchResult & { id?: string }>,
  deliveries: ReconciledDelivery[]
): boolean {
  if (exp.source_type && REPAIR_LINKED_SOURCE_TYPES.has(exp.source_type)) return true;
  if (exp.linked_doc_type === 'FAKTURA' || exp.linked_doc_type === 'WZ') return true;
  if (exp.linked_doc_no) {
    const noUpper = exp.linked_doc_no.toUpperCase();
    if (
      invoices.some(i => i.invoice_number.toUpperCase() === noUpper) ||
      deliveries.some(
        d =>
          d.metadata?.source_wz_id?.toUpperCase() === noUpper ||
          d.reconciliation_id.toUpperCase() === noUpper
      )
    ) {
      return true;
    }
  }
  if (exp.linked_note_id) {
    if (invoices.some(i => i.matched_driver_note?.note_id === exp.linked_note_id)) {
      return true;
    }
  }
  return false;
}

function formatDocumentLinkedRepairSubtitle(exp: SiteExpenseRecord, docLabel: string): string {
  const amtText = Number.isFinite(Number(exp.amount)) ? formatPlnShort(Number(exp.amount)) : '—';
  if (exp.approval_status === 'APPROVED') {
    return `Wliczone w ${docLabel} (${amtText}) · Konserwator zatwierdził`;
  }
  if (exp.approval_status === 'REJECTED') {
    return `Wliczone w ${docLabel} (${amtText}) · Odrzucono z karty sprzętu`;
  }
  return `Wliczone w ${docLabel} (${amtText}) · Karta sprzętu: u Konserwatora`;
}

interface SiteNodeEntry {
  node: ConstellationNodeData;
  row: ConstellationCenterRow;
  streamBucket: Exclude<ConstellationClusterKind, 'PROBLEMS' | 'VENDOR'>;
}

interface SitePreparedData {
  periodInvoices: Array<KSeFMatchResult & { id?: string }>;
  periodDeliveries: ReconciledDelivery[];
  periodDriverNotes: ConstellationDriverNoteInput[];
  periodExpenses: SiteExpenseRecord[];
  entries: SiteNodeEntry[];
  extraRows: ConstellationCenterRow[];
  looseWzCount: number;
  standaloneExpensesCount: number;
  problemCount: number;
  partialOpenWzRemainingNet: number;
  ledger: ReturnType<typeof calculateSiteBiuroCostLedger>;
  isClosedMonth: boolean;
}

function prepareSiteConstellationData(opts: {
  siteId: string;
  invoices: Array<KSeFMatchResult & { id?: string }>;
  deliveries: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  siteMode?: SiteConstellationMode;
  selectedMonth?: string | 'ALL';
  closedMonths?: string[];
}): SitePreparedData {
  const {
    siteId,
    invoices,
    deliveries,
    driverNotes = [],
    siteExpenses = [],
    siteMode = 'SMART_FLOW',
    selectedMonth = 'ALL',
    closedMonths = [],
  } = opts;

  const filterByMonth = selectedMonth && selectedMonth !== 'ALL';
  const periodInvoices = filterByMonth
    ? invoices.filter(inv => getInvoiceBillingMonth(inv) === selectedMonth)
    : invoices;
  const periodDeliveries = filterByMonth
    ? deliveries.filter(d => getDeliveryBillingMonth(d) === selectedMonth)
    : deliveries;
  const periodDriverNotes = filterByMonth
    ? driverNotes.filter(n => getDriverNoteBillingMonth(n) === selectedMonth)
    : driverNotes;
  const periodExpenses = filterByMonth
    ? siteExpenses.filter(e => getExpenseBillingMonth(e) === selectedMonth)
    : siteExpenses;

  // Jedno źródło prawdy dla sumy budowy: calculateSiteBiuroCostLedger.
  // Dla faktur wielobudowowych zachowujemy oryginalne `site_allocations`, aby liczyć wyłącznie udział bieżącej budowy!
  const normalizedInvoices = periodInvoices.map(inv =>
    inv.is_multi_site && Array.isArray(inv.site_allocations) && inv.site_allocations.length > 0
      ? inv
      : { ...inv, target_site_id: siteId }
  );
  const normalizedDeliveries = periodDeliveries.map(d => ({
    ...d,
    parties: { ...d.parties, target_site_id: siteId },
  }));
  const normalizedExpenses = periodExpenses.map(exp => ({
    ...exp,
    siteId,
  }));

  const ledger = calculateSiteBiuroCostLedger({
    siteId,
    deliveries: normalizedDeliveries,
    invoices: normalizedInvoices,
    siteExpenses: normalizedExpenses,
    closedMonths,
  });

  const entries: SiteNodeEntry[] = [];
  const extraRows: ConstellationCenterRow[] = [];
  let problemCount = 0;

  // Zbiór WZ przypiętych do faktur (z pełnej listy faktur, nie tylko bieżącego miesiąca,
  // żeby WZ rozliczona fakturą z początku kolejnego miesiąca nie wisiała fałszywie jako luźna)
  const invoicedWzKeys = new Set<string>();
  const matchedNoteIdsFromInvoices = new Set<string>();
  const matchedWzNumbersFromNotes = new Set<string>();

  for (const inv of invoices) {
    if (inv.matched_driver_note?.note_id) {
      matchedNoteIdsFromInvoices.add(inv.matched_driver_note.note_id);
    }
    for (const wzNo of inv.found_wz_numbers || []) {
      if (wzNo) invoicedWzKeys.add(wzNo.toUpperCase());
    }
    for (const m of inv.item_matches || []) {
      for (const ref of m.matched_deliveries || []) {
        if (ref.reconciliation_id) invoicedWzKeys.add(ref.reconciliation_id.toUpperCase());
        if (ref.wz_number) invoicedWzKeys.add(ref.wz_number.toUpperCase());
      }
    }
  }
  for (const d of deliveries) {
    if (d.metadata?.source_wz_id) matchedWzNumbersFromNotes.add(d.metadata.source_wz_id.toUpperCase());
    if (d.reconciliation_id) matchedWzNumbersFromNotes.add(d.reconciliation_id.toUpperCase());
  }

  // 1. Faktury budowy (z WZ + bezpośrednie + podwykonawcy + do klasyfikacji)
  for (const inv of periodInvoices) {
    const invKey = getInvoiceUniqueKey(inv);
    const invStatus = getInvoiceStatusMeta(inv.overall_status, inv.billing_bucket);
    const hasProblem =
      inv.overall_status === 'PARTIAL_MATCH' ||
      inv.overall_status === 'PRICE_DISCREPANCY' ||
      inv.overall_status === 'MISSING_WZ_ITEMS' ||
      isNeedsClassificationInvoice(inv) ||
      inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING';

    const waitingManager = isDirectNoWzInvoice(inv) && !inv.manager_signature?.is_signed;

    const tone: ConstellationNodeData['statusTone'] = hasProblem
      ? inv.overall_status === 'PRICE_DISCREPANCY'
        ? 'warning'
        : 'danger'
      : waitingManager || inv.post_close_adjustment
      ? 'warning'
      : isDirectNoWzInvoice(inv) || isSubcontractorInvoice(inv)
      ? 'info'
      : 'ok';

    if (hasProblem || inv.post_close_adjustment) problemCount++;

    const linkedRepairsOnInv = siteExpenses.filter(
      exp =>
        isExpenseLinkedToDocument(exp, invoices, deliveries) &&
        ((exp.linked_doc_no && exp.linked_doc_no === inv.invoice_number) ||
          (inv.matched_driver_note?.note_id && exp.linked_note_id === inv.matched_driver_note.note_id))
    );

    const wzCountOnInv = new Set(
      [
        ...(inv.found_wz_numbers || []),
        ...(inv.item_matches || []).flatMap(m => (m.matched_deliveries || []).map(r => r.wz_number)),
      ].filter(Boolean)
    ).size;

    const hasMatchedDriverNote =
      Boolean(inv.matched_driver_note) ||
      driverNotes.some(
        n => n.matched_document_no === inv.invoice_number || (inv.id && n.matched_document_no === inv.id)
      );

    const hintParts: string[] = [];
    if (wzCountOnInv > 0) hintParts.push(`${wzCountOnInv} WZ`);
    if (inv.missing_wz_numbers && inv.missing_wz_numbers.length > 0) {
      hintParts.push(`brak ${inv.missing_wz_numbers.join(', ')}`);
    }
    if (hasMatchedDriverNote) hintParts.push('🎙️ Meldunek ✓');
    if (linkedRepairsOnInv.length > 0) hintParts.push('🔧 zawiera naprawę');
    if (inv.post_close_adjustment) hintParts.push('⚠️ Korekta po zamkn.');

    const vendorInfo = normalizeVendorKey(inv.vendor_name || inv.vendor_nip);
    const itemCount = inv.item_matches?.length || 0;
    const itemsPreview: ConstellationLinePreview[] = (inv.item_matches || []).slice(0, 6).map(m => ({
      name: m.ksef_item_name,
      quantity: m.ksef_quantity,
      unit: m.ksef_unit,
      totalNet: round2(m.ksef_total_net),
      alertReason: m.alert_reason,
    }));

    const nodeId = `inv-${invKey}`;
    const blinking = hasProblem;
    const streamBucket: SiteNodeEntry['streamBucket'] = isSubcontractorInvoice(inv)
      ? 'SUBCONTRACTORS'
      : isDirectNoWzInvoice(inv)
      ? 'DIRECT_KSEF'
      : 'INVOICES_WITH_WZ';

    const shareForSite = getInvoiceNetForSite(inv, siteId);
    const effectiveInvNet =
      inv.is_multi_site && shareForSite.included
        ? shareForSite.netAmount
        : round2(inv.total_net_ksef || 0);
    if (inv.is_multi_site && shareForSite.included) {
      hintParts.push(`🔀 udział ${shareForSite.sharePct ?? ''}% z ${round2(inv.total_net_ksef || 0).toFixed(2)} zł`);
    }

    const node: ConstellationNodeData = {
      id: nodeId,
      kind: 'INVOICE',
      title: inv.invoice_number,
      subtitle: `${inv.vendor_name || inv.vendor_nip || 'Dostawca'} · ${invStatus.shortLabel}`,
      metaHint: hintParts.length > 0 ? hintParts.join(' · ') : undefined,
      badgeText: `${itemCount} poz.`,
      itemsCount: itemCount,
      amountNet: effectiveInvNet,
      statusTone: tone,
      blinking,
      priorityScore: computePriorityScore(tone, blinking),
      date: inv.delivery_date || inv.invoice_date,
      vendorName: vendorInfo.label,
      vendorKey: vendorInfo.key,
      hasDriverNote: hasMatchedDriverNote,
      postCloseAdjustment: Boolean(inv.post_close_adjustment),
      invoiceNumber: inv.invoice_number,
      drillTarget: { level: 'INVOICE', invoiceKey: invKey, label: inv.invoice_number },
      items: itemsPreview,
    };

    const row: ConstellationCenterRow = {
      lp: 0,
      nodeId,
      name: inv.invoice_number,
      sublabel: `${inv.vendor_name || inv.vendor_nip || ''} · ${hintParts.join(' · ') || invStatus.shortLabel}`,
      rightBadge: inv.post_close_adjustment
        ? 'Korekta'
        : hasProblem
        ? 'Wymaga uwagi'
        : isWithWzInvoice(inv)
        ? inv.is_multi_site
          ? 'FV zbiorcza'
          : 'FV z WZ'
        : isSubcontractorInvoice(inv)
        ? 'Podwykonawca'
        : 'Bez WZ',
      rightTone: tone,
      totalNet: effectiveInvNet,
      isProblem: hasProblem || Boolean(inv.post_close_adjustment),
      hasDriverNote: hasMatchedDriverNote,
      date: inv.delivery_date || inv.invoice_date,
      vendorName: vendorInfo.label,
      postCloseAdjustment: Boolean(inv.post_close_adjustment),
      drillTarget: { level: 'INVOICE', invoiceKey: invKey, label: inv.invoice_number },
    };

    entries.push({ node, row, streamBucket });
  }

  // 2. Luźne WZ (bez faktury rozliczeniowej) vs WZ częściowo rozliczone pod fakturami
  const openDeliveries = periodDeliveries.filter(isDeliveryOpenOrPartial);
  let looseWzCount = 0;
  let partialOpenWzRemainingNet = 0;

  for (const d of openDeliveries) {
    const remaining = getDeliveryRemainingNet(d);
    const wzNo = d.metadata.source_wz_id || d.reconciliation_id;
    const hasLinkedInvoice =
      Boolean(d.financial_summary.ksef_matched_invoice_no) ||
      (d.financial_summary.ksef_matched_invoice_nos?.length || 0) > 0 ||
      invoicedWzKeys.has(d.reconciliation_id.toUpperCase()) ||
      invoicedWzKeys.has(wzNo.toUpperCase());

    if (!hasLinkedInvoice) looseWzCount++;
    else partialOpenWzRemainingNet = round2(partialOpenWzRemainingNet + remaining);

    const noteSummary = getWzDriverNoteSummary(d, driverNotes);
    const vendorInfo = normalizeVendorKey(d.parties.vendor.name || d.parties.vendor.nip);

    // W domyślnym trybie SMART_FLOW pokazujemy przy budowie wyłącznie luźne WZ (bez żadnej FV);
    // WZ podpięte pod fakturę oglądamy po wejściu w głąb faktury (lub w trybie "+ Częściowe WZ")
    if (hasLinkedInvoice && siteMode !== 'INCLUDE_PARTIAL_WZ') {
      extraRows.push({
        lp: 0,
        name: `${wzNo} (część poza FV)`,
        sublabel: `${d.parties.vendor.name} · ${noteSummary.label}`,
        rightBadge: 'W toku FV',
        rightTone: 'warning',
        totalNet: remaining,
        isProblem: true,
        hasDriverNote: noteSummary.hasNote,
        date: d.metadata.document_date || d.metadata.created_at?.slice(0, 10),
        vendorName: vendorInfo.label,
        drillTarget: { level: 'WZ', reconciliationId: d.reconciliation_id, label: wzNo },
      });
      continue;
    }

    const isHitl = d.metadata.status.startsWith('PENDING_HITL');
    if (isHitl) problemCount++;

    const tone: ConstellationNodeData['statusTone'] = isHitl ? 'danger' : 'warning';
    const nodeId = `open-wz-${d.reconciliation_id}`;
    const node: ConstellationNodeData = {
      id: nodeId,
      kind: 'WZ',
      title: wzNo,
      subtitle: `${d.parties.vendor.name || 'Dostawca'} · ${
        hasLinkedInvoice ? 'Częściowo zafakt.' : 'Luźna WZ (brak FV)'
      }`,
      metaHint: noteSummary.label,
      badgeText: `${d.items?.length || 0} poz.`,
      itemsCount: d.items?.length || 0,
      amountNet: remaining,
      statusTone: tone,
      blinking: isHitl,
      priorityScore: computePriorityScore(tone, isHitl),
      date: d.metadata.document_date || d.metadata.created_at?.slice(0, 10),
      vendorName: vendorInfo.label,
      vendorKey: vendorInfo.key,
      hasDriverNote: noteSummary.hasNote,
      reconciliationId: d.reconciliation_id,
      wzNumber: wzNo,
      drillTarget: { level: 'WZ', reconciliationId: d.reconciliation_id, label: wzNo },
      items: (d.items || []).slice(0, 6).map(it => ({
        name: it.raw.name,
        quantity: it.remaining_quantity ?? it.raw.quantity,
        unit: it.raw.unit,
        unitPriceNet: it.raw.unit_price_net ?? null,
        totalNet: round2((it.remaining_quantity ?? it.raw.quantity) * (it.raw.unit_price_net || 0)),
      })),
    };

    const row: ConstellationCenterRow = {
      lp: 0,
      nodeId,
      name: wzNo,
      sublabel: `${d.parties.vendor.name} · ${noteSummary.label}`,
      rightBadge: hasLinkedInvoice ? 'Częściowa WZ' : 'Luźna WZ',
      rightTone: tone,
      totalNet: remaining,
      isProblem: true,
      hasDriverNote: noteSummary.hasNote,
      date: d.metadata.document_date || d.metadata.created_at?.slice(0, 10),
      vendorName: vendorInfo.label,
      drillTarget: { level: 'WZ', reconciliationId: d.reconciliation_id, label: wzNo },
    };

    entries.push({ node, row, streamBucket: 'LOOSE_WZ' });
  }

  // 3. Oczekujące meldunki kierowców (wyłącznie niespięte jeszcze z żadną FV ani WZ)
  const unmatchedNotes = periodDriverNotes.filter(n => {
    if (n.matched_document_no) return false;
    if (matchedNoteIdsFromInvoices.has(n.id)) return false;
    if (n.wz_ref && matchedWzNumbersFromNotes.has(n.wz_ref.toUpperCase())) return false;
    return true;
  });

  for (const note of unmatchedNotes) {
    const label = note.vendor_hint
      ? `${note.driver_name || 'Kierowca'} (${note.vendor_hint})`
      : note.driver_name || 'Meldunek kierowcy';
    const isDirect = note.purchase_mode === 'DIRECT_KSEF';
    if (isDirect) problemCount++;

    const vendorInfo = normalizeVendorKey(note.vendor_hint);
    const nodeId = `note-${note.id}`;
    const node: ConstellationNodeData = {
      id: nodeId,
      kind: 'DRIVER_NOTE',
      title: label,
      subtitle: isDirect
        ? `Zakup bez WZ · czeka na FV (${note.event_date || 'brak daty'})`
        : `Zgłoszenie WZ · czeka na dokument`,
      metaHint: 'Po nadejściu FV podepnie się automatycznie',
      badgeText: isDirect ? 'Direct KSeF' : 'Meldunek',
      itemsCount: note.items?.length || 1,
      amountNet: null,
      statusTone: 'info',
      blinking: isDirect,
      priorityScore: computePriorityScore('info', isDirect),
      date: note.event_date || note.created_at_iso?.slice(0, 10),
      vendorName: vendorInfo.label,
      vendorKey: vendorInfo.key,
      hasDriverNote: true,
      driverNoteId: note.id,
      items:
        note.items && note.items.length > 0
          ? note.items.map(it => ({
              name: it.name,
              quantity: it.quantity ?? '?',
              unit: it.unit || '',
              totalNet: 0,
            }))
          : [
              {
                name: note.raw_text || 'Notatka kierowcy',
                quantity: 1,
                unit: 'zgł.',
                totalNet: 0,
              },
            ],
    };

    const row: ConstellationCenterRow = {
      lp: 0,
      nodeId,
      name: label,
      sublabel: note.raw_text || (isDirect ? 'Zakup bez WZ' : 'Czeka na WZ'),
      rightBadge: isDirect ? 'Czeka na KSeF' : 'Meldunek',
      rightTone: 'info',
      totalNet: null,
      isProblem: isDirect,
      hasDriverNote: true,
      date: note.event_date || note.created_at_iso?.slice(0, 10),
      vendorName: vendorInfo.label,
    };

    entries.push({ node, row, streamBucket: 'DRIVER_NOTES' });
  }

  // 4. Paragony i koszty własne (WYŁĄCZNIE samodzielne paragony/koszty nieujęte w FV/WZ)
  const standaloneExpenses = periodExpenses.filter(
    exp => !isExpenseLinkedToDocument(exp, invoices, deliveries)
  );

  for (const exp of standaloneExpenses) {
    const isPending = exp.approval_status === 'PENDING_CONSERVATOR';
    const isRejected = exp.approval_status === 'REJECTED';
    const isApproved = !isPending && !isRejected;
    const amt = round2(exp.amount || 0);

    if (isPending) problemCount++;

    const tone: ConstellationNodeData['statusTone'] = isRejected
      ? 'danger'
      : isPending
      ? 'warning'
      : 'ok';

    const statusDesc = isApproved
      ? '✅ Doliczono do kosztu budowy'
      : isRejected
      ? '❌ Odrzucono (nie wliczono w sumę)'
      : '⏳ Jeszcze nie wliczono w sumę (akceptacja)';

    const vendorInfo = normalizeVendorKey(exp.vendor_name || exp.category || 'Paragony');
    const nodeId = `receipt-${exp.id}`;
    const node: ConstellationNodeData = {
      id: nodeId,
      kind: 'RECEIPT',
      title: exp.title,
      subtitle: `${exp.vendor_name || exp.category || 'Paragon'} · ${exp.date || ''}`.trim(),
      metaHint: statusDesc,
      badgeText: exp.source_type === 'PARAGON' ? 'Paragon' : exp.category || 'Paragon',
      itemsCount: exp.items_preview?.length || 1,
      amountNet: amt,
      statusTone: tone,
      blinking: isPending,
      priorityScore: computePriorityScore(tone, isPending),
      date: exp.date || exp.createdAt?.slice(0, 10),
      vendorName: vendorInfo.label,
      vendorKey: vendorInfo.key,
      repairExpenseId: exp.id,
      items:
        exp.items_preview && exp.items_preview.length > 0
          ? exp.items_preview.map(it => ({
              name: it.name,
              quantity: it.quantity ?? 1,
              unit: it.unit || 'szt',
              totalNet: it.total_net ?? 0,
            }))
          : [
              {
                name: exp.notes || exp.title,
                quantity: 1,
                unit: 'poz.',
                totalNet: amt,
              },
            ],
    };

    const row: ConstellationCenterRow = {
      lp: 0,
      nodeId,
      name: `Paragon: ${exp.title}`,
      sublabel: statusDesc,
      rightBadge: isApproved ? 'Doliczono' : isPending ? 'Oczekuje' : 'Odrzucono',
      rightTone: tone,
      totalNet: amt,
      isProblem: isPending || isRejected,
      date: exp.date || exp.createdAt?.slice(0, 10),
      vendorName: vendorInfo.label,
    };

    entries.push({ node, row, streamBucket: 'RECEIPTS' });
  }

  return {
    periodInvoices,
    periodDeliveries,
    periodDriverNotes,
    periodExpenses,
    entries,
    extraRows,
    looseWzCount,
    standaloneExpensesCount: standaloneExpenses.length,
    problemCount,
    partialOpenWzRemainingNet,
    ledger,
    isClosedMonth: Boolean(filterByMonth && closedMonths.includes(selectedMonth)),
  };
}

function buildTypeClusterNodes(entries: SiteNodeEntry[]): ConstellationNodeData[] {
  const clusterMeta: Record<
    Exclude<ConstellationClusterKind, 'VENDOR'>,
    { title: string; badge: string; defaultTone: ConstellationNodeData['statusTone'] }
  > = {
    PROBLEMS: { title: 'Wymagają uwagi / Braki', badge: 'Alerty', defaultTone: 'danger' },
    INVOICES_WITH_WZ: { title: 'Faktury z WZ', badge: 'FV z WZ', defaultTone: 'ok' },
    DIRECT_KSEF: { title: 'Faktury bezpośrednie', badge: 'Direct KSeF', defaultTone: 'info' },
    SUBCONTRACTORS: { title: 'Podwykonawcy / Usługi', badge: 'Usługi', defaultTone: 'info' },
    LOOSE_WZ: { title: 'Luźne WZ (bez FV)', badge: 'Luźne WZ', defaultTone: 'warning' },
    RECEIPTS: { title: 'Paragony / Koszty własne', badge: 'Paragony', defaultTone: 'ok' },
    DRIVER_NOTES: { title: 'Oczekujące meldunki', badge: 'Meldunki', defaultTone: 'info' },
  };

  const clusters: ConstellationNodeData[] = [];

  const problemEntries = entries.filter(e => isProblemNode(e.node));
  if (problemEntries.length > 0) {
    const sum = round2(problemEntries.reduce((acc, e) => acc + (e.node.amountNet || 0), 0));
    const hasDanger = problemEntries.some(e => e.node.statusTone === 'danger');
    const tone: ConstellationNodeData['statusTone'] = hasDanger ? 'danger' : 'warning';
    clusters.push({
      id: 'cluster-PROBLEMS',
      kind: 'CLUSTER',
      clusterKind: 'PROBLEMS',
      clusterCount: problemEntries.length,
      title: clusterMeta.PROBLEMS.title,
      subtitle: `${problemEntries.length} dok. do decyzji / wyjaśnienia`,
      metaHint: 'Kliknij 2× aby otworzyć tylko alerty',
      badgeText: `${problemEntries.length} alert.`,
      itemsCount: problemEntries.length,
      amountNet: sum > 0 ? sum : null,
      statusTone: tone,
      blinking: true,
      priorityScore: 110,
      drillTarget: {
        level: 'CLUSTER',
        clusterId: 'cluster-PROBLEMS',
        clusterKind: 'PROBLEMS',
        label: clusterMeta.PROBLEMS.title,
      },
      items: problemEntries.slice(0, 6).map(e => ({
        name: e.node.title,
        quantity: e.node.itemsCount || 1,
        unit: 'poz.',
        totalNet: e.node.amountNet || 0,
        alertReason: e.node.metaHint || e.node.subtitle,
      })),
    });
  }

  const orderedKinds: Array<Exclude<ConstellationClusterKind, 'PROBLEMS' | 'VENDOR'>> = [
    'INVOICES_WITH_WZ',
    'DIRECT_KSEF',
    'SUBCONTRACTORS',
    'LOOSE_WZ',
    'RECEIPTS',
    'DRIVER_NOTES',
  ];

  for (const kind of orderedKinds) {
    const group = entries.filter(e => e.streamBucket === kind);
    if (group.length === 0) continue;
    const meta = clusterMeta[kind];
    const sum = round2(group.reduce((acc, e) => acc + (e.node.amountNet || 0), 0));
    const dangerCount = group.filter(e => e.node.statusTone === 'danger').length;
    const warnCount = group.filter(e => e.node.statusTone === 'warning').length;
    const tone: ConstellationNodeData['statusTone'] =
      dangerCount > 0 ? 'danger' : warnCount > 0 ? 'warning' : meta.defaultTone;
    const blinking = dangerCount > 0;

    const hintParts: string[] = [];
    if (dangerCount > 0) hintParts.push(`${dangerCount} z uwagami`);
    if (kind === 'RECEIPTS') {
      const pendingCnt = group.filter(e => e.node.blinking).length;
      if (pendingCnt > 0) hintParts.push(`${pendingCnt} czeka na akcept.`);
    }
    if (kind === 'LOOSE_WZ') {
      const noNote = group.filter(e => e.node.hasDriverNote === false).length;
      if (noNote > 0) hintParts.push(`${noNote} bez meldunku`);
    }

    clusters.push({
      id: `cluster-${kind}`,
      kind: 'CLUSTER',
      clusterKind: kind,
      clusterCount: group.length,
      title: meta.title,
      subtitle: `${group.length} dok. w tej grupie`,
      metaHint: hintParts.length > 0 ? hintParts.join(' · ') : 'Kliknij 2× aby rozwinąć grupę',
      badgeText: `${group.length} dok.`,
      itemsCount: group.length,
      amountNet: kind === 'DRIVER_NOTES' ? null : sum,
      statusTone: tone,
      blinking,
      priorityScore: computePriorityScore(tone, blinking),
      drillTarget: {
        level: 'CLUSTER',
        clusterId: `cluster-${kind}`,
        clusterKind: kind,
        label: meta.title,
      },
      items: group.slice(0, 6).map(e => ({
        name: e.node.title,
        quantity: e.node.itemsCount || 1,
        unit: 'poz.',
        totalNet: e.node.amountNet || 0,
      })),
    });
  }

  return sortNodesByPriority(clusters);
}

function buildVendorClusterNodes(entries: SiteNodeEntry[]): ConstellationNodeData[] {
  const byVendor = new Map<string, { label: string; items: SiteNodeEntry[] }>();
  for (const e of entries) {
    const key = e.node.vendorKey || '__OTHER__';
    const label = e.node.vendorName || 'Pozostali / Bez dostawcy';
    const existing = byVendor.get(key) || { label, items: [] };
    existing.items.push(e);
    byVendor.set(key, existing);
  }

  const clusters: ConstellationNodeData[] = [];
  for (const [vendorKey, group] of byVendor.entries()) {
    const fvCount = group.items.filter(e => e.node.kind === 'INVOICE').length;
    const wzCount = group.items.filter(e => e.node.kind === 'WZ').length;
    const recCount = group.items.filter(e => e.node.kind === 'RECEIPT').length;
    const noteCount = group.items.filter(e => e.node.kind === 'DRIVER_NOTE').length;
    const sum = round2(group.items.reduce((acc, e) => acc + (e.node.amountNet || 0), 0));

    const dangerCount = group.items.filter(e => e.node.statusTone === 'danger').length;
    const warnCount = group.items.filter(e => e.node.statusTone === 'warning').length;
    const tone: ConstellationNodeData['statusTone'] =
      dangerCount > 0 ? 'danger' : warnCount > 0 ? 'warning' : fvCount > 0 ? 'ok' : 'info';
    const blinking = dangerCount > 0;

    const parts: string[] = [];
    if (fvCount > 0) parts.push(`${fvCount} FV`);
    if (wzCount > 0) parts.push(`${wzCount} luźne WZ`);
    if (recCount > 0) parts.push(`${recCount} parag.`);
    if (noteCount > 0) parts.push(`${noteCount} meld.`);

    const hintParts: string[] = [];
    if (dangerCount > 0) hintParts.push(`${dangerCount} wymaga uwagi`);
    else if (wzCount > 0 && fvCount > 0) hintParts.push('FV + luźne WZ razem');
    else if (wzCount > 0) hintParts.push('Czeka na fakturę');

    clusters.push({
      id: `cluster-vendor-${vendorKey}`,
      kind: 'CLUSTER',
      clusterKind: 'VENDOR',
      clusterCount: group.items.length,
      vendorKey,
      vendorName: group.label,
      title: group.label,
      subtitle: parts.join(' · ') || `${group.items.length} dok.`,
      metaHint: hintParts.length > 0 ? hintParts.join(' · ') : 'Kliknij 2× aby rozwinąć dostawcę',
      badgeText: `${group.items.length} dok.`,
      itemsCount: group.items.length,
      amountNet: sum > 0 ? sum : null,
      statusTone: tone,
      blinking,
      priorityScore: computePriorityScore(tone, blinking),
      drillTarget: {
        level: 'CLUSTER',
        clusterId: `cluster-vendor-${vendorKey}`,
        clusterKind: 'VENDOR',
        label: group.label,
        vendorKey,
      },
      items: group.items.slice(0, 6).map(e => ({
        name: e.node.title,
        quantity: e.node.itemsCount || 1,
        unit: 'poz.',
        totalNet: e.node.amountNet || 0,
      })),
    });
  }

  return sortNodesByPriority(clusters);
}

/**
 * POZIOM 1: Budowa w centrum.
 * - Poniżej `clusterThreshold` (domyślnie 10) w trybie BY_TYPE: bezpośrednie karty dokumentów.
 * - Powyżej `clusterThreshold` w trybie BY_TYPE: automatyczne klastry strumieni kosztów.
 * - W trybie BY_VENDOR: klastry dostawców (zestawiające FV z luźnymi WZ danej hurtowni).
 * - W trybie PROBLEMS_ONLY: wyłącznie dokumenty wymagające decyzji/uwagi.
 * Suma budowy pochodzi zawsze z `calculateSiteBiuroCostLedger`.
 */
export function buildSiteConstellationModel(opts: {
  siteId: string;
  siteName: string;
  siteLocation?: string;
  invoices: Array<KSeFMatchResult & { id?: string }>;
  deliveries: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  siteMode?: SiteConstellationMode;
  groupingMode?: SiteGroupingMode;
  selectedMonth?: string | 'ALL';
  closedMonths?: string[];
  clusterThreshold?: number;
}): UnifiedConstellationModel {
  const {
    siteId,
    siteName,
    siteLocation,
    groupingMode = 'BY_TYPE',
    selectedMonth = 'ALL',
    clusterThreshold = DEFAULT_CLUSTER_THRESHOLD,
  } = opts;

  const prepared = prepareSiteConstellationData(opts);
  const sortedEntries = [...prepared.entries].sort((a, b) => {
    if (b.node.priorityScore !== a.node.priorityScore) {
      return b.node.priorityScore - a.node.priorityScore;
    }
    return (b.node.amountNet ?? 0) - (a.node.amountNet ?? 0);
  });

  let nodes: ConstellationNodeData[];
  let groupingUsed: 'DIRECT' | 'CLUSTERS' = 'DIRECT';

  if (groupingMode === 'PROBLEMS_ONLY') {
    nodes = sortNodesByPriority(sortedEntries.map(e => e.node).filter(isProblemNode));
    groupingUsed = 'DIRECT';
  } else if (groupingMode === 'BY_VENDOR') {
    nodes = buildVendorClusterNodes(sortedEntries);
    groupingUsed = 'CLUSTERS';
  } else if (sortedEntries.length > clusterThreshold) {
    nodes = buildTypeClusterNodes(sortedEntries);
    groupingUsed = 'CLUSTERS';
  } else {
    nodes = sortNodesByPriority(sortedEntries.map(e => e.node));
    groupingUsed = 'DIRECT';
  }

  const allRows: ConstellationCenterRow[] = [
    ...sortedEntries.map(e => e.row),
    ...prepared.extraRows,
  ].map((row, idx) => ({ ...row, lp: idx + 1 }));

  const discrepancyReasons: string[] = [];
  if (prepared.problemCount > 0) {
    discrepancyReasons.push(`${prepared.problemCount} dok. wymaga uwagi`);
  }
  if (prepared.ledger.closedMonthAdjustmentsCount > 0) {
    discrepancyReasons.push(`${prepared.ledger.closedMonthAdjustmentsCount} kor. po zamkn.`);
  }

  const hasDiscrepancy = prepared.problemCount > 0;
  const totalDocs = prepared.entries.length;
  const settledCount = prepared.periodInvoices.filter(
    i => i.overall_status === 'FULLY_MATCHED' || i.overall_status === 'DIRECT_INVOICE_APPROVED'
  ).length;
  const coveragePct =
    prepared.periodInvoices.length > 0
      ? Math.round((settledCount / prepared.periodInvoices.length) * 100)
      : totalDocs === 0
      ? 100
      : 50;

  const periodSuffix = selectedMonth && selectedMonth !== 'ALL' ? ` · ${selectedMonth}` : ' · Cała budowa';

  return {
    center: {
      kind: 'SITE',
      superTitle: `Budowa (Poziom 1)${periodSuffix}`,
      title: siteName,
      subtitle: siteLocation || `ID: ${siteId}`,
      metaLine: `${prepared.periodInvoices.length} FV · ${prepared.looseWzCount} luźnych WZ · ${prepared.standaloneExpensesCount} parag.`,
      badgeText: hasDiscrepancy ? `${prepared.problemCount} UWAGA` : `${totalDocs} DOK.`,
      primaryMetricLabel: 'Dokumenty',
      primaryMetricValue: `${prepared.periodInvoices.length} FV · ${prepared.looseWzCount} WZ`,
      secondaryMetricLabel: 'Łącznie netto',
      secondaryMetricValue: formatPlnShort(prepared.ledger.grandTotalCost),
      drawerSummaryLeftLabel:
        prepared.partialOpenWzRemainingNet > 0
          ? `Koszt budowy (w tym ${formatPlnShort(prepared.partialOpenWzRemainingNet)} z częśc. WZ)`
          : selectedMonth && selectedMonth !== 'ALL'
          ? `Koszt w okresie ${selectedMonth}`
          : 'Łączny koszt budowy',
      drawerSummaryLeftValue: formatPlnShort(prepared.ledger.grandTotalCost),
      drawerSummaryRightLabel: 'Do decyzji / uwagi',
      drawerSummaryRightValue: `${prepared.problemCount} dok.`,
      rowsHeading: `Strumienie kosztów (${allRows.length})`,
      coveragePct,
      hasDiscrepancy,
      discrepancyReasons,
      billingMonth: selectedMonth,
      isClosedMonth: prepared.isClosedMonth,
      closedMonthAdjustmentsCount: prepared.ledger.closedMonthAdjustmentsCount,
      groupingUsed,
      totalRawItemsCount: totalDocs,
      allRows,
    },
    nodes,
  };
}

/**
 * POZIOM 1.5: Klaster w centrum (po wejściu w grupę strumieni lub konkretnego dostawcę).
 */
export function buildClusterConstellationModel(opts: {
  siteId: string;
  siteName: string;
  siteLocation?: string;
  clusterKind: ConstellationClusterKind;
  clusterLabel: string;
  vendorKey?: string;
  invoices: Array<KSeFMatchResult & { id?: string }>;
  deliveries: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  siteMode?: SiteConstellationMode;
  selectedMonth?: string | 'ALL';
  closedMonths?: string[];
}): UnifiedConstellationModel {
  const { clusterKind, clusterLabel, vendorKey, selectedMonth = 'ALL' } = opts;
  const prepared = prepareSiteConstellationData(opts);

  const matchingEntries = prepared.entries.filter(e => {
    if (clusterKind === 'PROBLEMS') return isProblemNode(e.node);
    if (clusterKind === 'VENDOR') return (e.node.vendorKey || '__OTHER__') === (vendorKey || '__OTHER__');
    return e.streamBucket === clusterKind;
  });

  const sorted = [...matchingEntries].sort((a, b) => {
    if (b.node.priorityScore !== a.node.priorityScore) {
      return b.node.priorityScore - a.node.priorityScore;
    }
    return (b.node.amountNet ?? 0) - (a.node.amountNet ?? 0);
  });

  const nodes = sorted.map(e => e.node);
  const allRows = sorted.map((e, idx) => ({ ...e.row, lp: idx + 1 }));
  const totalNet = round2(nodes.reduce((acc, n) => acc + (n.amountNet || 0), 0));
  const problemCnt = nodes.filter(isProblemNode).length;

  const discrepancyReasons: string[] = [];
  if (problemCnt > 0) discrepancyReasons.push(`${problemCnt} dok. wymaga uwagi`);

  const okCount = nodes.filter(n => n.statusTone === 'ok').length;
  const coveragePct = nodes.length > 0 ? Math.round((okCount / nodes.length) * 100) : 100;

  return {
    center: {
      kind: 'CLUSTER',
      superTitle: clusterKind === 'VENDOR' ? 'Dostawca (Poziom 1.5)' : 'Grupa (Poziom 1.5)',
      title: clusterLabel,
      subtitle: `${opts.siteName}${selectedMonth !== 'ALL' ? ` · ${selectedMonth}` : ''}`,
      metaLine: `${nodes.length} dokumentów w tej grupie`,
      badgeText: problemCnt > 0 ? `${problemCnt} UWAGA` : `${nodes.length} DOK.`,
      primaryMetricLabel: 'Dokumenty',
      primaryMetricValue: `${nodes.length} szt.`,
      secondaryMetricLabel: 'Suma grupy netto',
      secondaryMetricValue: formatPlnShort(totalNet),
      drawerSummaryLeftLabel: 'Suma grupy netto',
      drawerSummaryLeftValue: formatPlnShort(totalNet),
      drawerSummaryRightLabel: 'Do decyzji / uwagi',
      drawerSummaryRightValue: `${problemCnt} dok.`,
      rowsHeading: `Dokumenty w grupie (${allRows.length})`,
      coveragePct,
      hasDiscrepancy: problemCnt > 0,
      discrepancyReasons,
      billingMonth: selectedMonth,
      isClosedMonth: prepared.isClosedMonth,
      groupingUsed: 'DIRECT',
      totalRawItemsCount: nodes.length,
      allRows,
    },
    nodes,
  };
}

/**
 * POZIOM 2: Faktura w centrum (pokazuje WSZYSTKIE podpięte WZ — również z poprzedniego miesiąca —
 * braki WZ, różnice cen, meldunek kierowcy oraz naprawy ujęte w FV bez dublowania kosztów).
 * Nie generuje sztucznych pustych gniazd (EMPTY_SLOT usunięty).
 */
export function buildInvoiceConstellationModel(
  invoice: KSeFMatchResult & { id?: string },
  opts?: {
    deliveries?: ReconciledDelivery[];
    driverNotes?: ConstellationDriverNoteInput[];
    siteExpenses?: SiteExpenseRecord[];
    closedMonths?: string[];
  }
): UnifiedConstellationModel {
  const items = invoice.item_matches || [];
  const driverNotes = opts?.driverNotes || [];
  const closedMonths = opts?.closedMonths || [];
  const invMonth = getInvoiceBillingMonth(invoice);

  const deliveryMap = new Map<string, ReconciledDelivery>();
  for (const d of opts?.deliveries || []) {
    if (d.reconciliation_id) deliveryMap.set(d.reconciliation_id, d);
    if (d.metadata?.source_wz_id) deliveryMap.set(d.metadata.source_wz_id, d);
  }

  const wzMap = new Map<
    string,
    {
      reconciliationId: string;
      wzNumber: string;
      items: ConstellationLinePreview[];
      amountNet: number;
      hasAlert: boolean;
      date?: string | null;
      wzMonth: string;
      site?: string;
      otherInvoicesCount: number;
      driverNoteLabel: string;
      hasDriverNote: boolean;
    }
  >();

  let matchedItemsCount = 0;
  let unmatchedItemsCount = 0;
  let priceAlertCount = 0;
  const unmatchedItems: ConstellationLinePreview[] = [];
  const priceAlertItems: ConstellationLinePreview[] = [];
  const directKsef = isDirectNoWzInvoice(invoice) || isSubcontractorInvoice(invoice);

  const allRows: ConstellationCenterRow[] = items.map((item, idx) => {
    const matchedRefs = item.matched_deliveries || [];
    const wzNumbers = Array.from(new Set(matchedRefs.map(r => r.wz_number).filter(Boolean)));
    const firstRecId = matchedRefs[0]?.reconciliation_id;

    if (item.status === 'AUTO_APPROVED' || item.status === 'PARTIAL_MATCH') {
      matchedItemsCount += 1;
    }
    if (!directKsef && (item.status === 'UNMATCHED' || item.missing_quantity > 0)) {
      unmatchedItemsCount += 1;
      unmatchedItems.push({
        name: item.ksef_item_name,
        quantity: item.missing_quantity > 0 ? item.missing_quantity : item.ksef_quantity,
        unit: item.ksef_unit,
        totalNet: round2(
          item.ksef_quantity > 0 && item.missing_quantity > 0
            ? (item.ksef_total_net * item.missing_quantity) / item.ksef_quantity
            : item.ksef_total_net
        ),
        alertReason: item.alert_reason || 'Brak pokrycia na dokumentach WZ',
      });
    }
    if (item.status === 'HITL_PRICE_ALERT' || item.status === 'UNIT_MISMATCH') {
      priceAlertCount += 1;
      priceAlertItems.push({
        name: item.ksef_item_name,
        quantity: item.ksef_quantity,
        unit: item.ksef_unit,
        totalNet: round2(item.ksef_total_net),
        alertReason:
          item.alert_reason ||
          (item.variance_pct != null
            ? `Różnica ceny: ${item.variance_pct > 0 ? '+' : ''}${item.variance_pct.toFixed(1)}%`
            : 'Niezgodność ceny / jednostki'),
      });
    }

    for (const ref of matchedRefs) {
      const key = ref.reconciliation_id || ref.wz_number;
      if (!key) continue;
      const linkedDel = deliveryMap.get(ref.reconciliation_id) || deliveryMap.get(ref.wz_number);
      const allInvNosOnDel = linkedDel?.financial_summary?.ksef_matched_invoice_nos || [];
      const otherInvoicesCount = allInvNosOnDel.filter(no => no !== invoice.invoice_number).length;
      const noteSum = getWzDriverNoteSummary(linkedDel, driverNotes);
      const docDate = linkedDel?.metadata?.document_date || linkedDel?.metadata?.created_at?.slice(0, 10) || null;
      const wzMonth = linkedDel ? getDeliveryBillingMonth(linkedDel) : '';

      const existing = wzMap.get(key) || {
        reconciliationId: ref.reconciliation_id,
        wzNumber: ref.wz_number || ref.reconciliation_id,
        items: [],
        amountNet: 0,
        hasAlert: false,
        date: docDate,
        wzMonth,
        site: linkedDel?.parties?.target_site,
        otherInvoicesCount,
        driverNoteLabel: noteSum.label,
        hasDriverNote: noteSum.hasNote,
      };
      const lineNet = round2((ref.quantity || 0) * (ref.unit_price_net || 0));
      existing.items.push({
        name: item.ksef_item_name,
        quantity: ref.quantity,
        unit: item.ksef_unit,
        totalNet: lineNet > 0 ? lineNet : round2(item.ksef_total_net),
      });
      existing.amountNet = round2(existing.amountNet + (lineNet > 0 ? lineNet : item.ksef_total_net));
      if (item.status === 'HITL_PRICE_ALERT' || item.status === 'UNIT_MISMATCH') {
        existing.hasAlert = true;
      }
      wzMap.set(key, existing);
    }

    const rowBadge =
      wzNumbers.length > 0
        ? wzNumbers.join(', ')
        : directKsef
        ? isSubcontractorInvoice(invoice)
          ? 'Usługa'
          : 'Direct KSeF'
        : 'Brak WZ';

    const rowTone: ConstellationCenterRow['rightTone'] =
      wzNumbers.length > 0
        ? item.status === 'HITL_PRICE_ALERT'
          ? 'warning'
          : 'ok'
        : directKsef
        ? 'info'
        : 'danger';

    return {
      lp: idx + 1,
      nodeId: firstRecId ? `wz-${firstRecId}` : undefined,
      name: item.ksef_item_name,
      sublabel: `${item.ksef_quantity} ${item.ksef_unit}`,
      rightBadge: rowBadge,
      rightTone: rowTone,
      totalNet: round2(item.ksef_total_net),
      isProblem: rowTone === 'danger' || rowTone === 'warning',
      drillTarget: firstRecId
        ? { level: 'WZ', reconciliationId: firstRecId, label: wzNumbers[0] || firstRecId }
        : undefined,
    };
  });

  const nodes: ConstellationNodeData[] = [];

  for (const [key, wz] of wzMap.entries()) {
    const isFromOtherMonth = Boolean(wz.wzMonth && invMonth && wz.wzMonth !== invMonth);
    const subParts: string[] = [];
    if (wz.date) {
      subParts.push(isFromOtherMonth ? `WZ z ${wz.date} (${wz.wzMonth})` : `WZ z ${wz.date}`);
    } else if (wz.site) {
      subParts.push(wz.site);
    } else {
      subParts.push('Dokument WZ');
    }
    if (wz.otherInvoicesCount > 0) {
      subParts.push(`też na +${wz.otherInvoicesCount} FV`);
    }

    const tone: ConstellationNodeData['statusTone'] = wz.hasAlert ? 'warning' : 'ok';
    nodes.push({
      id: `wz-${key}`,
      kind: 'WZ',
      title: wz.wzNumber,
      subtitle: subParts.join(' · '),
      metaHint: wz.driverNoteLabel,
      badgeText: `${wz.items.length} poz.`,
      itemsCount: wz.items.length,
      amountNet: round2(wz.amountNet),
      statusTone: tone,
      blinking: false,
      priorityScore: computePriorityScore(tone, false),
      date: wz.date,
      hasDriverNote: wz.hasDriverNote,
      isFromOtherMonth,
      reconciliationId: wz.reconciliationId,
      wzNumber: wz.wzNumber,
      drillTarget: { level: 'WZ', reconciliationId: wz.reconciliationId, label: wz.wzNumber },
      items: wz.items,
    });
  }

  const missingWzNumbers = (invoice.missing_wz_numbers || []).filter(Boolean);
  if (unmatchedItems.length > 0 || missingWzNumbers.length > 0) {
    const missingNet = round2(unmatchedItems.reduce((acc, it) => acc + it.totalNet, 0));
    nodes.push({
      id: 'missing-wz-items',
      kind: 'MISSING_ITEMS',
      title:
        missingWzNumbers.length > 0
          ? `Brak WZ (${missingWzNumbers.join(', ')})`
          : 'Brak w dopasowaniu WZ',
      subtitle: `${unmatchedItems.length} poz. bez pokrycia`,
      badgeText: `${unmatchedItems.length} brak`,
      itemsCount: unmatchedItems.length,
      amountNet: missingNet > 0 ? missingNet : null,
      statusTone: 'danger',
      blinking: true,
      priorityScore: computePriorityScore('danger', true),
      items: unmatchedItems,
    });
  }

  if (priceAlertItems.length > 0) {
    nodes.push({
      id: 'price-alert',
      kind: 'PRICE_ALERT',
      title: 'Różnica ceny / j.m.',
      subtitle: `${priceAlertItems.length} poz. do sprawdzenia`,
      badgeText: `${priceAlertItems.length} alert`,
      itemsCount: priceAlertItems.length,
      amountNet: round2(priceAlertItems.reduce((acc, it) => acc + it.totalNet, 0)),
      statusTone: 'warning',
      blinking: true,
      priorityScore: computePriorityScore('warning', true),
      items: priceAlertItems,
    });
  }

  const invoiceLinkedNote =
    invoice.matched_driver_note ||
    (() => {
      const matched = driverNotes.find(
        n =>
          n.matched_document_no === invoice.invoice_number ||
          (invoice.id && n.matched_document_no === invoice.id)
      );
      if (!matched) return undefined;
      return {
        note_id: matched.id,
        driver_name: matched.driver_name || 'Kierowca',
        raw_text: matched.raw_text || '',
        site_hint: matched.site_hint || undefined,
        vendor_hint: matched.vendor_hint || undefined,
      };
    })();

  if (invoiceLinkedNote) {
    nodes.push({
      id: `note-${invoiceLinkedNote.note_id}`,
      kind: 'DRIVER_NOTE',
      title: `Meldunek: ${invoiceLinkedNote.driver_name}`,
      subtitle: invoiceLinkedNote.site_hint || 'Głos / aplikacja placowa',
      metaHint: 'Powiązany z tą fakturą',
      badgeText: 'Kierowca',
      itemsCount: 1,
      amountNet: null,
      statusTone: 'info',
      blinking: false,
      priorityScore: computePriorityScore('info', false),
      hasDriverNote: true,
      driverNoteId: invoiceLinkedNote.note_id,
      items: [
        {
          name: invoiceLinkedNote.raw_text,
          quantity: 1,
          unit: 'zgł.',
          totalNet: 0,
        },
      ],
    });
  }

  const foundWzSet = new Set([
    ...(invoice.found_wz_numbers || []),
    ...Array.from(wzMap.values()).map(w => w.wzNumber),
  ]);
  const linkedExpenses = (opts?.siteExpenses || []).filter(exp => {
    if (exp.linked_doc_no && exp.linked_doc_no === invoice.invoice_number) return true;
    if (invoiceLinkedNote?.note_id && exp.linked_note_id === invoiceLinkedNote.note_id) {
      return true;
    }
    if (exp.linked_doc_no && foundWzSet.has(exp.linked_doc_no)) return true;
    return false;
  });

  for (const exp of linkedExpenses) {
    // Wykryj czy naprawa pochodzi z WZ współdzielonej między wiele faktur
    const sharedWzEntry = exp.linked_doc_no
      ? Array.from(wzMap.values()).find(
          w => w.wzNumber === exp.linked_doc_no && w.otherInvoicesCount > 0
        )
      : undefined;

    const metaHint = sharedWzEntry
      ? `Wspólny koszt z ${sharedWzEntry.wzNumber} (też na +${sharedWzEntry.otherInvoicesCount} FV · nie dubluje sumy budowy)`
      : 'Nie dubluje sumy budowy (wliczone w FV)';

    const tone: ConstellationNodeData['statusTone'] =
      exp.approval_status === 'REJECTED' ? 'danger' : 'info';

    nodes.push({
      id: `expense-${exp.id}`,
      kind: 'REPAIR_EXPENSE',
      title: `W koszcie FV: ${exp.repair_asset_label || exp.title}`,
      subtitle: formatDocumentLinkedRepairSubtitle(exp, invoice.invoice_number),
      metaHint,
      badgeText: sharedWzEntry ? 'Wspólna WZ' : 'W tej FV',
      itemsCount: exp.items_preview?.length || 1,
      amountNet: Number.isFinite(Number(exp.amount)) ? round2(Number(exp.amount)) : null,
      statusTone: tone,
      blinking: false,
      priorityScore: computePriorityScore(tone, false),
      repairExpenseId: exp.id,
      items: (exp.items_preview || []).map(it => ({
        name: it.name,
        quantity: it.quantity ?? 1,
        unit: it.unit || 'szt',
        totalNet: it.total_net ?? 0,
      })),
    });
  }

  const discrepancyReasons: string[] = [];
  if (unmatchedItemsCount > 0) discrepancyReasons.push(`${unmatchedItemsCount} poz. bez WZ`);
  if (missingWzNumbers.length > 0) discrepancyReasons.push(`Brak WZ: ${missingWzNumbers.join(', ')}`);
  if (priceAlertCount > 0) discrepancyReasons.push(`${priceAlertCount} alert(y) ceny/j.m.`);
  if (invoice.post_close_adjustment) discrepancyReasons.push('Korekta po zamknięciu miesiąca');
  if (
    invoice.overall_status === 'MISSING_WZ_ITEMS' ||
    invoice.overall_status === 'PARTIAL_MATCH' ||
    invoice.overall_status === 'PRICE_DISCREPANCY' ||
    invoice.billing_bucket === 'NEEDS_CLASSIFICATION'
  ) {
    if (discrepancyReasons.length === 0) {
      discrepancyReasons.push('Wymaga weryfikacji dopasowania');
    }
  }

  const hasDiscrepancy = discrepancyReasons.length > 0;
  const totalItemsCount = items.length;
  const coveragePct =
    totalItemsCount > 0
      ? Math.round((matchedItemsCount / totalItemsCount) * 100)
      : invoice.overall_status === 'FULLY_MATCHED' || invoice.overall_status === 'DIRECT_INVOICE_APPROVED'
      ? 100
      : 0;

  return {
    center: {
      kind: 'INVOICE',
      superTitle: `Faktura (Poziom 2)${invMonth ? ` · ${invMonth}` : ''}`,
      title: invoice.invoice_number,
      subtitle: invoice.vendor_name || invoice.vendor_nip || 'Nieznany dostawca',
      metaLine: `${invoice.target_site || invoice.suggested_site_name || 'Budowa nieprzypisana'} · ${invoice.delivery_date || invoice.invoice_date}`,
      badgeText: hasDiscrepancy ? 'UWAGA' : `${coveragePct}%`,
      primaryMetricLabel: 'Pozycje',
      primaryMetricValue: `${matchedItemsCount}/${totalItemsCount} dopas.`,
      secondaryMetricLabel: 'Kwota netto',
      secondaryMetricValue: formatPlnShort(invoice.total_net_ksef || 0),
      drawerSummaryLeftLabel: 'Kwota FV netto',
      drawerSummaryLeftValue: formatPlnShort(invoice.total_net_ksef || 0),
      drawerSummaryRightLabel: directKsef ? 'Tryb dokumentu' : 'Pokryte w WZ',
      drawerSummaryRightValue: directKsef
        ? isSubcontractorInvoice(invoice)
          ? 'Usługa podwykon.'
          : 'Direct KSeF'
        : formatPlnShort(invoice.total_net_wz_matched || 0),
      rowsHeading: `Wszystkie pozycje na fakturze (${allRows.length})`,
      coveragePct,
      hasDiscrepancy,
      discrepancyReasons,
      billingMonth: invMonth || 'ALL',
      isClosedMonth: Boolean(invMonth && closedMonths.includes(invMonth)),
      postCloseAdjustment: Boolean(invoice.post_close_adjustment),
      allRows,
    },
    nodes: sortNodesByPriority(nodes),
  };
}

/**
 * POZIOM 3: Dokument WZ w centrum (pokazuje wszystkie Faktury KSeF, Meldunek kierowcy, Naprawy, Nierozliczone pozycje).
 */
export function buildWzConstellationModel(
  delivery: ReconciledDelivery,
  opts?: {
    invoices?: Array<KSeFMatchResult & { id?: string }>;
    driverNotes?: ConstellationDriverNoteInput[];
    siteExpenses?: SiteExpenseRecord[];
    closedMonths?: string[];
  }
): UnifiedConstellationModel {
  const wzNumber = delivery.metadata.source_wz_id || delivery.reconciliation_id;
  const wzMonth = getDeliveryBillingMonth(delivery);
  const items = delivery.items || [];
  const invoices = opts?.invoices || [];
  const driverNotes = opts?.driverNotes || [];
  const siteExpenses = opts?.siteExpenses || [];
  const closedMonths = opts?.closedMonths || [];

  const nodes: ConstellationNodeData[] = [];
  const linkedInvoiceMap = new Map<
    string,
    {
      invoiceKey: string;
      invoiceNumber: string;
      invoice?: KSeFMatchResult & { id?: string };
      items: ConstellationLinePreview[];
      amountNet: number;
    }
  >();

  for (const inv of invoices) {
    const invKey = getInvoiceUniqueKey(inv);
    for (const m of inv.item_matches || []) {
      for (const ref of m.matched_deliveries || []) {
        if (
          ref.reconciliation_id === delivery.reconciliation_id ||
          (ref.wz_number && ref.wz_number.toUpperCase() === wzNumber.toUpperCase())
        ) {
          const entry = linkedInvoiceMap.get(inv.invoice_number) || {
            invoiceKey: invKey,
            invoiceNumber: inv.invoice_number,
            invoice: inv,
            items: [],
            amountNet: 0,
          };
          const lineNet = round2((ref.quantity || 0) * (ref.unit_price_net || 0));
          entry.items.push({
            name: m.ksef_item_name,
            quantity: ref.quantity,
            unit: m.ksef_unit,
            totalNet: lineNet > 0 ? lineNet : round2(m.ksef_total_net),
          });
          entry.amountNet = round2(entry.amountNet + (lineNet > 0 ? lineNet : m.ksef_total_net));
          linkedInvoiceMap.set(inv.invoice_number, entry);
        }
      }
    }
  }

  const summaryNos = Array.from(
    new Set([
      ...(delivery.financial_summary.ksef_matched_invoice_nos || []),
      ...(delivery.financial_summary.ksef_matched_invoice_no
        ? [delivery.financial_summary.ksef_matched_invoice_no]
        : []),
    ])
  );
  for (const no of summaryNos) {
    if (!linkedInvoiceMap.has(no)) {
      const matchedInv = invoices.find(i => i.invoice_number === no);
      linkedInvoiceMap.set(no, {
        invoiceKey: matchedInv ? getInvoiceUniqueKey(matchedInv) : no,
        invoiceNumber: no,
        invoice: matchedInv,
        items: [],
        amountNet: matchedInv ? round2(matchedInv.total_net_ksef) : 0,
      });
    }
  }

  for (const entry of linkedInvoiceMap.values()) {
    const invHasProblem =
      entry.invoice &&
      (entry.invoice.overall_status === 'PARTIAL_MATCH' ||
        entry.invoice.overall_status === 'MISSING_WZ_ITEMS' ||
        entry.invoice.overall_status === 'PRICE_DISCREPANCY');
    const invMonth = entry.invoice ? getInvoiceBillingMonth(entry.invoice) : '';
    const isOtherMonth = Boolean(invMonth && wzMonth && invMonth !== wzMonth);
    const tone: ConstellationNodeData['statusTone'] = invHasProblem ? 'warning' : 'ok';

    nodes.push({
      id: `wz-inv-${entry.invoiceNumber}`,
      kind: 'INVOICE',
      title: entry.invoiceNumber,
      subtitle: entry.invoice
        ? `${entry.invoice.vendor_name || entry.invoice.vendor_nip} · ${entry.invoice.invoice_date}`
        : 'Powiązana faktura KSeF',
      metaHint: isOtherMonth ? `Rozliczona w miesiącu ${invMonth}` : undefined,
      badgeText: entry.items.length > 0 ? `${entry.items.length} poz.` : 'Faktura',
      itemsCount: entry.items.length,
      amountNet: entry.amountNet > 0 ? entry.amountNet : null,
      statusTone: tone,
      blinking: false,
      priorityScore: computePriorityScore(tone, false),
      isFromOtherMonth: isOtherMonth,
      postCloseAdjustment: Boolean(entry.invoice?.post_close_adjustment),
      invoiceNumber: entry.invoiceNumber,
      drillTarget: entry.invoice
        ? { level: 'INVOICE', invoiceKey: entry.invoiceKey, label: entry.invoiceNumber }
        : undefined,
      items: entry.items,
    });
  }

  // Meldunki kierowcy powiązane z tą WZ
  const matchingNotes = driverNotes.filter(
    n =>
      n.matched_document_no === delivery.reconciliation_id ||
      n.matched_document_no === wzNumber ||
      (n.wz_ref && n.wz_ref.toUpperCase() === wzNumber.toUpperCase())
  );

  if (matchingNotes.length > 0) {
    for (const note of matchingNotes) {
      nodes.push({
        id: `wz-note-${note.id}`,
        kind: 'DRIVER_NOTE',
        title: `Meldunek: ${note.driver_name || 'Kierowca'}`,
        subtitle: `${note.event_date || ''} · ${note.site_hint || delivery.parties.target_site}`,
        badgeText: 'Kierowca',
        itemsCount: note.items?.length || 1,
        amountNet: null,
        statusTone: 'info',
        blinking: false,
        priorityScore: computePriorityScore('info', false),
        hasDriverNote: true,
        driverNoteId: note.id,
        items:
          note.items && note.items.length > 0
            ? note.items.map(it => ({
                name: it.name,
                quantity: it.quantity ?? '?',
                unit: it.unit || '',
                totalNet: 0,
              }))
            : [{ name: note.raw_text || 'Notatka kierowcy', quantity: 1, unit: 'zgł.', totalNet: 0 }],
      });
    }
  } else if (delivery.driver_audit?.driver_audio_text || delivery.driver_audit?.is_physically_confirmed) {
    nodes.push({
      id: `wz-audit-${delivery.reconciliation_id}`,
      kind: 'DRIVER_NOTE',
      title: `Potwierdzenie: ${delivery.driver_audit.driver_name || 'Kierowca'}`,
      subtitle: delivery.driver_audit.verification_method,
      badgeText: 'Audyt',
      itemsCount: 1,
      amountNet: null,
      statusTone: 'info',
      blinking: false,
      priorityScore: computePriorityScore('info', false),
      hasDriverNote: true,
      items: [
        {
          name:
            delivery.driver_audit.driver_audio_text ||
            delivery.driver_audit.driver_note_comment ||
            'Dostawa potwierdzona przez kierowcę na placu',
          quantity: 1,
          unit: 'potw.',
          totalNet: 0,
        },
      ],
    });
  }

  // Naprawy w koszcie tej WZ
  const linkedExpenses = siteExpenses.filter(
    exp =>
      exp.linked_doc_id === delivery.reconciliation_id ||
      exp.linked_doc_no === wzNumber ||
      matchingNotes.some(n => exp.linked_note_id === n.id)
  );
  for (const exp of linkedExpenses) {
    const tone: ConstellationNodeData['statusTone'] =
      exp.approval_status === 'REJECTED' ? 'danger' : 'info';
    nodes.push({
      id: `wz-exp-${exp.id}`,
      kind: 'REPAIR_EXPENSE',
      title: `W koszcie WZ: ${exp.repair_asset_label || exp.title}`,
      subtitle: formatDocumentLinkedRepairSubtitle(exp, wzNumber),
      metaHint:
        linkedInvoiceMap.size > 1
          ? `Wspólny koszt z ${wzNumber} (${linkedInvoiceMap.size} FV · nie dubluje sumy budowy)`
          : 'Nie dubluje sumy budowy (wliczone w WZ)',
      badgeText: 'W tej WZ',
      itemsCount: exp.items_preview?.length || 1,
      amountNet: round2(exp.amount || 0),
      statusTone: tone,
      blinking: false,
      priorityScore: computePriorityScore(tone, false),
      repairExpenseId: exp.id,
      items: (exp.items_preview || []).map(it => ({
        name: it.name,
        quantity: it.quantity ?? 1,
        unit: it.unit || 'szt',
        totalNet: it.total_net ?? 0,
      })),
    });
  }

  // Nierozliczone pozycje tej WZ
  const unbilledLines: ConstellationLinePreview[] = [];
  let billedCount = 0;

  const allRows: ConstellationCenterRow[] = items.map(it => {
    const rawQty = Number(it.raw?.quantity || 0);
    const remQty =
      typeof it.remaining_quantity === 'number' && Number.isFinite(it.remaining_quantity)
        ? Math.max(0, it.remaining_quantity)
        : typeof it.billed_quantity === 'number' && Number.isFinite(it.billed_quantity)
        ? Math.max(0, rawQty - it.billed_quantity)
        : Math.max(
            0,
            rawQty -
              (typeof it.billed_raw_qty === 'number'
                ? it.billed_raw_qty
                : (it.invoice_allocations || []).reduce((acc, a) => acc + (Number(a.quantity) || 0), 0))
          );
    const billedRaw = Math.max(0, rawQty - remQty);
    const invRefs = Array.from(new Set((it.invoice_allocations || []).map(a => a.invoice_number)));

    if (
      remQty <= 0.001 &&
      (invRefs.length > 0 || delivery.financial_summary.billing_status === 'FULLY_BILLED')
    ) {
      billedCount++;
    } else if (remQty > 0) {
      unbilledLines.push({
        name: it.raw.name,
        quantity: remQty,
        unit: it.raw.unit,
        totalNet: round2(remQty * (it.raw.unit_price_net || 0)),
        alertReason: 'Pozycja z WZ oczekuje jeszcze na fakturę KSeF',
      });
    }

    const rowDone =
      remQty <= 0.001 &&
      (invRefs.length > 0 || delivery.financial_summary.billing_status === 'FULLY_BILLED');
    return {
      lp: it.lp,
      name: it.raw.name,
      sublabel: `${rawQty} ${it.raw.unit}${remQty > 0 && billedRaw > 0 ? ` (pozostało ${remQty})` : ''}`,
      rightBadge: rowDone
        ? invRefs.join(', ') || 'Zafakt.'
        : billedRaw > 0
        ? 'Częściowo'
        : 'Czeka na FV',
      rightTone: rowDone ? 'ok' : billedRaw > 0 ? 'warning' : 'danger',
      totalNet: round2(it.raw.total_net),
      isProblem: !rowDone,
    };
  });

  const remainingNet = getDeliveryRemainingNet(delivery);
  if (unbilledLines.length > 0 || (linkedInvoiceMap.size === 0 && items.length > 0)) {
    const isFullyOpen = linkedInvoiceMap.size === 0;
    const tone: ConstellationNodeData['statusTone'] = isFullyOpen ? 'danger' : 'warning';
    nodes.push({
      id: `wz-unbilled-${delivery.reconciliation_id}`,
      kind: 'MISSING_ITEMS',
      title: isFullyOpen ? 'Brak faktury KSeF' : 'Część bez faktury',
      subtitle: `${unbilledLines.length || items.length} poz. otwartych`,
      badgeText: `${unbilledLines.length || items.length} otw.`,
      itemsCount: unbilledLines.length || items.length,
      amountNet: remainingNet > 0 ? remainingNet : round2(delivery.financial_summary.total_net_wz),
      statusTone: tone,
      blinking: isFullyOpen,
      priorityScore: computePriorityScore(tone, isFullyOpen),
      items:
        unbilledLines.length > 0
          ? unbilledLines
          : items.map(it => ({
              name: it.raw.name,
              quantity: it.raw.quantity,
              unit: it.raw.unit,
              unitPriceNet: it.raw.unit_price_net ?? null,
              totalNet: round2(it.raw.total_net),
            })),
    });
  }

  const discrepancyReasons: string[] = [];
  if (linkedInvoiceMap.size === 0) discrepancyReasons.push('Oczekuje na fakturę KSeF');
  else if (unbilledLines.length > 0) discrepancyReasons.push(`${unbilledLines.length} poz. nierozlicz.`);
  if (delivery.metadata.status.startsWith('PENDING_HITL')) discrepancyReasons.push('Wymaga decyzji HITL');

  const hasDiscrepancy = discrepancyReasons.length > 0;
  const coveragePct =
    items.length > 0
      ? Math.round((billedCount / items.length) * 100)
      : delivery.financial_summary.billing_status === 'FULLY_BILLED'
      ? 100
      : 0;

  return {
    center: {
      kind: 'WZ',
      superTitle: `WZ (Poziom 3)${wzMonth ? ` · ${wzMonth}` : ''}`,
      title: wzNumber,
      subtitle: delivery.parties.vendor.name || 'Dostawca WZ',
      metaLine: `${delivery.parties.target_site} · ${delivery.metadata.document_date || 'brak daty'}`,
      badgeText: hasDiscrepancy ? (linkedInvoiceMap.size === 0 ? 'OTWARTA' : 'CZĘŚĆ') : '100%',
      primaryMetricLabel: 'Rozliczenie',
      primaryMetricValue: `${billedCount}/${items.length} zafakt.`,
      secondaryMetricLabel: 'Wartość WZ',
      secondaryMetricValue: formatPlnShort(delivery.financial_summary.total_net_wz),
      drawerSummaryLeftLabel: 'Wartość WZ netto',
      drawerSummaryLeftValue: formatPlnShort(delivery.financial_summary.total_net_wz),
      drawerSummaryRightLabel: 'Pozostało do FV',
      drawerSummaryRightValue: formatPlnShort(remainingNet),
      rowsHeading: `Pozycje na dokumencie WZ (${allRows.length})`,
      coveragePct,
      hasDiscrepancy,
      discrepancyReasons,
      billingMonth: wzMonth || 'ALL',
      isClosedMonth: Boolean(wzMonth && closedMonths.includes(wzMonth)),
      allRows,
    },
    nodes: sortNodesByPriority(nodes),
  };
}

/**
 * Paginacja węzłów na orbicie (gwarantuje max 10–12 węzłów na scenie bez nakładania kart).
 */
export function paginateConstellationNodes(
  nodes: ConstellationNodeData[],
  page: number,
  pageSize: number = DEFAULT_ORBIT_PAGE_SIZE
): ConstellationPageResult {
  const safePageSize = Math.max(1, Math.min(12, Math.floor(pageSize)));
  const totalCount = nodes.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page) || 1));
  const startIdx = (safePage - 1) * safePageSize;
  const pageNodes = nodes.slice(startIdx, startIdx + safePageSize);
  const endIdx = totalCount === 0 ? 0 : startIdx + pageNodes.length;

  return {
    pageNodes,
    page: safePage,
    totalPages,
    totalCount,
    startIndex: totalCount === 0 ? 0 : startIdx + 1,
    endIndex: endIdx,
  };
}

/**
 * Deterministyczna geometria sceny:
 * - Dla Poziomu 2 (INVOICE) i Poziomu 3 (WZ): czytelna hierarchia pionowa warstw:
 *   Faktura KSeF (góra) -> Dokumenty WZ (środek) -> Meldunek kierowcy / Naprawy (dół).
 * - Dla Poziomu 1 (SITE / CLUSTER): układ radialny (1 pierścień <= 8, 2 pierścienie 9-12).
 * Wszystkie karty otrzymują dodatnie depthOffsetZ, aby w trybie CSS 3D nigdy nie wpadały za SVG.
 */
export function computeConstellationGeometry(
  nodes: ConstellationNodeData[],
  dims: { width?: number; height?: number; centerKind?: ConstellationLevelKind } = {}
): ConstellationLayoutResult {
  const count = nodes.length;
  const centerKind = dims.centerKind;

  if (centerKind === 'INVOICE' || centerKind === 'WZ') {
    const width = dims.width ?? (count > 6 ? 1080 : 960);
    const height = dims.height ?? (count > 6 ? 780 : 680);
    const cx = Math.round(width / 2);
    const cy = centerKind === 'INVOICE' ? Math.round(height * 0.24) : Math.round(height * 0.5);
    const positioned: PositionedConstellationNode[] = [];

    const spreadRow = (
      rowNodes: ConstellationNodeData[],
      y: number,
      ring: 1 | 2,
      depthOffsetZ: number,
      marginRatio = 0.14
    ) => {
      const n = rowNodes.length;
      if (n === 0) return;
      const leftBound = width * marginRatio;
      const rightBound = width * (1 - marginRatio);
      for (let i = 0; i < n; i++) {
        const x =
          n === 1
            ? cx
            : Math.round(leftBound + (i / (n - 1)) * (rightBound - leftBound));
        const midX = Math.round((cx + x) / 2);
        const midY = Math.round((cy + y) / 2);
        const connectorPath = `M ${cx} ${cy} Q ${midX} ${midY} ${x} ${y}`;
        positioned.push({
          node: rowNodes[i],
          x,
          y: Math.round(y),
          ring,
          angleRad: Math.atan2(y - cy, x - cx),
          connectorPath,
          depthOffsetZ,
        });
      }
    };

    if (centerKind === 'INVOICE') {
      const alertNodes = nodes.filter(
        n => n.kind === 'MISSING_ITEMS' || n.kind === 'PRICE_ALERT'
      );
      const wzNodes = nodes.filter(n => n.kind === 'WZ');
      const bottomNodes = nodes.filter(
        n => n.kind !== 'WZ' && n.kind !== 'MISSING_ITEMS' && n.kind !== 'PRICE_ALERT'
      );

      // Alerty na wysokości faktury (po lewej / prawej stronie centrum)
      if (alertNodes.length > 0) {
        alertNodes.forEach((n, idx) => {
          const side = idx % 2 === 0 ? -1 : 1;
          const x = Math.round(cx + side * width * 0.34);
          const y = Math.round(cy + Math.floor(idx / 2) * 110);
          const midX = Math.round((cx + x) / 2);
          const midY = Math.round((cy + y) / 2 - 14);
          positioned.push({
            node: n,
            x,
            y,
            ring: 1,
            angleRad: Math.atan2(y - cy, x - cx),
            connectorPath: `M ${cx} ${cy} Q ${midX} ${midY} ${x} ${y}`,
            depthOffsetZ: 30,
          });
        });
      }

      // WZ wyraźnie POD fakturą (1 rząd dla <=5, 2 rzędy dla 6+)
      if (wzNodes.length <= 5) {
        spreadRow(wzNodes, bottomNodes.length > 0 ? height * 0.58 : height * 0.66, 1, 24);
      } else {
        const split = Math.ceil(wzNodes.length / 2);
        spreadRow(wzNodes.slice(0, split), height * 0.54, 1, 26, 0.12);
        spreadRow(wzNodes.slice(split), height * 0.76, 2, 18, 0.16);
      }

      // Meldunki i naprawy na samym dole (warstwa placu)
      if (bottomNodes.length > 0) {
        spreadRow(bottomNodes, height * 0.87, 2, 12, 0.22);
      }
    } else {
      // Poziom 3: WZ w centrum -> Faktury KSeF NA GÓRZE, Alerty/Naprawy po bokach, Meldunek NA DOLE
      const invoiceNodes = nodes.filter(n => n.kind === 'INVOICE');
      const noteNodes = nodes.filter(n => n.kind === 'DRIVER_NOTE');
      const sideNodes = nodes.filter(n => n.kind !== 'INVOICE' && n.kind !== 'DRIVER_NOTE');

      // Góra: Faktury KSeF rozliczające tę WZ
      spreadRow(invoiceNodes, height * 0.17, 1, 34, 0.18);

      // Boki na wysokości WZ: Braki / Naprawy
      sideNodes.forEach((n, idx) => {
        const side = idx % 2 === 0 ? -1 : 1;
        const x = Math.round(cx + side * width * 0.35);
        const y = Math.round(cy + Math.floor(idx / 2) * 105);
        const midX = Math.round((cx + x) / 2);
        const midY = Math.round((cy + y) / 2 - 12);
        positioned.push({
          node: n,
          x,
          y,
          ring: 1,
          angleRad: Math.atan2(y - cy, x - cx),
          connectorPath: `M ${cx} ${cy} Q ${midX} ${midY} ${x} ${y}`,
          depthOffsetZ: 24,
        });
      });

      // Dół: Meldunek kierowcy / audyt z placu
      spreadRow(noteNodes, height * 0.83, 2, 12, 0.22);
    }

    return {
      width,
      height,
      cx,
      cy,
      layoutMode: 'HIERARCHICAL',
      positioned,
    };
  }

  const twoRings = count > 8;
  const width = dims.width ?? (twoRings ? 1140 : 960);
  const height = dims.height ?? (twoRings ? 840 : 700);
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);

  const innerMax = twoRings ? Math.min(5, Math.floor(count / 2)) : count;
  const innerNodes = nodes.slice(0, innerMax);
  const outerNodes = nodes.slice(innerMax);

  const positioned: PositionedConstellationNode[] = [];

  const placeRing = (
    ringNodes: ConstellationNodeData[],
    ring: 1 | 2,
    rx: number,
    ry: number,
    angleOffset: number
  ) => {
    const n = ringNodes.length;
    for (let i = 0; i < n; i++) {
      const angle = angleOffset + (i / Math.max(1, n)) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(angle) * rx);
      const y = Math.round(cy + Math.sin(angle) * ry);

      const midX = Math.round(
        (cx + x) / 2 + Math.cos(angle + Math.PI / 2) * (ring === 1 ? 12 : -14)
      );
      const midY = Math.round(
        (cy + y) / 2 + Math.sin(angle + Math.PI / 2) * (ring === 1 ? 12 : -14)
      );
      const connectorPath = `M ${cx} ${cy} Q ${midX} ${midY} ${x} ${y}`;

      const depthOffsetZ =
        ring === 1
          ? Math.round(24 + Math.sin(angle) * 10)
          : Math.round(12 + Math.sin(angle) * 8);

      positioned.push({
        node: ringNodes[i],
        x,
        y,
        ring,
        angleRad: angle,
        connectorPath,
        depthOffsetZ,
      });
    }
  };

  if (twoRings) {
    placeRing(innerNodes, 1, width * 0.25, height * 0.26, -Math.PI * 0.5);
    placeRing(
      outerNodes,
      2,
      width * 0.42,
      height * 0.415,
      -Math.PI * 0.5 + Math.PI / Math.max(2, outerNodes.length)
    );
  } else {
    placeRing(innerNodes, 1, width * 0.365, height * 0.365, -Math.PI * 0.62);
  }

  return {
    width,
    height,
    cx,
    cy,
    layoutMode: 'RADIAL',
    positioned,
  };
}
