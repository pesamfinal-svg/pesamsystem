"use strict";
// src/app/api/biuro/reconciled-deliveries/route.ts
// Endpoint do odczytu, aktualizacji budowy i usuwania dokumentów WZ w kolekcji `reconciled_deliveries`
// Czysta baza Firestore: brak sztucznych danych zastępczych.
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
exports.runtime = void 0;
exports.GET = GET;
exports.PATCH = PATCH;
exports.DELETE = DELETE;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var site_aliases_1 = require("@/lib/biuro/site-aliases");
var reconcile_pending_invoices_1 = require("@/lib/biuro/normalization/reconcile-pending-invoices");
exports.runtime = 'nodejs';
function GET() {
    return __awaiter(this, void 0, void 0, function () {
        var snapshot, list, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_deliveries')
                            .orderBy('metadata.created_at', 'desc')
                            .limit(500)
                            .get()];
                case 1:
                    snapshot = _a.sent();
                    list = snapshot.docs.map(function (d) { return d.data(); });
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            count: list.length,
                            data: list,
                        })];
                case 2:
                    err_1 = _a.sent();
                    console.error('[API /api/biuro/reconciled-deliveries GET] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: false,
                            count: 0,
                            data: [],
                            error: err_1.message,
                        }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function PATCH(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, reconciliation_id, target_site_id, target_site, approve_hitl, signed_by, reconcile_vendor_invoices, updates, docRef, _b, wzSnap, sitesSnap, wzData, rawHint, activeSites, aliasErr_1, reconciledCount, updatedWz, vendorNip, recErr_1, err_2;
        var _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 14, , 15]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _g.sent();
                    _a = body, reconciliation_id = _a.reconciliation_id, target_site_id = _a.target_site_id, target_site = _a.target_site, approve_hitl = _a.approve_hitl, signed_by = _a.signed_by, reconcile_vendor_invoices = _a.reconcile_vendor_invoices;
                    if (!reconciliation_id) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pole: reconciliation_id' }, { status: 400 })];
                    }
                    updates = {};
                    if (target_site !== undefined) {
                        updates['parties.target_site_id'] = target_site_id !== null && target_site_id !== void 0 ? target_site_id : null;
                        updates['parties.target_site'] = target_site;
                        updates['parties.site_match_status'] = target_site_id ? 'MATCHED' : 'UNMATCHED';
                        updates['parties.site_resolution_source'] = target_site_id ? 'MANUAL' : null;
                        updates['parties.site_match_confidence'] = target_site_id ? 100 : 0;
                        updates['parties.site_match_method'] = target_site_id ? 'MANUAL' : 'UNMATCHED';
                    }
                    if (approve_hitl) {
                        updates['metadata.status'] = 'AUTO_RECONCILED';
                        updates['manager_signature'] = {
                            is_signed: true,
                            signed_at: new Date().toISOString(),
                            signed_by: signed_by || 'Użytkownik (Biuro HITL)',
                        };
                    }
                    docRef = admin_1.adminDb.collection('reconciled_deliveries').doc(reconciliation_id);
                    if (!target_site_id) return [3 /*break*/, 7];
                    _g.label = 2;
                case 2:
                    _g.trys.push([2, 6, , 7]);
                    return [4 /*yield*/, Promise.all([
                            docRef.get(),
                            admin_1.adminDb.collection('sites').get(),
                        ])];
                case 3:
                    _b = _g.sent(), wzSnap = _b[0], sitesSnap = _b[1];
                    wzData = wzSnap.exists ? wzSnap.data() : undefined;
                    rawHint = (_c = wzData === null || wzData === void 0 ? void 0 : wzData.parties) === null || _c === void 0 ? void 0 : _c.raw_site_hint;
                    if (!rawHint) return [3 /*break*/, 5];
                    activeSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [4 /*yield*/, (0, site_aliases_1.saveSiteAliasIfSpecific)(rawHint, target_site_id, target_site || ((_d = wzData === null || wzData === void 0 ? void 0 : wzData.parties) === null || _d === void 0 ? void 0 : _d.target_site) || '', activeSites)];
                case 4:
                    _g.sent();
                    _g.label = 5;
                case 5: return [3 /*break*/, 7];
                case 6:
                    aliasErr_1 = _g.sent();
                    console.warn('[API /api/biuro/reconciled-deliveries PATCH] Site alias save warning:', aliasErr_1);
                    return [3 /*break*/, 7];
                case 7: return [4 /*yield*/, docRef.update(updates)];
                case 8:
                    _g.sent();
                    reconciledCount = 0;
                    if (!reconcile_vendor_invoices) return [3 /*break*/, 13];
                    _g.label = 9;
                case 9:
                    _g.trys.push([9, 12, , 13]);
                    return [4 /*yield*/, docRef.get()];
                case 10:
                    updatedWz = (_g.sent()).data();
                    vendorNip = (_f = (_e = updatedWz === null || updatedWz === void 0 ? void 0 : updatedWz.parties) === null || _e === void 0 ? void 0 : _e.vendor) === null || _f === void 0 ? void 0 : _f.nip;
                    return [4 /*yield*/, (0, reconcile_pending_invoices_1.reconcilePendingInvoicesForVendor)(vendorNip || undefined)];
                case 11:
                    reconciledCount = _g.sent();
                    return [3 /*break*/, 13];
                case 12:
                    recErr_1 = _g.sent();
                    console.warn('[API /api/biuro/reconciled-deliveries PATCH] reconcile warning:', recErr_1);
                    return [3 /*break*/, 13];
                case 13: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        reconciledCount: reconciledCount,
                        message: approve_hitl
                            ? "Zatwierdzono dokument WZ (".concat(reconciliation_id, ").")
                            : "Zaktualizowano przypisanie budowy dla ".concat(reconciliation_id, "."),
                    })];
                case 14:
                    err_2 = _g.sent();
                    console.error('[API /api/biuro/reconciled-deliveries PATCH] Error:', err_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_2.message }, { status: 500 })];
                case 15: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, id, docRef, docSnap, sourceWzId, matchKeys, _i, matchKeys_1, key, notesSnap, _a, _b, noteDoc, noteData, cleanupErr_1, err_3;
        var _c, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    _e.trys.push([0, 15, , 16]);
                    searchParams = new URL(req.url).searchParams;
                    id = searchParams.get('id');
                    if (!id) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagany parametr query: id' }, { status: 400 })];
                    }
                    docRef = admin_1.adminDb.collection('reconciled_deliveries').doc(id);
                    return [4 /*yield*/, docRef.get()];
                case 1:
                    docSnap = _e.sent();
                    sourceWzId = docSnap.exists ? (_d = (_c = docSnap.data()) === null || _c === void 0 ? void 0 : _c.metadata) === null || _d === void 0 ? void 0 : _d.source_wz_id : null;
                    return [4 /*yield*/, docRef.delete()];
                case 2:
                    _e.sent();
                    matchKeys = Array.from(new Set([id, sourceWzId].filter(function (v) { return Boolean(v); })));
                    _i = 0, matchKeys_1 = matchKeys;
                    _e.label = 3;
                case 3:
                    if (!(_i < matchKeys_1.length)) return [3 /*break*/, 14];
                    key = matchKeys_1[_i];
                    _e.label = 4;
                case 4:
                    _e.trys.push([4, 12, , 13]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .where('matched_document_no', '==', key)
                            .get()];
                case 5:
                    notesSnap = _e.sent();
                    _a = 0, _b = notesSnap.docs;
                    _e.label = 6;
                case 6:
                    if (!(_a < _b.length)) return [3 /*break*/, 11];
                    noteDoc = _b[_a];
                    noteData = noteDoc.data();
                    if (!((noteData === null || noteData === void 0 ? void 0 : noteData.source) === 'DRIVER_APP_PHOTO')) return [3 /*break*/, 8];
                    return [4 /*yield*/, noteDoc.ref.delete()];
                case 7:
                    _e.sent();
                    return [3 /*break*/, 10];
                case 8: return [4 /*yield*/, noteDoc.ref.update({
                        matched_document_no: null,
                        matched_document_type: null,
                        matched_at: null,
                    })];
                case 9:
                    _e.sent();
                    _e.label = 10;
                case 10:
                    _a++;
                    return [3 /*break*/, 6];
                case 11: return [3 /*break*/, 13];
                case 12:
                    cleanupErr_1 = _e.sent();
                    console.warn('[API /api/biuro/reconciled-deliveries DELETE] driver_wz_notes cleanup warning:', cleanupErr_1);
                    return [3 /*break*/, 13];
                case 13:
                    _i++;
                    return [3 /*break*/, 3];
                case 14: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        message: "Usuni\u0119to dokument WZ (".concat(id, ") z bazy Firestore."),
                    })];
                case 15:
                    err_3 = _e.sent();
                    console.error('[API /api/biuro/reconciled-deliveries DELETE] Error:', err_3);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_3.message }, { status: 500 })];
                case 16: return [2 /*return*/];
            }
        });
    });
}
