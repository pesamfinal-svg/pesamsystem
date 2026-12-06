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
// src/app/api/merge-attachments/route.ts
var server_1 = require("next/server");
var pdf_lib_1 = require("pdf-lib");
// Zwiększenie limitu czasu wykonania (na wypadek bardzo wielu ciężkich plików)
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var files, mergedPdf_1, _i, files_1, file, fileBytes, pdfDoc, copiedPages, embeddedImage, _a, width, height, page, mergedPdfBytes, mergedPdfBase64, error_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 14, , 15]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    files = (_b.sent()).files;
                    if (!files || !Array.isArray(files) || files.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak plików do połączenia" }, { status: 400 })];
                    }
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                case 2:
                    mergedPdf_1 = _b.sent();
                    _i = 0, files_1 = files;
                    _b.label = 3;
                case 3:
                    if (!(_i < files_1.length)) return [3 /*break*/, 12];
                    file = files_1[_i];
                    fileBytes = Buffer.from(file.fileBase64, 'base64');
                    if (!(file.mimeType === 'application/pdf')) return [3 /*break*/, 6];
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.load(fileBytes)];
                case 4:
                    pdfDoc = _b.sent();
                    return [4 /*yield*/, mergedPdf_1.copyPages(pdfDoc, pdfDoc.getPageIndices())];
                case 5:
                    copiedPages = _b.sent();
                    copiedPages.forEach(function (page) { return mergedPdf_1.addPage(page); });
                    return [3 /*break*/, 11];
                case 6:
                    if (!file.mimeType.startsWith('image/')) return [3 /*break*/, 11];
                    embeddedImage = void 0;
                    if (!(file.mimeType === 'image/png')) return [3 /*break*/, 8];
                    return [4 /*yield*/, mergedPdf_1.embedPng(fileBytes)];
                case 7:
                    embeddedImage = _b.sent();
                    return [3 /*break*/, 10];
                case 8: return [4 /*yield*/, mergedPdf_1.embedJpg(fileBytes)];
                case 9:
                    embeddedImage = _b.sent();
                    _b.label = 10;
                case 10:
                    _a = embeddedImage.scale(1), width = _a.width, height = _a.height;
                    page = mergedPdf_1.addPage([width, height]);
                    // Rysujemy obraz na całej stronie (pokrycie 100% bez marginesów i bez białych pasów)
                    page.drawImage(embeddedImage, {
                        x: 0,
                        y: 0,
                        width: width,
                        height: height,
                    });
                    _b.label = 11;
                case 11:
                    _i++;
                    return [3 /*break*/, 3];
                case 12: return [4 /*yield*/, mergedPdf_1.save()];
                case 13:
                    mergedPdfBytes = _b.sent();
                    mergedPdfBase64 = Buffer.from(mergedPdfBytes).toString('base64');
                    return [2 /*return*/, server_1.NextResponse.json({ pdfBase64: mergedPdfBase64 }, { status: 200 })];
                case 14:
                    error_1 = _b.sent();
                    console.error("Błąd podczas bezlimitowego scalania plików PDF:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || "Błąd serwera" }, { status: 500 })];
                case 15: return [2 /*return*/];
            }
        });
    });
}
