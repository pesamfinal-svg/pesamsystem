// src/components/biuro/BiuroDecisionMessenger.tsx
//
// Zunifikowany „Messenger Decyzji AI ↔ Człowiek” ze Split-View HD 1:1:
// - Kolejkuje wyłącznie sprawy nierozwiązane przez automat (podwyżki FV > WZ, anomalie rabatowe,
//   brak budowy w opisie KSeF, remisy / UNMATCHED po Arbitrze AI).
// - Pokazuje obok siebie w jednym oknie: Oryginał HD WZ (po lewej) oraz Oryginał HD / KSeF Faktury (po prawej).
// - Zapewnia szybkie akcje 1-klikiem z natychmiastowym kaskadowym przeliczeniem reszty faktury.

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { auth } from '@/lib/firebase/config';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { OnOpenMessageV2Response } from '@/types/biuro/knowledgeGraph.types';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import BiuroV2GraphInspector from './BiuroV2GraphInspector';

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // fallback if client auth token unavailable
  }
  return headers;
}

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
  onRefresh: () => void;
  onOpenInvoiceModal: (inv: SavedInvoiceRecord) => void;
}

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

function isImageMimeOrPath(mime?: string, path?: string): boolean {
  if (mime?.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp)$/i.test(path || '');
}

export default function BiuroDecisionMessenger({
  invoices,
  deliveries,
  sites,
  v2Enabled = false,
  onRefresh,
  onOpenInvoiceModal,
}: Props) {
  const threads = useMemo(() => {
    return invoices.filter(inv => {
      const needsSite = !inv.target_site_id && inv.overall_status !== 'SUBCONTRACTOR_SERVICE_APPROVED';
      const hasProblemStatus =
        inv.overall_status === 'PRICE_DISCREPANCY' ||
        inv.overall_status === 'PARTIAL_MATCH' ||
        inv.overall_status === 'MISSING_WZ_ITEMS' ||
        inv.billing_bucket === 'NEEDS_CLASSIFICATION';
      const hasArbiterPending = (inv.arbiter_diagnosis?.pending_decisions?.length || 0) > 0;
      return needsSite || hasProblemStatus || hasArbiterPending || Boolean(inv.requires_hitl_review);
    });
  }, [invoices]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedWzId, setSelectedWzId] = useState<string | null>(null);
  const [chosenSiteId, setChosenSiteId] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [v2Context, setV2Context] = useState<OnOpenMessageV2Response | null>(null);
  const [v2Loading, setV2Loading] = useState(false);
  const [v2Error, setV2Error] = useState<string | null>(null);
  const [showV2Inspector, setShowV2Inspector] = useState(false);
  const [monikaBrainInput, setMonikaBrainInput] = useState('');
  const [delegatedToolsUsed, setDelegatedToolsUsed] = useState<string[]>([]);

  const activeInvoice = useMemo(() => {
    if (threads.length === 0) return null;
    if (selectedKey) {
      const found = threads.find(t => (t.id || t.invoice_number) === selectedKey);
      if (found) return found;
    }
    return threads[0];
  }, [threads, selectedKey]);

  const loadV2ForActiveInvoice = useCallback(
    async (forceRefresh = false) => {
      if (!v2Enabled) {
        setV2Context(null);
        setV2Error(null);
        setV2Loading(false);
        return;
      }
      const docId = activeInvoice?.id || activeInvoice?.invoice_number;
      if (!docId) {
        setV2Context(null);
        setV2Error(null);
        return;
      }
      setV2Loading(true);
      setV2Error(null);
      if (forceRefresh) setV2Context(null);
      try {
        const headers = await getBearerHeaders();
        const res = await fetch('/api/biuro/v2/on-open-message', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sourceCollection: 'reconciled_invoices',
            sourceDocId: docId,
            forceRefresh,
          }),
        });
        const json = (await res.json()) as OnOpenMessageV2Response;
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Błąd Grafu V2 (HTTP ${res.status})`);
        }
        setV2Context(json);
      } catch (err: unknown) {
        setV2Error(err instanceof Error ? err.message : 'Nie udało się pobrać analizy Grafu V2.');
      } finally {
        setV2Loading(false);
      }
    },
    [v2Enabled, activeInvoice?.id, activeInvoice?.invoice_number]
  );

  // Wyzwalacz V2 „Na otwarcie wiadomości w Messengerze” — uruchamiany wyłącznie w trybie Silnika V2
  useEffect(() => {
    const docId = activeInvoice?.id || activeInvoice?.invoice_number;
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!v2Enabled) {
        setV2Context(null);
        setV2Error(null);
        setV2Loading(false);
        setShowV2Inspector(false);
        return;
      }
      if (!docId) {
        setV2Context(null);
        setV2Error(null);
        return;
      }
      setV2Loading(true);
      setV2Context(null);
      setV2Error(null);
      setMonikaBrainInput('');
      setDelegatedToolsUsed([]);
      try {
        const headers = await getBearerHeaders();
        const res = await fetch('/api/biuro/v2/on-open-message', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sourceCollection: 'reconciled_invoices',
            sourceDocId: docId,
          }),
        });
        const json = (await res.json()) as OnOpenMessageV2Response;
        if (!cancelled) {
          if (!res.ok || !json?.success) {
            setV2Error(json?.error || `Błąd Grafu V2 (HTTP ${res.status})`);
          } else {
            setV2Context(json);
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setV2Error(err instanceof Error ? err.message : 'Błąd połączenia z API Grafu V2.');
        }
      } finally {
        if (!cancelled) setV2Loading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [v2Enabled, activeInvoice?.id, activeInvoice?.invoice_number]);

  const handleConfirmV2BridgeOneClick = async () => {
    if (!activeInvoice || !v2Context?.nodeId || !v2Context.pendingBridgeProposals?.length) return;
    setBusyAction('V2_CONFIRM_BRIDGE');
    setFeedbackMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/v2/confirm-bridge', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          invoiceNodeId: v2Context.nodeId,
          invoiceDocId: activeInvoice.id || activeInvoice.invoice_number,
          bridges: v2Context.pendingBridgeProposals,
        }),
      });
      const json = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zatwierdzić mostka V2.');
      }
      setFeedbackMsg(`✅ ${json.message || 'Zapięto na zielono i zapisano trwały mostek w Grafie.'}`);
      setV2Context(prev => (prev ? { ...prev, pendingBridgeProposals: [] } : null));
      onRefresh();
    } catch (err: unknown) {
      setFeedbackMsg(`❌ ${err instanceof Error ? err.message : 'Błąd zatwierdzania mostka V2.'}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendInstructionToBrain = async () => {
    const docId = activeInvoice?.id || activeInvoice?.invoice_number;
    const msg = monikaBrainInput.trim();
    if (!docId || !msg) return;

    setBusyAction('V2_INSTRUCT_BRAIN');
    setFeedbackMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/v2/instruct-brain', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sourceCollection: 'reconciled_invoices',
          sourceDocId: docId,
          monikaInstruction: msg,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Mózg nie zdołał przetworzyć wskazówki.');
      }
      setDelegatedToolsUsed(Array.isArray(json.delegatedToolsLog) ? json.delegatedToolsLog : []);
      if (json.settlementResult) {
        setV2Context(prev =>
          prev
            ? {
                ...prev,
                nodeId: json.settlementResult.invoiceNodeId || prev.nodeId,
                pendingMonikaBridgeExplanationPl: json.settlementResult.humanExplanationPl,
                pendingBridgeProposals: json.settlementResult.proposedBridges || [],
              }
            : prev
        );
      }
      setMonikaBrainInput('');
    } catch (err: unknown) {
      setFeedbackMsg(`❌ ${err instanceof Error ? err.message : 'Błąd komunikacji z Mózgiem.'}`);
    } finally {
      setBusyAction(null);
    }
  };

  const candidateWzsForActive = useMemo(() => {
    if (!activeInvoice) return [];
    const linkedIds = new Set<string>();
    for (const m of activeInvoice.item_matches || []) {
      for (const d of m.matched_deliveries || []) {
        if (d.reconciliation_id) linkedIds.add(d.reconciliation_id);
      }
    }
    for (const pd of activeInvoice.arbiter_diagnosis?.pending_decisions || []) {
      if (pd.suggested_wz_id) linkedIds.add(pd.suggested_wz_id);
    }

    const sameVendor = deliveries.filter(
      d => (d.parties?.vendor?.nip || '').replace(/\D/g, '') === (activeInvoice.vendor_nip || '').replace(/\D/g, '')
    );
    return sameVendor.sort((a, b) => {
      const aL = linkedIds.has(a.reconciliation_id) ? 0 : 1;
      const bL = linkedIds.has(b.reconciliation_id) ? 0 : 1;
      return aL - bL;
    });
  }, [activeInvoice, deliveries]);

  const activeWz = useMemo(() => {
    if (candidateWzsForActive.length === 0) return null;
    if (selectedWzId) {
      const found = candidateWzsForActive.find(d => d.reconciliation_id === selectedWzId);
      if (found) return found;
    }
    return candidateWzsForActive[0];
  }, [candidateWzsForActive, selectedWzId]);

  const handleAssignSiteAndReconcile = async () => {
    if (!activeInvoice || !chosenSiteId) return;
    const site = sites.find(s => s.id === chosenSiteId);
    if (!site) return;

    setBusyAction('ASSIGN_SITE');
    setFeedbackMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          invoice_number: activeInvoice.invoice_number,
          vendor_nip: activeInvoice.vendor_nip,
          target_site_id: site.id,
          target_site: site.name,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd przypisywania budowy.');
      }
      setFeedbackMsg(
        `✅ Przypisano budowę "${site.name}" i automatycznie przeliczono rozliczenie z WZ (nowy status: ${json.overall_status || 'zaktualizowano'}).`
      );
      onRefresh();
    } catch (err: unknown) {
      setFeedbackMsg(`❌ ${err instanceof Error ? err.message : 'Błąd sieci'}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLinkSuggestedAlias = async (wzItemName: string, invoiceItemName: string, unit: string) => {
    if (!activeInvoice) return;
    setBusyAction(`ALIAS:${invoiceItemName}`);
    setFeedbackMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          invoice_number: activeInvoice.invoice_number,
          vendor_nip: activeInvoice.vendor_nip,
          link_alias: {
            vendor_nip: activeInvoice.vendor_nip,
            vendor_name: activeInvoice.vendor_name,
            wz_item_name: wzItemName,
            invoice_item_name: invoiceItemName,
            unit,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Błąd zapisu aliasu.');
      setFeedbackMsg(`✅ Zapamiętano parę "${wzItemName}" ↔ "${invoiceItemName}" i kaskadowo przeliczono fakturę.`);
      onRefresh();
    } catch (err: unknown) {
      setFeedbackMsg(`❌ ${err instanceof Error ? err.message : 'Błąd zapisu aliasu'}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReassignWzSite = async (wzId: string, targetSiteId: string, targetSiteName: string) => {
    setBusyAction(`REASSIGN:${wzId}`);
    setFeedbackMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/reconciled-deliveries', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          reconciliation_id: wzId,
          target_site_id: targetSiteId,
          target_site: targetSiteName,
          reconcile_vendor_invoices: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Błąd przepięcia WZ.');
      setFeedbackMsg(`✅ Przepięto WZ na budowę "${targetSiteName}" i kaskadowo przeliczono faktury dostawcy.`);
      onRefresh();
    } catch (err: unknown) {
      setFeedbackMsg(`❌ ${err instanceof Error ? err.message : 'Błąd przepięcia WZ'}`);
    } finally {
      setBusyAction(null);
    }
  };

  if (threads.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-200 p-10 text-center space-y-2">
        <div className="text-3xl">✅</div>
        <h3 className="text-base font-black text-emerald-900">Skrzynka decyzji jest czysta</h3>
        <p className="text-xs text-slate-500">
          Wszystkie faktury mają przypisaną budowę i nie mają nierozwiązanych sporów cenowych ani ilościowych.
        </p>
      </div>
    );
  }

  const wzPreviewUrl = buildPreviewUrl(activeWz?.metadata?.source_file);
  const fvPreviewUrl = buildPreviewUrl(activeInvoice?.source_file);
  const problemItems = (activeInvoice?.item_matches || []).filter(m => m.status !== 'AUTO_APPROVED');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
      {/* Lewa kolumna: lista wątków decyzyjnych */}
      <aside className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2 max-h-[820px] overflow-y-auto">
        <div className="px-1.5 py-1 flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
            Sprawy do decyzji ({threads.length})
          </span>
        </div>
        {threads.map(inv => {
          const key = inv.id || inv.invoice_number;
          const isSelected = activeInvoice && (activeInvoice.id || activeInvoice.invoice_number) === key;
          const hasPriceAlert = inv.overall_status === 'PRICE_DISCREPANCY';
          const missingSite = !inv.target_site_id;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelectedKey(key);
                setSelectedWzId(null);
                setChosenSiteId(inv.target_site_id || inv.suggested_site_id || '');
                setFeedbackMsg(null);
              }}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                isSelected
                  ? 'bg-blue-50/80 border-blue-400 shadow-xs'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-black text-slate-900 truncate">
                  {inv.invoice_number}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    hasPriceAlert
                      ? 'bg-rose-100 text-rose-800'
                      : missingSite
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-sky-100 text-sky-900'
                  }`}
                >
                  {hasPriceAlert ? 'Cena / Rabat' : missingSite ? 'Wybierz budowę' : 'Do spięcia'}
                </span>
              </div>
              <div className="text-[11px] font-semibold text-slate-700 truncate">
                {inv.vendor_name || inv.vendor_nip}
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                <span>{inv.target_site || 'Brak budowy'}</span>
                <span className="font-bold text-slate-800">{(inv.total_net_ksef || 0).toFixed(2)} zł</span>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Prawa kolumna: Diagnoza AI + Szybkie akcje + Split-View HD 1:1 */}
      {activeInvoice && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-4">
          {/* Nagłówek wątku + komunikat AI */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-slate-900 font-mono">
                  {activeInvoice.invoice_number}
                </h2>
                <span className="text-xs font-semibold text-slate-600">
                  {activeInvoice.vendor_name || activeInvoice.vendor_nip}
                </span>
                {activeInvoice.invoice_discount_context?.has_consistent_discount && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                    Wykryty rabat faktury: -{activeInvoice.invoice_discount_context.median_discount_pct}%
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                {activeInvoice.arbiter_diagnosis?.summary_pl ||
                  (!activeInvoice.target_site_id
                    ? 'Faktura nie zawierała nazwy budowy w opisie KSeF — wskaż budowę poniżej, a system od razu sparuje ją z WZ.'
                    : `Wykryto ${problemItems.length} pozycję(e) wymagającą decyzji (podwyżka ceny, anomalia rabatowa lub brak dopasowania).`)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {v2Enabled && (
                <button
                  type="button"
                  onClick={() => setShowV2Inspector(v => !v)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                    showV2Inspector
                      ? 'border-indigo-700 bg-indigo-700 text-white'
                      : 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900'
                  }`}
                >
                  {showV2Inspector ? '🕸️ Ukryj Nici & Metadane V2' : '🕸️ Nici & Metadane V2'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenInvoiceModal(activeInvoice)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Pełna karta faktury ↗
              </button>
            </div>
          </div>

          {feedbackMsg && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">
              {feedbackMsg}
            </div>
          )}

          {/* Karta Grafu Wiedzy V2 (widoczna wyłącznie w trybie Silnika V2) */}
          {v2Enabled && v2Loading && (
            <div className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/50 text-[11px] font-semibold text-indigo-800">
              Analizuję nitki Grafu V2 dla otwartego dokumentu...
            </div>
          )}

          {v2Enabled && !v2Loading && v2Error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
              <span className="font-semibold">⚠️ Graf V2: {v2Error}</span>
              <button
                type="button"
                onClick={() => void loadV2ForActiveInvoice(true)}
                className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-[11px] font-bold text-rose-900 cursor-pointer"
              >
                🔄 Odpal V2 ponownie
              </button>
            </div>
          )}

          {v2Enabled && !v2Loading && v2Context?.classification && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                    Graf V2 · {v2Context.classification.group}
                  </span>
                  <span className="text-[11px] font-mono text-slate-600">
                    {v2Context.candidateEdgesCount} nitek w Grafie
                    {v2Context.enrichmentPerformedNow ? ' · wzbogacono teraz' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadV2ForActiveInvoice(true)}
                    className="px-2 py-0.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-100 text-[10px] font-bold text-indigo-900 cursor-pointer"
                  >
                    🔄 Przelicz V2
                  </button>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      v2Context.classification.certainty === 'CERTAIN'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {v2Context.classification.certainty === 'CERTAIN'
                      ? 'Rozpoznano automatycznie'
                      : 'Szara strefa — wybierz 1 z 2'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-700">{v2Context.classification.evidence_summary_pl}</p>

              {v2Context.pendingMonikaBridgeExplanationPl && (
                <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-2">
                  <p className="text-xs font-medium text-slate-800 leading-relaxed">
                    {v2Context.pendingMonikaBridgeExplanationPl}
                  </p>
                  {v2Context.pendingBridgeProposals && v2Context.pendingBridgeProposals.length > 0 && (
                    <button
                      type="button"
                      disabled={busyAction === 'V2_CONFIRM_BRIDGE'}
                      onClick={handleConfirmV2BridgeOneClick}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
                    >
                      {busyAction === 'V2_CONFIRM_BRIDGE'
                        ? 'Zapisuję mostek...'
                        : 'Tak — zepnij na zielono i zapamiętaj powiązanie (1 klik)'}
                    </button>
                  )}
                </div>
              )}

              {/* Bezpośrednie pole rozmowy Moniki z Mózgiem na otwartej fakturze */}
              <div className="rounded-lg border border-indigo-200 bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-black text-indigo-950">
                    💬 Coś nadal nie gra? Napisz własnymi słowami do Mózgu (sam wyśle subagentów i przeliczy):
                  </label>
                  {delegatedToolsUsed.length > 0 && (
                    <span className="text-[10px] font-mono text-indigo-700">
                      Użyci agenci: {Array.from(new Set(delegatedToolsUsed)).join(', ')}
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={monikaBrainInput}
                    onChange={e => setMonikaBrainInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && monikaBrainInput.trim()) {
                        e.preventDefault();
                        void handleSendInstructionToBrain();
                      }
                    }}
                    placeholder="Np. 'To jest do tamtego CMR-a na 30 palet pustaków', 'Rozlicz z umową na zbrojenie'..."
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={!monikaBrainInput.trim() || busyAction === 'V2_INSTRUCT_BRAIN'}
                    onClick={handleSendInstructionToBrain}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shrink-0 cursor-pointer"
                  >
                    {busyAction === 'V2_INSTRUCT_BRAIN' ? 'Mózg pracuje...' : 'Zleć Mózgowi →'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {v2Enabled && showV2Inspector && (
            <div className="rounded-xl border border-indigo-200 bg-slate-50/40 p-3">
              <BiuroV2GraphInspector
                sourceCollection="reconciled_invoices"
                sourceDocId={activeInvoice.id || activeInvoice.invoice_number}
                isInvoice
                onV2ActionCompleted={() => {
                  void loadV2ForActiveInvoice(false);
                  onRefresh();
                }}
              />
            </div>
          )}

          {/* Szybkie przypisanie budowy przez Monikę (jeśli brak budowy na fakturze) */}
          {!activeInvoice.target_site_id && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-black text-amber-950">
                👩 Przypisz fakturę do budowy i sparuj z WZ:
              </span>
              <select
                value={chosenSiteId}
                onChange={e => setChosenSiteId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="">— Wybierz budowę —</option>
                {sites.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!chosenSiteId || busyAction === 'ASSIGN_SITE'}
                onClick={handleAssignSiteAndReconcile}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {busyAction === 'ASSIGN_SITE' ? 'Przeliczam...' : 'Przypisz i sparuj z WZ →'}
              </button>
            </div>
          )}

          {/* Lista spornych pozycji i rekomendacji 1-klik od Arbitra AI */}
          {problemItems.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Sporne pozycje ({problemItems.length})
              </div>
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {problemItems.map((m, idx) => {
                  const arbiterHint = activeInvoice.arbiter_diagnosis?.pending_decisions?.find(
                    d => d.invoice_item_name === m.ksef_item_name
                  );
                  return (
                    <div
                      key={`${m.ksef_item_name}-${idx}`}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-bold text-slate-900">
                          {m.ksef_item_name}{' '}
                          <span className="font-mono text-slate-500">
                            ({m.ksef_quantity} {m.ksef_unit} × {m.ksef_price_net.toFixed(2)} zł
                            {m.wz_price_net !== null ? ` vs WZ ${m.wz_price_net.toFixed(2)} zł` : ''})
                          </span>
                        </div>
                        <div className="text-[11px] text-rose-700 font-medium">
                          {arbiterHint?.explanation_pl || m.alert_reason}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {arbiterHint?.issue_kind === 'WRONG_SITE_WZ' &&
                          arbiterHint.suggested_wz_id &&
                          activeInvoice.target_site_id &&
                          activeInvoice.target_site && (
                            <button
                              type="button"
                              disabled={busyAction === `REASSIGN:${arbiterHint.suggested_wz_id}`}
                              onClick={() =>
                                handleReassignWzSite(
                                  arbiterHint.suggested_wz_id!,
                                  activeInvoice.target_site_id!,
                                  activeInvoice.target_site!
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Przepnij WZ {arbiterHint.suggested_wz_number} na {activeInvoice.target_site}
                            </button>
                          )}
                        {arbiterHint?.suggested_wz_item_name &&
                          arbiterHint.issue_kind !== 'PRICE_INCREASE' &&
                          arbiterHint.issue_kind !== 'WRONG_SITE_WZ' && (
                            <button
                              type="button"
                              disabled={busyAction === `ALIAS:${m.ksef_item_name}`}
                              onClick={() =>
                                handleLinkSuggestedAlias(
                                  arbiterHint.suggested_wz_item_name!,
                                  m.ksef_item_name,
                                  m.ksef_unit
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Połącz z „{arbiterHint.suggested_wz_item_name.slice(0, 22)}”
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SPLIT-VIEW HD 1:1 — WZ (lewo) ↔ FAKTURA (prawo) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 pt-1">
            {/* LEWO: Oryginał HD WZ */}
            <div className="rounded-xl border border-slate-200 overflow-hidden flex flex-col bg-slate-50">
              <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold truncate">
                  📄 WZ (Oryginał{activeWz?.metadata?.source_file?.drive_file_id ? ' HD z Drive' : ''})
                </div>
                {candidateWzsForActive.length > 0 && (
                  <select
                    value={activeWz?.reconciliation_id || ''}
                    onChange={e => setSelectedWzId(e.target.value)}
                    className="bg-slate-800 text-white text-[11px] rounded-md px-2 py-0.5 border border-slate-700 max-w-[190px]"
                  >
                    {candidateWzsForActive.map(w => (
                      <option key={w.reconciliation_id} value={w.reconciliation_id}>
                        {w.metadata.source_wz_id} ({w.parties.target_site})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="h-[420px] overflow-auto flex items-center justify-center p-2">
                {wzPreviewUrl ? (
                  isImageMimeOrPath(activeWz?.metadata?.source_file?.mime_type, activeWz?.metadata?.source_file?.storage_path) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={wzPreviewUrl} alt="Oryginał WZ" className="max-w-full max-h-full object-contain rounded shadow" />
                  ) : (
                    <iframe src={wzPreviewUrl} title="Oryginał WZ" className="w-full h-full rounded bg-white" />
                  )
                ) : (
                  <div className="text-xs text-slate-500 text-center px-4">
                    Brak podglądu oryginału WZ dla tej pozycji (wybierz inną WZ z listy powyżej lub poczekaj na dosłanie HD z telefonu).
                  </div>
                )}
              </div>
            </div>

            {/* PRAWO: Oryginał / Widok Faktury Końcowej */}
            <div className="rounded-xl border border-slate-200 overflow-hidden flex flex-col bg-slate-50">
              <div className="px-3 py-2 bg-blue-950 text-white flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold truncate">
                  🧾 Faktura {activeInvoice.invoice_number} {activeInvoice.ksef_id ? '(KSeF)' : ''}
                </div>
                {fvPreviewUrl && (
                  <a
                    href={fvPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] font-bold text-blue-200 hover:text-white underline"
                  >
                    Otwórz ↗
                  </a>
                )}
              </div>
              <div className="h-[420px] overflow-auto flex items-center justify-center p-2">
                {fvPreviewUrl ? (
                  isImageMimeOrPath(activeInvoice.source_file?.mime_type, activeInvoice.source_file?.storage_path) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fvPreviewUrl} alt="Oryginał Faktury" className="max-w-full max-h-full object-contain rounded shadow" />
                  ) : (
                    <iframe src={fvPreviewUrl} title="Oryginał Faktury" className="w-full h-full rounded bg-white" />
                  )
                ) : (
                  <div className="w-full h-full overflow-auto bg-white rounded border border-slate-200 p-3 text-xs space-y-2">
                    <div className="font-bold text-slate-800 border-b pb-1">
                      Strukturalny widok pozycji KSeF ({activeInvoice.item_matches?.length || 0} poz.)
                    </div>
                    {(activeInvoice.item_matches || []).map((it, i) => (
                      <div key={i} className="flex justify-between gap-2 border-b border-slate-100 pb-1 text-[11px]">
                        <span className="text-slate-800 truncate">{it.ksef_item_name}</span>
                        <span className="font-mono text-slate-600 shrink-0">
                          {it.ksef_quantity} {it.ksef_unit} × {it.ksef_price_net.toFixed(2)} zł
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
