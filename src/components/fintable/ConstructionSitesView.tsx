'use client';
import React, { useState } from 'react';
import {
  BookOpen,
  Building,
  Check,
  Edit3,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { formatCategoryLabelsDeduplicated } from '@/lib/fintable/categoryCatalog';
import { SiteDossierModal } from './SiteDossierModal';
import type { ConstructionSite, SiteMatchResult, SitePurchaseRule } from '@/lib/fintable/types';

interface ConstructionSitesViewProps {
  sites: ConstructionSite[];
  onAddSite: (site: {
    name: string;
    addressHint?: string;
    managerName?: string;
    managerEmail?: string;
    aliases: string[];
  }) => void;
  onUpdateSite: (
    siteId: string,
    patch: {
      name?: string;
      addressHint?: string;
      managerName?: string;
      managerEmail?: string;
      purchaseRules?: SitePurchaseRule[];
    }
  ) => void;
  onAddAlias: (siteId: string, alias: string) => void;
  onRemoveAlias: (siteId: string, alias: string) => void;
  onDeleteSite: (siteId: string) => void;
}

type CompiledRuleDraft = Omit<SitePurchaseRule, 'id' | 'active' | 'createdAtIso'>;

export function ConstructionSitesView({
  sites,
  onAddSite,
  onUpdateSite,
  onAddAlias,
  onRemoveAlias,
  onDeleteSite,
}: ConstructionSitesViewProps) {
  const [name, setName] = useState('');
  const [addressHint, setAddressHint] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [aliasesInput, setAliasesInput] = useState('');
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>({});

  // Inline site editing state
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [dossierSiteName, setDossierSiteName] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    addressHint: string;
    managerName: string;
    managerEmail: string;
  }>({ name: '', addressHint: '', managerName: '', managerEmail: '' });

  // Natural-language boss purchase rule compiler per site
  const [ruleInputs, setRuleInputs] = useState<Record<string, string>>({});
  const [ruleBusySiteId, setRuleBusySiteId] = useState<string | null>(null);
  const [ruleErrors, setRuleErrors] = useState<Record<string, string>>({});
  const [compiledDrafts, setCompiledDrafts] = useState<Record<string, CompiledRuleDraft | null>>(
    {}
  );

  // Quick embedding tester
  const [testPhrase, setTestPhrase] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<SiteMatchResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const aliases = aliasesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onAddSite({
      name: trimmed,
      addressHint: addressHint.trim() || undefined,
      managerName: managerName.trim() || undefined,
      managerEmail: managerEmail.trim() || undefined,
      aliases,
    });
    setName('');
    setAddressHint('');
    setManagerName('');
    setManagerEmail('');
    setAliasesInput('');
  };

  const startEditSite = (site: ConstructionSite) => {
    setEditingSiteId(site.id);
    setEditForm({
      name: site.name,
      addressHint: site.addressHint ?? '',
      managerName: site.managerName ?? '',
      managerEmail: site.managerEmail ?? '',
    });
  };

  const saveEditSite = (siteId: string) => {
    const trimmedName = editForm.name.trim();
    if (!trimmedName) return;
    onUpdateSite(siteId, {
      name: trimmedName,
      addressHint: editForm.addressHint.trim() || undefined,
      managerName: editForm.managerName.trim() || undefined,
      managerEmail: editForm.managerEmail.trim() || undefined,
    });
    setEditingSiteId(null);
  };

  const handleCompileRule = async (siteId: string) => {
    const naturalText = (ruleInputs[siteId] ?? '').trim();
    if (!naturalText) return;
    setRuleBusySiteId(siteId);
    setRuleErrors((prev) => ({ ...prev, [siteId]: '' }));
    try {
      const res = await fetch('/api/fintable/sites/compile-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ naturalText }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Nie udało się skompilować zasady.');
      }
      setCompiledDrafts((prev) => ({
        ...prev,
        [siteId]: data.compiled as CompiledRuleDraft,
      }));
    } catch (err) {
      setRuleErrors((prev) => ({
        ...prev,
        [siteId]: err instanceof Error ? err.message : 'Błąd kompilacji zasady.',
      }));
    } finally {
      setRuleBusySiteId(null);
    }
  };

  const confirmCompiledRule = (site: ConstructionSite) => {
    const draft = compiledDrafts[site.id];
    if (!draft) return;
    const newRule: SitePurchaseRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...draft,
      active: true,
      createdAtIso: new Date().toISOString(),
    };
    onUpdateSite(site.id, {
      purchaseRules: [...(site.purchaseRules ?? []), newRule],
    });
    setCompiledDrafts((prev) => ({ ...prev, [site.id]: null }));
    setRuleInputs((prev) => ({ ...prev, [site.id]: '' }));
  };

  const toggleRuleActive = (site: ConstructionSite, ruleId: string) => {
    const updated = (site.purchaseRules ?? []).map((r) =>
      r.id === ruleId ? { ...r, active: !r.active } : r
    );
    onUpdateSite(site.id, { purchaseRules: updated });
  };

  const deleteRule = (site: ConstructionSite, ruleId: string) => {
    const updated = (site.purchaseRules ?? []).filter((r) => r.id !== ruleId);
    onUpdateSite(site.id, { purchaseRules: updated });
  };

  const handleTestEmbedding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhrase.trim() || sites.length === 0) return;
    setTestBusy(true);
    setTestError(null);
    try {
      const res = await fetch('/api/fintable/sites/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: testPhrase.trim(),
          sourceLabel: 'Test wyszukiwania',
          constructionSites: sites,
          aiLooksLikeSiteClue: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Błąd testu embeddingów.');
      }
      setTestResult(data.match as SiteMatchResult);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Błąd testu dopasowania.');
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Construction Site Form */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Building className="h-4 w-4 text-blue-700" />
            Słownik budów, kierowników i zasad zakupowych ({sites.length})
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Przypisz do każdej budowy <strong>kierownika</strong> (dokumenty wprowadzone przez niego
            dostają automatycznie status <em>Podpisany</em>, a od innych osób{' '}
            <em>Oczekuje na podpis</em>) oraz wpisz <strong>zasady zakupowe szefa</strong> po polsku
            — kompilowane raz przez AI, później egzekwowane za 0 zł na każdej pozycji WZ/FV.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-2.5 md:grid-cols-12 items-end">
          <div className="md:col-span-3 space-y-1">
            <label htmlFor="site-name-input" className="block text-[11px] font-medium text-slate-700">
              Nazwa budowy w systemie *
            </label>
            <input
              id="site-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="np. Kielce przychodnia"
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="site-manager-input" className="block text-[11px] font-medium text-slate-700">
              Kierownik budowy
            </label>
            <input
              id="site-manager-input"
              type="text"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              placeholder="np. Jan Kowalski"
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="site-address-input" className="block text-[11px] font-medium text-slate-700">
              Lokalizacja / opis
            </label>
            <input
              id="site-address-input"
              type="text"
              value={addressHint}
              onChange={(e) => setAddressHint(e.target.value)}
              placeholder="np. ul. Krakowska"
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label htmlFor="site-aliases-input" className="block text-[11px] font-medium text-slate-700">
              Aliasy z WZ / faktur (po przecinku)
            </label>
            <input
              id="site-aliases-input"
              type="text"
              value={aliasesInput}
              onChange={(e) => setAliasesInput(e.target.value)}
              placeholder="np. KIELCE, Przychodnia K-ce"
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!name.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Dodaj budowę
            </button>
          </div>
        </form>
      </section>

      {/* Live Gemini Embedding Tester */}
      {sites.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <form onSubmit={handleTestEmbedding} className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <label htmlFor="site-embedding-test-input" className="sr-only">
                Przetestuj dopasowanie embeddingowe frazy z dokumentu
              </label>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="site-embedding-test-input"
                type="text"
                value={testPhrase}
                onChange={(e) => setTestPhrase(e.target.value)}
                placeholder="Przetestuj frazę z WZ (np. KIELCE lub Przychodnia Kielecka) w gemini-embedding-2..."
                className="w-full rounded-md border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={testBusy || !testPhrase.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {testBusy ? 'Liczenie podobieństwa...' : 'Sprawdź dopasowanie (gemini-embedding-2)'}
            </button>
          </form>

          {testError && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {testError}
            </div>
          )}

          {testResult && (
            <div className="space-y-1 rounded border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-semibold text-slate-900">
                Wynik dla „{testResult.rawText}”:{' '}
                {testResult.status === 'AUTO_MATCHED'
                  ? `Automatyczne dopasowanie → ${testResult.matchedSiteName}`
                  : testResult.matchedSiteName
                    ? `Do potwierdzenia przez użytkownika → ${testResult.matchedSiteName}?`
                    : 'Brak jednoznacznego dopasowania'}
                {testResult.similarityScore !== undefined && (
                  <span className="ml-2 font-mono text-blue-700 tabular-nums">
                    ({Math.round(testResult.similarityScore * 100)}%, {testResult.matchedVia})
                  </span>
                )}
              </div>
              {testResult.candidateSites && testResult.candidateSites.length > 0 && (
                <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                  Ranking:{' '}
                  {testResult.candidateSites
                    .map((c) => `${c.siteName}: ${Math.round(c.score * 100)}%`)
                    .join(' · ')}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* List of Registered Construction Sites */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Zarejestrowane budowy, kierownicy i reguły zakupowe ({sites.length})
          </h3>
          <span className="text-[11px] text-slate-500">Zapisywane lokalnie · audyt reguł 0 zł AI</span>
        </div>

        {sites.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nie dodano jeszcze żadnej budowy. Wpisz pierwszą budowę powyżej, przypisz jej kierownika
            i ewentualne zasady zakupowe.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {sites.map((site) => {
              const draftAlias = aliasDrafts[site.id] ?? '';
              const isEditing = editingSiteId === site.id;
              const rules = site.purchaseRules ?? [];
              const compiledDraft = compiledDrafts[site.id] ?? null;
              const ruleInputVal = ruleInputs[site.id] ?? '';
              const ruleError = ruleErrors[site.id] ?? '';
              const isCompiling = ruleBusySiteId === site.id;

              return (
                <div key={site.id} className="space-y-4 p-4">
                  {/* Site header or inline editor */}
                  {isEditing ? (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700">
                            Nazwa budowy *
                          </label>
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, name: e.target.value }))
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700">
                            Kierownik budowy
                          </label>
                          <input
                            type="text"
                            value={editForm.managerName}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, managerName: e.target.value }))
                            }
                            placeholder="np. Jan Kowalski"
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700">
                            Email kierownika (opcj.)
                          </label>
                          <input
                            type="email"
                            value={editForm.managerEmail}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, managerEmail: e.target.value }))
                            }
                            placeholder="jan@firma.pl"
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700">
                            Lokalizacja / opis
                          </label>
                          <input
                            type="text"
                            value={editForm.addressHint}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, addressHint: e.target.value }))
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSiteId(null)}
                          className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEditSite(site.id)}
                          disabled={!editForm.name.trim()}
                          className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Zapisz zmiany
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-sm font-semibold text-slate-900">{site.name}</span>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                            <UserCheck className="h-3.5 w-3.5 text-blue-700" />
                            Kierownik:{' '}
                            <span
                              className={
                                site.managerName
                                  ? 'font-medium text-slate-900'
                                  : 'italic text-amber-700'
                              }
                            >
                              {site.managerName || 'nieprzypisany'}
                            </span>
                            {site.managerEmail && (
                              <span className="text-slate-400">({site.managerEmail})</span>
                            )}
                          </span>
                        </div>
                        {site.addressHint && (
                          <div className="text-xs text-slate-500">{site.addressHint}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDossierSiteName(site.name)}
                          className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Teczka JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditSite(site)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edytuj budowę
                        </button>
                        <button
                          type="button"
                          aria-label={`Usuń budowę ${site.name}`}
                          onClick={() => onDeleteSite(site.id)}
                          className="p-1.5 text-slate-400 transition-colors hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Aliases row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-600">Aliasy:</span>
                    {site.aliases.length === 0 ? (
                      <span className="text-[11px] italic text-slate-400">
                        Brak aliasów (dopiszą się po potwierdzeniu z dokumentu)
                      </span>
                    ) : (
                      site.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-800"
                        >
                          {alias}
                          <button
                            type="button"
                            aria-label={`Usuń alias ${alias}`}
                            onClick={() => onRemoveAlias(site.id, alias)}
                            className="text-slate-400 hover:text-red-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draftAlias.trim()) return;
                        onAddAlias(site.id, draftAlias.trim());
                        setAliasDrafts((prev) => ({ ...prev, [site.id]: '' }));
                      }}
                      className="ml-auto inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={draftAlias}
                        onChange={(e) =>
                          setAliasDrafts((prev) => ({ ...prev, [site.id]: e.target.value }))
                        }
                        placeholder="+ dodaj alias"
                        className="w-36 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={!draftAlias.trim()}
                        className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                      >
                        Dodaj
                      </button>
                    </form>
                  </div>

                  {/* Boss natural-language purchase rules */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                        Zasady zakupowe szefa dla tej budowy ({rules.length})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Kompilacja raz przez AI · weryfikacja 0 zł AI na każdym WZ/FV
                      </span>
                    </div>

                    {rules.length > 0 && (
                      <div className="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
                        {rules.map((rule) => (
                          <div
                            key={rule.id}
                            className={`flex flex-wrap items-start justify-between gap-3 px-3 py-2 text-xs ${
                              rule.active ? '' : 'opacity-55'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`font-semibold ${
                                    rule.severity === 'BLOCK' ? 'text-red-700' : 'text-amber-700'
                                  }`}
                                >
                                  {rule.severity === 'BLOCK' ? 'BLOKADA' : 'OSTRZEŻENIE'}
                                </span>
                                <span className="text-slate-900">{rule.naturalText}</span>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500">
                                <span>
                                  Kategorie:{' '}
                                  <strong className="font-mono text-slate-700">
                                    {rule.targetCategoryIds.length > 0
                                      ? formatCategoryLabelsDeduplicated(rule.targetCategoryIds).join(', ')
                                      : 'dowolna'}
                                  </strong>
                                </span>
                                {rule.keywords.length > 0 && (
                                  <span>
                                    Słowa kluczowe:{' '}
                                    <strong className="font-mono text-slate-700">
                                      {rule.keywords.join(', ')}
                                    </strong>
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleRuleActive(site, rule.id)}
                                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                {rule.active ? 'Aktywna' : 'Wyłączona'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteRule(site, rule.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="Usuń zasadę"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Natural language input */}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={ruleInputVal}
                        onChange={(e) =>
                          setRuleInputs((prev) => ({ ...prev, [site.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCompileRule(site.id);
                          }
                        }}
                        placeholder="np. Na tę budowę nie powinny być kupowane worki, bo podwykonawcy mają wywóz śmieci w umowie"
                        className="min-w-[260px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleCompileRule(site.id)}
                        disabled={isCompiling || !ruleInputVal.trim()}
                        className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {isCompiling ? 'Kompilowanie...' : 'Skompiluj zasadę (AI)'}
                      </button>
                    </div>

                    {ruleError && (
                      <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                        {ruleError}
                      </div>
                    )}

                    {/* Compiled rule preview awaiting boss confirmation */}
                    {compiledDraft && (
                      <div className="rounded border border-blue-200 bg-white p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-blue-800">
                            Podgląd skompilowanej reguły — zatwierdź, aby aktywować:
                          </span>
                          <span
                            className={`font-semibold ${
                              compiledDraft.severity === 'BLOCK' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {compiledDraft.severity === 'BLOCK' ? 'BLOKADA' : 'OSTRZEŻENIE'}
                          </span>
                        </div>
                        <div className="text-slate-700">{compiledDraft.reason}</div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                          <span>
                            Kategorie:{' '}
                            <strong className="font-mono text-slate-900">
                              {compiledDraft.targetCategoryIds.length > 0
                                ? formatCategoryLabelsDeduplicated(compiledDraft.targetCategoryIds).join(', ')
                                : 'dowolna'}
                            </strong>
                          </span>
                          <span>
                            Zawężenie słowami:{' '}
                            <strong className="font-mono text-slate-900">
                              {compiledDraft.keywords.length > 0
                                ? compiledDraft.keywords.join(', ')
                                : 'cała kategoria'}
                            </strong>
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCompiledDrafts((prev) => ({ ...prev, [site.id]: null }))
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            Odrzuć
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmCompiledRule(site)}
                            className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Zapisz zasadę na budowie
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {dossierSiteName && (
        <SiteDossierModal
          siteName={dossierSiteName}
          onClose={() => setDossierSiteName(null)}
        />
      )}
    </div>
  );
}
