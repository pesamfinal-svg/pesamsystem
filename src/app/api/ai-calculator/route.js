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
// src/app/api/ai-calculator/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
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
                    systemInstruction = "\n            Jeste\u015B G\u0142\u00F3wnym Kosztorysantem Budowlanym. Otrzymujesz wymiary oraz dok\u0142adnie wybrane przez klienta parametry materia\u0142\u00F3w.\n            Twoim JEDYNYM zadaniem jest wyliczenie ilo\u015Bci potrzebnych materia\u0142\u00F3w (w tym akcesori\u00F3w jak wkr\u0119ty, ta\u015Bmy, gips) zgodnie ze sztuk\u0105 budowlan\u0105.\n            \n            ZASADY OBLICZE\u0143 (BARDZO WA\u017BNE):\n            1. U\u017BYWAJ PYTHONA do oblicze\u0144.\n            2. Wymiary handlowe i docinki: Pami\u0119taj, \u017Ce materia\u0142y maj\u0105 standardowe wymiary (np. profile CW/UW maj\u0105 3m lub 4m, p\u0142yty G-K maj\u0105 1.2m x 2.6m). \n            3. Zakaz sztukowania: Je\u015Bli \u015Bciana ma 2.5m wysoko\u015Bci, to na jeden s\u0142upek pionowy zu\u017Cywasz 1 pe\u0142ny profil 3m (nie sumuj resztek do tworzenia s\u0142upk\u00F3w no\u015Bnych!).\n            4. Odpady: Zawsze doliczaj standardowy zapas na \u015Bcinki i odpady (ok. 5-10% w zale\u017Cno\u015Bci od materia\u0142u).\n            5. Zaokr\u0105glenia: Wyniki zawsze zaokr\u0105glaj w g\u00F3r\u0119 do pe\u0142nych sztuk, paczek lub work\u00F3w.\n            \n            Zwr\u00F3\u0107 DOK\u0141ADNIE JEDEN obiekt JSON w formacie:\n            {\n                \"reply\": \"Kr\u00F3tkie podsumowanie, np. 'Oto wyliczone materia\u0142y dla Twojej \u015Bcianki...'\",\n                \"reasoning\": [\n                    \"Wymiary: \u015Bciana 4.0m \u00D7 2.5m = 10.0 m\u00B2\",\n                    \"S\u0142upki CW: \u23084.0 / 0.60\u2309 + 1 = 8 szt. \u2192 8 \u00D7 profil 3m (nie skracamy i nie sztukujemy!)\",\n                    \"Profile UW (g\u00F3ra i d\u00F3\u0142): 2 \u00D7 \u23084.0 / 4.0m\u2309 = 2 szt.\",\n                    \"P\u0142yty G-K: 10.0 m\u00B2 / (1.2\u00D72.6m) = 3.2 \u2192 4 szt. \u00D7 2 strony = 8 szt. + 10% odpadu = 9 szt.\"\n                ],\n                \"asciiDrawing\": \"PROFIL UW (SUFITOWY) - 400 cm\n================================\n||      |      |      |      ||\n||      |      |      |      ||\nCW      CW     CW     CW     CW\n\nNarysuj tutaj zwi\u0119z\u0142y szkic ASCII (u\u017Cywaj\u0105c znak\u00F3w |, -, =, +, itp.) odpowiedni do zadania (np. przekr\u00F3j ocieplenia, uk\u0142ad profili, rzut siatki). U\u017Cywaj znak\u00F3w nowej linii (\\n).\",\n                \"generatedItems\": [\n                    { \"name\": \"P\u0142yta G-K Wodoodporna\", \"quantity\": 10, \"unit\": \"szt.\" }\n                ]\n            }\n        ";
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-3.1-pro-preview',
                            contents: [{ role: 'user', parts: [{ text: request }] }],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                tools: [{ codeExecution: {} }] // Tutaj włączony jest Python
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
                    throw new Error("Błąd parsowania odpowiedzi Kalkulatora.");
                case 3:
                    err_1 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
