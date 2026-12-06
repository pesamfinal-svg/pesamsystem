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
exports.maxDuration = 300; // Zwiększenie czasu wykonania w chmurze Google do 5 minut
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
// Sędzia wykonuje skomplikowaną analizę prawno-techniczną, dlatego używa modelu PRO
var MODEL_PRO = "gemini-2.5-pro";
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
                    console.warn("[REVISOR_JUDGE \u2696\uFE0F] Limit 429. Czekam ".concat(delay / 1000, "s... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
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
// Rygorystyczny schemat wyjściowy werdyktu sędziowskiego
var VERDICT_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        decision: {
            type: genai_1.Type.STRING,
            description: "Jednoznaczna decyzja merytoryczna rozstrzygająca spór (które twierdzenie jest prawidłowe i dlaczego w 1 zdaniu)."
        },
        justification: {
            type: genai_1.Type.STRING,
            description: "Pełne uzasadnienie prawne i techniczne z powołaniem na przepisy (WT 2021, PZP, Polskie Normy)."
        },
        winningParty: {
            type: genai_1.Type.STRING,
            description: "Nazwa agenta, którego twierdzenie wygrało (np. 'VISION', 'BUDOWLANIEC'), lub 'ESCALATE' jeśli sprawa wymaga interwencji człowieka."
        },
        confidence: {
            type: genai_1.Type.NUMBER,
            description: "Pewność wyroku w skali 0-100."
        },
        requiresUserDecision: {
            type: genai_1.Type.BOOLEAN,
            description: "Ustaw na true, jeśli sprawa jest zbyt niejednoznaczna lub wymaga decyzji biznesowej użytkownika."
        },
        additionalFindings: {
            type: genai_1.Type.STRING,
            description: "Opcjonalne dodatkowe ustalenia faktyczne przydatne dla kosztorysu."
        }
    },
    required: ["decision", "justification", "winningParty", "confidence", "requiresUserDecision"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, conflictsRef, openConflictsSnap, _a, docsSnap, brainSnap, documentsList, brainKnownFacts, totalTokensUsed, resolvedCount, escalatedCount, _loop_1, _i, _b, conflictDoc, costUSD, error_2, localOrigin;
        var _c, _d, _e, _f, _g, _h;
        return __generator(this, function (_j) {
            switch (_j.label) {
                case 0:
                    isSuccess = false;
                    _j.label = 1;
                case 1:
                    _j.trys.push([1, 15, 18, 19]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _j.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[REVISOR_JUDGE \u2696\uFE0F] Start sesji orzekania. Przetarg: ".concat(tenderId, " | Zadanie: ").concat(taskId));
                    if (!tenderId || !taskId) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak parametrów" }, { status: 400 })];
                    }
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _j.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie zostało już obsłużone." })];
                    }
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _j.sent();
                    conflictsRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/conflicts"));
                    return [4 /*yield*/, conflictsRef
                            .where("status", "in", ["OPEN", "INVESTIGATING"])
                            .get()];
                case 5:
                    openConflictsSnap = _j.sent();
                    if (!openConflictsSnap.empty) return [3 /*break*/, 7];
                    console.log("[REVISOR_JUDGE ⚖️] Brak otwartych konfliktów do rozstrzygnięcia. Zamykam sesję.");
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: { summary: "Brak otwartych konfliktów do rozpatrzenia.", resolvedCount: 0 },
                            processedByBrain: false,
                            updatedAt: new Date()
                        })];
                case 6:
                    _j.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, resolvedCount: 0 })];
                case 7:
                    console.log("[REVISOR_JUDGE \u2696\uFE0F] Znaleziono ".concat(openConflictsSnap.size, " otwartych konflikt\u00F3w do zbadania."));
                    return [4 /*yield*/, Promise.all([
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/brain")).doc("main").get()
                        ])];
                case 8:
                    _a = _j.sent(), docsSnap = _a[0], brainSnap = _a[1];
                    documentsList = docsSnap.docs.map(function (d) { return ({
                        id: d.id,
                        fileName: d.data().fileName,
                        tags: d.data().tags || [],
                        summary: d.data().summary || "(brak)",
                        detailedElement: d.data().detailedElement || "NIE_DOTYCZY"
                    }); });
                    brainKnownFacts = brainSnap.exists
                        ? (((_d = (_c = brainSnap.data()) === null || _c === void 0 ? void 0 : _c.cognitiveState) === null || _d === void 0 ? void 0 : _d.knownFacts) || {})
                        : {};
                    totalTokensUsed = 0;
                    resolvedCount = 0;
                    escalatedCount = 0;
                    _loop_1 = function (conflictDoc) {
                        var conflict, searchPrompt, searchResult, legalAnalysis, verdictPrompt, verdictResult, verdict, newStatus;
                        return __generator(this, function (_k) {
                            switch (_k.label) {
                                case 0:
                                    conflict = conflictDoc.data();
                                    console.log("[REVISOR_JUDGE \u2696\uFE0F] \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500");
                                    console.log("[REVISOR_JUDGE \u2696\uFE0F] Rozpatruj\u0119 spraw\u0119: \"".concat(conflict.topic, "\" (ID: ").concat(conflictDoc.id, ")"));
                                    return [4 /*yield*/, conflictDoc.ref.update({ status: "INVESTIGATING", updatedAt: new Date() })];
                                case 1:
                                    _k.sent();
                                    searchPrompt = "\nJeste\u015B S\u0119dzi\u0105 Techniczno-Prawnym (REVISOR_JUDGE) w polskim systemie zam\u00F3wie\u0144 publicznych.\nMusisz rozstrzygn\u0105\u0107 nast\u0119puj\u0105cy sp\u00F3r merytoryczny w kosztorysie budowlanym:\n\n=== TEMAT SPORU ===\n".concat(conflict.topic, "\n\n=== STANOWISKA STRON ===\n").concat((conflict.parties || []).map(function (p, i) { return "\nStrona ".concat(i + 1, " \u2013 Agent \"").concat(p.agent, "\":\n  Twierdzenie: \"").concat(p.claim, "\"\n  Dokument \u017Ar\u00F3d\u0142owy: \"").concat(p.sourceDoc || "brak", "\"\n"); }).join("\n"), "\n\n=== ZNANY KONTEKST PROJEKTU ===\nFakty poznawcze: ").concat(JSON.stringify(brainKnownFacts).substring(0, 1500), "\nWykaz dokument\u00F3w: ").concat(documentsList.map(function (d) { return "[".concat(d.tags.join(","), "] ").concat(d.fileName, " (").concat(d.detailedElement, "): ").concat(d.summary); }).join("\n").substring(0, 1500), "\n\n=== INSTRUKCJA OD M\u00D3ZGU ===\n").concat(taskData.instruction || "Rozstrzygnij spór zgodnie z hierarchią ważności dokumentów.", "\n\n=== ZASADY ORZEKANIA (HIERARCHIA WA\u017BNO\u015ACI) ===\n1. Zapisy SWZ (Specyfikacja Warunk\u00F3w Zam\u00F3wienia) maj\u0105 BEZWZGL\u0118DNE pierwsze\u0144stwo przed innymi plikami.\n2. Projekt Budowlany / Projekt Zagospodarowania Terenu (PZT).\n3. Warunki Techniczne (WT 2021) oraz Polskie Normy (PN-EN).\n4. Rysunki pomocnicze i opisy technologii.\n5. Og\u00F3lne standardy bran\u017Cowe.\n\nU\u017Cyj wyszukiwarki Google Search aby:\n- Sprawdzi\u0107 aktualne przepisy techniczno-budowlane (WT 2021) dla tego sporu.\n- Zweryfikowa\u0107 normy i interpretacje Urz\u0119du Zam\u00F3wie\u0144 Publicznych (UZP) / KIO.\n\nNapisz szczeg\u00F3\u0142owe uzasadnienie wyroku z powo\u0142aniem na konkretne dokumenty i paragrafy ustaw.\n");
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: MODEL_PRO,
                                                contents: searchPrompt,
                                                config: {
                                                    tools: [{ googleSearch: {} }],
                                                    temperature: 0.1
                                                }
                                            });
                                        })];
                                case 2:
                                    searchResult = _k.sent();
                                    legalAnalysis = (_e = searchResult.text) !== null && _e !== void 0 ? _e : "";
                                    totalTokensUsed += ((_f = searchResult.usageMetadata) === null || _f === void 0 ? void 0 : _f.totalTokenCount) || 0;
                                    console.log("[REVISOR_JUDGE \u2696\uFE0F] Analiza dowodowa i prawna uko\u0144czona pomy\u015Blnie.");
                                    verdictPrompt = "\nNa podstawie poni\u017Cszej analizy prawnej, wydaj ostateczny werdykt dla sporu.\n\n=== ANALIZA PRAWNO-TECHNICZNA ===\n".concat(legalAnalysis, "\n\n=== STRONY SPORU ===\n").concat(JSON.stringify(conflict.parties || []), "\n\nZwr\u00F3\u0107 czysty obiekt JSON pasuj\u0105cy dok\u0142adnie do schematu.\n");
                                    return [4 /*yield*/, callGeminiWithRetry(function () {
                                            return ai.models.generateContent({
                                                model: MODEL_FLASH,
                                                contents: verdictPrompt,
                                                config: {
                                                    temperature: 0.05,
                                                    responseMimeType: "application/json",
                                                    responseSchema: VERDICT_SCHEMA
                                                }
                                            });
                                        })];
                                case 3:
                                    verdictResult = _k.sent();
                                    totalTokensUsed += ((_g = verdictResult.usageMetadata) === null || _g === void 0 ? void 0 : _g.totalTokenCount) || 0;
                                    verdict = {};
                                    try {
                                        verdict = JSON.parse((0, jsonrepair_1.jsonrepair)((_h = verdictResult.text) !== null && _h !== void 0 ? _h : "{}"));
                                    }
                                    catch (parseErr) {
                                        console.error("[REVISOR_JUDGE \u2696\uFE0F] B\u0142\u0105d parsowania wyroku dla \"".concat(conflict.topic, "\":"), parseErr);
                                        verdict = {
                                            decision: "Wymaga ręcznej weryfikacji ze względu na błąd techniczny generatora.",
                                            justification: legalAnalysis.substring(0, 500),
                                            winningParty: "ESCALATE",
                                            confidence: 0,
                                            requiresUserDecision: true
                                        };
                                    }
                                    newStatus = verdict.requiresUserDecision ? "ESCALATED_TO_USER" : "RESOLVED";
                                    // Krok 3c: Zapis werdyktu bezpośrednio do dokumentu konfliktu w Firestore
                                    return [4 /*yield*/, conflictDoc.ref.update({
                                            status: newStatus,
                                            resolution: {
                                                decision: verdict.decision || "Brak jednoznacznej decyzji",
                                                justification: verdict.justification || legalAnalysis.substring(0, 1000),
                                                winningParty: verdict.winningParty || "UNKNOWN",
                                                confidence: verdict.confidence || 0,
                                                additionalFindings: verdict.additionalFindings || null,
                                                resolvedBy: "REVISOR_JUDGE",
                                                resolvedAt: new Date()
                                            },
                                            updatedAt: new Date()
                                        })];
                                case 4:
                                    // Krok 3c: Zapis werdyktu bezpośrednio do dokumentu konfliktu w Firestore
                                    _k.sent();
                                    if (newStatus === "RESOLVED") {
                                        resolvedCount++;
                                        console.log("[REVISOR_JUDGE \u2696\uFE0F] Sprawa ROZSTRZYGNI\u0118TA. Wygrany: ".concat(verdict.winningParty, " (pewno\u015B\u0107: ").concat(verdict.confidence, "%)"));
                                    }
                                    else {
                                        escalatedCount++;
                                        console.log("[REVISOR_JUDGE \u2696\uFE0F] Sprawa ESKALOWANA do Kosztorysanta ze wzgl\u0119du na niejednoznaczno\u015B\u0107.");
                                    }
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, _b = openConflictsSnap.docs;
                    _j.label = 9;
                case 9:
                    if (!(_i < _b.length)) return [3 /*break*/, 12];
                    conflictDoc = _b[_i];
                    return [5 /*yield**/, _loop_1(conflictDoc)];
                case 10:
                    _j.sent();
                    _j.label = 11;
                case 11:
                    _i++;
                    return [3 /*break*/, 9];
                case 12: 
                // 4. Zamykanie zadania dla Mózgu
                return [4 /*yield*/, taskRef.update({
                        status: "DONE",
                        rawResult: {
                            summary: "Sesja orzekania zako\u0144czona. Spraw rozpatrzonych: ".concat(openConflictsSnap.size, ". Rozstrzygni\u0119to: ").concat(resolvedCount, ". Eskalowano: ").concat(escalatedCount, "."),
                            resolvedCount: resolvedCount,
                            escalatedCount: escalatedCount,
                            totalConflicts: openConflictsSnap.size
                        },
                        processedByBrain: false,
                        costTokens: totalTokensUsed,
                        updatedAt: new Date()
                    })];
                case 13:
                    // 4. Zamykanie zadania dla Mózgu
                    _j.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.002;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 14:
                    _j.sent();
                    isSuccess = true;
                    console.log("[REVISOR_JUDGE \u2696\uFE0F] \u2705 Protok\u00F3\u0142 podpisany. Rozstrzygni\u0119to: ".concat(resolvedCount, "."));
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, resolvedCount: resolvedCount, escalatedCount: escalatedCount })];
                case 15:
                    error_2 = _j.sent();
                    console.error("[REVISOR_JUDGE ⚖️] ❌ Krytyczny błąd posiedzenia sądu:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 17];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 16:
                    _j.sent();
                    _j.label = 17;
                case 17: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 18:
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
                case 19: return [2 /*return*/];
            }
        });
    });
}
