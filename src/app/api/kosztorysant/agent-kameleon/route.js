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
var MODEL_PRO = "gemini-2.5-pro"; // Specjalistyczna analiza niszowych branż technologicznych wymaga modelu Pro
// Schemat ustrukturyzowanego wyjścia dla robotów specjalistycznych
var KAMELEON_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        specialistSpecs: {
            type: genai_1.Type.ARRAY,
            description: "Zidentyfikowane specyficzne urządzenia, technologie i ich parametry fizyczne.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    deviceNameOrTech: { type: genai_1.Type.STRING, description: "Nazwa urządzenia lub niszowej technologii" },
                    quantity: { type: genai_1.Type.NUMBER, description: "Wykryta ilość" },
                    unit: { type: genai_1.Type.STRING, description: "Jednostka miary" },
                    rawSpecifications: { type: genai_1.Type.STRING, description: "Pełna specyfikacja techniczna z pliku" }
                },
                required: ["deviceNameOrTech", "quantity", "unit", "rawSpecifications"]
            }
        }
    },
    required: ["specialistSpecs"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, inputDocIds, bucketName, bucket, allExtractedItems, totalTokensUsed, _i, inputDocIds_1, docId, docSnap, docData, fileRef, downloadedBuffer, safeArrayBuffer, base64Data, prompt_1, result, parsedResult, tokensUsed, err_1, costPerThousand, costUSD, error_1, localOrigin;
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
                    console.log("[KAMELEON \uD83E\uDD8E] Otrzymano \u017C\u0105danie POST. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId) {
                        console.error("[KAMELEON 🦎] Błąd: Brak wymaganych parametrów tenderId lub taskId.");
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak danych" }, { status: 400 })];
                    }
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _c.sent();
                    if (!taskDoc.exists) {
                        console.error("[KAMELEON \uD83E\uDD8E] Zadanie o ID ".concat(taskId, " nie istnieje w bazie."));
                        throw new Error("Zadanie nie istnieje.");
                    }
                    taskData = taskDoc.data();
                    console.log("[KAMELEON \uD83E\uDD8E] Wczytano zadanie. Status w bazie: ".concat(taskData.status));
                    if (taskData.status !== "PENDING") {
                        console.log("[KAMELEON \uD83E\uDD8E] Zadanie ma status ".concat(taskData.status, ". Pomijam."));
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Task handled." })];
                    }
                    // Zmiana statusu na IN_PROGRESS
                    console.log("[KAMELEON 🦎] Zmieniam status zadania na IN_PROGRESS.");
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _c.sent();
                    inputDocIds = taskData.inputDocIds || [];
                    console.log("[KAMELEON \uD83E\uDD8E] Pliki wej\u015Bciowe do analizy specjalistycznej: ".concat(JSON.stringify(inputDocIds)));
                    if (!(inputDocIds.length === 0)) return [3 /*break*/, 6];
                    console.warn("[KAMELEON 🦎] Brak plików w zadaniu. Kończę pomyślnie.");
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: { message: "Brak plików do przeanalizowania." },
                            processedByBrain: false,
                            updatedAt: new Date()
                        })];
                case 5:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Brak plików." })];
                case 6:
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    allExtractedItems = [];
                    totalTokensUsed = 0;
                    _i = 0, inputDocIds_1 = inputDocIds;
                    _c.label = 7;
                case 7:
                    if (!(_i < inputDocIds_1.length)) return [3 /*break*/, 14];
                    docId = inputDocIds_1[_i];
                    console.log("[KAMELEON \uD83E\uDD8E] Pobieram metadane dokumentu: ".concat(docId));
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc(docId).get()];
                case 8:
                    docSnap = _c.sent();
                    if (!docSnap.exists) {
                        console.warn("[KAMELEON \uD83E\uDD8E] Dokument ".concat(docId, " nie istnieje w bazie. Pomijam."));
                        return [3 /*break*/, 13];
                    }
                    docData = docSnap.data();
                    console.log("[KAMELEON \uD83E\uDD8E] Pobieram plik ze Storage: ".concat(docData.storagePath));
                    _c.label = 9;
                case 9:
                    _c.trys.push([9, 12, , 13]);
                    fileRef = bucket.file(docData.storagePath);
                    return [4 /*yield*/, fileRef.download()];
                case 10:
                    downloadedBuffer = (_c.sent())[0];
                    console.log("[KAMELEON \uD83E\uDD8E] Pobrano plik ".concat(docData.fileName, " (").concat(downloadedBuffer.length, " bajt\u00F3w)."));
                    safeArrayBuffer = new Uint8Array(downloadedBuffer).buffer;
                    base64Data = Buffer.from(safeArrayBuffer).toString("base64");
                    console.log("[KAMELEON \uD83E\uDD8E] Przekonwertowano plik ".concat(docData.fileName, " do Base64."));
                    prompt_1 = "\nJeste\u015B Ekspertem Technologicznym i In\u017Cynierem Kosztorysantem w w\u0105skiej bran\u017Cy specjalistycznej.\nPrzeanalizuj za\u0142\u0105czony dokument, aby wyodr\u0119bni\u0107 pozycje kosztorysowe.\n\nTwoje polecenie od M\u00F3zgu:\n".concat(taskData.instruction, "\n\nWa\u017Cne zasady:\n- Skup si\u0119 na precyzji technologicznej (nazwy urz\u0105dze\u0144, parametry, wymagane akcesoria monta\u017Cowe).\n- Zwr\u00F3\u0107 wynik jako poprawny obiekt JSON, pasuj\u0105cy dok\u0142adnie do zdefiniowanego schematu.\n- Nie dodawaj \u017Cadnego innego tekstu poza czystym JSON-em.\n");
                    console.log("[KAMELEON \uD83E\uDD8E] Wysy\u0142am zapytanie do Gemini Pro dla pliku: ".concat(docData.fileName));
                    return [4 /*yield*/, ai.models.generateContent({
                            model: taskData.modelOverride || MODEL_PRO, // Domyślnie model Pro dla zadań specjalistycznych
                            contents: [
                                {
                                    role: "user",
                                    parts: [
                                        { text: prompt_1 },
                                        { inlineData: { data: base64Data, mimeType: docData.mimeType || "application/pdf" } }
                                    ]
                                }
                            ],
                            config: {
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: KAMELEON_SCHEMA
                            }
                        })];
                case 11:
                    result = _c.sent();
                    console.log("[KAMELEON \uD83E\uDD8E] Odebrano odpowied\u017A z Gemini dla pliku: ".concat(docData.fileName, ". Parsuj\u0119 JSON..."));
                    parsedResult = JSON.parse((0, jsonrepair_1.jsonrepair)((_a = result.text) !== null && _a !== void 0 ? _a : "{}"));
                    tokensUsed = ((_b = result.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    totalTokensUsed += tokensUsed;
                    if (parsedResult.items && parsedResult.items.length > 0) {
                        console.log("[KAMELEON \uD83E\uDD8E] Wyci\u0105gni\u0119to ".concat(parsedResult.items.length, " pozycji specjalistycznych z pliku ").concat(docData.fileName));
                        allExtractedItems.push.apply(allExtractedItems, parsedResult.items);
                    }
                    else {
                        console.warn("[KAMELEON \uD83E\uDD8E] Nie wykryto pozycji specjalistycznych w pliku ".concat(docData.fileName, "."));
                    }
                    return [3 /*break*/, 13];
                case 12:
                    err_1 = _c.sent();
                    console.error("[KAMELEON \uD83E\uDD8E] B\u0142\u0105d krytyczny podczas parsowania pliku ".concat(docData.fileName, ":"), err_1);
                    throw err_1;
                case 13:
                    _i++;
                    return [3 /*break*/, 7];
                case 14:
                    console.log("[KAMELEON \uD83E\uDD8E] \u0141\u0105cznie ze wszystkich plik\u00F3w wyodr\u0119bniono ".concat(allExtractedItems.length, " pozycji specjalistycznych."));
                    // Zapisujemy całą strukturę bezpośrednio do rawResult i oznaczamy zadanie jako DONE
                    console.log("[KAMELEON 🦎] Zapisuję rawResult w bazie danych.");
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: {
                                items: allExtractedItems,
                                summary: "Pomy\u015Blnie zanalizowano dokumentacj\u0119 specjalistyczn\u0105. Wyodr\u0119bniono ".concat(allExtractedItems.length, " pozycji.")
                            },
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 15:
                    _c.sent();
                    costPerThousand = (taskData.modelOverride === "gemini-2.5-flash") ? 0.000015 : 0.002;
                    costUSD = (totalTokensUsed / 1000) * costPerThousand;
                    console.log("[KAMELEON \uD83E\uDD8E] Koszt token\u00F3w: ".concat(costUSD.toFixed(6), " USD. Aktualizuj\u0119 Budget Guard."));
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 16:
                    _c.sent();
                    isSuccess = true;
                    console.log("[KAMELEON 🦎] Analiza branżowa zakończona sukcesem.");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 17:
                    error_1 = _c.sent();
                    console.error("[KAMELEON 🦎] ❌ Błąd krytyczny w agencie kameleon:", error_1);
                    if (!(tenderId && taskId)) return [3 /*break*/, 19];
                    console.log("[KAMELEON 🦎] Zapisuję status błędu (ERROR) do bazy.");
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_1.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function (dbErr) { return console.error("[KAMELEON 🦎] Błąd zapisu błędu do Firestore:", dbErr); })];
                case 18:
                    _c.sent();
                    _c.label = 19;
                case 19: return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message }, { status: 500 })];
                case 20:
                    // Gwarancja wybudzenia Mózgu
                    if (tenderId && taskId) {
                        localOrigin = "http://127.0.0.1:".concat(process.env.PORT || "3000");
                        console.log("[KAMELEON \uD83E\uDD8E] Wybudzam M\u00F3zg przez loopback: ".concat(localOrigin));
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                tenderId: tenderId,
                                trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId)
                            })
                        }).catch(function (fetchErr) { return console.error("[KAMELEON 🦎] Błąd wybudzania Mózgu przez fetch:", fetchErr); });
                    }
                    return [7 /*endfinally*/];
                case 21: return [2 /*return*/];
            }
        });
    });
}
