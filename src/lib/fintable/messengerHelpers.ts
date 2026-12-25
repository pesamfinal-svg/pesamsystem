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
