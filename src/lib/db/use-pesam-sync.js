// src/lib/db/use-pesam-sync.ts
// =============================================================================
// React Hook — zarządza synchronizacją i udostępnia dane komponentom
// Użycie: const { vehicles, repairs, isSyncing, forceSync } = usePesamSync()
// =============================================================================
'use client';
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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.usePesamSync = usePesamSync;
var react_1 = require("react");
var pesam_db_1 = require("./pesam-db");
var sync_service_1 = require("./sync-service");
function usePesamSync() {
    var _this = this;
    var _a = (0, react_1.useState)([]), vehicles = _a[0], setVehicles = _a[1];
    var _b = (0, react_1.useState)([]), repairs = _b[0], setRepairs = _b[1];
    var _c = (0, react_1.useState)(false), isSyncing = _c[0], setIsSyncing = _c[1];
    var _d = (0, react_1.useState)('Inicjalizacja...'), syncStatus = _d[0], setSyncStatus = _d[1];
    var _e = (0, react_1.useState)(null), lastSyncResult = _e[0], setLastSyncResult = _e[1];
    // Odświeżenie danych z lokalnej IndexedDB (bez zapytań do Firestore)
    var refreshLocal = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var _a, v, r;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4 /*yield*/, Promise.all([
                        (0, pesam_db_1.localGetAllVehicles)(),
                        (0, pesam_db_1.localGetAllRepairs)()
                    ])];
                case 1:
                    _a = _b.sent(), v = _a[0], r = _a[1];
                    setVehicles(v);
                    setRepairs(r);
                    return [2 /*return*/];
            }
        });
    }); }, []);
    // Pełna synchronizacja z Firestore (przyrostowa)
    var runSync = (0, react_1.useCallback)(function () {
        var args_1 = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            args_1[_i] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([], args_1, true), void 0, function (force) {
            var syncFn, result, err_1;
            if (force === void 0) { force = false; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setIsSyncing(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 4, 6, 7]);
                        syncFn = force ? sync_service_1.forceFullResync : sync_service_1.syncWithFirestore;
                        return [4 /*yield*/, syncFn(function (msg) { return setSyncStatus(msg); })];
                    case 2:
                        result = _a.sent();
                        setLastSyncResult(result);
                        setSyncStatus(result.wasFullSync
                            ? "\u2713 Pierwsze pobieranie: ".concat(result.vehiclesAdded, " pojazd\u00F3w, ").concat(result.repairsAdded, " napraw")
                            : result.vehiclesAdded + result.repairsAdded > 0
                                ? "\u2713 Zaktualizowano: +".concat(result.vehiclesAdded, " pojazd\u00F3w, +").concat(result.repairsAdded, " napraw")
                                : '✓ Dane aktualne');
                        // Załaduj świeże dane z IndexedDB do stanu React
                        return [4 /*yield*/, refreshLocal()];
                    case 3:
                        // Załaduj świeże dane z IndexedDB do stanu React
                        _a.sent();
                        return [3 /*break*/, 7];
                    case 4:
                        err_1 = _a.sent();
                        console.error('[usePesamSync]', err_1);
                        setSyncStatus("\u274C B\u0142\u0105d synchronizacji: ".concat(err_1.message));
                        // Nawet przy błędzie syncu — załaduj co jest lokalnie
                        return [4 /*yield*/, refreshLocal()];
                    case 5:
                        // Nawet przy błędzie syncu — załaduj co jest lokalnie
                        _a.sent();
                        return [3 /*break*/, 7];
                    case 6:
                        setIsSyncing(false);
                        return [7 /*endfinally*/];
                    case 7: return [2 /*return*/];
                }
            });
        });
    }, [refreshLocal]);
    // Publiczna funkcja wymuszenia pełnego resyncu (np. przycisk w UI)
    var forceSync = (0, react_1.useCallback)(function () { return runSync(true); }, [runSync]);
    // Uruchom sync automatycznie przy montowaniu komponentu
    (0, react_1.useEffect)(function () {
        runSync(false);
    }, [runSync]);
    return { vehicles: vehicles, repairs: repairs, isSyncing: isSyncing, syncStatus: syncStatus, lastSyncResult: lastSyncResult, forceSync: forceSync, refreshLocal: refreshLocal };
}
