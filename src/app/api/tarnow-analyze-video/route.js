"use strict";
// src/app/api/tarnow-analyze-video/route.ts
// Analizuje nagranie wideo telefonem i zwraca dane o teczce archiwalnej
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
exports.maxDuration = 120;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, frames_1, videoBase64, mimeType, videoUrl, hasFrames, systemInstruction, userParts_1, vidRes, arrayBuf, buf, contentType, selectedFrames, response, rawText, jsonMatch, data, error_1, message;
        var _a, _b, _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    _f.trys.push([0, 7, , 8]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _f.sent();
                    frames_1 = body.frames, videoBase64 = body.videoBase64, mimeType = body.mimeType, videoUrl = body.videoUrl;
                    hasFrames = Array.isArray(frames_1) && frames_1.length > 0;
                    if (!hasFrames && !videoBase64 && !videoUrl) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak danych wideo ani klatek do analizy' }, { status: 400 })];
                    }
                    systemInstruction = "\nJeste\u015B do\u015Bwiadczonym archiwist\u0105 dokumentacji pracowniczej i akt osobowych (sp\u00F3\u0142dzielnia PSS SPO\u0141EM Tarn\u00F3w).\nOtrzymujesz materia\u0142 z przegl\u0105dania teczki personalnej / akt osobowych pracownika (sekwencja klatek z nagrania wideo).\nKlatki przedstawiaj\u0105 kolejne dokumenty wyjmowane lub przek\u0142adane w teczce.\n\nNAJWA\u017BNIEJSZA ZASADA:\nNIE CZYTAJ I NIE PRZEPISUJ TRE\u015ACI DOKUMENT\u00D3W! \nNie interesuj\u0105 nas szczeg\u00F3\u0142y zda\u0144, adresy, zarobki, oceny ani drobny druk.\nTwoim JEDYNYM celem jest ZIDENTYFIKOWANIE TYPU DOKUMENTU (co to za dokument) oraz stworzenie zwi\u0119z\u0142ego, czystego wykazu pozycji znajduj\u0105cych si\u0119 w teczce.\n\nTypowe dokumenty w teczkach PSS SPO\u0141EM:\n- \u017Byciorys (CV)\n- Kwestionariusz osobowy\n- Umowa o prac\u0119 / Umowy i anga\u017Ce\n- \u015Awiadectwo pracy / \u015Awiadectwa pracy\n- Dokumenty ZUS (deklaracje zg\u0142oszeniowe ZUS ZUA, za\u015Bwiadczenia)\n- Za\u015Bwiadczenia lekarskie / Badania profilaktyczne / BHP\n- \u015Awiadectwa szkolne / Dyplomy / Uprawnienia zawodowe\n- Karta obiegowa / Karta urlopowa\n- Zawiadomienia o zmianie warunk\u00F3w pracy lub p\u0142acy\n- O\u015Bwiadczenia pracownika / Pisma pracownicze\n- Kary, nagrody, wyr\u00F3\u017Cnienia\n\nJe\u015Bli dany dokument wida\u0107 na kilku klatkach z rz\u0119du, to jest to TEN SAM dokument \u2014 nie duplikuj go.\nJe\u015Bli dany typ dokumentu wyst\u0119puje wielokrotnie (np. kilka \u015Bwiadectw pracy z r\u00F3\u017Cnych lat, kilka anga\u017Cy), zgrupuj je jako jedn\u0105 pozycj\u0119 i wpisz \u0142\u0105czn\u0105 liczb\u0119 w 'ilosc', np. \"\u015Awiadectwa pracy\", ilosc: 2.\n\nZwr\u00F3\u0107 odpowied\u017A WY\u0141\u0104CZNIE jako czysty JSON (bez markdown, bez znacznik\u00F3w ```json):\n{\n  \"teczkaOpis\": \"Kr\u00F3tki opis teczki/segregatora (np. 'Teczka akt osobowych - Jan Kowalski, sygnatura...')\",\n  \"pracownik\": \"Imi\u0119 i nazwisko pracownika z ok\u0142adki lub nag\u0142\u00F3wka (je\u015Bli widoczne)\",\n  \"dataOd\": \"Najwcze\u015Bniejsza orientacyjna data/rok z teczki (np. 1978 lub 1978-05-01)\",\n  \"dataDo\": \"Najp\u00F3\u017Aniejsza orientacyjna data/rok z teczki (np. 1995 lub 1995-12-31)\",\n  \"dokumenty\": [\n    {\n      \"nazwa\": \"Nazwa typu dokumentu (np. '\u017Byciorys', 'Kwestionariusz osobowy', '\u015Awiadectwa pracy', 'Dokumenty ZUS')\",\n      \"ilosc\": 1,\n      \"uwagi\": \"Opcjonalna kr\u00F3tka uwaga (np. 'orygina\u0142', 'odpis', 'lata 1980-1985') - nie przepisuj tre\u015Bci!\"\n    }\n  ],\n  \"uwagi\": \"Og\u00F3lny stan zachowania teczki (np. 'Dokumenty kompletne, stan dobry, widoczne za\u017C\u00F3\u0142cenia papieru')\"\n}\n";
                    userParts_1 = [
                        { text: 'Przeanalizuj materiał z teczki pracowniczej i wyciągnij wykaz unikalnych dokumentów archiwalnych.' }
                    ];
                    if (!videoUrl) return [3 /*break*/, 4];
                    return [4 /*yield*/, fetch(videoUrl)];
                case 2:
                    vidRes = _f.sent();
                    if (!vidRes.ok)
                        throw new Error('Nie udało się pobrać pliku wideo z chmury');
                    return [4 /*yield*/, vidRes.arrayBuffer()];
                case 3:
                    arrayBuf = _f.sent();
                    buf = Buffer.from(arrayBuf);
                    contentType = vidRes.headers.get('content-type') || 'video/mp4';
                    userParts_1.push({
                        inlineData: {
                            mimeType: contentType.includes('webm') ? 'video/webm' : 'video/mp4',
                            data: buf.toString('base64'),
                        }
                    });
                    return [3 /*break*/, 5];
                case 4:
                    if (hasFrames) {
                        selectedFrames = frames_1.slice(0, 60);
                        selectedFrames.forEach(function (frameBase64) {
                            userParts_1.push({
                                inlineData: {
                                    mimeType: 'image/jpeg',
                                    data: frameBase64,
                                }
                            });
                        });
                    }
                    else if (videoBase64) {
                        userParts_1.push({
                            inlineData: {
                                mimeType: mimeType || 'video/mp4',
                                data: videoBase64,
                            }
                        });
                    }
                    _f.label = 5;
                case 5: return [4 /*yield*/, ai.models.generateContent({
                        model: 'gemini-2.5-flash',
                        config: {
                            systemInstruction: systemInstruction,
                            temperature: 0.1,
                        },
                        contents: [
                            {
                                role: 'user',
                                parts: userParts_1
                            }
                        ]
                    })];
                case 6:
                    response = _f.sent();
                    rawText = ((_e = (_d = (_c = (_b = (_a = response.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
                    jsonMatch = rawText.match(/\{[\s\S]*\}/);
                    if (!jsonMatch) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'AI nie zwróciło poprawnych danych', rawText: rawText }, { status: 500 })];
                    }
                    data = JSON.parse(jsonMatch[0]);
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, data: data })];
                case 7:
                    error_1 = _f.sent();
                    console.error('Błąd analizy wideo:', error_1);
                    message = error_1 instanceof Error ? error_1.message : 'Nieznany błąd';
                    return [2 /*return*/, server_1.NextResponse.json({ error: "B\u0142\u0105d analizy: ".concat(message) }, { status: 500 })];
                case 8: return [2 /*return*/];
            }
        });
    });
}
