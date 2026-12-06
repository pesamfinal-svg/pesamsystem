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
exports.dynamic = "force-dynamic";
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_PRO = "gemini-2.5-pro"; // Operacja sklejania logiki i rozległych danych wymaga inteligencji na PRO! 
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
                    console.warn("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Chmura Google dusi sie plikami. Zrzucamy temperature:  ".concat(delay / 1000, "s na wystudzenia Optyki modeli!..."));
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
// Rewolucyjny Schemat Zalezności
var MAPPING_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        documentRelations: {
            type: genai_1.Type.ARRAY,
            description: "Sieć połączonych arkuszy, zmapowane i gotowe by zalać wymiarami m3 kubatury obiekt. ",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    baseDocId: { type: genai_1.Type.STRING, description: "Główne Zródło Osi i Powierzni : Id PDFa z Rzutem/Planem" },
                    relatedDocIds: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING }, description: "Inne powiazanie i pokroję docIDs ktore dopieszczają bazę o oś (np Przekroje os Z  H. Opisy z warstwówkowi tynki na tym parterze, normy stali ramiki od zbroja rzuty) ." },
                    relationshipType: { type: genai_1.Type.STRING, description: "Slang relacyjny, np: PLAN_I_PRZEKROJ_XY_Z , ALBO   MAPOWANIA_RZUT_Z_WARSTWAMI." },
                    explanation: { type: genai_1.Type.STRING, description: "Daj notkę: Z pierwszego wciagniesz powierzchnie os XY , a w polaczenia DocY znajdzie Mózg przekrój na cm posadzki... " }
                },
                required: ["baseDocId", "relatedDocIds", "relationshipType", "explanation"]
            }
        },
        missingDimensionWarning: { type: genai_1.Type.BOOLEAN, description: "Ustaw Twarde TRUE – jesli z braku przesłanych tu Przekroi na chmurce/ brakuje głęboksci, i rzuty plaskich Rzedncy Y x X u wizjera m3 nic bez biedy ludzia w WAITTING Chat NIE Wniosą...  " },
        summary: { type: genai_1.Type.STRING, description: "Jak gruby był stos i jak złączono paczke klatką 1 pdf połączoną dla Mózguf, i Pythona Calculator!" }
    },
    required: ["documentRelations", "missingDimensionWarning", "summary"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData_1, inputDocIds, bucketName, bucket, parts_1, totalTokensUsed, basePrompt, _i, inputDocIds_1, docId, docSnap, docData, fileRef, downloadedBuffer, safeBuffer, base64Data, err_1, result, parsedMapResult, costUSD, errmap_1, localOrigin;
        var _this = this;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    isSuccess = false;
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 17, 20, 21]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _c.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Agent Korelacyjny pobudzony. Uderza Rysunki . tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak Danych Startów " }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _c.sent();
                    if (!taskDoc.exists)
                        throw new Error("Detektywne powolanie urwane u Mrozu! Task Pusty ");
                    taskData_1 = taskDoc.data();
                    if (taskData_1.status !== "PENDING") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Task odbity predzej..." })];
                    }
                    console.log("[DETEKTYW 🕵️‍♂️] Start MAPPING. Tusz po slade... ");
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _c.sent();
                    inputDocIds = taskData_1.inputDocIds || [];
                    if (!(inputDocIds.length < 2)) return [3 /*break*/, 6];
                    console.warn("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Odbieramy Pliko_Szrota Pojedynce. Zrywamy spi\u0119cie do biedy JSON:   Odrzuto Omijacz (Brak > 2).  Zaka\u0144zcam z Brakiem Potrz. Relacyjnego... ");
                    return [4 /*yield*/, taskRef.update({ status: "DONE", rawResult: { summary: "Do powiązania Pliku potrzebowala conajmn. min2 na biurku.. a na talerzku pchnieto PUSTKO ", missingDimensionWarning: false, documentRelations: [] }, processedByBrain: false, updatedAt: new Date() })];
                case 5:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Za Mała Probna plików Zlącznikowych - Skip!  ." })];
                case 6:
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    parts_1 = [];
                    totalTokensUsed = 0;
                    basePrompt = "\nJeste\u015B Ekspertem Architektonicznym (Korelacyjny Detektyw Relacji Rzut <-> Przekr\u00F3j <-> Warstwy budowli z norm - MAPPING_DETECTIVE ).\nTwoim jedynym celem jest przegl\u0105dni\u0119cie sterty i sparowanie i ustalenie ze plik na plasko musi byc mierzony w chmurze ze Skryptem Pliku drugiego z wysoko\u015Bci. !\n\nM\u00F3zgu Da\u0142 u Instrukcji - >: ".concat(taskData_1.instruction, "\n\nNie powo\u0142uj danych ,nie tnij na centymerry rob\u00F3t tu - Po prostu Powiedz \u017Ce do wyceny w Agent \"Python i Vission!\" musi on sklei\u0107e na warsztatu DocID XYZ po wymiar OSi od x - x  oraz dociag z ID Pliku PDF przekrojem. ! Wyci\u0105g szkielet Powi\u0105\u017C siecia id  wedlu schemata JOSn:  \n\n OTO STRUKTUAR POWI\u0104ZU DANY Z URZ\u0118DO W ZA\u0141CZA\u0143IKACH API (Doksy pod numer):");
                    parts_1.push({ text: basePrompt });
                    _i = 0, inputDocIds_1 = inputDocIds;
                    _c.label = 7;
                case 7:
                    if (!(_i < inputDocIds_1.length)) return [3 /*break*/, 13];
                    docId = inputDocIds_1[_i];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc(docId).get()];
                case 8:
                    docSnap = _c.sent();
                    if (!docSnap.exists)
                        return [3 /*break*/, 12];
                    docData = docSnap.data();
                    parts_1.push({ text: "[START DOKUMENTU, ID: ".concat(docId, ", TYP PRAWNY PLIKU (NZAWA L\u0104ZCN): ").concat(docData.fileName, "]  --> WIZJA WNETRZ PONI\u017BEJ U OBIEK:  ") });
                    _c.label = 9;
                case 9:
                    _c.trys.push([9, 11, , 12]);
                    fileRef = bucket.file(docData.storagePath);
                    return [4 /*yield*/, fileRef.download()];
                case 10:
                    downloadedBuffer = (_c.sent())[0];
                    console.log("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Doczyta do analizki Z\u0142ocznych plik Mappy -   : ".concat(docData.fileName));
                    safeBuffer = Buffer.from(new Uint8Array(downloadedBuffer).buffer);
                    base64Data = safeBuffer.toString("base64");
                    parts_1.push({ inlineData: { data: base64Data, mimeType: docData.mimeType || "application/pdf" } });
                    return [3 /*break*/, 12];
                case 11:
                    err_1 = _c.sent();
                    console.error("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Brak wygenerowanych usterku dla Mappe rzut , plik padny Storage ".concat(docData.fileName, ":"), err_1);
                    return [3 /*break*/, 12];
                case 12:
                    _i++;
                    return [3 /*break*/, 7];
                case 13: return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4 /*yield*/, ai.models.generateContent({
                                        model: taskData_1.modelOverride || MODEL_PRO, // MAPPING u wymaga potęzniejszych odcieci szumiency RZEDÓW a liter . Wieć tluczesz Modele najwyrzych prog - > w modelu GeminipPRO w korelacja os i ram   !   
                                        contents: parts_1, // BEZPOSREDZNIO U Twarde Parts[] na Obejkct Tabliy u wpychau JSONowego bez zająkn . Znow Bez Bledu Typescriopw ts  "
                                        config: { temperature: 0.1, responseMimeType: "application/json", responseSchema: MAPPING_SCHEMA }
                                    })];
                                case 1: return [2 /*return*/, _a.sent()];
                            }
                        });
                    }); })];
                case 14:
                    result = _c.sent();
                    console.log("[DETEKTYW 🕵️‍♂️] Spiete kółki mappy , i relacji ... Wycinek  Rozwikło Json  !");
                    parsedMapResult = JSON.parse((_a = result.text) !== null && _a !== void 0 ? _a : "{}");
                    totalTokensUsed += ((_b = result.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: parsedMapResult,
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 15:
                    _c.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.002;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({ "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD) })];
                case 16:
                    _c.sent();
                    isSuccess = true;
                    console.log("[DETEKTYW \uD83D\uDD75\uFE0F\u200D\u2642\uFE0F] Misja MApping zlapany Pliki Po\u0142\u0105czano W System Relacii . Koncz\u0119 - Orzuca Wywo\u0142y . Rownam Zyske u Odszcz\u0119dzon RAM Visi !.");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 17:
                    errmap_1 = _c.sent();
                    console.error("[DETEKTYW 🕵️‍♂️] ❌  Detkewy Poddal sprawe Usterkaw Rowni", errmap_1);
                    if (!(tenderId && taskId)) return [3 /*break*/, 19];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR", rawResult: { error: errmap_1.message }, processedByBrain: false, updatedAt: new Date()
                        }).catch(function () { })];
                case 18:
                    _c.sent();
                    _c.label = 19;
                case 19: return [2 /*return*/, server_1.NextResponse.json({ error: errmap_1.message }, { status: 500 })];
                case 20:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 21: return [2 /*return*/];
            }
        });
    });
}
