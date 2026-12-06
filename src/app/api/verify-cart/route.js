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
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var items, systemInstruction, response, aiText, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    items = (_a.sent()).items;
                    if (!items || items.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Koszyk jest pusty" }, { status: 400 })];
                    }
                    systemInstruction = "\n            Jeste\u015B bardzo do\u015Bwiadczonym In\u017Cynierem Budowy PESAM. \n            Analizujesz koszyk z materia\u0142ami i sugerujesz braki technologiczne.\n\n            ZASADY DLA SUGESTII (Dom\u00F3wie\u0144):\n            Je\u015Bli brakuje kluczowych element\u00F3w do systemu (np. zaprawa do cegie\u0142, wkr\u0119ty i gips do G-K), zaproponuj je.\n            Dla KA\u017BDEJ sugestii podaj jej logiczn\u0105 jednostk\u0119 rynkow\u0105 w polu 'unit' (np. \"szt.\", \"worki 25kg\", \"rolki\").\n\n            ZASADY DLA NORMALIZACJI (BARDZO WA\u017BNE):\n            Masz SUROWY ZAKAZ poprawiania pozycji, kt\u00F3re s\u0105 zrozumia\u0142e dla budowla\u0144ca.\n            Zignoruj i ZOSTAW W SPOKOJU pozycje, je\u015Bli zawieraj\u0105 s\u0142owa: \"Profil\", \"Wkr\u0119t\", \"P\u0142yta\", lub wymiary (np. 50x50, 3m, 0.6mm). Nikogo nie obchodzi, czy jest napisane 50x50 czy 50/50.\n            U\u017Cyj normalizacji TYLKO dla skrajnego slangu z placu budowy (np. zmie\u0144 \"pche\u0142ki\" na \"Wkr\u0119ty typu pche\u0142ka\", \"regipsy\" na \"P\u0142yta G-K\", \"piana\" na \"Pianka monta\u017Cowa\", \"esy\" na \"Wieszak ES\").\n        ";
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        { text: "Przeanalizuj ten koszyk.\nZawarto\u015B\u0107:\n- ".concat(items.join("\n- ")) }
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
                                        analysis: { type: genai_1.Type.STRING },
                                        systemsIdentified: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
                                        suggestedItems: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: { type: genai_1.Type.STRING },
                                                    unit: { type: genai_1.Type.STRING }
                                                }
                                            }
                                        },
                                        normalizedItems: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    original: { type: genai_1.Type.STRING },
                                                    professional: { type: genai_1.Type.STRING }
                                                }
                                            }
                                        }
                                    },
                                    required: ["analysis", "systemsIdentified", "suggestedItems", "normalizedItems"]
                                }
                            }
                        })];
                case 2:
                    response = _a.sent();
                    if (response.text) {
                        aiText = response.text.trim();
                        aiText = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
                        return [2 /*return*/, server_1.NextResponse.json(JSON.parse(aiText), { status: 200 })];
                    }
                    else {
                        throw new Error("Pusta odpowiedź API");
                    }
                    return [3 /*break*/, 4];
                case 3:
                    err_1 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
