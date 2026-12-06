"use strict";
// src/app/api/biuro/reconciled-invoices/route.ts
//
// Endpoint do odczytu, zatwierdzania (bez WZ / podwykonawcy) i usuwania faktur z `reconciled_invoices`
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
exports.runtime = void 0;
exports.POST = POST;
exports.GET = GET;
exports.PATCH = PATCH;
exports.DELETE = DELETE;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var biuro_logger_1 = require("@/lib/biuro/biuro-logger");
var reconcile_pending_invoices_1 = require("@/lib/biuro/normalization/reconcile-pending-invoices");
var storage_cleanup_1 = require("@/lib/biuro/storage-cleanup");
var delivery_allocations_1 = require("@/lib/biuro/normalization/delivery-allocations");
var vendor_memory_agent_1 = require("@/lib/biuro/normalization/vendor-memory.agent");
var site_aliases_1 = require("@/lib/biuro/site-aliases");
exports.runtime = 'nodejs';
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var vendorNip, text, parsed, _a, updated, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 6, , 7]);
                    void (0, storage_cleanup_1.cleanupExpiredBiuroOriginals)().catch(function () { });
                    vendorNip = void 0;
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, req.text()];
                case 2:
                    text = _b.sent();
                    if (text) {
                        parsed = JSON.parse(text);
                        if (parsed === null || parsed === void 0 ? void 0 : parsed.vendor_nip)
                            vendorNip = String(parsed.vendor_nip);
                    }
                    return [3 /*break*/, 4];
                case 3:
                    _a = _b.sent();
                    return [3 /*break*/, 4];
                case 4: return [4 /*yield*/, (0, reconcile_pending_invoices_1.reconcilePendingInvoicesForVendor)(vendorNip)];
                case 5:
                    updated = _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, updated: updated })];
                case 6:
                    err_1 = _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd przeliczania faktur.' }, { status: 500 })];
                case 7: return [2 /*return*/];
            }
        });
    });
}
function GET() {
    return __awaiter(this, void 0, void 0, function () {
        var snap, data, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('reconciled_invoices')
                            .orderBy('updated_at', 'desc')
                            .limit(300)
                            .get()];
                case 1:
                    snap = _a.sent();
                    data = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, count: data.length, data: data })];
                case 2:
                    err_2 = _a.sent();
                    console.error('[API /api/biuro/reconciled-invoices GET] Error:', err_2);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, count: 0, data: [], error: (err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd odczytu faktur.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function PATCH(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, invoice_number, approve_direct_invoice, mark_as_direct_exception, remember_vendor_as_direct, approve_subcontractor_invoice, approve_manager_invoice, signed_by, vendor_nip, vendor_name, link_alias, target_site_id, target_site, nip, wzKey, invKey, itemRef, existingSnap_1, existingData_1, aliases, aliasKeys, cleanInvId_1, updatedSnap, cleanInvId, invRef, existingSnap, existingData, nowIso, updates, sitesSnap, activeSites, aliasErr_1, savedDirectVendorRule, ruleNip_1, ruleVendorName, pattern_1, existingRulesSnap, matchingRuleDoc, newRule, ruleErr_1, finalSiteLabel, err_3;
        var _b, _c, _d, _e, _f, _g, _h, _j;
        return __generator(this, function (_k) {
            switch (_k.label) {
                case 0:
                    _k.trys.push([0, 27, , 28]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _k.sent();
                    _a = body, invoice_number = _a.invoice_number, approve_direct_invoice = _a.approve_direct_invoice, mark_as_direct_exception = _a.mark_as_direct_exception, remember_vendor_as_direct = _a.remember_vendor_as_direct, approve_subcontractor_invoice = _a.approve_subcontractor_invoice, approve_manager_invoice = _a.approve_manager_invoice, signed_by = _a.signed_by, vendor_nip = _a.vendor_nip, vendor_name = _a.vendor_name, link_alias = _a.link_alias, target_site_id = _a.target_site_id, target_site = _a.target_site;
                    if (!invoice_number) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pole: invoice_number' }, { status: 400 })];
                    }
                    if (!link_alias) return [3 /*break*/, 7];
                    nip = (link_alias.vendor_nip || '').replace(/\D/g, '');
                    if (!nip || !link_alias.wz_item_name || !link_alias.invoice_item_name) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pola dla link_alias: vendor_nip, wz_item_name, invoice_item_name' }, { status: 400 })];
                    }
                    wzKey = vendor_memory_agent_1.VendorMemoryAgent.cleanKey(link_alias.wz_item_name);
                    invKey = vendor_memory_agent_1.VendorMemoryAgent.cleanKey(link_alias.invoice_item_name);
                    itemRef = admin_1.adminDb.doc("vendor_catalogs/".concat(nip, "/items/").concat(wzKey));
                    return [4 /*yield*/, itemRef.get()];
                case 2:
                    existingSnap_1 = _k.sent();
                    existingData_1 = existingSnap_1.exists ? existingSnap_1.data() : null;
                    aliases = Array.from(new Set(__spreadArray(__spreadArray([], ((existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.aliases) || []), true), [link_alias.invoice_item_name.trim()], false)));
                    aliasKeys = Array.from(new Set(__spreadArray(__spreadArray([], ((existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.alias_keys) || []), true), [invKey], false)));
                    return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.saveLearnedRule({
                            vendor_nip: nip,
                            vendor_raw_name: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.vendor_raw_name) || link_alias.wz_item_name.trim(),
                            clean_lookup_key: wzKey,
                            aliases: aliases,
                            alias_keys: aliasKeys,
                            vendor_invoiced_unit: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.vendor_invoiced_unit) || link_alias.unit || 'szt',
                            canonical_product_id: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.canonical_product_id) || "MAT-ALIAS-".concat(wzKey.slice(0, 20)),
                            canonical_name: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.canonical_name) || link_alias.wz_item_name.trim(),
                            pesam_accounting_unit: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.pesam_accounting_unit) || link_alias.unit || 'szt',
                            conversion_rule: (existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.conversion_rule) || {
                                multiplier: 1,
                                formula: '1:1 (Alias zatwierdzony przez Biuro)',
                                operation: 'STATIC',
                            },
                            confidence_score: 1.0,
                            learned_source: 'HUMAN_VERIFIED',
                            usage_count: ((existingData_1 === null || existingData_1 === void 0 ? void 0 : existingData_1.usage_count) || 0) + 1,
                            last_used_at: new Date().toISOString(),
                        }, link_alias.vendor_name)];
                case 3:
                    _k.sent();
                    return [4 /*yield*/, (0, reconcile_pending_invoices_1.reconcilePendingInvoicesForVendor)(nip)];
                case 4:
                    _k.sent();
                    cleanInvId_1 = invoice_number.replace(/[^A-Za-z0-9]/g, '_');
                    return [4 /*yield*/, admin_1.adminDb.collection('reconciled_invoices').doc(cleanInvId_1).get()];
                case 5:
                    updatedSnap = _k.sent();
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: "ALIAS-".concat(cleanInvId_1),
                            file_name: invoice_number,
                            step: 'VENDOR_ALIAS_LEARNED',
                            level: 'SUCCESS',
                            message: "Powi\u0105zano alias towaru dla NIP ".concat(nip, ": \"").concat(link_alias.wz_item_name, "\" \u2194 \"").concat(link_alias.invoice_item_name, "\" i przeliczono faktury."),
                        })];
                case 6:
                    _k.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            updated_invoice: updatedSnap.exists ? __assign({ id: updatedSnap.id }, updatedSnap.data()) : null,
                        })];
                case 7:
                    cleanInvId = invoice_number.replace(/[^A-Za-z0-9]/g, '_');
                    invRef = admin_1.adminDb.collection('reconciled_invoices').doc(cleanInvId);
                    return [4 /*yield*/, invRef.get()];
                case 8:
                    existingSnap = _k.sent();
                    existingData = existingSnap.exists ? existingSnap.data() : undefined;
                    nowIso = new Date().toISOString();
                    updates = {
                        updated_at: nowIso,
                    };
                    if (approve_subcontractor_invoice) {
                        updates.overall_status = 'SUBCONTRACTOR_SERVICE_APPROVED';
                        updates.invoice_category = 'SUBCONTRACTOR_SERVICE';
                        updates.billing_bucket = 'SUBCONTRACTOR';
                        updates.target_site_id = target_site_id !== undefined ? (target_site_id !== null && target_site_id !== void 0 ? target_site_id : null) : ((_b = existingData === null || existingData === void 0 ? void 0 : existingData.target_site_id) !== null && _b !== void 0 ? _b : null);
                        updates.target_site = target_site !== undefined ? (target_site !== null && target_site !== void 0 ? target_site : 'Nie przypisano') : ((_c = existingData === null || existingData === void 0 ? void 0 : existingData.target_site) !== null && _c !== void 0 ? _c : 'Nie przypisano');
                        updates.approved_at = nowIso;
                    }
                    else if (approve_direct_invoice || mark_as_direct_exception) {
                        updates.overall_status = 'DIRECT_INVOICE_APPROVED';
                        updates.billing_bucket = 'DIRECT_NO_WZ';
                        updates.approved_as_direct_invoice = true;
                        if (mark_as_direct_exception) {
                            updates.direct_exception = true;
                        }
                        if (target_site_id !== undefined) {
                            updates.target_site_id = target_site_id !== null && target_site_id !== void 0 ? target_site_id : null;
                        }
                        else if (approve_direct_invoice && (existingData === null || existingData === void 0 ? void 0 : existingData.target_site_id) === undefined) {
                            updates.target_site_id = null;
                        }
                        if (target_site !== undefined) {
                            updates.target_site = target_site !== null && target_site !== void 0 ? target_site : 'Nie przypisano';
                        }
                        else if (approve_direct_invoice && !(existingData === null || existingData === void 0 ? void 0 : existingData.target_site)) {
                            updates.target_site = 'Nie przypisano';
                        }
                        updates.approved_at = nowIso;
                    }
                    if (approve_manager_invoice) {
                        updates.manager_signature = {
                            is_signed: true,
                            signed_at: nowIso,
                            signed_by: (signed_by && signed_by.trim()) || 'Kierownik Budowy',
                        };
                        if (target_site_id !== undefined) {
                            updates.target_site_id = target_site_id !== null && target_site_id !== void 0 ? target_site_id : null;
                        }
                        if (target_site !== undefined && target_site !== null) {
                            updates.target_site = target_site;
                        }
                    }
                    else if (!approve_subcontractor_invoice &&
                        !approve_direct_invoice &&
                        !mark_as_direct_exception &&
                        (target_site_id !== undefined || target_site !== undefined)) {
                        if (target_site_id !== undefined)
                            updates.target_site_id = target_site_id !== null && target_site_id !== void 0 ? target_site_id : null;
                        if (target_site !== undefined)
                            updates.target_site = target_site !== null && target_site !== void 0 ? target_site : 'Nie przypisano';
                    }
                    if (updates.target_site_id) {
                        updates.site_match_status = 'MATCHED';
                        updates.site_match_confidence = 100;
                        updates.site_match_method = 'MANUAL';
                    }
                    return [4 /*yield*/, invRef.set(updates, { merge: true })];
                case 9:
                    _k.sent();
                    if (!(updates.target_site_id && (existingData === null || existingData === void 0 ? void 0 : existingData.target_site_hint))) return [3 /*break*/, 14];
                    _k.label = 10;
                case 10:
                    _k.trys.push([10, 13, , 14]);
                    return [4 /*yield*/, admin_1.adminDb.collection('sites').get()];
                case 11:
                    sitesSnap = _k.sent();
                    activeSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [4 /*yield*/, (0, site_aliases_1.saveSiteAliasIfSpecific)(existingData.target_site_hint, updates.target_site_id, updates.target_site || existingData.target_site || '', activeSites)];
                case 12:
                    _k.sent();
                    return [3 /*break*/, 14];
                case 13:
                    aliasErr_1 = _k.sent();
                    console.warn('[API /api/biuro/reconciled-invoices PATCH] Site alias save warning:', aliasErr_1);
                    return [3 /*break*/, 14];
                case 14:
                    savedDirectVendorRule = false;
                    if (!(remember_vendor_as_direct && (approve_direct_invoice || mark_as_direct_exception))) return [3 /*break*/, 22];
                    ruleNip_1 = (vendor_nip || (existingData === null || existingData === void 0 ? void 0 : existingData.vendor_nip) || '').replace(/\D/g, '') || null;
                    ruleVendorName = (vendor_name || (existingData === null || existingData === void 0 ? void 0 : existingData.vendor_name) || '').trim();
                    pattern_1 = (ruleVendorName || ruleNip_1 || 'DOSTAWCA').toUpperCase();
                    if (!(ruleNip_1 || ruleVendorName)) return [3 /*break*/, 22];
                    _k.label = 15;
                case 15:
                    _k.trys.push([15, 21, , 22]);
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').limit(50).get()];
                case 16:
                    existingRulesSnap = _k.sent();
                    matchingRuleDoc = existingRulesSnap.docs.find(function (d) {
                        var r = d.data();
                        var rNip = (r.vendor_nip || '').replace(/\D/g, '');
                        if (ruleNip_1 && rNip && rNip === ruleNip_1)
                            return true;
                        return Boolean(!ruleNip_1 &&
                            r.vendor_name_pattern &&
                            pattern_1.includes(r.vendor_name_pattern.toUpperCase()));
                    });
                    if (!matchingRuleDoc) return [3 /*break*/, 18];
                    return [4 /*yield*/, matchingRuleDoc.ref.update({
                            wz_mode: 'DIRECT_NO_WZ',
                            is_active: true,
                            split_by_site: false,
                            rule_text_pl: "Zakup bezpo\u015Bredni bez WZ (zapami\u0119tano z faktury ".concat(invoice_number, ")"),
                            updated_at: nowIso,
                        })];
                case 17:
                    _k.sent();
                    return [3 /*break*/, 20];
                case 18:
                    newRule = {
                        vendor_name_pattern: pattern_1,
                        vendor_nip: ruleNip_1,
                        rule_text_pl: "Zakup bezpo\u015Bredni bez WZ (zapami\u0119tano z faktury ".concat(invoice_number, ")"),
                        wz_mode: 'DIRECT_NO_WZ',
                        split_by_site: false,
                        is_active: true,
                        created_at: nowIso,
                        updated_at: nowIso,
                    };
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').add(newRule)];
                case 19:
                    _k.sent();
                    _k.label = 20;
                case 20:
                    savedDirectVendorRule = true;
                    return [3 /*break*/, 22];
                case 21:
                    ruleErr_1 = _k.sent();
                    console.warn('[API /api/biuro/reconciled-invoices PATCH] Vendor rule save warning:', ruleErr_1);
                    return [3 /*break*/, 22];
                case 22:
                    finalSiteLabel = (_e = (_d = updates.target_site) !== null && _d !== void 0 ? _d : existingData === null || existingData === void 0 ? void 0 : existingData.target_site) !== null && _e !== void 0 ? _e : 'Nie przypisano';
                    if (!approve_manager_invoice) return [3 /*break*/, 24];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: "MGR-".concat(cleanInvId),
                            file_name: invoice_number,
                            step: 'MANAGER_INVOICE_SIGNED',
                            level: 'SUCCESS',
                            message: "Kierownik budowy (".concat(updates.manager_signature.signed_by, ") potwierdzi\u0142 faktur\u0119 ").concat(invoice_number, " na budow\u0119: ").concat(finalSiteLabel),
                        })];
                case 23:
                    _k.sent();
                    _k.label = 24;
                case 24:
                    if (!(approve_subcontractor_invoice || approve_direct_invoice || mark_as_direct_exception)) return [3 /*break*/, 26];
                    return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                            run_id: "INV-".concat(cleanInvId),
                            file_name: invoice_number,
                            step: approve_subcontractor_invoice
                                ? 'SUBCONTRACTOR_APPROVED'
                                : mark_as_direct_exception
                                    ? 'DIRECT_INVOICE_EXCEPTION'
                                    : 'DIRECT_INVOICE_APPROVED',
                            level: 'SUCCESS',
                            message: approve_subcontractor_invoice
                                ? "Zatwierdzono faktur\u0119 us\u0142ugow\u0105 podwykonawcy ".concat(invoice_number, " na budow\u0119: ").concat(finalSiteLabel)
                                : mark_as_direct_exception
                                    ? "Oznaczono faktur\u0119 ".concat(invoice_number, " jako wyj\u0105tek bez WZ na budow\u0119: ").concat(finalSiteLabel).concat(savedDirectVendorRule ? ' (zapamiętano dostawcę jako bez WZ)' : '')
                                    : "Zatwierdzono faktur\u0119 ".concat(invoice_number, " jako zakup bezpo\u015Bredni (bez WZ) na budow\u0119: ").concat(finalSiteLabel).concat(savedDirectVendorRule ? ' (zapamiętano dostawcę jako bez WZ)' : ''),
                        })];
                case 25:
                    _k.sent();
                    _k.label = 26;
                case 26: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        overall_status: (_f = updates.overall_status) !== null && _f !== void 0 ? _f : existingData === null || existingData === void 0 ? void 0 : existingData.overall_status,
                        billing_bucket: (_g = updates.billing_bucket) !== null && _g !== void 0 ? _g : existingData === null || existingData === void 0 ? void 0 : existingData.billing_bucket,
                        target_site: (_h = updates.target_site) !== null && _h !== void 0 ? _h : existingData === null || existingData === void 0 ? void 0 : existingData.target_site,
                        manager_signature: (_j = updates.manager_signature) !== null && _j !== void 0 ? _j : existingData === null || existingData === void 0 ? void 0 : existingData.manager_signature,
                        saved_direct_vendor_rule: savedDirectVendorRule,
                    })];
                case 27:
                    err_3 = _k.sent();
                    console.error('[API /api/biuro/reconciled-invoices PATCH] Error:', err_3);
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd zatwierdzania faktury.' }, { status: 500 })];
                case 28: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, id, invRef, invSnap, invData, deliveryIds, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 5, , 6]);
                    searchParams = new URL(req.url).searchParams;
                    id = searchParams.get('id');
                    if (!id) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagany parametr: id' }, { status: 400 })];
                    }
                    invRef = admin_1.adminDb.collection('reconciled_invoices').doc(id);
                    return [4 /*yield*/, invRef.get()];
                case 1:
                    invSnap = _a.sent();
                    if (!invSnap.exists) return [3 /*break*/, 3];
                    invData = invSnap.data();
                    deliveryIds = Array.from(new Set((invData.item_matches || [])
                        .flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.reconciliation_id; }); })
                        .filter(Boolean)));
                    if (!invData.invoice_number) return [3 /*break*/, 3];
                    return [4 /*yield*/, (0, delivery_allocations_1.rollbackInvoiceAllocationsFromDeliveries)(invData.invoice_number, deliveryIds)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3: return [4 /*yield*/, invRef.delete()];
                case 4:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 5:
                    err_4 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_4 === null || err_4 === void 0 ? void 0 : err_4.message) || 'Błąd usuwania faktury.' }, { status: 500 })];
                case 6: return [2 /*return*/];
            }
        });
    });
}
