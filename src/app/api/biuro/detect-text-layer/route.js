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
exports.maxDuration = exports.runtime = void 0;
exports.POST = POST;
// src/app/api/biuro/detect-text-layer/route.ts
var server_1 = require("next/server");
var text_layer_detector_1 = require("@/lib/pdf/text-layer-detector");
exports.runtime = 'nodejs';
exports.maxDuration = 30;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var formData, file, fileName, mimeType, arrayBuffer, buffer, result, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.formData()];
                case 1:
                    formData = _a.sent();
                    file = formData.get('file');
                    if (!file) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Nie przesłano żadnego pliku (pole "file" jest wymagane).' }, { status: 400 })];
                    }
                    fileName = file.name || 'dokument.bin';
                    mimeType = file.type || '';
                    return [4 /*yield*/, file.arrayBuffer()];
                case 2:
                    arrayBuffer = _a.sent();
                    buffer = Buffer.from(arrayBuffer);
                    return [4 /*yield*/, (0, text_layer_detector_1.detectDocumentTextLayer)(buffer, fileName, mimeType)];
                case 3:
                    result = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            data: result
                        })];
                case 4:
                    error_1 = _a.sent();
                    console.error('Błąd podczas wykrywania warstwy tekstowej:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            error: 'Wystąpił błąd podczas analizy pliku',
                            details: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || String(error_1)
                        }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
