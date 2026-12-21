import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentNoteAppendPayload,
  buildMessengerThreadId,
  MESSENGER_QUICK_TEMPLATES,
  resolveMessengerTaxonomyKey,
} from './messengerHelpers';

test('buildMessengerThreadId is symmetric regardless of argument order', () => {
  const id1 = buildMessengerThreadId('uid_monika', 'uid_jan');
  const id2 = buildMessengerThreadId('uid_jan', 'uid_monika');
  assert.equal(id1, id2);
  assert.equal(id1, 'uid_jan__uid_monika');
});

test('buildDocumentNoteAppendPayload returns clean JSON note structure for WZ/FV', () => {
  const note = buildDocumentNoteAppendPayload({
    id: 'msg_1',
    createdAtIso: '2026-12-20T09:00:00.000Z',
    senderName: 'Monika',
    recipientName: 'Jan Kierownik',
    kind: 'SIGN_REMINDER',
    text: '  Proszę o podpis na WZ/12/2026  ',
    transcribedFromVoice: true,
  });
  assert.equal(note.id, 'msg_1');
  assert.equal(note.from, 'Monika');
  assert.equal(note.to, 'Jan Kierownik');
  assert.equal(note.kind, 'SIGN_REMINDER');
  assert.equal(note.text, 'Proszę o podpis na WZ/12/2026');
  assert.equal(note.transcribedFromVoice, true);
});

test('quick templates and taxonomy mapping cover reminder, question and 6 categories', () => {
  assert.ok(MESSENGER_QUICK_TEMPLATES.length >= 3);
  assert.ok(MESSENGER_QUICK_TEMPLATES.some((t) => t.kind === 'SIGN_REMINDER'));
  assert.equal(resolveMessengerTaxonomyKey('SIGN_REMINDER'), 'site_incidents');
  assert.equal(resolveMessengerTaxonomyKey('DOC_QUESTION'), 'material_checks');
  assert.equal(
    resolveMessengerTaxonomyKey('DOC_QUESTION', 'PRICE_DISCOUNT_CHECK'),
    'special_agreements'
  );
  assert.equal(
    resolveMessengerTaxonomyKey('DOC_QUESTION', 'SITE_ASSIGNMENT'),
    'subcontractors_notes'
  );
  assert.equal(
    resolveMessengerTaxonomyKey('DOC_QUESTION', 'MISSING_SCAN'),
    'site_incidents'
  );
});
