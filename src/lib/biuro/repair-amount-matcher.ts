export interface InvoiceItemForRepairMatch {
  ksef_item_name: string;
  ksef_total_net: number;
  ksef_quantity?: number;
  ksef_unit?: string;
}

export interface RepairAmountMatchResult {
  amount: number;
  amountNeedsConfirmation: boolean;
  matchedInvoiceItems: string[];
  unmatchedRepairNames: string[];
}

const POLISH_CHAR_MAP: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizePolishForMatch(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, ch => POLISH_CHAR_MAP[ch] || ch)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(norm: string): string[] {
  return norm
    .split(' ')
    .map(t => t.trim())
    .filter(t => t.length >= 2);
}

function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    if (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))) {
      return true;
    }
  }
  return false;
}

function scoreRepairToInvoiceItem(repairNorm: string, invoiceNorm: string): number {
  if (!repairNorm || !invoiceNorm) return 0;
  if (repairNorm === invoiceNorm) return 1.0;

  if (
    (repairNorm.length >= 4 && invoiceNorm.includes(repairNorm)) ||
    (invoiceNorm.length >= 4 && repairNorm.includes(invoiceNorm))
  ) {
    return 0.85;
  }

  const repairTokens = tokenize(repairNorm);
  const invoiceTokens = tokenize(invoiceNorm);
  if (repairTokens.length === 0 || invoiceTokens.length === 0) return 0;

  let matchedRepairTokens = 0;
  for (const rt of repairTokens) {
    if (invoiceTokens.some(it => tokensMatch(rt, it))) {
      matchedRepairTokens++;
    }
  }

  const recall = matchedRepairTokens / repairTokens.length;
  if (recall >= 0.5) {
    return 0.5 + recall * 0.3;
  }
  return 0;
}

/**
 * Computes the net repair amount from KSeF invoice line items when `repair_item_names`
 * specifies a subset of a mixed basket. Falls back to `fallbackTotalAmount` with
 * `amountNeedsConfirmation = true` if any repair item cannot be unambiguously matched.
 */
export function computeRepairItemsAmountFromInvoice(opts: {
  repairItemNames: string[];
  invoiceItems: InvoiceItemForRepairMatch[];
  fallbackTotalAmount: number;
}): RepairAmountMatchResult {
  const cleanRepairs = (opts.repairItemNames || []).map(s => s.trim()).filter(Boolean);
  const fallback = round2(opts.fallbackTotalAmount || 0);

  if (cleanRepairs.length === 0) {
    return {
      amount: fallback,
      amountNeedsConfirmation: false,
      matchedInvoiceItems: [],
      unmatchedRepairNames: [],
    };
  }

  const invoiceItems = (opts.invoiceItems || []).filter(
    it => it && typeof it.ksef_item_name === 'string' && Number.isFinite(it.ksef_total_net)
  );

  if (invoiceItems.length === 0) {
    return {
      amount: fallback,
      amountNeedsConfirmation: true,
      matchedInvoiceItems: [],
      unmatchedRepairNames: cleanRepairs,
    };
  }

  const usedIndices = new Set<number>();
  const matchedInvoiceItems: string[] = [];
  const unmatchedRepairNames: string[] = [];
  let sumNet = 0;
  let ambiguous = false;

  for (const repairName of cleanRepairs) {
    const repairNorm = normalizePolishForMatch(repairName);
    const scored: Array<{ idx: number; score: number; item: InvoiceItemForRepairMatch }> = [];

    for (let i = 0; i < invoiceItems.length; i++) {
      if (usedIndices.has(i)) continue;
      const invNorm = normalizePolishForMatch(invoiceItems[i].ksef_item_name);
      const score = scoreRepairToInvoiceItem(repairNorm, invNorm);
      if (score >= 0.5) {
        scored.push({ idx: i, score, item: invoiceItems[i] });
      }
    }

    if (scored.length === 0) {
      unmatchedRepairNames.push(repairName);
      continue;
    }

    scored.sort((a, b) => b.score - a.score);
    const top = scored[0];
    const second = scored[1];
    if (
      second &&
      Math.abs(top.score - second.score) < 0.05 &&
      round2(top.item.ksef_total_net) !== round2(second.item.ksef_total_net)
    ) {
      ambiguous = true;
      unmatchedRepairNames.push(repairName);
      continue;
    }

    usedIndices.add(top.idx);
    matchedInvoiceItems.push(top.item.ksef_item_name);
    sumNet += top.item.ksef_total_net;
  }

  const roundedSum = round2(sumNet);
  if (unmatchedRepairNames.length > 0 || ambiguous || roundedSum <= 0) {
    return {
      amount: fallback,
      amountNeedsConfirmation: true,
      matchedInvoiceItems,
      unmatchedRepairNames,
    };
  }

  return {
    amount: roundedSum,
    amountNeedsConfirmation: false,
    matchedInvoiceItems,
    unmatchedRepairNames: [],
  };
}
