"use strict";
// src/lib/biuro/normalization/vendor-memory.agent.ts
//
// Podagent Profili Dostawców (Vendor Dialect Memory per NIP)
// Pamięć Firestore: vendor_catalogs/{nip}/items/{item_hash}
// Czysta baza: przechowuje wyłącznie rzeczywiste reguły z Firestore (bez sztucznych danych).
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
exports.VendorMemoryAgent = void 0;
var admin_1 = require("@/lib/firebase/admin");
var firestore_1 = require("firebase-admin/firestore");
var VendorMemoryAgent = /** @class */ (function () {
    function VendorMemoryAgent() {
    }
    /**
     * Oczyszcza nazwę towaru do znormalizowanego klucza słownikowego
     */
    VendorMemoryAgent.cleanKey = function (rawName) {
        return rawName
            .toUpperCase()
            .replace(/[ąćęłńóśźż]/g, function (match) {
            var map = {
                'ą': 'A', 'ć': 'C', 'ę': 'E', 'ł': 'L', 'ń': 'N',
                'ó': 'O', 'ś': 'S', 'ź': 'Z', 'ż': 'Z'
            };
            return map[match] || match;
        })
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .substring(0, 80);
    };
    /**
     * Generuje unikalny klucz w cache i Firestore
     */
    VendorMemoryAgent.createCacheKey = function (vendorNip, cleanKey) {
        var sanitizedNip = (vendorNip || 'UNKNOWN').replace(/\D/g, '');
        return "".concat(sanitizedNip, "::").concat(cleanKey);
    };
    /**
     * Wyszukuje pozycję w pamięci danego NIP-u (najpierw Cache w RAM, potem Firestore)
     */
    VendorMemoryAgent.lookupItem = function (vendorNip, rawName) {
        return __awaiter(this, void 0, void 0, function () {
            var cleanLookupKey, sanitizedNip, cacheKey, item, itemDocRef, snapshot, data, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        cleanLookupKey = this.cleanKey(rawName);
                        sanitizedNip = (vendorNip || '').replace(/\D/g, '');
                        cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey);
                        // 1. Sprawdzenie szybkiej pamięci lokalnej (Fast RAM Cache)
                        if (this.localCache.has(cacheKey)) {
                            item = this.localCache.get(cacheKey);
                            item.usage_count += 1;
                            item.last_used_at = new Date().toISOString();
                            return [2 /*return*/, item];
                        }
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 4, , 5]);
                        if (!sanitizedNip) return [3 /*break*/, 3];
                        itemDocRef = admin_1.adminDb.doc("vendor_catalogs/".concat(sanitizedNip, "/items/").concat(cleanLookupKey));
                        return [4 /*yield*/, itemDocRef.get()];
                    case 2:
                        snapshot = _a.sent();
                        if (snapshot.exists) {
                            data = snapshot.data();
                            this.localCache.set(cacheKey, data);
                            itemDocRef.update({
                                usage_count: firestore_1.FieldValue.increment(1),
                                last_used_at: new Date().toISOString()
                            }).catch(function () { });
                            return [2 /*return*/, data];
                        }
                        _a.label = 3;
                    case 3: return [3 /*break*/, 5];
                    case 4:
                        err_1 = _a.sent();
                        console.warn('[VendorMemoryAgent] Firestore lookup warning:', err_1);
                        return [3 /*break*/, 5];
                    case 5: return [2 /*return*/, null];
                }
            });
        });
    };
    /**
     * Zapisuje nowo poznaną regułę w Firestore oraz w cache RAM
     */
    VendorMemoryAgent.saveLearnedRule = function (item, vendorName) {
        return __awaiter(this, void 0, void 0, function () {
            var sanitizedNip, cleanLookupKey, cacheKey, enrichedItem, vendorDocRef, itemDocRef, err_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        sanitizedNip = (item.vendor_nip || '').replace(/\D/g, '');
                        cleanLookupKey = item.clean_lookup_key || this.cleanKey(item.vendor_raw_name);
                        cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey);
                        enrichedItem = __assign(__assign({}, item), { clean_lookup_key: cleanLookupKey, vendor_nip: sanitizedNip, usage_count: item.usage_count || 1, last_used_at: new Date().toISOString() });
                        // Zapis w pamięci RAM
                        this.localCache.set(cacheKey, enrichedItem);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 5, , 6]);
                        if (!sanitizedNip) return [3 /*break*/, 4];
                        vendorDocRef = admin_1.adminDb.doc("vendor_catalogs/".concat(sanitizedNip));
                        return [4 /*yield*/, vendorDocRef.set(__assign(__assign({ nip: sanitizedNip }, (vendorName ? { name: vendorName } : {})), { updated_at: new Date().toISOString() }), { merge: true })];
                    case 2:
                        _a.sent();
                        itemDocRef = admin_1.adminDb.doc("vendor_catalogs/".concat(sanitizedNip, "/items/").concat(cleanLookupKey));
                        return [4 /*yield*/, itemDocRef.set(enrichedItem, { merge: true })];
                    case 3:
                        _a.sent();
                        _a.label = 4;
                    case 4: return [3 /*break*/, 6];
                    case 5:
                        err_2 = _a.sent();
                        console.warn('[VendorMemoryAgent] Failed to persist learned rule in Firestore:', err_2);
                        return [3 /*break*/, 6];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Pobiera wszystkie rzeczywiste reguły z Firestore (dla danego NIP-u lub wszystkich dostawców)
     */
    VendorMemoryAgent.fetchAllFromFirestore = function (vendorNip) {
        return __awaiter(this, void 0, void 0, function () {
            var sanitizedFilterNip, vendors, rules, vendorsSnap, _i, _a, vDoc, vData, nip, itemsSnap, _b, _c, iDoc, rule, err_3;
            return __generator(this, function (_d) {
                switch (_d.label) {
                    case 0:
                        sanitizedFilterNip = vendorNip ? vendorNip.replace(/\D/g, '') : null;
                        vendors = [];
                        rules = [];
                        _d.label = 1;
                    case 1:
                        _d.trys.push([1, 7, , 8]);
                        return [4 /*yield*/, admin_1.adminDb.collection('vendor_catalogs').get()];
                    case 2:
                        vendorsSnap = _d.sent();
                        _i = 0, _a = vendorsSnap.docs;
                        _d.label = 3;
                    case 3:
                        if (!(_i < _a.length)) return [3 /*break*/, 6];
                        vDoc = _a[_i];
                        vData = vDoc.data();
                        nip = vDoc.id;
                        vendors.push({ nip: nip, name: vData.name });
                        if (!(!sanitizedFilterNip || nip === sanitizedFilterNip)) return [3 /*break*/, 5];
                        return [4 /*yield*/, admin_1.adminDb.collection("vendor_catalogs/".concat(nip, "/items")).get()];
                    case 4:
                        itemsSnap = _d.sent();
                        for (_b = 0, _c = itemsSnap.docs; _b < _c.length; _b++) {
                            iDoc = _c[_b];
                            rule = iDoc.data();
                            rules.push(rule);
                            this.localCache.set(this.createCacheKey(nip, rule.clean_lookup_key), rule);
                        }
                        _d.label = 5;
                    case 5:
                        _i++;
                        return [3 /*break*/, 3];
                    case 6: return [3 /*break*/, 8];
                    case 7:
                        err_3 = _d.sent();
                        console.warn('[VendorMemoryAgent] Firestore fetchAll warning:', err_3);
                        return [3 /*break*/, 8];
                    case 8: return [2 /*return*/, { vendors: vendors, rules: rules }];
                }
            });
        });
    };
    /**
     * Usuwa konkretną regułę dialektu z Firestore i z cache RAM
     */
    VendorMemoryAgent.deleteRule = function (vendorNip, cleanLookupKey) {
        return __awaiter(this, void 0, void 0, function () {
            var sanitizedNip, cacheKey, itemDocRef, remaining;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        sanitizedNip = (vendorNip || '').replace(/\D/g, '');
                        cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey);
                        this.localCache.delete(cacheKey);
                        if (!(sanitizedNip && cleanLookupKey)) return [3 /*break*/, 4];
                        itemDocRef = admin_1.adminDb.doc("vendor_catalogs/".concat(sanitizedNip, "/items/").concat(cleanLookupKey));
                        return [4 /*yield*/, itemDocRef.delete()];
                    case 1:
                        _a.sent();
                        return [4 /*yield*/, admin_1.adminDb.collection("vendor_catalogs/".concat(sanitizedNip, "/items")).get()];
                    case 2:
                        remaining = _a.sent();
                        if (!remaining.empty) return [3 /*break*/, 4];
                        return [4 /*yield*/, admin_1.adminDb.doc("vendor_catalogs/".concat(sanitizedNip)).delete()];
                    case 3:
                        _a.sent();
                        _a.label = 4;
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    VendorMemoryAgent.localCache = new Map();
    return VendorMemoryAgent;
}());
exports.VendorMemoryAgent = VendorMemoryAgent;
