"use strict";
// src/lib/biuro/biuro-logger.ts
//
// Serwerowy logger diagnostyczny dla Biuro AI (kolekcja Firestore: `biuro_logs`).
// Zapisuje każdy krok potoku A2A (Router, Worker, Gatekeeper, Module2, Błędy)
// przez Firebase Admin SDK (adminDb), aby nie blokować i nie zawieszać żądań.
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
exports.BiuroLogger = void 0;
var admin_1 = require("@/lib/firebase/admin");
var COLLECTION_NAME = 'biuro_logs';
var BiuroLogger = /** @class */ (function () {
    function BiuroLogger() {
    }
    BiuroLogger.log = function (entry) {
        return __awaiter(this, void 0, void 0, function () {
            var record, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        record = __assign({ timestamp: new Date().toISOString() }, entry);
                        if (entry.level === 'ERROR') {
                            console.error("[BiuroLog][".concat(entry.run_id, "][").concat(entry.step, "] ").concat(entry.message), entry.details || '');
                        }
                        else {
                            console.log("[BiuroLog][".concat(entry.run_id, "][").concat(entry.step, "] ").concat(entry.message));
                        }
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, admin_1.adminDb.collection(COLLECTION_NAME).add(record)];
                    case 2:
                        _a.sent();
                        return [3 /*break*/, 4];
                    case 3:
                        err_1 = _a.sent();
                        console.warn('[BiuroLogger] Nie udało się zapisać logu w Firestore:', err_1);
                        return [3 /*break*/, 4];
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    BiuroLogger.getRecent = function () {
        return __awaiter(this, arguments, void 0, function (limitCount) {
            var snap, err_2;
            if (limitCount === void 0) { limitCount = 100; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        return [4 /*yield*/, admin_1.adminDb
                                .collection(COLLECTION_NAME)
                                .orderBy('timestamp', 'desc')
                                .limit(limitCount)
                                .get()];
                    case 1:
                        snap = _a.sent();
                        return [2 /*return*/, snap.docs.map(function (doc) { return (__assign({ id: doc.id }, doc.data())); })];
                    case 2:
                        err_2 = _a.sent();
                        console.warn('[BiuroLogger] Błąd odczytu logów z Firestore:', err_2);
                        return [2 /*return*/, []];
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    BiuroLogger.clearAll = function () {
        return __awaiter(this, void 0, void 0, function () {
            var snap, batch;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, admin_1.adminDb.collection(COLLECTION_NAME).limit(300).get()];
                    case 1:
                        snap = _a.sent();
                        if (snap.empty)
                            return [2 /*return*/, 0];
                        batch = admin_1.adminDb.batch();
                        snap.docs.forEach(function (doc) { return batch.delete(doc.ref); });
                        return [4 /*yield*/, batch.commit()];
                    case 2:
                        _a.sent();
                        return [2 /*return*/, snap.size];
                }
            });
        });
    };
    return BiuroLogger;
}());
exports.BiuroLogger = BiuroLogger;
