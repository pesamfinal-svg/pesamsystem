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
var MODEL_FLASH = "gemini-2.5-flash"; // Ultra-tani model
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
                    console.warn("[QUANTITY ESTIMATOR \uD83D\uDCD0] Limit 429. Czekam ".concat(delay / 1000, "s..."));
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, delay); })];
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
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, estimateRef, estimateSectionsSnap, currentEstimateState, _i, _a, secDoc, itemsSnap, items, searchPrompt_1, result, totalTokensUsed, quantityEstimates, parsed, costUSD, error_2, localOrigin;
        var _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    isSuccess = false;
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 13, 16, 17]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _d.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[QUANTITY ESTIMATOR \uD83D\uDCD0] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _d.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie obsłużone." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _d.sent();
                    estimateRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/estimate"));
                    return [4 /*yield*/, estimateRef.get()];
                case 5:
                    estimateSectionsSnap = _d.sent();
                    currentEstimateState = [];
                    _i = 0, _a = estimateSectionsSnap.docs;
                    _d.label = 6;
                case 6:
                    if (!(_i < _a.length)) return [3 /*break*/, 9];
                    secDoc = _a[_i];
                    return [4 /*yield*/, estimateRef.doc(secDoc.id).collection("items").get()];
                case 7:
                    itemsSnap = _d.sent();
                    items = itemsSnap.docs.map(function (i) { return ({
                        pozycja: i.data().pozycja,
                        opis: i.data().opis,
                        ilosc: i.data().ilosc,
                        jednostka: i.data().jednostka
                    }); });
                    if (items.length > 0) {
                        currentEstimateState.push({
                            sekcja: secDoc.data().section,
                            pozycje: items
                        });
                    }
                    _d.label = 8;
                case 8:
                    _i++;
                    return [3 /*break*/, 6];
                case 9:
                    console.log("[QUANTITY ESTIMATOR \uD83D\uDCD0] Zaimportowano ".concat(currentEstimateState.length, " sekcji kosztorysu jako kontekst."));
                    searchPrompt_1 = "\nJeste\u015B In\u017Cynierem-Audytorem Zakresu (Scope Auditor) w systemie PESAM 3.0.\nTwoim zadaniem jest przeanalizowanie obecnego kosztorysu pod k\u0105tem KOMPLETNO\u015ACI technologicznej.\n\n=== POLECENIE OD TECHNOLOGA ===\n".concat(taskData.instruction, "\n\n=== AKTUALNE POZYCJE W KOSZTORYSIE (Co ju\u017C wyci\u0105gn\u0105\u0142 Kosztorysant) ===\n").concat(JSON.stringify(currentEstimateState, null, 2), "\n\n=== TWOJE ZADANIE ===\n1. Przeanalizuj obecne pozycje kosztorysowe.\n2. Por\u00F3wnaj je z wiedz\u0105 in\u017Cynieryjn\u0105: co MUSI zawiera\u0107 budowa obiektu tego typu (np. przedszkole)?\n3. Zidentyfikuj brakuj\u0105ce dzia\u0142y lub procesy poboczne, o kt\u00F3rych zapomniano w kosztorysie, a kt\u00F3re s\u0105 technologicznie niezb\u0119dne (np. wywiezienie ziemi przy wykopach, izolacja pionowa przy fundamentach, warstwy spadkowe na dachu p\u0142askim, rusztowania przy tynkach zewn\u0119trznych).\n4. Je\u015Bli dany proces jest wymagany, ale brak go w kosztorysie \u2013 zg\u0142o\u015B to jako luk\u0119 (GAP).\n\nU\u017Cyj wyszukiwarki Google Search, aby zweryfikowa\u0107 standardowe technologie i kompletno\u015B\u0107 rob\u00F3t (np. checklista rob\u00F3t stanu surowego dla przedszkoli).\n\nZwr\u00F3\u0107 raport w formacie JSON z tablic\u0105 \"quantityEstimates\" (reprezentuj\u0105c\u0105 brakuj\u0105ce dzia\u0142y/luki zakresu):\n- element: \"Nazwa brakuj\u0105cego zakresu/procesu (np. Izolacja przeciwwilgociowa \u0142aw)\"\n- estimatedQuantity: 0 (Ustaw na 0 \u2013 nie zgadujemy cyfr, skupiamy si\u0119 na samym fakcie braku pozycji!)\n- unit: \"j.m. w\u0142a\u015Bciwa dla elementu\"\n- calculationSteps: \"Szczeg\u00F3\u0142owe uzasadnienie in\u017Cynieryjne dlaczego ten proces jest niezb\u0119dny i gdzie M\u00F3zg powinien go szuka\u0107\"\n- indicatorSource: \"Podstawa technologiczna / norma / KNR\"\n- confidence: Twoja pewno\u015B\u0107 analizy 0-100\n");
                    return [4 /*yield*/, callGeminiWithRetry(function () {
                            return ai.models.generateContent({
                                model: MODEL_FLASH,
                                contents: searchPrompt_1,
                                config: {
                                    tools: [{ googleSearch: {} }],
                                    temperature: 0.1,
                                    responseMimeType: "application/json"
                                }
                            });
                        })];
                case 10:
                    result = _d.sent();
                    totalTokensUsed = ((_b = result.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    quantityEstimates = [];
                    try {
                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_c = result.text) !== null && _c !== void 0 ? _c : "{}"));
                        quantityEstimates = parsed.quantityEstimates || parsed.estimates || [];
                    }
                    catch (e) {
                        console.error("[QUANTITY ESTIMATOR 📐] Błąd parsowania wyliczeń.");
                    }
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: {
                                quantityEstimates: quantityEstimates,
                                summary: "Wykonano przeliczenia in\u017Cynieryjne. Wygenerowano ".concat(quantityEstimates.length, " wska\u017Anikowych propozycji ilo\u015Bciowych dla M\u00F3zgu."),
                                recycledSectionsCount: currentEstimateState.length
                            },
                            processedByTechnolog: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 11:
                    _d.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({ "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD) })];
                case 12:
                    _d.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, estimatesCount: quantityEstimates.length })];
                case 13:
                    error_2 = _d.sent();
                    console.error("[QUANTITY ESTIMATOR 📐] Błąd:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 15];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId).update({
                            status: "ERROR", rawResult: { error: error_2.message }, processedByTechnolog: false, updatedAt: new Date()
                        }).catch(function () { })];
                case 14:
                    _d.sent();
                    _d.label = 15;
                case 15: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 16:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/technolog/glowny-technolog"), {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    });
}
