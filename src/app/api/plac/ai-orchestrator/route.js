"use strict";
// src/app/api/plac/ai-orchestrator/route.ts
// Mózg / Router — Orchestrator protokołu Google Agent-to-Agent (A2A)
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
var registry_1 = require("@/lib/agents/registry");
var a2aHelper_1 = require("@/lib/agents/a2aHelper");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, userMessage, _b, history_1, _c, sessionState, _d, userContext, agentsOverview, systemInstruction, response, raw, parsed_1, targetAgent, host, protocol, baseUrl, a2aResult, error_1;
        var _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 5, , 6]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _g.sent();
                    _a = body.userMessage, userMessage = _a === void 0 ? '' : _a, _b = body.history, history_1 = _b === void 0 ? [] : _b, _c = body.sessionState, sessionState = _c === void 0 ? {} : _c, _d = body.userContext, userContext = _d === void 0 ? {} : _d;
                    if (!userMessage && history_1.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak wiadomości' }, { status: 400 })];
                    }
                    agentsOverview = (0, registry_1.getAgentsDescriptionForOrchestrator)();
                    systemInstruction = "\nJeste\u015B G\u0142\u00F3wnym M\u00F3zgiem i Koordynatorem (Orchestratorem A2A) w aplikacji mobilnej PESAM PLAC dla magazynier\u00F3w i kierownik\u00F3w.\nMasz do dyspozycji zesp\u00F3\u0142 wyspecjalizowanych agent\u00F3w wsp\u00F3\u0142pracuj\u0105cych:\n\n".concat(agentsOverview, "\n\nMODU\u0141Y NAWIGACYJNE APLIKACJI (je\u015Bli u\u017Cytkownik chce otworzy\u0107 ekran):\n- Zwrot bez protoko\u0142u: /plac/zwrot-bez-protokolu (je\u015Bli u\u017Cytkownik m\u00F3wi \"chc\u0119 zg\u0142osi\u0107 zwrot\", \"przyjecha\u0142 zwrot bez protoko\u0142u\")\n- Magazyn resztek: /plac/resztki (np. \"otw\u00F3rz resztki\", \"magazyn ko\u0144c\u00F3wek\")\n- Zam\u00F3wienia: /plac/zamowienia\n- Protoko\u0142y: /plac/protokol\n- Inwentaryzacja: /plac/inwentaryzacja\n- Archiwum Tarn\u00F3w: /plac/tarnow\n\nZASADY PRACY:\n1. Twoim zadaniem jest SKLASYFIKOWANIE intencji u\u017Cytkownika i wybranie w\u0142a\u015Bciwego agenta:\n   - \"EXPENSE\" -> selectedAgentId: \"expense\" (wszystko o kosztach, wydatkach, zakupach, paliwie na budowy)\n   - \"EQUIPMENT\" -> selectedAgentId: \"equipment\" (narz\u0119dzia, wiertarki, sprz\u0119t, stany magazynowe)\n   - \"ORDERS\" -> selectedAgentId: \"orders\" (co dzisiaj jedzie, zam\u00F3wienia dzienne)\n   - \"NAVIGATION\" -> selectedAgentId: null, podaj odpowiedni navigateTo (np. /plac/resztki)\n   - \"RETURN_NO_PROTOCOL\" -> selectedAgentId: null, navigateTo: \"/plac/zwrot-bez-protokolu\"\n   - \"GENERAL\" -> odpowiedz bezpo\u015Brednio, zwi\u0119\u017Ale (1 zdanie)\n2. Odpowiadasz lakonicznie, profesjonalnie, bez zb\u0119dnego small-talku.\n");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            text: "Wypowied\u017A u\u017Cytkownika na placu: \"".concat(userMessage, "\"")
                                        }
                                    ]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        intent: {
                                            type: genai_1.Type.STRING,
                                            description: 'EXPENSE, EQUIPMENT, ORDERS, NAVIGATION, RETURN_NO_PROTOCOL, lub GENERAL'
                                        },
                                        selectedAgentId: {
                                            type: genai_1.Type.STRING,
                                            description: 'ID agenta z rejestru lub pusty string jeśli nawigacja/ogólne'
                                        },
                                        navigateTo: {
                                            type: genai_1.Type.STRING,
                                            description: 'Ścieżka do podstrony jeśli intencja dotyczy nawigacji'
                                        },
                                        directSpeechReply: {
                                            type: genai_1.Type.STRING,
                                            description: 'Odpowiedź mówiona jeśli nie wywołujemy zewnętrznego agenta'
                                        },
                                        quickReplies: {
                                            type: genai_1.Type.ARRAY,
                                            items: { type: genai_1.Type.STRING }
                                        }
                                    },
                                    required: ['intent', 'directSpeechReply']
                                }
                            }
                        })];
                case 2:
                    response = _g.sent();
                    raw = ((_e = response.text) === null || _e === void 0 ? void 0 : _e.trim()) || '{}';
                    parsed_1 = JSON.parse(raw);
                    if (!parsed_1.selectedAgentId) return [3 /*break*/, 4];
                    targetAgent = registry_1.PESAM_A2A_REGISTRY.find(function (a) { return a.id === parsed_1.selectedAgentId; });
                    if (!targetAgent) return [3 /*break*/, 4];
                    host = req.headers.get('host') || 'localhost:3000';
                    protocol = host.includes('localhost') ? 'http' : 'https';
                    baseUrl = "".concat(protocol, "://").concat(host);
                    return [4 /*yield*/, (0, a2aHelper_1.dispatchA2ATask)(targetAgent.endpoint, {
                            userMessage: userMessage,
                            userContext: userContext,
                            sessionContext: sessionState
                        }, baseUrl)];
                case 3:
                    a2aResult = _g.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            intent: parsed_1.intent,
                            agentId: targetAgent.id,
                            agentName: targetAgent.name,
                            state: a2aResult.state,
                            speechReply: a2aResult.speechReply,
                            data: a2aResult.data,
                            missingFields: a2aResult.missingFields,
                            quickReplies: ((_f = a2aResult.quickReplies) === null || _f === void 0 ? void 0 : _f.length) ? a2aResult.quickReplies : parsed_1.quickReplies || [],
                            navigateTo: null
                        })];
                case 4: 
                // Nawigacja lub odpowiedź bezpośrednia
                return [2 /*return*/, server_1.NextResponse.json({
                        intent: parsed_1.intent,
                        agentId: null,
                        agentName: null,
                        state: 'COMPLETED',
                        speechReply: parsed_1.directSpeechReply || 'Rozumiem.',
                        data: null,
                        missingFields: [],
                        quickReplies: parsed_1.quickReplies || ['Wróć', 'Pomoc'],
                        navigateTo: parsed_1.navigateTo || null
                    })];
                case 5:
                    error_1 = _g.sent();
                    console.error('[Orchestrator] Błąd Mózgu AI:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            intent: 'ERROR',
                            agentId: null,
                            speechReply: 'Przepraszam, miałem problem z koordynacją zapytania. Powtórz proszę.',
                            error: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || 'Błąd wewnętrzny'
                        }, { status: 500 })];
                case 6: return [2 /*return*/];
            }
        });
    });
}
