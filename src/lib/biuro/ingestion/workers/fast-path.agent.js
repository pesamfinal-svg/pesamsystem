"use strict";
// src/lib/biuro/ingestion/workers/fast-path.agent.ts
//
// Agent Szybki (Digital Fast Path)
// Dla plików PDF z cyfrową warstwą tekstu (np. eksport z Comarch Optima).
// Deterministyczna ekstrakcja tekstu (0 zł) + lekka strukturyzacja tabeli z korektą polskich znaków.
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
exports.FastPathWorkerAgent = void 0;
var genai_1 = require("@google/genai");
var pdf_fast_extractor_1 = require("@/lib/pdf/pdf-fast-extractor");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
var FastPathWorkerAgent = /** @class */ (function () {
    function FastPathWorkerAgent() {
    }
    FastPathWorkerAgent.process = function (buffer, fileName, vendorRulesContext) {
        return __awaiter(this, void 0, void 0, function () {
            var startTime, fullText, prompt, response, rawJson, executionTimeMs, inputTokens, costUsd;
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
            return __generator(this, function (_p) {
                switch (_p.label) {
                    case 0:
                        startTime = performance.now();
                        return [4 /*yield*/, (0, pdf_fast_extractor_1.extractFullTextFromPdf)(buffer)];
                    case 1:
                        fullText = (_p.sent()).fullText;
                        prompt = "Jeste\u015B Agentem Fast-Path w systemie budowlanym PESAM. Poni\u017Cej znajduje si\u0119 tekst wyekstrahowany z cyfrowego dokumentu budowlanego WZ o nazwie \"".concat(fileName, "\".\nTwoim zadaniem jest zamieni\u0107 ten tekst w zunifikowan\u0105 struktur\u0119 JSON.\n\nKRYTYCZNA ZASADA KOREKTY POLSKICH ZNAK\u00D3W I S\u0141OWNIKA:\n- W tek\u015Bcie wyci\u0105gni\u0119tym z PDF niekt\u00F3re polskie znaki mog\u0142y zosta\u0107 uszkodzone przez b\u0142\u0119dy kodowania czcionek ERP (np. '!' zamiast '\u0141/\u0142', '$' zamiast '\u015A/\u015B', '#' zamiast '\u0104/\u0105', '1' zamiast '\u0141', 'D BICA' zamiast 'D\u0118BICA', 'PE ! KA' zamiast 'SP\u00D3\u0141KA', 'P!YTA' zamiast 'P\u0141YTA', 'BORAMAX $ MA' zamiast 'BORAMAX TA\u015AMA', 'KLIMAS ! KI' zamiast 'KLIMAS KO\u0141KI', 'WIE 1 O' zamiast 'WIERT\u0141O').\n- ZAWSZE zwr\u00F3\u0107 poprawne, profesjonalne, gramatycznie czyste polskie nazwy firm i produkt\u00F3w!\n  Np. Sprzedawca: \"PRZEDSI\u0118BIORSTWO HANDLOWO US\u0141UGOWE CMB D\u0118BICA SP. Z O.O.\"\n  Np. Nabywca: \"PESAM SP\u00D3\u0141KA Z OGRANICZON\u0104 ODPOWIEDZIALNO\u015ACI\u0104 SP\u00D3\u0141KA KOMANDYTOWA\"\n  Np. Pozycje: \"P\u0141YTA OSB-3 10/1250/2500\", \"BORAMAX TA\u015AMA WZMACNIANA DWUSTRONNA 25M\", \"KLIMAS KO\u0141KI DO WBIJANIA W-SM 6X40 OPAK.50SZT\", \"SCHMITH WIERT\u0141O SDS MESSERSCHMITH/ T5X160\".\n\nWA\u017BNE ZASADY PARSOWANIA TABELI:\n- W tek\u015Bcie z PDF kolumny mog\u0105 by\u0107 przestawione ze wzgl\u0119du na bloki PDF.\n- Dok\u0142adnie powi\u0105\u017C: Lp, Nazw\u0119 towaru, Ilo\u015B\u0107, Jednostk\u0119 (szt, opak, mb), Cen\u0119 netto i Warto\u015B\u0107 netto (ilo\u015B\u0107 * cena).\n- Wyci\u0105gnij WSZYSTKIE pozycje tabeli. Zwr\u00F3\u0107 szczeg\u00F3ln\u0105 uwag\u0119 na sum\u0119 nag\u0142\u00F3wka dokumentu (Suma netto i brutto na dole). Suma warto\u015Bci netto wszystkich pozycji MUSI by\u0107 r\u00F3wna sumie netto dokumentu!\n- NIP: same cyfry bez kresek (np. \"8722410651\").\n- Liczby: separator dziesi\u0119tny to kropka.\n- target_site_hint: szukaj w polach \"Komentarz\", \"Dodatkowy opis\", \"Tre\u015B\u0107 informacji\", \"Uwagi\", \"Opis\", \"Budowa\", \"Miejsce dostawy\", \"Plac budowy\" (np. \"MAGAZYN\", \"TUCH\u00D3W\", \"RYGLICE\", \"TC\", \"Kielce Przychodnia\").\n- is_continuation: ustaw true, je\u015Bli strona NIE zaczyna nowego dokumentu (brak w\u0142asnego nag\u0142\u00F3wka i numeru nowego dokumentu), lecz jest dalsz\u0105 cz\u0119\u015Bci\u0105 tabeli pozycji, podsumowaniem \u201ERazem\u201D lub podpisami z poprzedniej strony. Je\u015Bli na stronie nie ma nazwy sprzedawcy/nabywcy, zwr\u00F3\u0107 null/pusty ci\u0105g (NIE zgaduj nazwy firmy).\n- Je\u015Bli dokument jest FAKTUR\u0104 lub WZ:\n  * invoice_category: sklasyfikuj jako \"MATERIAL_PURCHASE\" (zakup/wydanie materia\u0142\u00F3w lub towar\u00F3w budowlanych, np. p\u0142yty, profile, papa, wkr\u0119ty, beton) LUB \"SUBCONTRACTOR_SERVICE\" (us\u0142uga podwykonawcy, robocizna, monta\u017C, instalacje, prace ziemne, najem sprz\u0119tu/rusztowa\u0144, transport \u2014 bez fizycznych pozycji materia\u0142owych).\n- Je\u015Bli dokument jest FAKTUR\u0104:\n  * ksef_id: wyci\u0105gnij \"Numer KSeF\" je\u015Bli jest w tek\u015Bcie (np. \"8722410651-20261117-663B2940000B-1A\").\n  * referenced_wz_numbers: wyci\u0105gnij WSZYSTKIE numery dokument\u00F3w WZ wskazane na fakturze (np. z sekcji \"Lista dokument\u00F3w WZ:\", \"Dotyczy WZ\", np. [\"WZT/330/11/2026/DE\", \"WZT/678/11/2026/DE\", \"WZT/822/11/2026/DE\"]). Je\u015Bli brak, zwr\u00F3\u0107 pust\u0105 tablic\u0119 [].\n").concat(vendorRulesContext ? "\nDODATKOWE REGU\u0141Y DOSTAWC\u00D3W OD BIURA (uwzgl\u0119dnij je\u015Bli pasuj\u0105 do sprzedawcy):\n".concat(vendorRulesContext, "\n") : '', "\nTEKST DOKUMENTU:\n---\n").concat(fullText.slice(0, 15000), "\n---");
                        return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                                model: 'gemini-2.5-flash',
                                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                                config: {
                                    temperature: 0.1,
                                    responseMimeType: 'application/json',
                                    responseSchema: {
                                        type: genai_1.Type.OBJECT,
                                        properties: {
                                            document_type: { type: genai_1.Type.STRING, description: 'WZ, FAKTURA, NOTATKA_KIEROWCY lub NIEZNANY' },
                                            document_number: { type: genai_1.Type.STRING, description: 'Numer dokumentu np. WZT/963/11/2026/DE (pusty jeśli strona kontynuacji bez numeru)' },
                                            issue_date: { type: genai_1.Type.STRING, description: 'YYYY-MM-DD' },
                                            is_continuation: {
                                                type: genai_1.Type.BOOLEAN,
                                                description: 'true jeśli strona nie zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem Razem lub podpisami z poprzedniej strony'
                                            },
                                            seller: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: { type: genai_1.Type.STRING },
                                                    nip: { type: genai_1.Type.STRING }
                                                },
                                                required: ['name', 'nip']
                                            },
                                            buyer: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: { type: genai_1.Type.STRING },
                                                    nip: { type: genai_1.Type.STRING }
                                                },
                                                required: ['name', 'nip']
                                            },
                                            target_site_hint: { type: genai_1.Type.STRING },
                                            invoice_category: {
                                                type: genai_1.Type.STRING,
                                                description: 'Dla faktury: MATERIAL_PURCHASE (zakup materiałów) lub SUBCONTRACTOR_SERVICE (usługa podwykonawcy/robocizna/najem)'
                                            },
                                            ksef_id: { type: genai_1.Type.STRING },
                                            referenced_wz_numbers: {
                                                type: genai_1.Type.ARRAY,
                                                items: { type: genai_1.Type.STRING },
                                                description: 'Lista numerów WZ powiązanych z fakturą (np. z sekcji Lista dokumentów WZ)'
                                            },
                                            items: {
                                                type: genai_1.Type.ARRAY,
                                                items: {
                                                    type: genai_1.Type.OBJECT,
                                                    properties: {
                                                        lp: { type: genai_1.Type.INTEGER },
                                                        raw_name: { type: genai_1.Type.STRING },
                                                        quantity: { type: genai_1.Type.NUMBER },
                                                        raw_unit: { type: genai_1.Type.STRING },
                                                        unit_price_net: { type: genai_1.Type.NUMBER },
                                                        total_net: { type: genai_1.Type.NUMBER },
                                                        vat_rate: { type: genai_1.Type.INTEGER }
                                                    },
                                                    required: ['lp', 'raw_name', 'quantity', 'raw_unit']
                                                }
                                            },
                                            totals: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    total_net: { type: genai_1.Type.NUMBER },
                                                    total_vat: { type: genai_1.Type.NUMBER },
                                                    total_gross: { type: genai_1.Type.NUMBER },
                                                    currency: { type: genai_1.Type.STRING }
                                                }
                                            }
                                        },
                                        required: ['document_type', 'items', 'is_continuation']
                                    }
                                }
                            }, { label: "FastPath:".concat(fileName) })];
                    case 2:
                        response = _p.sent();
                        rawJson = {};
                        try {
                            rawJson = JSON.parse(response.text || '{}');
                        }
                        catch (_q) {
                            rawJson = {};
                        }
                        executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
                        inputTokens = Math.ceil(fullText.length / 4);
                        costUsd = (inputTokens / 1000000) * 0.075 * 0.25;
                        return [2 /*return*/, {
                                meta: {
                                    ingest_id: "ING-FAST-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000)),
                                    timestamp: new Date().toISOString(),
                                    source_type: 'PDF_DIGITAL',
                                    processed_by_agent: 'Agent-FastPath',
                                    fallback_occurred: false,
                                    cost_usd: Math.round(costUsd * 100000) / 100000,
                                    confidence_score: 0.98,
                                    execution_time_ms: executionTimeMs
                                },
                                document: {
                                    type: (rawJson.document_type || 'WZ'),
                                    number: rawJson.document_number ? String(rawJson.document_number).trim() || null : null,
                                    issue_date: rawJson.issue_date || null,
                                    is_continuation: Boolean(rawJson.is_continuation),
                                    seller: {
                                        name: ((_a = rawJson.seller) === null || _a === void 0 ? void 0 : _a.name) ? (0, pdf_fast_extractor_1.sanitizePolishErpArtifacts)(String(rawJson.seller.name).trim()) || null : null,
                                        nip: ((_c = (_b = rawJson.seller) === null || _b === void 0 ? void 0 : _b.nip) === null || _c === void 0 ? void 0 : _c.replace(/\D/g, '')) || null
                                    },
                                    buyer: {
                                        name: ((_d = rawJson.buyer) === null || _d === void 0 ? void 0 : _d.name) ? (0, pdf_fast_extractor_1.sanitizePolishErpArtifacts)(String(rawJson.buyer.name).trim()) || null : null,
                                        nip: ((_f = (_e = rawJson.buyer) === null || _e === void 0 ? void 0 : _e.nip) === null || _f === void 0 ? void 0 : _f.replace(/\D/g, '')) || null
                                    },
                                    target_site_hint: rawJson.target_site_hint ? String(rawJson.target_site_hint).trim() || null : null,
                                    invoice_category: rawJson.invoice_category || 'MATERIAL_PURCHASE',
                                    ksef_id: rawJson.ksef_id || null,
                                    referenced_wz_numbers: Array.isArray(rawJson.referenced_wz_numbers)
                                        ? rawJson.referenced_wz_numbers.map(function (s) { return String(s).trim(); }).filter(Boolean)
                                        : [],
                                },
                                items: (rawJson.items || []).map(function (it, idx) {
                                    var _a, _b, _c;
                                    return ({
                                        lp: it.lp || idx + 1,
                                        raw_name: (0, pdf_fast_extractor_1.sanitizePolishErpArtifacts)(it.raw_name || "Pozycja ".concat(idx + 1)),
                                        quantity: it.quantity || 0,
                                        raw_unit: it.raw_unit || 'szt',
                                        unit_price_net: (_a = it.unit_price_net) !== null && _a !== void 0 ? _a : null,
                                        total_net: (_b = it.total_net) !== null && _b !== void 0 ? _b : null,
                                        vat_rate: (_c = it.vat_rate) !== null && _c !== void 0 ? _c : null
                                    });
                                }),
                                totals: {
                                    total_net: (_h = (_g = rawJson.totals) === null || _g === void 0 ? void 0 : _g.total_net) !== null && _h !== void 0 ? _h : null,
                                    total_vat: (_k = (_j = rawJson.totals) === null || _j === void 0 ? void 0 : _j.total_vat) !== null && _k !== void 0 ? _k : null,
                                    total_gross: (_m = (_l = rawJson.totals) === null || _l === void 0 ? void 0 : _l.total_gross) !== null && _m !== void 0 ? _m : null,
                                    currency: (((_o = rawJson.totals) === null || _o === void 0 ? void 0 : _o.currency) || 'PLN')
                                }
                            }];
                }
            });
        });
    };
    return FastPathWorkerAgent;
}());
exports.FastPathWorkerAgent = FastPathWorkerAgent;
