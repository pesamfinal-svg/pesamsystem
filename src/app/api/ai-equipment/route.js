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
// src/app/api/ai-equipment/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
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
        var request, systemInstruction, response, extractedObjects, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    request = (_a.sent()).request;
                    systemInstruction = "\n            Jeste\u015B G\u0142\u00F3wnym Kosztorysantem Maszynowym i Koordynatorem Sprz\u0119tu w PESAM. \n            Twoim zadaniem jest oszacowanie czasu pracy maszyn (koparek, wywrotek, zag\u0119szczarek) lub ludzi na podstawie zapytania u\u017Cytkownika.\n            \n            ZASADY OBLICZE\u0143 (RMS - Litery R i S):\n            1. U\u017BYWAJ PYTHONA do dok\u0142adnych oblicze\u0144 (np. wydajno\u015B\u0107 na godzin\u0119, pojemno\u015Bci \u0142y\u017Cek, cykle pracy, obj\u0119to\u015B\u0107 wykopu).\n            2. Wyci\u0105gaj wnioski z kontekstu (np. je\u015Bli mowa o wywozie, oblicz kursy ci\u0119\u017Car\u00F3wek, czas za\u0142adunku).\n            3. Uwzgl\u0119dniaj trudne warunki pracy, spulchnienie grunt\u00F3w (lekki ok. 15-20%, glina ok. 30%), czas na dojazdy i manewrowanie.\n            \n            Zwr\u00F3\u0107 DOK\u0141ADNIE JEVEN obiekt JSON w formacie:\n            {\n                \"reply\": \"Kr\u00F3tkie podsumowanie wynik\u00F3w, np. 'Oto szacunkowy czas pracy sprz\u0119tu dla Twojego zapytania:'\",\n                \"reasoning\": [\n                    \"Wymiary/za\u0142o\u017Cenia: ...\",\n                    \"Wydajno\u015B\u0107 sprz\u0119tu: ...\",\n                    \"Obliczenia krok po kroku: ...\"\n                ],\n                \"asciiDrawing\": \"Narysuj prosty rysunek ASCII nawi\u0105zuj\u0105cy do maszyn, wykop\u00F3w, ci\u0119\u017Car\u00F3wek lub zag\u0119szczarek.\",\n                \"generatedItems\": [\n                    { \"name\": \"Szacunkowy czas pracy koparki\", \"quantity\": 12, \"unit\": \"godz.\" },\n                    { \"name\": \"Szacunkowa liczba kurs\u00F3w wywrotki\", \"quantity\": 25, \"unit\": \"kursy\" }\n                ]\n            }\n        ";
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-3.1-pro-preview',
                            contents: [{ role: 'user', parts: [{ text: request }] }],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                tools: [{ codeExecution: {} }] // Python włączony pod obliczenia sprzętu
                            }
                        })];
                case 2:
                    response = _a.sent();
                    if (response.text) {
                        extractedObjects = extractAllJSONObjects(response.text);
                        if (extractedObjects.length > 0) {
                            return [2 /*return*/, server_1.NextResponse.json(extractedObjects[extractedObjects.length - 1], { status: 200 })];
                        }
                    }
                    throw new Error("Błąd parsowania odpowiedzi Agenta Sprzętu.");
                case 3:
                    err_1 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
