"use strict";
// src/lib/biuro/ingestion/workers/audio.agent.ts
//
// Agent Słuchu (Audio Ingest Agent)
// Przetwarza notatki głosowe nagrane przez kierowców na placu budowy lub w hurtowni.
// Wykorzystuje Gemini Audio STT do wyciągnięcia intencji, materiałów i numeru WZ.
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
exports.AudioWorkerAgent = void 0;
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
var AudioWorkerAgent = /** @class */ (function () {
    function AudioWorkerAgent() {
    }
    AudioWorkerAgent.process = function (buffer, fileName, mimeType) {
        return __awaiter(this, void 0, void 0, function () {
            var startTime, base64Audio, effectiveMime, prompt, response, rawJson, executionTimeMs;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        startTime = performance.now();
                        base64Audio = buffer.toString('base64');
                        effectiveMime = (mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('audio/')) ? mimeType : 'audio/mp3';
                        prompt = "Jeste\u015B Agentem S\u0142uchu (Audio Ingest) w systemie PESAM.\nKierowca nagra\u0142 kr\u00F3tk\u0105 wiadomo\u015B\u0107 g\u0142osow\u0105 ze smartfona o odebranych materia\u0142ach, zakupach lub WZ.\nTwoim zadaniem jest zamieni\u0107 mow\u0119 na ustrukturyzowany kontrakt dostawy.\n\nZASADY:\n- Nazwy towar\u00F3w: zachowaj potoczne sformu\u0142owania kierowcy (np. \"regipsy\", \"profile\", \"wkr\u0119ty\").\n- Je\u015Bli kierowca poda\u0142 numer WZ (np. \"wuzetka 963 na 11\") -> zapisz jako document_number.\n- Je\u015Bli wspomnia\u0142 o budowie (np. \"to na Kielce\", \"dla Tuchowa\") -> target_site_hint.";
                        return [4 /*yield*/, ai.models.generateContent({
                                model: 'gemini-2.5-flash',
                                contents: [{
                                        role: 'user',
                                        parts: [
                                            { text: prompt },
                                            { inlineData: { mimeType: effectiveMime, data: base64Audio } }
                                        ]
                                    }],
                                config: {
                                    temperature: 0.1,
                                    responseMimeType: 'application/json',
                                    responseSchema: {
                                        type: genai_1.Type.OBJECT,
                                        properties: {
                                            document_number: { type: genai_1.Type.STRING },
                                            target_site_hint: { type: genai_1.Type.STRING },
                                            seller_name: { type: genai_1.Type.STRING },
                                            items: {
                                                type: genai_1.Type.ARRAY,
                                                items: {
                                                    type: genai_1.Type.OBJECT,
                                                    properties: {
                                                        lp: { type: genai_1.Type.INTEGER },
                                                        raw_name: { type: genai_1.Type.STRING },
                                                        quantity: { type: genai_1.Type.NUMBER },
                                                        raw_unit: { type: genai_1.Type.STRING }
                                                    },
                                                    required: ['lp', 'raw_name', 'quantity', 'raw_unit']
                                                }
                                            }
                                        },
                                        required: ['items']
                                    }
                                }
                            })];
                    case 1:
                        response = _a.sent();
                        rawJson = {};
                        try {
                            rawJson = JSON.parse(response.text || '{}');
                        }
                        catch (_b) {
                            rawJson = {};
                        }
                        executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
                        return [2 /*return*/, {
                                meta: {
                                    ingest_id: "ING-AUDIO-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000)),
                                    timestamp: new Date().toISOString(),
                                    source_type: 'DRIVER_AUDIO',
                                    processed_by_agent: 'Agent-Audio',
                                    fallback_occurred: false,
                                    cost_usd: 0.002,
                                    confidence_score: 0.85,
                                    execution_time_ms: executionTimeMs
                                },
                                document: {
                                    type: 'NOTATKA_KIEROWCY',
                                    number: rawJson.document_number || null,
                                    issue_date: new Date().toISOString().slice(0, 10),
                                    seller: {
                                        name: rawJson.seller_name || null,
                                        nip: null
                                    },
                                    buyer: {
                                        name: 'PESAM Sp. z o.o.',
                                        nip: null
                                    },
                                    target_site_hint: rawJson.target_site_hint || null
                                },
                                items: (rawJson.items || []).map(function (it, idx) { return ({
                                    lp: it.lp || idx + 1,
                                    raw_name: it.raw_name || "Pozycja ".concat(idx + 1),
                                    quantity: it.quantity || 1,
                                    raw_unit: it.raw_unit || 'szt',
                                    unit_price_net: null,
                                    total_net: null,
                                    vat_rate: null
                                }); }),
                                totals: {
                                    total_net: null,
                                    total_vat: null,
                                    total_gross: null,
                                    currency: 'PLN'
                                }
                            }];
                }
            });
        });
    };
    return AudioWorkerAgent;
}());
exports.AudioWorkerAgent = AudioWorkerAgent;
