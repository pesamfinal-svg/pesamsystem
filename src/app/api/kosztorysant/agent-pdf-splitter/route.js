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
// Używamy modelu Flash-Lite: jest niesamowicie tani, szybki i doskonale radzi sobie z mapowaniem struktury dokumentów
var MODEL_LITE = "gemini-2.5-flash-lite";
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, isRateLimit;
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
                    errorText = error_1.toString() || "";
                    isRateLimit = errorText.includes("429") || errorText.includes("RESOURCE_EXHAUSTED");
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    console.warn("[PDF SPLITTER \u2702\uFE0F] Limit 429. Czekam ".concat(delay / 1000, "s... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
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
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData_1, inputDocIds, bucketName_1, totalTokensUsed, allSegments, _loop_1, _i, inputDocIds_1, docId, costUSD, error_2, localOrigin;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    isSuccess = false;
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 13, 16, 17]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _c.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[PDF SPLITTER \u2702\uFE0F] Rozpoczynam mapowanie logiczne dokument\u00F3w. Przetarg: ".concat(tenderId, " | Zadanie: ").concat(taskId));
                    if (!tenderId || !taskId) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    }
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _c.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData_1 = taskDoc.data();
                    if (taskData_1.status !== "PENDING") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie zostało już obsłużone." })];
                    }
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _c.sent();
                    inputDocIds = taskData_1.inputDocIds || [];
                    if (!(inputDocIds.length === 0)) return [3 /*break*/, 6];
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: { message: "Brak dokumentów wskazanych do podziału.", segments: [] },
                            processedByBrain: false,
                            updatedAt: new Date()
                        })];
                case 5:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Brak dokumentów." })];
                case 6:
                    bucketName_1 = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    totalTokensUsed = 0;
                    allSegments = [];
                    _loop_1 = function (docId) {
                        var docSnap, docData, fileUri, scanPrompt, scanResult, segments, parsed, enrichedSegments;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0: return [4 /*yield*/, admin_1.adminDb
                                        .collection("tenders/".concat(tenderId, "/documents"))
                                        .doc(docId)
                                        .get()];
                                case 1:
                                    docSnap = _d.sent();
                                    if (!docSnap.exists) {
                                        console.warn("[PDF SPLITTER \u2702\uFE0F] Dokument o ID ".concat(docId, " nie istnieje w bazie. Pomijam."));
                                        return [2 /*return*/, "continue"];
                                    }
                                    docData = docSnap.data();
                                    console.log("[PDF SPLITTER \u2702\uFE0F] \u2500\u2500 Skanuj\u0119 struktur\u0119 logiczn\u0105: \"".concat(docData.fileName, "\""));
                                    fileUri = "gs://".concat(bucketName_1, "/").concat(docData.storagePath);
                                    scanPrompt = "\nJeste\u015B Kognitywnym Skanerem Struktury Dokument\u00F3w Budowlanych (PESAM 3.0, Faza 0.5).\nTwoim jedynym zadaniem jest zmapowanie LOGICZNYCH GRANIC tego dokumentu PDF.\n\n=== INSTRUKCJA OD M\u00D3ZGU ===\n".concat(taskData_1.instruction, "\n\n=== KONTEKST ===\nPlik: ").concat(docData.fileName, "\nZnane fakty projektu: ").concat(JSON.stringify(taskData_1.inputFacts || {}).substring(0, 1000), "\n\n=== TWOJE ZADANIE ===\nPrzejrzyj spis tre\u015Bci, nag\u0142\u00F3wki rysunk\u00F3w, tabelki rysunkowe i og\u00F3ln\u0105 struktur\u0119 tego dokumentu.\nZidentyfikuj wszystkie LOGICZNE SEKCJE \u2013 czyli grupy stron, kt\u00F3re absolutnie NIE MOG\u0104 by\u0107 rozerwane\n(np. rysunek zbrojenia p\u0142yty fundamentowej + jego legenda + zestawienie stali to jedna nierozrywalna jednostka).\n\nZwr\u00F3\u0107 WY\u0141\u0104CZNIE czysty obiekt JSON (bez znacznik\u00F3w markdown) z tablic\u0105 segment\u00F3w.\nKa\u017Cdy segment to obiekt o strukturze:\n- \"segmentId\": STRING \u2013 unikalny identyfikator, np. \"seg_01\"\n- \"label\": STRING \u2013 kr\u00F3tka, czytelna nazwa sekcji, np. \"Zbrojenie p\u0142yty fundamentowej\"\n- \"pageFrom\": NUMBER \u2013 pierwsza strona tej sekcji (indeksowana od 1)\n- \"pageTo\": NUMBER \u2013 ostatnia strona tej sekcji (indeksowana od 1, w\u0142\u0105cznie)\n- \"elementType\": STRING \u2013 typ elementu: \"RYSUNEK_ZBROJENIA\" | \"ZESTAWIENIE_STALI\" | \"OPIS_TECHNICZNY\" | \"PRZEDMIAR\" | \"SWZ\" | \"UMOWA\" | \"INNY\"\n- \"recommendedAgent\": STRING \u2013 sugerowane narz\u0119dzie do obr\u00F3bki: \"VISION\" | \"BOQ_PARSER\" | \"LEGAL_EXPERT\" | \"KAMELEON\"\n- \"priority\": NUMBER \u2013 priorytet ekonomiczny 1-100 (100 = najwi\u0119kszy wp\u0142yw na kosztorys, np. zbrojenie p\u0142yty, fundamenty; 5 = ma\u0142o wa\u017Cny detal)\n- \"canSplitFurther\": BOOLEAN \u2013 czy t\u0119 sekcj\u0119 mo\u017Cna bezpiecznie podzieli\u0107 na mniejsze kawa\u0142ki\n- \"notes\": STRING \u2013 wa\u017Cne uwagi i instrukcje dla agenta, kt\u00F3ry otrzyma ten segment\n\nZasady krytyczne:\n- Rysunek techniczny + jego legenda + powi\u0105zana tabela stali = JEDEN wsp\u00F3lny segment\n- Nigdy nie rozdzielaj tabeli przedmiarowej, kt\u00F3ra przechodzi p\u0142ynnie mi\u0119dzy stronami\n- Spis tre\u015Bci i strona tytu\u0142owa = osobny segment o niskim priorytecie\n- Je\u015Bli nie potrafisz wyznaczy\u0107 precyzyjnych granic \u2013 zwr\u00F3\u0107 jeden segment obejmuj\u0105cy ca\u0142y dokument\n");
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: MODEL_LITE,
                                                contents: [
                                                    {
                                                        role: "user",
                                                        parts: [
                                                            { text: scanPrompt },
                                                            {
                                                                fileData: {
                                                                    fileUri: fileUri,
                                                                    mimeType: docData.mimeType || "application/pdf"
                                                                }
                                                            }
                                                        ]
                                                    }
                                                ],
                                                config: {
                                                    temperature: 0.05,
                                                    responseMimeType: "application/json"
                                                }
                                            });
                                        })];
                                case 2:
                                    scanResult = _d.sent();
                                    totalTokensUsed += ((_a = scanResult.usageMetadata) === null || _a === void 0 ? void 0 : _a.totalTokenCount) || 0;
                                    segments = [];
                                    try {
                                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_b = scanResult.text) !== null && _b !== void 0 ? _b : "{}"));
                                        segments = Array.isArray(parsed)
                                            ? parsed
                                            : (parsed.segments || parsed.items || [parsed]);
                                    }
                                    catch (parseErr) {
                                        console.error("[PDF SPLITTER \u2702\uFE0F] B\u0142\u0105d parsowania mapy logicznej dla \"".concat(docData.fileName, "\". Tworz\u0119 awaryjny segment dla ca\u0142ego pliku."));
                                        segments = [{
                                                segmentId: "seg_fallback_".concat(docId),
                                                label: docData.fileName,
                                                pageFrom: 1,
                                                pageTo: 9999,
                                                elementType: "INNY",
                                                recommendedAgent: docData.containsDrawings ? "VISION" : "BOQ_PARSER",
                                                priority: 50,
                                                canSplitFurther: false,
                                                notes: "Błąd parsowania mapy – wycofano do pełnego dokumentu."
                                            }];
                                    }
                                    console.log("[PDF SPLITTER \u2702\uFE0F] Zmapowano ".concat(segments.length, " logicznych sekcji w \"").concat(docData.fileName, "\"."));
                                    enrichedSegments = segments.map(function (seg) { return (__assign(__assign({}, seg), { sourceDocId: docId, sourceFileName: docData.fileName, storagePath: docData.storagePath, mimeType: docData.mimeType || "application/pdf", fileUri: "gs://".concat(bucketName_1, "/").concat(docData.storagePath), agentInstruction: "Przetw\u00F3rz WY\u0141\u0104CZNIE strony ".concat(seg.pageFrom, "-").concat(seg.pageTo, " dokumentu \"").concat(docData.fileName, "\". \nZakres sekcji: \"").concat(seg.label, "\". \n").concat(seg.notes ? "Uwagi: ".concat(seg.notes) : "", "\nOryginalna wytyczna: ").concat(taskData_1.instruction) })); });
                                    allSegments.push.apply(allSegments, enrichedSegments);
                                    // Zapisanie wyliczonej mapy segmentów bezpośrednio do metadanych dokumentu w Firestore
                                    return [4 /*yield*/, docSnap.ref.update({
                                            logicalSegments: enrichedSegments,
                                            segmentsMappedAt: new Date(),
                                            segmentsCount: enrichedSegments.length
                                        })];
                                case 3:
                                    // Zapisanie wyliczonej mapy segmentów bezpośrednio do metadanych dokumentu w Firestore
                                    _d.sent();
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, inputDocIds_1 = inputDocIds;
                    _c.label = 7;
                case 7:
                    if (!(_i < inputDocIds_1.length)) return [3 /*break*/, 10];
                    docId = inputDocIds_1[_i];
                    return [5 /*yield**/, _loop_1(docId)];
                case 8:
                    _c.sent();
                    _c.label = 9;
                case 9:
                    _i++;
                    return [3 /*break*/, 7];
                case 10:
                    // Sortowanie segmentów po priorytecie ekonomicznym (od najważniejszych do wyceny)
                    allSegments.sort(function (a, b) { return (b.priority || 0) - (a.priority || 0); });
                    console.log("[PDF SPLITTER \u2702\uFE0F] Proces orzekania zako\u0144czony. \u0141\u0105czna liczba wygenerowanych segment\u00F3w: ".concat(allSegments.length, "."));
                    allSegments.forEach(function (s, i) {
                        return console.log("[PDF SPLITTER \u2702\uFE0F]   [".concat(i + 1, "] \"").concat(s.label, "\" (str. ").concat(s.pageFrom, "-").concat(s.pageTo, ") \u2192 Agent: ").concat(s.recommendedAgent, " | Priorytet: ").concat(s.priority));
                    });
                    // Zapis wyniku zadania w Firestore dla Mózgu
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: {
                                segments: allSegments,
                                summary: "Zmapowano pomy\u015Blnie ".concat(allSegments.length, " logicznych segment\u00F3w. M\u00F3zg mo\u017Ce teraz precyzyjnie delegowa\u0107 zadania na okre\u015Blone przedzia\u0142y stron."),
                                byAgent: {
                                    VISION: allSegments.filter(function (s) { return s.recommendedAgent === "VISION"; }).map(function (s) { return s.segmentId; }),
                                    BOQ_PARSER: allSegments.filter(function (s) { return s.recommendedAgent === "BOQ_PARSER"; }).map(function (s) { return s.segmentId; }),
                                    LEGAL_EXPERT: allSegments.filter(function (s) { return s.recommendedAgent === "LEGAL_EXPERT"; }).map(function (s) { return s.segmentId; }),
                                    KAMELEON: allSegments.filter(function (s) { return s.recommendedAgent === "KAMELEON"; }).map(function (s) { return s.segmentId; })
                                }
                            },
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 11:
                    // Zapis wyniku zadania w Firestore dla Mózgu
                    _c.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.0000375;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 12:
                    _c.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            segmentsCount: allSegments.length,
                            documentsProcessed: inputDocIds.length
                        })];
                case 13:
                    error_2 = _c.sent();
                    console.error("[PDF SPLITTER ✂️] ❌ Krytyczny błąd podczas pracy splittera:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 15];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 14:
                    _c.sent();
                    _c.label = 15;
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
