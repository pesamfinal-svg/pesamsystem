"use strict";
// src/lib/biuro/ingestion/router.agent.ts
//
// Agent Dyspozytor (Ingestion Router Agent)
// Lekki, w 100% deterministyczny agent (0 zł kosztu, 2-10 ms).
// Bada nagłówki pliku, sygnatury binarne i warstwę tekstową,
// po czym wybiera dedykowanego agenta roboczego.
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
exports.IngestionRouterAgent = void 0;
var text_layer_detector_1 = require("@/lib/pdf/text-layer-detector");
var IngestionRouterAgent = /** @class */ (function () {
    function IngestionRouterAgent() {
    }
    /**
     * Analizuje surowy bufor pliku oraz metadane wejściowe (asynchronicznie dla PDF z unpdf).
     */
    IngestionRouterAgent.inspect = function (buffer, fileName, mimeType) {
        return __awaiter(this, void 0, void 0, function () {
            var lowerName, isJson, isXml, headerSnippet, isKsef, isAudio, isImage, isPdf, detection;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        lowerName = fileName.toLowerCase();
                        isJson = (mimeType === 'application/json' ||
                            lowerName.endsWith('.json') ||
                            buffer.subarray(0, 50).toString('utf-8').trim().startsWith('{'));
                        if (isJson) {
                            return [2 /*return*/, {
                                    targetAgent: 'Agent-KSeF',
                                    sourceType: 'KSEF_JSON',
                                    reason: 'Wykryto ustrukturyzowany strumień JSON (format KSeF API / Canonical Ingest). Kierowany do bezpośredniego parsera danych (0 zł).'
                                }];
                        }
                        isXml = (mimeType === 'text/xml' ||
                            mimeType === 'application/xml' ||
                            lowerName.endsWith('.xml'));
                        if (isXml) {
                            headerSnippet = buffer.subarray(0, 1500).toString('utf-8');
                            isKsef = (headerSnippet.includes('<Faktura') ||
                                headerSnippet.includes('crd:KSeF') ||
                                headerSnippet.includes('schemat.ksef') ||
                                headerSnippet.includes('FA_VAT'));
                            if (isKsef) {
                                return [2 /*return*/, {
                                        targetAgent: 'Agent-KSeF',
                                        sourceType: 'KSEF_XML',
                                        reason: 'Wykryto ustrukturyzowany plik XML faktury KSeF (FA_VAT). Kierowany do deterministycznego parsera XML (0 zł).'
                                    }];
                            }
                        }
                        isAudio = ((mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('audio/')) ||
                            lowerName.endsWith('.mp3') ||
                            lowerName.endsWith('.m4a') ||
                            lowerName.endsWith('.wav') ||
                            lowerName.endsWith('.ogg') ||
                            lowerName.endsWith('.aac'));
                        if (isAudio) {
                            return [2 /*return*/, {
                                    targetAgent: 'Agent-Audio',
                                    sourceType: 'DRIVER_AUDIO',
                                    reason: 'Plik dźwiękowy z nagraniem kierowcy. Kierowany do agenta transkrypcji i intencji STT.'
                                }];
                        }
                        isImage = ((mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('image/')) ||
                            lowerName.endsWith('.jpg') ||
                            lowerName.endsWith('.jpeg') ||
                            lowerName.endsWith('.png') ||
                            lowerName.endsWith('.webp') ||
                            lowerName.endsWith('.bmp') ||
                            lowerName.endsWith('.tiff'));
                        if (isImage) {
                            return [2 /*return*/, {
                                    targetAgent: 'Agent-Vision',
                                    sourceType: 'SCAN_VISION',
                                    reason: 'Plik graficzny (zdjęcie z kabiny auta lub skan). Wymagana analiza wizyjna OCR.'
                                }];
                        }
                        isPdf = (mimeType === 'application/pdf' ||
                            lowerName.endsWith('.pdf') ||
                            buffer.subarray(0, 5).toString('ascii').startsWith('%PDF'));
                        if (!isPdf) return [3 /*break*/, 2];
                        return [4 /*yield*/, (0, text_layer_detector_1.detectDocumentTextLayer)(buffer, fileName, mimeType)];
                    case 1:
                        detection = _a.sent();
                        if (detection.hasTextLayer) {
                            return [2 /*return*/, {
                                    targetAgent: 'Agent-FastPath',
                                    sourceType: 'PDF_DIGITAL',
                                    reason: detection.reason,
                                    detectionDetails: detection
                                }];
                        }
                        else {
                            return [2 /*return*/, {
                                    targetAgent: 'Agent-Vision',
                                    sourceType: 'SCAN_VISION',
                                    reason: detection.reason,
                                    detectionDetails: detection
                                }];
                        }
                        _a.label = 2;
                    case 2: 
                    // Domyślny fallback: próba odczytu wizyjnego
                    return [2 /*return*/, {
                            targetAgent: 'Agent-Vision',
                            sourceType: 'SCAN_VISION',
                            reason: 'Nierozpoznany format pliku – domyślne skierowanie do uniwersalnego agenta wizyjnego.'
                        }];
                }
            });
        });
    };
    return IngestionRouterAgent;
}());
exports.IngestionRouterAgent = IngestionRouterAgent;
