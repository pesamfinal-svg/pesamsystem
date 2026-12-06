// src/components/biuro/InvoiceReconciliationCard.tsx
'use client';
"use strict";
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
exports.default = InvoiceReconciliationCard;
var react_1 = require("react");
var document_labels_1 = require("@/lib/biuro/document-labels");
function InvoiceReconciliationCard(_a) {
    var _this = this;
    var _b;
    var result = _a.result, _c = _a.sites, sites = _c === void 0 ? [] : _c, onUpdated = _a.onUpdated, onOpenWz = _a.onOpenWz;
    var _d = (0, react_1.useState)(null), statusOverride = _d[0], setStatusOverride = _d[1];
    var _e = (0, react_1.useState)(result.target_site_id || result.suggested_site_id || ''), selectedSiteId = _e[0], setSelectedSiteId = _e[1];
    var _f = (0, react_1.useState)(result.target_site || null), approvedSiteName = _f[0], setApprovedSiteName = _f[1];
    var _g = (0, react_1.useState)(false), isApproving = _g[0], setIsApproving = _g[1];
    var _h = (0, react_1.useState)(false), rememberVendorAsDirect = _h[0], setRememberVendorAsDirect = _h[1];
    var _j = (0, react_1.useState)(false), isSigningManager = _j[0], setIsSigningManager = _j[1];
    var _k = (0, react_1.useState)(null), managerSigOverride = _k[0], setManagerSigOverride = _k[1];
    var _l = (0, react_1.useState)(null), approveError = _l[0], setApproveError = _l[1];
    var _m = (0, react_1.useState)({}), selectedWzCandByItem = _m[0], setSelectedWzCandByItem = _m[1];
    var _o = (0, react_1.useState)(null), linkingAliasIdx = _o[0], setLinkingAliasIdx = _o[1];
    var _p = (0, react_1.useState)(null), aliasMessage = _p[0], setAliasMessage = _p[1];
    // Szybkie szukanie pasujących WZ po kliknięciu pozycji na fakturze
    var _q = (0, react_1.useState)(null), expandedLookupIdx = _q[0], setExpandedLookupIdx = _q[1];
    var _r = (0, react_1.useState)(null), lookupLoadingIdx = _r[0], setLookupLoadingIdx = _r[1];
    var _s = (0, react_1.useState)({}), lookupResultsByIdx = _s[0], setLookupResultsByIdx = _s[1];
    var _t = (0, react_1.useState)({}), lookupErrorByIdx = _t[0], setLookupErrorByIdx = _t[1];
    var _u = (0, react_1.useState)(null), reassigningWzId = _u[0], setReassigningWzId = _u[1];
    var currentStatus = statusOverride || result.overall_status;
    var handleApproveDirectInvoice = function () {
        var args_1 = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            args_1[_i] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([], args_1, true), void 0, function (isSubcontractor) {
            var chosenSite, siteName, res, json, err_1;
            if (isSubcontractor === void 0) { isSubcontractor = false; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setIsApproving(true);
                        setApproveError(null);
                        chosenSite = sites.find(function (s) { return s.id === selectedSiteId; });
                        siteName = chosenSite
                            ? chosenSite.name
                            : result.target_site || (isSubcontractor ? 'Usługa Podwykonawcy (Biuro)' : 'Zakup bezpośredni (Biuro)');
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 4, 5, 6]);
                        return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(__assign(__assign({ invoice_number: result.invoice_number }, (isSubcontractor
                                    ? { approve_subcontractor_invoice: true }
                                    : result.billing_bucket === 'WITH_WZ'
                                        ? {
                                            mark_as_direct_exception: true,
                                            remember_vendor_as_direct: rememberVendorAsDirect,
                                        }
                                        : {
                                            approve_direct_invoice: true,
                                            remember_vendor_as_direct: rememberVendorAsDirect,
                                        })), { target_site_id: selectedSiteId || null, target_site: siteName })),
                            })];
                    case 2:
                        res = _a.sent();
                        return [4 /*yield*/, res.json()];
                    case 3:
                        json = _a.sent();
                        if (!res.ok || !json.success) {
                            throw new Error(json.error || 'Nie udało się zatwierdzić faktury.');
                        }
                        setStatusOverride(isSubcontractor ? 'SUBCONTRACTOR_SERVICE_APPROVED' : 'DIRECT_INVOICE_APPROVED');
                        setApprovedSiteName(siteName);
                        if (onUpdated)
                            onUpdated();
                        return [3 /*break*/, 6];
                    case 4:
                        err_1 = _a.sent();
                        setApproveError((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd połączenia z serwerem.');
                        return [3 /*break*/, 6];
                    case 5:
                        setIsApproving(false);
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    var handleManagerSign = function () { return __awaiter(_this, void 0, void 0, function () {
        var chosenSite, siteName, res, json, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsSigningManager(true);
                    setApproveError(null);
                    chosenSite = sites.find(function (s) { return s.id === selectedSiteId; });
                    siteName = chosenSite ? chosenSite.name : approvedSiteName || result.target_site || undefined;
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(__assign(__assign({ invoice_number: result.invoice_number, approve_manager_invoice: true, signed_by: 'Kierownik Budowy' }, (selectedSiteId ? { target_site_id: selectedSiteId } : {})), (siteName ? { target_site: siteName } : {}))),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się zapisać podpisu kierownika.');
                    }
                    setManagerSigOverride(json.manager_signature || {
                        is_signed: true,
                        signed_at: new Date().toISOString(),
                        signed_by: 'Kierownik Budowy',
                    });
                    if (onUpdated)
                        onUpdated();
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _a.sent();
                    setApproveError((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd połączenia z serwerem.');
                    return [3 /*break*/, 6];
                case 5:
                    setIsSigningManager(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleLinkAlias = function (itemIdx, invoiceItemName, unit) { return __awaiter(_this, void 0, void 0, function () {
        var wzRawName, res, json, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    wzRawName = selectedWzCandByItem[itemIdx];
                    if (!wzRawName)
                        return [2 /*return*/];
                    setLinkingAliasIdx(itemIdx);
                    setAliasMessage(null);
                    setApproveError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                invoice_number: result.invoice_number,
                                link_alias: {
                                    vendor_nip: result.vendor_nip,
                                    vendor_name: result.vendor_name,
                                    wz_item_name: wzRawName,
                                    invoice_item_name: invoiceItemName,
                                    unit: unit,
                                },
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się zapisać powiązania aliasu.');
                    }
                    setAliasMessage("\u2705 Zapami\u0119tano alias: \"".concat(wzRawName, "\" \u2194 \"").concat(invoiceItemName, "\" i przeliczono faktur\u0119."));
                    if (onUpdated)
                        onUpdated();
                    return [3 /*break*/, 6];
                case 4:
                    err_3 = _a.sent();
                    setApproveError((err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd zapisu aliasu.');
                    return [3 /*break*/, 6];
                case 5:
                    setLinkingAliasIdx(null);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleToggleItemWzLookup = function (itemIdx, item) { return __awaiter(_this, void 0, void 0, function () {
        var effectiveSiteId, effectiveSiteName, res, json_1, err_4;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (expandedLookupIdx === itemIdx) {
                        setExpandedLookupIdx(null);
                        return [2 /*return*/];
                    }
                    setExpandedLookupIdx(itemIdx);
                    setLookupLoadingIdx(itemIdx);
                    setLookupErrorByIdx(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[itemIdx] = '', _a)));
                    });
                    effectiveSiteId = result.target_site_id || selectedSiteId || result.suggested_site_id || null;
                    effectiveSiteName = approvedSiteName ||
                        result.target_site ||
                        ((_a = sites.find(function (s) { return s.id === effectiveSiteId; })) === null || _a === void 0 ? void 0 : _a.name) ||
                        result.suggested_site_name ||
                        null;
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/wz-semantic-search', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                mode: 'INVOICE_ITEM_LOOKUP',
                                query: item.ksef_item_name,
                                vendorNip: result.vendor_nip,
                                targetSiteId: effectiveSiteId,
                                targetSiteName: effectiveSiteName,
                                invoiceNumber: result.invoice_number,
                                quantity: item.missing_quantity > 0.01 ? item.missing_quantity : item.ksef_quantity,
                                unitPrice: item.ksef_price_net,
                                limit: 12,
                            }),
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json_1 = _b.sent();
                    if (!res.ok || !json_1.success) {
                        throw new Error(json_1.error || 'Błąd wyszukiwania WZ dostawcy.');
                    }
                    setLookupResultsByIdx(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[itemIdx] = json_1.candidates || [], _a)));
                    });
                    return [3 /*break*/, 6];
                case 4:
                    err_4 = _b.sent();
                    setLookupErrorByIdx(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[itemIdx] = (err_4 === null || err_4 === void 0 ? void 0 : err_4.message) || 'Nie udało się przeszukać WZ.', _a)));
                    });
                    return [3 /*break*/, 6];
                case 5:
                    setLookupLoadingIdx(null);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleReassignWzToInvoiceSite = function (itemIdx, cand) { return __awaiter(_this, void 0, void 0, function () {
        var targetId, targetName, res, json, err_5;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    targetId = result.target_site_id || selectedSiteId || result.suggested_site_id;
                    targetName = ((_a = sites.find(function (s) { return s.id === targetId; })) === null || _a === void 0 ? void 0 : _a.name) ||
                        approvedSiteName ||
                        result.target_site ||
                        result.suggested_site_name;
                    if (!targetId || !targetName) {
                        alert('Najpierw wybierz lub przypisz docelową budowę dla tej faktury.');
                        return [2 /*return*/];
                    }
                    setReassigningWzId(cand.reconciliation_id);
                    setApproveError(null);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-deliveries', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                reconciliation_id: cand.reconciliation_id,
                                target_site_id: targetId,
                                target_site: targetName,
                                reconcile_vendor_invoices: true,
                            }),
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _b.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się przepiąć budowy na WZ.');
                    }
                    setAliasMessage("\u2705 Przepi\u0119to ".concat(cand.wz_number, " na budow\u0119 \"").concat(targetName, "\" i przeliczono rozliczenie faktury."));
                    setExpandedLookupIdx(null);
                    setLookupResultsByIdx(function (prev) {
                        var copy = __assign({}, prev);
                        delete copy[itemIdx];
                        return copy;
                    });
                    if (onUpdated)
                        onUpdated();
                    return [3 /*break*/, 6];
                case 4:
                    err_5 = _b.sent();
                    setApproveError((err_5 === null || err_5 === void 0 ? void 0 : err_5.message) || 'Błąd przepinania budowy na WZ.');
                    return [3 /*break*/, 6];
                case 5:
                    setReassigningWzId(null);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleDirectAliasFromLookup = function (cand, invoiceItemName, unit) { return __awaiter(_this, void 0, void 0, function () {
        var res, json, err_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLinkingAliasIdx(expandedLookupIdx);
                    setAliasMessage(null);
                    setApproveError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                invoice_number: result.invoice_number,
                                link_alias: {
                                    vendor_nip: result.vendor_nip,
                                    vendor_name: result.vendor_name,
                                    wz_item_name: cand.raw_name,
                                    invoice_item_name: invoiceItemName,
                                    unit: unit,
                                },
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się zapisać powiązania aliasu.');
                    }
                    setAliasMessage("\u2705 Po\u0142\u0105czono \"".concat(cand.raw_name, "\" \u2194 \"").concat(invoiceItemName, "\" i przeliczono faktur\u0119."));
                    setExpandedLookupIdx(null);
                    if (onUpdated)
                        onUpdated();
                    return [3 /*break*/, 6];
                case 4:
                    err_6 = _a.sent();
                    setApproveError((err_6 === null || err_6 === void 0 ? void 0 : err_6.message) || 'Błąd zapisu aliasu.');
                    return [3 /*break*/, 6];
                case 5:
                    setLinkingAliasIdx(null);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var statusMeta = (0, document_labels_1.getInvoiceStatusMeta)(currentStatus, result.billing_bucket);
    var effectiveManagerSig = managerSigOverride || result.manager_signature;
    var isDirectInvoice = currentStatus === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
        currentStatus === 'DIRECT_INVOICE_APPROVED' ||
        result.billing_bucket === 'DIRECT_NO_WZ';
    var isSubcontractor = currentStatus === 'SUBCONTRACTOR_SERVICE_PENDING' ||
        currentStatus === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
        result.invoice_category === 'SUBCONTRACTOR_SERVICE';
    var natureMeta = (0, document_labels_1.getDocumentNatureMeta)(isSubcontractor ? 'SUBCONTRACTOR_SERVICE' : (result.invoice_category || 'MATERIAL_PURCHASE'));
    var hasExplicitWzRefs = (((_b = result.referenced_wz_numbers) === null || _b === void 0 ? void 0 : _b.length) || 0) > 0;
    return (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Nagłówek */}
      <div className={"p-5 border-b ".concat(statusMeta.bannerClass, " flex flex-col sm:flex-row sm:items-center justify-between gap-3")}>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl">🧾</span>
            <h3 className="text-base font-black">
              Rozliczenie Faktury: {result.invoice_number}
            </h3>
            <span className={"px-2.5 py-0.5 rounded-full text-[11px] font-bold ".concat(natureMeta.badgeClass)}>
              {natureMeta.invoiceBadgeLabel}
            </span>
            <span className={"px-2.5 py-0.5 rounded-full text-[11px] font-bold ".concat(statusMeta.badgeClass)}>
              {statusMeta.shortLabel}
            </span>
          </div>
          <p className="text-xs font-semibold">{statusMeta.bannerLabel}</p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono opacity-80">
            <span>Dostawca: {result.vendor_name || result.vendor_nip} (NIP: {result.vendor_nip})</span>
            <span>Data: {result.invoice_date}</span>
            {result.ksef_id && <span>KSeF: {result.ksef_id}</span>}
            {approvedSiteName && (<span className="px-2 py-0.5 bg-white/80 rounded border border-emerald-300 font-bold text-emerald-900 inline-flex items-center gap-1.5">
                <span>📍 Budowa: {approvedSiteName}</span>
                {(function () {
                var cm = (0, document_labels_1.getSiteConfidenceMeta)(result.site_match_confidence, result.site_match_method);
                return cm ? (<span title={cm.tooltip} className={"px-1.5 py-0.2 rounded-full text-[10px] font-bold border ".concat(cm.badgeClass)}>
                      {cm.label}
                    </span>) : null;
            })()}
              </span>)}
          </div>
        </div>

        <div className="text-right font-mono shrink-0">
          <div className="text-[11px] uppercase font-bold opacity-70">Wartość netto FV</div>
          <div className="text-lg font-black">{result.total_net_ksef.toFixed(2)} zł</div>
          <div className="text-[11px]">
            Pokryte przez WZ: <b>{result.total_net_wz_matched.toFixed(2)} zł</b>
          </div>
        </div>
      </div>

      {/* Meldunek kierowcy (gdy potwierdził zakup na KSeF bez WZ) */}
      {result.matched_driver_note && (<div className="p-4 bg-emerald-50/70 border-b border-emerald-200 text-xs text-emerald-950 space-y-1">
          <div className="font-extrabold flex items-center gap-2">
            <span>🎙️</span>
            <span>Powiązany meldunek kierowcy ({result.matched_driver_note.driver_name}):</span>
          </div>
          <p className="italic font-medium bg-white/80 p-2.5 rounded-lg border border-emerald-200">
            &ldquo;{result.matched_driver_note.raw_text}&rdquo;
          </p>
        </div>)}

      {/* Panel decyzji HITL: dla zakupu bezpośredniego bez WZ LUB faktury podwykonawcy */}
      {(currentStatus === 'MISSING_WZ_ITEMS' || currentStatus === 'SUBCONTRACTOR_SERVICE_PENDING') && (<div className="p-4 bg-amber-50 border-b border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-black text-amber-950">
              {isSubcontractor
                ? '👷 Faktura usługowa podwykonawcy — przypisz budowę i zatwierdź koszt'
                : '⚠️ Czy to zakup bezpośredni na fakturę (bez WZ)?'}
            </div>
            <p className="text-[11px] text-amber-900">
              {isSubcontractor
                ? 'System rozpoznał usługę budowlaną / najem / transport. Nie wymaga ona dokumentu WZ.'
                : 'W bazie nie ma WZ ani meldunku kierowcy dla tej faktury. Jeśli towar został kupiony od razu na fakturę, wybierz budowę i zatwierdź poniżej.'}
            </p>
            {!result.target_site_id && result.suggested_site_id && selectedSiteId === result.suggested_site_id && (<p className="text-[11px] font-bold text-emerald-800">
                💡 Podpowiedziano z dokumentu ({result.target_site_hint || result.suggested_site_name})
              </p>)}
            {!isSubcontractor && (<label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-950 cursor-pointer pt-1">
                <input type="checkbox" checked={rememberVendorAsDirect} onChange={function (e) { return setRememberVendorAsDirect(e.target.checked); }} className="rounded border-amber-400"/>
                <span>Zapamiętaj tego dostawcę jako zakup bezpośredni (bez WZ)</span>
              </label>)}
            {approveError && <p className="text-xs font-bold text-rose-700">❌ {approveError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select value={selectedSiteId} onChange={function (e) { return setSelectedSiteId(e.target.value); }} className="px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer">
              <option value="">-- Wybierz budowę (opcjonalnie) --</option>
              {result.site_candidates && result.site_candidates.length > 1 && (<optgroup label="Sugerowane z dokumentu">
                  {result.site_candidates.map(function (cand) { return (<option key={"sug-".concat(cand.id)} value={cand.id}>
                      ⭐ {cand.name} {cand.location ? "(".concat(cand.location, ")") : ''}
                    </option>); })}
                </optgroup>)}
              {sites.map(function (s) { return (<option key={s.id} value={s.id}>
                  {s.name} {s.location ? "(".concat(s.location, ")") : ''}
                </option>); })}
            </select>

            <button type="button" onClick={function () { return handleApproveDirectInvoice(isSubcontractor); }} disabled={isApproving} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer">
              {isApproving
                ? 'Zatwierdzanie...'
                : isSubcontractor
                    ? '✅ Zatwierdź fakturę usługową'
                    : result.billing_bucket === 'WITH_WZ'
                        ? 'Bez WZ (wyjątek)'
                        : '✅ Zatwierdź jako zakup bezpośredni (bez WZ)'}
            </button>
          </div>
        </div>)}

      {/* Potwierdzenie kierownika budowy dla faktury bezpośredniej (bez WZ) */}
      {isDirectInvoice && !isSubcontractor && (<div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-slate-800">
              Potwierdzenie kierownika budowy (zakup bezpośredni bez WZ)
            </div>
            {(effectiveManagerSig === null || effectiveManagerSig === void 0 ? void 0 : effectiveManagerSig.is_signed) ? (<div className="text-xs font-bold text-emerald-700">
                ✓ Potwierdził kierownik{' '}
                {effectiveManagerSig.signed_by ? "(".concat(effectiveManagerSig.signed_by, ")") : ''}
                {effectiveManagerSig.signed_at
                    ? " \u00B7 ".concat(new Date(effectiveManagerSig.signed_at).toLocaleString('pl-PL'))
                    : ''}
              </div>) : (<div className="text-xs font-semibold text-amber-700">
                Czeka na kierownika budowy
              </div>)}
          </div>
          {!(effectiveManagerSig === null || effectiveManagerSig === void 0 ? void 0 : effectiveManagerSig.is_signed) && (<button type="button" disabled={isSigningManager} onClick={handleManagerSign} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer shrink-0">
              {isSigningManager ? 'Zapisywanie...' : '✓ Potwierdź odbiór (Kierownik)'}
            </button>)}
        </div>)}

      {/* Baner Trybu 2 (Weryfikacja krzyżowa N-do-M) */}
      {result.reconciliation_mode === 'TIER2_FALLBACK_BALANCE' && (<div className="p-4 border-b border-sky-200 bg-sky-50/80 text-sky-950 text-xs flex items-start gap-2.5">
          <span className="text-base">🧮</span>
          <div>
            <div className="font-extrabold">
              Weryfikacja krzyżowa Tryb 2 (N-do-M saldo per pozycja)
            </div>
            <p className="text-sky-900 mt-0.5">
              {result.tier2_summary_note ||
                "Tryb 1 zg\u0142osi\u0142 status \"".concat(result.tier1_initial_status || 'PARTIAL_MATCH', "\", ale Tryb 2 sprawdzi\u0142 pozosta\u0142e wolne salda na dokumentach WZ dostawcy i przeliczy\u0142 rozliczenie.")}
            </p>
          </div>
        </div>)}

      {/* Sekcja referencji WZ z faktury (ukryta dla usług podwykonawców) */}
      {!isSubcontractor && (<div className="p-5 border-b border-slate-100 bg-slate-50/70 space-y-2">
        <div className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
          {hasExplicitWzRefs
                ? '📋 Lista dokumentów WZ wskazanych na fakturze'
                : '🔎 Tryb agregacji ilościowej (faktura bez jawnej listy numerów WZ)'}
        </div>

        {hasExplicitWzRefs ? (<div className="flex flex-wrap gap-2">
            {(result.found_wz_numbers || []).map(function (wz) { return (<span key={"found-".concat(wz)} className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                ✅ {wz} (w bazie)
              </span>); })}
            {(result.missing_wz_numbers || []).map(function (wz) { return (<span key={"missing-".concat(wz)} className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-rose-100 text-rose-800 border border-rose-300">
                ❌ {wz} (brak w bazie)
              </span>); })}
          </div>) : (<p className="text-xs text-slate-600">
            System automatycznie sprawdził otwarte dokumenty WZ dostawcy w oknie czasowym oraz meldunki głosowe kierowców („faktura na KSeF”).
          </p>)}
        </div>)}

      {/* Tabela pozycji faktury i pokrycia ilościowego */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
              <th className="p-3">Pozycja z Faktury</th>
              <th className="p-3 text-right">Ilość na FV</th>
              <th className="p-3 text-right">Zliczone z WZ</th>
              <th className="p-3 text-right">Brakuje</th>
              <th className="p-3 text-right">Cena FV / WZ</th>
              <th className="p-3">Dopasowane dokumenty WZ</th>
              <th className="p-3">Werdykt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {result.item_matches.map(function (item, idx) {
            var _a;
            var pct = item.ksef_quantity > 0
                ? Math.min(100, Math.round((item.matched_quantity_total / item.ksef_quantity) * 100))
                : 0;
            var needsAttention = item.status === 'UNMATCHED' ||
                item.status === 'PARTIAL_MATCH' ||
                item.status === 'UNIT_MISMATCH' ||
                item.missing_quantity > 0.01;
            var isExpanded = expandedLookupIdx === idx;
            var lookupCandidates = lookupResultsByIdx[idx] || [];
            var invoiceTargetSiteId = result.target_site_id || selectedSiteId || result.suggested_site_id || '';
            var invoiceTargetSiteName = ((_a = sites.find(function (s) { return s.id === invoiceTargetSiteId; })) === null || _a === void 0 ? void 0 : _a.name) ||
                approvedSiteName ||
                result.target_site ||
                result.suggested_site_name ||
                '';
            return (<react_1.default.Fragment key={idx}>
                  <tr onClick={function () {
                    if (!isSubcontractor) {
                        void handleToggleItemWzLookup(idx, item);
                    }
                }} className={"align-top transition ".concat(!isSubcontractor ? 'cursor-pointer' : '', " ").concat(isExpanded
                    ? 'bg-blue-50/70'
                    : needsAttention
                        ? 'bg-rose-50/40 hover:bg-rose-50/80'
                        : 'hover:bg-slate-50/80')}>
                    <td className="p-3 font-semibold text-slate-900 max-w-xs">
                      <div>{item.ksef_item_name}</div>
                      {!isSubcontractor && (<button type="button" onClick={function (e) {
                        e.stopPropagation();
                        void handleToggleItemWzLookup(idx, item);
                    }} className={"mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ".concat(needsAttention
                        ? 'bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-300'
                        : 'bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-800 border-slate-200')}>
                          <span>{isExpanded ? '▾ Ukryj WZ' : '🔍 Znajdź w WZ dostawcy'}</span>
                        </button>)}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                      {item.ksef_quantity} {item.ksef_unit}
                    </td>
                    <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                      <div className={item.matched_quantity_total > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                        {item.matched_quantity_total} {item.ksef_unit} ({pct}%)
                      </div>
                      <div className="w-24 ml-auto mt-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className={"h-full ".concat(pct >= 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: "".concat(pct, "%") }}/>
                      </div>
                    </td>
                    <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                      {item.missing_quantity > 0.01 ? (<span className="text-rose-600">-{item.missing_quantity} {item.ksef_unit}</span>) : (<span className="text-emerald-600">0</span>)}
                    </td>
                    <td className="p-3 text-right font-mono whitespace-nowrap">
                      <div>FV: <b>{item.ksef_price_net.toFixed(2)} zł</b></div>
                      <div className="text-[10px] text-slate-500">
                        WZ: {item.wz_price_net !== null ? "".concat(item.wz_price_net.toFixed(2), " z\u0142") : '—'}
                        {item.variance_pct !== null && " (".concat(item.variance_pct > 0 ? '+' : '').concat(item.variance_pct, "%)")}
                      </div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">
                      {item.matched_deliveries && item.matched_deliveries.length > 0 ? (<div className="space-y-1">
                          {item.matched_deliveries.map(function (ref, rIdx) { return (<div key={rIdx} onClick={function (e) {
                            if (onOpenWz) {
                                e.stopPropagation();
                                onOpenWz(ref.reconciliation_id);
                            }
                        }} className={"px-2 py-0.5 bg-slate-100 rounded border border-slate-200 inline-block mr-1 ".concat(onOpenWz ? 'hover:bg-blue-100 hover:border-blue-300 cursor-pointer' : '')}>
                              {ref.wz_number}: <b>{ref.quantity} {item.ksef_unit}</b>
                            </div>); })}
                        </div>) : (<span className="text-slate-400 italic">Brak powiązań</span>)}
                    </td>
                    <td className="p-3 text-[11px] max-w-xs">
                      {item.alert_reason}
                    </td>
                  </tr>

                  {isExpanded && (<tr className="bg-blue-50/40 border-b border-blue-200">
                      <td colSpan={7} className="p-4">
                        <div className="bg-white border border-blue-200 rounded-xl p-4 space-y-3 shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <div>
                              <div className="text-xs font-extrabold text-slate-900">
                                🔎 Szybkie wyszukiwanie w WZ dostawcy ({result.vendor_name || result.vendor_nip})
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Przeszukuje zarówno WZ na budowie faktury ({invoiceTargetSiteName || 'brak'}), jak i inne budowy (w razie pomyłki kierowcy przy wyborze budowy).
                              </p>
                            </div>
                            <button type="button" onClick={function () { return setExpandedLookupIdx(null); }} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer">
                              ✕ Zamknij
                            </button>
                          </div>

                          {lookupLoadingIdx === idx ? (<div className="py-4 text-center text-xs font-semibold text-blue-700">
                              ⏳ Przeszukuję WZ dostawcy (nazwa, Tor 2, semantyka AI, cena i ilość)...
                            </div>) : lookupErrorByIdx[idx] ? (<div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                              ❌ {lookupErrorByIdx[idx]}
                            </div>) : lookupCandidates.length === 0 ? (<div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                              Nie znaleziono pasujących pozycji w zbuforowanych dokumentach WZ tego dostawcy (sprawdź czy dokument WZ został wgrany do systemu).
                            </div>) : (<div className="space-y-2 max-h-72 overflow-y-auto">
                              {lookupCandidates.map(function (cand, cIdx) {
                            var isOtherSite = !cand.same_site && !cand.is_unassigned_site;
                            var canQuickReassign = Boolean(invoiceTargetSiteId) &&
                                Boolean(invoiceTargetSiteName) &&
                                !cand.same_site;
                            return (<div key={"".concat(cand.reconciliation_id, "-").concat(cand.lp, "-").concat(cIdx)} className={"p-3 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs ".concat(isOtherSite
                                    ? 'bg-amber-50/70 border-amber-300'
                                    : cand.remaining_qty > 0.001
                                        ? 'bg-emerald-50/40 border-emerald-200'
                                        : 'bg-slate-50 border-slate-200 opacity-75')}>
                                    <div className="space-y-1 min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono font-black text-blue-800">
                                          {cand.wz_number}
                                        </span>
                                        <span className="font-mono text-[11px] text-slate-500">
                                          {cand.document_date || '—'}
                                        </span>
                                        <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold border ".concat(cand.same_site
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : cand.is_unassigned_site
                                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                                        : 'bg-rose-100 text-rose-800 border-rose-300')}>
                                          {cand.same_site
                                    ? "\uD83D\uDCCD Ta sama budowa: ".concat(cand.target_site)
                                    : cand.is_unassigned_site
                                        ? '⚠️ Brak przypisanej budowy'
                                        : "\u26A0\uFE0F Inna budowa: ".concat(cand.target_site)}
                                        </span>
                                        {cand.site_resolution_source === 'DRIVER_VOICE_ANCHOR' && (<span className="text-[10px] font-semibold text-blue-700">
                                            (z nagrania kierowcy)
                                          </span>)}
                                      </div>

                                      <div className="text-slate-900 font-semibold">
                                        {cand.raw_name}
                                        {cand.normalized_name && cand.normalized_name !== cand.raw_name && (<span className="text-emerald-700 font-normal ml-2">
                                            → {cand.normalized_name}
                                          </span>)}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-600">
                                        <span>
                                          Wolne: <b className="text-slate-900">{cand.remaining_qty}</b> / {cand.raw_qty} {cand.unit}
                                        </span>
                                        <span>•</span>
                                        <span>
                                          Cena: <b className="text-slate-900">{cand.unit_price_net.toFixed(2)} zł</b>
                                        </span>
                                        {cand.match_reasons.map(function (r, rIdx) { return (<span key={rIdx} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-sans font-semibold text-slate-700">
                                            {r}
                                          </span>); })}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      {canQuickReassign && (<button type="button" disabled={reassigningWzId === cand.reconciliation_id} onClick={function () { return void handleReassignWzToInvoiceSite(idx, cand); }} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer transition shadow-xs">
                                          {reassigningWzId === cand.reconciliation_id
                                        ? '⏳ Przepinam...'
                                        : "\uD83D\uDD04 Przepnij na ".concat(invoiceTargetSiteName, " i przelicz")}
                                        </button>)}
                                      {(cand.same_site || cand.is_unassigned_site) && cand.remaining_qty > 0.001 && (<button type="button" disabled={linkingAliasIdx !== null} onClick={function () {
                                        return void handleDirectAliasFromLookup(cand, item.ksef_item_name, item.ksef_unit);
                                    }} className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer transition">
                                          🔗 Połącz alias
                                        </button>)}
                                      {onOpenWz && (<button type="button" onClick={function () { return onOpenWz(cand.reconciliation_id); }} className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer transition">
                                          ✏️ Otwórz WZ
                                        </button>)}
                                    </div>
                                  </div>);
                        })}
                            </div>)}
                        </div>
                      </td>
                    </tr>)}
                </react_1.default.Fragment>);
        })}
          </tbody>
        </table>
      </div>

      {/* Bilans zbiorczy pozycji u dostawcy */}
      {result.vendor_balance_snapshot && result.vendor_balance_snapshot.length > 0 && (<div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-2">
          <div className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
            📊 Bilans pozycji u dostawcy (WZ vs Faktury)
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                  <th className="p-2">Pozycja</th>
                  <th className="p-2 text-right">Suma na WZ</th>
                  <th className="p-2 text-right">Zafakturowano</th>
                  <th className="p-2 text-right">Pozostałe saldo WZ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {result.vendor_balance_snapshot.map(function (b, bIdx) { return (<tr key={bIdx}>
                    <td className="p-2 font-sans font-semibold text-slate-800">{b.item_name}</td>
                    <td className="p-2 text-right">{b.total_wz_qty} {b.unit}</td>
                    <td className="p-2 text-right text-blue-700 font-bold">{b.total_invoiced_qty} {b.unit}</td>
                    <td className="p-2 text-right font-bold">
                      <span className={b.remaining_wz_qty > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        {b.remaining_wz_qty} {b.unit}
                      </span>
                    </td>
                  </tr>); })}
              </tbody>
            </table>
          </div>
        </div>)}

      {/* Panel łączenia różnego nazewnictwa (aaa na WZ <-> aaab na FV) */}
      {!isSubcontractor &&
            result.unmatched_wz_candidates &&
            result.unmatched_wz_candidates.length > 0 &&
            result.item_matches.some(function (m) { return m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'; }) && (<div className="p-4 border-t border-amber-200 bg-amber-50/60 space-y-3">
            <div>
              <div className="text-xs font-extrabold text-amber-950">
                🔗 Połącz niedopasowane pozycje z otwartych WZ dostawcy (zapamięta alias dla przyszłych faktur)
              </div>
              <p className="text-[11px] text-amber-900">
                Jeśli hurtownia użyła innej nazwy na fakturze niż na WZ (np. „aaa” na WZ i „aaab” na FV), wskaż pasującą pozycję z WZ i kliknij Połącz.
              </p>
            </div>
            {aliasMessage && (<div className="p-2.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold">
                {aliasMessage}
              </div>)}
            <div className="space-y-2">
              {result.item_matches.map(function (m, mIdx) {
                if (m.status !== 'UNMATCHED' && m.status !== 'PARTIAL_MATCH' && m.status !== 'UNIT_MISMATCH') {
                    return null;
                }
                return (<div key={mIdx} className="p-3 bg-white border border-amber-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-slate-900">
                      FV: <span className="text-rose-700">{m.ksef_item_name}</span>{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({m.ksef_quantity} {m.ksef_unit})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={selectedWzCandByItem[mIdx] || ''} onChange={function (e) {
                        return setSelectedWzCandByItem(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[mIdx] = e.target.value, _a)));
                        });
                    }} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs max-w-xs">
                        <option value="">-- Wybierz pozycję z otwartego WZ --</option>
                        {result.unmatched_wz_candidates.map(function (cand, cIdx) { return (<option key={cIdx} value={cand.raw_name}>
                            {cand.raw_name} • {cand.wz_number} (wolne: {cand.remaining_qty} {cand.unit}
                            {cand.target_site ? ", ".concat(cand.target_site) : ''})
                          </option>); })}
                      </select>
                      <button type="button" disabled={!selectedWzCandByItem[mIdx] || linkingAliasIdx === mIdx} onClick={function () { return handleLinkAlias(mIdx, m.ksef_item_name, m.ksef_unit); }} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs cursor-pointer transition">
                        {linkingAliasIdx === mIdx ? '⏳ Łączenie...' : '🔗 Połącz i zapamiętaj'}
                      </button>
                    </div>
                  </div>);
            })}
            </div>
          </div>)}
    </div>);
}
