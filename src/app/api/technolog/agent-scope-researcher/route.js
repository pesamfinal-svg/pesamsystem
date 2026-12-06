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
exports.maxDuration = exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var firestore_1 = require("firebase-admin/firestore");
var genai_1 = require("@google/genai");
var jsonrepair_1 = require("jsonrepair");
var dns_1 = require("dns");
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300; // Podniesiony czas, bo robimy 2 kroki
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_FLASH = "gemini-2.5-flash";
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, isRateLimit;
        if (retries === void 0) { retries = 5; }
        if (delay === void 0) { delay = 4000; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, fn()];
                case 1: return [2 /*return*/, _a.sent()];
                case 2:
                    error_1 = _a.sent();
                    isRateLimit = error_1.toString().includes("429") || error_1.toString().includes("RESOURCE_EXHAUSTED");
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    console.warn("[SCOPE RESEARCHER \uD83D\uDD2D] Limit 429. Czekam ".concat(delay / 1000, "s... (pr\u00F3b: ").concat(retries, ")"));
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, delay + Math.random() * 2000); })];
                case 3:
                    _a.sent(); // jitter
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
// Schemat wyjściowy dla kroku 2 (Strukturyzacja)
var SCOPE_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        searchSummary: { type: genai_1.Type.STRING },
        typicalScopeForObjectType: {
            type: genai_1.Type.ARRAY,
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    division: { type: genai_1.Type.STRING },
                    description: { type: genai_1.Type.STRING },
                    isMandatory: { type: genai_1.Type.BOOLEAN },
                    legalBasis: { type: genai_1.Type.STRING },
                    isLikelyMissingInProject: { type: genai_1.Type.BOOLEAN },
                    missingReason: { type: genai_1.Type.STRING }
                },
                required: ["division", "isMandatory", "isLikelyMissingInProject"]
            }
        },
        criticalGaps: {
            type: genai_1.Type.ARRAY,
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    gapName: { type: genai_1.Type.STRING },
                    impactScore: { type: genai_1.Type.NUMBER },
                    estimatedCostShare: { type: genai_1.Type.STRING },
                    recommendation: { type: genai_1.Type.STRING }
                },
                required: ["gapName", "impactScore", "recommendation"]
            }
        },
        sourcesFound: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
        confidence: { type: genai_1.Type.NUMBER }
    },
    required: ["searchSummary", "typicalScopeForObjectType", "criticalGaps", "confidence"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, _a, brainSnap, docsSnap, knownFacts, objectType, objectDescription, brainFacts, existingDocs, existingScopes, totalTokensUsed, searchPrompt_1, searchResult, rawReport, structurePrompt_1, structureResult, parsed, costUSD, error_2, localOrigin;
        var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        return __generator(this, function (_m) {
            switch (_m.label) {
                case 0:
                    isSuccess = false;
                    _m.label = 1;
                case 1:
                    _m.trys.push([1, 10, 13, 14]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _m.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[SCOPE RESEARCHER \uD83D\uDD2D] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _m.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie obsłużone." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _m.sent();
                    return [4 /*yield*/, Promise.all([
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/brain")).doc("main").get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).get()
                        ])];
                case 5:
                    _a = _m.sent(), brainSnap = _a[0], docsSnap = _a[1];
                    knownFacts = taskData.inputFacts || {};
                    objectType = knownFacts.objectType || "budynek użyteczności publicznej";
                    objectDescription = knownFacts.objectDescription || "";
                    brainFacts = brainSnap.exists ? (((_c = (_b = brainSnap.data()) === null || _b === void 0 ? void 0 : _b.cognitiveState) === null || _c === void 0 ? void 0 : _c.knownFacts) || {}) : {};
                    existingDocs = docsSnap.docs.map(function (d) { return d.data().fileName || ""; }).join(", ");
                    existingScopes = knownFacts.confirmedScopes || [];
                    totalTokensUsed = 0;
                    // ==========================================
                    // KROK 1: BADANIE SIECI (Google Search) - Zwraca czysty tekst!
                    // ==========================================
                    console.log("[SCOPE RESEARCHER 🔭] KROK 1: Szukanie informacji w sieci...");
                    searchPrompt_1 = "\nJeste\u015B ekspertem kosztorysowym budownictwa w Polsce. \n\n=== TYP INWESTYCJI ===\n".concat(objectType, "\n").concat(objectDescription, "\n\n=== CO JU\u017B WIEMY Z DOKUMENT\u00D3W ===\nDokumenty w projekcie: ").concat(existingDocs, "\nZakresy potwierdzone: ").concat(JSON.stringify(existingScopes), "\nFakty z M\u00F3zgu PESAM: ").concat(JSON.stringify(brainFacts), "\n\n=== ZADANIE WYSZUKIWANIA ===\n1. Wyszukaj w internecie (Google Search) przyk\u0142adowe kosztorysy inwestorskie dla: \"").concat(objectType, "\" w Polsce. Szukaj na BIP gmin, eb2b, itp.\n2. Na podstawie wynik\u00F3w, sporz\u0105d\u017A szczeg\u00F3\u0142owy RAPORT TEKSTOWY z typowych bran\u017C i rob\u00F3t.\n3. W raporcie wymie\u0144: jakie FIZYCZNE BRAN\u017BE BUDOWLANE i INSTALACYJNE (np. roboty ziemne, fundamenty, dach, instalacja elektryczna, teletechniczna, odgromowa, wentylacja) s\u0105 zawsze obecne w takim obiekcie, a czego z nich PODEJRZEWASZ, \u017Ce brakuje w naszym projekcie.\n\nUWAGA KRYTYCZNA: NIE analizuj poprawno\u015Bci formalnej samego dokumentu! Kompletnie nie interesuje nas \"strona tytu\u0142owa\", \"kalkulacja\", \"tabela element\u00F3w scalonych\" czy \"za\u0142\u0105czniki\". Skup si\u0119 WY\u0141\u0104CZNIE na \"ceg\u0142ach, rurach i kablach\" \u2013 szukamy fizycznych brak\u00F3w w wycenie budynku!\n\nNapisz raport jako zwyk\u0142y tekst, kategorycznie BEZ struktury JSON.\n");
                    return [4 /*yield*/, callGeminiWithRetry(function () {
                            return ai.models.generateContent({
                                model: MODEL_FLASH,
                                contents: searchPrompt_1,
                                config: {
                                    tools: [{ googleSearch: {} }],
                                    temperature: 0.2
                                    // NIE MA responseMimeType !
                                }
                            });
                        })];
                case 6:
                    searchResult = _m.sent();
                    totalTokensUsed += ((_d = searchResult.usageMetadata) === null || _d === void 0 ? void 0 : _d.totalTokenCount) || 0;
                    rawReport = searchResult.text || "Nie udało się znaleźć precyzyjnych danych.";
                    console.log("[SCOPE RESEARCHER 🔭] KROK 1: Pomyślnie zebrano raport tekstowy.");
                    // ==========================================
                    // KROK 2: STRUKTURYZACJA WYNIKÓW (Bez Google Search, narzucony JSON)
                    // ==========================================
                    console.log("[SCOPE RESEARCHER 🔭] KROK 2: Strukturyzacja raportu do JSON...");
                    structurePrompt_1 = "\nPoni\u017Cej znajduje si\u0119 surowy raport z poszukiwa\u0144 typowych fizycznych zakres\u00F3w rob\u00F3t w internecie.\nZmie\u0144 te informacje w ustrukturyzowany format JSON, \u015Bci\u015Ble wed\u0142ug zadanego schematu.\n\nPAMI\u0118TAJ KRYTYCZN\u0104 ZASAD\u0118: Pola \"gapName\" i \"division\" MUSZ\u0104 dotyczy\u0107 wy\u0142\u0105cznie FIZYCZNYCH element\u00F3w budowy (np. \"Instalacje elektryczne wewn\u0119trzne\", \"Konstrukcja dachu\", \"Bia\u0142y monta\u017C\", \"Izolacje fundament\u00F3w\"). Absolutnie nie wpisuj tu \u017Cadnych formalnych cz\u0119\u015Bci dokumentu (zakaz wpisywania \"Strona tytu\u0142owa\", \"Kosztorys\", \"Opis techniczny\"). Je\u015Bli raport m\u00F3wi o brakach dokumentacyjnych, zignoruj je.\n\nRAPORT BADACZA:\n".concat(rawReport, "\n");
                    return [4 /*yield*/, callGeminiWithRetry(function () {
                            return ai.models.generateContent({
                                model: MODEL_FLASH,
                                contents: structurePrompt_1,
                                config: {
                                    // BEZ narzedzia Google Search!
                                    temperature: 0.1,
                                    responseMimeType: "application/json",
                                    responseSchema: SCOPE_SCHEMA
                                }
                            });
                        })];
                case 7:
                    structureResult = _m.sent();
                    totalTokensUsed += ((_e = structureResult.usageMetadata) === null || _e === void 0 ? void 0 : _e.totalTokenCount) || 0;
                    parsed = {};
                    try {
                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_f = structureResult.text) !== null && _f !== void 0 ? _f : "{}"));
                    }
                    catch (e) {
                        console.warn("[SCOPE RESEARCHER 🔭] Błąd parsowania ostatecznego JSON-a, używam fallbacku.");
                        parsed = { searchSummary: "Błąd parsowania", typicalScopeForObjectType: [], criticalGaps: [], confidence: 10 };
                    }
                    console.log("[SCOPE RESEARCHER \uD83D\uDD2D] Sukces strukturyzacji: Znaleziono ".concat(((_g = parsed.typicalScopeForObjectType) === null || _g === void 0 ? void 0 : _g.length) || 0, " dzia\u0142\u00F3w, ").concat(((_h = parsed.criticalGaps) === null || _h === void 0 ? void 0 : _h.length) || 0, " luk krytycznych."));
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: {
                                typicalScopeForObjectType: parsed.typicalScopeForObjectType || [],
                                criticalGaps: parsed.criticalGaps || [],
                                searchSummary: parsed.searchSummary || rawReport.substring(0, 500),
                                sourcesFound: parsed.sourcesFound || [],
                                confidence: parsed.confidence || 50,
                                summary: "Zbadano zakres dla \"".concat(objectType, "\". Znaleziono ").concat(((_j = parsed.criticalGaps) === null || _j === void 0 ? void 0 : _j.length) || 0, " krytycznych luk w dokumentacji.")
                            },
                            processedByTechnolog: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 8:
                    _m.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 9:
                    _m.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            divisionsFound: ((_k = parsed.typicalScopeForObjectType) === null || _k === void 0 ? void 0 : _k.length) || 0,
                            criticalGaps: ((_l = parsed.criticalGaps) === null || _l === void 0 ? void 0 : _l.length) || 0
                        })];
                case 10:
                    error_2 = _m.sent();
                    console.error("[SCOPE RESEARCHER 🔭] ❌ Błąd krytyczny:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 12];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByTechnolog: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 11:
                    _m.sent();
                    _m.label = 12;
                case 12: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 13:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/technolog/glowny-technolog"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                tenderId: tenderId,
                                trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId)
                            })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 14: return [2 /*return*/];
            }
        });
    });
}
