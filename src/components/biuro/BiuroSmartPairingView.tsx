// src/components/biuro/BiuroSmartPairingView.tsx
//
// Interaktywny widok Split-View (Lewa: Faktura <-> Prawa: Seria Dopasowań, podział na budowy i transport + przycisk OK)
// Osadzany bezpośrednio wewnątrz centralnego modala alertów Moniki "🚨 Sprawdź" (BiuroRecoveryModal).

'use client';

import React, { useMemo, useState } from 'react';
import { auth } from '@/lib/firebase/config';
import type {
  MonikaAlertReason,
  PairingSeriesOption,
  ReconciledDelivery,
} from '@/types/biuro/reconciledDelivery.types';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import BiuroV2GraphInspector from './BiuroV2GraphInspector';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  deliveries: ReconciledDelivery[];
  sites: SiteOption[];
  v2Enabled?: boolean;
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
  v2Enabled = false,
  actorUid,
  actorName,
  onApproved,
}: Props) {
  const [selectedInvoiceKey, setSelectedInvoiceKey] = useState<string | null>(null);
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<'PREVIEW' | 'ITEMS' | 'V2'>('ITEMS');
  const effectiveLeftTab = !v2Enabled && leftTab === 'V2' ? 'ITEMS' : leftTab;
  const [expandedWzId, setExpandedWzId] = useState<string | null>(null);
  const [confirmDirectMagazyn, setConfirmDirectMagazyn] = useState(false);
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

  const selectedDeliveriesObjects = useMemo(() => {
    const idSet = new Set(activeLinkedDeliveryIds);
    return vendorOpenDeliveries.filter(d => idSet.has(d.reconciliation_id));
  }, [activeLinkedDeliveryIds, vendorOpenDeliveries]);

  const selectedDeliveriesSumNet = useMemo(
    () =>
      Math.round(
        selectedDeliveriesObjects.reduce((s, d) => s + (d.financial_summary?.total_net_wz || 0), 0) * 100
      ) / 100,
    [selectedDeliveriesObjects]
  );

  const hasLinkedWzOrProposal =
    (activeProposal?.steps?.length || 0) > 0 ||
    activeLinkedDeliveryIds.length > 0 ||
    (activeInvoice?.item_matches || []).some(m => (m.matched_deliveries || []).length > 0);

  const activeSiteAllocations = useMemo(() => {
    if (manualDeliveryIds !== null) {
      if (selectedDeliveriesObjects.length === 0) return [];
      const totalSelected = selectedDeliveriesObjects.reduce(
        (s, d) => s + Math.max(0, d.financial_summary?.total_net_wz || 0),
        0
      );
      const bySite = new Map<
        string,
        { site_id: string | null; site_name: string; allocated_net: number; wz_numbers: string[]; items_count: number }
      >();
      for (const d of selectedDeliveriesObjects) {
        const sid = d.parties?.target_site_id || 'UNASSIGNED';
        const sname = d.parties?.target_site || 'Nieprzypisana budowa';
        const prev = bySite.get(sid) || {
          site_id: d.parties?.target_site_id || null,
          site_name: sname,
          allocated_net: 0,
          wz_numbers: [],
          items_count: 0,
        };
        prev.allocated_net += d.financial_summary?.total_net_wz || 0;
        prev.wz_numbers.push(d.metadata.source_wz_id);
        prev.items_count += d.items?.length || 0;
        bySite.set(sid, prev);
      }
      return Array.from(bySite.values()).map(entry => ({
        site_id: entry.site_id,
        site_name: entry.site_name,
        allocated_net: Math.round(entry.allocated_net * 100) / 100,
        share_pct:
          totalSelected > 0 ? Math.round((entry.allocated_net / totalSelected) * 1000) / 10 : 0,
        wz_numbers: entry.wz_numbers,
        items_count: entry.items_count,
      }));
    }
    if (activeProposal?.site_allocations && activeProposal.site_allocations.length > 0) {
      return activeProposal.site_allocations;
    }
    return activeInvoice?.site_allocations || [];
  }, [activeInvoice, activeProposal, manualDeliveryIds, selectedDeliveriesObjects]);

  const activeTransport = activeProposal?.transport_resolution || activeInvoice?.transport_resolution || null;

  const handleSelectInvoice = (inv: SavedInvoiceRecord) => {
    setSelectedInvoiceKey(inv.id || inv.invoice_number);
    setSelectedProposalId(inv.pairing_proposals?.[0]?.id || null);
    setManualDeliveryIds(null);
    setExpandedWzId(null);
    setConfirmDirectMagazyn(false);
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
    if (next.length > 0) setConfirmDirectMagazyn(false);
  };

  const handleApproveOk = async () => {
    if (!activeInvoice) return;
    if (!hasLinkedWzOrProposal && !confirmDirectMagazyn) {
      setFeedback(
        v2Enabled
          ? '⚠️ Wybierz przynajmniej jeden kwit WZ po prawej (albo zaznacz potwierdzenie księgowania bez WZ), albo przejdź na zakładkę „Metadane & Nici V2”.'
          : '⚠️ Wybierz przynajmniej jeden kwit WZ po prawej (albo zaznacz potwierdzenie księgowania bez WZ).'
      );
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      try {
        const token = await auth.currentUser?.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // fallback if auth token not ready
      }
      const chosenSiteObj = sites.find(s => s.id === transportSiteId);
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          invoice_number: activeInvoice.invoice_number,
          vendor_nip: activeInvoice.vendor_nip,
          approve_pairing_series: {
            proposal_id: manualDeliveryIds === null ? activeProposal?.id || null : null,
            selected_delivery_ids: manualDeliveryIds !== null ? manualDeliveryIds : undefined,
            confirm_direct_magazyn: !hasLinkedWzOrProposal && confirmDirectMagazyn,
            allow_partial_close_to_magazyn: confirmDirectMagazyn,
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
      setConfirmDirectMagazyn(false);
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
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setLeftTab('ITEMS')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      effectiveLeftTab === 'ITEMS' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    Pozycje ({activeInvoice.item_matches?.length || 0})
                  </button>
                  {fvPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('PREVIEW')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        effectiveLeftTab === 'PREVIEW' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      Skan / PDF
                    </button>
                  )}
                  {v2Enabled && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('V2')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        effectiveLeftTab === 'V2' ? 'bg-indigo-700 text-white' : 'text-indigo-800 hover:bg-indigo-50'
                      }`}
                    >
                      🕸️ Metadane & Nici V2
                    </button>
                  )}
                </div>
              </div>

              {effectiveLeftTab === 'V2' && v2Enabled ? (
                <div className="flex-1 overflow-y-auto pr-1">
                  <BiuroV2GraphInspector
                    sourceCollection="reconciled_invoices"
                    sourceDocId={activeInvoice.id || activeInvoice.invoice_number}
                    isInvoice
                    onV2ActionCompleted={onApproved}
                  />
                </div>
              ) : effectiveLeftTab === 'PREVIEW' && fvPreviewUrl ? (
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
              <div
                className={`rounded-xl border p-3 space-y-2 ${
                  !hasLinkedWzOrProposal
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-emerald-200 bg-emerald-50/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">
                    🏗️ Rozdział kosztu faktury na budowy
                  </span>
                  <span className="font-mono text-xs font-black text-slate-900">
                    Faktura: {(activeInvoice.total_net_ksef || 0).toFixed(2)} zł · Wybrane WZ: {selectedDeliveriesSumNet.toFixed(2)} zł
                  </span>
                </div>

                {!hasLinkedWzOrProposal ? (
                  <div className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-amber-950 space-y-1">
                    <div className="font-black">
                      ⚠️ Brak dopasowanych dokumentów WZ — faktura nie może być bezmyślnie zamknięta jako rozliczona na Magazyn.
                    </div>
                    <p className="text-[11px] text-slate-700">
                      Zaznacz poniżej powiązane WZ ({vendorOpenDeliveries.length} dostępne) albo przełącz zakładkę po lewej na{' '}
                      <strong>„🕸️ Metadane &amp; Nici V2”</strong>, aby uruchomić Mózg V2 i zobaczyć wszystkie nici powiązań.
                    </p>
                  </div>
                ) : activeSiteAllocations.length === 0 ? (
                  <div className="text-xs text-slate-600">
                    Wybrano WZ ({selectedDeliveriesObjects.length} szt.), kliknij OK aby przeliczyć dopasowanie pozycji.
                  </div>
                ) : (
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
                              : `${alloc.items_count} poz. (bez WZ)`}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div className="font-black text-slate-900">{alloc.allocated_net.toFixed(2)} zł</div>
                          <div className="text-[10px] text-emerald-700 font-bold">{alloc.share_pct}%</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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

              {/* Dopasowane / dostępne dokumenty wydania dostawcy (możliwość ręcznej korekty ptaszkami i podglądu pozycji!) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-800">
                    📦 Powiązane kwity wydania / rezerwacje dostawcy ({activeLinkedDeliveryIds.length} wybrane)
                  </span>
                  {v2Enabled && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('V2')}
                      className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Sprawdź w Grafie V2 ↗
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {vendorOpenDeliveries.map(d => {
                    const checked = activeLinkedDeliveryIds.includes(d.reconciliation_id);
                    const isExpanded = expandedWzId === d.reconciliation_id;
                    const wzScanUrl = buildPreviewUrl(d.metadata?.source_file);
                    return (
                      <div
                        key={d.reconciliation_id}
                        className={`rounded-lg border transition ${
                          checked ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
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
                                {d.parties.target_site} · {(d.metadata.document_date || d.metadata.created_at).slice(0, 10)} ·{' '}
                                {d.items?.length || 0} poz.
                              </div>
                            </div>
                          </label>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-slate-700">
                              {(d.financial_summary.total_net_wz || 0).toFixed(2)} zł
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedWzId(prev => (prev === d.reconciliation_id ? null : d.reconciliation_id))
                              }
                              className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              {isExpanded ? 'Zwiń ▴' : 'Pozycje ▾'}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-slate-200 bg-white/90 px-3 py-2 space-y-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                              <span>Pozycje z kwitu {d.metadata.source_wz_id}:</span>
                              {wzScanUrl && (
                                <a
                                  href={wzScanUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-bold text-blue-700 hover:underline"
                                >
                                  Otwórz skan WZ ↗
                                </a>
                              )}
                            </div>
                            {(d.items || []).map(it => (
                              <div
                                key={`${d.reconciliation_id}-it-${it.lp}`}
                                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-b-0"
                              >
                                <span className="text-slate-800 truncate">
                                  {it.lp}. {it.raw?.name || it.normalized?.standard_name || 'Pozycja'}
                                </span>
                                <span className="font-mono text-slate-600 shrink-0">
                                  {it.raw?.quantity ?? it.normalized?.quantity ?? 0}{' '}
                                  {it.raw?.unit || it.normalized?.unit || 'szt'} ×{' '}
                                  {(it.raw?.unit_price_net ?? 0).toFixed(2)} zł ={' '}
                                  <strong>{(it.raw?.total_net ?? 0).toFixed(2)} zł</strong>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {vendorOpenDeliveries.length === 0 && (
                    <div className="text-xs text-slate-500 py-2">Brak dokumentów wydania tego dostawcy w bazie.</div>
                  )}
                </div>
              </div>

              {!hasLinkedWzOrProposal && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmDirectMagazyn}
                    onChange={e => setConfirmDirectMagazyn(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400"
                  />
                  <span>
                    <strong>Potwierdzam zaksięgowanie całości ({(activeInvoice.total_net_ksef || 0).toFixed(2)} zł) bez powiązanego WZ</strong>{' '}
                    (np. towar bezpośrednio na Magazyn lub brak kwitu WZ).
                  </span>
                </label>
              )}

              {/* Główny przycisk zatwierdzania OK */}
              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={
                    submitting ||
                    (!hasLinkedWzOrProposal && !confirmDirectMagazyn) ||
                    (transportMode === 'ASSIGNED_TO_SITE' && Boolean(activeTransport) && !transportSiteId)
                  }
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
