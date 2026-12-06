// src/components/biuro/BiuroWzModal.tsx
'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = BiuroWzModal;
var react_1 = require("react");
var document_labels_1 = require("@/lib/biuro/document-labels");
function BiuroWzModal(_a) {
    var _b, _c, _d, _e, _f, _g, _h, _j;
    var delivery = _a.delivery, sites = _a.sites, backToInvoiceLabel = _a.backToInvoiceLabel, onBackToInvoice = _a.onBackToInvoice, onClose = _a.onClose, onChangeSite = _a.onChangeSite, onApproveQuick = _a.onApproveQuick, onDelete = _a.onDelete, onOpenInvoice = _a.onOpenInvoice, onOpenOriginal = _a.onOpenOriginal;
    var hasSite = Boolean(delivery.parties.target_site_id);
    var confidenceMeta = (0, document_labels_1.getSiteConfidenceMeta)(delivery.parties.site_match_confidence, delivery.parties.site_match_method, delivery.parties.site_resolution_source);
    var sourceFile = delivery.metadata.source_file;
    var hasAudio = Boolean(((_b = delivery.driver_audit) === null || _b === void 0 ? void 0 : _b.is_physically_confirmed) || ((_c = delivery.driver_audit) === null || _c === void 0 ? void 0 : _c.driver_audio_text));
    var isSigned = Boolean((_d = delivery.manager_signature) === null || _d === void 0 ? void 0 : _d.is_signed);
    var nature = (0, document_labels_1.getDocumentNatureMeta)((_e = delivery.metadata) === null || _e === void 0 ? void 0 : _e.document_category);
    var invNos = delivery.financial_summary.ksef_matched_invoice_nos &&
        delivery.financial_summary.ksef_matched_invoice_nos.length > 0
        ? delivery.financial_summary.ksef_matched_invoice_nos
        : delivery.financial_summary.ksef_matched_invoice_no
            ? [delivery.financial_summary.ksef_matched_invoice_no]
            : [];
    return (<div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden" onClick={function (e) { return e.stopPropagation(); }}>
        {/* Nagłówek modalu */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            {onBackToInvoice && (<button type="button" onClick={onBackToInvoice} className="text-xs font-bold text-blue-700 hover:text-blue-800 cursor-pointer mb-1 inline-flex items-center gap-1">
                <span>← Wróć do faktury {backToInvoiceLabel || ''}</span>
              </button>)}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg font-black text-slate-900">
                {delivery.metadata.source_wz_id}
              </span>
              <span className={"px-2.5 py-0.5 rounded-full text-[11px] font-bold ".concat(nature.badgeClass)}>
                {nature.wzBadgeLabel}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[11px] font-semibold">
                {delivery.reconciliation_id}
              </span>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">{delivery.parties.vendor.name}</span>
              <span className="font-mono text-slate-500">NIP: {delivery.parties.vendor.nip || 'brak'}</span>
              <span className="font-mono text-slate-500">
                Data: {delivery.metadata.document_date || (delivery.metadata.created_at ? delivery.metadata.created_at.slice(0, 10) : '—')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right font-mono">
              <div className="text-base font-black text-slate-900">
                {delivery.financial_summary.total_net_wz.toFixed(2)} zł <span className="text-xs font-semibold text-slate-500">netto</span>
              </div>
              <div className="text-xs font-bold text-emerald-700">
                {delivery.financial_summary.total_gross_wz.toFixed(2)} zł brutto
              </div>
            </div>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 font-bold flex items-center justify-center cursor-pointer">
              ✕
            </button>
          </div>
        </div>

        {/* Treść modalu */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Wybór budowy PESAM */}
          <div className={"p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ".concat(hasSite ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-300')}>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Przypisana budowa (PESAM)
              </div>
              <div className="text-xs text-slate-700 mt-0.5 space-y-0.5">
                {hasSite ? (<div className="flex flex-wrap items-center gap-2">
                    <span>
                      Budowa: <b className="text-slate-900">{delivery.parties.target_site}</b>
                    </span>
                    {confidenceMeta && (<span title={confidenceMeta.tooltip} className={"px-2 py-0.5 rounded-full text-[10px] font-bold border ".concat(confidenceMeta.badgeClass)}>
                        {confidenceMeta.label}
                      </span>)}
                  </div>) : (<span className="text-amber-900 font-semibold">
                    Wymaga wskazania budowy (na WZ wykryto: {delivery.parties.target_site || 'brak dopisku'})
                  </span>)}
                {delivery.parties.site_resolution_source === 'DRIVER_VOICE_ANCHOR' && (<div className="text-[11px] font-semibold text-blue-700">
                    Przypisano z nagrania kierowcy
                  </div>)}
                {delivery.parties.site_resolution_source === 'INVOICE_SETTLED' && (<div className="text-[11px] font-semibold text-sky-700">
                    Przypisano z rozliczonej faktury
                  </div>)}
              </div>
            </div>

            {(sourceFile === null || sourceFile === void 0 ? void 0 : sourceFile.storage_path) && onOpenOriginal && (<div className="flex items-center justify-center shrink-0">
                {sourceFile.deleted_at ? (<span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-400">
                    Skany usunięto po 60 dniach
                  </span>) : (<button type="button" onClick={function () {
                    return onOpenOriginal({
                        storagePath: sourceFile.storage_path,
                        fileName: sourceFile.file_name,
                        mimeType: sourceFile.mime_type,
                        title: "WZ ".concat(delivery.metadata.source_wz_id),
                    });
                }} className="px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 shadow-xs cursor-pointer inline-flex items-center gap-1.5">
                    <span>👁️</span>
                    <span>Podgląd oryginału</span>
                  </button>)}
              </div>)}

            <select value={delivery.parties.target_site_id || ''} onChange={function (e) { return onChangeSite(delivery.reconciliation_id, e.target.value); }} className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer min-w-[220px]">
              <option value="">
                {delivery.parties.target_site
            ? "".concat(delivery.parties.target_site, " (Wykryto)")
            : '-- Wybierz budowę --'}
              </option>
              {delivery.parties.site_candidates && delivery.parties.site_candidates.length > 0 && (<optgroup label="Pasujące z dokumentu">
                  {delivery.parties.site_candidates.map(function (cand) { return (<option key={"cand-".concat(cand.id)} value={cand.id}>
                      ⭐ {cand.name} {cand.location ? "(".concat(cand.location, ")") : ''}
                    </option>); })}
                </optgroup>)}
              <optgroup label="Wszystkie budowy PESAM">
                {sites.map(function (site) { return (<option key={site.id} value={site.id}>
                    {site.name} {site.location ? "(".concat(site.location, ")") : ''}
                  </option>); })}
              </optgroup>
            </select>
          </div>

          {/* 3-kartowy pasek statusów */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Karta 1: Meldunek kierowcy */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">Meldunek kierowcy</div>
              {hasAudio ? (<div className="text-xs font-bold text-emerald-700">✓ Potwierdzono głosem</div>) : (<div className="text-xs font-semibold text-slate-600">Brak nagrania głosowego</div>)}
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {((_f = delivery.driver_audit) === null || _f === void 0 ? void 0 : _f.verdict_reason) || ((_g = delivery.driver_audit) === null || _g === void 0 ? void 0 : _g.driver_audio_text) || 'Zweryfikowano wg polityki progowej.'}
              </p>
            </div>

            {/* Karta 2: Kierownik budowy */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">Kierownik budowy</div>
              {isSigned ? (<div className="text-xs font-bold text-emerald-700">
                  ✓ Potwierdził kierownik {((_h = delivery.manager_signature) === null || _h === void 0 ? void 0 : _h.signed_by) ? "(".concat(delivery.manager_signature.signed_by, ")") : ''}
                </div>) : (<div className="space-y-2">
                  <div className="text-xs font-semibold text-amber-700">Czeka na kierownika budowy</div>
                  <button type="button" onClick={function () { return onApproveQuick(delivery.reconciliation_id); }} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer transition">
                    ✓ Zatwierdź odbiór WZ
                  </button>
                </div>)}
            </div>

            {/* Karta 3: Powiązana faktura */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">Powiązana faktura</div>
              {invNos.length > 0 ? (<div className="space-y-1.5">
                  {!hasSite ? (<div className="text-xs font-bold text-amber-700">
                      Podpięta pod fakturę (brak budowy)
                    </div>) : (<div className="text-xs font-bold text-emerald-700">
                      {delivery.financial_summary.billing_status === 'PARTIALLY_BILLED'
                    ? 'Częściowo rozliczona na FV'
                    : 'Rozliczona z fakturą'}
                    </div>)}
                  <div className="flex flex-wrap gap-1.5">
                    {invNos.map(function (no) { return (<button key={no} type="button" onClick={function () { return onOpenInvoice(no, delivery.reconciliation_id); }} className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-mono text-xs font-bold cursor-pointer transition">
                        {no} →
                      </button>); })}
                  </div>
                </div>) : (<div className="text-xs font-semibold text-blue-700">Oczekuje na fakturę KSeF</div>)}
            </div>
          </div>

          {/* Tabela pozycji dwutorowych */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700">
              Pozycje dokumentu WZ ({((_j = delivery.items) === null || _j === void 0 ? void 0 : _j.length) || 0}) — Reprezentacja dwutorowa
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[10px] uppercase font-bold">
                    <th className="p-3 w-10">Lp</th>
                    <th className="p-3">TOR 1 (RAW z hurtowni)</th>
                    <th className="p-3">Przelicznik</th>
                    <th className="p-3">TOR 2 (NORMALIZED PESAM)</th>
                    <th className="p-3 text-right">Rozliczone na FV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(delivery.items || []).map(function (it) {
            var _a;
            return (<tr key={it.lp} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono text-slate-400">{it.lp}</td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{it.raw.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {it.raw.quantity} {it.raw.unit} × {it.raw.unit_price_net.toFixed(2)} zł ={' '}
                          <b className="text-slate-800">{it.raw.total_net.toFixed(2)} zł</b>
                        </div>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-blue-700">
                        {((_a = it.conversion) === null || _a === void 0 ? void 0 : _a.formula) || '1:1'}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-emerald-900">{it.normalized.standard_name}</div>
                        <div className="font-mono text-[11px] text-emerald-700">
                          {it.normalized.quantity} {it.normalized.unit} × {it.normalized.unit_price_net.toFixed(2)} zł ={' '}
                          <b>{it.normalized.total_net.toFixed(2)} zł</b>
                        </div>
                      </td>
                      <td className="p-3 text-right font-mono text-[11px]">
                        {it.invoice_allocations && it.invoice_allocations.length > 0 ? (<div className="space-y-0.5">
                            {it.invoice_allocations.map(function (a, aIdx) { return (<div key={aIdx} className="text-blue-700 font-semibold">
                                {a.invoice_number}: {a.quantity}
                              </div>); })}
                          </div>) : (<span className="text-slate-400">0</span>)}
                      </td>
                    </tr>);
        })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Stopka modalu */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button type="button" onClick={function () { return onDelete(delivery.reconciliation_id); }} className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-xs font-bold cursor-pointer transition">
            Usuń dokument WZ
          </button>
          <button type="button" onClick={onClose} className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer transition">
            Zamknij
          </button>
        </div>
      </div>
    </div>);
}
