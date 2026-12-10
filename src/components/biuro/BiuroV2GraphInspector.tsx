// src/components/biuro/BiuroV2GraphInspector.tsx
//
// Inspektor Metadanych 6-Gałęziowych i Nitek Powiązań V2 dla pojedynczego klikniętego dokumentu:
// - Pozwala jednym kliknięciem odpalić maszynę V2 na wybranym dokumencie (korzysta z istniejącego zdjęcia/PDF i zapisu w bazie)
// - Pokazuje czytelnie Nici Powiązań oraz PO CZYM LECĄ (nr WZ, GTIN, mostek, sztuki/ilości, wymiar, cena/rabat, semantyka 256d)
// - Pokazuje pełne 6-gałęziowe metadane dokumentu: Mapę Przestrzenną, Wiersz 0, sekcje 2-kolumnowe, pozycje i wolne salda.

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { auth } from '@/lib/firebase/config';
import type {
  BiuroGraphEdge,
  BiuroGraphNode,
  EnrichmentSourceCollection,
  GraphEdgeKind,
  V2InvoiceSettlementResult,
} from '@/types/biuro/knowledgeGraph.types';

interface PeerItemSummary {
  lp: number;
  raw_name: string;
  quantity: number;
  unit: string;
  unit_price_net: number | null;
  total_net: number | null;
  remaining_raw_qty: number;
  dimensions_normalized: string | null;
  gtin: string | null;
}

interface PeerSummary {
  node_id: string;
  source_collection: EnrichmentSourceCollection;
  source_doc_id: string;
  document_number: string | null;
  accounting_group: BiuroGraphNode['accounting_group'];
  billing_status: BiuroGraphNode['billing_status'];
  site_name: string | null;
  vendor_name: string | null;
  printed_total_net: number | null;
  items_by_lp: Record<number, PeerItemSummary>;
}

interface DocumentGraphResponse {
  success: boolean;
  existsInGraph: boolean;
  enrichedNow?: boolean;
  bootstrappedPeersCount?: number;
  durationMs?: number;
  diagnostics?: {
    vendorNodesCount: number;
    openTargetPeersCount: number;
    openTargetDocNumbers: string[];
  } | null;
  node: BiuroGraphNode | null;
  edges: BiuroGraphEdge[];
  peersById: Record<string, PeerSummary>;
  lastSettlementProposal: V2InvoiceSettlementResult | null;
  error?: string;
}

interface Props {
  sourceCollection: EnrichmentSourceCollection;
  sourceDocId: string;
  isInvoice?: boolean;
  onV2ActionCompleted?: () => void | Promise<void>;
  onOpenPeerDoc?: (peerCollection: EnrichmentSourceCollection, peerDocId: string) => void;
}

const EDGE_KIND_META: Record<
  GraphEdgeKind,
  { label: string; reasonDetail: string; badgeCls: string }
> = {
  EXACT_WZ_OR_DOC_REF: {
    label: '🔗 Po numerze WZ / dokumentu',
    reasonDetail: 'Numer dokumentu z nagłówka/referencji faktury zgadza się 1:1',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  GTIN_EXACT_MATCH: {
    label: '🏷️ Po kodzie EAN / GTIN (1:1)',
    reasonDetail: 'Zwalidowany kod kreskowy EAN/GTIN jest identyczny na obu dokumentach',
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  LEARNED_EMBEDDING_BRIDGE: {
    label: '🌉 Po zapamiętanym mostku Biura',
    reasonDetail: 'Trwały mostek zatwierdzony wcześniej przez Biuro (różne nazwy tego samego towaru/usługi)',
    badgeCls: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  CONTRACT_SCOPE_AND_AMOUNT: {
    label: '📜 Po umowie i limicie kwotowym',
    reasonDetail: 'Dopasowanie do Umowy / Zlecenia kontrahenta (zakres + dostępny limit netto)',
    badgeCls: 'bg-violet-100 text-violet-900 border-violet-300',
  },
  QTY_DIM_DISCOUNT_MATCH: {
    label: '📦 Po ilości/sztukach + wymiarze + cenie',
    reasonDetail: 'Zgodna ilość/sztuki, wymiar geometryczny i relacja cenowa FV ≤ WZ',
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  VECTOR_SIMILARITY_CANDIDATE: {
    label: '🧠 Po dopasowaniu semantycznym (256d)',
    reasonDetail: 'Wysokie podobieństwo znaczenia nazw w przestrzeni wektorowej',
    badgeCls: 'bg-amber-100 text-amber-950 border-amber-300',
  },
};

const GROUP_LABEL: Record<BiuroGraphNode['accounting_group'], string> = {
  WZ_DELIVERY: 'Wydanie WZ',
  RESERVATION_PRE_DOC: 'Rezerwacja / Zamówienie przed fakturą',
  CONTRACT_AGREEMENT: 'Umowa / Zlecenie',
  FINAL_INVOICE_FOR_WZ: 'Faktura końcowa do WZ',
  DIRECT_INVOICE_NO_WZ: 'Faktura bezpośrednia (bez WZ)',
  PAPER_INVOICE_FROM_FIELD: 'Faktura papierowa z budowy',
  FISCAL_RECEIPT: 'Paragon fiskalny',
};

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // fallback without token if client auth not ready
  }
  return headers;
}

export default function BiuroV2GraphInspector({
  sourceCollection,
  sourceDocId,
  isInvoice = false,
  onV2ActionCompleted,
  onOpenPeerDoc,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [runningMode, setRunningMode] = useState<'V2' | 'REOCR' | 'BRAIN' | 'INSTRUCT' | 'CONFIRM' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [data, setData] = useState<DocumentGraphResponse | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'THREADS' | 'METADATA' | 'JSON'>('THREADS');
  const [brainInstruction, setBrainInstruction] = useState('');

  const fetchGraphState = useCallback(
    async (opts?: { runV2?: boolean; forceReocrFromPhoto?: boolean; runBrain?: boolean }) => {
      if (!sourceDocId) return;
      if (opts?.runBrain) setRunningMode('BRAIN');
      else if (opts?.forceReocrFromPhoto) setRunningMode('REOCR');
      else if (opts?.runV2) setRunningMode('V2');
      else setLoading(true);
      setError(null);
      if (opts?.runV2 || opts?.forceReocrFromPhoto || opts?.runBrain) setStatusMessage(null);

      try {
        const headers = await getBearerHeaders();
        const res = await fetch('/api/biuro/v2/document-graph', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sourceCollection,
            sourceDocId,
            runV2: Boolean(opts?.runV2),
            forceReocrFromPhoto: Boolean(opts?.forceReocrFromPhoto),
            runBrain: Boolean(opts?.runBrain),
          }),
        });
        const json = (await res.json()) as DocumentGraphResponse;
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Błąd odczytu Grafu V2.');
        }
        setData(json);
        if (opts?.runV2 || opts?.forceReocrFromPhoto || opts?.runBrain) {
          const peerInfo =
            json.bootstrappedPeersCount && json.bootstrappedPeersCount > 0
              ? ` Dociągnięto ${json.bootstrappedPeersCount} powiązanych dokumentów.`
              : '';
          const timeInfo =
            typeof json.durationMs === 'number'
              ? ` (${(json.durationMs / 1000).toFixed(1)} s)`
              : '';
          setStatusMessage(
            `✅ Maszyna V2 przeliczyła dokument${timeInfo}. Znaleziono ${json.edges.length} nitek powiązań.${peerInfo}`
          );
          if (onV2ActionCompleted) {
            await Promise.resolve(onV2ActionCompleted());
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Błąd komunikacji z silnikiem V2.');
      } finally {
        setLoading(false);
        setRunningMode(null);
      }
    },
    [sourceCollection, sourceDocId, onV2ActionCompleted]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setData(null);
      setError(null);
      setStatusMessage(null);
      void fetchGraphState();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchGraphState]);

  const handleInstructBrain = async () => {
    const msg = brainInstruction.trim();
    if (!msg || !sourceDocId) return;
    setRunningMode('INSTRUCT');
    setError(null);
    setStatusMessage(null);
    try {
      const headers = await getBearerHeaders();
      const targetCol =
        sourceCollection === 'biuro_recovery_queue' ? 'biuro_recovery_queue' : 'reconciled_invoices';
      const res = await fetch('/api/biuro/v2/instruct-brain', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sourceCollection: targetCol,
          sourceDocId: data?.node?.origin_and_file?.source_doc_id || sourceDocId,
          monikaInstruction: msg,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Mózg nie wykonał polecenia.');
      }
      setBrainInstruction('');
      setStatusMessage('✅ Mózg V2 przeanalizował wskazówkę i zaktualizował propozycję.');
      await fetchGraphState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd komunikacji z Mózgiem V2.');
    } finally {
      setRunningMode(null);
    }
  };

  const handleConfirmBridge = async () => {
    const proposal = data?.lastSettlementProposal;
    if (!proposal?.proposedBridges?.length || !data?.node) return;
    setRunningMode('CONFIRM');
    setError(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/biuro/v2/confirm-bridge', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          invoiceNodeId: data.node.node_id,
          invoiceDocId: data.node.origin_and_file.source_doc_id,
          bridges: proposal.proposedBridges,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zatwierdzić mostka V2.');
      }
      setStatusMessage(`✅ ${json.message || 'Zapięto na zielono.'}`);
      await fetchGraphState();
      if (onV2ActionCompleted) {
        await Promise.resolve(onV2ActionCompleted());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd zapisu mostka V2.');
    } finally {
      setRunningMode(null);
    }
  };

  const node = data?.node || null;
  const edges = data?.edges || [];
  const peersById = data?.peersById || {};
  const proposal = data?.lastSettlementProposal || null;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/30 p-4 space-y-3.5">
      {/* Górny pasek narzędzi V2 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-indigo-200/70 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-indigo-700 text-white text-[10px] font-black uppercase">
              V2 · Graf Wiedzy
            </span>
            {node ? (
              <>
                <span className="text-xs font-black text-slate-900">
                  {GROUP_LABEL[node.accounting_group] || node.accounting_group}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    node.billing_status === 'FULLY_BILLED'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : node.billing_status === 'PARTIALLY_BILLED'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {node.billing_status}
                </span>
              </>
            ) : (
              <span className="text-xs font-bold text-slate-600">
                {loading ? 'Sprawdzam Graf V2...' : 'Dokument nie przeszedł jeszcze przez maszynę V2'}
              </span>
            )}
          </div>
          {node?.accounting_classification?.evidence_summary_pl && (
            <p className="text-[11px] text-slate-600 mt-1">
              {node.accounting_classification.evidence_summary_pl}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || runningMode !== null}
            onClick={() => void fetchGraphState({ runV2: true })}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-xs cursor-pointer transition"
          >
            {runningMode === 'V2'
              ? '⏳ Przeliczam V2 i nici...'
              : node
              ? '🔄 Przelicz Nici V2 (z danych)'
              : '🧠 Odpal V2 na tym dokumencie'}
          </button>

          {isInvoice && (
            <button
              type="button"
              disabled={loading || runningMode !== null}
              onClick={() => void fetchGraphState({ runV2: true, runBrain: true })}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black shadow-xs cursor-pointer transition"
            >
              {runningMode === 'BRAIN'
                ? '🤖 Mózg V2 analizuje nici...'
                : '🤖 Uruchom Mózg V2 (Plan & Rozliczenie)'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
          ❌ {error}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
          {statusMessage}
        </div>
      )}

      {/* Wynik Mózgu V2 dla faktury */}
      {proposal && (
        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-900">
              🤖 Werdykt Mózgu V2 ({proposal.brainModelUsed}
              {proposal.escalatedToCarbon ? ' → Eskalacja' : ''})
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                proposal.status === 'AUTO_CLOSED_GREEN'
                  ? 'bg-emerald-100 text-emerald-900'
                  : proposal.status === 'BLOCKED_PRICE_INCREASE'
                  ? 'bg-rose-100 text-rose-900'
                  : proposal.status === 'NEEDS_ONE_CLICK_MESSENGER'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {proposal.status}
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">{proposal.humanExplanationPl}</p>
          {proposal.delegatedToolsLog && proposal.delegatedToolsLog.length > 0 && (
            <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 px-2.5 py-2 space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wide text-indigo-800">
                🧭 Plan i kroki wykonane przez Mózga ({proposal.delegatedToolsLog.length}):
              </div>
              <ul className="space-y-0.5 text-[11px] font-mono text-slate-700">
                {proposal.delegatedToolsLog.map((step, idx) => (
                  <li key={`${step}-${idx}`} className="truncate">
                    {idx + 1}. {step}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {proposal.criticErrors?.length > 0 && (
            <div className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              <strong>Krytyk 0 zł:</strong> {proposal.criticErrors.join(' | ')}
            </div>
          )}
          {proposal.proposedBridges?.length > 0 && (
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void handleConfirmBridge()}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
            >
              {runningMode === 'CONFIRM'
                ? 'Zapisuję mostek...'
                : '✅ Tak — zepnij na zielono i zapamiętaj mostek (1 klik)'}
            </button>
          )}
        </div>
      )}

      {/* Jeśli jeszcze brak w Grafie V2 */}
      {!loading && data && !data.existsInGraph && (
        <div className="rounded-xl border border-dashed border-indigo-300 bg-white p-5 text-center space-y-2">
          <div className="text-sm font-black text-slate-900">
            Dokument jest w bazie — jeszcze bez wyliczonych nici V2
          </div>
          <p className="text-xs text-slate-600 max-w-xl mx-auto">
            Kliknij <strong>„🧠 Odpal V2 na tym dokumencie”</strong> — system błyskawicznie zbuduje węzeł i nici powiązań z istniejących danych (0 zł, bez ponownego skanowania). Dopiero Mózg V2 sam zdecyduje, czy dla konkretnej WZ lub faktury trzeba zajrzeć ponownie w oryginalny skan/PDF.
          </p>
        </div>
      )}

      {/* Gdy dokument jest w Grafie V2: zakładki Nici / Metadane / JSON */}
      {node && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-indigo-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setActiveSubTab('THREADS')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                  activeSubTab === 'THREADS'
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🕸️ Nici powiązań ({edges.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('METADATA')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                  activeSubTab === 'METADATA'
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🧬 Metadane V2 ({node.items?.length || 0} poz.)
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('JSON')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                  activeSubTab === 'JSON'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {'{ }'} Surowy JSON
              </button>
            </div>

            <span className="text-[10px] font-mono text-slate-500">
              ID węzła: {node.node_id}
            </span>
          </div>

          {/* ZAKŁADKA 1: NICI POWIĄZAŃ I PO CZYM LECĄ */}
          {activeSubTab === 'THREADS' && (
            <div className="space-y-2.5">
              {edges.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-1.5">
                  <div className="font-bold text-slate-900">Brak wyliczonych nitek powiązań dla tego dokumentu.</div>
                  {data?.diagnostics ? (
                    <p className="text-[11px] text-slate-700">
                      Przeszukano <strong>{data.diagnostics.openTargetPeersCount}</strong> otwartych WZ/Rezerwacji/Umów tego dostawcy w Grafie V2
                      {data.diagnostics.openTargetDocNumbers.length > 0
                        ? ` (${data.diagnostics.openTargetDocNumbers.join(', ')})`
                        : ''}
                      {' '}— żaden z nich nie ma obecnie pasującego numeru WZ, GTIN, wymiaru ani podobnych pozycji towarowych.
                    </p>
                  ) : null}
                  <p>
                    Jeśli dokumenty drugiej strony (WZ / Faktura / Umowa) były jeszcze tylko w bazie V1, kliknij <strong>„🔄 Przelicz V2”</strong> — błyskawicznie dociągnie sąsiednie dokumenty tego kontrahenta i przeliczy nici (po numerze WZ, GTIN, ilościach, wymiarach, cenach, nazwach i wektorach 256d).
                  </p>
                </div>
              ) : (
                edges.map(edge => {
                  const meta = EDGE_KIND_META[edge.edge_kind];
                  const isOutgoing = edge.from_node_id === node.node_id;
                  const peerId = isOutgoing ? edge.to_node_id : edge.from_node_id;
                  const peer = peersById[peerId];
                  const localLp = isOutgoing ? edge.from_item_lp : edge.to_item_lp;
                  const peerLp = isOutgoing ? edge.to_item_lp : edge.from_item_lp;
                  const localItem =
                    localLp != null ? node.items?.find(i => i.lp === localLp) : null;
                  const peerItem =
                    peer && peerLp != null ? peer.items_by_lp?.[peerLp] : null;
                  const scorePct = Math.round((edge.strength_score || 0) * 100);

                  return (
                    <div
                      key={edge.edge_id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-black ${
                              meta?.badgeCls || 'bg-slate-100 text-slate-800 border-slate-300'
                            }`}
                          >
                            {meta?.label || edge.edge_kind}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-mono text-[10px] font-black">
                            Siła nici: {scorePct}%
                          </span>
                        </div>

                        {peer && onOpenPeerDoc && (
                          <button
                            type="button"
                            onClick={() => onOpenPeerDoc(peer.source_collection, peer.source_doc_id)}
                            className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                          >
                            Otwórz {peer.document_number || peer.source_doc_id} ↗
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500">
                        {meta?.reasonDetail}
                      </p>

                      {/* Obie strony nici: pozycja <-> dokument/pozycja */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Ten dokument ({node.parties_and_site_context?.document_number || node.node_id})
                          </div>
                          {localItem ? (
                            <div className="mt-0.5 space-y-0.5">
                              <div className="font-bold text-slate-900">
                                Poz. #{localItem.lp}: {localItem.raw_from_paper.raw_name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-600">
                                {localItem.raw_from_paper.quantity} {localItem.raw_from_paper.unit}
                                {localItem.raw_from_paper.unit_price_net != null
                                  ? ` × ${localItem.raw_from_paper.unit_price_net.toFixed(2)} zł = ${(localItem.raw_from_paper.total_net ?? 0).toFixed(2)} zł`
                                  : ''}
                              </div>
                            </div>
                          ) : (
                            <div className="font-semibold text-slate-800 mt-0.5">
                              Cały dokument · {(node.financial_and_threads_summary?.printed_total_net ?? 0).toFixed(2)} zł netto
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase text-indigo-700">
                            Połączony dokument:{' '}
                            {peer
                              ? `${peer.document_number || peer.source_doc_id}${peer.site_name ? ` · ${peer.site_name}` : ''}`
                              : peerId}
                          </div>
                          {peerItem ? (
                            <div className="mt-0.5 space-y-0.5">
                              <div className="font-bold text-slate-900">
                                Poz. #{peerItem.lp}: {peerItem.raw_name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-600">
                                {peerItem.quantity} {peerItem.unit} (wolne: {peerItem.remaining_raw_qty})
                                {peerItem.unit_price_net != null
                                  ? ` × ${peerItem.unit_price_net.toFixed(2)} zł = ${(peerItem.total_net ?? 0).toFixed(2)} zł`
                                  : ''}
                              </div>
                            </div>
                          ) : (
                            <div className="font-semibold text-slate-800 mt-0.5">
                              {peer
                                ? `${GROUP_LABEL[peer.accounting_group] || peer.accounting_group} · ${(peer.printed_total_net ?? 0).toFixed(2)} zł`
                                : 'Powiązanie nagłówkowe / umowne'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Parametry matematyczne po których leci nić */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-mono font-bold">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            edge.math_facts.qty_matches
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {edge.math_facts.qty_matches ? '✓ Ilość/szt. zgodna' : '≠ Ilość różna'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            edge.math_facts.dimension_matches
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                        >
                          {edge.math_facts.dimension_matches ? '✓ Wymiar zgodny' : 'Wymiar: brak/różny'}
                        </span>
                        {edge.math_facts.implied_discount_pct !== null && (
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              edge.math_facts.is_price_increase
                                ? 'bg-rose-50 text-rose-800 border-rose-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {edge.math_facts.is_price_increase
                              ? `🚨 Wyższa cena na FV (+${edge.math_facts.implied_discount_pct}%)`
                              : `Cena OK (${edge.math_facts.implied_discount_pct > 0 ? `+${edge.math_facts.implied_discount_pct}` : edge.math_facts.implied_discount_pct}%)`}
                          </span>
                        )}
                        {typeof edge.math_facts.vector_cosine === 'number' && (
                          <span className="px-2 py-0.5 rounded border bg-violet-50 text-violet-900 border-violet-200">
                            Semantyka 256d: {(edge.math_facts.vector_cosine * 100).toFixed(1)}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ZAKŁADKA 2: METADANE 6 GAŁĘZI + WIERSZ 0 + POZYCJE */}
          {activeSubTab === 'METADATA' && (
            <div className="space-y-3">
              {/* Kontekst stron, budowy i sygnałów */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                  <div className="text-[10px] font-black uppercase text-slate-500">
                    Gałąź 1–3: Pochodzenie, Budowa i Kontrahent
                  </div>
                  <div>
                    <span className="text-slate-500">Źródło:</span>{' '}
                    <strong>{node.origin_and_file.source_origin}</strong>
                    {node.origin_and_file.driver_clicked_tile && (
                      <span className="ml-1.5 font-mono text-[11px] text-indigo-700">
                        (kafelek: {node.origin_and_file.driver_clicked_tile})
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500">Budowa w bazie:</span>{' '}
                    <strong>
                      {node.parties_and_site_context.site_resolution.declared_site_name || 'Nieprzypisana'}
                    </strong>{' '}
                    <span className="text-[10px] font-mono text-slate-500">
                      ({node.parties_and_site_context.site_resolution.declared_by_role})
                    </span>
                  </div>
                  {node.parties_and_site_context.site_resolution.printed_site_hint_on_paper && (
                    <div>
                      <span className="text-slate-500">Napis z papieru/KSeF:</span>{' '}
                      <span className="font-mono font-bold text-amber-800">
                        „{node.parties_and_site_context.site_resolution.printed_site_hint_on_paper}”
                      </span>
                    </div>
                  )}
                  {node.parties_and_site_context.site_resolution.handwritten_site_note && (
                    <div>
                      <span className="text-slate-500">Dopisek odręczny:</span>{' '}
                      <span className="font-mono font-bold text-indigo-800">
                        „{node.parties_and_site_context.site_resolution.handwritten_site_note}”
                      </span>
                    </div>
                  )}
                  {node.parties_and_site_context.referenced_wz_numbers?.length > 0 && (
                    <div>
                      <span className="text-slate-500">Wskazane nr WZ:</span>{' '}
                      <span className="font-mono font-bold">
                        {node.parties_and_site_context.referenced_wz_numbers.join(', ')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                  <div className="text-[10px] font-black uppercase text-slate-500">
                    Gałąź 4 & 6: Mapa Przestrzenna, Płatność i Sumy
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {node.spatial_and_situational_map.spatial_map_summary}
                  </p>
                  <div className="font-mono text-[11px] text-slate-800 pt-1">
                    Suma z pozycji:{' '}
                    <strong>
                      {(node.financial_and_threads_summary.calculated_total_net ?? 0).toFixed(2)} zł
                    </strong>{' '}
                    · Wydruk:{' '}
                    <strong>
                      {(node.financial_and_threads_summary.printed_total_net ?? 0).toFixed(2)} zł
                    </strong>
                  </div>
                  {node.accounting_classification.payment_signals && (
                    <div className="flex flex-wrap gap-1 pt-0.5 text-[10px] font-mono">
                      {node.accounting_classification.payment_signals.payment_method && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                          Płatność: {node.accounting_classification.payment_signals.payment_method}
                        </span>
                      )}
                      {node.accounting_classification.payment_signals.has_amount_due_label && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                          ✓ „Do zapłaty”
                        </span>
                      )}
                      {node.accounting_classification.payment_signals.has_bank_account_iban && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                          ✓ IBAN
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Wiersz 0 */}
              {node.spatial_and_situational_map.table_header_row0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                  <div className="text-[10px] font-black uppercase text-slate-500">
                    Wiersz 0 (Nagłówek kolumn przenoszony na kolejne strony)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.spatial_and_situational_map.table_header_row0.map((col, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-800"
                      >
                        {idx + 1}. {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Wykryte sekcje w 2 kolumnach */}
              {node.spatial_and_situational_map.discovered_sections &&
                node.spatial_and_situational_map.discovered_sections.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-500">
                      Wykryte bloki na kartce (2 kolumny: Surowy zapis ↔ Znaczenie)
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {node.spatial_and_situational_map.discovered_sections.map(sec => (
                        <div
                          key={sec.section_index}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2 text-[11px]"
                        >
                          <div className="md:col-span-3 font-bold text-slate-700">
                            {sec.visual_region_on_document}
                          </div>
                          <div className="md:col-span-4 font-mono text-slate-800 break-words">
                            {sec.raw_verbatim_content}
                          </div>
                          <div className="md:col-span-5 text-slate-600">
                            {sec.contextual_meaning_and_accounting_role}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Obserwacje spoza tabeli */}
              {node.spatial_and_situational_map.outside_table_observations?.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1.5">
                  <div className="text-[10px] font-black uppercase text-amber-900">
                    Obserwacje spoza wykazu pozycji (dopiski ręczne, transport, umowy)
                  </div>
                  {node.spatial_and_situational_map.outside_table_observations.map((obs, i) => (
                    <div key={i} className="text-xs text-slate-800">
                      <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-white border border-amber-200 mr-1.5">
                        {obs.kind}
                      </span>
                      <span className="font-mono">{obs.raw_text}</span> —{' '}
                      <span className="text-slate-600">{obs.situational_meaning_pl}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pozycje z analizą 0 zł, GTIN, wymiarami i saldem */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  Gałąź 5: Pozycje dokumentu (Surowe ↔ Przeliczenie PESAM ↔ Semantyka & Saldo)
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(node.items || []).map(it => (
                    <div
                      key={it.lp}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          {it.lp}. {it.raw_from_paper.raw_name}
                        </div>
                        <div className="font-mono font-black text-slate-900 shrink-0">
                          {it.raw_from_paper.quantity} {it.raw_from_paper.unit} ×{' '}
                          {it.raw_from_paper.unit_price_net != null
                            ? `${it.raw_from_paper.unit_price_net.toFixed(2)} zł`
                            : '—'}{' '}
                          = {(it.raw_from_paper.total_net ?? 0).toFixed(2)} zł
                        </div>
                      </div>

                      {it.semantic_and_context.contextual_meaning_pl && (
                        <div className="text-[11px] text-slate-600">
                          💡 {it.semantic_and_context.contextual_meaning_pl}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                          PESAM: {it.normalized_pesam.quantity} {it.normalized_pesam.unit} ({it.normalized_pesam.conversion_formula})
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                          Wolne saldo: {it.billing_allocation_state.remaining_raw_qty} {it.raw_from_paper.unit}
                        </span>
                        {it.raw_from_paper.gtin && (
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              it.raw_from_paper.gtin_checksum_valid
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                            }`}
                          >
                            GTIN: {it.raw_from_paper.gtin}
                          </span>
                        )}
                        {it.raw_from_paper.pkwiu && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                            PKWiU: {it.raw_from_paper.pkwiu}
                          </span>
                        )}
                        {it.semantic_and_context.dimensions_normalized && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900">
                            Wymiar: {it.semantic_and_context.dimensions_normalized}
                          </span>
                        )}
                        {it.semantic_and_context.category && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900">
                            Kat.: {it.semantic_and_context.category}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            it.zero_cost_math_audit.row_math_ok
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          {it.zero_cost_math_audit.row_math_ok ? '✓ Matematyka OK' : '⚠ Błąd wiersza'}
                          {it.zero_cost_math_audit.blind_reocr_repaired ? ' (naprawiono Re-OCR)' : ''}
                        </span>
                        {it.semantic_and_context.embedding_256d?.length ? (
                          <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-900">
                            ✓ Wektor {it.semantic_and_context.embedding_256d.length}d
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ZAKŁADKA 3: SUROWY JSON */}
          {activeSubTab === 'JSON' && (
            <pre className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-3 text-[11px] font-mono overflow-auto max-h-96">
              {JSON.stringify(
                {
                  node: {
                    ...node,
                    spatial_and_situational_map: {
                      ...node.spatial_and_situational_map,
                      doc_summary_embedding_256d: node.spatial_and_situational_map.doc_summary_embedding_256d
                        ? `[vector ${node.spatial_and_situational_map.doc_summary_embedding_256d.length}d]`
                        : undefined,
                    },
                    items: node.items.map(it => ({
                      ...it,
                      semantic_and_context: {
                        ...it.semantic_and_context,
                        embedding_256d: it.semantic_and_context.embedding_256d
                          ? `[vector ${it.semantic_and_context.embedding_256d.length}d]`
                          : undefined,
                      },
                    })),
                  },
                  edges,
                },
                null,
                2
              )}
            </pre>
          )}

          {/* Czat bezpośredni do Mózgu V2 na tym dokumencie */}
          {isInvoice && (
            <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
              <label className="block text-[11px] font-black text-indigo-950">
                💬 Polecenie dla Mózgu V2 na tym dokumencie (np. „zepnij z WZP/1674 na budowę testowa, a resztę na Magazyn”):
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={brainInstruction}
                  onChange={e => setBrainInstruction(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && brainInstruction.trim()) {
                      e.preventDefault();
                      void handleInstructBrain();
                    }
                  }}
                  placeholder="Napisz własnymi słowami wskazówkę dla Mózgu V2..."
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                />
                <button
                  type="button"
                  disabled={!brainInstruction.trim() || runningMode !== null}
                  onClick={() => void handleInstructBrain()}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shrink-0 cursor-pointer"
                >
                  {runningMode === 'INSTRUCT' ? 'Mózg pracuje...' : 'Zleć Mózgowi →'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
