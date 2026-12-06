"use strict";
// src/app/api/ai-analyst/route.ts
// =============================================================================
// PESAM Fleet Analytics — Multi-Agent AI System v5.0
//
// ARCHITEKTURA v5.0 — "Server-First Data":
//
//  Frontend wysyła: { question, currentHistory }   ← ZERO danych flotowych!
//
//  Pipeline agentów:
//   Agent 1: Dyspozytor    — czy to analiza czy rozmowa?        (flash-lite, ~0.2s)
//   Agent 0: Strateg Danych — buduje plan zapytania Firestore   (flash-lite, ~0.5s)
//            ↓ executeQueryPlan() — odpytuje Firestore po serwerze
//   Agent 2: Matematyk     — obliczenia Python na pobranych danych (flash, ~3s)
//   Agent 3: Prezenter     — wybiera widget UI                  (flash-lite, ~0.5s)
// =============================================================================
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
exports.maxDuration = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var firestore_query_builder_1 = require("../../../lib/db/firestore-query-builder");
// ─────────────────────────────────────────────────────────────────────────────
// INICJALIZACJA
// ─────────────────────────────────────────────────────────────────────────────
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
// ─────────────────────────────────────────────────────────────────────────────
// SCHEMAT BAZY — wiedza wspólna agentów (skrócona)
// ─────────────────────────────────────────────────────────────────────────────
var DB_SCHEMA = "\nPESAM Fleet \u2013 Schemat Firestore:\n\nKOLEKCJA vehicles (pojazdy):\n  id, brand(string), model(string), registration(string), initialMileage(number/km)\n\nKOLEKCJA repairs (naprawy):\n  vehicleId(FK\u2192vehicles.id), date(YYYY-MM-DD), cost(number/PLN netto),\n  category(string), mileage(number/km), comments(string),\n  location(string/nazwa warsztatu), partsList(string[])\n  Dozwolone Kategorie: \n  - Mechaniczna\n  - Silnik\n  - Uk\u0142ad hamulcowy\n  - Zawieszenie i Uk\u0142ad kierowniczy\n  - Elektryczna i Elektronika\n  - Klimatyzacja\n  - Opony i Wulkanizacja\n  - Akumulatory\n  - Eksploatacyjna (Oleje / Filtry / P\u0142yny)\n  - Blacharsko-Lakiernicza\n  - Przegl\u0105dy i Badania\n  - Inne\n\nWA\u017BNE: pole kosztu = \"cost\", pole kategorii = \"category\"\n";
// ─────────────────────────────────────────────────────────────────────────────
// RETRY z exponential backoff
// ─────────────────────────────────────────────────────────────────────────────
function generateContent(params_1) {
    return __awaiter(this, arguments, void 0, function (params, retries, delay) {
        var error_1, isRateLimit;
        var _a, _b;
        if (retries === void 0) { retries = 3; }
        if (delay === void 0) { delay = 1000; }
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    _c.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, ai.models.generateContent(params)];
                case 1: return [2 /*return*/, _c.sent()];
                case 2:
                    error_1 = _c.sent();
                    isRateLimit = ((_a = error_1 === null || error_1 === void 0 ? void 0 : error_1.message) === null || _a === void 0 ? void 0 : _a.includes('429')) ||
                        ((_b = error_1 === null || error_1 === void 0 ? void 0 : error_1.message) === null || _b === void 0 ? void 0 : _b.includes('RESOURCE_EXHAUSTED')) ||
                        (error_1 === null || error_1 === void 0 ? void 0 : error_1.status) === 429;
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    return [4 /*yield*/, new Promise(function (res) { return setTimeout(res, delay); })];
                case 3:
                    _c.sent();
                    return [2 /*return*/, generateContent(params, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
// ─────────────────────────────────────────────────────────────────────────────
// SCHEMATY JSON dla agentów
// ─────────────────────────────────────────────────────────────────────────────
// Agent 1 — Dyspozytor
var DISPATCHER_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        isDataAnalysis: {
            type: genai_1.Type.BOOLEAN,
            description: 'true = zapytanie analityczne (koszty/naprawy/pojazdy/wykresy/rankingi), false = rozmowa/powitanie'
        },
        conversationalReply: {
            type: genai_1.Type.STRING,
            description: 'Odpowiedź gdy isDataAnalysis=false'
        }
    },
    required: ['isDataAnalysis']
};
// Agent 0 — Strateg Danych
var QUERY_PLAN_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        needsVehicles: { type: genai_1.Type.BOOLEAN },
        vehicleFilters: {
            type: genai_1.Type.OBJECT,
            properties: {
                brand: { type: genai_1.Type.STRING, description: 'Marka pierwszego pojazdu, np. "Iveco", "Ford". Puste jeśli nie wspomniana.' },
                model: { type: genai_1.Type.STRING, description: 'Model pierwszego pojazdu, np. "Daily", "Transit". Puste jeśli nie wspomniany.' },
                registration: { type: genai_1.Type.STRING, description: 'Nr rejestracyjny pierwszego pojazdu, np. "RDE HF31". Puste jeśli nie wspomniany.' },
            }
        },
        vehicleFilters2: {
            type: genai_1.Type.OBJECT,
            description: 'Drugi pojazd — wypełnij TYLKO gdy pytanie dotyczy porównania dwóch konkretnych pojazdów/modeli. W pozostałych przypadkach zostaw puste.',
            properties: {
                brand: { type: genai_1.Type.STRING, description: 'Marka drugiego pojazdu przy porównaniu. Puste jeśli nie dotyczy.' },
                model: { type: genai_1.Type.STRING, description: 'Model drugiego pojazdu przy porównaniu. Puste jeśli nie dotyczy.' },
                registration: { type: genai_1.Type.STRING, description: 'Nr rejestracyjny drugiego pojazdu przy porównaniu. Puste jeśli nie dotyczy.' },
            }
        },
        needsRepairs: { type: genai_1.Type.BOOLEAN },
        repairFilters: {
            type: genai_1.Type.OBJECT,
            properties: {
                dateFrom: { type: genai_1.Type.STRING, description: 'Data od YYYY-MM-DD. Puste jeśli nie wspomniana.' },
                dateTo: { type: genai_1.Type.STRING, description: 'Data do YYYY-MM-DD. Puste jeśli nie wspomniana.' },
                category: { type: genai_1.Type.STRING, description: 'Kategoria naprawy. Puste jeśli nie wspomniana.' },
            }
        },
        repairFields: {
            type: genai_1.Type.OBJECT,
            properties: {
                needsComments: { type: genai_1.Type.BOOLEAN, description: 'true gdy pytanie dotyczy opisów, komentarzy, szczegółów prac' },
                needsLocation: { type: genai_1.Type.BOOLEAN, description: 'true gdy pytanie dotyczy warsztatu, miejsca naprawy' },
                needsPartsList: { type: genai_1.Type.BOOLEAN, description: 'true gdy pytanie dotyczy wymienionych części' },
                needsMileage: { type: genai_1.Type.BOOLEAN, description: 'true gdy pytanie dotyczy przebiegu, kilometrów' },
            }
        },
        repairsLimit: {
            type: genai_1.Type.NUMBER,
            description: 'Limit pobieranych napraw. Przy konkretnym aucie: 200. Przy ogólnym zapytaniu floty: 500. Przy zapytaniu rok+auto: 100. Przy porównaniu dwóch aut: 200.'
        },
        reasoning: {
            type: genai_1.Type.STRING,
            description: 'Jedno zdanie uzasadnienia: co filtrujesz i dlaczego.'
        }
    },
    required: ['needsVehicles', 'vehicleFilters', 'vehicleFilters2', 'needsRepairs', 'repairFilters', 'repairFields', 'repairsLimit', 'reasoning']
};
// ─────────────────────────────────────────────────────────────────────────────
// NARZĘDZIA UI dla Agenta 3 (Prezenter) z parametrem aiMessage
// ─────────────────────────────────────────────────────────────────────────────
var TOOL_RENDER_CHART = {
    name: 'renderChartWidget',
    description: 'Wykres słupkowy, kołowy lub liniowy. Użyj dla danych porównawczych, kategorialnych lub czasowych.',
    parameters: {
        type: genai_1.Type.OBJECT,
        properties: {
            aiMessage: { type: genai_1.Type.STRING, description: 'CZYSTE, naturalne zdanie do czatu podsumowujące wykres. BEZ KODU PYTHON i stdout!' },
            chartType: { type: genai_1.Type.STRING, description: '"bar" | "pie" | "line"' },
            title: { type: genai_1.Type.STRING },
            datasetLabel: { type: genai_1.Type.STRING, description: 'Dla pojedynczego datasetu, np. "Koszt PLN". Puste gdy używasz datasets.' },
            labels: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
            values: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.NUMBER }, description: 'Dla pojedynczego datasetu. Puste gdy używasz datasets.' },
            datasets: {
                type: genai_1.Type.ARRAY,
                description: 'Użyj ZAMIAST values gdy wykres ma wiele serii (np. 5 pojazdów na wykresie liniowym). Każdy element to osobna linia/seria.',
                items: {
                    type: genai_1.Type.OBJECT,
                    properties: {
                        label: { type: genai_1.Type.STRING, description: 'Nazwa serii, np. "Iveco Daily RDE HF31"' },
                        values: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.NUMBER } }
                    }
                }
            }
        },
        required: ['aiMessage', 'chartType', 'title', 'labels']
    }
};
var TOOL_RENDER_TABLE = {
    name: 'renderTableWidget',
    description: 'Tabela danych. Użyj dla list, rankingów, szczegółowych wpisów (min. 3 wiersze).',
    parameters: {
        type: genai_1.Type.OBJECT,
        properties: {
            aiMessage: { type: genai_1.Type.STRING, description: 'CZYSTE, naturalne zdanie do czatu podsumowujące tabelę. BEZ KODU PYTHON i stdout!' },
            title: { type: genai_1.Type.STRING },
            columns: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
            rows: {
                type: genai_1.Type.ARRAY,
                items: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } }
            }
        },
        required: ['aiMessage', 'title', 'columns', 'rows']
    }
};
var TOOL_RENDER_KPI = {
    name: 'renderKpiWidget',
    description: 'Kafelki KPI. Użyj dla 1-4 kluczowych liczb: suma, średnia, max.',
    parameters: {
        type: genai_1.Type.OBJECT,
        properties: {
            aiMessage: { type: genai_1.Type.STRING, description: 'CZYSTE, naturalne zdanie do czatu podsumowujące dane liczbowe. BEZ KODU PYTHON i stdout!' },
            title: { type: genai_1.Type.STRING },
            metrics: {
                type: genai_1.Type.ARRAY,
                items: {
                    type: genai_1.Type.OBJECT,
                    properties: {
                        label: { type: genai_1.Type.STRING },
                        value: { type: genai_1.Type.STRING }
                    },
                    required: ['label', 'value']
                }
            }
        },
        required: ['aiMessage', 'title', 'metrics']
    }
};
// ─────────────────────────────────────────────────────────────────────────────
// HELPER — wyciąg czystego tekstu z odpowiedzi Agenta 2 (Agresywne czyszczenie)
// ─────────────────────────────────────────────────────────────────────────────
function extractCleanSummary(rawText) {
    var match = rawText.match(/podsumowanie:\s*([\s\S]*)/i);
    if (match === null || match === void 0 ? void 0 : match[1])
        return match[1].trim();
    // Jeśli brak jawnej sekcji "Podsumowanie", usuwamy kod Pythona i tablice JSON z czatu
    return rawText
        .replace(/```[\s\S]*?```/g, '') // Usuń bloki kodu
        .replace(/\{[\s\S]*?\}/g, '') // Usuń obiekty JSON
        .replace(/\[[\s\S]*?\]/g, '') // Usuń tablice JSON
        .replace(/import json[\s\S]*?(\n|$)/g, '')
        .replace(/vehicles_json[\s\S]*?(\n|$)/g, '')
        .replace(/repairs_json[\s\S]*?(\n|$)/g, '')
        .replace(/WYNIKI STDOUT[\s\S]*?(\n|$)/gi, '')
        .replace(/Kod Python[\s\S]*?(\n|$)/gi, '')
        .trim() || 'Analiza zakończona. Wyniki widoczne na panelu.';
}
// ─────────────────────────────────────────────────────────────────────────────
// GŁÓWNY HANDLER
// ─────────────────────────────────────────────────────────────────────────────
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var logs, sessionInputTokens, sessionOutputTokens, trackTokens, body, question, currentHistory, historyText, dispatcherRes, dispatcher, strategistPrompt, strategistRes, queryPlan, _a, vehicles, repairs, fetchSummary, jsonRepairs, jsonVehicles, estimatedTokens, mathPrompt, mathRes, parts, mathResults, pythonExecuted, presenterPrompt, presenterRes, textMessage, uiAction, call, args, error_2;
        var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
        return __generator(this, function (_o) {
            switch (_o.label) {
                case 0:
                    logs = [];
                    sessionInputTokens = 0;
                    sessionOutputTokens = 0;
                    trackTokens = function (response) {
                        if (response === null || response === void 0 ? void 0 : response.usageMetadata) {
                            sessionInputTokens += response.usageMetadata.promptTokenCount || 0;
                            sessionOutputTokens += response.usageMetadata.candidatesTokenCount || 0;
                        }
                    };
                    _o.label = 1;
                case 1:
                    _o.trys.push([1, 8, , 9]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _o.sent();
                    question = body.question, currentHistory = body.currentHistory;
                    if (!(question === null || question === void 0 ? void 0 : question.trim())) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak pytania.', usage: { input: 0, output: 0 } }, { status: 400 })];
                    }
                    logs.push("[Init] Pytanie: \"".concat(question, "\""));
                    historyText = (currentHistory || [])
                        .slice(-12)
                        .map(function (m) { return "".concat(m.role === 'user' ? 'Użytkownik' : 'AI', ": ").concat(m.text); })
                        .join('\n');
                    // =====================================================================
                    // AGENT 1: DYSPOZYTOR
                    // Cel: szybko odfiltruj powitania i off-topic bez kosztownych agentów
                    // =====================================================================
                    logs.push('[Agent 1] Dyspozytor (gemini-2.5-flash-lite)');
                    return [4 /*yield*/, generateContent({
                            model: 'gemini-2.5-flash-lite',
                            contents: [{
                                    role: 'user',
                                    parts: [{ text: "Historia:\n".concat(historyText, "\n\nZapytanie: \"").concat(question, "\"") }]
                                }],
                            config: {
                                systemInstruction: "Dyspozytor floty PESAM. isDataAnalysis=true gdy pytanie dotyczy danych flotowych (koszty, naprawy, pojazdy, wykresy, rankingi, statystyki, zestawienia, trendy). isDataAnalysis=false gdy to powitanie, pytanie og\u00F3lne lub small-talk. Je\u015Bli false \u2014 napisz kr\u00F3tk\u0105 odpowied\u017A po polsku w conversationalReply.",
                                temperature: 0.0,
                                responseMimeType: 'application/json',
                                responseSchema: DISPATCHER_SCHEMA
                            }
                        })];
                case 3:
                    dispatcherRes = _o.sent();
                    trackTokens(dispatcherRes);
                    dispatcher = void 0;
                    try {
                        dispatcher = JSON.parse((dispatcherRes.text || '{}').replace(/```json|```/g, '').trim());
                    }
                    catch (_p) {
                        dispatcher = { isDataAnalysis: true }; // fail-safe: zakładamy analityczne
                    }
                    if (!dispatcher.isDataAnalysis) {
                        logs.push('[Agent 1] Rozmowa — odpowiedź bezpośrednia');
                        return [2 /*return*/, server_1.NextResponse.json({
                                message: dispatcher.conversationalReply || 'Jak mogę pomóc?',
                                uiAction: null,
                                logs: logs,
                                usage: { input: sessionInputTokens, output: sessionOutputTokens }
                            })];
                    }
                    logs.push('[Agent 1] Analityczne ✓');
                    // =====================================================================
                    // AGENT 0: STRATEG DANYCH
                    // Cel: zrozumieć pytanie i zbudować precyzyjny plan zapytania Firestore
                    // =====================================================================
                    logs.push('[Agent 0] Strateg Danych (gemini-2.5-flash-lite)');
                    strategistPrompt = "\n".concat(DB_SCHEMA, "\n\nPytanie u\u017Cytkownika: \"").concat(question, "\"\nKontekst rozmowy: ").concat(historyText || 'brak', "\n\nZbuduj plan zapytania do Firestore kt\u00F3ry pobierze TYLKO dane niezb\u0119dne do odpowiedzi.\n\n\u017BELAZNE ZASADY LOGIKI BAZY (PRZECZYTAJ UWA\u017BNIE):\n1. Kolekcja \"repairs\" NIE zawiera informacji o marce ani modelu. Zawiera tylko vehicleId.\n2. Je\u015Bli u\u017Cytkownik filtruje po marce (brand), modelu (model) lub rejestracji (registration), MUSISZ ustawi\u0107 needsVehicles = true. Inaczej nie poznamy ID aut i baza zwr\u00F3ci 0 napraw!\n3. Je\u015Bli u\u017Cytkownik pyta o zestawienie, koszty lub naprawy ca\u0142ej floty (lub wielu aut), ustaw needsVehicles = true oraz needsRepairs = true (Matematyk potrzebuje listy aut, by przypisa\u0107 czytelne nazwy marek do vehicleId).\n4. Je\u015Bli pytanie brzmi \"jakie pojazdy/Iveco posiadamy\", ustaw needsVehicles = true, ale needsRepairs = false (bo nie pytamy o naprawy, tylko o stan floty).\n\n\uD83D\uDEE0\uFE0F OGRANICZENIA INDEKS\u00D3W FIRESTORE (KRYTYCZNE): \uD83D\uDEE0\uFE0F\nMo\u017Cesz filtrowa\u0107 (where) z JEDNOCZESNYM sortowaniem po dacie (orderBy date) TYLKO w tych bezpiecznych kombinacjach:\n- TYLKO po poje\u017Adzie ('vehicleIds')\n- TYLKO po kategorii ('category')\n- Po poje\u017Adzie ('vehicleIds') ORAZ po kategorii ('category')\n- Po dacie ('dateFrom' i 'dateTo')\n\nZASADA BEZPIECZE\u0143STWA (PRZESUNI\u0118CIE LOGIKI DO PYTHONA):\nJe\u015Bli u\u017Cytkownik prosi o skomplikowane filtrowanie, kt\u00F3re przekracza powy\u017Csze zasady (np. szukanie konkretnego s\u0142owa w 'comments', szukanie 'wymiany oleju' w 'partsList', filtrowanie po konkretnych kosztach lub jednoczesne filtrowanie po roku, aucie i kategorii), ZIGNORUJ TE Z\u0141O\u017BONE FILTRY w 'repairFilters'. \nZamiast tego pobierz szerszy zestaw danych (np. ustaw tylko 'vehicleIds' dla danego auta, lub 'dateFrom/To' dla danego roku) i przeka\u017C je dalej. Agent 2 (Matematyk) napisze kod w Pythonie, kt\u00F3ry precyzyjnie odfiltruje reszt\u0119 danych z pami\u0119ci (np. znajdzie konkretne cz\u0119\u015Bci w JSON).\n\nZasady szczeg\u00F3\u0142owego filtrowania (Pami\u0119taj o bezpiecznych kombinacjach!):\n- Je\u015Bli pytanie zawiera nazw\u0119 marki (Iveco, Ford...) \u2192 ustaw vehicleFilters.brand\n- Je\u015Bli pytanie zawiera model (Daily, Transit...) \u2192 ustaw vehicleFilters.model\n- Je\u015Bli pytanie zawiera rok (np. \"w 2024\") \u2192 ustaw dateFrom i dateTo\n- Je\u015Bli pytanie zawiera kategori\u0119 naprawy \u2192 ustaw repairFilters.category\n- repairFields.needsMileage = true tylko je\u015Bli pytanie dotyczy przebiegu lub km\n- repairFields.needsComments = true tylko je\u015Bli pytanie pyta o szczeg\u00F3\u0142y/opisy prac\n- repairFields.needsPartsList = true tylko je\u015Bli pytanie pyta o cz\u0119\u015Bci\n- repairsLimit: konkretne auto \u2192 200, rok+flota \u2192 300, og\u00F3lna flota \u2192 500\n");
                    return [4 /*yield*/, generateContent({
                            model: 'gemini-2.5-flash-lite',
                            contents: [{ role: 'user', parts: [{ text: strategistPrompt }] }],
                            config: {
                                systemInstruction: "Jeste\u015B Strategiem Danych floty PESAM. Twoja jedyna rola to zbudowanie optymalnego planu zapytania do Firestore \u2014 minimalnego zestawu danych potrzebnych do odpowiedzi. Zawsze ustaw reasoning z jednozdaniowym uzasadnieniem.",
                                temperature: 0.0,
                                responseMimeType: 'application/json',
                                responseSchema: QUERY_PLAN_SCHEMA
                            }
                        })];
                case 4:
                    strategistRes = _o.sent();
                    trackTokens(strategistRes);
                    queryPlan = void 0;
                    try {
                        queryPlan = JSON.parse((strategistRes.text || '{}').replace(/```json|```/g, '').trim());
                    }
                    catch (_q) {
                        // Fail-safe: ogólny plan bez filtrów
                        queryPlan = {
                            needsVehicles: true,
                            vehicleFilters: {},
                            needsRepairs: true,
                            repairFilters: {},
                            repairFields: { needsComments: false, needsLocation: false, needsPartsList: false, needsMileage: true },
                            repairsLimit: 300,
                            reasoning: 'Fallback: brak sparsowanego planu'
                        };
                    }
                    logs.push("[Agent 0] Plan: ".concat(queryPlan.reasoning));
                    logs.push("[Agent 0] Filtry: brand=\"".concat(queryPlan.vehicleFilters.brand || '-', "\" model=\"").concat(queryPlan.vehicleFilters.model || '-', "\" dateFrom=\"").concat(queryPlan.repairFilters.dateFrom || '-', "\" dateTo=\"").concat(queryPlan.repairFilters.dateTo || '-', "\" limit=").concat(queryPlan.repairsLimit));
                    // =====================================================================
                    // FIRESTORE — wykonaj plan zapytania po stronie serwera
                    // =====================================================================
                    logs.push('[Firestore] Pobieranie danych według planu...');
                    return [4 /*yield*/, (0, firestore_query_builder_1.executeQueryPlan)(queryPlan)];
                case 5:
                    _a = _o.sent(), vehicles = _a.vehicles, repairs = _a.repairs, fetchSummary = _a.fetchSummary;
                    logs.push("[Firestore] Pobrano: ".concat(fetchSummary));
                    if (vehicles.length === 0 && repairs.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                message: 'Nie znalazłem żadnych danych pasujących do Twojego zapytania. Sprawdź nazwy marek lub zakresy dat.',
                                uiAction: null,
                                logs: logs,
                                usage: { input: sessionInputTokens, output: sessionOutputTokens }
                            })];
                    }
                    jsonRepairs = JSON.stringify(repairs);
                    jsonVehicles = JSON.stringify(vehicles);
                    estimatedTokens = Math.ceil((jsonRepairs.length + jsonVehicles.length) / 3.5);
                    logs.push("[Data] Szacowane tokeny danych: ~".concat(Math.round(estimatedTokens / 1000), "k"));
                    if (estimatedTokens > 40000) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                message: "\u26A0\uFE0F Dane s\u0105 zbyt du\u017Ce (~".concat(Math.round(estimatedTokens / 1000), "k token\u00F3w, ").concat(repairs.length, " napraw). Zaw\u0119\u017A zapytanie \u2014 podaj konkretn\u0105 mark\u0119, pojazd lub rok."),
                                uiAction: null,
                                logs: logs,
                                usage: { input: sessionInputTokens, output: sessionOutputTokens }
                            })];
                    }
                    // =====================================================================
                    // AGENT 2: MATEMATYK
                    // Cel: obliczenia numeryczne na danych z Firestore
                    // =====================================================================
                    logs.push('[Agent 2] Matematyk (gemini-2.5-flash + Code Execution)');
                    mathPrompt = "\n".concat(DB_SCHEMA, "\n\nPytanie u\u017Cytkownika: \"").concat(question, "\"\n\nDane pobrane z bazy (ju\u017C przefiltrowane):\nvehicles = ").concat(jsonVehicles, "\nrepairs = ").concat(jsonRepairs, "\n\nZADANIE:\n1. Napisz Python kt\u00F3ry za\u0142aduje powy\u017Csze dane (skopiuj JSON do kodu)\n2. Wykonaj obliczenia: sumy, \u015Brednie, grupowania, rankingi, trendy \u2014 zgodnie z pytaniem\n3. Wypisz wyniki na stdout z czytelnymi etykietami\n4. Na ko\u0144cu wypisz \"PODSUMOWANIE:\" + 2-3 zdania wniosk\u00F3w po polsku\n\nZASADY: tylko json/collections/statistics/datetime. Bez wykres\u00F3w matplotlib.\n");
                    return [4 /*yield*/, generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [{ role: 'user', parts: [{ text: mathPrompt }] }],
                            config: {
                                systemInstruction: "Jeste\u015B Matematykiem Floty PESAM. Wykonujesz obliczenia numeryczne w Pythonie. Tylko suche wyniki \u2014 zero wizualizacji, zero markdown.",
                                temperature: 0.0,
                                tools: [{ codeExecution: {} }]
                            }
                        })];
                case 6:
                    mathRes = _o.sent();
                    trackTokens(mathRes);
                    parts = ((_d = (_c = (_b = mathRes.candidates) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.content) === null || _d === void 0 ? void 0 : _d.parts) || [];
                    mathResults = parts
                        .map(function (p) {
                        var _a;
                        if (p.text)
                            return p.text;
                        if ((_a = p.codeExecutionResult) === null || _a === void 0 ? void 0 : _a.output)
                            return p.codeExecutionResult.output;
                        return '';
                    })
                        .filter(Boolean)
                        .join('\n') || 'Brak wyników.';
                    pythonExecuted = (_j = (_h = (_g = (_f = (_e = mathRes.candidates) === null || _e === void 0 ? void 0 : _e[0]) === null || _f === void 0 ? void 0 : _f.content) === null || _g === void 0 ? void 0 : _g.parts) === null || _h === void 0 ? void 0 : _h.some(function (p) { return p.executableCode || p.codeExecutionResult; })) !== null && _j !== void 0 ? _j : false;
                    logs.push(pythonExecuted
                        ? '[Agent 2] ✓ Python wykonany'
                        : '[Agent 2] ⚠ Python nie uruchomiony');
                    // =====================================================================
                    // AGENT 3: PREZENTER
                    // Cel: wybranie widgetu i sformatowanie danych
                    // =====================================================================
                    logs.push('[Agent 3] Prezenter (gemini-2.5-flash-lite)');
                    presenterPrompt = "\nPytanie: \"".concat(question, "\"\n\nWyniki oblicze\u0144 Matematyka:\n").concat(mathResults, "\n\nWybierz JEDNO narz\u0119dzie i wype\u0142nij danymi:\n- renderKpiWidget    \u2192 1-4 kluczowe liczby (suma, \u015Brednia, max, min)\n- renderChartWidget  \u2192 dane por\u00F3wnawcze lub czasowe (bar/pie/line)\n- renderTableWidget  \u2192 lista lub ranking z min. 3 wierszami\n\nDob\u00F3r widgetu:\n- Jedna/kilka liczb sumarycznych \u2192 kpi\n- Koszty wg kategorii lub auta \u2192 bar lub pie\n- Trend miesi\u0119czny/roczny \u2192 line\n- Historia napraw, zestawienie \u2192 table\n\nBEZWZGL\u0118DNA ZASADA: ZAWSZE wywo\u0142aj jedno z narz\u0119dzi. Nawet dla jednej liczby u\u017Cyj renderKpiWidget. Nigdy nie odpowiadaj samym tekstem bez wywo\u0142ania narz\u0119dzia UI.\n\nBARDZO WA\u017BNE:\nMusisz wype\u0142ni\u0107 parametr 'aiMessage' kr\u00F3tkim, czystym zdaniem podsumowuj\u0105cym wyniki (np. \"Najdro\u017Cszym autem we flocie jest Iveco RDE HF31 (13.3k PLN). Szczeg\u00F3\u0142y na wykresie.\"). \nTen tekst trafi bezpo\u015Brednio do dymku czatu z u\u017Cytkownikiem. Bezwzgl\u0119dnie odfiltruj i UKRYJ surowy kod Python, zrzuty JSON oraz stdout konsoli!\nU\u017Cyj polskich etykiet. PLN z separatorem tysi\u0119cy (np. \"13 388,52 PLN\").\n");
                    return [4 /*yield*/, generateContent({
                            model: 'gemini-2.5-flash-lite',
                            contents: [{ role: 'user', parts: [{ text: presenterPrompt }] }],
                            config: {
                                systemInstruction: "Architekta UI PESAM. Wybierz jedno narz\u0119dzie wizualne z gotowymi danymi. aiMessage = czysty tekst, zero kodu.",
                                temperature: 0.0,
                                tools: [{ functionDeclarations: [TOOL_RENDER_CHART, TOOL_RENDER_TABLE, TOOL_RENDER_KPI] }]
                            }
                        })];
                case 7:
                    presenterRes = _o.sent();
                    trackTokens(presenterRes);
                    textMessage = 'Analiza zakończona. Wyniki na panelu.';
                    uiAction = null;
                    if ((_k = presenterRes.functionCalls) === null || _k === void 0 ? void 0 : _k.length) {
                        call = presenterRes.functionCalls[0];
                        args = call.args;
                        textMessage = args.aiMessage || extractCleanSummary(mathResults);
                        switch (call.name) {
                            case 'renderChartWidget':
                                uiAction = { type: 'chart', payload: args };
                                logs.push("[Agent 3] \u2713 Wykres \"".concat(args.title, "\" (").concat(args.chartType, ")"));
                                break;
                            case 'renderTableWidget':
                                uiAction = { type: 'table', payload: args };
                                logs.push("[Agent 3] \u2713 Tabela \"".concat(args.title, "\" (").concat(((_l = args.rows) === null || _l === void 0 ? void 0 : _l.length) || 0, " wierszy)"));
                                break;
                            case 'renderKpiWidget':
                                uiAction = { type: 'kpi', payload: args };
                                logs.push("[Agent 3] \u2713 KPI \"".concat(args.title, "\" (").concat(((_m = args.metrics) === null || _m === void 0 ? void 0 : _m.length) || 0, " wska\u017Anik\u00F3w)"));
                                break;
                            default:
                                logs.push("[Agent 3] \u26A0 Nieznane narz\u0119dzie: ".concat(call.name));
                        }
                    }
                    else {
                        textMessage = extractCleanSummary(mathResults);
                        logs.push('[Agent 3] ⚠ Brak narzędzia — odpowiedź tekstowa');
                    }
                    logs.push("[Tokeny] Input: ".concat(sessionInputTokens, ", Output: ").concat(sessionOutputTokens));
                    return [2 /*return*/, server_1.NextResponse.json({
                            message: textMessage,
                            uiAction: uiAction,
                            logs: logs,
                            usage: { input: sessionInputTokens, output: sessionOutputTokens }
                        }, { status: 200 })];
                case 8:
                    error_2 = _o.sent();
                    console.error('[PESAM AI Error]', error_2);
                    logs.push("[B\u0141\u0104D] ".concat((error_2 === null || error_2 === void 0 ? void 0 : error_2.message) || 'Nieznany błąd'));
                    return [2 /*return*/, server_1.NextResponse.json({
                            error: (error_2 === null || error_2 === void 0 ? void 0 : error_2.message) || 'Błąd systemu analitycznego',
                            logs: logs,
                            usage: { input: sessionInputTokens, output: sessionOutputTokens }
                        }, { status: 500 })];
                case 9: return [2 /*return*/];
            }
        });
    });
}
