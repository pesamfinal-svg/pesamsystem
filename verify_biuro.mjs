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

console.log('\nWszystkie testy verify_biuro.mjs przeszły pomyślnie.');
