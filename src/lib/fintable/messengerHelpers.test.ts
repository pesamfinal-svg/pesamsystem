import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentNoteAppendPayload,
  buildMessengerThreadId,
  deduplicateBroadcastMessages,
  deriveCaseWorkflowState,
  isCaseHiddenForCoManager,
  MESSENGER_QUICK_TEMPLATES,
  resolveMessengerTaxonomyKey,
} from './messengerHelpers';
import type { OsMessengerMessage } from './types';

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

function makeMsg(overrides: Partial<OsMessengerMessage>): OsMessengerMessage {
  return {
    id: overrides.id || 'msg_1',
    threadId: overrides.threadId || 'a__b',
    senderUid: overrides.senderUid || 'uid_biuro',
    senderName: overrides.senderName || 'Monika',
    senderRole: overrides.senderRole || 'BIURO',
    recipientUid: overrides.recipientUid || 'uid_jan',
    recipientName: overrides.recipientName || 'Jan Kowalski',
    recipientRole: overrides.recipientRole || 'KIEROWNIK',
    kind: overrides.kind || 'SIGN_REMINDER',
    text: overrides.text || 'Proszę o podpis',
    createdAtIso: overrides.createdAtIso || '2026-12-30T10:00:00.000Z',
    context: overrides.context || {
      documentId: 'doc_1',
      documentNumber: 'WZP/1/2026',
      documentType: 'WZ',
      siteName: 'MAGAZYN',
    },
    ...overrides,
  };
}

test('isCaseHiddenForCoManager hides signed case for co-manager who did not act', () => {
  const msgForB = makeMsg({
    id: 'm_b',
    recipientUid: 'uid_piotr',
    recipientName: 'Piotr Nowak',
    resolvedByUid: 'uid_jan',
    resolvedByName: 'Jan Kowalski',
    resolvedAction: 'SIGNED',
    resolvedAtIso: '2026-12-30T10:05:00.000Z',
  });

  // Piotr (co-manager who didn't sign or send) -> hidden
  assert.equal(
    isCaseHiddenForCoManager({
      isGeneral: false,
      messages: [msgForB],
      currentUserUid: 'uid_piotr',
      docIsSigned: true,
      docSignedByUid: 'uid_jan',
    }),
    true
  );

  // Jan (signer) -> visible
  assert.equal(
    isCaseHiddenForCoManager({
      isGeneral: false,
      messages: [msgForB],
      currentUserUid: 'uid_jan',
      docIsSigned: true,
      docSignedByUid: 'uid_jan',
    }),
    false
  );

  // Biuro (sender) -> visible
  assert.equal(
    isCaseHiddenForCoManager({
      isGeneral: false,
      messages: [msgForB],
      currentUserUid: 'uid_biuro',
      docIsSigned: true,
      docSignedByUid: 'uid_jan',
    }),
    false
  );

  // Unresolved DOC_QUESTION for Piotr -> still visible
  const openQuestionForB = makeMsg({
    id: 'm_q',
    recipientUid: 'uid_piotr',
    recipientName: 'Piotr Nowak',
    kind: 'DOC_QUESTION',
    category: 'QTY_ITEMS_CHECK',
    text: 'Czy ilość cementu się zgadza?',
  });
  assert.equal(
    isCaseHiddenForCoManager({
      isGeneral: false,
      messages: [msgForB, openQuestionForB],
      currentUserUid: 'uid_piotr',
      docIsSigned: true,
      docSignedByUid: 'uid_jan',
    }),
    false
  );
});

test('deduplicateBroadcastMessages merges messages sharing broadcastGroupId', () => {
  const m1 = makeMsg({
    id: 'm1',
    broadcastGroupId: 'bcast_abc',
    recipientUid: 'uid_jan',
    recipientName: 'Jan Kowalski',
  });
  const m2 = makeMsg({
    id: 'm2',
    broadcastGroupId: 'bcast_abc',
    recipientUid: 'uid_piotr',
    recipientName: 'Piotr Nowak',
    resolvedByUid: 'uid_piotr',
    resolvedByName: 'Piotr Nowak',
    resolvedAction: 'SIGNED',
    resolvedAtIso: '2026-12-30T10:10:00.000Z',
  });

  const deduped = deduplicateBroadcastMessages([m1, m2], 'uid_biuro');
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].recipientName, 'Jan Kowalski, Piotr Nowak');
  assert.deepEqual(deduped[0].recipientNames, ['Jan Kowalski', 'Piotr Nowak']);
  assert.equal(deduped[0].resolvedByName, 'Piotr Nowak');
});

test('deriveCaseWorkflowState strips contradictory MISSING_SIGNATURE after signing and re-opens on DOC_QUESTION', () => {
  const signReq = makeMsg({
    id: 'm1',
    kind: 'SIGN_REMINDER',
    category: 'MISSING_SIGNATURE',
    categories: ['MISSING_SIGNATURE'],
    createdAtIso: '2026-12-30T10:00:00.000Z',
  });

  const resolvedState = deriveCaseWorkflowState({
    isGeneral: false,
    isSigned: true,
    messages: [signReq],
    currentUserUid: 'uid_jan',
  });
  assert.equal(resolvedState.status, 'RESOLVED');
  assert.equal(resolvedState.bucket, 'DONE');
  assert.equal(resolvedState.displayCategoryLabel, '');

  const newQuestion = makeMsg({
    id: 'm2',
    kind: 'DOC_QUESTION',
    category: 'PRICE_DISCOUNT_CHECK',
    categories: ['PRICE_DISCOUNT_CHECK'],
    text: 'Skąd ten rabat?',
    createdAtIso: '2026-12-30T11:00:00.000Z',
  });
  const reopenedState = deriveCaseWorkflowState({
    isGeneral: false,
    isSigned: true,
    messages: [signReq, newQuestion],
    currentUserUid: 'uid_jan',
  });
  assert.equal(reopenedState.status, 'NEEDS_REPLY');
  assert.equal(reopenedState.bucket, 'TODO');
  assert.equal(reopenedState.hasOpenQuestion, true);
  assert.equal(reopenedState.displayCategoryLabel, 'Cena / rabat / korekta');
});
