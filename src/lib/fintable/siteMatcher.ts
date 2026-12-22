import type {
  BoundingBox,
  ConstructionSite,
  CustomMetadataRule,
  SiteCandidateSuggestion,
  SiteMatchResult,
} from './types';

export const AUTO_MATCH_EMBEDDING_THRESHOLD = 0.9;
export const CONFIRM_EMBEDDING_THRESHOLD = 0.55;
export const AMBIGUOUS_SCORE_DELTA = 0.05;

export function normalizeSiteText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Returns all sites whose canonical name (preferred) or alias matches the extracted phrase deterministically.
 */
export function findExactSiteMatches(
  rawText: string,
  sites: ConstructionSite[]
): Array<{ site: ConstructionSite; matchedVia: 'EXACT_NAME' | 'ALIAS' }> {
  const normQuery = normalizeSiteText(rawText);
  if (!normQuery) return [];

  const nameMatches = sites
    .filter((site) => normalizeSiteText(site.name) === normQuery)
    .map((site) => ({ site, matchedVia: 'EXACT_NAME' as const }));
  if (nameMatches.length > 0) return nameMatches;

  return sites
    .filter((site) => (site.aliases ?? []).some((alias) => normalizeSiteText(alias) === normQuery))
    .map((site) => ({ site, matchedVia: 'ALIAS' as const }));
}

/**
 * Checks whether an extracted phrase deterministically matches a single unambiguous site's canonical name or alias.
 */
export function findExactSiteMatch(
  rawText: string,
  sites: ConstructionSite[]
): { site: ConstructionSite; matchedVia: 'EXACT_NAME' | 'ALIAS' } | null {
  const matches = findExactSiteMatches(rawText, sites);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Computes whole-word token containment bonus for partial clues (e.g. "KIELCE" vs "Kielce przychodnia")
 * so single-word city/street clues never fall below confirmation threshold even when combined with
 * another descriptor word in the canonical site name.
 */
export function computeTokenContainmentFloor(rawText: string, site: ConstructionSite): number {
  const normQuery = normalizeSiteText(rawText);
  if (!normQuery || normQuery.length < 2) return 0;
  const queryTokens = normQuery.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return 0;

  const targetPool = [site.name, ...(site.aliases ?? []), site.addressHint ?? '']
    .map((s) => normalizeSiteText(s))
    .filter(Boolean);

  let bestFloor = 0;
  for (const target of targetPool) {
    const targetTokens = new Set(target.split(' ').filter((t) => t.length >= 2));
    const hits = queryTokens.filter((qt) => targetTokens.has(qt)).length;
    if (hits > 0) {
      const queryCoverage = hits / queryTokens.length;
      const targetCoverage = hits / Math.max(1, targetTokens.size);
      // Partial token match (e.g. "kielce" in "kielce przychodnia") yields ~0.68..0.82
      const floor = Math.min(0.84, 0.56 + queryCoverage * 0.14 + targetCoverage * 0.14);
      if (floor > bestFloor) bestFloor = floor;
    }
  }
  return bestFloor;
}

export interface ClassifySiteMatchInput {
  rawText: string;
  sourceLabel: string;
  bbox?: BoundingBox;
  ruleKey?: string;
  suggestedRule?: CustomMetadataRule;
  sites: ConstructionSite[];
  embeddingScoresBySiteId: Record<string, number>;
  aiLooksLikeSiteClue?: boolean;
  aiReason?: string;
}

export function classifySiteMatchFromScores(
  input: ClassifySiteMatchInput
): SiteMatchResult {
  const rawText = input.rawText.trim();
  const exactMatches = findExactSiteMatches(rawText, input.sites);
  if (exactMatches.length === 1) {
    const exact = exactMatches[0];
    return {
      rawText,
      sourceLabel: input.sourceLabel,
      ...(input.bbox ? { bbox: input.bbox } : {}),
      ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
      ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
      matchedSiteId: exact.site.id,
      matchedSiteName: exact.site.name,
      matchedVia: exact.matchedVia,
      similarityScore: 1,
      status: 'AUTO_MATCHED',
      ...(input.aiReason ? { aiReason: input.aiReason } : {}),
      candidateSites: [
        { siteId: exact.site.id, siteName: exact.site.name, score: 1 },
      ],
    };
  }
  if (exactMatches.length > 1) {
    return {
      rawText,
      sourceLabel: input.sourceLabel,
      ...(input.bbox ? { bbox: input.bbox } : {}),
      ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
      ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
      matchedVia: 'SEMANTIC_AMBIGUOUS',
      similarityScore: 1,
      status: 'NEEDS_CONFIRMATION',
      ...(input.aiReason ? { aiReason: input.aiReason } : {}),
      candidateSites: exactMatches.map((m) => ({
        siteId: m.site.id,
        siteName: m.site.name,
        score: 1,
      })),
    };
  }

  const ranked: SiteCandidateSuggestion[] = input.sites
    .map((site) => {
      const emb = input.embeddingScoresBySiteId[site.id] ?? 0;
      const tokenFloor = computeTokenContainmentFloor(rawText, site);
      const score = Math.max(0, Math.min(1, Math.max(emb, tokenFloor)));
      return {
        siteId: site.id,
        siteName: site.name,
        score: Math.round(score * 1000) / 1000,
      };
    })
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const second = ranked[1];
  const isAmbiguousTop = Boolean(
    top &&
      second &&
      top.score >= CONFIRM_EMBEDDING_THRESHOLD &&
      second.score >= CONFIRM_EMBEDDING_THRESHOLD &&
      top.score - second.score <= AMBIGUOUS_SCORE_DELTA
  );
  if (isAmbiguousTop) {
    return {
      rawText,
      sourceLabel: input.sourceLabel,
      ...(input.bbox ? { bbox: input.bbox } : {}),
      ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
      ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
      matchedVia: 'SEMANTIC_AMBIGUOUS',
      similarityScore: top.score,
      status: 'NEEDS_CONFIRMATION',
      ...(input.aiReason ? { aiReason: input.aiReason } : {}),
      candidateSites: ranked.slice(0, 3),
    };
  }

  if (top && top.score >= AUTO_MATCH_EMBEDDING_THRESHOLD) {
    return {
      rawText,
      sourceLabel: input.sourceLabel,
      ...(input.bbox ? { bbox: input.bbox } : {}),
      ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
      ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
      matchedSiteId: top.siteId,
      matchedSiteName: top.siteName,
      matchedVia: 'EMBEDDING',
      similarityScore: top.score,
      status: 'AUTO_MATCHED',
      ...(input.aiReason ? { aiReason: input.aiReason } : {}),
      candidateSites: ranked.slice(0, 3),
    };
  }

  if (top && top.score >= CONFIRM_EMBEDDING_THRESHOLD) {
    return {
      rawText,
      sourceLabel: input.sourceLabel,
      ...(input.bbox ? { bbox: input.bbox } : {}),
      ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
      ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
      matchedSiteId: top.siteId,
      matchedSiteName: top.siteName,
      matchedVia: 'SEMANTIC_AMBIGUOUS',
      similarityScore: top.score,
      status: 'NEEDS_CONFIRMATION',
      ...(input.aiReason ? { aiReason: input.aiReason } : {}),
      candidateSites: ranked.slice(0, 3),
    };
  }

  return {
    rawText,
    sourceLabel: input.sourceLabel,
    ...(input.bbox ? { bbox: input.bbox } : {}),
    ...(input.ruleKey ? { ruleKey: input.ruleKey } : {}),
    ...(input.suggestedRule ? { suggestedRule: input.suggestedRule } : {}),
    ...(top ? { similarityScore: top.score } : {}),
    matchedVia: 'UNMATCHED',
    status: input.aiLooksLikeSiteClue ? 'NEEDS_CONFIRMATION' : 'REJECTED',
    ...(input.aiReason ? { aiReason: input.aiReason } : {}),
    candidateSites: ranked.slice(0, 3),
  };
}

export function isSiteRuleKey(fieldKey: string, label?: string): boolean {
  const combined = `${fieldKey} ${label ?? ''}`.toLowerCase();
  return /(site|budow|komentarz|uwagi|dostaw|przeznacz|projekt|obiekt|comment|destination)/.test(
    combined
  );
}
