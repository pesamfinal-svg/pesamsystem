"use strict";
// src/lib/biuro/ingestion/workers/vision.agent.ts
//
// Agent Wizyjny (Slow Path Vision)
// Odpowiada za odczyt skanów, pogniecionych kartek z kabiny busa, zdjęć JPG/PNG
// oraz PDF-ów bez cyfrowej warstwy tekstu. Wykorzystuje model Gemini Vision.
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
exports.VisionWorkerAgent = void 0;
var genai_1 = require("@google/genai");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var ocr_name_corrector_1 = require("@/lib/biuro/normalization/ocr-name-corrector");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
var SINGLE_DOC_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        document_type: { type: genai_1.Type.STRING, description: 'WZ, FAKTURA, NOTATKA_KIEROWCY lub NIEZNANY' },
        document_number: { type: genai_1.Type.STRING, description: 'Numer dokumentu (pusty string jeśli to strona kontynuacji bez numeru lub sama strona z kodem QR)' },
        issue_date: { type: genai_1.Type.STRING, description: 'YYYY-MM-DD' },
        is_continuation: {
            type: genai_1.Type.BOOLEAN,
            description: 'true jeśli strona nie zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem Razem, podpisami lub stroną techniczną (np. QR) z poprzedniej strony',
        },
        seller: {
            type: genai_1.Type.OBJECT,
            properties: {
                name: { type: genai_1.Type.STRING },
                nip: { type: genai_1.Type.STRING },
            },
            required: ['name', 'nip'],
        },
        buyer: {
            type: genai_1.Type.OBJECT,
            properties: {
                name: { type: genai_1.Type.STRING },
                nip: { type: genai_1.Type.STRING },
            },
            required: ['name', 'nip'],
        },
        target_site_hint: { type: genai_1.Type.STRING },
        invoice_category: {
            type: genai_1.Type.STRING,
            description: 'MATERIAL_PURCHASE (zakup/wydanie materiałów) lub SUBCONTRACTOR_SERVICE (usługa podwykonawcy/robocizna)',
        },
        ksef_id: { type: genai_1.Type.STRING },
        referenced_wz_numbers: {
            type: genai_1.Type.ARRAY,
            items: { type: genai_1.Type.STRING },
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
                    vat_rate: { type: genai_1.Type.INTEGER },
                },
                required: ['lp', 'raw_name', 'quantity', 'raw_unit'],
            },
        },
        totals: {
            type: genai_1.Type.OBJECT,
            properties: {
                total_net: { type: genai_1.Type.NUMBER },
                total_vat: { type: genai_1.Type.NUMBER },
                total_gross: { type: genai_1.Type.NUMBER },
                currency: { type: genai_1.Type.STRING },
            },
        },
    },
    required: ['document_type', 'items', 'is_continuation'],
};
function mapRawToCanonical(rawJson, executionTimeMs, costUsd, options) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
    return {
        meta: {
            ingest_id: "ING-VISION-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000)),
            timestamp: new Date().toISOString(),
            source_type: 'SCAN_VISION',
            processed_by_agent: 'Agent-Vision',
            fallback_occurred: Boolean(options === null || options === void 0 ? void 0 : options.fallbackFrom),
            fallback_reason: options === null || options === void 0 ? void 0 : options.fallbackReason,
            cost_usd: Math.round(costUsd * 100000) / 100000,
            confidence_score: 0.88,
            execution_time_ms: executionTimeMs,
        },
        document: {
            type: (rawJson.document_type || 'WZ'),
            number: rawJson.document_number ? String(rawJson.document_number).trim() || null : null,
            issue_date: rawJson.issue_date || null,
            is_continuation: Boolean(rawJson.is_continuation),
            seller: {
                name: ((_a = rawJson.seller) === null || _a === void 0 ? void 0 : _a.name) ? String(rawJson.seller.name).trim() || null : null,
                nip: ((_c = (_b = rawJson.seller) === null || _b === void 0 ? void 0 : _b.nip) === null || _c === void 0 ? void 0 : _c.replace(/\D/g, '')) || null,
            },
            buyer: {
                name: ((_d = rawJson.buyer) === null || _d === void 0 ? void 0 : _d.name) ? String(rawJson.buyer.name).trim() || null : null,
                nip: ((_f = (_e = rawJson.buyer) === null || _e === void 0 ? void 0 : _e.nip) === null || _f === void 0 ? void 0 : _f.replace(/\D/g, '')) || null,
            },
            target_site_hint: rawJson.target_site_hint ? String(rawJson.target_site_hint).trim() || null : null,
            invoice_category: rawJson.invoice_category || 'MATERIAL_PURCHASE',
            ksef_id: rawJson.ksef_id ? String(rawJson.ksef_id).trim() || null : null,
            referenced_wz_numbers: Array.isArray(rawJson.referenced_wz_numbers)
                ? rawJson.referenced_wz_numbers.map(function (s) { return String(s).trim(); }).filter(Boolean)
                : [],
        },
        items: (rawJson.items || []).map(function (it, idx) {
            var _a, _b, _c;
            return ({
                lp: it.lp || idx + 1,
                raw_name: it.raw_name || "Pozycja ".concat(idx + 1),
                quantity: it.quantity || 0,
                raw_unit: it.raw_unit || 'szt',
                unit_price_net: (_a = it.unit_price_net) !== null && _a !== void 0 ? _a : null,
                total_net: (_b = it.total_net) !== null && _b !== void 0 ? _b : null,
                vat_rate: (_c = it.vat_rate) !== null && _c !== void 0 ? _c : null,
            });
        }),
        totals: {
            total_net: (_h = (_g = rawJson.totals) === null || _g === void 0 ? void 0 : _g.total_net) !== null && _h !== void 0 ? _h : null,
            total_vat: (_k = (_j = rawJson.totals) === null || _j === void 0 ? void 0 : _j.total_vat) !== null && _k !== void 0 ? _k : null,
            total_gross: (_m = (_l = rawJson.totals) === null || _l === void 0 ? void 0 : _l.total_gross) !== null && _m !== void 0 ? _m : null,
            currency: (((_o = rawJson.totals) === null || _o === void 0 ? void 0 : _o.currency) || 'PLN'),
        },
    };
}
var VisionWorkerAgent = /** @class */ (function () {
    function VisionWorkerAgent() {
    }
    VisionWorkerAgent.processMulti = function (buffer, fileName, mimeType, options) {
        return __awaiter(this, void 0, void 0, function () {
            var startTime, base64Data, effectiveMime, prompt, response, docsRaw, parsed, executionTimeMs, totalCostUsd, perDocCost, mappedDocs;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        startTime = performance.now();
                        base64Data = buffer.toString('base64');
                        effectiveMime = (mimeType === 'application/pdf' ||
                            (mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('image/'))) ? mimeType : (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
                        prompt = "Jeste\u015B wyspecjalizowanym Agentem Wizyjnym OCR w systemie budowlanym PESAM.\nOdczytaj dokument(y) z pliku \"".concat(fileName, "\" (mo\u017Ce to by\u0107 wielostronicowy skan PDF zawieraj\u0105cy kilka r\u00F3\u017Cnych WZ lub faktur).\n\nWA\u017BNA ZASADA DLA WIELOSTRONICOWYCH PDF:\n- Je\u015Bli na kolejnych stronach znajduj\u0105 si\u0119 ODDZIELNE dokumenty o r\u00F3\u017Cnych numerach (np. strona 1 to WZP/1674/2026/D, strona 2 to WZP/1662/2026/D itd.), zwr\u00F3\u0107 KA\u017BDY oddzielny dokument jako osobny obiekt w tablicy \"documents\"!\n- Je\u015Bli jeden dokument zajmuje kilka stron (ten sam numer dokumentu), po\u0142\u0105cz jego pozycje w jeden obiekt.\n- is_continuation: ustaw true, je\u015Bli strona NIE zaczyna nowego dokumentu (brak w\u0142asnego nag\u0142\u00F3wka i numeru nowego dokumentu), lecz jest dalsz\u0105 cz\u0119\u015Bci\u0105 tabeli pozycji, podsumowaniem \u201ERazem\u201D, podpisami lub stron\u0105 techniczn\u0105 (np. sam kod QR KSeF) z poprzedniej strony. Na stronie kontynuacji bez tabeli pozycji (np. sam kod QR) ustaw items: [] oraz document_number: \"\".\n- Je\u015Bli na stronie kontynuacji brak nazwy sprzedawcy lub nabywcy, NIE zgaduj ich \u2014 zwr\u00F3\u0107 pusty ci\u0105g/null.\n\nZASADY EKSTRAKCJI:\n- Odczytaj wszystkie pozycje tabeli materia\u0142owej dla ka\u017Cdego dokumentu (kontekst: polskie hurtownie budowlane, elektryczne, sanitarne, \u015Brubowe).\n- Zachowaj dok\u0142adne wymiary, przekroje i liczby z dokumentu (nie zgaduj wymiar\u00F3w), ale unikaj typowych liter\u00F3wek OCR w polskich s\u0142owach (np. \"0\" zamiast \"O\", \"1\" zamiast \"l\").\n- Liczby: separator dziesi\u0119tny to kropka.\n- NIP: same cyfry bez kresek.\n- target_site_hint: szukaj nazwy budowy/miejsca dostawy oraz kr\u00F3tkich kod\u00F3w (np. \"TC\") w polach \"Komentarz\", \"Dodatkowy opis\", \"Tre\u015B\u0107 informacji\", \"Uwagi\", \"Miejsce dostawy\", \"Opis\", \"Budowa\" lub dopiskach r\u0119cznych (np. \"RYGLICE\", \"Kielce\", \"MAGAZYN\", \"TC\").\n- invoice_category: \"MATERIAL_PURCHASE\" (materia\u0142y/towary) lub \"SUBCONTRACTOR_SERVICE\" (us\u0142ugi/robocizna).").concat((options === null || options === void 0 ? void 0 : options.vendorRulesContext)
                            ? "\n\nDODATKOWE REGU\u0141Y DOSTAWC\u00D3W OD BIURA:\n".concat(options.vendorRulesContext)
                            : '');
                        return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                                model: 'gemini-2.5-flash',
                                contents: [{
                                        role: 'user',
                                        parts: [
                                            { text: prompt },
                                            { inlineData: { mimeType: effectiveMime, data: base64Data } },
                                        ],
                                    }],
                                config: {
                                    temperature: 0.1,
                                    responseMimeType: 'application/json',
                                    responseSchema: {
                                        type: genai_1.Type.OBJECT,
                                        properties: {
                                            documents: {
                                                type: genai_1.Type.ARRAY,
                                                items: SINGLE_DOC_SCHEMA,
                                            },
                                        },
                                        required: ['documents'],
                                    },
                                },
                            }, { label: "Vision:".concat(fileName) })];
                    case 1:
                        response = _a.sent();
                        docsRaw = [];
                        try {
                            parsed = JSON.parse(response.text || '{}');
                            docsRaw = Array.isArray(parsed.documents) ? parsed.documents : [];
                        }
                        catch (_b) {
                            docsRaw = [];
                        }
                        executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
                        totalCostUsd = Math.max(0.001, (buffer.length / 1024) * 0.00001);
                        perDocCost = docsRaw.length > 0 ? totalCostUsd / docsRaw.length : totalCostUsd;
                        if (docsRaw.length === 0) {
                            return [2 /*return*/, [mapRawToCanonical({}, executionTimeMs, totalCostUsd, options)]];
                        }
                        mappedDocs = docsRaw.map(function (rawDoc) {
                            return mapRawToCanonical(rawDoc, executionTimeMs, perDocCost, options);
                        });
                        return [2 /*return*/, Promise.all(mappedDocs.map(function (doc) { return (0, ocr_name_corrector_1.correctOcrItemNames)(doc); }))];
                }
            });
        });
    };
    VisionWorkerAgent.process = function (buffer, fileName, mimeType, options) {
        return __awaiter(this, void 0, void 0, function () {
            var docs;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.processMulti(buffer, fileName, mimeType, options)];
                    case 1:
                        docs = _a.sent();
                        return [2 /*return*/, docs[0]];
                }
            });
        });
    };
    return VisionWorkerAgent;
}());
exports.VisionWorkerAgent = VisionWorkerAgent;
