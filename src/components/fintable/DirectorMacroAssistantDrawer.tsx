'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Loader2,
  Plus,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DIRECTOR_STANDARD_FIELDS,
  executeDirectorMacro,
  type DirectorSheetRow,
} from '@/lib/fintable/directorMacroEngine';
import type {
  DirectorCustomColumnDef,
  DirectorMacroRecord,
  DirectorMacroStep,
} from '@/lib/fintable/types';

interface SuggestedColumn {
  key: string;
  label: string;
  type: DirectorCustomColumnDef['type'];
  options?: string[];
  syncToSiteDossier: boolean;
  dossierTaxonomyKey?: string;
  reasonPl?: string;
}

interface DirectorMacroAssistantDrawerProps {
  open: boolean;
  initialMode?: 'ai' | 'form';
  editingMacro: DirectorMacroRecord | null;
  defaultTabGroup?: string;
  existingTabGroups?: string[];
  existingSubGroupsByTab?: Record<string, string[]>;
  allRows: DirectorSheetRow[];
  customColumns: DirectorCustomColumnDef[];
  getAuthToken: () => Promise<string | null>;
  onSaveMacro: (payload: {
    macroId?: string;
    name: string;
    tabGroup?: string;
    subGroup?: string;
    description: string;
    pinned: boolean;
    visibility: 'SHARED_MANAGEMENT' | 'PRIVATE';
    steps: DirectorMacroStep[];
  }) => Promise<void>;
  onApplyTempSteps: (steps: DirectorMacroStep[], name?: string) => void;
  onAddCustomColumn: (col: Partial<DirectorCustomColumnDef>) => Promise<void>;
  onClose: () => void;
}

function summarizeStepPl(step: DirectorMacroStep): string {
  switch (step.type) {
    case 'filter':
      return `Filtr: ${step.field} ${step.operator} ${Array.isArray(step.value) ? step.value.join(', ') : String(step.value ?? '')}`;
    case 'computed_column':
      return `Kolumna „${step.label}”: ${step.expression}`;
    case 'group_by':
      return `Grupuj po: ${step.groupFields.join(', ')} (${step.aggregations.map((a) => `${a.op}(${a.field})`).join(', ')})`;
    case 'sort':
      return `Sortuj: ${step.field} (${step.direction === 'desc' ? 'malejąco' : 'rosnąco'})`;
    case 'highlight':
      return `Podświetl (${step.color}): ${step.field} ${step.operator} ${step.value}`;
    case 'select_columns':
      return `Kolumny: ${step.visibleColumns.join(', ')}`;
  }
}

export function DirectorMacroAssistantDrawer({
  open,
  initialMode = 'ai',
  editingMacro,
  defaultTabGroup,
  existingTabGroups = [],
  existingSubGroupsByTab = {},
  allRows,
  customColumns,
  getAuthToken,
  onSaveMacro,
  onApplyTempSteps,
  onAddCustomColumn,
  onClose,
}: DirectorMacroAssistantDrawerProps) {
  const [mode, setMode] = useState<'ai' | 'form'>(initialMode);
  const [prompt, setPrompt] = useState('');
  const [thinking, setThinking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explanationPl, setExplanationPl] = useState<string | null>(null);
  const [unsupportedPl, setUnsupportedPl] = useState<string | null>(null);
  const [suggestedCols, setSuggestedCols] = useState<SuggestedColumn[]>([]);

  const [name, setName] = useState('');
  const [tabGroup, setTabGroup] = useState('');
  const [subGroup, setSubGroup] = useState('');
  const [description, setDescription] = useState('');
  const [pinned, setPinned] = useState(true);
  const [visibility, setVisibility] = useState<'SHARED_MANAGEMENT' | 'PRIVATE'>(
    'SHARED_MANAGEMENT'
  );
  const [steps, setSteps] = useState<DirectorMacroStep[]>([]);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
    setExplanationPl(null);
    setUnsupportedPl(null);
    setSuggestedCols([]);
    setPrompt('');
    if (editingMacro) {
      setName(editingMacro.name);
      setTabGroup(editingMacro.tabGroup ?? '');
      setSubGroup(editingMacro.subGroup ?? '');
      setDescription(editingMacro.description);
      setPinned(editingMacro.pinned);
      setVisibility(editingMacro.visibility);
      setSteps(editingMacro.steps.map((s) => ({ ...s })));
    } else {
      setName('');
      setTabGroup(defaultTabGroup ?? '');
      setSubGroup('');
      setDescription('');
      setPinned(true);
      setVisibility('SHARED_MANAGEMENT');
      setSteps([]);
    }
  }, [open, editingMacro, initialMode, defaultTabGroup]);

  const fieldOptions = useMemo(() => {
    return [
      ...DIRECTOR_STANDARD_FIELDS.map((f) => ({ key: f.key, label: f.label })),
      ...customColumns.map((c) => ({ key: `custom.${c.key}`, label: `Własna: ${c.label}` })),
    ];
  }, [customColumns]);

  const availableSubGroups = useMemo(() => {
    const grp = tabGroup.trim();
    if (grp && existingSubGroupsByTab[grp]?.length) {
      return existingSubGroupsByTab[grp];
    }
    return existingSubGroupsByTab.__all__ ?? [];
  }, [tabGroup, existingSubGroupsByTab]);

  const preview = useMemo(() => {
    if (steps.length === 0) return null;
    return executeDirectorMacro(allRows, steps);
  }, [allRows, steps]);

  if (!open) return null;

  const handleAskAi = async () => {
    if (!prompt.trim()) return;
    setThinking(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/director-macro-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          currentMacro:
            steps.length > 0
              ? { name: name || editingMacro?.name, description, steps }
              : null,
          customColumns,
          sampleRows: allRows.slice(0, 5).map((r) => ({
            supplierName: r.supplierName,
            siteName: r.effectiveSiteName,
            productName: r.productName,
            fvNet: r.fvNet,
            wzNet: r.wzNet,
            diff: r.diff,
            category: r.category,
            sourceType: r.sourceType,
          })),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        proposal?: {
          macroName: string;
          description: string;
          explanationPl: string;
          unsupportedPl?: string;
          steps: DirectorMacroStep[];
          suggestedNewColumns?: SuggestedColumn[];
        };
        error?: string;
      };
      if (!res.ok || !json.success || !json.proposal) {
        setError(json.error || 'Asystent AI nie mógł zbudować makra.');
      } else {
        setName((prev) => (prev.trim() ? prev : json.proposal!.macroName));
        setDescription((prev) => (prev.trim() ? prev : json.proposal!.description || ''));
        setSteps(json.proposal.steps);
        setExplanationPl(json.proposal.explanationPl);
        setUnsupportedPl(json.proposal.unsupportedPl?.trim() || null);
        setSuggestedCols(json.proposal.suggestedNewColumns ?? []);
        setPrompt('');
      }
    } catch {
      setError('Błąd połączenia z Asystentem AI Makr.');
    } finally {
      setThinking(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Podaj nazwę makra / pozycji w menu.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveMacro({
        ...(editingMacro ? { macroId: editingMacro.id } : {}),
        name: name.trim(),
        tabGroup: tabGroup.trim() || undefined,
        subGroup: subGroup.trim() || undefined,
        description: description.trim(),
        pinned,
        visibility,
        steps,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać makra.');
    } finally {
      setSaving(false);
    }
  };

  const addManualStep = (type: DirectorMacroStep['type']) => {
    const id = `${type}_${Date.now().toString(36)}`;
    if (type === 'filter') {
      setSteps((p) => [...p, { id, type: 'filter', field: 'diff', operator: 'gt', value: 0 }]);
    } else if (type === 'computed_column') {
      setSteps((p) => [
        ...p,
        {
          id,
          type: 'computed_column',
          columnKey: `kol_${p.length + 1}`,
          label: 'Nowa wyliczana',
          format: 'currency',
          expression: 'fvNet - wzNet',
        },
      ]);
    } else if (type === 'sort') {
      setSteps((p) => [...p, { id, type: 'sort', field: 'fvNet', direction: 'desc' }]);
    } else if (type === 'highlight') {
      setSteps((p) => [
        ...p,
        { id, type: 'highlight', field: 'diff', operator: 'gt', value: 500, color: 'amber' },
      ]);
    } else if (type === 'group_by') {
      setSteps((p) => [
        ...p,
        {
          id,
          type: 'group_by',
          groupFields: ['supplierName'],
          aggregations: [
            { field: 'fvNet', op: 'sum', as: 'suma_fv', label: 'Suma FV', format: 'currency' },
            { field: 'rowKey', op: 'count', as: 'poz', label: 'Liczba poz.' },
          ],
        },
      ]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[72] bg-slate-900/40 backdrop-blur-[1px] flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-xl h-full shadow-2xl border-l border-slate-200 flex flex-col text-xs">
        <header className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-indigo-100 text-indigo-700">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {editingMacro ? `Edycja makra: ${editingMacro.name}` : 'Nowe makro / szybka zakładka'}
              </h3>
              <p className="text-[10px] text-slate-500">
                Bezpieczna receptura JSON (walidacja Zod, zero eval)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Mode switch */}
        <div className="px-4 pt-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
              mode === 'ai'
                ? 'bg-indigo-600 text-white border-indigo-700'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            Asystent AI (opis po polsku)
          </button>
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
              mode === 'form'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Edycja formularzowa ({steps.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {error}
            </div>
          )}

          {/* Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Główna zakładka (istniejąca lub nowa)
              </label>
              <input
                type="text"
                list="director-macro-tab-groups"
                value={tabGroup}
                onChange={(e) => setTabGroup(e.target.value)}
                placeholder="Wybierz istniejącą lub wpisz nową (np. Segregacja)..."
                className="w-full mt-0.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
              />
              {existingTabGroups.length > 0 && (
                <datalist id="director-macro-tab-groups">
                  {existingTabGroups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              )}
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Podmenu (opcjonalnie)
              </label>
              <input
                type="text"
                list="director-macro-sub-groups"
                value={subGroup}
                onChange={(e) => setSubGroup(e.target.value)}
                placeholder="Wybierz istniejące lub wpisz nowe…"
                className="w-full mt-0.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
              />
              {availableSubGroups.length > 0 && (
                <datalist id="director-macro-sub-groups">
                  {availableSubGroups.map((sg) => (
                    <option key={sg} value={sg} />
                  ))}
                </datalist>
              )}
            </div>
            {(existingTabGroups.length > 0 || availableSubGroups.length > 0) && (
              <div className="sm:col-span-2 space-y-1.5">
                {existingTabGroups.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-slate-400 mr-1">Istniejące zakładki:</span>
                    {existingTabGroups.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setTabGroup(g)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                          tabGroup.trim() === g
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
                {availableSubGroups.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-slate-400 mr-1">Istniejące podmenu:</span>
                    <button
                      type="button"
                      onClick={() => setSubGroup('')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                        subGroup.trim() === ''
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Bez podmenu
                    </button>
                    {availableSubGroups.map((sg) => (
                      <button
                        key={sg}
                        type="button"
                        onClick={() => setSubGroup(sg)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                          subGroup.trim() === sg
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Nazwa makra / pozycji w menu
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="np. WZ > 100 zł (AI podpowie, jeśli puste)"
                className="w-full mt-0.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
              />
            </div>
            <div className="sm:col-span-2">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Krótki opis (opcjonalnie)…"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              Przypnij jako szybką zakładkę
            </label>
            <select
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value as 'SHARED_MANAGEMENT' | 'PRIVATE')
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold"
            >
              <option value="SHARED_MANAGEMENT">Wspólne (Dyrekcja + Szef)</option>
              <option value="PRIVATE">Tylko dla mnie (prywatne)</option>
            </select>
          </div>

          {mode === 'ai' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
                <label className="text-[11px] font-extrabold text-indigo-950 block">
                  Opisz po polsku, co ma robić Twoja funkcja / filtr:
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Np. Pokaż tylko pozycje powyżej 500 zł netto, pogrupuj po dostawcy i kategorii, dodaj kolumnę rezerwa = fvNet * 0.1"
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                <button
                  type="button"
                  disabled={thinking || !prompt.trim()}
                  onClick={() => void handleAskAi()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {thinking ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {thinking ? 'Tworzę recepturę…' : steps.length > 0 ? 'Zmodyfikuj recepturę z AI' : 'Wygeneruj recepturę z AI'}
                </button>
              </div>

              {unsupportedPl && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-rose-950 leading-relaxed">
                  <strong>Czego nie da się zrobić tym silnikiem:</strong> {unsupportedPl}
                </div>
              )}

              {explanationPl && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950 leading-relaxed">
                  <strong>Asystent AI:</strong> {explanationPl}
                </div>
              )}

              {suggestedCols.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                  <div className="text-[11px] font-extrabold text-amber-950">
                    Zaproponowane nowe kolumny użytkownika:
                  </div>
                  {suggestedCols.map((sc) => (
                    <div
                      key={sc.key}
                      className="flex items-center justify-between gap-2 bg-white rounded-lg border border-amber-200 p-2"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {sc.label}{' '}
                          <span className="font-mono text-[10px] text-slate-500">
                            ({sc.type})
                          </span>
                        </div>
                        {sc.reasonPl && (
                          <div className="text-[10px] text-slate-600">{sc.reasonPl}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await onAddCustomColumn({
                            key: sc.key,
                            label: sc.label,
                            type: sc.type,
                            options: sc.options,
                            syncToSiteDossier: sc.syncToSiteDossier,
                            dossierTaxonomyKey: sc.dossierTaxonomyKey,
                            defaultVisible: true,
                          });
                          setSuggestedCols((prev) => prev.filter((x) => x.key !== sc.key));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] cursor-pointer shrink-0"
                      >
                        + Dodaj kolumnę
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Współtworzenie formularza z AI */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 space-y-1.5">
                <div className="text-[10px] font-extrabold text-indigo-950 flex items-center gap-1">
                  <Bot className="w-3.5 h-3.5 text-indigo-600" />
                  Współtwórz z AI (dopisz lub zmień kroki w formularzu):
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && prompt.trim() && !thinking) {
                        e.preventDefault();
                        void handleAskAi();
                      }
                    }}
                    placeholder="Np. dodaj filtr fvNet > 200 i podświetl różnice na czerwono"
                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={thinking || !prompt.trim()}
                    onClick={() => void handleAskAi()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    {thinking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    Zastosuj
                  </button>
                </div>
              </div>

              {unsupportedPl && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-rose-950 text-[11px] leading-relaxed">
                  <strong>Czego nie da się zrobić tym silnikiem:</strong> {unsupportedPl}
                </div>
              )}

              {explanationPl && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-emerald-950 text-[11px] leading-relaxed">
                  <strong>Asystent AI:</strong> {explanationPl}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { type: 'filter', label: '+ Filtr' },
                    { type: 'computed_column', label: '+ Kolumna wyliczana' },
                    { type: 'group_by', label: '+ Grupowanie' },
                    { type: 'sort', label: '+ Sortowanie' },
                    { type: 'highlight', label: '+ Podświetlenie' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.type}
                    type="button"
                    onClick={() => addManualStep(b.type)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold text-[11px] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {b.label}
                  </button>
                ))}
              </div>

              {steps.map((step, idx) => (
                <div
                  key={step.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-black uppercase text-indigo-700">
                      Krok {idx + 1}: {step.type}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSteps((p) => p.filter((_, i) => i !== idx))}
                      className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {step.type === 'filter' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={step.field}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) => (i === idx && s.type === 'filter' ? { ...s, field: e.target.value } : s))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {fieldOptions.map((fo) => (
                          <option key={fo.key} value={fo.key}>
                            {fo.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={step.operator}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'filter'
                                ? { ...s, operator: e.target.value as typeof s.operator }
                                : s
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="gt">&gt;</option>
                        <option value="gte">&gt;=</option>
                        <option value="lt">&lt;</option>
                        <option value="lte">&lt;=</option>
                        <option value="eq">=</option>
                        <option value="neq">!=</option>
                        <option value="contains">zawiera</option>
                        <option value="not_contains">nie zawiera</option>
                        <option value="is_empty">puste</option>
                        <option value="is_not_empty">niepuste</option>
                      </select>
                      <input
                        type="text"
                        value={Array.isArray(step.value) ? step.value.join(',') : String(step.value ?? '')}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const asNum = Number(raw);
                          const val = raw !== '' && Number.isFinite(asNum) && ['gt', 'gte', 'lt', 'lte'].includes(step.operator) ? asNum : raw;
                          setSteps((p) =>
                            p.map((s, i) => (i === idx && s.type === 'filter' ? { ...s, value: val } : s))
                          );
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                    </div>
                  )}

                  {step.type === 'computed_column' && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={step.label}
                          onChange={(e) =>
                            setSteps((p) =>
                              p.map((s, i) =>
                                i === idx && s.type === 'computed_column' ? { ...s, label: e.target.value } : s
                              )
                            )
                          }
                          placeholder="Etykieta kolumny"
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                        />
                        <select
                          value={step.format}
                          onChange={(e) =>
                            setSteps((p) =>
                              p.map((s, i) =>
                                i === idx && s.type === 'computed_column'
                                  ? { ...s, format: e.target.value as typeof s.format }
                                  : s
                              )
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                        >
                          <option value="currency">Waluta (zł)</option>
                          <option value="number">Liczba</option>
                          <option value="percent">Procent</option>
                          <option value="text">Tekst</option>
                          <option value="boolean">Tak/Nie</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={step.expression}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'computed_column' ? { ...s, expression: e.target.value } : s
                            )
                          )
                        }
                        placeholder="np. ROUND(fvNet * 0.1, 2)"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                  )}

                  {step.type === 'sort' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={step.field}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) => (i === idx && s.type === 'sort' ? { ...s, field: e.target.value } : s))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {fieldOptions.map((fo) => (
                          <option key={fo.key} value={fo.key}>
                            {fo.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={step.direction}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'sort'
                                ? { ...s, direction: e.target.value as 'asc' | 'desc' }
                                : s
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="asc">Rosnąco</option>
                        <option value="desc">Malejąco</option>
                      </select>
                    </div>
                  )}

                  {step.type === 'highlight' && (
                    <div className="grid grid-cols-4 gap-1.5">
                      <select
                        value={step.field}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) => (i === idx && s.type === 'highlight' ? { ...s, field: e.target.value } : s))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {fieldOptions.map((fo) => (
                          <option key={fo.key} value={fo.key}>
                            {fo.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={step.operator}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'highlight'
                                ? { ...s, operator: e.target.value as typeof s.operator }
                                : s
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="gt">&gt;</option>
                        <option value="gte">&gt;=</option>
                        <option value="lt">&lt;</option>
                        <option value="lte">&lt;=</option>
                        <option value="eq">=</option>
                        <option value="contains">zawiera</option>
                      </select>
                      <input
                        type="text"
                        value={String(step.value)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const asNum = Number(raw);
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'highlight'
                                ? { ...s, value: raw !== '' && Number.isFinite(asNum) ? asNum : raw }
                                : s
                            )
                          );
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                      <select
                        value={step.color}
                        onChange={(e) =>
                          setSteps((p) =>
                            p.map((s, i) =>
                              i === idx && s.type === 'highlight'
                                ? { ...s, color: e.target.value as typeof s.color }
                                : s
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="amber">Żółty</option>
                        <option value="rose">Czerwony</option>
                        <option value="emerald">Zielony</option>
                        <option value="indigo">Niebieski</option>
                      </select>
                    </div>
                  )}

                  {step.type === 'group_by' && (
                    <div className="text-[11px] text-slate-700">
                      {summarizeStepPl(step)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Live preview summary */}
          {steps.length > 0 && preview && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-800">
                <span>Podgląd na żywo ({steps.length} kroków)</span>
                <span className="font-mono text-indigo-700">
                  {preview.rows.length} / {preview.totalInputRows} pozycji
                  {preview.grouped ? ` · ${preview.grouped.groups.length} grup` : ''}
                </span>
              </div>
              <ul className="space-y-0.5 text-[10px] text-slate-600 list-disc list-inside">
                {steps.map((s) => (
                  <li key={s.id}>{summarizeStepPl(s)}</li>
                ))}
              </ul>
              {preview.warnings.length > 0 && (
                <div className="text-[10px] text-rose-700 font-semibold pt-1">
                  ⚠ {preview.warnings.join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="px-4 py-3 pr-28 sm:pr-32 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={steps.length === 0}
            onClick={() => {
              onApplyTempSteps(steps, name || 'Podgląd');
              onClose();
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold cursor-pointer"
          >
            Zastosuj tylko teraz
          </button>
          <button
            type="button"
            disabled={saving || steps.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-bold cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {editingMacro ? 'Zapisz zmiany makra' : 'Zapisz jako szybką zakładkę'}
          </button>
        </footer>
      </div>
    </div>
  );
}
