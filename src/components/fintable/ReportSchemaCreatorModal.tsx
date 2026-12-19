'use client';

import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExecutiveReportRequirement,
  ExecutiveReportSchema,
  ReportDataScope,
  ReportPreferredVisual,
} from '@/lib/fintable/types';

interface ReportSchemaCreatorModalProps {
  knownSites: string[];
  initialSchema?: ExecutiveReportSchema | null;
  getAuthToken: () => Promise<string | null>;
  onSaved: (schema: ExecutiveReportSchema) => void;
  onClose: () => void;
}

interface ChatMsg {
  role: 'user' | 'ai';
  text: string;
  options?: string[];
}

const QUICK_CHIPS = [
  'Sprawdź czy wszystkie faktury są podpisane',
  'Pokaż podział kosztów wg dostawców na wykresie słupkowym',
  'Zestaw najdroższe materiały w tabeli',
  'Sprawdź czy budowa zamawiała regipsy',
];

const VISUAL_LABELS: Record<ReportPreferredVisual, string> = {
  AUTO: 'Auto (dobiera AI)',
  BAR_CHART: 'Wykres słupkowy',
  PIE_CHART: 'Wykres kołowy',
  DATA_TABLE: 'Tabela',
  CHECKLIST_AUDIT: 'Checklista',
};

const SCOPE_LABELS: Record<ReportDataScope, string> = {
  CURRENT_SETTLEMENT: 'Bieżące rozliczenie',
  MONTH_ALL_DOCS: 'Cały miesiąc budowy',
  SITE_FULL_HISTORY: 'Cała historia budowy',
};

export const ReportSchemaCreatorModal: React.FC<ReportSchemaCreatorModalProps> = ({
  knownSites,
  initialSchema,
  getAuthToken,
  onSaved,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'ai',
      text: 'Opisz swoimi słowami, co ma się znajdować w Twoim raporcie (np. podpisy na fakturach, wykres dostawców, tabela materiałów albo czy budowa zamawiała konkretny materiał). Jeśli zakres danych nie będzie oczywisty, dopytam o szczegóły.',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [siteScope, setSiteScope] = useState<'ALL_SITES' | 'SELECTED_SITES'>(
    initialSchema?.scope || 'ALL_SITES'
  );
  const [selectedSites, setSelectedSites] = useState<string[]>(
    initialSchema?.siteNames || []
  );

  const [draft, setDraft] = useState<ExecutiveReportSchema | null>(
    initialSchema
      ? {
          ...initialSchema,
          requirements: initialSchema.requirements.map((r) => ({ ...r })),
        }
      : null
  );

  const toggleSite = (site: string) => {
    setSelectedSites((prev) =>
      prev.includes(site) ? prev.filter((s) => s !== site) : [...prev, site]
    );
  };

  const sendToCreatorAi = async (userText: string, finalize = false) => {
    const trimmed = userText.trim();
    if (!trimmed && !finalize) return;
    setErrorMsg(null);

    const nextHistory: ChatMsg[] = trimmed
      ? [...messages, { role: 'user', text: trimmed }]
      : [...messages];
    setMessages(nextHistory);
    setInputText('');
    setLoadingAi(true);

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/report-schemas/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          knownSites,
          finalize,
          preferredScope: siteScope,
          selectedSiteNames: selectedSites,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        status?: 'ASK' | 'READY';
        message?: string;
        options?: string[];
        schema?: ExecutiveReportSchema;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd komunikacji z Kreatorem Schematu AI.');
      }

      if (json.status === 'READY' && json.schema) {
        setDraft({
          ...json.schema,
          ...(initialSchema && initialSchema.id !== 'default_executive_schema'
            ? { id: initialSchema.id }
            : {}),
          scope: siteScope,
          siteNames: siteScope === 'SELECTED_SITES' ? selectedSites : [],
        });
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            text: json.message || 'Gotowe! Sprawdź poniżej wygenerowany schemat i zapisz go.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            text: json.message || 'Czy sprawdzanie ma dotyczyć tylko bieżącego rozliczenia?',
            options: Array.isArray(json.options) ? json.options : [],
          },
        ]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd Kreatora AI.');
    } finally {
      setLoadingAi(false);
    }
  };

  const updateReq = (idx: number, patch: Partial<ExecutiveReportRequirement>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextReqs = prev.requirements.map((r, i) => (i === idx ? { ...r, ...patch } : r));
      return { ...prev, requirements: nextReqs };
    });
  };

  const removeReq = (idx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, requirements: prev.requirements.filter((_, i) => i !== idx) };
    });
  };

  const addEmptyReq = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        requirements: [
          ...prev.requirements,
          {
            id: `req_${Date.now().toString(36)}`,
            title: 'Nowe wymaganie',
            kind: 'CUSTOM_ANALYSIS',
            preferredVisual: 'AUTO',
            dataScope: 'CURRENT_SETTLEMENT',
            includeSiteExpenses: false,
            keywords: [],
            instructions: '',
          },
        ],
      };
    });
  };

  const handleSave = async () => {
    if (!draft || draft.requirements.length === 0) {
      setErrorMsg('Schemat musi zawierać co najmniej jedno wymaganie.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const payload: ExecutiveReportSchema = {
        ...draft,
        scope: siteScope,
        siteNames: siteScope === 'SELECTED_SITES' ? selectedSites : [],
      };
      const res = await fetch('/api/fintable/os/report-schemas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ schema: payload }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        schema?: ExecutiveReportSchema;
        error?: string;
      };
      if (!res.ok || !json.success || !json.schema) {
        throw new Error(json.error || 'Nie udało się zapisać schematu.');
      }
      onSaved(json.schema);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu schematu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col">
        {/* Nagłówek */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-indigo-900 to-purple-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <div>
              <h3 className="text-sm font-black">
                Kreator Schematu Raportu AI (Wywiad + Pobieracz)
              </h3>
              <p className="text-[11px] text-indigo-100">
                Opisz swoje wymagania — AI dopyta o zakres (bieżące rozliczenie vs historia budowy) i ułoży gotowy schemat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Treść */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800">
              ❌ {errorMsg}
            </div>
          )}

          {/* Zakres budów */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-700">Zastosowanie schematu:</span>
              <button
                type="button"
                onClick={() => setSiteScope('ALL_SITES')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  siteScope === 'ALL_SITES'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Wszystkie budowy
              </button>
              <button
                type="button"
                onClick={() => setSiteScope('SELECTED_SITES')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  siteScope === 'SELECTED_SITES'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Wybrane budowy ({selectedSites.length})
              </button>
            </div>
            {siteScope === 'SELECTED_SITES' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {knownSites.length === 0 ? (
                  <span className="text-[11px] text-slate-500">
                    Brak znanych budów na liście.
                  </span>
                ) : (
                  knownSites.map((site) => {
                    const active = selectedSites.includes(site);
                    return (
                      <button
                        key={site}
                        type="button"
                        onClick={() => toggleSite(site)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {site}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Czat z Kreatorem AI */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-2.5">
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-indigo-700 text-white font-medium'
                        : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                    }`}
                  >
                    {m.role === 'ai' && (
                      <div className="flex items-center gap-1 text-[10px] font-black uppercase text-indigo-700 mb-0.5">
                        <Bot className="h-3 w-3" /> Kreator AI
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.options && m.options.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={loadingAi}
                            onClick={() => void sendToCreatorAi(opt)}
                            className="rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-900 cursor-pointer disabled:opacity-40"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loadingAi && (
                <div className="flex items-center gap-1.5 text-xs text-indigo-700 font-semibold px-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Analizuję wymagania i mapę źródeł Pobieracza...</span>
                </div>
              )}
            </div>

            {/* Szybkie szablony */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() =>
                    setInputText((prev) => (prev.trim() ? `${prev.trim()}. ${chip}` : chip))
                  }
                  className="rounded-full border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 cursor-pointer"
                >
                  + {chip}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendToCreatorAi(inputText);
                  }
                }}
                placeholder="Np. Sprawdzaj podpisy na fakturach, daj wykres dostawców i sprawdź czy zamawiano regipsy..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                disabled={loadingAi || !inputText.trim()}
                onClick={() => void sendToCreatorAi(inputText)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Wyślij</span>
              </button>
              {messages.length > 1 && !draft && (
                <button
                  type="button"
                  disabled={loadingAi}
                  onClick={() => void sendToCreatorAi('', true)}
                  className="rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 cursor-pointer"
                >
                  Złóż teraz
                </button>
              )}
            </div>
          </div>

          {/* Edytor projektu schematu */}
          {draft && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Podgląd i edycja schematu</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isDefault}
                    onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
                    className="rounded"
                  />
                  Ustaw jako mój domyślny schemat
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Nazwa schematu"
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
                />
                <select
                  value={draft.tone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tone: e.target.value === 'DETAILED' ? 'DETAILED' : 'CONCISE',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="CONCISE">Styl: Zwięzły (Zarząd)</option>
                  <option value="DETAILED">Styl: Szczegółowy</option>
                </select>
              </div>

              <div className="space-y-2">
                {draft.requirements.map((reqItem, idx) => (
                  <div
                    key={reqItem.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={reqItem.title}
                        onChange={(e) => updateReq(idx, { title: e.target.value })}
                        className="flex-1 min-w-[180px] rounded border border-slate-200 px-2 py-1 text-xs font-bold"
                      />
                      <select
                        value={reqItem.preferredVisual}
                        onChange={(e) =>
                          updateReq(idx, {
                            preferredVisual: e.target.value as ReportPreferredVisual,
                          })
                        }
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold"
                      >
                        {(Object.keys(VISUAL_LABELS) as ReportPreferredVisual[]).map((k) => (
                          <option key={k} value={k}>
                            {VISUAL_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <select
                        value={reqItem.dataScope || 'CURRENT_SETTLEMENT'}
                        onChange={(e) =>
                          updateReq(idx, {
                            dataScope: e.target.value as ReportDataScope,
                          })
                        }
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold"
                      >
                        {(Object.keys(SCOPE_LABELS) as ReportDataScope[]).map((k) => (
                          <option key={k} value={k}>
                            {SCOPE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeReq(idx)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={reqItem.instructions || ''}
                      onChange={(e) => updateReq(idx, { instructions: e.target.value })}
                      placeholder="Instrukcja dla Raportowca..."
                      className="w-full rounded border border-slate-100 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                    />
                    {reqItem.kind === 'RETRIEVER_KEYWORD_CHECK' && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-indigo-700">Słowa Pobieracza:</span>
                        <input
                          type="text"
                          value={(reqItem.keywords || []).join(', ')}
                          onChange={(e) =>
                            updateReq(idx, {
                              keywords: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          className="flex-1 rounded border border-indigo-200 px-2 py-0.5 text-[11px]"
                        />
                        <label className="inline-flex items-center gap-1 font-semibold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(reqItem.includeSiteExpenses)}
                            onChange={(e) =>
                              updateReq(idx, { includeSiteExpenses: e.target.checked })
                            }
                          />
                          + drobne wydatki
                        </label>
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addEmptyReq}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Dodaj kolejne wymaganie ręcznie
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Stopka */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={!draft || saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            <span>Zapisz schemat raportu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
