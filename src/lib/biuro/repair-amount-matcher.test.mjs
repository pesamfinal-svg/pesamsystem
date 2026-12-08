import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRepairItemsAmountFromInvoice } from './repair-amount-matcher.ts';

test('computeRepairItemsAmountFromInvoice sums only matching repair items in a mixed basket', () => {
  const res = computeRepairItemsAmountFromInvoice({
    repairItemNames: ['pasek klinowy'],
    invoiceItems: [
      { ksef_item_name: 'Akryl biały Tytan 280ml', ksef_total_net: 18.5 },
      { ksef_item_name: 'Pasek klinowy AVX 13x950', ksef_total_net: 42.3 },
      { ksef_item_name: 'Szpachelka nierdzewna 100mm', ksef_total_net: 12.0 },
    ],
    fallbackTotalAmount: 72.8,
  });

  assert.equal(res.amount, 42.3);
  assert.equal(res.amountNeedsConfirmation, false);
  assert.deepEqual(res.matchedInvoiceItems, ['Pasek klinowy AVX 13x950']);
  assert.deepEqual(res.unmatchedRepairNames, []);
});

test('computeRepairItemsAmountFromInvoice sums multiple repair items with Polish diacritics', () => {
  const res = computeRepairItemsAmountFromInvoice({
    repairItemNames: ['łożysko koła', 'filtr oleju'],
    invoiceItems: [
      { ksef_item_name: 'Pianka montażowa 750ml', ksef_total_net: 25.0 },
      { ksef_item_name: 'Lozysko kola SKF 6205', ksef_total_net: 55.0 },
      { ksef_item_name: 'Filtr oleju silnika Honda GX160', ksef_total_net: 34.99 },
    ],
    fallbackTotalAmount: 114.99,
  });

  assert.equal(res.amount, 89.99);
  assert.equal(res.amountNeedsConfirmation, false);
  assert.equal(res.matchedInvoiceItems.length, 2);
});

test('computeRepairItemsAmountFromInvoice falls back with confirmation flag when repair item is unmatched', () => {
  const res = computeRepairItemsAmountFromInvoice({
    repairItemNames: ['świeca zapłonowa'],
    invoiceItems: [
      { ksef_item_name: 'Akryl biały 280ml', ksef_total_net: 18.5 },
      { ksef_item_name: 'Wkręty do drewna 4x40', ksef_total_net: 30.0 },
    ],
    fallbackTotalAmount: 48.5,
  });

  assert.equal(res.amount, 48.5);
  assert.equal(res.amountNeedsConfirmation, true);
  assert.deepEqual(res.unmatchedRepairNames, ['świeca zapłonowa']);
});

test('computeRepairItemsAmountFromInvoice preserves full amount without confirmation when repairItemNames is empty', () => {
  const res = computeRepairItemsAmountFromInvoice({
    repairItemNames: [],
    invoiceItems: [{ ksef_item_name: 'Usługa serwisowa', ksef_total_net: 250.0 }],
    fallbackTotalAmount: 250.0,
  });

  assert.equal(res.amount, 250.0);
  assert.equal(res.amountNeedsConfirmation, false);
});
