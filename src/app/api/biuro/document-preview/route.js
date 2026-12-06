"use strict";
// src/app/api/biuro/document-preview/route.ts
// Endpoint do bezpiecznego podglądu oryginalnych plików PDF/skanów z Firebase Storage (`biuro_originals/`).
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
exports.dynamic = exports.runtime = void 0;
exports.GET = GET;
var server_1 = require("next/server");
var path_1 = require("path");
var admin_1 = require("@/lib/firebase/admin");
exports.runtime = 'nodejs';
exports.dynamic = 'force-dynamic';
function inferMimeType(storagePath, metadataContentType) {
    if (metadataContentType && metadataContentType !== 'application/octet-stream') {
        return metadataContentType;
    }
    var lower = storagePath.toLowerCase();
    if (lower.endsWith('.pdf'))
        return 'application/pdf';
    if (lower.endsWith('.png'))
        return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg'))
        return 'image/jpeg';
    if (lower.endsWith('.webp'))
        return 'image/webp';
    return 'application/pdf';
}
function GET(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, storagePath, bucketName, file, exists, _a, buf, meta, contentType, baseName, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    searchParams = new URL(req.url).searchParams;
                    storagePath = (searchParams.get('path') || '').trim();
                    if (!storagePath || !storagePath.startsWith('biuro_originals/') || storagePath.includes('..')) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Nieprawidłowa ścieżka pliku (wymagany prefix biuro_originals/).' }, { status: 400 })];
                    }
                    bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
                    file = admin_1.adminStorage.bucket(bucketName).file(storagePath);
                    return [4 /*yield*/, file.exists()];
                case 1:
                    exists = (_b.sent())[0];
                    if (!exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Oryginalny plik został automatycznie usunięty po 60 dniach.' }, { status: 404 })];
                    }
                    return [4 /*yield*/, Promise.all([file.download(), file.getMetadata()])];
                case 2:
                    _a = _b.sent(), buf = _a[0][0], meta = _a[1][0];
                    contentType = inferMimeType(storagePath, meta === null || meta === void 0 ? void 0 : meta.contentType);
                    baseName = path_1.default.basename(storagePath).replace(/[^\w.\-]/g, '_');
                    return [2 /*return*/, new server_1.NextResponse(new Uint8Array(buf), {
                            status: 200,
                            headers: {
                                'Content-Type': contentType,
                                'Content-Disposition': "inline; filename=\"".concat(baseName, "\""),
                                'Cache-Control': 'private, max-age=3600',
                            },
                        })];
                case 3:
                    err_1 = _b.sent();
                    console.error('[API /api/biuro/document-preview GET] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd odczytu oryginalnego pliku.' }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
