// src/components/biuro/BiuroInvoicesPanel.tsx
'use client';
"use strict";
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
exports.default = BiuroInvoicesPanel;
var react_1 = require("react");
var document_labels_1 = require("@/lib/biuro/document-labels");
function BiuroInvoicesPanel(_a) {
    var _this = this;
    var invoices = _a.invoices, onRefresh = _a.onRefresh, onOpenInvoice = _a.onOpenInvoice, onOpenOriginal = _a.onOpenOriginal, onGoToUpload = _a.onGoToUpload;
    var _b = (0, react_1.useState)('ALL'), segment = _b[0], setSegment = _b[1];
    var _c = (0, react_1.useState)(false), onlyNeedsDecision = _c[0], setOnlyNeedsDecision = _c[1];
    var _d = (0, react_1.useState)(''), search = _d[0], setSearch = _d[1];
    var _e = (0, react_1.useState)(false), recalculating = _e[0], setRecalculating = _e[1];
    var _f = (0, react_1.useState)(null), markingDirectNo = _f[0], setMarkingDirectNo = _f[1];
    var needsDecision = function (inv) {
        return inv.overall_status === 'PARTIAL_MATCH' ||
            inv.overall_status === 'PRICE_DISCREPANCY' ||
            inv.overall_status === 'MISSING_WZ_ITEMS' ||
            inv.billing_bucket === 'NEEDS_CLASSIFICATION' ||
            inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING';
    };
    var countDirect = (0, react_1.useMemo)(function () { return invoices.filter(document_labels_1.isDirectNoWzInvoice).length; }, [invoices]);
    var countWithWz = (0, react_1.useMemo)(function () { return invoices.filter(document_labels_1.isWithWzInvoice).length; }, [invoices]);
    var countNeedsClass = (0, react_1.useMemo)(function () { return invoices.filter(document_labels_1.isNeedsClassificationInvoice).length; }, [invoices]);
    var countSub = (0, react_1.useMemo)(function () { return invoices.filter(document_labels_1.isSubcontractorInvoice).length; }, [invoices]);
    var countDecision = (0, react_1.useMemo)(function () { return invoices.filter(needsDecision).length; }, [invoices]);
    var filtered = (0, react_1.useMemo)(function () {
        var q = search.trim().toLowerCase();
        return invoices.filter(function (inv) {
            if (segment === 'DIRECT_KSEF' && !(0, document_labels_1.isDirectNoWzInvoice)(inv))
                return false;
            if (segment === 'WITH_WZ' && !(0, document_labels_1.isWithWzInvoice)(inv))
                return false;
            if (segment === 'NEEDS_CLASSIFICATION' && !(0, document_labels_1.isNeedsClassificationInvoice)(inv))
                return false;
            if (segment === 'SUBCONTRACTOR' && !(0, document_labels_1.isSubcontractorInvoice)(inv))
                return false;
            if (onlyNeedsDecision && !needsDecision(inv))
                return false;
            if (q) {
                var hay = "".concat(inv.invoice_number, " ").concat(inv.vendor_name || '', " ").concat(inv.vendor_nip || '', " ").concat(inv.target_site || '').toLowerCase();
                if (!hay.includes(q))
                    return false;
            }
            return true;
        });
    }, [invoices, segment, onlyNeedsDecision, search]);
    var handleMarkDirectException = function (inv, e) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.stopPropagation();
                    setMarkingDirectNo(inv.invoice_number);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, , 3, 4]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                invoice_number: inv.invoice_number,
                                mark_as_direct_exception: true,
                            }),
                        })];
                case 2:
                    _a.sent();
                    onRefresh();
                    return [3 /*break*/, 4];
                case 3:
                    setMarkingDirectNo(null);
                    return [7 /*endfinally*/];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handleDelete = function (id, e) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.stopPropagation();
                    if (!confirm('Usunąć tę fakturę z listy rozliczeń?'))
                        return [2 /*return*/];
                    return [4 /*yield*/, fetch("/api/biuro/reconciled-invoices?id=".concat(encodeURIComponent(id)), { method: 'DELETE' })];
                case 1:
                    _a.sent();
                    onRefresh();
                    return [2 /*return*/];
            }
        });
    }); };
    var handleRecalculate = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setRecalculating(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, , 3, 4]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices', { method: 'POST' })];
                case 2:
                    _a.sent();
                    onRefresh();
                    return [3 /*break*/, 4];
                case 3:
                    setRecalculating(false);
                    return [7 /*endfinally*/];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    return (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Pasek górny */}
      <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          <button type="button" onClick={function () { return setSegment('ALL'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(segment === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
            Wszystkie ({invoices.length})
          </button>
          <button type="button" onClick={function () { return setSegment('DIRECT_KSEF'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(segment === 'DIRECT_KSEF' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
            Faktury bez WZ ({countDirect})
          </button>
          <button type="button" onClick={function () { return setSegment('WITH_WZ'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(segment === 'WITH_WZ' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
            Faktury z WZ ({countWithWz})
          </button>
          <button type="button" onClick={function () { return setSegment('NEEDS_CLASSIFICATION'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(segment === 'NEEDS_CLASSIFICATION' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
            Do wyjaśnienia ({countNeedsClass})
          </button>
          <button type="button" onClick={function () { return setSegment('SUBCONTRACTOR'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(segment === 'SUBCONTRACTOR' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
            Usługowe / Podwykonawcy ({countSub})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={function () { return setOnlyNeedsDecision(function (v) { return !v; }); }} className={"px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ".concat(onlyNeedsDecision
            ? 'bg-amber-50 border-amber-300 text-amber-900'
            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50')}>
            Tylko do decyzji ({countDecision})
          </button>

          <input type="text" value={search} onChange={function (e) { return setSearch(e.target.value); }} placeholder="Szukaj nr FV lub dostawcy..." className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-52 outline-none focus:ring-2 focus:ring-blue-500"/>

          <button type="button" disabled={recalculating} onClick={handleRecalculate} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white cursor-pointer transition">
            {recalculating ? 'Przeliczanie...' : 'Przelicz z WZ'}
          </button>

          <button type="button" onClick={onRefresh} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition">
            Odśwież
          </button>
        </div>
      </div>

      {/* Tabela faktur */}
      {filtered.length === 0 ? (<div className="p-10 text-center text-xs text-slate-500 space-y-1">
          <div className="font-bold text-slate-700 text-sm">Brak faktur spełniających kryteria</div>
          <p>Zmień filtr lub wgraj dokument w zakładce „Wgraj dokumenty”.</p>
        </div>) : (<div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[10px] uppercase font-bold">
                <th className="p-3.5">Numer faktury</th>
                <th className="p-3.5">Dostawca</th>
                <th className="p-3.5">Budowa</th>
                <th className="p-3.5">Powiązane WZ / Potwierdzenie</th>
                <th className="p-3.5 text-right">Kwota netto</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Akcja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(function (inv) {
                var _a, _b, _c;
                var key = inv.id || inv.invoice_number;
                var statusMeta = (0, document_labels_1.getInvoiceStatusMeta)(inv.overall_status, inv.billing_bucket);
                var sub = (0, document_labels_1.isSubcontractorInvoice)(inv);
                var direct = (0, document_labels_1.isDirectNoWzInvoice)(inv);
                var withWz = (0, document_labels_1.isWithWzInvoice)(inv);
                var needsClass = (0, document_labels_1.isNeedsClassificationInvoice)(inv);
                var isWaitingForWz = withWz && inv.overall_status === 'MISSING_WZ_ITEMS';
                var linkedWzs = Array.from(new Set((inv.item_matches || [])
                    .flatMap(function (m) { return (m.matched_deliveries || []).map(function (d) { return d.wz_number; }); })
                    .filter(Boolean)));
                return (<tr key={key} onClick={function () { return onOpenInvoice(inv); }} className="hover:bg-slate-50/80 cursor-pointer transition align-top">
                    <td className="p-3.5">
                      <div className="font-mono font-black text-blue-700">{inv.invoice_number}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {inv.invoice_date} {inv.ksef_id ? '· KSeF' : ''}
                      </div>
                    </td>

                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900 max-w-[230px] truncate">
                        {inv.vendor_name || inv.vendor_nip}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        NIP: {inv.vendor_nip || 'brak'} · {((_a = inv.item_matches) === null || _a === void 0 ? void 0 : _a.length) || 0} poz.
                      </div>
                    </td>

                    <td className="p-3.5">
                      {inv.target_site ? (<div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800">{inv.target_site}</span>
                          {(function () {
                            var cm = (0, document_labels_1.getSiteConfidenceMeta)(inv.site_match_confidence, inv.site_match_method);
                            return cm ? (<span title={cm.tooltip} className={"px-1.5 py-0.5 rounded-full text-[10px] font-bold border ".concat(cm.badgeClass)}>
                                {cm.label}
                              </span>) : null;
                        })()}
                        </div>) : (<span className="text-amber-700 font-semibold">Do wyboru</span>)}
                    </td>

                    <td className="p-3.5 text-[11px]">
                      {sub ? (<span className="text-indigo-700 font-semibold">Usługa podwykonawcy (bez WZ)</span>) : direct ? (<div className="space-y-0.5">
                          {inv.matched_driver_note ? (<div className="text-emerald-700 font-semibold">
                              ✓ Meldunek: {inv.matched_driver_note.driver_name}
                            </div>) : (<div className="text-slate-500">Brak meldunku kierowcy</div>)}
                          {((_b = inv.manager_signature) === null || _b === void 0 ? void 0 : _b.is_signed) ? (<div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? " (".concat(inv.manager_signature.signed_by, ")") : ''}
                            </div>) : (<div className="text-amber-700">Czeka na kierownika budowy</div>)}
                        </div>) : needsClass ? (<div className="text-rose-700 font-semibold">
                          Do wyjaśnienia trybu (brak WZ i nagrania)
                        </div>) : linkedWzs.length > 0 ? (<div className="font-mono text-slate-700">
                          {linkedWzs.slice(0, 3).join(', ')}
                          {linkedWzs.length > 3 ? " (+".concat(linkedWzs.length - 3, ")") : ''}
                        </div>) : (<span className="text-amber-700 font-semibold">0 WZ w systemie · oczekuje na WZ</span>)}
                    </td>

                    <td className="p-3.5 text-right font-mono">
                      <div className="font-bold text-slate-900">
                        {(inv.total_net_ksef || 0).toFixed(2)} zł
                      </div>
                      {inv.reconciliation_mode === 'TIER2_FALLBACK_BALANCE' && (<div className="text-[10px] text-sky-700 font-semibold">Tryb 2 (N-do-M)</div>)}
                    </td>

                    <td className="p-3.5">
                      <span className={"inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-bold ".concat(statusMeta.pillClass)}>
                        {statusMeta.shortLabel}
                      </span>
                    </td>

                    <td className="p-3.5 text-right" onClick={function (e) { return e.stopPropagation(); }}>
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {((_c = inv.source_file) === null || _c === void 0 ? void 0 : _c.storage_path) && !inv.source_file.deleted_at && onOpenOriginal && (<button type="button" onClick={function (e) {
                            e.stopPropagation();
                            onOpenOriginal({
                                storagePath: inv.source_file.storage_path,
                                fileName: inv.source_file.file_name,
                                mimeType: inv.source_file.mime_type,
                                title: "Faktura ".concat(inv.invoice_number),
                            });
                        }} className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg text-[11px] font-bold text-blue-700 cursor-pointer transition" title="Podgląd oryginalnego pliku">
                            👁️ Oryginał
                          </button>)}
                        {(isWaitingForWz || needsClass) && onGoToUpload && (<button type="button" onClick={onGoToUpload} className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg text-[11px] font-bold text-amber-900 cursor-pointer transition">
                            Wgraj WZ
                          </button>)}
                        {needsClass && (<button type="button" disabled={markingDirectNo === inv.invoice_number} onClick={function (e) { return handleMarkDirectException(inv, e); }} className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 border border-emerald-300 rounded-lg text-[11px] font-bold text-emerald-800 cursor-pointer transition">
                            {markingDirectNo === inv.invoice_number ? 'Zapisywanie...' : 'Bez WZ (wyjątek)'}
                          </button>)}
                        <button type="button" onClick={function () { return onOpenInvoice(inv); }} className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition">
                          Otwórz
                        </button>
                        {inv.id && (<button type="button" onClick={function (e) { return handleDelete(inv.id, e); }} title="Usuń fakturę" className="px-2 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer transition">
                            ✕
                          </button>)}
                      </div>
                    </td>
                  </tr>);
            })}
            </tbody>
          </table>
        </div>)}
    </div>);
}
