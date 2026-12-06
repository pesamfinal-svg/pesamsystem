"use strict";
// src/lib/db/offline-plac-photos.ts
// Kolejka offline dla zdjęć i resztek z placu (IndexedDB)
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
exports.savePendingPhoto = savePendingPhoto;
exports.getPendingPhotos = getPendingPhotos;
exports.deletePendingPhoto = deletePendingPhoto;
exports.getPendingPhotosCount = getPendingPhotosCount;
exports.blobToDataUrl = blobToDataUrl;
var DB_NAME = "PesamPlacDB";
var STORE_NAME = "pending_photos";
var DB_VERSION = 1;
function openDB() {
    return new Promise(function (resolve, reject) {
        if (typeof window === "undefined" || !window.indexedDB) {
            return reject(new Error("IndexedDB is not supported"));
        }
        var request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = function () {
            var db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "id" });
            }
        };
        request.onsuccess = function () { return resolve(request.result); };
        request.onerror = function () { return reject(request.error); };
    });
}
/**
 * Zapisuje oczekujące zdjęcie do IndexedDB w telefonie
 */
function savePendingPhoto(item) {
    return __awaiter(this, void 0, void 0, function () {
        var db;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, openDB()];
                case 1:
                    db = _a.sent();
                    return [2 /*return*/, new Promise(function (resolve, reject) {
                            var tx = db.transaction(STORE_NAME, "readwrite");
                            var store = tx.objectStore(STORE_NAME);
                            var req = store.put(item);
                            req.onsuccess = function () { return resolve(); };
                            req.onerror = function () { return reject(req.error); };
                        })];
            }
        });
    });
}
/**
 * Pobiera wszystkie oczekujące zdjęcia z kolejki offline
 */
function getPendingPhotos() {
    return __awaiter(this, void 0, void 0, function () {
        var db_1, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, openDB()];
                case 1:
                    db_1 = _b.sent();
                    return [2 /*return*/, new Promise(function (resolve, reject) {
                            var tx = db_1.transaction(STORE_NAME, "readonly");
                            var store = tx.objectStore(STORE_NAME);
                            var req = store.getAll();
                            req.onsuccess = function () { return resolve(req.result || []); };
                            req.onerror = function () { return reject(req.error); };
                        })];
                case 2:
                    _a = _b.sent();
                    return [2 /*return*/, []];
                case 3: return [2 /*return*/];
            }
        });
    });
}
/**
 * Usuwa zsynchronizowane zdjęcie z kolejki offline
 */
function deletePendingPhoto(id) {
    return __awaiter(this, void 0, void 0, function () {
        var db;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, openDB()];
                case 1:
                    db = _a.sent();
                    return [2 /*return*/, new Promise(function (resolve, reject) {
                            var tx = db.transaction(STORE_NAME, "readwrite");
                            var store = tx.objectStore(STORE_NAME);
                            var req = store.delete(id);
                            req.onsuccess = function () { return resolve(); };
                            req.onerror = function () { return reject(req.error); };
                        })];
            }
        });
    });
}
/**
 * Zwraca liczbę oczekujących na wysłanie zdjęć
 */
function getPendingPhotosCount() {
    return __awaiter(this, void 0, void 0, function () {
        var db_2, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, openDB()];
                case 1:
                    db_2 = _b.sent();
                    return [2 /*return*/, new Promise(function (resolve, reject) {
                            var tx = db_2.transaction(STORE_NAME, "readonly");
                            var store = tx.objectStore(STORE_NAME);
                            var req = store.count();
                            req.onsuccess = function () { return resolve(req.result || 0); };
                            req.onerror = function () { return reject(req.error); };
                        })];
                case 2:
                    _a = _b.sent();
                    return [2 /*return*/, 0];
                case 3: return [2 /*return*/];
            }
        });
    });
}
/**
 * Konwertuje Blob na base64 DataURL (do trwałego podglądu w pamięci podręcznej)
 */
function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { return resolve(reader.result); };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}
