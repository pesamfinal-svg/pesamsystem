"use strict";
// src/app/api/biuro/ksef-reconcile/route.ts
//
// Endpoint Uzgadniania Faktury KSeF / PDF ze Zbuforowanymi Kwitami WZ (N-do-1)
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
exports.POST = POST;
var server_1 = require("next/server");
var ksef_reconciler_1 = require("@/lib/biuro/normalization/ksef-reconciler");
var delivery_allocations_1 = require("@/lib/biuro/normalization/delivery-allocations");
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var admin_1 = require("@/lib/firebase/admin");
exports.runtime = 'nodejs';
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, ksefInvoice, providedDeliveries, providedPolicy, policy, policySnap, _b, deliveriesToMatch, sanitizedNip, snapshot, driverNotes, notesSnap, _c, matchResult, cleanInvId, resolvedInvoiceSite, err_1;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 16, , 17]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _d.sent();
                    _a = body, ksefInvoice = _a.ksefInvoice, providedDeliveries = _a.deliveries, providedPolicy = _a.policy;
                    if (!ksefInvoice || !ksefInvoice.items || ksefInvoice.items.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak wymaganego pola "ksefInvoice" z listą pozycji faktury.' }, { status: 400 })];
                    }
                    policy = providedPolicy;
                    if (!!policy) return [3 /*break*/, 5];
                    _d.label = 2;
                case 2:
                    _d.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, admin_1.adminDb.doc('settings/biuro_matching_policy').get()];
                case 3:
                    policySnap = _d.sent();
                    policy = policySnap.exists
                        ? policySnap.data()
                        : matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY;
                    return [3 /*break*/, 5];
                case 4:
                    _b = _d.sent();
                    policy = matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY;
                    return [3 /*break*/, 5];
                case 5:
                    deliveriesToMatch = providedDeliveries || [];
                    if (!(deliveriesToMatch.length === 0 && ksefInvoice.vendor_nip)) return [3 /*break*/, 7];
                    sanitizedNip = ksefInvoice.vendor_nip.replace(/\D/g, '');
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_deliveries')
                            .where('parties.vendor.nip', '==', sanitizedNip)
                            .limit(100)
                            .get()];
                case 6:
                    snapshot = _d.sent();
                    deliveriesToMatch = snapshot.docs.map(function (d) { return d.data(); });
                    _d.label = 7;
                case 7:
                    driverNotes = [];
                    _d.label = 8;
                case 8:
                    _d.trys.push([8, 10, , 11]);
                    return [4 /*yield*/, admin_1.adminDb.collection('driver_wz_notes').limit(50).get()];
                case 9:
                    notesSnap = _d.sent();
                    driverNotes = notesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [3 /*break*/, 11];
                case 10:
                    _c = _d.sent();
                    return [3 /*break*/, 11];
                case 11:
                    matchResult = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({
                        ksefInvoice: ksefInvoice,
                        deliveries: deliveriesToMatch,
                        driverNotes: driverNotes,
                        policy: policy,
                        hasVendorWzHistory: deliveriesToMatch.length > 0,
                    });
                    cleanInvId = (ksefInvoice.invoice_number || "INV-".concat(Date.now())).replace(/[^A-Za-z0-9]/g, '_');
                    return [4 /*yield*/, admin_1.adminDb.collection('reconciled_invoices').doc(cleanInvId).set(__assign(__assign({}, matchResult), { updated_at: new Date().toISOString() }), { merge: true })];
                case 12:
                    _d.sent();
                    if (!ksefInvoice.invoice_number) return [3 /*break*/, 15];
                    return [4 /*yield*/, (0, delivery_allocations_1.rollbackInvoiceAllocationsFromDeliveries)(ksefInvoice.invoice_number)];
                case 13:
                    _d.sent();
                    resolvedInvoiceSite = (0, delivery_allocations_1.resolveInvoiceSiteForAllocation)(matchResult);
                    return [4 /*yield*/, (0, delivery_allocations_1.applyInvoiceAllocationsToDeliveries)(ksefInvoice.invoice_number, matchResult.item_matches, resolvedInvoiceSite)];
                case 14:
                    _d.sent();
                    _d.label = 15;
                case 15: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        data: matchResult,
                        matched_deliveries_count: deliveriesToMatch.length,
                    })];
                case 16:
                    err_1 = _d.sent();
                    console.error('[API /api/biuro/ksef-reconcile] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message || 'Błąd wewnętrzny podczas uzgadniania faktury.' }, { status: 500 })];
                case 17: return [2 /*return*/];
            }
        });
    });
}
