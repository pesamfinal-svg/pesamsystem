// src/components/biuro/BiuroSitesTreePanel.tsx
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
exports.default = BiuroSitesTreePanel;
var react_1 = require("react");
var document_labels_1 = require("@/lib/biuro/document-labels");
function BiuroSitesTreePanel(_a) {
    var _b;
    var sites = _a.sites, deliveries = _a.deliveries, invoices = _a.invoices, _c = _a.siteExpenses, siteExpenses = _c === void 0 ? [] : _c, onOpenWz = _a.onOpenWz, onOpenInvoice = _a.onOpenInvoice, onOpenOriginal = _a.onOpenOriginal;
    var _d = (0, react_1.useState)(''), siteSearch = _d[0], setSiteSearch = _d[1];
    var _e = (0, react_1.useState)(((_b = sites[0]) === null || _b === void 0 ? void 0 : _b.id) || 'UNASSIGNED'), selectedSiteKey = _e[0], setSelectedSiteKey = _e[1];
    var _f = (0, react_1.useState)({}), expandedInvoices = _f[0], setExpandedInvoices = _f[1];
    var deliveryById = (0, react_1.useMemo)(function () {
        var map = new Map();
        for (var _i = 0, deliveries_1 = deliveries; _i < deliveries_1.length; _i++) {
            var d = deliveries_1[_i];
            map.set(d.reconciliation_id, d);
        }
        return map;
    }, [deliveries]);
    // Grupowanie per siteId (lub 'UNASSIGNED')
    var siteStats = (0, react_1.useMemo)(function () {
        var _a;
        var byKey = new Map();
        var ensureBucket = function (key, name, location) {
            if (!byKey.has(key)) {
                byKey.set(key, {
                    key: key,
                    name: name,
                    location: location,
                    wzList: [],
                    invWithWz: [],
                    invDirect: [],
                    invNeedsClass: [],
                    invSub: [],
                    openWz: [],
                    expenses: [],
                    totalNet: 0,
                    needsDecisionCount: 0,
                });
            }
            return byKey.get(key);
        };
        for (var _i = 0, sites_1 = sites; _i < sites_1.length; _i++) {
            var s = sites_1[_i];
            ensureBucket(s.id, s.name, s.location);
        }
        ensureBucket('UNASSIGNED', 'Nieprzypisane / Do wyboru', 'Dokumenty bez przypisanej budowy');
        for (var _b = 0, deliveries_2 = deliveries; _b < deliveries_2.length; _b++) {
            var d = deliveries_2[_b];
            var key = d.parties.target_site_id && byKey.has(d.parties.target_site_id)
                ? d.parties.target_site_id
                : 'UNASSIGNED';
            var bucket = byKey.get(key);
            bucket.wzList.push(d);
            var hasInv = Boolean(d.financial_summary.ksef_matched_invoice_no) ||
                (((_a = d.financial_summary.ksef_matched_invoice_nos) === null || _a === void 0 ? void 0 : _a.length) || 0) > 0;
            if (!hasInv) {
                bucket.openWz.push(d);
                bucket.totalNet += d.financial_summary.total_net_wz || 0;
            }
            if (!d.parties.target_site_id)
                bucket.needsDecisionCount++;
        }
        for (var _c = 0, invoices_1 = invoices; _c < invoices_1.length; _c++) {
            var inv = invoices_1[_c];
            var rawSiteId = inv.target_site_id || inv.suggested_site_id || null;
            var key = rawSiteId && byKey.has(rawSiteId) ? rawSiteId : 'UNASSIGNED';
            var bucket = byKey.get(key);
            if ((0, document_labels_1.isSubcontractorInvoice)(inv)) {
                bucket.invSub.push(inv);
                if (inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING')
                    bucket.needsDecisionCount++;
            }
            else if ((0, document_labels_1.isWithWzInvoice)(inv)) {
                bucket.invWithWz.push(inv);
                if (inv.overall_status !== 'FULLY_MATCHED')
                    bucket.needsDecisionCount++;
            }
            else if ((0, document_labels_1.isDirectNoWzInvoice)(inv)) {
                bucket.invDirect.push(inv);
            }
            else {
                bucket.invNeedsClass.push(inv);
                bucket.needsDecisionCount++;
            }
            bucket.totalNet += inv.total_net_ksef || 0;
        }
        for (var _d = 0, siteExpenses_1 = siteExpenses; _d < siteExpenses_1.length; _d++) {
            var exp = siteExpenses_1[_d];
            var key = exp.siteId && byKey.has(exp.siteId) ? exp.siteId : 'UNASSIGNED';
            var bucket = byKey.get(key);
            bucket.expenses.push(exp);
        }
        return Array.from(byKey.values());
    }, [sites, deliveries, invoices, siteExpenses]);
    var filteredSites = (0, react_1.useMemo)(function () {
        var q = siteSearch.trim().toLowerCase();
        var list = siteStats.filter(function (s) {
            if (!q)
                return true;
            return s.name.toLowerCase().includes(q) || (s.location || '').toLowerCase().includes(q);
        });
        // UNASSIGNED zawsze na końcu
        return __spreadArray(__spreadArray([], list.filter(function (s) { return s.key !== 'UNASSIGNED'; }), true), list.filter(function (s) { return s.key === 'UNASSIGNED'; }), true);
    }, [siteStats, siteSearch]);
    var activeBucket = siteStats.find(function (s) { return s.key === selectedSiteKey; }) || filteredSites[0] || siteStats[0];
    var getLinkedDeliveriesForInvoice = function (inv) {
        var ids = new Set();
        for (var _i = 0, _a = inv.item_matches || []; _i < _a.length; _i++) {
            var m = _a[_i];
            for (var _b = 0, _c = m.matched_deliveries || []; _b < _c.length; _b++) {
                var ref = _c[_b];
                if (ref.reconciliation_id)
                    ids.add(ref.reconciliation_id);
            }
        }
        var result = [];
        for (var _d = 0, ids_1 = ids; _d < ids_1.length; _d++) {
            var id = ids_1[_d];
            var found = deliveryById.get(id);
            if (found)
                result.push(found);
        }
        if (result.length === 0) {
            for (var _e = 0, deliveries_3 = deliveries; _e < deliveries_3.length; _e++) {
                var d = deliveries_3[_e];
                var nos = d.financial_summary.ksef_matched_invoice_nos || [];
                if (d.financial_summary.ksef_matched_invoice_no === inv.invoice_number ||
                    nos.includes(inv.invoice_number)) {
                    result.push(d);
                }
            }
        }
        return result;
    };
    var sumWithWz = activeBucket
        ? activeBucket.invWithWz.reduce(function (s, i) { return s + (i.total_net_ksef || 0); }, 0)
        : 0;
    var sumDirect = activeBucket
        ? __spreadArray(__spreadArray([], activeBucket.invDirect, true), activeBucket.invSub, true).reduce(function (s, i) { return s + (i.total_net_ksef || 0); }, 0)
        : 0;
    var sumOpenWz = activeBucket
        ? activeBucket.openWz.reduce(function (s, d) { return s + (d.financial_summary.total_net_wz || 0); }, 0)
        : 0;
    return (<div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Lewa kolumna: lista budów */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 h-fit">
        <div className="text-xs font-extrabold text-slate-900">Wybierz budowę</div>
        <input type="text" value={siteSearch} onChange={function (e) { return setSiteSearch(e.target.value); }} placeholder="Szukaj budowy..." className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"/>

        <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
          {filteredSites.map(function (s) {
            var isSelected = (activeBucket === null || activeBucket === void 0 ? void 0 : activeBucket.key) === s.key;
            var totalInvCount = s.invWithWz.length + s.invDirect.length + s.invNeedsClass.length + s.invSub.length;
            var isUnassigned = s.key === 'UNASSIGNED';
            return (<button key={s.key} type="button" onClick={function () { return setSelectedSiteKey(s.key); }} className={"w-full text-left p-3 rounded-xl border transition cursor-pointer ".concat(isSelected
                    ? 'bg-blue-50/80 border-blue-300'
                    : isUnassigned
                        ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
                        : 'bg-white border-slate-200 hover:bg-slate-50')}>
                <div className="flex items-start justify-between gap-2">
                  <div className={"text-xs font-extrabold ".concat(isSelected ? 'text-blue-700' : 'text-slate-900')}>
                    {s.name}
                  </div>
                  {s.needsDecisionCount > 0 && (<span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                      {s.needsDecisionCount} do decyzji
                    </span>)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono mt-1">
                  {totalInvCount} FV · {s.wzList.length} WZ · {s.expenses.length} par./napr. · {s.totalNet.toFixed(2)} zł
                </div>
              </button>);
        })}
        </div>
      </div>

      {/* Prawa kolumna: drzewo powiązań wybranej budowy */}
      {activeBucket && (<div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 space-y-6">
          {/* Nagłówek budowy */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              {activeBucket.location && (<div className="text-[11px] font-semibold text-slate-500">{activeBucket.location}</div>)}
              <h2 className="text-lg font-black text-slate-900">{activeBucket.name}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-right font-mono">
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Faktury z WZ</div>
                <div className="text-sm font-black text-slate-900">{sumWithWz.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Faktury bez WZ / Usługi</div>
                <div className="text-sm font-black text-slate-900">{sumDirect.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Otwarte WZ</div>
                <div className="text-sm font-black text-blue-700">{sumOpenWz.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Paragony i naprawy</div>
                <div className="text-sm font-black text-amber-700">{activeBucket.expenses.length} poz.</div>
              </div>
            </div>
          </div>

          {/* Gałąź 1: Faktury z WZ */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900">
                Faktury z WZ ({activeBucket.invWithWz.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Kliknij fakturę lub podpięty dokument WZ, aby otworzyć szczegóły
              </span>
            </div>

            {activeBucket.invWithWz.length === 0 ? (<div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak faktur powiązanych z WZ na tej budowie.
              </div>) : (<div className="space-y-2.5">
                {activeBucket.invWithWz.map(function (inv) {
                    var _a;
                    var invKey = inv.id || inv.invoice_number;
                    var isOpen = (_a = expandedInvoices[invKey]) !== null && _a !== void 0 ? _a : true;
                    var linkedWzs = getLinkedDeliveriesForInvoice(inv);
                    return (<div key={invKey} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="p-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button type="button" onClick={function () {
                            return setExpandedInvoices(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[invKey] = !isOpen, _a)));
                            });
                        }} className="w-6 h-6 rounded border border-slate-300 bg-white text-slate-600 font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 mt-0.5">
                            {isOpen ? '−' : '+'}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                              <span className="text-slate-600">
                                {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                              </span>
                            </div>
                            <div className={"text-[11px] font-semibold mt-0.5 ".concat(inv.overall_status === 'MISSING_WZ_ITEMS' ? 'text-amber-700' : 'text-emerald-700')}>
                              {inv.overall_status === 'MISSING_WZ_ITEMS'
                            ? '0 WZ w systemie · oczekuje na WZ'
                            : "Pokryto z ".concat(linkedWzs.length, " dokument\u00F3w WZ \u00B7 ").concat(inv.overall_status === 'FULLY_MATCHED'
                                ? '100% zgodności ilościowej i cenowej'
                                : inv.overall_status)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right font-mono">
                            <div className="text-xs font-black text-slate-900">
                              {(inv.total_net_ksef || 0).toFixed(2)} zł
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Pokryte: {(inv.total_net_wz_matched || 0).toFixed(2)} zł
                            </div>
                          </div>
                          <button type="button" onClick={function () { return onOpenInvoice(inv); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition">
                            Otwórz fakturę
                          </button>
                        </div>
                      </div>

                      {isOpen && linkedWzs.length > 0 && (<div className="p-3 pl-8 bg-white border-t border-slate-200 space-y-2">
                          {linkedWzs.map(function (del) {
                                var _a, _b, _c, _d, _e, _f;
                                return (<div key={del.reconciliation_id} className="p-2.5 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50/40 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-slate-900">
                                    {del.metadata.source_wz_id}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {((_a = del.items) === null || _a === void 0 ? void 0 : _a.length) || 0} poz.
                                  </span>
                                  {((_b = del.manager_signature) === null || _b === void 0 ? void 0 : _b.is_signed) && (<span className="text-[11px] font-semibold text-emerald-700">
                                      ✓ Potwierdził kierownik
                                    </span>)}
                                  {(((_c = del.parties) === null || _c === void 0 ? void 0 : _c.site_resolution_source) === 'DRIVER_VOICE_ANCHOR' ||
                                        (!((_d = del.parties) === null || _d === void 0 ? void 0 : _d.site_resolution_source) && ((_e = del.driver_audit) === null || _e === void 0 ? void 0 : _e.is_physically_confirmed))) && (<span className="text-[11px] font-semibold text-blue-700">
                                      · Przypisano z nagrania kierowcy
                                    </span>)}
                                  {((_f = del.parties) === null || _f === void 0 ? void 0 : _f.site_resolution_source) === 'INVOICE_SETTLED' && (<span className="text-[11px] font-semibold text-sky-700">
                                      · Przypisano z rozliczonej faktury
                                    </span>)}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {(del.items || []).map(function (i) { return i.raw.name; }).join(', ')}
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono text-xs font-bold text-slate-800">
                                  {del.financial_summary.total_net_wz.toFixed(2)} zł
                                </span>
                                <button type="button" onClick={function () { return onOpenWz(del); }} className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition">
                                  Podgląd WZ
                                </button>
                              </div>
                            </div>);
                            })}
                        </div>)}
                    </div>);
                })}
              </div>)}
          </div>

          {/* Gałąź 2: Faktury bezpośrednie bez WZ i Usługi */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900">
                Faktury bezpośrednie bez WZ i Usługi ({activeBucket.invDirect.length + activeBucket.invSub.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Zakupy bezpośrednie kierowców oraz usługi podwykonawców
              </span>
            </div>

            {activeBucket.invDirect.length + activeBucket.invSub.length === 0 ? (<div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak faktur bezpośrednich ani usługowych na tej budowie.
              </div>) : (<div className="space-y-2">
                {__spreadArray(__spreadArray([], activeBucket.invDirect, true), activeBucket.invSub, true).map(function (inv) {
                    var _a, _b, _c;
                    return (<div key={inv.id || inv.invoice_number} className="p-3.5 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                        <span className="text-slate-700">
                          {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 font-semibold text-emerald-700 flex flex-wrap items-center gap-2">
                        <span>
                          {inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING'
                            ? 'Usługa podwykonawcy — oczekuje na zatwierdzenie'
                            : 'Zatwierdzona do kosztów budowy'}
                        </span>
                        {!(0, document_labels_1.isSubcontractorInvoice)(inv) && (<span className={((_a = inv.manager_signature) === null || _a === void 0 ? void 0 : _a.is_signed) ? 'text-emerald-700' : 'text-amber-700'}>
                            · {((_b = inv.manager_signature) === null || _b === void 0 ? void 0 : _b.is_signed) ? '✓ Potwierdził kierownik' : 'Czeka na kierownika budowy'}
                          </span>)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-xs font-black text-slate-900">
                          {(inv.total_net_ksef || 0).toFixed(2)} zł
                        </div>
                        <div className="text-[10px] text-slate-500">{((_c = inv.item_matches) === null || _c === void 0 ? void 0 : _c.length) || 0} poz.</div>
                      </div>
                      <button type="button" onClick={function () { return onOpenInvoice(inv); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition">
                        Otwórz fakturę
                      </button>
                    </div>
                  </div>);
                })}
              </div>)}
          </div>

          {/* Gałąź 2b: Do wyjaśnienia trybu (brak WZ i nagrania) */}
          {activeBucket.invNeedsClass.length > 0 && (<div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-rose-800">
                  Do wyjaśnienia trybu (brak WZ i nagrania) ({activeBucket.invNeedsClass.length})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Nieznany tryb dostawcy — wgraj WZ lub zatwierdź wyjątek bez WZ
                </span>
              </div>
              <div className="space-y-2">
                {activeBucket.invNeedsClass.map(function (inv) {
                    var _a;
                    return (<div key={inv.id || inv.invoice_number} className="p-3.5 border border-rose-200 bg-rose-50/30 rounded-xl flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                        <span className="text-slate-700">
                          {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 font-semibold text-rose-700">
                        Do wyjaśnienia trybu (brak WZ i nagrania)
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-xs font-black text-slate-900">
                          {(inv.total_net_ksef || 0).toFixed(2)} zł
                        </div>
                        <div className="text-[10px] text-slate-500">{((_a = inv.item_matches) === null || _a === void 0 ? void 0 : _a.length) || 0} poz.</div>
                      </div>
                      <button type="button" onClick={function () { return onOpenInvoice(inv); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition">
                        Otwórz fakturę
                      </button>
                    </div>
                  </div>);
                })}
              </div>
            </div>)}

          {/* Gałąź 3: Otwarte WZ oczekujące na fakturę */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900">
              Otwarte WZ oczekujące na fakturę ({activeBucket.openWz.length})
            </h3>
            {activeBucket.openWz.length === 0 ? (<div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak otwartych dokumentów WZ na tej budowie.
              </div>) : (<div className="space-y-2">
                {activeBucket.openWz.map(function (del) {
                    var _a;
                    return (<div key={del.reconciliation_id} className="p-3 border border-slate-200 rounded-xl flex items-center justify-between gap-3 hover:bg-slate-50/70">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">{del.metadata.source_wz_id}</span>
                        <span className="text-slate-600">{del.parties.vendor.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {((_a = del.items) === null || _a === void 0 ? void 0 : _a.length) || 0} poz.
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {(del.items || []).map(function (i) { return i.raw.name; }).join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {del.financial_summary.total_net_wz.toFixed(2)} zł
                      </span>
                      <button type="button" onClick={function () { return onOpenWz(del); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition">
                        Podgląd WZ
                      </button>
                    </div>
                  </div>);
                })}
              </div>)}
          </div>

          {/* Gałąź 4: Paragony i koszty napraw (site_expenses) */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h3 className="text-xs font-extrabold text-slate-900">
                🧾 Paragony i koszty napraw ({activeBucket.expenses.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Pozycje 🔧 Z WZ / Z FV rozliczają się normalnie wyżej i nie dublują sumy faktur
              </span>
            </div>

            {activeBucket.expenses.length === 0 ? (<div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak paragonów i kosztów napraw dla tej budowy.
              </div>) : (<div className="space-y-2">
                {activeBucket.expenses.map(function (exp) {
                    var _a;
                    var status = exp.approval_status || 'APPROVED';
                    var isFromDoc = exp.source_type === 'WZ_REPAIR' ||
                        exp.source_type === 'FV_REPAIR' ||
                        exp.source_type === 'KSEF_VOICE_REPAIR';
                    return (<div key={exp.id} className="p-3.5 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">{exp.title}</span>
                          <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(status === 'PENDING_CONSERVATOR'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-300')}>
                            {status === 'PENDING_CONSERVATOR'
                            ? '⏳ Oczekuje na akceptację konserwatora'
                            : status === 'REJECTED'
                                ? '❌ Odrzucone przez konserwatora'
                                : '✅ Zaakceptowane przez konserwatora'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                            {isFromDoc ? '🔧 Z WZ / Z FV' : '🧾 Paragon'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {exp.date || '-'} · {exp.vendor_name || 'Sklep ?'}
                          {exp.linked_doc_no ? " \u00B7 Dok: ".concat(exp.linked_doc_no) : ''}
                        </div>
                        {exp.notes && (<div className="text-[11px] text-slate-600 italic">
                            💬 {exp.notes}
                          </div>)}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {exp.awaiting_amount || !exp.amount
                            ? 'Oczekuje na KSeF'
                            : "".concat(Number(exp.amount).toFixed(2), " z\u0142")}
                        </span>
                        {((_a = exp.source_file) === null || _a === void 0 ? void 0 : _a.storage_path) && onOpenOriginal && (<button type="button" onClick={function () {
                                return onOpenOriginal({
                                    storagePath: exp.source_file.storage_path,
                                    fileName: exp.source_file.file_name,
                                    mimeType: exp.source_file.mime_type,
                                    title: "".concat(activeBucket.name, " \u2014 ").concat(exp.linked_doc_no || exp.title),
                                });
                            }} className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition">
                            👁️ Oryginał
                          </button>)}
                      </div>
                    </div>);
                })}
              </div>)}
          </div>
        </div>)}
    </div>);
}
