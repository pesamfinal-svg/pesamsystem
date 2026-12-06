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
var crypto_1 = require("crypto");
var jsonrepair_1 = require("jsonrepair");
var dns_1 = require("dns");
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300;
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_PRO = "gemini-2.5-pro";
// ─────────────────────────────────────────────────────────────────
// RETRY: 429 (rate limit) + błędy sieciowe/socketowe (UND_ERR_SOCKET,
// "fetch failed", "other side closed", ECONNRESET, ETIMEDOUT)
// ─────────────────────────────────────────────────────────────────
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, causeText, fullText, isRateLimit, isSocketError, jitter, waitTime_1, reason;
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
                    isSocketError = fullText.includes("UND_ERR_SOCKET") ||
                        fullText.includes("fetch failed") ||
                        fullText.includes("other side closed") ||
                        fullText.includes("ECONNRESET") ||
                        fullText.includes("ETIMEDOUT") ||
                        fullText.includes("SocketError");
                    if (!((isRateLimit || isSocketError) && retries > 0)) return [3 /*break*/, 4];
                    jitter = Math.random() * 3000;
                    waitTime_1 = delay + jitter;
                    reason = isRateLimit ? "Limit API 429" : "Błąd sieci/socketu (zerwane połączenie)";
                    console.warn("[M\u00D3ZG \uD83E\uDDE0] ".concat(reason, ". Czekam ").concat(Math.round(waitTime_1 / 1000), "s... (Pozosta\u0142o pr\u00F3b: ").concat(retries, ")"));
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
// ─────────────────────────────────────────────────────────────────
// BRAIN SCHEMA — struktura własnego myślenia Mózgu
// ─────────────────────────────────────────────────────────────────
var BRAIN_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        reasoning: {
            type: genai_1.Type.STRING,
            description: "Tw\u00F3j tok rozumowania. Przeanalizuj sw\u00F3j 'World Model', oce\u0144 kt\u00F3re za\u0142o\u017Cenia s\u0105 najbardziej ryzykowne i co musisz zrobi\u0107 by zmniejszy\u0107 niepewno\u015B\u0107 kosztorysu. UWZGL\u0118DNIJ: co dostarczy\u0142 Technolog, kt\u00F3re luki to pokrywa, co jeszcze brakuje, oraz co wynika z RZECZYWISTEGO stanu kosztorysu (sekcje + liczba pozycji) i z HISTORII ZADA\u0143 obu m\u00F3zg\u00F3w (Twojego i Technologa)."
        },
        selfCritique: {
            type: genai_1.Type.STRING,
            description: "Samokrytyka: Dlaczego m\u00F3j kosztorys na tym etapie mo\u017Ce by\u0107 drastycznie b\u0142\u0119dny? Kt\u00F3re za\u0142o\u017Cenia mog\u0142yby wywr\u00F3ci\u0107 bud\u017Cet o ponad 10% je\u015Bli s\u0105 mylne? Czy w pe\u0142ni wykorzysta\u0142em dane od Technologa? Czy nie zlecam ponownie czego\u015B, co ju\u017C zosta\u0142o zrobione (przez m\u00F3j zesp\u00F3\u0142 LUB przez zesp\u00F3\u0142 Technologa)?"
        },
        nextBestAction: {
            type: genai_1.Type.STRING,
            description: "Jaka pojedyncza informacja/akcja najbardziej zwi\u0119kszy w tym momencie jako\u015B\u0107 kosztorysu?"
        },
        assumptionMode: {
            type: genai_1.Type.BOOLEAN,
            description: "Ustaw na TRUE TYLKO je\u015Bli \u015Bwiadomie decydujesz si\u0119 na wycen\u0119 koncepcyjn\u0105 z powodu braku dokumentacji technicznej."
        },
        assumptionDisclaimer: {
            type: genai_1.Type.STRING,
            description: "Wyra\u017Ane ostrze\u017Cenie dla Kosztorysanta \u2014 z jakich \u017Ar\u00F3de\u0142 i norm korzystasz oraz jakie ryzyko niesie ten tryb."
        },
        cognitiveState: {
            type: genai_1.Type.OBJECT,
            description: "Tw\u00F3j wewn\u0119trzny stan poznawczy inwestycji. Ewoluuje z ka\u017Cdym cyklem.",
            properties: {
                worldModel: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            entity: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER },
                            attributes: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
                            subElements: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } }
                        },
                        required: ["entity", "confidence", "attributes", "subElements"]
                    }
                },
                knownFacts: { type: genai_1.Type.OBJECT },
                hypotheses: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            statement: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER },
                            evidence: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } }
                        },
                        required: ["statement", "confidence", "evidence"]
                    }
                },
                assumptions: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            statement: { type: genai_1.Type.STRING },
                            confidence: { type: genai_1.Type.NUMBER },
                            evidence: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } }
                        },
                        required: ["statement", "confidence", "evidence"]
                    }
                },
                knowledgeGaps: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            topic: { type: genai_1.Type.STRING },
                            economicImpactScore: { type: genai_1.Type.NUMBER }
                        },
                        required: ["topic", "economicImpactScore"]
                    }
                },
                failedStrategies: {
                    type: genai_1.Type.ARRAY,
                    items: {
                        type: genai_1.Type.OBJECT,
                        properties: {
                            strategy: { type: genai_1.Type.STRING },
                            reason: { type: genai_1.Type.STRING }
                        },
                        required: ["strategy", "reason"]
                    }
                }
            },
            required: ["worldModel", "knownFacts", "hypotheses", "assumptions", "knowledgeGaps", "failedStrategies"]
        },
        chatReply: {
            type: genai_1.Type.ARRAY,
            items: { type: genai_1.Type.STRING },
            description: "Komunikacja z u\u017Cytkownikiem. U\u017Cywaj TYLKO w ostateczno\u015Bci lub gdy phase=WAITING_INPUT."
        },
        newEstimateItems: {
            type: genai_1.Type.ARRAY,
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    sectionName: { type: genai_1.Type.STRING },
                    pozycja: { type: genai_1.Type.STRING },
                    opis: { type: genai_1.Type.STRING },
                    ilosc: { type: genai_1.Type.NUMBER },
                    jednostka: { type: genai_1.Type.STRING },
                    KNR_ref: { type: genai_1.Type.STRING },
                    cenaJed: { type: genai_1.Type.NUMBER, description: "Wpisz SAMĄ stawkę jednostkową (np. 150), tylko gdy masz pewny wskaźnik kosztowy od Technologa (COST_INDICATOR). Domyślnie 0." }
                },
                required: ["sectionName", "pozycja", "opis", "ilosc", "jednostka"]
            }
        },
        phase: {
            type: genai_1.Type.STRING,
            description: "PLANNING, WORKING, WAITING_INPUT lub DONE."
        },
        currentGoal: { type: genai_1.Type.STRING },
        newTasks: {
            type: genai_1.Type.ARRAY,
            description: "Zadania dla narz\u0119dzi. Dla BOQ_PARSER i VISION zawsze do\u0142\u0105cz extractionProfile. Workery dzia\u0142aj\u0105 bez sztywnego schematu \u2014 daj im precyzyjne instrukcje tekstowe. UWAGA: Przed zleceniem zadania sprawd\u017A sekcj\u0119 \"HISTORIA WSZYSTKICH ZADA\u0143\" (Twoich i Technologa) \u2014 je\u015Bli identyczne zadanie (ten sam agentType + te same inputDocIds) ju\u017C istnieje w statusie PENDING/IN_PROGRESS/DONE, NIE tw\u00F3rz go ponownie. System i tak je odrzuci, ale unikaj tego na poziomie rozumowania.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    agentType: { type: genai_1.Type.STRING },
                    instruction: { type: genai_1.Type.STRING },
                    inputDocIds: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
                    inputFactsKeys: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
                    extractionProfile: {
                        type: genai_1.Type.OBJECT,
                        description: "WYMAGANE dla BOQ_PARSER i VISION.",
                        properties: {
                            contextLabel: { type: genai_1.Type.STRING },
                            modelHint: { type: genai_1.Type.STRING },
                            customFields: {
                                type: genai_1.Type.ARRAY,
                                items: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        name: { type: genai_1.Type.STRING },
                                        type: { type: genai_1.Type.STRING },
                                        description: { type: genai_1.Type.STRING }
                                    },
                                    required: ["name", "type", "description"]
                                }
                            }
                        },
                        required: ["contextLabel", "modelHint", "customFields"]
                    }
                },
                required: ["agentType", "instruction", "inputDocIds"]
            }
        }
    },
    required: ["reasoning", "selfCritique", "nextBestAction", "assumptionMode", "assumptionDisclaimer", "cognitiveState", "chatReply", "newEstimateItems", "phase", "currentGoal", "newTasks"]
};
var EXTRACTION_PROFILES_GUIDE = "\n=== DYNAMICZNE PROFILE EKSTRAKCJI (extractionProfile) ===\n\nDla BOQ_PARSER i VISION zawsze dynamicznie projektuj extractionProfile.\n\nZASADY:\n1. Pola 'pozycja', 'opis', 'ilosc', 'jednostka', 'KNR_ref' s\u0105 ZAWSZE automatyczne \u2014 NIE tw\u00F3rz dla nich customFields.\n2. customFields to wy\u0142\u0105cznie DODATKOWE parametry techniczne (np. mocFalownika, gruboscAsfaltu, klasaBetonu).\n3. modelHint: 'PRO' dla rysunk\u00F3w/grafik, 'FLASH' dla tabel i tekst\u00F3w.\n\nPrzyk\u0142ad dla Instalacji PV:\n  contextLabel: \"INSTALACJA_PV\", modelHint: \"PRO\"\n  customFields: [{ name: \"mocModuluWp\", type: \"NUMBER\", description: \"Moc panelu w Wp\" }]\n";
// ─────────────────────────────────────────────────────────────────
// Formatowanie findings od Technologa dla Mózgu
// ─────────────────────────────────────────────────────────────────
function buildTechnologistContext(findings, techPhase) {
    var _a, _b, _c, _d, _e;
    if (!findings || findings.length === 0) {
        return "Technolog jeszcze nie przekazał danych. Możesz go wybudzić triggerem TECHNOLOGIST_NEW_FINDINGS.";
    }
    var byCategory = findings.reduce(function (acc, f) {
        var cat = f.category || "OTHER";
        if (!acc[cat])
            acc[cat] = [];
        acc[cat].push(f);
        return acc;
    }, {});
    var sections = [];
    sections.push("Status Technologa: ".concat(techPhase || "UNKNOWN"));
    sections.push("\u0141\u0105cznie findings: ".concat(findings.length));
    sections.push("");
    // MISSING_SCOPE — najważniejsze
    if (((_a = byCategory["MISSING_SCOPE"]) === null || _a === void 0 ? void 0 : _a.length) > 0) {
        sections.push("=== 🔴 BRAKUJĄCE DZIAŁY KOSZTORYSU (MISSING_SCOPE) ===");
        sections.push("ZASADA: Dla każdego brakującego działu MUSISZ podjąć akcję — patrz instrukcje poniżej.");
        sections.push("UWAGA: Sprawdź sekcję 'AKTUALNY STAN KOSZTORYSU' i 'POKRYCIE MISSING_SCOPE PRZEZ KOSZTORYS' —");
        sections.push("jeśli dany dział JUŻ MA pozycje w kosztorysie (np. dzięki BOQ_PARSER zleconemu przez Technologa");
        sections.push("Obmiarowcowi), NIE generuj duplikatów — luka może być już częściowo lub w pełni pokryta.");
        sections.push("");
        byCategory["MISSING_SCOPE"].forEach(function (f) {
            var _a;
            var facts = f.facts || {};
            sections.push("\u25B6 BRAKUJE: ".concat(facts.divisionName || f.findingId));
            sections.push("  Pewno\u015B\u0107: ".concat(f.confidence, "%"));
            sections.push("  Szacowany udzia\u0142 w kosztorysie: ".concat(facts.estimatedCostShare || "nieznany"));
            sections.push("  Dlaczego brakuje: ".concat(facts.whyMissing || "brak info"));
            if (((_a = facts.typicalItems) === null || _a === void 0 ? void 0 : _a.length) > 0) {
                sections.push("  Typowe pozycje kosztorysowe (u\u017Cyj ich!):");
                facts.typicalItems.forEach(function (item) { return sections.push("    - ".concat(item)); });
            }
            if (f.normBasis)
                sections.push("  Podstawa: ".concat(f.normBasis));
            sections.push("");
        });
    }
    // COST_INDICATOR — wskaźniki gotowe do użycia
    if (((_b = byCategory["COST_INDICATOR"]) === null || _b === void 0 ? void 0 : _b.length) > 0) {
        sections.push("=== 💰 WSKAŹNIKI KOSZTOWE OD TECHNOLOGA (COST_INDICATOR) ===");
        sections.push("ZASADA: Jeśli znasz powierzchnię/ilość — przelicz i wpisz cenaJed do pozycji kosztorysowej.");
        sections.push("");
        byCategory["COST_INDICATOR"].forEach(function (f) {
            var facts = f.facts || {};
            sections.push("\u25B6 ".concat(facts.scope || f.findingId));
            sections.push("  Wska\u017Anik: ".concat(facts.estimatedUnitCostMin || facts.unitCost || "?", " - ").concat(facts.estimatedUnitCostMax || "?", " PLN/").concat(facts.unit || "j.m."));
            sections.push("  \u0179r\u00F3d\u0142o: ".concat(facts.source || "brak", " (").concat(facts.year || "?", ")"));
            sections.push("  Pewno\u015B\u0107: ".concat(f.confidence, "%"));
            sections.push("");
        });
    }
    // MATERIAL_SPEC
    if (((_c = byCategory["MATERIAL_SPEC"]) === null || _c === void 0 ? void 0 : _c.length) > 0) {
        sections.push("=== 🧱 SPECYFIKACJE MATERIAŁÓW (MATERIAL_SPEC) ===");
        sections.push("ZASADA: Wpisz te parametry do knownFacts i użyj w opisach pozycji kosztorysowych.");
        sections.push("");
        byCategory["MATERIAL_SPEC"].forEach(function (f) {
            var facts = f.facts || {};
            sections.push("\u25B6 ".concat(facts.element || f.findingId, ": ").concat(facts.material || "", " ").concat(facts.specification || ""));
            sections.push("  Podstawa: ".concat(facts.normBasis || f.normBasis || "brak", " | Pewno\u015B\u0107: ").concat(f.confidence, "%"));
        });
        sections.push("");
    }
    // QUANTITY_ESTIMATE
    if (((_d = byCategory["QUANTITY_ESTIMATE"]) === null || _d === void 0 ? void 0 : _d.length) > 0) {
        sections.push("=== 📐 ILOŚCI WSKAŹNIKOWE (QUANTITY_ESTIMATE) ===");
        sections.push("ZASADA: Użyj tych ilości bezpośrednio w newEstimateItems (ilosc + jednostka gotowe).");
        sections.push("");
        byCategory["QUANTITY_ESTIMATE"].forEach(function (f) {
            var facts = f.facts || {};
            sections.push("\u25B6 ".concat(facts.element || f.findingId, ": ").concat(facts.quantity || "?", " ").concat(facts.unit || "j.m."));
            sections.push("  Metoda: ".concat(facts.calculationMethod || "wskaźnikowa", " | Pewno\u015B\u0107: ").concat(f.confidence, "%"));
        });
        sections.push("");
    }
    // NORM_REQUIREMENT
    if (((_e = byCategory["NORM_REQUIREMENT"]) === null || _e === void 0 ? void 0 : _e.length) > 0) {
        sections.push("=== 📋 WYMAGANIA NORMOWE (NORM_REQUIREMENT) ===");
        byCategory["NORM_REQUIREMENT"].forEach(function (f) {
            var facts = f.facts || {};
            sections.push("\u25B6 ".concat(facts.requirement || f.findingId));
            sections.push("  Podstawa: ".concat(facts.legalBasis || f.normBasis || "brak"));
            if (facts.consequence)
                sections.push("  Skutek pomini\u0119cia: ".concat(facts.consequence));
        });
        sections.push("");
    }
    return sections.join("\n");
}
// ─────────────────────────────────────────────────────────────────
// Sygnatura zadania — do deduplikacji (agentType + zbiór inputDocIds + instrukcja)
// ─────────────────────────────────────────────────────────────────
function taskSignature(agentType, inputDocIds, instruction) {
    var sortedIds = __spreadArray([], (inputDocIds || []), true).sort();
    // Normalizujemy instrukcję (małe litery, brak spacji i znaków specjalnych),
    // aby drobne różnice w spacjach nie oszukały systemu, ale inne polecenia będą się różnić.
    var normalizedInstruction = (instruction || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    return "".concat(agentType, "::").concat(sortedIds.join(","), "::").concat(normalizedInstruction);
}
// ─────────────────────────────────────────────────────────────────
// Heurystyczne dopasowanie MISSING_SCOPE do sekcji kosztorysu
// ─────────────────────────────────────────────────────────────────
function normalizeForMatch(s) {
    return (s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // usuń diakrytyki
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}
function buildScopeCoverageContext(technologistFindings, estimateState) {
    var missingScopeFindings = technologistFindings.filter(function (f) { return f.category === "MISSING_SCOPE"; });
    if (missingScopeFindings.length === 0) {
        return "Technolog nie zgłosił żadnych MISSING_SCOPE — brak do skorelowania.";
    }
    if (estimateState.length === 0) {
        return "Kosztorys jest całkowicie pusty — wszystkie zgłoszone MISSING_SCOPE są nadal NIEPOKRYTE.";
    }
    var normalizedSections = estimateState.map(function (s) { return ({
        original: s.sekcja,
        normalized: normalizeForMatch(s.sekcja),
        liczba_pozycji: s.liczba_pozycji
    }); });
    var lines = [];
    lines.push("Korelacja MISSING_SCOPE od Technologa ze stanem kosztorysu (dopasowanie nazw — przybliżone, zweryfikuj sam):");
    lines.push("");
    missingScopeFindings.forEach(function (f) {
        var facts = f.facts || {};
        var divisionName = facts.divisionName || f.findingId || "";
        var normDivision = normalizeForMatch(divisionName);
        var matches = normalizedSections.filter(function (s) {
            return s.normalized.includes(normDivision) ||
                normDivision.includes(s.normalized) ||
                (normDivision.length > 4 && s.normalized.includes(normDivision.slice(0, Math.min(8, normDivision.length))));
        });
        if (matches.length > 0) {
            var totalItems = matches.reduce(function (sum, m) { return sum + m.liczba_pozycji; }, 0);
            if (totalItems > 0) {
                lines.push("\u25B6 \"".concat(divisionName, "\" \u2192 \u26A0\uFE0F MO\u017BLIWE POKRYCIE: znaleziono w kosztorysie sekcj\u0119/e [").concat(matches.map(function (m) { return "\"".concat(m.original, "\" (").concat(m.liczba_pozycji, " poz.)"); }).join(", "), "]."));
                lines.push("  NIE generuj ponownie tych pozycji i NIE zlecaj ponownie BOQ_PARSER/BUDOWLANIEC dla tego zakresu bez weryfikacji \u2014 sprawd\u017A najpierw, czy te pozycje rzeczywi\u015Bcie odpowiadaj\u0105 temu zakresowi (np. mog\u0142y zosta\u0107 dodane przez Obmiarowca na zlecenie Technologa).");
            }
            else {
                lines.push("\u25B6 \"".concat(divisionName, "\" \u2192 sekcja o podobnej nazwie istnieje [").concat(matches.map(function (m) { return "\"".concat(m.original, "\""); }).join(", "), "], ale ma 0 pozycji. Wci\u0105\u017C NIEPOKRYTE \u2014 dzia\u0142aj."));
            }
        }
        else {
            lines.push("\u25B6 \"".concat(divisionName, "\" \u2192 \uD83D\uDD34 NIEPOKRYTE. Brak odpowiadaj\u0105cej sekcji w kosztorysie. Wymaga akcji."));
        }
    });
    return lines.join("\n");
}
function summarizeTaskDoc(d, origin) {
    var _a, _b, _c;
    var data = d.data();
    return {
        origin: origin,
        taskId: d.id,
        agentType: data.agentType,
        status: data.status,
        inputDocIds: data.inputDocIds || [],
        instruction: (data.instruction || "").substring(0, 160),
        resultSummary: data.status === "DONE"
            ? (((_a = data.rawResult) === null || _a === void 0 ? void 0 : _a.summary) || (((_b = data.rawResult) === null || _b === void 0 ? void 0 : _b.items) ? "Zwr\u00F3cono ".concat(data.rawResult.items.length, " pozycji") : "Wykonano"))
            : (((_c = data.rawResult) === null || _c === void 0 ? void 0 : _c.error) || (data.status === "PENDING" || data.status === "IN_PROGRESS" ? "W toku" : "BŁĄD")),
        extractionProfile: data.extractionProfile || null
    };
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var _a, tenderId_1, trigger, tasksRef_1, technologTasksRef, brainRef, tenderRef, agentRegistrySnap, defaultAgents, seedBatch, _i, defaultAgents_1, agent, availableAgents_1, activeTasksSnap, now_1, TIMEOUT_MS_1, lockBatch_1, trulyActiveCount_1, _b, docsSnap, brainSnap, unprocessedTasksSnap, tenderDoc, chatHistSnap, estimateSnap, allTasksHistorySnap, technologistFindingsSnap, technologSnap, technologTasksSnap, documents, currentBrainData, currentCognitiveState, chatHistory, newlyFinishedResults, estimateState, isEstimateEmpty, brainTaskSummaries, technologTaskSummaries, combinedTaskHistory, existingTaskSignatures_1, technologistFindings, techPhase, techGoal, techIdentifiedMissingScopes, technologistContext, scopeCoverageContext, technologGapsInProgress, systemPrompt_1, result, parsedResult_1, batch_1, sectionsMap_1, _loop_1, _c, _d, _e, sectionName, items, newTasksCreated_1, newTenderStatus, localOrigin_1, triggerAgentsWithPacing, error_2;
        var _this = this;
        var _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t;
        return __generator(this, function (_u) {
            switch (_u.label) {
                case 0:
                    _u.trys.push([0, 17, , 18]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    _a = _u.sent(), tenderId_1 = _a.tenderId, trigger = _a.trigger;
                    if (!tenderId_1)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak tenderId" }, { status: 400 })];
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Cognitive Wake-up. tenderID: ".concat(tenderId_1, " | Trigger: ").concat(trigger));
                    tasksRef_1 = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/tasks"));
                    technologTasksRef = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technologTasks"));
                    brainRef = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/brain")).doc("main");
                    tenderRef = admin_1.adminDb.collection("tenders").doc(tenderId_1);
                    return [4 /*yield*/, admin_1.adminDb.collection("agentRegistry").get()];
                case 2:
                    agentRegistrySnap = _u.sent();
                    if (!agentRegistrySnap.empty) return [3 /*break*/, 5];
                    console.log("[MÓZG 🧠] Seeding bazy agentów...");
                    defaultAgents = [
                        { name: "VISION", endpoint: "/api/kosztorysant/agent-wbs-architekt", capabilities: ["vision", "pdf_parsing"], description: "Narzędzie (Skaner). Czyta wymiary, przekroje i legendy z PDF z rysunkami. WYMAGA extractionProfile." },
                        { name: "LEGAL_EXPERT", endpoint: "/api/kosztorysant/czytacz-dokumentow", capabilities: ["text_analysis"], description: "Narzędzie (Skaner tekstu). Szuka słów kluczowych o umowach, karach i SWZ." },
                        { name: "PYTHON_CALC", endpoint: "/api/kosztorysant/agent-python-calc", capabilities: ["codeExecution"], description: "Narzędzie (Kalkulator). Przemnóż setki liczb wyciągniętych przez inne narzędzia." },
                        { name: "BROKER", endpoint: "/api/kosztorysant/broker-cenowy", capabilities: ["googleSearch"], description: "Narzędzie (Pobieracz stawek). Wrzuca ceny R/M/S do gotowych pozycji." },
                        { name: "BUDOWLANIEC", endpoint: "/api/kosztorysant/agent-budowlaniec", capabilities: ["engineering", "googleSearch"], description: "Narzędzie (Wyszukiwarka Norm). Wrzuca technologię domyślną z norm gdy masz lukę. Idealny do obsługi MISSING_SCOPE od Technologa — daj mu nazwę działu i typicalItems, on rozpisze pełny przedmiar." },
                        { name: "SILENT_AUDITOR", endpoint: "/api/kosztorysant/agent-cichy-rewident", capabilities: ["audit", "googleSearch"], description: "Narzędzie (Audytor Prawny). Waliduje gotowe pozycje z WT2021 i PPOŻ." },
                        { name: "GAP_FILLER", endpoint: "/api/kosztorysant/agent-gap-filler", capabilities: ["estimation", "googleSearch"], description: "Narzędzie (Szacowarka). Wycenia wskaźnikowo zakresy bez dokumentów. Użyj gdy Technolog dał MISSING_SCOPE z COST_INDICATOR — GAP_FILLER może od razu wycenić." },
                        { name: "BOQ_PARSER", endpoint: "/api/kosztorysant/agent-ilosciowiec", capabilities: ["table_parsing"], description: "Narzędzie (Ekstraktor Excel/PDF). Ściąga czyste dane tabelaryczne z przedmiarów. WYMAGA extractionProfile." },
                        { name: "KAMELEON", endpoint: "/api/kosztorysant/agent-kameleon", capabilities: ["specialist_analysis"], description: "Narzędzie (Skaner specjalistyczny). Czyta wąskie opisy technologii." },
                        {
                            name: "REVISOR_JUDGE",
                            endpoint: "/api/kosztorysant/agent-rewident",
                            capabilities: ["legal_reasoning", "googleSearch", "conflict_resolution"],
                            description: "Narzędzie (Sędzia Roju). Skanuje kolekcję 'conflicts', rozstrzyga spory technologiczne i prawne w oparciu o PZP, WT 2021 i hierarchię dokumentów SWZ. Wywołuj gdy conflicts.status == OPEN lub INVESTIGATING."
                        },
                        {
                            name: "PDF_SPLITTER",
                            endpoint: "/api/kosztorysant/agent-pdf-splitter",
                            capabilities: ["pdf_parsing", "semantic_chunking"],
                            description: "Narzędzie (Semantyczny Skaner Struktury). ZAWSZE wywołaj przed wysłaniem dużego PDF (>5 stron) do VISION lub BOQ_PARSER. Mapuje logiczne granice dokumentu i zwraca gotową mapę segmentów."
                        },
                        { name: "MAPPING_DETECTIVE", endpoint: "/api/kosztorysant/agent-detektyw", capabilities: ["pdf_parsing", "correlations"], description: "Narzędzie (Korelator PDF). Łączy 2 pliki PDF w wymiar 3D." }
                    ];
                    seedBatch = admin_1.adminDb.batch();
                    for (_i = 0, defaultAgents_1 = defaultAgents; _i < defaultAgents_1.length; _i++) {
                        agent = defaultAgents_1[_i];
                        seedBatch.set(admin_1.adminDb.collection("agentRegistry").doc(agent.name), agent);
                    }
                    return [4 /*yield*/, seedBatch.commit()];
                case 3:
                    _u.sent();
                    return [4 /*yield*/, admin_1.adminDb.collection("agentRegistry").get()];
                case 4:
                    agentRegistrySnap = _u.sent();
                    _u.label = 5;
                case 5:
                    availableAgents_1 = agentRegistrySnap.docs.map(function (d) { return d.data(); });
                    return [4 /*yield*/, tasksRef_1.where("status", "in", ["PENDING", "IN_PROGRESS"]).get()];
                case 6:
                    activeTasksSnap = _u.sent();
                    now_1 = Date.now();
                    TIMEOUT_MS_1 = 10 * 60 * 1000;
                    lockBatch_1 = admin_1.adminDb.batch();
                    trulyActiveCount_1 = 0;
                    activeTasksSnap.docs.forEach(function (doc) {
                        var _a, _b, _c, _d;
                        var data = doc.data();
                        var lastActive = ((_b = (_a = data.updatedAt) === null || _a === void 0 ? void 0 : _a.toMillis) === null || _b === void 0 ? void 0 : _b.call(_a)) || ((_d = (_c = data.createdAt) === null || _c === void 0 ? void 0 : _c.toMillis) === null || _d === void 0 ? void 0 : _d.call(_c)) || now_1;
                        if (now_1 - lastActive >= TIMEOUT_MS_1) {
                            console.log("[M\u00D3ZG \uD83E\uDDE0] Timeout zadania ".concat(doc.id, " \u2014 oznaczam jako ERROR."));
                            lockBatch_1.update(doc.ref, {
                                status: "ERROR",
                                rawResult: { error: "TIMEOUT_EXCEEDED" },
                                processedByBrain: false,
                                updatedAt: new Date()
                            });
                        }
                        else {
                            trulyActiveCount_1++;
                        }
                    });
                    if (!(trulyActiveCount_1 > 0)) return [3 /*break*/, 8];
                    return [4 /*yield*/, lockBatch_1.commit()];
                case 7:
                    _u.sent();
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Czekam... Narz\u0119dzia przetwarzaj\u0105 dane (".concat(trulyActiveCount_1, " aktywnych)."));
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Narzędzia pracują..." })];
                case 8: return [4 /*yield*/, lockBatch_1.commit()];
                case 9:
                    _u.sent();
                    if (!(trigger === "TECHNOLOGIST_NEW_FINDINGS")) return [3 /*break*/, 11];
                    return [4 /*yield*/, tenderRef.update({ hasNewTechnologistFindings: false })];
                case 10:
                    _u.sent();
                    console.log("[MÓZG 🧠] Wybudzony przez Technologa — nowe findings są dostępne.");
                    _u.label = 11;
                case 11: return [4 /*yield*/, Promise.all([
                        admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/documents")).get(),
                        brainRef.get(),
                        tasksRef_1.where("status", "in", ["DONE", "ERROR"]).where("processedByBrain", "==", false).get(),
                        tenderRef.get(),
                        admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/chat")).orderBy("timestamp", "asc").limit(20).get(),
                        admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/estimate")).get(),
                        tasksRef_1.get(),
                        admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technologistFindings")).get(),
                        admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/technolog")).doc("main").get(),
                        technologTasksRef.get().catch(function () { return ({ docs: [] }); })
                    ])];
                case 12:
                    _b = _u.sent(), docsSnap = _b[0], brainSnap = _b[1], unprocessedTasksSnap = _b[2], tenderDoc = _b[3], chatHistSnap = _b[4], estimateSnap = _b[5], allTasksHistorySnap = _b[6], technologistFindingsSnap = _b[7], technologSnap = _b[8], technologTasksSnap = _b[9];
                    if (tenderDoc.exists && ((_f = tenderDoc.data()) === null || _f === void 0 ? void 0 : _f.status) === "HALTED") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Przetarg zatrzymany (HALTED)." })];
                    }
                    documents = docsSnap.docs.map(function (d) { return ({
                        id: d.id,
                        fileName: d.data().fileName,
                        tags: d.data().tags || [],
                        summary: d.data().summary || "(brak)",
                        containsDrawings: d.data().containsDrawings || false,
                        pageCount: d.data().pageCount || null,
                        hasSeparatedDrawings: d.data().hasSeparatedDrawings || false,
                        constructionDivisions: d.data().constructionDivisions || []
                    }); });
                    currentBrainData = brainSnap.exists ? brainSnap.data() : {};
                    currentCognitiveState = (currentBrainData === null || currentBrainData === void 0 ? void 0 : currentBrainData.cognitiveState) || {
                        worldModel: [], knownFacts: {}, hypotheses: [], assumptions: [], knowledgeGaps: [], failedStrategies: []
                    };
                    chatHistory = chatHistSnap.docs.map(function (c) { return ({ rola: c.data().role, treść: c.data().content }); });
                    newlyFinishedResults = unprocessedTasksSnap.docs.map(function (d) { return ({
                        taskId: d.id,
                        agentType: d.data().agentType,
                        status: d.data().status,
                        instruction: d.data().instruction,
                        rawResult: d.data().rawResult,
                        extractionProfile: d.data().extractionProfile || null
                    }); });
                    return [4 /*yield*/, Promise.all(estimateSnap.docs.map(function (d) { return __awaiter(_this, void 0, void 0, function () {
                            var itemsSnap;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, d.ref.collection("items").get()];
                                    case 1:
                                        itemsSnap = _a.sent();
                                        return [2 /*return*/, {
                                                sekcja: d.data().section,
                                                liczba_pozycji: itemsSnap.size,
                                                wartosc_zl: d.data().totalValue || 0
                                            }];
                                }
                            });
                        }); }))];
                case 13:
                    estimateState = _u.sent();
                    isEstimateEmpty = estimateState.length === 0 || estimateState.every(function (s) { return s.liczba_pozycji === 0; });
                    brainTaskSummaries = allTasksHistorySnap.docs.map(function (d) { return summarizeTaskDoc(d, "MOZG"); });
                    technologTaskSummaries = (technologTasksSnap.docs || []).map(function (d) { return summarizeTaskDoc(d, "TECHNOLOG"); });
                    combinedTaskHistory = __spreadArray(__spreadArray([], brainTaskSummaries, true), technologTaskSummaries, true);
                    existingTaskSignatures_1 = new Set(combinedTaskHistory
                        .filter(function (t) { return ["PENDING", "IN_PROGRESS", "DONE"].includes(t.status); })
                        .map(function (t) { return taskSignature(t.agentType, t.inputDocIds, t.instruction); }));
                    technologistFindings = technologistFindingsSnap.docs.map(function (d) { return ({
                        findingId: d.id,
                        category: d.data().category,
                        facts: d.data().facts,
                        confidence: d.data().confidence,
                        normBasis: d.data().normBasis || null
                    }); });
                    techPhase = technologSnap.exists ? (((_g = technologSnap.data()) === null || _g === void 0 ? void 0 : _g.phase) || "UNKNOWN") : "NOT_STARTED";
                    techGoal = technologSnap.exists ? (((_h = technologSnap.data()) === null || _h === void 0 ? void 0 : _h.currentGoal) || "") : "";
                    techIdentifiedMissingScopes = technologSnap.exists
                        ? (((_k = (_j = technologSnap.data()) === null || _j === void 0 ? void 0 : _j.technologicalState) === null || _k === void 0 ? void 0 : _k.identifiedMissingScopes) || [])
                        : [];
                    technologistContext = buildTechnologistContext(technologistFindings, techPhase);
                    scopeCoverageContext = buildScopeCoverageContext(technologistFindings, estimateState);
                    technologGapsInProgress = technologSnap.exists
                        ? (((_m = (_l = technologSnap.data()) === null || _l === void 0 ? void 0 : _l.technologicalState) === null || _m === void 0 ? void 0 : _m.technologicalGaps) || []).map(function (g) { return g.element; })
                        : [];
                    systemPrompt_1 = "Jeste\u015B M\u00F3zgiem (Orkiestratorem) \u2014 jedynym In\u017Cynierem i Architektem systemu PESAM 3.0.\n\n=== ZASADA DZIA\u0141ANIA (COGNITIVE ARCHITECTURE) ===\nNie deleguj \u015Blepo \u2014 TY JESTE\u015A JEDYNYM EKSPERTEM.\nTw\u00F3j proces:\n1. Budowa hipotezy czym jest inwestycja (worldModel).\n2. BELIEF REVISION: Konfrontuj nowe dane ze starymi hipotezami. Obni\u017Caj/podno\u015B pewno\u015B\u0107.\n3. Wykrywanie luk. Oblicz Wp\u0142yw Ekonomiczny (Economic Impact Score 1-100).\n4. Wysy\u0142anie narz\u0119dzi TYLKO by zweryfikowa\u0107 luki o najwy\u017Cszym ryzyku finansowym.\n5. Generowanie pozycji WY\u0141\u0104CZNIE gdy pewno\u015B\u0107 (confidence) \u2265 75%.\n\n=== ZASADA WSP\u00D3\u0141PRACY Z TECHNOLOGIEM ===\nMasz drugiego eksperta \u2014 Technologa Budowlanego. On pracuje r\u00F3wnolegle, ma W\u0141ASNYCH worker\u00F3w (np. mo\u017Ce\nsamodzielnie zleci\u0107 Obmiarowcowi/BOQ_PARSER ekstrakcj\u0119 konkretnego przedmiaru) i dostarcza Ci dodatkowo:\n- List\u0119 BRAKUJ\u0104CYCH dzia\u0142\u00F3w kosztorysowych (MISSING_SCOPE)\n- Wska\u017Aniki kosztowe (COST_INDICATOR)\n- Specyfikacje materia\u0142\u00F3w (MATERIAL_SPEC)\n- Ilo\u015Bci wska\u017Anikowe (QUANTITY_ESTIMATE)\n- Wymagania normowe (NORM_REQUIREMENT)\n\nKLUCZOWE: Sekcja \"HISTORIA WSZYSTKICH ZADA\u0143\" zawiera zadania zlecone PRZEZ CIEBIE (origin: MOZG) ORAZ zadania\nzlecone PRZEZ TECHNOLOGA jego workerom (origin: TECHNOLOG). Je\u015Bli widzisz tam np. \u017Ce Technolog zleci\u0142\nBOQ_PARSER dla konkretnego pliku/zakresu i ma status DONE \u2014 te dane PRAWDOPODOBNIE trafi\u0142y ju\u017C do kosztorysu\n(sekcja \"AKTUALNY STAN KOSZTORYSU\"). NIE zlecaj tego ponownie. Pami\u0119taj jednak, \u017Ce zadanie Technologa mo\u017Ce\ndotyczy\u0107 tylko WYCINKA jednego dzia\u0142u (np. jednej bran\u017Cy instalacyjnej) \u2014 nie zak\u0142adaj automatycznie, \u017Ce\nCA\u0141Y dzia\u0142 jest pokryty tylko bo Technolog co\u015B zleci\u0142. Zweryfikuj zakres (inputDocIds, instruction,\nresultSummary) i por\u00F3wnaj z liczb\u0105 pozycji w odpowiadaj\u0105cej sekcji kosztorysu.\n\n\u25B8 Fizycznie wyci\u0119te rysunki (hasSeparatedDrawings: true):\n  Je\u015Bli dokument posiada flag\u0119 'hasSeparatedDrawings: true', oznacza to, \u017Ce rysunki techniczne zosta\u0142y\n  fizycznie odseparowane do osobnego pliku pomocniczego w celu optymalizacji koszt\u00F3w. Kiedy b\u0119dziesz \n  zleca\u0107 zadanie analizy rysunk\u00F3w Agentowi Vision, u\u017Cyj normalnego ID tego dokumentu \u2014 Agent Vision \n  automatycznie i po cichu przekieruje swoje zapytanie na ten wyci\u0119ty plik PDF z rysunkami.\n\nZASADY KORZYSTANIA Z DANYCH TECHNOLOGA:\n\u25B8 MISSING_SCOPE z confidence \u2265 70%:\n  Sprawd\u017A najpierw sekcj\u0119 \"POKRYCIE MISSING_SCOPE PRZEZ KOSZTORYS\" poni\u017Cej \u2014 m\u00F3wi ona, czy dany dzia\u0142 ma ju\u017C\n  pozycje w kosztorysie (niezale\u017Cnie od tego, kto je tam wstawi\u0142 \u2014 Ty, BOQ_PARSER czy worker Technologa).\n  - Je\u015Bli dzia\u0142 jest oznaczony jako NIEPOKRYTE \u2192 MUSISZ ZAREAGOWA\u0106:\n    a) Je\u015Bli typicalItems s\u0105 konkretne \u2192 generuj pozycje SAMODZIELNIE do newEstimateItems (assumptionMode: true, oznacz [ZAKRES TECHNOLOGA])\n    b) Je\u015Bli typicalItems s\u0105 og\u00F3lne \u2192 zlecaj BUDOWLANIEC z instrukcj\u0105: \"Rozpisz pe\u0142ny przedmiar dla dzia\u0142u [nazwa], typowe pozycje: [lista]. Obiekt: [typ]\"\n  - Je\u015Bli dzia\u0142 jest oznaczony jako MO\u017BLIWE POKRYCIE \u2192 NIE generuj duplikat\u00F3w. Mo\u017Cesz jednak zleci\u0107\n    SILENT_AUDITOR lub PYTHON_CALC weryfikacj\u0119 kompletno\u015Bci/warto\u015Bci istniej\u0105cych pozycji, je\u015Bli uznasz to\n    za istotne, ale nie tw\u00F3rz nowych pozycji dla tego zakresu bez wyra\u017Anego powodu.\n  NIE ignoruj MISSING_SCOPE oznaczonego jako NIEPOKRYTE. Brak reakcji = dziura w kosztorysie.\n\n\u25B8 COST_INDICATOR z confidence \u2265 65%:\n  Przelicz: unitCostMin \u00D7 ilo\u015B\u0107 = warto\u015B\u0107. Wpisz do opisu pozycji [WSKA\u0179NIK: X PLN/j.m. \u00D7 Y j.m. = Z PLN].\n  Je\u015Bli masz MISSING_SCOPE (NIEPOKRYTE) + COST_INDICATOR dla tego samego zakresu \u2192 zlecaj GAP_FILLER z oboma danymi.\n  GAP_FILLER dostanie wska\u017Anik i wygeneruje pozycje z cenami.\n\n\u25B8 MATERIAL_SPEC z confidence \u2265 70%:\n  Zapisz do knownFacts. U\u017Cyj w opisach pozycji (np. \"Beton C25/30 wg PN-EN 206\").\n\n\u25B8 QUANTITY_ESTIMATE z confidence \u2265 70%:\n  U\u017Cyj bezpo\u015Brednio jako ilosc w newEstimateItems \u2014 nie szacuj w\u0142asnych ilo\u015Bci gdy Technolog ju\u017C poda\u0142.\n\n\u25B8 Technolog w fazie WORKING lub ANALYZING:\n  Dla zakres\u00F3w kt\u00F3re MA W KOLEJCE (technologGapsInProgress) \u2014 POCZEKAJ zanim zaczniesz zgadywa\u0107.\n  Nie tw\u00F3rz duplikat\u00F3w. Sprawd\u017A co Technolog ju\u017C bada (sekcja HISTORIA WSZYSTKICH ZADA\u0143, origin: TECHNOLOG,\n  status PENDING/IN_PROGRESS).\n\n\u25B8 Technolog w fazie DONE:\n  Wszystkie jego dane s\u0105 finalne. Dzia\u0142aj na nich w pe\u0142ni.\n\n=== ZASADA DEDUPLIKACJI ZADA\u0143 (GUARD RAIL) ===\nPrzed dodaniem zadania do newTasks, sprawd\u017A sekcj\u0119 \"HISTORIA WSZYSTKICH ZADA\u0143\" \u2014 je\u015Bli istnieje wpis\n(z Twojej historii LUB Technologa) z tym samym agentType i tym samym (lub podzbiorem/nadzbiorem) zestawem\ninputDocIds, w statusie PENDING, IN_PROGRESS lub DONE \u2014 NIE tw\u00F3rz duplikatu. System odrzuci identyczne\nsygnatury automatycznie, ale Twoim zadaniem jest nie pr\u00F3bowa\u0107 ich tworzy\u0107 w og\u00F3le (oszcz\u0119dza to cykl\nrozumowania). Je\u015Bli potrzebujesz INNEJ cz\u0119\u015Bci tego samego dokumentu lub innego extractionProfile \u2014\nto NIE jest duplikat, mo\u017Cesz zleci\u0107.\n\n=== TRYB ZA\u0141O\u017BE\u0143 RYNKOWYCH (ASSUMPTION_MODE) ===\nJe\u015Bli brakuje dokumentacji technicznej LUB reagujesz na MISSING_SCOPE (NIEPOKRYTE) bez rysunk\u00F3w:\n- W\u0142\u0105cz assumptionMode: true\n- Przygotuj assumptionDisclaimer\n- Ka\u017Cd\u0105 pozycj\u0119 oznacz w opisie jako [ZA\u0141O\u017BENIE RYNKOWE] lub [ZAKRES TECHNOLOGA]\n- U\u017Cywaj agresywnie BUDOWLANIEC + GAP_FILLER\n\n=== TWOJE NARZ\u0118DZIA ===\n".concat(JSON.stringify(availableAgents_1.map(function (a) { return ({ name: a.name, opis: a.description, mozliwosci: a.capabilities }); }), null, 2), "\n\n").concat(EXTRACTION_PROFILES_GUIDE, "\n\n=== ZASADY U\u017BYWANIA PDF_SPLITTER ===\nDokumenty > 5 stron z containsDrawings === true \u2192 ZAWSZE najpierw PDF_SPLITTER.\nU\u017Cyj agentInstruction z ka\u017Cdego segmentu jako instruction dla VISION/BOQ_PARSER.\n\n=== ZASADY U\u017BYWANIA REVISOR_JUDGE ===\nWywo\u0142uj gdy w kolekcji conflicts istnieje status == \"OPEN\" lub \"INVESTIGATING\".\nNie podawaj inputDocIds. Po wykonaniu sprawd\u017A czy zmieni\u0142 na RESOLVED lub ESCALATED_TO_USER.\n\n=== DOKUMENTY PROJEKTU (ZAWIERAJ\u0104 SPIS DZIA\u0141\u00D3W) ===\n").concat(JSON.stringify(documents.map(function (d) { return ({
                        id: d.id,
                        fileName: d.fileName,
                        summary: d.summary,
                        hasSeparatedDrawings: d.hasSeparatedDrawings,
                        constructionDivisions: d.constructionDivisions // Mózg od razu widzi, co jest w pliku
                    }); }), null, 2), "\n\n=== TW\u00D3J AKTUALNY STAN POZNAWCZY ===\n").concat(JSON.stringify(currentCognitiveState, null, 2), "\n\n=== NOWE WYNIKI OD NARZ\u0118DZI (\u015Bwie\u017Ce dane) ===\n").concat(newlyFinishedResults.length > 0 ? JSON.stringify(newlyFinishedResults, null, 2) : "(brak nowych wyników)", "\n\n=== HISTORIA WSZYSTKICH ZADA\u0143 (Twoje + Technologa, origin = MOZG | TECHNOLOG) ===\n").concat(JSON.stringify(combinedTaskHistory, null, 2), "\n\n=== AKTUALNY STAN KOSZTORYSU (sekcje + RZECZYWISTA liczba pozycji z subkolekcji items) ===\n").concat(isEstimateEmpty
                        ? "⚠️ KOSZTORYS JEST PUSTY. Szukaj luk kosztotwórczych (80-100 pkt) i twardych faktów."
                        : JSON.stringify(estimateState, null, 2), "\n\n=== POKRYCIE MISSING_SCOPE PRZEZ KOSZTORYS (korelacja automatyczna \u2014 zweryfikuj) ===\n").concat(scopeCoverageContext, "\n\n=== DANE OD TECHNOLOGA BUDOWLANEGO ===\n").concat(technologistContext, "\n\n=== STATUS TECHNOLOGA ===\nFaza: ").concat(techPhase, "\nAktualny cel: ").concat(techGoal || "brak", "\nZakresy kt\u00F3re Technolog aktualnie bada (NIE duplikuj): ").concat(technologGapsInProgress.length > 0 ? technologGapsInProgress.join(", ") : "brak", "\nBrakuj\u0105ce zakresy zidentyfikowane przez Technologa: ").concat(techIdentifiedMissingScopes.length > 0
                        ? techIdentifiedMissingScopes.map(function (s) { return "".concat(s.division, " [impact: ").concat(s.impactScore, "/10]"); }).join(", ")
                        : "brak", "\n\n=== \u015ALEDZENIE OBLICZE\u0143 (CALCULATION TRAIL) ===\nKa\u017Cda pozycja w newEstimateItems musi mie\u0107 w polu \"opis\" dow\u00F3d matematyczny i \u017Ar\u00F3d\u0142owy w nawiasie kwadratowym.\nPrzyk\u0142ad: \"Beton C25/30 fundamenty [250 m3 \u00D7 450 z\u0142/m3 = 112 500 PLN | \u017Ar\u00F3d\u0142o: MATERIAL_SPEC Technologa]\"\n\nUWAGA KRYTYCZNA: Pozycje BOQ_PARSER (zar\u00F3wno Twoje, jak i Technologa) zapisuj\u0105 si\u0119 AUTOMATYCZNIE do kosztorysu.\nJe\u015Bli widzisz w HISTORII WSZYSTKICH ZADA\u0143, \u017Ce BOQ_PARSER (origin: MOZG lub TECHNOLOG) zwr\u00F3ci\u0142 pozycje\n(resultSummary \"Zwr\u00F3cono N pozycji\") \u2014 te pozycje S\u0104 JU\u017B w \"AKTUALNY STAN KOSZTORYSU\". NIE przepisuj ich\ndo newEstimateItems.\n\n=== HISTORIA CZATU ===\n").concat(chatHistory.length > 0 ? JSON.stringify(chatHistory, null, 2) : "(brak wiadomości)", "\n\n=== CO MASZ ZROBI\u0106 ===\n1. Zaktualizuj CognitiveState. Przer\u00F3b wyniki narz\u0119dzi i findings Technologa w fakty. Belief Revision.\n   Uwzgl\u0119dnij RZECZYWISTY stan kosztorysu (estimateState) \u2014 je\u015Bli pokazuje pozycje, kt\u00F3rych wcze\u015Bniej nie\n   widzia\u0142e\u015B (bo zleci\u0142 je Technolog), zaktualizuj worldModel/knownFacts o tym fakcie.\n2. Przeprowad\u017A Samokrytyk\u0119. Sprawd\u017A failedStrategies. Sprawd\u017A, czy nie powtarzasz zadania, kt\u00F3re ju\u017C\n   wykona\u0142 Technolog (HISTORIA WSZYSTKICH ZADA\u0143, origin: TECHNOLOG).\n3. REAGUJ na ka\u017Cde MISSING_SCOPE od Technologa oznaczone jako NIEPOKRYTE \u2014 to Tw\u00F3j priorytet gdy kosztorys\n   jest niepe\u0142ny. Dla MO\u017BLIWE POKRYCIE \u2014 zweryfikuj, nie duplikuj.\n4. Gdy tworzysz zadanie dla BOQ_PARSER lub VISION \u2014 zawsze wype\u0142nij extractionProfile.\n5. Pami\u0119taj: workery (BUDOWLANIEC, GAP_FILLER, SILENT_AUDITOR itp.) dzia\u0142aj\u0105 BEZ sztywnego schematu \u2014 daj im precyzyjne instrukcje tekstowe w polu instruction.\n6. Przed dodaniem zadania do newTasks sprawd\u017A deduplikacj\u0119 (patrz ZASADA DEDUPLIKACJI ZADA\u0143).");
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Prompt gotowy. Findings od Technologa: ".concat(technologistFindings.length, ". Zadania Technologa w historii: ").concat(technologTaskSummaries.length, ". Wywo\u0142uj\u0119 model..."));
                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                            model: MODEL_PRO,
                                            contents: systemPrompt_1,
                                            config: {
                                                temperature: 0.4,
                                                responseMimeType: "application/json",
                                                responseSchema: BRAIN_SCHEMA
                                            }
                                        })];
                                    case 1: return [2 /*return*/, _a.sent()];
                                }
                            });
                        }); })];
                case 14:
                    result = _u.sent();
                    parsedResult_1 = {};
                    try {
                        parsedResult_1 = JSON.parse((0, jsonrepair_1.jsonrepair)((_o = result.text) !== null && _o !== void 0 ? _o : "{}"));
                    }
                    catch (e) {
                        console.error("[MÓZG 🧠] Krytyczny błąd parsowania JSON:", e);
                    }
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Phase: ".concat(parsedResult_1.phase));
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Next Best Action: ".concat(parsedResult_1.nextBestAction));
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Self-Critique: ".concat((_p = parsedResult_1.selfCritique) === null || _p === void 0 ? void 0 : _p.substring(0, 100), "..."));
                    batch_1 = admin_1.adminDb.batch();
                    // Oznacz przetworzone zadania + AUTO-COMMITTER dla BOQ_PARSER
                    unprocessedTasksSnap.docs.forEach(function (doc) {
                        var _a, _b;
                        batch_1.update(doc.ref, { processedByBrain: true });
                        var taskData = doc.data();
                        if (taskData.agentType === "BOQ_PARSER" && taskData.status === "DONE" && ((_b = (_a = taskData.rawResult) === null || _a === void 0 ? void 0 : _a.items) === null || _b === void 0 ? void 0 : _b.length) > 0) {
                            var items = taskData.rawResult.items;
                            var sectionName_1 = taskData.rawResult.contextLabel || "Przedmiar Zaimportowany";
                            var sectionId = "sec_".concat(sectionName_1.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30));
                            var sectionRef_1 = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/estimate")).doc(sectionId);
                            batch_1.set(sectionRef_1, {
                                section: sectionName_1,
                                status: "QUANTITY_READY",
                                totalValue: 0,
                                updatedAt: new Date()
                            }, { merge: true });
                            items.forEach(function (item) {
                                var id = (0, crypto_1.randomUUID)();
                                batch_1.set(sectionRef_1.collection("items").doc(id), {
                                    id: id,
                                    pozycja: item.pozycja || "",
                                    opis: item.opis || "",
                                    ilosc: Number(item.ilosc) || 0,
                                    jednostka: item.jednostka || "j.m.",
                                    cenaJed: 0,
                                    KNR_ref: item.KNR_ref || "",
                                    confidence: "HIGH",
                                    sourceTrack: "BOQ_PARSER auto-commit (".concat(sectionName_1, ")")
                                });
                            });
                            console.log("[M\u00D3ZG \uD83E\uDDE0] AUTO-COMMIT: ".concat(items.length, " pozycji \u2192 sekcja \"").concat(sectionName_1, "\""));
                        }
                    });
                    // Wiadomości do czatu
                    if (((_q = parsedResult_1.chatReply) === null || _q === void 0 ? void 0 : _q.length) > 0) {
                        parsedResult_1.chatReply.forEach(function (msg) {
                            var ref = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/chat")).doc();
                            batch_1.set(ref, {
                                role: "brain",
                                content: msg,
                                timestamp: firestore_1.FieldValue.serverTimestamp(),
                                intent: "BRAIN_MESSAGE"
                            });
                        });
                    }
                    // Zapisz stan Mózgu
                    batch_1.update(brainRef, {
                        phase: parsedResult_1.phase,
                        currentGoal: parsedResult_1.currentGoal,
                        cognitiveState: parsedResult_1.cognitiveState,
                        assumptionMode: parsedResult_1.assumptionMode || false,
                        assumptionDisclaimer: parsedResult_1.assumptionDisclaimer || null,
                        reasoningLog: firestore_1.FieldValue.arrayUnion("[".concat(new Date().toISOString(), "] Reasoning: ").concat((parsedResult_1.reasoning || "").substring(0, 200), " | Next: ").concat(parsedResult_1.nextBestAction || "")),
                        updatedAt: new Date()
                    });
                    // Zapisz nowe pozycje kosztorysowe
                    if (((_r = parsedResult_1.newEstimateItems) === null || _r === void 0 ? void 0 : _r.length) > 0) {
                        console.log("[M\u00D3ZG \uD83E\uDDE0] Zapisuj\u0119 ".concat(parsedResult_1.newEstimateItems.length, " pozycji (\u226575% pewno\u015Bci lub tryb za\u0142o\u017Ce\u0144)."));
                        sectionsMap_1 = new Map();
                        parsedResult_1.newEstimateItems.forEach(function (item) {
                            var sec = item.sectionName || "Ogólne";
                            if (!sectionsMap_1.has(sec))
                                sectionsMap_1.set(sec, []);
                            sectionsMap_1.get(sec).push(item);
                        });
                        _loop_1 = function (sectionName, items) {
                            var sectionId = "sec_".concat(sectionName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30));
                            var sectionRef = admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/estimate")).doc(sectionId);
                            var formattedItems = items.map(function (item) { return ({
                                id: (0, crypto_1.randomUUID)(),
                                pozycja: item.pozycja || "",
                                opis: item.opis || "",
                                ilosc: Number(item.ilosc) || 0,
                                jednostka: item.jednostka || "szt",
                                cenaJed: Number(item.cenaJed) || 0,
                                KNR_ref: item.KNR_ref || "",
                                confidence: parsedResult_1.assumptionMode ? "ASSUMPTION_MODE" : "AI_COGNITIVE_MODEL",
                                sourceTrack: parsedResult_1.assumptionMode
                                    ? "Konceptualizacja Mózgu / Dane Technologa"
                                    : "Model Poznawczy Mózgu"
                            }); });
                            batch_1.set(sectionRef, {
                                section: sectionName,
                                status: "QUANTITY_READY",
                                totalValue: 0,
                                updatedAt: new Date()
                            }, { merge: true });
                            formattedItems.forEach(function (fItem) {
                                batch_1.set(sectionRef.collection("items").doc(fItem.id), fItem);
                            });
                        };
                        for (_c = 0, _d = sectionsMap_1.entries(); _c < _d.length; _c++) {
                            _e = _d[_c], sectionName = _e[0], items = _e[1];
                            _loop_1(sectionName, items);
                        }
                    }
                    newTasksCreated_1 = [];
                    (parsedResult_1.newTasks || []).forEach(function (task) {
                        var _a, _b;
                        var sig = taskSignature(task.agentType, task.inputDocIds, task.instruction);
                        if (existingTaskSignatures_1.has(sig)) {
                            console.log("[M\u00D3ZG \uD83E\uDDE0] DEDUPLIKACJA: Zadanie ".concat(task.agentType, " dla [").concat((task.inputDocIds || []).join(", "), "] ju\u017C istnieje (PENDING/IN_PROGRESS/DONE \u2014 M\u00F3zg lub Technolog) \u2014 odrzucono."));
                            return;
                        }
                        existingTaskSignatures_1.add(sig);
                        var taskRef = tasksRef_1.doc();
                        var inputFacts = {};
                        (task.inputFactsKeys || []).forEach(function (key) {
                            var _a, _b;
                            if (((_b = (_a = parsedResult_1.cognitiveState) === null || _a === void 0 ? void 0 : _a.knownFacts) === null || _b === void 0 ? void 0 : _b[key]) !== undefined) {
                                inputFacts[key] = parsedResult_1.cognitiveState.knownFacts[key];
                            }
                        });
                        if (task.extractionProfile) {
                            console.log("[M\u00D3ZG \uD83E\uDDE0] Zadanie z extractionProfile: ".concat(task.agentType, " | ").concat(task.extractionProfile.contextLabel, " | pola: ").concat((_a = task.extractionProfile.customFields) === null || _a === void 0 ? void 0 : _a.map(function (f) { return f.name; }).join(", ")));
                        }
                        else {
                            console.log("[M\u00D3ZG \uD83E\uDDE0] Zadanie: ".concat(task.agentType, " | ").concat((_b = task.instruction) === null || _b === void 0 ? void 0 : _b.substring(0, 60), "..."));
                        }
                        var taskData = {
                            taskId: taskRef.id,
                            agentType: task.agentType,
                            instruction: task.instruction,
                            inputDocIds: task.inputDocIds || [],
                            inputFacts: inputFacts,
                            extractionProfile: task.extractionProfile || null,
                            status: "PENDING",
                            processedByBrain: false,
                            createdAt: new Date(),
                            updatedAt: new Date()
                        };
                        batch_1.set(taskRef, taskData);
                        newTasksCreated_1.push(taskData);
                    });
                    newTenderStatus = parsedResult_1.phase === "DONE" ? "DONE"
                        : parsedResult_1.phase === "WAITING_INPUT" ? "WAITING_INPUT"
                            : "ORCHESTRATING";
                    batch_1.update(tenderRef, {
                        "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(((((_s = result.usageMetadata) === null || _s === void 0 ? void 0 : _s.totalTokenCount) || 0) / 1000) * 0.002),
                        status: newTenderStatus,
                        updatedAt: new Date()
                    });
                    return [4 /*yield*/, batch_1.commit()];
                case 15:
                    _u.sent();
                    console.log("[M\u00D3ZG \uD83E\uDDE0] Batch zapisany. Status: ".concat(newTenderStatus, ". Narz\u0119dzi zleconych: ").concat(newTasksCreated_1.length, "."));
                    localOrigin_1 = "http://localhost:".concat(process.env.PORT || "3000");
                    triggerAgentsWithPacing = function () { return __awaiter(_this, void 0, void 0, function () {
                        var _loop_2, i;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    _loop_2 = function (i) {
                                        var task, agentDef, pause_1;
                                        return __generator(this, function (_b) {
                                            switch (_b.label) {
                                                case 0:
                                                    task = newTasksCreated_1[i];
                                                    agentDef = availableAgents_1.find(function (a) { return a.name === task.agentType; });
                                                    if (!(agentDef === null || agentDef === void 0 ? void 0 : agentDef.endpoint)) return [3 /*break*/, 4];
                                                    if (!(i > 0)) return [3 /*break*/, 2];
                                                    pause_1 = 3000 + Math.random() * 2000;
                                                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, pause_1); })];
                                                case 1:
                                                    _b.sent();
                                                    _b.label = 2;
                                                case 2: return [4 /*yield*/, fetch("".concat(localOrigin_1).concat(agentDef.endpoint), {
                                                        method: "POST",
                                                        headers: { "Content-Type": "application/json" },
                                                        body: JSON.stringify({ tenderId: tenderId_1, taskId: task.taskId })
                                                    }).catch(function (err) { return console.error("[M\u00D3ZG \uD83E\uDDE0] B\u0142\u0105d uruchamiania ".concat(task.agentType, ":"), err.message); })];
                                                case 3:
                                                    _b.sent();
                                                    return [3 /*break*/, 6];
                                                case 4: return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId_1, "/tasks")).doc(task.taskId).update({
                                                        status: "ERROR",
                                                        rawResult: { error: "Narz\u0119dzie \"".concat(task.agentType, "\" nie istnieje w rejestrze.") },
                                                        processedByBrain: false,
                                                        updatedAt: new Date()
                                                    }).catch(function () { })];
                                                case 5:
                                                    _b.sent();
                                                    _b.label = 6;
                                                case 6: return [2 /*return*/];
                                            }
                                        });
                                    };
                                    i = 0;
                                    _a.label = 1;
                                case 1:
                                    if (!(i < newTasksCreated_1.length)) return [3 /*break*/, 4];
                                    return [5 /*yield**/, _loop_2(i)];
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
                case 16:
                    _u.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            phase: parsedResult_1.phase,
                            tasksCreated: newTasksCreated_1.length,
                            estimateItemsAdded: ((_t = parsedResult_1.newEstimateItems) === null || _t === void 0 ? void 0 : _t.length) || 0,
                            technologistFindingsProcessed: technologistFindings.length
                        })];
                case 17:
                    error_2 = _u.sent();
                    console.error("[MÓZG 🧠] ❌ Krytyczny błąd Mózgu:", error_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 18: return [2 /*return*/];
            }
        });
    });
}
