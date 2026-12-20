// src/lib/fintable/messengerHelpers.ts
//
// Czyste funkcje pomocnicze dla pulpitu „Messenger PESAM” (w 100% testowalne jednostkowo):
// - deterministyczny identyfikator wątku 1-na-1 (`buildMessengerThreadId`),
// - payload notatki dopisywanej do JSON-a dokumentu WZ/FV (`notatkiKomunikatora`),
// - gotowe szablony ponagleń i pytań dla Biura / Moniki.

import type {
  DocumentMessengerNote,
  OsMessengerMessage,
  OsMessengerMessageKind,
} from './types';

export interface MessengerQuickTemplate {
  id: string;
  label: string;
  kind: OsMessengerMessageKind;
  text: string;
}

export const MESSENGER_QUICK_TEMPLATES: MessengerQuickTemplate[] = [
  {
    id: 'tpl_sign_wz',
    label: 'Ponaglenie: podpis WZ',
    kind: 'SIGN_REMINDER',
    text: 'Cześć! Proszę o pilne sprawdzenie i podpisanie dokumentu WZ w aplikacji (brakuje akceptacji do rozliczenia miesiąca).',
  },
  {
    id: 'tpl_missing_photo',
    label: 'Dosłanie zdjęcia WZ',
    kind: 'DOC_QUESTION',
    text: 'Czy możesz dosłać wyraźniejsze zdjęcie / skan brakującego dokumentu WZ z tej dostawy?',
  },
  {
    id: 'tpl_confirm_site',
    label: 'Potwierdzenie budowy',
    kind: 'DOC_QUESTION',
    text: 'Proszę potwierdzić, czy ten dokument na pewno dotyczy wskazanej budowy oraz czy ilość towaru się zgadza.',
  },
  {
    id: 'tpl_price_qty',
    label: 'Wyjaśnienie ilości / ceny',
    kind: 'DOC_QUESTION',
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
    'id' | 'createdAtIso' | 'senderName' | 'recipientName' | 'kind' | 'text' | 'transcribedFromVoice'
  >
): DocumentMessengerNote {
  return {
    id: msg.id,
    createdAtIso: msg.createdAtIso,
    from: msg.senderName,
    to: msg.recipientName,
    kind: msg.kind,
    text: String(msg.text || '').trim().slice(0, 1200),
    ...(msg.transcribedFromVoice ? { transcribedFromVoice: true } : {}),
  };
}

export function resolveMessengerTaxonomyKey(kind: OsMessengerMessageKind): string {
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
