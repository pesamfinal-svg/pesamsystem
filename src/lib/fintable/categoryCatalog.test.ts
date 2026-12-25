import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONSTRUCTION_DEPARTMENTS,
  STARTER_SUBCATEGORIES,
  evaluateApprovalWorkflow,
  evaluateSitePurchaseRules,
  findInProductCategoryMemory,
  isValidSubcategoryId,
  tryDeterministicConstructionCategory,
} from './categoryCatalog';
import type { ConstructionSite, IncomingDocumentLineRow, ProductCategoryMemoryEntry } from './types';

test('16+2 construction department & subcategory tree has all expected rigid IDs', () => {
  assert.equal(CONSTRUCTION_DEPARTMENTS.length, 18);
  assert.ok(isValidSubcategoryId('01.01'));
  assert.ok(isValidSubcategoryId('02.05'));
  assert.ok(isValidSubcategoryId('16.05'));
  assert.ok(isValidSubcategoryId('90.05'));
  assert.ok(isValidSubcategoryId('90.06'));
  assert.ok(isValidSubcategoryId('99.01'));
  assert.ok(isValidSubcategoryId('99.02'));
  assert.equal(isValidSubcategoryId('99.99'), false);
  assert.ok(STARTER_SUBCATEGORIES.length >= 85);
});

test('Layer 1 memory lookup returns exact O(1) match by NIP+code and normalized name', () => {
  const memory: ProductCategoryMemoryEntry[] = [
    {
      key: 'nip_code::5260250995::wrk-01',
      supplierNip: '5260250995',
      code: 'WRK-01',
      normalizedName: 'worki na smieci styropian b',
      sampleName: 'WORKI NA ŚMIECI STYROPIAN B',
      categoryId: '90.05',
      itemType: 'TOWAR',
      usageTag: 'porządkowe',
      updatedAtIso: '2026-12-12T10:00:00.000Z',
    },
  ];

  const byCode = findInProductCategoryMemory(
    { supplierNip: '526-025-09-95', code: 'WRK-01', productName: 'Worki różne' },
    memory
  );
  assert.ok(byCode);
  assert.equal(byCode.categoryId, '90.05');
  assert.equal(byCode.source, 'CATALOG_EXACT');

  const byName = findInProductCategoryMemory(
    { productName: '  Worki na śmieci styropian B ' },
    memory
  );
  assert.ok(byName);
  assert.equal(byName.categoryId, '90.05');
});

test('Deterministic rules classify chlorek magnezu (dual-use) and worki na smieci accurately', () => {
  const chlorek = tryDeterministicConstructionCategory('CHLOREK MAGNEZU 25KG');
  assert.ok(chlorek);
  assert.equal(chlorek.categoryId, '02.05');
  assert.equal(chlorek.alternativeCategoryId, '90.05');

  const worki = tryDeterministicConstructionCategory('WORKI NA ŚMIECI STYROPIAN B');
  assert.ok(worki);
  assert.equal(worki.categoryId, '90.05');
});

test('Approval workflow auto-signs when uploaded by assigned site manager, otherwise waits for signature', () => {
  const site: ConstructionSite = {
    id: 'site_1',
    name: 'MAGAZYN',
    aliases: ['Magazyn główny'],
    managerName: 'Jan Kowalski',
    managerEmail: 'jan.kowalski@firma.pl',
  };

  const managerResult = evaluateApprovalWorkflow({
    operator: { id: 'op_1', name: 'Jan Kowalski', role: 'KIEROWNIK' },
    assignedSite: site,
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(managerResult.status, 'PODPISANY_AUTOMATYCZNIE');
  assert.equal(managerResult.podpisal, 'Jan Kowalski');

  const otherResult = evaluateApprovalWorkflow({
    operator: { id: 'op_2', name: 'Anna Nowak', role: 'BIURO' },
    assignedSite: site,
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(otherResult.status, 'OCZEKUJE_NA_PODPIS');
  assert.equal(otherResult.podpisal, undefined);
  assert.equal(otherResult.przypisanyKierownikBudowy, 'Jan Kowalski');

  // Biuro with canDecideManagerSignature and no template policy -> DO_DECYZJI_BIURA
  const needsDecision = evaluateApprovalWorkflow({
    operator: { id: 'op_2', name: 'Anna Nowak', role: 'BIURO' },
    assignedSite: site,
    canDecideManagerSignature: true,
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(needsDecision.status, 'DO_DECYZJI_BIURA');

  // Explicit NOT_REQUIRED decision by Biuro
  const notReq = evaluateApprovalWorkflow({
    operator: { id: 'op_2', name: 'Anna Nowak', role: 'BIURO' },
    assignedSite: site,
    canDecideManagerSignature: true,
    explicitDecision: {
      mode: 'NOT_REQUIRED',
      reason: 'Media / abonament',
      actorUid: 'u_biuro',
      actorName: 'Anna Nowak',
      actorRole: 'BIURO',
    },
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(notReq.status, 'NIE_WYMAGA_PODPISU');
  assert.equal(notReq.powodBrakuWymogu, 'Media / abonament');
  assert.equal(notReq.zrodloDecyzji, 'BIURO_MANUAL');

  // Explicit PAPER_SIGNED decision by Biuro
  const paperSigned = evaluateApprovalWorkflow({
    operator: { id: 'op_2', name: 'Anna Nowak', role: 'BIURO' },
    assignedSite: site,
    canDecideManagerSignature: true,
    explicitDecision: {
      mode: 'PAPER_SIGNED',
      actorUid: 'u_biuro',
      actorName: 'Anna Nowak',
      actorRole: 'BIURO',
      paperSignerName: 'Jan Kowalski',
    },
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(paperSigned.status, 'PODPISANY_RECZNIE');
  assert.equal(paperSigned.podpisNaPapierzePotwierdzony, true);
  assert.equal(paperSigned.podpisal, 'Jan Kowalski');

  // Template policy NOT_REQUIRED auto-applies for Biuro...
  const fromTpl = evaluateApprovalWorkflow({
    operator: { id: 'op_2', name: 'Anna Nowak', role: 'BIURO' },
    assignedSite: site,
    canDecideManagerSignature: true,
    templateSignaturePolicy: {
      managerSignature: 'NOT_REQUIRED',
      reason: 'Faktura KSeF do podpisanych WZ',
      decidedByName: 'Anna Nowak',
      decidedByUid: 'u_biuro',
      decidedAtIso: '2026-12-01T10:00:00.000Z',
      decidedOnVersion: 1,
    },
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(fromTpl.status, 'NIE_WYMAGA_PODPISU');
  assert.equal(fromTpl.zrodloDecyzji, 'TEMPLATE_POLICY');

  // ...but NEVER bypasses driver uploads!
  const driverUpload = evaluateApprovalWorkflow({
    operator: { id: 'op_3', name: 'Piotr Kierowca', role: 'PRACOWNIK' },
    assignedSite: site,
    isDriverUpload: true,
    templateSignaturePolicy: {
      managerSignature: 'NOT_REQUIRED',
      reason: 'Media',
      decidedByName: 'Anna Nowak',
      decidedByUid: 'u_biuro',
      decidedAtIso: '2026-12-01T10:00:00.000Z',
      decidedOnVersion: 1,
    },
    timestampIso: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(driverUpload.status, 'OCZEKUJE_NA_PODPIS');
});

test('Boss site purchase rule flags worki na smieci but does NOT falsely flag folia stretch in same 90.05 category', () => {
  const site: ConstructionSite = {
    id: 'site_1',
    name: 'Osiedle Lipowa',
    aliases: ['Lipowa'],
    purchaseRules: [
      {
        id: 'rule_1',
        naturalText:
          'Na tę budowę nie powinny być kupowane worki, bo podwykonawcy mają wywóz śmieci w umowie',
        action: 'FORBID',
        targetCategoryIds: ['90.05'],
        keywords: ['worek', 'worki'],
        reason: 'Podwykonawcy mają wywóz śmieci w umowie — sprzątają po sobie',
        severity: 'WARNING',
        active: true,
        createdAtIso: '2026-12-12T12:00:00.000Z',
      },
    ],
  };

  const rows: IncomingDocumentLineRow[] = [
    {
      lp: 1,
      zWydruku: { 'Nazwa towaru': 'WORKI NA ŚMIECI STYROPIAN B' },
      wirtualneWyliczone: {},
      klasyfikacja: {
        categoryId: '90.05',
        departmentId: '90',
        itemType: 'TOWAR',
        confidence: 0.96,
        source: 'DETERMINISTIC_RULE',
      },
    },
    {
      lp: 2,
      zWydruku: { 'Nazwa towaru': 'FOLIA STRETCH TRANSPARENTNA 3KG' },
      wirtualneWyliczone: {},
      klasyfikacja: {
        categoryId: '90.05',
        departmentId: '90',
        itemType: 'TOWAR',
        confidence: 0.95,
        source: 'AI_FLASH_LITE',
      },
    },
  ];

  const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(rows, site);
  assert.equal(auditSummary.maNaruszenia, true);
  assert.equal(auditSummary.liczbaOstrzezen, 1);
  assert.equal(rowsWithAlerts[0].alertyZasad?.length, 1);
  assert.equal(rowsWithAlerts[1].alertyZasad, undefined);
});
