import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateSiteAuditDeterministically,
  executeSiteDataRetriever,
  validateAndNormalizeSkillSpec,
} from './siteAuditSkills';
import {
  evaluateSitePurchaseRules,
  formatCategoryFullLabel,
  formatCategoryLabelsDeduplicated,
} from './categoryCatalog';
import type { ConstructionSite, IncomingDocumentRecord } from './types';

function makeDoc(opts: {
  id: string;
  site: string;
  date: string;
  docType?: 'WZ' | 'FAKTURA_VAT';
  net: number;
  gross: number;
  productName: string;
  unitNetPrice: number;
}): IncomingDocumentRecord {
  return {
    meta: {
      documentId: opts.id,
      processedAtIso: `${opts.date}T10:00:00.000Z`,
      templateId: 'tpl_test',
      templateName: 'Test',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'economical',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '1234567890',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: 'Hurtownia ABC', nip: '1234567890' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: opts.docType ?? 'WZ',
      numer: `DOC/${opts.id}`,
      dataWystawienia: opts.date,
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          'Nazwa towaru': opts.productName,
          'Ilość': 2,
          'jm.': 'szt.',
          'Cena jedn. netto': opts.unitNetPrice,
          'Wartość netto': opts.net,
          'Wartość brutto': opts.gross,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: {
      razemNetto: opts.net,
      razemVat: opts.gross - opts.net,
      razemBrutto: opts.gross,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 1,
      wszystkieTesty: 1,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    polaDodatkowe: {
      przypisanaBudowa: opts.site,
    },
  };
}

test('validateAndNormalizeSkillSpec rejects invalid enums and clamps maxRows', () => {
  const bad = validateAndNormalizeSkillSpec(
    {
      name: 'Zły skill',
      querySpec: { datePreset: 'FOREVER', projection: 'ALL_FIELDS' },
      evaluation: { kind: 'EXEC_JS' },
    },
    'site_1',
    'Kielce przychodnia'
  );
  assert.equal(bad.ok, false);

  const missingThreshold = validateAndNormalizeSkillSpec(
    {
      name: 'Brak limitu',
      querySpec: { datePreset: 'THIS_MONTH', projection: 'SUMMARY_ONLY' },
      evaluation: { kind: 'MAX_TOTAL_NET' },
    },
    'site_1',
    'Kielce przychodnia'
  );
  assert.equal(missingThreshold.ok, false);

  const ok = validateAndNormalizeSkillSpec(
    {
      name: 'Limit paliwa',
      naturalRuleText: 'Nie więcej niż 3000 zł netto w miesiącu',
      querySpec: {
        datePreset: 'THIS_MONTH',
        projection: 'SUMMARY_ONLY',
        maxRows: 9999,
        itemKeywords: ['paliwo', 'ON'],
      },
      evaluation: { kind: 'MAX_TOTAL_NET', thresholdPln: 3000 },
    },
    'site_1',
    'Kielce przychodnia'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.querySpec.maxRows, 120);
    assert.equal(ok.value.querySpec.siteName, 'Kielce przychodnia');
    assert.equal(ok.value.evaluation.thresholdPln, 3000);
  }
});

test('executeSiteDataRetriever filters in-memory by site, datePreset, itemKeywords and respects projections', () => {
  const nowMs = Date.parse('2026-12-19T12:00:00.000Z');
  const records = [
    makeDoc({
      id: 'd1',
      site: 'Kielce przychodnia',
      date: '2026-12-10',
      net: 1000,
      gross: 1230,
      productName: 'Wiertarka udarowa BOSCH',
      unitNetPrice: 500,
    }),
    makeDoc({
      id: 'd2',
      site: 'Kielce przychodnia',
      date: '2026-12-15',
      net: 2500,
      gross: 3075,
      productName: 'Styropian EPS 100',
      unitNetPrice: 1250,
    }),
    makeDoc({
      id: 'd3',
      site: 'Tarnów Towarowa',
      date: '2026-12-15',
      net: 900,
      gross: 1107,
      productName: 'Wiertarka testowa',
      unitNetPrice: 450,
    }),
  ];

  // SUMMARY_ONLY returns no headers/lineItems
  const summaryOut = executeSiteDataRetriever(
    records,
    {
      siteName: 'Kielce przychodnia',
      datePreset: 'THIS_MONTH',
      projection: 'SUMMARY_ONLY',
      maxRows: 10,
    },
    nowMs
  );
  assert.equal(summaryOut.matchedDocCount, 2);
  assert.equal(summaryOut.totalNet, 3500);
  assert.equal(summaryOut.headers, undefined);
  assert.equal(summaryOut.lineItems, undefined);

  // LINE_ITEMS with itemKeyword filters inside tabelaPozycji
  const kwOut = executeSiteDataRetriever(
    records,
    {
      siteName: 'Kielce przychodnia',
      datePreset: 'THIS_MONTH',
      itemKeywords: ['wiertarka'],
      projection: 'LINE_ITEMS',
      maxRows: 10,
    },
    nowMs
  );
  assert.equal(kwOut.matchedDocCount, 1);
  assert.equal(kwOut.matchedLineCount, 1);
  assert.equal(kwOut.totalNet, 1000);
  assert.equal(kwOut.lineItems?.[0].productName, 'Wiertarka udarowa BOSCH');
});

test('evaluateSiteAuditDeterministically handles MAX_TOTAL_NET, FORBID_ANY_MATCH, MAX_UNIT_PRICE and delegates SEMANTIC_CHECK_LITE', () => {
  const nowMs = Date.parse('2026-12-19T12:00:00.000Z');
  const records = [
    makeDoc({
      id: 'd1',
      site: 'Kielce przychodnia',
      date: '2026-12-10',
      net: 4000,
      gross: 4920,
      productName: 'Wiertarka udarowa',
      unitNetPrice: 2000,
    }),
  ];

  const out = executeSiteDataRetriever(
    records,
    {
      siteName: 'Kielce przychodnia',
      datePreset: 'THIS_MONTH',
      projection: 'LINE_ITEMS',
      maxRows: 10,
    },
    nowMs
  );

  const overLimit = evaluateSiteAuditDeterministically(
    out,
    { kind: 'MAX_TOTAL_NET', thresholdPln: 3000 },
    'Limit 3000 netto'
  );
  assert.ok(overLimit);
  assert.equal(overLimit.passed, false);
  assert.equal(overLimit.severity, 'VIOLATION');
  assert.equal(overLimit.engineUsed, 'DETERMINISTIC_DSL');

  const forbid = evaluateSiteAuditDeterministically(
    out,
    { kind: 'FORBID_ANY_MATCH' },
    'Zakaz elektronarzędzi'
  );
  assert.ok(forbid);
  assert.equal(forbid.passed, false);
  assert.equal(forbid.findings.length, 1);

  const unitOver = evaluateSiteAuditDeterministically(
    out,
    { kind: 'MAX_UNIT_PRICE', thresholdPln: 1500 },
    'Cena maks 1500'
  );
  assert.ok(unitOver);
  assert.equal(unitOver.passed, false);

  const semantic = evaluateSiteAuditDeterministically(
    out,
    { kind: 'SEMANTIC_CHECK_LITE', semanticQuestion: 'Czy to sensowny zakup?' },
    'Ocena AI'
  );
  assert.equal(semantic, null);
});

test('formatCategoryFullLabel supports whole department IDs and evaluateSitePurchaseRules matches whole department', () => {
  const deptLabel = formatCategoryFullLabel('01');
  assert.ok(deptLabel.startsWith('Cały dział: 01 '));
  assert.equal(deptLabel.includes('Nieprzypisane'), false);

  const deduped = formatCategoryLabelsDeduplicated(['01', '01', '02', '02']);
  assert.equal(deduped.length, 2);

  const site: ConstructionSite = {
    id: 'site_mag',
    name: 'MAGAZYN',
    aliases: [],
    purchaseRules: [
      {
        id: 'r1',
        naturalText: 'Blokuj dział 02',
        action: 'FORBID',
        targetCategoryIds: ['02'],
        keywords: [],
        reason: 'Zakaz dla całego działu 02',
        severity: 'BLOCK',
        active: true,
        createdAtIso: '2026-12-19T00:00:00.000Z',
      },
    ],
  };

  const doc = makeDoc({
    id: 'd_dept',
    site: 'MAGAZYN',
    date: '2026-12-19',
    net: 100,
    gross: 123,
    productName: 'Klej budowlany',
    unitNetPrice: 50,
  });
  doc.tabelaPozycji[0].klasyfikacja = {
    categoryId: '02.01',
    departmentId: '02',
    itemType: 'TOWAR',
    confidence: 0.9,
    source: 'CATALOG_EXACT',
  };

  const evaluated = evaluateSitePurchaseRules(doc.tabelaPozycji, site);
  assert.equal(evaluated.auditSummary.maNaruszenia, true);
  assert.equal(evaluated.auditSummary.liczbaBlokad, 1);
});

test('executeSiteDataRetriever matches DD.MM.YYYY and YYYY-MM-DD in monthKey and excludes unreadable dates', () => {
  const docPl = makeDoc({
    id: 'wzp_1669',
    site: 'MAGAZYN',
    date: '27.11.2026',
    net: 19.94,
    gross: 24.52,
    productName: 'PACA PCV 270MM',
    unitNetPrice: 9.97,
  });
  const docIso = makeDoc({
    id: 'wzp_1653',
    site: 'MAGAZYN',
    date: '2026-11-25',
    net: 31.68,
    gross: 38.96,
    productName: 'PACA PCV 270MM',
    unitNetPrice: 15.84,
  });
  const docBad = makeDoc({
    id: 'wzp_bad',
    site: 'MAGAZYN',
    date: 'nieczytelna',
    net: 100,
    gross: 123,
    productName: 'TEST',
    unitNetPrice: 100,
  });
  docBad.meta.processedAtIso = '2026-11-28T10:00:00.000Z';

  const out = executeSiteDataRetriever([docPl, docIso, docBad], {
    siteName: 'MAGAZYN',
    datePreset: 'ALL',
    monthKey: '2026-11',
    projection: 'HEADERS_ONLY',
    maxRows: 10,
  });

  assert.equal(out.matchedDocCount, 2);
  assert.deepEqual(
    out.headers?.map((h) => h.documentId).sort(),
    ['wzp_1653', 'wzp_1669']
  );
  assert.equal(out.headers?.find((h) => h.documentId === 'wzp_1669')?.issueDate, '2026-11-27');
  assert.equal(out.headers?.find((h) => h.documentId === 'wzp_1653')?.issueDate, '2026-11-25');

  const allOut = executeSiteDataRetriever([docBad], {
    siteName: 'MAGAZYN',
    datePreset: 'ALL',
    projection: 'HEADERS_ONLY',
    maxRows: 10,
  });
  assert.equal(allOut.matchedDocCount, 1);
  assert.equal(allOut.headers?.[0].issueDate, 'Data do sprawdzenia');
});
