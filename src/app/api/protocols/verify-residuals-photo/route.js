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
        var _a, photoBase64, _b, mimeType, _c, residualNotes, _d, declaredItems, cleanBase64, systemInstruction, promptText, response, rawText, parsed, error_1;
        var _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    _f.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    _a = _f.sent(), photoBase64 = _a.photoBase64, _b = _a.mimeType, mimeType = _b === void 0 ? 'image/jpeg' : _b, _c = _a.residualNotes, residualNotes = _c === void 0 ? '' : _c, _d = _a.declaredItems, declaredItems = _d === void 0 ? [] : _d;
                    if (!photoBase64) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak zdjęcia do weryfikacji" }, { status: 400 })];
                    }
                    cleanBase64 = photoBase64.includes(',') ? photoBase64.split(',')[1] : photoBase64;
                    systemInstruction = "\n            Jeste\u015B rzetelnym, technicznym audytorem i rzeczoznawc\u0105 magazynu budowlanego PESAM.\n            Twoim celem jest obiektywne por\u00F3wnanie zdj\u0119cia z paki samochodu dostawczego lub palety zadeklarowanego zwrotu z deklaracj\u0105 tekstow\u0105 kierownika budowy.\n            \n            Kierownik zg\u0142asza zwrot pozosta\u0142o\u015Bci materia\u0142owych i sprz\u0119tu.\n            Musisz ustali\u0107:\n            1. Czy to, co wida\u0107 na zdj\u0119ciu, odpowiada temu, co wpisa\u0142 kierownik?\n            2. Czy wida\u0107 ewidentne braki (np. zg\u0142oszono 4 worki, a na zdj\u0119ciu le\u017C\u0105 tylko 2)?\n            3. Czy wida\u0107 przedmioty uszkodzone, zanieczyszczone, odpady lub \u015Bmieci?\n            4. Werdykt:\n               - \"ZGODNE\": stan wizualny z grubsza pokrywa si\u0119 ze zg\u0142oszeniem.\n               - \"ROZBIE\u017BNO\u015ACI\": ewidentny brak deklarowanych materia\u0142\u00F3w lub zupe\u0142nie inne przedmioty.\n               - \"UWAGI\": materia\u0142y widoczne, ale np. w z\u0142ym stanie, otwarte, niekompletne lub trudne do precyzyjnego policzenia ze zdj\u0119cia.\n        ";
                    promptText = "\nZbadaj to zdj\u0119cie i por\u00F3wnaj z deklaracj\u0105 kierownika budowy:\n\nNOTATKA KIEROWNIKA O POZOSTA\u0141O\u015ACIACH:\n\"".concat(residualNotes || 'Brak wpisanej notatki', "\"\n\n").concat(declaredItems && declaredItems.length > 0 ? "POZOSTA\u0141E POZYCJE PROTOKO\u0141U:\n- ".concat(declaredItems.join('\n- ')) : '', "\n\nPodaj werdykt, podsumowanie (2-3 konkretne zdania po polsku), list\u0119 rozpoznanych na zdj\u0119ciu materia\u0142\u00F3w/obiekt\u00F3w oraz zalecenie dla magazyniera odbieraj\u0105cego dostaw\u0119.\n        ").trim();
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            inlineData: {
                                                mimeType: mimeType,
                                                data: cleanBase64
                                            }
                                        },
                                        { text: promptText }
                                    ]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: {
                                    type: "OBJECT",
                                    properties: {
                                        verdict: {
                                            type: "STRING",
                                            description: "Wartość: 'ZGODNE', 'ROZBIEŻNOŚCI' lub 'UWAGI'"
                                        },
                                        summary: {
                                            type: "STRING",
                                            description: "Zwięzłe, rzeczowe podsumowanie po polsku opisujące zgodność zdjęcia z deklaracją"
                                        },
                                        detectedItems: {
                                            type: "ARRAY",
                                            items: { type: "STRING" },
                                            description: "Lista przedmiotów/materiałów zauważonych na zdjęciu"
                                        },
                                        recommendations: {
                                            type: "STRING",
                                            description: "Krótka wskazówka dla magazyniera przy odbiorze (np. 'Przelicz worki, sprawdź czy wiadro nie jest puste')"
                                        }
                                    },
                                    required: ["verdict", "summary", "detectedItems", "recommendations"]
                                }
                            }
                        })];
                case 2:
                    response = _f.sent();
                    rawText = ((_e = response.text) === null || _e === void 0 ? void 0 : _e.trim()) || "{}";
                    parsed = JSON.parse(rawText);
                    return [2 /*return*/, server_1.NextResponse.json(parsed)];
                case 3:
                    error_1 = _f.sent();
                    console.error("Błąd podczas weryfikacji zdjęcia przez AI:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || "Błąd analizy obrazu" }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
