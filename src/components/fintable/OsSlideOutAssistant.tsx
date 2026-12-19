'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  PanelRightClose,
  Send,
  Trash2,
} from 'lucide-react';
import type { OsClarificationOption, WorkspaceFunction } from '@/lib/fintable/types';

export interface OsChatMessagePlan {
  steps: string[];
  engine?: string;
  filters?: string[];
  uiBlocks?: string[];
  jsonFields?: string[];
}

export interface OsChatMessageItem {
  id: string;
  role: 'user' | 'ai';
  text: string;
  badge?: string;
  fnContext?: string;
  plan?: OsChatMessagePlan;
  citedDocumentIds?: string[];
}

export interface ReportAssistantContext {
  title: string;
  monthKey: string;
  siteName: string;
  contractorFilter?: string;
  summaryJson: Record<string, unknown>;
  documentsJson: Array<Record<string, unknown>>;
}

interface OsSlideOutAssistantProps {
  open: boolean;
  onClose: () => void;
  starterCommands: Array<{ label: string; query: string }>;
  chatMessages: OsChatMessageItem[];
  onClearChat: () => void;
  commandInput: string;
  onChangeCommandInput: (val: string) => void;
  onSubmitCommand: (
    rawQuery: string,
    opts?: {
      preferredViewOverride?: WorkspaceFunction['spec']['preferredView'];
      isClarificationAnswer?: boolean;
    }
  ) => void;
  isRunningCommand: boolean;
  pendingClarification: {
    originalPrompt: string;
    question: string;
    options: OsClarificationOption[];
  } | null;
  unsupportedInfo: {
    reason: string;
    missing: string[];
    closestAlternativeFn?: WorkspaceFunction;
  } | null;
  onRunAlternative: (fn: WorkspaceFunction) => void;
  commandNotice: string | null;
  commandError: string | null;
  reportContext?: ReportAssistantContext | null;
  onClearReportContext?: () => void;
  onOpenCitedDocument?: (documentId: string) => void;
  getAuthToken?: () => Promise<string | null>;
}

const REPORT_STARTERS = [
  'Z jakich dokumentów wynika suma końcowa?',
  'Które WZ nie mają jeszcze podpisu?',
  'Pokaż największe koszty u kontrahentów',
  'Czy są alerty lub spory w tym okresie?',
];

export function OsSlideOutAssistant({
  open,
  onClose,
  starterCommands,
  chatMessages,
  onClearChat,
  commandInput,
  onChangeCommandInput,
  onSubmitCommand,
  isRunningCommand,
  pendingClarification,
  unsupportedInfo,
  onRunAlternative,
  commandNotice,
  commandError,
  reportContext,
  onClearReportContext,
  onOpenCitedDocument,
  getAuthToken,
}: OsSlideOutAssistantProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [reportMessages, setReportMessages] = useState<OsChatMessageItem[]>([]);
  const [isAskingReport, setIsAskingReport] = useState(false);

  const isReportMode = Boolean(reportContext);
  const activeMessages = isReportMode ? reportMessages : chatMessages;
  const activeBusy = isReportMode ? isAskingReport : isRunningCommand;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeMessages, pendingClarification, unsupportedInfo, commandNotice, commandError]);

  useEffect(() => {
    setReportMessages([]);
  }, [reportContext?.monthKey, reportContext?.siteName, reportContext?.contractorFilter]);

  const askAboutReport = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || !reportContext || isAskingReport) return;

    onChangeCommandInput('');
    const userMsg: OsChatMessageItem = {
      id: `rq_u_${Date.now()}`,
      role: 'user',
      text: q,
    };
    setReportMessages((prev) => [...prev.slice(-20), userMsg]);
    setIsAskingReport(true);

    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/report-qa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question: q,
          reportContextJson: {
            title: reportContext.title,
            monthKey: reportContext.monthKey,
            siteName: reportContext.siteName,
            contractorFilter: reportContext.contractorFilter,
            summary: reportContext.summaryJson,
            documents: reportContext.documentsJson,
          },
          history: reportMessages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        answer?: string;
        citedDocumentIds?: string[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się uzyskać odpowiedzi z JSON-ów raportu.');
      }
      setReportMessages((prev) => [
        ...prev,
        {
          id: `rq_a_${Date.now()}`,
          role: 'ai',
          badge: 'Dane JSON raportu',
          text: json.answer || 'Brak odpowiedzi.',
          citedDocumentIds: Array.isArray(json.citedDocumentIds) ? json.citedDocumentIds : [],
        },
      ]);
    } catch (err) {
      setReportMessages((prev) => [
        ...prev,
        {
          id: `rq_e_${Date.now()}`,
          role: 'ai',
          badge: 'Błąd',
          text: err instanceof Error ? err.message : 'Błąd połączenia z AI.',
        },
      ]);
    } finally {
      setIsAskingReport(false);
    }
  };

  if (!open) return null;

  return (
    <aside
      aria-label="Asystent QDŁATY OS AI"
      className="fixed inset-y-0 right-0 z-[1020] lg:static lg:z-auto w-[92vw] sm:w-[400px] lg:w-[370px] xl:w-[400px] shrink-0 h-full min-h-0 bg-white border-l border-slate-200 shadow-2xl lg:shadow-none flex flex-col overflow-hidden print:hidden"
    >
      {/* Nagłówek jednego spójnego widoku czatu (bez osobnej zakładki "Zakładki") */}
      <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 truncate">
              {isReportMode ? 'Pytania do Raportu' : 'Asystent QDŁATY OS'}
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {isReportMode
                ? `${reportContext?.monthKey} · ${reportContext?.siteName} (tylko JSON)`
                : 'Czat po dokumentach, wykresach i podpisach'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeMessages.length > 0 && (
            <button
              type="button"
              onClick={() => (isReportMode ? setReportMessages([]) : onClearChat())}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Wyczyść rozmowę"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            title="Zwiń panel na prawo"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Baner kontekstu Raportu Miesięcznego Szefa */}
      {isReportMode && reportContext && (
        <div className="shrink-0 px-3.5 py-2 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between gap-2 text-[11px] text-indigo-950">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="truncate font-semibold">
              Kontekst: {reportContext.documentsJson.length} dok. z raportu (0 obrazków)
            </span>
          </div>
          {onClearReportContext && (
            <button
              type="button"
              onClick={onClearReportContext}
              className="font-semibold text-indigo-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Tryb ogólny
            </button>
          )}
        </div>
      )}

      {/* Główny wątek rozmowy */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
        {activeMessages.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <p className="text-[11px] leading-relaxed text-slate-600">
              {isReportMode
                ? 'Zadaj pytanie o dowolną kwotę, kontrahenta lub brakujący podpis w tym raporcie. Analizuję wyłącznie gotowe JSON-y dokumentów.'
                : 'Napisz czego szukasz (np. worki na śmieci, ranking budów, podpis Wacka). Zapisane funkcje i widżety dodasz przyciskiem „Dostosuj pulpit” → „Dodaj klocek”.'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(isReportMode
                ? REPORT_STARTERS.map((s) => ({ label: s, query: s }))
                : starterCommands.slice(0, 4)
              ).map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  disabled={activeBusy}
                  onClick={() =>
                    isReportMode ? void askAboutReport(cmd.query) : onSubmitCommand(cmd.query)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 text-[11px] font-medium text-slate-800 transition text-left cursor-pointer"
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[95%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white rounded-br-sm'
                  : 'bg-slate-50 text-slate-900 border border-slate-200 rounded-bl-sm'
              }`}
            >
              {msg.badge && (
                <div className="text-[10px] font-mono font-semibold text-indigo-700 mb-0.5">
                  {msg.badge}
                </div>
              )}
              <div className="whitespace-pre-wrap">{msg.text}</div>

              {/* Klikalne odwołania do skanów źródłowych z Raportu Szefa */}
              {msg.citedDocumentIds && msg.citedDocumentIds.length > 0 && onOpenCitedDocument && (
                <div className="mt-2 pt-2 border-t border-slate-200 flex flex-wrap gap-1">
                  {msg.citedDocumentIds.map((docId) => (
                    <button
                      key={docId}
                      type="button"
                      onClick={() => onOpenCitedDocument(docId)}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      {docId.replace(/^(doc_|audit_|del_)/, '').slice(0, 20)}
                    </button>
                  ))}
                </div>
              )}

              {/* Szczegóły techniczne domyślnie ZWINIĘTE */}
              {msg.role === 'ai' && msg.plan && (
                <details className="mt-2 pt-1.5 border-t border-slate-200/80 group">
                  <summary className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer list-none inline-flex items-center gap-1">
                    <ChevronDown className="w-3 h-3 transition-transform group-open:rotate-180" />
                    Pokaż szczegóły zapytania
                  </summary>
                  <div className="mt-1.5 space-y-1 text-[10px] text-slate-600">
                    {msg.plan.steps.length > 0 && (
                      <ol className="list-decimal pl-4 space-y-0.5">
                        {msg.plan.steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                    )}
                    {msg.plan.engine && (
                      <div>
                        <span className="font-semibold text-slate-700">Silnik:</span>{' '}
                        <span className="font-mono">{msg.plan.engine}</span>
                      </div>
                    )}
                    {msg.plan.uiBlocks && msg.plan.uiBlocks.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-700">Klocki:</span>{' '}
                        {msg.plan.uiBlocks.join(' → ')}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>
          </div>
        ))}

        {activeBusy && (
          <div className="flex items-center gap-2 text-xs text-slate-500 px-1 py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
            <span>
              {isReportMode
                ? 'Analizuję JSON-y dokumentów raportu…'
                : 'Przetwarzam polecenie…'}
            </span>
          </div>
        )}

        {!isReportMode && pendingClarification && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs font-semibold text-slate-900">
              <HelpCircle className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>{pendingClarification.question}</span>
            </div>
            <div className="space-y-1.5">
              {pendingClarification.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isRunningCommand}
                  onClick={() =>
                    onSubmitCommand(opt.refinedPrompt, {
                      preferredViewOverride: opt.preferredView,
                      isClarificationAnswer: true,
                    })
                  }
                  className="w-full text-left rounded-lg border border-blue-200 bg-white hover:bg-blue-600 hover:text-white px-3 py-2 text-xs font-semibold transition cursor-pointer"
                >
                  <div>{opt.label}</div>
                  {opt.description && (
                    <div className="text-[11px] font-normal opacity-80 mt-0.5">
                      {opt.description}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isReportMode && unsupportedInfo && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs font-semibold text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{unsupportedInfo.reason}</span>
            </div>
            {unsupportedInfo.closestAlternativeFn && (
              <button
                type="button"
                onClick={() => onRunAlternative(unsupportedInfo.closestAlternativeFn!)}
                className="w-full rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Uruchom alternatywę: {unsupportedInfo.closestAlternativeFn.name}
              </button>
            )}
          </div>
        )}

        {!isReportMode && commandNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{commandNotice}</span>
          </div>
        )}

        {!isReportMode && commandError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {commandError}
          </div>
        )}
      </div>

      {/* Pole wpisywania przyklejone do dołu */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isReportMode) {
            void askAboutReport(commandInput);
          } else {
            onSubmitCommand(commandInput);
          }
        }}
        className="shrink-0 p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={commandInput}
          onChange={(e) => onChangeCommandInput(e.target.value)}
          placeholder={
            isReportMode
              ? 'Zapytaj o ten raport...'
              : 'Zapytaj AI lub utwórz nowy widok...'
          }
          className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
        />
        <button
          type="submit"
          disabled={activeBusy || !commandInput.trim()}
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 p-2.5 text-white transition cursor-pointer shrink-0"
          title="Wyślij"
        >
          {activeBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </aside>
  );
}
