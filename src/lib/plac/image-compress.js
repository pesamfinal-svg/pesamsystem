"use strict";
// src/lib/plac/image-compress.ts
// Kompresja zdjęć z aparatu telefonu przed wysłaniem do API Biura i Paragonów.
// - WZ / Faktura papierowa: dłuższy bok max 2000px, image/jpeg, jakość 0.80 (~300-500 KB)
// - Paragon: dłuższy bok max 1600px, image/jpeg, jakość 0.80 (~200-350 KB)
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
exports.compressPlacImage = compressPlacImage;
var PRESET_CONFIG = {
    DOCUMENT: { maxSide: 2000, quality: 0.80 },
    RECEIPT: { maxSide: 1600, quality: 0.80 },
};
function loadBitmapOrImage(file) {
    return __awaiter(this, void 0, void 0, function () {
        var bitmap_1, _a, url, img;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!(typeof createImageBitmap === 'function')) return [3 /*break*/, 4];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, createImageBitmap(file, { imageOrientation: 'from-image' })];
                case 2:
                    bitmap_1 = _b.sent();
                    return [2 /*return*/, {
                            width: bitmap_1.width,
                            height: bitmap_1.height,
                            draw: function (ctx, w, h) { return ctx.drawImage(bitmap_1, 0, 0, w, h); },
                            cleanup: function () { return bitmap_1.close(); },
                        }];
                case 3:
                    _a = _b.sent();
                    return [3 /*break*/, 4];
                case 4:
                    url = URL.createObjectURL(file);
                    return [4 /*yield*/, new Promise(function (resolve, reject) {
                            var el = new Image();
                            el.onload = function () { return resolve(el); };
                            el.onerror = function () { return reject(new Error('Nie udało się odczytać obrazu.')); };
                            el.src = url;
                        })];
                case 5:
                    img = _b.sent();
                    return [2 /*return*/, {
                            width: img.naturalWidth || img.width,
                            height: img.naturalHeight || img.height,
                            draw: function (ctx, w, h) { return ctx.drawImage(img, 0, 0, w, h); },
                            cleanup: function () { return URL.revokeObjectURL(url); },
                        }];
            }
        });
    });
}
function compressPlacImage(file_1) {
    return __awaiter(this, arguments, void 0, function (file, preset) {
        var fileName, mime, _a, maxSide, quality, loaded, srcW, srcH, longer, scale, targetW, targetH, canvas_1, ctx, compressedBlob, baseName;
        if (preset === void 0) { preset = 'DOCUMENT'; }
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    fileName = file instanceof File ? file.name : "zdjecie-".concat(Date.now(), ".jpg");
                    mime = file.type || '';
                    // Pliki PDF przepuszczamy bez rekompresji
                    if (mime === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
                        return [2 /*return*/, file instanceof File ? file : new File([file], fileName, { type: 'application/pdf' })];
                    }
                    _a = PRESET_CONFIG[preset], maxSide = _a.maxSide, quality = _a.quality;
                    return [4 /*yield*/, loadBitmapOrImage(file)];
                case 1:
                    loaded = _b.sent();
                    _b.label = 2;
                case 2:
                    _b.trys.push([2, , 4, 5]);
                    srcW = loaded.width;
                    srcH = loaded.height;
                    if (!srcW || !srcH) {
                        throw new Error('Pusty obraz z aparatu.');
                    }
                    longer = Math.max(srcW, srcH);
                    scale = longer > maxSide ? maxSide / longer : 1;
                    targetW = Math.max(1, Math.round(srcW * scale));
                    targetH = Math.max(1, Math.round(srcH * scale));
                    canvas_1 = document.createElement('canvas');
                    canvas_1.width = targetW;
                    canvas_1.height = targetH;
                    ctx = canvas_1.getContext('2d');
                    if (!ctx) {
                        throw new Error('Brak kontekstu 2D Canvas w przeglądarce.');
                    }
                    // Białe tło dla ewentualnych obrazów z kanałem alfa (PNG)
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, targetW, targetH);
                    loaded.draw(ctx, targetW, targetH);
                    return [4 /*yield*/, new Promise(function (resolve, reject) {
                            canvas_1.toBlob(function (blob) {
                                if (!blob)
                                    reject(new Error('Nie udało się skompresować zdjęcia.'));
                                else
                                    resolve(blob);
                            }, 'image/jpeg', quality);
                        })];
                case 3:
                    compressedBlob = _b.sent();
                    baseName = fileName.replace(/\.[^.]+$/, '') || "strona-".concat(Date.now());
                    return [2 /*return*/, new File([compressedBlob], "".concat(baseName, ".jpg"), {
                            type: 'image/jpeg',
                            lastModified: Date.now(),
                        })];
                case 4:
                    loaded.cleanup();
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    });
}
