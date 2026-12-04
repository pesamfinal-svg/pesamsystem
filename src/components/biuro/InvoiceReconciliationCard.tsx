// src/components/biuro/InvoiceReconciliationCard.tsx
'use client';

import React, { useState } from 'react';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { getDocumentNatureMeta, getInvoiceStatusMeta, getSiteConfidenceMeta } from '@/lib/biuro/document-labels';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  result: KSeFMatchResult;
  sites?: SiteOption[];
  onUpdated?: () => void;
}

export default function InvoiceReconciliationCard({ result, sites = [], onUpdated }: Props) {
  const [statusOverride, setStatusOverride] = useState<KSeFMatchResult['overall_status'] | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(
    result.target_site_id || result.suggested_site_id || ''
  );
  const [approvedSiteName, setApprovedSiteName] = useState<string | null>(result.target_site || null);
  const [isApproving, setIsApproving] = useState(false);
  const [rememberVendorAsDirect, setRememberVendorAsDirect] = useState(false);
  const [isSigningManager, setIsSigningManager] = useState(false);
  const [managerSigOverride, setManagerSigOverride] = useState<KSeFMatchResult['manager_signature'] | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [selectedWzCandByItem, setSelectedWzCandByItem] = useState<Record<number, string>>({});
  const [linkingAliasIdx, setLinkingAliasIdx] = useState<number | null>(null);
  const [aliasMessage, setAliasMessage] = useState<string | null>(null);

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
            : result.billing_bucket === 'WITH_WZ'
            ? {
                mark_as_direct_exception: true,
                remember_vendor_as_direct: rememberVendorAsDirect,
              }
            : {
                approve_direct_invoice: true,
                remember_vendor_as_direct: rememberVendorAsDirect,
              }),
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
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setApproveError(err?.message || 'Błąd połączenia z serwerem.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleManagerSign = async () => {
    setIsSigningManager(true);
    setApproveError(null);
    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const siteName = chosenSite ? chosenSite.name : approvedSiteName || result.target_site || undefined;
    try {
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_number: result.invoice_number,
          approve_manager_invoice: true,
          signed_by: 'Kierownik Budowy',
          ...(selectedSiteId ? { target_site_id: selectedSiteId } : {}),
          ...(siteName ? { target_site: siteName } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać podpisu kierownika.');
      }
      setManagerSigOverride(
        json.manager_signature || {
          is_signed: true,
          signed_at: new Date().toISOString(),
          signed_by: 'Kierownik Budowy',
        }
      );
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setApproveError(err?.message || 'Błąd połączenia z serwerem.');
    } finally {
      setIsSigningManager(false);
    }
  };

  const handleLinkAlias = async (itemIdx: number, invoiceItemName: string, unit: string) => {
    const wzRawName = selectedWzCandByItem[itemIdx];
    if (!wzRawName) return;
    setLinkingAliasIdx(itemIdx);
    setAliasMessage(null);
    setApproveError(null);
    try {
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_number: result.invoice_number,
          link_alias: {
            vendor_nip: result.vendor_nip,
            vendor_name: result.vendor_name,
            wz_item_name: wzRawName,
            invoice_item_name: invoiceItemName,
            unit,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać powiązania aliasu.');
      }
      setAliasMessage(`✅ Zapamiętano alias: "${wzRawName}" ↔ "${invoiceItemName}" i przeliczono fakturę.`);
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setApproveError(err?.message || 'Błąd zapisu aliasu.');
    } finally {
      setLinkingAliasIdx(null);
    }
  };

  const statusMeta = getInvoiceStatusMeta(currentStatus, result.billing_bucket);
  const effectiveManagerSig = managerSigOverride || result.manager_signature;
  const isDirectInvoice =
    currentStatus === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
    currentStatus === 'DIRECT_INVOICE_APPROVED' ||
    result.billing_bucket === 'DIRECT_NO_WZ';

  const isSubcontractor =
    currentStatus === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    currentStatus === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
    result.invoice_category === 'SUBCONTRACTOR_SERVICE';

  const natureMeta = getDocumentNatureMeta(isSubcontractor ? 'SUBCONTRACTOR_SERVICE' : (result.invoice_category || 'MATERIAL_PURCHASE'));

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
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${natureMeta.badgeClass}`}>
              {natureMeta.invoiceBadgeLabel}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badgeClass}`}>
              {statusMeta.shortLabel}
            </span>
          </div>
          <p className="text-xs font-semibold">{statusMeta.bannerLabel}</p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono opacity-80">
            <span>Dostawca: {result.vendor_name || result.vendor_nip} (NIP: {result.vendor_nip})</span>
            <span>Data: {result.invoice_date}</span>
            {result.ksef_id && <span>KSeF: {result.ksef_id}</span>}
            {approvedSiteName && (
              <span className="px-2 py-0.5 bg-white/80 rounded border border-emerald-300 font-bold text-emerald-900 inline-flex items-center gap-1.5">
                <span>📍 Budowa: {approvedSiteName}</span>
                {(() => {
                  const cm = getSiteConfidenceMeta(
                    result.site_match_confidence,
                    result.site_match_method
                  );
                  return cm ? (
                    <span
                      title={cm.tooltip}
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold border ${cm.badgeClass}`}
                    >
                      {cm.label}
                    </span>
                  ) : null;
                })()}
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
            {!result.target_site_id && result.suggested_site_id && selectedSiteId === result.suggested_site_id && (
              <p className="text-[11px] font-bold text-emerald-800">
                💡 Podpowiedziano z dokumentu ({result.target_site_hint || result.suggested_site_name})
              </p>
            )}
            {!isSubcontractor && (
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-950 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={rememberVendorAsDirect}
                  onChange={(e) => setRememberVendorAsDirect(e.target.checked)}
                  className="rounded border-amber-400"
                />
                <span>Zapamiętaj tego dostawcę jako zakup bezpośredni (bez WZ)</span>
              </label>
            )}
            {approveError && <p className="text-xs font-bold text-rose-700">❌ {approveError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <option value="">-- Wybierz budowę (opcjonalnie) --</option>
              {result.site_candidates && result.site_candidates.length > 1 && (
                <optgroup label="Sugerowane z dokumentu">
                  {result.site_candidates.map(cand => (
                    <option key={`sug-${cand.id}`} value={cand.id}>
                      ⭐ {cand.name} {cand.location ? `(${cand.location})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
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
                : result.billing_bucket === 'WITH_WZ'
                ? 'Bez WZ (wyjątek)'
                : '✅ Zatwierdź jako zakup bezpośredni (bez WZ)'}
            </button>
          </div>
        </div>
      )}

      {/* Potwierdzenie kierownika budowy dla faktury bezpośredniej (bez WZ) */}
      {isDirectInvoice && !isSubcontractor && (
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-slate-800">
              Potwierdzenie kierownika budowy (zakup bezpośredni bez WZ)
            </div>
            {effectiveManagerSig?.is_signed ? (
              <div className="text-xs font-bold text-emerald-700">
                ✓ Potwierdził kierownik{' '}
                {effectiveManagerSig.signed_by ? `(${effectiveManagerSig.signed_by})` : ''}
                {effectiveManagerSig.signed_at
                  ? ` · ${new Date(effectiveManagerSig.signed_at).toLocaleString('pl-PL')}`
                  : ''}
              </div>
            ) : (
              <div className="text-xs font-semibold text-amber-700">
                Czeka na kierownika budowy
              </div>
            )}
          </div>
          {!effectiveManagerSig?.is_signed && (
            <button
              type="button"
              disabled={isSigningManager}
              onClick={handleManagerSign}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer shrink-0"
            >
              {isSigningManager ? 'Zapisywanie...' : '✓ Potwierdź odbiór (Kierownik)'}
            </button>
          )}
        </div>
      )}

      {/* Baner Trybu 2 (Weryfikacja krzyżowa N-do-M) */}
      {result.reconciliation_mode === 'TIER2_FALLBACK_BALANCE' && (
        <div className="p-4 border-b border-sky-200 bg-sky-50/80 text-sky-950 text-xs flex items-start gap-2.5">
          <span className="text-base">🧮</span>
          <div>
            <div className="font-extrabold">
              Weryfikacja krzyżowa Tryb 2 (N-do-M saldo per pozycja)
            </div>
            <p className="text-sky-900 mt-0.5">
              {result.tier2_summary_note ||
                `Tryb 1 zgłosił status "${result.tier1_initial_status || 'PARTIAL_MATCH'}", ale Tryb 2 sprawdził pozostałe wolne salda na dokumentach WZ dostawcy i przeliczył rozliczenie.`}
            </p>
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

      {/* Bilans zbiorczy pozycji u dostawcy */}
      {result.vendor_balance_snapshot && result.vendor_balance_snapshot.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-2">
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
                {result.vendor_balance_snapshot.map((b, bIdx) => (
                  <tr key={bIdx}>
                    <td className="p-2 font-sans font-semibold text-slate-800">{b.item_name}</td>
                    <td className="p-2 text-right">{b.total_wz_qty} {b.unit}</td>
                    <td className="p-2 text-right text-blue-700 font-bold">{b.total_invoiced_qty} {b.unit}</td>
                    <td className="p-2 text-right font-bold">
                      <span className={b.remaining_wz_qty > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        {b.remaining_wz_qty} {b.unit}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Panel łączenia różnego nazewnictwa (aaa na WZ <-> aaab na FV) */}
      {!isSubcontractor &&
        result.unmatched_wz_candidates &&
        result.unmatched_wz_candidates.length > 0 &&
        result.item_matches.some(m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH') && (
          <div className="p-4 border-t border-amber-200 bg-amber-50/60 space-y-3">
            <div>
              <div className="text-xs font-extrabold text-amber-950">
                🔗 Połącz niedopasowane pozycje z otwartych WZ dostawcy (zapamięta alias dla przyszłych faktur)
              </div>
              <p className="text-[11px] text-amber-900">
                Jeśli hurtownia użyła innej nazwy na fakturze niż na WZ (np. „aaa” na WZ i „aaab” na FV), wskaż pasującą pozycję z WZ i kliknij Połącz.
              </p>
            </div>
            {aliasMessage && (
              <div className="p-2.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold">
                {aliasMessage}
              </div>
            )}
            <div className="space-y-2">
              {result.item_matches.map((m, mIdx) => {
                if (m.status !== 'UNMATCHED' && m.status !== 'PARTIAL_MATCH' && m.status !== 'UNIT_MISMATCH') {
                  return null;
                }
                return (
                  <div
                    key={mIdx}
                    className="p-3 bg-white border border-amber-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs"
                  >
                    <div className="font-semibold text-slate-900">
                      FV: <span className="text-rose-700">{m.ksef_item_name}</span>{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({m.ksef_quantity} {m.ksef_unit})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedWzCandByItem[mIdx] || ''}
                        onChange={(e) =>
                          setSelectedWzCandByItem(prev => ({ ...prev, [mIdx]: e.target.value }))
                        }
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs max-w-xs"
                      >
                        <option value="">-- Wybierz pozycję z otwartego WZ --</option>
                        {result.unmatched_wz_candidates!.map((cand, cIdx) => (
                          <option key={cIdx} value={cand.raw_name}>
                            {cand.raw_name} • {cand.wz_number} (wolne: {cand.remaining_qty} {cand.unit}
                            {cand.target_site ? `, ${cand.target_site}` : ''})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!selectedWzCandByItem[mIdx] || linkingAliasIdx === mIdx}
                        onClick={() => handleLinkAlias(mIdx, m.ksef_item_name, m.ksef_unit)}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs cursor-pointer transition"
                      >
                        {linkingAliasIdx === mIdx ? '⏳ Łączenie...' : '🔗 Połącz i zapamiętaj'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
    </div>
  );
}
