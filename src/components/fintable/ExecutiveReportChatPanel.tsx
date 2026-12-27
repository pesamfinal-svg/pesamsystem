'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ExecutiveReportBlock,
  ExecutiveReportChatAction,
  ExecutiveReportChatDocumentItem,
  ExecutiveReportChatMessage,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
} from '@/lib/fintable/types';
import { ReportSettlementDeskTab } from './SettlementStapledDesk';
import { DocumentQuickPreviewPane } from './SiteSettlementWorkspace';

interface ExecutiveReportChatPanelProps {
  report: GeneratedExecutiveReport;
  getAuthToken?: () => Promise<string | null>;
  onReportUpdated: (updated: GeneratedExecutiveReport) => void;
  onJumpToFullReport?: () => void;
}

const STARTER_PROMPTS = [
  'Co możesz sprawdzić i do jakich danych masz dostęp?',
  'Pokaż listę dokumentów z tego rozliczenia',
  'Pokaż sparowania faktur z WZ i różnice',
  'Wyjaśnij czym jest Księga wiedzy (teczka budowy)',
  'Pokaż umowy, postęp etapów i alerty',
];

type PreviewOverlay =
  | {
      kind: 'pairing';
      settlement: SettlementReportRecord;
      invoiceId?: string;
      wzId?: string;
      lineId?: string;
    }
  | {
      kind: 'document';
      doc: IncomingDocumentRecord;
      highlightLp?: number;
      title: string;
    }
  | {
      kind: 'contract';
      contract: ContextDocumentRecord;
    };

function renderFormattedChatText(text: string): React.ReactNode {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function fmtNet(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function blockTypeLabel(block: ExecutiveReportBlock): string {
  switch (block.type) {
    case 'DATA_TABLE':
      return `Tabela: ${block.title}`;
    case 'CHECKLIST_AUDIT':
      return `Lista kontrolna: ${block.title}`;
    case 'CALLOUT_ALERT':
      return `Alert: ${block.title}`;
    case 'NARRATIVE':
      return `Podsumowanie: ${block.title}`;
    case 'BAR_CHART':
      return `Wykres słupkowy: ${block.title}`;
    case 'PIE_CHART':
      return `Wykres kołowy: ${block.title}`;
    case 'KPI_GRID':
      return 'Kafelki KPI';
    default:
      return 'Blok raportu';
  }
}

export function ExecutiveReportChatPanel({
  report,
  getAuthToken,
  onReportUpdated,
  onJumpToFullReport,
}: ExecutiveReportChatPanelProps) {
  const [messages, setMessages] = useState<ExecutiveReportChatMessage[]>(
    report.chatHistory ?? []
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingBlockMsgId, setAddingBlockMsgId] = useState<string | null>(null);

  // Lazy-loaded bundle for instant modal previews (`OPEN_PAIRING`, `OPEN_DOCUMENT`, `OPEN_CONTRACT`)
  const [loadingBundle, setLoadingBundle] = useState(false);
  const [bundleLoaded, setBundleLoaded] = useState(false);
  const [settlements, setSettlements] = useState<SettlementReportRecord[]>([]);
  const [documents, setDocuments] = useState<IncomingDocumentRecord[]>([]);
  const [contextDocuments, setContextDocuments] = useState<ContextDocumentRecord[]>([]);

  const [overlay, setOverlay] = useState<PreviewOverlay | null>(null);
  const [contractBlobUrl, setContractBlobUrl] = useState<string | null>(null);
  const [contractLoading, setContractLoading] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(report.chatHistory ?? []);
  }, [report.id, report.chatHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  useEffect(() => {
    if (!overlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOverlay(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay]);

  useEffect(() => {
    if (overlay?.kind !== 'contract') {
      if (contractBlobUrl) {
        URL.revokeObjectURL(contractBlobUrl);
        setContractBlobUrl(null);
      }
      return;
    }
    const path = overlay.contract.meta?.storagePath;
    if (!path) return;
    let cancelled = false;
    setContractLoading(true);
    void (async () => {
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const r = await fetch(
          `/api/shared/document-preview?path=${encodeURIComponent(path)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (!r.ok || cancelled) return;
        const blob = await r.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setContractBlobUrl(url);
      } finally {
        if (!cancelled) setContractLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [overlay, getAuthToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const ensureBundleLoaded = useCallback(async () => {
    if (bundleLoaded) {
      return { settlements, documents, contextDocuments };
    }
    setLoadingBundle(true);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch(
        `/api/fintable/os/executive-report-chat?reportId=${encodeURIComponent(report.id)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      const data = (await res.json()) as {
        success?: boolean;
        settlements?: SettlementReportRecord[];
        documents?: IncomingDocumentRecord[];
        contextDocuments?: ContextDocumentRecord[];
        chatHistory?: ExecutiveReportChatMessage[];
      };
      if (!res.ok || !data.success) {
        throw new Error('Nie udało się załadować dokumentów do podglądu.');
      }
      const nextS = data.settlements ?? [];
      const nextD = data.documents ?? [];
      const nextC = data.contextDocuments ?? [];
      setSettlements(nextS);
      setDocuments(nextD);
      setContextDocuments(nextC);
      setBundleLoaded(true);
      if (Array.isArray(data.chatHistory) && data.chatHistory.length > messages.length) {
        setMessages(data.chatHistory);
      }
      return { settlements: nextS, documents: nextD, contextDocuments: nextC };
    } finally {
      setLoadingBundle(false);
    }
  }, [bundleLoaded, settlements, documents, contextDocuments, getAuthToken, report.id, messages.length]);

  const handleAction = useCallback(
    async (action: ExecutiveReportChatAction) => {
      setError(null);
      try {
        const loaded = await ensureBundleLoaded();
        if (action.type === 'OPEN_PAIRING') {
          const found = loaded.settlements.find((s) => s.id === action.settlementReportId);
          if (!found) {
            setError('Nie znaleziono wskazanego rozliczenia do podglądu.');
            return;
          }
          setOverlay({
            kind: 'pairing',
            settlement: found,
            invoiceId: action.invoiceId,
            wzId: action.wzId,
            lineId: action.lineId,
          });
        } else if (action.type === 'OPEN_DOCUMENT') {
          const found = loaded.documents.find((d) => d.meta.documentId === action.documentId);
          if (!found) {
            setError('Nie znaleziono skanu wskazanego dokumentu.');
            return;
          }
          setOverlay({
            kind: 'document',
            doc: found,
            highlightLp: action.highlightLp,
            title: `${found.dokument.typ} ${found.dokument.numer}`,
          });
        } else if (action.type === 'OPEN_CONTRACT') {
          const found = loaded.contextDocuments.find(
            (c) => c.meta.documentId === action.contextDocumentId
          );
          if (!found) {
            setError('Nie znaleziono wskazanej umowy lub protokołu.');
            return;
          }
          setOverlay({ kind: 'contract', contract: found });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Błąd otwierania podglądu.');
      }
    },
    [ensureBundleLoaded]
  );

  const handleDocRowClick = useCallback(
    async (item: ExecutiveReportChatDocumentItem) => {
      if (item.isContextDoc) {
        await handleAction({
          type: 'OPEN_CONTRACT',
          label: item.documentNumber,
          contextDocumentId: item.documentId,
          storagePath: item.storagePath,
        });
      } else {
        await handleAction({
          type: 'OPEN_DOCUMENT',
          label: item.documentNumber,
          documentId: item.documentId,
          documentNumber: item.documentNumber,
        });
      }
    },
    [handleAction]
  );

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || sending) return;
    setSending(true);
    setError(null);
    setInput('');
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/executive-report-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportId: report.id,
          question: q,
          saveToReport: true,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        chatHistory?: ExecutiveReportChatMessage[];
      };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Błąd komunikacji z Asystentem Raportu.');
      }
      const nextHistory = data.chatHistory ?? [];
      setMessages(nextHistory);
      onReportUpdated({ ...report, chatHistory: nextHistory });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wysłać pytania.');
    } finally {
      setSending(false);
    }
  };

  const handleAddBlockToReport = async (msg: ExecutiveReportChatMessage) => {
    if (!msg.suggestedBlock || addingBlockMsgId) return;
    setAddingBlockMsgId(msg.id);
    setError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/executive-report-chat', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportId: report.id,
          operation: 'ADD_BLOCK',
          block: msg.suggestedBlock,
          messageId: msg.id,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        report?: GeneratedExecutiveReport;
      };
      if (!res.ok || !data.success || !data.report) {
        throw new Error(data.error || 'Nie udało się dodać bloku do raportu.');
      }
      setMessages(data.report.chatHistory ?? messages);
      onReportUpdated(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd zapisu bloku do raportu.');
    } finally {
      setAddingBlockMsgId(null);
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-white overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-50 to-purple-50 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-1.5 rounded-lg bg-indigo-600 text-white shrink-0">
            <MessageSquare className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900">
              Asystent Raportu AI (dowody, skany i Księga wiedzy)
            </div>
            <div className="text-[10px] text-slate-600">
              Rozmowa zapisuje się przy tym raporcie. Wybrane zestawienia możesz dopiąć do raportu i PDF dla Szefa.
            </div>
          </div>
        </div>
        {loadingBundle && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700">
            <Loader2 className="w-3 h-3 animate-spin" /> Ładuję skany…
          </span>
        )}
      </div>

      {/* Messages area */}
      <div className="p-3 sm:p-4 space-y-3 max-h-[460px] overflow-y-auto bg-slate-50/60">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-indigo-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span>Zadaj pytanie o ten raport, dokumenty lub zasady w systemie:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendQuestion(q)}
                  className="text-left px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2.5 shadow-2xs ${
                  msg.role === 'user'
                    ? 'bg-indigo-700 text-white rounded-br-sm'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                }`}
              >
                {msg.role === 'user' && msg.authorName && (
                  <div className="text-[10px] text-indigo-200 font-semibold">{msg.authorName}</div>
                )}

                <div className="whitespace-pre-wrap leading-relaxed">
                  {renderFormattedChatText(msg.text)}
                </div>

                {msg.dataSourcesUsed && msg.dataSourcesUsed.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {msg.dataSourcesUsed.map((src) => (
                      <span
                        key={src}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600"
                      >
                        <Layers className="w-2.5 h-2.5 text-indigo-500" />
                        {src}
                      </span>
                    ))}
                  </div>
                )}

                {/* Action chips to open existing viewers */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.actions.map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleAction(act)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                          act.type === 'OPEN_PAIRING'
                            ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-300 text-indigo-900'
                            : act.type === 'OPEN_CONTRACT'
                              ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-950'
                              : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                        }`}
                      >
                        {act.type === 'OPEN_PAIRING' ? (
                          <Paperclip className="w-3.5 h-3.5" />
                        ) : act.type === 'OPEN_CONTRACT' ? (
                          <FileText className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Interactive document list */}
                {msg.documentsList && msg.documentsList.length > 0 && (
                  <div className="rounded-xl border border-slate-200 overflow-x-auto bg-slate-50/40">
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 text-[10px] uppercase">
                          <th className="text-left px-2.5 py-1.5 font-bold">Dokument</th>
                          <th className="text-left px-2.5 py-1.5 font-bold">Dostawca</th>
                          <th className="text-right px-2.5 py-1.5 font-bold">Netto / Limit</th>
                          <th className="text-left px-2.5 py-1.5 font-bold">Status</th>
                          <th className="text-right px-2.5 py-1.5 font-bold">Akcja</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {msg.documentsList.map((doc) => (
                          <tr key={doc.documentId} className="hover:bg-indigo-50/40">
                            <td className="px-2.5 py-1.5 font-bold text-slate-900 whitespace-nowrap">
                              <span className="text-[10px] px-1 py-0.5 rounded bg-slate-100 text-slate-700 mr-1">
                                {doc.docType}
                              </span>
                              {doc.documentNumber}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600 truncate max-w-[160px]">
                              {doc.supplierName}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {fmtNet(doc.totalNet)}
                            </td>
                            <td className="px-2.5 py-1.5 text-[10px]">
                              <span
                                className={`px-1.5 py-0.5 rounded-full font-bold ${
                                  doc.signed
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                {doc.signedLabel}
                              </span>
                            </td>
                            <td className="px-2.5 py-1.5 text-right whitespace-nowrap space-x-1">
                              {doc.settlementReportId && !doc.isContextDoc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleAction({
                                      type: 'OPEN_PAIRING',
                                      label: 'FV ↔ WZ',
                                      settlementReportId: doc.settlementReportId!,
                                      invoiceId: doc.docType.startsWith('FAKTURA')
                                        ? doc.documentId
                                        : undefined,
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-bold cursor-pointer"
                                >
                                  FV↔WZ
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDocRowClick(doc)}
                                className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                              >
                                Skan
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Suggested block to append directly into report JSON / PDF */}
                {msg.suggestedBlock && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase text-purple-700">
                        Propozycja do raportu / PDF
                      </div>
                      <div className="text-[11px] font-bold text-slate-900 truncate">
                        {blockTypeLabel(msg.suggestedBlock)}
                      </div>
                    </div>
                    {msg.addedBlockId ? (
                      <div className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Dodano do raportu
                        </span>
                        {onJumpToFullReport && (
                          <button
                            type="button"
                            onClick={onJumpToFullReport}
                            className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                          >
                            Zobacz →
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={addingBlockMsgId === msg.id}
                        onClick={() => void handleAddBlockToReport(msg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {addingBlockMsgId === msg.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        Dodaj do raportu
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              Analizuję raport, dokumenty i Księgę wiedzy…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="mx-3 mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-800">
          {error}
        </div>
      )}

      {/* Quick chips even when chat already has messages */}
      {messages.length > 0 && (
        <div className="px-3 py-1.5 border-t border-slate-100 bg-white flex gap-1.5 overflow-x-auto">
          {STARTER_PROMPTS.slice(0, 4).map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => void sendQuestion(q)}
              className="shrink-0 px-2 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Np. Pokaż sparowanie faktury FV/... z WZ, albo wyjaśnij Księgę wiedzy…"
          className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Wyślij
        </button>
      </form>

      {/* Embedded preview modal reusing existing FV↔WZ desk & scan viewer */}
      {overlay && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOverlay(null);
          }}
        >
          <div className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <header className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    {overlay.kind === 'pairing'
                      ? `Sparowanie FV ↔ WZ: ${overlay.settlement.meta.invoiceNumbers.join(', ') || overlay.settlement.id}`
                      : overlay.kind === 'document'
                        ? overlay.title
                        : `${overlay.contract.dokument.typ}: ${overlay.contract.dokument.numer}`}
                  </h4>
                  <p className="text-[10px] text-slate-500 truncate">
                    {overlay.kind === 'pairing'
                      ? `${overlay.settlement.meta.siteName} · ${overlay.settlement.meta.supplierName}`
                      : overlay.kind === 'document'
                        ? `${overlay.doc.dostawca?.nazwa || '—'} · ${overlay.doc.dokument.dataWystawienia || '—'}`
                        : `${overlay.contract.dostawca?.nazwa || '—'} · ${overlay.contract.budowa?.przypisanaBudowa || '—'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOverlay(null)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                Zamknij
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {overlay.kind === 'pairing' ? (
                <ReportSettlementDeskTab
                  reportRecord={overlay.settlement}
                  records={documents}
                  contextDocs={contextDocuments}
                  getAuthToken={getAuthToken}
                  initialInvoiceId={overlay.invoiceId}
                  initialWzId={overlay.wzId}
                  initialLineId={overlay.lineId}
                  renderDualScanPane={({
                    leftDoc,
                    rightDoc,
                    highlightInvLp,
                    highlightWzLp,
                    highlightInvLps,
                    highlightWzLps,
                    onSelectInvLp,
                    onSelectWzLp,
                  }) => (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <DocumentQuickPreviewPane
                        doc={leftDoc}
                        roleLabel="FAKTURA"
                        highlightLp={highlightInvLp}
                        highlightLps={highlightInvLps}
                        onSelectLine={onSelectInvLp}
                        getAuthToken={getAuthToken ?? (async () => null)}
                        onOpenFullModal={() => {}}
                        tall
                      />
                      <DocumentQuickPreviewPane
                        doc={rightDoc}
                        roleLabel="DOKUMENT WZ"
                        highlightLp={highlightWzLp}
                        highlightLps={highlightWzLps}
                        onSelectLine={onSelectWzLp}
                        getAuthToken={getAuthToken ?? (async () => null)}
                        onOpenFullModal={() => {}}
                        tall
                      />
                    </div>
                  )}
                />
              ) : overlay.kind === 'document' ? (
                <DocumentQuickPreviewPane
                  doc={overlay.doc}
                  roleLabel={
                    overlay.doc.dokument.typ === 'WZ'
                      ? 'DOKUMENT WZ'
                      : overlay.doc.dokument.typ === 'FAKTURA_VAT' ||
                          overlay.doc.dokument.typ === 'FAKTURA_ZALICZKOWA' ||
                          overlay.doc.dokument.typ === 'KOREKTA'
                        ? 'FAKTURA'
                        : overlay.doc.dokument.typ
                  }
                  highlightLp={overlay.highlightLp ?? null}
                  getAuthToken={getAuthToken ?? (async () => null)}
                  onOpenFullModal={() => {}}
                  tall
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-100 min-h-[360px] flex items-center justify-center overflow-hidden">
                    {contractLoading ? (
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                        Pobieram oryginał umowy…
                      </div>
                    ) : contractBlobUrl ? (
                      overlay.contract.meta.originalMimeType?.includes('pdf') ? (
                        <iframe
                          src={contractBlobUrl}
                          title={overlay.contract.dokument.numer}
                          className="w-full h-[70vh] border-0 bg-white"
                        />
                      ) : (
                        <img
                          src={contractBlobUrl}
                          alt={overlay.contract.dokument.numer}
                          className="max-h-[70vh] w-auto object-contain bg-white"
                        />
                      )
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Brak zapisanego pliku skanu w chmurze dla tego dokumentu.
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-xs">
                    <div className="font-black text-slate-900">Warunki umowy / dokumentu</div>
                    <div className="space-y-1 text-[11px] text-slate-700">
                      <div>
                        <strong>Model:</strong> {overlay.contract.warunkiFinansowe?.modelRozliczenia}
                      </div>
                      <div>
                        <strong>Limit netto:</strong>{' '}
                        {fmtNet(overlay.contract.warunkiFinansowe?.limitKwotyNetto)}
                      </div>
                      <div>
                        <strong>Okres:</strong> {overlay.contract.dokument.okresOd || '—'} –{' '}
                        {overlay.contract.dokument.okresDo || '—'}
                      </div>
                      <div>
                        <strong>Termin płatności:</strong>{' '}
                        {overlay.contract.warunkiFinansowe?.terminPlatnosciDni ?? '—'} dni
                      </div>
                      <div>
                        <strong>Kaucja:</strong>{' '}
                        {overlay.contract.warunkiFinansowe?.kaucjaGwarancyjna || '—'}
                      </div>
                      <div>
                        <strong>Gwarancja:</strong>{' '}
                        {overlay.contract.warunkiFinansowe?.gwarancjaMiesiace ?? '—'} mies.
                      </div>
                      <div>
                        <strong>Kary umowne:</strong>{' '}
                        {overlay.contract.warunkiFinansowe?.karaDziennaProcent != null
                          ? `${overlay.contract.warunkiFinansowe.karaDziennaProcent}%/dzień (maks. ${overlay.contract.warunkiFinansowe.karaMaksymalnaProcent ?? '—'}%)`
                          : '—'}
                      </div>
                    </div>
                    {overlay.contract.streszczeniePl && (
                      <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                        {overlay.contract.streszczeniePl}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
