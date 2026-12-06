"use strict";
// src/lib/pdf/text-layer-detector.ts
// Detektor warstwy tekstowej w plikach PDF / obrazach / audio oparty o `unpdf`.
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
exports.detectDocumentTextLayer = detectDocumentTextLayer;
var pdf_fast_extractor_1 = require("./pdf-fast-extractor");
/**
 * Detektor warstwy tekstowej w plikach PDF / obrazach / audio.
 * Dla plików PDF wykorzystuje przemysłowy ekstraktor `unpdf` (PDF.js) zamiast ręcznego parsowania strumieni.
 */
function detectDocumentTextLayer(buffer, fileName, mimeType) {
    return __awaiter(this, void 0, void 0, function () {
        var startTime, lowerName, isImage, executionTimeMs_1, isAudio, executionTimeMs_2, isPdf, executionTimeMs_3, extracted, cleanedText, alnumCount, textSample, isComarchOptima, nipMatch, docNumberMatch, hasTextLayer, executionTimeMs;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    startTime = performance.now();
                    lowerName = fileName.toLowerCase();
                    isImage = ((mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('image/')) ||
                        lowerName.endsWith('.jpg') ||
                        lowerName.endsWith('.jpeg') ||
                        lowerName.endsWith('.png') ||
                        lowerName.endsWith('.webp') ||
                        lowerName.endsWith('.bmp') ||
                        lowerName.endsWith('.tiff'));
                    if (isImage) {
                        executionTimeMs_1 = Math.round((performance.now() - startTime) * 100) / 100;
                        return [2 /*return*/, {
                                fileName: fileName,
                                fileType: 'image',
                                hasTextLayer: false,
                                extractedCharactersCount: 0,
                                extractedTextSample: '',
                                recommendedPath: 'SLOW_PATH',
                                reason: 'Plik jest rastrowym zdjęciem/grafiką ze smartfona lub skanera bez cyfrowej warstwy tekstu. Wymagany model wizyjny (Agent-Vision).',
                                executionTimeMs: executionTimeMs_1,
                                detectedMetadata: {
                                    hasImages: true,
                                    hasFonts: false
                                }
                            }];
                    }
                    isAudio = ((mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith('audio/')) ||
                        lowerName.endsWith('.mp3') ||
                        lowerName.endsWith('.m4a') ||
                        lowerName.endsWith('.wav') ||
                        lowerName.endsWith('.ogg') ||
                        lowerName.endsWith('.aac'));
                    if (isAudio) {
                        executionTimeMs_2 = Math.round((performance.now() - startTime) * 100) / 100;
                        return [2 /*return*/, {
                                fileName: fileName,
                                fileType: 'audio',
                                hasTextLayer: false,
                                extractedCharactersCount: 0,
                                extractedTextSample: '',
                                recommendedPath: 'SPEECH_TO_TEXT',
                                reason: 'Plik dźwiękowy (notatka foniczna kierowcy). Kierowany do transkrypcji Agent-Audio.',
                                executionTimeMs: executionTimeMs_2
                            }];
                    }
                    isPdf = mimeType === 'application/pdf' ||
                        lowerName.endsWith('.pdf') ||
                        buffer.subarray(0, 5).toString('ascii').startsWith('%PDF');
                    if (!isPdf) {
                        executionTimeMs_3 = Math.round((performance.now() - startTime) * 100) / 100;
                        return [2 /*return*/, {
                                fileName: fileName,
                                fileType: 'unknown',
                                hasTextLayer: false,
                                extractedCharactersCount: 0,
                                extractedTextSample: '',
                                recommendedPath: 'SLOW_PATH',
                                reason: 'Nierozpoznany format pliku. Domyślnie skierowany do analizy wizyjnej.',
                                executionTimeMs: executionTimeMs_3
                            }];
                    }
                    return [4 /*yield*/, (0, pdf_fast_extractor_1.extractFullTextFromPdf)(buffer)];
                case 1:
                    extracted = _a.sent();
                    cleanedText = (extracted.fullText || '').trim();
                    alnumCount = (cleanedText.match(/[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g) || []).length;
                    textSample = cleanedText.slice(0, 250);
                    isComarchOptima = /Comarch|Optima|CDN Optima|WNT|WZT?\//i.test(cleanedText);
                    nipMatch = cleanedText.match(/\b\d{3}[-\s]?\d{3}[-\s]?\d{2}[-\s]?\d{2}\b|\b\d{10}\b/);
                    docNumberMatch = cleanedText.match(/(?:WZ|WZT|WZP|FA|FV)[0-9A-Z/\-_]{3,25}/i);
                    hasTextLayer = alnumCount >= 30;
                    executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
                    if (hasTextLayer) {
                        return [2 /*return*/, {
                                fileName: fileName,
                                fileType: 'pdf',
                                hasTextLayer: true,
                                extractedCharactersCount: alnumCount,
                                extractedTextSample: textSample,
                                recommendedPath: 'FAST_PATH',
                                reason: "Wykryto czyteln\u0105 warstw\u0119 tekstow\u0105 przez unpdf (".concat(alnumCount, " znak\u00F3w alfanumerycznych").concat(isComarchOptima ? ', struktura Comarch ERP' : '', "). Plik kwalifikuje si\u0119 do Agent-FastPath."),
                                executionTimeMs: executionTimeMs,
                                detectedMetadata: {
                                    isComarchOptima: isComarchOptima,
                                    hasImages: false,
                                    hasFonts: true,
                                    nipFound: nipMatch ? nipMatch[0] : null,
                                    docNumberFound: docNumberMatch ? docNumberMatch[0] : null
                                }
                            }];
                    }
                    return [2 /*return*/, {
                            fileName: fileName,
                            fileType: 'pdf',
                            hasTextLayer: false,
                            extractedCharactersCount: alnumCount,
                            extractedTextSample: textSample,
                            recommendedPath: 'SLOW_PATH',
                            reason: "Plik PDF nie posiada czytelnej warstwy tekstowej (".concat(alnumCount, " znak\u00F3w alfanumerycznych wg unpdf < 30). Jest to skan lub PDF wektorowy (np. KSeF na krzywych). Kierowany bezpo\u015Brednio do Agent-Vision."),
                            executionTimeMs: executionTimeMs,
                            detectedMetadata: {
                                isComarchOptima: false,
                                hasImages: true,
                                hasFonts: false
                            }
                        }];
            }
        });
    });
}
