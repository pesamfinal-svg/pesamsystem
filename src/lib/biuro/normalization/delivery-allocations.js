"use strict";
// src/lib/biuro/normalization/delivery-allocations.ts
// Zarządzanie alokacjami pozycji faktur na dokumentach WZ (`reconciled_deliveries`)
// Zapewnia idempotentny zapis zużycia per pozycja (N-do-M) oraz czyste cofanie przy usunięciu faktury.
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
exports.resolveInvoiceSiteForAllocation = resolveInvoiceSiteForAllocation;
exports.applyInvoiceAllocationsToDeliveries = applyInvoiceAllocationsToDeliveries;
exports.rollbackInvoiceAllocationsFromDeliveries = rollbackInvoiceAllocationsFromDeliveries;
var admin_1 = require("@/lib/firebase/admin");
var deterministic_math_engine_1 = require("./deterministic-math.engine");
function recomputeDeliveryBillingState(delivery, nowIso) {
    var _a;
    var items = (delivery.items || []).map(function (item) {
        var allocs = (item.invoice_allocations || []).filter(function (a) { return a.quantity > 0.0001; });
        var billedRaw = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(allocs.filter(function (a) { return a.match_track === 'RAW'; }).reduce(function (s, a) { return s + a.quantity; }, 0));
        var billedNorm = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(allocs.filter(function (a) { return a.match_track === 'NORMALIZED'; }).reduce(function (s, a) { return s + a.quantity; }, 0));
        return __assign(__assign({}, item), { billed_raw_qty: billedRaw, billed_norm_qty: billedNorm, invoice_allocations: allocs });
    });
    var allInvoiceNos = Array.from(new Set(items.flatMap(function (it) { return (it.invoice_allocations || []).map(function (a) { return a.invoice_number; }); }).filter(Boolean)));
    var fullyBilledItems = 0;
    var anyBilled = false;
    for (var _i = 0, items_1 = items; _i < items_1.length; _i++) {
        var it = items_1[_i];
        var rawUsed = it.billed_raw_qty || 0;
        var normUsed = it.billed_norm_qty || 0;
        var normPerRaw = it.raw.quantity > 0 && it.normalized.quantity > 0
            ? it.normalized.quantity / it.raw.quantity
            : ((_a = it.conversion) === null || _a === void 0 ? void 0 : _a.multiplier) && it.conversion.multiplier > 0
                ? it.conversion.multiplier
                : 1;
        var effectiveRawUsed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(rawUsed + (normPerRaw > 0 ? normUsed / normPerRaw : normUsed));
        var effectiveNormUsed = deterministic_math_engine_1.DeterministicMathEngine.roundUnits(normUsed + rawUsed * normPerRaw);
        var rawFull = it.raw.quantity > 0 && effectiveRawUsed >= it.raw.quantity - 0.01;
        var normFull = it.normalized.quantity > 0 && effectiveNormUsed >= it.normalized.quantity - 0.01;
        if (rawUsed > 0.001 || normUsed > 0.001)
            anyBilled = true;
        if (rawFull || normFull)
            fullyBilledItems++;
    }
    var billingStatus = items.length > 0 && fullyBilledItems === items.length
        ? 'FULLY_BILLED'
        : anyBilled
            ? 'PARTIALLY_BILLED'
            : 'OPEN';
    return {
        items: items,
        financial_summary: __assign(__assign({}, delivery.financial_summary), { billing_status: billingStatus, ksef_matched_invoice_nos: allInvoiceNos, ksef_matched_invoice_no: allInvoiceNos.length > 0 ? allInvoiceNos[0] : null }),
    };
}
function resolveInvoiceSiteForAllocation(invoice) {
    if (!invoice)
        return null;
    var siteCandidateIds = (invoice.site_candidates || []).map(function (c) { return c.id; }).filter(Boolean);
    if (invoice.target_site_id && invoice.target_site && invoice.target_site !== 'Nie przypisano') {
        return {
            siteId: invoice.target_site_id,
            siteName: invoice.target_site,
            siteCandidateIds: siteCandidateIds,
        };
    }
    if (invoice.site_match_status === 'MATCHED' &&
        invoice.suggested_site_id &&
        invoice.suggested_site_name) {
        return {
            siteId: invoice.suggested_site_id,
            siteName: invoice.suggested_site_name,
            siteCandidateIds: siteCandidateIds,
        };
    }
    return null;
}
function applyInvoiceAllocationsToDeliveries(invoiceNumber, itemMatches, resolvedInvoiceSite) {
    return __awaiter(this, void 0, void 0, function () {
        var nowIso, perDelivery, _i, _a, m, _b, _c, ref, lpMap;
        var _this = this;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    nowIso = new Date().toISOString();
                    perDelivery = new Map();
                    for (_i = 0, _a = itemMatches || []; _i < _a.length; _i++) {
                        m = _a[_i];
                        for (_b = 0, _c = m.matched_deliveries || []; _b < _c.length; _b++) {
                            ref = _c[_b];
                            if (!ref.reconciliation_id || ref.quantity <= 0)
                                continue;
                            if (!perDelivery.has(ref.reconciliation_id)) {
                                perDelivery.set(ref.reconciliation_id, new Map());
                            }
                            lpMap = perDelivery.get(ref.reconciliation_id);
                            if (!lpMap.has(ref.lp))
                                lpMap.set(ref.lp, []);
                            lpMap.get(ref.lp).push({ quantity: ref.quantity, match_track: ref.match_track });
                        }
                    }
                    return [4 /*yield*/, Promise.all(Array.from(perDelivery.entries()).map(function (_a) { return __awaiter(_this, [_a], void 0, function (_b) {
                            var ref, snap, delivery, updatedItems, patch, updatePayload, candIds, noCandidates, inCandidates, rawHint, rawHintConflicts;
                            var _c, _d, _e, _f;
                            var recId = _b[0], lpMap = _b[1];
                            return __generator(this, function (_g) {
                                switch (_g.label) {
                                    case 0:
                                        ref = admin_1.adminDb.collection('reconciled_deliveries').doc(recId);
                                        return [4 /*yield*/, ref.get()];
                                    case 1:
                                        snap = _g.sent();
                                        if (!snap.exists)
                                            return [2 /*return*/];
                                        delivery = snap.data();
                                        updatedItems = (delivery.items || []).map(function (item) {
                                            // Najpierw usuń stare wpisy dla tej samej faktury (idempotencja)
                                            var keptAllocs = (item.invoice_allocations || []).filter(function (a) { return a.invoice_number !== invoiceNumber; });
                                            var newForLp = lpMap.get(item.lp) || [];
                                            for (var _i = 0, newForLp_1 = newForLp; _i < newForLp_1.length; _i++) {
                                                var n = newForLp_1[_i];
                                                keptAllocs.push({
                                                    invoice_number: invoiceNumber,
                                                    quantity: n.quantity,
                                                    match_track: n.match_track,
                                                    allocated_at: nowIso,
                                                });
                                            }
                                            return __assign(__assign({}, item), { invoice_allocations: keptAllocs });
                                        });
                                        patch = recomputeDeliveryBillingState(__assign(__assign({}, delivery), { items: updatedItems }), nowIso);
                                        updatePayload = {
                                            items: patch.items,
                                            financial_summary: patch.financial_summary,
                                        };
                                        if (!((_c = delivery.parties) === null || _c === void 0 ? void 0 : _c.target_site_id) && (resolvedInvoiceSite === null || resolvedInvoiceSite === void 0 ? void 0 : resolvedInvoiceSite.siteId)) {
                                            candIds = (((_d = delivery.parties) === null || _d === void 0 ? void 0 : _d.site_candidates) || []).map(function (c) { return c.id; });
                                            noCandidates = candIds.length === 0;
                                            inCandidates = candIds.includes(resolvedInvoiceSite.siteId);
                                            rawHint = (((_e = delivery.parties) === null || _e === void 0 ? void 0 : _e.raw_site_hint) || '').trim();
                                            rawHintConflicts = ((_f = delivery.parties) === null || _f === void 0 ? void 0 : _f.site_match_status) === 'MATCHED' &&
                                                Boolean(rawHint) &&
                                                !inCandidates;
                                            if ((noCandidates || inCandidates) && !rawHintConflicts) {
                                                updatePayload['parties.target_site_id'] = resolvedInvoiceSite.siteId;
                                                updatePayload['parties.target_site'] = resolvedInvoiceSite.siteName;
                                                updatePayload['parties.site_match_status'] = 'MATCHED';
                                                updatePayload['parties.site_resolution_source'] = 'INVOICE_SETTLED';
                                            }
                                        }
                                        return [4 /*yield*/, ref.update(updatePayload)];
                                    case 2:
                                        _g.sent();
                                        return [2 /*return*/];
                                }
                            });
                        }); }))];
                case 1:
                    _d.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function rollbackInvoiceAllocationsFromDeliveries(invoiceNumber_1) {
    return __awaiter(this, arguments, void 0, function (invoiceNumber, candidateDeliveryIds) {
        var nowIso, idSet, _a, byMatchedSnap, byArraySnap, _i, _b, d, _c, _d, d, _e;
        var _this = this;
        if (candidateDeliveryIds === void 0) { candidateDeliveryIds = []; }
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    nowIso = new Date().toISOString();
                    idSet = new Set(candidateDeliveryIds.filter(Boolean));
                    _f.label = 1;
                case 1:
                    _f.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, Promise.all([
                            admin_1.adminDb
                                .collection('reconciled_deliveries')
                                .where('financial_summary.ksef_matched_invoice_no', '==', invoiceNumber)
                                .get(),
                            admin_1.adminDb
                                .collection('reconciled_deliveries')
                                .where('financial_summary.ksef_matched_invoice_nos', 'array-contains', invoiceNumber)
                                .get(),
                        ])];
                case 2:
                    _a = _f.sent(), byMatchedSnap = _a[0], byArraySnap = _a[1];
                    for (_i = 0, _b = byMatchedSnap.docs; _i < _b.length; _i++) {
                        d = _b[_i];
                        idSet.add(d.id);
                    }
                    for (_c = 0, _d = byArraySnap.docs; _c < _d.length; _c++) {
                        d = _d[_c];
                        idSet.add(d.id);
                    }
                    return [3 /*break*/, 4];
                case 3:
                    _e = _f.sent();
                    return [3 /*break*/, 4];
                case 4: return [4 /*yield*/, Promise.all(Array.from(idSet).map(function (recId) { return __awaiter(_this, void 0, void 0, function () {
                        var ref, snap, delivery, updatedItems, patch;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    ref = admin_1.adminDb.collection('reconciled_deliveries').doc(recId);
                                    return [4 /*yield*/, ref.get()];
                                case 1:
                                    snap = _a.sent();
                                    if (!snap.exists)
                                        return [2 /*return*/];
                                    delivery = snap.data();
                                    updatedItems = (delivery.items || []).map(function (item) { return (__assign(__assign({}, item), { invoice_allocations: (item.invoice_allocations || []).filter(function (a) { return a.invoice_number !== invoiceNumber; }) })); });
                                    patch = recomputeDeliveryBillingState(__assign(__assign({}, delivery), { items: updatedItems }), nowIso);
                                    return [4 /*yield*/, ref.update({
                                            items: patch.items,
                                            financial_summary: patch.financial_summary,
                                        })];
                                case 2:
                                    _a.sent();
                                    return [2 /*return*/];
                            }
                        });
                    }); }))];
                case 5:
                    _f.sent();
                    return [2 /*return*/];
            }
        });
    });
}
