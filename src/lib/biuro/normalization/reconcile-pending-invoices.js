"use strict";
// src/lib/biuro/normalization/reconcile-pending-invoices.ts
//
// Ponowne przeliczanie otwartych/częściowych faktur (`PARTIAL_MATCH`, `MISSING_WZ_ITEMS`)
// oraz odświeżanie przypisań budów na WZ i fakturach po dodaniu nowych budów lub aliasów.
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
exports.reconcilePendingInvoicesForVendor = reconcilePendingInvoicesForVendor;
var admin_1 = require("@/lib/firebase/admin");
var ksef_reconciler_1 = require("./ksef-reconciler");
var delivery_allocations_1 = require("./delivery-allocations");
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var biuro_logger_1 = require("@/lib/biuro/biuro-logger");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var site_aliases_1 = require("@/lib/biuro/site-aliases");
var driver_note_matcher_1 = require("./driver-note-matcher");
var site_expense_sync_1 = require("@/lib/biuro/site-expense-sync");
var item_embedding_service_1 = require("./item-embedding.service");
function reconcilePendingInvoicesForVendor(vendorNip) {
    return __awaiter(this, void 0, void 0, function () {
        var sanitizedNip, activeSites, sitesSnap, _a, siteAliases, policy, policySnap, _b, driverNotes, notesSnap, _c, updatedCount, delRefreshQuery, delRefreshSnap, _i, _d, delDoc, d, currentTargetSiteId, currentTargetSite, currentSiteStatus, currentSiteCandidates, needsSiteRefresh, needsVoiceCheck, updatePayload, rawHint, freshWzSite, prevCandIds, nextCandIds, changed, bestNote, err_1, invQuery, invSnap, pendingDocs, vendorRules, vrSnap, _e, _loop_1, _f, pendingDocs_1, invDoc;
        var _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6, _7, _8, _9;
        return __generator(this, function (_10) {
            switch (_10.label) {
                case 0:
                    sanitizedNip = (vendorNip || '').replace(/\D/g, '');
                    activeSites = [];
                    _10.label = 1;
                case 1:
                    _10.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, admin_1.adminDb.collection('sites').get()];
                case 2:
                    sitesSnap = _10.sent();
                    activeSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [3 /*break*/, 4];
                case 3:
                    _a = _10.sent();
                    activeSites = [];
                    return [3 /*break*/, 4];
                case 4: return [4 /*yield*/, (0, site_aliases_1.loadSiteAliases)()];
                case 5:
                    siteAliases = _10.sent();
                    policy = matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY;
                    _10.label = 6;
                case 6:
                    _10.trys.push([6, 8, , 9]);
                    return [4 /*yield*/, admin_1.adminDb.doc('settings/biuro_matching_policy').get()];
                case 7:
                    policySnap = _10.sent();
                    if (policySnap.exists)
                        policy = policySnap.data();
                    return [3 /*break*/, 9];
                case 8:
                    _b = _10.sent();
                    return [3 /*break*/, 9];
                case 9:
                    driverNotes = [];
                    _10.label = 10;
                case 10:
                    _10.trys.push([10, 12, , 13]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .orderBy('created_at_iso', 'desc')
                            .limit(200)
                            .get()
                            .catch(function () { return admin_1.adminDb.collection('driver_wz_notes').limit(200).get(); })];
                case 11:
                    notesSnap = _10.sent();
                    driverNotes = notesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [3 /*break*/, 13];
                case 12:
                    _c = _10.sent();
                    return [3 /*break*/, 13];
                case 13:
                    updatedCount = 0;
                    _10.label = 14;
                case 14:
                    _10.trys.push([14, 22, , 23]);
                    delRefreshQuery = sanitizedNip
                        ? admin_1.adminDb.collection('reconciled_deliveries').where('parties.vendor.nip', '==', sanitizedNip).limit(500)
                        : admin_1.adminDb.collection('reconciled_deliveries').limit(500);
                    return [4 /*yield*/, delRefreshQuery.get()];
                case 15:
                    delRefreshSnap = _10.sent();
                    _i = 0, _d = delRefreshSnap.docs;
                    _10.label = 16;
                case 16:
                    if (!(_i < _d.length)) return [3 /*break*/, 21];
                    delDoc = _d[_i];
                    d = delDoc.data();
                    currentTargetSiteId = ((_g = d.parties) === null || _g === void 0 ? void 0 : _g.target_site_id) || null;
                    currentTargetSite = ((_h = d.parties) === null || _h === void 0 ? void 0 : _h.target_site) || 'NIE PRZYPISANO';
                    currentSiteStatus = ((_j = d.parties) === null || _j === void 0 ? void 0 : _j.site_match_status) || 'UNMATCHED';
                    currentSiteCandidates = ((_k = d.parties) === null || _k === void 0 ? void 0 : _k.site_candidates) || [];
                    needsSiteRefresh = !currentTargetSiteId || currentSiteStatus !== 'MATCHED';
                    needsVoiceCheck = ((_l = d.metadata) === null || _l === void 0 ? void 0 : _l.status) === 'PENDING_HITL_VOICE' || needsSiteRefresh;
                    if (!needsVoiceCheck)
                        return [3 /*break*/, 20];
                    updatePayload = {};
                    if (needsSiteRefresh) {
                        rawHint = (((_m = d.parties) === null || _m === void 0 ? void 0 : _m.raw_site_hint) || ((_o = d.parties) === null || _o === void 0 ? void 0 : _o.target_site_hint) || '').trim();
                        if (rawHint && rawHint.toUpperCase() !== 'NIE PRZYPISANO') {
                            freshWzSite = (0, site_matcher_1.matchSiteFromHint)(rawHint, activeSites, siteAliases);
                            prevCandIds = currentSiteCandidates.map(function (c) { return c.id; }).join(',');
                            nextCandIds = freshWzSite.candidates.map(function (c) { return c.id; }).join(',');
                            changed = freshWzSite.status === 'MATCHED' ||
                                (freshWzSite.status === 'AMBIGUOUS' && prevCandIds !== nextCandIds);
                            if (changed) {
                                currentTargetSiteId = freshWzSite.matchedSiteId;
                                currentTargetSite = freshWzSite.matchedSiteName;
                                currentSiteStatus = freshWzSite.status;
                                currentSiteCandidates = freshWzSite.candidates;
                                updatePayload['parties.target_site_id'] = freshWzSite.matchedSiteId;
                                updatePayload['parties.target_site'] = freshWzSite.matchedSiteName;
                                updatePayload['parties.site_match_status'] = freshWzSite.status;
                                updatePayload['parties.site_candidates'] = freshWzSite.candidates;
                                updatePayload['parties.site_resolution_source'] =
                                    freshWzSite.status === 'MATCHED'
                                        ? freshWzSite.matchedByAlias
                                            ? 'MANUAL'
                                            : 'DOCUMENT'
                                        : null;
                                updatePayload['parties.site_match_confidence'] = (_p = freshWzSite.confidence) !== null && _p !== void 0 ? _p : 0;
                                updatePayload['parties.site_match_method'] = (_q = freshWzSite.match_method) !== null && _q !== void 0 ? _q : 'UNMATCHED';
                            }
                        }
                    }
                    if (!(driverNotes.length > 0 && (((_r = d.metadata) === null || _r === void 0 ? void 0 : _r.status) === 'PENDING_HITL_VOICE' || !currentTargetSiteId || currentSiteStatus !== 'MATCHED'))) return [3 /*break*/, 18];
                    bestNote = (0, driver_note_matcher_1.findBestDriverNoteForWz)({
                        wzNumber: (_s = d.metadata) === null || _s === void 0 ? void 0 : _s.source_wz_id,
                        documentDate: (_t = d.metadata) === null || _t === void 0 ? void 0 : _t.document_date,
                        createdAt: (_u = d.metadata) === null || _u === void 0 ? void 0 : _u.created_at,
                        vendorName: (_w = (_v = d.parties) === null || _v === void 0 ? void 0 : _v.vendor) === null || _w === void 0 ? void 0 : _w.name,
                        vendorNip: (_y = (_x = d.parties) === null || _x === void 0 ? void 0 : _x.vendor) === null || _y === void 0 ? void 0 : _y.nip,
                        targetSiteId: currentTargetSiteId,
                        targetSiteName: currentTargetSite,
                        siteMatchStatus: currentSiteStatus,
                        siteCandidates: currentSiteCandidates,
                        items: (d.items || []).map(function (it, idx) {
                            var _a, _b, _c, _d, _e;
                            return ({
                                lp: it.lp || idx + 1,
                                name: ((_a = it.raw) === null || _a === void 0 ? void 0 : _a.name) || '',
                                quantity: (_c = (_b = it.raw) === null || _b === void 0 ? void 0 : _b.quantity) !== null && _c !== void 0 ? _c : 0,
                                unit: (_d = it.raw) === null || _d === void 0 ? void 0 : _d.unit,
                                total_net: (_e = it.raw) === null || _e === void 0 ? void 0 : _e.total_net,
                            });
                        }),
                        driverNotes: driverNotes,
                        policy: policy,
                        activeSites: activeSites,
                        siteAliases: siteAliases,
                    });
                    if (!bestNote) return [3 /*break*/, 18];
                    if (bestNote.resolvedSite && (!currentTargetSiteId || currentSiteStatus !== 'MATCHED')) {
                        updatePayload['parties.target_site_id'] = bestNote.resolvedSite.siteId;
                        updatePayload['parties.target_site'] = bestNote.resolvedSite.siteName;
                        updatePayload['parties.site_match_status'] = 'MATCHED';
                        updatePayload['parties.site_candidates'] = bestNote.resolvedSite.candidates;
                        updatePayload['parties.site_resolution_source'] = 'DRIVER_VOICE_ANCHOR';
                        updatePayload['parties.site_match_confidence'] = 100;
                        updatePayload['parties.site_match_method'] = 'DRIVER_VOICE_ANCHOR';
                    }
                    if (((_z = d.metadata) === null || _z === void 0 ? void 0 : _z.status) === 'PENDING_HITL_VOICE') {
                        updatePayload['driver_audit'] = bestNote.verification;
                        if (bestNote.verification.is_physically_confirmed) {
                            updatePayload['metadata.status'] = 'AUTO_RECONCILED';
                        }
                    }
                    if (!bestNote.note.id) return [3 /*break*/, 18];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .doc(bestNote.note.id)
                            .set({
                            matched_document_no: ((_0 = d.metadata) === null || _0 === void 0 ? void 0 : _0.source_wz_id) || d.reconciliation_id,
                            matched_document_type: 'WZ',
                            matched_at: new Date().toISOString(),
                        }, { merge: true })
                            .catch(function () { })];
                case 17:
                    _10.sent();
                    _10.label = 18;
                case 18:
                    if (!(Object.keys(updatePayload).length > 0)) return [3 /*break*/, 20];
                    return [4 /*yield*/, delDoc.ref.update(updatePayload)];
                case 19:
                    _10.sent();
                    updatedCount++;
                    _10.label = 20;
                case 20:
                    _i++;
                    return [3 /*break*/, 16];
                case 21: return [3 /*break*/, 23];
                case 22:
                    err_1 = _10.sent();
                    console.warn('[reconcilePendingInvoicesForVendor] Krok A (odświeżenie WZ) ostrzeżenie:', err_1);
                    return [3 /*break*/, 23];
                case 23:
                    invQuery = sanitizedNip
                        ? admin_1.adminDb.collection('reconciled_invoices').where('vendor_nip', '==', sanitizedNip).limit(500)
                        : admin_1.adminDb.collection('reconciled_invoices').limit(500);
                    return [4 /*yield*/, invQuery.get()];
                case 24:
                    invSnap = _10.sent();
                    pendingDocs = invSnap.docs
                        .filter(function (d) {
                        var data = d.data();
                        var status = data.overall_status;
                        var hasUnmatchedItems = (data.item_matches || []).some(function (m) { return m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'; });
                        var missingSite = !data.target_site_id || data.site_match_status !== 'MATCHED';
                        return (missingSite ||
                            status === 'PARTIAL_MATCH' ||
                            status === 'MISSING_WZ_ITEMS' ||
                            data.billing_bucket === 'NEEDS_CLASSIFICATION' ||
                            (status === 'PRICE_DISCREPANCY' && (hasUnmatchedItems || !data.target_site)) ||
                            (!data.target_site && status === 'FULLY_MATCHED'));
                    })
                        .sort(function (a, b) {
                        var da = a.data().invoice_date || '';
                        var dbStr = b.data().invoice_date || '';
                        return da.localeCompare(dbStr);
                    });
                    if (pendingDocs.length === 0)
                        return [2 /*return*/, updatedCount];
                    vendorRules = [];
                    _10.label = 25;
                case 25:
                    _10.trys.push([25, 27, , 28]);
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').limit(50).get()];
                case 26:
                    vrSnap = _10.sent();
                    vendorRules = vrSnap.docs
                        .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                        .filter(function (r) { return r.is_active !== false; });
                    return [3 /*break*/, 28];
                case 27:
                    _e = _10.sent();
                    vendorRules = [];
                    return [3 /*break*/, 28];
                case 28:
                    _loop_1 = function (invDoc) {
                        var prev, rawInvHint, freshSiteMatch, isSubcontractor, nip, sellerUpper, matchedVendorRule, prevDeliveryIds, delSnap, openDeliveries, vendorAliases, aliasSnap, _11, itemEmbMap, effectiveSiteCandidateIds, newResult, resolvedInvoiceSite, linkedDelIds, linkedWzNos, linkedNoteIds;
                        return __generator(this, function (_12) {
                            switch (_12.label) {
                                case 0:
                                    prev = invDoc.data();
                                    rawInvHint = prev.target_site_hint ||
                                        (prev.target_site && prev.target_site !== 'Nie przypisano' ? prev.target_site : null);
                                    freshSiteMatch = (0, site_matcher_1.matchSiteFromHint)(rawInvHint, activeSites, siteAliases);
                                    isSubcontractor = prev.invoice_category === 'SUBCONTRACTOR_SERVICE' ||
                                        prev.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
                                        prev.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED';
                                    if (!isSubcontractor) return [3 /*break*/, 3];
                                    if (!(freshSiteMatch.status === 'MATCHED' && !prev.target_site_id)) return [3 /*break*/, 2];
                                    return [4 /*yield*/, admin_1.adminDb.collection('reconciled_invoices').doc(invDoc.id).set({
                                            site_match_status: freshSiteMatch.status,
                                            suggested_site_id: freshSiteMatch.matchedSiteId,
                                            suggested_site_name: freshSiteMatch.matchedSiteName,
                                            site_candidates: freshSiteMatch.candidates,
                                            site_match_confidence: (_1 = freshSiteMatch.confidence) !== null && _1 !== void 0 ? _1 : 0,
                                            site_match_method: (_2 = freshSiteMatch.match_method) !== null && _2 !== void 0 ? _2 : 'UNMATCHED',
                                            target_site_id: freshSiteMatch.matchedSiteId,
                                            target_site: freshSiteMatch.matchedSiteName,
                                            updated_at: new Date().toISOString(),
                                        }, { merge: true })];
                                case 1:
                                    _12.sent();
                                    updatedCount++;
                                    _12.label = 2;
                                case 2: return [2 /*return*/, "continue"];
                                case 3:
                                    nip = (prev.vendor_nip || '').replace(/\D/g, '');
                                    if (!nip)
                                        return [2 /*return*/, "continue"];
                                    sellerUpper = (prev.vendor_name || '').toUpperCase();
                                    matchedVendorRule = vendorRules.find(function (r) {
                                        return (r.vendor_nip && r.vendor_nip.replace(/\D/g, '') === nip) ||
                                            (r.vendor_name_pattern && sellerUpper.includes(r.vendor_name_pattern.toUpperCase()));
                                    });
                                    prevDeliveryIds = Array.from(new Set((prev.item_matches || [])
                                        .flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.reconciliation_id; }); })
                                        .filter(Boolean)));
                                    return [4 /*yield*/, (0, delivery_allocations_1.rollbackInvoiceAllocationsFromDeliveries)(prev.invoice_number, prevDeliveryIds)];
                                case 4:
                                    _12.sent();
                                    return [4 /*yield*/, admin_1.adminDb
                                            .collection('reconciled_deliveries')
                                            .where('parties.vendor.nip', '==', nip)
                                            .limit(500)
                                            .get()];
                                case 5:
                                    delSnap = _12.sent();
                                    openDeliveries = delSnap.docs.map(function (d) { return d.data(); });
                                    vendorAliases = [];
                                    _12.label = 6;
                                case 6:
                                    _12.trys.push([6, 8, , 9]);
                                    return [4 /*yield*/, admin_1.adminDb.collection("vendor_catalogs/".concat(nip, "/items")).limit(200).get()];
                                case 7:
                                    aliasSnap = _12.sent();
                                    vendorAliases = aliasSnap.docs.map(function (d) { return d.data(); });
                                    return [3 /*break*/, 9];
                                case 8:
                                    _11 = _12.sent();
                                    vendorAliases = [];
                                    return [3 /*break*/, 9];
                                case 9: return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)((prev.item_matches || []).map(function (it) { return it.ksef_item_name; }).filter(Boolean))];
                                case 10:
                                    itemEmbMap = _12.sent();
                                    effectiveSiteCandidateIds = prev.target_site_id
                                        ? [prev.target_site_id]
                                        : freshSiteMatch.candidates.map(function (c) { return c.id; });
                                    newResult = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({
                                        ksefInvoice: {
                                            invoice_number: prev.invoice_number,
                                            invoice_date: prev.invoice_date,
                                            vendor_nip: nip,
                                            vendor_name: prev.vendor_name,
                                            ksef_id: prev.ksef_id || null,
                                            target_site_hint: prev.target_site || rawInvHint,
                                            site_candidate_ids: effectiveSiteCandidateIds,
                                            referenced_wz_numbers: prev.referenced_wz_numbers || [],
                                            items: (prev.item_matches || []).map(function (it) { return ({
                                                name: it.ksef_item_name,
                                                name_embedding: itemEmbMap.get(it.ksef_item_name.trim()),
                                                quantity: it.ksef_quantity,
                                                unit: it.ksef_unit,
                                                unit_price_net: it.ksef_price_net,
                                                total_net: it.ksef_total_net,
                                            }); }),
                                            total_net: prev.total_net_ksef || 0,
                                        },
                                        deliveries: openDeliveries,
                                        driverNotes: driverNotes,
                                        policy: policy,
                                        vendorRuleMode: matchedVendorRule === null || matchedVendorRule === void 0 ? void 0 : matchedVendorRule.wz_mode,
                                        vendorAliases: vendorAliases,
                                        hasVendorWzHistory: openDeliveries.length > 0,
                                    });
                                    newResult.invoice_category = prev.invoice_category || 'MATERIAL_PURCHASE';
                                    newResult.site_match_status = freshSiteMatch.status;
                                    newResult.suggested_site_id = freshSiteMatch.matchedSiteId;
                                    newResult.suggested_site_name = freshSiteMatch.matchedSiteId ? freshSiteMatch.matchedSiteName : null;
                                    newResult.site_candidates = freshSiteMatch.candidates;
                                    newResult.site_match_confidence = (_3 = freshSiteMatch.confidence) !== null && _3 !== void 0 ? _3 : 0;
                                    newResult.site_match_method = (_4 = freshSiteMatch.match_method) !== null && _4 !== void 0 ? _4 : 'UNMATCHED';
                                    newResult.manager_signature = (_5 = prev.manager_signature) !== null && _5 !== void 0 ? _5 : { is_signed: false };
                                    if (prev.source_file) {
                                        newResult.source_file = prev.source_file;
                                    }
                                    if (prev.target_site_id && prev.target_site) {
                                        newResult.target_site_id = prev.target_site_id;
                                        newResult.target_site = prev.target_site;
                                        newResult.site_match_status = 'MATCHED';
                                        newResult.site_match_confidence = (_6 = prev.site_match_confidence) !== null && _6 !== void 0 ? _6 : 100;
                                        newResult.site_match_method = (_7 = prev.site_match_method) !== null && _7 !== void 0 ? _7 : 'MANUAL';
                                    }
                                    else if (!newResult.target_site_id &&
                                        freshSiteMatch.status === 'MATCHED' &&
                                        freshSiteMatch.matchedSiteId &&
                                        freshSiteMatch.matchedSiteName) {
                                        newResult.target_site_id = freshSiteMatch.matchedSiteId;
                                        newResult.target_site = freshSiteMatch.matchedSiteName;
                                    }
                                    return [4 /*yield*/, admin_1.adminDb.collection('reconciled_invoices').doc(invDoc.id).set(__assign(__assign({}, newResult), { updated_at: new Date().toISOString() }))];
                                case 11:
                                    _12.sent();
                                    updatedCount++;
                                    if (!((_8 = newResult.matched_driver_note) === null || _8 === void 0 ? void 0 : _8.note_id)) return [3 /*break*/, 13];
                                    return [4 /*yield*/, admin_1.adminDb
                                            .collection('driver_wz_notes')
                                            .doc(newResult.matched_driver_note.note_id)
                                            .set({
                                            matched_document_no: prev.invoice_number,
                                            matched_document_type: 'FAKTURA',
                                            matched_at: new Date().toISOString(),
                                        }, { merge: true })
                                            .catch(function () { })];
                                case 12:
                                    _12.sent();
                                    _12.label = 13;
                                case 13:
                                    resolvedInvoiceSite = (0, delivery_allocations_1.resolveInvoiceSiteForAllocation)(newResult);
                                    return [4 /*yield*/, (0, delivery_allocations_1.applyInvoiceAllocationsToDeliveries)(prev.invoice_number, newResult.item_matches, resolvedInvoiceSite)];
                                case 14:
                                    _12.sent();
                                    if (newResult.total_net_ksef > 0) {
                                        linkedDelIds = Array.from(new Set((newResult.item_matches || [])
                                            .flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.reconciliation_id; }); })
                                            .filter(Boolean)));
                                        linkedWzNos = Array.from(new Set(__spreadArray(__spreadArray([], (newResult.found_wz_numbers || []), true), (newResult.item_matches || []).flatMap(function (m) {
                                            return (m.matched_deliveries || []).map(function (d) { return d.wz_number; });
                                        }), true)));
                                        linkedNoteIds = ((_9 = newResult.matched_driver_note) === null || _9 === void 0 ? void 0 : _9.note_id)
                                            ? [newResult.matched_driver_note.note_id]
                                            : [];
                                        if (linkedDelIds.length > 0 || linkedWzNos.length > 0 || linkedNoteIds.length > 0) {
                                            void (0, site_expense_sync_1.syncLinkedSiteExpensesAmount)({
                                                linkedDocIds: linkedDelIds,
                                                linkedDocNos: linkedWzNos,
                                                linkedNoteIds: linkedNoteIds,
                                                amount: newResult.total_net_ksef,
                                                invoiceNo: prev.invoice_number,
                                            }).catch(function () { });
                                        }
                                    }
                                    if (!(newResult.overall_status !== prev.overall_status)) return [3 /*break*/, 16];
                                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                                            run_id: "RECONCILE-".concat(invDoc.id),
                                            file_name: prev.invoice_number,
                                            step: 'INVOICE_AUTO_REFRESH',
                                            level: newResult.overall_status === 'FULLY_MATCHED' ? 'SUCCESS' : 'INFO',
                                            message: "Zaktualizowano rozliczenie faktury ".concat(prev.invoice_number, ": ").concat(prev.overall_status, " \u2192 ").concat(newResult.overall_status),
                                        })];
                                case 15:
                                    _12.sent();
                                    _12.label = 16;
                                case 16: return [2 /*return*/];
                            }
                        });
                    };
                    _f = 0, pendingDocs_1 = pendingDocs;
                    _10.label = 29;
                case 29:
                    if (!(_f < pendingDocs_1.length)) return [3 /*break*/, 32];
                    invDoc = pendingDocs_1[_f];
                    return [5 /*yield**/, _loop_1(invDoc)];
                case 30:
                    _10.sent();
                    _10.label = 31;
                case 31:
                    _f++;
                    return [3 /*break*/, 29];
                case 32: return [2 /*return*/, updatedCount];
            }
        });
    });
}
