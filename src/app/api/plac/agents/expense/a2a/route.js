"use strict";
// src/app/api/plac/agents/expense/a2a/route.ts
// Agent Kosztów Budowy — Serwer A2A (Google Agent-to-Agent Protocol)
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
var sdk_1 = require("@a2a-js/sdk");
var a2aHelper_1 = require("@/lib/agents/a2aHelper");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, userMessage, userContext, sessionContext, sites, sitesSnap, e_1, sitesListStr, systemInstruction, response, raw, parsed_1, matchedSite, taskId, promptQuestion, task_1, expenseDoc, docRef, confirmationMsg, task, error_1, task;
        var _a, _b, _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 8, , 9]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _g.sent();
                    userMessage = ((_c = (_b = (_a = body.message) === null || _a === void 0 ? void 0 : _a.parts) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.text) || body.userMessage || '';
                    userContext = ((_d = body.context) === null || _d === void 0 ? void 0 : _d.user) || {};
                    sessionContext = ((_e = body.context) === null || _e === void 0 ? void 0 : _e.session) || {};
                    if (!userMessage) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak treści wiadomości' }, { status: 400 })];
                    }
                    sites = [];
                    _g.label = 2;
                case 2:
                    _g.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, admin_1.adminDb.collection('sites').limit(100).get()];
                case 3:
                    sitesSnap = _g.sent();
                    sites = sitesSnap.docs.map(function (doc) {
                        var _a;
                        return ({
                            id: doc.id,
                            name: (((_a = doc.data()) === null || _a === void 0 ? void 0 : _a.name) || '').trim()
                        });
                    }).filter(function (s) { return s.name; });
                    return [3 /*break*/, 5];
                case 4:
                    e_1 = _g.sent();
                    console.warn('[ExpenseAgent] Błąd pobierania budów:', e_1);
                    return [3 /*break*/, 5];
                case 5:
                    sitesListStr = sites.map(function (s) { return "\"".concat(s.name, "\" (ID: ").concat(s.id, ")"); }).join(', ');
                    systemInstruction = "\nJeste\u015B Agentem Koszt\u00F3w Budowy w systemie PESAM. Twoim zadaniem jest obs\u0142uga polece\u0144 dopisywania wydatk\u00F3w, zakup\u00F3w materia\u0142\u00F3w, paliwa i paragon\u00F3w do bud\u00F3w.\nOdpowiadasz zwi\u0119\u017Ale, bez small-talku i bez markdown (*, #). Maksymalnie 1-2 kr\u00F3tkie zdania.\n\nDost\u0119pne budowy w systemie:\n".concat(sitesListStr, "\n\nZasady:\n1. Do zapisania wydatku WYMAGANE s\u0105:\n   - Budowa (siteName)\n   - Kwota w PLN (amount)\n   - Tytu\u0142 / Przeznaczenie wydatku (title, np. \"paliwo do zag\u0119szczarki\", \"\u015Bruby\", \"klej\")\n2. Je\u015Bli u\u017Cytkownik poda\u0142 tylko kwot\u0119 i budow\u0119 (np. \"Dopisz 20 z\u0142 na Tuch\u00F3w\"), zapytaj konkretnie:\n   \"Czego dotyczy\u0142 ten wydatek?\" (isComplete: false).\n3. Je\u015Bli u\u017Cytkownik nie poda\u0142 budowy: zapytaj o budow\u0119 (isComplete: false).\n4. Je\u015Bli u\u017Cytkownik poda\u0142 komplet: ustaw isComplete: true. Dopasuj kategori\u0119: PALIWO, MATERIAL, NAPRAWA, NARZ\u0118DZIA, TRANSPORT, lub INNE.\n");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            text: "Kontekst sesji: ".concat(JSON.stringify(sessionContext), "\nNowa wiadomo\u015B\u0107 u\u017Cytkownika: \"").concat(userMessage, "\"")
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
                                        isComplete: {
                                            type: genai_1.Type.BOOLEAN,
                                            description: 'True jeśli mamy budowę, kwotę i tytuł wydatku'
                                        },
                                        siteName: { type: genai_1.Type.STRING },
                                        siteId: { type: genai_1.Type.STRING },
                                        amount: { type: genai_1.Type.NUMBER },
                                        title: { type: genai_1.Type.STRING },
                                        category: {
                                            type: genai_1.Type.STRING,
                                            description: 'PALIWO, MATERIAL, NAPRAWA, NARZĘDZIA, TRANSPORT, INNE'
                                        },
                                        missingField: {
                                            type: genai_1.Type.STRING,
                                            description: 'budowa, kwota, lub tytul'
                                        },
                                        speechReply: {
                                            type: genai_1.Type.STRING,
                                            description: 'Krótka wypowiedź dla syntezatora mowy (1 zdanie)'
                                        }
                                    },
                                    required: ['isComplete', 'speechReply']
                                }
                            }
                        })];
                case 6:
                    response = _g.sent();
                    raw = ((_f = response.text) === null || _f === void 0 ? void 0 : _f.trim()) || '{}';
                    parsed_1 = JSON.parse(raw);
                    matchedSite = sites.find(function (s) {
                        return (parsed_1.siteName && s.name.toLowerCase().includes(parsed_1.siteName.toLowerCase())) ||
                            (parsed_1.siteId && s.id === parsed_1.siteId);
                    });
                    if (!matchedSite && parsed_1.siteName) {
                        matchedSite = sites.find(function (s) { return parsed_1.siteName.toLowerCase().includes(s.name.toLowerCase()); });
                    }
                    taskId = "task_exp_".concat(Date.now());
                    // Jeśli brakuje danych — stan INPUT_REQUIRED
                    if (!parsed_1.isComplete || !parsed_1.amount || !matchedSite || !parsed_1.title) {
                        promptQuestion = parsed_1.speechReply || 'Czego dotyczył ten wydatek i na jaką budowę go przypisać?';
                        task_1 = (0, a2aHelper_1.buildA2ATaskResponse)({
                            taskId: taskId,
                            state: sdk_1.TaskState.TASK_STATE_INPUT_REQUIRED,
                            messageText: promptQuestion,
                            data: {
                                draft: {
                                    siteName: (matchedSite === null || matchedSite === void 0 ? void 0 : matchedSite.name) || parsed_1.siteName || '',
                                    siteId: (matchedSite === null || matchedSite === void 0 ? void 0 : matchedSite.id) || '',
                                    amount: parsed_1.amount || null,
                                    title: parsed_1.title || '',
                                    category: parsed_1.category || 'INNE'
                                }
                            },
                            metadata: {
                                missingField: parsed_1.missingField || 'title',
                                quickReplies: matchedSite ? ['Paliwo', 'Materiały drobne', 'Śruby i kołki'] : ['Budowa Tuchów', 'Budowa Wielicka']
                            }
                        });
                        return [2 /*return*/, server_1.NextResponse.json(task_1)];
                    }
                    expenseDoc = {
                        siteId: matchedSite.id,
                        siteName: matchedSite.name,
                        amount: Number(parsed_1.amount),
                        title: parsed_1.title.trim(),
                        category: parsed_1.category || 'INNE',
                        reportedByUid: userContext.userId || '',
                        reportedByName: userContext.userName || userContext.userEmail || 'Pracownik placu',
                        createdAt: new Date().toISOString(),
                        status: 'ZATWIERDZONE'
                    };
                    return [4 /*yield*/, admin_1.adminDb.collection('site_expenses').add(expenseDoc)];
                case 7:
                    docRef = _g.sent();
                    confirmationMsg = parsed_1.speechReply || "Zapisano ".concat(parsed_1.amount, " z\u0142 na ").concat(matchedSite.name, " za ").concat(parsed_1.title, ".");
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: taskId,
                        state: sdk_1.TaskState.TASK_STATE_COMPLETED,
                        messageText: confirmationMsg,
                        data: __assign({ id: docRef.id }, expenseDoc),
                        metadata: {
                            action: 'EXPENSE_ADDED',
                            quickReplies: ['Pokaż koszty', 'Dopisz kolejny wydatek']
                        }
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task)];
                case 8:
                    error_1 = _g.sent();
                    console.error('[ExpenseAgent] Błąd serwera A2A:', error_1);
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: "task_err_".concat(Date.now()),
                        state: sdk_1.TaskState.TASK_STATE_FAILED,
                        messageText: 'Wystąpił problem przy zapisywaniu kosztu. Spróbuj ponownie.'
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task, { status: 500 })];
                case 9: return [2 /*return*/];
            }
        });
    });
}
