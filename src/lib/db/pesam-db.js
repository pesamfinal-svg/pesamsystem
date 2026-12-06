"use strict";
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
exports.pesamDb = void 0;
exports.localGetAllVehicles = localGetAllVehicles;
exports.localGetRepairsForVehicle = localGetRepairsForVehicle;
exports.localGetAllRepairs = localGetAllRepairs;
exports.getLastVehicleSync = getLastVehicleSync;
exports.getLastRepairSync = getLastRepairSync;
exports.setLastVehicleSync = setLastVehicleSync;
exports.setLastRepairSync = setLastRepairSync;
exports.clearLocalDatabase = clearLocalDatabase;
// src/lib/db/pesam-db.ts
// =============================================================================
// PESAM Fleet — Lokalna baza danych IndexedDB (Dexie.js)
// Zastępuje ulotny cache useState. Dane przeżywają odświeżenie strony.
// =============================================================================
var dexie_1 = require("dexie");
// ─────────────────────────────────────────────────────────────────────────────
// DEFINICJA BAZY DEXIE
// ─────────────────────────────────────────────────────────────────────────────
var PesamDatabase = /** @class */ (function (_super) {
    __extends(PesamDatabase, _super);
    function PesamDatabase() {
        var _this = _super.call(this, 'PesamFleetDB') || this; // Nazwa bazy w przeglądarce
        _this.version(1).stores({
            // Indeksy: pierwsze pole = klucz główny, reszta = pola do szybkiego wyszukiwania
            vehicles: 'id, brand, registration, updatedAt',
            repairs: 'id, vehicleId, date, category, updatedAt',
            meta: 'key'
        });
        return _this;
    }
    return PesamDatabase;
}(dexie_1.default));
// Singleton — jedna instancja na całą aplikację
exports.pesamDb = new PesamDatabase();
// ─────────────────────────────────────────────────────────────────────────────
// POMOCNICZE FUNKCJE ODCZYTU (używane przez AI Analyst i komponenty React)
// ─────────────────────────────────────────────────────────────────────────────
/** Pobiera wszystkie pojazdy z lokalnej bazy */
function localGetAllVehicles() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, exports.pesamDb.vehicles.orderBy('brand').toArray()];
        });
    });
}
/** Pobiera naprawy dla konkretnego pojazdu */
function localGetRepairsForVehicle(vehicleId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, exports.pesamDb.repairs
                    .where('vehicleId').equals(vehicleId)
                    .sortBy('date')
                    .then(function (arr) { return arr.reverse(); })]; // Najnowsze pierwsze
        });
    });
}
/** Pobiera wszystkie naprawy (dla AI Analyst) */
function localGetAllRepairs() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, exports.pesamDb.repairs.toArray()];
        });
    });
}
/** Sprawdza kiedy ostatnio synchronizowano pojazdy */
function getLastVehicleSync() {
    return __awaiter(this, void 0, void 0, function () {
        var meta;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.pesamDb.meta.get('lastVehicleSync')];
                case 1:
                    meta = _a.sent();
                    return [2 /*return*/, (meta === null || meta === void 0 ? void 0 : meta.value) || null];
            }
        });
    });
}
/** Sprawdza kiedy ostatnio synchronizowano naprawy */
function getLastRepairSync() {
    return __awaiter(this, void 0, void 0, function () {
        var meta;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.pesamDb.meta.get('lastRepairSync')];
                case 1:
                    meta = _a.sent();
                    return [2 /*return*/, (meta === null || meta === void 0 ? void 0 : meta.value) || null];
            }
        });
    });
}
/** Zapisuje timestamp ostatniej synchronizacji */
function setLastVehicleSync(timestamp) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.pesamDb.meta.put({ key: 'lastVehicleSync', value: timestamp })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function setLastRepairSync(timestamp) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, exports.pesamDb.meta.put({ key: 'lastRepairSync', value: timestamp })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/** Czyści całą lokalną bazę (np. po wylogowaniu) */
function clearLocalDatabase() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, Promise.all([
                        exports.pesamDb.vehicles.clear(),
                        exports.pesamDb.repairs.clear(),
                        exports.pesamDb.meta.clear()
                    ])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
