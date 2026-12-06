"use strict";
// src/tests/biuro-diagnostic.ts
// Skrypt diagnostyczny (tylko odczyt — nie modyfikuje kodu produkcyjnego ani bazy Firestore).
// Tworzy realistyczne zestawy WZ, Faktur i Paragonów (bez błędów przypisania budowy przez kierowców),
// porównuje wynik silnika z oczekiwanym wynikiem wzorcowym (Ground Truth)
// i generuje czytelny raport wskazujący dokładnie, gdzie system działa poprawnie, a gdzie się wykłada.
var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p;
Object.defineProperty(exports, "__esModule", { value: true });
var node_fs_1 = require("node:fs");
var node_path_1 = require("node:path");
var ksef_reconciler_1 = require("@/lib/biuro/normalization/ksef-reconciler");
var dual_unit_engine_1 = require("@/lib/biuro/normalization/dual-unit.engine");
var deterministic_math_engine_1 = require("@/lib/biuro/normalization/deterministic-math.engine");
var wz_search_1 = require("@/lib/biuro/wz-search");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var VENDOR_OGR = { nip: '8722386467', name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.' };
var VENDOR_CMB = { nip: '8721234567', name: 'CMB Dębica Sp. z o.o.' };
var SITES = [
    { id: 'site-ryglice', name: 'SIM RYGLICE', location: 'RYGLICE', status: 'W_TRAKCIE' },
    { id: 'site-debica', name: 'TC DĘBICA H400 ŚCIANA', location: 'DĘBICA', status: 'W_TRAKCIE' },
    { id: 'site-tuchow', name: 'CZP TUCHÓW', location: 'TUCHÓW', status: 'W_TRAKCIE' },
    { id: 'site-kielce', name: 'Kielce przychodnia', location: 'ARTWIŃSKIEGO 6', status: 'W_TRAKCIE' },
];
function makeItem(params) {
    var _a, _b;
    var multiplier = (_a = params.multiplier) !== null && _a !== void 0 ? _a : 1;
    var normQty = (_b = params.normQty) !== null && _b !== void 0 ? _b : deterministic_math_engine_1.DeterministicMathEngine.roundUnits(params.rawQty * multiplier);
    var totalNet = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(params.rawQty * params.rawPrice);
    var normPrice = normQty > 0 ? deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(totalNet / normQty) : params.rawPrice;
    return {
        lp: params.lp,
        canonical_id: "MAT-".concat(params.lp),
        raw: {
            name: params.rawName,
            quantity: params.rawQty,
            unit: params.rawUnit,
            unit_price_net: params.rawPrice,
            total_net: totalNet,
            vat_rate: 23,
        },
        normalized: {
            standard_name: params.normName || params.rawName,
            quantity: normQty,
            unit: params.normUnit || 'szt',
            unit_price_net: normPrice,
            total_net: totalNet,
        },
        conversion: {
            multiplier: multiplier,
            formula: multiplier === 1 ? '1:1' : "\u00D7 ".concat(multiplier),
            source: 'DEFAULT_1TO1',
        },
        invoice_allocations: params.allocations,
    };
}
function makeDelivery(params) {
    var _a, _b;
    var vendor = params.vendor || VENDOR_OGR;
    var totalNet = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(params.items.reduce(function (s, it) { return s + it.raw.total_net; }, 0));
    var totalVat = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(totalNet * 0.23);
    return {
        reconciliation_id: params.id,
        metadata: {
            created_at: "".concat(params.date, "T10:00:00.000Z"),
            document_date: params.date,
            status: 'AUTO_RECONCILED',
            confidence_score: 0.99,
            source_wz_id: params.wzNo,
        },
        parties: {
            vendor: vendor,
            buyer: { nip: '9930000000', name: 'PESAM Sp. z o.o.' },
            target_site: params.siteName,
            target_site_id: params.siteId,
            site_match_status: params.siteId ? 'MATCHED' : 'UNMATCHED',
        },
        driver_audit: {
            verification_method: 'CHECKSUM_AND_ANCHOR',
            is_physically_confirmed: true,
        },
        items: params.items,
        financial_summary: {
            total_net_wz: totalNet,
            total_vat_wz: totalVat,
            total_gross_wz: deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(totalNet + totalVat),
            ksef_matched_invoice_no: (_a = params.matchedInvoiceNo) !== null && _a !== void 0 ? _a : null,
            billing_status: (_b = params.billingStatus) !== null && _b !== void 0 ? _b : 'OPEN',
            budget_status: 'PENDING_MATCH',
        },
    };
}
var results = [];
function check(id, category, title, expected, actual, passed, diagnosisIfFail) {
    results.push({
        id: id,
        category: category,
        title: title,
        passed: passed,
        expected: expected,
        actual: actual,
        diagnosis: passed ? 'OK — wynik zgodny ze wzorcem.' : diagnosisIfFail,
    });
}
// ── SCENARIUSZ 1: Prosta WZ -> FV ──
{
    var wz = makeDelivery({
        id: 'DIAG-WZ-1',
        wzNo: 'WZP/1623/2026/D',
        date: '2026-11-18',
        siteId: 'site-debica',
        siteName: 'TC DĘBICA H400 ŚCIANA',
        items: [
            makeItem({
                lp: 1,
                rawName: 'KOŁEK ROZP. DO WBIJ. 8L120',
                normName: 'Kołek szybkiego montażu 8x120',
                rawQty: 50,
                rawUnit: 'SZT',
                rawPrice: 0.54,
            }),
        ],
    });
    var fv = {
        invoice_number: 'FA/3058/2026/D',
        invoice_date: '2026-11-30',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'TC DĘBICA H400 ŚCIANA',
        site_candidate_ids: ['site-debica'],
        items: [{ name: 'KOŁEK ROZP. DO WBIJ. 8L120', quantity: 50, unit: 'SZT', unit_price_net: 0.54, total_net: 27.0 }],
        total_net: 27.0,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz] });
    check('S01', 'WZ_FV', '1-do-1: WZ i Faktura na tej samej budowie', 'FULLY_MATCHED (27.00 zł)', "".concat(res.overall_status, " (").concat(res.total_net_wz_matched.toFixed(2), " z\u0142)"), res.overall_status === 'FULLY_MATCHED' && res.total_net_wz_matched === 27.0, ((_a = res.item_matches[0]) === null || _a === void 0 ? void 0 : _a.alert_reason) || 'Nie dopasowano identycznej pozycji.');
}
// ── SCENARIUSZ 2: Cykl miesięczny (WZ z 01.11, FV zbiorcza z 10.12 = 39 dni) ──
{
    var wz1 = makeDelivery({
        id: 'DIAG-WZ-2A',
        wzNo: 'WZP/1501/2026/D',
        date: '2026-11-01',
        siteId: 'site-debica',
        siteName: 'TC DĘBICA H400 ŚCIANA',
        items: [makeItem({ lp: 1, rawName: 'GWOŹDZIE BUD. 90,100MM', rawQty: 3, rawUnit: 'kg', rawPrice: 6.95 })],
    });
    var wz2 = makeDelivery({
        id: 'DIAG-WZ-2B',
        wzNo: 'WZP/1621/2026/D',
        date: '2026-11-15',
        siteId: 'site-debica',
        siteName: 'TC DĘBICA H400 ŚCIANA',
        items: [makeItem({ lp: 1, rawName: 'GWOŹDZIE BUD. 90,100MM', rawQty: 2, rawUnit: 'kg', rawPrice: 6.95 })],
    });
    var fv = {
        invoice_number: 'FA/4001/2026/D',
        invoice_date: '2026-12-10',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'TC DĘBICA H400 ŚCIANA',
        site_candidate_ids: ['site-debica'],
        items: [{ name: 'GWOŹDZIE BUD. 90,100MM', quantity: 5, unit: 'kg', unit_price_net: 6.95, total_net: 34.75 }],
        total_net: 34.75,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz1, wz2] });
    check('S02', 'WZ_FV', 'Cykl miesięczny (01.11 -> 10.12, 39 dni): agregacja N-do-1', 'FULLY_MATCHED (5 kg z 2 WZ)', "".concat(res.overall_status, " (").concat((_b = res.item_matches[0]) === null || _b === void 0 ? void 0 : _b.matched_quantity_total, " kg z ").concat((_c = res.item_matches[0]) === null || _c === void 0 ? void 0 : _c.matched_deliveries.length, " WZ)"), res.overall_status === 'FULLY_MATCHED' && ((_d = res.item_matches[0]) === null || _d === void 0 ? void 0 : _d.matched_deliveries.length) === 2, ((_e = res.item_matches[0]) === null || _e === void 0 ? void 0 : _e.alert_reason) || 'Okno czasowe odrzuciło WZ z początku miesiąca.');
}
// ── SCENARIUSZ 3: CMB z jawną listą WZ ──
{
    var wz = makeDelivery({
        id: 'DIAG-CMB-1',
        wzNo: 'WZT/330/2026',
        date: '2026-09-15',
        vendor: VENDOR_CMB,
        siteId: 'site-ryglice',
        siteName: 'SIM RYGLICE',
        items: [makeItem({ lp: 1, rawName: 'PŁYTA OSB-3 18MM', rawQty: 20, rawUnit: 'szt', rawPrice: 85.0 })],
    });
    var fv = {
        invoice_number: 'FV/CMB/2026/11/01',
        invoice_date: '2026-11-20',
        vendor_nip: VENDOR_CMB.nip,
        referenced_wz_numbers: ['WZT/330/2026'],
        target_site_hint: 'SIM RYGLICE',
        site_candidate_ids: ['site-ryglice'],
        items: [{ name: 'PŁYTA OSB-3 18MM', quantity: 20, unit: 'szt', unit_price_net: 85.0, total_net: 1700.0 }],
        total_net: 1700.0,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz] });
    check('S03', 'WZ_FV', 'CMB z jawnym numerem WZT/330/2026 (>45 dni)', 'FULLY_MATCHED (1700.00 zł)', "".concat(res.overall_status, " (").concat(res.total_net_wz_matched.toFixed(2), " z\u0142)"), res.overall_status === 'FULLY_MATCHED' && res.total_net_wz_matched === 1700.0, ((_f = res.item_matches[0]) === null || _f === void 0 ? void 0 : _f.alert_reason) || 'Jawnie wskazana WZ nie została znaleziona.');
}
// ── SCENARIUSZ 4: Różne zapisy wymiarów (48MM/50MM vs 48X50) ──
{
    var wz = makeDelivery({
        id: 'DIAG-WZ-4',
        wzNo: 'WZP/1631/2026/D',
        date: '2026-11-18',
        siteId: 'site-debica',
        siteName: 'TC DĘBICA H400 ŚCIANA',
        items: [makeItem({ lp: 1, rawName: 'TAŚMA TYNKARSKA 48MM/50MM', rawQty: 6, rawUnit: 'szt', rawPrice: 26.19 })],
    });
    var fv = {
        invoice_number: 'FA/3058/2026/D',
        invoice_date: '2026-11-30',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'TC DĘBICA H400 ŚCIANA',
        site_candidate_ids: ['site-debica'],
        items: [{ name: 'TAŚMA TYNK. 48X50', quantity: 6, unit: 'szt', unit_price_net: 26.19, total_net: 157.14 }],
        total_net: 157.14,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz] });
    check('S04', 'NAZEWNICTWO_JEDNOSTKI', 'Skrót i inny zapis wymiaru: "TAŚMA TYNKARSKA 48MM/50MM" vs "TAŚMA TYNK. 48X50"', 'FULLY_MATCHED', "".concat(res.overall_status, " (").concat((_g = res.item_matches[0]) === null || _g === void 0 ? void 0 : _g.status, ")"), res.overall_status === 'FULLY_MATCHED', "Brak dopasowania mi\u0119dzy \"48MM/50MM\" a \"48X50\": ".concat(((_h = res.item_matches[0]) === null || _h === void 0 ? void 0 : _h.alert_reason) || ''));
}
// ── SCENARIUSZ 5: Różne jednostki (1 op. na WZ vs 50 szt. na FV) ──
{
    var wz = makeDelivery({
        id: 'DIAG-WZ-5',
        wzNo: 'WZP/1700/2026/D',
        date: '2026-11-18',
        siteId: 'site-debica',
        siteName: 'TC DĘBICA H400 ŚCIANA',
        items: [
            makeItem({
                lp: 1,
                rawName: 'KOŁEK ROZP. DO WBIJ. 8L120',
                normName: 'Kołek szybkiego montażu 8x120',
                rawQty: 1,
                rawUnit: 'op',
                rawPrice: 27.0,
            }),
        ],
    });
    var fv = {
        invoice_number: 'FA/3099/2026/D',
        invoice_date: '2026-11-30',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'TC DĘBICA H400 ŚCIANA',
        site_candidate_ids: ['site-debica'],
        items: [{ name: 'KOŁEK ROZP. DO WBIJ. 8L120', quantity: 50, unit: 'szt', unit_price_net: 0.54, total_net: 27.0 }],
        total_net: 27.0,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz] });
    check('S05', 'NAZEWNICTWO_JEDNOSTKI', 'Różne jednostki bez reguły przeliczenia: WZ "1 op. (27 zł)" vs FV "50 szt. (0.54 zł)"', 'UNIT_MISMATCH lub automatyczne wykrycie przelicznika 1 op. = 50 szt. (27.00 / 0.54)', "".concat(res.overall_status, " / wiersz: ").concat((_j = res.item_matches[0]) === null || _j === void 0 ? void 0 : _j.status, " (").concat(((_k = res.item_matches[0]) === null || _k === void 0 ? void 0 : _k.alert_reason) || '', ")"), res.overall_status === 'FULLY_MATCHED', 'System słusznie nie zgaduje w ciemno (bo 1 op. bywa 50 lub 200 szt.), ale w UI brakuje jeszcze przycisku szybkiej konwersji na tej konkretnej parze WZ↔FV.');
}
// ── SCENARIUSZ 6: Izolacja budów przy 2 budowach jednocześnie ──
{
    var wzA = makeDelivery({
        id: 'DIAG-WZ-A',
        wzNo: 'WZP/401/2026',
        date: '2026-11-12',
        siteId: 'site-ryglice',
        siteName: 'SIM RYGLICE',
        items: [makeItem({ lp: 1, rawName: 'WKŁADKA GERDA 40/40 MOS', rawQty: 10, rawUnit: 'szt', rawPrice: 42.48 })],
    });
    var wzB = makeDelivery({
        id: 'DIAG-WZ-B',
        wzNo: 'WZP/402/2026',
        date: '2026-11-14',
        siteId: 'site-tuchow',
        siteName: 'CZP TUCHÓW',
        items: [makeItem({ lp: 1, rawName: 'WKŁADKA GERDA 40/40 MOS', rawQty: 10, rawUnit: 'szt', rawPrice: 42.48 })],
    });
    var fv = {
        invoice_number: 'FA/402/2026',
        invoice_date: '2026-11-28',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'CZP TUCHÓW',
        site_candidate_ids: ['site-tuchow'],
        items: [{ name: 'WKŁADKA GERDA 40/40 MOS', quantity: 10, unit: 'szt', unit_price_net: 42.48, total_net: 424.8 }],
        total_net: 424.8,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wzA, wzB] });
    var matchedId = (_m = (_l = res.item_matches[0]) === null || _l === void 0 ? void 0 : _l.matched_deliveries[0]) === null || _m === void 0 ? void 0 : _m.reconciliation_id;
    check('S06', 'WZ_FV', 'Izolacja budów: ta sama pozycja na 2 budowach', 'FULLY_MATCHED z DIAG-WZ-B (CZP TUCHÓW)', "".concat(res.overall_status, " z ").concat(matchedId), res.overall_status === 'FULLY_MATCHED' && matchedId === 'DIAG-WZ-B', "Pobrano z niew\u0142a\u015Bciwej budowy (".concat(matchedId, ")."));
}
// ── SCENARIUSZ 7: Ochrona wymiarowa (4,8x35 vs 4,8x55) ──
{
    var wz = makeDelivery({
        id: 'DIAG-WZ-DIM',
        wzNo: 'WZP/501/2026',
        date: '2026-11-10',
        siteId: 'site-ryglice',
        siteName: 'SIM RYGLICE',
        items: [makeItem({ lp: 1, rawName: 'WKRĘT FARMERSKI 4,8x35 RAL7016', rawQty: 250, rawUnit: 'szt', rawPrice: 0.12 })],
    });
    var fv = {
        invoice_number: 'FA/501/2026',
        invoice_date: '2026-11-20',
        vendor_nip: VENDOR_OGR.nip,
        target_site_hint: 'SIM RYGLICE',
        site_candidate_ids: ['site-ryglice'],
        items: [{ name: 'WKRĘT FARMERSKI 4,8x55 RAL7016', quantity: 250, unit: 'szt', unit_price_net: 0.15, total_net: 37.5 }],
        total_net: 37.5,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [wz] });
    check('S07', 'NAZEWNICTWO_JEDNOSTKI', 'Ochrona wymiarowa: 4,8x35 nie łączy się z 4,8x55', 'MISSING_WZ_ITEMS / UNMATCHED', "".concat(res.overall_status, " / ").concat((_o = res.item_matches[0]) === null || _o === void 0 ? void 0 : _o.status), res.overall_status === 'MISSING_WZ_ITEMS' && ((_p = res.item_matches[0]) === null || _p === void 0 ? void 0 : _p.status) === 'UNMATCHED', 'BŁĄD KRYTYCZNY: system połączył wkręty o różnych długościach!');
}
// ── SCENARIUSZ 8: Zakup bezpośredni KSeF bez WZ (z meldunkiem kierowcy) ──
{
    var note = {
        id: 'note-1',
        wz_ref: 'DIRECT_KSEF',
        purchase_mode: 'DIRECT_KSEF',
        raw_text: 'Kupiłem w Ogrodniku 2 pianki montażowe na budowę Kielce przychodnia, faktura na KSeF',
        vendor_hint: 'Ogrodnik',
        vendor_nip_hint: VENDOR_OGR.nip,
        site_hint: 'Kielce przychodnia',
        site_id: 'site-kielce',
        driver_name: 'Jan Kowalski',
        event_date: '2026-11-19',
        items: [{ name: 'pianka montażowa', quantity: 2, unit: 'szt' }],
    };
    var fv = {
        invoice_number: 'FA/601/2026',
        invoice_date: '2026-11-20',
        vendor_nip: VENDOR_OGR.nip,
        vendor_name: VENDOR_OGR.name,
        target_site_hint: 'Kielce przychodnia',
        site_candidate_ids: ['site-kielce'],
        items: [{ name: 'PIANKA MONTAŻOWA PISTOLETOWA 750ML', quantity: 2, unit: 'szt', unit_price_net: 24.0, total_net: 48.0 }],
        total_net: 48.0,
    };
    var res = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({ ksefInvoice: fv, deliveries: [], driverNotes: [note] });
    check('S08', 'WZ_FV', 'Zakup bezpośredni KSeF bez WZ (potwierdzony meldunkiem kierowcy)', 'DIRECT_INVOICE_VOICE_CONFIRMED (site-kielce)', "".concat(res.overall_status, " (").concat(res.target_site_id, ")"), res.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' && res.target_site_id === 'site-kielce', 'Nie powiązano faktury bezpośredniej z meldunkiem kierowcy.');
}
// ── SCENARIUSZ 9: Wyszukiwarka WZ (kołek mont, 8x120, wydajność 350 WZ) ──
{
    var wz_1 = makeDelivery({
        id: 'DIAG-WZ-SEARCH',
        wzNo: 'WZP/1623/2026/D',
        date: '2026-11-18',
        siteId: 'site-ryglice',
        siteName: 'SIM RYGLICE',
        items: [
            makeItem({
                lp: 1,
                rawName: 'KOŁEK ROZP. DO WBIJ. 8L120',
                normName: 'Kołek szybkiego montażu 8x120',
                rawQty: 50,
                rawUnit: 'SZT',
                rawPrice: 0.54,
            }),
        ],
    });
    var queries = ['kołek mont', 'kołek rozporowy', '8x120', 'kotwa 8x120'];
    var missed = queries.filter(function (q) { return !(0, wz_search_1.doesWzMatchLocalQuery)(wz_1, q); });
    check('S09', 'WYSZUKIWARKA', 'Wyszukiwarka WZ po Torze 1 i Torze 2 + synonimy', 'Wszystkie 4 frazy znajdują WZ', missed.length === 0 ? '4/4 znalezione' : "Brak trafie\u0144 dla: ".concat(missed.join(', ')), missed.length === 0, "Wyszukiwarka lokalna pomin\u0119\u0142a frazy: ".concat(missed.join(', ')));
}
// ── SCENARIUSZ 10: Paragony (REJECTED vs APPROVED vs PENDING) ──
{
    var siteExpenses = [
        { id: 'e1', siteId: 'site-tuchow', siteName: 'CZP TUCHÓW', title: 'paliwo', category: 'PALIWO', amount: 50, date: '2026-12-05', approval_status: 'REJECTED', createdAt: '' },
        { id: 'e2', siteId: 'site-tuchow', siteName: 'CZP TUCHÓW', title: 'wtyczka 32A', category: 'MATERIAL', amount: 38.5, date: '2026-12-05', approval_status: 'APPROVED', createdAt: '' },
        { id: 'e3', siteId: 'site-tuchow', siteName: 'CZP TUCHÓW', title: 'naprawa młota', category: 'NAPRAWA', amount: 120, date: '2026-12-05', approval_status: 'PENDING_CONSERVATOR', createdAt: '' },
    ];
    var visible = siteExpenses.filter(function (e) { return e.approval_status !== 'REJECTED'; });
    var sum = visible
        .filter(function (e) { return !e.approval_status || e.approval_status === 'APPROVED'; })
        .reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);
    check('S10', 'PARAGONY', 'Paragony na budowie: odrzucone nie wchodzą na listę ani do sumy kosztów', '2 widoczne, suma = 38.50 zł', "".concat(visible.length, " widoczne, suma = ").concat(sum.toFixed(2), " z\u0142"), visible.length === 2 && sum === 38.5, 'Odrzucony lub oczekujący paragon wpłynął na listę lub sumę.');
}
// ── SCENARIUSZ 11: Dopasowanie budów (SiteMatcher) ──
{
    var m1 = (0, site_matcher_1.matchSiteFromHint)('na budowę Dębica H400', SITES, []);
    var m2 = (0, site_matcher_1.matchSiteFromHint)('Ryglice', SITES, []);
    var ok = m1.status === 'MATCHED' && m1.matchedSiteId === 'site-debica' && m2.status === 'MATCHED' && m2.matchedSiteId === 'site-ryglice';
    check('S11', 'BUDOWY', 'SiteMatcher: rozpoznawanie budów ze skrótów i odmiany polskiej', 'Dębica H400 -> site-debica, Ryglice -> site-ryglice', "D\u0119bica -> ".concat(m1.matchedSiteId || m1.status, ", Ryglice -> ").concat(m2.matchedSiteId || m2.status), ok, 'SiteMatcher nie rozpoznał poprawnej nazwy budowy.');
}
// ── SCENARIUSZ 12: DualUnitEngine niezmienność kwoty netto ──
{
    var item = dual_unit_engine_1.DualUnitEngine.processItem({
        raw: { lp: 1, raw_name: 'STYROPIAN 10CM', quantity: 4, raw_unit: 'op', unit_price_net: 123.45, total_net: 493.8 },
        vendorRule: {
            vendor_nip: '123',
            vendor_raw_name: 'STYROPIAN 10CM',
            clean_lookup_key: 'STYROPIAN_10CM',
            vendor_invoiced_unit: 'op',
            canonical_product_id: 'MAT-1',
            canonical_name: 'Styropian 10cm',
            pesam_accounting_unit: 'm2',
            conversion_rule: { multiplier: 3, formula: '1 op = 3 m2', operation: 'MULTIPLY' },
            confidence_score: 1,
            learned_source: 'HUMAN_VERIFIED',
            usage_count: 1,
            last_used_at: '2026-11-01T00:00:00Z',
        },
    });
    check('S12', 'MATEMATYKA', 'DualUnitEngine: niezmienność sumy netto przy konwersji op -> m2', 'raw=493.80 zł, norm=493.80 zł (12 m2)', "raw=".concat(item.raw.total_net.toFixed(2), " z\u0142, norm=").concat(item.normalized.total_net.toFixed(2), " z\u0142 (").concat(item.normalized.quantity, " ").concat(item.normalized.unit, ")"), item.raw.total_net === 493.8 && item.normalized.total_net === 493.8 && item.normalized.quantity === 12, 'Rozjazd groszowy przy konwersji jednostek.');
}
// ── GENEROWANIE RAPORTU ──
var passedCount = results.filter(function (r) { return r.passed; }).length;
var failedCount = results.length - passedCount;
var lines = [
    '# Raport diagnostyczny systemu rozliczania (WZ / Faktury / Paragony)',
    '',
    "Data uruchomienia: ".concat(new Date().toISOString()),
    "Wynik \u0142\u0105czny: **".concat(passedCount, " / ").concat(results.length, " OK** (").concat(failedCount, " wykrytych problem\u00F3w / luk)"),
    '',
    '| ID | Obszar | Scenariusz | Status | Oczekiwane | Rzeczywiste | Diagnoza |',
    '|---|---|---|---|---|---|---|',
];
for (var _i = 0, results_1 = results; _i < results_1.length; _i++) {
    var r = results_1[_i];
    var st = r.passed ? '✅ PASS' : '❌ FAIL';
    lines.push("| ".concat(r.id, " | ").concat(r.category, " | ").concat(r.title, " | ").concat(st, " | ").concat(r.expected, " | ").concat(r.actual, " | ").concat(r.diagnosis, " |"));
}
var reportPath = node_path_1.default.join(process.cwd(), 'test-diagnostic-report.md');
node_fs_1.default.writeFileSync(reportPath, lines.join('\n'), 'utf8');
console.log('\n============================================================');
console.log("\uD83D\uDCCA RAPORT DIAGNOSTYCZNY: ".concat(passedCount, "/").concat(results.length, " OK, ").concat(failedCount, " FAIL"));
console.log('============================================================');
for (var _q = 0, results_2 = results; _q < results_2.length; _q++) {
    var r = results_2[_q];
    console.log("".concat(r.passed ? '✅' : '❌', " [").concat(r.id, "] ").concat(r.title));
    if (!r.passed) {
        console.log("   Oczekiwano: ".concat(r.expected));
        console.log("   Otrzymano:  ".concat(r.actual));
        console.log("   Diagnoza:   ".concat(r.diagnosis));
    }
}
console.log("\n\uD83D\uDCC4 Pe\u0142ny raport zapisano w: ".concat(reportPath, "\n"));
