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
exports.migrateUpdatedAtField = migrateUpdatedAtField;
// src/lib/db/migrate-updated-at.ts
// =============================================================================
// PESAM Fleet — Jednorazowy skrypt migracji
// Dodaje pole updatedAt do wszystkich starych napraw i pojazdów w Firestore.
// URUCHOM RAZ, potem możesz ten plik usunąć.
// =============================================================================
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
// ─────────────────────────────────────────────────────────────────────────────
// Firestore writeBatch ma limit 500 operacji — ta funkcja obsługuje to auto
// ─────────────────────────────────────────────────────────────────────────────
function runBatchedUpdates(updates) {
    return __awaiter(this, void 0, void 0, function () {
        var BATCH_SIZE, totalUpdated, i, chunk, batch, _i, chunk_1, update, ref;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    BATCH_SIZE = 499;
                    totalUpdated = 0;
                    i = 0;
                    _a.label = 1;
                case 1:
                    if (!(i < updates.length)) return [3 /*break*/, 4];
                    chunk = updates.slice(i, i + BATCH_SIZE);
                    batch = (0, firestore_1.writeBatch)(config_1.db);
                    for (_i = 0, chunk_1 = chunk; _i < chunk_1.length; _i++) {
                        update = chunk_1[_i];
                        ref = (0, firestore_1.doc)(config_1.db, update.collectionName, update.id);
                        batch.update(ref, update.data);
                    }
                    return [4 /*yield*/, batch.commit()];
                case 2:
                    _a.sent();
                    totalUpdated += chunk.length;
                    console.log("[Migracja] Zapisano batch ".concat(Math.ceil((i + 1) / BATCH_SIZE), ": ").concat(totalUpdated, " rekord\u00F3w..."));
                    _a.label = 3;
                case 3:
                    i += BATCH_SIZE;
                    return [3 /*break*/, 1];
                case 4: return [2 /*return*/, totalUpdated];
            }
        });
    });
}
// ─────────────────────────────────────────────────────────────────────────────
// GŁÓWNA FUNKCJA MIGRACJI
// ─────────────────────────────────────────────────────────────────────────────
function migrateUpdatedAtField(onProgress) {
    return __awaiter(this, void 0, void 0, function () {
        var log, errors, vehiclesUpdated, repairsUpdated, vehiclesSnap, vehicleUpdates, _i, _a, docSnap, data, updatedAt, err_1, msg, repairsSnap, repairUpdates, _b, _c, docSnap, data, updatedAt, err_2, msg;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    log = function (msg) {
                        console.log("[Migracja] ".concat(msg));
                        onProgress === null || onProgress === void 0 ? void 0 : onProgress(msg);
                    };
                    errors = [];
                    vehiclesUpdated = 0;
                    repairsUpdated = 0;
                    // ─────────────────────────────────────────────────────────────────────────
                    // 1. MIGRACJA POJAZDÓW
                    // ─────────────────────────────────────────────────────────────────────────
                    log('Skanowanie pojazdów...');
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 6, , 7]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, 'vehicles'))];
                case 2:
                    vehiclesSnap = _d.sent();
                    vehicleUpdates = [];
                    for (_i = 0, _a = vehiclesSnap.docs; _i < _a.length; _i++) {
                        docSnap = _a[_i];
                        data = docSnap.data();
                        // Pomijamy rekordy które już mają updatedAt
                        if (data.updatedAt)
                            continue;
                        updatedAt = data.dateAdded
                            ? "".concat(data.dateAdded, "T00:00:00.000Z")
                            : '2020-01-01T00:00:00.000Z';
                        vehicleUpdates.push({
                            id: docSnap.id,
                            collectionName: 'vehicles',
                            data: { updatedAt: updatedAt }
                        });
                    }
                    if (!(vehicleUpdates.length > 0)) return [3 /*break*/, 4];
                    log("Znaleziono ".concat(vehicleUpdates.length, " pojazd\u00F3w bez updatedAt. Aktualizuj\u0119..."));
                    return [4 /*yield*/, runBatchedUpdates(vehicleUpdates)];
                case 3:
                    vehiclesUpdated = _d.sent();
                    log("\u2713 Zaktualizowano ".concat(vehiclesUpdated, " pojazd\u00F3w."));
                    return [3 /*break*/, 5];
                case 4:
                    log('✓ Wszystkie pojazdy już mają pole updatedAt — pomijam.');
                    _d.label = 5;
                case 5: return [3 /*break*/, 7];
                case 6:
                    err_1 = _d.sent();
                    msg = "B\u0142\u0105d migracji pojazd\u00F3w: ".concat(err_1.message);
                    errors.push(msg);
                    log("\u274C ".concat(msg));
                    return [3 /*break*/, 7];
                case 7:
                    // ─────────────────────────────────────────────────────────────────────────
                    // 2. MIGRACJA NAPRAW
                    // ─────────────────────────────────────────────────────────────────────────
                    log('Skanowanie napraw...');
                    _d.label = 8;
                case 8:
                    _d.trys.push([8, 13, , 14]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, 'repairs'))];
                case 9:
                    repairsSnap = _d.sent();
                    repairUpdates = [];
                    for (_b = 0, _c = repairsSnap.docs; _b < _c.length; _b++) {
                        docSnap = _c[_b];
                        data = docSnap.data();
                        // Pomijamy rekordy które już mają updatedAt
                        if (data.updatedAt)
                            continue;
                        updatedAt = data.date
                            ? "".concat(data.date, "T00:00:00.000Z")
                            : '2020-01-01T00:00:00.000Z';
                        repairUpdates.push({
                            id: docSnap.id,
                            collectionName: 'repairs',
                            data: { updatedAt: updatedAt }
                        });
                    }
                    if (!(repairUpdates.length > 0)) return [3 /*break*/, 11];
                    log("Znaleziono ".concat(repairUpdates.length, " napraw bez updatedAt. Aktualizuj\u0119..."));
                    return [4 /*yield*/, runBatchedUpdates(repairUpdates)];
                case 10:
                    repairsUpdated = _d.sent();
                    log("\u2713 Zaktualizowano ".concat(repairsUpdated, " napraw."));
                    return [3 /*break*/, 12];
                case 11:
                    log('✓ Wszystkie naprawy już mają pole updatedAt — pomijam.');
                    _d.label = 12;
                case 12: return [3 /*break*/, 14];
                case 13:
                    err_2 = _d.sent();
                    msg = "B\u0142\u0105d migracji napraw: ".concat(err_2.message);
                    errors.push(msg);
                    log("\u274C ".concat(msg));
                    return [3 /*break*/, 14];
                case 14:
                    log('🎉 Migracja zakończona!');
                    return [2 /*return*/, { vehiclesUpdated: vehiclesUpdated, repairsUpdated: repairsUpdated, errors: errors }];
            }
        });
    });
}
