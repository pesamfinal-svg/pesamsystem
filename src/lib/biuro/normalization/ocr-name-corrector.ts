// src/lib/biuro/normalization/ocr-name-corrector.ts
//
// Deterministyczny korektor nazw pozycji po odczycie OCR (0 ms, bez dodatkowego LLM).
// Zachowuje pierwotny tekst w `ocr_raw_name` zawsze wtedy, gdy wprowadzi korektę,
// aby nie utracić oryginalnego śladu dokumentu.

import { adminDb } from '@/lib/firebase/admin';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';

const OCR_WORD_CORRECTIONS: Array<[RegExp, string]> = [
  // Najczęstsze zniekształcenia polskich słów budowlanych bez polskich znaków / z błędami OCR
  [/\bWKRET([YA]?)\b/gi, 'WKRĘT$1'],
  [/\bWKR[EĘ]T([YA]?)\s+D0\b/gi, 'WKRĘT$1 DO'],
  [/\bPLYTA\b/gi, 'PŁYTA'],
  [/\bPLYT([AY])\b/gi, 'PŁYT$1'],
  [/\bKOLKI\b/gi, 'KOŁKI'],
  [/\bKOLEK\b/gi, 'KOŁEK'],
  [/\bSROB([AY])\b/gi, 'ŚRUB$1'],
  [/\bSRUB([AY])\b/gi, 'ŚRUB$1'],
  [/\bWKLADK([AI])\b/gi, 'WKŁADK$1'],
  [/\bTASMA\b/gi, 'TAŚMA'],
  [/\bGLADZ\b/gi, 'GŁADŹ'],
  [/\bNAR0Z([A-Z]*)\b/gi, 'NAROŻ$1'],
  [/\bPRZEW0D\b/gi, 'PRZEWÓD'],
  [/\bLACZNIK\b/gi, 'ŁĄCZNIK'],
  [/\bZASLEPK([AI])\b/gi, 'ZAŚLEPK$1'],
  [/\bUSZCZELK([AI])\b/gi, 'USZCZELK$1'],
  // E9: Typowe pomyłki OCR rn -> m (bez psucia poprawnych słów jak CZARNY, ZIARNO)
  [/\bTA[SŚ]RNA\b/gi, 'TAŚMA'],
  [/\bKLARNKA\b/gi, 'KLAMKA'],
  [/\bALURNINIUM\b/gi, 'ALUMINIUM'],
  [/\bCERNENT([A-Z]*)\b/gi, 'CEMENT$1'],
  [/\bSYSTERN([A-Z]*)\b/gi, 'SYSTEM$1'],
  [/\bELERNENT([A-Z]*)\b/gi, 'ELEMENT$1'],
  [/\bFRARNUG([AI])\b/gi, 'FRAMUG$1'],
  [/\bRNONT([A-Z]*)\b/gi, 'MONT$1'],
  [/\bRNETR([A-Z]*)\b/gi, 'METR$1'],
  [/\bRNALOW([A-Z]*)\b/gi, 'MALOW$1'],
];

/**
 * Naprawia oczywiste zamiany cyfr w środku słów literowych (np. `D0` -> `DO`, `M0NT` -> `MONT`),
 * nie ruszając tokenów wymiarowych i kodów z przewagą cyfr (np. `12,5MM`, `30/30`, `72W`, `C-50`).
 */
function fixDigitConfusionInWords(text: string): string {
  return text
    .split(/(\s+)/)
    .map(token => {
      if (!token.trim()) return token;
      // Nie ruszaj tokenów zawierających separatory wymiarów / kodów ani samych liczb
      if (/[\/\-.,*]/.test(token) || /^\d+[a-zA-Z]*$/.test(token)) {
        return token;
      }
      // Tylko długie słowa z wyraźną przewagą liter (min. 4 znaki, co najmniej 3 litery)
      const letters = (token.match(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g) || []).length;
      if (token.length >= 4 && letters >= 3 && letters >= token.length - 1) {
        return token.replace(/0/g, 'O');
      }
      return token;
    })
    .join('');
}

function normalizeForSimilarity(s: string): string {
  return s
    .toUpperCase()
    .replace(/[Ą]/g, 'A')
    .replace(/[Ć]/g, 'C')
    .replace(/[Ę]/g, 'E')
    .replace(/[Ł]/g, 'L')
    .replace(/[Ń]/g, 'N')
    .replace(/[Ó]/g, 'O')
    .replace(/[Ś]/g, 'S')
    .replace(/[ŹŻ]/g, 'Z')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function similarityScore(a: string, b: string): number {
  const na = normalizeForSimilarity(a);
  const nb = normalizeForSimilarity(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  return 1 - levenshtein(na, nb) / maxLen;
}

/**
 * Porównuje liczby w dwóch nazwach (wymiary, przekroje, długości).
 * Chroni przed nadpisaniem np. "PŁYTA GK 12,5MM" nazwą "PŁYTA GK 9,5MM".
 */
function hasSameNumericTokens(a: string, b: string): boolean {
  const numsA = (a.match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.')).join('|');
  const numsB = (b.match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.')).join('|');
  return numsA === numsB;
}

export function applyDeterministicNameCorrection(
  rawName: string,
  knownVendorNames: string[] = []
): { corrected: string; changed: boolean } {
  const original = rawName.trim();
  if (!original) return { corrected: original, changed: false };

  let next = original.replace(/\s+/g, ' ').trim();
  next = fixDigitConfusionInWords(next);

  for (const [pattern, replacement] of OCR_WORD_CORRECTIONS) {
    next = next.replace(pattern, replacement);
  }

  // 1. Korekta per-token (pojedyncze słowa z literówką OCR wobec słownika tego dostawcy)
  if (knownVendorNames.length > 0) {
    const knownWordMap = new Map<string, string>();
    for (const cand of knownVendorNames) {
      for (const w of cand.split(/\s+/)) {
        const cleanW = normalizeForSimilarity(w);
        if (cleanW.length >= 5 && !/\d/.test(cleanW) && !knownWordMap.has(cleanW)) {
          knownWordMap.set(cleanW, w);
        }
      }
    }

    if (knownWordMap.size > 0) {
      const knownKeys = Array.from(knownWordMap.keys());
      next = next
        .split(/(\s+)/)
        .map(tok => {
          const cleanTok = normalizeForSimilarity(tok);
          if (cleanTok.length < 5 || /\d/.test(cleanTok) || knownWordMap.has(cleanTok)) {
            return tok;
          }
          let bestWord: string | null = null;
          let bestDist = 2;
          // E9: Jeśli zamiana rn -> m daje dokładnie znane słowo ze słownika dostawcy, preferuj ją
          const rnToM = cleanTok.replace(/RN/g, 'M');
          if (rnToM !== cleanTok && knownWordMap.has(rnToM)) {
            return knownWordMap.get(rnToM)!;
          }
          for (const kw of knownKeys) {
            if (Math.abs(kw.length - cleanTok.length) > 1) continue;
            const d = levenshtein(cleanTok, kw);
            if (d === 1 && d < bestDist) {
              bestDist = d;
              bestWord = knownWordMap.get(kw)!;
            }
          }
          return bestWord || tok;
        })
        .join('');
    }
  }

  // 2. Dopasowanie całonazwowe do znanych nazw z katalogu tego dostawcy
  //    (tylko przy bardzo wysokim podobieństwie >= 0.86 i identycznych liczbach wymiarowych!)
  if (knownVendorNames.length > 0) {
    let bestName: string | null = null;
    let bestScore = 0;

    for (const candidate of knownVendorNames) {
      if (!candidate || !hasSameNumericTokens(next, candidate)) continue;
      const score = similarityScore(next, candidate);
      if (score >= 0.86 && score > bestScore) {
        bestScore = score;
        bestName = candidate;
      }
    }

    if (bestName) {
      next = bestName;
    }
  }

  return {
    corrected: next,
    changed: next !== original,
  };
}

export async function loadKnownVendorItemNames(vendorNip: string | null | undefined): Promise<string[]> {
  const sanitizedNip = (vendorNip || '').replace(/\D/g, '');
  if (!sanitizedNip) return [];
  try {
    const snap = await adminDb
      .collection(`vendor_catalogs/${sanitizedNip}/items`)
      .limit(200)
      .get();
    return snap.docs
      .map(d => (d.data() as { vendor_raw_name?: string })?.vendor_raw_name || '')
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function correctOcrItemNames(
  payload: CanonicalIngestPayload
): Promise<CanonicalIngestPayload> {
  if (!payload.items || payload.items.length === 0) return payload;

  const knownNames = await loadKnownVendorItemNames(payload.document?.seller?.nip);
  const correctedItems = payload.items.map(item => {
    const { corrected, changed } = applyDeterministicNameCorrection(item.raw_name, knownNames);
    if (!changed) return item;
    return {
      ...item,
      ocr_raw_name: item.ocr_raw_name || item.raw_name,
      raw_name: corrected,
    };
  });

  return {
    ...payload,
    items: correctedItems,
  };
}
