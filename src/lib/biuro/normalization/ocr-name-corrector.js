"use strict";
// src/lib/biuro/normalization/ocr-name-corrector.ts
//
// Deterministyczny korektor nazw pozycji po odczycie OCR (0 ms, bez dodatkowego LLM).
// Zachowuje pierwotny tekst w `ocr_raw_name` zawsze wtedy, gdy wprowadzi korektę,
// aby nie utracić oryginalnego śladu dokumentu.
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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyDeterministicNameCorrection = applyDeterministicNameCorrection;
exports.loadKnownVendorItemNames = loadKnownVendorItemNames;
exports.correctOcrItemNames = correctOcrItemNames;
var admin_1 = require("@/lib/firebase/admin");
var OCR_WORD_CORRECTIONS = [
    // Najczęstsze zniekształcenia polskich słów budowlanych bez polskich znaków / z błędami OCR
    [/\bWKRET([YA]?)\b/gi, 'WKRĘT$1'],
    [/\bWKR[EĘ]T([YA]?)\s+D0\b/gi, 'WKRĘT$1 DO'],
    [/\bPLYTA\b/gi, 'PŁYTA'],
    [/\bPLYT([AY])\b/gi, 'PŁYT$1'],
    [/\bKOLKI\b/gi, 'KOŁKI'],
    [/\bKOLEK\b/gi, 'KOŁEK'],
    [/\bSROB([AY])\b/gi, 'ŚRUB$1'],
    [/\bSRUB([AY])\b/gi, 'ŚRUB$1'],
    [/\bWKLADK([AI])\b/gi, 'WKŁADK$1'],
    [/\bTASMA\b/gi, 'TAŚMA'],
    [/\bGLADZ\b/gi, 'GŁADŹ'],
    [/\bNAR0Z([A-Z]*)\b/gi, 'NAROŻ$1'],
    [/\bPRZEW0D\b/gi, 'PRZEWÓD'],
    [/\bLACZNIK\b/gi, 'ŁĄCZNIK'],
    [/\bZASLEPK([AI])\b/gi, 'ZAŚLEPK$1'],
    [/\bUSZCZELK([AI])\b/gi, 'USZCZELK$1'],
];
/**
 * Naprawia oczywiste zamiany cyfr w środku słów literowych (np. `D0` -> `DO`, `M0NT` -> `MONT`),
 * nie ruszając tokenów wymiarowych i kodów z przewagą cyfr (np. `12,5MM`, `30/30`, `72W`, `C-50`).
 */
function fixDigitConfusionInWords(text) {
    return text
        .split(/(\s+)/)
        .map(function (token) {
        if (!token.trim())
            return token;
        // Nie ruszaj tokenów zawierających separatory wymiarów / kodów ani samych liczb
        if (/[\/\-.,*]/.test(token) || /^\d+[a-zA-Z]*$/.test(token)) {
            return token;
        }
        // Tylko długie słowa z wyraźną przewagą liter (min. 4 znaki, co najmniej 3 litery)
        var letters = (token.match(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g) || []).length;
        if (token.length >= 4 && letters >= 3 && letters >= token.length - 1) {
            return token.replace(/0/g, 'O');
        }
        return token;
    })
        .join('');
}
function normalizeForSimilarity(s) {
    return s
        .toUpperCase()
        .replace(/[Ą]/g, 'A')
        .replace(/[Ć]/g, 'C')
        .replace(/[Ę]/g, 'E')
        .replace(/[Ł]/g, 'L')
        .replace(/[Ń]/g, 'N')
        .replace(/[Ó]/g, 'O')
        .replace(/[Ś]/g, 'S')
        .replace(/[ŹŻ]/g, 'Z')
        .replace(/\s+/g, ' ')
        .trim();
}
function levenshtein(a, b) {
    var m = a.length;
    var n = b.length;
    if (m === 0)
        return n;
    if (n === 0)
        return m;
    var dp = Array.from({ length: n + 1 }, function (_, j) { return j; });
    for (var i = 1; i <= m; i++) {
        var prev = dp[0];
        dp[0] = i;
        for (var j = 1; j <= n; j++) {
            var temp = dp[j];
            if (a[i - 1] === b[j - 1]) {
                dp[j] = prev;
            }
            else {
                dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
            }
            prev = temp;
        }
    }
    return dp[n];
}
function similarityScore(a, b) {
    var na = normalizeForSimilarity(a);
    var nb = normalizeForSimilarity(b);
    if (!na || !nb)
        return 0;
    if (na === nb)
        return 1;
    var maxLen = Math.max(na.length, nb.length);
    return 1 - levenshtein(na, nb) / maxLen;
}
/**
 * Porównuje liczby w dwóch nazwach (wymiary, przekroje, długości).
 * Chroni przed nadpisaniem np. "PŁYTA GK 12,5MM" nazwą "PŁYTA GK 9,5MM".
 */
function hasSameNumericTokens(a, b) {
    var numsA = (a.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return x.replace(',', '.'); }).join('|');
    var numsB = (b.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return x.replace(',', '.'); }).join('|');
    return numsA === numsB;
}
function applyDeterministicNameCorrection(rawName, knownVendorNames) {
    if (knownVendorNames === void 0) { knownVendorNames = []; }
    var original = rawName.trim();
    if (!original)
        return { corrected: original, changed: false };
    var next = original.replace(/\s+/g, ' ').trim();
    next = fixDigitConfusionInWords(next);
    for (var _i = 0, OCR_WORD_CORRECTIONS_1 = OCR_WORD_CORRECTIONS; _i < OCR_WORD_CORRECTIONS_1.length; _i++) {
        var _a = OCR_WORD_CORRECTIONS_1[_i], pattern = _a[0], replacement = _a[1];
        next = next.replace(pattern, replacement);
    }
    // 1. Korekta per-token (pojedyncze słowa z literówką OCR wobec słownika tego dostawcy)
    if (knownVendorNames.length > 0) {
        var knownWordMap_1 = new Map();
        for (var _b = 0, knownVendorNames_1 = knownVendorNames; _b < knownVendorNames_1.length; _b++) {
            var cand = knownVendorNames_1[_b];
            for (var _c = 0, _d = cand.split(/\s+/); _c < _d.length; _c++) {
                var w = _d[_c];
                var cleanW = normalizeForSimilarity(w);
                if (cleanW.length >= 5 && !/\d/.test(cleanW) && !knownWordMap_1.has(cleanW)) {
                    knownWordMap_1.set(cleanW, w);
                }
            }
        }
        if (knownWordMap_1.size > 0) {
            var knownKeys_1 = Array.from(knownWordMap_1.keys());
            next = next
                .split(/(\s+)/)
                .map(function (tok) {
                var cleanTok = normalizeForSimilarity(tok);
                if (cleanTok.length < 5 || /\d/.test(cleanTok) || knownWordMap_1.has(cleanTok)) {
                    return tok;
                }
                var bestWord = null;
                var bestDist = 2;
                for (var _i = 0, knownKeys_2 = knownKeys_1; _i < knownKeys_2.length; _i++) {
                    var kw = knownKeys_2[_i];
                    if (Math.abs(kw.length - cleanTok.length) > 1)
                        continue;
                    var d = levenshtein(cleanTok, kw);
                    if (d === 1 && d < bestDist) {
                        bestDist = d;
                        bestWord = knownWordMap_1.get(kw);
                    }
                }
                return bestWord || tok;
            })
                .join('');
        }
    }
    // 2. Dopasowanie całonazwowe do znanych nazw z katalogu tego dostawcy
    //    (tylko przy bardzo wysokim podobieństwie >= 0.86 i identycznych liczbach wymiarowych!)
    if (knownVendorNames.length > 0) {
        var bestName = null;
        var bestScore = 0;
        for (var _e = 0, knownVendorNames_2 = knownVendorNames; _e < knownVendorNames_2.length; _e++) {
            var candidate = knownVendorNames_2[_e];
            if (!candidate || !hasSameNumericTokens(next, candidate))
                continue;
            var score = similarityScore(next, candidate);
            if (score >= 0.86 && score > bestScore) {
                bestScore = score;
                bestName = candidate;
            }
        }
        if (bestName) {
            next = bestName;
        }
    }
    return {
        corrected: next,
        changed: next !== original,
    };
}
function loadKnownVendorItemNames(vendorNip) {
    return __awaiter(this, void 0, void 0, function () {
        var sanitizedNip, snap, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    sanitizedNip = (vendorNip || '').replace(/\D/g, '');
                    if (!sanitizedNip)
                        return [2 /*return*/, []];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection("vendor_catalogs/".concat(sanitizedNip, "/items"))
                            .limit(200)
                            .get()];
                case 2:
                    snap = _b.sent();
                    return [2 /*return*/, snap.docs
                            .map(function (d) { var _a; return ((_a = d.data()) === null || _a === void 0 ? void 0 : _a.vendor_raw_name) || ''; })
                            .filter(Boolean)];
                case 3:
                    _a = _b.sent();
                    return [2 /*return*/, []];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function correctOcrItemNames(payload) {
    return __awaiter(this, void 0, void 0, function () {
        var knownNames, correctedItems;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    if (!payload.items || payload.items.length === 0)
                        return [2 /*return*/, payload];
                    return [4 /*yield*/, loadKnownVendorItemNames((_b = (_a = payload.document) === null || _a === void 0 ? void 0 : _a.seller) === null || _b === void 0 ? void 0 : _b.nip)];
                case 1:
                    knownNames = _c.sent();
                    correctedItems = payload.items.map(function (item) {
                        var _a = applyDeterministicNameCorrection(item.raw_name, knownNames), corrected = _a.corrected, changed = _a.changed;
                        if (!changed)
                            return item;
                        return __assign(__assign({}, item), { ocr_raw_name: item.ocr_raw_name || item.raw_name, raw_name: corrected });
                    });
                    return [2 /*return*/, __assign(__assign({}, payload), { items: correctedItems })];
            }
        });
    });
}
