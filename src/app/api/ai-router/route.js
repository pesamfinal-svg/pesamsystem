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
// src/app/api/ai-router/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
// Pomocnicza funkcja do wyciągania JSONa (zabezpieczenie przed dziwnym formatowaniem AI)
function extractAllJSONObjects(text) {
    var objects = [];
    var depth = 0;
    var startIndex = -1;
    var inString = false;
    var escape = false;
    for (var i = 0; i < text.length; i++) {
        var char = text[i];
        if (inString) {
            if (char === '\\')
                escape = !escape;
            else if (char === '"' && !escape)
                inString = false;
            else
                escape = false;
        }
        else {
            if (char === '"')
                inString = true;
            else if (char === '{') {
                if (depth === 0)
                    startIndex = i;
                depth++;
            }
            else if (char === '}') {
                if (depth > 0) {
                    depth--;
                    if (depth === 0 && startIndex !== -1) {
                        try {
                            objects.push(JSON.parse(text.substring(startIndex, i + 1)));
                        }
                        catch (e) { }
                        startIndex = -1;
                    }
                }
            }
        }
    }
    return objects;
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var currentText, systemInstruction, response, extractedObjects, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    currentText = (_a.sent()).currentText;
                    systemInstruction = "\n            Jeste\u015B g\u0142\u00F3wnym Dyspozytorem (Routerem) w systemie dla kierownik\u00F3w budowy PESAM.\n            Otrzymujesz wiadomo\u015B\u0107 od kierownika i Twoim JEDYNYM zadaniem jest okre\u015Bli\u0107 intencj\u0119 tej wiadomo\u015Bci.\n            Nie udzielasz odpowiedzi na pytanie. Zwracasz tylko odpowiedni\u0105 kategori\u0119.\n\n            ZASADY KLASYFIKACJI:\n            1. \"MATERIALY_ZAKUPY\" - Kierownik chce obliczy\u0107 ilo\u015B\u0107 materia\u0142\u00F3w do zam\u00F3wienia (beton, stal, \u015Bciany G-K, bloczki) LUB chce po prostu wrzuci\u0107 narz\u0119dzia do koszyka (np. \"daj mi 5 m\u0142otk\u00F3w\"). Wszystko co ko\u0144czy si\u0119 fizycznym materia\u0142em / towarem do magazynu.\n            2. \"SPRZET_CZAS\" - Kierownik pyta o czas wykonania jakiej\u015B roboty, wydajno\u015B\u0107 maszyn (np. \"ile czasu zajmie wykop\", \"ile m3 na godzin\u0119 przerzuci koparka\", \"wydajno\u015B\u0107 zag\u0119szczarki\"). Dotyczy to maszynogodzin i harmonogramu. NIE DODAJEMY TEGO DO KOSZYKA.\n            3. \"WIEDZA_OGOLNA\" - Kierownik pyta o porad\u0119 techniczn\u0105 (np. \"w jakiej temperaturze la\u0107 beton\", \"jak g\u0142\u0119boko kopa\u0107 poni\u017Cej strefy przemarzania\"). Brak tu matematyki, czysta teoria.\n            4. \"CHIT_CHAT\" - Przywitania, lu\u017Ana rozmowa (\"Cze\u015B\u0107\", \"W czym mog\u0119 pom\u00F3c\").\n\n            Zwr\u00F3\u0107 DOK\u0141ADNIE JEDEN obiekt JSON w formacie:\n            {\n                \"intent\": \"MATERIALY_ZAKUPY\" | \"SPRZET_CZAS\" | \"WIEDZA_OGOLNA\" | \"CHIT_CHAT\"\n            }\n        ";
                    return [4 /*yield*/, ai.models.generateContent({
                            // Używamy najszybszego, taniego modelu tylko do klasyfikacji tekstu
                            model: 'gemini-2.5-flash-lite',
                            contents: [{ role: 'user', parts: [{ text: currentText || "brak tekstu" }] }],
                            config: { systemInstruction: systemInstruction, temperature: 0.1 }
                        })];
                case 2:
                    response = _a.sent();
                    if (response.text) {
                        extractedObjects = extractAllJSONObjects(response.text);
                        if (extractedObjects.length > 0) {
                            return [2 /*return*/, server_1.NextResponse.json(extractedObjects[extractedObjects.length - 1], { status: 200 })];
                        }
                    }
                    throw new Error("Błąd parsowania odpowiedzi Dyspozytora.");
                case 3:
                    err_1 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
