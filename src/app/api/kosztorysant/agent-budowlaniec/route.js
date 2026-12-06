"use strict";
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
exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var firestore_1 = require("firebase-admin/firestore");
var genai_1 = require("@google/genai");
var jsonrepair_1 = require("jsonrepair");
exports.dynamic = "force-dynamic";
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_PRO = "gemini-2.5-pro";
var MODEL_FLASH = "gemini-2.5-flash";
// Pomocnicza funkcja realizująca Exponential Backoff dla błędów 429 (RESOURCE_EXHAUSTED) u Budowlańca
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, isRateLimit;
        if (retries === void 0) { retries = 3; }
        if (delay === void 0) { delay = 3000; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, fn()];
                case 1: return [2 /*return*/, _a.sent()];
                case 2:
                    error_1 = _a.sent();
                    errorText = error_1.toString() || "";
                    isRateLimit = errorText.includes("429") || errorText.includes("RESOURCE_EXHAUSTED");
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    console.warn("[BUDOWLANIEC \uD83E\uDDF1] Wykryto limit API 429. Chmura przeci\u0105\u017Cona. Czekam ".concat(delay / 1000, "s przed pr\u00F3b\u0105 ponowienia... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, delay); })];
                case 3:
                    _a.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)]; // Exponential backoff
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
var BUDOWLANIEC_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        rawFindings: {
            type: genai_1.Type.STRING,
            description: "Pełny, szczegółowy raport technologiczny zawierający proponowane procesy budowlane, normy zużycia materiałów, wymagane klasy betonu, stali, grubości warstw i parametry inżynieryjne wyliczone dla tego obiektu."
        },
        assumedParameters: {
            type: genai_1.Type.ARRAY,
            description: "Lista twardych założeń inżynieryjnych (parametrów), które przyjąłeś jako bezpieczne domyślne dla tego typu obiektu.",
            items: { type: genai_1.Type.STRING }
        }
    },
    required: ["rawFindings", "assumedParameters"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, knownFacts, totalTokensUsed, designPrompt_1, designResult, builderProposal, tokensStep1, auditPrompt_1, auditResult, auditorFeedback, tokensStep2, synthesisPrompt_1, structureResult, parsedResult, tokensStep3, totalCostUSD, error_2, localOrigin;
        var _this = this;
        var _a, _b, _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    isSuccess = false;
                    _g.label = 1;
                case 1:
                    _g.trys.push([1, 10, 13, 14]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _g.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[BUDOWLANIEC \uD83E\uDDF1] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _g.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie już wykonane." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _g.sent();
                    knownFacts = taskData.inputFacts || {};
                    totalTokensUsed = 0;
                    console.log("[BUDOWLANIEC 🧱] Rozpoczynam KROK 1: Projektowanie z Google Search (Zabezpieczone Retry)...");
                    designPrompt_1 = "\nJeste\u015B G\u0142\u00F3wnym In\u017Cynierem Budowy. Twoja \u017Celazna zasada pracy brzmi: Jeste\u015B samodzielny. Je\u015Bli w podanych znanych faktach ".concat(JSON.stringify(knownFacts), " omija si\u0119 szczeg\u00F3\u0142y in\u017Cynieryjne (klasy beton\u00F3w pod \u0142awy w danym typie terenu, g\u0119sto\u015Bci, siatki poprzeczne/pod\u0142u\u017Cne), TO SAM je ustalaj pod k\u0105tem Polskiego standardu dla opisywanych obiekt\u00F3w.\n\nWskaz\u00F3wki M\u00F3zgu: ").concat(taskData.instruction, "\n\nNie pro\u015B ludzi o informacj\u0119: je\u015Bli SWZ nie pisze czy rurki to 15mm czy 20mm pod PEX ogrzewanie - zajrzyj w norm\u0119 instalacyjn\u0105 (masz dost\u0119p w\u0142\u0105czony - uzyj wyszukiwarki). Przyjmij wyguglowan\u0105 optymaln\u0105 i ekonomicznie racjonaln\u0105 w Polsce miar\u0119 do opisu roboczego, jako gotow\u0105 tez\u0119 kosztorysowania dla nas, zamiast odpytywa\u0107 Kosztorysanta i go nudzi\u0107 b\u0142achostkami o stali budowlanej - Kosztorysant te\u017C ma prawo nie zna\u0107 milimetrowej specyfikacji, licz po najsensowniejszym wsp\u00F3czynniku domy\u015Blnym in\u017Cynierskim jako do\u015Bwiadczony samodzielnie pracownik z norm dla typowych blok\u00F3w czy stala\u017Cy dla budynku publicznego!\n\nDaj czysty szczeg\u00F3\u0142owy technologiczny wykaz od podbud\u00F3w do tynku z racjonalnym rozpisaniem. Wy\u0142\u0105cznie ostatecznie jak system lub dokument si\u0119 nie spina prawnie co zrzuca miliony i to b\u0142\u0105d specyfikacji to zjaw problem brakiem!");
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_PRO,
                                            contents: designPrompt_1, // Czysty string, brak błędu TS2353
                                            config: { tools: [{ googleSearch: {} }], temperature: 0.2 }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 5:
                    designResult = _g.sent();
                    builderProposal = (_a = designResult.text) !== null && _a !== void 0 ? _a : "";
                    tokensStep1 = ((_b = designResult.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    totalTokensUsed += tokensStep1;
                    console.log("[BUDOWLANIEC \uD83E\uDDF1] Krok 1 zako\u0144czony. Zu\u017Cyto token\u00F3w: ".concat(tokensStep1));
                    console.log("[BUDOWLANIEC 🧱] Rozpoczynam KROK 2 Audytu Z Cichego Rejestratora (Zabezpieczone Retry)...");
                    auditPrompt_1 = "Przeanalizuj autokrytycznie swoj\u0105 autorsk\u0105 zarysowana koncepcje samodzielnie i wypunktuj niedoci\u0105gniecia budowlanych procesow pobocznych logistyk roboczo ziemnej izolacyjnej, ktore mogles nie wymienic do cyklu np zwozek lub sprzet\u00F3w do:\n ".concat(builderProposal);
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_PRO,
                                            contents: auditPrompt_1,
                                            config: { temperature: 0.2 }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 6:
                    auditResult = _g.sent();
                    auditorFeedback = (_c = auditResult.text) !== null && _c !== void 0 ? _c : "";
                    tokensStep2 = ((_d = auditResult.usageMetadata) === null || _d === void 0 ? void 0 : _d.totalTokenCount) || 0;
                    totalTokensUsed += tokensStep2;
                    console.log("[BUDOWLANIEC \uD83E\uDDF1] Krok 2 zako\u0144czony. Zu\u017Cyto token\u00F3w: ".concat(tokensStep2));
                    console.log("[BUDOWLANIEC 🧱] Rozpoczynam KROK 3 - finalny autozależnościowy ustruktur JSON (Zabezpieczone Retry)...");
                    synthesisPrompt_1 = "Przeanalizuj plan technologiczny oraz b\u0142\u0119dy audytu. Przygotuj sp\u00F3jny, in\u017Cynieryjny zestaw surowych danych i za\u0142o\u017Ce\u0144 technologicznych w formacie JSON.\nPlan:".concat(builderProposal, " \nBledy Audytu:").concat(auditorFeedback, ". Wymie\u0144 szczeg\u00F3\u0142owo parametry techniczne materia\u0142\u00F3w i proces\u00F3w (np. klasy betonu, normy KNR), kt\u00F3re M\u00F3zg powinien wykorzysta\u0107 do stworzenia kosztorysu.");
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_FLASH,
                                            contents: synthesisPrompt_1,
                                            config: {
                                                temperature: 0.1,
                                                responseMimeType: "application/json",
                                                responseSchema: BUDOWLANIEC_SCHEMA
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 7:
                    structureResult = _g.sent();
                    parsedResult = JSON.parse((0, jsonrepair_1.jsonrepair)((_e = structureResult.text) !== null && _e !== void 0 ? _e : "{}"));
                    tokensStep3 = ((_f = structureResult.usageMetadata) === null || _f === void 0 ? void 0 : _f.totalTokenCount) || 0;
                    totalTokensUsed += tokensStep3;
                    console.log("[BUDOWLANIEC \uD83E\uDDF1] Krok 3 zako\u0144czony. Zu\u017Cyto token\u00F3w: ".concat(tokensStep3));
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: parsedResult,
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 8:
                    _g.sent();
                    totalCostUSD = (totalTokensUsed / 1000) * 0.002;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({ "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(totalCostUSD) })];
                case 9:
                    _g.sent();
                    isSuccess = true;
                    console.log("[BUDOWLANIEC 🧱] Pomyślny autogenerat inżynierstwa zakończony bez pytań usera jeśli standard dostępny normowany znaleziono sieci Google!");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 10:
                    error_2 = _g.sent();
                    console.error("[BUDOWLANIEC 🧱] ❌ Błąd krytyczny:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 12];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 11:
                    _g.sent();
                    _g.label = 12;
                case 12: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 13:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 14: return [2 /*return*/];
            }
        });
    });
}
