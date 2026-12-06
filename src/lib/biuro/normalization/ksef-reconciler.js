"use strict";
// src/lib/biuro/normalization/ksef-reconciler.ts
//
// Silnik Uzgadniania Faktur Zbiorczych KSeF / PDF (KSeFReconciler — N-do-1)
// Obsługuje dwa tryby parowania z buforem WZ (`reconciled_deliveries`):
// 1. Jawna lista numerów WZ na fakturze (np. CMB Dębica: WZT/330, WZT/678, WZT/822)
// 2. Agregacja ilościowa po asortymencie (FIFO w oknie dat) gdy faktura nie podaje numerów WZ
// Wykorzystuje reprezentację dwutorową: Match(FV, Tor_RAW) OR Match(FV, Tor_NORMALIZED)
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KSeFReconciler = void 0;
exports.isDeliveryCompatibleWithInvoiceSite = isDeliveryCompatibleWithInvoiceSite;
exports.scoreProductNameMatch = scoreProductNameMatch;
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var deterministic_math_engine_1 = require("./deterministic-math.engine");
var driver_note_matcher_1 = require("./driver-note-matcher");
var item_embedding_service_1 = require("./item-embedding.service");
function normalizeDocRef(val) {
    return (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function extractWzLabel(delivery) {
    var _a;
    var src = ((_a = delivery.metadata) === null || _a === void 0 ? void 0 : _a.source_wz_id) || '';
    if (src && !src.startsWith('ING-'))
        return src;
    return delivery.reconciliation_id;
}
function doesDeliveryMatchWzNumber(delivery, wzNumber) {
    var _a;
    var target = normalizeDocRef(wzNumber);
    if (!target)
        return false;
    var recIdNorm = normalizeDocRef(delivery.reconciliation_id);
    var srcNorm = normalizeDocRef(((_a = delivery.metadata) === null || _a === void 0 ? void 0 : _a.source_wz_id) || '');
    return recIdNorm.includes(target) || srcNorm === target || srcNorm.includes(target);
}
function isWithinDateWindow(deliveryDateIso, invoiceDateIso, maxDays) {
    if (!deliveryDateIso || !invoiceDateIso)
        return true;
    var dTime = Date.parse(deliveryDateIso);
    var iTime = Date.parse(invoiceDateIso);
    if (Number.isNaN(dTime) || Number.isNaN(iTime))
        return true;
    var diffDays = Math.abs(iTime - dTime) / (1000 * 60 * 60 * 24);
    return diffDays <= maxDays;
}
function canonicalizeTextForMatch(text) {
    return (text || '')
        .toUpperCase()
        .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
        var m = {
            'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
            'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
        };
        return m[ch] || ch;
    })
        // 4,8x35 -> 4.8x35, 8L120 -> 8X120 oraz 4.8 x 35 -> 4.8x35
        .replace(/(\d),(\d)/g, '$1.$2')
        .replace(/(\d+(?:\.\d+)?)\s*[X×*L]\s*(\d+(?:\.\d+)?)/g, '$1X$2')
        .trim();
}
// Jednostki, przyimki i słowa ogólne — same w sobie nie mogą przesądzać o dopasowaniu towarów
var UNIT_AND_PREP_NOISE = new Set([
    'SZT', 'SZTUK', 'OP', 'OPAK', 'KPL', 'MB', 'M2', 'M3', 'KG', 'ML', 'MM', 'CM',
    'DO', 'NA', 'ZE', 'OD', 'PO', 'Z', 'W', 'I', 'ORAZ', 'DLA', 'POD', 'BEZ',
]);
var GENERIC_CATEGORY_NOISE = new Set(__spreadArray(__spreadArray([], UNIT_AND_PREP_NOISE, true), [
    'WORKI', 'WOREK', 'SMIECI', 'SMIEC', 'GRUZ', 'GRUZU',
    'KOLKI', 'KOLEK', 'KOLKOW',
    'WKRETY', 'WKRET', 'WKRETOW', 'SRUBY', 'SRUBA',
    'NOZ', 'NOZYK', 'OSTRZA', 'OSTRZE', 'OSTRZY',
    'WIERTLO', 'WIERTLA', 'WIERTEL',
    'PIANKA', 'PIANA', 'PIANKI', 'PIANY',
    'TARCZA', 'TARCZE', 'TARCZ',
    'KLAMKA', 'KLAMKI', 'WKLADKA', 'WKLADKI',
    'FOLIA', 'FOLII', 'TASMA', 'TASMY',
    'PLYTA', 'PLYTY', 'PROFIL', 'PROFILE', 'LACZNIK', 'LACZNIKI',
    'REKAWICE', 'REKAWICZKI', 'KLEJ', 'SILIKON', 'AKRYL', 'GRUNT', 'FARBA',
    'BARDZO', 'MOCNE', 'MOCNY', 'BUDOWLANY', 'BUDOWLANA', 'UNIWERSALNY', 'UNIWERSALNA',
], false));
function tokenizeProductName(canonicalText) {
    var rawParts = canonicalText.split(/[\s,\-()]+/).filter(Boolean);
    var tokens = [];
    for (var _i = 0, rawParts_1 = rawParts; _i < rawParts_1.length; _i++) {
        var part = rawParts_1[_i];
        // Zachowaj wymiary typu "30/30" jako jeden token, a inne cięcia po "/" rozbij
        if (/^\d+\/\d+$/.test(part)) {
            tokens.push(part);
        }
        else {
            for (var _a = 0, _b = part.split('/'); _a < _b.length; _a++) {
                var sub = _b[_a];
                if (sub)
                    tokens.push(sub);
            }
        }
    }
    return tokens.filter(function (t) { return t.length > 1; });
}
var SITE_STOP_WORDS = new Set([
    'NA', 'DO', 'UL', 'NR', 'PRZY', 'OD', 'ZE', 'WE', 'POD', 'ZA', 'PO',
    'BUDOWA', 'PLAC', 'ULICA', 'DOSTAWA', 'OBIEKT',
]);
function extractSiteTokens(siteText) {
    return canonicalizeTextForMatch(siteText)
        .split(/[\s,./\-()]+/)
        .filter(function (t) { return t.length >= 2 && !SITE_STOP_WORDS.has(t); });
}
function isDeliveryCompatibleWithInvoiceSite(delivery, invoiceSiteHint, invoiceSiteCandidateIds) {
    var _a, _b, _c, _d, _e;
    var invRaw = (invoiceSiteHint || '').trim();
    if (!invRaw || invRaw.toUpperCase() === 'NIE PRZYPISANO') {
        return { compatible: true, isExactSiteMatch: false };
    }
    var delSiteId = (_a = delivery.parties) === null || _a === void 0 ? void 0 : _a.target_site_id;
    if (invoiceSiteCandidateIds && invoiceSiteCandidateIds.length > 0 && delSiteId) {
        if (invoiceSiteCandidateIds.includes(delSiteId)) {
            return { compatible: true, isExactSiteMatch: true };
        }
        return { compatible: false, isExactSiteMatch: false };
    }
    if (invoiceSiteCandidateIds &&
        invoiceSiteCandidateIds.length > 0 &&
        ((_b = delivery.parties) === null || _b === void 0 ? void 0 : _b.site_candidates) &&
        delivery.parties.site_candidates.length > 0) {
        var sharedCandidate = delivery.parties.site_candidates.some(function (c) {
            return invoiceSiteCandidateIds.includes(c.id);
        });
        if (sharedCandidate) {
            return { compatible: true, isExactSiteMatch: Boolean(delSiteId) };
        }
    }
    if (((_c = delivery.parties) === null || _c === void 0 ? void 0 : _c.site_match_status) === 'UNMATCHED' ||
        (!delSiteId && ((_d = delivery.parties) === null || _d === void 0 ? void 0 : _d.site_match_status) !== 'MATCHED')) {
        return { compatible: true, isExactSiteMatch: false };
    }
    var delRaw = (((_e = delivery.parties) === null || _e === void 0 ? void 0 : _e.target_site) || '').trim();
    if (!delRaw || delRaw.toUpperCase() === 'NIE PRZYPISANO') {
        // WZ bez przypisanej budowy pozostaje dostępna jako fallback
        return { compatible: true, isExactSiteMatch: false };
    }
    var invCan = canonicalizeTextForMatch(invRaw);
    var delCan = canonicalizeTextForMatch(delRaw);
    if (delCan.includes(invCan) || invCan.includes(delCan)) {
        return { compatible: true, isExactSiteMatch: true };
    }
    var invTokens = extractSiteTokens(invRaw);
    var delTokens = extractSiteTokens(delRaw);
    var shared = invTokens.some(function (t) { return delTokens.includes(t); });
    if (shared) {
        return { compatible: true, isExactSiteMatch: true };
    }
    // Obie strony mają jawne, ale zupełnie różne nazwy budów (np. MAGAZYN vs SIM RYGLICE)
    return { compatible: false, isExactSiteMatch: false };
}
function getNormPerRawRatio(item) {
    var _a;
    if (item.raw.quantity > 0 && item.normalized.quantity > 0) {
        return item.normalized.quantity / item.raw.quantity;
    }
    if (((_a = item.conversion) === null || _a === void 0 ? void 0 : _a.multiplier) && item.conversion.multiplier > 0) {
        return item.conversion.multiplier;
    }
    return 1;
}
function hasConflictingDimensionTokens(kAll, cAll) {
    var classes = [
        /^\d+(?:\.\d+)?L$/,
        /^\d+(?:\.\d+)?MM$/,
        /^\d+(?:\.\d+)?X\d+(?:\.\d+)?$/,
        /^\d+\/\d+$/,
    ];
    var _loop_1 = function (rx) {
        var kDims = kAll.filter(function (t) { return rx.test(t); });
        var cDims = cAll.filter(function (t) { return rx.test(t); });
        if (kDims.length > 0 && cDims.length > 0) {
            var anyMatch = kDims.some(function (kd) { return cDims.includes(kd); });
            if (!anyMatch)
                return { value: true };
        }
    };
    for (var _i = 0, classes_1 = classes; _i < classes_1.length; _i++) {
        var rx = classes_1[_i];
        var state_1 = _loop_1(rx);
        if (typeof state_1 === "object")
            return state_1.value;
    }
    return false;
}
function levenshteinDistance(a, b) {
    var m = a.length;
    var n = b.length;
    if (m === 0)
        return n;
    if (n === 0)
        return m;
    var prev = Array.from({ length: n + 1 }, function (_, j) { return j; });
    for (var i = 1; i <= m; i++) {
        var curr = [i];
        for (var j = 1; j <= n; j++) {
            var cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        }
        prev = curr;
    }
    return prev[n];
}
function matchTokenOrErpPrefix(a, b) {
    if (a === b)
        return 1.0;
    // Prefiks dla skrótów ERP (np. HYDR <-> HYDROCHL, BIEL <-> BIALE, NIERDZ <-> NIERDZEWNA)
    if (a.length >= 4 &&
        b.length >= 4 &&
        /^[A-Z]+$/.test(a) &&
        /^[A-Z]+$/.test(b) &&
        (a.startsWith(b) || b.startsWith(a))) {
        return 0.85;
    }
    // Drobne literówki OCR dla dłuższych tokenów literowych (np. LAWKOMEC <-> LAWKOWIEC)
    if (a.length >= 6 &&
        b.length >= 6 &&
        /^[A-Z]+$/.test(a) &&
        /^[A-Z]+$/.test(b) &&
        a[0] === b[0] &&
        levenshteinDistance(a, b) <= 2) {
        return 0.75;
    }
    return 0;
}
function scoreProductNameMatch(invoiceName, candidateName, vendorAliases, invoiceEmbedding, candidateEmbedding) {
    if (vendorAliases === void 0) { vendorAliases = []; }
    var kCan = canonicalizeTextForMatch(invoiceName);
    var cCan = canonicalizeTextForMatch(candidateName);
    if (!kCan || !cCan)
        return { matched: false, score: 0 };
    if (kCan === cCan) {
        return { matched: true, score: 1000 };
    }
    // Sprawdź wyuczone aliasy z VendorMemoryAgent (np. aaa <-> aaab) przed regułami tokenowymi
    if (vendorAliases.length > 0) {
        var normKey_1 = function (s) { return s.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').substring(0, 80); };
        var kKey = normKey_1(kCan);
        var cKey = normKey_1(cCan);
        for (var _i = 0, vendorAliases_1 = vendorAliases; _i < vendorAliases_1.length; _i++) {
            var rule = vendorAliases_1[_i];
            var ruleKeys = new Set(__spreadArray(__spreadArray([
                rule.clean_lookup_key
            ], (rule.alias_keys || []), true), (rule.aliases || []).map(function (a) { return normKey_1(canonicalizeTextForMatch(a)); }), true));
            if (ruleKeys.has(kKey) && ruleKeys.has(cKey)) {
                return { matched: true, score: 950 };
            }
        }
    }
    var kAll = tokenizeProductName(kCan);
    var cAll = tokenizeProductName(cCan);
    if (hasConflictingDimensionTokens(kAll, cAll)) {
        return { matched: false, score: 0 };
    }
    var kMeaningful = kAll.filter(function (t) { return !UNIT_AND_PREP_NOISE.has(t); });
    var cMeaningful = cAll.filter(function (t) { return !UNIT_AND_PREP_NOISE.has(t); });
    var kDistinct = kAll.filter(function (t) { return !GENERIC_CATEGORY_NOISE.has(t); });
    var cDistinct = cAll.filter(function (t) { return !GENERIC_CATEGORY_NOISE.has(t); });
    if (kCan.includes(cCan) || cCan.includes(kCan)) {
        var matchedDistinct = kDistinct.filter(function (kd) { return cDistinct.some(function (cd) { return matchTokenOrErpPrefix(kd, cd) > 0; }); }).length;
        var unionCount = Math.max(1, kDistinct.length + cDistinct.length - matchedDistinct);
        var overlapRatio = matchedDistinct / unionCount;
        return { matched: true, score: Math.round(700 + overlapRatio * 200) };
    }
    // Dopasowanie 1-do-1 tokenów wyróżniających (z obsługą skrótów ERP)
    var usedCIdx = new Set();
    var distinctMatchCount = 0;
    var distinctWeightedSum = 0;
    for (var _a = 0, kDistinct_1 = kDistinct; _a < kDistinct_1.length; _a++) {
        var kd = kDistinct_1[_a];
        var bestW = 0;
        var bestIdx = -1;
        for (var j = 0; j < cDistinct.length; j++) {
            if (usedCIdx.has(j))
                continue;
            var w = matchTokenOrErpPrefix(kd, cDistinct[j]);
            if (w > bestW) {
                bestW = w;
                bestIdx = j;
            }
        }
        if (bestIdx >= 0 && bestW > 0) {
            usedCIdx.add(bestIdx);
            distinctMatchCount++;
            distinctWeightedSum += bestW;
        }
    }
    if (distinctMatchCount === 0) {
        var cos = (0, item_embedding_service_1.cosineSimilarity)(invoiceEmbedding, candidateEmbedding);
        if (cos >= 0.84) {
            return { matched: true, score: Math.round(520 + (cos - 0.84) * 1000) };
        }
        return { matched: false, score: 0 };
    }
    var totalOverlap = kMeaningful.filter(function (km) {
        return cMeaningful.some(function (cm) { return matchTokenOrErpPrefix(km, cm) > 0; });
    }).length;
    var passesThreshold = distinctMatchCount >= 2 ||
        (distinctMatchCount >= 1 && totalOverlap >= 2) ||
        (kDistinct.length === 1 && cDistinct.length === 1 && distinctMatchCount === 1);
    if (!passesThreshold) {
        var cos = (0, item_embedding_service_1.cosineSimilarity)(invoiceEmbedding, candidateEmbedding);
        if (cos >= 0.84) {
            return { matched: true, score: Math.round(520 + (cos - 0.84) * 1000) };
        }
        return { matched: false, score: 0 };
    }
    var unionDistinct = Math.max(1, kDistinct.length + cDistinct.length - distinctMatchCount);
    var jaccard = distinctWeightedSum / unionDistinct;
    var score = Math.round(400 + jaccard * 400 + distinctMatchCount * 40);
    var unmatchedK = kDistinct.length - distinctMatchCount;
    var unmatchedC = cDistinct.length - distinctMatchCount;
    if (unmatchedK > 0 && unmatchedC > 0) {
        score -= 120 * Math.min(unmatchedK, unmatchedC);
    }
    return { matched: true, score: score };
}
function computePriceTieScore(wzPrice, invoicePrice, maxVariancePct) {
    if (wzPrice <= 0 || invoicePrice <= 0)
        return 0;
    var relDiff = Math.abs(wzPrice - invoicePrice) / Math.max(wzPrice, invoicePrice, 0.01);
    if (relDiff <= 0.02)
        return 100;
    if (relDiff <= maxVariancePct / 100)
        return 60;
    if (relDiff <= 0.10)
        return 20;
    return -80;
}
function isNameMatchingTier2(invoiceName, candidateName, vendorAliases) {
    if (vendorAliases === void 0) { vendorAliases = []; }
    return scoreProductNameMatch(invoiceName, candidateName, vendorAliases).matched;
}
function normalizeUnit(u) {
    var clean = (u || '').toLowerCase().replace(/\./g, '').trim();
    if (clean === 'szt' || clean === 'sztuk' || clean === 'sztuka' || clean === 'pcs')
        return 'szt';
    if (clean === 'op' || clean === 'opak' || clean === 'opakowanie' || clean === 'pacz')
        return 'opak';
    if (clean === 'm2' || clean === 'mkw')
        return 'm2';
    if (clean === 'mb' || clean === 'm')
        return 'mb';
    return clean;
}
function isNameMatching(invoiceName, candidateName) {
    return scoreProductNameMatch(invoiceName, candidateName).matched;
}
function tokenizeVendorForMatch(val) {
    var cleaned = (val || '')
        .toUpperCase()
        .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
        var m = {
            'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
            'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
        };
        return m[ch] || ch;
    })
        .replace(/\b(SP\.?\s*Z\s*O\.?\s*O\.?|S\.?\s*A\.?|SP\.?\s*K\.?|SPOLKA|FIRMA|HURTOWNIA|SKLAD|BUDOWLANY|P\.?\s*H\.?\s*U\.?|F\.?\s*H\.?\s*U\.?)\b/g, ' ')
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();
    return cleaned.split(/\s+/).filter(function (t) { return t.length >= 3; });
}
function isVendorHintMatching(vendorHint, invoiceVendorName) {
    var hintTokens = tokenizeVendorForMatch(vendorHint);
    var invTokens = tokenizeVendorForMatch(invoiceVendorName);
    if (hintTokens.length === 0 || invTokens.length === 0)
        return false;
    var invJoined = invTokens.join(' ');
    return hintTokens.some(function (ht) { return invTokens.includes(ht) || invJoined.includes(ht); });
}
function isDriverItemApproxMatching(invoiceItemName, noteItemName) {
    if (!invoiceItemName || !noteItemName)
        return false;
    if (isNameMatching(invoiceItemName, noteItemName))
        return true;
    var normTokens = function (s) {
        return canonicalizeTextForMatch(s)
            .split(/\s+/)
            .filter(function (t) { return t.length >= 3; });
    };
    var invTokens = normTokens(invoiceItemName);
    var noteTokens = normTokens(noteItemName);
    if (invTokens.length === 0 || noteTokens.length === 0)
        return false;
    return noteTokens.some(function (nt) {
        return invTokens.some(function (it) {
            if (it === nt)
                return true;
            var minStem = Math.min(it.length, nt.length);
            if (minStem >= 4 && it.slice(0, 4) === nt.slice(0, 4))
                return true;
            return false;
        });
    });
}
function calendarDateDiffDays(dateA, dateB) {
    if (!dateA || !dateB)
        return 999;
    var mA = dateA.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    var mB = dateB.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!mA || !mB)
        return 999;
    var tA = Date.UTC(+mA[1], +mA[2] - 1, +mA[3]);
    var tB = Date.UTC(+mB[1], +mB[2] - 1, +mB[3]);
    return Math.abs(tA - tB) / (1000 * 60 * 60 * 24);
}
var KSeFReconciler = /** @class */ (function () {
    function KSeFReconciler() {
    }
    /**
     * Uzgadnia wiersze faktury zbiorczej (PDF / KSeF) ze zbuforowanymi dostawami w `reconciled_deliveries` (N-do-1)
     */
    KSeFReconciler.reconcileInvoice = function (params) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
        var ksefInvoice = params.ksefInvoice, deliveries = params.deliveries, _l = params.driverNotes, driverNotes = _l === void 0 ? [] : _l, _m = params.policy, policy = _m === void 0 ? matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY : _m, vendorRuleMode = params.vendorRuleMode, hasVendorWzHistory = params.hasVendorWzHistory;
        var maxVariance = (_b = (_a = policy.ksef_reconciliation_rules) === null || _a === void 0 ? void 0 : _a.max_price_variance_pct) !== null && _b !== void 0 ? _b : 5.0;
        var autoDiscounts = (_d = (_c = policy.ksef_reconciliation_rules) === null || _c === void 0 ? void 0 : _c.auto_approve_discounts) !== null && _d !== void 0 ? _d : true;
        var dateWindowDays = (_f = (_e = policy.ksef_reconciliation_rules) === null || _e === void 0 ? void 0 : _e.date_window_tolerance_days) !== null && _f !== void 0 ? _f : 45;
        var voiceDateWindowDays = (_h = (_g = policy.voice_rules) === null || _g === void 0 ? void 0 : _g.driver_note_date_window_days) !== null && _h !== void 0 ? _h : 2;
        var sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
        var effectiveHasWzHistory = hasVendorWzHistory !== undefined
            ? hasVendorWzHistory
            : sanitizedVendorNip
                ? deliveries.some(function (d) { var _a, _b; return (((_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.vendor) === null || _b === void 0 ? void 0 : _b.nip) || '').replace(/\D/g, '') === sanitizedVendorNip; })
                : deliveries.length > 0;
        var referencedWzNumbers = (ksefInvoice.referenced_wz_numbers || []).filter(Boolean);
        // 1. Wybierz otwarte WZ tego dostawcy (nieprzypisane jeszcze do innej faktury, z izolacją budów)
        var openVendorDeliveries = deliveries
            .filter(function (d) {
            var _a, _b, _c, _d, _e;
            var dNip = (((_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.vendor) === null || _b === void 0 ? void 0 : _b.nip) || '').replace(/\D/g, '');
            var isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
            var isNotMatchedYet = !((_c = d.financial_summary) === null || _c === void 0 ? void 0 : _c.ksef_matched_invoice_no) ||
                d.financial_summary.ksef_matched_invoice_no === ksefInvoice.invoice_number;
            var dDate = ((_d = d.metadata) === null || _d === void 0 ? void 0 : _d.document_date) || ((_e = d.metadata) === null || _e === void 0 ? void 0 : _e.created_at);
            var inWindow = referencedWzNumbers.length > 0 ||
                isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
            var siteCompat = referencedWzNumbers.length > 0 ||
                isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).compatible;
            return isSameVendor && isNotMatchedYet && inWindow && siteCompat;
        })
            .sort(function (a, b) {
            var _a, _b;
            var aExact = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
            var bExact = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
            if (aExact !== bExact)
                return aExact - bExact;
            return (((_a = a.metadata) === null || _a === void 0 ? void 0 : _a.created_at) || '').localeCompare(((_b = b.metadata) === null || _b === void 0 ? void 0 : _b.created_at) || '');
        });
        // 2. Obsługa jawnych referencji WZ (np. Lista dokumentów WZ na fakturze CMB)
        var foundWzNumbers = [];
        var missingWzNumbers = [];
        var candidateDeliveries = openVendorDeliveries;
        if (referencedWzNumbers.length > 0) {
            var matchedSet = new Set();
            var _loop_2 = function (wzNo) {
                var found = openVendorDeliveries.find(function (d) { return doesDeliveryMatchWzNumber(d, wzNo); });
                if (found) {
                    foundWzNumbers.push(wzNo);
                    matchedSet.add(found);
                }
                else {
                    missingWzNumbers.push(wzNo);
                }
            };
            for (var _i = 0, referencedWzNumbers_1 = referencedWzNumbers; _i < referencedWzNumbers_1.length; _i++) {
                var wzNo = referencedWzNumbers_1[_i];
                _loop_2(wzNo);
            }
            candidateDeliveries = Array.from(matchedSet);
        }
        // Spłaszcz pozycje z wybranych dostaw (wspólna pula ilościowa RAW + NORMALIZED na jedną pozycję WZ)
        var candidatePool = [];
        for (var _o = 0, candidateDeliveries_1 = candidateDeliveries; _o < candidateDeliveries_1.length; _o++) {
            var d = candidateDeliveries_1[_o];
            var wzNumber = extractWzLabel(d);
            var isExactSiteMatch = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch;
            var documentDate = ((_j = d.metadata) === null || _j === void 0 ? void 0 : _j.document_date) || ((_k = d.metadata) === null || _k === void 0 ? void 0 : _k.created_at) || '';
            for (var _p = 0, _q = d.items || []; _p < _q.length; _p++) {
                var item = _q[_p];
                candidatePool.push({
                    deliveryId: d.reconciliation_id,
                    wzNumber: wzNumber,
                    documentDate: documentDate,
                    isExactSiteMatch: isExactSiteMatch,
                    item: item,
                    remainingRawQty: item.raw.quantity,
                    remainingNormQty: item.normalized.quantity,
                    normPerRaw: getNormPerRawRatio(item),
                });
            }
        }
        var matchedResults = [];
        var matchedTotalNet = 0;
        var hasPriceAlert = false;
        var hasPartial = false;
        var matchedItemsCount = 0;
        var unmatchedItemsCount = 0;
        // 3. Przetwarzaj każdy wiersz faktury i agreguj N-do-1 z otwartych WZ
        for (var _r = 0, _s = ksefInvoice.items; _r < _s.length; _r++) {
            var kItem = _s[_r];
            var matchedDeliveries = [];
            var accumulatedQty = 0;
            var weightedPriceSum = 0;
            var primaryTrack = 'UNMATCHED';
            var worstVariancePct = 0;
            var worstVarianceAmount = 0;
            var priceAlertReason = void 0;
            // Zbierz wszystkich pasujących kandydatów i posortuj wg trafności nazwy, ceny i budowy zamiast ślepego FIFO
            var rankedCandidates = [];
            for (var _t = 0, candidatePool_1 = candidatePool; _t < candidatePool_1.length; _t++) {
                var cand = candidatePool_1[_t];
                var rawEval = cand.remainingRawQty > 0.001
                    ? scoreProductNameMatch(kItem.name, cand.item.raw.name, [], kItem.name_embedding, cand.item.raw.name_embedding)
                    : { matched: false, score: 0 };
                var normEval = !rawEval.matched && cand.remainingNormQty > 0.001
                    ? scoreProductNameMatch(kItem.name, cand.item.normalized.standard_name, [], kItem.name_embedding, cand.item.normalized.name_embedding || cand.item.raw.name_embedding)
                    : { matched: false, score: 0 };
                if (!rawEval.matched && !normEval.matched)
                    continue;
                var track = rawEval.matched ? 'RAW' : 'NORMALIZED';
                var nameScore = rawEval.matched ? rawEval.score : normEval.score;
                var wzPrice = track === 'RAW' ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;
                var priceTieScore = computePriceTieScore(wzPrice, kItem.unit_price_net, maxVariance);
                rankedCandidates.push({ cand: cand, track: track, nameScore: nameScore, priceTieScore: priceTieScore, wzPrice: wzPrice });
            }
            rankedCandidates.sort(function (a, b) {
                if (Math.abs(a.nameScore - b.nameScore) >= 50) {
                    return b.nameScore - a.nameScore;
                }
                if (a.priceTieScore !== b.priceTieScore) {
                    return b.priceTieScore - a.priceTieScore;
                }
                if (a.nameScore !== b.nameScore) {
                    return b.nameScore - a.nameScore;
                }
                if (a.cand.isExactSiteMatch !== b.cand.isExactSiteMatch) {
                    return (b.cand.isExactSiteMatch ? 1 : 0) - (a.cand.isExactSiteMatch ? 1 : 0);
                }
                return a.cand.documentDate.localeCompare(b.cand.documentDate);
            });
            for (var _u = 0, rankedCandidates_1 = rankedCandidates; _u < rankedCandidates_1.length; _u++) {
                var ranked = rankedCandidates_1[_u];
                if (accumulatedQty >= kItem.quantity - 0.001)
                    break;
                var cand = ranked.cand, track = ranked.track, wzPrice = ranked.wzPrice;
                var availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
                if (availQty <= 0.001)
                    continue;
                var needed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty);
                var takeQty = Math.min(availQty, needed);
                if (track === 'RAW') {
                    cand.remainingRawQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingRawQty - takeQty));
                    if (cand.remainingRawQty <= 0.001) {
                        cand.remainingRawQty = 0;
                        cand.remainingNormQty = 0;
                    }
                    else {
                        var normUsed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(takeQty * cand.normPerRaw);
                        cand.remainingNormQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingNormQty - normUsed));
                    }
                }
                else {
                    cand.remainingNormQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingNormQty - takeQty));
                    if (cand.remainingNormQty <= 0.001) {
                        cand.remainingNormQty = 0;
                        cand.remainingRawQty = 0;
                    }
                    else {
                        var rawUsed = cand.normPerRaw > 0
                            ? deterministic_math_engine_1.DeterministicMathEngine.roundUnits(takeQty / cand.normPerRaw)
                            : takeQty;
                        cand.remainingRawQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingRawQty - rawUsed));
                    }
                }
                accumulatedQty = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(accumulatedQty + takeQty);
                weightedPriceSum += wzPrice * takeQty;
                if (primaryTrack === 'UNMATCHED')
                    primaryTrack = track;
                var varianceResult = deterministic_math_engine_1.DeterministicMathEngine.calculatePriceVariance({
                    priceWz: wzPrice,
                    priceKsef: kItem.unit_price_net,
                });
                if (varianceResult.variancePct > worstVariancePct) {
                    worstVariancePct = varianceResult.variancePct;
                    worstVarianceAmount = varianceResult.varianceAmount;
                }
                if (varianceResult.variancePct > maxVariance) {
                    priceAlertReason = "\uD83D\uDEA8 Przekroczono limit tolerancji ceny (+".concat(varianceResult.variancePct, "% > ").concat(maxVariance, "%) wzgl\u0119dem WZ ").concat(cand.wzNumber, ".");
                }
                matchedDeliveries.push({
                    reconciliation_id: cand.deliveryId,
                    wz_number: cand.wzNumber,
                    lp: cand.item.lp,
                    quantity: takeQty,
                    unit_price_net: wzPrice,
                    match_track: track,
                });
            }
            var missingQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty));
            if (matchedDeliveries.length === 0) {
                unmatchedItemsCount++;
                matchedResults.push({
                    ksef_item_name: kItem.name,
                    ksef_quantity: kItem.quantity,
                    ksef_unit: kItem.unit,
                    ksef_price_net: kItem.unit_price_net,
                    ksef_total_net: kItem.total_net,
                    matched_quantity_total: 0,
                    missing_quantity: kItem.quantity,
                    matched_deliveries: [],
                    match_track: 'UNMATCHED',
                    wz_price_net: null,
                    variance_pct: null,
                    variance_amount: null,
                    status: 'UNMATCHED',
                    alert_reason: 'Brak pasujących pozycji w zbuforowanych dokumentach WZ tego dostawcy.',
                });
                continue;
            }
            matchedItemsCount++;
            var avgWzPrice = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(weightedPriceSum / accumulatedQty);
            var overallVariance = deterministic_math_engine_1.DeterministicMathEngine.calculatePriceVariance({
                priceWz: avgWzPrice,
                priceKsef: kItem.unit_price_net,
            });
            var matchedNetForItem = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(accumulatedQty * kItem.unit_price_net);
            matchedTotalNet = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(matchedTotalNet + matchedNetForItem);
            var status_1 = 'AUTO_APPROVED';
            var alertReason = void 0;
            if (priceAlertReason || overallVariance.variancePct > maxVariance) {
                status_1 = 'HITL_PRICE_ALERT';
                hasPriceAlert = true;
                alertReason =
                    priceAlertReason ||
                        "\uD83D\uDEA8 Przekroczono limit tolerancji ceny (+".concat(overallVariance.variancePct, "% > ").concat(maxVariance, "%).");
            }
            else if (missingQty > 0.01) {
                status_1 = 'PARTIAL_MATCH';
                hasPartial = true;
                alertReason = "\u26A0\uFE0F Cz\u0119\u015Bciowe pokrycie: zliczono ".concat(accumulatedQty, " z ").concat(kItem.quantity, " ").concat(kItem.unit, " (brakuje ").concat(missingQty, " ").concat(kItem.unit, " z brakuj\u0105cych WZ).");
            }
            else if (overallVariance.isPriceDecrease && autoDiscounts) {
                status_1 = 'AUTO_APPROVED';
                alertReason = "\u2705 Pokryto 100% ilo\u015Bci (".concat(matchedDeliveries.length, " WZ). Cena ni\u017Csza ni\u017C na WZ (rabat -").concat(Math.abs(overallVariance.variancePct), "%).");
            }
            else {
                status_1 = 'AUTO_APPROVED';
                alertReason = overallVariance.isIdentical
                    ? "\u2705 100% zgodno\u015Bci ilo\u015Bciowej (".concat(matchedDeliveries.length, " WZ) i cenowej.")
                    : "\u2705 Pokryto 100% ilo\u015Bci (".concat(matchedDeliveries.length, " WZ). Odchy\u0142ka ceny w tolerancji (").concat(overallVariance.variancePct > 0 ? '+' : '').concat(overallVariance.variancePct, "%).");
            }
            matchedResults.push({
                ksef_item_name: kItem.name,
                ksef_quantity: kItem.quantity,
                ksef_unit: kItem.unit,
                ksef_price_net: kItem.unit_price_net,
                ksef_total_net: kItem.total_net,
                matched_reconciled_id: matchedDeliveries[0].reconciliation_id,
                matched_lp: matchedDeliveries[0].lp,
                matched_quantity_total: accumulatedQty,
                missing_quantity: missingQty,
                matched_deliveries: matchedDeliveries,
                match_track: primaryTrack,
                wz_price_net: avgWzPrice,
                variance_pct: overallVariance.variancePct,
                variance_amount: overallVariance.varianceAmount,
                status: status_1,
                alert_reason: alertReason,
            });
        }
        var overallStatus = 'FULLY_MATCHED';
        var billingBucket = 'WITH_WZ';
        var matchedDriverNote;
        var targetSite = null;
        var targetSiteId = null;
        // Dziedzicz budowę / magazyn z dopasowanych dokumentów WZ
        if (matchedItemsCount > 0) {
            var usedDeliveryIds_1 = new Set();
            for (var _v = 0, matchedResults_1 = matchedResults; _v < matchedResults_1.length; _v++) {
                var m = matchedResults_1[_v];
                for (var _w = 0, _x = m.matched_deliveries || []; _w < _x.length; _w++) {
                    var ref = _x[_w];
                    usedDeliveryIds_1.add(ref.reconciliation_id);
                }
            }
            var matchedDels = candidateDeliveries.filter(function (d) { return usedDeliveryIds_1.has(d.reconciliation_id); });
            var uniqueSites = Array.from(new Set(matchedDels
                .map(function (d) { var _a, _b; return (_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.target_site) === null || _b === void 0 ? void 0 : _b.trim(); })
                .filter(function (s) { return Boolean(s && s !== 'Nie przypisano'); })));
            var uniqueSiteIds = Array.from(new Set(matchedDels
                .map(function (d) { var _a; return (_a = d.parties) === null || _a === void 0 ? void 0 : _a.target_site_id; })
                .filter(function (id) { return Boolean(id); })));
            if (uniqueSites.length > 0) {
                targetSite = uniqueSites.join(', ');
            }
            if (uniqueSiteIds.length === 1) {
                targetSiteId = uniqueSiteIds[0];
            }
        }
        if (matchedItemsCount === 0 && unmatchedItemsCount > 0) {
            if (vendorRuleMode === 'DIRECT_NO_WZ') {
                overallStatus = 'DIRECT_INVOICE_APPROVED';
                billingBucket = 'DIRECT_NO_WZ';
            }
            else {
                // Brak WZ w bazie — sprawdź czy kierowca zostawił meldunek „zakup bezpośredni / faktura na KSeF” w oknie ±2 dni
                var matchedNote = this.findMatchingDriverNote(ksefInvoice, driverNotes, voiceDateWindowDays);
                if (matchedNote) {
                    overallStatus = 'DIRECT_INVOICE_VOICE_CONFIRMED';
                    billingBucket = 'DIRECT_NO_WZ';
                    matchedDriverNote = {
                        note_id: matchedNote.id,
                        driver_name: matchedNote.driver_name || 'Kierowca',
                        raw_text: matchedNote.raw_text,
                        site_hint: matchedNote.site_hint || null,
                        vendor_hint: matchedNote.vendor_hint || null,
                    };
                    targetSite = matchedNote.site_hint || null;
                    targetSiteId = matchedNote.site_id || null;
                }
                else {
                    overallStatus = 'MISSING_WZ_ITEMS';
                    if (vendorRuleMode === 'REQUIRE_WZ_REF' ||
                        vendorRuleMode === 'AGGREGATE_WZ_NO_REF' ||
                        effectiveHasWzHistory === true) {
                        billingBucket = 'WITH_WZ';
                    }
                    else {
                        billingBucket = 'NEEDS_CLASSIFICATION';
                    }
                }
            }
        }
        else if (hasPriceAlert) {
            overallStatus = 'PRICE_DISCREPANCY';
            billingBucket = 'WITH_WZ';
        }
        else if (hasPartial || unmatchedItemsCount > 0 || missingWzNumbers.length > 0) {
            overallStatus = 'PARTIAL_MATCH';
            billingBucket = 'WITH_WZ';
        }
        return {
            invoice_number: ksefInvoice.invoice_number,
            invoice_date: ksefInvoice.invoice_date,
            vendor_nip: ksefInvoice.vendor_nip,
            vendor_name: ksefInvoice.vendor_name,
            ksef_id: ksefInvoice.ksef_id || null,
            referenced_wz_numbers: referencedWzNumbers,
            found_wz_numbers: foundWzNumbers,
            missing_wz_numbers: missingWzNumbers,
            item_matches: matchedResults,
            total_net_ksef: ksefInvoice.total_net,
            total_net_wz_matched: matchedTotalNet,
            overall_status: overallStatus,
            billing_bucket: billingBucket,
            has_vendor_wz_history: effectiveHasWzHistory,
            reconciliation_mode: 'TIER1_PRIMARY',
            matched_driver_note: matchedDriverNote,
            target_site: targetSite,
            target_site_id: targetSiteId,
            target_site_hint: ksefInvoice.target_site_hint || null,
        };
    };
    /**
     * Architektura dwustopniowa:
     * - Najpierw uruchamia Tryb 1 (`reconcileInvoice`).
     * - Jeśli Tryb 1 wykazał PARTIAL_MATCH lub MISSING_WZ_ITEMS, uruchamia Tryb 2 (N-do-M saldo per pozycja + wymiar/aliasy).
     */
    KSeFReconciler.reconcileWithTier2Fallback = function (params) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s;
        var tier1 = this.reconcileInvoice(params);
        if (tier1.overall_status !== 'PARTIAL_MATCH' &&
            tier1.overall_status !== 'MISSING_WZ_ITEMS') {
            return tier1;
        }
        var ksefInvoice = params.ksefInvoice, deliveries = params.deliveries, _t = params.policy, policy = _t === void 0 ? matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY : _t, _u = params.vendorAliases, vendorAliases = _u === void 0 ? [] : _u;
        var maxVariance = (_b = (_a = policy.ksef_reconciliation_rules) === null || _a === void 0 ? void 0 : _a.max_price_variance_pct) !== null && _b !== void 0 ? _b : 5.0;
        var autoDiscounts = (_d = (_c = policy.ksef_reconciliation_rules) === null || _c === void 0 ? void 0 : _c.auto_approve_discounts) !== null && _d !== void 0 ? _d : true;
        var dateWindowDays = (_f = (_e = policy.ksef_reconciliation_rules) === null || _e === void 0 ? void 0 : _e.date_window_tolerance_days) !== null && _f !== void 0 ? _f : 45;
        var voiceDateWindowDays = (_h = (_g = policy.voice_rules) === null || _g === void 0 ? void 0 : _g.driver_note_date_window_days) !== null && _h !== void 0 ? _h : 2;
        var sanitizedVendorNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
        var siteHintUpper = (ksefInvoice.target_site_hint || '').toUpperCase().trim();
        // 1. Pobierz wszystkie WZ dostawcy w oknie (wg daty dokumentu lub created_at), włączając częściowo rozliczone i z izolacją budów
        var vendorDeliveries = deliveries
            .filter(function (d) {
            var _a, _b, _c, _d;
            var dNip = (((_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.vendor) === null || _b === void 0 ? void 0 : _b.nip) || '').replace(/\D/g, '');
            var isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
            var dDate = ((_c = d.metadata) === null || _c === void 0 ? void 0 : _c.document_date) || ((_d = d.metadata) === null || _d === void 0 ? void 0 : _d.created_at);
            var inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
            var siteCompat = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).compatible;
            return isSameVendor && inWindow && siteCompat;
        })
            .sort(function (a, b) {
            var _a, _b, _c, _d;
            // Priorytet 1: zgodność budowy jeśli faktura ma target_site_hint
            if (siteHintUpper) {
                var aMatch = isDeliveryCompatibleWithInvoiceSite(a, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
                var bMatch = isDeliveryCompatibleWithInvoiceSite(b, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch ? 0 : 1;
                if (aMatch !== bMatch)
                    return aMatch - bMatch;
            }
            var aDate = ((_a = a.metadata) === null || _a === void 0 ? void 0 : _a.document_date) || ((_b = a.metadata) === null || _b === void 0 ? void 0 : _b.created_at) || '';
            var bDate = ((_c = b.metadata) === null || _c === void 0 ? void 0 : _c.document_date) || ((_d = b.metadata) === null || _d === void 0 ? void 0 : _d.created_at) || '';
            return aDate.localeCompare(bDate);
        });
        // 1b. WZ tego samego dostawcy z INNYCH budów (wyłącznie do diagnostyki pomyłek przypisania budowy)
        var otherSiteDeliveries = deliveries.filter(function (d) {
            var _a, _b, _c, _d;
            var dNip = (((_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.vendor) === null || _b === void 0 ? void 0 : _b.nip) || '').replace(/\D/g, '');
            var isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
            var dDate = ((_c = d.metadata) === null || _c === void 0 ? void 0 : _c.document_date) || ((_d = d.metadata) === null || _d === void 0 ? void 0 : _d.created_at);
            var inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
            var siteCompat = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).compatible;
            return isSameVendor && inWindow && !siteCompat;
        });
        // 1c. WZ tego samego dostawcy spoza okna czasowego (do diagnostyki późnego fakturowania)
        var outOfWindowDeliveries = deliveries.filter(function (d) {
            var _a, _b, _c, _d;
            var dNip = (((_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.vendor) === null || _b === void 0 ? void 0 : _b.nip) || '').replace(/\D/g, '');
            var isSameVendor = !sanitizedVendorNip || dNip === sanitizedVendorNip;
            var dDate = ((_c = d.metadata) === null || _c === void 0 ? void 0 : _c.document_date) || ((_d = d.metadata) === null || _d === void 0 ? void 0 : _d.created_at);
            var inWindow = isWithinDateWindow(dDate, ksefInvoice.invoice_date, dateWindowDays);
            return isSameVendor && !inWindow;
        });
        var pool = [];
        for (var _i = 0, vendorDeliveries_1 = vendorDeliveries; _i < vendorDeliveries_1.length; _i++) {
            var d = vendorDeliveries_1[_i];
            var wzNumber = extractWzLabel(d);
            var isExactSiteMatch = isDeliveryCompatibleWithInvoiceSite(d, ksefInvoice.target_site_hint, ksefInvoice.site_candidate_ids).isExactSiteMatch;
            var documentDate = ((_j = d.metadata) === null || _j === void 0 ? void 0 : _j.document_date) || ((_k = d.metadata) === null || _k === void 0 ? void 0 : _k.created_at) || '';
            for (var _v = 0, _w = d.items || []; _v < _w.length; _v++) {
                var item = _w[_v];
                var otherAllocs = (item.invoice_allocations || []).filter(function (a) { return a.invoice_number !== ksefInvoice.invoice_number; });
                var usedRawOther = otherAllocs
                    .filter(function (a) { return a.match_track === 'RAW'; })
                    .reduce(function (s, a) { return s + a.quantity; }, 0);
                var usedNormOther = otherAllocs
                    .filter(function (a) { return a.match_track === 'NORMALIZED'; })
                    .reduce(function (s, a) { return s + a.quantity; }, 0);
                var normPerRaw = getNormPerRawRatio(item);
                var totalUsedAsRaw = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(usedRawOther + (normPerRaw > 0 ? usedNormOther / normPerRaw : usedNormOther));
                var totalUsedAsNorm = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(usedNormOther + usedRawOther * normPerRaw);
                // Jeśli WZ było wcześniej oznaczone legacy ksef_matched_invoice_no dla INNEJ faktury i nie ma jeszcze invoice_allocations,
                // traktujemy je jako w pełni zużyte tylko jeśli nie ma jawnych alokacji (backward compatibility)
                var legacyLockedByOther = Boolean((_l = d.financial_summary) === null || _l === void 0 ? void 0 : _l.ksef_matched_invoice_no) &&
                    ((_m = d.financial_summary) === null || _m === void 0 ? void 0 : _m.ksef_matched_invoice_no) !== ksefInvoice.invoice_number &&
                    (!item.invoice_allocations || item.invoice_allocations.length === 0) &&
                    ((_o = d.financial_summary) === null || _o === void 0 ? void 0 : _o.billing_status) !== 'PARTIALLY_BILLED' &&
                    ((_p = d.financial_summary) === null || _p === void 0 ? void 0 : _p.billing_status) !== 'OPEN';
                var remRaw = legacyLockedByOther
                    ? 0
                    : Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(item.raw.quantity - totalUsedAsRaw));
                var remNorm = legacyLockedByOther
                    ? 0
                    : Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(item.normalized.quantity - totalUsedAsNorm));
                if (remRaw <= 0.001 || remNorm <= 0.001) {
                    remRaw = 0;
                    remNorm = 0;
                }
                pool.push({
                    delivery: d,
                    wzNumber: wzNumber,
                    documentDate: documentDate,
                    isExactSiteMatch: isExactSiteMatch,
                    item: item,
                    remainingRawQty: remRaw,
                    remainingNormQty: remNorm,
                    normPerRaw: normPerRaw,
                    totalWzRawQty: item.raw.quantity,
                    otherInvoicedRawQty: Math.min(item.raw.quantity, totalUsedAsRaw),
                });
            }
        }
        var matchedResults = [];
        var matchedTotalNet = 0;
        var hasPriceAlert = false;
        var hasPartial = false;
        var hasUnitMismatch = false;
        var matchedItemsCount = 0;
        var unmatchedItemsCount = 0;
        var balanceRows = [];
        for (var _x = 0, _y = ksefInvoice.items; _x < _y.length; _x++) {
            var kItem = _y[_x];
            var matchedDeliveries = [];
            var accumulatedQty = 0;
            var weightedPriceSum = 0;
            var primaryTrack = 'UNMATCHED';
            var worstVariancePct = 0;
            var unitMismatchReason = void 0;
            var totalWzForThisItem = 0;
            var totalOtherInvForThisItem = 0;
            var rankedPool = [];
            for (var _z = 0, pool_1 = pool; _z < pool_1.length; _z++) {
                var cand = pool_1[_z];
                var rawEval = scoreProductNameMatch(kItem.name, cand.item.raw.name, vendorAliases, kItem.name_embedding, cand.item.raw.name_embedding);
                var normEval = !rawEval.matched
                    ? scoreProductNameMatch(kItem.name, cand.item.normalized.standard_name, vendorAliases, kItem.name_embedding, cand.item.normalized.name_embedding || cand.item.raw.name_embedding)
                    : { matched: false, score: 0 };
                if (!rawEval.matched && !normEval.matched)
                    continue;
                totalWzForThisItem += cand.totalWzRawQty;
                totalOtherInvForThisItem += cand.otherInvoicedRawQty;
                var track = rawEval.matched ? 'RAW' : 'NORMALIZED';
                var availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
                if (availQty <= 0.001)
                    continue;
                var candUnit = normalizeUnit(track === 'RAW' ? cand.item.raw.unit : cand.item.normalized.unit);
                var invUnit = normalizeUnit(kItem.unit);
                if (candUnit && invUnit && candUnit !== invUnit && cand.item.conversion.multiplier === 1) {
                    unitMismatchReason = "Niezgodno\u015B\u0107 jednostek: WZ ma \"".concat(candUnit, "\", a faktura \"").concat(invUnit, "\" (brak regu\u0142y przeliczeniowej).");
                    continue;
                }
                var nameScore = rawEval.matched ? rawEval.score : normEval.score;
                var wzPrice = track === 'RAW' ? cand.item.raw.unit_price_net : cand.item.normalized.unit_price_net;
                var priceTieScore = computePriceTieScore(wzPrice, kItem.unit_price_net, maxVariance);
                rankedPool.push({ cand: cand, track: track, nameScore: nameScore, priceTieScore: priceTieScore, wzPrice: wzPrice });
            }
            rankedPool.sort(function (a, b) {
                if (Math.abs(a.nameScore - b.nameScore) >= 50) {
                    return b.nameScore - a.nameScore;
                }
                if (a.priceTieScore !== b.priceTieScore) {
                    return b.priceTieScore - a.priceTieScore;
                }
                if (a.nameScore !== b.nameScore) {
                    return b.nameScore - a.nameScore;
                }
                if (a.cand.isExactSiteMatch !== b.cand.isExactSiteMatch) {
                    return (b.cand.isExactSiteMatch ? 1 : 0) - (a.cand.isExactSiteMatch ? 1 : 0);
                }
                return a.cand.documentDate.localeCompare(b.cand.documentDate);
            });
            for (var _0 = 0, rankedPool_1 = rankedPool; _0 < rankedPool_1.length; _0++) {
                var ranked = rankedPool_1[_0];
                if (accumulatedQty >= kItem.quantity - 0.001)
                    break;
                var cand = ranked.cand, track = ranked.track, wzPrice = ranked.wzPrice;
                var availQty = track === 'RAW' ? cand.remainingRawQty : cand.remainingNormQty;
                if (availQty <= 0.001)
                    continue;
                var needed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty);
                var takeQty = Math.min(availQty, needed);
                if (track === 'RAW') {
                    cand.remainingRawQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingRawQty - takeQty));
                    if (cand.remainingRawQty <= 0.001) {
                        cand.remainingRawQty = 0;
                        cand.remainingNormQty = 0;
                    }
                    else {
                        var normUsed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(takeQty * cand.normPerRaw);
                        cand.remainingNormQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingNormQty - normUsed));
                    }
                }
                else {
                    cand.remainingNormQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingNormQty - takeQty));
                    if (cand.remainingNormQty <= 0.001) {
                        cand.remainingNormQty = 0;
                        cand.remainingRawQty = 0;
                    }
                    else {
                        var rawUsed = cand.normPerRaw > 0
                            ? deterministic_math_engine_1.DeterministicMathEngine.roundUnits(takeQty / cand.normPerRaw)
                            : takeQty;
                        cand.remainingRawQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(cand.remainingRawQty - rawUsed));
                    }
                }
                accumulatedQty = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(accumulatedQty + takeQty);
                weightedPriceSum += wzPrice * takeQty;
                if (primaryTrack === 'UNMATCHED')
                    primaryTrack = track;
                var varianceResult = deterministic_math_engine_1.DeterministicMathEngine.calculatePriceVariance({
                    priceWz: wzPrice,
                    priceKsef: kItem.unit_price_net,
                });
                if (varianceResult.variancePct > worstVariancePct) {
                    worstVariancePct = varianceResult.variancePct;
                }
                matchedDeliveries.push({
                    reconciliation_id: cand.delivery.reconciliation_id,
                    wz_number: cand.wzNumber,
                    lp: cand.item.lp,
                    quantity: takeQty,
                    unit_price_net: wzPrice,
                    match_track: track,
                });
            }
            var missingQty = Math.max(0, deterministic_math_engine_1.DeterministicMathEngine.roundUnits(kItem.quantity - accumulatedQty));
            if (totalWzForThisItem > 0) {
                var totalInvoiced = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(totalOtherInvForThisItem + accumulatedQty);
                balanceRows.push({
                    item_name: kItem.name,
                    total_wz_qty: deterministic_math_engine_1.DeterministicMathEngine.roundUnits(totalWzForThisItem),
                    total_invoiced_qty: totalInvoiced,
                    remaining_wz_qty: deterministic_math_engine_1.DeterministicMathEngine.roundUnits(Math.max(0, totalWzForThisItem - totalInvoiced)),
                    unit: kItem.unit,
                });
            }
            if (matchedDeliveries.length === 0) {
                unmatchedItemsCount++;
                if (unitMismatchReason)
                    hasUnitMismatch = true;
                // Diagnostyka krzyżowa: czy ta pozycja jest na WZ dostawcy przypisanym do INNEJ budowy?
                var crossSiteHintReason = void 0;
                if (!unitMismatchReason && otherSiteDeliveries.length > 0) {
                    for (var _1 = 0, otherSiteDeliveries_1 = otherSiteDeliveries; _1 < otherSiteDeliveries_1.length; _1++) {
                        var od = otherSiteDeliveries_1[_1];
                        var odWzNo = extractWzLabel(od);
                        var odSite = ((_q = od.parties) === null || _q === void 0 ? void 0 : _q.target_site) || 'inna budowa';
                        for (var _2 = 0, _3 = od.items || []; _2 < _3.length; _2++) {
                            var oItem = _3[_2];
                            var otherAllocs = (oItem.invoice_allocations || []).filter(function (a) { return a.invoice_number !== ksefInvoice.invoice_number; });
                            var usedOther = otherAllocs.reduce(function (s, a) { return s + a.quantity; }, 0);
                            var remOther = oItem.raw.quantity - usedOther;
                            if (remOther <= 0.001)
                                continue;
                            var rawHit = scoreProductNameMatch(kItem.name, oItem.raw.name, vendorAliases, kItem.name_embedding, oItem.raw.name_embedding);
                            var normHit = !rawHit.matched
                                ? scoreProductNameMatch(kItem.name, oItem.normalized.standard_name, vendorAliases, kItem.name_embedding, oItem.normalized.name_embedding || oItem.raw.name_embedding)
                                : { matched: false, score: 0 };
                            if (rawHit.matched || normHit.matched) {
                                crossSiteHintReason = "\u26A0\uFE0F Znaleziono na WZ ".concat(odWzNo, " (budowa: ").concat(odSite, ", wolne: ").concat(remOther, " ").concat(oItem.raw.unit, ") \u2014 kliknij pozycj\u0119, aby przepi\u0105\u0107 budow\u0119.");
                                break;
                            }
                        }
                        if (crossSiteHintReason)
                            break;
                    }
                }
                // Diagnostyka okna czasowego: czy ta pozycja jest na starszej WZ poza oknem dat?
                if (!unitMismatchReason && !crossSiteHintReason && outOfWindowDeliveries.length > 0) {
                    for (var _4 = 0, outOfWindowDeliveries_1 = outOfWindowDeliveries; _4 < outOfWindowDeliveries_1.length; _4++) {
                        var owd = outOfWindowDeliveries_1[_4];
                        var owdWzNo = extractWzLabel(owd);
                        var owdDate = (((_r = owd.metadata) === null || _r === void 0 ? void 0 : _r.document_date) || ((_s = owd.metadata) === null || _s === void 0 ? void 0 : _s.created_at) || '').slice(0, 10) || '?';
                        for (var _5 = 0, _6 = owd.items || []; _5 < _6.length; _5++) {
                            var oItem = _6[_5];
                            var otherAllocs = (oItem.invoice_allocations || []).filter(function (a) { return a.invoice_number !== ksefInvoice.invoice_number; });
                            var usedOther = otherAllocs.reduce(function (s, a) { return s + a.quantity; }, 0);
                            var remOther = oItem.raw.quantity - usedOther;
                            if (remOther <= 0.001)
                                continue;
                            var rawHit = scoreProductNameMatch(kItem.name, oItem.raw.name, vendorAliases, kItem.name_embedding, oItem.raw.name_embedding);
                            var normHit = !rawHit.matched
                                ? scoreProductNameMatch(kItem.name, oItem.normalized.standard_name, vendorAliases, kItem.name_embedding, oItem.normalized.name_embedding || oItem.raw.name_embedding)
                                : { matched: false, score: 0 };
                            if (rawHit.matched || normHit.matched) {
                                crossSiteHintReason = "\u26A0\uFE0F Znaleziono na starszej WZ ".concat(owdWzNo, " z dnia ").concat(owdDate, " (poza oknem ").concat(dateWindowDays, " dni, wolne: ").concat(remOther, " ").concat(oItem.raw.unit, ").");
                                break;
                            }
                        }
                        if (crossSiteHintReason)
                            break;
                    }
                }
                matchedResults.push({
                    ksef_item_name: kItem.name,
                    ksef_quantity: kItem.quantity,
                    ksef_unit: kItem.unit,
                    ksef_price_net: kItem.unit_price_net,
                    ksef_total_net: kItem.total_net,
                    matched_quantity_total: 0,
                    missing_quantity: kItem.quantity,
                    matched_deliveries: [],
                    match_track: 'UNMATCHED',
                    wz_price_net: null,
                    variance_pct: null,
                    variance_amount: null,
                    status: unitMismatchReason ? 'UNIT_MISMATCH' : 'UNMATCHED',
                    alert_reason: unitMismatchReason ||
                        crossSiteHintReason ||
                        'Brak pasujących wolnych pozycji w WZ tego dostawcy.',
                });
                continue;
            }
            matchedItemsCount++;
            var avgWzPrice = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(weightedPriceSum / accumulatedQty);
            var overallVariance = deterministic_math_engine_1.DeterministicMathEngine.calculatePriceVariance({
                priceWz: avgWzPrice,
                priceKsef: kItem.unit_price_net,
            });
            matchedTotalNet = deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(matchedTotalNet + deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(accumulatedQty * kItem.unit_price_net));
            var status_2 = 'AUTO_APPROVED';
            var alertReason = void 0;
            if (worstVariancePct > maxVariance || overallVariance.variancePct > maxVariance) {
                status_2 = 'HITL_PRICE_ALERT';
                hasPriceAlert = true;
                alertReason = "\uD83D\uDEA8 Tryb 2: Przekroczono tolerancj\u0119 ceny (+".concat(overallVariance.variancePct, "% > ").concat(maxVariance, "%).");
            }
            else if (missingQty > 0.01) {
                status_2 = 'PARTIAL_MATCH';
                hasPartial = true;
                alertReason = "\u26A0\uFE0F Tryb 2: Pokryto ".concat(accumulatedQty, " z ").concat(kItem.quantity, " ").concat(kItem.unit, " z pozosta\u0142ych sald WZ (brakuje ").concat(missingQty, " ").concat(kItem.unit, ").");
            }
            else if (overallVariance.isPriceDecrease && autoDiscounts) {
                alertReason = "\u2705 Tryb 2: Pokryto 100% z pozosta\u0142ego salda WZ (rabat -".concat(Math.abs(overallVariance.variancePct), "%).");
            }
            else {
                alertReason = "\u2705 Tryb 2: Pokryto 100% z salda WZ (".concat(matchedDeliveries.length, " pozycji WZ).");
            }
            matchedResults.push({
                ksef_item_name: kItem.name,
                ksef_quantity: kItem.quantity,
                ksef_unit: kItem.unit,
                ksef_price_net: kItem.unit_price_net,
                ksef_total_net: kItem.total_net,
                matched_reconciled_id: matchedDeliveries[0].reconciliation_id,
                matched_lp: matchedDeliveries[0].lp,
                matched_quantity_total: accumulatedQty,
                missing_quantity: missingQty,
                matched_deliveries: matchedDeliveries,
                match_track: primaryTrack,
                wz_price_net: avgWzPrice,
                variance_pct: overallVariance.variancePct,
                variance_amount: overallVariance.varianceAmount,
                status: status_2,
                alert_reason: alertReason,
            });
        }
        // Zbierz wolnych kandydatów WZ do ręcznego połączenia nazw (aaa <-> aaab) jeśli zostały braki
        var unmatchedWzCandidates = pool
            .filter(function (p) { return p.remainingRawQty > 0.001; })
            .slice(0, 40)
            .map(function (p) {
            var _a, _b, _c;
            return ({
                reconciliation_id: p.delivery.reconciliation_id,
                wz_number: p.wzNumber,
                document_date: ((_a = p.delivery.metadata) === null || _a === void 0 ? void 0 : _a.document_date) || ((_b = p.delivery.metadata) === null || _b === void 0 ? void 0 : _b.created_at) || null,
                target_site: (_c = p.delivery.parties) === null || _c === void 0 ? void 0 : _c.target_site,
                lp: p.item.lp,
                raw_name: p.item.raw.name,
                remaining_qty: p.remainingRawQty,
                unit: p.item.raw.unit,
                unit_price_net: p.item.raw.unit_price_net,
            });
        });
        var overallStatus = 'FULLY_MATCHED';
        if (matchedItemsCount === 0 && unmatchedItemsCount > 0) {
            overallStatus = 'MISSING_WZ_ITEMS';
        }
        else if (hasPriceAlert) {
            overallStatus = 'PRICE_DISCREPANCY';
        }
        else if (hasPartial || unmatchedItemsCount > 0 || hasUnitMismatch) {
            overallStatus = 'PARTIAL_MATCH';
        }
        // Dziedzicz budowę z dopasowanych WZ
        var targetSite = tier1.target_site || null;
        var targetSiteId = tier1.target_site_id || null;
        if (matchedItemsCount > 0) {
            var usedIds_1 = new Set(matchedResults.flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.reconciliation_id; }); }));
            var usedDels = vendorDeliveries.filter(function (d) { return usedIds_1.has(d.reconciliation_id); });
            var uniqueSites = Array.from(new Set(usedDels
                .map(function (d) { var _a, _b; return (_b = (_a = d.parties) === null || _a === void 0 ? void 0 : _a.target_site) === null || _b === void 0 ? void 0 : _b.trim(); })
                .filter(function (s) { return Boolean(s && s !== 'Nie przypisano'); })));
            var uniqueSiteIds = Array.from(new Set(usedDels.map(function (d) { var _a; return (_a = d.parties) === null || _a === void 0 ? void 0 : _a.target_site_id; }).filter(function (id) { return Boolean(id); })));
            if (uniqueSites.length > 0)
                targetSite = uniqueSites.join(', ');
            if (uniqueSiteIds.length === 1)
                targetSiteId = uniqueSiteIds[0];
        }
        var tier2Improved = matchedTotalNet > tier1.total_net_wz_matched + 0.01 ||
            overallStatus === 'FULLY_MATCHED' ||
            (overallStatus === 'PARTIAL_MATCH' && tier1.overall_status === 'MISSING_WZ_ITEMS');
        if (!tier2Improved && unmatchedWzCandidates.length === 0) {
            return tier1;
        }
        return __assign(__assign({}, tier1), { item_matches: tier2Improved ? matchedResults : tier1.item_matches, total_net_wz_matched: tier2Improved ? matchedTotalNet : tier1.total_net_wz_matched, overall_status: tier2Improved ? overallStatus : tier1.overall_status, billing_bucket: tier2Improved && overallStatus !== 'MISSING_WZ_ITEMS'
                ? 'WITH_WZ'
                : tier1.billing_bucket, has_vendor_wz_history: tier1.has_vendor_wz_history, reconciliation_mode: tier2Improved ? 'TIER2_FALLBACK_BALANCE' : 'TIER1_PRIMARY', tier1_initial_status: tier1.overall_status, tier2_summary_note: tier2Improved
                ? "Tryb 1 wykaza\u0142 \"".concat(tier1.overall_status, "\", a Tryb 2 (weryfikacja salda N-do-M) przeliczy\u0142 pozosta\u0142e ilo\u015Bci na WZ dostawcy i uzyska\u0142 status \"").concat(overallStatus, "\".")
                : undefined, vendor_balance_snapshot: balanceRows.length > 0 ? balanceRows : undefined, unmatched_wz_candidates: unmatchedWzCandidates.length > 0 ? unmatchedWzCandidates : undefined, target_site: targetSite, target_site_id: targetSiteId, target_site_hint: ksefInvoice.target_site_hint || null });
    };
    /**
     * Szuka meldunku kierowcy typu „kupiłem w punkcie A na budowę X, faktura na KSeF”
     */
    KSeFReconciler.findMatchingDriverNote = function (invoice, driverNotes, dateWindowDays) {
        var _a;
        if (!driverNotes || driverNotes.length === 0)
            return null;
        var invoiceNip = (invoice.vendor_nip || '').replace(/\D/g, '');
        var invCandidateIds = (invoice.site_candidate_ids || []).filter(Boolean);
        var invSiteHintCanon = canonicalizeTextForMatch(invoice.target_site_hint || '');
        var bestNote = null;
        var bestScore = -1;
        for (var _i = 0, driverNotes_1 = driverNotes; _i < driverNotes_1.length; _i++) {
            var note = driverNotes_1[_i];
            var isDirectKsef = note.purchase_mode === 'DIRECT_KSEF' ||
                note.wz_ref === 'DIRECT_KSEF' ||
                /ksef|na\s+faktur/i.test(note.raw_text || '');
            if (!isDirectKsef)
                continue;
            var noteDate = note.event_date || ((_a = note.created_at_iso) === null || _a === void 0 ? void 0 : _a.slice(0, 10));
            var inInvoiceWindow = (0, driver_note_matcher_1.isCalendarDateInWindow)(noteDate, invoice.invoice_date, dateWindowDays);
            var inDeliveryWindow = invoice.delivery_date
                ? (0, driver_note_matcher_1.isCalendarDateInWindow)(noteDate, invoice.delivery_date, dateWindowDays)
                : false;
            if (!inInvoiceWindow && !inDeliveryWindow)
                continue;
            // Izolacja budów: jeśli zarówno faktura jak i nagranie mają przypisaną budowę i są rozłączne, nie łączymy
            if (note.site_id && invCandidateIds.length > 0 && !invCandidateIds.includes(note.site_id)) {
                continue;
            }
            if (invSiteHintCanon &&
                invSiteHintCanon !== 'NIE PRZYPISANO' &&
                note.site_hint &&
                invCandidateIds.length === 0) {
                var noteSiteCanon = canonicalizeTextForMatch(note.site_hint);
                if (noteSiteCanon &&
                    !invSiteHintCanon.includes(noteSiteCanon) &&
                    !noteSiteCanon.includes(invSiteHintCanon)) {
                    continue;
                }
            }
            var noteNip = (note.vendor_nip_hint || '').replace(/\D/g, '');
            if (noteNip && invoiceNip && noteNip !== invoiceNip) {
                continue;
            }
            var vendorMatches = Boolean(noteNip && invoiceNip && noteNip === invoiceNip) ||
                isVendorHintMatching(note.vendor_hint, invoice.vendor_name);
            var itemMatches = (note.items || []).some(function (ni) {
                return invoice.items.some(function (ii) { return isDriverItemApproxMatching(ii.name, ni.name); });
            });
            if (vendorMatches || itemMatches) {
                var minDayDiff = Math.min(calendarDateDiffDays(noteDate, invoice.invoice_date), invoice.delivery_date ? calendarDateDiffDays(noteDate, invoice.delivery_date) : 999);
                var siteExactBonus = note.site_id && invCandidateIds.includes(note.site_id) ? 30 : 0;
                var score = (itemMatches ? 100 : 0) +
                    (vendorMatches ? 50 : 0) +
                    siteExactBonus -
                    minDayDiff * 5;
                if (score > bestScore) {
                    bestScore = score;
                    bestNote = note;
                }
            }
        }
        return bestNote;
    };
    return KSeFReconciler;
}());
exports.KSeFReconciler = KSeFReconciler;
