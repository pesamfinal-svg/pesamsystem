"use strict";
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
exports.maxDuration = 300; // Podnosimy timeout ze względu na duże PDFy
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
                    console.warn("[MATERIAL DETECTIVE \uD83D\uDD0D] Limit 429. Czekam ".concat(delay / 1000, "s..."));
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, delay + Math.random() * 2000); })];
                case 3:
                    _a.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, inputDocIds, bucketName, totalTokensUsed, allFindings, _loop_1, _i, inputDocIds_1, docId, costUSD, error_2, localOrigin;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    isSuccess = false;
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 11, 14, 15]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _c.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[MATERIAL DETECTIVE \uD83D\uDD0D] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _c.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie obsłużone." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _c.sent();
                    inputDocIds = taskData.inputDocIds || [];
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    totalTokensUsed = 0;
                    allFindings = [];
                    _loop_1 = function (docId) {
                        var docSnap, docData, fileUri, scanPrompt, result, rawText, parsed, findings;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0: return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc(docId).get()];
                                case 1:
                                    docSnap = _d.sent();
                                    if (!docSnap.exists)
                                        return [2 /*return*/, "continue"];
                                    docData = docSnap.data();
                                    fileUri = "gs://".concat(bucketName, "/").concat(docData.storagePath);
                                    console.log("[MATERIAL DETECTIVE \uD83D\uDD0D] Skanuj\u0119: \"".concat(docData.fileName, "\""));
                                    scanPrompt = "\nJeste\u015B Detektywem Materia\u0142owym w systemie PESAM 3.0.\nWyszukaj wszystkie wzmianki o technologiach i klasach materia\u0142\u00F3w budowlanych.\n\n=== POLECENIE OD TECHNOLOGA ===\n".concat(taskData.instruction, "\n\nZwr\u00F3\u0107 wyniki w strukturze JSON zawieraj\u0105cej klucz \"materialFindings\", kt\u00F3ry b\u0119dzie list\u0105 zdefiniowan\u0105 jak poni\u017Cej:\n[\n  {\n    \"material\": \"Nazwa materia\u0142u (np. beton, pustak)\",\n    \"specification\": \"Dok\u0142adna klasa/parametr (np. C25/30, Ytong 24cm)\",\n    \"context\": \"Gdzie ma by\u0107 u\u017Cyty (np. \u015Bciany konstrukcyjne)\",\n    \"confidence\": 90\n  }\n]\n\nUWAGA: Zwr\u00F3\u0107 wy\u0142\u0105cznie prawid\u0142owy format JSON (bez blok\u00F3w markdown np. ```json).\n");
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: MODEL_FLASH,
                                                contents: [
                                                    {
                                                        role: "user",
                                                        parts: [
                                                            { text: scanPrompt },
                                                            { fileData: { fileUri: fileUri, mimeType: docData.mimeType || "application/pdf" } }
                                                        ]
                                                    }
                                                ],
                                                config: {
                                                    temperature: 0.1
                                                    // USUNIĘTO: responseMimeType dla stabilności z dużymi plikami PDF
                                                }
                                            });
                                        })];
                                case 2:
                                    result = _d.sent();
                                    totalTokensUsed += ((_a = result.usageMetadata) === null || _a === void 0 ? void 0 : _a.totalTokenCount) || 0;
                                    try {
                                        rawText = (_b = result.text) !== null && _b !== void 0 ? _b : "{}";
                                        rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)(rawText));
                                        findings = parsed.materialFindings || [];
                                        allFindings.push.apply(allFindings, findings.map(function (f) { return (__assign(__assign({}, f), { sourceDoc: docData.fileName })); }));
                                        console.log("[MATERIAL DETECTIVE \uD83D\uDD0D] Pomy\u015Blnie zebrano ".concat(findings.length, " parametr\u00F3w z pliku."));
                                    }
                                    catch (e) {
                                        console.warn("[MATERIAL DETECTIVE \uD83D\uDD0D] B\u0142\u0105d parsowania wyj\u015Bcia z pliku ".concat(docData.fileName));
                                    }
                                    // Pauza między plikami, żeby nie zamęczyć limitu
                                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, 2000); })];
                                case 3:
                                    // Pauza między plikami, żeby nie zamęczyć limitu
                                    _d.sent();
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, inputDocIds_1 = inputDocIds;
                    _c.label = 5;
                case 5:
                    if (!(_i < inputDocIds_1.length)) return [3 /*break*/, 8];
                    docId = inputDocIds_1[_i];
                    return [5 /*yield**/, _loop_1(docId)];
                case 6:
                    _c.sent();
                    _c.label = 7;
                case 7:
                    _i++;
                    return [3 /*break*/, 5];
                case 8: return [4 /*yield*/, taskRef.update({
                        status: "DONE",
                        rawResult: {
                            materialFindings: allFindings,
                            summary: "Wyci\u0105gni\u0119to ".concat(allFindings.length, " cech technologicznych materia\u0142\u00F3w z dokumentacji.")
                        },
                        processedByTechnolog: false,
                        costTokens: totalTokensUsed,
                        updatedAt: new Date()
                    })];
                case 9:
                    _c.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({ "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD) })];
                case 10:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, findingsCount: allFindings.length })];
                case 11:
                    error_2 = _c.sent();
                    console.error("[MATERIAL DETECTIVE 🔍] ❌ Błąd krytyczny:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 13];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId).update({
                            status: "ERROR", rawResult: { error: error_2.message }, processedByTechnolog: false, updatedAt: new Date()
                        }).catch(function () { })];
                case 12:
                    _c.sent();
                    _c.label = 13;
                case 13: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 14:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/technolog/glowny-technolog"), {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 15: return [2 /*return*/];
            }
        });
    });
}
