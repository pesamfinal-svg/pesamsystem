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
        var text, systemInstruction, prompt_1, response, rawText, parsed, error_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    text = (_b.sent()).text;
                    if (!text || typeof text !== 'string' || !text.trim()) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak tekstu do analizy" }, { status: 400 })];
                    }
                    systemInstruction = "\n            Jeste\u015B bardzo do\u015Bwiadczonym asystentem magazynu budowlanego PESAM.\n            Kierownik budowy wpisa\u0142 jednym ci\u0105giem potoczn\u0105 notatk\u0119 o zwracanych pozosta\u0142o\u015Bciach budowlanych, resztkach, otwartych workach, napocz\u0119tych wiadrach itp.\n            \n            Twoim zadaniem jest przekszta\u0142ci\u0107 t\u0119 notatk\u0119 w ustrukturyzowan\u0105 list\u0119 pozycji:\n            - name: Czytelna, profesjonalna nazwa materia\u0142u (np. \"Cement (otwarty / resztka)\", \"P\u0142yta G-K (regips)\", \"Klej do siatki\", \"G\u0142ad\u017A szpachlowa\").\n            - quantity: Liczba (je\u015Bli np. \"3 worki po po\u0142owie\" to podaj 3 lub oszacowan\u0105 ilo\u015B\u0107, np. 3 z opisem w condition).\n            - unit: Jednostka (np. \"worki\", \"szt.\", \"wiadra\", \"kg\", \"m\u00B2\", \"opak.\").\n            - condition: Stan/stopie\u0144 zu\u017Cycia (np. \"otwarty / ok. 50%\", \"p\u0119kni\u0119ta\", \"resztka na dnie\", \"pe\u0142ne\", \"otwarte\").\n            - isWaste: boolean - czy z opisu ewidentnie wynika, \u017Ce to gruz, \u015Bmieci, \u015Bcinki nie do ponownego u\u017Cycia (np. \"resztki po\u0142amanych p\u0142yt\", \"resztki gruzu\", \"wyschni\u0119ta piana\").\n        ";
                    prompt_1 = "Przeanalizuj poni\u017Csz\u0105 notatk\u0119 kierownika budowy i wyodr\u0119bnij pozycje w formacie JSON:\n\n\"".concat(text.trim(), "\"");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [{ text: prompt_1 }]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: {
                                    type: "OBJECT",
                                    properties: {
                                        items: {
                                            type: "ARRAY",
                                            items: {
                                                type: "OBJECT",
                                                properties: {
                                                    name: { type: "STRING" },
                                                    quantity: { type: "NUMBER" },
                                                    unit: { type: "STRING" },
                                                    condition: { type: "STRING" },
                                                    isWaste: { type: "BOOLEAN" }
                                                },
                                                required: ["name", "quantity", "unit", "condition", "isWaste"]
                                            }
                                        }
                                    },
                                    required: ["items"]
                                }
                            }
                        })];
                case 2:
                    response = _b.sent();
                    rawText = ((_a = response.text) === null || _a === void 0 ? void 0 : _a.trim()) || "{}";
                    parsed = JSON.parse(rawText);
                    return [2 /*return*/, server_1.NextResponse.json({ items: parsed.items || [] })];
                case 3:
                    error_1 = _b.sent();
                    console.error("Błąd podczas parsowania pozostałości budowlanych:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || "Błąd analizy AI" }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
