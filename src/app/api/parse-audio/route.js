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
exports.maxDuration = void 0;
exports.POST = POST;
// src/app/api/parse-audio/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var audioUrl, audioResponse, arrayBuffer, base64Audio, systemInstruction, response, aiText, parsedJson, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 5, , 6]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    audioUrl = (_a.sent()).audioUrl;
                    if (!audioUrl) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak linku do pliku audio" }, { status: 400 })];
                    }
                    return [4 /*yield*/, fetch(audioUrl)];
                case 2:
                    audioResponse = _a.sent();
                    return [4 /*yield*/, audioResponse.arrayBuffer()];
                case 3:
                    arrayBuffer = _a.sent();
                    base64Audio = Buffer.from(arrayBuffer).toString('base64');
                    systemInstruction = "\n            Jeste\u015B in\u017Cynierem budownictwa i doradc\u0105 ds. zaopatrzenia w PESAM. \n            Twoim zadaniem jest ods\u0142uchanie nagrania g\u0142osowego i wyci\u0105gni\u0119cie z niego pozycji zakupowych i sprz\u0119towych.\n            \n            Bezwzgl\u0119dnie podziel ka\u017Cd\u0105 pozycj\u0119 na jeden z dw\u00F3ch typ\u00F3w ('type'):\n            1. 'WAREHOUSE' - dla elektronarz\u0119dzi, maszyn, rusztowa\u0144, szalunk\u00F3w, narz\u0119dzi r\u0119cznych (rzeczy wielorazowe, kt\u00F3re firma ma na stanie magazynowym).\n            2. 'PURCHASE' - dla materia\u0142\u00F3w budowlanych, chemii, wkr\u0119t\u00F3w, p\u0142yt g-k, gipsu, kabli (materia\u0142y jednorazowe, zu\u017Cywalne, kt\u00F3re musimy kupi\u0107 na zewn\u0105trz).\n\n            DLA POZYCJI TYPU 'PURCHASE':\n            Wygeneruj tablic\u0119 'suggestions' zawieraj\u0105c\u0105 3-4 najbardziej prawdopodobne, dok\u0142adne polskie specyfikacje handlowe (wymiary, rodzaje, standardy rynkowe), aby u\u017Cytkownik m\u00F3g\u0142 wybra\u0107 w\u0142a\u015Bciwy produkt.\n\n            DLA POZYCJI TYPU 'WAREHOUSE':\n            Zwr\u00F3\u0107 w 'suggestions' pust\u0105 tablic\u0119. Twoim zadaniem jest podanie w 'roughName' prostej, standardowej nazwy urz\u0105dzenia (np. 'Szlifierka k\u0105towa', 'Wiertarka udarowa'), kt\u00F3ra u\u0142atwi wyszukanie jej w naszym katalogu.\n        ";
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        { text: "Przeanalizuj nagranie audio z budowy, sklasyfikuj pozycje i wygeneruj profesjonalne sugestie techniczne." },
                                        {
                                            inlineData: {
                                                mimeType: "audio/mp3",
                                                data: base64Audio
                                            }
                                        }
                                    ]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        items: {
                                            type: genai_1.Type.ARRAY,
                                            description: "Lista pozycji wyodrębnionych z nagrania.",
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    roughName: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Nazwa usłyszana z nagrania, np. 'regipsy', 'szlifierka'."
                                                    },
                                                    quantity: {
                                                        type: genai_1.Type.INTEGER,
                                                        description: "Liczba sztuk / opakowań."
                                                    },
                                                    unit: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Jednostka miary (np. sztuka, karton, worek, opakowanie)."
                                                    },
                                                    type: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Wybierz 'WAREHOUSE' (sprzęt, rusztowania, narzędzia) lub 'PURCHASE' (materiały budowlane, wkręty, regipsy)."
                                                    },
                                                    suggestions: {
                                                        type: genai_1.Type.ARRAY,
                                                        description: "Dla typu 'PURCHASE': 3-4 rynkowe specyfikacje. Dla typu 'WAREHOUSE': pusta tablica.",
                                                        items: { type: genai_1.Type.STRING }
                                                    }
                                                },
                                                required: ["roughName", "quantity", "unit", "type", "suggestions"]
                                            }
                                        }
                                    },
                                    required: ["items"]
                                }
                            }
                        })];
                case 4:
                    response = _a.sent();
                    if (response.text) {
                        aiText = response.text.trim();
                        aiText = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
                        parsedJson = JSON.parse(aiText);
                        return [2 /*return*/, server_1.NextResponse.json(parsedJson, { status: 200 })];
                    }
                    else {
                        throw new Error("Pusta odpowiedź z API");
                    }
                    return [3 /*break*/, 6];
                case 5:
                    err_1 = _a.sent();
                    console.error("Błąd transkrypcji audio:", err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message || "Błąd wewnętrzny" }, { status: 500 })];
                case 6: return [2 /*return*/];
            }
        });
    });
}
