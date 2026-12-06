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
var undici_1 = require("undici");
// Zwiększenie limitu oczekiwania na odpowiedź z API Gemini do 5 minut (300 000 ms)
(0, undici_1.setGlobalDispatcher)(new undici_1.Agent({ headersTimeout: 300000, bodyTimeout: 300000 }));
var genai_1 = require("@google/genai");
var jsonrepair_1 = require("jsonrepair");
var xlsx = require("xlsx");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300; // Zwiększenie czasu wykonania w chmurze Google do 5 minut
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_PRO = "gemini-2.5-pro";
var MODEL_FLASH = "gemini-2.5-flash";
// ─────────────────────────────────────────────────────────────────
// BEZPIECZNY RETRY DLA ODPORNOŚCI NA LIMIT 429
// ─────────────────────────────────────────────────────────────────
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, isRateLimit;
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
                    isRateLimit = error_1.toString().includes("429") ||
                        error_1.toString().includes("RESOURCE_EXHAUSTED");
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    console.warn("[ILO\u015ACIOWIEC \uD83D\uDCCA] Wykryto limit API 429. Odczekuj\u0119 ".concat(delay / 1000, "s... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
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
// ─────────────────────────────────────────────────────────────────
// BAZOWE POLA — zawsze obecne w kosztorysie, niezależnie od Mózgu
// ─────────────────────────────────────────────────────────────────
var BASE_ITEM_PROPERTIES = {
    pozycja: { type: genai_1.Type.STRING, description: "Numer referencyjny pozycji kosztorysowej, np. '1.1', '2.3.1'" },
    opis: { type: genai_1.Type.STRING, description: "Dokładny opis roboty budowlanej, elementu lub urządzenia." },
    ilosc: { type: genai_1.Type.NUMBER, description: "Ilość / wartość przedmiarowa" },
    jednostka: { type: genai_1.Type.STRING, description: "Jednostka miary, np. szt., mb, m2, m3, kg, t, r-godz" },
    KNR_ref: { type: genai_1.Type.STRING, description: "Referencja do katalogu norm, np. KNR 2-01, jeśli widoczna w dokumencie" }
};
var BASE_REQUIRED = ["pozycja", "opis", "ilosc", "jednostka"];
var TYPE_MAP = {
    STRING: genai_1.Type.STRING,
    NUMBER: genai_1.Type.NUMBER,
    BOOLEAN: genai_1.Type.BOOLEAN
};
// ─────────────────────────────────────────────────────────────────
// BUDOWANIE DYNAMICZNEGO SCHEMATU W LOCIE (RUNTIME SCHEMA SYNTHESIS)
// ─────────────────────────────────────────────────────────────────
function buildDynamicSchema(customFields) {
    var itemProperties = __assign({}, BASE_ITEM_PROPERTIES);
    for (var _i = 0, customFields_1 = customFields; _i < customFields_1.length; _i++) {
        var field = customFields_1[_i];
        if (!(field === null || field === void 0 ? void 0 : field.name) || typeof field.name !== "string")
            continue;
        var safeName = field.name.trim();
        // Zabezpieczenie: walidacja poprawności nazwy zmiennej dla schematu JSON
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(safeName)) {
            console.warn("[ILO\u015ACIOWIEC \uD83D\uDCCA] Ignoruj\u0119 niepoprawn\u0105 nazw\u0119 pola: \"".concat(safeName, "\""));
            continue;
        }
        // Zabezpieczenie: nie pozwalamy Mózgowi nadpisać pól bazowych
        if (safeName in BASE_ITEM_PROPERTIES) {
            console.warn("[ILO\u015ACIOWIEC \uD83D\uDCCA] Ignoruj\u0119 pr\u00F3b\u0119 nadpisania pola bazowego: \"".concat(safeName, "\""));
            continue;
        }
        itemProperties[safeName] = {
            type: TYPE_MAP[field.type.toUpperCase()] || genai_1.Type.STRING,
            description: field.description || "Dynamiczne pole: ".concat(safeName)
        };
    }
    return {
        type: genai_1.Type.OBJECT,
        properties: {
            items: {
                type: genai_1.Type.ARRAY,
                description: "Lista wyizolowanych pozycji/elementów kosztorysowych wyciągniętych z dokumentu",
                items: {
                    type: genai_1.Type.OBJECT,
                    properties: itemProperties,
                    required: BASE_REQUIRED
                }
            },
            summary: {
                type: genai_1.Type.STRING,
                description: "Krótkie podsumowanie przeanalizowanego dokumentu."
            }
        },
        required: ["items", "summary"]
    };
}
// ─────────────────────────────────────────────────────────────────
// BUDOWANIE DYNAMICZNEGO PROMPTU WEJŚCIOWEGO
// ─────────────────────────────────────────────────────────────────
function buildExtractionPrompt(profile, baseInstruction, isExcel) {
    var contextLabel = profile.contextLabel, customFields = profile.customFields;
    var fieldsList = customFields.length > 0
        ? "\nZidentyfikuj i wyci\u0105gnij nast\u0119puj\u0105ce pola specyficzne dla kontekstu [".concat(contextLabel, "]:\n") +
            customFields.map(function (f) { return "  - ".concat(f.name, " (").concat(f.type, "): ").concat(f.description); }).join("\n") + "\n"
        : "";
    var excelNote = isExcel
        ? "\nUWAGA: Dane wejściowe to surowy JSON z arkusza Excel. Ignoruj puste wiersze, nagłówki i metadane dokumentu."
        : "";
    return "=== KONTRAKT DYNAMICZNEJ EKSTRAKCJI DANYCH (PESAM 3.0) ===\nEtykieta kontekstowa zadania: ".concat(contextLabel, "\n").concat(fieldsList, "\nSzczeg\u00F3\u0142owa instrukcja od M\u00F3zgu: ").concat(baseInstruction, "\n").concat(excelNote, "\n\nZASADY KRYTYCZNE:\n- Zwr\u00F3\u0107 TYLKO te dane, kt\u00F3re faktycznie widzisz w dokumencie. Nie zgaduj warto\u015Bci.\n- Je\u015Bli jakiego\u015B opcjonalnego pola nie ma dla danej pozycji \u2014 pomi\u0144 je w strukturze (nie halucynuj).\n- Je\u015Bli dokument nie zawiera \u017Cadnych danych zgodnych z instrukcj\u0105 \u2014 zwr\u00F3\u0107 pust\u0105 tablic\u0119 \"items\".\n- Zachowaj polskie znaki diakrytyczne. Numeruj pozycje hierarchicznie np. 1.1, 1.2, 2.1.");
}
// ─────────────────────────────────────────────────────────────────
// MODEL RESOLVER (KORZYSTA Z SUGEROWANEGO PROFILU)
// ─────────────────────────────────────────────────────────────────
function resolveModel(profile, taskModelOverride) {
    if (taskModelOverride)
        return taskModelOverride;
    if (profile.modelHint === "PRO")
        return MODEL_PRO;
    if (profile.modelHint === "FLASH")
        return MODEL_FLASH;
    return MODEL_PRO; // Bezpieczny fallback
}
// ─────────────────────────────────────────────────────────────────
// POST HANDLER (GŁÓWNY PUNKT WEJŚCIA)
// ─────────────────────────────────────────────────────────────────
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, rawProfile, profile, inputDocIds, dynamicSchema_1, bucketName, bucket, allExtractedItems, totalTokensUsed, processingLog, _loop_1, idx, costUSD, error_2, localOrigin;
        var _a, _b, _c, _d, _e, _f, _g, _h;
        return __generator(this, function (_j) {
            switch (_j.label) {
                case 0:
                    isSuccess = false;
                    _j.label = 1;
                case 1:
                    _j.trys.push([1, 13, 16, 17]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _j.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA] Start procesu. Przetarg: ".concat(tenderId, " | Zadanie: ").concat(taskId));
                    if (!tenderId || !taskId) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    }
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _j.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje w bazie.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie zostało już przetworzone." })];
                    }
                    // Zmiana statusu na roboczy
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    // Zmiana statusu na roboczy
                    _j.sent();
                    rawProfile = taskData.extractionProfile;
                    profile = {
                        contextLabel: (rawProfile === null || rawProfile === void 0 ? void 0 : rawProfile.contextLabel) || "NIEOKREŚLONY",
                        modelHint: (rawProfile === null || rawProfile === void 0 ? void 0 : rawProfile.modelHint) === "FLASH" ? "FLASH" : "PRO",
                        customFields: Array.isArray(rawProfile === null || rawProfile === void 0 ? void 0 : rawProfile.customFields) ? rawProfile.customFields : []
                    };
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA] [LOG] Otrzymano profil ekstrakcji:");
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA]   - Kontekst: ".concat(profile.contextLabel));
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA]   - Sugerowany model: ".concat(profile.modelHint));
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA]   - Dynamiczne pola (".concat(profile.customFields.length, " szt.): ").concat(profile.customFields.map(function (f) { return f.name; }).join(", ") || "(brak)"));
                    inputDocIds = taskData.inputDocIds || [];
                    if (!(inputDocIds.length === 0)) return [3 /*break*/, 6];
                    console.warn("[ILOŚCIOWIEC 📊] Brak dokumentów przypisanych do zadania. Kończę ze statusem DONE.");
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: { message: "Brak dokumentów wejściowych." },
                            processedByBrain: false,
                            updatedAt: new Date()
                        })];
                case 5:
                    _j.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Brak dokumentów." })];
                case 6:
                    dynamicSchema_1 = buildDynamicSchema(profile.customFields);
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA] [LOG] Dynamiczny schemat wyj\u015Bciowy skompilowany pomy\u015Blnie.");
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    allExtractedItems = [];
                    totalTokensUsed = 0;
                    processingLog = [];
                    _loop_1 = function (idx) {
                        var docId, docSnap, docData, sizeMB, isExcel, modelToUse, prompt_1, fileRef, downloadedBuffer, safeBuffer, workbook, sheetName, rawJsonText, fullPrompt_1, result, parsed, fileUri_1, result, parsed, err_1;
                        return __generator(this, function (_k) {
                            switch (_k.label) {
                                case 0:
                                    docId = inputDocIds[idx];
                                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc(docId).get()];
                                case 1:
                                    docSnap = _k.sent();
                                    if (!docSnap.exists) {
                                        console.warn("[ILO\u015ACIOWIEC \uD83D\uDCCA] Dokument ".concat(docId, " nie istnieje w bazie. Pomijam."));
                                        return [2 /*return*/, "continue"];
                                    }
                                    docData = docSnap.data();
                                    sizeMB = (docData.sizeBytes / 1024 / 1024).toFixed(2);
                                    isExcel = ((_a = docData.mimeType) === null || _a === void 0 ? void 0 : _a.includes("excel")) ||
                                        ((_b = docData.mimeType) === null || _b === void 0 ? void 0 : _b.includes("spreadsheetml")) ||
                                        docData.fileName.toLowerCase().endsWith(".xlsx") ||
                                        docData.fileName.toLowerCase().endsWith(".xls");
                                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA] Skanuj\u0119 plik [".concat(idx + 1, "/").concat(inputDocIds.length, "]: \"").concat(docData.fileName, "\" (").concat(sizeMB, " MB)"));
                                    modelToUse = isExcel ? MODEL_FLASH : resolveModel(profile, taskData.modelOverride);
                                    prompt_1 = buildExtractionPrompt(profile, taskData.instruction, isExcel);
                                    _k.label = 2;
                                case 2:
                                    _k.trys.push([2, 8, , 9]);
                                    if (!isExcel) return [3 /*break*/, 5];
                                    fileRef = bucket.file(docData.storagePath);
                                    return [4 /*yield*/, fileRef.download()];
                                case 3:
                                    downloadedBuffer = (_k.sent())[0];
                                    safeBuffer = Buffer.from(new Uint8Array(downloadedBuffer).buffer);
                                    workbook = xlsx.read(safeBuffer, { type: "buffer" });
                                    sheetName = workbook.SheetNames[0];
                                    rawJsonText = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
                                    fullPrompt_1 = "".concat(prompt_1, "\n\nSurowe dane z Excela (JSON):\n").concat(JSON.stringify(rawJsonText).substring(0, 30000));
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: MODEL_FLASH,
                                                contents: fullPrompt_1,
                                                config: {
                                                    temperature: 0.1,
                                                    responseMimeType: "application/json",
                                                    responseSchema: dynamicSchema_1
                                                }
                                            });
                                        })];
                                case 4:
                                    result = _k.sent();
                                    parsed = {};
                                    try {
                                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_c = result.text) !== null && _c !== void 0 ? _c : "{}"));
                                    }
                                    catch (e) {
                                        console.error("Błąd parsowania:", e);
                                    }
                                    totalTokensUsed += ((_d = result.usageMetadata) === null || _d === void 0 ? void 0 : _d.totalTokenCount) || 0;
                                    if (parsed.items)
                                        allExtractedItems.push.apply(allExtractedItems, parsed.items);
                                    processingLog.push("\u2705 Excel \"".concat(docData.fileName, "\": wyci\u0105gni\u0119to ").concat(((_e = parsed.items) === null || _e === void 0 ? void 0 : _e.length) || 0, " pozycji (model: ").concat(MODEL_FLASH, ")"));
                                    return [3 /*break*/, 7];
                                case 5:
                                    fileUri_1 = "gs://".concat(bucketName, "/").concat(docData.storagePath);
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: modelToUse,
                                                contents: [
                                                    {
                                                        role: "user",
                                                        parts: [
                                                            { text: prompt_1 },
                                                            {
                                                                fileData: {
                                                                    fileUri: fileUri_1,
                                                                    mimeType: docData.mimeType || "application/pdf"
                                                                }
                                                            }
                                                        ]
                                                    }
                                                ],
                                                config: {
                                                    temperature: 0.1,
                                                    responseMimeType: "application/json",
                                                    responseSchema: dynamicSchema_1
                                                }
                                            });
                                        })];
                                case 6:
                                    result = _k.sent();
                                    parsed = {};
                                    try {
                                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_f = result.text) !== null && _f !== void 0 ? _f : "{}"));
                                    }
                                    catch (e) {
                                        console.error("Błąd parsowania:", e);
                                    }
                                    totalTokensUsed += ((_g = result.usageMetadata) === null || _g === void 0 ? void 0 : _g.totalTokenCount) || 0;
                                    if (parsed.items)
                                        allExtractedItems.push.apply(allExtractedItems, parsed.items);
                                    processingLog.push("\u2705 PDF \"".concat(docData.fileName, "\": wyci\u0105gni\u0119to ").concat(((_h = parsed.items) === null || _h === void 0 ? void 0 : _h.length) || 0, " pozycji (model: ").concat(modelToUse, ")"));
                                    _k.label = 7;
                                case 7: return [3 /*break*/, 9];
                                case 8:
                                    err_1 = _k.sent();
                                    console.error("[ILO\u015ACIOWIEC \uD83D\uDCCA] \u274C B\u0142\u0105d krytyczny podczas skanowania pliku \"".concat(docData.fileName, "\":"), err_1.message);
                                    processingLog.push("\u274C \"".concat(docData.fileName, "\": ").concat(err_1.message));
                                    throw err_1;
                                case 9: return [2 /*return*/];
                            }
                        });
                    };
                    idx = 0;
                    _j.label = 7;
                case 7:
                    if (!(idx < inputDocIds.length)) return [3 /*break*/, 10];
                    return [5 /*yield**/, _loop_1(idx)];
                case 8:
                    _j.sent();
                    _j.label = 9;
                case 9:
                    idx++;
                    return [3 /*break*/, 7];
                case 10: 
                // Zapis zaimplementowanych, w pełni dynamicznych wyników do Firestore
                return [4 /*yield*/, taskRef.update({
                        status: "DONE",
                        rawResult: {
                            items: allExtractedItems,
                            summary: "Pomy\u015Blnie zako\u0144czono ekstrakcj\u0119. Wyodr\u0119bniono ".concat(allExtractedItems.length, " pozycji kosztorysowych w kontek\u015Bcie [").concat(profile.contextLabel, "]."),
                            processingLog: processingLog,
                            contextLabel: profile.contextLabel,
                            fieldsRequested: profile.customFields.map(function (f) { return f.name; })
                        },
                        processedByBrain: false,
                        costTokens: totalTokensUsed,
                        updatedAt: new Date()
                    })];
                case 11:
                    // Zapis zaimplementowanych, w pełni dynamicznych wyników do Firestore
                    _j.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.002;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 12:
                    _j.sent();
                    isSuccess = true;
                    console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA] Sukces. Zapisano ".concat(allExtractedItems.length, " pozycji."));
                    processingLog.forEach(function (logLine) { return console.log("[ILO\u015ACIOWIEC \uD83D\uDCCA]   ".concat(logLine)); });
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            itemsExtracted: allExtractedItems.length,
                            contextLabel: profile.contextLabel,
                            customFieldsUsed: profile.customFields.map(function (f) { return f.name; })
                        })];
                case 13:
                    error_2 = _j.sent();
                    console.error("[ILOŚCIOWIEC 📊] ❌ Błąd krytyczny Agenta:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 15];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 14:
                    _j.sent();
                    _j.label = 15;
                case 15: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 16:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                tenderId: tenderId,
                                trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId)
                            })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    });
}
