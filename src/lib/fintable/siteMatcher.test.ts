import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySiteMatchFromScores,
  computeTokenContainmentFloor,
  cosineSimilarity,
  findExactSiteMatch,
  isSiteRuleKey,
  normalizeSiteText,
} from './siteMatcher';
import {
  findMatchingContractorTemplate,
  synthesizeContractorTemplate,
} from './templateSynthesizer';
import type { ConstructionSite, ContractorTemplate, ExtractedFinancialDocument } from './types';

const sampleSites: ConstructionSite[] = [
  {
    id: 'site_kielce',
    name: 'Kielce przychodnia',
    aliases: ['Przychodnia K-ce'],
    addressHint: 'ul. Krakowska, Kielce',
  },
  {
    id: 'site_debica',
    name: 'Dębica szkoła',
    aliases: ['SZKOLA DEBICA'],
  },
];

test('normalizeSiteText normalizes Polish diacritics, punctuation and casing', () => {
  assert.equal(normalizeSiteText('  DĘBICA — Szkoła! '), 'debica szkola');
  assert.equal(normalizeSiteText('MAGAZYN SOŁTYS'), 'magazyn soltys');
});

test('cosineSimilarity handles identical, orthogonal, and zero vectors', () => {
  assert.equal(Math.round(cosineSimilarity([1, 2, 3], [1, 2, 3]) * 1000) / 1000, 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
});

test('findExactSiteMatch detects canonical names and learned aliases case/diacritic-insensitively', () => {
  const byName = findExactSiteMatch('KIELCE PRZYCHODNIA', sampleSites);
  assert.equal(byName?.site.id, 'site_kielce');
  assert.equal(byName?.matchedVia, 'EXACT_NAME');

  const byAlias = findExactSiteMatch('szkoła dębica', sampleSites);
  assert.equal(byAlias?.site.id, 'site_debica');
  assert.equal(byAlias?.matchedVia, 'ALIAS');
});

test('classifySiteMatchFromScores asks user confirmation when partial clue KIELCE matches Kielce przychodnia', () => {
  const floor = computeTokenContainmentFloor('KIELCE', sampleSites[0]);
  assert.ok(floor >= 0.65 && floor < 0.9);

  const res = classifySiteMatchFromScores({
    rawText: 'KIELCE',
    sourceLabel: 'Komentarz',
    sites: sampleSites,
    embeddingScoresBySiteId: {
      site_kielce: 0.66,
      site_debica: 0.25,
    },
    aiLooksLikeSiteClue: true,
  });

  assert.equal(res.status, 'NEEDS_CONFIRMATION');
  assert.equal(res.matchedSiteId, 'site_kielce');
  assert.equal(res.matchedSiteName, 'Kielce przychodnia');
  assert.equal(res.matchedVia, 'SEMANTIC_AMBIGUOUS');
});

test('classifySiteMatchFromScores auto-matches high embedding similarity and learned aliases', () => {
  const highEmb = classifySiteMatchFromScores({
    rawText: 'Przychodnia w Kielcach',
    sourceLabel: 'Komentarz',
    sites: sampleSites,
    embeddingScoresBySiteId: {
      site_kielce: 0.92,
      site_debica: 0.2,
    },
  });
  assert.equal(highEmb.status, 'AUTO_MATCHED');
  assert.equal(highEmb.matchedVia, 'EMBEDDING');
  assert.equal(highEmb.matchedSiteId, 'site_kielce');

  const withAlias: ConstructionSite[] = [
    { ...sampleSites[0], aliases: [...sampleSites[0].aliases, 'KIELCE'] },
    sampleSites[1],
  ];
  const learnedAlias = classifySiteMatchFromScores({
    rawText: 'KIELCE',
    sourceLabel: 'Komentarz',
    sites: withAlias,
    embeddingScoresBySiteId: {},
  });
  assert.equal(learnedAlias.status, 'AUTO_MATCHED');
  assert.equal(learnedAlias.matchedVia, 'ALIAS');
  assert.equal(learnedAlias.matchedSiteId, 'site_kielce');
});

test('isSiteRuleKey identifies comment/site rules and ignores signature/date fields', () => {
  assert.equal(isSiteRuleKey('constructionSiteComment', 'Komentarz / Budowa'), true);
  assert.equal(isSiteRuleKey('komentarz'), true);
  assert.equal(isSiteRuleKey('hasRecipientSignature', 'Czy podpisano'), false);
});

test('synthesizeContractorTemplate preserves first-scan proposedCustomMetadataRules for flash-lite', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1601/2026/D',
    issueDate: '12.11.2026',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Sp.J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp', 'Nazwa towaru', 'Ilość', 'jm.', 'Cena netto', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Kłódka',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 30.05,
        netValue: 30.05,
      },
    ],
    summary: { totalNet: 30.05, totalVat: 6.91, totalGross: 36.96, vatBuckets: [] },
    proposedCustomMetadataRules: [
      {
        fieldKey: 'constructionSiteComment',
        label: 'Komentarz / Budowa',
        dataType: 'string',
        verbalInstruction: 'Odczytaj wartość z pola "Komentarz :" nad tabelą pozycji.',
        regionHint: [290, 20, 325, 420],
      },
    ],
  };

  const tpl = synthesizeContractorTemplate(doc, null);
  const rules = tpl.extractionRules.customMetadataRules ?? [];
  assert.equal(rules.length, 1);
  assert.equal(rules[0].fieldKey, 'constructionSiteComment');
  assert.deepEqual(rules[0].regionHint, [290, 20, 325, 420]);
});

test('findMatchingContractorTemplate matches strictly by NIP + documentType and separates WZ vs FAKTURA_VAT', () => {
  const baseTpl: ContractorTemplate = {
    id: 'tpl_8722386467_WZ',
    contractorNip: '8722386467',
    contractorName: 'PRZEDSIĘBIORSTWO A',
    documentType: 'WZ',
    templateName: 'Firma A (WZ)',
    verbalDescription: 'WZ',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    columns: [],
    extractionRules: {
      headerKeywords: [],
      unitMultipliers: {},
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'NONE',
      currencyDefault: 'PLN',
      summaryKeywords: [],
    },
    sampleCount: 1,
  };

  // Same NIP + same documentType -> matched
  assert.equal(
    findMatchingContractorTemplate([baseTpl], '8722386467', 'WZ', 'PRZEDSIĘBIORSTWO A')?.id,
    'tpl_8722386467_WZ'
  );

  // Same NIP + DIFFERENT documentType (FAKTURA_VAT) -> NOT matched! Treated as new document type
  assert.equal(
    findMatchingContractorTemplate([baseTpl], '8722386467', 'FAKTURA_VAT', 'PRZEDSIĘBIORSTWO A'),
    null
  );

  // Different NIP (CMB Dębica) with similar prefix "PRZEDSIĘ..." -> NOT matched!
  assert.equal(
    findMatchingContractorTemplate([baseTpl], '8722410651', 'WZ', 'PRZEDSIĘBIORSTWO B'),
    null
  );
});

test('classifySiteMatchFromScores omits matchedSiteId/Name on weak 0% match with aiLooksLikeSiteClue', () => {
  const res = classifySiteMatchFromScores({
    rawText: 'XYZ',
    sourceLabel: 'Komentarz',
    sites: sampleSites,
    embeddingScoresBySiteId: {
      site_kielce: 0,
      site_debica: 0,
    },
    aiLooksLikeSiteClue: true,
  });

  assert.equal(res.status, 'NEEDS_CONFIRMATION');
  assert.equal(res.matchedVia, 'UNMATCHED');
  assert.equal(res.matchedSiteId, undefined);
  assert.equal(res.matchedSiteName, undefined);
});

test('classifySiteMatchFromScores matches 2-char token TC as NEEDS_CONFIRMATION instead of 0% Kielce', () => {
  const sites: ConstructionSite[] = [
    { id: 'site_kielce', name: 'Kielce przychodnia', aliases: [] },
    { id: 'site_tc_debica', name: 'TC DĘBICA H400 ŚCIANA', aliases: [] },
  ];

  assert.ok(computeTokenContainmentFloor('TC', sites[1]) > 0.55);
  assert.equal(computeTokenContainmentFloor('TC', sites[0]), 0);

  const res = classifySiteMatchFromScores({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    sites,
    embeddingScoresBySiteId: {
      site_kielce: 0,
      site_tc_debica: 0,
    },
    aiLooksLikeSiteClue: true,
  });

  assert.equal(res.status, 'NEEDS_CONFIRMATION');
  assert.equal(res.matchedSiteId, 'site_tc_debica');
  assert.equal(res.matchedSiteName, 'TC DĘBICA H400 ŚCIANA');
  assert.equal(res.matchedVia, 'SEMANTIC_AMBIGUOUS');
});

test('classifySiteMatchFromScores asks human without preselecting site when TC matches multiple sites or shared alias', () => {
  const twoTcSites: ConstructionSite[] = [
    { id: 'site_tc_1', name: 'TC DĘBICA H400 ŚCIANA', aliases: [] },
    { id: 'site_tc_2', name: 'TC DĘBICA H200 MAGAZYN', aliases: [] },
    { id: 'site_kielce', name: 'Kielce przychodnia', aliases: [] },
  ];

  const byToken = classifySiteMatchFromScores({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    sites: twoTcSites,
    embeddingScoresBySiteId: {},
    aiLooksLikeSiteClue: true,
  });

  assert.equal(byToken.status, 'NEEDS_CONFIRMATION');
  assert.equal(byToken.matchedVia, 'SEMANTIC_AMBIGUOUS');
  assert.equal(byToken.matchedSiteId, undefined);
  assert.equal(byToken.matchedSiteName, undefined);
  const tokenCandidateIds = (byToken.candidateSites ?? []).map((c) => c.siteId);
  assert.ok(tokenCandidateIds.includes('site_tc_1'));
  assert.ok(tokenCandidateIds.includes('site_tc_2'));

  const sharedAliasSites: ConstructionSite[] = [
    { id: 'site_a', name: 'Dębica hala A', aliases: ['TC'] },
    { id: 'site_b', name: 'Dębica hala B', aliases: ['TC'] },
  ];
  assert.equal(findExactSiteMatch('TC', sharedAliasSites), null);

  const byAlias = classifySiteMatchFromScores({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    sites: sharedAliasSites,
    embeddingScoresBySiteId: {},
  });

  assert.equal(byAlias.status, 'NEEDS_CONFIRMATION');
  assert.equal(byAlias.matchedVia, 'SEMANTIC_AMBIGUOUS');
  assert.equal(byAlias.matchedSiteId, undefined);
  assert.equal(byAlias.matchedSiteName, undefined);
  const aliasCandidateIds = (byAlias.candidateSites ?? []).map((c) => c.siteId);
  assert.deepEqual(aliasCandidateIds, ['site_a', 'site_b']);
});

