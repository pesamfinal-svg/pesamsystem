// src/components/biuro/BiuroSmartPairingView.tsx
//
// Interaktywny widok Split-View (Lewa: Faktura <-> Prawa: Seria Dopasowań, podział na budowy i transport + przycisk OK)
// Osadzany bezpośrednio wewnątrz centralnego modala alertów Moniki "🚨 Sprawdź" (BiuroRecoveryModal).

'use client';

import React, { useMemo, useState } from 'react';
import type {
  MonikaAlertReason,
  PairingSeriesOption,
  ReconciledDelivery,
} from '@/types/biuro/reconciledDelivery.types';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  deliveries: ReconciledDelivery[];
  sites: SiteOption[];
  actorUid?: string | null;
  actorName?: string | null;
  onApproved: () => void | Promise<void>;
}

const ALERT_BADGE: Record<MonikaAlertReason, { label: string; cls: string }> = {
  MULTI_SITE_SPLIT: {
    label: '🔀 Faktura zbiorcza (wiele budów)',
    cls: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  DISCOUNT_OVER_20_PCT: {
    label: '🏷️ Rabat > 20% (do potwierdzenia)',
    cls: 'bg-amber-100 text-amber-950 border-amber-300',
  },
  TRANSPORT_DECISION: {
    label: '🚚 Transport (wybierz rozliczenie)',
    cls: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  PRE_INVOICE_DOC_MATCHED: {
    label: '📋 Spięto z rezerwacją / kwitem wydania',
    cls: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  PRICE_INCREASE: {
    label: '🚨 Wyższa cena na FV niż na WZ',
    cls: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  PARTIAL_OR_AMBIGUOUS: {
    label: '🧩 Wymaga dopasowania pozycji',
    cls: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  RESHUFFLED_GLOBAL_SERIES: {
    label: '🔄 Globalne przetasowanie bez strat',
    cls: 'bg-violet-100 text-violet-900 border-violet-300',
  },
};

function buildPreviewUrl(sf?: { storage_path?: string; drive_file_id?: string | null; deleted_at?: string } | null): string | null {
  if (!sf) return null;
  if (sf.drive_file_id) {
    return `/api/biuro/document-preview?driveFileId=${encodeURIComponent(sf.drive_file_id)}${
      sf.storage_path ? `&path=${encodeURIComponent(sf.storage_path)}` : ''
    }`;
  }
  if (sf.storage_path && !sf.deleted_at) {
    return `/api/biuro/document-preview?path=${encodeURIComponent(sf.storage_path)}`;
  }
  return null;
}

function isImagePath(mime?: string, path?: string): boolean {
  if (mime?.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp)$/i.test(path || '');
}

export default function BiuroSmartPairingView({
  invoices,
  deliveries,
  sites,
  actorUid,
  actorName,
  onApproved,
}: Props) {
  const [selectedInvoiceKey, setSelectedInvoiceKey] = useState<string | null>(null);
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<'PREVIEW' | 'ITEMS'>('ITEMS');
  const [transportMode, setTransportMode] = useState<'PROPORTIONAL_SPLIT' | 'ASSIGNED_TO_SITE'>('PROPORTIONAL_SPLIT');
  const [transportSiteId, setTransportSiteId] = useState<string>('');
  const [manualDeliveryIds, setManualDeliveryIds] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeInvoice = useMemo(() => {
    if (invoices.length === 0) return null;
    if (selectedInvoiceKey) {
      const found = invoices.find(inv => (inv.id || inv.invoice_number) === selectedInvoiceKey);
      if (found) return found;
    }
    return invoices[0];
  }, [invoices, selectedInvoiceKey]);

  const proposals: PairingSeriesOption[] = useMemo(
    () => activeInvoice?.pairing_proposals || [],
    [activeInvoice]
  );

  const activeProposal = useMemo(() => {
    if (proposals.length === 0) return null;
    if (selectedProposalId) {
      const found = proposals.find(p => p.id === selectedProposalId);
      if (found) return found;
    }
    return proposals[0];
  }, [proposals, selectedProposalId]);

  const vendorOpenDeliveries = useMemo(() => {
    if (!activeInvoice) return [];
    const nip = (activeInvoice.vendor_nip || '').replace(/\D/g, '');
    return deliveries.filter(d => {
      const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
      if (nip && dNip && dNip !== nip) return false;
      return true;
    });
  }, [activeInvoice, deliveries]);

  const activeLinkedDeliveryIds = useMemo(() => {
    if (manualDeliveryIds !== null) return manualDeliveryIds;
    if (activeProposal) {
      return Array.from(
        new Set(
          activeProposal.steps.flatMap(s => s.matched_deliveries.map(md => md.reconciliation_id))
        )
      );
    }
    return Array.from(
      new Set(
        (activeInvoice?.item_matches || []).flatMap(m =>
          (m.matched_deliveries || []).map(md => md.reconciliation_id)
        )
      )
    );
  }, [activeInvoice, activeProposal, manualDeliveryIds]);

  const activeSiteAllocations = useMemo(() => {
    if (activeProposal?.site_allocations && activeProposal.site_allocations.length > 0) {
      return activeProposal.site_allocations;
    }
    return activeInvoice?.site_allocations || [];
  }, [activeInvoice, activeProposal]);

  const activeTransport = activeProposal?.transport_resolution || activeInvoice?.transport_resolution || null;

  const handleSelectInvoice = (inv: SavedInvoiceRecord) => {
    setSelectedInvoiceKey(inv.id || inv.invoice_number);
    setSelectedProposalId(inv.pairing_proposals?.[0]?.id || null);
    setManualDeliveryIds(null);
    setTransportMode(
      inv.transport_resolution?.mode === 'ASSIGNED_TO_SITE' ? 'ASSIGNED_TO_SITE' : 'PROPORTIONAL_SPLIT'
    );
    setTransportSiteId(inv.transport_resolution?.target_site_id || '');
    setFeedback(null);
  };

  const toggleManualDelivery = (recId: string) => {
    const base = activeLinkedDeliveryIds;
    const exists = base.includes(recId);
    const next = exists ? base.filter(id => id !== recId) : [...base, recId];
    setManualDeliveryIds(next);
  };

  const handleApproveOk = async () => {
    if (!activeInvoice) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const chosenSiteObj = sites.find(s => s.id === transportSiteId);
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_number: activeInvoice.invoice_number,
          vendor_nip: activeInvoice.vendor_nip,
          approve_pairing_series: {
            proposal_id: manualDeliveryIds === null ? activeProposal?.id || null : null,
            selected_delivery_ids: manualDeliveryIds !== null ? manualDeliveryIds : undefined,
            transport_mode: activeTransport ? transportMode : undefined,
            transport_site_id:
              activeTransport && transportMode === 'ASSIGNED_TO_SITE' ? transportSiteId || null : null,
            transport_site_name:
              activeTransport && transportMode === 'ASSIGNED_TO_SITE'
                ? chosenSiteObj?.name || null
                : null,
            approved_by_name: actorName || 'Biuro',
            approved_by_uid: actorUid || null,
          },
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zatwierdzić serii dopasowań.');
      }
      setFeedback(`✅ Zatwierdzono parowanie i podział kosztów dla faktury ${activeInvoice.invoice_number}.`);
      setManualDeliveryIds(null);
      await Promise.resolve(onApproved());
    } catch (err: unknown) {
      setFeedback(`❌ ${err instanceof Error ? err.message : 'Błąd zapisu.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (invoices.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
        <div className="text-3xl">✅</div>
        <div className="text-sm font-black text-slate-900">Brak faktur wymagających potwierdzenia parowania</div>
        <p className="text-xs text-slate-500 max-w-md">
          Gdy pojawi się faktura zbiorcza obejmująca kilka budów, rabat powyżej 20%, nietypowy transport lub spięcie z dokumentem rezerwacji, pojawi się tutaj z gotową propozycją do kliknięcia OK.
        </p>
      </div>
    );
  }

  const fvPreviewUrl = buildPreviewUrl(activeInvoice?.source_file);

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
      {/* Pasek lewy: lista faktur w alercie parowania */}
      <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 overflow-y-auto p-3 space-y-2 max-h-56 lg:max-h-none">
        <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-1">
          Do potwierdzenia ({invoices.length})
        </div>
        {invoices.map(inv => {
          const key = inv.id || inv.invoice_number;
          const isSelected = activeInvoice && (activeInvoice.id || activeInvoice.invoice_number) === key;
          const reasons = inv.monika_alert_reasons || [];
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectInvoice(inv)}
              className={`w-full text-left rounded-xl border p-3 space-y-1.5 transition cursor-pointer ${
                isSelected
                  ? 'border-blue-600 bg-white shadow-sm ring-2 ring-blue-100'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-black text-slate-900 truncate">
                  {inv.invoice_number}
                </span>
                <span className="font-mono text-xs font-bold text-emerald-700 shrink-0">
                  {(inv.total_net_ksef || 0).toFixed(2)} zł
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700 truncate">
                {inv.vendor_name || inv.vendor_nip}
              </div>
              <div className="flex flex-wrap gap-1">
                {reasons.slice(0, 3).map(r => {
                  const meta = ALERT_BADGE[r];
                  return (
                    <span
                      key={r}
                      className={`px-1.5 py-0.5 rounded-full border text-[10px] font-bold ${meta?.cls || 'bg-slate-100 text-slate-700'}`}
                    >
                      {meta?.label || r}
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Główny Split-View: LEWO (Faktura) ↔ PRAWO (Seria Dopasowań + Podział na budowy + OK) */}
      {activeInvoice && (
        <div className="lg:col-span-9 flex flex-col min-h-0 bg-white">
          {feedback && (
            <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800">
              {feedback}
            </div>
          )}

          <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-slate-200 overflow-y-auto">
            {/* LEWA STRONA: FAKTURA */}
            <div className="p-4 flex flex-col gap-3 min-h-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 font-mono">
                    🧾 Faktura {activeInvoice.invoice_number}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeInvoice.vendor_name || activeInvoice.vendor_nip} · {activeInvoice.invoice_date} ·{' '}
                    <strong className="text-slate-900">{(activeInvoice.total_net_ksef || 0).toFixed(2)} zł netto</strong>
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setLeftTab('ITEMS')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      leftTab === 'ITEMS' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    Pozycje ({activeInvoice.item_matches?.length || 0})
                  </button>
                  {fvPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('PREVIEW')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        leftTab === 'PREVIEW' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      Skan / PDF
                    </button>
                  )}
                </div>
              </div>

              {leftTab === 'PREVIEW' && fvPreviewUrl ? (
                <div className="flex-1 min-h-[380px] rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center p-2">
                  {isImagePath(activeInvoice.source_file?.mime_type, activeInvoice.source_file?.storage_path) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fvPreviewUrl}
                      alt="Podgląd faktury"
                      className="max-w-full max-h-[460px] object-contain rounded"
                    />
                  ) : (
                    <iframe src={fvPreviewUrl} title="Podgląd faktury PDF" className="w-full h-[460px] bg-white rounded" />
                  )}
                </div>
              ) : (
                <div className="space-y-2 overflow-y-auto pr-1">
                  {(activeInvoice.item_matches || []).map((m, idx) => {
                    const stepInfo = activeProposal?.steps.find(s => s.invoice_item_index === idx);
                    const discPct = typeof m.variance_pct === 'number' && m.variance_pct < 0 ? Math.abs(m.variance_pct) : 0;
                    const over20 = discPct > 20;
                    return (
                      <div
                        key={`${m.ksef_item_name}-${idx}`}
                        className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                          m.status === 'HITL_PRICE_ALERT'
                            ? 'border-rose-300 bg-rose-50/60'
                            : over20
                            ? 'border-amber-300 bg-amber-50/50'
                            : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {idx + 1}. {m.ksef_item_name}
                          </span>
                          <span className="font-mono font-black text-slate-800 shrink-0">
                            {(m.ksef_total_net || 0).toFixed(2)} zł
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-mono">
                          <span>
                            {m.ksef_quantity} {m.ksef_unit} × {m.ksef_price_net.toFixed(2)} zł
                          </span>
                          {m.wz_price_net !== null && (
                            <span className="text-slate-500">
                              (WZ/Kwit: {m.wz_price_net.toFixed(2)} zł
                              {discPct > 0 ? `, rabat -${discPct.toFixed(1)}%` : ''})
                            </span>
                          )}
                          {over20 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-sans font-bold text-[10px]">
                              Rabat &gt; 20%
                            </span>
                          )}
                        </div>
                        {stepInfo?.web_search_proof && (
                          <div className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1">
                            <strong>🔍 Google Search:</strong> {stepInfo.web_search_proof}
                          </div>
                        )}
                        {m.matched_deliveries.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {m.matched_deliveries.map((md, rIdx) => (
                              <span
                                key={`${md.reconciliation_id}-${md.lp}-${rIdx}`}
                                className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-semibold"
                              >
                                ↔ {md.wz_number} ({md.site_name || 'Budowa'} · {md.quantity} {m.ksef_unit})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* PRAWA STRONA: SERIA DOPASOWAŃ + PODZIAŁ NA BUDOWY + TRANSPORT + OK */}
            <div className="p-4 flex flex-col gap-3.5 overflow-y-auto">
              {/* Podsumowanie Orkiestratora i przełącznik wariantów A / B */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-blue-950">
                    🤖 Propozycja Orkiestratora Rozliczeń
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {activeInvoice.orchestrator_trace?.used_web_search && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-bold">
                        🔍 Użyto Google Search
                      </span>
                    )}
                    {activeInvoice.orchestrator_trace?.used_python_sandbox && (
                      <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-900 text-[10px] font-bold">
                        🐍 Użyto Python Solvera
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-800">
                  {activeProposal?.rationale_pl ||
                    activeInvoice.orchestrator_trace?.summary_pl ||
                    'System przygotował dopasowanie dokumentów wydania i podział kosztów na budowy. Sprawdź poniżej i zatwierdź kliknięciem OK.'}
                </p>

                {proposals.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {proposals.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProposalId(p.id);
                          setManualDeliveryIds(null);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                          activeProposal?.id === p.id
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
                        }`}
                      >
                        {p.label} ({p.coverage_pct}%)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Podział kwotowy faktury na budowy (site_allocations) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-950">
                    🏗️ Rozdział kosztu faktury na budowy
                  </span>
                  <span className="font-mono text-xs font-black text-emerald-900">
                    Razem: {(activeInvoice.total_net_ksef || 0).toFixed(2)} zł netto
                  </span>
                </div>
                <div className="space-y-1.5">
                  {activeSiteAllocations.map((alloc, i) => (
                    <div
                      key={`${alloc.site_id || 'UNASSIGNED'}-${i}`}
                      className="rounded-lg border border-emerald-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{alloc.site_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {alloc.wz_numbers.length > 0
                            ? `Dokumenty: ${alloc.wz_numbers.join(', ')}`
                            : `${alloc.items_count} poz.`}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div className="font-black text-slate-900">{alloc.allocated_net.toFixed(2)} zł</div>
                        <div className="text-[10px] text-emerald-700 font-bold">{alloc.share_pct}%</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rozliczenie transportu (jeśli występuje) */}
              {activeTransport && activeTransport.amount_net > 0 && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 space-y-2">
                  <div className="text-xs font-black text-sky-950">
                    🚚 Transport na fakturze ({activeTransport.amount_net.toFixed(2)} zł netto)
                  </div>
                  <p className="text-[11px] text-sky-900">{activeTransport.explanation_pl}</p>
                  {activeTransport.mode !== 'MATCHED_ON_DELIVERY' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name={`transport-${activeInvoice.invoice_number}`}
                          checked={transportMode === 'PROPORTIONAL_SPLIT'}
                          onChange={() => setTransportMode('PROPORTIONAL_SPLIT')}
                        />
                        Podziel proporcjonalnie na budowy
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name={`transport-${activeInvoice.invoice_number}`}
                          checked={transportMode === 'ASSIGNED_TO_SITE'}
                          onChange={() => setTransportMode('ASSIGNED_TO_SITE')}
                        />
                        Wrzuć na 1 budowę:
                      </label>
                      {transportMode === 'ASSIGNED_TO_SITE' && (
                        <select
                          value={transportSiteId}
                          onChange={e => setTransportSiteId(e.target.value)}
                          className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                        >
                          <option value="">— Wybierz budowę —</option>
                          {sites.map(s => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Dopasowane / dostępne dokumenty wydania dostawcy (możliwość ręcznej korekty ptaszkami) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                <div className="text-xs font-black text-slate-800">
                  📦 Powiązane kwity wydania / rezerwacje dostawcy ({activeLinkedDeliveryIds.length} wybrane)
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {vendorOpenDeliveries.map(d => {
                    const checked = activeLinkedDeliveryIds.includes(d.reconciliation_id);
                    return (
                      <label
                        key={d.reconciliation_id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition ${
                          checked ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManualDelivery(d.reconciliation_id)}
                            className="rounded border-slate-300"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900 truncate">
                              {d.metadata.source_wz_id}
                              {d.metadata.raw_document_title ? ` (${d.metadata.raw_document_title})` : ''}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {d.parties.target_site} · {(d.metadata.document_date || d.metadata.created_at).slice(0, 10)}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-slate-700 shrink-0">
                          {(d.financial_summary.total_net_wz || 0).toFixed(2)} zł
                        </span>
                      </label>
                    );
                  })}
                  {vendorOpenDeliveries.length === 0 && (
                    <div className="text-xs text-slate-500 py-2">Brak dokumentów wydania tego dostawcy w bazie.</div>
                  )}
                </div>
              </div>

              {/* Główny przycisk zatwierdzania OK */}
              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting || (transportMode === 'ASSIGNED_TO_SITE' && Boolean(activeTransport) && !transportSiteId)}
                  onClick={() => void handleApproveOk()}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-sm cursor-pointer transition"
                >
                  {submitting
                    ? 'Zapisuję parowanie i rozdział kosztów...'
                    : '✅ Zatwierdź parowanie i rozdziel na budowy (OK)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
