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
exports.maxDuration = 300;
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
var MODEL_FLASH = "gemini-2.5-flash";
var CALC_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        calculations: {
            type: genai_1.Type.OBJECT,
            description: "Słownik (mapa klucz-wartość) zawierający wyliczone zmienne i ich dokładne wartości liczbowe (np. { totalPowerKwp: 50.4, panelsNeeded: 120, excavationVolumeM3: 4261 }). Nazwy kluczy dobierz dynamicznie w camelCase na podstawie zadania."
        },
        summary: {
            type: genai_1.Type.STRING,
            description: "Opis wykonanych obliczeń wraz ze wzorami matematycznymi i komentarzem inżynieryjnym."
        }
    },
    required: ["calculations", "summary"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData, calcPrompt, calcResult, rawPythonOutput, totalTokensUsed, structurePrompt, structureResult, parsedResult, costUSD, error_1, localOrigin;
        var _a, _b, _c, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    isSuccess = false;
                    _e.label = 1;
                case 1:
                    _e.trys.push([1, 9, 12, 13]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _e.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[MATEMATYK \uD83E\uDDEE] Start. tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak danych" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _e.sent();
                    if (!taskDoc.exists)
                        throw new Error("Zadanie nie istnieje.");
                    taskData = taskDoc.data();
                    if (taskData.status !== "PENDING")
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Zadanie już wykonane." })];
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _e.sent();
                    // KROK 1: Wykonanie kodu Python (BEZ RESPONSE SCHEMA - rozwiązuje to konflikt 400!)
                    console.log("[MATEMATYK 🧮] KROK 1: Uruchamiam piaskownicę Python...");
                    calcPrompt = "\nJeste\u015B Matematykiem i Ekspertem ds. oblicze\u0144 in\u017Cynieryjnych.\nMusisz rozwi\u0105za\u0107 nast\u0119puj\u0105ce zadanie obliczeniowe:\n\nZadanie: ".concat(taskData.instruction, "\n\nDane wej\u015Bciowe ze stanu kognitywnego:\n").concat(JSON.stringify(taskData.inputFacts || {}), "\n\nU\u017Cyj wbudowanego narz\u0119dzia Code Execution (piaskownicy Pythona) aby:\n1. Napisa\u0107 skrypt obliczeniowy rozwi\u0105zuj\u0105cy to zadanie.\n2. Wykona\u0107 go i pobra\u0107 dok\u0142adny, bezb\u0142\u0119dny wynik matematyczny.\n");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: MODEL_FLASH,
                            contents: calcPrompt,
                            config: {
                                tools: [{ codeExecution: {} }], // Aktywujemy Pythona
                                temperature: 0.1
                                // BRAK responseSchema! To eliminuje konflikt chmurowy 400.
                            }
                        })];
                case 5:
                    calcResult = _e.sent();
                    rawPythonOutput = (_a = calcResult.text) !== null && _a !== void 0 ? _a : "";
                    totalTokensUsed = ((_b = calcResult.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                    console.log("[MATEMATYK 🧮] Python zakończył obliczenia.");
                    // KROK 2: Strukturyzacja wyników na JSON (Bez Pythona, ze schematem)
                    console.log("[MATEMATYK 🧮] KROK 2: Porządkowanie wyników obliczeń do JSON...");
                    structurePrompt = "\nNa podstawie poni\u017Cszego wykonanego skryptu i jego wynik\u00F3w, wyodr\u0119bnij surowe zmienne liczbowe i sformatuj je jako p\u0142aski s\u0142ownik JSON (klucz-warto\u015B\u0107), aby M\u00F3zg m\u00F3g\u0142 je bezpo\u015Brednio wczyta\u0107 do swojej bazy znanych fakt\u00F3w (knownFacts).\n\nWyniki Pythona:\n".concat(rawPythonOutput, "\n");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: MODEL_FLASH,
                            contents: structurePrompt,
                            config: {
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: CALC_SCHEMA
                            }
                        })];
                case 6:
                    structureResult = _e.sent();
                    parsedResult = {};
                    try {
                        parsedResult = JSON.parse((0, jsonrepair_1.jsonrepair)((_c = structureResult.text) !== null && _c !== void 0 ? _c : "{}"));
                    }
                    catch (e) {
                        console.error("[MATEMATYK 🧮] Błąd parsowania wyliczeń.");
                    }
                    totalTokensUsed += ((_d = structureResult.usageMetadata) === null || _d === void 0 ? void 0 : _d.totalTokenCount) || 0;
                    return [4 /*yield*/, taskRef.update({
                            status: "DONE",
                            rawResult: parsedResult,
                            processedByBrain: false,
                            costTokens: totalTokensUsed,
                            updatedAt: new Date()
                        })];
                case 7:
                    _e.sent();
                    costUSD = (totalTokensUsed / 1000) * 0.000015;
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({
                            "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costUSD)
                        })];
                case 8:
                    _e.sent();
                    isSuccess = true;
                    console.log("[MATEMATYK 🧮] Obliczenia zakończone sukcesem.");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 9:
                    error_1 = _e.sent();
                    console.error("[MATEMATYK 🧮] ❌ Błąd:", error_1);
                    if (!(tenderId && taskId)) return [3 /*break*/, 11];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR",
                            rawResult: { error: error_1.message },
                            processedByBrain: false,
                            updatedAt: new Date()
                        }).catch(function () { })];
                case 10:
                    _e.sent();
                    _e.label = 11;
                case 11: return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message }, { status: 500 })];
                case 12:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 13: return [2 /*return*/];
            }
        });
    });
}
