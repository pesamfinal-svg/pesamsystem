import { extractSiteLabel } from './documentsDatabaseAnalytics';
import { cosineSimilarity } from './siteMatcher';
import type { ContextDocumentRecord } from './contextDocumentTypes';
import type { IncomingDocumentRecord } from './types';

export type SemanticSearchDocumentKind = 'FINANCIAL_DOC' | 'CONTEXT_DOC';

export interface SemanticSearchCandidateMeta {
  kind: SemanticSearchDocumentKind;
  documentId: string;
  docType: string;
  docNumber: string;
  issueDate: string;
  supplierName: string;
  supplierNip: string;
  siteName: string;
  totalGross: number | null;
  matchedSnippet: string;
}

export interface SemanticSearchCandidate extends SemanticSearchCandidateMeta {
  searchableText: string;
  embedding?: number[];
}

export interface SemanticSearchHit extends SemanticSearchCandidateMeta {
  lexicalScore: number;
  semanticScore: number | null;
  combinedScore: number;
  matchSource: 'LEXICAL' | 'SEMANTIC' | 'HYBRID';
}

function normalizePolishPlain(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePolishSearchTokens(text: string): string[] {
  const plain = normalizePolishPlain(text);
  if (!plain) return [];
  return plain.split(' ').filter((t) => t.length >= 2);
}

const POLISH_SUFFIX_RE =
  /(ami|ach|owi|ego|emu|ych|ymi|iem|ion|owe|owa|owy|ej|em|om|ow|ie|ia|iu|ii|y|i|a|e|o|u)$/;

export function polishRoughStem(token: string): string {
  if (token.length < 5) return token;
  const stripped = token.replace(POLISH_SUFFIX_RE, '');
  return stripped.length >= 4 ? stripped : token;
}

export function buildSearchableTextForFinancialDoc(rec: IncomingDocumentRecord): string {
  const rowTexts = (rec.tabelaPozycji ?? []).flatMap((row) => {
    const printed = Object.values(row.zWydruku ?? {})
      .filter((v) => v !== null && v !== undefined && v !== '')
      .map(String);
    const cat = row.klasyfikacja?.categoryId ? [row.klasyfikacja.categoryId] : [];
    return [...printed, ...cat];
  });
  const notes = (rec.notatkiKomunikatora ?? []).map((n) => n.text);

  return [
    rec.dokument?.typ,
    rec.dokument?.numer,
    rec.dostawca?.nazwa,
    rec.dostawca?.nip,
    extractSiteLabel(rec),
    ...rowTexts,
    ...notes,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 4000);
}

export function buildSearchableTextForContextDoc(rec: ContextDocumentRecord): string {
  const itemTexts = (rec.tabelaPozycjiUmownych ?? []).flatMap((it) => [
    it.opis,
    it.etapLubUwagi ?? '',
  ]);
  const terms = rec.warunkiFinansowe;

  return [
    rec.dokument?.typ,
    rec.dokument?.podtypKod,
    rec.dokument?.numer,
    rec.dostawca?.nazwa,
    rec.dostawca?.nip,
    rec.budowa?.przypisanaBudowa,
    rec.budowa?.surowyTekstZBudowy,
    terms?.modelRozliczenia,
    terms?.kaucjaGwarancyjna,
    terms?.formaPlatnosci,
    ...(terms?.wymaganeDokumentyPrzedFaktura ?? []),
    ...itemTexts,
    ...(rec.zobowiazaniaIAlertyDlaRozliczenia ?? []),
    rec.streszczeniePl,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 4000);
}

function computeLexicalScore(query: string, searchableText: string): number {
  const normQuery = normalizePolishPlain(query);
  const normTarget = normalizePolishPlain(searchableText);
  if (!normQuery || !normTarget) return 0;

  if (normTarget.includes(normQuery)) {
    return 1;
  }

  const queryTokens = normalizePolishSearchTokens(normQuery);
  if (queryTokens.length === 0) return 0;
  const targetTokens = normalizePolishSearchTokens(normTarget);
  const targetTokenSet = new Set(targetTokens);
  const targetStems = new Set(targetTokens.map(polishRoughStem));

  let scoreSum = 0;
  for (const qt of queryTokens) {
    const qStem = polishRoughStem(qt);
    if (targetTokenSet.has(qt)) {
      scoreSum += 1;
    } else if (targetStems.has(qStem)) {
      scoreSum += 0.85;
    } else if (qt.length >= 4 && targetTokens.some((tt) => tt.startsWith(qStem))) {
      scoreSum += 0.7;
    }
  }

  return Math.min(1, Math.round((scoreSum / queryTokens.length) * 1000) / 1000);
}

export function rankSearchCandidates(
  query: string,
  candidates: SemanticSearchCandidate[],
  queryEmbedding?: number[],
  opts?: { limit?: number }
): SemanticSearchHit[] {
  const limit = opts?.limit ?? 25;
  const hasQueryVec = Array.isArray(queryEmbedding) && queryEmbedding.length > 0;
  const hits: SemanticSearchHit[] = [];

  for (const cand of candidates) {
    const lexicalScore = computeLexicalScore(query, cand.searchableText);
    const semanticScore =
      hasQueryVec && Array.isArray(cand.embedding) && cand.embedding.length > 0
        ? Math.max(0, Math.min(1, Math.round(cosineSimilarity(queryEmbedding, cand.embedding) * 1000) / 1000))
        : null;

    const hasLex = lexicalScore >= 0.25;
    const hasSem = semanticScore !== null && semanticScore >= 0.52;
    if (!hasLex && !hasSem) continue;

    let matchSource: SemanticSearchHit['matchSource'] = 'LEXICAL';
    let combinedScore = lexicalScore;
    if (hasLex && hasSem && semanticScore !== null) {
      matchSource = 'HYBRID';
      combinedScore = Math.round((lexicalScore * 0.55 + semanticScore * 0.45) * 1000) / 1000;
    } else if (hasSem && semanticScore !== null) {
      matchSource = 'SEMANTIC';
      combinedScore = Math.round(semanticScore * 0.9 * 1000) / 1000;
    }

    hits.push({
      kind: cand.kind,
      documentId: cand.documentId,
      docType: cand.docType,
      docNumber: cand.docNumber,
      issueDate: cand.issueDate,
      supplierName: cand.supplierName,
      supplierNip: cand.supplierNip,
      siteName: cand.siteName,
      totalGross: cand.totalGross,
      matchedSnippet: cand.matchedSnippet,
      lexicalScore,
      semanticScore,
      combinedScore,
      matchSource,
    });
  }

  return hits
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, limit);
}
