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

export interface SiteAliasRule {
  id: string;
  raw_hint: string;
  canonical_hint: string;
  target_site_id: string;
  target_site_name: string;
  created_at?: string;
  usage_count?: number;
}

export type SiteMatchMethod =
  | 'EXACT'
  | 'STEM_OR_PREFIX'
  | 'FUZZY_TYPO'
  | 'ALIAS'
  | 'DRIVER_APP_SELECTED'
  | 'AMBIGUOUS'
  | 'UNMATCHED';

export interface SiteMatchResult {
  status: SiteMatchStatus;
  matchedSiteId: string | null;
  matchedSiteName: string;
  rawSiteHint: string | null;
  candidates: SiteCandidate[];
  matchedByAlias?: boolean;
  confidence?: number;
  match_method?: SiteMatchMethod;
}

export const SITE_STOP_WORDS = new Set([
  'NA', 'DO', 'UL', 'NR', 'PRZY', 'OD', 'ZE', 'WE', 'POD', 'ZA', 'PO',
  'BUDOWA', 'BUDOWY', 'BUDOWIE', 'PLAC', 'ULICA', 'DOSTAWA', 'DOSTAWY', 'OBIEKT',
  'HALA', 'HALI', 'MAG', 'DZIALKA', 'KIEROWNIK', 'KSEF', 'FV', 'WZ', 'MIEJSCE',
]);

const POLISH_SITE_SUFFIXES = [
  'ACH', 'AMI', 'OWI', 'EMU', 'EGO', 'YCH', 'IMI', 'OM',
  'A', 'E', 'I', 'U', 'Y',
];

export function stemPolishSiteToken(token: string): string {
  const clean = canonicalizeSiteText(token);
  if (clean.length < 5) return clean;
  for (const suffix of POLISH_SITE_SUFFIXES) {
    if (clean.endsWith(suffix) && clean.length - suffix.length >= 4) {
      return clean.slice(0, -suffix.length);
    }
  }
  return clean;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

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
  sites: SiteRecord[],
  siteAliases?: SiteAliasRule[]
): SiteMatchResult {
  const trimmedHint = (rawHint || '').trim();
  if (!trimmedHint) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: 'Nie przypisano',
      rawSiteHint: null,
      candidates: [],
      confidence: 0,
      match_method: 'UNMATCHED',
    };
  }

  const hintCan = canonicalizeSiteText(trimmedHint);

  // 1. Sprawdź zapamiętane aliasy (np. "STOMIL SOŁTYS" -> konkretna budowa)
  if (siteAliases && siteAliases.length > 0 && sites && sites.length > 0) {
    const matchedAlias = siteAliases.find(
      alias => canonicalizeSiteText(alias.canonical_hint || alias.raw_hint) === hintCan
    );
    if (matchedAlias) {
      const targetSite = sites.find(s => s.id === matchedAlias.target_site_id);
      if (targetSite) {
        const siteName = (targetSite.name || targetSite.location || targetSite.id || '').trim();
        const cand: SiteCandidate = {
          id: targetSite.id,
          name: siteName,
          ...(targetSite.location ? { location: targetSite.location } : {}),
        };
        return {
          status: 'MATCHED',
          matchedSiteId: targetSite.id,
          matchedSiteName: siteName,
          rawSiteHint: trimmedHint,
          candidates: [cand],
          matchedByAlias: true,
          confidence: 88,
          match_method: 'ALIAS',
        };
      }
    }
  }

  const hintTokens = tokenizeSiteText(trimmedHint);

  if (hintTokens.length === 0 || !sites || sites.length === 0) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: trimmedHint,
      rawSiteHint: trimmedHint,
      candidates: [],
      confidence: 0,
      match_method: 'UNMATCHED',
    };
  }

  const scored: Array<{
    candidate: SiteCandidate;
    score: number;
    hadStemOrPrefix: boolean;
    hadFuzzyTypo: boolean;
    matchedTokensCount?: number;
  }> = [];

  for (const site of sites) {
    const siteName = (site.name || site.location || site.id || '').trim();
    const siteNameCan = canonicalizeSiteText(site.name || '');
    const siteLocCan = canonicalizeSiteText(site.location || '');
    const nameTokens = tokenizeSiteText(site.name || '');
    const locTokens = tokenizeSiteText(site.location || '');

    let score = 0;
    let matchedHintTokens = 0;
    let hadStemOrPrefix = false;
    let hadFuzzyTypo = false;

    for (const ht of hintTokens) {
      if (ht.length < 4) {
        // Krótkie kody (np. "TC", "H1", "PV") muszą dopasowywać się wyłącznie dokładnie
        if (nameTokens.includes(ht)) {
          score += 10;
          matchedHintTokens++;
        } else if (locTokens.includes(ht)) {
          score += 6;
          matchedHintTokens++;
        }
        continue;
      }

      const htStem = stemPolishSiteToken(ht);
      const maxTypos = ht.length >= 7 ? 2 : 1;

      if (nameTokens.includes(ht)) {
        score += 10;
        matchedHintTokens++;
      } else if (
        nameTokens.some(
          nt =>
            nt.length >= 4 &&
            (stemPolishSiteToken(nt) === htStem || nt.startsWith(ht) || ht.startsWith(nt))
        )
      ) {
        score += 8;
        matchedHintTokens++;
        hadStemOrPrefix = true;
      } else if (
        nameTokens.some(nt => nt.length >= 4 && levenshteinDistance(ht, nt) <= maxTypos)
      ) {
        score += 6;
        matchedHintTokens++;
        hadFuzzyTypo = true;
      } else if (locTokens.includes(ht)) {
        score += 6;
        matchedHintTokens++;
      } else if (
        locTokens.some(
          lt =>
            lt.length >= 4 &&
            (stemPolishSiteToken(lt) === htStem || lt.startsWith(ht) || ht.startsWith(lt))
        )
      ) {
        score += 5;
        matchedHintTokens++;
        hadStemOrPrefix = true;
      } else if (
        locTokens.some(lt => lt.length >= 4 && levenshteinDistance(ht, lt) <= maxTypos)
      ) {
        score += 3;
        matchedHintTokens++;
        hadFuzzyTypo = true;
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
      hadStemOrPrefix,
      hadFuzzyTypo,
      matchedTokensCount: matchedHintTokens,
    });
  }

  if (scored.length === 0) {
    return {
      status: 'UNMATCHED',
      matchedSiteId: null,
      matchedSiteName: trimmedHint,
      rawSiteHint: trimmedHint,
      candidates: [],
      confidence: 0,
      match_method: 'UNMATCHED',
    };
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.candidate.name.localeCompare(b.candidate.name, 'pl');
  });

  const topScore = scored[0].score;
  const tiedTop = scored.filter(s => s.score === topScore);

  // A12: Jeśli dopisek zawiera separator dwóch budów (np. "Ryglice/Tuchów", "Ryglice + Tuchów")
  // i co najmniej 2 różne budowy pasują do różnych części dopisku, nie zgaduj pierwszej — oznacz jako AMBIGUOUS.
  const hasMultiSiteSeparator = /[\/+,]|\s+(?:i|oraz)\s+/i.test(trimmedHint);
  if (hasMultiSiteSeparator && scored.length >= 2) {
    const strongCandidates = scored.filter(
      s => s.score >= 14 && (s.matchedTokensCount || 0) < hintTokens.length
    );
    if (strongCandidates.length >= 2) {
      return {
        status: 'AMBIGUOUS',
        matchedSiteId: null,
        matchedSiteName: trimmedHint,
        rawSiteHint: trimmedHint,
        candidates: strongCandidates.map(s => s.candidate),
        confidence: 45,
        match_method: 'AMBIGUOUS',
      };
    }
  }

  if (tiedTop.length === 1) {
    const top = tiedTop[0];
    const best = top.candidate;
    let confidence = 100;
    let matchMethod: SiteMatchMethod = 'EXACT';
    if (top.hadFuzzyTypo) {
      confidence = 68;
      matchMethod = 'FUZZY_TYPO';
    } else if (top.hadStemOrPrefix) {
      confidence = 88;
      matchMethod = 'STEM_OR_PREFIX';
    }
    return {
      status: 'MATCHED',
      matchedSiteId: best.id,
      matchedSiteName: best.name,
      rawSiteHint: trimmedHint,
      candidates: [best],
      confidence,
      match_method: matchMethod,
    };
  }

  return {
    status: 'AMBIGUOUS',
    matchedSiteId: null,
    matchedSiteName: trimmedHint,
    rawSiteHint: trimmedHint,
    candidates: scored.map(s => s.candidate),
    confidence: 45,
    match_method: 'AMBIGUOUS',
  };
}
