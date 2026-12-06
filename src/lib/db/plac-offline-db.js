"use strict";
// src/lib/db/plac-offline-db.ts
// Kolejka offline dla meldunków kierowcy (/plac/meldunek) oparta o Dexie (IndexedDB).
// Przechowuje skompresowane zdjęcia (Blob[]), nagrania audio (Blob) oraz cache budów i hurtowni.
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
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
exports.placOfflineDb = void 0;
exports.enqueuePendingMeldunek = enqueuePendingMeldunek;
exports.listPendingMeldunki = listPendingMeldunki;
exports.updatePendingMeldunekStatus = updatePendingMeldunekStatus;
exports.removePendingMeldunek = removePendingMeldunek;
exports.saveOfflineCache = saveOfflineCache;
exports.loadOfflineCache = loadOfflineCache;
var dexie_1 = require("dexie");
var PesamPlacOfflineDatabase = /** @class */ (function (_super) {
    __extends(PesamPlacOfflineDatabase, _super);
    function PesamPlacOfflineDatabase() {
        var _this = _super.call(this, 'PesamPlacOfflineDB') || this;
        _this.version(1).stores({
            pending_meldunki: 'id, mode, status, created_at',
            cache: 'key',
        });
        return _this;
    }
    return PesamPlacOfflineDatabase;
}(dexie_1.default));
exports.placOfflineDb = new PesamPlacOfflineDatabase();
function enqueuePendingMeldunek(item) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.placOfflineDb.pending_meldunki.put(item)];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function listPendingMeldunki() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, exports.placOfflineDb.pending_meldunki.orderBy('created_at').toArray()];
        });
    });
}
function updatePendingMeldunekStatus(id, status, errorMsg) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.placOfflineDb.pending_meldunki.update(id, {
                        status: status,
                        error_msg: errorMsg !== null && errorMsg !== void 0 ? errorMsg : null,
                    })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function removePendingMeldunek(id) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.placOfflineDb.pending_meldunki.delete(id)];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function saveOfflineCache(key, data) {
    return __awaiter(this, void 0, void 0, function () {
        var json, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    json = JSON.stringify(data);
                    try {
                        if (typeof window !== 'undefined' && window.localStorage) {
                            window.localStorage.setItem("pesam_plac_".concat(key), json);
                        }
                    }
                    catch (_c) {
                        // ignore storage quota errors
                    }
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, exports.placOfflineDb.cache.put({
                            key: key,
                            value: json,
                            updated_at: new Date().toISOString(),
                        })];
                case 2:
                    _b.sent();
                    return [3 /*break*/, 4];
                case 3:
                    _a = _b.sent();
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function loadOfflineCache(key) {
    return __awaiter(this, void 0, void 0, function () {
        var entry, _a, raw;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, exports.placOfflineDb.cache.get(key)];
                case 1:
                    entry = _b.sent();
                    if (entry === null || entry === void 0 ? void 0 : entry.value) {
                        return [2 /*return*/, JSON.parse(entry.value)];
                    }
                    return [3 /*break*/, 3];
                case 2:
                    _a = _b.sent();
                    return [3 /*break*/, 3];
                case 3:
                    try {
                        if (typeof window !== 'undefined' && window.localStorage) {
                            raw = window.localStorage.getItem("pesam_plac_".concat(key));
                            if (raw)
                                return [2 /*return*/, JSON.parse(raw)];
                        }
                    }
                    catch (_c) {
                        // ignore
                    }
                    return [2 /*return*/, null];
            }
        });
    });
}
