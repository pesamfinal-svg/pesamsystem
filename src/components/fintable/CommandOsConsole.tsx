'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Code2,
  Eye,
  LayoutGrid,
  Loader2,
  Pin,
  PinOff,
  Play,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import {
  executeWorkspaceFunction,
  matchSavedFunctionOrInstantAction,
} from '@/lib/fintable/workspaceFunctions';
import type {
  ConstructionSite,
  EmployeeProfile,
  IncomingDocumentRecord,
  OperatorProfile,
  WorkspaceFunction,
  WorkspaceFunctionExecutionResult,
} from '@/lib/fintable/types';
import type { OriginalPreviewRequest } from './OriginalDocumentModal';

interface CommandOsConsoleProps {
  activeOperator: OperatorProfile;
  records: IncomingDocumentRecord[];
  sites: ConstructionSite[];
  employees: EmployeeProfile[];
  savedFunctions: WorkspaceFunction[];
  pinnedFunctionIdsForActiveUser: Set<string>;
  externalInspectFn: WorkspaceFunction | null;
  onClearExternalInspect: () => void;
  onSaveFunction: (fn: WorkspaceFunction) => void;
  onDeleteFunction: (fnId: string) => void;
  onTogglePinWidget: (fn: WorkspaceFunction) => void;
  onExecuteSystemAction: (fn: WorkspaceFunction) => string | void;
  onOpenOriginal: (req: OriginalPreviewRequest) => void;
  onUpdateApproval: (
    documentId: string,
    status: 'PODPISANY_RECZNIE' | 'ZAKWESTIONOWANY'
  ) => void;
}

const STARTER_COMMANDS = [
  { label: 'Wgraj nowy dokument', query: 'Wgraj nowy dokument' },
  { label: 'Wyszukaj pozycję w WZ', query: 'Wyszukaj w WZ wszystkie pozycje' },
  { label: 'WZ bez podpisu', query: 'WZ bez podpisu' },
  { label: 'Dodaj pracownika Monika', query: 'Dodaj pracownika Monika, biuro' },
];

export const CommandOsConsole: React.FC<CommandOsConsoleProps> = ({
  activeOperator,
  records,
  sites,
  employees,
  savedFunctions,
  pinnedFunctionIdsForActiveUser,
  externalInspectFn,
  onClearExternalInspect,
  onSaveFunction,
  onDeleteFunction,
  onTogglePinWidget,
  onExecuteSystemAction,
  onOpenOriginal,
  onUpdateApproval,
}) => {
  const [input, setInput] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<WorkspaceFunctionExecutionResult | null>(null);
  const [activeOriginLabel, setActiveOriginLabel] = useState<string>('');
  const [showBookmarksDrawer, setShowBookmarksDrawer] = useState(false);
  const [showJsonSpec, setShowJsonSpec] = useState(false);
  const [expandedBookmarkJsonId, setExpandedBookmarkJsonId] = useState<string | null>(null);

  const visibleSavedFunctions = useMemo(
    () =>
      savedFunctions.filter(
        (f) => f.scope === 'SHARED' || f.ownerOperatorId === activeOperator.id
      ),
    [savedFunctions, activeOperator.id]
  );

  // Re-run active result live when documents change (e.g. user clicked "Podpisz" right inside result)
  useEffect(() => {
    if (!activeResult || activeResult.fn.spec.kind === 'SYSTEM_ACTION') return;
    const refreshed = executeWorkspaceFunction(activeResult.fn, records, sites);
    setActiveResult(refreshed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, sites]);

  // Open full result when user clicks "Pełny wynik" on a pinned widget
  useEffect(() => {
    if (!externalInspectFn) return;
    const exec = executeWorkspaceFunction(externalInspectFn, records, sites);
    setActiveResult(exec);
    setActiveOriginLabel('Widget pulpitu · 0 zł AI');
    setShowJsonSpec(false);
    setErrorMsg(null);
    onClearExternalInspect();
  }, [externalInspectFn, records, sites, onClearExternalInspect]);

  const runFunctionImmediately = (fn: WorkspaceFunction, originLabel: string) => {
    setErrorMsg(null);
    setShowJsonSpec(false);
    if (fn.spec.kind === 'SYSTEM_ACTION') {
      const notice = onExecuteSystemAction(fn);
      setActiveOriginLabel(originLabel);
      setActiveResult({
        fn,
        executedAtIso: new Date().toISOString(),
        durationMs: 1,
        headline: notice || fn.summary || fn.name,
        totalNet: 0,
        totalGross: 0,
        actionNotice: notice || fn.summary,
      });
      return;
    }
    const exec = executeWorkspaceFunction(fn, records, sites);
    setActiveOriginLabel(originLabel);
    setActiveResult(exec);
  };

  const handleSubmitCommand = async (rawQuery?: string) => {
    const q = (rawQuery ?? input).trim();
    if (!q || isBuilding) return;
    setErrorMsg(null);

    // 1. Try 0-PLN deterministic local match against saved functions or instant actions
    const localHit = matchSavedFunctionOrInstantAction(q, savedFunctions, activeOperator.id);
    if (localHit) {
      const isInstant = localHit.spec.kind === 'SYSTEM_ACTION';
      runFunctionImmediately(
        localHit,
        isInstant ? 'Akcja natychmiastowa · 0 zł AI' : 'Zapisana zakładka · 0 zł AI'
      );
      return;
    }

    // 2. Ask AI Function Builder Agent (gemini-3.5-flash-lite) to compile a new reusable function
    setIsBuilding(true);
    try {
      const res = await fetch('/api/fintable/os/build-function', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          operatorId: activeOperator.id,
          operatorName: activeOperator.name,
          operatorRole: activeOperator.role,
          siteNames: sites.map((s) => s.name),
          supplierNames: Array.from(new Set(records.map((r) => r.dostawca.nazwa))).slice(0, 30),
          employeeNames: employees.map((e) => e.name),
        }),
      });
      const data = (await res.json()) as { fn?: WorkspaceFunction; error?: string };
      if (!res.ok || !data.fn) {
        throw new Error(data.error || 'Agent nie mógł utworzyć funkcji dla tego polecenia.');
      }
      runFunctionImmediately(
        data.fn,
        `Nowa funkcja · ${data.fn.createdByModel || 'gemini-3.5-flash-lite'}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Błąd połączenia z Agentem Tworzenia Funkcji.'
      );
    } finally {
      setIsBuilding(false);
    }
  };

  const isActiveFnSaved = Boolean(
    activeResult && savedFunctions.some((f) => f.id === activeResult.fn.id)
  );
  const isActiveFnPinned = Boolean(
    activeResult && pinnedFunctionIdsForActiveUser.has(activeResult.fn.id)
  );

  return (
    <section
      aria-label="Centrum Poleceń i Agent Funkcji"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Unified Command Input Row */}
      <div className="px-3.5 py-2.5 flex flex-col gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitCommand();
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isBuilding}
            placeholder="Wpisz polecenie lub czego szukasz (np. „Wyszukaj w WZ styropian”, „Wgraj nowy dokument”, „Dodaj pracownika Monika, biuro”)..."
            className="min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50"
          />

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              disabled={isBuilding || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isBuilding ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Tworzę funkcję...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Uruchom
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowBookmarksDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showBookmarksDrawer
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Zakładki ({visibleSavedFunctions.length})
            </button>
          </div>
        </form>

        {/* Quiet 1-line quick starters + active user hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400">Skróty:</span>
            {STARTER_COMMANDS.map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                disabled={isBuilding}
                onClick={() => {
                  setInput(cmd.query);
                  void handleSubmitCommand(cmd.query);
                }}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap"
              >
                {cmd.label}
              </button>
            ))}
          </div>

          <span className="hidden md:inline text-slate-400">
            Nowe zapytania kompiluje Agent Funkcji · zapisane działają za 0 zł AI i można je przypiąć jako widget
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="border-t border-red-200 bg-red-50 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-red-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* INLINE EXECUTION RESULT PANEL */}
      {activeResult && (
        <div className="border-t border-slate-200 bg-slate-50/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {activeResult.fn.name}
                </h3>
                <span className="text-[11px] text-slate-500">· {activeOriginLabel}</span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  · {activeResult.durationMs} ms
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{activeResult.headline}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {activeResult.fn.spec.kind !== 'SYSTEM_ACTION' && (
                <>
                  <button
                    type="button"
                    onClick={() => onSaveFunction(activeResult.fn)}
                    disabled={isActiveFnSaved}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isActiveFnSaved
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {isActiveFnSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        W zakładkach
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        Zapisz w zakładkach
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePinWidget(activeResult.fn)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActiveFnPinned
                        ? 'border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isActiveFnPinned ? (
                      <>
                        <PinOff className="h-3.5 w-3.5" />
                        Odepnij widget
                      </>
                    ) : (
                      <>
                        <Pin className="h-3.5 w-3.5" />
                        Przypnij jako Widget ({activeOperator.name.split(' ')[0]})
                      </>
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowJsonSpec((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                title="Pokaż skompilowaną definicję JSON funkcji"
              >
                <Code2 className="h-3.5 w-3.5" />
                JSON
              </button>

              <button
                type="button"
                onClick={() => setActiveResult(null)}
                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900"
                title="Zamknij wynik"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showJsonSpec && (
            <div className="border-b border-slate-200 bg-slate-950 px-3.5 py-2.5 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-48">
              <pre className="whitespace-pre-wrap break-words">
                {JSON.stringify(
                  {
                    id: activeResult.fn.id,
                    name: activeResult.fn.name,
                    summary: activeResult.fn.summary,
                    commandTriggers: activeResult.fn.commandTriggers,
                    spec: activeResult.fn.spec,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}

          {/* Totals bar for query results */}
          {activeResult.fn.spec.kind !== 'SYSTEM_ACTION' && (
            <div className="px-3.5 py-2 border-b border-slate-200/70 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>
                Suma Netto:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {fmtMoney(activeResult.totalNet)} PLN
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Suma Brutto:{' '}
                <strong className="font-mono tabular-nums text-blue-700">
                  {fmtMoney(activeResult.totalGross)} PLN
                </strong>
              </span>
            </div>
          )}

          {/* Result Table: Line Items */}
          {activeResult.items && activeResult.items.length > 0 && (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Pozycja / Towar</th>
                    <th className="px-3 py-2 font-semibold">Dokument · Dostawca</th>
                    <th className="px-3 py-2 font-semibold">Budowa</th>
                    <th className="px-3 py-2 font-semibold text-right">Ilość</th>
                    <th className="px-3 py-2 font-semibold text-right">Brutto</th>
                    <th className="px-3 py-2 font-semibold text-right">Akcja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white">
                  {activeResult.items.map((hit) => (
                    <tr
                      key={`${hit.documentId}_${hit.lineLp}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{hit.productName}</div>
                        {hit.categoryLabel && (
                          <div className="text-[11px] text-slate-500">{hit.categoryLabel}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        <div className="font-medium">
                          {hit.documentNumber}{' '}
                          <span className="font-normal text-slate-400">· {hit.documentType}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                          {hit.supplierName} · {hit.issueDate}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{hit.siteLabel}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {hit.quantity !== null ? `${hit.quantity} ${hit.unit}` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {hit.grossValue !== null ? `${fmtMoney(hit.grossValue)} PLN` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenOriginal({
                              documentId: hit.documentId,
                              documentNumber: hit.documentNumber,
                              supplierName: hit.supplierName,
                              highlightLabel: hit.productName,
                              highlightBbox: hit.bbox,
                              initialLoupeOpen: true,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3 w-3" />
                          Skan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Result Table: Documents */}
          {activeResult.documents && activeResult.documents.length > 0 && (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Dokument</th>
                    <th className="px-3 py-2 font-semibold">Dostawca</th>
                    <th className="px-3 py-2 font-semibold">Status podpisu</th>
                    <th className="px-3 py-2 font-semibold text-right">Brutto</th>
                    <th className="px-3 py-2 font-semibold text-right">Akcje</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white">
                  {activeResult.documents.map((doc) => {
                    const st = doc.obiegPodpisow?.status;
                    const isSigned =
                      st === 'PODPISANY_AUTOMATYCZNIE' ||
                      st === 'PODPISANY_RECZNIE' ||
                      st === 'NIE_WYMAGA_PODPISU';
                    return (
                      <tr
                        key={doc.meta.documentId}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{doc.dokument.numer}</div>
                          <div className="text-[11px] text-slate-500">
                            {doc.dokument.typ} · {doc.dokument.dataWystawienia || '—'} ·{' '}
                            {doc.tabelaPozycji.length} poz.
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="text-slate-800 truncate max-w-[240px]">
                            {doc.dostawca.nazwa}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            NIP {doc.dostawca.nip}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              isSigned
                                ? 'text-emerald-700 font-medium'
                                : st === 'ZAKWESTIONOWANY'
                                  ? 'text-red-700 font-medium'
                                  : 'text-amber-700 font-medium'
                            }
                          >
                            {isSigned
                              ? 'Podpisany'
                              : st === 'ZAKWESTIONOWANY'
                                ? 'Zakwestionowany'
                                : 'Oczekuje na podpis'}
                          </span>
                          {doc.weryfikacjaPodpisuFizycznego?.pracownikNazwa && (
                            <div className="text-[11px] text-slate-500">
                              Podpis fizyczny: {doc.weryfikacjaPodpisuFizycznego.pracownikNazwa}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {fmtMoney(doc.podsumowanie.razemBrutto ?? 0)} PLN
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap space-x-1.5">
                          {!isSigned && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateApproval(doc.meta.documentId, 'PODPISANY_RECZNIE')
                              }
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Check className="h-3 w-3" />
                              Podpisz
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenOriginal({
                                documentId: doc.meta.documentId,
                                documentNumber: doc.dokument.numer,
                                supplierName: doc.dostawca.nazwa,
                                supplierNip: doc.dostawca.nip,
                                templateId: doc.meta.templateId,
                                initialLoupeOpen: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            Skan
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Result Table: Site / Supplier Summary */}
          {activeResult.summaryRows && activeResult.summaryRows.length > 0 && (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Nazwa</th>
                    <th className="px-3 py-2 font-semibold text-right">Dokumenty</th>
                    <th className="px-3 py-2 font-semibold text-right">Bez podpisu</th>
                    <th className="px-3 py-2 font-semibold text-right">Netto</th>
                    <th className="px-3 py-2 font-semibold text-right">Brutto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white">
                  {activeResult.summaryRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50 transition-colors">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{row.label}</div>
                        {row.sublabel && (
                          <div className="text-[11px] font-mono text-slate-400">{row.sublabel}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                        {row.docCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">
                        {row.unsignedCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                        {fmtMoney(row.totalNet)} PLN
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {fmtMoney(row.totalGross)} PLN
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SAVED FUNCTIONS BOOKMARKS DRAWER */}
      {showBookmarksDrawer && (
        <div className="border-t border-slate-200 bg-slate-50 px-3.5 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <LayoutGrid className="h-3.5 w-3.5 text-slate-600" />
              <span className="font-semibold text-slate-900">
                Zapisane funkcje i zakładki dla: {activeOperator.name} ({activeOperator.role})
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Każdą zakładkę możesz uruchomić za 0 zł AI lub przypiąć jako własny widget na pulpicie
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {visibleSavedFunctions.map((fn) => {
              const isPinned = pinnedFunctionIdsForActiveUser.has(fn.id);
              const isJsonOpen = expandedBookmarkJsonId === fn.id;
              const isBuiltIn = fn.createdByModel === 'built-in';
              return (
                <div
                  key={fn.id}
                  className="rounded-md border border-slate-200 bg-white p-2.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-xs text-slate-900 leading-snug">
                        {fn.name}
                      </div>
                      <span className="shrink-0 text-[10px] font-mono text-slate-400">
                        {isBuiltIn ? 'wbudowana' : 'AI'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{fn.summary}</p>
                  </div>

                  {isJsonOpen && (
                    <pre className="rounded bg-slate-950 p-2 text-[10px] font-mono text-slate-200 overflow-x-auto max-h-28 whitespace-pre-wrap break-words">
                      {JSON.stringify(fn.spec, null, 2)}
                    </pre>
                  )}

                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setInput(fn.sourcePrompt || fn.name);
                        runFunctionImmediately(fn, 'Zapisana zakładka · 0 zł AI');
                      }}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Play className="h-3 w-3" />
                      Uruchom
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePinWidget(fn)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          isPinned
                            ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isPinned ? (
                          <>
                            <PinOff className="h-3 w-3" />
                            Odepnij
                          </>
                        ) : (
                          <>
                            <Pin className="h-3 w-3" />
                            Widget
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBookmarkJsonId(isJsonOpen ? null : fn.id)
                        }
                        className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:text-slate-900"
                        title="Podgląd JSON"
                      >
                        <Code2 className="h-3 w-3" />
                      </button>

                      {!isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => onDeleteFunction(fn.id)}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:text-red-600"
                          title="Usuń zakładkę"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
