import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSchemaCandidatesForDocument,
  formatBookmarkAsJsonSpec,
  getApplicableBookmarks,
  isExplicitFullRescanPhrase,
} from './visualBookmarks';
import type { ContractorTemplate, VisualCommandBookmark } from './types';

const sampleTemplate: ContractorTemplate = {
  id: 'tpl-ogrodnik',
  contractorNip: '735-100-22-33',
  contractorName: 'Ogrodnik Ruciak',
  documentType: 'WZ',
  templateName: 'Ogrodnik WZ',
  verbalDescription: 'Wzór WZ',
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
    layoutBlueprint: {
      tableStartAnchor: 'Lp',
      tableEndAnchor: 'Razem',
      rowReadingOrder: 'top-down',
      summaryReadingGuide: 'bottom',
      tableRegionHint: [320, 40, 680, 960],
      summaryRegionHint: [700, 420, 860, 960],
    },
    customMetadataRules: [
      {
        fieldKey: 'hasRecipientSignature',
        label: 'Podpis odbiorcy',
        dataType: 'boolean',
        verbalInstruction: 'Sprawdź czy jest odręczny podpis w polu Towar odebrał.',
        regionHint: [860, 520, 965, 950],
      },
    ],
  },
  sampleCount: 3,
};

const sampleBookmarks: VisualCommandBookmark[] = [
  {
    id: 'bm-1',
    name: 'Fizyczne podpisy',
    summary: 'Wycina strefę podpisu wystawcy i odbiorcy na wydruku WZ.',
    commandTriggers: ['podpisy', 'fizyczne podpisy', 'czy jest podpis'],
    searchPrompt: 'Znajdź wszystkie odręczne podpisy na dokumencie.',
    defaultRegions: [
      { label: 'Podpis wystawcy', bbox: [860, 50, 965, 420] },
      { label: 'Podpis odbiorcy', bbox: [860, 520, 965, 950] },
    ],
    scope: 'SUPPLIER',
    contractorNip: '7351002233',
    templateId: 'tpl-ogrodnik',
    createdAtIso: '2026-12-12T10:00:00.000Z',
  },
  {
    id: 'bm-2',
    name: 'Pieczątka magazynowa',
    summary: 'Szuka okrągłej lub prostokątnej pieczątki na każdym dokumencie.',
    commandTriggers: ['pieczatka', 'stempel'],
    searchPrompt: 'Znajdź pieczątki na dokumencie.',
    defaultRegions: [],
    scope: 'GLOBAL',
    createdAtIso: '2026-12-12T10:05:00.000Z',
  },
  {
    id: 'bm-other',
    name: 'Inny dostawca',
    summary: 'Nie powinien pasować do Ogrodnika.',
    commandTriggers: ['inny'],
    searchPrompt: 'Inny',
    defaultRegions: [{ label: 'X', bbox: [10, 10, 100, 100] }],
    scope: 'SUPPLIER',
    contractorNip: '9999999999',
    createdAtIso: '2026-12-12T10:05:00.000Z',
  },
];

test('isExplicitFullRescanPhrase detects rejection / rescan Polish phrases accurately', () => {
  assert.equal(isExplicitFullRescanPhrase('tam nie ma, przeszukaj cały dokument'), true);
  assert.equal(isExplicitFullRescanPhrase('pusto, szukaj wszędzie'), true);
  assert.equal(isExplicitFullRescanPhrase('pokaż czy są fizyczne podpisy na dokumencie'), false);
});

test('getApplicableBookmarks filters by supplier NIP/templateId and keeps global bookmarks', () => {
  const list = getApplicableBookmarks(sampleBookmarks, '735-100-22-33', 'tpl-ogrodnik');
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'bm-1');
  assert.equal(list[1].id, 'bm-2');
});

test('buildSchemaCandidatesForDocument merges bookmarks, template custom rules, and blueprint zones', () => {
  const candidates = buildSchemaCandidatesForDocument({
    template: sampleTemplate,
    bookmarks: sampleBookmarks,
  });
  assert.ok(candidates.some((c) => c.bookmarkId === 'bm-1' && c.regions.length === 2));
  assert.ok(candidates.some((c) => c.id === 'rule_hasRecipientSignature'));
  assert.ok(candidates.some((c) => c.id === 'zone_summary_vat'));
  assert.ok(candidates.some((c) => c.id === 'zone_items_table'));
});

test('formatBookmarkAsJsonSpec outputs structured Polish JSON spec with all cutouts', () => {
  const spec = formatBookmarkAsJsonSpec(sampleBookmarks[0]);
  assert.equal(spec.nazwaZakladki, 'Fizyczne podpisy');
  assert.equal(spec.zasieg, 'DOSTAWCA_SCHEMAT');
  assert.equal(spec.zapisaneWycinkiCut.length, 2);
});
