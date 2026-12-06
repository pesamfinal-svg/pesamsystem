"use strict";
// src/lib/biuro/normalization/dimensional-discovery.agent.ts
//
// Podagent Odkrywania Geometrii (Dimensional Discovery Agent)
// Analizuje ciąg tekstowy pod kątem wymiarów geometrycznych (np. 1250/2500 -> 3.125 m2, 3 MB -> 3 mb, OPAK.50SZT -> 50 szt)
// Wnioskuje regułę przeliczeniową i dopasowuje do Kanonu PESAM.
// Zgodny ze specyfikacją biuro-ai.md §Część 2/3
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
exports.DimensionalDiscoveryAgent = void 0;
var genai_1 = require("@google/genai");
var deterministic_math_engine_1 = require("./deterministic-math.engine");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
var DimensionalDiscoveryAgent = /** @class */ (function () {
    function DimensionalDiscoveryAgent() {
    }
    /**
     * Główna metoda odkrywania geometrii i reguły przeliczeniowej.
     */
    DimensionalDiscoveryAgent.discover = function (params) {
        return __awaiter(this, void 0, void 0, function () {
            var rawName, rawUnit, vendorNip, regexResult, llmPromise, timeoutPromise, llmResult, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        rawName = params.rawName, rawUnit = params.rawUnit, vendorNip = params.vendorNip;
                        regexResult = this.discoverFromRegex(rawName, rawUnit, vendorNip);
                        if (regexResult && regexResult.confidence_score >= 0.95) {
                            return [2 /*return*/, regexResult];
                        }
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, , 4]);
                        llmPromise = this.discoverFromLlm(rawName, rawUnit, vendorNip);
                        timeoutPromise = new Promise(function (resolve) { return setTimeout(function () { return resolve(null); }, 6000); });
                        return [4 /*yield*/, Promise.race([llmPromise, timeoutPromise])];
                    case 2:
                        llmResult = _a.sent();
                        if (llmResult) {
                            return [2 /*return*/, llmResult];
                        }
                        return [3 /*break*/, 4];
                    case 3:
                        err_1 = _a.sent();
                        console.warn('[DimensionalDiscoveryAgent] LLM discovery error, falling back to regex or 1:1 default:', err_1);
                        return [3 /*break*/, 4];
                    case 4:
                        // Fallback: jeśli regex dał jakikolwiek wynik (nawet z niższą pewnością) lub 1:1
                        if (regexResult) {
                            return [2 /*return*/, regexResult];
                        }
                        // Ostateczny bezpieczny domyślny przelicznik 1:1 (wymagający weryfikacji HITL)
                        return [2 /*return*/, {
                                vendor_nip: vendorNip,
                                vendor_raw_name: rawName,
                                vendor_invoiced_unit: rawUnit || 'szt',
                                canonical_product_id: 'MAT-GENERIC-ITEM',
                                canonical_name: rawName,
                                pesam_accounting_unit: (rawUnit === 'm2' || rawUnit === 'mb' || rawUnit === 'kg') ? rawUnit : 'szt',
                                conversion_rule: {
                                    multiplier: 1.0,
                                    formula: '1:1 (Brak wykrytych wymiarów geometrycznych)',
                                    operation: 'STATIC',
                                },
                                confidence_score: 0.60,
                                is_high_confidence: false,
                                hitl_reason: 'Nie wykryto jednoznacznych wymiarów geometrycznych w nazwie produktu. Wymagana akceptacja przelicznika.',
                                source: 'REGEX_DETERMINISTIC',
                            }];
                }
            });
        });
    };
    /**
     * Deterministyczna analiza regex dla standardowych formatów budowlanych w Polsce
     */
    DimensionalDiscoveryAgent.discoverFromRegex = function (rawName, rawUnit, vendorNip) {
        var upper = rawName.toUpperCase();
        // ── 1. Płyty (OSB, G-K, MFP, cementowo-wiórowe) -> m² ──
        // Format: 1250/2500, 1250x2500, 1200x2600, 1200/2000 itp.
        var boardDimMatch = upper.match(/(\d{3,4})[\s/xX*]+(\d{3,4})/);
        if (boardDimMatch && (upper.includes('OSB') || upper.includes('PŁYTA') || upper.includes('PLYTA') || upper.includes('G-K') || upper.includes('KNAUF') || upper.includes('RIGIPS') || upper.includes('REGIPS'))) {
            var dimA = parseInt(boardDimMatch[1], 10);
            var dimB = parseInt(boardDimMatch[2], 10);
            // Konwersja z mm na metry
            var lengthM = Math.max(dimA, dimB) / 1000.0;
            var widthM = Math.min(dimA, dimB) / 1000.0;
            var areaM2 = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(lengthM * widthM);
            var isOsb = upper.includes('OSB');
            var thicknessMatch = upper.match(/(?:GR\.?|GRUBOSC|GRUBŚĆ|\b)(\d{1,2}(?:\.\d)?)\s*(?:MM|\b)/);
            var thickness = thicknessMatch ? "".concat(thicknessMatch[1], "mm") : '10mm';
            var canonicalId = isOsb ? "MAT-DREW-OSB-".concat(thickness.replace('.', '_')) : "MAT-GK-".concat(thickness.replace('.', '_'));
            var canonicalName = isOsb ? "P\u0142yta OSB-3 gr. ".concat(thickness) : "P\u0142yta gipsowo-kartonowa gr. ".concat(thickness);
            return {
                vendor_nip: vendorNip,
                vendor_raw_name: rawName,
                vendor_invoiced_unit: rawUnit || 'szt',
                canonical_product_id: canonicalId,
                canonical_name: canonicalName,
                pesam_accounting_unit: 'm2',
                conversion_rule: {
                    multiplier: areaM2,
                    formula: "".concat(widthM, "m * ").concat(lengthM, "m = ").concat(areaM2, " m2/szt"),
                    operation: 'MULTIPLY',
                },
                confidence_score: 0.98,
                is_high_confidence: true,
                source: 'REGEX_DETERMINISTIC',
            };
        }
        // ── 2. Profile stalowe (C-50, U-50, CD-60, UD-27, CW, UW) -> mb ──
        // Format: 3 MB, 3MB, 3.0M, 4 MB, 2.6M itp.
        var profileMatch = upper.match(/PROFIL\s+([A-Z0-9-]+).*?(\d+(?:\.\d+)?)\s*(?:MB|MFO|M\b)/i)
            || upper.match(/PROFIL.*?(?:C|U|CD|UD|CW|UW)[- ]?(\d{2,3})[^\d]*(\d+(?:\.\d+)?)\s*(?:MB|M\b)/i);
        if (profileMatch || upper.includes('PROFIL')) {
            var lengthMatch = upper.match(/(\d+(?:\.\d+)?)\s*(?:MB|MFO|M\b)/i);
            var meters = lengthMatch ? parseFloat(lengthMatch[1]) : 3.0;
            var profileTypeMatch = upper.match(/(?:PROFIL\s+)?([CUW][D]?[ -]?\d{2,3})/i);
            var typeCode = profileTypeMatch ? profileTypeMatch[1].replace(/\s+/g, '-').toUpperCase() : 'C-50';
            return {
                vendor_nip: vendorNip,
                vendor_raw_name: rawName,
                vendor_invoiced_unit: rawUnit || 'szt',
                canonical_product_id: "MAT-STAL-".concat(typeCode.replace(/[^A-Z0-9-]/g, '')),
                canonical_name: "Profil stalowy \u015Bcienny/obwodowy ".concat(typeCode),
                pesam_accounting_unit: 'mb',
                conversion_rule: {
                    multiplier: meters,
                    formula: "1 szt = ".concat(meters, " mb"),
                    operation: 'MULTIPLY',
                },
                confidence_score: 0.96,
                is_high_confidence: true,
                source: 'REGEX_DETERMINISTIC',
            };
        }
        // ── 3. Wkręty, kołki, łączniki (Paczki i opakowania) -> szt ──
        var packMatch = upper.match(/(?:OPAK\.?|OP\.?|PACZKA|PACK|TYP\s+[A-Z]+\s+A?)\s*(\d{2,4})\s*(?:SZT|\b)/i)
            || upper.match(/(\d{2,4})\s*SZT/i);
        if (packMatch && (upper.includes('WKRĘT') || upper.includes('WKRET') || upper.includes('KOŁK') || upper.includes('KOLK') || upper.includes('KLIMAS') || upper.includes('TEX'))) {
            var count = parseInt(packMatch[1], 10);
            var isTex = upper.includes('TEX') || upper.includes('WKRĘT') || upper.includes('WKRET');
            var canonicalId = isTex ? 'MAT-WKRET-TEX' : 'MAT-KOLKI-SM';
            var canonicalName = isTex ? 'Wkręty samowiercące / montażowe' : 'Kołki szybkiego montażu';
            return {
                vendor_nip: vendorNip,
                vendor_raw_name: rawName,
                vendor_invoiced_unit: rawUnit || 'opak',
                canonical_product_id: canonicalId,
                canonical_name: canonicalName,
                pesam_accounting_unit: 'szt',
                conversion_rule: {
                    multiplier: count,
                    formula: "1 opak = ".concat(count, " szt"),
                    operation: 'MULTIPLY',
                },
                confidence_score: 0.95,
                is_high_confidence: true,
                source: 'REGEX_DETERMINISTIC',
            };
        }
        // ── 4. Chemia budowlana, kleje, gipsy (Worki, wiadra) -> kg / l ──
        var weightMatch = upper.match(/(\d+(?:\.\d+)?)\s*(?:KG|LITR|L\b)/i);
        if (weightMatch && (upper.includes('KLEJ') || upper.includes('GIPS') || upper.includes('TYNK') || upper.includes('GRUNT') || upper.includes('FARBA'))) {
            var weight = parseFloat(weightMatch[1]);
            var isLiquid = upper.includes('GRUNT') || upper.includes('FARBA') || upper.match(/\bL\b/i);
            var unit = isLiquid ? 'l' : 'kg';
            return {
                vendor_nip: vendorNip,
                vendor_raw_name: rawName,
                vendor_invoiced_unit: rawUnit || 'szt',
                canonical_product_id: "MAT-CHEM-".concat(isLiquid ? 'LIQUID' : 'DRY', "-").concat(weight),
                canonical_name: rawName,
                pesam_accounting_unit: unit,
                conversion_rule: {
                    multiplier: weight,
                    formula: "1 opak = ".concat(weight, " ").concat(unit),
                    operation: 'MULTIPLY',
                },
                confidence_score: 0.95,
                is_high_confidence: true,
                source: 'REGEX_DETERMINISTIC',
            };
        }
        // ── 5. Narzędzia, taśmy, wiertła, piany, silikony, worki na śmieci (1 szt = 1 szt) -> szt ──
        var isDryBulkBag = upper.includes('KLEJ') || upper.includes('GIPS') || upper.includes('TYNK') || upper.includes('CEMENT') || upper.includes('ZAPRAWA');
        var normalizedRawUnit = (rawUnit || 'szt').toLowerCase().replace(/\./g, '').trim();
        var isBagUnitPieceOrPack = normalizedRawUnit === 'szt' || normalizedRawUnit === 'op' || normalizedRawUnit === 'opak' || normalizedRawUnit === 'pacz' || normalizedRawUnit === 'rol' || normalizedRawUnit === 'kpl' || !rawUnit;
        if (((upper.includes('WORKI') || upper.includes('WOREK')) && !isDryBulkBag && isBagUnitPieceOrPack) ||
            upper.includes('TAŚMA') || upper.includes('TASMA') ||
            upper.includes('WIERTŁO') || upper.includes('WIERTLO') ||
            upper.includes('PIANA') || upper.includes('SILIKON') ||
            upper.includes('AKRYL') || upper.includes('NÓŻ') || upper.includes('NOZ') ||
            upper.includes('TUSZ') || upper.includes('FOLIA') || upper.includes('RĘKAWIC')) {
            return {
                vendor_nip: vendorNip,
                vendor_raw_name: rawName,
                vendor_invoiced_unit: rawUnit || 'szt',
                canonical_product_id: "MAT-SZT-".concat(rawName.replace(/[^A-Z0-9]/gi, '').slice(0, 12).toUpperCase()),
                canonical_name: rawName,
                pesam_accounting_unit: 'szt',
                conversion_rule: {
                    multiplier: 1.0,
                    formula: "1 ".concat(rawUnit || 'szt', " = 1 szt"),
                    operation: 'STATIC',
                },
                confidence_score: 0.96,
                is_high_confidence: true,
                source: 'REGEX_DETERMINISTIC',
            };
        }
        return null;
    };
    /**
     * Wnioskowanie semantyczne za pomocą modelu Gemini dla złożonych opisów
     */
    DimensionalDiscoveryAgent.discoverFromLlm = function (rawName, rawUnit, vendorNip) {
        return __awaiter(this, void 0, void 0, function () {
            var prompt, response, parsed, upperName, isBagItem, confidence;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        prompt = "Jeste\u015B in\u017Cynierem kosztorysantem i architektem danych w firmie budowlanej PESAM.\nPrzeanalizuj pozycj\u0119 materia\u0142ow\u0105 z hurtowni i wydob\u0105d\u017A regu\u0142\u0119 przeliczenia na jednostki kosztorysowe (m2, mb, szt, kg, l):\nNazwa surowa: \"".concat(rawName, "\"\nJednostka z faktury/WZ: \"").concat(rawUnit, "\"\nNIP Dostawcy: \"").concat(vendorNip, "\"\n\nZadanie:\n1. Odczytaj wymiary geometryczne (np. grubo\u015B\u0107, d\u0142ugo\u015B\u0107, szeroko\u015B\u0107, obj\u0119to\u015B\u0107, sztuki w paczce).\n2. Wyznacz jednostk\u0119 docelow\u0105 PESAM ('m2' | 'mb' | 'szt' | 'kg' | 'l').\n3. Podaj mno\u017Cnik (multiplier) dla 1 jednostki surowej. Pami\u0119taj: NIE licz kwot, podaj tylko fizyczny mno\u017Cnik.\n4. Okre\u015Bl poziom pewno\u015Bci (confidence 0.0 - 1.0).\n5. WA\u017BNE: Dla pozycji typu WORKI NA \u015AMIECI / WORKI NA GRUZ / WORKI (np. \"240L\", \"380L\") sprzedawanych w jednostce \"szt\" lub \"op\", liczba z \"L\" to pojemno\u015B\u0107 worka, NIE ilo\u015B\u0107 litr\u00F3w p\u0142ynu! Dla takich pozycji zawsze zwr\u00F3\u0107 pesam_accounting_unit: \"szt\" i multiplier: 1.");
                        return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                                model: 'gemini-2.5-flash',
                                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                                config: {
                                    temperature: 0.1,
                                    responseMimeType: 'application/json',
                                    responseSchema: {
                                        type: genai_1.Type.OBJECT,
                                        properties: {
                                            canonical_product_id: { type: genai_1.Type.STRING },
                                            canonical_name: { type: genai_1.Type.STRING },
                                            pesam_accounting_unit: { type: genai_1.Type.STRING, enum: ['m2', 'mb', 'szt', 'kg', 'l', 'kpl'] },
                                            multiplier: { type: genai_1.Type.NUMBER },
                                            formula: { type: genai_1.Type.STRING },
                                            confidence_score: { type: genai_1.Type.NUMBER },
                                            reasoning: { type: genai_1.Type.STRING }
                                        },
                                        required: ['canonical_product_id', 'canonical_name', 'pesam_accounting_unit', 'multiplier', 'formula', 'confidence_score']
                                    }
                                }
                            }, { maxRetries: 2, baseDelayMs: 1000, label: 'DimensionalDiscovery' })];
                    case 1:
                        response = _a.sent();
                        parsed = JSON.parse(response.text || '{}');
                        if (!parsed.multiplier || parsed.multiplier <= 0)
                            return [2 /*return*/, null];
                        upperName = rawName.toUpperCase();
                        isBagItem = (upperName.includes('WORKI') || upperName.includes('WOREK')) && parsed.pesam_accounting_unit === 'l';
                        if (isBagItem) {
                            return [2 /*return*/, {
                                    vendor_nip: vendorNip,
                                    vendor_raw_name: rawName,
                                    vendor_invoiced_unit: rawUnit || 'szt',
                                    canonical_product_id: "MAT-SZT-".concat(rawName.replace(/[^A-Z0-9]/gi, '').slice(0, 12).toUpperCase()),
                                    canonical_name: rawName,
                                    pesam_accounting_unit: 'szt',
                                    conversion_rule: {
                                        multiplier: 1.0,
                                        formula: "1 ".concat(rawUnit || 'szt', " = 1 szt"),
                                        operation: 'STATIC',
                                    },
                                    confidence_score: 0.96,
                                    is_high_confidence: true,
                                    source: 'REGEX_DETERMINISTIC',
                                }];
                        }
                        confidence = parsed.confidence_score || 0.85;
                        return [2 /*return*/, {
                                vendor_nip: vendorNip,
                                vendor_raw_name: rawName,
                                vendor_invoiced_unit: rawUnit || 'szt',
                                canonical_product_id: parsed.canonical_product_id || 'MAT-AUTO-DISCOVERED',
                                canonical_name: parsed.canonical_name || rawName,
                                pesam_accounting_unit: parsed.pesam_accounting_unit,
                                conversion_rule: {
                                    multiplier: parsed.multiplier,
                                    formula: parsed.formula || "1 ".concat(rawUnit, " = ").concat(parsed.multiplier, " ").concat(parsed.pesam_accounting_unit),
                                    operation: 'MULTIPLY',
                                },
                                confidence_score: confidence,
                                is_high_confidence: confidence >= 0.95,
                                hitl_reason: confidence < 0.95 ? "Wymaga potwierdzenia cz\u0142owieka (Pewno\u015B\u0107: ".concat(Math.round(confidence * 100), "%): ").concat(parsed.reasoning) : undefined,
                                source: 'LLM_SEMANTIC_DISCOVERY',
                            }];
                }
            });
        });
    };
    return DimensionalDiscoveryAgent;
}());
exports.DimensionalDiscoveryAgent = DimensionalDiscoveryAgent;
