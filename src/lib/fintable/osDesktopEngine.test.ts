import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OS_DESKTOP_LAYOUT_VERSION,
  addWidgetInstanceToDesktop,
  applyCorrectionToIncomingRecord,
  buildDefaultPagesForOsRoles,
  buildNextEmployeeSignatureVersion,
  classifySignatureScore,
  ensureWidgetGridRects,
  filterVisiblePagesForViewer,
  getDefaultOsPagesForRole,
  getDefaultOsWidgetsForRole,
  getDefaultPermissionsForRole,
  moveWidgetByOffset,
  rehydrateDocumentForWorkspace,
  reorderWidgets,
  requestAccountingCorrection,
  resolveOsDesktopPages,
  resolveUserOsSettings,
  setWidgetPresenceOnDesktop,
  sortIncomingRecords,
  toggleWidgetColSpan,
  toggleWidgetTileMode,
  upsertPhysicalSignatureOnRecord,
} from './osDesktopEngine';
import {
  DEFAULT_SIGNATURE_POLICY,
  buildOsCapabilityManualPrompt,
  describeWorkspaceFunctionExecution,
  parseQdlatyOsJsonPack,
  resolveUiBlocksForFunction,
} from './osCapabilityManual';
import { executeWorkspaceFunction } from './workspaceFunctions';
import {
  buildSchemaCandidatesForDocument,
  getApplicableBookmarks,
  isElectronicKsefDocument,
} from './visualBookmarks';
import type {
  ContractorTemplate,
  EmployeeProfile,
  IncomingDocumentRecord,
  OperatorProfile,
  VisualCommandBookmark,
  WorkspaceFunction,
} from './types';

function makeKsefInvoiceRecord(): IncomingDocumentRecord {
  return {
    meta: {
      documentId: 'doc_ksef_3063',
      processedAtIso: '2026-12-12T10:00:00.000Z',
      templateId: 'tpl_ogrodnik_fv_ksef',
      templateName: 'Ogrodnik Ruciak — Faktura VAT (KSeF)',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FIRST_SCAN_HEAVY',
      modelStrategy: 'economical',
      matcherDiagnostics: {
        nipMatched: false,
        matchedNip: null,
        supplierSource: 'UNMATCHED',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: false,
      },
      originalFileName: 'ogr 3.pdf',
      originalMimeType: 'application/pdf',
    },
    dostawca: {
      nazwa: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
      nip: '8722386467',
    },
    nabywca: {
      nazwa: 'PESAM SP. Z O.O. SP. KOMANDYTOWA',
      nip: '8720004013',
    },
    dokument: {
      typ: 'FAKTURA_VAT',
      numer: 'FA/3063/2026/D',
      dataWystawienia: '2026-11-30',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          'Nazwa towaru lub usługi': 'WORKI NA ŚMIECI STYROPIAN 380L',
          'Cena jedn. netto': 20.78,
          Ilość: 1,
          'Jedn.': 'szt.',
          'Stawka podatku': '23%',
          'Wartość sprzedaży netto': 20.78,
          GTIN: '5903418304638',
          PKWiU: 'Brak',
        },
        wirtualneWyliczone: {
          'Kwota VAT': 4.78,
          'Wartość brutto': 25.56,
        },
      },
    ],
    podsumowanie: {
      razemNetto: 20.78,
      razemVat: 4.78,
      razemBrutto: 25.56,
      koszykiVat: [{ stawka: '23% lub 22%', netto: 20.78, vat: 4.78, brutto: 25.56 }],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 5,
      wszystkieTesty: 5,
      uzyteSkille: ['LINE_NET_QTY_X_PRICE', 'DOC_SUM_GROSS_EQ_TOTAL_GROSS'],
      podsumowanie: 'Spójny matematycznie',
    },
    polaDodatkowe: {
      przypisanaBudowa: 'MAGAZYN',
      numerKsef: '8722386467-20261130-649A0FC0000C-13',
    },
  };
}

function makeKsefTemplate(): ContractorTemplate {
  return {
    id: 'tpl_ogrodnik_fv_ksef',
    ownerId: 'local-demo',
    contractorNip: '8722386467',
    contractorName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    templateName: 'Ogrodnik Ruciak — Faktura VAT (KSeF)',
    verbalDescription: 'Faktura ustrukturyzowana KSeF',
    documentType: 'FAKTURA_VAT',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    columns: [
      { sourceHeader: 'Lp.', canonicalField: 'lineNo', columnSource: 'PRINTED', dataType: 'integer', required: true, verbalRule: 'Lp.' },
      { sourceHeader: 'Nazwa towaru lub usługi', canonicalField: 'productName', columnSource: 'PRINTED', dataType: 'string', required: true, verbalRule: 'Nazwa' },
      { sourceHeader: 'Cena jedn. netto', canonicalField: 'unitNetPrice', columnSource: 'PRINTED', dataType: 'currency', required: true, verbalRule: 'Cena netto' },
      { sourceHeader: 'Ilość', canonicalField: 'quantity', columnSource: 'PRINTED', dataType: 'decimal', required: true, verbalRule: 'Ilość' },
      { sourceHeader: 'Jedn.', canonicalField: 'unit', columnSource: 'PRINTED', dataType: 'string', required: true, verbalRule: 'Jedn.' },
      { sourceHeader: 'Stawka podatku', canonicalField: 'vatRate', columnSource: 'PRINTED', dataType: 'percent', required: true, verbalRule: 'VAT' },
      { sourceHeader: 'Wartość sprzedaży netto', canonicalField: 'netValue', columnSource: 'PRINTED', dataType: 'currency', required: true, verbalRule: 'Netto' },
      { sourceHeader: 'GTIN', canonicalField: 'custom', columnSource: 'PRINTED', dataType: 'string', required: false, verbalRule: 'GTIN' },
      { sourceHeader: 'PKWiU', canonicalField: 'codePkwiu', columnSource: 'PRINTED', dataType: 'string', required: false, verbalRule: 'PKWiU' },
    ],
    extractionRules: {
      headerKeywords: ['Lp.', 'Nazwa towaru lub usługi', 'Cena jedn. netto', 'Ilość', 'Jedn.', 'Stawka podatku', 'Wartość sprzedaży netto', 'GTIN', 'PKWiU'],
      unitMultipliers: {},
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'LINE_PERCENT',
      currencyDefault: 'PLN',
      summaryKeywords: ['Podsumowanie stawek podatku'],
      classificationProfile: {
        documentType: 'FAKTURA_VAT',
        documentSubtype: 'Faktura VAT (KSeF)',
        detectedErpSoftware: 'Krajowy System e-Faktur',
        accountingMeaning: 'Faktura ustrukturyzowana KSeF',
        evidencePhrases: ['Krajowy System e-Faktur', 'Numer KSeF'],
        confidence: 99,
      },
    },
    sampleCount: 1,
    createdAt: '2026-12-12T10:00:00.000Z',
  };
}

test('KSeF electronic invoice detection & strict WZ-vs-FV bookmark isolation + deduplication', () => {
  const ksefRec = makeKsefInvoiceRecord();
  const ksefTpl = makeKsefTemplate();

  assert.equal(isElectronicKsefDocument(ksefRec, ksefTpl), true);

  const bookmarks: VisualCommandBookmark[] = [
    {
      id: 'bm_wz_sig_1',
      name: 'Fizyczny podpis odbiorcy',
      summary: 'Podpis na WZ',
      commandTriggers: ['podpis'],
      searchPrompt: 'Znajdź fizyczny podpis odbiorcy',
      defaultRegions: [{ label: 'Podpis', bbox: [800, 600, 900, 900] }],
      scope: 'SUPPLIER',
      contractorNip: '8722386467',
      templateId: 'tpl_ogrodnik_wz',
      documentType: 'WZ',
      createdAtIso: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'bm_wz_sig_2',
      name: 'Fizyczny podpis odbiorcy',
      summary: 'Duplikat podpisu',
      commandTriggers: ['podpis'],
      searchPrompt: 'Znajdź fizyczny podpis odbiorcy',
      defaultRegions: [{ label: 'Podpis', bbox: [810, 610, 910, 910] }],
      scope: 'SUPPLIER',
      contractorNip: '8722386467',
      templateId: 'tpl_ogrodnik_wz',
      documentType: 'WZ',
      createdAtIso: '2026-12-02T10:00:00.000Z',
    },
    {
      id: 'bm_ksef_comment',
      name: 'Komentarz budowy KSeF',
      summary: 'Pole dodatkowy opis',
      commandTriggers: ['komentarz', 'budowa'],
      searchPrompt: 'Znajdź komentarz budowy',
      defaultRegions: [{ label: 'Komentarz', bbox: [420, 120, 480, 880] }],
      scope: 'SUPPLIER',
      contractorNip: '8722386467',
      templateId: 'tpl_ogrodnik_fv_ksef',
      documentType: 'FAKTURA_VAT',
      createdAtIso: '2026-12-12T10:00:00.000Z',
    },
  ];

  // On KSeF FAKTURA_VAT: WZ signature bookmarks MUST NOT appear, only the KSeF comment bookmark appears
  const forKsef = getApplicableBookmarks(
    bookmarks,
    '8722386467',
    'tpl_ogrodnik_fv_ksef',
    'FAKTURA_VAT',
    { isKsef: true }
  );
  assert.equal(forKsef.length, 1);
  assert.equal(forKsef[0].id, 'bm_ksef_comment');

  // On paper WZ: the two duplicate "Fizyczny podpis odbiorcy" collapse into 1 newest bookmark, and KSeF FV bookmark is excluded
  const forWz = getApplicableBookmarks(
    bookmarks,
    '8722386467',
    'tpl_ogrodnik_wz',
    'WZ',
    { isKsef: false }
  );
  assert.equal(forWz.length, 1);
  assert.equal(forWz[0].id, 'bm_wz_sig_2');

  // buildSchemaCandidatesForDocument also filters physical signature candidates on KSeF
  const candidates = buildSchemaCandidatesForDocument({
    record: ksefRec,
    template: ksefTpl,
    bookmarks,
  });
  assert.equal(
    candidates.some((c) => c.name.toLowerCase().includes('podpis')),
    false
  );
});

test('rehydrateDocumentForWorkspace restores GTIN, VAT buckets, site match, and passing math report', () => {
  const ksefRec = makeKsefInvoiceRecord();
  const ksefTpl = makeKsefTemplate();

  const { document, mathReport } = rehydrateDocumentForWorkspace(ksefRec, ksefTpl, [
    { id: 'site_mag', name: 'MAGAZYN', aliases: ['magazyn'], createdAt: '2026-01-01T00:00:00.000Z' },
  ]);

  assert.equal(document.documentNumber, 'FA/3063/2026/D');
  assert.equal(document.lineItems.length, 1);
  assert.equal(document.lineItems[0].customFields?.GTIN, '5903418304638');
  assert.equal(document.lineItems[0].netValue, 20.78);
  assert.equal(document.siteMatch?.matchedSiteName, 'MAGAZYN');
  assert.equal(mathReport.isVerified, true);
  assert.equal(mathReport.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
});

test('Role permissions: Szef cannot edit/approve amounts, Biuro/Księgowość can, and correction workflow updates record', () => {
  const bossPerms = getDefaultPermissionsForRole('SZEF');
  const accountingPerms = getDefaultPermissionsForRole('BIURO');

  assert.equal(bossPerms.canEditAmounts, false);
  assert.equal(bossPerms.canApproveCorrections, false);
  assert.equal(bossPerms.canSendToAccountingReview, true);
  assert.equal(bossPerms.canManagePermissions, true);

  assert.equal(accountingPerms.canEditAmounts, true);
  assert.equal(accountingPerms.canApproveCorrections, true);

  const boss: OperatorProfile = { id: 'op_boss', name: 'Szef', role: 'SZEF' };
  const monika: OperatorProfile = { id: 'op_office', name: 'Monika', role: 'BIURO' };

  const initial = makeKsefInvoiceRecord();
  const sentToAccounting = requestAccountingCorrection(
    initial,
    boss,
    'Sprawdź cenę worków w poz. 1'
  );
  assert.equal(sentToAccounting.obiegKorekty?.status, 'DO_WERYFIKACJI_KSIEGOWEJ');
  assert.equal(sentToAccounting.obiegKorekty?.requestedByName, 'Szef');
  assert.equal(sentToAccounting.obiegKorekty?.history?.length, 1);

  const tpl = makeKsefTemplate();
  const { document, mathReport } = rehydrateDocumentForWorkspace(sentToAccounting, tpl);
  const editedDoc = {
    ...document,
    lineItems: [{ ...document.lineItems[0], unitNetPrice: 25, netValue: 25 }],
    summary: {
      ...document.summary,
      totalNet: 25,
      totalVat: 5.75,
      totalGross: 30.75,
      vatBuckets: [{ vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 25, vatTotal: 5.75, grossTotal: 30.75 }],
    },
  };

  const approved = applyCorrectionToIncomingRecord({
    record: sentToAccounting,
    updatedDocument: editedDoc,
    mathReport,
    template: tpl,
    actor: monika,
    note: 'Poprawiono cenę netto po weryfikacji',
  });

  assert.equal(approved.obiegKorekty?.status, 'ZATWIERDZONY_PO_KOREKCIE');
  assert.equal(approved.obiegKorekty?.approvedByName, 'Monika');
  assert.equal(approved.podsumowanie.razemBrutto, 30.75);
  assert.equal(approved.obiegKorekty?.history?.length, 2);
});

test('QDŁATY OS desktop layout reorder, move, resize, sort, and per-user settings persistence', () => {
  const boss: OperatorProfile = { id: 'op_boss', name: 'Szef', role: 'SZEF' };
  const settings = resolveUserOsSettings(boss, {});
  assert.ok(settings.widgets.length >= 4);

  const firstId = settings.widgets[0].id;
  const thirdId = settings.widgets[2].id;
  const reordered = reorderWidgets(settings.widgets, firstId, thirdId);
  assert.equal(reordered[2].id, firstId);

  const movedBack = moveWidgetByOffset(reordered, firstId, -1);
  assert.equal(movedBack[1].id, firstId);

  const origSpan = settings.widgets[0].colSpan;
  const resized = toggleWidgetColSpan(settings.widgets, firstId);
  assert.equal(resized[0].colSpan, origSpan === 2 ? 1 : 2);

  const defaultOfficeWidgets = getDefaultOsWidgetsForRole('BIURO');
  assert.equal(defaultOfficeWidgets[0].kind, 'APP_UPLOAD');
  assert.equal(defaultOfficeWidgets[0].tileMode, 'ICON');
  assert.ok(defaultOfficeWidgets.some((w) => w.kind === 'APPROVAL_CORRECTIONS'));

  const r1 = makeKsefInvoiceRecord();
  const r2: IncomingDocumentRecord = {
    ...makeKsefInvoiceRecord(),
    meta: { ...r1.meta, documentId: 'doc_2' },
    dokument: { ...r1.dokument, numer: 'WZ/10/2026', dataWystawienia: '2026-12-05' },
    podsumowanie: { ...r1.podsumowanie, razemBrutto: 500 },
  };
  const sortedByGrossDesc = sortIncomingRecords([r1, r2], 'gross', 'desc');
  assert.equal(sortedByGrossDesc[0].meta.documentId, 'doc_2');
});

test('Calibrated 3-zone signature score policy (0.97 auto-accepts, 0.85 enters Tak/Nie queue, 0.60 low match)', () => {
  assert.equal(classifySignatureScore(0.97, DEFAULT_SIGNATURE_POLICY).zone, 'AUTO_MATCHED');
  assert.equal(classifySignatureScore(0.9, DEFAULT_SIGNATURE_POLICY).zone, 'AUTO_MATCHED');
  assert.equal(classifySignatureScore(0.85, DEFAULT_SIGNATURE_POLICY).zone, 'NEEDS_APPROVAL');
  assert.equal(classifySignatureScore(0.72, DEFAULT_SIGNATURE_POLICY).zone, 'NEEDS_APPROVAL');
  assert.equal(classifySignatureScore(0.6, DEFAULT_SIGNATURE_POLICY).zone, 'LOW_MATCH');

  // Role permissions include canApproveSignatures for SZEF and BIURO
  assert.equal(getDefaultPermissionsForRole('SZEF').canApproveSignatures, true);
  assert.equal(getDefaultPermissionsForRole('BIURO').canApproveSignatures, true);
  assert.equal(getDefaultPermissionsForRole('PRACOWNIK').canApproveSignatures, false);
});

test('Multi-version signature evolution preserves v1 Oryginał and appends v2/v3 with audit metadata', () => {
  const emp: EmployeeProfile = {
    id: 'emp_wacek',
    name: 'Wacek Kowalski',
    role: 'KIEROWNIK',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    signatureReferences: [],
  };

  const v1 = buildNextEmployeeSignatureVersion({
    employee: emp,
    svgPath: 'M 0 0 L 10 10',
    width: 200,
    height: 80,
    points: [[0, 0], [1, 1]],
    documentNumber: 'WZ/1/2026',
    approvedByName: 'Szef',
  });
  assert.equal(v1.versionNumber, 1);
  assert.equal(v1.isOriginal, true);
  assert.ok(v1.label.includes('v1'));

  const empWithV1: EmployeeProfile = { ...emp, signatureReferences: [v1] };
  const v2 = buildNextEmployeeSignatureVersion({
    employee: empWithV1,
    svgPath: 'M 1 1 L 12 12',
    width: 200,
    height: 80,
    points: [[0, 0], [0.9, 0.9]],
    documentNumber: 'WZ/2/2026',
    approvedByName: 'Monika',
    matchedFromScore: 0.86,
  });
  assert.equal(v2.versionNumber, 2);
  assert.equal(v2.isOriginal, false);
  assert.equal(v2.approvedByName, 'Monika');
  assert.equal(v2.matchedFromScore, 0.86);
  // Original v1 stays untouched
  assert.equal(empWithV1.signatureReferences[0].versionNumber, 1);
  assert.equal(empWithV1.signatureReferences[0].isOriginal, true);
});

test('SEARCH_SIGNATURES matches Polish declension ("Wacka" -> "Wacek") and CATEGORY_SUMMARY ranks materials', () => {
  const baseRec = makeKsefInvoiceRecord();
  const wzRec: IncomingDocumentRecord = {
    ...baseRec,
    meta: { ...baseRec.meta, documentId: 'doc_wz_wacek' },
    dokument: { ...baseRec.dokument, typ: 'WZ', numer: 'WZP/1671/2026/D' },
  };
  const withSig = upsertPhysicalSignatureOnRecord(wzRec, {
    status: 'DOPASOWANO_DO_PRACOWNIKA',
    pracownikId: 'emp_wacek',
    pracownikNazwa: 'Wacek Kowalski',
    wzorzecWersja: 1,
    wzorzecEtykieta: 'v1 (Oryginał)',
    score: 0.94,
    skala: 1,
    obrotStopnie: 0,
    bladSredniPx: 1.4,
    bladProcentRozmiaru: 2.1,
    zweryfikowanoIso: '2026-12-12T12:00:00.000Z',
    wycinekEtykieta: 'Fizyczny podpis odbiorcy',
  });
  assert.equal(withSig.fizycznePodpisy?.length, 1);
  assert.equal(withSig.weryfikacjaPodpisuFizycznego?.pracownikNazwa, 'Wacek Kowalski');

  const sigFn: WorkspaceFunction = {
    id: 'fn_test_sig_wacek',
    name: 'Podpisy Wacka',
    summary: 'Wyszukaj dokumenty z fizycznym podpisem Wacka',
    sourcePrompt: 'Wyszukaj dokumenty z fizycznym podpisem Wacka',
    commandTriggers: ['podpis wacka'],
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    spec: {
      kind: 'SEARCH_SIGNATURES',
      signerQuery: 'Wacka',
      physicalSignatureStatus: 'VERIFIED',
    },
    createdAtIso: '2026-12-12T12:00:00.000Z',
  };
  const sigRes = executeWorkspaceFunction(sigFn, [baseRec, withSig]);
  assert.equal(sigRes.signatureHits?.length, 1);
  assert.equal(sigRes.signatureHits?.[0].documentId, 'doc_wz_wacek');

  const catFn: WorkspaceFunction = {
    id: 'fn_test_cat_rank',
    name: 'Ranking kategorii',
    summary: 'Ranking materiałów',
    sourcePrompt: 'Pokaż ranking materiałów',
    commandTriggers: ['ranking'],
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    spec: {
      kind: 'CATEGORY_SUMMARY',
    },
    createdAtIso: '2026-12-12T12:00:00.000Z',
  };
  const catRes = executeWorkspaceFunction(catFn, [baseRec, withSig]);
  assert.ok((catRes.summaryRows?.length ?? 0) >= 1);
});

test('OS Capability Manual prompt, widget grid rects, and declarative .qdlaty.json pack parser', () => {
  const manual = buildOsCapabilityManualPrompt({
    existingFunctions: [],
    existingVisualBookmarks: [],
    knownEmployees: ['Wacek Kowalski'],
    knownSites: ['MAGAZYN'],
    knownSuppliers: ['Ogrodnik Ruciak'],
    signaturePolicy: DEFAULT_SIGNATURE_POLICY,
  });
  assert.ok(manual.includes('SEARCH_SIGNATURES'));
  assert.ok(manual.includes('CHART_RANKING'));
  assert.ok(manual.includes('Wacek Kowalski'));

  const widgets = ensureWidgetGridRects(getDefaultOsWidgetsForRole('SZEF'));
  assert.ok(widgets.every((w) => w.gridRect && w.gridRect.w >= 3 && w.gridRect.h >= 3));

  const validPack = parseQdlatyOsJsonPack(
    JSON.stringify({
      packFormat: 'QDLATY_OS_PACK_V1',
      packName: 'Paczka testowa',
      exportedAtIso: '2026-12-12T12:00:00.000Z',
      functions: [
        {
          id: 'fn_pack_1',
          name: 'Worki',
          summary: 'Szuka worków',
          commandTriggers: ['worki'],
          spec: {
            kind: 'SEARCH_ITEMS',
            keywords: ['worki'],
          },
          createdAtIso: '2026-12-12T12:00:00.000Z',
        },
      ],
    })
  );
  assert.equal(validPack.packFormat, 'QDLATY_OS_PACK_V1');
  assert.equal(validPack.functions.length, 1);

  assert.throws(() => parseQdlatyOsJsonPack('{"format":"unknown"}'));
});

test('describeWorkspaceFunctionExecution & resolveUiBlocksForFunction report filters, JSON fields, and CUTOUT_GALLERY', () => {
  const wzGalleryFn: WorkspaceFunction = {
    id: 'fn_wz_wacek_gallery',
    name: 'Galeria WZ z podpisem Wacka',
    summary: 'Przegląd dokumentów WZ z fizycznym podpisem Wacka w galerii.',
    sourcePrompt: 'pokaż każdą WZ z jego podpisem jako galeria',
    commandTriggers: ['galeria wz wacka'],
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    spec: {
      kind: 'SEARCH_SIGNATURES',
      docTypes: ['WZ'],
      signerQuery: 'Wacek',
      preferredView: 'CUTOUT_GALLERY',
    },
    createdAtIso: '2026-12-12T13:00:00.000Z',
  };

  const breakdown = describeWorkspaceFunctionExecution(wzGalleryFn);
  assert.equal(breakdown.engineCode, 'SEARCH_SIGNATURES');
  assert.ok(breakdown.filters.some((f) => f.includes('WZ')));
  assert.ok(breakdown.filters.some((f) => f.includes('Wacek')));
  assert.ok(breakdown.uiBlockCodes.includes('CUTOUT_GALLERY'));
  assert.ok(
    breakdown.uiBlockCodes.indexOf('CUTOUT_GALLERY') <
      breakdown.uiBlockCodes.indexOf('DATA_TABLE')
  );
  assert.ok(breakdown.jsonFields.includes('fizycznePodpisy[]'));

  // Even if the router builds SEARCH_DOCUMENTS with preferredView: 'CUTOUT_GALLERY', CUTOUT_GALLERY must precede DATA_TABLE!
  const docGalleryFn: WorkspaceFunction = {
    ...wzGalleryFn,
    id: 'fn_doc_gallery',
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      docTypes: ['WZ'],
      signerQuery: 'Wacek',
      preferredView: 'CUTOUT_GALLERY',
    },
  };
  const blocks = resolveUiBlocksForFunction(docGalleryFn);
  const types = blocks.map((b) => b.type);
  assert.ok(types.includes('CUTOUT_GALLERY'));
  assert.ok(types.indexOf('CUTOUT_GALLERY') < types.indexOf('DATA_TABLE'));
});

test('Puzzle/Icon desktop engine packs 3x3 icons, toggles tileMode, and toggles module presence per user', () => {
  const packed = ensureWidgetGridRects(getDefaultOsWidgetsForRole('SZEF'));
  const appTiles = packed.filter((w) => w.kind.startsWith('APP_'));
  assert.equal(appTiles.length, 8);
  assert.equal(appTiles[0].gridRect.w, 3);
  assert.equal(appTiles[0].gridRect.h, 3);
  assert.equal(appTiles[1].gridRect.x, 3);
  assert.equal(appTiles[4].gridRect.x, 0);
  assert.equal(appTiles[4].gridRect.y, 3);

  const toggled = toggleWidgetTileMode(packed, appTiles[0].id);
  assert.equal(toggled[0].tileMode, 'EXPANDED');
  assert.equal(toggled[0].gridRect?.w, 6);

  const withoutDb = setWidgetPresenceOnDesktop(packed, 'APP_DATABASE', false);
  assert.equal(withoutDb.some((w) => w.kind === 'APP_DATABASE'), false);

  const withDbAgain = setWidgetPresenceOnDesktop(withoutDb, 'APP_DATABASE', true);
  assert.equal(withDbAgain.some((w) => w.kind === 'APP_DATABASE'), true);
});

test('getDefaultOsPagesForRole separates Pracownicy i Ustawienia from Kartoteki i OCR and applies role defaults', () => {
  const szefPages = getDefaultOsPagesForRole('SZEF');
  assert.equal(szefPages.length, 9);
  assert.deepEqual(
    szefPages.map((p) => p.name),
    [
      'Wgrywanie i Potok',
      'Dokumenty i Obieg',
      'Budowy i Zasady',
      'Rozliczenia',
      'Dyrekcja',
      'Koszty i Raporty',
      'Kartoteki i OCR',
      'Messenger',
      'Pracownicy i Ustawienia',
    ]
  );
  const registryPage = szefPages.find((p) => p.id === 'page_registry');
  assert.ok(registryPage);
  assert.equal(registryPage.widgets.some((w) => w.kind === 'APP_EMPLOYEES'), false);
  assert.ok(registryPage.widgets.some((w) => w.kind === 'APP_TEMPLATES'));

  const biuroPages = getDefaultOsPagesForRole('BIURO');
  assert.equal(biuroPages.length, 8);
  assert.equal(biuroPages.some((p) => p.id === 'page_staff_settings'), false);
  assert.equal(biuroPages[3].id, 'page_settlements');
  assert.equal(biuroPages[4].id, 'page_director');
  assert.equal(biuroPages[6].id, 'page_registry');
  assert.equal(biuroPages[7].id, 'page_messenger');

  const kierPages = getDefaultOsPagesForRole('KIEROWNIK');
  assert.equal(kierPages.length, 4);
  assert.deepEqual(
    kierPages.map((p) => p.id),
    ['page_ingest', 'page_documents', 'page_sites', 'page_messenger']
  );

  const zaopPages = getDefaultOsPagesForRole('ZAOPATRZENIE');
  assert.equal(zaopPages.length, 2);
  assert.deepEqual(
    zaopPages.map((p) => p.id),
    ['page_ingest', 'page_messenger']
  );
});

test('filterVisiblePagesForViewer hides disabled and empty desktops while multi-role union enables combined pages', () => {
  const multiPages = buildDefaultPagesForOsRoles(['KIEROWCA', 'MAGAZYNIER', 'ADMIN']);
  assert.equal(multiPages.length, 9);
  assert.equal(multiPages.every((p) => p.enabled === true), true);

  const toggled = multiPages.map((p) =>
    p.id === 'page_analytics' || p.id === 'page_registry' ? { ...p, enabled: false } : p
  );
  const driverPerms = getDefaultPermissionsForRole('ZAOPATRZENIE');
  const visible = filterVisiblePagesForViewer(toggled, driverPerms, false);
  assert.equal(visible.some((p) => p.id === 'page_analytics'), false);
  assert.equal(visible.some((p) => p.id === 'page_registry'), false);
  assert.equal(visible.some((p) => p.id === 'page_staff_settings'), false); // lacks canManagePermissions
  assert.equal(visible.some((p) => p.id === 'page_ingest'), true);
  assert.equal(visible.some((p) => p.id === 'page_messenger'), true);

  // Admin in edit mode still sees disabled pages
  const adminEditView = filterVisiblePagesForViewer(toggled, getDefaultPermissionsForRole('SZEF'), true, undefined, true);
  assert.equal(adminEditView.length, 9);
});

test('resolveOsDesktopPages migrates v1 layouts to v2 and preserves CUSTOM_FUNCTION widgets on Koszty i Raporty', () => {
  const customFnWidget = {
    id: 'w_custom_ai_1',
    kind: 'CUSTOM_FUNCTION' as const,
    title: 'Moja analiza AI',
    colSpan: 2 as const,
    sortBy: 'date' as const,
    sortDir: 'desc' as const,
    customFunctionId: 'fn_custom_1',
    tileMode: 'EXPANDED' as const,
  };

  const migrated = resolveOsDesktopPages(
    {
      operatorId: 'u_szef',
      widgets: [],
      pages: [
        {
          id: 'legacy_daily',
          name: 'Rozliczanie\\',
          widgets: [customFnWidget],
        },
        {
          id: 'legacy_2',
          name: 'Rozliczanie',
          widgets: [customFnWidget],
        },
      ],
      permissions: getDefaultPermissionsForRole('SZEF'),
      updatedAtIso: '2026-12-01T00:00:00.000Z',
    },
    'SZEF'
  );

  assert.equal(migrated.length, 9);
  assert.ok(migrated.some((p) => p.id === 'page_settlements'));
  assert.ok(migrated.some((p) => p.id === 'page_director'));
  assert.ok(migrated.some((p) => p.id === 'page_messenger'));
  assert.ok(migrated.some((p) => p.id === 'page_staff_settings'));
  const analyticsPage = migrated.find((p) => p.id === 'page_analytics');
  assert.ok(analyticsPage);
  const preserved = analyticsPage.widgets.filter((w) => w.kind === 'CUSTOM_FUNCTION');
  assert.equal(preserved.length, 1);
  assert.equal(preserved[0].customFunctionId, 'fn_custom_1');

  // Once layoutVersion is already v2, user's custom page arrangement is kept + auto-adds Settlements, Messenger & Staff for SZEF
  const v2CustomPages = [
    { id: 'my_custom', name: 'Mój pulpit', widgets: [] },
  ];
  const kept = resolveOsDesktopPages(
    {
      operatorId: 'u_szef',
      layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
      widgets: [],
      pages: v2CustomPages,
      permissions: getDefaultPermissionsForRole('SZEF'),
      updatedAtIso: '2026-12-19T00:00:00.000Z',
    },
    'SZEF'
  );
  assert.equal(kept.length, 5);
  assert.equal(kept[0].name, 'Mój pulpit');
  assert.equal(kept[1].id, 'page_settlements');
  assert.equal(kept[2].id, 'page_director');
  assert.equal(kept[3].id, 'page_messenger');
  assert.equal(kept[4].id, 'page_staff_settings');
});

test('addWidgetInstanceToDesktop supports multi-instance configurable widgets and guards single-instance ones', () => {
  let list = addWidgetInstanceToDesktop([], 'INGEST_COUNTER_KPI', { datePreset: 'TODAY' }, 'Dziś');
  list = addWidgetInstanceToDesktop(list, 'INGEST_COUNTER_KPI', { datePreset: 'THIS_MONTH' }, 'Miesiąc');
  assert.equal(list.filter((w) => w.kind === 'INGEST_COUNTER_KPI').length, 2);
  assert.equal(list[0].settings?.datePreset, 'TODAY');
  assert.equal(list[1].settings?.datePreset, 'THIS_MONTH');

  list = addWidgetInstanceToDesktop(list, 'SITE_COSTS', { docTypes: ['WZ'] }, 'Koszty WZ');
  list = addWidgetInstanceToDesktop(list, 'SITE_COSTS', { docTypes: ['FAKTURA_VAT'] }, 'Koszty FV');
  assert.equal(list.filter((w) => w.kind === 'SITE_COSTS').length, 2);

  // Single-instance widget should NOT be duplicated
  list = addWidgetInstanceToDesktop(list, 'HERO_UPLOAD_DROPZONE');
  list = addWidgetInstanceToDesktop(list, 'HERO_UPLOAD_DROPZONE');
  assert.equal(list.filter((w) => w.kind === 'HERO_UPLOAD_DROPZONE').length, 1);
});

test('Etap 2: Koszty i Raporty strips duplicated approval/alert widgets and default pages fit single viewport', () => {
  const savedWithDuplicates = resolveOsDesktopPages(
    {
      operatorId: 'u_biuro',
      layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
      widgets: [],
      pages: [
        {
          id: 'page_analytics',
          name: 'Koszty i Raporty',
          enabled: true,
          widgets: [
            { id: 'w1', kind: 'SITE_COSTS', title: 'Koszty budów', colSpan: 1, sortBy: 'gross', sortDir: 'desc', tileMode: 'EXPANDED' },
            { id: 'w2', kind: 'SUPPLIER_COSTS', title: 'Dostawcy', colSpan: 1, sortBy: 'gross', sortDir: 'desc', tileMode: 'EXPANDED' },
            { id: 'w3', kind: 'APPROVAL_CORRECTIONS', title: 'Podpisy', colSpan: 2, sortBy: 'date', sortDir: 'desc', tileMode: 'EXPANDED' },
            { id: 'w4', kind: 'SIGNATURE_APPROVALS', title: 'Weryfikacja podpisów', colSpan: 1, sortBy: 'date', sortDir: 'desc', tileMode: 'EXPANDED' },
            { id: 'w5', kind: 'RULE_ALERTS', title: 'Alerty', colSpan: 1, sortBy: 'date', sortDir: 'desc', tileMode: 'EXPANDED' },
            { id: 'w6', kind: 'CUSTOM_FUNCTION', title: 'Moja funkcja AI', colSpan: 2, sortBy: 'date', sortDir: 'desc', customFunctionId: 'fn_1', tileMode: 'EXPANDED' },
          ],
        },
      ],
      permissions: getDefaultPermissionsForRole('BIURO'),
      updatedAtIso: '2026-12-22T00:00:00.000Z',
    },
    'BIURO'
  );

  const analyticsPage = savedWithDuplicates.find((p) => p.id === 'page_analytics');
  assert.ok(analyticsPage);
  assert.deepEqual(
    analyticsPage.widgets.map((w) => w.kind),
    ['SITE_COSTS', 'SUPPLIER_COSTS', 'CUSTOM_FUNCTION']
  );

  const szefPages = getDefaultOsPagesForRole('SZEF');
  const ingest = szefPages.find((p) => p.id === 'page_ingest');
  assert.ok(ingest);
  assert.equal(ingest.widgets.find((w) => w.kind === 'MOBILE_TASK_MONITOR')?.colSpan, 1);
  assert.equal(ingest.widgets.find((w) => w.kind === 'OCR_EXCEPTIONS_QUEUE')?.colSpan, 1);

  const docs = szefPages.find((p) => p.id === 'page_documents');
  assert.ok(docs);
  assert.equal(docs.widgets.some((w) => w.kind === 'LIVE_QUEUES_BAR'), false);
  assert.equal(docs.widgets.find((w) => w.kind === 'APP_DOCUMENT_EXPLORER')?.tileMode, 'EXPANDED');
  assert.equal(docs.widgets.find((w) => w.kind === 'ITEM_CATALOG')?.tileMode, 'ICON');
  assert.equal(docs.widgets.find((w) => w.kind === 'SIGNATURE_APPROVALS')?.tileMode, 'ICON');
});


