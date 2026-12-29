'use client';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Globe,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  SYSTEM_GATEKEEPER_CATEGORIES,
  VALID_CONTEXT_DOC_TYPES,
  VALID_SYSTEM_DOC_TYPES,
  drawerLabelPl,
  drawerShortBadgePl,
} from '@/lib/fintable/gatekeeperEngine';
import type {
  DocumentType,
  GatekeeperCategoryRecord,
  GatekeeperContextDocKind,
  GatekeeperDrawer,
} from '@/lib/fintable/types';

interface GatekeepersViewProps {
  getAuthToken?: () => Promise<string | null>;
}

const DRAWERS: GatekeeperDrawer[] = [
  'DRAWER_1_SETTLEMENT_COST',
  'DRAWER_2_CONTRACTS_PROTOCOLS',
  'DRAWER_3_SITE_KNOWLEDGE',
];

function FrameworkDetails({ cat }: { cat: GatekeeperCategoryRecord }) {
  const fw = cat.frameworkSpec;
  if ('accountingAndOperationalPurposePl' in fw) {
    return (
      <div className="space-y-2 text-xs text-slate-700">
        <div>
          <span className="font-semibold text-slate-900">Funkcja w obiegu gospodarczo-księgowym: </span>
          {fw.accountingAndOperationalPurposePl}
        </div>
        <div>
          <span className="font-semibold text-slate-900">Relacja rozliczeniowa: </span>
          {fw.settlementRelationshipPl}
        </div>
        <div>
          <span className="font-semibold text-slate-900">Sygnały rozpoznawcze:</span>
          <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
            {fw.identifyingSignals.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <span className="font-semibold text-slate-900">Granice odróżniające:</span>
          <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
            {fw.boundaryDisambiguators.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  if ('contractualConsequencesPl' in fw) {
    return (
      <div className="space-y-2 text-xs text-slate-700">
        <div>
          <span className="font-semibold text-slate-900">Skutki kontraktowe: </span>
          {fw.contractualConsequencesPl}
        </div>
        <div>
          <span className="font-semibold text-slate-900">Cel weryfikacji i raportowania: </span>
          {fw.verificationAndReportingGoalPl}
        </div>
        <div>
          <span className="font-semibold text-slate-900">Sygnały rozpoznawcze:</span>
          <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
            {fw.identifyingSignals.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <span className="font-semibold text-slate-900">Granice odróżniające:</span>
          <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
            {fw.boundaryDisambiguators.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2 text-xs text-slate-700">
      <div>
        <span className="font-semibold text-slate-900">Cel analityczny dla Teczki Budowy: </span>
        {fw.analyticalGoalForSiteDossierPl}
      </div>
      <div>
        <span className="font-semibold text-slate-900">Pola JSON do ekstrakcji (sekcja: {fw.recommendedTaxonomyKey}):</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">
          {fw.targetJsonFieldsSpec.map((f) => (
            <div key={f.key} className="rounded-md border border-slate-200 bg-white px-2 py-1.5">
              <div className="font-mono text-[10px] text-indigo-700 font-bold">{f.key}</div>
              <div className="font-semibold text-[11px] text-slate-900">{f.labelPl}</div>
              <div className="text-[11px] text-slate-600">{f.extractionGoalPl}</div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <span className="font-semibold text-slate-900">Sygnały rozpoznawcze:</span>
        <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
          {fw.identifyingSignals.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
      <div>
        <span className="font-semibold text-slate-900">Granice odróżniające:</span>
        <ul className="list-disc pl-5 mt-0.5 space-y-0.5">
          {fw.boundaryDisambiguators.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function GatekeepersView({ getAuthToken }: GatekeepersViewProps) {
  const [categories, setCategories] = useState<GatekeeperCategoryRecord[]>(
    SYSTEM_GATEKEEPER_CATEGORIES
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newDrawer, setNewDrawer] = useState<GatekeeperDrawer>('DRAWER_1_SETTLEMENT_COST');
  const [compiling, setCompiling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewCategory, setPreviewCategory] = useState<GatekeeperCategoryRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = getAuthToken ? await getAuthToken() : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [getAuthToken]);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/fintable/os/gatekeepers', { cache: 'no-store' });
      const json = (await res.json()) as {
        success?: boolean;
        categories?: GatekeeperCategoryRecord[];
        error?: string;
      };
      if (json.success && Array.isArray(json.categories)) {
        setCategories(json.categories);
      } else {
        setError(json.error || 'Nie udało się pobrać kategorii Bramkarza.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd połączenia z serwerem.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleCompilePreview = async () => {
    if (!newLabel.trim() || !newPrompt.trim()) {
      setError('Podaj nazwę kategorii oraz krótki opis słowny.');
      return;
    }
    setCompiling(true);
    setError(null);
    setPreviewCategory(null);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/fintable/os/gatekeepers', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'COMPILE_PREVIEW',
          label: newLabel.trim(),
          shortUserPrompt: newPrompt.trim(),
          drawer: newDrawer,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        category?: GatekeeperCategoryRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.category) {
        throw new Error(json.error || 'Nie udało się skompilować kategorii.');
      }
      setPreviewCategory(json.category);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd kompilacji kategorii.');
    } finally {
      setCompiling(false);
    }
  };

  const handleSaveCategory = async () => {
    if (!previewCategory) return;
    setSaving(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/fintable/os/gatekeepers', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'SAVE_CATEGORY',
          category: previewCategory,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        categories?: GatekeeperCategoryRecord[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.categories) {
        throw new Error(json.error || 'Nie udało się zapisać kategorii.');
      }
      setCategories(json.categories);
      setPreviewCategory(null);
      setNewLabel('');
      setNewPrompt('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd zapisu kategorii.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    setDeletingId(categoryId);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/fintable/os/gatekeepers', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'DELETE_CATEGORY',
          categoryId,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        categories?: GatekeeperCategoryRecord[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.categories) {
        throw new Error(json.error || 'Nie udało się usunąć kategorii.');
      }
      setCategories(json.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd usuwania kategorii.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-indigo-700" />
            <h2 className="text-base font-bold text-slate-900">
              Bramkarze — Bramkarz 1: Klasyfikator Wejściowy Dokumentów
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-700 font-mono">
              Krok 0 · gemini-3.5-flash
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Działa wspólnie przed <strong>Document AI</strong> i <strong>Standard</strong>. Kategorie systemowe (🔒) są
            zamrożone. Nowe własne kategorie kompiluje model <strong>serii 4 + Google Search</strong> według sztywnego
            Frameworku wybranej szuflady — bez kotwiczących przykładów. Przy każdym wgraniu system pobiera świeżą listę z
            Firestore (<code className="font-mono text-[11px]">gatekeeper_categories</code>).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCategories()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Odśwież
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setPreviewCategory(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Dodaj własną kategorię
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Add Category Compiler Form (Series 4 + Google Search) */}
      {showAddForm && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            Nowa kategoria — kompilacja Frameworku (model serii 4 + Google Search)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-800">Nazwa kategorii</span>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Nazwa własnej kategorii dokumentu"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-800">Szuflada docelowa</span>
              <select
                value={newDrawer}
                onChange={(e) => {
                  setNewDrawer(e.target.value as GatekeeperDrawer);
                  setPreviewCategory(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {DRAWERS.map((d) => (
                  <option key={d} value={d}>
                    {drawerLabelPl(d)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-800">Krótki opis własnymi słowami</span>
            <textarea
              rows={2}
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Opisz krótko, czego dotyczy ten dokument i jaką rolę pełni w firmie"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCompilePreview()}
              disabled={compiling || !newLabel.trim() || !newPrompt.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
            >
              {compiling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              {compiling
                ? 'Kompilacja modelem serii 4 + Google Search...'
                : 'Skompiluj opis wg Frameworku (Seria 4 + Google Search)'}
            </button>
          </div>

          {previewCategory && (
            <div className="rounded-xl border border-emerald-300 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900">
                    Podgląd skompilowanego Frameworku: {previewCategory.label}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-mono font-bold text-emerald-700">
                    {previewCategory.compiledByModel}
                    {previewCategory.usedGoogleSearch ? ' + Google Search' : ''}
                  </span>
                </div>

                {previewCategory.drawer === 'DRAWER_1_SETTLEMENT_COST' && (
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <span className="text-slate-600 font-medium">Typ bazowy PESAM:</span>
                    <select
                      value={previewCategory.mappedSystemDocType || 'INNY'}
                      onChange={(e) =>
                        setPreviewCategory({
                          ...previewCategory,
                          mappedSystemDocType: e.target.value as DocumentType,
                        })
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-slate-900"
                    >
                      {VALID_SYSTEM_DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {previewCategory.drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS' && (
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <span className="text-slate-600 font-medium">Typ kontraktowy:</span>
                    <select
                      value={previewCategory.mappedContextDocType || 'INNY_KONTEKSTOWY'}
                      onChange={(e) =>
                        setPreviewCategory({
                          ...previewCategory,
                          mappedContextDocType: e.target.value as GatekeeperContextDocKind,
                        })
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-slate-900"
                    >
                      {VALID_CONTEXT_DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <FrameworkDetails cat={previewCategory} />

              {previewCategory.webSources && previewCategory.webSources.length > 0 && (
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">Źródła wyszukiwania: </span>
                  {previewCategory.webSources.map((src, i) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="underline hover:text-indigo-700 mr-2"
                    >
                      [{i + 1}] {src.title}
                    </a>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPreviewCategory(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Odrzuć
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveCategory()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Zatwierdź i zapisz w Firestore
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3 Drawer Sections */}
      <div className="space-y-4">
        {DRAWERS.map((drawer) => {
          const items = categories.filter((c) => c.drawer === drawer);
          const headerTone =
            drawer === 'DRAWER_1_SETTLEMENT_COST'
              ? 'bg-slate-900 text-white'
              : drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS'
                ? 'bg-amber-700 text-white'
                : 'bg-indigo-700 text-white';

          return (
            <div key={drawer} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className={`px-4 py-2.5 flex items-center justify-between gap-2 ${headerTone}`}>
                <span className="text-xs font-bold">{drawerLabelPl(drawer)}</span>
                <span className="text-[11px] font-mono opacity-90">{items.length} kat.</span>
              </div>

              <div className="divide-y divide-slate-100">
                {items.map((cat) => {
                  const isExpanded = expandedId === cat.id;
                  const baseTag =
                    cat.mappedSystemDocType ||
                    cat.mappedContextDocType ||
                    cat.mappedDossierTaxonomyKey ||
                    '—';
                  return (
                    <div key={cat.id} className="px-4 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : cat.id)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {cat.label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700 shrink-0">
                            {baseTag}
                          </span>
                          {cat.origin === 'SYSTEM' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-500 shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              Systemowa
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700 shrink-0">
                              Własna · {drawerShortBadgePl(cat.drawer)}
                            </span>
                          )}
                        </button>

                        {cat.origin === 'USER' && !cat.locked && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCategory(cat.id)}
                            disabled={deletingId === cat.id}
                            title="Usuń własną kategorię"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
                          >
                            {deletingId === cat.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 ml-5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                          <FrameworkDetails cat={cat} />
                          {cat.compiledByModel && (
                            <div className="text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-200">
                              Skompilowano: {cat.compiledByModel}
                              {cat.usedGoogleSearch ? ' + Google Search' : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
