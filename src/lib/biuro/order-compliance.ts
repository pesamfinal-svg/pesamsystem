// src/lib/biuro/order-compliance.ts
//
// Czysto audytowy moduł porównujący zamówienia z systemu (`orders`) z realnymi
// zakupami materiałowymi (WZ, Direct KSeF, paragony).
// WAŻNE: 100% read-only — nie modyfikuje żadnych kwot ani reguł rozliczeniowych Biura.

import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { ConstellationDriverNoteInput } from '@/lib/biuro/invoice-constellation';
import {
  getDeliveryBillingMonth,
  getExpenseBillingMonth,
  getInvoiceBillingMonth,
  getInvoiceUniqueKey,
  resolveConstellationSiteKey,
} from '@/lib/biuro/invoice-constellation';
import { isDirectNoWzInvoice } from '@/lib/biuro/document-labels';
import { signedCalendarDaysDiff, toWarsawDateKey } from '@/lib/biuro/date-utils';

export interface SystemOrderRecord {
  id: string;
  orderId?: string;
  siteId?: string | null;
  siteName?: string | null;
  orderedBy?: string | null;
  orderedByName?: string | null;
  createdAt?: string | null;
  status?: string | null;
  notes?: string | null;
  items?: Array<{
    name: string;
    quantity?: number;
    section?: string;
    inventoryNumber?: string;
  }>;
}

export type OrderComplianceStatus =
  | 'MATCHED_ORDER'
  | 'ADDON_OR_MINOR'
  | 'NO_ORDER'
  | 'JUSTIFIED_EXCEPTION';

export type OrderCompliancePurchaseKind = 'WZ' | 'DIRECT_KSEF' | 'RECEIPT';

export interface OrderComplianceRow {
  id: string;
  kind: OrderCompliancePurchaseKind;
  documentNumber: string;
  date: string;
  billingMonth: string;
  siteId: string;
  siteName: string;
  driverName: string;
  vendorName: string;
  amountNet: number;
  itemsCount: number;
  itemsPreview: string;
  status: OrderComplianceStatus;
  reason: string;
  matchedOrderId?: string;
  matchedOrderDate?: string;
  matchedOrderBy?: string;
  tokenOverlapPct?: number;
  reconciliationId?: string;
  invoiceKey?: string;
}

export interface DriverComplianceStat {
  driverName: string;
  totalPurchases: number;
  totalNet: number;
  matchedCount: number;
  addonOrMinorCount: number;
  noOrderCount: number;
  noOrderNet: number;
  justifiedCount: number;
  compliancePct: number;
  noOrderPct: number;
}

export interface SiteComplianceStat {
  siteId: string;
  siteName: string;
  ordersCount: number;
  orderedByNames: string[];
  totalPurchases: number;
  totalNet: number;
  matchedCount: number;
  addonOrMinorCount: number;
  noOrderCount: number;
  noOrderNet: number;
  justifiedCount: number;
  compliancePct: number;
  noOrderPct: number;
}

export interface OrderComplianceReport {
  selectedMonth: string | 'ALL';
  daysBefore: number;
  daysAfter: number;
  minorThresholdNet: number;
  totalOrdersInPeriod: number;
  totalPurchases: number;
  totalPurchasesNet: number;
  matchedCount: number;
  addonOrMinorCount: number;
  noOrderCount: number;
  noOrderNet: number;
  justifiedCount: number;
  compliancePct: number;
  rows: OrderComplianceRow[];
  driverStats: DriverComplianceStat[];
  siteStats: SiteComplianceStat[];
}

export const DEFAULT_DAYS_BEFORE = 7;
export const DEFAULT_DAYS_AFTER = 1;
export const DEFAULT_MINOR_THRESHOLD_NET = 300;

const REPAIR_LINKED_SOURCE_TYPES = new Set([
  'WZ_REPAIR',
  'FV_REPAIR',
  'KSEF_VOICE_REPAIR',
]);

const STOP_WORDS = new Set([
  'szt',
  'opak',
  'pal',
  'kpl',
  'mb',
  'm2',
  'm3',
  'kg',
  'litr',
  'mm',
  'cm',
  'do',
  'na',
  'pod',
  'bez',
  'oraz',
  'lub',
  'typ',
  'art',
]);

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function normalizeText(text: string | null | undefined): string {
  return (text || '')
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/ź|ż/g, 'z')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const part of normalizeText(text).split(' ')) {
    if (part.length >= 3 && !STOP_WORDS.has(part) && !/^\d+$/.test(part)) {
      tokens.add(part);
    }
  }
  return tokens;
}

function computePurchaseToOrderOverlap(
  purchaseItemNames: string[],
  order: SystemOrderRecord
): number {
  const orderText = [
    ...(order.items || []).map(i => i.name || ''),
    order.notes || '',
  ].join(' ');
  const orderTokens = extractTokens(orderText);
  if (orderTokens.size === 0 || purchaseItemNames.length === 0) return 0;

  let matchedItems = 0;
  for (const name of purchaseItemNames) {
    const itemTokens = extractTokens(name);
    if (itemTokens.size === 0) continue;
    let hit = false;
    for (const tok of itemTokens) {
      if (orderTokens.has(tok)) {
        hit = true;
        break;
      }
      // Dopasowanie prefiksowe (np. "cement" vs "cementowy", "wkret" vs "wkrety")
      if (tok.length >= 4) {
        for (const ot of orderTokens) {
          if (ot.length >= 4 && (ot.startsWith(tok.slice(0, 4)) || tok.startsWith(ot.slice(0, 4)))) {
            hit = true;
            break;
          }
        }
      }
      if (hit) break;
    }
    if (hit) matchedItems++;
  }

  return Math.round((matchedItems / purchaseItemNames.length) * 100);
}

function resolveWzDriverName(
  d: ReconciledDelivery,
  driverNotes: ConstellationDriverNoteInput[]
): string {
  const wzNo = (d.metadata?.source_wz_id || d.reconciliation_id || '').toUpperCase();
  const matched = driverNotes.find(
    n =>
      n.matched_document_no === d.reconciliation_id ||
      n.matched_document_no === d.metadata?.source_wz_id ||
      (n.wz_ref && n.wz_ref.toUpperCase() === wzNo)
  );
  const name = matched?.driver_name || d.driver_audit?.driver_name;
  return (name || '').trim() || 'Nieznany kierowca';
}

function resolveDirectInvoiceDriverName(
  inv: KSeFMatchResult & { id?: string },
  driverNotes: ConstellationDriverNoteInput[]
): string {
  if (inv.matched_driver_note?.driver_name) {
    return inv.matched_driver_note.driver_name.trim();
  }
  const matched = driverNotes.find(
    n =>
      n.matched_document_no === inv.invoice_number ||
      (inv.id && n.matched_document_no === inv.id)
  );
  return (matched?.driver_name || '').trim() || 'Nieznany kierowca';
}

export function buildOrderComplianceReport(opts: {
  orders: SystemOrderRecord[];
  deliveries: ReconciledDelivery[];
  invoices: Array<KSeFMatchResult & { id?: string }>;
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  sites: Array<{ id: string; name: string }>;
  selectedMonth?: string | 'ALL';
  daysBefore?: number;
  daysAfter?: number;
  minorThresholdNet?: number;
  justifiedIds?: Set<string> | string[];
}): OrderComplianceReport {
  const {
    orders,
    deliveries,
    invoices,
    driverNotes = [],
    siteExpenses = [],
    sites,
    selectedMonth = 'ALL',
    daysBefore = DEFAULT_DAYS_BEFORE,
    daysAfter = DEFAULT_DAYS_AFTER,
    minorThresholdNet = DEFAULT_MINOR_THRESHOLD_NET,
  } = opts;

  const justifiedSet = new Set(opts.justifiedIds || []);
  const knownSiteIds = new Set(sites.filter(s => s.id !== 'UNASSIGNED').map(s => s.id));
  const siteNameById = new Map<string, string>();
  for (const s of sites) siteNameById.set(s.id, s.name);
  siteNameById.set('UNASSIGNED', 'Nieprzypisane / Do wyboru');

  const filterMonth = Boolean(selectedMonth && selectedMonth !== 'ALL');

  // Przygotuj listę zamówień z datą YYYY-MM-DD i znormalizowanym siteId
  const preparedOrders = (orders || []).map(o => {
    const dateKey = toWarsawDateKey(o.createdAt) || '';
    const siteKey = resolveConstellationSiteKey(o.siteId, knownSiteIds);
    return {
      raw: o,
      orderCode: o.orderId || o.id,
      dateKey,
      month: dateKey ? dateKey.slice(0, 7) : '',
      siteKey,
      normSiteName: normalizeText(o.siteName),
    };
  });

  const periodOrders = filterMonth
    ? preparedOrders.filter(o => o.month === selectedMonth)
    : preparedOrders;

  interface RawPurchase {
    id: string;
    kind: OrderCompliancePurchaseKind;
    documentNumber: string;
    date: string;
    billingMonth: string;
    siteId: string;
    siteName: string;
    normSiteName: string;
    driverName: string;
    vendorName: string;
    amountNet: number;
    itemNames: string[];
    reconciliationId?: string;
    invoiceKey?: string;
  }

  const rawPurchases: RawPurchase[] = [];

  // 1. Dokumenty WZ (zakupy materiałowe — pomijamy usługi podwykonawców)
  for (const d of deliveries || []) {
    if (d.metadata?.document_category === 'SUBCONTRACTOR_SERVICE') continue;
    const month = getDeliveryBillingMonth(d);
    if (filterMonth && month !== selectedMonth) continue;

    const dateKey = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
    const siteKey = resolveConstellationSiteKey(d.parties?.target_site_id, knownSiteIds);
    const siteName =
      siteNameById.get(siteKey) || d.parties?.target_site || 'Nieprzypisane / Do wyboru';
    const itemNames = (d.items || []).map(i => i.raw?.name).filter(Boolean);

    rawPurchases.push({
      id: `wz:${d.reconciliation_id}`,
      kind: 'WZ',
      documentNumber: d.metadata?.source_wz_id || d.reconciliation_id,
      date: dateKey,
      billingMonth: month,
      siteId: siteKey,
      siteName,
      normSiteName: normalizeText(siteName),
      driverName: resolveWzDriverName(d, driverNotes),
      vendorName: d.parties?.vendor?.name || d.parties?.vendor?.nip || 'Dostawca',
      amountNet: round2(d.financial_summary?.total_net_wz || 0),
      itemNames,
      reconciliationId: d.reconciliation_id,
    });
  }

  // 2. Faktury bezpośrednie Direct KSeF (bez WZ — faktury z WZ są już ujęte wyżej przez WZ)
  for (const inv of invoices || []) {
    if (!isDirectNoWzInvoice(inv)) continue;
    const month = getInvoiceBillingMonth(inv);
    if (filterMonth && month !== selectedMonth) continue;

    const dateKey = toWarsawDateKey(inv.delivery_date || inv.invoice_date) || '';
    const siteKey = resolveConstellationSiteKey(
      inv.target_site_id || inv.suggested_site_id,
      knownSiteIds
    );
    const siteName =
      siteNameById.get(siteKey) ||
      inv.target_site ||
      inv.suggested_site_name ||
      'Nieprzypisane / Do wyboru';
    const itemNames = (inv.item_matches || []).map(m => m.ksef_item_name).filter(Boolean);
    const invKey = getInvoiceUniqueKey(inv);

    rawPurchases.push({
      id: `inv:${invKey}`,
      kind: 'DIRECT_KSEF',
      documentNumber: inv.invoice_number,
      date: dateKey,
      billingMonth: month,
      siteId: siteKey,
      siteName,
      normSiteName: normalizeText(siteName),
      driverName: resolveDirectInvoiceDriverName(inv, driverNotes),
      vendorName: inv.vendor_name || inv.vendor_nip || 'Dostawca',
      amountNet: round2(inv.total_net_ksef || 0),
      itemNames,
      invoiceKey: invKey,
    });
  }

  // 3. Samodzielne paragony gotówkowe (bez napraw przypiętych do FV/WZ i bez odrzuconych)
  for (const exp of siteExpenses || []) {
    if (exp.approval_status === 'REJECTED') continue;
    if (exp.source_type && REPAIR_LINKED_SOURCE_TYPES.has(exp.source_type)) continue;
    if (exp.linked_doc_type === 'FAKTURA' || exp.linked_doc_type === 'WZ' || exp.linked_doc_no) {
      continue;
    }
    const month = getExpenseBillingMonth(exp);
    if (filterMonth && month !== selectedMonth) continue;

    const dateKey = toWarsawDateKey(exp.date || exp.createdAt) || '';
    const siteKey = resolveConstellationSiteKey(exp.siteId, knownSiteIds);
    const siteName = siteNameById.get(siteKey) || exp.siteName || 'Nieprzypisane / Do wyboru';
    const itemNames =
      exp.items_preview && exp.items_preview.length > 0
        ? exp.items_preview.map(i => i.name).filter(Boolean)
        : [exp.title].filter(Boolean);

    rawPurchases.push({
      id: `exp:${exp.id}`,
      kind: 'RECEIPT',
      documentNumber: `PAR/${exp.title.slice(0, 24)}`,
      date: dateKey,
      billingMonth: month,
      siteId: siteKey,
      siteName,
      normSiteName: normalizeText(siteName),
      driverName: (exp.reportedByName || '').trim() || 'Nieznany kierowca',
      vendorName: exp.vendor_name || exp.category || 'Paragon',
      amountNet: round2(Number(exp.amount || 0)),
      itemNames,
    });
  }

  // Dopasowanie każdego zakupu do zamówień z systemu (`orders`)
  const rows: OrderComplianceRow[] = rawPurchases.map(p => {
    const baseRow = {
      id: p.id,
      kind: p.kind,
      documentNumber: p.documentNumber,
      date: p.date,
      billingMonth: p.billingMonth,
      siteId: p.siteId,
      siteName: p.siteName,
      driverName: p.driverName,
      vendorName: p.vendorName,
      amountNet: p.amountNet,
      itemsCount: p.itemNames.length,
      itemsPreview: p.itemNames.slice(0, 4).join(', '),
      reconciliationId: p.reconciliationId,
      invoiceKey: p.invoiceKey,
    };

    if (justifiedSet.has(p.id)) {
      return {
        ...baseRow,
        status: 'JUSTIFIED_EXCEPTION',
        reason: 'Oznaczono jako uzasadniona awaria / wyjątek',
      };
    }

    // Szukamy zamówień dla tej samej budowy w oknie [-daysBefore, +daysAfter]
    // signedCalendarDaysDiff(orderDate, purchaseDate):
    //   0..daysBefore => zamówienie złożone 0..7 dni przed zakupem
    //   -daysAfter..-1 => zamówienie złożone dzień po zakupie
    const candidates = preparedOrders.filter(o => {
      if (!o.dateKey || !p.date) return false;
      const sameSite =
        (p.siteId !== 'UNASSIGNED' && o.siteKey === p.siteId) ||
        (p.normSiteName.length >= 3 && o.normSiteName === p.normSiteName);
      if (!sameSite) return false;
      const diffDays = signedCalendarDaysDiff(o.dateKey, p.date);
      return Number.isFinite(diffDays) && diffDays >= -daysAfter && diffDays <= daysBefore;
    });

    if (candidates.length > 0) {
      let best = candidates[0];
      let bestOverlap = computePurchaseToOrderOverlap(p.itemNames, best.raw);
      let bestAbsDiff = Math.abs(signedCalendarDaysDiff(best.dateKey, p.date));

      for (let i = 1; i < candidates.length; i++) {
        const cand = candidates[i];
        const ov = computePurchaseToOrderOverlap(p.itemNames, cand.raw);
        const absDiff = Math.abs(signedCalendarDaysDiff(cand.dateKey, p.date));
        if (ov > bestOverlap || (ov === bestOverlap && absDiff < bestAbsDiff)) {
          best = cand;
          bestOverlap = ov;
          bestAbsDiff = absDiff;
        }
      }

      const dayDiff = signedCalendarDaysDiff(best.dateKey, p.date);
      const dayLabel = dayDiff === 0 ? 'ten sam dzień' : dayDiff > 0 ? `${dayDiff}d po zam.` : `${Math.abs(dayDiff)}d przed zam.`;

      if (bestOverlap >= 40 || p.itemNames.length === 0) {
        return {
          ...baseRow,
          status: 'MATCHED_ORDER',
          reason: `Zgodne z ${best.orderCode} (${bestOverlap}% pozycji · ${dayLabel})`,
          matchedOrderId: best.orderCode,
          matchedOrderDate: best.dateKey,
          matchedOrderBy: best.raw.orderedByName || undefined,
          tokenOverlapPct: bestOverlap,
        };
      }

      return {
        ...baseRow,
        status: 'ADDON_OR_MINOR',
        reason: `Dokupka obok ${best.orderCode} (${bestOverlap}% zbieżności · ${dayLabel})`,
        matchedOrderId: best.orderCode,
        matchedOrderDate: best.dateKey,
        matchedOrderBy: best.raw.orderedByName || undefined,
        tokenOverlapPct: bestOverlap,
      };
    }

    if (p.amountNet > 0 && p.amountNet < minorThresholdNet) {
      return {
        ...baseRow,
        status: 'ADDON_OR_MINOR',
        reason: `Drobny zakup poniżej progu ${minorThresholdNet} zł netto`,
      };
    }

    return {
      ...baseRow,
      status: 'NO_ORDER',
      reason: `Brak zamówienia w systemie dla budowy (okno -${daysBefore}/+${daysAfter} dni)`,
    };
  });

  // Sortowanie: najpierw NO_ORDER (od najwyższej kwoty), potem ADDON_OR_MINOR, MATCHED_ORDER, JUSTIFIED
  const statusRank: Record<OrderComplianceStatus, number> = {
    NO_ORDER: 0,
    ADDON_OR_MINOR: 1,
    MATCHED_ORDER: 2,
    JUSTIFIED_EXCEPTION: 3,
  };
  rows.sort((a, b) => {
    if (statusRank[a.status] !== statusRank[b.status]) {
      return statusRank[a.status] - statusRank[b.status];
    }
    return b.amountNet - a.amountNet || b.date.localeCompare(a.date);
  });

  // Agregacja wg Kierowcy
  const driverMap = new Map<string, DriverComplianceStat>();
  for (const r of rows) {
    const stat = driverMap.get(r.driverName) || {
      driverName: r.driverName,
      totalPurchases: 0,
      totalNet: 0,
      matchedCount: 0,
      addonOrMinorCount: 0,
      noOrderCount: 0,
      noOrderNet: 0,
      justifiedCount: 0,
      compliancePct: 100,
      noOrderPct: 0,
    };
    stat.totalPurchases += 1;
    stat.totalNet = round2(stat.totalNet + r.amountNet);
    if (r.status === 'MATCHED_ORDER') stat.matchedCount += 1;
    else if (r.status === 'ADDON_OR_MINOR') stat.addonOrMinorCount += 1;
    else if (r.status === 'NO_ORDER') {
      stat.noOrderCount += 1;
      stat.noOrderNet = round2(stat.noOrderNet + r.amountNet);
    } else {
      stat.justifiedCount += 1;
    }
    driverMap.set(r.driverName, stat);
  }

  const driverStats = Array.from(driverMap.values())
    .map(s => {
      const evaluated = Math.max(0, s.totalPurchases - s.justifiedCount);
      const compliant = s.matchedCount + s.addonOrMinorCount;
      return {
        ...s,
        compliancePct: evaluated > 0 ? Math.round((compliant / evaluated) * 100) : 100,
        noOrderPct: evaluated > 0 ? Math.round((s.noOrderCount / evaluated) * 100) : 0,
      };
    })
    .sort((a, b) => b.noOrderCount - a.noOrderCount || b.noOrderNet - a.noOrderNet || b.totalPurchases - a.totalPurchases);

  // Agregacja wg Budowy (i kierowników składających zamówienia)
  const siteMap = new Map<string, SiteComplianceStat & { orderersSet: Set<string> }>();
  const ensureSite = (siteId: string, siteName: string) => {
    if (!siteMap.has(siteId)) {
      siteMap.set(siteId, {
        siteId,
        siteName,
        ordersCount: 0,
        orderedByNames: [],
        orderersSet: new Set<string>(),
        totalPurchases: 0,
        totalNet: 0,
        matchedCount: 0,
        addonOrMinorCount: 0,
        noOrderCount: 0,
        noOrderNet: 0,
        justifiedCount: 0,
        compliancePct: 100,
        noOrderPct: 0,
      });
    }
    return siteMap.get(siteId)!;
  };

  for (const o of periodOrders) {
    const s = ensureSite(o.siteKey, siteNameById.get(o.siteKey) || o.raw.siteName || 'Nieprzypisane');
    s.ordersCount += 1;
    if (o.raw.orderedByName) s.orderersSet.add(o.raw.orderedByName.trim());
  }

  for (const r of rows) {
    const s = ensureSite(r.siteId, r.siteName);
    s.totalPurchases += 1;
    s.totalNet = round2(s.totalNet + r.amountNet);
    if (r.status === 'MATCHED_ORDER') s.matchedCount += 1;
    else if (r.status === 'ADDON_OR_MINOR') s.addonOrMinorCount += 1;
    else if (r.status === 'NO_ORDER') {
      s.noOrderCount += 1;
      s.noOrderNet = round2(s.noOrderNet + r.amountNet);
    } else {
      s.justifiedCount += 1;
    }
  }

  const siteStats: SiteComplianceStat[] = Array.from(siteMap.values())
    .map(({ orderersSet, ...s }) => {
      const evaluated = Math.max(0, s.totalPurchases - s.justifiedCount);
      const compliant = s.matchedCount + s.addonOrMinorCount;
      return {
        ...s,
        orderedByNames: Array.from(orderersSet),
        compliancePct: evaluated > 0 ? Math.round((compliant / evaluated) * 100) : 100,
        noOrderPct: evaluated > 0 ? Math.round((s.noOrderCount / evaluated) * 100) : 0,
      };
    })
    .sort((a, b) => b.noOrderCount - a.noOrderCount || b.noOrderNet - a.noOrderNet || b.totalPurchases - a.totalPurchases);

  const matchedCount = rows.filter(r => r.status === 'MATCHED_ORDER').length;
  const addonOrMinorCount = rows.filter(r => r.status === 'ADDON_OR_MINOR').length;
  const noOrderCount = rows.filter(r => r.status === 'NO_ORDER').length;
  const noOrderNet = round2(
    rows.filter(r => r.status === 'NO_ORDER').reduce((acc, r) => acc + r.amountNet, 0)
  );
  const justifiedCount = rows.filter(r => r.status === 'JUSTIFIED_EXCEPTION').length;
  const totalPurchasesNet = round2(rows.reduce((acc, r) => acc + r.amountNet, 0));
  const evaluatedTotal = Math.max(0, rows.length - justifiedCount);
  const compliancePct =
    evaluatedTotal > 0 ? Math.round(((matchedCount + addonOrMinorCount) / evaluatedTotal) * 100) : 100;

  return {
    selectedMonth,
    daysBefore,
    daysAfter,
    minorThresholdNet,
    totalOrdersInPeriod: periodOrders.length,
    totalPurchases: rows.length,
    totalPurchasesNet,
    matchedCount,
    addonOrMinorCount,
    noOrderCount,
    noOrderNet,
    justifiedCount,
    compliancePct,
    rows,
    driverStats,
    siteStats,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generuje raport CSV (UTF-8 z BOM, separator `;` dla polskiego Excela)
 * z podsumowaniem per kierowca, per budowa oraz szczegółową listą zakupów.
 */
export function buildOrderComplianceCsv(report: OrderComplianceReport): string {
  const lines: string[] = [];
  const periodLabel = report.selectedMonth === 'ALL' ? 'Wszystkie miesiące' : report.selectedMonth;

  lines.push(`Raport: Zamówienia vs Zakupy (Dyscyplina zamówień);Okres: ${periodLabel}`);
  lines.push(
    `Zgodność z systemem;${report.compliancePct}%;Zakupy poza systemem;${report.noOrderCount} szt.;${report.noOrderNet.toFixed(2).replace('.', ',')} zł`
  );
  lines.push('');

  lines.push('RANKING KIEROWCÓW');
  lines.push('Kierowca;Zakupy łącznie;Z zamówienia;Dokupki/Drobne;Poza systemem (szt.);Poza systemem (%);Poza systemem (netto zł);Wyjątki');
  for (const d of report.driverStats) {
    lines.push(
      [
        d.driverName,
        d.totalPurchases,
        d.matchedCount,
        d.addonOrMinorCount,
        d.noOrderCount,
        `${d.noOrderPct}%`,
        d.noOrderNet.toFixed(2).replace('.', ','),
        d.justifiedCount,
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }
  lines.push('');

  lines.push('RANKING BUDÓW');
  lines.push('Budowa;Zamówienia w systemie;Zakupy łącznie;Poza systemem (szt.);Poza systemem (%);Poza systemem (netto zł);Zamawiający');
  for (const s of report.siteStats) {
    lines.push(
      [
        s.siteName,
        s.ordersCount,
        s.totalPurchases,
        s.noOrderCount,
        `${s.noOrderPct}%`,
        s.noOrderNet.toFixed(2).replace('.', ','),
        s.orderedByNames.join(', '),
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }
  lines.push('');

  lines.push('SZCZEGÓŁOWA LISTA ZAKUPÓW');
  lines.push('Data;Typ;Dokument;Budowa;Kierowca;Dostawca;Kwota netto (zł);Status;Dopasowane zamówienie;Powód;Pozycje');
  for (const r of report.rows) {
    lines.push(
      [
        r.date,
        r.kind,
        r.documentNumber,
        r.siteName,
        r.driverName,
        r.vendorName,
        r.amountNet.toFixed(2).replace('.', ','),
        r.status,
        r.matchedOrderId || '',
        r.reason,
        r.itemsPreview,
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
