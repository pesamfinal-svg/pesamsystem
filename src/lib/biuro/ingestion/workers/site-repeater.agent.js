"use strict";
// src/lib/biuro/ingestion/workers/site-repeater.agent.ts
//
// Warunkowy Agent Repeater lokalizacji (II przebieg).
// Uruchamiany WYŁĄCZNIE wtedy, gdy główny odczyt nie znalazł żadnego dopisku budowy (`target_site_hint`).
// Ignoruje tabele towarów i skupia się na komentarzach, uwagach, dopiskach ręcznych i pieczątkach.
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
exports.SiteRepeaterAgent = void 0;
var genai_1 = require("@google/genai");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
var SiteRepeaterAgent = /** @class */ (function () {
    function SiteRepeaterAgent() {
    }
    SiteRepeaterAgent.findSiteHint = function (params) {
        return __awaiter(this, void 0, void 0, function () {
            var buffer, mimeType, extractedText, documentNumber, documentType, activeSites, _a, siteAliases, sitesListText, aliasesText, prompt, parts, effectiveMime, response, parsed, hint, rawConf, normalizedConf, err_1;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        buffer = params.buffer, mimeType = params.mimeType, extractedText = params.extractedText, documentNumber = params.documentNumber, documentType = params.documentType, activeSites = params.activeSites, _a = params.siteAliases, siteAliases = _a === void 0 ? [] : _a;
                        if (!buffer && (!extractedText || !extractedText.trim())) {
                            return [2 /*return*/, { found: false, target_site_hint: null, evidence: null, confidence: 0 }];
                        }
                        sitesListText = activeSites.length > 0
                            ? activeSites.map(function (s) { return (s.location ? "- ".concat(s.name, " (").concat(s.location, ")") : "- ".concat(s.name)); }).join('\n')
                            : '- (brak aktywnych budów na liście)';
                        aliasesText = siteAliases.length > 0
                            ? siteAliases.map(function (a) { return "- \"".concat(a.raw_hint, "\" -> ").concat(a.target_site_name); }).join('\n')
                            : '- (brak zapamiętanych aliasów)';
                        prompt = "Jeste\u015B wyspecjalizowanym Agentem Repeater lokalizacji (II przebieg) w systemie budowlanym PESAM.\nG\u0142\u00F3wny odczyt dokumentu ".concat(documentType || 'WZ/FV', " (").concat(documentNumber || 'brak numeru', ") nie znalaz\u0142 miejsca dostawy / budowy.\nTwoim JEDYNYM zadaniem jest przeszukanie dokumentu pod k\u0105tem przeoczonej nazwy budowy, kodu lub dopisku miejsca dostawy.\n\nLISTA AKTYWNYCH BUD\u00D3W PESAM:\n").concat(sitesListText, "\n\nZNANE ALIASOWE SKR\u00D3TY BUD\u00D3W:\n").concat(aliasesText, "\n\nINSTRUKCJE KRYTYCZNE:\n1. CA\u0141KOWICIE ZIGNORUJ tabel\u0119 towar\u00F3w, ilo\u015Bci, jednostki i ceny!\n2. Skup si\u0119 wy\u0142\u0105cznie na:\n   - polach: \"Komentarz:\", \"Dodatkowy opis\", \"Tre\u015B\u0107 informacji\", \"Uwagi:\", \"Opis:\", \"Budowa:\", \"Miejsce dostawy:\", \"Odbiorca / Adres dostawy\",\n   - odr\u0119cznych dopiskach d\u0142ugopisem (np. na g\u00F3rze, z boku, przy podpisie odbiorcy),\n   - piecz\u0105tkach oraz kr\u00F3tkich kodach literowych/liczbowych pasuj\u0105cych do listy bud\u00F3w PESAM (np. \"TC\", \"H400\", \"RYGLICE\", \"TUCH\u00D3W\", \"MAGAZYN\").\n3. ZASADA ANTY-HALUCYNACYJNA: Je\u015Bli na dokumencie naprawd\u0119 nie ma \u017BADNEJ wzmianki o miejscu dostawy ani \u017Cadnego dopisku, zwr\u00F3\u0107 found: false, target_site_hint: null, confidence: 0. NIE zgaduj budowy po samych materia\u0142ach!\n4. Je\u015Bli znajdziesz dopisek, zwr\u00F3\u0107 dok\u0142adnie przepisany fragment w target_site_hint oraz kr\u00F3tkie uzasadnienie w evidence (np. \"Pole Komentarz: TC\" lub \"Dopisek r\u0119czny przy podpisie: na Magazyn\").");
                        parts = [{ text: prompt }];
                        if (extractedText && extractedText.trim()) {
                            parts.push({ text: "\nTEKST DOKUMENTU:\n---\n".concat(extractedText.slice(0, 12000), "\n---") });
                        }
                        else if (buffer) {
                            effectiveMime = mimeType === 'application/pdf' || (mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('image/'))
                                ? mimeType
                                : 'application/pdf';
                            parts.push({
                                inlineData: {
                                    mimeType: effectiveMime,
                                    data: buffer.toString('base64'),
                                },
                            });
                        }
                        _b.label = 1;
                    case 1:
                        _b.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                                model: 'gemini-2.5-flash',
                                contents: [{ role: 'user', parts: parts }],
                                config: {
                                    temperature: 0.1,
                                    responseMimeType: 'application/json',
                                    responseSchema: {
                                        type: genai_1.Type.OBJECT,
                                        properties: {
                                            found: { type: genai_1.Type.BOOLEAN },
                                            target_site_hint: { type: genai_1.Type.STRING, nullable: true },
                                            evidence: { type: genai_1.Type.STRING, nullable: true },
                                            confidence: { type: genai_1.Type.NUMBER, description: 'Pewność od 0 do 1 (np. 0.72)' },
                                        },
                                        required: ['found', 'confidence'],
                                    },
                                },
                            }, { label: "SiteRepeaterAgent(".concat(documentNumber || 'doc', ")") })];
                    case 2:
                        response = _b.sent();
                        parsed = JSON.parse(response.text || '{}');
                        hint = typeof parsed.target_site_hint === 'string' ? parsed.target_site_hint.trim() : '';
                        if (!parsed.found || !hint || hint.toUpperCase() === 'NIE PRZYPISANO') {
                            return [2 /*return*/, { found: false, target_site_hint: null, evidence: parsed.evidence || null, confidence: 0 }];
                        }
                        rawConf = typeof parsed.confidence === 'number' ? parsed.confidence : 0.7;
                        normalizedConf = rawConf > 1 ? Math.min(1, rawConf / 100) : Math.max(0, Math.min(1, rawConf));
                        return [2 /*return*/, {
                                found: true,
                                target_site_hint: hint,
                                evidence: typeof parsed.evidence === 'string' ? parsed.evidence.trim() : null,
                                confidence: normalizedConf,
                            }];
                    case 3:
                        err_1 = _b.sent();
                        console.warn('[SiteRepeaterAgent] Błąd II przebiegu:', err_1);
                        return [2 /*return*/, { found: false, target_site_hint: null, evidence: null, confidence: 0 }];
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    return SiteRepeaterAgent;
}());
exports.SiteRepeaterAgent = SiteRepeaterAgent;
