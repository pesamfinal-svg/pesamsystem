import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeterministicDocumentSummary,
  detectDocumentShortage,
  detectMatchingMode,
  detectUnresolvedAmbiguousColumns,
  detectWzLogisticsSubtype,
  extractDocumentSeries,
  getDocumentOriginStatus,
  inferContractorBusinessRole,
} from './documentEnrichmentJs';
import {
  getDefaultOsPagesForRole,
  getDefaultPermissionsForRole,
  isWidgetAllowedForOperator,
  resolveOsDesktopPages,
  resolveUserOsSettings,
} from './osDesktopEngine';
import type { IncomingDocumentRecord, OperatorProfile } from './types';

function makeWzRecord(overrides?: Partial<IncomingDocumentRecord>): IncomingDocumentRecord {
  return {
    meta: {
      documentId: 'doc_wz_1621',
      processedAtIso: '2026-12-10T10:00:00.000Z',
      templateId: 'tpl_ogrodnik_wz',
      templateName: 'Ogrodnik WZ',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'economical',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '8722386467',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: 'Ogrodnik Ruciak Sp.J.', nip: '8722386467' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: 'WZ',
      numer: 'WZP/1621/2026/D',
      dataWystawienia: '2026-12-10',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          Kod: '60685',
          'Nazwa towaru': 'PACA PCV 270MM Z GĄBKĄ',
          Ilość: 2,
          'Wartość netto': 45,
          Brak: 9,
        },
        wirtualneWyliczone: {},
      },
      {
        lp: 2,
        zWydruku: {
          Kod: '76505',
          'Nazwa towaru': 'KOŁEK ROZPOROWY 8X120',
          Ilość: 1,
          'Wartość netto': 22.5,
          Brak: 0,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: { razemNetto: 67.5, razemVat: 15.53, razemBrutto: 83.03, koszykiVat: [] },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 3,
      wszystkieTesty: 3,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
    ...overrides,
  };
}

test('extractDocumentSeries, detectDocumentShortage, detectMatchingMode and deterministic summary', () => {
  const wz = makeWzRecord();
  assert.equal(extractDocumentSeries(wz.dokument.numer), 'WZP');
  assert.equal(extractDocumentSeries('FA/3063/2026/D'), 'FA');
  assert.equal(extractDocumentSeries('12345'), null);

  const shortage = detectDocumentShortage(wz);
  assert.equal(shortage.hasShortage, true);
  assert.equal(shortage.shortageQty, 9);

  assert.equal(detectMatchingMode(wz), 'EXACT_VALUE_AND_CODE');

  const unpricedWz = makeWzRecord({
    tabelaPozycji: [
      { lp: 1, zWydruku: { 'Nazwa towaru': 'CEGŁA', Ilość: 10 }, wirtualneWyliczone: {} },
    ],
    podsumowanie: { razemNetto: null, razemVat: null, razemBrutto: null, koszykiVat: [] },
  });
  assert.equal(detectMatchingMode(unpricedWz), 'QUANTITY_ONLY');

  const summary = buildDeterministicDocumentSummary(wz);
  assert.ok(summary.includes('2 poz.'));
  assert.ok(summary.includes('PACA PCV'));

  // Ambiguous column "Brak" triggers a question when no rule exists, while standard columns do NOT
  const unresolved = detectUnresolvedAmbiguousColumns(wz, null);
  assert.equal(unresolved.length, 1);
  assert.equal(unresolved[0].columnKey, 'brak');
  assert.equal(unresolved[0].isShortageLike, true);

  // When template marks "Brak" as IGNORE_INTERNAL, both the question and the false shortage alarm disappear
  const tplWithIgnore = {
    id: 'tpl_ogrodnik_wz',
    contractorNip: '8722386467',
    contractorName: 'Ogrodnik',
    documentType: 'WZ' as const,
    templateName: 'Ogrodnik WZ',
    verbalDescription: '',
    mathMode: 'NETTO_DRIVEN' as const,
    vatAggregationMode: 'PER_LINE' as const,
    columns: [],
    sampleCount: 1,
    extractionRules: {
      headerKeywords: [],
      unitMultipliers: {},
      priceBasisPerUnit: 'PER_STATED_UNIT' as const,
      discountHandling: 'NONE' as const,
      currencyDefault: 'PLN',
      summaryKeywords: [],
      columnInterpretations: [
        {
          columnKey: 'brak',
          sourceHeader: 'Brak',
          interpretation: 'IGNORE_INTERNAL' as const,
          optional: true,
          decidedAtIso: '2026-12-22T23:00:00.000Z',
        },
      ],
    },
  };
  assert.equal(detectUnresolvedAmbiguousColumns(wz, tplWithIgnore).length, 0);
  const silenced = detectDocumentShortage(wz, tplWithIgnore);
  assert.equal(silenced.hasShortage, false);
  assert.equal(silenced.ignoredByRule?.interpretation, 'IGNORE_INTERNAL');
});

test('detectWzLogisticsSubtype distinguishes WZ_Z_CENAMI, WZ_ILOSCIOWA, CMR_LIST_PRZEWOZOWY, and KWIT_WAGOWY', () => {
  assert.equal(detectWzLogisticsSubtype(makeWzRecord()), 'WZ_Z_CENAMI');

  const qtyOnly = makeWzRecord({
    tabelaPozycji: [
      { lp: 1, zWydruku: { 'Nazwa towaru': 'CEGŁA', Ilość: 10 }, wirtualneWyliczone: {} },
    ],
    podsumowanie: { razemNetto: null, razemVat: null, razemBrutto: null, koszykiVat: [] },
  });
  assert.equal(detectWzLogisticsSubtype(qtyOnly), 'WZ_ILOSCIOWA');

  const cmr = makeWzRecord({
    dokument: { typ: 'WZ', numer: 'CMR/12/2026', dataWystawienia: '2026-12-10', waluta: 'PLN' },
  });
  assert.equal(detectWzLogisticsSubtype(cmr), 'CMR_LIST_PRZEWOZOWY');

  const weightSlip = makeWzRecord({
    dokument: { typ: 'WZ', numer: 'KW/55/2026', dataWystawienia: '2026-12-10', waluta: 'PLN' },
    polaDodatkowe: { podtypKod: 'KWIT_WAGOWY' },
  });
  assert.equal(detectWzLogisticsSubtype(weightSlip), 'KWIT_WAGOWY');

  const fv = makeWzRecord({
    dokument: { typ: 'FAKTURA_VAT', numer: 'FV/1/2026', dataWystawienia: '2026-12-10', waluta: 'PLN' },
  });
  assert.equal(detectWzLogisticsSubtype(fv), null);
});

test('inferContractorBusinessRole detects subcontractor vs supplier and respects manual override', () => {
  const serviceDoc = makeWzRecord({
    dostawca: { nazwa: 'EKIPA TYNKARSKA XYZ', nip: '1112223344' },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: { 'Nazwa towaru': 'Usługa budowlana - tynkowanie ścian', Ilość: 100 },
        wirtualneWyliczone: {},
        klasyfikacja: {
          categoryId: '99.01',
          departmentId: '99',
          itemType: 'USLUGA',
          confidence: 0.99,
          source: 'MANUAL',
        },
      },
    ],
  });
  assert.equal(inferContractorBusinessRole([serviceDoc]), 'PODWYKONAWCA_USLUG');
  assert.equal(
    inferContractorBusinessRole([serviceDoc], { 'nip:1112223344': 'DOSTAWCA_MATERIALOW' }),
    'DOSTAWCA_MATERIALOW'
  );
  assert.equal(inferContractorBusinessRole([makeWzRecord()]), 'DOSTAWCA_MATERIALOW');
});

test('getDocumentOriginStatus distinguishes auto-signed manager, driver waiting, and biuro review', () => {
  const autoSigned = makeWzRecord({
    obiegPodpisow: {
      status: 'PODPISANY_AUTOMATYCZNIE',
      wprowadzil: { osoba: 'Jan', rola: 'KIEROWNIK', czasIso: '2026-12-10T10:00:00Z' },
      powodStatusu: 'Auto',
    },
  });
  assert.equal(getDocumentOriginStatus(autoSigned).kind, 'AUTO_SIGNED_MANAGER');

  const fromDriver = makeWzRecord({
    polaDodatkowe: { zrodloTerenowe: 'DRIVER_APP' },
  });
  assert.equal(getDocumentOriginStatus(fromDriver).kind, 'DRIVER_WAITING_MANAGER');

  const needsSchema = makeWzRecord({
    polaDodatkowe: { zrodloTerenowe: 'DRIVER_APP', needsSchemaBuilding: true },
  });
  assert.equal(getDocumentOriginStatus(needsSchema).kind, 'BIURO_NEEDS_REVIEW');
  assert.equal(getDocumentOriginStatus(needsSchema).needsBiuro, true);
});

test('Multi-screen OS pages and permission-based catalog filtering', () => {
  const bossPages = getDefaultOsPagesForRole('SZEF');
  assert.equal(bossPages.length, 9);
  assert.equal(bossPages[0].name, 'Wgrywanie i Potok');
  assert.equal(bossPages[1].name, 'Dokumenty i Obieg');
  assert.equal(bossPages[2].name, 'Budowy i Zasady');
  assert.equal(bossPages[3].name, 'Rozliczenia');
  assert.equal(bossPages[4].id, 'page_director');
  assert.equal(bossPages[5].name, 'Koszty i Raporty');
  assert.equal(bossPages[6].name, 'Kartoteki i OCR');
  assert.equal(bossPages[7].id, 'page_messenger');
  assert.equal(bossPages[8].id, 'page_staff_settings');
  assert.equal(
    bossPages.some((p) => p.widgets.some((w) => w.kind === 'APP_ANDROID_APK')),
    true
  );
  assert.equal(
    bossPages.find((p) => p.id === 'page_registry')?.widgets.some((w) => w.kind === 'APP_EMPLOYEES'),
    false
  );

  // Migration preserves legacy CUSTOM_FUNCTION widgets (for KIEROWNIK on Dokumenty i Obieg, since Koszty i Raporty is off by default)
  const op: OperatorProfile = { id: 'u1', name: 'Jan', role: 'KIEROWNIK' };
  const legacySettings = {
    ...resolveUserOsSettings(op, {}),
    widgets: [
      {
        id: 'w_custom_1',
        kind: 'CUSTOM_FUNCTION' as const,
        title: 'Moja funkcja',
        colSpan: 1 as const,
        sortBy: 'date' as const,
        sortDir: 'desc' as const,
        customFunctionId: 'fn_1',
      },
    ],
  };
  const migrated = resolveOsDesktopPages(legacySettings, 'KIEROWNIK');
  const docsPage = migrated.find((p) => p.id === 'page_documents');
  assert.ok(docsPage);
  assert.equal(docsPage.widgets.some((w) => w.customFunctionId === 'fn_1'), true);

  // Regular worker cannot see templates, math skills, settlements, or APK
  const workerPerms = getDefaultPermissionsForRole('PRACOWNIK');
  assert.equal(isWidgetAllowedForOperator('APP_TEMPLATES', workerPerms, false), false);
  assert.equal(isWidgetAllowedForOperator('APP_MATH_SKILLS', workerPerms, false), false);
  assert.equal(isWidgetAllowedForOperator('APP_SETTLEMENTS', workerPerms, false, { settlements: false }), false);
  assert.equal(isWidgetAllowedForOperator('APP_ANDROID_APK', workerPerms, false), false);
  assert.equal(isWidgetAllowedForOperator('APP_DOCUMENT_EXPLORER', workerPerms, false), true);
  assert.equal(isWidgetAllowedForOperator('APP_MONTHLY_REPORT', workerPerms, true), true);
});
