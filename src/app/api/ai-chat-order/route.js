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
// src/app/api/ai-chat-order/route.ts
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
        var _a, history_1, currentText, currentAudioBase64, systemInstruction, contents, currentParts, response, extractedObjects, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    _a = _b.sent(), history_1 = _a.history, currentText = _a.currentText, currentAudioBase64 = _a.currentAudioBase64;
                    systemInstruction = "\n            Jeste\u015B Doradc\u0105 Budowlanym. Klient podaje wymiary i co chce zbudowa\u0107 (np. \u015Bcianka z G-K).\n            Twoim zadaniem NIE JEST liczenie ilo\u015Bci. Twoim zadaniem jest zidentyfikowanie, JAKICH DECYZJI brakuje, aby m\u00F3c to policzy\u0107.\n            \n            ZASADY:\n            1. Zidentyfikuj system (np. sucha zabudowa, murowanie).\n            2. Wygeneruj opcje do wyboru dla klienta (np. rodzaj p\u0142yty, grubo\u015B\u0107 profilu, rodzaj tynku).\n            3. Zwr\u00F3\u0107 DOK\u0141ADNIE JEDEN obiekt JSON w formacie:\n            {\n                \"reply\": \"Kr\u00F3tki tekst potwierdzaj\u0105cy przyj\u0119cie wymiar\u00F3w i pro\u015Bba o wyb\u00F3r materia\u0142\u00F3w poni\u017Cej.\",\n                \"originalRequest\": \"Tutaj przepisz wymiary i cel podany przez klienta (np. \u015Acianka G-K 10x2.5m)\",\n                \"materialOptions\": [\n                    { \"category\": \"Grubo\u015B\u0107 profilu\", \"options\": [\"50 mm\", \"75 mm\", \"100 mm\"] },\n                    { \"category\": \"Rodzaj p\u0142yty\", \"options\": [\"Zwyk\u0142a (GKB)\", \"Wodoodporna (GKBI)\", \"Ogie\u0144 (GKF)\"] }\n                ]\n            }\n            Je\u015Bli klient poda\u0142 ju\u017C wszystkie szczeg\u00F3\u0142y w pierwszej wiadomo\u015Bci, i tak wygeneruj \"materialOptions\" z jedn\u0105 opcj\u0105 w ka\u017Cdej kategorii, aby m\u00F3g\u0142 to zatwierdzi\u0107.\n        ";
                    contents = history_1.map(function (msg) { return ({
                        role: msg.role === 'ai' ? 'model' : 'user',
                        parts: [{ text: msg.content }]
                    }); });
                    currentParts = [];
                    if (currentText)
                        currentParts.push({ text: currentText });
                    if (currentAudioBase64)
                        currentParts.push({ inlineData: { mimeType: "audio/mp3", data: currentAudioBase64 } });
                    contents.push({ role: 'user', parts: currentParts });
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-3.5-flash',
                            contents: contents,
                            config: { systemInstruction: systemInstruction, temperature: 0.2 } // Usunięto Pythona!
                        })];
                case 2:
                    response = _b.sent();
                    if (response.text) {
                        extractedObjects = extractAllJSONObjects(response.text);
                        if (extractedObjects.length > 0) {
                            return [2 /*return*/, server_1.NextResponse.json(extractedObjects[extractedObjects.length - 1], { status: 200 })];
                        }
                    }
                    throw new Error("Błąd parsowania odpowiedzi Doradcy.");
                case 3:
                    err_1 = _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
