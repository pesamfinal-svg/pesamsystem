"use strict";
// src/lib/biuro/wz-search.ts
// Szybkie wyszukiwanie dokumentów WZ w pamięci (0 ms dla 300–1000 WZ):
// - przeszukuje nagłówek ORAZ Tor 1 (raw) i Tor 2 (normalized.standard_name)
// - ignoruje polskie znaki i wielkość liter
// - rozbija zapytanie na tokeny ("kołek mont" -> ["kolek", "mont"])
// - obsługuje podstawowe synonimy i rdzenie budowlane ("rozporowy" <-> "montazu" <-> "wbij" <-> "kotwa")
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
exports.normalizeSearchText = normalizeSearchText;
exports.expandTokenSynonyms = expandTokenSynonyms;
exports.tokenizeSearchQuery = tokenizeSearchQuery;
exports.buildDeliverySearchHaystack = buildDeliverySearchHaystack;
exports.doesTextMatchTokenizedQuery = doesTextMatchTokenizedQuery;
exports.doesWzMatchLocalQuery = doesWzMatchLocalQuery;
exports.scoreTextMatchForLookup = scoreTextMatchForLookup;
function normalizeSearchText(text) {
    return (text || '')
        .toLowerCase()
        .replace(/[ąćęłńóśźż]/g, function (ch) {
        var map = {
            ą: 'a',
            ć: 'c',
            ę: 'e',
            ł: 'l',
            ń: 'n',
            ó: 'o',
            ś: 's',
            ź: 'z',
            ż: 'z',
        };
        return map[ch] || ch;
    })
        .replace(/(\d),(\d)/g, '$1.$2')
        .replace(/[×*]/g, 'x')
        .replace(/[^a-z0-9.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
// Grupy synonimów i skrótów hurtowni budowlanych (każdy element jest już po normalizeSearchText)
var CONSTRUCTION_SYNONYM_GROUPS = [
    ['kolek', 'kolki', 'kolkow', 'kotwa', 'kotwy', 'dybel', 'dyble'],
    ['rozp', 'rozpor', 'rozporow', 'rozporowy', 'rozporowe', 'mont', 'montaz', 'montazu', 'montazowy', 'szybkiego', 'wbij', 'wbijany', 'wbijania'],
    ['wkret', 'wkrety', 'wkretow', 'sruba', 'sruby', 'blachowkret', 'farmerski'],
    ['wiertlo', 'wiertla', 'wiertel', 'sds'],
    ['tasma', 'tasmy', 'malarska', 'tynkarska', 'pakowa'],
    ['pianka', 'piana', 'pianki', 'piany', 'poliuretan'],
    ['silikon', 'akryl', 'uszczelniacz', 'masa'],
    ['wkladka', 'wkladki', 'zamek', 'benedek', 'gerda', 'patent'],
    ['tarcza', 'tarcze', 'tarcz', 'dysk', 'sciernica'],
    ['folia', 'folii', 'plandeka', 'stretch'],
    ['rekawice', 'rekawiczki', 'ochronne', 'robocze'],
    ['klej', 'zaprawa', 'tynk', 'gips', 'szpachla'],
    ['profil', 'profile', 'ceownik', 'katownik', 'ud', 'cd', 'cw', 'uw'],
    ['plyta', 'plyty', 'gk', 'gipsowo', 'osb'],
    ['gwozdzie', 'gwozdz', 'gwozdzi', 'papowe', 'budowlane'],
];
var SYNONYM_LOOKUP = new Map();
for (var _i = 0, CONSTRUCTION_SYNONYM_GROUPS_1 = CONSTRUCTION_SYNONYM_GROUPS; _i < CONSTRUCTION_SYNONYM_GROUPS_1.length; _i++) {
    var group = CONSTRUCTION_SYNONYM_GROUPS_1[_i];
    for (var _a = 0, group_1 = group; _a < group_1.length; _a++) {
        var term = group_1[_a];
        SYNONYM_LOOKUP.set(term, group);
    }
}
function expandTokenSynonyms(token) {
    var clean = normalizeSearchText(token);
    if (!clean)
        return [];
    var variants = new Set([clean]);
    // Jeśli token jest prefiksem/nadzbiorem znanego synonimu (min. 4 znaki), dołącz grupę synonimów
    if (clean.length >= 4) {
        for (var _i = 0, _a = SYNONYM_LOOKUP.entries(); _i < _a.length; _i++) {
            var _b = _a[_i], key = _b[0], group = _b[1];
            if (key.startsWith(clean) || clean.startsWith(key)) {
                for (var _c = 0, group_2 = group; _c < group_2.length; _c++) {
                    var g = group_2[_c];
                    variants.add(g);
                }
            }
        }
    }
    else {
        var exact = SYNONYM_LOOKUP.get(clean);
        if (exact) {
            for (var _d = 0, exact_1 = exact; _d < exact_1.length; _d++) {
                var g = exact_1[_d];
                variants.add(g);
            }
        }
    }
    return Array.from(variants);
}
function tokenizeSearchQuery(query) {
    var norm = normalizeSearchText(query);
    if (!norm)
        return [];
    var rawTokens = norm.split(' ').filter(Boolean);
    var tokens = [];
    for (var _i = 0, rawTokens_1 = rawTokens; _i < rawTokens_1.length; _i++) {
        var t = rawTokens_1[_i];
        tokens.push(t);
        // Rozbij zapis typu 8x120 lub 8l120 na dodatkowe składowe ("8", "120") przy porównywaniu
        var dimMatch = t.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
        if (dimMatch) {
            tokens.push(dimMatch[1], dimMatch[2]);
        }
    }
    return Array.from(new Set(tokens));
}
function buildDeliverySearchHaystack(del) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    var itemParts = (del.items || []).flatMap(function (it) {
        var _a, _b, _c, _d;
        return [
            ((_a = it.raw) === null || _a === void 0 ? void 0 : _a.name) || '',
            ((_b = it.raw) === null || _b === void 0 ? void 0 : _b.ocr_raw_name) || '',
            ((_c = it.normalized) === null || _c === void 0 ? void 0 : _c.standard_name) || '',
            ((_d = it.conversion) === null || _d === void 0 ? void 0 : _d.formula) || '',
        ];
    });
    var rawJoined = __spreadArray([
        del.reconciliation_id || '',
        ((_a = del.metadata) === null || _a === void 0 ? void 0 : _a.source_wz_id) || '',
        ((_c = (_b = del.parties) === null || _b === void 0 ? void 0 : _b.vendor) === null || _c === void 0 ? void 0 : _c.name) || '',
        ((_e = (_d = del.parties) === null || _d === void 0 ? void 0 : _d.vendor) === null || _e === void 0 ? void 0 : _e.nip) || '',
        ((_f = del.parties) === null || _f === void 0 ? void 0 : _f.target_site) || '',
        ((_g = del.parties) === null || _g === void 0 ? void 0 : _g.raw_site_hint) || '',
        ((_h = del.driver_audit) === null || _h === void 0 ? void 0 : _h.driver_audio_text) || '',
        ((_j = del.driver_audit) === null || _j === void 0 ? void 0 : _j.driver_note_comment) || ''
    ], itemParts, true).join(' ');
    // Dodaj wersję z rozbitymi wymiarami np. 8l120 -> "8l120 8 120", 8x120 -> "8x120 8 120"
    var normalized = normalizeSearchText(rawJoined);
    var expandedDims = normalized.replace(/\b(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)\b/g, '$& $1 $2');
    return expandedDims;
}
function doesTextMatchTokenizedQuery(haystack, query) {
    var normQuery = normalizeSearchText(query);
    if (!normQuery)
        return true;
    var rawWords = normQuery.split(' ').filter(Boolean);
    if (rawWords.length === 0)
        return true;
    // Każdy wpisany wyraz musi znaleźć się w tekście (bezpośrednio lub przez synonim/rdzeń)
    return rawWords.every(function (word) {
        var dimMatch = word.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
        if (dimMatch) {
            return haystack.includes(dimMatch[1]) && haystack.includes(dimMatch[2]);
        }
        var variants = expandTokenSynonyms(word);
        return variants.some(function (v) { return haystack.includes(v); });
    });
}
function doesWzMatchLocalQuery(del, query) {
    if (!query.trim())
        return true;
    var haystack = buildDeliverySearchHaystack(del);
    return doesTextMatchTokenizedQuery(haystack, query);
}
function scoreTextMatchForLookup(query, candidateText) {
    var qWords = normalizeSearchText(query).split(' ').filter(function (w) { return w.length > 1; });
    if (qWords.length === 0)
        return { tokenOverlapRatio: 0, matchedCount: 0, totalTokens: 0 };
    var normCand = normalizeSearchText(candidateText).replace(/\b(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)\b/g, '$& $1 $2');
    var matchedCount = 0;
    for (var _i = 0, qWords_1 = qWords; _i < qWords_1.length; _i++) {
        var w = qWords_1[_i];
        var dimMatch = w.match(/^(\d+(?:\.\d+)?)[xl](\d+(?:\.\d+)?)$/);
        if (dimMatch) {
            if (normCand.includes(dimMatch[1]) && normCand.includes(dimMatch[2])) {
                matchedCount++;
            }
            continue;
        }
        var variants = expandTokenSynonyms(w);
        if (variants.some(function (v) { return normCand.includes(v); })) {
            matchedCount++;
        }
    }
    return {
        tokenOverlapRatio: matchedCount / qWords.length,
        matchedCount: matchedCount,
        totalTokens: qWords.length,
    };
}
