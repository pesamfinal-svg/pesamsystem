// src/lib/biuro/price-radar.service.ts
//
// Osobny moduł analityczny "Radar Cen dla Szefa" (100% poza rozliczeniami księgowymi Biura).
// ZASADA ROZDZIELENIA RÓL:
// - Gdy na budowie B zarówno WZ, jak i FV mają 22 zł -> Biuro rozlicza fakturę na 100% ZIELONO bez blokad.
// - Ten moduł w tle porównuje ceny netto tych samych towarów między budowami oraz w czasie,
//   aby wychwycić skoki cenowe i rozstrzały u dostawców wyłącznie dla Szefa / analityki.

import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

export interface PriceRadarAlert {
  id: string;
  kind: 'CROSS_SITE_SPREAD' | 'PRICE_SPIKE_OVER_TIME';
  item_key: string;
  item_name: string;
  vendor_nip: string;
  vendor_name: string;
  unit: string;
  reference_price_net: number;
  current_price_net: number;
  diff_pln: number;
  diff_pct: number;
  reference_site: string;
  current_site: string;
  reference_date: string;
  current_date: string;
  reference_invoice_no: string;
  current_invoice_no: string;
  summary_pl: string;
}

function normalizeRadarItemKey(name: string): string {
  return (name || '')
    .toUpperCase()
    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => {
      const m: Record<string, string> = {
        Ą: 'A', Ć: 'C', Ę: 'E', Ł: 'L', Ń: 'N', Ó: 'O', Ś: 'S', Ź: 'Z', Ż: 'Z',
      };
      return m[ch] || ch;
    })
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/**
 * Czysta funkcja obliczająca raport Radaru Cen dla Szefa z listy rozliczonych faktur.
 * Wykrywa:
 * 1. Rozstrzały cen tego samego produktu między budowami (>= +12% i >= +2 zł/j.m.).
 * 2. Skoki cen tego samego produktu w czasie u tego samego dostawcy (>= +12% i >= +2 zł/j.m.).
 */
export function buildBossPriceRadarAlerts(
  invoices: KSeFMatchResult[],
  options?: { minPctThreshold?: number; minPlnDiff?: number }
): PriceRadarAlert[] {
  const minPct = options?.minPctThreshold ?? 12;
  const minPln = options?.minPlnDiff ?? 2.0;

  interface Obs {
    itemKey: string;
    itemName: string;
    vendorNip: string;
    vendorName: string;
    unit: string;
    priceNet: number;
    siteName: string;
    date: string;
    invoiceNo: string;
  }

  const byItem = new Map<string, Obs[]>();

  for (const inv of invoices || []) {
    const siteName = (inv.target_site || 'Nie przypisano').trim();
    const date = (inv.delivery_date || inv.invoice_date || '').slice(0, 10);
    for (const m of inv.item_matches || []) {
      if (!m.ksef_item_name || !Number.isFinite(m.ksef_price_net) || m.ksef_price_net <= 0) continue;
      const key = normalizeRadarItemKey(m.ksef_item_name);
      if (key.length < 3) continue;
      const groupKey = `${key}::${(m.ksef_unit || 'szt').toLowerCase().trim()}`;
      if (!byItem.has(groupKey)) byItem.set(groupKey, []);
      byItem.get(groupKey)!.push({
        itemKey: key,
        itemName: m.ksef_item_name,
        vendorNip: inv.vendor_nip || '',
        vendorName: inv.vendor_name || inv.vendor_nip || 'Dostawca',
        unit: m.ksef_unit || 'szt',
        priceNet: m.ksef_price_net,
        siteName,
        date,
        invoiceNo: inv.invoice_number,
      });
    }
  }

  const alerts: PriceRadarAlert[] = [];

  for (const [groupKey, obsList] of byItem.entries()) {
    if (obsList.length < 2) continue;
    const sortedByDate = [...obsList].sort((a, b) => a.date.localeCompare(b.date));
    const minObs = sortedByDate.reduce((min, cur) => (cur.priceNet < min.priceNet ? cur : min), sortedByDate[0]);
    const maxObs = sortedByDate.reduce((max, cur) => (cur.priceNet > max.priceNet ? cur : max), sortedByDate[0]);

    const diffPln = Math.round((maxObs.priceNet - minObs.priceNet) * 100) / 100;
    const diffPct = minObs.priceNet > 0 ? Math.round((diffPln / minObs.priceNet) * 1000) / 10 : 0;

    if (diffPct < minPct || diffPln < minPln) continue;

    const isCrossSite =
      minObs.siteName !== maxObs.siteName &&
      minObs.siteName !== 'Nie przypisano' &&
      maxObs.siteName !== 'Nie przypisano';

    alerts.push({
      id: `RADAR-${groupKey.slice(0, 24).replace(/\W+/g, '_')}-${maxObs.invoiceNo.replace(/\W+/g, '')}`,
      kind: isCrossSite ? 'CROSS_SITE_SPREAD' : 'PRICE_SPIKE_OVER_TIME',
      item_key: minObs.itemKey,
      item_name: maxObs.itemName,
      vendor_nip: maxObs.vendorNip,
      vendor_name: maxObs.vendorName,
      unit: maxObs.unit,
      reference_price_net: minObs.priceNet,
      current_price_net: maxObs.priceNet,
      diff_pln: diffPln,
      diff_pct: diffPct,
      reference_site: minObs.siteName,
      current_site: maxObs.siteName,
      reference_date: minObs.date,
      current_date: maxObs.date,
      reference_invoice_no: minObs.invoiceNo,
      current_invoice_no: maxObs.invoiceNo,
      summary_pl: isCrossSite
        ? `Rozstrzał między budowami: "${maxObs.itemName}" na ${maxObs.siteName} kosztował ${maxObs.priceNet.toFixed(2)} zł/${maxObs.unit} vs ${minObs.priceNet.toFixed(2)} zł/${minObs.unit} na ${minObs.siteName} (+${diffPct}%, +${diffPln.toFixed(2)} zł).`
        : `Skok ceny w czasie: "${maxObs.itemName}" u ${maxObs.vendorName} wzrósł z ${minObs.priceNet.toFixed(2)} zł (${minObs.date}) do ${maxObs.priceNet.toFixed(2)} zł (${maxObs.date}) (+${diffPct}%).`,
    });
  }

  return alerts.sort((a, b) => b.diff_pct - a.diff_pct);
}
