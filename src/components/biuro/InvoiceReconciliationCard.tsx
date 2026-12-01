// src/components/biuro/InvoiceReconciliationCard.tsx
'use client';

import React, { useState } from 'react';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  result: KSeFMatchResult;
  sites?: SiteOption[];
}

export default function InvoiceReconciliationCard({ result, sites = [] }: Props) {
  const [statusOverride, setStatusOverride] = useState<KSeFMatchResult['overall_status'] | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(result.target_site_id || '');
  const [approvedSiteName, setApprovedSiteName] = useState<string | null>(result.target_site || null);
  const [isApproving, setIsApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const currentStatus = statusOverride || result.overall_status;

  const handleApproveDirectInvoice = async (isSubcontractor = false) => {
    setIsApproving(true);
    setApproveError(null);
    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const siteName = chosenSite
      ? chosenSite.name
      : result.target_site || (isSubcontractor ? 'Usługa Podwykonawcy (Biuro)' : 'Zakup bezpośredni (Biuro)');

    try {
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_number: result.invoice_number,
          ...(isSubcontractor
            ? { approve_subcontractor_invoice: true }
            : { approve_direct_invoice: true }),
          target_site_id: selectedSiteId || null,
          target_site: siteName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zatwierdzić faktury.');
      }
      setStatusOverride(isSubcontractor ? 'SUBCONTRACTOR_SERVICE_APPROVED' : 'DIRECT_INVOICE_APPROVED');
      setApprovedSiteName(siteName);
    } catch (err: any) {
      setApproveError(err?.message || 'Błąd połączenia z serwerem.');
    } finally {
      setIsApproving(false);
    }
  };

  const statusMeta = (() => {
    switch (currentStatus) {
      case 'FULLY_MATCHED':
        return {
          label: '✅ W pełni rozliczona z dokumentami WZ',
          bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
          badgeClass: 'bg-emerald-600 text-white',
        };
      case 'DIRECT_INVOICE_VOICE_CONFIRMED':
        return {
          label: '🎙️ Zakup bezpośredni bez WZ — automatycznie potwierdzony meldunkiem kierowcy',
          bannerClass: 'bg-emerald-50 border-emerald-400 text-emerald-950',
          badgeClass: 'bg-emerald-700 text-white',
        };
      case 'DIRECT_INVOICE_APPROVED':
        return {
          label: '✅ Zatwierdzono ręcznie jako zakup bezpośredni na fakturę (bez WZ)',
          bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
          badgeClass: 'bg-emerald-600 text-white',
        };
      case 'SUBCONTRACTOR_SERVICE_PENDING':
        return {
          label: '👷 Faktura Podwykonawcy (Usługa — nie wymaga dokumentu WZ)',
          bannerClass: 'bg-indigo-50 border-indigo-300 text-indigo-950',
          badgeClass: 'bg-indigo-600 text-white',
        };
      case 'SUBCONTRACTOR_SERVICE_APPROVED':
        return {
          label: '👷✅ Faktura Podwykonawcy zatwierdzona na budowę (bez WZ)',
          bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
          badgeClass: 'bg-emerald-600 text-white',
        };
      case 'PARTIAL_MATCH':
        return {
          label: '⚠️ Częściowe pokrycie WZ — brakuje części dostaw',
          bannerClass: 'bg-amber-50 border-amber-400 text-amber-950',
          badgeClass: 'bg-amber-600 text-white',
        };
      case 'PRICE_DISCREPANCY':
        return {
          label: '🚨 Wykryto przekroczenie tolerancji cenowej względem WZ',
          bannerClass: 'bg-rose-50 border-rose-400 text-rose-950',
          badgeClass: 'bg-rose-600 text-white',
        };
      default:
        return {
          label: '❌ Brak pasujących WZ i brak meldunku kierowcy w bazie',
          bannerClass: 'bg-rose-50 border-rose-300 text-rose-900',
          badgeClass: 'bg-rose-700 text-white',
        };
    }
  })();

  const isSubcontractor =
    currentStatus === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    currentStatus === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
    result.invoice_category === 'SUBCONTRACTOR_SERVICE';

  const hasExplicitWzRefs = (result.referenced_wz_numbers?.length || 0) > 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Nagłówek */}
      <div className={`p-5 border-b ${statusMeta.bannerClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl">🧾</span>
            <h3 className="text-base font-black">
              Rozliczenie Faktury: {result.invoice_number}
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badgeClass}`}>
              {currentStatus}
            </span>
          </div>
          <p className="text-xs font-semibold">{statusMeta.label}</p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono opacity-80">
            <span>Dostawca: {result.vendor_name || result.vendor_nip} (NIP: {result.vendor_nip})</span>
            <span>Data: {result.invoice_date}</span>
            {result.ksef_id && <span>KSeF: {result.ksef_id}</span>}
            {approvedSiteName && (
              <span className="px-2 py-0.5 bg-white/80 rounded border border-emerald-300 font-bold text-emerald-900">
                📍 Budowa: {approvedSiteName}
              </span>
            )}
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
      {result.matched_driver_note && (
        <div className="p-4 bg-emerald-50/70 border-b border-emerald-200 text-xs text-emerald-950 space-y-1">
          <div className="font-extrabold flex items-center gap-2">
            <span>🎙️</span>
            <span>Powiązany meldunek kierowcy ({result.matched_driver_note.driver_name}):</span>
          </div>
          <p className="italic font-medium bg-white/80 p-2.5 rounded-lg border border-emerald-200">
            &ldquo;{result.matched_driver_note.raw_text}&rdquo;
          </p>
        </div>
      )}

      {/* Panel decyzji HITL: dla zakupu bezpośredniego bez WZ LUB faktury podwykonawcy */}
      {(currentStatus === 'MISSING_WZ_ITEMS' || currentStatus === 'SUBCONTRACTOR_SERVICE_PENDING') && (
        <div className="p-4 bg-amber-50 border-b border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            {approveError && <p className="text-xs font-bold text-rose-700">❌ {approveError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <option value="">-- Wybierz budowę (opcjonalnie) --</option>
              {sites.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.location ? `(${s.location})` : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleApproveDirectInvoice(isSubcontractor)}
              disabled={isApproving}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
            >
              {isApproving
                ? 'Zatwierdzanie...'
                : isSubcontractor
                ? '✅ Zatwierdź fakturę usługową'
                : '✅ Zatwierdź jako zakup bezpośredni (bez WZ)'}
            </button>
          </div>
        </div>
      )}

      {/* Sekcja referencji WZ z faktury (ukryta dla usług podwykonawców) */}
      {!isSubcontractor && (
        <div className="p-5 border-b border-slate-100 bg-slate-50/70 space-y-2">
        <div className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
          {hasExplicitWzRefs
            ? '📋 Lista dokumentów WZ wskazanych na fakturze'
            : '🔎 Tryb agregacji ilościowej (faktura bez jawnej listy numerów WZ)'}
        </div>

        {hasExplicitWzRefs ? (
          <div className="flex flex-wrap gap-2">
            {(result.found_wz_numbers || []).map(wz => (
              <span
                key={`found-${wz}`}
                className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300"
              >
                ✅ {wz} (w bazie)
              </span>
            ))}
            {(result.missing_wz_numbers || []).map(wz => (
              <span
                key={`missing-${wz}`}
                className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-rose-100 text-rose-800 border border-rose-300"
              >
                ❌ {wz} (brak w bazie)
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600">
            System automatycznie sprawdził otwarte dokumenty WZ dostawcy w oknie czasowym oraz meldunki głosowe kierowców („faktura na KSeF”).
          </p>
        )}
        </div>
      )}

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
            {result.item_matches.map((item, idx) => {
              const pct = item.ksef_quantity > 0
                ? Math.min(100, Math.round((item.matched_quantity_total / item.ksef_quantity) * 100))
                : 0;

              return (
                <tr key={idx} className="hover:bg-slate-50/80 align-top">
                  <td className="p-3 font-semibold text-slate-900 max-w-xs">
                    {item.ksef_item_name}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                    {item.ksef_quantity} {item.ksef_unit}
                  </td>
                  <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                    <div className={item.matched_quantity_total > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                      {item.matched_quantity_total} {item.ksef_unit} ({pct}%)
                    </div>
                    <div className="w-24 ml-auto mt-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${pct >= 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-500' : 'bg-rose-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </td>
                  <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                    {item.missing_quantity > 0.01 ? (
                      <span className="text-rose-600">-{item.missing_quantity} {item.ksef_unit}</span>
                    ) : (
                      <span className="text-emerald-600">0</span>
                    )}
                  </td>
                  <td className="p-3 text-right font-mono whitespace-nowrap">
                    <div>FV: <b>{item.ksef_price_net.toFixed(2)} zł</b></div>
                    <div className="text-[10px] text-slate-500">
                      WZ: {item.wz_price_net !== null ? `${item.wz_price_net.toFixed(2)} zł` : '—'}
                      {item.variance_pct !== null && ` (${item.variance_pct > 0 ? '+' : ''}${item.variance_pct}%)`}
                    </div>
                  </td>
                  <td className="p-3 font-mono text-[11px]">
                    {item.matched_deliveries && item.matched_deliveries.length > 0 ? (
                      <div className="space-y-1">
                        {item.matched_deliveries.map((ref, rIdx) => (
                          <div key={rIdx} className="px-2 py-0.5 bg-slate-100 rounded border border-slate-200 inline-block mr-1">
                            {ref.wz_number}: <b>{ref.quantity} {item.ksef_unit}</b>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Brak powiązań</span>
                    )}
                  </td>
                  <td className="p-3 text-[11px] max-w-xs">
                    {item.alert_reason}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
