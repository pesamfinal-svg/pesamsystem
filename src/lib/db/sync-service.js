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
exports.syncWithFirestore = syncWithFirestore;
exports.forceFullResync = forceFullResync;
// src/lib/db/sync-service.ts
// =============================================================================
// PESAM Fleet — Serwis synchronizacji Firestore ↔ IndexedDB
// Logika: pobierz TYLKO to co się zmieniło od ostatniej synchronizacji
// =============================================================================
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var pesam_db_1 = require("./pesam-db");
// ─────────────────────────────────────────────────────────────────────────────
// GŁÓWNA FUNKCJA SYNCHRONIZACJI
// Wywołaj ją przy starcie aplikacji (np. w layout.tsx lub głównym komponencie)
// ─────────────────────────────────────────────────────────────────────────────
function syncWithFirestore(onProgress) {
    return __awaiter(this, void 0, void 0, function () {
        var log, syncedAt, vehiclesAdded, repairsAdded, wasFullSync, lastVehicleSync, snap, vehicles, snap, vehicles, lastRepairSync, snap, repairs, snap, repairs;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    log = function (msg) {
                        console.log("[PESAM Sync] ".concat(msg));
                        onProgress === null || onProgress === void 0 ? void 0 : onProgress(msg);
                    };
                    syncedAt = new Date().toISOString();
                    vehiclesAdded = 0;
                    repairsAdded = 0;
                    wasFullSync = false;
                    return [4 /*yield*/, (0, pesam_db_1.getLastVehicleSync)()];
                case 1:
                    lastVehicleSync = _a.sent();
                    if (!!lastVehicleSync) return [3 /*break*/, 4];
                    // PIERWSZE URUCHOMIENIE — pobierz wszystkie pojazdy
                    log('Pierwsze uruchomienie: pobieram wszystkie pojazdy z Firestore...');
                    wasFullSync = true;
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, 'vehicles'), (0, firestore_1.orderBy)('brand', 'asc')))];
                case 2:
                    snap = _a.sent();
                    vehicles = snap.docs.map(function (doc) {
                        var d = doc.data();
                        return {
                            id: doc.id,
                            brand: d.brand || 'Nieznany',
                            model: d.model || 'Nieznany',
                            year: d.year || 2000,
                            registration: d.registration || 'Brak tablic',
                            summerTires: d.summerTires || 'Tak',
                            winterTires: d.winterTires || 'Tak',
                            currentTires: d.currentTires || 'Letnie',
                            inspectionDate: d.inspectionDate || '',
                            dateAdded: d.dateAdded || '',
                            initialMileage: d.initialMileage || 0,
                            // Stare rekordy bez updatedAt dostają datę dodania lub "bardzo starą"
                            updatedAt: d.updatedAt || d.dateAdded || '2020-01-01T00:00:00.000Z'
                        };
                    });
                    // Zapisz wszystkie do IndexedDB jedną transakcją (szybko)
                    return [4 /*yield*/, pesam_db_1.pesamDb.vehicles.bulkPut(vehicles)];
                case 3:
                    // Zapisz wszystkie do IndexedDB jedną transakcją (szybko)
                    _a.sent();
                    vehiclesAdded = vehicles.length;
                    log("\u2713 Zapisano ".concat(vehicles.length, " pojazd\u00F3w do lokalnej bazy."));
                    return [3 /*break*/, 8];
                case 4:
                    // KOLEJNE URUCHOMIENIA — pobierz tylko zmienione od ostatniego syncu
                    log("Sync przyrostowy pojazd\u00F3w (od: ".concat(lastVehicleSync, ")..."));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, 'vehicles'), (0, firestore_1.where)('updatedAt', '>', lastVehicleSync), (0, firestore_1.orderBy)('updatedAt', 'desc')))];
                case 5:
                    snap = _a.sent();
                    if (!!snap.empty) return [3 /*break*/, 7];
                    vehicles = snap.docs.map(function (doc) {
                        var d = doc.data();
                        return {
                            id: doc.id,
                            brand: d.brand || 'Nieznany',
                            model: d.model || 'Nieznany',
                            year: d.year || 2000,
                            registration: d.registration || 'Brak tablic',
                            summerTires: d.summerTires || 'Tak',
                            winterTires: d.winterTires || 'Tak',
                            currentTires: d.currentTires || 'Letnie',
                            inspectionDate: d.inspectionDate || '',
                            dateAdded: d.dateAdded || '',
                            initialMileage: d.initialMileage || 0,
                            updatedAt: d.updatedAt || syncedAt
                        };
                    });
                    return [4 /*yield*/, pesam_db_1.pesamDb.vehicles.bulkPut(vehicles)];
                case 6:
                    _a.sent();
                    vehiclesAdded = vehicles.length;
                    log("\u2713 Zaktualizowano ".concat(vehicles.length, " pojazd\u00F3w."));
                    return [3 /*break*/, 8];
                case 7:
                    log('✓ Pojazdy aktualne — brak zmian w Firestore.');
                    _a.label = 8;
                case 8: return [4 /*yield*/, (0, pesam_db_1.setLastVehicleSync)(syncedAt)];
                case 9:
                    _a.sent();
                    return [4 /*yield*/, (0, pesam_db_1.getLastRepairSync)()];
                case 10:
                    lastRepairSync = _a.sent();
                    if (!!lastRepairSync) return [3 /*break*/, 13];
                    // PIERWSZE URUCHOMIENIE — pobierz wszystkie naprawy
                    log('Pierwsze uruchomienie: pobieram wszystkie naprawy z Firestore...');
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, 'repairs'))];
                case 11:
                    snap = _a.sent();
                    repairs = snap.docs.map(function (doc) {
                        var d = doc.data();
                        // Parsowanie kosztu (zabezpieczenie przed starymi stringami)
                        var cost = 0;
                        if (typeof d.cost === 'number')
                            cost = d.cost;
                        else if (typeof d.cost === 'string')
                            cost = parseFloat(d.cost.replace(/[^0-9.]/g, '')) || 0;
                        return {
                            id: doc.id,
                            vehicleId: d.vehicleId || '',
                            date: d.date || '2020-01-01',
                            cost: cost,
                            accountingNumber: d.accountingNumber || '',
                            mileage: d.mileage || 0,
                            comments: d.comments || '',
                            location: d.location || '',
                            // Kompatybilność wsteczna: stare rekordy mogą mieć repairType zamiast category
                            category: d.category || d.repairType || 'Inne',
                            invoiceUrl: d.invoiceUrl || '',
                            legacyId: d.legacyId || '',
                            partsList: Array.isArray(d.partsList) ? d.partsList : [],
                            registrationNumberFromInvoice: d.registrationNumberFromInvoice || '',
                            hasAiData: d.hasAiData || false,
                            // Stare rekordy: użyj daty naprawy jako updatedAt
                            updatedAt: d.updatedAt || (d.date ? "".concat(d.date, "T00:00:00.000Z") : '2020-01-01T00:00:00.000Z')
                        };
                    });
                    return [4 /*yield*/, pesam_db_1.pesamDb.repairs.bulkPut(repairs)];
                case 12:
                    _a.sent();
                    repairsAdded = repairs.length;
                    log("\u2713 Zapisano ".concat(repairs.length, " napraw do lokalnej bazy."));
                    return [3 /*break*/, 17];
                case 13:
                    // KOLEJNE URUCHOMIENIA — tylko nowe/zmienione naprawy
                    log("Sync przyrostowy napraw (od: ".concat(lastRepairSync, ")..."));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, 'repairs'), (0, firestore_1.where)('updatedAt', '>', lastRepairSync), (0, firestore_1.orderBy)('updatedAt', 'desc')))];
                case 14:
                    snap = _a.sent();
                    if (!!snap.empty) return [3 /*break*/, 16];
                    repairs = snap.docs.map(function (doc) {
                        var d = doc.data();
                        var cost = 0;
                        if (typeof d.cost === 'number')
                            cost = d.cost;
                        else if (typeof d.cost === 'string')
                            cost = parseFloat(d.cost.replace(/[^0-9.]/g, '')) || 0;
                        return {
                            id: doc.id,
                            vehicleId: d.vehicleId || '',
                            date: d.date || '2020-01-01',
                            cost: cost,
                            accountingNumber: d.accountingNumber || '',
                            mileage: d.mileage || 0,
                            comments: d.comments || '',
                            location: d.location || '',
                            category: d.category || d.repairType || 'Inne',
                            invoiceUrl: d.invoiceUrl || '',
                            legacyId: d.legacyId || '',
                            partsList: Array.isArray(d.partsList) ? d.partsList : [],
                            registrationNumberFromInvoice: d.registrationNumberFromInvoice || '',
                            hasAiData: d.hasAiData || false,
                            updatedAt: d.updatedAt || syncedAt
                        };
                    });
                    return [4 /*yield*/, pesam_db_1.pesamDb.repairs.bulkPut(repairs)];
                case 15:
                    _a.sent();
                    repairsAdded = repairs.length;
                    log("\u2713 Zaktualizowano ".concat(repairs.length, " napraw."));
                    return [3 /*break*/, 17];
                case 16:
                    log('✓ Naprawy aktualne — brak zmian w Firestore.');
                    _a.label = 17;
                case 17: return [4 /*yield*/, (0, pesam_db_1.setLastRepairSync)(syncedAt)];
                case 18:
                    _a.sent();
                    return [2 /*return*/, { vehiclesAdded: vehiclesAdded, repairsAdded: repairsAdded, wasFullSync: wasFullSync, syncedAt: syncedAt }];
            }
        });
    });
}
// ─────────────────────────────────────────────────────────────────────────────
// FUNKCJA: WYMUŚ PEŁNĄ RESYNCHRONIZACJĘ
// Użyj gdy podejrzewasz że lokalna baza jest nieaktualna
// ─────────────────────────────────────────────────────────────────────────────
function forceFullResync(onProgress) {
    return __awaiter(this, void 0, void 0, function () {
        var log;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    log = function (msg) { return onProgress === null || onProgress === void 0 ? void 0 : onProgress(msg); };
                    log('Resetuję znaczniki synchronizacji...');
                    // Kasujemy timestamps — przy następnym syncWithFirestore pobierze wszystko od nowa
                    return [4 /*yield*/, pesam_db_1.pesamDb.meta.delete('lastVehicleSync')];
                case 1:
                    // Kasujemy timestamps — przy następnym syncWithFirestore pobierze wszystko od nowa
                    _a.sent();
                    return [4 /*yield*/, pesam_db_1.pesamDb.meta.delete('lastRepairSync')];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, pesam_db_1.pesamDb.vehicles.clear()];
                case 3:
                    _a.sent();
                    return [4 /*yield*/, pesam_db_1.pesamDb.repairs.clear()];
                case 4:
                    _a.sent();
                    log('Rozpoczynam pełną synchronizację...');
                    return [2 /*return*/, syncWithFirestore(onProgress)];
            }
        });
    });
}
