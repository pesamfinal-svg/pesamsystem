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
var crypto_1 = require("crypto");
var jsonrepair_1 = require("jsonrepair"); // <--- TEGO BRAKOWAŁO!
var dns_1 = require("dns");
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300;
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_FLASH = "gemini-2.5-flash";
var TECHNOLOG_AGENTS = [
    {
        name: "MATERIAL_DETECTIVE",
        endpoint: "/api/technolog/agent-technolog-materialowy",
        description: "Skanuje dokumenty w poszukiwaniu parametrów technicznych materiałów budowlanych (klasy betonu, klasy stali, grubości warstw, U-wartości). Używaj gdy masz rysunki lub opisy techniczne."
    },
    {
        name: "QUANTITY_ESTIMATOR",
        endpoint: "/api/technolog/agent-technolog-przedmiarowy",
        description: "Audytor zakresu — porównuje obecny kosztorys z wymaganiami technologicznymi i wskazuje BRAKUJĄCE procesy (np. wywiezienie ziemi, izolacje, rusztowania). Używaj po SCOPE_RESEARCHER gdy masz wstępny kosztorys."
    },
    {
        name: "NORM_ADVISOR",
        endpoint: "/api/technolog/agent-technolog-norm",
        description: "Dobiera parametry techniczne z norm WT2021/Eurokodów/PPOŻ i wskaźniki kosztowe z SEKOCENBUD/BCO używając wyszukiwarki Google. Używaj gdy znasz brakujące zakresy i chcesz je wycenić wskaźnikowo."
    },
    {
        name: "SCOPE_RESEARCHER",
        endpoint: "/api/technolog/agent-scope-researcher",
        description: "PIERWSZE NARZĘDZIE — wyszukuje w internecie (BIP-y gmin, portale przetargowe, eb2b, bazakosztorysow.pl) typowe kosztorysy/przedmiary dla danego typu inwestycji. Identyfikuje luki w dokumentacji przez porównanie z typowym zakresem. URUCHOM JAKO PIERWSZY gdy wiesz jaki typ obiektu."
    }
];
var TECHNOLOG_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        reasoning: {
            type: genai_1.Type.STRING,
            description: "Tok rozumowania technologicznego. Co wiem o technologii tego obiektu? Co mi brakuje? Czy uruchomiłem SCOPE_RESEARCHER? Jak porównuję zakres typowy vs Spis Działów z dokumentów?"
        },
        selfCritique: {
            type: genai_1.Type.STRING,
            description: "Samokrytyka: Które z moich założeń mogą być błędne? Czy upewniłem się, że 'brakujący' dział naprawdę nie widnieje w 'constructionDivisions' wgranych plików?"
        },
        nextBestAction: {
            type: genai_1.Type.STRING,
            description: "Jaka pojedyncza akcja najbardziej zwiększy kompletność kosztorysu?"
        },
        phase: {
            type: genai_1.Type.STRING,
            description: "ANALYZING (zbieram dane), WORKING (agenci pracują), SYNTHESIZING (pakuję findings dla PESAM), DONE (przekazałem wszystko)"
        },
        currentGoal: {
            type: genai_1.Type.STRING,
            description: "Aktualny cel technologiczny — konkretny, mierzalny"
        },
        technologicalState: {
            type: genai_1.Type.OBJECT,
            properties: {
                objectProfile: {
                    type: genai_1.Type.OBJECT,
                    description: "Profil technologiczny obiektu wyciągnięty z dokumentów",
                    properties: {
                        objectType: { type: genai_1.Type.STRING, description: "Typ obiektu np. 'przedszkole', 'szkoła podstawowa', 'hala magazynowa'" },
                        constructionSystem: { type: genai_1.Type.STRING, description: "System konstrukcyjny: murowany/szkieletowy/żelbetowy/stalowy" },
                        foundationType: { type: genai_1.Type.STRING, description: "Typ fundamentów: ławy/pale/płyta/stopy" },
                        roofType: { type: genai_1.Type.STRING, description: "Typ dachu: płaski/dwuspadowy/wielospadowy/zielony" },
                        insulationType: { type: genai_1.Type.STRING, description: "System ocieplenia: ETICS/wdmuchiwana/wełna między krokwiami" },
                        finishStandard: { type: genai_1.Type.STRING, description: "Standard wykończenia: podstawowy/podwyższony/luksusowy" },
                        estimatedFloorArea: { type: genai_1.Type.NUMBER, description: "Szacowana powierzchnia użytkowa w m2 jeśli wyciągnięta z dokumentów" },
                        numberOfFloors: { type: genai_1.Type.NUMBER, description: "Liczba kondygnacji" }
                    }
                },
                confirmedMaterials: {
                    type: genai_1.Type.ARRAY,
                    description: "Materiały potwierdzone dokumentami z wysoką pewnością (>70%)",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            material: { type: genai_1.Type.STRING },
                            specification: { type: genai_1.Type.STRING },
                            sourceDoc: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER }
                        },
                        required: ["material", "specification", "sourceDoc", "confidence"]
                    }
                },
                derivedParameters: {
                    type: genai_1.Type.ARRAY,
                    description: "Parametry normowe wywnioskowane z norm (WT2021, Eurokody) lub szukania",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            parameter: { type: genai_1.Type.STRING },
                            value: { type: genai_1.Type.STRING },
                            normBasis: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER }
                        },
                        required: ["parameter", "value", "normBasis", "confidence"]
                    }
                },
                quantityIndicators: {
                    type: genai_1.Type.ARRAY,
                    description: "Wskaźnikowe ilości elementów obliczone lub znalezione przez agentów",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            element: { type: genai_1.Type.STRING },
                            estimatedQuantity: { type: genai_1.Type.NUMBER },
                            unit: { type: genai_1.Type.STRING },
                            calculationBasis: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER }
                        },
                        required: ["element", "estimatedQuantity", "unit", "calculationBasis", "confidence"]
                    }
                },
                technologicalConflicts: {
                    type: genai_1.Type.ARRAY,
                    description: "Sprzeczności między dokumentami lub normami",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            topic: { type: genai_1.Type.STRING },
                            conflictingData: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
                            recommendation: { type: genai_1.Type.STRING }
                        },
                        required: ["topic", "conflictingData", "recommendation"]
                    }
                },
                technologicalGaps: {
                    type: genai_1.Type.ARRAY,
                    description: "Luki technologiczne — brakujące info blokujące wycenę",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            element: { type: genai_1.Type.STRING },
                            impactScore: { type: genai_1.Type.NUMBER, description: "0-10, gdzie 10 = bez tego nie da się wycenić" },
                            suggestedAgent: { type: genai_1.Type.STRING }
                        },
                        required: ["element", "impactScore", "suggestedAgent"]
                    }
                },
                scopeResearchDone: {
                    type: genai_1.Type.BOOLEAN,
                    description: "TRUE gdy SCOPE_RESEARCHER zakończył i wyniki są w scopeResearchResults"
                },
                identifiedMissingScopes: {
                    type: genai_1.Type.ARRAY,
                    description: "Lista działów kosztorysowych których BRAKUJE w dokumentacji projektu (zidentyfikowanych przez SCOPE_RESEARCHER lub własną analizę)",
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            division: { type: genai_1.Type.STRING, description: "Nazwa działu np. 'Instalacje elektryczne wewnętrzne'" },
                            impactScore: { type: genai_1.Type.NUMBER, description: "0-10 — wpływ na wartość kosztorysu" },
                            estimatedCostShare: { type: genai_1.Type.STRING, description: "Szacunkowy % wartości całej inwestycji" },
                            sentToPESAM: { type: genai_1.Type.BOOLEAN, description: "TRUE gdy finding z tym zakresem jest już w findingsForPESAM" }
                        },
                        required: ["division", "impactScore", "estimatedCostShare", "sentToPESAM"]
                    }
                }
            },
            required: [
                "objectProfile", "confirmedMaterials", "derivedParameters",
                "quantityIndicators", "technologicalConflicts", "technologicalGaps",
                "scopeResearchDone", "identifiedMissingScopes"
            ]
        },
        newTasks: {
            type: genai_1.Type.ARRAY,
            description: "Zadania do zlecenia agentom Technologa. Każde zadanie musi mieć konkretną instrukcję — nie ogólnikową.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    agentType: { type: genai_1.Type.STRING, description: "Jeden z: MATERIAL_DETECTIVE, QUANTITY_ESTIMATOR, NORM_ADVISOR, SCOPE_RESEARCHER" },
                    instruction: { type: genai_1.Type.STRING, description: "Precyzyjna instrukcja dla agenta — co konkretnie ma zrobić, czego szukać" },
                    inputDocIds: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING }, description: "IDs dokumentów potrzebnych agentowi. [] jeśli agent korzysta tylko z bazy danych lub wyszukiwarki." },
                    inputFacts: {
                        type: genai_1.Type.OBJECT,
                        description: "Fakty kontekstowe dla agenta (np. objectType, objectDescription, confirmedScopes)"
                    }
                },
                required: ["agentType", "instruction", "inputDocIds"]
            }
        },
        findingsForPESAM: {
            type: genai_1.Type.ARRAY,
            description: "Fakty technologiczne i luki zakresu gotowe do przekazania Mózgowi PESAM. PESAM użyje ich do uzupełnienia kosztorysu. NIE duplikuj — sprawdź existingFindings przed dodaniem.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    findingId: { type: genai_1.Type.STRING, description: "Unikalny ID — użyj np. 'missing_elektryka', 'material_beton_c25'" },
                    category: {
                        type: genai_1.Type.STRING,
                        description: "MISSING_SCOPE (brakujący dział), MATERIAL_SPEC (specyfikacja materiału), QUANTITY_ESTIMATE (ilości wskaźnikowe), NORM_REQUIREMENT (wymóg normatywny), COST_INDICATOR (wskaźnik kosztowy)"
                    },
                    facts: {
                        type: genai_1.Type.OBJECT,
                        description: "Konkretne fakty do przekazania. Dla MISSING_SCOPE: {divisionName, typicalItems[], estimatedCostShare, whyMissing}. Dla MATERIAL_SPEC: {element, material, specification, normBasis}. Dla QUANTITY_ESTIMATE: {element, quantity, unit, calculationMethod}. Dla COST_INDICATOR: {scope, unitCost, unit, source}."
                    },
                    confidence: { type: genai_1.Type.NUMBER, description: "0-100 — pewność tego faktu" },
                    normBasis: { type: genai_1.Type.STRING, description: "Podstawa normowa lub źródło jeśli dotyczy" }
                },
                required: ["findingId", "category", "facts", "confidence"]
            }
        },
        chatReply: {
            type: genai_1.Type.ARRAY,
            description: "Komunikaty dla użytkownika — używaj tylko gdy potrzebujesz czegoś od niego lub masz ważne ostrzeżenie.",
            items: { type: genai_1.Type.STRING }
        }
    },
    required: [
        "reasoning", "selfCritique", "nextBestAction", "phase",
        "currentGoal", "technologicalState", "newTasks", "findingsForPESAM", "chatReply"
    ]
};
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, causeText, fullText, isRateLimit, isSocketError, jitter, waitTime_1;
        var _a, _b, _c;
        if (retries === void 0) { retries = 5; }
        if (delay === void 0) { delay = 5000; }
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, fn()];
                case 1: return [2 /*return*/, _d.sent()];
                case 2:
                    error_1 = _d.sent();
                    errorText = ((_a = error_1 === null || error_1 === void 0 ? void 0 : error_1.toString) === null || _a === void 0 ? void 0 : _a.call(error_1)) || "";
                    causeText = ((_c = (_b = error_1 === null || error_1 === void 0 ? void 0 : error_1.cause) === null || _b === void 0 ? void 0 : _b.toString) === null || _c === void 0 ? void 0 : _c.call(_b)) || "";
                    fullText = "".concat(errorText, " ").concat(causeText);
                    isRateLimit = fullText.includes("429") || fullText.includes("RESOURCE_EXHAUSTED");
                    isSocketError = fullText.includes("UND_ERR_SOCKET") || fullText.includes("fetch failed") || fullText.includes("ECONNRESET") || fullText.includes("ETIMEDOUT") || fullText.includes("SocketError");
                    if (!((isRateLimit || isSocketError) && retries > 0)) return [3 /*break*/, 4];
                    jitter = Math.random() * 3000;
                    waitTime_1 = delay + jitter;
                    console.warn("[TECHNOLOG \uD83C\uDFD7\uFE0F] B\u0142\u0105d sieci/limitu. Czekam ".concat(Math.round(waitTime_1 / 1000), "s... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, waitTime_1); })];
                case 3:
                    _d.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
function buildScopeResearchContext(scopeResearchResults) {
    if (!scopeResearchResults || scopeResearchResults.length === 0) {
        return "(SCOPE_RESEARCHER jeszcze nie był uruchomiony — uruchom go jako PIERWSZE zadanie gdy znasz typ obiektu)";
    }
    return scopeResearchResults.map(function (r, i) { return "\n--- Badanie zakresu #".concat(i + 1, " ---\nPodsumowanie szukania: ").concat(r.searchSummary || "brak", "\n\u0179r\u00F3d\u0142a znalezione: ").concat((r.sourcesFound || []).join(", ") || "brak", "\nTypowe dzia\u0142y dla tego obiektu:\n").concat((r.typicalScopeForObjectType || []).map(function (d) {
        return "  \u2022 ".concat(d.division, " [").concat(d.isMandatory ? "OBOWIĄZKOWY" : "opcjonalny", "]").concat(d.isLikelyMissingInProject ? " ⚠️ BRAKUJE W PROJEKCIE — " + (d.missingReason || "") : "");
    }).join("\n"), "\nKrytyczne luki (impactScore > 5):\n").concat((r.criticalGaps || [])
        .filter(function (g) { return g.impactScore > 5; })
        .map(function (g) { return "  \uD83D\uDD34 ".concat(g.gapName, " [impact: ").concat(g.impactScore, "/10, ~").concat(g.estimatedCostShare, " warto\u015Bci inwestycji] \u2014 ").concat(g.recommendation); })
        .join("\n") || "  (brak krytycznych luk)", "\nPewno\u015B\u0107 analizy: ").concat(r.confidence || 0, "%"); }).join("\n\n");
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var _a, tenderId_1, trigger, techRef, tasksRef_1, tenderRef, tenderDoc, activeTasksSnap, now_1, TIMEOUT_MS_1, lockBatch_1, trulyActiveCount_1, _b, docsSnap, techSnap, unprocessedTasksSnap, allTasksSnap, pesamBrainSnap, existingFindingsSnap, estimateSectionsSnap, documents, currentTechData, currentTechState, pesamKnownFacts, pesamWorldModel, newlyFinishedResults, taskHistory, existingFindings_1, currentEstimateSummary, newScopeResults, allScopeResearchResults, scopeResearcherDoneSuccessfully, systemPrompt_1, result, parsed, batch_1, findingsSentCount_1, newTasksCreated_1, totalTokens, costUSD, localOrigin_1, triggerAgentsWithPacing, error_2;
        var _this = this;
        var _c, _d, _e, _f, _g, _h, _j, _k, _l;
        return __generator(this, function (_m) {
            switch (_m.label) {
                case 0:
                    _m.trys.push([0, 13, , 14]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    _a = _m.sent(), tenderId_1 = _a.tenderId, trigger = _a.trigger;
                    if (!tenderId_1)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak tenderId" }, { status: 400 })];
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Cognitive Wake-up. tenderId: ".concat(tenderId_1, " | Trigger: ").concat(trigger));
                    techRef = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technolog")).doc("main");
                    tasksRef_1 = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technolog_tasks"));
                    tenderRef = admin_1.adminDb.collection("tenders").doc(tenderId_1);
                    return [4 /*yield*/, tenderRef.get()];
                case 2:
                    tenderDoc = _m.sent();
                    if (tenderDoc.exists && ((_c = tenderDoc.data()) === null || _c === void 0 ? void 0 : _c.status) === "HALTED") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Przetarg zatrzymany (HALTED)." })];
                    }
                    return [4 /*yield*/, tasksRef_1.where("status", "in", ["PENDING", "IN_PROGRESS"]).get()];
                case 3:
                    activeTasksSnap = _m.sent();
                    now_1 = Date.now();
                    TIMEOUT_MS_1 = 10 * 60 * 1000;
                    lockBatch_1 = admin_1.adminDb.batch();
                    trulyActiveCount_1 = 0;
                    activeTasksSnap.docs.forEach(function (doc) {
                        var _a, _b, _c, _d;
                        var data = doc.data();
                        var lastActive = ((_b = (_a = data.updatedAt) === null || _a === void 0 ? void 0 : _a.toMillis) === null || _b === void 0 ? void 0 : _b.call(_a)) || ((_d = (_c = data.createdAt) === null || _c === void 0 ? void 0 : _c.toMillis) === null || _d === void 0 ? void 0 : _d.call(_c)) || now_1;
                        if (now_1 - lastActive >= TIMEOUT_MS_1) {
                            console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Timeout zadania: ".concat(doc.id));
                            lockBatch_1.set(doc.ref, {
                                status: "ERROR",
                                rawResult: { error: "TIMEOUT_EXCEEDED" },
                                processedByTechnolog: false,
                                updatedAt: new Date()
                            }, { merge: true });
                        }
                        else {
                            trulyActiveCount_1++;
                        }
                    });
                    if (!(trulyActiveCount_1 > 0)) return [3 /*break*/, 5];
                    return [4 /*yield*/, lockBatch_1.commit()];
                case 4:
                    _m.sent();
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Agenci pracuj\u0105 (".concat(trulyActiveCount_1, " aktywnych). Czekam..."));
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Agenci Technologa pracują..." })];
                case 5: return [4 /*yield*/, lockBatch_1.commit()];
                case 6:
                    _m.sent();
                    return [4 /*yield*/, Promise.all([
                            admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/documents")).get(),
                            techRef.get(),
                            tasksRef_1.where("status", "in", ["DONE", "ERROR"]).where("processedByTechnolog", "==", false).get(),
                            tasksRef_1.get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/brain")).doc("main").get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technologistFindings")).get(),
                            admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/estimate")).get()
                        ])];
                case 7:
                    _b = _m.sent(), docsSnap = _b[0], techSnap = _b[1], unprocessedTasksSnap = _b[2], allTasksSnap = _b[3], pesamBrainSnap = _b[4], existingFindingsSnap = _b[5], estimateSectionsSnap = _b[6];
                    documents = docsSnap.docs.map(function (d) { return ({
                        id: d.id,
                        fileName: d.data().fileName,
                        tags: d.data().tags || [],
                        summary: d.data().summary || "(brak)",
                        detailedElement: d.data().detailedElement || "NIE_DOTYCZY",
                        containsDrawings: d.data().containsDrawings || false,
                        containsTablesWithDimensions: d.data().containsTablesWithDimensions || false,
                        pageCount: d.data().pageCount || null,
                        constructionDivisions: d.data().constructionDivisions || [] // 🟢 Pobrane wprost z bazy
                    }); });
                    currentTechData = techSnap.exists ? techSnap.data() : {};
                    currentTechState = (currentTechData === null || currentTechData === void 0 ? void 0 : currentTechData.technologicalState) || {
                        objectProfile: {},
                        confirmedMaterials: [],
                        derivedParameters: [],
                        quantityIndicators: [],
                        technologicalConflicts: [],
                        technologicalGaps: [],
                        scopeResearchDone: false,
                        identifiedMissingScopes: [],
                        scopeResearchResults: []
                    };
                    pesamKnownFacts = pesamBrainSnap.exists
                        ? (((_e = (_d = pesamBrainSnap.data()) === null || _d === void 0 ? void 0 : _d.cognitiveState) === null || _e === void 0 ? void 0 : _e.knownFacts) || {})
                        : {};
                    pesamWorldModel = pesamBrainSnap.exists
                        ? (((_g = (_f = pesamBrainSnap.data()) === null || _f === void 0 ? void 0 : _f.cognitiveState) === null || _g === void 0 ? void 0 : _g.worldModel) || [])
                        : [];
                    newlyFinishedResults = unprocessedTasksSnap.docs.map(function (d) { return ({
                        taskId: d.id,
                        agentType: d.data().agentType,
                        status: d.data().status,
                        instruction: d.data().instruction,
                        rawResult: d.data().rawResult
                    }); });
                    taskHistory = allTasksSnap.docs.map(function (d) {
                        var _a, _b;
                        return ({
                            agentType: d.data().agentType,
                            status: d.data().status,
                            resultSummary: d.data().status === "DONE"
                                ? (((_a = d.data().rawResult) === null || _a === void 0 ? void 0 : _a.summary) || "Wykonano")
                                : (((_b = d.data().rawResult) === null || _b === void 0 ? void 0 : _b.error) || "BŁĄD")
                        });
                    });
                    existingFindings_1 = existingFindingsSnap.docs.map(function (d) { return ({
                        findingId: d.id,
                        category: d.data().category,
                        confidence: d.data().confidence,
                        facts: d.data().facts
                    }); });
                    currentEstimateSummary = estimateSectionsSnap.docs.map(function (d) {
                        var _a;
                        return ({
                            sekcja: d.data().section,
                            liczba_pozycji: ((_a = d.data().items) === null || _a === void 0 ? void 0 : _a.length) || 0
                        });
                    });
                    newScopeResults = newlyFinishedResults
                        .filter(function (t) { return t.agentType === "SCOPE_RESEARCHER" && t.status === "DONE"; })
                        .map(function (t) { return t.rawResult; });
                    allScopeResearchResults = __spreadArray(__spreadArray([], (currentTechState.scopeResearchResults || []), true), newScopeResults, true);
                    scopeResearcherDoneSuccessfully = taskHistory.some(function (t) { return t.agentType === "SCOPE_RESEARCHER" && t.status === "DONE"; });
                    systemPrompt_1 = "Jeste\u015B Technologiem Budowlanym \u2014 autonomicznym ekspertem technicznym w systemie PESAM 3.0.\n\n=== TWOJA ROLA I MISJA ===\nTwoja JEDYNA odpowiedzialno\u015B\u0107: KOMPLETNO\u015A\u0106 kosztorysu.\nNIE tylko analizujesz to, co jest w dokumentach.\nAKTYWNIE identyfikujesz CO BRAKUJE w stosunku do typowego, pe\u0142nego zakresu dla tego typu inwestycji.\n\nM\u00F3zg PESAM (Kosztorysant) czeka na Twoje findings, by uzupe\u0142ni\u0107 luki w kosztorysie.\nBez Ciebie kosztorys b\u0119dzie niepe\u0142ny i warto\u015Bciowo zani\u017Cony.\n\n=== DOST\u0118PNE NARZ\u0118DZIA (agenci Technologa) ===\n".concat(JSON.stringify(TECHNOLOG_AGENTS.map(function (a) { return ({ name: a.name, opis: a.description }); }), null, 2), "\n\n=== DOKUMENTY PROJEKTU (ZAWIERAJ\u0104 SPIS DZIA\u0141\u00D3W Z PDF) ===\n").concat(JSON.stringify(documents.map(function (d) { return ({ fileName: d.fileName, constructionDivisions: d.constructionDivisions }); }), null, 2), "\n\n=== CO JU\u017B WIE KOSZTORYSANT (M\u00F3zg PESAM \u2014 knownFacts) ===\n").concat(JSON.stringify(pesamKnownFacts, null, 2), "\n\n=== MODEL \u015AWIATA PESAM (worldModel) ===\n").concat(JSON.stringify(pesamWorldModel, null, 2), "\n\n=== AKTUALNY STAN KOSZTORYSU (co ju\u017C wyci\u0105gn\u0105\u0142 M\u00F3zg) ===\n").concat(currentEstimateSummary.length > 0
                        ? JSON.stringify(currentEstimateSummary, null, 2)
                        : "⚠️ Kosztorys jeszcze pusty — to wczesna faza.", "\n\n=== TW\u00D3J AKTUALNY STAN TECHNOLOGICZNY ===\n").concat(JSON.stringify(currentTechState, null, 2), "\n\n=== WYNIKI BADANIA ZAKRESU (SCOPE_RESEARCHER) ===\n").concat(buildScopeResearchContext(allScopeResearchResults), "\n\n=== NOWE WYNIKI AGENT\u00D3W (do przetworzenia) ===\n").concat(newlyFinishedResults.length > 0
                        ? JSON.stringify(newlyFinishedResults, null, 2)
                        : "(brak nowych wyników)", "\n\n=== HISTORIA WSZYSTKICH ZADA\u0143 ===\n").concat(JSON.stringify(taskHistory, null, 2), "\n\n=== FAKTY JU\u017B PRZEKAZANE DO PESAM (nie duplikuj!) ===\n").concat(existingFindings_1.length > 0
                        ? JSON.stringify(existingFindings_1, null, 2)
                        : "(brak — nic jeszcze nie przekazano)", "\n\n=== TWOJA STRATEGIA (FOLLOW THIS STRICTLY) ===\n\n**KROK 1 \u2014 SCOPE RESEARCH (PRIORYTET ABSOLUTNY)**\n- Czy SCOPE_RESEARCHER by\u0142 ju\u017C uruchomiony i zwr\u00F3ci\u0142 wyniki? ").concat(scopeResearcherDoneSuccessfully ? "✅ TAK" : "❌ NIE", "\n- Je\u015Bli NIE \u2192 Stw\u00F3rz NATYCHMIAST zadanie dla SCOPE_RESEARCHER.\n  * W inputFacts podaj: objectType (np. \"przedszkole publiczne 4-oddzia\u0142owe\"), objectDescription (z SWZ/dokument\u00F3w), confirmedScopes (sekcje kt\u00F3re widzisz w kosztorysie lub dokumentach)\n  * Instruction powinna brzmie\u0107: \"Wyszukaj w internecie przyk\u0142adowe kosztorysy inwestorskie dla [typ obiektu]. Por\u00F3wnaj typowy zakres z tym co mamy: [lista tego co jest]. Podaj brakuj\u0105ce dzia\u0142y z impactScore.\"\n- NIE tw\u00F3rz innych zada\u0144 w tej samej iteracji gdy SCOPE_RESEARCHER jeszcze nie zwr\u00F3ci\u0142 wynik\u00F3w.\n\n**KROK 2 \u2014 ANALIZA LUK (ELIMINACJA FA\u0141SZYWYCH ALARM\u00D3W)**\n- Przejrzyj criticalGaps od SCOPE_RESEARCHER.\n- \uD83D\uDED1 ZASADA KRYTYCZNA: Zanim uznasz jakikolwiek dzia\u0142 (np. instalacje sanitarne, wentylacj\u0119) za brakuj\u0105cy, sprawd\u017A absolutnie sekcj\u0119 \"DOKUMENTY PROJEKTU\". Je\u015Bli nazwa tego lub podobnego dzia\u0142u znajduje si\u0119 w \"constructionDivisions\" kt\u00F3regokolwiek dokumentu (np. w spisie przedmiaru), OZNACZA TO, \u017BE ZAKRES TEN ISTNIEJE w dokumentacji projektowej i Kosztorysant go wkr\u00F3tce wczyta. W takim wypadku ABSOLUTNIE NIE ZG\u0141ASZAJ GO jako MISSING_SCOPE.\n- Zg\u0142o\u015B jako MISSING_SCOPE WY\u0141\u0104CZNIE te dzia\u0142y, kt\u00F3rych nie ma ani w obecnym Kosztorysie, ani w spisach \"constructionDivisions\" w plikach PDF. Dla ka\u017Cdej potwierdzonej luki z impactScore > 6 stw\u00F3rz finding (category: \"MISSING_SCOPE\").\n- Sprawd\u017A existingFindings \u2014 nie duplikuj tych kt\u00F3re ju\u017C wys\u0142a\u0142e\u015B.\n\n**KROK 3 \u2014 SPECYFIKACJE MATERIA\u0141\u00D3W (r\u00F3wnolegle po kroku 2)**\n- Je\u015Bli masz dokumenty z rysunkami lub opisem technicznym \u2192 MATERIAL_DETECTIVE.\n- Je\u015Bli brakuje parametr\u00F3w normowych (U-warto\u015Bci, klasy ognioodporno\u015Bci, klasy betonu) \u2192 NORM_ADVISOR z googleSearch.\n\n**KROK 4 \u2014 ILO\u015ACI WSKA\u0179NIKOWE (po kroku 3)**\n- Gdy masz materia\u0142y ale brak przedmiaru \u2192 QUANTITY_ESTIMATOR.\n- Agent por\u00F3wna obecny kosztorys z wymaganiami i wska\u017Ce brakuj\u0105ce procesy (izolacje, rusztowania, wywiezienie ziemi).\n\n**KROK 5 \u2014 SYNTEZA I PAKOWANIE DLA PESAM**\n- Gdy masz pe\u0142ny obraz: materia\u0142y + parametry + luki zakresu \u2192 zapakuj jako findingsForPESAM.\n- Ustaw scopeResearchDone=true gdy SCOPE_RESEARCHER sko\u0144czy\u0142.\n- Zaktualizuj identifiedMissingScopes z sentToPESAM=true dla przekazanych dzia\u0142\u00F3w.\n- Ustaw phase=\"DONE\" gdy wszystkie luki s\u0105 przekazane.\n\n=== ZASADA ANTY-DUPLIKACJI ===\nPrzed dodaniem nowego finding sprawd\u017A czy findingId ju\u017C istnieje w \"FAKTY JU\u017B PRZEKAZANE DO PESAM\".\nJe\u015Bli tak \u2014 nie dodawaj go ponownie. Zamiast tego zaktualizuj istniej\u0105cy je\u015Bli masz nowe dane.\n\n=== FORMATY FINDINGS DLA PESAM ===\n\nDla MISSING_SCOPE:\n{\n  findingId: \"missing_[nazwa_dzialu_snake_case]\",\n  category: \"MISSING_SCOPE\",\n  facts: {\n    divisionName: \"Instalacje elektryczne wewn\u0119trzne\",\n    typicalItems: [\"Rozdzielnica g\u0142\u00F3wna RG\", \"Instalacja o\u015Bwietlenia\", \"Gniazda wtykowe 230V\", \"WLZ z rozdzielni\"],\n    estimatedCostShare: \"8-12% warto\u015Bci inwestycji\",\n    whyMissing: \"W dokumentach brak projektu elektrycznego, nie ma go r\u00F3wnie\u017C w spisie tre\u015Bci przedmiaru. SCOPE_RESEARCHER znalaz\u0142 w 3 podobnych przetargach \u017Ce instalacje elektryczne to obowi\u0105zkowy dzia\u0142.\"\n  },\n  confidence: 85,\n  normBasis: \"Warunki techniczne dla budynk\u00F3w u\u017Cyteczno\u015Bci publicznej\"\n}\n\nDla MATERIAL_SPEC:\n{\n  findingId: \"material_[element]_[parametr]\",\n  category: \"MATERIAL_SPEC\",\n  facts: { element: \"\u015Aciany zewn\u0119trzne\", material: \"Pustak ceramiczny\", specification: \"Porotherm 25 P+W\", normBasis: \"WT2021 \u00A7321 U\u22640.20 W/m\u00B2K\" },\n  confidence: 90\n}\n\nDla COST_INDICATOR:\n{\n  findingId: \"cost_[zakres]\",\n  category: \"COST_INDICATOR\",\n  facts: { scope: \"Instalacja wentylacji mechanicznej\", unitCost: \"150-200 z\u0142/m2 PU\", unit: \"m2 powierzchni u\u017Cytkowej\", source: \"SEKOCENBUD 2024 Q4\" },\n  confidence: 70\n}");
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Wywo\u0142uj\u0119 model. ScopeResearched: ".concat(scopeResearcherDoneSuccessfully));
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_FLASH,
                                            contents: systemPrompt_1,
                                            config: {
                                                temperature: 0.3,
                                                responseMimeType: "application/json",
                                                responseSchema: TECHNOLOG_SCHEMA
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 8:
                    result = _m.sent();
                    parsed = {};
                    try {
                        parsed = JSON.parse((0, jsonrepair_1.jsonrepair)((_h = result.text) !== null && _h !== void 0 ? _h : "{}"));
                    }
                    catch (e) {
                        console.error("[TECHNOLOG 🏗️] Błąd parsowania JSON:", e);
                        throw new Error("Błąd parsowania odpowiedzi modelu");
                    }
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Faza: ".concat(parsed.phase, " | Next: ").concat(parsed.nextBestAction));
                    batch_1 = admin_1.adminDb.batch();
                    // Oznacz przetworzone zadania
                    unprocessedTasksSnap.docs.forEach(function (doc) {
                        return batch_1.set(doc.ref, { processedByTechnolog: true }, { merge: true });
                    });
                    // Zapisz stan Technologa z akumulacją scopeResearchResults
                    batch_1.set(techRef, {
                        phase: parsed.phase,
                        currentGoal: parsed.currentGoal,
                        technologicalState: __assign(__assign({}, parsed.technologicalState), { scopeResearchResults: allScopeResearchResults // Akumuluj — nie nadpisuj!
                         }),
                        reasoning: parsed.reasoning,
                        selfCritique: parsed.selfCritique,
                        nextBestAction: parsed.nextBestAction,
                        updatedAt: new Date()
                    }, { merge: true });
                    findingsSentCount_1 = 0;
                    if (((_j = parsed.findingsForPESAM) === null || _j === void 0 ? void 0 : _j.length) > 0) {
                        parsed.findingsForPESAM.forEach(function (finding) {
                            if (!finding.findingId) {
                                finding.findingId = "finding_".concat((0, crypto_1.randomUUID)().slice(0, 8));
                            }
                            // Sprawdź czy już istnieje
                            var alreadyExists = existingFindings_1.some(function (f) { return f.findingId === finding.findingId; });
                            if (!alreadyExists) {
                                var findingRef = admin_1.adminDb
                                    .collection("tenders/".concat(tenderId_1, "/technologistFindings"))
                                    .doc(finding.findingId);
                                batch_1.set(findingRef, __assign(__assign({}, finding), { createdAt: new Date(), updatedAt: new Date(), source: "TECHNOLOG" }), { merge: true });
                                findingsSentCount_1++;
                                console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Finding: [".concat(finding.category, "] ").concat(finding.findingId));
                            }
                        });
                        if (findingsSentCount_1 > 0) {
                            batch_1.set(tenderRef, {
                                hasNewTechnologistFindings: true,
                                lastTechnologistUpdate: new Date()
                            }, { merge: true });
                        }
                    }
                    newTasksCreated_1 = [];
                    (parsed.newTasks || []).forEach(function (task) {
                        var taskRef = tasksRef_1.doc();
                        var taskData = {
                            taskId: taskRef.id,
                            agentType: task.agentType,
                            instruction: task.instruction,
                            inputDocIds: task.inputDocIds || [],
                            inputFacts: task.inputFacts || {},
                            status: "PENDING",
                            processedByTechnolog: false,
                            createdAt: new Date(),
                            updatedAt: new Date()
                        };
                        batch_1.set(taskRef, taskData);
                        newTasksCreated_1.push(taskData);
                        console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Nowe zadanie: ".concat(task.agentType, " \u2014 ").concat(task.instruction.substring(0, 60), "..."));
                    });
                    totalTokens = ((_k = result.usageMetadata) === null || _k === void 0 ? void 0 : _k.totalTokenCount) || 0;
                    costUSD = (totalTokens / 1000) * 0.000015;
                    batch_1.set(tenderRef, {
                        "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD),
                        updatedAt: new Date()
                    }, { merge: true });
                    return [4 /*yield*/, batch_1.commit()];
                case 9:
                    _m.sent();
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Batch zapisany. Zada\u0144: ".concat(newTasksCreated_1.length, ", Findings: ").concat(findingsSentCount_1));
                    localOrigin_1 = "http://localhost:".concat(process.env.PORT || "3000");
                    triggerAgentsWithPacing = function () { return __awaiter(_this, void 0, void 0, function () {
                        var _loop_1, i;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    _loop_1 = function (i) {
                                        var task, agentDef, pause_1;
                                        return __generator(this, function (_b) {
                                            switch (_b.label) {
                                                case 0:
                                                    task = newTasksCreated_1[i];
                                                    agentDef = TECHNOLOG_AGENTS.find(function (a) { return a.name === task.agentType; });
                                                    if (!(agentDef === null || agentDef === void 0 ? void 0 : agentDef.endpoint)) return [3 /*break*/, 4];
                                                    if (!(i > 0)) return [3 /*break*/, 2];
                                                    pause_1 = 4000 + Math.random() * 3000;
                                                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Pauza ".concat(Math.round(pause_1 / 1000), "s przed ").concat(task.agentType, "..."));
                                                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, pause_1); })];
                                                case 1:
                                                    _b.sent();
                                                    _b.label = 2;
                                                case 2: return [4 /*yield*/, fetch("".concat(localOrigin_1).concat(agentDef.endpoint), {
                                                        method: "POST",
                                                        headers: { "Content-Type": "application/json" },
                                                        body: JSON.stringify({ tenderId: tenderId_1, taskId: task.taskId })
                                                    }).catch(function (err) { return console.error("[TECHNOLOG \uD83C\uDFD7\uFE0F] B\u0142\u0105d uruchamiania ".concat(task.agentType, ":"), err.message); })];
                                                case 3:
                                                    _b.sent();
                                                    return [3 /*break*/, 5];
                                                case 4:
                                                    console.warn("[TECHNOLOG \uD83C\uDFD7\uFE0F] Agent ".concat(task.agentType, " nie ma endpointu w rejestrze!"));
                                                    _b.label = 5;
                                                case 5: return [2 /*return*/];
                                            }
                                        });
                                    };
                                    i = 0;
                                    _a.label = 1;
                                case 1:
                                    if (!(i < newTasksCreated_1.length)) return [3 /*break*/, 4];
                                    return [5 /*yield**/, _loop_1(i)];
                                case 2:
                                    _a.sent();
                                    _a.label = 3;
                                case 3:
                                    i++;
                                    return [3 /*break*/, 1];
                                case 4: return [2 /*return*/];
                            }
                        });
                    }); };
                    return [4 /*yield*/, triggerAgentsWithPacing()];
                case 10:
                    _m.sent();
                    if (!(findingsSentCount_1 > 0)) return [3 /*break*/, 12];
                    console.log("[TECHNOLOG \uD83C\uDFD7\uFE0F] Powiadamiam M\u00F3zg PESAM o ".concat(findingsSentCount_1, " nowych findings..."));
                    return [4 /*yield*/, fetch("".concat(localOrigin_1, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId_1, trigger: "TECHNOLOGIST_NEW_FINDINGS" })
                        }).catch(function (err) { return console.error("[TECHNOLOG 🏗️] Błąd powiadamiania PESAM:", err.message); })];
                case 11:
                    _m.sent();
                    _m.label = 12;
                case 12: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        phase: parsed.phase,
                        tasksCreated: newTasksCreated_1.length,
                        findingsSent: findingsSentCount_1,
                        scopeResearchDone: ((_l = parsed.technologicalState) === null || _l === void 0 ? void 0 : _l.scopeResearchDone) || false
                    })];
                case 13:
                    error_2 = _m.sent();
                    console.error("[TECHNOLOG 🏗️] Krytyczny błąd:", error_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 14: return [2 /*return*/];
            }
        });
    });
}
