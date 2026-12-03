// src/lib/biuro/site-matcher.ts
//
// Wspólny, deterministyczny moduł dopasowania nazwy/kodu budowy z dokumentu (WZ / FV / meldunek)
// do oficjalnej listy budów w Firestore (`sites`).
// Obsługuje kody dwuznakowe (np. "TC", "H1", "PV", "SK") oraz wykrywa niejednoznaczność (AMBIGUOUS)
// i brak dopasowania (UNMATCHED) do obsługi w trybie HITL.

export interface SiteRecord {
  id: string;
  name?: string;
  location?: string;
  status?: string;
}

export interface SiteCandidate {
  id: string;
  name: string;
  location?: string;
}

export type SiteMatchStatus = 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';

export interface SiteMatchResult {
  status: SiteMatchStatus;
  matchedSiteId: string | null;
  matchedSiteName: string;
  rawSiteHint: string | null;
  candidates: SiteCandidate[];
}

export const SITE_STOP_WORDS = new Set([
  'NA', 'DO', 'UL', 'NR', 'PRZY', 'OD', 'ZE', 'WE', 'POD', 'ZA', 'PO',
  'BUDOWA', 'PLAC', 'ULICA', 'DOSTAWA', 'OBIEKT',
]);

export function canonicalizeSiteText(text: string): string {
  return (text || '')
    .toUpperCase()
    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => {
      const m: Record<string, string> = {
        'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
        'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
      };
      return m[ch] || ch;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSiteText(text: string): string[] {
  return canonicalizeSiteText(text)
    .split(/[\s,./\-()]+/)
    .filter(t => t.length >= 2 && !SITE_STOP_WORDS.has(t));
}

export function matchSiteFromHint(
  rawHint: string | null | undefined,
  sites: SiteRecord[]
): SiteMatchResult {
  const trimmedHint = (rawHint || '').trim();
  if (!trimmedHint) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: 'Nie przypisano',
      rawSiteHint: null,
      candidates: [],
    };
  }

  const hintCan = canonicalizeSiteText(trimmedHint);
  const hintTokens = tokenizeSiteText(trimmedHint);

  if (hintTokens.length === 0 || !sites || sites.length === 0) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: trimmedHint,
      rawSiteHint: trimmedHint,
      candidates: [],
    };
  }

  const scored: Array<{ candidate: SiteCandidate; score: number }> = [];

  for (const site of sites) {
    const siteName = (site.name || site.location || site.id || '').trim();
    const siteNameCan = canonicalizeSiteText(site.name || '');
    const siteLocCan = canonicalizeSiteText(site.location || '');
    const nameTokens = tokenizeSiteText(site.name || '');
    const locTokens = tokenizeSiteText(site.location || '');

    let score = 0;
    let matchedHintTokens = 0;

    for (const ht of hintTokens) {
      if (nameTokens.includes(ht)) {
        score += 10;
        matchedHintTokens++;
      } else if (ht.length >= 3 && nameTokens.some(nt => nt.includes(ht) || ht.includes(nt))) {
        score += 5;
        matchedHintTokens++;
      } else if (locTokens.includes(ht)) {
        score += 6;
        matchedHintTokens++;
      } else if (ht.length >= 3 && locTokens.some(lt => lt.includes(ht) || ht.includes(lt))) {
        score += 3;
        matchedHintTokens++;
      }
    }

    if (matchedHintTokens === 0) continue;

    // Bonus za większy udział dopasowanych tokenów z rawHint
    score += Math.round((matchedHintTokens / hintTokens.length) * 15);

    // Bonus za pełną podfrazę w nazwie (np. "TC DEBICA H400" w "TC DEBICA H400 SCIANA")
    if (hintCan.length >= 2 && siteNameCan.includes(hintCan)) {
      score += 25;
    } else if (hintCan.length >= 3 && siteLocCan.includes(hintCan)) {
      score += 12;
    }

    // Bonus za dokładne dopasowanie całej nazwy
    if (siteNameCan === hintCan) {
      score += 40;
    }

    scored.push({
      candidate: {
        id: site.id,
        name: siteName,
        ...(site.location ? { location: site.location } : {}),
      },
      score,
    });
  }

  if (scored.length === 0) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: trimmedHint,
      rawSiteHint: trimmedHint,
      candidates: [],
    };
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.candidate.name.localeCompare(b.candidate.name, 'pl');
  });

  const topScore = scored[0].score;
  const tiedTop = scored.filter(s => s.score === topScore);

  if (tiedTop.length === 1) {
    const best = tiedTop[0].candidate;
    return {
      status: 'MATCHED',
      matchedSiteId: best.id,
      matchedSiteName: best.name,
      rawSiteHint: trimmedHint,
      candidates: [best],
    };
  }

  return {
    status: 'AMBIGUOUS',
    matchedSiteId: null,
    matchedSiteName: trimmedHint,
    rawSiteHint: trimmedHint,
    candidates: scored.map(s => s.candidate),
  };
}
