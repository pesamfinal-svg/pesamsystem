import test from 'node:test';
import assert from 'node:assert/strict';
import {
  finalizeTeleprompterSegments,
  formatTeleprompterSegmentsForPrompt,
  parseTeleprompterSegments,
} from './teleprompter.ts';

test('parseTeleprompterSegments parses JSON and sorts segments by startSec', () => {
  const raw = JSON.stringify([
    { cardId: 'ITEMS', cardIndex: 1, label: '2. Pozycje i ilości', startSec: 4.5, endSec: 12.2 },
    { cardId: 'VENDOR', cardIndex: 0, label: '1. Sklep / hurtownia', startSec: 0, endSec: 4.5 },
  ]);

  const parsed = parseTeleprompterSegments(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].cardId, 'VENDOR');
  assert.equal(parsed[1].cardId, 'ITEMS');
});

test('finalizeTeleprompterSegments closes open endSec using totalDurationSec', () => {
  const segments = parseTeleprompterSegments([
    { cardId: 'VENDOR', cardIndex: 0, label: 'Sklep', startSec: 0, endSec: 3.5 },
    { cardId: 'ITEMS', cardIndex: 1, label: 'Pozycje', startSec: 3.5, endSec: null },
  ]);

  const finalized = finalizeTeleprompterSegments(segments, 14.8);
  assert.equal(finalized[0].endSec, 3.5);
  assert.equal(finalized[1].endSec, 14.8);
});

test('formatTeleprompterSegmentsForPrompt produces readable timestamped card ranges', () => {
  const promptBlock = formatTeleprompterSegmentsForPrompt([
    { cardId: 'VENDOR', cardIndex: 0, label: '1. Sklep / hurtownia', startSec: 0, endSec: 4 },
    { cardId: 'ITEMS', cardIndex: 1, label: '2. Pozycje i ilości', startSec: 4, endSec: 11 },
  ]);

  assert.match(promptBlock, /\[0s–4s\] Karta 1 \(1\. Sklep \/ hurtownia\)/);
  assert.match(promptBlock, /\[4s–11s\] Karta 2 \(2\. Pozycje i ilości\)/);
});
