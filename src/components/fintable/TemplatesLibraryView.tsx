'use client';
import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, CloudUpload, Copy, FilePlus2, Search, Sparkles, Trash2 } from 'lucide-react';
import { getTemplateLifecycleStatus, getTemplateSchemaVersion } from '@/lib/fintable/incomingRouter';
import {
  formatTemplateAsJson,
  validateContractorTemplateJson,
} from '@/lib/fintable/templateSynthesizer';
import type { ContractorTemplate, DocumentAuditRecord } from '@/lib/fintable/types';
import { TemplateJsonTreeView } from './TemplateJsonTreeView';

interface TemplatesLibraryViewProps {
  templates: ContractorTemplate[];
  audits: DocumentAuditRecord[];
  isSignedIn: boolean;
  isSaving?: boolean;
  onSaveTemplate: (template: ContractorTemplate) => void;
  onApproveTemplate?: (template: ContractorTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onClearAllTemplates: () => void;
  onRestorePresets: () => void;
  onApplyTemplateToEditor: (template: ContractorTemplate) => void;
}

export function TemplatesLibraryView({
  templates,
  audits,
  isSignedIn,
  isSaving = false,
  onSaveTemplate,
  onApproveTemplate,
  onDeleteTemplate,
  onClearAllTemplates,
  onRestorePresets,
  onApplyTemplateToEditor,
}: TemplatesLibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [embeddingQuery, setEmbeddingQuery] = useState('');
  const [embeddingScores, setEmbeddingScores] = useState<Record<string, number>>({});
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [detailViewMode, setDetailViewMode] = useState<'tree' | 'json'>('tree');

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? templates
      : templates.filter(
          (t) =>
            t.contractorName.toLowerCase().includes(q) ||
            t.contractorNip.toLowerCase().includes(q) ||
            t.documentType.toLowerCase().includes(q) ||
            t.verbalDescription.toLowerCase().includes(q)
        );
    if (Object.keys(embeddingScores).length > 0) {
      return [...list].sort(
        (a, b) => (embeddingScores[b.id] ?? 0) - (embeddingScores[a.id] ?? 0)
      );
    }
    return list;
  }, [templates, searchQuery, embeddingScores]);

  // Group saved templates into a 2-level tree: Contractor (NIP / Name) -> Document Types (WZ, FAKTURA_VAT, ...)
  const groupedContractors = useMemo(() => {
    const groups = new Map<
      string,
      {
        groupKey: string;
        contractorName: string;
        contractorNip: string;
        items: ContractorTemplate[];
      }
    >();
    for (const tpl of filteredTemplates) {
      const nipClean = tpl.contractorNip.trim().toUpperCase();
      const hasRealNip =
        nipClean.length >= 6 && !/^(BRAK|BRAKNIP|NONE|NULL)$/.test(nipClean);
      const groupKey = hasRealNip
        ? `nip:${nipClean}`
        : `name:${tpl.contractorName.trim().toLowerCase()}`;
      const existing = groups.get(groupKey);
      if (existing) {
        existing.items.push(tpl);
      } else {
        groups.set(groupKey, {
          groupKey,
          contractorName: tpl.contractorName,
          contractorNip: tpl.contractorNip,
          items: [tpl],
        });
      }
    }
    return Array.from(groups.values());
  }, [filteredTemplates]);

  const activeTemplate =
    filteredTemplates.find((t) => t.id === selectedId) ?? filteredTemplates[0] ?? null;

  const handleSemanticMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!embeddingQuery.trim() || templates.length === 0) return;
    setMatchingBusy(true);
    setMatchError(null);
    try {
      const res = await fetch('/api/fintable/templates/match-embedding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headersText: embeddingQuery, templates }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Nie udało się dopasować wzorców.');
      }
      const nextScores: Record<string, number> = {};
      for (const item of data.ranked ?? []) {
        nextScores[item.templateId] = item.score;
      }
      setEmbeddingScores(nextScores);
      if (data.ranked?.[0]?.templateId) {
        setSelectedId(data.ranked[0].templateId);
      }
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Błąd dopasowania semantycznego.');
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleCopy = async (tpl: ContractorTemplate) => {
    await navigator.clipboard.writeText(formatTemplateAsJson(tpl));
    setCopiedId(tpl.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleImportJson = () => {
    const check = validateContractorTemplateJson(importDraft);
    if (!check.valid || !check.data) {
      setImportError(check.error ?? 'Nieprawidłowy schemat JSON wzorca.');
      return;
    }
    const safeId =
      check.data.id ??
      `tpl_${check.data.contractorNip}_${check.data.documentType}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const newTpl: ContractorTemplate = {
      ...check.data,
      id: safeId,
      sampleCount: 1,
      source: 'builtin',
    };
    onSaveTemplate(newTpl);
    setSelectedId(safeId);
    setImportDraft('');
    setImportError(null);
    setShowImportBox(false);
  };

  return (
    <div className="space-y-6">
      {/* Search and Semantic Embedding Matching Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="template-search-input" className="sr-only">
            Szukaj wzorca kontrahenta
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="template-search-input"
            type="text"
            placeholder="Szukaj po NIP, nazwie kontrahenta lub typie dokumentu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <form onSubmit={handleSemanticMatch} className="flex flex-wrap items-center gap-2 flex-1 max-w-2xl">
          <label htmlFor="embedding-header-input" className="sr-only">
            Dopasuj układ kolumn przez embeddingi
          </label>
          <input
            id="embedding-header-input"
            type="text"
            placeholder="Wklej surowe nagłówki kolumn (np. Lp. Nazwa J.m. Cena netto) do dopasowania embeddingowego..."
            value={embeddingQuery}
            onChange={(e) => setEmbeddingQuery(e.target.value)}
            className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
          <button
            type="submit"
            disabled={matchingBusy || !embeddingQuery.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {matchingBusy ? 'Dopasowywanie...' : 'Dopasuj układ (gemini-embedding-2)'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowImportBox((v) => !v);
              setImportError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Importuj JSON
          </button>
        </form>
      </div>

      {showImportBox && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              Wklej schemat JSON wzorca kontrahenta (drzewo kategorii lub format płaski)
            </h3>
            <button
              type="button"
              onClick={() => setShowImportBox(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Zamknij
            </button>
          </div>
          <textarea
            rows={8}
            spellCheck={false}
            value={importDraft}
            onChange={(e) => {
              setImportDraft(e.target.value);
              setImportError(null);
            }}
            placeholder='{"dostawca": {"nazwa": "...", "nip": "..."}, "dokument": {"typ": "WZ"}, "tabela": {...}}'
            className="w-full font-mono text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
          {importError && (
            <div className="text-xs text-red-700 font-medium">{importError}</div>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!importDraft.trim() || isSaving}
              onClick={handleImportJson}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              {isSaving ? 'Zapisywanie...' : 'Waliduj i zapisz wzorzec'}
            </button>
          </div>
        </div>
      )}

      {matchError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-xs text-red-800">
          {matchError}
        </div>
      )}

      {/* Split Master-Detail: Contractor -> Document Type Tree on Left, Categorized JSON Tree on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Contractor -> Document Type Tree */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Drzewo dostawców ({groupedContractors.length} · {filteredTemplates.length} wzorców)
              </h2>
              <span className="text-[11px] text-slate-500">
                {isSignedIn ? 'Synchronizacja Firestore' : 'Lokalna pamięć przeglądarki'}
              </span>
            </div>

            {templates.length > 0 ? (
              confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearAllTemplates();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 rounded hover:bg-red-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    Potwierdź ({templates.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
                  >
                    Anuluj
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Wyczyść
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={onRestorePresets}
                className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                Przywróć bazowy
              </button>
            )}
          </div>

          {groupedContractors.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Brak wzorców pasujących do wyszukiwania. Przeanalizuj dokument w Analizatorze i zapisz jego wzorzec.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {groupedContractors.map((group) => (
                <div key={group.groupKey} className="p-3 space-y-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {group.contractorName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      NIP: {group.contractorNip}
                    </div>
                  </div>
                  <div className="pl-3 border-l-2 border-slate-200 space-y-1">
                    {group.items.map((tpl) => {
                      const isSelected = activeTemplate?.id === tpl.id;
                      const score = embeddingScores[tpl.id];
                      const virtualCount = tpl.columns.filter(
                        (c) => c.columnSource === 'VIRTUAL'
                      ).length;
                      const printedCount = tpl.columns.length - virtualCount;
                      const ver = getTemplateSchemaVersion(tpl);
                      const lifecycle = getTemplateLifecycleStatus(tpl);
                      const statusLabel =
                        lifecycle === 'ACTIVE'
                          ? 'Aktywny'
                          : lifecycle === 'DRAFT'
                            ? 'Roboczy'
                            : 'Archiwalny';
                      const statusTone =
                        lifecycle === 'ACTIVE'
                          ? 'text-emerald-700'
                          : lifecycle === 'DRAFT'
                            ? 'text-amber-700'
                            : 'text-slate-400';
                      return (
                        <div
                          key={tpl.id}
                          className={`flex items-center justify-between gap-2 rounded px-2.5 py-1.5 transition-colors ${
                            isSelected
                              ? 'bg-blue-50 border border-blue-200'
                              : 'hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedId(tpl.id)}
                            className="text-left flex-1 min-w-0"
                          >
                            <div className="flex items-baseline gap-1.5 text-xs font-mono">
                              <span className="font-semibold text-slate-800">
                                {tpl.documentType}
                              </span>
                              <span className="text-slate-400">v{ver}</span>
                              <span className="text-slate-300">·</span>
                              <span className={`font-sans text-[11px] font-medium ${statusTone}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {virtualCount > 0
                                ? `${printedCount} kol. + ${virtualCount} fx`
                                : `${printedCount} kolumn`}
                              {score !== undefined ? ` · ${(score * 100).toFixed(0)}%` : ''}
                            </div>
                          </button>

                          <button
                            type="button"
                            aria-label={`Usuń wzorzec ${tpl.contractorName} (${tpl.documentType})`}
                            onClick={() => onDeleteTemplate(tpl.id)}
                            className="p-1 text-slate-400 hover:text-red-600 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Template Detail: Categorized JSON Tree or Raw Categorized JSON */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {activeTemplate ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {activeTemplate.contractorName} ·{' '}
                    <span className="font-mono text-blue-700">{activeTemplate.documentType}</span>{' '}
                    <span className="font-mono text-xs text-slate-500">
                      v{getTemplateSchemaVersion(activeTemplate)}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    NIP: {activeTemplate.contractorNip} ·{' '}
                    <span
                      className={
                        getTemplateLifecycleStatus(activeTemplate) === 'ACTIVE'
                          ? 'text-emerald-700 font-semibold'
                          : getTemplateLifecycleStatus(activeTemplate) === 'DRAFT'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500'
                      }
                    >
                      {getTemplateLifecycleStatus(activeTemplate) === 'ACTIVE'
                        ? 'Aktywny (szybka ścieżka)'
                        : getTemplateLifecycleStatus(activeTemplate) === 'DRAFT'
                          ? 'Roboczy (oczekuje na zatwierdzenie)'
                          : 'Archiwalny'}
                    </span>{' '}
                    · {activeTemplate.mathMode} · {activeTemplate.vatAggregationMode} ·{' '}
                    {activeTemplate.source === 'firestore' ? 'Firestore' : 'Lokalny'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onApproveTemplate &&
                    getTemplateLifecycleStatus(activeTemplate) !== 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onApproveTemplate(activeTemplate)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Zatwierdź wzorzec
                      </button>
                    )}

                  <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setDetailViewMode('tree')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors ${
                        detailViewMode === 'tree'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Drzewo kategorii
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailViewMode('json')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors ${
                        detailViewMode === 'json'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Surowy JSON
                    </button>
                  </div>

                  {isSignedIn && activeTemplate.source !== 'firestore' && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onSaveTemplate(activeTemplate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      Firestore
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(activeTemplate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    {copiedId === activeTemplate.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === activeTemplate.id ? 'Skopiowano' : 'Kopiuj JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyTemplateToEditor(activeTemplate)}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
                  >
                    Użyj w Analizatorze
                  </button>
                </div>
              </div>

              <div className="p-4">
                {detailViewMode === 'tree' ? (
                  <TemplateJsonTreeView template={activeTemplate} />
                ) : (
                  <pre className="font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded p-3 overflow-x-auto max-h-[640px] leading-relaxed">
                    {formatTemplateAsJson(activeTemplate)}
                  </pre>
                )}
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">
              Wybierz wzorzec kontrahenta z drzewa po lewej stronie.
            </div>
          )}
        </div>
      </div>

      {/* Document Audit History (Firestore) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Historia audytów matematycznych dokumentów ({audits.length})
          </h2>
          <span className="text-xs text-slate-500">
            {isSignedIn
              ? 'Zsynchronizowano z kolekcją documentAudits w Firestore'
              : 'Zaloguj się przez Google, aby zapisywać historię audytów w Firestore'}
          </span>
        </div>

        {audits.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Brak zapisanych audytów dokumentów. Kliknij „Zapisz audyt w historii” po weryfikacji dokumentu.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-3 font-medium">Dokument</th>
                  <th className="py-2 px-3 font-medium">Typ</th>
                  <th className="py-2 px-3 font-medium">Kontrahent / NIP</th>
                  <th className="py-2 px-3 font-medium text-right">Netto</th>
                  <th className="py-2 px-3 font-medium text-right">VAT</th>
                  <th className="py-2 px-3 font-medium text-right">Brutto</th>
                  <th className="py-2 px-3 font-medium text-right">Status matematyczny</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {audits.map((aud) => (
                  <tr key={aud.id}>
                    <td className="py-2 px-3 font-mono font-medium text-slate-900">
                      {aud.documentNumber}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{aud.documentType}</td>
                    <td className="py-2 px-3 text-slate-700">
                      {aud.contractorName} · <span className="font-mono">{aud.contractorNip}</span>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right">
                      {aud.totalNet.toFixed(2)} {aud.currency}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right">
                      {aud.totalVat.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold">
                      {aud.totalGross.toFixed(2)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-medium ${
                        aud.mathVerified ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {aud.mathVerified ? 'Zweryfikowano' : 'Rozbieżność'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
