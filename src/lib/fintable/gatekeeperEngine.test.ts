import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GATEKEEPER_CONFIDENCE_THRESHOLD,
  SYSTEM_GATEKEEPER_CATEGORIES,
  buildGatekeeperCatalogPrompt,
  buildSeries4CategoryCompilerPrompt,
  mergeGatekeeperCategories,
  sanitizeDualDrawerAssignment,
} from './gatekeeperEngine';
import type {
  GatekeeperCategoryRecord,
  GatekeeperSecondaryAssignment,
} from './types';

test('SYSTEM_GATEKEEPER_CATEGORIES are locked, immutable, and cover all 3 drawers with complete Frameworks', () => {
  const drawers = new Set(SYSTEM_GATEKEEPER_CATEGORIES.map((c) => c.drawer));
  assert.ok(drawers.has('DRAWER_1_SETTLEMENT_COST'));
  assert.ok(drawers.has('DRAWER_2_CONTRACTS_PROTOCOLS'));
  assert.ok(drawers.has('DRAWER_3_SITE_KNOWLEDGE'));

  for (const cat of SYSTEM_GATEKEEPER_CATEGORIES) {
    assert.equal(cat.origin, 'SYSTEM');
    assert.equal(cat.locked, true);
    assert.ok(cat.id.startsWith('sys_'));
    assert.ok(cat.label.length > 0);
    const fw = cat.frameworkSpec;
    if ('accountingAndOperationalPurposePl' in fw) {
      assert.ok(fw.accountingAndOperationalPurposePl.length > 20);
      assert.ok(fw.settlementRelationshipPl.length > 20);
      assert.ok(fw.identifyingSignals.length > 0);
      assert.ok(fw.boundaryDisambiguators.length > 0);
      assert.ok(cat.mappedSystemDocType);
    } else if ('contractualConsequencesPl' in fw) {
      assert.ok(fw.contractualConsequencesPl.length > 20);
      assert.ok(fw.verificationAndReportingGoalPl.length > 20);
      assert.ok(fw.identifyingSignals.length > 0);
      assert.ok(fw.boundaryDisambiguators.length > 0);
      assert.ok(cat.mappedContextDocType);
    } else {
      assert.ok(fw.analyticalGoalForSiteDossierPl.length > 20);
      assert.ok(fw.targetJsonFieldsSpec.length >= 4);
      assert.ok(cat.mappedDossierTaxonomyKey);
    }
  }
});

test('mergeGatekeeperCategories keeps system categories locked and rejects attempts to override sys_ IDs', () => {
  const maliciousOverride: GatekeeperCategoryRecord = {
    ...SYSTEM_GATEKEEPER_CATEGORIES[0],
    id: 'sys_faktura_vat',
    origin: 'USER',
    locked: false,
    label: 'Hacked FV',
  };
  const customKwit: GatekeeperCategoryRecord = {
    id: 'custom_kwit_wagowy',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'USER',
    locked: false,
    label: 'Kwit wagowy kruszywa',
    shortUserPrompt: 'Kwit z wagi najazdowej ze żwirowni.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'WZ',
    frameworkSpec: {
      accountingAndOperationalPurposePl: 'Dokumentuje tonaż dostawy kruszywa.',
      settlementRelationshipPl: 'Poprzedza fakturę zbiorczą za kruszywo.',
      identifyingSignals: ['Waga netto i brutto pojazdu'],
      boundaryDisambiguators: ['Brak kwot VAT i KSeF'],
      recommendedSystemDocType: 'WZ',
    },
    createdAtIso: '2026-12-29T23:00:00.000Z',
  };

  const merged = mergeGatekeeperCategories([maliciousOverride, customKwit]);
  const fv = merged.find((c) => c.id === 'sys_faktura_vat');
  assert.equal(fv?.label, 'Faktura VAT');
  assert.equal(fv?.locked, true);
  assert.equal(fv?.origin, 'SYSTEM');

  const kwit = merged.find((c) => c.id === 'custom_kwit_wagowy');
  assert.ok(kwit);
  assert.equal(kwit?.origin, 'USER');
  assert.equal(kwit?.mappedSystemDocType, 'WZ');

  const promptCatalog = buildGatekeeperCatalogPrompt(merged);
  assert.ok(promptCatalog.includes('custom_kwit_wagowy'));
  assert.ok(promptCatalog.includes('Kwit wagowy kruszywa'));
});

test('buildSeries4CategoryCompilerPrompt is strictly Goal-Driven without parenthetical anchoring examples', () => {
  for (const drawer of [
    'DRAWER_1_SETTLEMENT_COST',
    'DRAWER_2_CONTRACTS_PROTOCOLS',
    'DRAWER_3_SITE_KNOWLEDGE',
  ] as const) {
    const prompt = buildSeries4CategoryCompilerPrompt({
      label: 'Testowa kategoria',
      shortUserPrompt: 'Opis celu dokumentu bez przykładów.',
      drawer,
      existingCategories: SYSTEM_GATEKEEPER_CATEGORIES,
    });
    assert.equal(/\bnp\./i.test(prompt), false, `Drawer ${drawer} prompt must not contain "np."`);
    assert.equal(
      /na przyk[łl]ad/i.test(prompt),
      false,
      `Drawer ${drawer} prompt must not contain "na przykład"`
    );
    assert.ok(prompt.includes('CEL NADRZĘDNY'));
  }
});

test('sanitizeDualDrawerAssignment blocks double DRAWER_1 cost accounting and gates modal strictly by confidence/hybrid', () => {
  const fv: GatekeeperSecondaryAssignment = {
    categoryId: 'sys_faktura_vat',
    categoryLabel: 'Faktura VAT',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'FAKTURA_VAT',
    confidence: 96,
    rationalePl: 'Faktura podatkowa VAT.',
  };
  const wz: GatekeeperSecondaryAssignment = {
    categoryId: 'sys_wz',
    categoryLabel: 'WZ',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'WZ',
    confidence: 88,
    rationalePl: 'Wydanie magazynowe.',
  };
  const protocol: GatekeeperSecondaryAssignment = {
    categoryId: 'sys_protokol_odbioru',
    categoryLabel: 'Protokół odbioru',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'PROTOKOL_ODBIORU',
    confidence: 85,
    rationalePl: 'Protokół odbioru załączony na 2. stronie.',
  };

  // High confidence single drawer -> NO modal
  const singleHigh = sanitizeDualDrawerAssignment({ primary: fv, secondary: null });
  assert.equal(singleHigh.needsHumanDecision, false);
  assert.equal(singleHigh.secondary, null);

  // Two DRAWER_1 categories -> secondary MUST be dropped to protect against double cost!
  const doubleCost = sanitizeDualDrawerAssignment({ primary: fv, secondary: wz });
  assert.equal(doubleCost.secondary, null);
  assert.equal(doubleCost.needsHumanDecision, false);

  // DRAWER_1 + DRAWER_2 -> valid dual drawer proposal
  const hybrid = sanitizeDualDrawerAssignment({ primary: fv, secondary: protocol });
  assert.ok(hybrid.secondary);
  assert.equal(hybrid.secondary?.drawer, 'DRAWER_2_CONTRACTS_PROTOCOLS');
  assert.equal(hybrid.needsHumanDecision, true);
  assert.equal(hybrid.decisionReason, 'DUAL_DRAWER_PROPOSAL');

  // Low confidence (< 80%) -> requires human decision
  const lowConf = sanitizeDualDrawerAssignment({
    primary: { ...fv, confidence: GATEKEEPER_CONFIDENCE_THRESHOLD - 1 },
    secondary: null,
  });
  assert.equal(lowConf.needsHumanDecision, true);
  assert.equal(lowConf.decisionReason, 'LOW_CONFIDENCE');
});
