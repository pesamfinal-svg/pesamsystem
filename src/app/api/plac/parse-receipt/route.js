"use strict";
// src/app/api/plac/parse-receipt/route.ts
// Obsługuje Ścieżkę C (🧾 Paragon):
// - previewOnly=true: odczytuje zdjęcie paragonu lub nagranie głosowe/tekst (Gemini Vision/Flash)
// - zapis: wgrywa skompresowany JPEG do Firebase Storage (`biuro_originals/{yyyy-MM}/PAR_{id}.jpg`)
//   i tworzy wpis w `site_expenses` ze statusem `PENDING_CONSERVATOR`.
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
exports.runtime = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var site_expense_sync_1 = require("@/lib/biuro/site-expense-sync");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
exports.runtime = 'nodejs';
var VALID_CATEGORIES = ['NAPRAWA', 'MATERIAL', 'PALIWO', 'NARZĘDZIA', 'INNE'];
function extractReceiptWithAi(opts) {
    return __awaiter(this, void 0, void 0, function () {
        var parts, response, parsed, rawCat, category;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    parts = [];
                    if (opts.imageBuffer && opts.imageBuffer.length > 0) {
                        parts.push({
                            inlineData: {
                                mimeType: opts.imageMime || 'image/jpeg',
                                data: opts.imageBuffer.toString('base64'),
                            },
                        });
                    }
                    if (opts.audioBuffer && opts.audioBuffer.length > 0) {
                        parts.push({
                            inlineData: {
                                mimeType: opts.audioMime || 'audio/webm',
                                data: opts.audioBuffer.toString('base64'),
                            },
                        });
                    }
                    parts.push({
                        text: "Jeste\u015B asystentem rozlicze\u0144 budowlanych PESAM. Przeanalizuj paragon lub g\u0142osowy/tekstowy meldunek o drobnym wydatku kierowcy.\n".concat(opts.text ? "Dodatkowy tekst/notatka kierowcy: \"".concat(opts.text, "\"") : '', "\n\nWyci\u0105gnij dok\u0142adnie:\n1. amount_gross: \u0142\u0105czna kwota brutto do zap\u0142aty w PLN (liczba, np. 149.99; je\u015Bli brak -> 0).\n2. vendor_name: nazwa sklepu / stacji / punktu (lub null je\u015Bli brak).\n3. description: kr\u00F3tki, czytelny opis co kupiono lub czego dotyczy wydatek (po polsku, maks 100 znak\u00F3w).\n4. category: jedna z warto\u015Bci dok\u0142adnie z listy: \"NAPRAWA\", \"MATERIAL\", \"PALIWO\", \"NARZ\u0118DZIA\", \"INNE\".\n5. transcript: pe\u0142na transkrypcja nagrania (lub podsumowanie tekstu je\u015Bli brak audio)."),
                    });
                    return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                            model: 'gemini-2.5-flash',
                            contents: [{ role: 'user', parts: parts }],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        amount_gross: { type: genai_1.Type.NUMBER },
                                        vendor_name: { type: genai_1.Type.STRING, nullable: true },
                                        description: { type: genai_1.Type.STRING },
                                        category: { type: genai_1.Type.STRING },
                                        transcript: { type: genai_1.Type.STRING },
                                    },
                                    required: ['amount_gross', 'description', 'category'],
                                },
                            },
                        }, { label: 'parse-receipt' })];
                case 1:
                    response = _a.sent();
                    parsed = JSON.parse(response.text || '{}');
                    rawCat = String(parsed.category || 'INNE').toUpperCase();
                    category = VALID_CATEGORIES.includes(rawCat)
                        ? rawCat
                        : 'INNE';
                    return [2 /*return*/, {
                            amount_gross: typeof parsed.amount_gross === 'number' && Number.isFinite(parsed.amount_gross)
                                ? Math.max(0, Math.round(parsed.amount_gross * 100) / 100)
                                : 0,
                            vendor_name: parsed.vendor_name ? String(parsed.vendor_name).trim() : null,
                            description: parsed.description ? String(parsed.description).trim() : opts.text || 'Wydatek z paragonu',
                            category: category,
                            transcript: parsed.transcript ? String(parsed.transcript).trim() : opts.text || '',
                        }];
            }
        });
    });
}
function uploadReceiptOriginal(buffer, mimeType) {
    return __awaiter(this, void 0, void 0, function () {
        var now, yyyyMm, expiresAt, uniqueId, storagePath, bucketName, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    now = new Date();
                    yyyyMm = now.toISOString().slice(0, 7);
                    expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString();
                    uniqueId = "".concat(Date.now().toString(36).toUpperCase(), "_").concat(Math.random().toString(36).slice(2, 6).toUpperCase());
                    storagePath = "biuro_originals/".concat(yyyyMm, "/PAR_").concat(uniqueId, ".jpg");
                    bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
                    return [4 /*yield*/, admin_1.adminStorage.bucket(bucketName).file(storagePath).save(buffer, {
                            contentType: mimeType || 'image/jpeg',
                            resumable: false,
                        })];
                case 1:
                    _a.sent();
                    return [2 /*return*/, {
                            storage_path: storagePath,
                            file_name: "PAR_".concat(uniqueId, ".jpg"),
                            mime_type: mimeType || 'image/jpeg',
                            uploaded_at: now.toISOString(),
                            expires_at: expiresAt,
                        }];
                case 2:
                    err_1 = _a.sent();
                    console.warn('[parse-receipt] Błąd zapisu zdjęcia paragonu w Storage:', err_1);
                    return [2 /*return*/, null];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var formData, previewOnly, siteId, siteName, eventDate, driverName, driverNoteComment, text, preParsedRaw, imageFile, audioFile, imageBuffer, _a, _b, _c, audioBuffer, _d, _e, _f, extracted, pre, rawCat, sourceFile, combinedNotes, expenseId, error_1;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 14, , 15]);
                    return [4 /*yield*/, req.formData()];
                case 1:
                    formData = _g.sent();
                    previewOnly = formData.get('previewOnly') === 'true';
                    siteId = String(formData.get('siteId') || '').trim();
                    siteName = String(formData.get('siteName') || '').trim();
                    eventDate = String(formData.get('eventDate') || '').trim() || new Date().toISOString().slice(0, 10);
                    driverName = String(formData.get('driverName') || 'Kierowca').trim();
                    driverNoteComment = String(formData.get('driverNoteComment') || '').trim();
                    text = String(formData.get('text') || '').trim();
                    preParsedRaw = formData.get('preParsed');
                    imageFile = formData.get('image');
                    audioFile = formData.get('audio');
                    if (!(imageFile && imageFile.size > 0)) return [3 /*break*/, 3];
                    _c = (_b = Buffer).from;
                    return [4 /*yield*/, imageFile.arrayBuffer()];
                case 2:
                    _a = _c.apply(_b, [_g.sent()]);
                    return [3 /*break*/, 4];
                case 3:
                    _a = null;
                    _g.label = 4;
                case 4:
                    imageBuffer = _a;
                    if (!(audioFile && audioFile.size > 0)) return [3 /*break*/, 6];
                    _f = (_e = Buffer).from;
                    return [4 /*yield*/, audioFile.arrayBuffer()];
                case 5:
                    _d = _f.apply(_e, [_g.sent()]);
                    return [3 /*break*/, 7];
                case 6:
                    _d = null;
                    _g.label = 7;
                case 7:
                    audioBuffer = _d;
                    extracted = void 0;
                    if (!preParsedRaw) return [3 /*break*/, 8];
                    pre = JSON.parse(preParsedRaw);
                    rawCat = String(pre.category || 'INNE').toUpperCase();
                    extracted = {
                        amount_gross: Math.max(0, Number(pre.amount_gross) || 0),
                        vendor_name: pre.vendor_name ? String(pre.vendor_name).trim() : null,
                        description: pre.description ? String(pre.description).trim() : 'Paragon / wydatek',
                        category: VALID_CATEGORIES.includes(rawCat)
                            ? rawCat
                            : 'INNE',
                        transcript: pre.transcript ? String(pre.transcript).trim() : text || '',
                    };
                    return [3 /*break*/, 10];
                case 8:
                    if (!imageBuffer && !audioBuffer && !text && !driverNoteComment) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wymagane jest zdjęcie paragonu, nagranie głosowe lub opis wydatku.' }, { status: 400 })];
                    }
                    return [4 /*yield*/, extractReceiptWithAi({
                            imageBuffer: imageBuffer,
                            imageMime: (imageFile === null || imageFile === void 0 ? void 0 : imageFile.type) || 'image/jpeg',
                            audioBuffer: audioBuffer,
                            audioMime: (audioFile === null || audioFile === void 0 ? void 0 : audioFile.type) || 'audio/webm',
                            text: [text, driverNoteComment].filter(Boolean).join(' • '),
                        })];
                case 9:
                    extracted = _g.sent();
                    _g.label = 10;
                case 10:
                    if (previewOnly) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                previewOnly: true,
                                data: extracted,
                            })];
                    }
                    if (!siteId) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wybierz budowę przed wysłaniem paragonu.' }, { status: 400 })];
                    }
                    sourceFile = null;
                    if (!(imageBuffer && imageBuffer.length > 0)) return [3 /*break*/, 12];
                    return [4 /*yield*/, uploadReceiptOriginal(imageBuffer, (imageFile === null || imageFile === void 0 ? void 0 : imageFile.type) || 'image/jpeg')];
                case 11:
                    sourceFile = _g.sent();
                    _g.label = 12;
                case 12:
                    combinedNotes = [driverNoteComment, extracted.transcript]
                        .filter(Boolean)
                        .filter(function (v, idx, arr) { return arr.indexOf(v) === idx; })
                        .join(' • ');
                    return [4 /*yield*/, (0, site_expense_sync_1.createPendingSiteExpense)({
                            siteId: siteId,
                            siteName: siteName || siteId,
                            title: extracted.description || 'Paragon',
                            category: extracted.category,
                            amount: extracted.amount_gross,
                            awaitingAmount: extracted.amount_gross <= 0,
                            date: eventDate,
                            notes: combinedNotes,
                            sourceType: 'PARAGON',
                            linkedDocType: 'PARAGON',
                            linkedDocId: null,
                            linkedDocNo: (sourceFile === null || sourceFile === void 0 ? void 0 : sourceFile.file_name) || null,
                            vendorName: extracted.vendor_name,
                            sourceFile: sourceFile,
                            reportedByName: driverName,
                        })];
                case 13:
                    expenseId = _g.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            expense_id: expenseId,
                            data: extracted,
                            source_file: sourceFile,
                        })];
                case 14:
                    error_1 = _g.sent();
                    console.error('[parse-receipt] Błąd:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || 'Błąd przetwarzania paragonu.' }, { status: 500 })];
                case 15: return [2 /*return*/];
            }
        });
    });
}
