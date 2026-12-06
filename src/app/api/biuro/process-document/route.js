"use strict";
// src/app/api/biuro/process-document/route.ts
//
// Główny Endpoint Pełnej Orkiestracji A2A (Moduł 1 + Moduł 2 w Jednym Potoku)
//
// Schemat przepływu Agent-to-Agent (8 Agentów Wykonawczych):
// 1. IngestionRouterAgent   -> identyfikacja MIME i sygnatur, wybór agenta roboczego
// 2. Worker Agent           -> KSeF (XML) | FastPath (Digital PDF) | Vision (Skan) | Audio (STT)
// 3. GatekeeperAgent        -> walidacja syntaktyczna i matematyczna sum
// 4. A2A Handshake Fallback -> w razie potrzeby przekazanie FastPath do Vision
// 5. VendorMemoryAgent      -> dialekt NIP hurtowni (Fast Cache RAM: 0 ms)
// 6. DimensionalDiscovery   -> geometria fizyczna i pętla samouczenia
// 7. DeterministicMath      -> bankowe przeliczenia bez halucynacji LLM (Decimal.js)
// 8. DualUnitEngine         -> nienaruszalny stan Tor RAW + Tor NORMALIZED
// 9. VoiceAnchorMatcher     -> weryfikacja sumy kontrolnej wierszy i towaru kotwiczącego
// 10. ReconciledDelivery    -> utrwalenie w kolekcji Firestore `reconciled_deliveries`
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
exports.maxDuration = exports.runtime = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var crypto_1 = require("crypto");
var router_agent_1 = require("@/lib/biuro/ingestion/router.agent");
var ksef_agent_1 = require("@/lib/biuro/ingestion/workers/ksef.agent");
var fast_path_agent_1 = require("@/lib/biuro/ingestion/workers/fast-path.agent");
var vision_agent_1 = require("@/lib/biuro/ingestion/workers/vision.agent");
var audio_agent_1 = require("@/lib/biuro/ingestion/workers/audio.agent");
var gatekeeper_agent_1 = require("@/lib/biuro/ingestion/gatekeeper.agent");
var module2_orchestrator_1 = require("@/lib/biuro/normalization/module2-orchestrator");
var ksef_reconciler_1 = require("@/lib/biuro/normalization/ksef-reconciler");
var driver_note_matcher_1 = require("@/lib/biuro/normalization/driver-note-matcher");
var reconcile_pending_invoices_1 = require("@/lib/biuro/normalization/reconcile-pending-invoices");
var delivery_allocations_1 = require("@/lib/biuro/normalization/delivery-allocations");
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var admin_1 = require("@/lib/firebase/admin");
var biuro_logger_1 = require("@/lib/biuro/biuro-logger");
var item_embedding_service_1 = require("@/lib/biuro/normalization/item-embedding.service");
var pdf_page_splitter_1 = require("@/lib/pdf/pdf-page-splitter");
var site_expense_sync_1 = require("@/lib/biuro/site-expense-sync");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var site_aliases_1 = require("@/lib/biuro/site-aliases");
var site_repeater_agent_1 = require("@/lib/biuro/ingestion/workers/site-repeater.agent");
var pdf_fast_extractor_1 = require("@/lib/pdf/pdf-fast-extractor");
var storage_cleanup_1 = require("@/lib/biuro/storage-cleanup");
var deterministic_math_engine_1 = require("@/lib/biuro/normalization/deterministic-math.engine");
function resolveEffectiveTotalNet(payload) {
    var _a;
    var rawTotal = (_a = payload.totals) === null || _a === void 0 ? void 0 : _a.total_net;
    if (rawTotal !== null && rawTotal !== undefined && rawTotal > 0) {
        return deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(rawTotal);
    }
    var sum = (payload.items || []).reduce(function (acc, it) {
        var lineNet = it.total_net !== null && it.total_net !== undefined && it.total_net > 0
            ? it.total_net
            : (it.quantity || 0) * (it.unit_price_net || 0);
        return acc + (lineNet > 0 ? lineNet : 0);
    }, 0);
    return deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(sum);
}
exports.runtime = 'nodejs';
exports.maxDuration = 300;
function uploadBiuroOriginal(params) {
    return __awaiter(this, void 0, void 0, function () {
        var now, yyyyMm, expiresAt, prefix, cleanId, lowerName, ext, storagePath, bucketName, effectiveMime, err_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 4]);
                    now = new Date();
                    yyyyMm = now.toISOString().slice(0, 7);
                    expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString();
                    prefix = params.docType === 'FAKTURA' ? 'FV' : 'WZ';
                    cleanId = (params.docNumber || "DOC-".concat(Date.now())).replace(/[^A-Za-z0-9]/g, '_');
                    lowerName = (params.fileName || '').toLowerCase();
                    ext = 'pdf';
                    if (params.mimeType === 'image/png' || lowerName.endsWith('.png'))
                        ext = 'png';
                    else if (((_a = params.mimeType) === null || _a === void 0 ? void 0 : _a.startsWith('image/')) || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg'))
                        ext = 'jpg';
                    storagePath = "biuro_originals/".concat(yyyyMm, "/").concat(prefix, "_").concat(cleanId, ".").concat(ext);
                    bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
                    effectiveMime = ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'application/pdf';
                    return [4 /*yield*/, admin_1.adminStorage.bucket(bucketName).file(storagePath).save(params.buffer, {
                            contentType: effectiveMime,
                            resumable: false,
                        })];
                case 1:
                    _b.sent();
                    return [2 /*return*/, {
                            storage_path: storagePath,
                            file_name: params.fileName,
                            mime_type: effectiveMime,
                            uploaded_at: now.toISOString(),
                            expires_at: expiresAt,
                        }];
                case 2:
                    err_1 = _b.sent();
                    console.warn('[uploadBiuroOriginal] Błąd zapisu oryginału do Storage:', err_1);
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: params.runId,
                            file_name: params.fileName,
                            step: 'STORAGE_UPLOAD_WARN',
                            level: 'WARN',
                            message: "Nie uda\u0142o si\u0119 zapisa\u0107 orygina\u0142u w Storage (dokument zaksi\u0119gowano normalnie): ".concat((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || String(err_1)),
                        })];
                case 3:
                    _b.sent();
                    return [2 /*return*/, undefined];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function processCanonicalDocument(payload, opts) {
    return __awaiter(this, void 0, void 0, function () {
        var runId, fileNameForLog, driverNoteText, vendorRules, policy, driverNotes, sites, siteAliases, usedSiteRepeater, repeaterConfidence, sourceFile, explicitSiteId, explicitSiteName, driverConfirmedPhoto, driverNoteComment, driverName, reconciledDelivery, invoiceReconciliation, invStart, sanitizedNip_1, sellerUpper_1, matchedVendorRule, invoiceNumber, cleanInvId, invoiceCategory, siteMatch, siteMatchConfidence, siteMatchMethod, repPct, invDocRef, existingInvData, existingManagerSig, existingInvSnap, _a, matchedSiteId, matchedSiteName, openDeliveries, vendorAliases, delSnap, aliasSnap, _b, matchedDeliveryIdsForExpenses, matchedWzNosForExpenses, matchedNoteIdsForExpenses, resolvedInvoiceSite, m2Start, autoMatchedNoteResult, wzSiteMatch, effectiveDriverAudioNote, m2Error_1, status, documentCategory;
        var _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6, _7, _8, _9;
        return __generator(this, function (_10) {
            switch (_10.label) {
                case 0:
                    runId = opts.runId, fileNameForLog = opts.fileNameForLog, driverNoteText = opts.driverNoteText, vendorRules = opts.vendorRules, policy = opts.policy, driverNotes = opts.driverNotes, sites = opts.sites, siteAliases = opts.siteAliases, usedSiteRepeater = opts.usedSiteRepeater, repeaterConfidence = opts.repeaterConfidence, sourceFile = opts.sourceFile, explicitSiteId = opts.explicitSiteId, explicitSiteName = opts.explicitSiteName, driverConfirmedPhoto = opts.driverConfirmedPhoto, driverNoteComment = opts.driverNoteComment, driverName = opts.driverName;
                    reconciledDelivery = null;
                    invoiceReconciliation = null;
                    if (!(((_c = payload.document) === null || _c === void 0 ? void 0 : _c.type) === 'FAKTURA')) return [3 /*break*/, 25];
                    invStart = performance.now();
                    sanitizedNip_1 = (((_d = payload.document.seller) === null || _d === void 0 ? void 0 : _d.nip) || '').replace(/\D/g, '');
                    sellerUpper_1 = (((_e = payload.document.seller) === null || _e === void 0 ? void 0 : _e.name) || '').toUpperCase();
                    matchedVendorRule = vendorRules.find(function (r) {
                        return (r.vendor_nip && sanitizedNip_1 && r.vendor_nip.replace(/\D/g, '') === sanitizedNip_1) ||
                            (r.vendor_name_pattern && sellerUpper_1.includes(r.vendor_name_pattern.toUpperCase()));
                    });
                    invoiceNumber = payload.document.number || "FV-".concat(Date.now());
                    cleanInvId = invoiceNumber.replace(/[^A-Za-z0-9]/g, '_');
                    invoiceCategory = (matchedVendorRule === null || matchedVendorRule === void 0 ? void 0 : matchedVendorRule.wz_mode) === 'SUBCONTRACTOR_SERVICE'
                        ? 'SUBCONTRACTOR_SERVICE'
                        : payload.document.invoice_category || 'MATERIAL_PURCHASE';
                    siteMatch = explicitSiteId && explicitSiteName
                        ? {
                            status: 'MATCHED',
                            rawSiteHint: explicitSiteName,
                            matchedSiteId: explicitSiteId,
                            matchedSiteName: explicitSiteName,
                            candidates: [{ id: explicitSiteId, name: explicitSiteName }],
                            confidence: 100,
                            match_method: 'DRIVER_APP_SELECTED',
                        }
                        : (0, site_matcher_1.matchSiteFromHint)(payload.document.target_site_hint, sites, siteAliases);
                    siteMatchConfidence = (_f = siteMatch.confidence) !== null && _f !== void 0 ? _f : 0;
                    siteMatchMethod = (_g = siteMatch.match_method) !== null && _g !== void 0 ? _g : 'UNMATCHED';
                    if (!explicitSiteId && usedSiteRepeater && siteMatch.status === 'MATCHED') {
                        repPct = Math.round((repeaterConfidence !== null && repeaterConfidence !== void 0 ? repeaterConfidence : 0.7) * 100);
                        siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
                        siteMatchMethod = 'REPEATER';
                    }
                    invDocRef = admin_1.adminDb.collection('reconciled_invoices').doc(cleanInvId);
                    existingInvData = void 0;
                    existingManagerSig = void 0;
                    _10.label = 1;
                case 1:
                    _10.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, invDocRef.get()];
                case 2:
                    existingInvSnap = _10.sent();
                    if (existingInvSnap.exists) {
                        existingInvData = existingInvSnap.data();
                        existingManagerSig = existingInvData === null || existingInvData === void 0 ? void 0 : existingInvData.manager_signature;
                    }
                    return [3 /*break*/, 4];
                case 3:
                    _a = _10.sent();
                    existingManagerSig = undefined;
                    return [3 /*break*/, 4];
                case 4:
                    if (!(invoiceCategory === 'SUBCONTRACTOR_SERVICE')) return [3 /*break*/, 10];
                    matchedSiteId = siteMatch.matchedSiteId;
                    matchedSiteName = matchedSiteId ? siteMatch.matchedSiteName : null;
                    invoiceReconciliation = __assign(__assign({ invoice_number: invoiceNumber, invoice_date: payload.document.issue_date || new Date().toISOString().slice(0, 10), vendor_nip: sanitizedNip_1, vendor_name: ((_h = payload.document.seller) === null || _h === void 0 ? void 0 : _h.name) || undefined, ksef_id: payload.document.ksef_id || null, invoice_category: 'SUBCONTRACTOR_SERVICE', billing_bucket: 'SUBCONTRACTOR', item_matches: payload.items.map(function (it) {
                            var _a, _b;
                            return ({
                                ksef_item_name: it.raw_name,
                                ksef_quantity: it.quantity,
                                ksef_unit: it.raw_unit,
                                ksef_price_net: (_a = it.unit_price_net) !== null && _a !== void 0 ? _a : 0,
                                ksef_total_net: (_b = it.total_net) !== null && _b !== void 0 ? _b : 0,
                                matched_quantity_total: it.quantity,
                                missing_quantity: 0,
                                matched_deliveries: [],
                                match_track: 'RAW',
                                wz_price_net: null,
                                variance_pct: null,
                                variance_amount: null,
                                status: 'AUTO_APPROVED',
                                alert_reason: 'Usługa podwykonawcy — nie wymaga dokumentu WZ.',
                            });
                        }), total_net_ksef: resolveEffectiveTotalNet(payload), total_net_wz_matched: 0, overall_status: 'SUBCONTRACTOR_SERVICE_PENDING', target_site: matchedSiteName, target_site_id: matchedSiteId, target_site_hint: payload.document.target_site_hint || null, site_match_status: siteMatch.status, suggested_site_id: siteMatch.matchedSiteId, suggested_site_name: siteMatch.matchedSiteId ? siteMatch.matchedSiteName : null, site_candidates: siteMatch.candidates, site_match_confidence: siteMatchConfidence, site_match_method: siteMatchMethod }, (sourceFile ? { source_file: sourceFile } : {})), { manager_signature: existingManagerSig !== null && existingManagerSig !== void 0 ? existingManagerSig : { is_signed: false } });
                    return [4 /*yield*/, (0, delivery_allocations_1.rollbackInvoiceAllocationsFromDeliveries)(invoiceNumber)];
                case 5:
                    _10.sent();
                    return [4 /*yield*/, invDocRef.set(__assign(__assign({}, invoiceReconciliation), { updated_at: new Date().toISOString() }))];
                case 6:
                    _10.sent();
                    if (!((_j = invoiceReconciliation.matched_driver_note) === null || _j === void 0 ? void 0 : _j.note_id)) return [3 /*break*/, 8];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .doc(invoiceReconciliation.matched_driver_note.note_id)
                            .set({
                            matched_document_no: invoiceNumber,
                            matched_document_type: 'FAKTURA',
                            matched_at: new Date().toISOString(),
                        }, { merge: true })
                            .catch(function () { })];
                case 7:
                    _10.sent();
                    _10.label = 8;
                case 8: return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                        run_id: runId,
                        file_name: fileNameForLog,
                        step: 'SUBCONTRACTOR_INVOICE',
                        level: 'INFO',
                        duration_ms: Math.round(performance.now() - invStart),
                        message: "Rozpoznano faktur\u0119 us\u0142ugow\u0105 podwykonawcy ".concat(invoiceNumber, " (nie wymaga WZ). Budowa: ").concat(matchedSiteName || 'Do przypisania'),
                    })];
                case 9:
                    _10.sent();
                    return [3 /*break*/, 24];
                case 10: 
                // Cofnij ewentualne stare alokacje przed ponownym wgraniem i przeliczeniem tej faktury
                return [4 /*yield*/, (0, delivery_allocations_1.rollbackInvoiceAllocationsFromDeliveries)(invoiceNumber)];
                case 11:
                    // Cofnij ewentualne stare alokacje przed ponownym wgraniem i przeliczeniem tej faktury
                    _10.sent();
                    openDeliveries = [];
                    vendorAliases = [];
                    if (!sanitizedNip_1) return [3 /*break*/, 16];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_deliveries')
                            .where('parties.vendor.nip', '==', sanitizedNip_1)
                            .limit(300)
                            .get()];
                case 12:
                    delSnap = _10.sent();
                    openDeliveries = delSnap.docs.map(function (d) { return d.data(); });
                    _10.label = 13;
                case 13:
                    _10.trys.push([13, 15, , 16]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection("vendor_catalogs/".concat(sanitizedNip_1, "/items"))
                            .limit(200)
                            .get()];
                case 14:
                    aliasSnap = _10.sent();
                    vendorAliases = aliasSnap.docs.map(function (d) { return d.data(); });
                    return [3 /*break*/, 16];
                case 15:
                    _b = _10.sent();
                    vendorAliases = [];
                    return [3 /*break*/, 16];
                case 16:
                    invoiceReconciliation = ksef_reconciler_1.KSeFReconciler.reconcileWithTier2Fallback({
                        ksefInvoice: {
                            invoice_number: invoiceNumber,
                            invoice_date: payload.document.issue_date || new Date().toISOString().slice(0, 10),
                            vendor_nip: sanitizedNip_1,
                            vendor_name: ((_k = payload.document.seller) === null || _k === void 0 ? void 0 : _k.name) || undefined,
                            ksef_id: payload.document.ksef_id || null,
                            target_site_hint: payload.document.target_site_hint || null,
                            site_candidate_ids: siteMatch.candidates.map(function (c) { return c.id; }),
                            referenced_wz_numbers: payload.document.referenced_wz_numbers || [],
                            items: payload.items.map(function (it) {
                                var _a, _b, _c;
                                return ({
                                    name: it.raw_name,
                                    quantity: it.quantity,
                                    unit: it.raw_unit,
                                    unit_price_net: (_a = it.unit_price_net) !== null && _a !== void 0 ? _a : 0,
                                    total_net: (_b = it.total_net) !== null && _b !== void 0 ? _b : 0,
                                    vat_rate: (_c = it.vat_rate) !== null && _c !== void 0 ? _c : undefined,
                                });
                            }),
                            total_net: resolveEffectiveTotalNet(payload),
                        },
                        deliveries: openDeliveries,
                        driverNotes: driverNotes,
                        policy: policy,
                        vendorRuleMode: matchedVendorRule === null || matchedVendorRule === void 0 ? void 0 : matchedVendorRule.wz_mode,
                        vendorAliases: vendorAliases,
                        hasVendorWzHistory: openDeliveries.length > 0,
                    });
                    invoiceReconciliation.invoice_category = 'MATERIAL_PURCHASE';
                    invoiceReconciliation.site_match_status = siteMatch.status;
                    invoiceReconciliation.suggested_site_id = siteMatch.matchedSiteId;
                    invoiceReconciliation.suggested_site_name = siteMatch.matchedSiteId ? siteMatch.matchedSiteName : null;
                    invoiceReconciliation.site_candidates = siteMatch.candidates;
                    invoiceReconciliation.site_match_confidence = siteMatchConfidence;
                    invoiceReconciliation.site_match_method = siteMatchMethod;
                    if (sourceFile) {
                        invoiceReconciliation.source_file = sourceFile;
                    }
                    else if (existingInvData === null || existingInvData === void 0 ? void 0 : existingInvData.source_file) {
                        invoiceReconciliation.source_file = existingInvData.source_file;
                    }
                    invoiceReconciliation.manager_signature = existingManagerSig !== null && existingManagerSig !== void 0 ? existingManagerSig : { is_signed: false };
                    if (explicitSiteId && explicitSiteName) {
                        invoiceReconciliation.target_site_id = explicitSiteId;
                        invoiceReconciliation.target_site = explicitSiteName;
                        invoiceReconciliation.site_match_status = 'MATCHED';
                        invoiceReconciliation.site_match_confidence = 100;
                        invoiceReconciliation.site_match_method = 'DRIVER_APP_SELECTED';
                    }
                    else if ((existingInvData === null || existingInvData === void 0 ? void 0 : existingInvData.site_match_method) === 'DRIVER_APP_SELECTED' &&
                        (existingInvData === null || existingInvData === void 0 ? void 0 : existingInvData.target_site_id) &&
                        (existingInvData === null || existingInvData === void 0 ? void 0 : existingInvData.target_site)) {
                        invoiceReconciliation.target_site_id = existingInvData.target_site_id;
                        invoiceReconciliation.target_site = existingInvData.target_site;
                        invoiceReconciliation.site_match_status = 'MATCHED';
                        invoiceReconciliation.site_match_confidence = 100;
                        invoiceReconciliation.site_match_method = 'DRIVER_APP_SELECTED';
                    }
                    else if (!invoiceReconciliation.target_site_id &&
                        invoiceReconciliation.site_match_status === 'MATCHED' &&
                        invoiceReconciliation.suggested_site_id &&
                        invoiceReconciliation.suggested_site_name) {
                        invoiceReconciliation.target_site_id = invoiceReconciliation.suggested_site_id;
                        invoiceReconciliation.target_site = invoiceReconciliation.suggested_site_name;
                    }
                    if (driverConfirmedPhoto && invoiceReconciliation.overall_status === 'MISSING_WZ_ITEMS') {
                        invoiceReconciliation.overall_status = 'DIRECT_INVOICE_VOICE_CONFIRMED';
                        invoiceReconciliation.billing_bucket = 'DIRECT_NO_WZ';
                    }
                    return [4 /*yield*/, invDocRef.set(__assign(__assign({}, invoiceReconciliation), { updated_at: new Date().toISOString() }))];
                case 17:
                    _10.sent();
                    matchedDeliveryIdsForExpenses = Array.from(new Set((invoiceReconciliation.item_matches || [])
                        .flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.reconciliation_id; }); })
                        .filter(Boolean)));
                    matchedWzNosForExpenses = Array.from(new Set(__spreadArray(__spreadArray([], (invoiceReconciliation.found_wz_numbers || []), true), (invoiceReconciliation.item_matches || []).flatMap(function (m) {
                        return (m.matched_deliveries || []).map(function (d) { return d.wz_number; });
                    }), true)));
                    matchedNoteIdsForExpenses = ((_l = invoiceReconciliation.matched_driver_note) === null || _l === void 0 ? void 0 : _l.note_id)
                        ? [invoiceReconciliation.matched_driver_note.note_id]
                        : [];
                    if ((matchedDeliveryIdsForExpenses.length > 0 ||
                        matchedWzNosForExpenses.length > 0 ||
                        matchedNoteIdsForExpenses.length > 0) &&
                        invoiceReconciliation.total_net_ksef > 0) {
                        void (0, site_expense_sync_1.syncLinkedSiteExpensesAmount)({
                            linkedDocIds: matchedDeliveryIdsForExpenses,
                            linkedDocNos: matchedWzNosForExpenses,
                            linkedNoteIds: matchedNoteIdsForExpenses,
                            amount: invoiceReconciliation.total_net_ksef,
                            invoiceNo: invoiceNumber,
                        }).catch(function () { });
                    }
                    if (!((_m = invoiceReconciliation.matched_driver_note) === null || _m === void 0 ? void 0 : _m.note_id)) return [3 /*break*/, 19];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .doc(invoiceReconciliation.matched_driver_note.note_id)
                            .set({
                            matched_document_no: invoiceNumber,
                            matched_document_type: 'FAKTURA',
                            matched_at: new Date().toISOString(),
                        }, { merge: true })
                            .catch(function () { })];
                case 18:
                    _10.sent();
                    _10.label = 19;
                case 19:
                    resolvedInvoiceSite = (0, delivery_allocations_1.resolveInvoiceSiteForAllocation)(invoiceReconciliation);
                    return [4 /*yield*/, (0, delivery_allocations_1.applyInvoiceAllocationsToDeliveries)(invoiceNumber, invoiceReconciliation.item_matches, resolvedInvoiceSite)];
                case 20:
                    _10.sent();
                    if (!(invoiceReconciliation.reconciliation_mode === 'TIER2_FALLBACK_BALANCE')) return [3 /*break*/, 22];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'INVOICE_RECONCILE_TIER2',
                            level: invoiceReconciliation.overall_status === 'FULLY_MATCHED' ? 'SUCCESS' : 'INFO',
                            message: invoiceReconciliation.tier2_summary_note || "Tryb 2 przeliczy\u0142 faktur\u0119 ".concat(invoiceNumber, ": ").concat(invoiceReconciliation.overall_status),
                        })];
                case 21:
                    _10.sent();
                    _10.label = 22;
                case 22: return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                        run_id: runId,
                        file_name: fileNameForLog,
                        step: 'INVOICE_RECONCILE',
                        level: invoiceReconciliation.overall_status === 'FULLY_MATCHED' || invoiceReconciliation.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ? 'SUCCESS' : 'WARN',
                        duration_ms: Math.round(performance.now() - invStart),
                        message: "Rozliczono faktur\u0119 ".concat(invoiceNumber, ": ").concat(invoiceReconciliation.overall_status, " (otwartych WZ dostawcy: ").concat(openDeliveries.length, ")"),
                        details: [
                            ((_o = invoiceReconciliation.referenced_wz_numbers) === null || _o === void 0 ? void 0 : _o.length)
                                ? "Wskazane WZ na fakturze: ".concat(invoiceReconciliation.referenced_wz_numbers.join(', '))
                                : 'Brak jawnych numerów WZ na fakturze — użyto agregacji ilościowej FIFO / meldunków kierowcy.',
                            ((_p = invoiceReconciliation.missing_wz_numbers) === null || _p === void 0 ? void 0 : _p.length)
                                ? "Brakuj\u0105ce WZ w bazie: ".concat(invoiceReconciliation.missing_wz_numbers.join(', '))
                                : '',
                        ]
                            .filter(Boolean)
                            .join('\n'),
                    })];
                case 23:
                    _10.sent();
                    _10.label = 24;
                case 24: return [3 /*break*/, 35];
                case 25:
                    m2Start = performance.now();
                    _10.label = 26;
                case 26:
                    _10.trys.push([26, 33, , 35]);
                    autoMatchedNoteResult = null;
                    if (!driverNoteText && driverNotes.length > 0) {
                        wzSiteMatch = (0, site_matcher_1.matchSiteFromHint)((_q = payload.document) === null || _q === void 0 ? void 0 : _q.target_site_hint, sites, siteAliases);
                        autoMatchedNoteResult = (0, driver_note_matcher_1.findBestDriverNoteForWz)({
                            wzNumber: (_r = payload.document) === null || _r === void 0 ? void 0 : _r.number,
                            documentDate: (_s = payload.document) === null || _s === void 0 ? void 0 : _s.issue_date,
                            vendorName: (_u = (_t = payload.document) === null || _t === void 0 ? void 0 : _t.seller) === null || _u === void 0 ? void 0 : _u.name,
                            vendorNip: (_w = (_v = payload.document) === null || _v === void 0 ? void 0 : _v.seller) === null || _w === void 0 ? void 0 : _w.nip,
                            targetSiteId: wzSiteMatch.matchedSiteId,
                            targetSiteName: wzSiteMatch.matchedSiteName,
                            siteMatchStatus: wzSiteMatch.status,
                            siteCandidates: wzSiteMatch.candidates,
                            items: (payload.items || []).map(function (it, idx) { return ({
                                lp: it.lp || idx + 1,
                                name: it.raw_name,
                                quantity: it.quantity,
                                unit: it.raw_unit,
                                total_net: it.total_net,
                            }); }),
                            driverNotes: driverNotes,
                            policy: policy,
                            activeSites: sites,
                            siteAliases: siteAliases,
                        });
                    }
                    effectiveDriverAudioNote = driverNoteText
                        ? {
                            text: driverNoteText,
                            driverName: driverName || undefined,
                        }
                        : autoMatchedNoteResult
                            ? {
                                text: autoMatchedNoteResult.verificationText,
                                driverName: autoMatchedNoteResult.note.driver_name,
                                siteId: autoMatchedNoteResult.note.site_id || ((_x = autoMatchedNoteResult.resolvedSite) === null || _x === void 0 ? void 0 : _x.siteId) || null,
                                siteHint: autoMatchedNoteResult.note.site_hint || ((_y = autoMatchedNoteResult.resolvedSite) === null || _y === void 0 ? void 0 : _y.siteName) || null,
                            }
                            : driverConfirmedPhoto
                                ? {
                                    text: driverNoteComment || '',
                                    driverName: driverName || 'Kierowca',
                                    siteId: explicitSiteId || null,
                                    siteHint: explicitSiteName || null,
                                }
                                : undefined;
                    return [4 /*yield*/, module2_orchestrator_1.Module2Orchestrator.process({
                            canonicalPayload: payload,
                            driverAudioNote: effectiveDriverAudioNote,
                            explicitSiteId: explicitSiteId,
                            explicitSiteName: explicitSiteName,
                            driverConfirmedPhoto: driverConfirmedPhoto,
                            driverNoteComment: driverNoteComment,
                            policy: policy,
                            persistToFirestore: true,
                            siteAliases: siteAliases,
                            usedSiteRepeater: usedSiteRepeater,
                            repeaterConfidence: repeaterConfidence,
                            sourceFile: sourceFile,
                        })];
                case 27:
                    reconciledDelivery = _10.sent();
                    if (!(autoMatchedNoteResult === null || autoMatchedNoteResult === void 0 ? void 0 : autoMatchedNoteResult.note.id)) return [3 /*break*/, 29];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .doc(autoMatchedNoteResult.note.id)
                            .set({
                            matched_document_no: ((_z = payload.document) === null || _z === void 0 ? void 0 : _z.number) || reconciledDelivery.metadata.source_wz_id,
                            matched_document_type: 'WZ',
                            matched_at: new Date().toISOString(),
                        }, { merge: true })
                            .catch(function () { })];
                case 28:
                    _10.sent();
                    _10.label = 29;
                case 29: return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                        run_id: runId,
                        file_name: fileNameForLog,
                        step: 'MODULE2',
                        level: 'SUCCESS',
                        duration_ms: Math.round(performance.now() - m2Start),
                        message: "Zako\u0144czono WZ ".concat(((_0 = payload.document) === null || _0 === void 0 ? void 0 : _0.number) || reconciledDelivery.metadata.source_wz_id, " (").concat(reconciledDelivery.metadata.status, "), budowa: ").concat(reconciledDelivery.parties.target_site, ", ID: ").concat(reconciledDelivery.reconciliation_id),
                        details: (_1 = reconciledDelivery.driver_audit) === null || _1 === void 0 ? void 0 : _1.verdict_reason,
                    })];
                case 30:
                    _10.sent();
                    if (!((_3 = (_2 = reconciledDelivery.parties) === null || _2 === void 0 ? void 0 : _2.vendor) === null || _3 === void 0 ? void 0 : _3.nip)) return [3 /*break*/, 32];
                    return [4 /*yield*/, (0, reconcile_pending_invoices_1.reconcilePendingInvoicesForVendor)(reconciledDelivery.parties.vendor.nip).catch(function () { })];
                case 31:
                    _10.sent();
                    _10.label = 32;
                case 32: return [3 /*break*/, 35];
                case 33:
                    m2Error_1 = _10.sent();
                    console.warn('[Process-Document] Module 2 Orchestrator non-fatal warning:', m2Error_1);
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'MODULE2',
                            level: 'WARN',
                            duration_ms: Math.round(performance.now() - m2Start),
                            message: "Ostrze\u017Cenie Modu\u0142u 2 (".concat(((_4 = payload.document) === null || _4 === void 0 ? void 0 : _4.number) || 'WZ', "): ").concat((m2Error_1 === null || m2Error_1 === void 0 ? void 0 : m2Error_1.message) || String(m2Error_1)),
                        })];
                case 34:
                    _10.sent();
                    return [3 /*break*/, 35];
                case 35:
                    status = invoiceReconciliation
                        ? invoiceReconciliation.overall_status
                        : reconciledDelivery
                            ? reconciledDelivery.metadata.status
                            : 'SKIPPED';
                    documentCategory = (invoiceReconciliation === null || invoiceReconciliation === void 0 ? void 0 : invoiceReconciliation.invoice_category) ||
                        ((_5 = reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.metadata) === null || _5 === void 0 ? void 0 : _5.document_category) ||
                        ((_6 = payload.document) === null || _6 === void 0 ? void 0 : _6.invoice_category) ||
                        'MATERIAL_PURCHASE';
                    return [2 /*return*/, {
                            payload: payload,
                            reconciledDelivery: reconciledDelivery,
                            invoiceReconciliation: invoiceReconciliation,
                            documentNumber: ((_7 = payload.document) === null || _7 === void 0 ? void 0 : _7.number) || ((_8 = reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.metadata) === null || _8 === void 0 ? void 0 : _8.source_wz_id) || null,
                            documentType: ((_9 = payload.document) === null || _9 === void 0 ? void 0 : _9.type) || 'NIEZNANY',
                            documentCategory: documentCategory,
                            status: status,
                        }];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var runId, runStart, fileNameForLog, finalPayload, extraPayloads, driverNoteText, routeDecision, gatekeeperVerdict, fileHash, fileSize, originalFileBuffer, originalMimeType, previewOnly, explicitSiteId, explicitSiteName_1, explicitWzRef_1, explicitDocType, explicitEventDate, driverConfirmedPhoto, driverNoteComment, driverNoteTargetDocNo, driverNameFromReq, explicitIsRepairExpense, explicitPurposeNote, usedPreParsedPayload, docSourceBuffers, docPageBuffers, vendorRules, vrSnap, _a, vendorRulesContext_1, contentType, jsonBody, _i, extraPayloads_1, extra, formData, multiFiles, singleFile, allUploadedFiles, customDriverText, explicitDocTypeRaw, explicitEventDateRaw, isRepairRaw, preParsedRaw, preParsedListRaw, imgBuffers, mergedPdf, file, buffer, _b, _c, parsedArray_1, normalizedArray, fileName_1, mimeType_1, buffer, forceReprocess, byHashSnap, existingDup, byNameSnap, d, dupErr_1, isPdf, pageBuffers_1, _d, extractSinglePage_1, workerStart, pageResults_1, CONCURRENCY, idx_1, worker_1, mergedDocs_1, byDocKey, _loop_1, pIdx, gatekeeperVerdicts, _e, single, _f, extraPayloads_2, extra, policy, policySnap, _g, driverNotes, notesSnap, _h, sitesList, sitesSnap, _j, siteAliases, allPayloads, processedResults, docIdx, docPayload, currentHint, missingSiteHint, usedSiteRepeater, repeaterConfidence, docBuf, extractedText, txt, _k, repRes, sourceFile, isInvoice, uploadBuf, pagesForDoc, thisDocNo, noteAppliesToThisDoc, effectiveDocComment, res, isInvoiceDoc, docNo, createdNoteId, noteRawText, noteEmbMap, _l, noteEmbedding, noteRef, _m, repairEval, _o, expSiteId, expSiteName, grossOrNet, itemsTitle, docErr_1, firstResult, reconciledDelivery, invoiceReconciliation, module2Status, allDocNumbers, historyId, docCategory, histErr_1, error_1;
        var _this = this;
        var _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6, _7, _8, _9, _10, _11, _12, _13, _14, _15, _16, _17, _18, _19, _20, _21, _22, _23, _24, _25, _26, _27, _28, _29, _30, _31, _32, _33, _34, _35, _36, _37, _38, _39, _40, _41, _42, _43, _44, _45, _46, _47, _48, _49, _50, _51, _52, _53, _54, _55, _56, _57, _58, _59, _60, _61, _62, _63, _64, _65;
        return __generator(this, function (_66) {
            switch (_66.label) {
                case 0:
                    runId = "RUN-".concat(Date.now().toString(36).toUpperCase());
                    runStart = performance.now();
                    fileNameForLog = 'nieznany_plik';
                    void (0, storage_cleanup_1.cleanupExpiredBiuroOriginals)().catch(function () { });
                    _66.label = 1;
                case 1:
                    _66.trys.push([1, 92, , 94]);
                    finalPayload = void 0;
                    extraPayloads = [];
                    driverNoteText = '';
                    routeDecision = null;
                    gatekeeperVerdict = null;
                    fileHash = null;
                    fileSize = 0;
                    originalFileBuffer = null;
                    originalMimeType = '';
                    previewOnly = false;
                    explicitSiteId = null;
                    explicitSiteName_1 = null;
                    explicitWzRef_1 = null;
                    explicitDocType = null;
                    explicitEventDate = null;
                    driverConfirmedPhoto = false;
                    driverNoteComment = null;
                    driverNoteTargetDocNo = null;
                    driverNameFromReq = null;
                    explicitIsRepairExpense = null;
                    explicitPurposeNote = null;
                    usedPreParsedPayload = false;
                    docSourceBuffers = new Map();
                    docPageBuffers = new Map();
                    vendorRules = [];
                    _66.label = 2;
                case 2:
                    _66.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').limit(50).get()];
                case 3:
                    vrSnap = _66.sent();
                    vendorRules = vrSnap.docs
                        .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                        .filter(function (r) { return r.is_active !== false; });
                    return [3 /*break*/, 5];
                case 4:
                    _a = _66.sent();
                    vendorRules = [];
                    return [3 /*break*/, 5];
                case 5:
                    vendorRulesContext_1 = vendorRules
                        .map(function (r) { return "- ".concat(r.vendor_name_pattern).concat(r.vendor_nip ? " (NIP: ".concat(r.vendor_nip, ")") : '', ": ").concat(r.rule_text_pl); })
                        .join('\n');
                    contentType = req.headers.get('content-type') || '';
                    if (!contentType.includes('application/json')) return [3 /*break*/, 8];
                    return [4 /*yield*/, req.json()];
                case 6:
                    jsonBody = _66.sent();
                    finalPayload = jsonBody.canonicalPayload || jsonBody.preParsedPayload || jsonBody;
                    if (jsonBody.preParsedPayload)
                        usedPreParsedPayload = true;
                    if (jsonBody.driverText)
                        driverNoteText = jsonBody.driverText;
                    if (jsonBody.explicitSiteId)
                        explicitSiteId = String(jsonBody.explicitSiteId);
                    if (jsonBody.explicitSiteName)
                        explicitSiteName_1 = String(jsonBody.explicitSiteName);
                    if (jsonBody.explicitWzRef)
                        explicitWzRef_1 = String(jsonBody.explicitWzRef).trim();
                    if (jsonBody.explicitDocType === 'WZ' || jsonBody.explicitDocType === 'FAKTURA') {
                        explicitDocType = jsonBody.explicitDocType;
                    }
                    if (typeof jsonBody.explicitEventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jsonBody.explicitEventDate.trim())) {
                        explicitEventDate = jsonBody.explicitEventDate.trim();
                    }
                    if (jsonBody.driverConfirmedPhoto)
                        driverConfirmedPhoto = Boolean(jsonBody.driverConfirmedPhoto);
                    if (jsonBody.driverNoteComment)
                        driverNoteComment = String(jsonBody.driverNoteComment).trim();
                    if (jsonBody.driverName)
                        driverNameFromReq = String(jsonBody.driverName).trim();
                    if (typeof jsonBody.isRepairExpense === 'boolean')
                        explicitIsRepairExpense = jsonBody.isRepairExpense;
                    if (jsonBody.purposeNote)
                        explicitPurposeNote = String(jsonBody.purposeNote).trim();
                    if (explicitSiteName_1 && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document)) {
                        finalPayload.document.target_site_hint = explicitSiteName_1;
                    }
                    if (explicitWzRef_1 && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) && !finalPayload.document.number) {
                        finalPayload.document.number = explicitWzRef_1;
                    }
                    if (explicitDocType && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document)) {
                        finalPayload.document.type = explicitDocType;
                    }
                    if (explicitEventDate && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) && !finalPayload.document.issue_date) {
                        finalPayload.document.issue_date = explicitEventDate;
                    }
                    for (_i = 0, extraPayloads_1 = extraPayloads; _i < extraPayloads_1.length; _i++) {
                        extra = extraPayloads_1[_i];
                        if (explicitDocType && (extra === null || extra === void 0 ? void 0 : extra.document))
                            extra.document.type = explicitDocType;
                        if (explicitEventDate && (extra === null || extra === void 0 ? void 0 : extra.document) && !extra.document.issue_date) {
                            extra.document.issue_date = explicitEventDate;
                        }
                    }
                    if (explicitDocType && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document)) {
                        finalPayload.document.type = explicitDocType;
                    }
                    if (explicitEventDate && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) && !finalPayload.document.issue_date) {
                        finalPayload.document.issue_date = explicitEventDate;
                    }
                    fileNameForLog = ((_p = finalPayload.document) === null || _p === void 0 ? void 0 : _p.number) || 'json_payload';
                    routeDecision = {
                        targetAgent: ((_q = finalPayload.meta) === null || _q === void 0 ? void 0 : _q.processed_by_agent) || 'Agent-KSeF',
                        sourceType: ((_r = finalPayload.meta) === null || _r === void 0 ? void 0 : _r.source_type) || 'KSEF_JSON',
                        reason: 'Bezpośredni import strumienia JSON / KSeF'
                    };
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'ROUTER',
                            level: 'INFO',
                            message: "Bezpo\u015Bredni import JSON \u2192 ".concat(routeDecision.targetAgent),
                        })];
                case 7:
                    _66.sent();
                    gatekeeperVerdict = gatekeeper_agent_1.GatekeeperAgent.validate(finalPayload);
                    return [3 /*break*/, 39];
                case 8: return [4 /*yield*/, req.formData()];
                case 9:
                    formData = _66.sent();
                    multiFiles = formData.getAll('files').filter(function (f) { return f instanceof File && f.size > 0; });
                    singleFile = formData.get('file');
                    allUploadedFiles = multiFiles.length > 0 ? multiFiles : singleFile ? [singleFile] : [];
                    customDriverText = formData.get('driverText');
                    if (customDriverText)
                        driverNoteText = customDriverText;
                    previewOnly = formData.get('previewOnly') === 'true';
                    explicitSiteId = (formData.get('explicitSiteId') || '').trim() || null;
                    explicitSiteName_1 = (formData.get('explicitSiteName') || '').trim() || null;
                    explicitWzRef_1 = (formData.get('explicitWzRef') || '').trim() || null;
                    explicitDocTypeRaw = (formData.get('explicitDocType') || '').trim();
                    if (explicitDocTypeRaw === 'WZ' || explicitDocTypeRaw === 'FAKTURA') {
                        explicitDocType = explicitDocTypeRaw;
                    }
                    explicitEventDateRaw = (formData.get('explicitEventDate') || '').trim();
                    if (/^\d{4}-\d{2}-\d{2}$/.test(explicitEventDateRaw)) {
                        explicitEventDate = explicitEventDateRaw;
                    }
                    driverConfirmedPhoto = formData.get('driverConfirmedPhoto') === 'true';
                    driverNoteComment = (formData.get('driverNoteComment') || '').trim() || null;
                    driverNoteTargetDocNo =
                        (formData.get('driverNoteTargetDocNo') || '').trim() || null;
                    driverNameFromReq = (formData.get('driverName') || '').trim() || null;
                    isRepairRaw = formData.get('isRepairExpense');
                    if (isRepairRaw === 'true')
                        explicitIsRepairExpense = true;
                    else if (isRepairRaw === 'false')
                        explicitIsRepairExpense = false;
                    explicitPurposeNote = (formData.get('purposeNote') || '').trim() || null;
                    preParsedRaw = formData.get('preParsedPayload');
                    preParsedListRaw = formData.get('preParsedPayloads');
                    if (allUploadedFiles.length === 0 && !preParsedRaw && !preParsedListRaw) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Nie przesłano pliku (wymagane pole "file" lub "files" w formularzu multipart).' }, { status: 400 })];
                    }
                    if (!(allUploadedFiles.length > 1)) return [3 /*break*/, 12];
                    return [4 /*yield*/, Promise.all(allUploadedFiles.map(function (f) { return __awaiter(_this, void 0, void 0, function () {
                            var _a, _b;
                            var _c;
                            return __generator(this, function (_d) {
                                switch (_d.label) {
                                    case 0:
                                        _c = {};
                                        _b = (_a = Buffer).from;
                                        return [4 /*yield*/, f.arrayBuffer()];
                                    case 1: return [2 /*return*/, (_c.buffer = _b.apply(_a, [_d.sent()]),
                                            _c.mimeType = f.type || 'image/jpeg',
                                            _c)];
                                }
                            });
                        }); }))];
                case 10:
                    imgBuffers = _66.sent();
                    return [4 /*yield*/, (0, pdf_page_splitter_1.mergeImagesToPdfBuffer)(imgBuffers)];
                case 11:
                    mergedPdf = _66.sent();
                    originalFileBuffer = mergedPdf;
                    originalMimeType = 'application/pdf';
                    fileNameForLog = "".concat((explicitWzRef_1 || allUploadedFiles[0].name || 'dokument').replace(/\.[^.]+$/, ''), "_wielostronicowy.pdf");
                    fileSize = mergedPdf.length;
                    fileHash = crypto_1.default.createHash('sha256').update(mergedPdf).digest('hex');
                    return [3 /*break*/, 14];
                case 12:
                    if (!(allUploadedFiles.length === 1)) return [3 /*break*/, 14];
                    file = allUploadedFiles[0];
                    fileNameForLog = file.name || 'dokument.jpg';
                    originalMimeType = file.type || 'image/jpeg';
                    _c = (_b = Buffer).from;
                    return [4 /*yield*/, file.arrayBuffer()];
                case 13:
                    buffer = _c.apply(_b, [_66.sent()]);
                    originalFileBuffer = buffer;
                    fileSize = buffer.length;
                    fileHash = crypto_1.default.createHash('sha256').update(buffer).digest('hex');
                    _66.label = 14;
                case 14:
                    if (!(preParsedListRaw || preParsedRaw)) return [3 /*break*/, 15];
                    usedPreParsedPayload = true;
                    parsedArray_1 = preParsedListRaw
                        ? JSON.parse(preParsedListRaw)
                        : [JSON.parse(preParsedRaw)];
                    normalizedArray = parsedArray_1.map(function (p) {
                        if (explicitSiteName_1 && (p === null || p === void 0 ? void 0 : p.document)) {
                            p.document.target_site_hint = explicitSiteName_1;
                        }
                        if (explicitWzRef_1 && (p === null || p === void 0 ? void 0 : p.document) && !p.document.number && parsedArray_1.length === 1) {
                            p.document.number = explicitWzRef_1;
                        }
                        return p;
                    });
                    finalPayload = normalizedArray[0];
                    extraPayloads = normalizedArray.slice(1);
                    if (!fileNameForLog || fileNameForLog === 'nieznany_plik') {
                        fileNameForLog = ((_s = finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) === null || _s === void 0 ? void 0 : _s.number) || 'driver_app_doc.jpg';
                    }
                    routeDecision = {
                        targetAgent: 'DriverApp-PreParsed',
                        sourceType: ((_t = finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.meta) === null || _t === void 0 ? void 0 : _t.source_type) || 'SCAN_VISION',
                        reason: "Zatwierdzony przez kierowc\u0119 odczyt dokument\u00F3w (".concat(normalizedArray.length, " szt., bez powt\u00F3rnego OCR)"),
                    };
                    gatekeeperVerdict = gatekeeper_agent_1.GatekeeperAgent.validate(finalPayload);
                    return [3 /*break*/, 38];
                case 15:
                    fileName_1 = fileNameForLog;
                    mimeType_1 = originalMimeType;
                    buffer = originalFileBuffer;
                    forceReprocess = formData.get('force') === 'true' || previewOnly || driverConfirmedPhoto;
                    if (!!forceReprocess) return [3 /*break*/, 23];
                    _66.label = 16;
                case 16:
                    _66.trys.push([16, 22, , 23]);
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_ingest_history').doc(fileHash).get()];
                case 17:
                    byHashSnap = _66.sent();
                    existingDup = byHashSnap.exists ? __assign({ id: byHashSnap.id }, byHashSnap.data()) : null;
                    if (!!existingDup) return [3 /*break*/, 19];
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('biuro_ingest_history')
                            .where('file_name', '==', fileName_1)
                            .limit(1)
                            .get()];
                case 18:
                    byNameSnap = _66.sent();
                    if (!byNameSnap.empty) {
                        d = byNameSnap.docs[0];
                        existingDup = __assign({ id: d.id }, d.data());
                    }
                    _66.label = 19;
                case 19:
                    if (!existingDup) return [3 /*break*/, 21];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'DUPLICATE_SKIPPED',
                            level: 'WARN',
                            message: "Pomini\u0119to duplikat pliku \"".concat(fileName_1, "\" (przetworzono wcze\u015Bniej: ").concat(existingDup.processed_at || 'brak daty', ", nr: ").concat(existingDup.document_number || 'brak', ")."),
                        })];
                case 20:
                    _66.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            duplicate: true,
                            run_id: runId,
                            status: 'DUPLICATE_SKIPPED',
                            existing: existingDup,
                            message: "Plik \"".concat(fileName_1, "\" zosta\u0142 ju\u017C wcze\u015Bniej przetworzony (").concat(existingDup.document_number || 'dokument w bazie', ")."),
                        })];
                case 21: return [3 /*break*/, 23];
                case 22:
                    dupErr_1 = _66.sent();
                    console.warn('[Process-Document] Duplicate check warning:', dupErr_1);
                    return [3 /*break*/, 23];
                case 23: return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                        run_id: runId,
                        file_name: fileName_1,
                        step: 'START',
                        level: 'INFO',
                        message: "Rozpocz\u0119to przetwarzanie pliku (".concat((buffer.length / 1024).toFixed(1), " KB, MIME: ").concat(mimeType_1 || 'brak').concat(previewOnly ? ', previewOnly' : '', ")"),
                    })];
                case 24:
                    _66.sent();
                    isPdf = mimeType_1 === 'application/pdf' || fileName_1.toLowerCase().endsWith('.pdf');
                    if (!isPdf) return [3 /*break*/, 26];
                    return [4 /*yield*/, (0, pdf_page_splitter_1.splitPdfIntoPageBuffers)(buffer)];
                case 25:
                    _d = _66.sent();
                    return [3 /*break*/, 27];
                case 26:
                    _d = [buffer];
                    _66.label = 27;
                case 27:
                    pageBuffers_1 = _d;
                    extractSinglePage_1 = function (pageBuf, pageLabel, isMultiPage) { return __awaiter(_this, void 0, void 0, function () {
                        var rd, p, _a, isEmptyTechnicalFastPath, gv;
                        var _b, _c, _d, _e;
                        return __generator(this, function (_f) {
                            switch (_f.label) {
                                case 0: return [4 /*yield*/, router_agent_1.IngestionRouterAgent.inspect(pageBuf, fileName_1, mimeType_1)];
                                case 1:
                                    rd = _f.sent();
                                    _a = rd.targetAgent;
                                    switch (_a) {
                                        case 'Agent-KSeF': return [3 /*break*/, 2];
                                        case 'Agent-Audio': return [3 /*break*/, 4];
                                        case 'Agent-FastPath': return [3 /*break*/, 6];
                                        case 'Agent-Vision': return [3 /*break*/, 8];
                                    }
                                    return [3 /*break*/, 8];
                                case 2: return [4 /*yield*/, ksef_agent_1.KsefWorkerAgent.process(pageBuf, fileName_1)];
                                case 3:
                                    p = _f.sent();
                                    return [3 /*break*/, 10];
                                case 4: return [4 /*yield*/, audio_agent_1.AudioWorkerAgent.process(pageBuf, fileName_1, mimeType_1)];
                                case 5:
                                    p = _f.sent();
                                    return [3 /*break*/, 10];
                                case 6: return [4 /*yield*/, fast_path_agent_1.FastPathWorkerAgent.process(pageBuf, pageLabel, vendorRulesContext_1)];
                                case 7:
                                    p = _f.sent();
                                    return [3 /*break*/, 10];
                                case 8: return [4 /*yield*/, vision_agent_1.VisionWorkerAgent.process(pageBuf, pageLabel, mimeType_1, { vendorRulesContext: vendorRulesContext_1 })];
                                case 9:
                                    p = _f.sent();
                                    return [3 /*break*/, 10];
                                case 10:
                                    if (!isMultiPage) return [3 /*break*/, 13];
                                    isEmptyTechnicalFastPath = rd.targetAgent === 'Agent-FastPath' &&
                                        !((_b = p.document) === null || _b === void 0 ? void 0 : _b.is_continuation) &&
                                        !((_c = p.document) === null || _c === void 0 ? void 0 : _c.number) &&
                                        (!p.items || p.items.length === 0) &&
                                        (((_d = p.totals) === null || _d === void 0 ? void 0 : _d.total_net) === null || ((_e = p.totals) === null || _e === void 0 ? void 0 : _e.total_net) === undefined);
                                    if (!isEmptyTechnicalFastPath) return [3 /*break*/, 12];
                                    return [4 /*yield*/, vision_agent_1.VisionWorkerAgent.process(pageBuf, pageLabel, mimeType_1, {
                                            fallbackFrom: 'Agent-FastPath',
                                            fallbackReason: 'Pusty lub niekompletny odczyt FastPath na pojedynczej stronie PDF.',
                                            vendorRulesContext: vendorRulesContext_1,
                                        })];
                                case 11:
                                    p = _f.sent();
                                    _f.label = 12;
                                case 12: return [2 /*return*/, { payload: p, route: rd, gatekeeper: null }];
                                case 13:
                                    gv = gatekeeper_agent_1.GatekeeperAgent.validate(p);
                                    if (!(!gv.isValid && gv.requiresFallback && rd.targetAgent === 'Agent-FastPath')) return [3 /*break*/, 15];
                                    return [4 /*yield*/, vision_agent_1.VisionWorkerAgent.process(pageBuf, pageLabel, mimeType_1, {
                                            fallbackFrom: 'Agent-FastPath',
                                            fallbackReason: gv.reason,
                                            vendorRulesContext: vendorRulesContext_1,
                                        })];
                                case 14:
                                    p = _f.sent();
                                    gv = gatekeeper_agent_1.GatekeeperAgent.validate(p);
                                    _f.label = 15;
                                case 15: return [2 /*return*/, { payload: p, route: rd, gatekeeper: gv }];
                            }
                        });
                    }); };
                    workerStart = performance.now();
                    if (!(pageBuffers_1.length > 1)) return [3 /*break*/, 33];
                    pageResults_1 = [];
                    CONCURRENCY = pageBuffers_1.length > 5 ? 1 : 2;
                    idx_1 = 0;
                    worker_1 = function () { return __awaiter(_this, void 0, void 0, function () {
                        var pIdx, res;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    if (!(idx_1 < pageBuffers_1.length)) return [3 /*break*/, 2];
                                    pIdx = idx_1++;
                                    return [4 /*yield*/, extractSinglePage_1(pageBuffers_1[pIdx], "".concat(fileName_1, "#str").concat(pIdx + 1), true)];
                                case 1:
                                    res = _a.sent();
                                    pageResults_1[pIdx] = res;
                                    return [3 /*break*/, 0];
                                case 2: return [2 /*return*/];
                            }
                        });
                    }); };
                    return [4 /*yield*/, Promise.all(Array.from({ length: Math.min(CONCURRENCY, pageBuffers_1.length) }, function () { return worker_1(); }))];
                case 28:
                    _66.sent();
                    mergedDocs_1 = [];
                    byDocKey = new Map();
                    _loop_1 = function (pIdx) {
                        var _67;
                        var pr = pageResults_1[pIdx];
                        var doc = pr.payload;
                        var docNo = (((_u = doc.document) === null || _u === void 0 ? void 0 : _u.number) || '').trim().toUpperCase();
                        var docType = ((_v = doc.document) === null || _v === void 0 ? void 0 : _v.type) || 'WZ';
                        var key = docNo ? "".concat(docType, "::").concat(docNo) : '';
                        var hasItems = (((_w = doc.items) === null || _w === void 0 ? void 0 : _w.length) || 0) > 0;
                        var hasTotals = (((_x = doc.totals) === null || _x === void 0 ? void 0 : _x.total_net) !== null && ((_y = doc.totals) === null || _y === void 0 ? void 0 : _y.total_net) !== undefined && doc.totals.total_net > 0) ||
                            (((_z = doc.totals) === null || _z === void 0 ? void 0 : _z.total_gross) !== null && ((_0 = doc.totals) === null || _0 === void 0 ? void 0 : _0.total_gross) !== undefined && doc.totals.total_gross > 0);
                        var isCont = Boolean((_1 = doc.document) === null || _1 === void 0 ? void 0 : _1.is_continuation);
                        if (!hasItems && !hasTotals) {
                            if (mergedDocs_1.length > 0 && ((_2 = doc.document) === null || _2 === void 0 ? void 0 : _2.ksef_id) && !mergedDocs_1[mergedDocs_1.length - 1].document.ksef_id) {
                                mergedDocs_1[mergedDocs_1.length - 1].document.ksef_id = doc.document.ksef_id;
                            }
                            return "continue";
                        }
                        var targetDoc = void 0;
                        if (key && byDocKey.has(key)) {
                            targetDoc = byDocKey.get(key);
                        }
                        else if ((isCont || (!docNo && (hasItems || hasTotals))) && mergedDocs_1.length > 0) {
                            targetDoc = mergedDocs_1[mergedDocs_1.length - 1];
                        }
                        if (targetDoc) {
                            var arr = docPageBuffers.get(targetDoc) || [];
                            if (pageBuffers_1[pIdx])
                                arr.push(pageBuffers_1[pIdx]);
                            docPageBuffers.set(targetDoc, arr);
                            var offset_1 = targetDoc.items.length;
                            if (hasItems) {
                                (_67 = targetDoc.items).push.apply(_67, doc.items.map(function (it, i) { return (__assign(__assign({}, it), { lp: offset_1 + i + 1 })); }));
                            }
                            if (doc.totals) {
                                if (doc.totals.total_net !== null && doc.totals.total_net !== undefined && doc.totals.total_net > 0) {
                                    targetDoc.totals.total_net = doc.totals.total_net;
                                }
                                if (doc.totals.total_vat !== null && doc.totals.total_vat !== undefined && doc.totals.total_vat > 0) {
                                    targetDoc.totals.total_vat = doc.totals.total_vat;
                                }
                                if (doc.totals.total_gross !== null && doc.totals.total_gross !== undefined && doc.totals.total_gross > 0) {
                                    targetDoc.totals.total_gross = doc.totals.total_gross;
                                }
                                if (doc.totals.currency) {
                                    targetDoc.totals.currency = doc.totals.currency;
                                }
                            }
                            if (!targetDoc.document.number && ((_3 = doc.document) === null || _3 === void 0 ? void 0 : _3.number)) {
                                targetDoc.document.number = doc.document.number;
                                var newKey = "".concat(targetDoc.document.type || 'WZ', "::").concat(doc.document.number.trim().toUpperCase());
                                byDocKey.set(newKey, targetDoc);
                            }
                            if (!targetDoc.document.issue_date && ((_4 = doc.document) === null || _4 === void 0 ? void 0 : _4.issue_date)) {
                                targetDoc.document.issue_date = doc.document.issue_date;
                            }
                            if (!((_5 = targetDoc.document.seller) === null || _5 === void 0 ? void 0 : _5.name) && ((_7 = (_6 = doc.document) === null || _6 === void 0 ? void 0 : _6.seller) === null || _7 === void 0 ? void 0 : _7.name)) {
                                targetDoc.document.seller.name = doc.document.seller.name;
                            }
                            if (!((_8 = targetDoc.document.seller) === null || _8 === void 0 ? void 0 : _8.nip) && ((_10 = (_9 = doc.document) === null || _9 === void 0 ? void 0 : _9.seller) === null || _10 === void 0 ? void 0 : _10.nip)) {
                                targetDoc.document.seller.nip = doc.document.seller.nip;
                            }
                            if (!((_11 = targetDoc.document.buyer) === null || _11 === void 0 ? void 0 : _11.name) && ((_13 = (_12 = doc.document) === null || _12 === void 0 ? void 0 : _12.buyer) === null || _13 === void 0 ? void 0 : _13.name)) {
                                targetDoc.document.buyer.name = doc.document.buyer.name;
                            }
                            if (!((_14 = targetDoc.document.buyer) === null || _14 === void 0 ? void 0 : _14.nip) && ((_16 = (_15 = doc.document) === null || _15 === void 0 ? void 0 : _15.buyer) === null || _16 === void 0 ? void 0 : _16.nip)) {
                                targetDoc.document.buyer.nip = doc.document.buyer.nip;
                            }
                            if (!targetDoc.document.target_site_hint && ((_17 = doc.document) === null || _17 === void 0 ? void 0 : _17.target_site_hint)) {
                                targetDoc.document.target_site_hint = doc.document.target_site_hint;
                            }
                            if (!targetDoc.document.ksef_id && ((_18 = doc.document) === null || _18 === void 0 ? void 0 : _18.ksef_id)) {
                                targetDoc.document.ksef_id = doc.document.ksef_id;
                            }
                            if ((_20 = (_19 = doc.document) === null || _19 === void 0 ? void 0 : _19.referenced_wz_numbers) === null || _20 === void 0 ? void 0 : _20.length) {
                                targetDoc.document.referenced_wz_numbers = Array.from(new Set(__spreadArray(__spreadArray([], (targetDoc.document.referenced_wz_numbers || []), true), doc.document.referenced_wz_numbers, true)));
                            }
                        }
                        else {
                            var cloned = __assign(__assign({}, doc), { document: __assign(__assign({}, doc.document), { seller: __assign({}, doc.document.seller), buyer: __assign({}, doc.document.buyer), referenced_wz_numbers: __spreadArray([], (doc.document.referenced_wz_numbers || []), true) }), items: doc.items.map(function (it, i) { return (__assign(__assign({}, it), { lp: i + 1 })); }), totals: __assign({}, doc.totals) });
                            if (key)
                                byDocKey.set(key, cloned);
                            mergedDocs_1.push(cloned);
                            if (pageBuffers_1[pIdx]) {
                                docSourceBuffers.set(cloned, pageBuffers_1[pIdx]);
                                docPageBuffers.set(cloned, [pageBuffers_1[pIdx]]);
                            }
                        }
                    };
                    for (pIdx = 0; pIdx < pageResults_1.length; pIdx++) {
                        _loop_1(pIdx);
                    }
                    if (mergedDocs_1.length === 0 && pageResults_1.length > 0) {
                        mergedDocs_1.push(pageResults_1[0].payload);
                        if (pageBuffers_1[0]) {
                            docSourceBuffers.set(pageResults_1[0].payload, pageBuffers_1[0]);
                            docPageBuffers.set(pageResults_1[0].payload, [pageBuffers_1[0]]);
                        }
                    }
                    gatekeeperVerdicts = mergedDocs_1.map(function (d) { return gatekeeper_agent_1.GatekeeperAgent.validate(d); });
                    _e = ((_21 = pageResults_1[0]) === null || _21 === void 0 ? void 0 : _21.route);
                    if (_e) return [3 /*break*/, 30];
                    return [4 /*yield*/, router_agent_1.IngestionRouterAgent.inspect(buffer, fileName_1, mimeType_1)];
                case 29:
                    _e = (_66.sent());
                    _66.label = 30;
                case 30:
                    routeDecision = _e;
                    gatekeeperVerdict = gatekeeperVerdicts[0];
                    finalPayload = mergedDocs_1[0];
                    extraPayloads = mergedDocs_1.slice(1);
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'MULTI_PAGE_PDF_SPLIT',
                            level: 'INFO',
                            duration_ms: Math.round(performance.now() - workerStart),
                            message: "Podzielono PDF (".concat(pageBuffers_1.length, " str., r\u00F3wnoleg\u0142o\u015B\u0107=").concat(CONCURRENCY, ") i scalono do ").concat(mergedDocs_1.length, " dokument(\u00F3w): ").concat(mergedDocs_1
                                .map(function (d) { var _a; return ((_a = d.document) === null || _a === void 0 ? void 0 : _a.number) || 'brak nr'; })
                                .join(', ')),
                        })];
                case 31:
                    _66.sent();
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'GATEKEEPER',
                            level: gatekeeperVerdicts.every(function (v) { return v.isValid; }) ? 'INFO' : 'WARN',
                            message: gatekeeperVerdicts
                                .map(function (v, i) { var _a, _b; return "".concat(((_b = (_a = mergedDocs_1[i]) === null || _a === void 0 ? void 0 : _a.document) === null || _b === void 0 ? void 0 : _b.number) || "Dok ".concat(i + 1), ": ").concat(v.isValid ? 'OK' : v.reason); })
                                .join(' | '),
                        })];
                case 32:
                    _66.sent();
                    return [3 /*break*/, 38];
                case 33: return [4 /*yield*/, extractSinglePage_1(buffer, fileName_1, false)];
                case 34:
                    single = _66.sent();
                    routeDecision = single.route;
                    finalPayload = single.payload;
                    gatekeeperVerdict = single.gatekeeper;
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'ROUTER',
                            level: 'INFO',
                            message: "Wybrano: ".concat(routeDecision.targetAgent, " (").concat(routeDecision.sourceType, ")"),
                            details: routeDecision.reason,
                        })];
                case 35:
                    _66.sent();
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'WORKER',
                            level: 'INFO',
                            duration_ms: Math.round(performance.now() - workerStart),
                            message: "".concat(routeDecision.targetAgent, " wyekstrahowa\u0142 ").concat(((_22 = finalPayload.items) === null || _22 === void 0 ? void 0 : _22.length) || 0, " pozycji (Nr: ").concat(((_23 = finalPayload.document) === null || _23 === void 0 ? void 0 : _23.number) || 'brak', ")"),
                        })];
                case 36:
                    _66.sent();
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileName_1,
                            step: 'GATEKEEPER',
                            level: gatekeeperVerdict.isValid ? 'INFO' : 'WARN',
                            message: gatekeeperVerdict.isValid
                                ? 'Walidacja Gatekeeper: OK'
                                : "Walidacja Gatekeeper: ".concat(gatekeeperVerdict.reason),
                        })];
                case 37:
                    _66.sent();
                    _66.label = 38;
                case 38:
                    if (explicitSiteName_1 && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document)) {
                        finalPayload.document.target_site_hint = explicitSiteName_1;
                    }
                    if (explicitWzRef_1 && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) && !finalPayload.document.number) {
                        finalPayload.document.number = explicitWzRef_1;
                    }
                    if (explicitDocType && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document)) {
                        finalPayload.document.type = explicitDocType;
                    }
                    if (explicitEventDate && (finalPayload === null || finalPayload === void 0 ? void 0 : finalPayload.document) && !finalPayload.document.issue_date) {
                        finalPayload.document.issue_date = explicitEventDate;
                    }
                    for (_f = 0, extraPayloads_2 = extraPayloads; _f < extraPayloads_2.length; _f++) {
                        extra = extraPayloads_2[_f];
                        if (explicitDocType && (extra === null || extra === void 0 ? void 0 : extra.document))
                            extra.document.type = explicitDocType;
                        if (explicitEventDate && (extra === null || extra === void 0 ? void 0 : extra.document) && !extra.document.issue_date) {
                            extra.document.issue_date = explicitEventDate;
                        }
                    }
                    if (previewOnly) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                previewOnly: true,
                                run_id: runId,
                                page_count: allUploadedFiles.length,
                                data: finalPayload,
                                extra_payloads: extraPayloads,
                                a2a_meta: {
                                    route_decision: routeDecision,
                                    gatekeeper_verdict: gatekeeperVerdict,
                                },
                            })];
                    }
                    _66.label = 39;
                case 39:
                    policy = matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY;
                    _66.label = 40;
                case 40:
                    _66.trys.push([40, 42, , 43]);
                    return [4 /*yield*/, admin_1.adminDb.doc('settings/biuro_matching_policy').get()];
                case 41:
                    policySnap = _66.sent();
                    if (policySnap.exists)
                        policy = policySnap.data();
                    return [3 /*break*/, 43];
                case 42:
                    _g = _66.sent();
                    return [3 /*break*/, 43];
                case 43:
                    driverNotes = [];
                    _66.label = 44;
                case 44:
                    _66.trys.push([44, 46, , 47]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('driver_wz_notes')
                            .orderBy('created_at_iso', 'desc')
                            .limit(200)
                            .get()
                            .catch(function () { return admin_1.adminDb.collection('driver_wz_notes').limit(200).get(); })];
                case 45:
                    notesSnap = _66.sent();
                    driverNotes = notesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [3 /*break*/, 47];
                case 46:
                    _h = _66.sent();
                    return [3 /*break*/, 47];
                case 47:
                    sitesList = [];
                    _66.label = 48;
                case 48:
                    _66.trys.push([48, 50, , 51]);
                    return [4 /*yield*/, admin_1.adminDb.collection('sites').get()];
                case 49:
                    sitesSnap = _66.sent();
                    sitesList = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [3 /*break*/, 51];
                case 50:
                    _j = _66.sent();
                    return [3 /*break*/, 51];
                case 51: return [4 /*yield*/, (0, site_aliases_1.loadSiteAliases)()];
                case 52:
                    siteAliases = _66.sent();
                    allPayloads = __spreadArray([finalPayload], extraPayloads, true);
                    processedResults = [];
                    docIdx = 0;
                    _66.label = 53;
                case 53:
                    if (!(docIdx < allPayloads.length)) return [3 /*break*/, 86];
                    docPayload = allPayloads[docIdx];
                    _66.label = 54;
                case 54:
                    _66.trys.push([54, 83, , 85]);
                    currentHint = (((_24 = docPayload.document) === null || _24 === void 0 ? void 0 : _24.target_site_hint) || '').trim();
                    missingSiteHint = !currentHint || currentHint.toUpperCase() === 'NIE PRZYPISANO';
                    usedSiteRepeater = false;
                    repeaterConfidence = 0;
                    docBuf = docSourceBuffers.get(docPayload) || originalFileBuffer || undefined;
                    if (!(missingSiteHint && !explicitSiteId && !usedPreParsedPayload)) return [3 /*break*/, 64];
                    extractedText = void 0;
                    if (!((routeDecision === null || routeDecision === void 0 ? void 0 : routeDecision.sourceType) === 'KSEF_JSON' || !docBuf)) return [3 /*break*/, 55];
                    extractedText = JSON.stringify({
                        document: docPayload.document,
                        meta: docPayload.meta,
                    });
                    return [3 /*break*/, 59];
                case 55:
                    if (!((routeDecision === null || routeDecision === void 0 ? void 0 : routeDecision.sourceType) === 'PDF_DIGITAL')) return [3 /*break*/, 59];
                    _66.label = 56;
                case 56:
                    _66.trys.push([56, 58, , 59]);
                    return [4 /*yield*/, (0, pdf_fast_extractor_1.extractFullTextFromPdf)(docBuf)];
                case 57:
                    txt = _66.sent();
                    if ((_25 = txt.fullText) === null || _25 === void 0 ? void 0 : _25.trim())
                        extractedText = txt.fullText;
                    return [3 /*break*/, 59];
                case 58:
                    _k = _66.sent();
                    return [3 /*break*/, 59];
                case 59: return [4 /*yield*/, site_repeater_agent_1.SiteRepeaterAgent.findSiteHint({
                        buffer: extractedText ? undefined : docBuf,
                        mimeType: originalMimeType || 'application/pdf',
                        extractedText: extractedText,
                        documentNumber: ((_26 = docPayload.document) === null || _26 === void 0 ? void 0 : _26.number) || null,
                        documentType: ((_27 = docPayload.document) === null || _27 === void 0 ? void 0 : _27.type) || 'WZ',
                        activeSites: sitesList,
                        siteAliases: siteAliases,
                    })];
                case 60:
                    repRes = _66.sent();
                    if (!(repRes.found && repRes.target_site_hint)) return [3 /*break*/, 62];
                    docPayload.document.target_site_hint = repRes.target_site_hint;
                    usedSiteRepeater = true;
                    repeaterConfidence = repRes.confidence;
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'SITE_REPEATER',
                            level: 'SUCCESS',
                            message: "SiteRepeaterAgent odzyska\u0142 budow\u0119 dla ".concat(((_28 = docPayload.document) === null || _28 === void 0 ? void 0 : _28.number) || "#".concat(docIdx + 1), ": \"").concat(repRes.target_site_hint, "\" (").concat(Math.round(repRes.confidence * 100), "%)"),
                            details: repRes.evidence || undefined,
                        })];
                case 61:
                    _66.sent();
                    return [3 /*break*/, 64];
                case 62: return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                        run_id: runId,
                        file_name: fileNameForLog,
                        step: 'SITE_REPEATER',
                        level: 'INFO',
                        message: "SiteRepeaterAgent: brak dopisku budowy na dokumencie ".concat(((_29 = docPayload.document) === null || _29 === void 0 ? void 0 : _29.number) || "#".concat(docIdx + 1), "."),
                    })];
                case 63:
                    _66.sent();
                    _66.label = 64;
                case 64:
                    sourceFile = void 0;
                    if (!originalFileBuffer) return [3 /*break*/, 69];
                    isInvoice = ((_30 = docPayload.document) === null || _30 === void 0 ? void 0 : _30.type) === 'FAKTURA';
                    uploadBuf = originalFileBuffer;
                    if (!!isInvoice) return [3 /*break*/, 67];
                    pagesForDoc = docPageBuffers.get(docPayload);
                    if (!(pagesForDoc && pagesForDoc.length > 1)) return [3 /*break*/, 66];
                    return [4 /*yield*/, (0, pdf_page_splitter_1.mergePdfPageBuffers)(pagesForDoc)];
                case 65:
                    uploadBuf = _66.sent();
                    return [3 /*break*/, 67];
                case 66:
                    if (pagesForDoc && pagesForDoc.length === 1) {
                        uploadBuf = pagesForDoc[0];
                    }
                    else if (docBuf) {
                        uploadBuf = docBuf;
                    }
                    _66.label = 67;
                case 67: return [4 /*yield*/, uploadBiuroOriginal({
                        buffer: uploadBuf,
                        docType: ((_31 = docPayload.document) === null || _31 === void 0 ? void 0 : _31.type) || 'WZ',
                        docNumber: ((_32 = docPayload.document) === null || _32 === void 0 ? void 0 : _32.number) || "DOC-".concat(docIdx + 1),
                        fileName: fileNameForLog,
                        mimeType: originalMimeType || 'application/pdf',
                        runId: runId,
                    })];
                case 68:
                    sourceFile = _66.sent();
                    _66.label = 69;
                case 69:
                    thisDocNo = (((_33 = docPayload.document) === null || _33 === void 0 ? void 0 : _33.number) || '').trim();
                    noteAppliesToThisDoc = !driverNoteTargetDocNo ||
                        (Boolean(thisDocNo) && thisDocNo.toUpperCase() === driverNoteTargetDocNo.toUpperCase());
                    effectiveDocComment = noteAppliesToThisDoc ? driverNoteComment : null;
                    return [4 /*yield*/, processCanonicalDocument(docPayload, {
                            runId: runId,
                            fileNameForLog: fileNameForLog,
                            driverNoteText: driverNoteText,
                            vendorRules: vendorRules,
                            policy: policy,
                            driverNotes: driverNotes,
                            sites: sitesList,
                            siteAliases: siteAliases,
                            usedSiteRepeater: usedSiteRepeater,
                            repeaterConfidence: repeaterConfidence,
                            sourceFile: sourceFile,
                            explicitSiteId: explicitSiteId,
                            explicitSiteName: explicitSiteName_1,
                            driverConfirmedPhoto: driverConfirmedPhoto,
                            driverNoteComment: effectiveDocComment,
                            driverName: driverNameFromReq,
                        })];
                case 70:
                    res = _66.sent();
                    processedResults.push(res);
                    if (!driverConfirmedPhoto) return [3 /*break*/, 82];
                    isInvoiceDoc = ((_34 = docPayload.document) === null || _34 === void 0 ? void 0 : _34.type) === 'FAKTURA';
                    docNo = res.documentNumber || ((_35 = docPayload.document) === null || _35 === void 0 ? void 0 : _35.number) || null;
                    createdNoteId = null;
                    if (!(!isInvoiceDoc && res.reconciledDelivery)) return [3 /*break*/, 77];
                    _66.label = 71;
                case 71:
                    _66.trys.push([71, 76, , 77]);
                    noteRawText = effectiveDocComment ||
                        "Zdj\u0119cie WZ ".concat(docNo || '', " na ").concat(explicitSiteName_1 || res.reconciledDelivery.parties.target_site);
                    if (!effectiveDocComment) return [3 /*break*/, 73];
                    return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)([noteRawText])];
                case 72:
                    _l = _66.sent();
                    return [3 /*break*/, 74];
                case 73:
                    _l = null;
                    _66.label = 74;
                case 74:
                    noteEmbMap = _l;
                    noteEmbedding = noteEmbMap === null || noteEmbMap === void 0 ? void 0 : noteEmbMap.get(noteRawText.trim());
                    return [4 /*yield*/, admin_1.adminDb.collection('driver_wz_notes').add(__assign(__assign({ wz_ref: docNo || res.reconciledDelivery.metadata.source_wz_id, purchase_mode: 'WZ_DELIVERY', declared_line_count: ((_36 = docPayload.items) === null || _36 === void 0 ? void 0 : _36.length) || null, raw_text: noteRawText }, (noteEmbedding ? { note_embedding: noteEmbedding } : {})), { vendor_hint: ((_38 = (_37 = docPayload.document) === null || _37 === void 0 ? void 0 : _37.seller) === null || _38 === void 0 ? void 0 : _38.name) || null, vendor_nip_hint: (((_40 = (_39 = docPayload.document) === null || _39 === void 0 ? void 0 : _39.seller) === null || _40 === void 0 ? void 0 : _40.nip) || '').replace(/\D/g, '') || null, site_hint: explicitSiteName_1 || res.reconciledDelivery.parties.target_site || null, site_id: explicitSiteId || res.reconciledDelivery.parties.target_site_id || null, items: (docPayload.items || []).slice(0, 5).map(function (it) {
                                var _a;
                                return ({
                                    name: it.raw_name,
                                    quantity: (_a = it.quantity) !== null && _a !== void 0 ? _a : null,
                                    unit: it.raw_unit || null,
                                });
                            }), driver_name: driverNameFromReq || 'Kierowca', source: 'DRIVER_APP_PHOTO', event_date: ((_41 = docPayload.document) === null || _41 === void 0 ? void 0 : _41.issue_date) || new Date().toISOString().slice(0, 10), matched_document_no: res.reconciledDelivery.metadata.source_wz_id, matched_document_type: 'WZ', matched_at: new Date().toISOString(), created_at_iso: new Date().toISOString() }))];
                case 75:
                    noteRef = _66.sent();
                    createdNoteId = noteRef.id;
                    return [3 /*break*/, 77];
                case 76:
                    _m = _66.sent();
                    return [3 /*break*/, 77];
                case 77:
                    if (!(noteAppliesToThisDoc && (effectiveDocComment || explicitIsRepairExpense === true))) return [3 /*break*/, 82];
                    if (!(explicitIsRepairExpense !== null)) return [3 /*break*/, 78];
                    _o = {
                        is_repair_expense: explicitIsRepairExpense,
                        purpose_note: explicitPurposeNote || effectiveDocComment,
                    };
                    return [3 /*break*/, 80];
                case 78: return [4 /*yield*/, (0, site_expense_sync_1.detectRepairIntentFromNote)(effectiveDocComment || '')];
                case 79:
                    _o = _66.sent();
                    _66.label = 80;
                case 80:
                    repairEval = _o;
                    if (!(repairEval.is_repair_expense && (explicitSiteId || ((_42 = res.reconciledDelivery) === null || _42 === void 0 ? void 0 : _42.parties.target_site_id) || ((_43 = res.invoiceReconciliation) === null || _43 === void 0 ? void 0 : _43.target_site_id)))) return [3 /*break*/, 82];
                    expSiteId = explicitSiteId ||
                        ((_44 = res.reconciledDelivery) === null || _44 === void 0 ? void 0 : _44.parties.target_site_id) ||
                        ((_45 = res.invoiceReconciliation) === null || _45 === void 0 ? void 0 : _45.target_site_id) ||
                        '';
                    expSiteName = explicitSiteName_1 ||
                        ((_46 = res.reconciledDelivery) === null || _46 === void 0 ? void 0 : _46.parties.target_site) ||
                        ((_47 = res.invoiceReconciliation) === null || _47 === void 0 ? void 0 : _47.target_site) ||
                        'Budowa';
                    grossOrNet = ((_48 = docPayload.totals) === null || _48 === void 0 ? void 0 : _48.total_gross) ||
                        ((_49 = docPayload.totals) === null || _49 === void 0 ? void 0 : _49.total_net) ||
                        ((_51 = (_50 = res.reconciledDelivery) === null || _50 === void 0 ? void 0 : _50.financial_summary) === null || _51 === void 0 ? void 0 : _51.total_gross_wz) ||
                        ((_52 = res.invoiceReconciliation) === null || _52 === void 0 ? void 0 : _52.total_net_ksef) ||
                        0;
                    itemsTitle = (docPayload.items || []).slice(0, 2).map(function (i) { return i.raw_name; }).join(', ') ||
                        repairEval.purpose_note ||
                        "Zakup naprawczy (".concat(docNo || (isInvoiceDoc ? 'FV' : 'WZ'), ")");
                    return [4 /*yield*/, (0, site_expense_sync_1.createPendingSiteExpense)({
                            siteId: expSiteId,
                            siteName: expSiteName,
                            title: itemsTitle,
                            category: 'NAPRAWA',
                            amount: grossOrNet > 0 ? grossOrNet : 0,
                            awaitingAmount: grossOrNet <= 0,
                            date: ((_53 = docPayload.document) === null || _53 === void 0 ? void 0 : _53.issue_date) || new Date().toISOString().slice(0, 10),
                            notes: repairEval.purpose_note || driverNoteComment || '',
                            sourceType: isInvoiceDoc ? 'FV_REPAIR' : 'WZ_REPAIR',
                            linkedDocType: isInvoiceDoc ? 'FAKTURA' : 'WZ',
                            linkedDocId: isInvoiceDoc
                                ? (docNo || '').replace(/[^A-Za-z0-9]/g, '_')
                                : ((_54 = res.reconciledDelivery) === null || _54 === void 0 ? void 0 : _54.reconciliation_id) || null,
                            linkedDocNo: docNo,
                            linkedNoteId: createdNoteId,
                            vendorName: ((_56 = (_55 = docPayload.document) === null || _55 === void 0 ? void 0 : _55.seller) === null || _56 === void 0 ? void 0 : _56.name) || null,
                            sourceFile: sourceFile || null,
                            itemsPreview: (docPayload.items || []).map(function (it) { return ({
                                name: it.raw_name,
                                quantity: it.quantity,
                                unit: it.raw_unit,
                                total_net: it.total_net,
                            }); }),
                            reportedByName: driverNameFromReq || 'Kierowca',
                        }).catch(function (err) {
                            console.warn('[Process-Document] Błąd zapisu site_expenses:', err);
                        })];
                case 81:
                    _66.sent();
                    _66.label = 82;
                case 82: return [3 /*break*/, 85];
                case 83:
                    docErr_1 = _66.sent();
                    console.error("[Process-Document] B\u0142\u0105d przetwarzania dokumentu #".concat(docIdx + 1, ":"), docErr_1);
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'DOC_PROCESS_ERROR',
                            level: 'ERROR',
                            message: "B\u0142\u0105d przetwarzania dokumentu ".concat(((_57 = docPayload.document) === null || _57 === void 0 ? void 0 : _57.number) || "#".concat(docIdx + 1), ": ").concat((docErr_1 === null || docErr_1 === void 0 ? void 0 : docErr_1.message) || String(docErr_1)),
                        })];
                case 84:
                    _66.sent();
                    processedResults.push({
                        payload: docPayload,
                        reconciledDelivery: null,
                        invoiceReconciliation: null,
                        documentNumber: ((_58 = docPayload.document) === null || _58 === void 0 ? void 0 : _58.number) || null,
                        documentType: ((_59 = docPayload.document) === null || _59 === void 0 ? void 0 : _59.type) || 'NIEZNANY',
                        documentCategory: ((_60 = docPayload.document) === null || _60 === void 0 ? void 0 : _60.invoice_category) || 'MATERIAL_PURCHASE',
                        status: 'ERROR',
                    });
                    return [3 /*break*/, 85];
                case 85:
                    docIdx++;
                    return [3 /*break*/, 53];
                case 86:
                    firstResult = processedResults[0];
                    reconciledDelivery = (firstResult === null || firstResult === void 0 ? void 0 : firstResult.reconciledDelivery) || null;
                    invoiceReconciliation = (firstResult === null || firstResult === void 0 ? void 0 : firstResult.invoiceReconciliation) || null;
                    module2Status = (firstResult === null || firstResult === void 0 ? void 0 : firstResult.status) || 'SKIPPED';
                    allDocNumbers = processedResults
                        .map(function (r) { return r.documentNumber; })
                        .filter(function (n) { return Boolean(n); });
                    if (!(processedResults.length > 1)) return [3 /*break*/, 88];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'MULTI_DOC_PDF',
                            level: 'SUCCESS',
                            message: "Rozpoznano i przetworzono ".concat(processedResults.length, " dokument\u00F3w z paczki PDF: ").concat(allDocNumbers.join(', ')),
                        })];
                case 87:
                    _66.sent();
                    _66.label = 88;
                case 88:
                    _66.trys.push([88, 90, , 91]);
                    historyId = fileHash || "JSON-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000));
                    docCategory = (firstResult === null || firstResult === void 0 ? void 0 : firstResult.documentCategory) || 'MATERIAL_PURCHASE';
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_ingest_history').doc(historyId).set({
                            file_name: fileNameForLog,
                            file_size: fileSize,
                            sha256: fileHash,
                            document_type: ((_61 = finalPayload.document) === null || _61 === void 0 ? void 0 : _61.type) || 'NIEZNANY',
                            document_number: allDocNumbers[0] || ((_62 = finalPayload.document) === null || _62 === void 0 ? void 0 : _62.number) || null,
                            document_numbers: allDocNumbers,
                            document_category: docCategory,
                            vendor_name: ((_64 = (_63 = finalPayload.document) === null || _63 === void 0 ? void 0 : _63.seller) === null || _64 === void 0 ? void 0 : _64.name) || null,
                            status: module2Status,
                            processed_count: processedResults.length,
                            processed_at: new Date().toISOString(),
                        }, { merge: true })];
                case 89:
                    _66.sent();
                    return [3 /*break*/, 91];
                case 90:
                    histErr_1 = _66.sent();
                    console.warn('[Process-Document] History save warning:', histErr_1);
                    return [3 /*break*/, 91];
                case 91: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        run_id: runId,
                        multi_document: processedResults.length > 1,
                        processed_count: processedResults.length,
                        extracted_numbers: processedResults.map(function (r, idx) { return r.documentNumber || "Dokument ".concat(idx + 1); }),
                        data: finalPayload,
                        reconciled_delivery: reconciledDelivery,
                        invoice_reconciliation: invoiceReconciliation,
                        extra_results: processedResults.slice(1).map(function (r) { return ({
                            document_type: r.documentType,
                            document_number: r.documentNumber,
                            status: r.status,
                        }); }),
                        a2a_meta: {
                            route_decision: routeDecision,
                            gatekeeper_verdict: gatekeeperVerdict,
                            module2_status: module2Status,
                            driver_audit: reconciledDelivery ? reconciledDelivery.driver_audit : null,
                        }
                    })];
                case 92:
                    error_1 = _66.sent();
                    console.error('[Ingestion-Gateway-A2A] Błąd orkiestracji:', error_1);
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: runId,
                            file_name: fileNameForLog,
                            step: 'ERROR',
                            level: 'ERROR',
                            duration_ms: Math.round(performance.now() - runStart),
                            message: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || String(error_1),
                            details: (_65 = error_1 === null || error_1 === void 0 ? void 0 : error_1.stack) === null || _65 === void 0 ? void 0 : _65.slice(0, 800),
                        })];
                case 93:
                    _66.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            error: 'Błąd podczas przetwarzania dokumentu w bramie ingestji A2A.',
                            details: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || String(error_1),
                            run_id: runId,
                        }, { status: 500 })];
                case 94: return [2 /*return*/];
            }
        });
    });
}
