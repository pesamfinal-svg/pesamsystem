import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

function loadTsModule(relPath, mocks = {}) {
  const absPath = path.join(rootDir, relPath);
  const source = fs.readFileSync(absPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (mocks[spec]) return mocks[spec];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const resolved = path.resolve(path.dirname(absPath), spec);
      if (fs.existsSync(resolved + '.ts')) {
        return loadTsModule(path.relative(rootDir, resolved + '.ts'), mocks);
      }
    }
    if (spec.startsWith('@/')) {
      const mapped = path.join('src', spec.slice(2));
      if (fs.existsSync(path.join(rootDir, mapped + '.ts'))) {
        return loadTsModule(mapped + '.ts', mocks);
      }
      return {};
    }
    return require(spec);
  };
  const fn = new Function('require', 'module', 'exports', outputText);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

const reconciler = loadTsModule('src/lib/biuro/normalization/ksef-reconciler.ts');
const { isDeliveryCompatibleWithInvoiceSite, scoreProductNameMatch } = reconciler;

// 1. Test FA/3058: WZ z "TC" (wspólni kandydaci lub brak target_site_id) oraz WZ z "STOMIL SOŁTYS" (UNMATCHED)
{
  const wzTcWithCandidate = {
    reconciliation_id: 'WZ-TC-1',
    parties: {
      target_site_id: null,
      target_site: 'TC',
      site_match_status: 'AMBIGUOUS',
      site_candidates: [
        { id: 'site-tc-1', name: 'TC Dębica' },
        { id: 'site-tc-2', name: 'TC Tarnów' },
      ],
    },
  };
  const resShared = isDeliveryCompatibleWithInvoiceSite(
    wzTcWithCandidate,
    'TC Dębica',
    ['site-tc-1']
  );
  assert.equal(resShared.compatible, true, 'WZ TC ze wspólnym kandydatem powinno być kompatybilne');
  assert.equal(resShared.isExactSiteMatch, false, 'WZ bez target_site_id nie powinno mieć isExactSiteMatch=true');

  const wzStomilUnmatched = {
    reconciliation_id: 'WZ-STOMIL-1',
    parties: {
      target_site_id: null,
      target_site: 'STOMIL SOŁTYS',
      site_match_status: 'UNMATCHED',
      site_candidates: [],
    },
  };
  const resUnmatched = isDeliveryCompatibleWithInvoiceSite(
    wzStomilUnmatched,
    'TC Dębica',
    ['site-tc-1']
  );
  assert.equal(resUnmatched.compatible, true, 'WZ UNMATCHED (STOMIL SOŁTYS) nie powinno być twardo blokowane');
  assert.equal(resUnmatched.isExactSiteMatch, false);

  const wzDifferentMatched = {
    reconciliation_id: 'WZ-OTHER-1',
    parties: {
      target_site_id: 'site-other-99',
      target_site: 'SIM RYGLICE',
      site_match_status: 'MATCHED',
      site_candidates: [{ id: 'site-other-99', name: 'SIM RYGLICE' }],
    },
  };
  const resMismatch = isDeliveryCompatibleWithInvoiceSite(
    wzDifferentMatched,
    'TC Dębica',
    ['site-tc-1']
  );
  assert.equal(resMismatch.compatible, false, 'WZ MATCHED do innej budowy powinno zostać odrzucone');
  console.log('✓ Test 1 (FA/3058: WZ TC + STOMIL SOŁTYS + rozłączny MATCHED) OK');
}

// 2. Test FA/3061: literówka OCR ŁAWKOMEC 175/70 <-> ŁAWKOWIEC 175/70
{
  const ocrMatch = scoreProductNameMatch('ŁAWKOMEC 175/70', 'ŁAWKOWIEC 175/70');
  assert.equal(ocrMatch.matched, true, 'ŁAWKOMEC 175/70 powinno dopasować się do ŁAWKOWIEC 175/70');
  assert.ok(ocrMatch.score > 400, `Oczekiwano wysokiego wyniku, otrzymano ${ocrMatch.score}`);

  const dimConflict = scoreProductNameMatch('ŁAWKOMEC 175/70', 'ŁAWKOWIEC 200/80');
  assert.equal(dimConflict.matched, false, 'Różne wymiary muszą nadal blokować dopasowanie');
  console.log(`✓ Test 2 (FA/3061: ŁAWKOMEC 175/70 <-> ŁAWKOWIEC 175/70, score=${ocrMatch.score}) OK`);
}

// 3. Test 3-stronicowego scalania z total_net: 0 na stronie QR + weryfikacja kodu route.ts
{
  const routeSrc = fs.readFileSync(
    path.join(rootDir, 'src/app/api/biuro/process-document/route.ts'),
    'utf8'
  );
  assert.ok(routeSrc.includes('resolveEffectiveTotalNet(payload)'), 'route.ts powinien używać resolveEffectiveTotalNet');
  assert.ok(routeSrc.includes('doc.totals.total_net > 0'), 'route.ts powinien ignorować total_net === 0 przy scalaniu');

  // Symulacja 3 stron: str.1 pozycje + total_net: 0, str.2 pozycje + total_net: 1250.50, str.3 QR z total_net: 0 i 0 pozycji
  const pages = [
    {
      document: { type: 'FAKTURA', number: 'FA/3056', is_continuation: false },
      items: [{ lp: 1, raw_name: 'Cement', quantity: 10, unit_price_net: 50, total_net: 500 }],
      totals: { total_net: 0, total_vat: 0, total_gross: 0, currency: 'PLN' },
    },
    {
      document: { type: 'FAKTURA', number: 'FA/3056', is_continuation: true },
      items: [{ lp: 1, raw_name: 'Stal', quantity: 5, unit_price_net: 150.10, total_net: 750.50 }],
      totals: { total_net: 1250.50, total_vat: 287.62, total_gross: 1538.12, currency: 'PLN' },
    },
    {
      document: { type: 'FAKTURA', number: 'FA/3056', ksef_id: 'KSEF-QR-123', is_continuation: false },
      items: [],
      totals: { total_net: 0, total_vat: 0, total_gross: 0, currency: 'PLN' },
    },
  ];

  const mergedDocs = [];
  const byDocKey = new Map();
  for (const doc of pages) {
    const docNo = (doc.document?.number || '').trim().toUpperCase();
    const docType = doc.document?.type || 'WZ';
    const key = docNo ? `${docType}::${docNo}` : '';
    const hasItems = (doc.items?.length || 0) > 0;
    const hasTotals =
      (doc.totals?.total_net !== null && doc.totals?.total_net !== undefined && doc.totals.total_net > 0) ||
      (doc.totals?.total_gross !== null && doc.totals?.total_gross !== undefined && doc.totals.total_gross > 0);
    if (!hasItems && !hasTotals) {
      if (mergedDocs.length > 0 && doc.document?.ksef_id && !mergedDocs[mergedDocs.length - 1].document.ksef_id) {
        mergedDocs[mergedDocs.length - 1].document.ksef_id = doc.document.ksef_id;
      }
      continue;
    }
    const targetDoc = key && byDocKey.has(key) ? byDocKey.get(key) : null;
    if (targetDoc) {
      if (hasItems) {
        const offset = targetDoc.items.length;
        targetDoc.items.push(...doc.items.map((it, i) => ({ ...it, lp: offset + i + 1 })));
      }
      if (doc.totals) {
        if (doc.totals.total_net !== null && doc.totals.total_net !== undefined && doc.totals.total_net > 0) {
          targetDoc.totals.total_net = doc.totals.total_net;
        }
        if (doc.totals.total_vat !== null && doc.totals.total_vat !== undefined && doc.totals.total_vat > 0) {
          targetDoc.totals.total_vat = doc.totals.total_vat;
        }
        if (doc.totals.total_gross !== null && doc.totals.total_gross !== undefined && doc.totals.total_gross > 0) {
          targetDoc.totals.total_gross = doc.totals.total_gross;
        }
      }
    } else {
      const cloned = structuredClone(doc);
      mergedDocs.push(cloned);
      if (key) byDocKey.set(key, cloned);
    }
  }

  assert.equal(mergedDocs.length, 1);
  assert.equal(mergedDocs[0].items.length, 2);
  assert.equal(mergedDocs[0].totals.total_net, 1250.50, 'Strona QR z total_net=0 nie może nadpisać sumy 1250.50');
  assert.equal(mergedDocs[0].document.ksef_id, 'KSEF-QR-123', 'ksef_id ze strony QR powinno zostać zachowane');
  console.log('✓ Test 3 (3-stronicowe scalanie z total_net: 0 na stronie QR) OK');
}

// 4. Test Części O: matchSiteFromHint (odmiany, przedrostki, literówki, krótkie kody AMBIGUOUS, aliasy)
{
  const siteMatcher = loadTsModule('src/lib/biuro/site-matcher.ts');
  const { matchSiteFromHint } = siteMatcher;

  const sites = [
    { id: 'SITE_MAG', name: 'MAGAZYN' },
    { id: 'SITE_TUCHOW', name: 'CZP TUCHÓW' },
    { id: 'SITE_RYG', name: 'SIM RYGLICE' },
    { id: 'SITE_TC_1', name: 'TC DĘBICA H400 ŚCIANA' },
    { id: 'SITE_TC_2', name: 'TC DĘBICA H200 DACH' },
  ];

  const magExact = matchSiteFromHint('MAGAZYN', sites);
  assert.equal(magExact.status, 'MATCHED');
  assert.equal(magExact.matchedSiteName, 'MAGAZYN');
  assert.equal(magExact.confidence, 100);

  const magPrep = matchSiteFromHint('na Magazyn', sites);
  assert.equal(magPrep.status, 'MATCHED');
  assert.equal(magPrep.matchedSiteName, 'MAGAZYN');
  assert.ok((magPrep.confidence || 0) >= 85);

  const tuchowPrefix = matchSiteFromHint('Budowa Tuchów', sites);
  assert.equal(tuchowPrefix.status, 'MATCHED');
  assert.equal(tuchowPrefix.matchedSiteName, 'CZP TUCHÓW');
  assert.ok((tuchowPrefix.confidence || 0) >= 85);

  const tuchowInflected = matchSiteFromHint('na Tuchowa', sites);
  assert.equal(tuchowInflected.status, 'MATCHED');
  assert.equal(tuchowInflected.matchedSiteName, 'CZP TUCHÓW');
  assert.ok((tuchowInflected.confidence || 0) >= 85);

  const rygTypo = matchSiteFromHint('na Ryglce', sites);
  assert.equal(rygTypo.status, 'MATCHED');
  assert.equal(rygTypo.matchedSiteName, 'SIM RYGLICE');
  assert.ok((rygTypo.confidence || 0) < 75, `Oczekiwano confidence < 75, otrzymano ${rygTypo.confidence}`);
  assert.equal(rygTypo.match_method, 'FUZZY_TYPO');

  const tcAmbiguous = matchSiteFromHint('TC', sites);
  assert.equal(tcAmbiguous.status, 'AMBIGUOUS');
  assert.equal(tcAmbiguous.candidates.length, 2);

  const stomilAlias = matchSiteFromHint('STOMIL SOŁTYS', sites, [
    {
      id: 'STOMIL_SOLTYS',
      raw_hint: 'STOMIL SOŁTYS',
      canonical_hint: 'STOMIL SOLTYS',
      target_site_id: 'SITE_TC_1',
      target_site_name: 'TC DĘBICA H400 ŚCIANA',
    },
  ]);
  assert.equal(stomilAlias.status, 'MATCHED');
  assert.equal(stomilAlias.matchedSiteName, 'TC DĘBICA H400 ŚCIANA');
  assert.equal(stomilAlias.match_method, 'ALIAS');

  console.log('✓ Test 4 (matchSiteFromHint: MAGAZYN, odmiany, literówka Ryglce, TC AMBIGUOUS, alias STOMIL SOŁTYS) OK');
}

// 5. Test okna czasowego ±2 dni dla nagrań kierowcy (WZ + faktury KSeF bez WZ)
{
  const matcher = loadTsModule('src/lib/biuro/normalization/driver-note-matcher.ts');
  const { isCalendarDateInWindow, isDriverNoteInDateWindow, findBestDriverNoteForWz } = matcher;
  const { KSeFReconciler } = reconciler;

  // 5a. Test granic kalendarzowych -2d, +2d, -3d, +5d
  assert.equal(isCalendarDateInWindow('2026-11-23', '2026-11-25', 2), true, 'Nagranie -2d powinno pasować');
  assert.equal(isCalendarDateInWindow('2026-11-27', '2026-11-25', 2), true, 'Nagranie +2d powinno pasować');
  assert.equal(isCalendarDateInWindow('2026-11-22', '2026-11-25', 2), false, 'Nagranie -3d powinno być odrzucone');
  assert.equal(isCalendarDateInWindow('2026-11-30', '2026-11-25', 2), false, 'Nagranie +5d powinno być odrzucone');

  assert.equal(
    isDriverNoteInDateWindow({ event_date: '2026-11-25', created_at_iso: '2026-12-04T20:00:00Z' }, '2026-11-25', 2),
    true,
    'event_date powinno mieć priorytet nad created_at_iso'
  );

  // 5b. Test WZ z niejednoznacznym TC + nagranie kierowcy z 2026-11-25 (WZP/1653/2026/D)
  const activeSites = [
    { id: 'SITE_TC_1', name: 'TC DĘBICA H400 ŚCIANA' },
    { id: 'SITE_TC_2', name: 'TC DĘBICA H200 DACH' },
    { id: 'SITE_TUCHOW', name: 'CZP TUCHÓW' },
  ];
  const note25 = {
    id: 'note-25',
    wz_ref: 'WZ_PENDING',
    purchase_mode: 'WZ_DELIVERY',
    raw_text: '2 pozycje, dwie pace hydrochłonne',
    declared_line_count: 2,
    vendor_hint: 'Ogrodnik Ruciak',
    site_id: 'SITE_TC_1',
    site_hint: 'TC DĘBICA H400 ŚCIANA',
    event_date: '2026-11-25',
    created_at_iso: '2026-12-04T18:00:00Z',
    items: [{ name: 'paca hydrochłonna', quantity: 2, unit: 'szt' }],
  };
  const noteOutOfWindow = {
    ...note25,
    id: 'note-01',
    event_date: '2026-11-01',
  };

  const wzMatchOk = findBestDriverNoteForWz({
    wzNumber: 'WZP/1653/2026/D',
    documentDate: '2026-11-25',
    vendorName: 'OGRODNIK RUCIAK SP. J.',
    siteMatchStatus: 'AMBIGUOUS',
    siteCandidates: [
      { id: 'SITE_TC_1', name: 'TC DĘBICA H400 ŚCIANA' },
      { id: 'SITE_TC_2', name: 'TC DĘBICA H200 DACH' },
    ],
    items: [
      { lp: 1, name: 'PACA HYDROCHŁONNA 280X140', quantity: 2, unit: 'szt', total_net: 120 },
      { lp: 2, name: 'KLEJ MONTAŻOWY', quantity: 1, unit: 'szt', total_net: 35 },
    ],
    driverNotes: [noteOutOfWindow, note25],
    activeSites,
  });
  assert.ok(wzMatchOk, 'WZ z 2026-11-25 powinno znaleźć nagranie z 2026-11-25');
  assert.equal(wzMatchOk.note.id, 'note-25');
  assert.equal(wzMatchOk.resolvedSite?.siteId, 'SITE_TC_1');
  assert.equal(wzMatchOk.verification.is_physically_confirmed, true);

  const wzOtherDate = findBestDriverNoteForWz({
    wzNumber: 'WZP/1583/2026/D',
    documentDate: '2026-11-09',
    vendorName: 'OGRODNIK RUCIAK SP. J.',
    items: [
      { lp: 1, name: 'PACA HYDROCHŁONNA 280X140', quantity: 2, unit: 'szt', total_net: 120 },
      { lp: 2, name: 'KLEJ MONTAŻOWY', quantity: 1, unit: 'szt', total_net: 35 },
    ],
    driverNotes: [note25],
    activeSites,
  });
  assert.equal(wzOtherDate, null, 'WZ z 2026-11-09 nie może dostać nagrania z 2026-11-25 (poza oknem ±2 dni)');

  // 5c. Test KSeFReconciler (faktura Brico bez WZ z 2026-12-03)
  const bricoInvoice = {
    invoice_number: 'FA/BRICO/2026/001',
    invoice_date: '2026-12-03',
    vendor_nip: '5250000000',
    vendor_name: 'BRICOMAN POLSKA',
    target_site_hint: 'CZP TUCHÓW',
    site_candidate_ids: ['SITE_TUCHOW'],
    items: [
      { name: 'PŁYTA OSB 22MM', quantity: 10, unit: 'szt', unit_price_net: 80, total_net: 800 },
    ],
    total_net: 800,
  };
  const bricoNoteOk = {
    id: 'brico-note-ok',
    wz_ref: 'DIRECT_KSEF',
    purchase_mode: 'DIRECT_KSEF',
    raw_text: '3 pozycje, w tym 10 płyt OSB, faktura na KSeF',
    vendor_hint: 'Bricoman',
    site_id: 'SITE_TUCHOW',
    site_hint: 'CZP TUCHÓW',
    event_date: '2026-12-03',
    created_at_iso: '2026-12-04T19:00:00Z',
    items: [{ name: 'płyt OSB', quantity: 10, unit: 'szt' }],
  };
  const bricoNoteStale = {
    ...bricoNoteOk,
    id: 'brico-note-stale',
    event_date: '2026-11-28', // 5 dni przed 2026-12-03 -> poza oknem ±2 dni
  };

  const resBricoOk = KSeFReconciler.reconcileInvoice({
    ksefInvoice: bricoInvoice,
    deliveries: [],
    driverNotes: [bricoNoteOk],
  });
  assert.equal(resBricoOk.overall_status, 'DIRECT_INVOICE_VOICE_CONFIRMED');

  const resBricoStale = KSeFReconciler.reconcileInvoice({
    ksefInvoice: bricoInvoice,
    deliveries: [],
    driverNotes: [bricoNoteStale],
  });
  assert.equal(resBricoStale.overall_status, 'MISSING_WZ_ITEMS', 'Nagranie starsze o 5 dni nie może być powiązane z fakturą');

  console.log('✓ Test 5 (Okno czasowe ±2 dni dla WZ i faktur KSeF + doprecyzowanie TC) OK');
}

// 6. Test 6: Meldunek KSeF z kafelkiem "Bricoman / Brico", bez ilości i bez liczby pozycji + WZ bez ilości
{
  const { KSeFReconciler } = reconciler;
  const matcher = loadTsModule('src/lib/biuro/normalization/driver-note-matcher.ts');
  const { findBestDriverNoteForWz } = matcher;

  const bricoInvoiceMulti = {
    invoice_number: 'FA/BRICO/2026/001',
    invoice_date: '2026-12-04',
    vendor_nip: '5250000000',
    vendor_name: 'BRICOMAN POLSKA SP. Z O.O.',
    target_site_hint: null,
    site_candidate_ids: [],
    items: [
      { name: 'KOŁEK ROZPOROWY 8X60', quantity: 2, unit: 'opak', unit_price_net: 25, total_net: 50 },
      { name: 'PŁYTA OSB-3 18MM 2500X1250', quantity: 12, unit: 'szt', unit_price_net: 75, total_net: 900 },
      { name: 'PIANKA MONTAŻOWA 750ML', quantity: 4, unit: 'szt', unit_price_net: 22, total_net: 88 },
    ],
    total_net: 1038,
  };

  const bricoTileNote = {
    id: 'brico-tile-note-1',
    wz_ref: 'DIRECT_KSEF',
    purchase_mode: 'DIRECT_KSEF',
    raw_text: 'Kupiłem w Brico na budowę Tuchów, faktura KSeF, jakieś płyty OSB',
    vendor_hint: 'Bricoman / Brico',
    vendor_nip_hint: null,
    site_id: 'SITE_TUCHOW',
    site_hint: 'CZP TUCHÓW',
    event_date: '2026-12-03',
    declared_line_count: null,
    items: [{ name: 'płyty OSB', quantity: null, unit: null }],
  };

  const resBricoTile = KSeFReconciler.reconcileInvoice({
    ksefInvoice: bricoInvoiceMulti,
    deliveries: [],
    driverNotes: [bricoTileNote],
  });

  assert.equal(
    resBricoTile.overall_status,
    'DIRECT_INVOICE_VOICE_CONFIRMED',
    'Kafelek "Bricoman / Brico" + płyty OSB (quantity: null) powinno sparować fakturę BRICOMAN POLSKA SP. Z O.O.'
  );
  assert.equal(resBricoTile.target_site, 'CZP TUCHÓW');
  assert.equal(resBricoTile.target_site_id, 'SITE_TUCHOW');

  // Dodatkowo: WZ z towarem bez ilości (quantity: null) + przekroczona liczba pozycji (nie może odrzucić!)
  const wzNoQtyMatch = findBestDriverNoteForWz({
    wzNumber: 'WZP/9999/2026',
    documentDate: '2026-12-04',
    vendorName: 'BRICOMAN POLSKA SP. Z O.O.',
    items: [
      { lp: 1, name: 'PŁYTA OSB-3 18MM', quantity: 12, unit: 'szt', total_net: 900 },
      { lp: 2, name: 'WKRĘTY DO DREWNA', quantity: 5, unit: 'opak', total_net: 100 },
      { lp: 3, name: 'PIANKA MONTAŻOWA', quantity: 3, unit: 'szt', total_net: 66 },
      { lp: 4, name: 'TAŚMA MALARSKA', quantity: 2, unit: 'szt', total_net: 24 },
    ],
    driverNotes: [
      {
        id: 'wz-note-no-qty',
        wz_ref: 'WZ_PENDING',
        purchase_mode: 'WZ_DELIVERY',
        raw_text: 'Brico na Tuchów, płyty OSB, chyba 1 pozycja',
        declared_line_count: 1,
        vendor_hint: 'Bricoman / Brico',
        site_id: 'SITE_TUCHOW',
        site_hint: 'CZP TUCHÓW',
        event_date: '2026-12-03',
        items: [{ name: 'płyty OSB', quantity: null, unit: null }],
      },
    ],
    activeSites: [{ id: 'SITE_TUCHOW', name: 'CZP TUCHÓW' }],
  });

  assert.ok(wzNoQtyMatch, 'WZ z towarem bez ilości i z przekroczoną liczbą pozycji musi zostać powiązane');
  assert.equal(wzNoQtyMatch.verification.is_physically_confirmed, true);
  assert.equal(wzNoQtyMatch.verification.line_count_matched, false);

  console.log('✓ Test 6 (KSeF "Bricoman / Brico" bez ilości i liczby pozycji + WZ bez ilości) OK');
}

console.log('\nWszystkie testy verify_biuro.mjs przeszły pomyślnie.');
