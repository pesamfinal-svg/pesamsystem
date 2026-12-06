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
exports.POST = POST;
// src/app/api/claims-ai/route.ts
var server_1 = require("next/server");
var vertexai_1 = require("@google-cloud/vertexai");
// FUNKCJA POMOCNICZA: Pobiera publiczny URL obrazka, zamienia na base64 i ustala poprawny mimeType
// To jest najbezpieczniejszy sposób przekazywania obrazów do Vertex AI, omijający błędy 500 związane z uprawnieniami i GCS.
function fetchImageAsBase64(url) {
    return __awaiter(this, void 0, void 0, function () {
        var response, arrayBuffer, buffer, mimeType, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, fetch(url)];
                case 1:
                    response = _a.sent();
                    if (!response.ok)
                        throw new Error("HTTP error! status: ".concat(response.status));
                    return [4 /*yield*/, response.arrayBuffer()];
                case 2:
                    arrayBuffer = _a.sent();
                    buffer = Buffer.from(arrayBuffer);
                    mimeType = response.headers.get('content-type') || 'image/jpeg';
                    return [2 /*return*/, {
                            inlineData: {
                                data: buffer.toString('base64'),
                                mimeType: mimeType
                            }
                        }];
                case 3:
                    error_1 = _a.sent();
                    console.error("B\u0142\u0105d pobierania zdj\u0119cia (".concat(url, "):"), error_1);
                    return [2 /*return*/, null];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var payload, inventoryName, inventoryNumber, siteName, warehouseSummary, evidencePhotos, messages, isInitial, vertexAI, model, promptParts_1, imageParts, result_1, response_1, text_1, formattedHistory, analysisPrompt, result, response, text, error_2;
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
        return __generator(this, function (_l) {
            switch (_l.label) {
                case 0:
                    _l.trys.push([0, 9, , 10]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    payload = _l.sent();
                    inventoryName = payload.inventoryName, inventoryNumber = payload.inventoryNumber, siteName = payload.siteName, warehouseSummary = payload.warehouseSummary, evidencePhotos = payload.evidencePhotos, messages = payload.messages, isInitial = payload.isInitial;
                    vertexAI = new vertexai_1.VertexAI({
                        project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
                        location: 'europe-west1'
                    });
                    model = vertexAI.getGenerativeModel({
                        model: 'gemini-2.5-pro',
                        systemInstruction: {
                            role: 'system',
                            parts: [{
                                    text: "Jeste\u015B Asystentem CLS AI i doradc\u0105 Dyrektora. Twoim zadaniem jest podpowiadanie Dyrektorowi trafnych pyta\u0144 pomocniczych do zadania Kierownikowi budowy na czacie w celu doprecyzowania okoliczno\u015Bci. Kr\u00F3tko, konkretnie, w formie listy pyta\u0144."
                                }]
                        }
                    });
                    if (!isInitial) return [3 /*break*/, 6];
                    promptParts_1 = [
                        {
                            text: "\n                Jeste\u015B asystentem Dyrektora. Otwieracie now\u0105 spraw\u0119 dotycz\u0105c\u0105 zniszczonego sprz\u0119tu.\n                \n                AKTA SPRAWY:\n                - Sprz\u0119t: ".concat(inventoryName, " (Nr: ").concat(inventoryNumber, ")\n                - Budowa: ").concat(siteName, "\n                - Raport magazynu: ").concat(warehouseSummary, "\n                \n                ZADANIE:\n                Na podstawie raportu magazynu i ewentualnych zdj\u0119\u0107, zaproponuj 3 kr\u00F3tkie, ostre pytania, kt\u00F3re Dyrektor powinien zada\u0107 kierownikowi budowy, aby poci\u0105gn\u0105\u0107 go za j\u0119zyk.\n                Zwr\u00F3\u0107 TYLKO pytania. Ka\u017Cde pytanie w osobnej linii, poprzedzone numerem. \u017Badnych wst\u0119p\u00F3w, powita\u0144 ani elaborat\u00F3w.\n                ")
                        }
                    ];
                    if (!(evidencePhotos && Array.isArray(evidencePhotos) && evidencePhotos.length > 0)) return [3 /*break*/, 3];
                    return [4 /*yield*/, Promise.all(evidencePhotos.map(function (url) { return fetchImageAsBase64(url); }))];
                case 2:
                    imageParts = _l.sent();
                    imageParts.forEach(function (part) {
                        if (part)
                            promptParts_1.push(part);
                    });
                    _l.label = 3;
                case 3: return [4 /*yield*/, model.generateContent({ contents: [{ role: 'user', parts: promptParts_1 }] })];
                case 4:
                    result_1 = _l.sent();
                    return [4 /*yield*/, result_1.response];
                case 5:
                    response_1 = _l.sent();
                    text_1 = ((_e = (_d = (_c = (_b = (_a = response_1.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || "Błąd generowania odpowiedzi.";
                    return [2 /*return*/, server_1.NextResponse.json({ reply: text_1 })];
                case 6:
                    formattedHistory = (messages || []).map(function (m) {
                        return "[".concat(m.senderRole, "] ").concat(m.senderName, ": ").concat(m.text);
                    }).join("\n\n");
                    analysisPrompt = "\n        Dzia\u0142asz jako inteligentny doradca Dyrektora w systemie PESAM. \n        Analizujesz trwaj\u0105c\u0105 w\u0142a\u015Bnie wymian\u0119 wiadomo\u015Bci (czat) pomi\u0119dzy Kierownikiem a Dyrekcj\u0105/Magazynem.\n        \n        KONTEKST (Co ustali\u0142 magazyn): ".concat(warehouseSummary, "\n        \n        HISTORIA CZATU:\n        ").concat(formattedHistory, "\n\n        TWOJE ZADANIE:\n        Na podstawie tego co ju\u017C zosta\u0142o powiedziane wy\u017Cej, zaproponuj Dyrektorowi 2-3 kr\u00F3tkie, naturalne i dociekliwe pytania, kt\u00F3re mo\u017Ce teraz zada\u0107 Kierownikowi, aby wyci\u0105gn\u0105\u0107 wi\u0119cej informacji lub obna\u017Cy\u0107 b\u0142\u0119dy w eksploatacji.\n        \n        WYTYCZNE:\n        - NIE pisz elaborat\u00F3w ani oficjalnych wezwa\u0144.\n        - Zachowuj si\u0119 jak podpowiadacz (tak jak Tryb AI w wyszukiwarce Google).\n        - Zwr\u00F3\u0107 wynik jako prost\u0105 list\u0119 wypunktowan\u0105 z numerami (1., 2. itd.) na pocz\u0105tku linii (bez zb\u0119dnych wst\u0119p\u00F3w i list\u00F3w do kogokolwiek).\n        ");
                    return [4 /*yield*/, model.generateContent(analysisPrompt)];
                case 7:
                    result = _l.sent();
                    return [4 /*yield*/, result.response];
                case 8:
                    response = _l.sent();
                    text = ((_k = (_j = (_h = (_g = (_f = response.candidates) === null || _f === void 0 ? void 0 : _f[0]) === null || _g === void 0 ? void 0 : _g.content) === null || _h === void 0 ? void 0 : _h.parts) === null || _j === void 0 ? void 0 : _j[0]) === null || _k === void 0 ? void 0 : _k.text) || "Brak odpowiedzi AI.";
                    return [2 /*return*/, server_1.NextResponse.json({ reply: text })];
                case 9:
                    error_2 = _l.sent();
                    console.error("--- Błąd Vertex AI Detail ---");
                    console.error(error_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message || "Błąd wewnętrzny Vertex AI" }, { status: 500 })];
                case 10: return [2 /*return*/];
            }
        });
    });
}
