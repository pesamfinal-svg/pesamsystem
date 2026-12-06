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
var dns_1 = require("dns");
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300; // Upewniamy się, że timeout jest na maksa dla dużych SWZ
var MODEL_FLASH = "gemini-2.5-flash"; // Wymuszamy najnowszą, tańszą i stabilną wersję 2.5 Flash
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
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
                    console.warn("[LEGAL EXPERT \u2696\uFE0F] Limit 429. Odczekuj\u0119 ".concat(delay / 1000, "s..."));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, delay + Math.random() * 2000); })];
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
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, inputDocIds, bucketName, parts_1, _i, inputDocIds_1, docId, docSnap, docData, fileUri, prompt_1, result, rawText, rawResult, tokensUsed, costUSD, error_2, jitter_1, localOrigin;
        var _this = this;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    isSuccess = false;
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 14, 17, 20]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _c.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[LEGAL EXPERT \u2696\uFE0F] Start \u017C\u0105dania. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _c.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie już obsłużone." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _c.sent();
                    inputDocIds = taskData.inputDocIds || [];
                    if (!(inputDocIds.length === 0)) return [3 /*break*/, 6];
                    return [4 /*yield*/, taskRef.update({ status: "DONE", rawResult: { message: "Brak dokumentów." }, processedByBrain: false, updatedAt: new Date() })];
                case 5:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Brak plików." })];
                case 6:
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    parts_1 = [];
                    _i = 0, inputDocIds_1 = inputDocIds;
                    _c.label = 7;
                case 7:
                    if (!(_i < inputDocIds_1.length)) return [3 /*break*/, 10];
                    docId = inputDocIds_1[_i];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc(docId).get()];
                case 8:
                    docSnap = _c.sent();
                    if (!docSnap.exists)
                        return [3 /*break*/, 9];
                    docData = docSnap.data();
                    fileUri = "gs://".concat(bucketName, "/").concat(docData.storagePath);
                    console.log("[LEGAL EXPERT \u2696\uFE0F] Przygotowuj\u0119 referencj\u0119 GCS dla pliku: ".concat(docData.fileName));
                    parts_1.push({
                        fileData: {
                            fileUri: fileUri,
                            mimeType: docData.mimeType || "application/pdf"
                        }
                    });
                    _c.label = 9;
                case 9:
                    _i++;
                    return [3 /*break*/, 7];
                case 10:
                    prompt_1 = "\nJeste\u015B Ekspertem Prawnym i Analitykiem Um\u00F3w Przetargowych w Polsce.\nPrzeanalizuj za\u0142\u0105czone pliki w oparciu o poni\u017Csz\u0105 instrukcj\u0119 od M\u00F3zgu:\n\n".concat(taskData.instruction, "\n\nWa\u017Cne zasady:\n- Skup si\u0119 na twardych danych maj\u0105cych realny wp\u0142yw na koszty i ryzyko.\n- Zwr\u00F3\u0107 wynik jako poprawny obiekt JSON, z odpowiednimi mapowaniami klucz-warto\u015B\u0107 u\u0142atwiaj\u0105cymi wczytanie do \"knownFacts\" M\u00F3zgu.\n- Zwr\u00F3\u0107 wynik jako czysty tekst. Zakazuje si\u0119 owijania tekstu w bloki markdown takie jak ```json.\n");
                    parts_1.unshift({ text: prompt_1 });
                    console.log("[LEGAL EXPERT \u2696\uFE0F] Wysy\u0142am du\u017Ce zapytanie referencyjne (PDF GCS) do modelu Gemini Flash...");
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_FLASH,
                                            contents: parts_1,
                                            config: {
                                                temperature: 0.1
                                                // Usunięto responseMimeType by ustabilizować zwrot na bardzo obszernych plikach SWZ
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 11:
                    result = _c.sent();
                    console.log("[LEGAL EXPERT ⚖️] Odebrano odpowiedź. Parsuję wynik tekstowy...");
                    rawText = (_a = result.text) !== null && _a !== void 0 ? _a : "{}";
                    rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                    rawResult = {};
                    try {
                        rawResult = JSON.parse(rawText);
                    }
                    catch (e) {
                        console.warn("[LEGAL EXPERT ⚖️] System nie mógł idealnie sparsować formatu JSON (prawdopodobnie za dużo tekstu), zwracam w postaci ustrukturyzowanej surowej odpowiedzi.");
                        rawResult = { summary: rawText };
                    }
                    tokensUsed = ((_b = result.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: rawResult,
                            processedByBrain: false,
                            costTokens: tokensUsed,
                            updatedAt: new Date()
                        })];
                case 12:
                    _c.sent();
                    costUSD = (tokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 13:
                    _c.sent();
                    isSuccess = true;
                    console.log("[LEGAL EXPERT ⚖️] Zadanie zakończone sukcesem.");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 14:
                    error_2 = _c.sent();
                    console.error("[LEGAL EXPERT ⚖️] ❌ Błąd krytyczny:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 16];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 15:
                    _c.sent();
                    _c.label = 16;
                case 16: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 17:
                    if (!(tenderId && taskId)) return [3 /*break*/, 19];
                    jitter_1 = 1000 + Math.random() * 2000;
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, jitter_1); })];
                case 18:
                    _c.sent();
                    localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                    fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                    }).catch(function () { });
                    _c.label = 19;
                case 19: return [7 /*endfinally*/];
                case 20: return [2 /*return*/];
            }
        });
    });
}
