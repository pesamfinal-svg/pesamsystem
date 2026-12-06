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
var dns_1 = require("dns");
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_FLASH = "gemini-2.5-flash";
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, isRateLimit;
        if (retries === void 0) { retries = 5; }
        if (delay === void 0) { delay = 5000; }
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
                    console.warn("[SILENT AUDITOR \uD83D\uDD75\uFE0F] Limit 429. Czekam ".concat(delay / 1000, "s..."));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, delay); })];
                case 3:
                    _a.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
var AUDITOR_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        complianceIssues: {
            type: genai_1.Type.ARRAY,
            description: "Zidentyfikowane braki prawne lub technologiczne w kosztorysie na podstawie WT2021, PPOŻ, Sanepid itp.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    issueCategory: { type: genai_1.Type.STRING, description: "Kategoria problemu (np. PPOŻ, BHP, Konstrukcja, WT2021)" },
                    legalReference: { type: genai_1.Type.STRING, description: "Podstawa prawna lub norma (np. konkretny paragraf)" },
                    missingTechnology: { type: genai_1.Type.STRING, description: "Czego fizycznie brakuje w obiekcie (np. klapy dymowe, hydranty, balustrady)" },
                    impactDescription: { type: genai_1.Type.STRING, description: "Uzasadnienie dlaczego ten element jest krytyczny prawnie" }
                },
                required: ["issueCategory", "legalReference", "missingTechnology", "impactDescription"]
            }
        },
        summary: { type: genai_1.Type.STRING, description: "Krótkie podsumowanie audytu prawnego." }
    },
    required: ["complianceIssues", "summary"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, existingItems, objectType, searchPrompt_1, searchResult, rawReport, totalTokensUsed, structurePrompt_1, structureResult, parsedResult, costUSD, error_2, localOrigin;
        var _this = this;
        var _a, _b, _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    isSuccess = false;
                    _g.label = 1;
                case 1:
                    _g.trys.push([1, 9, 12, 13]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _g.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[SILENT AUDITOR \uD83D\uDD75\uFE0F] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak danych" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _g.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Task processed." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _g.sent();
                    existingItems = ((_a = taskData.inputFacts) === null || _a === void 0 ? void 0 : _a.existingItems) || [];
                    objectType = ((_b = taskData.inputFacts) === null || _b === void 0 ? void 0 : _b.objectType) || "Obiekt budowlany";
                    // KROK 1: Wyszukiwanie z Google Search (Surowy tekst)
                    console.log("[SILENT AUDITOR 🕵️] KROK 1: Analiza przepisów z Google Search...");
                    searchPrompt_1 = "\nAnalizujemy kosztorys dla obiektu typu: ".concat(objectType, ".\nObecnie w kosztorysie mamy m.in. nast\u0119puj\u0105ce pozycje: \n").concat(JSON.stringify(existingItems.slice(0, 50)), "\n\nZadanie: ").concat(taskData.instruction, "\n\nU\u017Cyj wyszukiwarki Google Search, aby sprawdzi\u0107 aktualne, restrykcyjne przepisy budowlane w Polsce (Warunki Techniczne WT 2021, wymogi PPO\u017B dla tej kategorii budynk\u00F3w, wymogi Sanepidu).\nZidentyfikuj, czy w dotychczasowym kosztorysie nie zapomniano o krytycznych, obowi\u0105zkowych elementach. \nNapisz techniczny raport z audytu.\n");
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_FLASH,
                                            contents: searchPrompt_1,
                                            config: {
                                                tools: [{ googleSearch: {} }],
                                                temperature: 0.1
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 5:
                    searchResult = _g.sent();
                    rawReport = (_c = searchResult.text) !== null && _c !== void 0 ? _c : "";
                    totalTokensUsed = ((_d = searchResult.usageMetadata) === null || _d === void 0 ? void 0 : _d.totalTokenCount) || 0;
                    // KROK 2: Strukturyzacja na JSON (Bez Search)
                    console.log("[SILENT AUDITOR 🕵️] KROK 2: Strukturyzacja wyników audytu na JSON...");
                    structurePrompt_1 = "\nNa podstawie poni\u017Cszego raportu z audytu technicznego, wyodr\u0119bnij surowe fakty o brakach prawno-technologicznych (zgodnie ze schematem JSON), aby M\u00F3zg m\u00F3g\u0142 podj\u0105\u0107 na ich podstawie decyzj\u0119 o rozszerzeniu kosztorysu.\n\nRaport z audytu:\n".concat(rawReport, "\n");
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_FLASH,
                                            contents: structurePrompt_1,
                                            config: {
                                                temperature: 0.1,
                                                responseMimeType: "application/json",
                                                responseSchema: AUDITOR_SCHEMA
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 6:
                    structureResult = _g.sent();
                    parsedResult = {};
                    try {
                        parsedResult = JSON.parse((0, jsonrepair_1.jsonrepair)((_e = structureResult.text) !== null && _e !== void 0 ? _e : "{}"));
                    }
                    catch (e) {
                        console.error("[SILENT AUDITOR 🕵️] Błąd naprawy JSON:", e);
                    }
                    totalTokensUsed += ((_f = structureResult.usageMetadata) === null || _f === void 0 ? void 0 : _f.totalTokenCount) || 0;
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: parsedResult,
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 7:
                    _g.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 8:
                    _g.sent();
                    isSuccess = true;
                    console.log("[SILENT AUDITOR 🕵️] Sukces.");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 9:
                    error_2 = _g.sent();
                    console.error("[SILENT AUDITOR 🕵️] ❌ Błąd:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 11];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 10:
                    _g.sent();
                    _g.label = 11;
                case 11: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 12:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 13: return [2 /*return*/];
            }
        });
    });
}
