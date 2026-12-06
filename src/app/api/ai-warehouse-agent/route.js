"use strict";
// src/app/api/ai-warehouse-agent/route.ts
// =============================================================================
// PESAM Autonomous AI Orchestrator v2.0 (High-Speed Function Calling Architecture)
//
// 1. Zero Zrzutu Ciężarówką: Zamiast 500 surowych dokumentów JSON (>40k tokenów),
//    używamy deterministycznych narzędzi agregujących w TypeScript (~200 tokenów).
// 2. Twarde Guardrails: Kolekcje `users` i `roles` są całkowicie odcięte od AI.
// 3. Koniec z regexami: Czysty natywny Structured Output (responseSchema).
// 4. Czas odpowiedzi: ~1.5 - 3s (zamiast 45-60s i timeoutów).
// =============================================================================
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
exports.maxDuration = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var warehouse_tools_1 = require("@/lib/ai/warehouse-tools");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
// Modele z możliwością konfiguracji przez ENV
var AGENT_MODEL = process.env.GEMINI_AGENT_MODEL || 'gemini-2.5-flash';
var PRESENTER_MODEL = process.env.GEMINI_PRESENTER_MODEL || 'gemini-2.5-flash';
// ─── HELPER: ZAPIS LOGÓW DO FIRESTORE (ai_agent_logs) ────────────────────────
function saveAgentLog(entry) {
    return __awaiter(this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, admin_1.adminDb.collection('ai_agent_logs').add(__assign(__assign({}, entry), { timestamp: new Date().toISOString(), version: 'v2.0-aggregated' }))];
                case 1:
                    _b.sent();
                    return [3 /*break*/, 3];
                case 2:
                    _a = _b.sent();
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    });
}
// ─── SCHEMAT WIDGETU DLA PREZENTERA UI (Natywny Structured Output) ───────────
var PRESENTER_RESPONSE_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        reply: {
            type: genai_1.Type.STRING,
            description: 'Zwięzłe, merytoryczne podsumowanie w języku polskim z kluczowymi liczbami i wnioskami. Odpowiedź bezpośrednio do użytkownika.'
        },
        widget: {
            type: genai_1.Type.OBJECT,
            description: 'Widget do wyrenderowania w interfejsie. Jeśli to zwykła rozmowa lub brak danych liczbowych, ustaw null.',
            properties: {
                type: {
                    type: genai_1.Type.STRING,
                    description: 'Typ widgetu: "chart" dla wykresów, "table" dla zestawień, "kpi" dla kluczowych wskaźników liczbowych.'
                },
                chartType: {
                    type: genai_1.Type.STRING,
                    description: '"bar" | "pie" | "line" (wymagane tylko gdy type="chart").'
                },
                title: {
                    type: genai_1.Type.STRING,
                    description: 'Tytuł widgetu widoczny w nagłówku.'
                },
                datasetLabel: {
                    type: genai_1.Type.STRING,
                    description: 'Etykieta serii danych (np. "Koszty w PLN", "Ilość sztuk").'
                },
                labels: {
                    type: genai_1.Type.ARRAY,
                    items: { type: genai_1.Type.STRING },
                    description: 'Etykiety osi X lub kategorii wykresu (np. nazwy marek lub stref).'
                },
                values: {
                    type: genai_1.Type.ARRAY,
                    items: { type: genai_1.Type.NUMBER },
                    description: 'Wartości liczbowe odpowiadające etykietom labels.'
                },
                columns: {
                    type: genai_1.Type.ARRAY,
                    items: { type: genai_1.Type.STRING },
                    description: 'Nazwy kolumn tabeli (gdy type="table").'
                },
                rows: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.ARRAY,
                        items: { type: genai_1.Type.STRING }
                    },
                    description: 'Wiersze tabeli jako tablice stringów (gdy type="table").'
                },
                metrics: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            label: { type: genai_1.Type.STRING },
                            value: { type: genai_1.Type.STRING }
                        },
                        required: ['label', 'value']
                    },
                    description: 'Kafelki KPI z wartościami (1-4 elementy, gdy type="kpi").'
                }
            },
            required: ['type', 'title']
        }
    },
    required: ['reply']
};
// ─── GŁÓWNY HANDLER POST ─────────────────────────────────────────────────────
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var logs, requestStartTime, currentUserId, currentQuestion, authHeader, token, decoded, userDoc, userData, overrides, rolePerms, roleDoc, hasChatAI, messages, latestQuestion, systemInstruction, recentHistory, agentResponse, candidate, functionCalls, toolData, executedToolName, call, args, toolErr_1, directReply, durationMs_1, presenterPrompt, presenterRes, presenterData, rawJson, durationMs, err_1, durationMs;
        var _a, _b, _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    logs = [];
                    requestStartTime = Date.now();
                    currentUserId = 'unknown';
                    currentQuestion = 'unknown';
                    _f.label = 1;
                case 1:
                    _f.trys.push([1, 13, , 14]);
                    authHeader = req.headers.get('Authorization');
                    if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak autoryzacji' }, { status: 401 })];
                    }
                    token = authHeader.slice(7);
                    return [4 /*yield*/, admin_1.adminAuth.verifyIdToken(token)];
                case 2:
                    decoded = _f.sent();
                    currentUserId = decoded.uid;
                    return [4 /*yield*/, admin_1.adminDb.doc("users/".concat(decoded.uid)).get()];
                case 3:
                    userDoc = _f.sent();
                    if (!userDoc.exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Użytkownik nie istnieje w systemie' }, { status: 403 })];
                    }
                    userData = userDoc.data();
                    overrides = userData.permissionOverrides || {};
                    rolePerms = {};
                    if (!userData.roleId) return [3 /*break*/, 5];
                    return [4 /*yield*/, admin_1.adminDb.doc("roles/".concat(userData.roleId)).get()];
                case 4:
                    roleDoc = _f.sent();
                    if (roleDoc.exists)
                        rolePerms = roleDoc.data().permissions || {};
                    _f.label = 5;
                case 5:
                    hasChatAI = overrides.useChatAI === true || (overrides.useChatAI !== false && (rolePerms.useChatAI === true ||
                        rolePerms.manageRoles === true ||
                        userData.roleId === 'admin'));
                    if (!hasChatAI) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak uprawnienia do Asystenta AI' }, { status: 403 })];
                    }
                    return [4 /*yield*/, req.json()];
                case 6:
                    messages = (_f.sent()).messages;
                    if (!(messages === null || messages === void 0 ? void 0 : messages.length)) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak treści wiadomości' }, { status: 400 })];
                    }
                    latestQuestion = messages[messages.length - 1].content;
                    currentQuestion = latestQuestion;
                    logs.push("\uD83D\uDC64 USER: \"".concat(latestQuestion, "\""));
                    // 4. KROK 1: AGENT ANALITYCZNY — FUNCTION CALLING (ReAct)
                    logs.push("\uD83E\uDDE0 [Agent Analityczny] Analiza intencji i dob\u00F3r narz\u0119dzia (".concat(AGENT_MODEL, ")..."));
                    systemInstruction = "\nJeste\u015B G\u0142\u00F3wnym Analitykiem i Doradc\u0105 Systemu Magazynowo-Flotowego PESAM.\nMasz dost\u0119p do deterministycznych narz\u0119dzi agreguj\u0105cych dane w czasie rzeczywistym.\n\nZASADY DOBORU NARZ\u0118DZI:\n1. Pytania o konkretny pojazd, numer rejestracyjny lub histori\u0119 napraw (np. \"poka\u017C naprawy dla RDE 04057\", \"historia serwisu rde...\", \"co by\u0142o naprawiane w Iveco\")\n   -> OBOWI\u0104ZKOWO wywo\u0142aj: getVehicleRepairsHistory({ registration: \"...\" })\n2. Pytania o \u0142\u0105czne koszty napraw, wydatki serwisowe, sumy wg kategorii lub marek (np. \"ile kosztowa\u0142y naprawy Iveco\", \"\u0142\u0105czne koszty napraw\", \"wykres napraw\")\n   -> wywo\u0142aj: getRepairsSummary\n3. Pytania o stany magazynowe, resztki w strefach, braki materia\u0142owe\n   -> wywo\u0142aj: getInventorySummary\n4. Pytania o stan floty, liczb\u0119 aut, terminy bada\u0144 technicznych, rejestracje\n   -> wywo\u0142aj: getFleetOverview\n5. Pytania o budowy i kierownik\u00F3w\n   -> wywo\u0142aj: getSitesOverview\n6. Pytania o spory (CLS), kary i rozliczenia zamkni\u0119\u0107\n   -> wywo\u0142aj: getClaimsAndCloseoutsSummary\n\nJe\u015Bli to zwyk\u0142e powitanie (np. \"Cze\u015B\u0107\", \"Dzie\u0144 dobry\") lub rozmowa og\u00F3lna -> odpowiedz kr\u00F3tko i uprzejmie po polsku bez wywo\u0142ywania narz\u0119dzi.\n";
                    recentHistory = messages.slice(-6).map(function (m) { return ({
                        role: m.role === 'user' ? 'user' : 'model',
                        parts: [{ text: m.content }]
                    }); });
                    return [4 /*yield*/, ai.models.generateContent({
                            model: AGENT_MODEL,
                            contents: recentHistory,
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.0,
                                tools: [{ functionDeclarations: warehouse_tools_1.WAREHOUSE_TOOL_DECLARATIONS }]
                            }
                        })];
                case 7:
                    agentResponse = _f.sent();
                    candidate = (_a = agentResponse.candidates) === null || _a === void 0 ? void 0 : _a[0];
                    functionCalls = ((_c = (_b = candidate === null || candidate === void 0 ? void 0 : candidate.content) === null || _b === void 0 ? void 0 : _b.parts) === null || _c === void 0 ? void 0 : _c.filter(function (p) { return p.functionCall; }).map(function (p) { return p.functionCall; })) || [];
                    toolData = null;
                    executedToolName = '';
                    if (!(functionCalls.length > 0)) return [3 /*break*/, 11];
                    call = functionCalls[0];
                    executedToolName = call.name;
                    args = call.args || {};
                    logs.push("\uD83D\uDD27 [Narz\u0119dzie] Wywo\u0142anie: ".concat(call.name, "(").concat(JSON.stringify(args), ")"));
                    _f.label = 8;
                case 8:
                    _f.trys.push([8, 10, , 11]);
                    return [4 /*yield*/, (0, warehouse_tools_1.dispatchWarehouseTool)(call.name, args)];
                case 9:
                    toolData = _f.sent();
                    logs.push("\u26A1 [Narz\u0119dzie] Wykonano pomy\u015Blnie w TypeScript (agregat gotowy).");
                    return [3 /*break*/, 11];
                case 10:
                    toolErr_1 = _f.sent();
                    logs.push("\u274C [Narz\u0119dzie B\u0142\u0105d] ".concat((toolErr_1 === null || toolErr_1 === void 0 ? void 0 : toolErr_1.message) || toolErr_1));
                    toolData = { error: (toolErr_1 === null || toolErr_1 === void 0 ? void 0 : toolErr_1.message) || 'Błąd wykonania narzędzia' };
                    return [3 /*break*/, 11];
                case 11:
                    // Jeśli brak wywołania narzędzia — model udzielił bezpośredniej odpowiedzi konwersacyjnej
                    if (!executedToolName) {
                        directReply = agentResponse.text || 'W czym mogę Ci pomóc w systemie PESAM?';
                        logs.push("\uD83D\uDCAC [Rozmowa] Bezpo\u015Brednia odpowied\u017A agenta.");
                        durationMs_1 = Date.now() - requestStartTime;
                        saveAgentLog({
                            question: latestQuestion,
                            userId: currentUserId,
                            logs: logs,
                            success: true,
                            durationMs: durationMs_1
                        });
                        return [2 /*return*/, server_1.NextResponse.json({
                                reply: directReply,
                                widget: null,
                                logs: logs
                            })];
                    }
                    // 5. KROK 2: PREZENTER UI — STRUCTURED OUTPUT (Natywny responseSchema)
                    logs.push("\uD83C\uDFA8 [Prezenter UI] Formatowanie danych do widgetu (".concat(PRESENTER_MODEL, ")..."));
                    presenterPrompt = "\nPytanie u\u017Cytkownika: \"".concat(latestQuestion, "\"\nU\u017Cyte narz\u0119dzie: ").concat(executedToolName, "\nDane pobrane z bazy PESAM (JSON):\n").concat(JSON.stringify(toolData), "\n\nZADANIE:\n1. Przygotuj zwi\u0119z\u0142\u0105, konkretn\u0105 odpowied\u017A w j\u0119zyku polskim z podsumowaniem (w polu 'reply').\n2. Dobierz optymalny widget w obiekcie 'widget':\n   - Dla historii napraw konkretnego pojazdu (getVehicleRepairsHistory): preferuj 'table' z kolumnami [\"Data\", \"Kategoria\", \"Koszt PLN\", \"Przebieg\", \"Opis / Warsztat\"] oraz wierszami z danymi napraw. Je\u015Bli napraw jest 0, ustaw widget: null.\n   - Dla podsumowa\u0144 i agregacji koszt\u00F3w (getRepairsSummary): 'chart' (bar/pie/line) lub 'kpi'.\n   - Dla stan\u00F3w magazynowych (getInventorySummary): 'chart' (bar) lub 'table'.\n   - Dla floty (getFleetOverview): 'table' lub 'kpi'.\n3. Etykiety i tytu\u0142y musz\u0105 by\u0107 po polsku. Kwoty w PLN z separatorem.\n");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: PRESENTER_MODEL,
                            contents: [{ role: 'user', parts: [{ text: presenterPrompt }] }],
                            config: {
                                systemInstruction: 'Jesteś Dyrektorem Raportowania PESAM. Prezentujesz dane biznesowe w czytelnej formie. Generujesz wyłącznie poprawny format JSON.',
                                temperature: 0.0,
                                responseMimeType: 'application/json',
                                responseSchema: PRESENTER_RESPONSE_SCHEMA
                            }
                        })];
                case 12:
                    presenterRes = _f.sent();
                    presenterData = {};
                    try {
                        rawJson = ((_d = presenterRes.text) === null || _d === void 0 ? void 0 : _d.trim()) || '{}';
                        presenterData = JSON.parse(rawJson);
                    }
                    catch (jsonErr) {
                        logs.push("\u26A0\uFE0F [Prezenter] B\u0142\u0105d parsowania odpowiedzi JSON: ".concat(jsonErr));
                        presenterData = {
                            reply: presenterRes.text || 'Analiza danych zakończona pomyślnie.',
                            widget: null
                        };
                    }
                    durationMs = Date.now() - requestStartTime;
                    logs.push("\u23F1\uFE0F [Koniec] Ca\u0142kowity czas wykonania: ".concat(durationMs, "ms"));
                    if (presenterData.widget) {
                        logs.push("\uD83D\uDCCA [Widget UI] Wygenerowano widget typu: ".concat(presenterData.widget.type, " (\"").concat(presenterData.widget.title, "\")"));
                    }
                    // Zapis do bazy audytowej
                    saveAgentLog({
                        question: latestQuestion,
                        userId: currentUserId,
                        logs: logs,
                        success: true,
                        durationMs: durationMs,
                        widgetType: (_e = presenterData.widget) === null || _e === void 0 ? void 0 : _e.type,
                        toolUsed: executedToolName
                    });
                    // 6. Zwrócenie odpowiedzi do WarehouseChatWidget
                    return [2 /*return*/, server_1.NextResponse.json({
                            reply: presenterData.reply || 'Oto zestawienie danych z systemu PESAM.',
                            widget: presenterData.widget || null,
                            toolUsed: {
                                id: executedToolName,
                                name: executedToolName
                            },
                            pythonExecuted: false,
                            dataUsed: [executedToolName],
                            logs: logs
                        })];
                case 13:
                    err_1 = _f.sent();
                    console.error('[PESAM AI Warehouse Agent v2.0 Error]:', err_1);
                    durationMs = Date.now() - requestStartTime;
                    logs.push("\u274C [B\u0142\u0105d krytyczny] ".concat((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || err_1));
                    saveAgentLog({
                        question: currentQuestion,
                        userId: currentUserId,
                        logs: logs,
                        success: false,
                        durationMs: durationMs,
                        error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || String(err_1)
                    });
                    return [2 /*return*/, server_1.NextResponse.json({
                            error: 'Wystąpił błąd podczas przetwarzania zapytania AI.',
                            detail: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Nieznany błąd',
                            logs: logs
                        }, { status: 500 })];
                case 14: return [2 /*return*/];
            }
        });
    });
}
