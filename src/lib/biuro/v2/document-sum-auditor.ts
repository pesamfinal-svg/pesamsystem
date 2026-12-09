// src/lib/biuro/v2/document-sum-auditor.ts
//
// Deterministyczny Krytyk Sumy Dokumentu (0 zł, bez Firebase/AI):
// Wykrywa błędy, których nie widać w pojedynczym wierszu (np. wewnętrznie spójne
// przekłamanie 2,00 × 11,98 = 23,96 zamiast 1,00 × 11,98 = 11,98 na stronie kontynuacji bez nagłówka).
// Porównuje sumę wierszy z wydrukowaną sumą dokumentu (`calculated_total_net !== printed_total_net`)
// i wskazuje dokładne numery Lp do Ślepego Re-OCR razem z Wierszem 0.

import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';

export interface SumAuditItemInput {
  lp: number;
  quantity: number;
  unit_price_net: number | null;
  total_net: number | null;
}

export interface DocumentSumAuditResult {
  hasDocumentSumMismatch: boolean;
  calculatedTotalNet: number;
  printedTotalNet: number | null;
  deltaPln: number;
  absDeltaPln: number;
  suspectLps: number[];
  matchedByDeltaPriceLps: number[];
  reasonPl: string;
}

export function auditDocumentSumAndLocateSuspectLps(params: {
  items: SumAuditItemInput[];
  printedTotalNet: number | null | undefined;
  /** Domyślnie 0.005 zł — łapie każdą różnicę >= 0.01 zł (w tym 3-groszowe literówki OCR np. 10,71 vs 10,74). */
  tolerancePln?: number;
}): DocumentSumAuditResult {
  const tol = params.tolerancePln ?? 0.005;
  const items = params.items || [];
  const calculatedTotalNet = DeterministicMathEngine.roundCurrency(
    items.reduce((acc, it) => acc + (it.total_net || 0), 0)
  );
  const printedTotalNet =
    typeof params.printedTotalNet === 'number' && Number.isFinite(params.printedTotalNet) && params.printedTotalNet > 0
      ? DeterministicMathEngine.roundCurrency(params.printedTotalNet)
      : null;

  if (printedTotalNet === null || items.length === 0) {
    return {
      hasDocumentSumMismatch: false,
      calculatedTotalNet,
      printedTotalNet,
      deltaPln: 0,
      absDeltaPln: 0,
      suspectLps: [],
      matchedByDeltaPriceLps: [],
      reasonPl: 'Brak wydrukowanej sumy netto do porównania lub brak pozycji.',
    };
  }

  const deltaPln = DeterministicMathEngine.roundCurrency(calculatedTotalNet - printedTotalNet);
  const absDeltaPln = DeterministicMathEngine.roundCurrency(Math.abs(deltaPln));

  if (absDeltaPln <= tol) {
    return {
      hasDocumentSumMismatch: false,
      calculatedTotalNet,
      printedTotalNet,
      deltaPln,
      absDeltaPln,
      suspectLps: [],
      matchedByDeltaPriceLps: [],
      reasonPl: `Suma pozycji (${calculatedTotalNet.toFixed(2)} zł) zgadza się z wydrukiem (${printedTotalNet.toFixed(2)} zł).`,
    };
  }

  // Priorytet 1: Wiersze, których cena jednostkowa, wartość wiersza lub mała wielokrotność (1..5×)
  // pasuje do |delta| (np. 2×11,98 zamiast 1×11,98 -> delta = 11,98 zł === unit_price_net poz. 15!)
  const priceMatchTol = Math.max(tol, 0.02);
  const matchedByDeltaPriceLps: number[] = [];
  for (const it of items) {
    const price = typeof it.unit_price_net === 'number' && it.unit_price_net > 0 ? it.unit_price_net : null;
    const lineNet = typeof it.total_net === 'number' && it.total_net > 0 ? it.total_net : null;

    let hit = false;
    if (lineNet !== null && Math.abs(lineNet - absDeltaPln) <= priceMatchTol) {
      hit = true;
    }
    if (!hit && price !== null) {
      for (let k = 1; k <= 5; k++) {
        const mult = DeterministicMathEngine.roundCurrency(price * k);
        if (Math.abs(mult - absDeltaPln) <= priceMatchTol) {
          hit = true;
          break;
        }
      }
    }
    if (hit) {
      matchedByDeltaPriceLps.push(it.lp);
    }
  }

  let suspectLps: number[] = [];
  if (matchedByDeltaPriceLps.length > 0) {
    suspectLps = Array.from(new Set(matchedByDeltaPriceLps)).sort((a, b) => a - b);
  } else {
    // Priorytet 2 (fallback na strony kontynuacji bez nagłówka):
    // jeśli dokument ma > 8 pozycji, typowo przeskok kolumn występuje na stronie 2+ (ogon od poz. 9 w górę)
    const continuationItems = items.length > 8 ? items.slice(8) : items;
    suspectLps = continuationItems.map(it => it.lp).sort((a, b) => a - b);
  }

  return {
    hasDocumentSumMismatch: true,
    calculatedTotalNet,
    printedTotalNet,
    deltaPln,
    absDeltaPln,
    suspectLps,
    matchedByDeltaPriceLps,
    reasonPl:
      matchedByDeltaPriceLps.length > 0
        ? `Niezgodność sumy dokumentu: wyliczono ${calculatedTotalNet.toFixed(2)} zł vs wydruk ${printedTotalNet.toFixed(2)} zł (delta ${deltaPln > 0 ? '+' : ''}${deltaPln.toFixed(2)} zł). Podejrzane wiersze pasujące ceną/wielokrotnością do delty: Lp ${matchedByDeltaPriceLps.join(', ')}. Wymagany Ślepy Re-OCR z Wierszem 0.`
        : `Niezgodność sumy dokumentu: wyliczono ${calculatedTotalNet.toFixed(2)} zł vs wydruk ${printedTotalNet.toFixed(2)} zł (delta ${deltaPln > 0 ? '+' : ''}${deltaPln.toFixed(2)} zł). Kieruję pozycje strony kontynuacji (Lp ${suspectLps.join(', ')}) na Ślepy Re-OCR z Wierszem 0.`,
  };
}
