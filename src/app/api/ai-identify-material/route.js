"use strict";
// src/app/api/ai-identify-material/route.ts
// =============================================================================
// PESAM — AI Scan & Identify
// Rozpoznaje materiały budowlane ze zdjęć za pomocą Gemini Vision
// =============================================================================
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
var jsonrepair_1 = require("jsonrepair");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 30;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, imageBase64, hint, base64Data, mimeType, systemInstruction, userText, response, rawText, parsed, VALID_CATEGORIES, VALID_UNITS, result, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _b.sent();
                    _a = body, imageBase64 = _a.imageBase64, hint = _a.hint;
                    if (!imageBase64) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak zdjęcia (imageBase64)' }, { status: 400 })];
                    }
                    base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
                    mimeType = imageBase64.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
                    systemInstruction = "Jeste\u015B ekspertem od materia\u0142\u00F3w budowlanych pracuj\u0105cym w polskiej firmie budowlanej PESAM.\nTwoje zadanie: rozpozna\u0107 materia\u0142 budowlany ze zdj\u0119cia i zwr\u00F3ci\u0107 dane w formacie JSON.\n\nDost\u0119pne kategorie (zwr\u00F3\u0107 DOK\u0141ADNIE jedn\u0105 z tych warto\u015Bci w polu \"category\"):\n- pustaki (bloczki betonowe, pustaki, ceg\u0142y, termoizolacyjne)\n- kable-elektryka (kable, przewody, rury elektryczne, listwy)\n- szalunki (deski szalunkowe, stemple, st\u0119\u017Cenia)\n- stal-ogrodzenia (bednarka, pr\u0119ty, siatka, stal, ogrodzenia)\n- kanalizacja-odwodnienia (rury PVC, studzienki, kszta\u0142tki kanalizacyjne)\n- farby-chemia (farby, impregnat, emulsja, lakiery, \u015Brodki chemiczne)\n- pianki-silikony (pianka monta\u017Cowa, silikon, uszczelniacz)\n- kleje (klej do p\u0142ytek, klej budowlany, zaprawa klejowa)\n- plyty-gk (p\u0142yty gipsowo-kartonowe, sufit podwieszany, profile)\n- gipsy-gladzie (gips, g\u0142ad\u017A, tynk gipsowy, szpachla)\n- izolacje-folie (we\u0142na mineralna, styropian, folia budowlana, membrana)\n- inne (je\u015Bli nie pasuje do \u017Cadnej z powy\u017Cszych)\n\nDost\u0119pne jednostki (zwr\u00F3\u0107 DOK\u0141ADNIE jedn\u0105): szt., worki, rolki, kr\u0105g, mb, m2, op., kg, litry, paleta\n\nOdpowiedz WY\u0141\u0104CZNIE poprawnym JSON-em bez \u017Cadnych komentarzy ani markdown:\n{\n  \"name\": \"Pe\u0142na nazwa materia\u0142u np. Bloczek betonowy 590x120x239\",\n  \"category\": \"pustaki\",\n  \"unit\": \"szt.\",\n  \"confidence\": 0.85,\n  \"description\": \"Kr\u00F3tki opis (1-2 zdania) co to jest i do czego s\u0142u\u017Cy\",\n  \"additionalInfo\": \"Ewentualne uwagi o stanie, ilo\u015Bci widocznej na zdj\u0119ciu, przybli\u017Conym rozmiarze itp.\"\n}";
                    userText = hint
                        ? "Rozpoznaj ten materia\u0142 budowlany. Dodatkowa wskaz\u00F3wka od pracownika: \"".concat(hint, "\"")
                        : 'Rozpoznaj ten materiał budowlany ze zdjęcia.';
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            inlineData: {
                                                mimeType: mimeType,
                                                data: base64Data
                                            }
                                        },
                                        { text: userText }
                                    ]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: 'application/json'
                            }
                        })];
                case 2:
                    response = _b.sent();
                    rawText = response.text || '{}';
                    parsed = void 0;
                    try {
                        parsed = JSON.parse(rawText);
                    }
                    catch (_c) {
                        try {
                            parsed = JSON.parse((0, jsonrepair_1.jsonrepair)(rawText));
                        }
                        catch (_d) {
                            parsed = {};
                        }
                    }
                    VALID_CATEGORIES = [
                        'pustaki', 'kable-elektryka', 'szalunki', 'stal-ogrodzenia',
                        'kanalizacja-odwodnienia', 'farby-chemia', 'pianki-silikony',
                        'kleje', 'plyty-gk', 'gipsy-gladzie', 'izolacje-folie', 'inne'
                    ];
                    VALID_UNITS = ['szt.', 'worki', 'rolki', 'krąg', 'mb', 'm2', 'op.', 'kg', 'litry', 'paleta'];
                    result = {
                        name: parsed.name || 'Nieznany materiał budowlany',
                        category: VALID_CATEGORIES.includes(parsed.category || '') ? parsed.category : 'inne',
                        unit: VALID_UNITS.includes(parsed.unit || '') ? parsed.unit : 'szt.',
                        confidence: Math.min(1, Math.max(0, Number(parsed.confidence) || 0.5)),
                        description: parsed.description || '',
                        additionalInfo: parsed.additionalInfo || ''
                    };
                    return [2 /*return*/, server_1.NextResponse.json(result, { status: 200 })];
                case 3:
                    err_1 = _b.sent();
                    console.error('[PESAM AI Identify] Błąd:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd rozpoznawania materiału' }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
