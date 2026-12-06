"use strict";
// src/lib/biuro/site-matcher.ts
//
// Wspólny, deterministyczny moduł dopasowania nazwy/kodu budowy z dokumentu (WZ / FV / meldunek)
// do oficjalnej listy budów w Firestore (`sites`).
// Obsługuje kody dwuznakowe (np. "TC", "H1", "PV", "SK") oraz wykrywa niejednoznaczność (AMBIGUOUS)
// i brak dopasowania (UNMATCHED) do obsługi w trybie HITL.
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SITE_STOP_WORDS = void 0;
exports.stemPolishSiteToken = stemPolishSiteToken;
exports.canonicalizeSiteText = canonicalizeSiteText;
exports.tokenizeSiteText = tokenizeSiteText;
exports.matchSiteFromHint = matchSiteFromHint;
exports.SITE_STOP_WORDS = new Set([
    'NA', 'DO', 'UL', 'NR', 'PRZY', 'OD', 'ZE', 'WE', 'POD', 'ZA', 'PO',
    'BUDOWA', 'BUDOWY', 'BUDOWIE', 'PLAC', 'ULICA', 'DOSTAWA', 'DOSTAWY', 'OBIEKT',
    'HALA', 'HALI', 'MAG', 'DZIALKA', 'KIEROWNIK', 'KSEF', 'FV', 'WZ', 'MIEJSCE',
]);
var POLISH_SITE_SUFFIXES = [
    'ACH', 'AMI', 'OWI', 'EMU', 'EGO', 'YCH', 'IMI', 'OM',
    'A', 'E', 'I', 'U', 'Y',
];
function stemPolishSiteToken(token) {
    var clean = canonicalizeSiteText(token);
    if (clean.length < 5)
        return clean;
    for (var _i = 0, POLISH_SITE_SUFFIXES_1 = POLISH_SITE_SUFFIXES; _i < POLISH_SITE_SUFFIXES_1.length; _i++) {
        var suffix = POLISH_SITE_SUFFIXES_1[_i];
        if (clean.endsWith(suffix) && clean.length - suffix.length >= 4) {
            return clean.slice(0, -suffix.length);
        }
    }
    return clean;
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
function canonicalizeSiteText(text) {
    return (text || '')
        .toUpperCase()
        .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
        var m = {
            'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
            'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
        };
        return m[ch] || ch;
    })
        .replace(/\s+/g, ' ')
        .trim();
}
function tokenizeSiteText(text) {
    return canonicalizeSiteText(text)
        .split(/[\s,./\-()]+/)
        .filter(function (t) { return t.length >= 2 && !exports.SITE_STOP_WORDS.has(t); });
}
function matchSiteFromHint(rawHint, sites, siteAliases) {
    var trimmedHint = (rawHint || '').trim();
    if (!trimmedHint) {
        return {
            status: 'UNMATCHED',
            matchedSiteId: null,
            matchedSiteName: 'Nie przypisano',
            rawSiteHint: null,
            candidates: [],
            confidence: 0,
            match_method: 'UNMATCHED',
        };
    }
    var hintCan = canonicalizeSiteText(trimmedHint);
    // 1. Sprawdź zapamiętane aliasy (np. "STOMIL SOŁTYS" -> konkretna budowa)
    if (siteAliases && siteAliases.length > 0 && sites && sites.length > 0) {
        var matchedAlias_1 = siteAliases.find(function (alias) { return canonicalizeSiteText(alias.canonical_hint || alias.raw_hint) === hintCan; });
        if (matchedAlias_1) {
            var targetSite = sites.find(function (s) { return s.id === matchedAlias_1.target_site_id; });
            if (targetSite) {
                var siteName = (targetSite.name || targetSite.location || targetSite.id || '').trim();
                var cand = __assign({ id: targetSite.id, name: siteName }, (targetSite.location ? { location: targetSite.location } : {}));
                return {
                    status: 'MATCHED',
                    matchedSiteId: targetSite.id,
                    matchedSiteName: siteName,
                    rawSiteHint: trimmedHint,
                    candidates: [cand],
                    matchedByAlias: true,
                    confidence: 88,
                    match_method: 'ALIAS',
                };
            }
        }
    }
    var hintTokens = tokenizeSiteText(trimmedHint);
    if (hintTokens.length === 0 || !sites || sites.length === 0) {
        return {
            status: 'UNMATCHED',
            matchedSiteId: null,
            matchedSiteName: trimmedHint,
            rawSiteHint: trimmedHint,
            candidates: [],
            confidence: 0,
            match_method: 'UNMATCHED',
        };
    }
    var scored = [];
    for (var _i = 0, sites_1 = sites; _i < sites_1.length; _i++) {
        var site = sites_1[_i];
        var siteName = (site.name || site.location || site.id || '').trim();
        var siteNameCan = canonicalizeSiteText(site.name || '');
        var siteLocCan = canonicalizeSiteText(site.location || '');
        var nameTokens = tokenizeSiteText(site.name || '');
        var locTokens = tokenizeSiteText(site.location || '');
        var score = 0;
        var matchedHintTokens = 0;
        var hadStemOrPrefix = false;
        var hadFuzzyTypo = false;
        var _loop_1 = function (ht) {
            if (ht.length < 4) {
                // Krótkie kody (np. "TC", "H1", "PV") muszą dopasowywać się wyłącznie dokładnie
                if (nameTokens.includes(ht)) {
                    score += 10;
                    matchedHintTokens++;
                }
                else if (locTokens.includes(ht)) {
                    score += 6;
                    matchedHintTokens++;
                }
                return "continue";
            }
            var htStem = stemPolishSiteToken(ht);
            var maxTypos = ht.length >= 7 ? 2 : 1;
            if (nameTokens.includes(ht)) {
                score += 10;
                matchedHintTokens++;
            }
            else if (nameTokens.some(function (nt) {
                return nt.length >= 4 &&
                    (stemPolishSiteToken(nt) === htStem || nt.startsWith(ht) || ht.startsWith(nt));
            })) {
                score += 8;
                matchedHintTokens++;
                hadStemOrPrefix = true;
            }
            else if (nameTokens.some(function (nt) { return nt.length >= 4 && levenshteinDistance(ht, nt) <= maxTypos; })) {
                score += 6;
                matchedHintTokens++;
                hadFuzzyTypo = true;
            }
            else if (locTokens.includes(ht)) {
                score += 6;
                matchedHintTokens++;
            }
            else if (locTokens.some(function (lt) {
                return lt.length >= 4 &&
                    (stemPolishSiteToken(lt) === htStem || lt.startsWith(ht) || ht.startsWith(lt));
            })) {
                score += 5;
                matchedHintTokens++;
                hadStemOrPrefix = true;
            }
            else if (locTokens.some(function (lt) { return lt.length >= 4 && levenshteinDistance(ht, lt) <= maxTypos; })) {
                score += 3;
                matchedHintTokens++;
                hadFuzzyTypo = true;
            }
        };
        for (var _a = 0, hintTokens_1 = hintTokens; _a < hintTokens_1.length; _a++) {
            var ht = hintTokens_1[_a];
            _loop_1(ht);
        }
        if (matchedHintTokens === 0)
            continue;
        // Bonus za większy udział dopasowanych tokenów z rawHint
        score += Math.round((matchedHintTokens / hintTokens.length) * 15);
        // Bonus za pełną podfrazę w nazwie (np. "TC DEBICA H400" w "TC DEBICA H400 SCIANA")
        if (hintCan.length >= 2 && siteNameCan.includes(hintCan)) {
            score += 25;
        }
        else if (hintCan.length >= 3 && siteLocCan.includes(hintCan)) {
            score += 12;
        }
        // Bonus za dokładne dopasowanie całej nazwy
        if (siteNameCan === hintCan) {
            score += 40;
        }
        scored.push({
            candidate: __assign({ id: site.id, name: siteName }, (site.location ? { location: site.location } : {})),
            score: score,
            hadStemOrPrefix: hadStemOrPrefix,
            hadFuzzyTypo: hadFuzzyTypo,
        });
    }
    if (scored.length === 0) {
        return {
            status: 'UNMATCHED',
            matchedSiteId: null,
            matchedSiteName: trimmedHint,
            rawSiteHint: trimmedHint,
            candidates: [],
            confidence: 0,
            match_method: 'UNMATCHED',
        };
    }
    scored.sort(function (a, b) {
        if (b.score !== a.score)
            return b.score - a.score;
        return a.candidate.name.localeCompare(b.candidate.name, 'pl');
    });
    var topScore = scored[0].score;
    var tiedTop = scored.filter(function (s) { return s.score === topScore; });
    if (tiedTop.length === 1) {
        var top_1 = tiedTop[0];
        var best = top_1.candidate;
        var confidence = 100;
        var matchMethod = 'EXACT';
        if (top_1.hadFuzzyTypo) {
            confidence = 68;
            matchMethod = 'FUZZY_TYPO';
        }
        else if (top_1.hadStemOrPrefix) {
            confidence = 88;
            matchMethod = 'STEM_OR_PREFIX';
        }
        return {
            status: 'MATCHED',
            matchedSiteId: best.id,
            matchedSiteName: best.name,
            rawSiteHint: trimmedHint,
            candidates: [best],
            confidence: confidence,
            match_method: matchMethod,
        };
    }
    return {
        status: 'AMBIGUOUS',
        matchedSiteId: null,
        matchedSiteName: trimmedHint,
        rawSiteHint: trimmedHint,
        candidates: scored.map(function (s) { return s.candidate; }),
        confidence: 45,
        match_method: 'AMBIGUOUS',
    };
}
