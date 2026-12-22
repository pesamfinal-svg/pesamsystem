import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  hasValidDocumentDate,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from './date-utils';

test('resolveDocumentDateKey and resolveDocumentMonthKey handle DD.MM.YYYY, D.MM.YYYY and YYYY-MM-DD', () => {
  assert.equal(resolveDocumentDateKey('27.11.2026'), '2026-11-27');
  assert.equal(resolveDocumentDateKey('2026-11-25'), '2026-11-25');
  assert.equal(resolveDocumentDateKey('5.11.2026'), '2026-11-05');
  assert.equal(resolveDocumentDateKey('27.11.2026'.trim()), '2026-11-27');

  assert.equal(resolveDocumentMonthKey('27.11.2026'), '2026-11');
  assert.equal(resolveDocumentMonthKey('2026-11-25'), '2026-11');
  assert.equal(resolveDocumentMonthKey('5.11.2026'), '2026-11');

  assert.equal(hasValidDocumentDate('27.11.2026'), true);
  assert.equal(hasValidDocumentDate('2026-11-25'), true);
});

test('compareDocumentDates sorts mixed Polish and ISO date formats chronologically', () => {
  assert.ok(compareDocumentDates('2026-11-25', '27.11.2026') < 0);
  assert.ok(compareDocumentDates('27.11.2026', '2026-11-25') > 0);
  assert.equal(compareDocumentDates('27.11.2026', '2026-11-27'), 0);
  assert.equal(compareDocumentDates('', 'nieczytelna'), 0);
  assert.ok(compareDocumentDates('', '2026-11-25') < 0);
  assert.ok(compareDocumentDates('27.11.2026', 'brak') > 0);
});

test('unreadable or empty dates return empty keys without silently inventing upload month', () => {
  assert.equal(UNREADABLE_DOCUMENT_DATE_LABEL, 'Data do sprawdzenia');
  for (const bad of ['', '   ', 'brak', '31.02.2026', '2026-13-01', null, undefined]) {
    assert.equal(resolveDocumentDateKey(bad), '', `expected empty date key for ${String(bad)}`);
    assert.equal(resolveDocumentMonthKey(bad), '', `expected empty month key for ${String(bad)}`);
    assert.equal(hasValidDocumentDate(bad), false, `expected invalid for ${String(bad)}`);
  }
});
