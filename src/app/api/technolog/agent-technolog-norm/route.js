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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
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
exports.maxDuration = 120;
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_FLASH = "gemini-2.5-flash";
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, isRateLimit, jitter, waitTime_1;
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
                    jitter = Math.random() * 2000;
                    waitTime_1 = delay + jitter;
                    console.warn("[NORM ADVISOR \uD83D\uDCCB] Limit 429. Czekam ".concat(Math.round(waitTime_1 / 1000), "s... (pr\u00F3b: ").concat(retries, ")"));
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, waitTime_1); })];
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
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, _a, brainSnap, techSnap, estimateSectionsSnap, knownFacts, brainFacts, techState, scopeResearchResults, identifiedMissingScopes, missingDivisions, uniqueMissingDivisions, existingEstimateSections, objectType, normPrompt_1, result, totalTokensUsed, parsed, rawText, normCount, costCount, legalCount, costUSD, error_2, jitter_1, localOrigin;
        var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        return __generator(this, function (_m) {
            switch (_m.label) {
                case 0:
                    isSuccess = false;
                    _m.label = 1;
                case 1:
                    _m.trys.push([1, 9, 12, 15]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _m.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[NORM ADVISOR \uD83D\uDCCB] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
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
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog")).doc("main").get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId, "/estimate")).get()
                        ])];
                case 5:
                    _a = _m.sent(), brainSnap = _a[0], techSnap = _a[1], estimateSectionsSnap = _a[2];
                    knownFacts = taskData.inputFacts || {};
                    brainFacts = brainSnap.exists ? (((_c = (_b = brainSnap.data()) === null || _b === void 0 ? void 0 : _b.cognitiveState) === null || _c === void 0 ? void 0 : _c.knownFacts) || {}) : {};
                    techState = techSnap.exists ? (_d = techSnap.data()) === null || _d === void 0 ? void 0 : _d.technologicalState : {};
                    scopeResearchResults = (techState === null || techState === void 0 ? void 0 : techState.scopeResearchResults) || [];
                    identifiedMissingScopes = (techState === null || techState === void 0 ? void 0 : techState.identifiedMissingScopes) || [];
                    missingDivisions = __spreadArray(__spreadArray([], scopeResearchResults.flatMap(function (r) {
                        return (r.criticalGaps || [])
                            .filter(function (g) { return g.impactScore > 5; })
                            .map(function (g) { return "".concat(g.gapName, " (~").concat(g.estimatedCostShare, ")"); });
                    }), true), identifiedMissingScopes
                        .filter(function (s) { return s.impactScore > 5; })
                        .map(function (s) { return "".concat(s.division, " (~").concat(s.estimatedCostShare, ")"); }), true);
                    uniqueMissingDivisions = __spreadArray([], new Set(missingDivisions), true);
                    existingEstimateSections = estimateSectionsSnap.docs.map(function (d) { return d.data().section || ""; }).filter(Boolean);
                    objectType = knownFacts.objectType || brainFacts.objectType || ((_e = techState === null || techState === void 0 ? void 0 : techState.objectProfile) === null || _e === void 0 ? void 0 : _e.objectType) || "obiekt budowlany";
                    normPrompt_1 = "Jeste\u015B ekspertem budowlanym, prawnym i normowym dla inwestycji w Polsce.\nU\u017Cywasz Google Search by znale\u017A\u0107 aktualne, konkretne dane.\n\n=== OBIEKT ===\nTyp: ".concat(objectType, "\nOpis: ").concat(knownFacts.objectDescription || brainFacts.objectDescription || "brak szczegółów", "\n\n=== ZADANIE OD TECHNOLOGA ===\n").concat(taskData.instruction, "\n\n=== CO JU\u017B JEST W KOSZTORYSIE ===\n").concat(existingEstimateSections.length > 0 ? existingEstimateSections.join(", ") : "(kosztorys pusty)", "\n\n=== BRAKUJ\u0104CE ZAKRESY (zidentyfikowane przez SCOPE_RESEARCHER) ===\n").concat(uniqueMissingDivisions.length > 0 ? uniqueMissingDivisions.join("\n") : "brak — skup się na parametrach normowych dla znanych elementów", "\n\n=== FAKTY Z M\u00D3ZGU PESAM ===\n").concat(JSON.stringify(brainFacts, null, 2), "\n\n=== TWOJE ZADANIE ===\n\nU\u017Cyj Google Search aby znale\u017A\u0107 i zweryfikowa\u0107 aktualne dane (rok 2024-2025):\n\n**1. PARAMETRY NORMOWE** dla element\u00F3w ").concat(objectType, ":\n- Wsp\u00F3\u0142czynniki przenikania ciep\u0142a U wg WT2021 (Rozporz\u0105dzenie Ministra Infrastruktury z 12.04.2002 ze zmianami)\n- Wymagania ognioodporno\u015Bci REI/EI wg Rozporz\u0105dzenia MSWiA ws. ochrony przeciwpo\u017Carowej\n- Parametry akustyczne wg PN-B-02151-3:2015\n- Klasy betonu, stali, kategorie geotechniczne wg Eurokod\u00F3w (PN-EN 1992, PN-EN 1997)\nSzukaj fraz: \"WT2021 wsp\u00F3\u0142czynnik U ").concat(objectType, "\", \"wymagania po\u017Carowe ").concat(objectType, " REI\"\n\n**2. WSKA\u0179NIKI KOSZTOWE** dla brakuj\u0105cych dzia\u0142\u00F3w:\n").concat(uniqueMissingDivisions.length > 0 ? uniqueMissingDivisions.slice(0, 5).map(function (d) { return "- ".concat(d); }).join("\n") : "- Główne roboty budowlane dla " + objectType, "\nSzukaj na: SEKOCENBUD (sekocenbud.pl), BCO (bcobcb.pl), przetargi.gov.pl\nSzukaj fraz: \"SEKOCENBUD wska\u017Anik ").concat(objectType, " 2024\", \"koszt instalacji [dzia\u0142] ").concat(objectType, " z\u0142/m2\"\n\n**3. WYMAGANIA PRAWNE** specyficzne dla ").concat(objectType, ":\n- Ustawa Prawo Budowlane (Dz.U.2020.1333 ze zm.)\n- Rozporz\u0105dzenie ws. warunk\u00F3w technicznych (WT2021)\n- Rozporz\u0105dzenia bran\u017Cowe (np. Ministra Edukacji dla plac\u00F3wek o\u015Bwiatowych, Sanepid dla obiekt\u00F3w \u017Cywienia)\n- Decyzje o warunkach zabudowy \u2014 typowe wymagania\nSzukaj fraz: \"wymagania techniczne ").concat(objectType, " przepisy\", \"rozporz\u0105dzenie ").concat(objectType, " warunki\"\n\nZwr\u00F3\u0107 WY\u0141\u0104CZNIE poprawny JSON (bez markdown, bez komentarzy, bez ```json):\n{\n  \"normParameters\": [\n    {\n      \"parameterName\": \"Nazwa parametru (np. Wsp\u00F3\u0142czynnik U \u015Bciany zewn\u0119trznej)\",\n      \"element\": \"Element budynku (np. \u015Bciana zewn\u0119trzna, stropodach, okna)\",\n      \"derivedValue\": \"Konkretna warto\u015B\u0107 (np. U \u2264 0.20 W/m\u00B2K od 2021)\",\n      \"normReference\": \"Dok\u0142adny akt prawny + paragraf (np. Rozp. ws. WT, Dz.U.2002.75.690 \u00A7321 ust.1 Tabela 1)\",\n      \"searchSource\": \"URL lub tytu\u0142 \u017Ar\u00F3d\u0142a\",\n      \"confidence\": 0,\n      \"notes\": \"Ewentualne uwagi, wyj\u0105tki, warunki stosowania\"\n    }\n  ],\n  \"costIndicators\": [\n    {\n      \"scope\": \"Pe\u0142na nazwa zakresu rob\u00F3t (np. Instalacja wentylacji mechanicznej z rekuperacj\u0105)\",\n      \"unit\": \"Jednostka (m2 PU / m2 pow. / mb / kpl / szt)\",\n      \"estimatedUnitCostMin\": 0,\n      \"estimatedUnitCostMax\": 0,\n      \"currency\": \"PLN\",\n      \"source\": \"SEKOCENBUD Q4 2024 / BCO 2024 / Kalkulacja w\u0142asna\",\n      \"year\": \"2024\",\n      \"applicableTo\": \"Opis gdy wska\u017Anik ma zastosowanie (np. dla budynk\u00F3w > 500m2 PU)\",\n      \"confidence\": 0\n    }\n  ],\n  \"legalRequirements\": [\n    {\n      \"requirement\": \"Tre\u015B\u0107 wymagania (np. Kuchnia w przedszkolu musi posiada\u0107 w\u0119ze\u0142 sanitarny dla personelu)\",\n      \"legalBasis\": \"Pe\u0142na nazwa aktu prawnego + artyku\u0142/paragraf\",\n      \"applicableTo\": \"Konkretny element/pomieszczenie/instalacja\",\n      \"consequence\": \"Skutek pomini\u0119cia (np. brak odbioru sanitarnego, nakaz rozbi\u00F3rki)\",\n      \"estimatedCostImpact\": \"Szacunkowy koszt dostosowania je\u015Bli brakuje\"\n    }\n  ],\n  \"summary\": \"Podsumowanie: ile parametr\u00F3w znaleziono, jakie kluczowe wymagania, na co PESAM powinien zwr\u00F3ci\u0107 uwag\u0119\"\n}");
                    console.log("[NORM ADVISOR \uD83D\uDCCB] Wywo\u0142uj\u0119 model z googleSearch dla: ".concat(objectType));
                    return [4 /*yield*/, callGeminiWithRetry(function () {
                            return ai.models.generateContent({
                                model: MODEL_FLASH,
                                contents: normPrompt_1,
                                config: {
                                    tools: [{ googleSearch: {} }],
                                    temperature: 0.1,
                                    responseMimeType: "application/json"
                                }
                            });
                        })];
                case 6:
                    result = _m.sent();
                    totalTokensUsed = ((_f = result.usageMetadata) === null || _f === void 0 ? void 0 : _f.totalTokenCount) || 0;
                    console.log("[NORM ADVISOR \uD83D\uDCCB] U\u017Cyto ".concat(totalTokensUsed, " token\u00F3w."));
                    parsed = { normParameters: [], costIndicators: [], legalRequirements: [], summary: "" };
                    try {
                        rawText = (_g = result.text) !== null && _g !== void 0 ? _g : "{}";
                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)(rawText));
                    }
                    catch (e) {
                        console.warn("[NORM ADVISOR 📋] Błąd parsowania JSON — surowy tekst jako fallback.");
                        parsed.summary = "B\u0142\u0105d parsowania. Surowy tekst: ".concat(((_h = result.text) === null || _h === void 0 ? void 0 : _h.substring(0, 300)) || "brak");
                    }
                    normCount = ((_j = parsed.normParameters) === null || _j === void 0 ? void 0 : _j.length) || 0;
                    costCount = ((_k = parsed.costIndicators) === null || _k === void 0 ? void 0 : _k.length) || 0;
                    legalCount = ((_l = parsed.legalRequirements) === null || _l === void 0 ? void 0 : _l.length) || 0;
                    console.log("[NORM ADVISOR \uD83D\uDCCB] Wyniki: ".concat(normCount, " parametr\u00F3w normowych, ").concat(costCount, " wska\u017Anik\u00F3w kosztowych, ").concat(legalCount, " wymaga\u0144 prawnych"));
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: {
                                normParameters: parsed.normParameters || [],
                                costIndicators: parsed.costIndicators || [],
                                legalRequirements: parsed.legalRequirements || [],
                                missingDivisionsResearched: uniqueMissingDivisions,
                                summary: parsed.summary || "Znaleziono: ".concat(normCount, " parametr\u00F3w normowych, ").concat(costCount, " wska\u017Anik\u00F3w kosztowych, ").concat(legalCount, " wymaga\u0144 prawnych dla ").concat(objectType, ".")
                            },
                            processedByTechnolog: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 7:
                    _m.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 8:
                    _m.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            normParametersCount: normCount,
                            costIndicatorsCount: costCount,
                            legalRequirementsCount: legalCount
                        })];
                case 9:
                    error_2 = _m.sent();
                    console.error("[NORM ADVISOR 📋] Błąd:", error_2);
                    if (!(tenderId && taskId)) return [3 /*break*/, 11];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_2.message },
                            processedByTechnolog: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 10:
                    _m.sent();
                    _m.label = 11;
                case 11: return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 12:
                    if (!(tenderId && taskId)) return [3 /*break*/, 14];
                    jitter_1 = 1000 + Math.random() * 3000;
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, jitter_1); })];
                case 13:
                    _m.sent();
                    localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                    fetch("".concat(localOrigin, "/api/technolog/glowny-technolog"), {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            tenderId: tenderId,
                            trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId)
                        })
                    }).catch(function (err) { return console.error("[NORM ADVISOR 📋] Błąd powiadamiania Technologa:", err.message); });
                    _m.label = 14;
                case 14: return [7 /*endfinally*/];
                case 15: return [2 /*return*/];
            }
        });
    });
}
