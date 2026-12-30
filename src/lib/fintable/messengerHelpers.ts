// src/lib/fintable/messengerHelpers.ts
//
// Czyste funkcje pomocnicze dla pulpitu „Messenger PESAM” (w 100% testowalne jednostkowo):
// - deterministyczny identyfikator wątku 1-na-1 (`buildMessengerThreadId`),
// - payload notatki dopisywanej do JSON-a dokumentu WZ/FV (`notatkiKomunikatora`),
// - gotowe szablony ponagleń i pytań dla Biura / Moniki.

import type {
  DocumentMessengerNote,
  OsMessengerCategory,
  OsMessengerMessage,
  OsMessengerMessageKind,
} from './types';

export interface MessengerCategoryDef {
  id: OsMessengerCategory;
  label: string;
  taxonomyKey: string;
}

export const MESSENGER_CASE_CATEGORIES: MessengerCategoryDef[] = [
  {
    id: 'MISSING_SIGNATURE',
    label: 'Brakujący podpis WZ',
    taxonomyKey: 'site_incidents',
  },
  {
    id: 'MISSING_SCAN',
    label: 'Brakujące / nieczytelne zdjęcie lub skan',
    taxonomyKey: 'site_incidents',
  },
  {
    id: 'QTY_ITEMS_CHECK',
    label: 'Ilość / pozycje na dokumencie',
    taxonomyKey: 'material_checks',
  },
  {
    id: 'PRICE_DISCOUNT_CHECK',
    label: 'Cena / rabat / korekta',
    taxonomyKey: 'special_agreements',
  },
  {
    id: 'SITE_ASSIGNMENT',
    label: 'Przypisanie budowy',
    taxonomyKey: 'subcontractors_notes',
  },
  {
    id: 'GENERAL_NOTE',
    label: 'Inna sprawa / uwaga organizacyjna',
    taxonomyKey: 'subcontractors_notes',
  },
];

export interface MessengerQuickTemplate {
  id: string;
  label: string;
  kind: OsMessengerMessageKind;
  category: OsMessengerCategory;
  text: string;
}

export const MESSENGER_QUICK_TEMPLATES: MessengerQuickTemplate[] = [
  {
    id: 'tpl_sign_wz',
    label: 'Ponaglenie: podpis WZ',
    kind: 'SIGN_REMINDER',
    category: 'MISSING_SIGNATURE',
    text: 'Cześć! Proszę o pilne sprawdzenie i podpisanie dokumentu WZ w aplikacji (brakuje akceptacji do rozliczenia miesiąca).',
  },
  {
    id: 'tpl_missing_photo',
    label: 'Dosłanie zdjęcia WZ',
    kind: 'DOC_QUESTION',
    category: 'MISSING_SCAN',
    text: 'Czy możesz dosłać wyraźniejsze zdjęcie / skan brakującego dokumentu WZ z tej dostawy?',
  },
  {
    id: 'tpl_confirm_site',
    label: 'Potwierdzenie budowy',
    kind: 'DOC_QUESTION',
    category: 'SITE_ASSIGNMENT',
    text: 'Proszę potwierdzić, czy ten dokument na pewno dotyczy wskazanej budowy oraz czy ilość towaru się zgadza.',
  },
  {
    id: 'tpl_price_qty',
    label: 'Wyjaśnienie ilości / ceny',
    kind: 'DOC_QUESTION',
    category: 'PRICE_DISCOUNT_CHECK',
    text: 'Na fakturze jest inna ilość lub cena niż na WZ — czy dostawca robił korektę albo rabat?',
  },
];

export function buildMessengerThreadId(uidA: string, uidB: string): string {
  const a = String(uidA || '').trim();
  const b = String(uidB || '').trim();
  return [a, b].sort((x, y) => x.localeCompare(y)).join('__');
}

export function buildDocumentNoteAppendPayload(
  msg: Pick<
    OsMessengerMessage,
    'id' | 'createdAtIso' | 'senderName' | 'recipientName' | 'kind' | 'category' | 'categories' | 'text' | 'transcribedFromVoice'
  >
): DocumentMessengerNote {
  return {
    id: msg.id,
    createdAtIso: msg.createdAtIso,
    from: msg.senderName,
    to: msg.recipientName,
    kind: msg.kind,
    ...(msg.category ? { category: msg.category } : {}),
    ...(Array.isArray(msg.categories) && msg.categories.length > 0
      ? { categories: msg.categories }
      : {}),
    text: String(msg.text || '').trim().slice(0, 1200),
    ...(msg.transcribedFromVoice ? { transcribedFromVoice: true } : {}),
  };
}

export function formatMessengerCategoryLabel(category?: OsMessengerCategory): string {
  if (!category) return '';
  return MESSENGER_CASE_CATEGORIES.find((c) => c.id === category)?.label ?? '';
}

export function resolveMessengerTaxonomyKey(
  kind: OsMessengerMessageKind,
  category?: OsMessengerCategory
): string {
  if (category) {
    const match = MESSENGER_CASE_CATEGORIES.find((c) => c.id === category);
    if (match) return match.taxonomyKey;
  }
  switch (kind) {
    case 'SIGN_REMINDER':
      return 'site_incidents';
    case 'DOC_QUESTION':
      return 'material_checks';
    case 'VOICE_NOTE':
      return 'material_checks';
    default:
      return 'subcontractors_notes';
  }
}

export function formatMessengerKindLabel(kind: OsMessengerMessageKind): string {
  switch (kind) {
    case 'SIGN_REMINDER':
      return 'Ponaglenie o podpis';
    case 'DOC_QUESTION':
      return 'Pytanie o dokument';
    case 'VOICE_NOTE':
      return 'Notatka głosowa';
    case 'SYSTEM_ACTION':
      return 'Akcja systemowa';
    default:
      return 'Wiadomość';
  }
}

export type CaseWorkflowStatus =
  | 'NEEDS_SIGNATURE'
  | 'NEEDS_REPLY'
  | 'DISPUTED'
  | 'WAITING_FOR_PEER'
  | 'RESOLVED'
  | 'GENERAL';

export type CaseWorkflowBucket = 'TODO' | 'WAITING' | 'DONE';

export interface CaseWorkflowState {
  status: CaseWorkflowStatus;
  bucket: CaseWorkflowBucket;
  hasOpenQuestion: boolean;
  latestQuestionCategory?: OsMessengerCategory;
  latestQuestionMsg?: OsMessengerMessage;
  displayCategoryLabel: string;
  resolvedByName?: string;
  resolvedAction?: 'SIGNED' | 'DISPUTED' | 'REPLIED';
}

function getBroadcastKey(m: OsMessengerMessage): string {
  if (m.broadcastGroupId) {
    return `bcast::${m.broadcastGroupId}`;
  }
  const docKey = m.context?.documentId || m.context?.documentNumber || '';
  const minute = String(m.createdAtIso || '').slice(0, 16);
  const textNorm = String(m.text || '').trim();
  return `legacy::${m.senderUid}::${docKey}::${m.kind}::${minute}::${textNorm}`;
}

function collectUniqueNames(msgs: OsMessengerMessage[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of msgs) {
    const candidates =
      Array.isArray(m.recipientNames) && m.recipientNames.length > 0
        ? m.recipientNames
        : [m.recipientName];
    for (const raw of candidates) {
      const name = String(raw || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(name);
      }
    }
  }
  return out;
}

/**
 * Grupuje wiadomości wysłane równocześnie do wielu odbiorców (ten sam `broadcastGroupId`
 * lub legacy: ten sam nadawca, dokument, rodzaj, treść i minuta) w jeden reprezentatywny wpis.
 */
export function deduplicateBroadcastMessages(
  messages: OsMessengerMessage[],
  preferredRecipientUid?: string
): OsMessengerMessage[] {
  if (messages.length <= 1) return messages;

  const groups = new Map<string, OsMessengerMessage[]>();
  const order: string[] = [];

  for (const m of messages) {
    const canGroup =
      Boolean(m.broadcastGroupId) ||
      Boolean(
        m.kind !== 'TEXT' &&
          m.kind !== 'SYSTEM_ACTION' &&
          (m.context?.documentId || m.context?.documentNumber)
      );
    const key = canGroup ? getBroadcastKey(m) : `single::${m.id}`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(m);
    } else {
      groups.set(key, [m]);
      order.push(key);
    }
  }

  const out: OsMessengerMessage[] = [];
  for (const key of order) {
    const list = groups.get(key)!;
    if (list.length === 1) {
      out.push(list[0]);
      continue;
    }

    const base =
      (preferredRecipientUid
        ? list.find((m) => m.recipientUid === preferredRecipientUid)
        : undefined) || list[0];

    const uniqueNames = collectUniqueNames(list);
    const resolvedCopy = list.find((m) => Boolean(m.resolvedAtIso || m.resolvedByName));
    const readCopy =
      preferredRecipientUid && base.recipientUid === preferredRecipientUid
        ? base
        : list.find((m) => Boolean(m.readAtIso));

    const mergedParticipants = Array.from(
      new Set(
        list.flatMap((m) => [
          m.senderUid,
          m.recipientUid,
          ...(Array.isArray(m.participantUids) ? m.participantUids : []),
        ]).filter(Boolean)
      )
    );

    const anyPushSent = list.reduce((sum, m) => sum + (m.pushDelivery?.sentCount ?? 0), 0);
    const anyPushAttempted = list.reduce((sum, m) => sum + (m.pushDelivery?.attemptedTokens ?? 0), 0);
    const anyPushRequested = list.some((m) => Boolean(m.pushDelivery?.requested));

    out.push({
      ...base,
      recipientNames: uniqueNames,
      recipientName: uniqueNames.join(', ') || base.recipientName,
      participantUids: mergedParticipants,
      readAtIso: readCopy?.readAtIso ?? base.readAtIso,
      ...(resolvedCopy
        ? {
            resolvedByUid: resolvedCopy.resolvedByUid,
            resolvedByName: resolvedCopy.resolvedByName,
            resolvedAction: resolvedCopy.resolvedAction,
            resolvedAtIso: resolvedCopy.resolvedAtIso,
          }
        : {}),
      ...(anyPushRequested
        ? {
            pushDelivery: {
              requested: true,
              attemptedTokens: anyPushAttempted,
              sentCount: anyPushSent,
              failedCount: Math.max(0, anyPushAttempted - anyPushSent),
              ...(base.pushDelivery?.error && anyPushSent === 0
                ? { error: base.pushDelivery.error }
                : {}),
            },
          }
        : {}),
    });
  }

  return out;
}

function messageHasNonSignatureQuestion(m: OsMessengerMessage): boolean {
  if (m.kind === 'DOC_QUESTION') return true;
  if (m.kind === 'SIGN_REMINDER') {
    if (Array.isArray(m.categories) && m.categories.some((c) => c !== 'MISSING_SIGNATURE')) {
      return true;
    }
    if (m.category && m.category !== 'MISSING_SIGNATURE') {
      return true;
    }
  }
  return false;
}

/**
 * Zwraca `true`, gdy sprawa dokumentowa powinna zniknąć z listy drugiego kierownika
 * (ponieważ inny kierownik już ją podpisał / załatwił i nie ma otwartego pytania).
 */
export function isCaseHiddenForCoManager(params: {
  isGeneral: boolean;
  messages: OsMessengerMessage[];
  currentUserUid: string;
  docIsSigned?: boolean;
  docSignedByUid?: string | null;
}): boolean {
  const { isGeneral, messages, currentUserUid, docIsSigned, docSignedByUid } = params;
  if (isGeneral || !currentUserUid || messages.length === 0) return false;

  // Nadawca prośby (Biuro) albo kierownik, który sam odpisał/podpisał, zawsze widzi sprawę
  if (messages.some((m) => m.senderUid === currentUserUid)) return false;
  if (docSignedByUid && docSignedByUid === currentUserUid) return false;

  const directedToMe = messages.filter((m) => m.recipientUid === currentUserUid);
  if (directedToMe.length === 0) return false;

  // Jeśli nadal wisi otwarte pytanie do mnie — nie ukrywaj
  const hasUnresolvedQuestionForMe = directedToMe.some(
    (m) => !m.resolvedAtIso && messageHasNonSignatureQuestion(m)
  );
  if (hasUnresolvedQuestionForMe) return false;

  const actionableForMe = directedToMe.filter(
    (m) => m.kind === 'SIGN_REMINDER' || m.kind === 'DOC_QUESTION'
  );
  const allResolvedByOther =
    actionableForMe.length > 0 &&
    actionableForMe.every(
      (m) => Boolean(m.resolvedAtIso) && Boolean(m.resolvedByUid) && m.resolvedByUid !== currentUserUid
    );

  if (allResolvedByOther) return true;

  if (docIsSigned && docSignedByUid && docSignedByUid !== currentUserUid) {
    return true;
  }

  return false;
}

/**
 * Wyznacza spójny stan obiegu dokumentu (bez sprzecznych plakietek typu PODPISANY + Brakujący podpis WZ).
 */
export function deriveCaseWorkflowState(params: {
  isGeneral: boolean;
  isSigned: boolean;
  isDisputed?: boolean;
  messages: OsMessengerMessage[];
  currentUserUid: string;
}): CaseWorkflowState {
  const { isGeneral, isSigned, isDisputed, messages, currentUserUid } = params;

  const sorted = [...messages].sort((a, b) =>
    String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || ''))
  );

  const latestResolved = [...sorted]
    .reverse()
    .find((m) => Boolean(m.resolvedAtIso && m.resolvedByName));

  const latestQuestionMsg = [...sorted]
    .reverse()
    .find(
      (m) =>
        m.kind === 'DOC_QUESTION' ||
        (m.kind === 'SIGN_REMINDER' && messageHasNonSignatureQuestion(m)) ||
        (m.kind === 'SYSTEM_ACTION' &&
          (m.text.includes('zgłosił(a) uwagę') || m.text.includes('odrzucił(a)')))
    );

  const latestQuestionIdx = latestQuestionMsg
    ? sorted.findIndex((m) => m.id === latestQuestionMsg.id)
    : -1;

  const hasFollowUpAfterQuestion =
    latestQuestionIdx >= 0 &&
    sorted.slice(latestQuestionIdx + 1).some((m) => {
      if (m.kind !== 'TEXT' && m.kind !== 'VOICE_NOTE') return false;
      const isSelfThread = latestQuestionMsg!.senderUid === latestQuestionMsg!.recipientUid;
      if (isSelfThread) return true;
      return m.senderUid !== latestQuestionMsg!.senderUid;
    });

  const hasOpenQuestion =
    !isGeneral &&
    Boolean(latestQuestionMsg) &&
    !latestQuestionMsg!.resolvedAtIso &&
    !hasFollowUpAfterQuestion &&
    (latestQuestionMsg!.kind === 'DOC_QUESTION' ||
      (latestQuestionMsg!.kind === 'SIGN_REMINDER' && messageHasNonSignatureQuestion(latestQuestionMsg!)) ||
      (latestQuestionMsg!.kind === 'SYSTEM_ACTION' && Boolean(isDisputed)));

  const buildCategoryLabel = (status: CaseWorkflowStatus): string => {
    const rawCats: OsMessengerCategory[] = [];
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
      const m = sorted[i];
      if (Array.isArray(m.categories) && m.categories.length > 0) {
        rawCats.push(...m.categories);
        break;
      }
      if (m.category) {
        rawCats.push(m.category);
        break;
      }
    }
    const filtered = Array.from(new Set(rawCats)).filter((c) => {
      if (isSigned && c === 'MISSING_SIGNATURE') return false;
      if (status === 'NEEDS_SIGNATURE' && c === 'MISSING_SIGNATURE') return false;
      if (status === 'RESOLVED' && c === 'MISSING_SIGNATURE') return false;
      return true;
    });
    return filtered
      .map((cat) => formatMessengerCategoryLabel(cat))
      .filter(Boolean)
      .join(' · ');
  };

  if (isGeneral) {
    const hasUnreadForMe = sorted.some(
      (m) => m.recipientUid === currentUserUid && !m.readAtIso && !m.resolvedAtIso
    );
    return {
      status: 'GENERAL',
      bucket: hasUnreadForMe ? 'TODO' : 'DONE',
      hasOpenQuestion: false,
      displayCategoryLabel: '',
    };
  }

  const lastMsg = sorted[sorted.length - 1];
  const lastDisputeMsg = [...sorted]
    .reverse()
    .find(
      (m) =>
        m.resolvedAction === 'DISPUTED' ||
        (m.kind === 'SYSTEM_ACTION' &&
          (m.text.includes('zgłosił(a) uwagę') || m.text.includes('odrzucił(a)')))
    );
  const disputedEffective =
    Boolean(isDisputed) &&
    !isSigned &&
    Boolean(lastDisputeMsg || isDisputed);

  if (disputedEffective) {
    const disputeActorUid = lastDisputeMsg?.senderUid || lastDisputeMsg?.resolvedByUid || '';
    const isMyDispute = Boolean(disputeActorUid && disputeActorUid === currentUserUid);
    const hasReplyAfterDispute =
      lastDisputeMsg &&
      lastMsg &&
      lastMsg.id !== lastDisputeMsg.id &&
      (lastMsg.kind === 'TEXT' || lastMsg.kind === 'DOC_QUESTION') &&
      lastMsg.senderUid !== disputeActorUid;

    const status: CaseWorkflowStatus = 'DISPUTED';
    const bucket: CaseWorkflowBucket = hasReplyAfterDispute
      ? lastMsg.senderUid === currentUserUid
        ? 'WAITING'
        : 'TODO'
      : isMyDispute
        ? 'WAITING'
        : 'TODO';

    return {
      status,
      bucket,
      hasOpenQuestion: Boolean(hasOpenQuestion),
      latestQuestionCategory: latestQuestionMsg?.category,
      latestQuestionMsg,
      displayCategoryLabel: buildCategoryLabel(status),
      resolvedByName: latestResolved?.resolvedByName,
      resolvedAction: latestResolved?.resolvedAction,
    };
  }

  if (!isSigned) {
    const isRequestToMe = sorted.some(
      (m) =>
        m.recipientUid === currentUserUid &&
        (m.kind === 'SIGN_REMINDER' || m.kind === 'DOC_QUESTION' || m.category === 'MISSING_SIGNATURE')
    );
    const isSelfSent = sorted.some(
      (m) => m.senderUid === currentUserUid && m.recipientUid === currentUserUid
    );
    const lastIsTextFromOther =
      lastMsg &&
      (lastMsg.kind === 'TEXT' || lastMsg.kind === 'VOICE_NOTE') &&
      lastMsg.senderUid !== currentUserUid;

    if (isRequestToMe || isSelfSent) {
      const status: CaseWorkflowStatus = 'NEEDS_SIGNATURE';
      return {
        status,
        bucket: 'TODO',
        hasOpenQuestion: Boolean(hasOpenQuestion),
        latestQuestionCategory: latestQuestionMsg?.category,
        latestQuestionMsg,
        displayCategoryLabel: buildCategoryLabel(status),
        resolvedByName: latestResolved?.resolvedByName,
        resolvedAction: latestResolved?.resolvedAction,
      };
    }

    if (lastIsTextFromOther) {
      const status: CaseWorkflowStatus = 'NEEDS_REPLY';
      return {
        status,
        bucket: 'TODO',
        hasOpenQuestion: true,
        latestQuestionCategory: latestQuestionMsg?.category,
        latestQuestionMsg: lastMsg,
        displayCategoryLabel: buildCategoryLabel(status),
        resolvedByName: latestResolved?.resolvedByName,
        resolvedAction: latestResolved?.resolvedAction,
      };
    }

    const status: CaseWorkflowStatus = 'WAITING_FOR_PEER';
    return {
      status,
      bucket: 'WAITING',
      hasOpenQuestion: Boolean(hasOpenQuestion),
      latestQuestionCategory: latestQuestionMsg?.category,
      latestQuestionMsg,
      displayCategoryLabel: buildCategoryLabel(status),
      resolvedByName: latestResolved?.resolvedByName,
      resolvedAction: latestResolved?.resolvedAction,
    };
  }

  // Dokument jest już podpisany (`isSigned === true`)
  if (hasOpenQuestion && latestQuestionMsg) {
    const isSelfQuestion =
      latestQuestionMsg.senderUid === currentUserUid &&
      latestQuestionMsg.recipientUid === currentUserUid;
    const isQuestionFromOther = latestQuestionMsg.senderUid !== currentUserUid;

    const status: CaseWorkflowStatus =
      isQuestionFromOther || isSelfQuestion ? 'NEEDS_REPLY' : 'WAITING_FOR_PEER';
    const bucket: CaseWorkflowBucket = status === 'NEEDS_REPLY' ? 'TODO' : 'WAITING';

    return {
      status,
      bucket,
      hasOpenQuestion: true,
      latestQuestionCategory: latestQuestionMsg.category,
      latestQuestionMsg,
      displayCategoryLabel: buildCategoryLabel(status),
      resolvedByName: latestResolved?.resolvedByName,
      resolvedAction: latestResolved?.resolvedAction,
    };
  }

  const status: CaseWorkflowStatus = 'RESOLVED';
  return {
    status,
    bucket: 'DONE',
    hasOpenQuestion: false,
    latestQuestionCategory: latestQuestionMsg?.category,
    latestQuestionMsg,
    displayCategoryLabel: buildCategoryLabel(status),
    resolvedByName: latestResolved?.resolvedByName,
    resolvedAction: latestResolved?.resolvedAction,
  };
}
