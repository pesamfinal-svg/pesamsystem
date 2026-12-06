"use strict";
// src/lib/pdf/pdf-page-splitter.ts
// Dzieli wielostronicowy PDF na pojedyncze strony (1-stronicowe bufory PDF) za pomocą `pdf-lib`.
// Umożliwia niezawodne przetwarzanie paczek skanów (np. 7 WZ w jednym pliku PDF).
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
exports.splitPdfIntoPageBuffers = splitPdfIntoPageBuffers;
exports.mergePdfPageBuffers = mergePdfPageBuffers;
exports.mergeImagesToPdfBuffer = mergeImagesToPdfBuffer;
var pdf_lib_1 = require("pdf-lib");
function splitPdfIntoPageBuffers(buffer) {
    return __awaiter(this, void 0, void 0, function () {
        var srcDoc, pageCount, pages, i, singleDoc, copiedPage, bytes, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 8, , 9]);
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.load(buffer, { ignoreEncryption: true })];
                case 1:
                    srcDoc = _a.sent();
                    pageCount = srcDoc.getPageCount();
                    if (pageCount <= 1) {
                        return [2 /*return*/, [buffer]];
                    }
                    pages = [];
                    i = 0;
                    _a.label = 2;
                case 2:
                    if (!(i < pageCount)) return [3 /*break*/, 7];
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                case 3:
                    singleDoc = _a.sent();
                    return [4 /*yield*/, singleDoc.copyPages(srcDoc, [i])];
                case 4:
                    copiedPage = (_a.sent())[0];
                    singleDoc.addPage(copiedPage);
                    return [4 /*yield*/, singleDoc.save()];
                case 5:
                    bytes = _a.sent();
                    pages.push(Buffer.from(bytes));
                    _a.label = 6;
                case 6:
                    i++;
                    return [3 /*break*/, 2];
                case 7: return [2 /*return*/, pages];
                case 8:
                    err_1 = _a.sent();
                    console.warn('[pdf-page-splitter] Nie udało się podzielić PDF na strony, przetwarzanie jako całość:', err_1);
                    return [2 /*return*/, [buffer]];
                case 9: return [2 /*return*/];
            }
        });
    });
}
function mergePdfPageBuffers(buffers) {
    return __awaiter(this, void 0, void 0, function () {
        var mergedDoc, _i, buffers_1, buf, src, indices, copied, _a, copied_1, page, bytes, err_2;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (buffers.length === 0)
                        return [2 /*return*/, Buffer.alloc(0)];
                    if (buffers.length === 1)
                        return [2 /*return*/, buffers[0]];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 9, , 10]);
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                case 2:
                    mergedDoc = _b.sent();
                    _i = 0, buffers_1 = buffers;
                    _b.label = 3;
                case 3:
                    if (!(_i < buffers_1.length)) return [3 /*break*/, 7];
                    buf = buffers_1[_i];
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.load(buf, { ignoreEncryption: true })];
                case 4:
                    src = _b.sent();
                    indices = Array.from({ length: src.getPageCount() }, function (_, i) { return i; });
                    return [4 /*yield*/, mergedDoc.copyPages(src, indices)];
                case 5:
                    copied = _b.sent();
                    for (_a = 0, copied_1 = copied; _a < copied_1.length; _a++) {
                        page = copied_1[_a];
                        mergedDoc.addPage(page);
                    }
                    _b.label = 6;
                case 6:
                    _i++;
                    return [3 /*break*/, 3];
                case 7: return [4 /*yield*/, mergedDoc.save()];
                case 8:
                    bytes = _b.sent();
                    return [2 /*return*/, Buffer.from(bytes)];
                case 9:
                    err_2 = _b.sent();
                    console.warn('[pdf-page-splitter] Błąd łączenia stron PDF:', err_2);
                    return [2 /*return*/, buffers[0]];
                case 10: return [2 /*return*/];
            }
        });
    });
}
function mergeImagesToPdfBuffer(images) {
    return __awaiter(this, void 0, void 0, function () {
        var pdfDoc, _i, images_1, item, mime, src, copied, _a, copied_2, p, _b, embedded, _c, page, bytes;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                case 1:
                    pdfDoc = _d.sent();
                    _i = 0, images_1 = images;
                    _d.label = 2;
                case 2:
                    if (!(_i < images_1.length)) return [3 /*break*/, 14];
                    item = images_1[_i];
                    mime = (item.mimeType || '').toLowerCase();
                    if (!(mime === 'application/pdf')) return [3 /*break*/, 8];
                    _d.label = 3;
                case 3:
                    _d.trys.push([3, 6, , 7]);
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.load(item.buffer, { ignoreEncryption: true })];
                case 4:
                    src = _d.sent();
                    return [4 /*yield*/, pdfDoc.copyPages(src, src.getPageIndices())];
                case 5:
                    copied = _d.sent();
                    for (_a = 0, copied_2 = copied; _a < copied_2.length; _a++) {
                        p = copied_2[_a];
                        pdfDoc.addPage(p);
                    }
                    return [3 /*break*/, 7];
                case 6:
                    _b = _d.sent();
                    return [3 /*break*/, 7];
                case 7: return [3 /*break*/, 13];
                case 8:
                    if (!mime.includes('png')) return [3 /*break*/, 10];
                    return [4 /*yield*/, pdfDoc.embedPng(item.buffer)];
                case 9:
                    _c = _d.sent();
                    return [3 /*break*/, 12];
                case 10: return [4 /*yield*/, pdfDoc.embedJpg(item.buffer)];
                case 11:
                    _c = _d.sent();
                    _d.label = 12;
                case 12:
                    embedded = _c;
                    page = pdfDoc.addPage([embedded.width, embedded.height]);
                    page.drawImage(embedded, {
                        x: 0,
                        y: 0,
                        width: embedded.width,
                        height: embedded.height,
                    });
                    _d.label = 13;
                case 13:
                    _i++;
                    return [3 /*break*/, 2];
                case 14: return [4 /*yield*/, pdfDoc.save()];
                case 15:
                    bytes = _d.sent();
                    return [2 /*return*/, Buffer.from(bytes)];
            }
        });
    });
}
