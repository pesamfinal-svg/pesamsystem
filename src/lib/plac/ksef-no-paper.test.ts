import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKsefNoPaperRawText,
  parseQuickItemInput,
  validateKsefNoPaperDraft,
} from './ksef-no-paper';

test('parseQuickItemInput parses quantities, units and multiple comma-separated items without inventing quantities', () => {
  const parsed = parseQuickItemInput('5 wiader czarnych, wkręty farmerskie 1000 szt, folia budowlana');
  assert.deepEqual(parsed, [
    { name: 'wiader czarnych', quantity: 5, unit: null },
    { name: 'wkręty farmerskie', quantity: 1000, unit: 'szt' },
    { name: 'folia budowlana', quantity: null, unit: null },
  ]);
});

test('validateKsefNoPaperDraft requires site, vendor, and at least one item', () => {
  const empty = validateKsefNoPaperDraft({ siteId: '', vendorHint: '', items: [], draftItemText: '' });
  assert.equal(empty.valid, false);
  assert.equal(empty.errors.length, 3);

  const noItems = validateKsefNoPaperDraft({ siteId: 'site_1', vendorHint: 'CMB Dębica', items: [], draftItemText: '' });
  assert.equal(noItems.valid, false);
  assert.match(noItems.errors[0], /minimum jedną/i);

  const validViaDraft = validateKsefNoPaperDraft({
    siteId: 'site_1',
    vendorHint: 'CMB Dębica',
    items: [],
    draftItemText: '3 szt pianka montażowa',
  });
  assert.equal(validViaDraft.valid, true);
  assert.equal(validViaDraft.effectiveItems.length, 1);
});

test('buildKsefNoPaperRawText includes vendor, site, DIRECT_KSEF marker phrase, and items', () => {
  const raw = buildKsefNoPaperRawText({
    siteName: 'Tuchów',
    vendorHint: 'CMB Dębica',
    items: [{ name: 'wiadro czarne', quantity: 5, unit: 'szt' }],
    extraNote: 'pilne na dach',
  });
  assert.match(raw, /CMB Dębica/);
  assert.match(raw, /Tuchów/);
  assert.match(raw, /faktura na KSeF/i);
  assert.match(raw, /5 szt wiadro czarne/);
  assert.match(raw, /pilne na dach/);
});
