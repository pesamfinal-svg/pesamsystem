"use strict";
// src/lib/biuro/storage-cleanup.ts
//
// Moduł retencji oryginalnych plików PDF/skanów w Firebase Storage (`biuro_originals/`).
// Po 60 dniach (2 miesiącach) usuwa ciężkie pliki binarne ze Storage,
// zachowując w całości rekordy księgowe (pozycje, kwoty, powiązania WZ<->FV, logi) w Firestore.
//
// Opcjonalna reguła GCP Storage Lifecycle dla bucketu (dodatkowe zabezpieczenie po stronie GCS):
// {
//   "lifecycle": {
//     "rule": [
//       {
//         "action": { "type": "Delete" },
//         "condition": { "age": 60, "matchesPrefix": ["biuro_originals/"] }
//       }
//     ]
//   }
// }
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
exports.cleanupExpiredBiuroOriginals = cleanupExpiredBiuroOriginals;
var admin_1 = require("@/lib/firebase/admin");
var biuro_logger_1 = require("@/lib/biuro/biuro-logger");
function cleanupExpiredBiuroOriginals() {
    return __awaiter(this, arguments, void 0, function (retentionDays, force) {
        var now, nowIso, settingsRef, settingsSnap, lastRun, diffMs, _a, bucketName, bucket, deletedDeliveriesCount, deletedInvoicesCount, deletedOrphansCount, expiredDelSnap, _i, _b, docSnap, data, sf, err_1, err_2, expiredInvSnap, _c, _d, docSnap, data, sf, err_3, err_4, cutoffMs, files, _e, files_1, f, createdStr, createdMs, err_5, _f, totalDeleted;
        var _g, _h, _j;
        if (retentionDays === void 0) { retentionDays = 60; }
        if (force === void 0) { force = false; }
        return __generator(this, function (_k) {
            switch (_k.label) {
                case 0:
                    now = new Date();
                    nowIso = now.toISOString();
                    settingsRef = admin_1.adminDb.doc('settings/biuro_storage_retention');
                    if (!!force) return [3 /*break*/, 4];
                    _k.label = 1;
                case 1:
                    _k.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, settingsRef.get()];
                case 2:
                    settingsSnap = _k.sent();
                    if (settingsSnap.exists) {
                        lastRun = (_g = settingsSnap.data()) === null || _g === void 0 ? void 0 : _g.last_run_at;
                        if (lastRun) {
                            diffMs = now.getTime() - Date.parse(lastRun);
                            if (!Number.isNaN(diffMs) && diffMs < 24 * 60 * 60 * 1000) {
                                return [2 /*return*/, {
                                        skipped: true,
                                        reason: 'Ostatnie czyszczenie wykonano mniej niż 24h temu.',
                                        deletedDeliveriesCount: 0,
                                        deletedInvoicesCount: 0,
                                        deletedOrphansCount: 0,
                                        ranAt: nowIso,
                                    }];
                            }
                        }
                    }
                    return [3 /*break*/, 4];
                case 3:
                    _a = _k.sent();
                    return [3 /*break*/, 4];
                case 4:
                    bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    deletedDeliveriesCount = 0;
                    deletedInvoicesCount = 0;
                    deletedOrphansCount = 0;
                    _k.label = 5;
                case 5:
                    _k.trys.push([5, 14, , 15]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_deliveries')
                            .where('metadata.source_file.expires_at', '<', nowIso)
                            .limit(200)
                            .get()];
                case 6:
                    expiredDelSnap = _k.sent();
                    _i = 0, _b = expiredDelSnap.docs;
                    _k.label = 7;
                case 7:
                    if (!(_i < _b.length)) return [3 /*break*/, 13];
                    docSnap = _b[_i];
                    data = docSnap.data();
                    sf = (_h = data === null || data === void 0 ? void 0 : data.metadata) === null || _h === void 0 ? void 0 : _h.source_file;
                    if (!sf || sf.deleted_at || !sf.storage_path)
                        return [3 /*break*/, 12];
                    _k.label = 8;
                case 8:
                    _k.trys.push([8, 11, , 12]);
                    return [4 /*yield*/, bucket.file(sf.storage_path).delete({ ignoreNotFound: true })];
                case 9:
                    _k.sent();
                    return [4 /*yield*/, docSnap.ref.update({
                            'metadata.source_file.deleted_at': nowIso,
                        })];
                case 10:
                    _k.sent();
                    deletedDeliveriesCount++;
                    return [3 /*break*/, 12];
                case 11:
                    err_1 = _k.sent();
                    console.warn("[storage-cleanup] B\u0142\u0105d usuwania WZ ".concat(docSnap.id, ":"), err_1);
                    return [3 /*break*/, 12];
                case 12:
                    _i++;
                    return [3 /*break*/, 7];
                case 13: return [3 /*break*/, 15];
                case 14:
                    err_2 = _k.sent();
                    console.warn('[storage-cleanup] Query reconciled_deliveries warning:', err_2);
                    return [3 /*break*/, 15];
                case 15:
                    _k.trys.push([15, 24, , 25]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_invoices')
                            .where('source_file.expires_at', '<', nowIso)
                            .limit(200)
                            .get()];
                case 16:
                    expiredInvSnap = _k.sent();
                    _c = 0, _d = expiredInvSnap.docs;
                    _k.label = 17;
                case 17:
                    if (!(_c < _d.length)) return [3 /*break*/, 23];
                    docSnap = _d[_c];
                    data = docSnap.data();
                    sf = data === null || data === void 0 ? void 0 : data.source_file;
                    if (!sf || sf.deleted_at || !sf.storage_path)
                        return [3 /*break*/, 22];
                    _k.label = 18;
                case 18:
                    _k.trys.push([18, 21, , 22]);
                    return [4 /*yield*/, bucket.file(sf.storage_path).delete({ ignoreNotFound: true })];
                case 19:
                    _k.sent();
                    return [4 /*yield*/, docSnap.ref.update({
                            'source_file.deleted_at': nowIso,
                        })];
                case 20:
                    _k.sent();
                    deletedInvoicesCount++;
                    return [3 /*break*/, 22];
                case 21:
                    err_3 = _k.sent();
                    console.warn("[storage-cleanup] B\u0142\u0105d usuwania FV ".concat(docSnap.id, ":"), err_3);
                    return [3 /*break*/, 22];
                case 22:
                    _c++;
                    return [3 /*break*/, 17];
                case 23: return [3 /*break*/, 25];
                case 24:
                    err_4 = _k.sent();
                    console.warn('[storage-cleanup] Query reconciled_invoices warning:', err_4);
                    return [3 /*break*/, 25];
                case 25:
                    _k.trys.push([25, 31, , 32]);
                    cutoffMs = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
                    return [4 /*yield*/, bucket.getFiles({ prefix: 'biuro_originals/', maxResults: 300 })];
                case 26:
                    files = (_k.sent())[0];
                    _e = 0, files_1 = files;
                    _k.label = 27;
                case 27:
                    if (!(_e < files_1.length)) return [3 /*break*/, 30];
                    f = files_1[_e];
                    createdStr = (_j = f.metadata) === null || _j === void 0 ? void 0 : _j.timeCreated;
                    if (!createdStr)
                        return [3 /*break*/, 29];
                    createdMs = Date.parse(createdStr);
                    if (!(!Number.isNaN(createdMs) && createdMs < cutoffMs)) return [3 /*break*/, 29];
                    return [4 /*yield*/, f.delete({ ignoreNotFound: true })];
                case 28:
                    _k.sent();
                    deletedOrphansCount++;
                    _k.label = 29;
                case 29:
                    _e++;
                    return [3 /*break*/, 27];
                case 30: return [3 /*break*/, 32];
                case 31:
                    err_5 = _k.sent();
                    console.warn('[storage-cleanup] Orphan cleanup warning:', err_5);
                    return [3 /*break*/, 32];
                case 32:
                    _k.trys.push([32, 34, , 35]);
                    return [4 /*yield*/, settingsRef.set({
                            last_run_at: nowIso,
                            retention_days: retentionDays,
                            last_deleted_deliveries: deletedDeliveriesCount,
                            last_deleted_invoices: deletedInvoicesCount,
                            last_deleted_orphans: deletedOrphansCount,
                        }, { merge: true })];
                case 33:
                    _k.sent();
                    return [3 /*break*/, 35];
                case 34:
                    _f = _k.sent();
                    return [3 /*break*/, 35];
                case 35:
                    totalDeleted = deletedDeliveriesCount + deletedInvoicesCount + deletedOrphansCount;
                    if (!(totalDeleted > 0 || force)) return [3 /*break*/, 37];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: "CLEANUP-".concat(nowIso.slice(0, 10)),
                            file_name: 'biuro_originals/',
                            step: 'STORAGE_RETENTION_CLEANUP',
                            level: 'INFO',
                            message: "Retencja 60 dni: usuni\u0119to ".concat(deletedDeliveriesCount, " skan\u00F3w WZ, ").concat(deletedInvoicesCount, " skan\u00F3w FV oraz ").concat(deletedOrphansCount, " osieroconych plik\u00F3w."),
                        })];
                case 36:
                    _k.sent();
                    _k.label = 37;
                case 37: return [2 /*return*/, {
                        skipped: false,
                        deletedDeliveriesCount: deletedDeliveriesCount,
                        deletedInvoicesCount: deletedInvoicesCount,
                        deletedOrphansCount: deletedOrphansCount,
                        ranAt: nowIso,
                    }];
            }
        });
    });
}
