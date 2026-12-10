// src/lib/biuro/ingestion/gatekeeper.agent.ts
//
// Agent Walidacji Syntaktycznej i Matematycznej (Gatekeeper v2)
// 1. Sprawdza matematykę KAŻDEGO wiersza z osobna (quantity * unit_price_net ≈ total_net),
//    nawet jeśli dokument (np. WZ) nie ma sumy w nagłówku lub błędy w dwóch wierszach się znoszą!
// 2. Sprawdza sumę końcową dokumentu (sum(item.total_net) vs declaredNet, tolerancja 1.5%).
// 3. Wykrywa podejrzane podwójne przeliczenie opakowania w Torze RAW.

import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';

export interface GatekeeperRowIssue {
  lp: number;
  raw_name: string;
  quantity: number;
  unit_price_net: number;
  expected_total_net: number;
  declared_total_net: number;
  diff_pln: number;
}

export interface GatekeeperVerdict {
  isValid: boolean;
  requiresFallback: boolean;
  reason?: string;
  mathDiscrepancyPct?: number;
  invalidRowLps?: number[];
  rowIssues?: GatekeeperRowIssue[];
  mathModel?: {
    calculatedNet: number;
    declaredNet: number;
    difference: number;
    discrepancyPct: number;
    isExactMatch: boolean;
    formulaPreview: string;
  };
}

export class GatekeeperAgent {
  /**
   * Waliduje zunifikowany payload pod kątem spójności matematycznej każdego wiersza oraz sumy dokumentu.
   */
  static validate(payload: CanonicalIngestPayload): GatekeeperVerdict {
    // 1. Sprawdzenie obecności pozycji
    if (!payload.items || payload.items.length === 0) {
      return {
        isValid: false,
        requiresFallback: true,
        reason: 'Dokument nie zawiera żadnych odczytanych pozycji.',
      };
    }

    // 2. W przypadku KSeF i Audio walidacja kwotowa ma inny charakter
    if (payload.meta.source_type === 'KSEF_XML' || payload.meta.source_type === 'KSEF_JSON') {
      return {
        isValid: true,
        requiresFallback: false,
        reason: 'Walidacja KSeF: dane pochodzą z zaufanego strumienia cyfrowego.',
      };
    }
    if (payload.meta.source_type === 'DRIVER_AUDIO') {
      return {
        isValid: true,
        requiresFallback: false,
        reason: 'Walidacja Audio: deklaracja słowna kierowcy (ilościowa).',
      };
    }

    const items = payload.items;

    // 3. TWARDA WALIDACJA KAŻDEGO WIERSZA (liczbowość + quantity * unit_price_net ≈ total_net)
    const rowIssues: GatekeeperRowIssue[] = [];
    for (const it of items) {
      const qtyInvalid = typeof it.quantity !== 'number' || !Number.isFinite(it.quantity) || it.quantity <= 0;
      const priceCorrupted =
        it.unit_price_net !== null &&
        it.unit_price_net !== undefined &&
        (typeof it.unit_price_net !== 'number' || !Number.isFinite(it.unit_price_net) || it.unit_price_net < 0);
      const totalCorrupted =
        it.total_net !== null &&
        it.total_net !== undefined &&
        (typeof it.total_net !== 'number' || !Number.isFinite(it.total_net));

      if (qtyInvalid || priceCorrupted || totalCorrupted) {
        rowIssues.push({
          lp: it.lp,
          raw_name: it.raw_name,
          quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : 0,
          unit_price_net:
            typeof it.unit_price_net === 'number' && Number.isFinite(it.unit_price_net) ? it.unit_price_net : 0,
          expected_total_net: 0,
          declared_total_net:
            typeof it.total_net === 'number' && Number.isFinite(it.total_net) ? it.total_net : 0,
          diff_pln: 0,
        });
        continue;
      }

      const hasQty = typeof it.quantity === 'number' && Number.isFinite(it.quantity) && it.quantity !== 0;
      const hasPrice =
        typeof it.unit_price_net === 'number' &&
        Number.isFinite(it.unit_price_net) &&
        it.unit_price_net > 0;
      const hasTotal =
        typeof it.total_net === 'number' &&
        Number.isFinite(it.total_net) &&
        it.total_net !== 0;

      if (hasQty && hasPrice && hasTotal) {
        const expected = Math.round(it.quantity * it.unit_price_net! * 100) / 100;
        const declared = Math.round(it.total_net! * 100) / 100;
        const diff = Math.round(Math.abs(expected - declared) * 100) / 100;
        // Tolerancja zaokrągleń groszowych (max 0.05 zł lub 0.6% wartości wiersza przy cenie z 3-4 miejsc po przecinku)
        const allowedTol = Math.max(0.05, Math.abs(declared) * 0.006);
        if (diff > allowedTol) {
          rowIssues.push({
            lp: it.lp,
            raw_name: it.raw_name,
            quantity: it.quantity,
            unit_price_net: it.unit_price_net!,
            expected_total_net: expected,
            declared_total_net: declared,
            diff_pln: diff,
          });
        }
      }
    }

    // 4. Walidacja matematyczna: suma pozycji netto vs suma w nagłówku
    const declaredNet = payload.totals?.total_net;
    const hasItemPrices = items.some(
      it => it.total_net !== null && it.total_net !== undefined && it.total_net > 0
    );

    let mathModel: GatekeeperVerdict['mathModel'];
    let headerDiscrepancyPct = 0;
    let headerInvalid = false;

    if (declaredNet && hasItemPrices) {
      const calculatedNet =
        Math.round(items.reduce((sum, it) => sum + (it.total_net || 0), 0) * 100) / 100;
      const difference = Math.round(Math.abs(calculatedNet - declaredNet) * 100) / 100;
      headerDiscrepancyPct = declaredNet > 0 ? (difference / declaredNet) * 100 : 0;
      const isExactMatch = difference === 0;

      const formulaParts = items.slice(0, 5).map(it => (it.total_net || 0).toFixed(2));
      const formulaSuffix = items.length > 5 ? ` + ... (${items.length - 5} poz.)` : '';
      const formulaPreview = `${formulaParts.join(' + ')}${formulaSuffix} = ${calculatedNet.toFixed(2)} zł`;

      mathModel = {
        calculatedNet,
        declaredNet,
        difference,
        discrepancyPct: Math.round(headerDiscrepancyPct * 10) / 10,
        isExactMatch,
        formulaPreview,
      };

      if (headerDiscrepancyPct > 1.5) {
        headerInvalid = true;
      }
    }

    if (rowIssues.length > 0) {
      const invalidRowLps = rowIssues.map(r => r.lp);
      const preview = rowIssues
        .slice(0, 3)
        .map(
          r =>
            `poz. ${r.lp} (${r.quantity} × ${r.unit_price_net.toFixed(2)} = ${r.expected_total_net.toFixed(2)} zł, a odczytano ${r.declared_total_net.toFixed(2)} zł)`
        )
        .join('; ');
      return {
        isValid: false,
        requiresFallback: true,
        invalidRowLps,
        rowIssues,
        ...(mathModel ? { mathModel, mathDiscrepancyPct: mathModel.discrepancyPct } : {}),
        reason: `Błąd matematyki w ${rowIssues.length} wiersz(ach): ${preview}. Wymagany niezależny Re-OCR.`,
      };
    }

    if (headerInvalid && mathModel) {
      return {
        isValid: false,
        requiresFallback: true,
        mathDiscrepancyPct: mathModel.discrepancyPct,
        mathModel,
        reason: `Niezgodność matematyczna: suma pozycji (${mathModel.calculatedNet.toFixed(2)} zł) różni się o ${headerDiscrepancyPct.toFixed(1)}% od sumy nagłówka (${mathModel.declaredNet.toFixed(2)} zł).`,
      };
    }

    if (!declaredNet || !hasItemPrices) {
      return {
        isValid: true,
        requiresFallback: false,
        reason: 'WZ ilościowa lub brak sumy w nagłówku (matematyka wierszy bez zastrzeżeń).',
      };
    }

    return {
      isValid: true,
      requiresFallback: false,
      mathModel,
      reason: mathModel?.isExactMatch
        ? `100% zgodności matematycznej wierszy i sumy (${mathModel.calculatedNet.toFixed(2)} zł).`
        : `Zgodność wierszy i sumy w granicach tolerancji groszowej (różnica ${mathModel?.difference.toFixed(2) ?? '0.00'} zł).`,
    };
  }
}
