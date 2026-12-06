"use strict";
// src/lib/ai/gemini-retry.ts
//
// Wspólny helper dla wywołań Vertex AI / Gemini z obsługą ponowień (exponential backoff + jitter)
// przy błędach limitów RPM/TPM (429 RESOURCE_EXHAUSTED) oraz przejściowej niedostępności (503).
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
exports.generateContentWithRetry = generateContentWithRetry;
function isRetryableGeminiError(err) {
    var _a, _b, _c, _d;
    var status = (_c = (_b = (_a = err === null || err === void 0 ? void 0 : err.status) !== null && _a !== void 0 ? _a : err === null || err === void 0 ? void 0 : err.code) !== null && _b !== void 0 ? _b : err === null || err === void 0 ? void 0 : err.statusCode) !== null && _c !== void 0 ? _c : (_d = err === null || err === void 0 ? void 0 : err.response) === null || _d === void 0 ? void 0 : _d.status;
    if (status === 429 || status === 503 || status === 500 || status === 504) {
        return true;
    }
    var msg = String((err === null || err === void 0 ? void 0 : err.message) || err || '').toUpperCase();
    return (msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RATE LIMIT') ||
        msg.includes('TOO MANY REQUESTS') ||
        msg.includes('QUOTA'));
}
function generateContentWithRetry(ai_1, params_1) {
    return __awaiter(this, arguments, void 0, function (ai, params, options) {
        var maxRetries, baseDelayMs, lastError, _loop_1, attempt, state_1;
        var _a, _b;
        if (options === void 0) { options = {}; }
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    maxRetries = (_a = options.maxRetries) !== null && _a !== void 0 ? _a : 4;
                    baseDelayMs = (_b = options.baseDelayMs) !== null && _b !== void 0 ? _b : 2000;
                    _loop_1 = function (attempt) {
                        var _d, err_1, expDelay, jitter, waitMs_1;
                        return __generator(this, function (_e) {
                            switch (_e.label) {
                                case 0:
                                    _e.trys.push([0, 2, , 4]);
                                    _d = {};
                                    return [4 /*yield*/, ai.models.generateContent(params)];
                                case 1: return [2 /*return*/, (_d.value = _e.sent(), _d)];
                                case 2:
                                    err_1 = _e.sent();
                                    lastError = err_1;
                                    if (attempt >= maxRetries || !isRetryableGeminiError(err_1)) {
                                        throw err_1;
                                    }
                                    expDelay = baseDelayMs * Math.pow(2, attempt);
                                    jitter = Math.floor(Math.random() * 500);
                                    waitMs_1 = expDelay + jitter;
                                    console.warn("[GeminiRetry".concat(options.label ? ":".concat(options.label) : '', "] Attempt ").concat(attempt + 1, "/").concat(maxRetries, " failed (").concat((err_1 === null || err_1 === void 0 ? void 0 : err_1.status) || (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || err_1, "). Retrying in ").concat(waitMs_1, "ms..."));
                                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, waitMs_1); })];
                                case 3:
                                    _e.sent();
                                    return [3 /*break*/, 4];
                                case 4: return [2 /*return*/];
                            }
                        });
                    };
                    attempt = 0;
                    _c.label = 1;
                case 1:
                    if (!(attempt <= maxRetries)) return [3 /*break*/, 4];
                    return [5 /*yield**/, _loop_1(attempt)];
                case 2:
                    state_1 = _c.sent();
                    if (typeof state_1 === "object")
                        return [2 /*return*/, state_1.value];
                    _c.label = 3;
                case 3:
                    attempt++;
                    return [3 /*break*/, 1];
                case 4: throw lastError;
            }
        });
    });
}
