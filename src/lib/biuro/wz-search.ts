// src/lib/biuro/wz-search.ts
// Szybkie wyszukiwanie dokumentów WZ w pamięci (0 ms dla 300–1000 WZ):
// - przeszukuje nagłówek ORAZ Tor 1 (raw) i Tor 2 (normalized.standard_name)
// - ignoruje polskie znaki i wielkość liter
// - rozbija zapytanie na tokeny ("kołek mont" -> ["kolek", "mont"])
// - obsługuje podstawowe synonimy i rdzenie budowlane ("rozporowy" <-> "montazu" <-> "wbij" <-> "kotwa")

import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';

/**
 * Dzieli numer dokumentu WZ na tokeny alfanumeryczne (rozdzielając separatory oraz granice liter i cyfr).
 * Przykład: "WZP 1623/2026/D" -> ["WZP", "1623", "2026", "D"]
 *           "WZP1623-26-D"    -> ["WZP", "1623", "26", "D"]
 */
export function tokenizeWzNumber(ref: string | null | undefined): string[] {
  const upper = (ref || '').toUpperCase().trim();
  if (!upper) return [];
  const rawChunks = upper.split(/[^A-Z0-9]+/).filter(Boolean);
  const tokens: string[] = [];
  for (const chunk of rawChunks) {
    const parts = chunk.match(/[A-Z]+|\d+/g);
    if (parts) {
      for (const p of parts) tokens.push(p);
    }
  }
  return tokens;
}

function isWzTokenEqual(tokA: string, tokB: string, allowYearShorthand: boolean): boolean {
  if (tokA === tokB) return true;
  const isNumA = /^\d+$/.test(tokA);
  const isNumB = /^\d+$/.test(tokB);
  if (isNumA && isNumB) {
    if (Number(tokA) === Number(tokB)) return true;
    if (allowYearShorthand) {
      if (tokA.length === 2 && tokB.length === 4) {
        const n = Number(tokA);
        if (n >= 20 && n <= 39 && tokB === `20${tokA}`) return true;
      }
      if (tokB.length === 2 && tokA.length === 4) {
        const n = Number(tokB);
        if (n >= 20 && n <= 39 && tokA === `20${tokB}`) return true;
      }
    }
    return false;
  }
  return false;
}

/**
 * Strukturalne porównywanie numerów WZ (bez ślepego .includes()).
 * Obsługuje warianty zapisu (spacje, myślniki, ukośniki, wielkość liter) oraz skrócony rok /26/ <-> /2026/.
 * Liczby muszą być dokładnie równe (WZP/162/2026 NIE dopasuje się do WZP/1623/2026).
 * Opcja allowPrefix=true dopuszcza niepełny prefiks z meldunku głosowego (np. "WZP/1653" -> "WZP/1653/2026/D").
 */
export function normalizeAndMatchWzNumber(
  refA: string | null | undefined,
  refB: string | null | undefined,
  options?: { allowPrefix?: boolean }
): boolean {
  const tokA = tokenizeWzNumber(refA);
  const tokB = tokenizeWzNumber(refB);
  if (tokA.length === 0 || tokB.length === 0) return false;

  if (tokA.length === tokB.length) {
    let numericSeen = 0;
    for (let i = 0; i < tokA.length; i++) {
      const isNum = /^\d+$/.test(tokA[i]) && /^\d+$/.test(tokB[i]);
      const allowYear = numericSeen > 0;
      if (!isWzTokenEqual(tokA[i], tokB[i], allowYear)) return false;
      if (isNum) numericSeen += 1;
    }
    return true;
  }

  if (options?.allowPrefix) {
    const shorter = tokA.length < tokB.length ? tokA : tokB;
    const longer = tokA.length < tokB.length ? tokB : tokA;
    // Prefiks musi mieć co najmniej 2 tokeny i zawierać przynajmniej jedną liczbę
    const hasNumeric = shorter.some(t => /^\d+$/.test(t));
    if (shorter.length < 2 || !hasNumeric) return false;
    let numericSeen = 0;
    for (let i = 0; i < shorter.length; i++) {
      const isNum = /^\d+$/.test(shorter[i]) && /^\d+$/.test(longer[i]);
      const allowYear = numericSeen > 0;
      if (!isWzTokenEqual(shorter[i], longer[i], allowYear)) return false;
      if (isNum) numericSeen += 1;
    }
    return true;
  }

  return false;
}

export function normalizeSearchText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, ch => {
      const map: Record<string, string> = {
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
      return map[ch] || ch;
    })
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[×*]/g, 'x')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Grupy synonimów i skrótów hurtowni budowlanych (każdy element jest już po normalizeSearchText)
const CONSTRUCTION_SYNONYM_GROUPS: string[][] = [
  ['kolek', 'kolki', 'kolkow', 'kotwa', 'kotwy', 'dybel', 'dyble'],
  ['rozp', 'rozpor', 'rozporow', 'rozporowy', 'rozporowe', 'mont', 'montaz', 'montazu', 'montazowy', 'szybkiego', 'wbij', 'wbijany', 'wbijania'],
  ['wkret', 'wkrety', 'wkretow', 'sruba', 'sruby', 'blachowkret', 'farmerski'],
  ['wiertlo', 'wiertla', 'wiertel', 'sds'],
  ['tasma', 'tasmy', 'malarska', 'tynkarska', 'pakowa'],
  ['pianka', 'piana', 'pianki', 'piany', 'poliuretan'],
  ['silikon', 'akryl', 'uszczelniacz', 'masa'],
  ['wkladka', 'wkladki', 'zamek', 'benedek', 'gerda', 'patent'],
  ['tarcza', 'tarcze', 'tarcz', 'dysk', 'sciernica'],
  ['folia', 'folii', 'plandeka', 'stretch'],
  ['rekawice', 'rekawiczki', 'ochronne', 'robocze'],
  ['klej', 'zaprawa', 'tynk', 'gips', 'szpachla'],
  ['profil', 'profile', 'ceownik', 'katownik', 'ud', 'cd', 'cw', 'uw'],
  ['plyta', 'plyty', 'gk', 'gipsowo', 'osb'],
  ['gwozdzie', 'gwozdz', 'gwozdzi', 'papowe', 'budowlane'],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of CONSTRUCTION_SYNONYM_GROUPS) {
  for (const term of group) {
    SYNONYM_LOOKUP.set(term, group);
  }
}

export function expandTokenSynonyms(token: string): string[] {
  const clean = normalizeSearchText(token);
  if (!clean) return [];
  const variants = new Set<string>([clean]);

  // Jeśli token jest prefiksem/nadzbiorem znanego synonimu (min. 4 znaki), dołącz grupę synonimów
  if (clean.length >= 4) {
    for (const [key, group] of SYNONYM_LOOKUP.entries()) {
      if (key.startsWith(clean) || clean.startsWith(key)) {
        for (const g of group) variants.add(g);
      }
    }
  } else {
    const exact = SYNONYM_LOOKUP.get(clean);
    if (exact) {
      for (const g of exact) variants.add(g);
    }
  }

  return Array.from(variants);
}

export function tokenizeSearchQuery(query: string): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter(Boolean);
  const tokens: string[] = [];

  for (const t of rawTokens) {
    tokens.push(t);
    // Rozbij zapis typu 8x120 lub 8l120 na dodatkowe składowe ("8", "120") przy porównywaniu
    const dimMatch = t.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
    if (dimMatch) {
      tokens.push(dimMatch[1], dimMatch[2]);
    }
  }

  return Array.from(new Set(tokens));
}

export function buildDeliverySearchHaystack(del: ReconciledDelivery): string {
  const itemParts = (del.items || []).flatMap(it => [
    it.raw?.name || '',
    it.raw?.ocr_raw_name || '',
    it.normalized?.standard_name || '',
    it.conversion?.formula || '',
  ]);

  const rawJoined = [
    del.reconciliation_id || '',
    del.metadata?.source_wz_id || '',
    del.parties?.vendor?.name || '',
    del.parties?.vendor?.nip || '',
    del.parties?.target_site || '',
    del.parties?.raw_site_hint || '',
    del.driver_audit?.driver_audio_text || '',
    del.driver_audit?.driver_note_comment || '',
    ...itemParts,
  ].join(' ');

  // Dodaj wersję z rozbitymi wymiarami np. 8l120 -> "8l120 8 120", 8x120 -> "8x120 8 120"
  const normalized = normalizeSearchText(rawJoined);
  const expandedDims = normalized.replace(/\b(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)\b/g, '$& $1 $2');
  return expandedDims;
}

export function doesTextMatchTokenizedQuery(haystack: string, query: string): boolean {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return true;

  const rawWords = normQuery.split(' ').filter(Boolean);
  if (rawWords.length === 0) return true;

  // Każdy wpisany wyraz musi znaleźć się w tekście (bezpośrednio lub przez synonim/rdzeń)
  return rawWords.every(word => {
    const dimMatch = word.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
    if (dimMatch) {
      return haystack.includes(dimMatch[1]) && haystack.includes(dimMatch[2]);
    }
    const variants = expandTokenSynonyms(word);
    return variants.some(v => haystack.includes(v));
  });
}

export function doesWzMatchLocalQuery(del: ReconciledDelivery, query: string): boolean {
  if (!query.trim()) return true;
  const haystack = buildDeliverySearchHaystack(del);
  return doesTextMatchTokenizedQuery(haystack, query);
}

export function scoreTextMatchForLookup(
  query: string,
  candidateText: string
): { tokenOverlapRatio: number; matchedCount: number; totalTokens: number } {
  const qWords = normalizeSearchText(query).split(' ').filter(w => w.length > 1);
  if (qWords.length === 0) return { tokenOverlapRatio: 0, matchedCount: 0, totalTokens: 0 };

  const normCand = normalizeSearchText(candidateText).replace(
    /\b(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)\b/g,
    '$& $1 $2'
  );

  let matchedCount = 0;
  for (const w of qWords) {
    const dimMatch = w.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
    if (dimMatch) {
      if (normCand.includes(dimMatch[1]) && normCand.includes(dimMatch[2])) {
        matchedCount++;
      }
      continue;
    }
    const variants = expandTokenSynonyms(w);
    if (variants.some(v => normCand.includes(v))) {
      matchedCount++;
    }
  }

  return {
    tokenOverlapRatio: matchedCount / qWords.length,
    matchedCount,
    totalTokens: qWords.length,
  };
}
