'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Play,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { formatCategoryLabelsDeduplicated } from '@/lib/fintable/categoryCatalog';
import { SiteDossierModal } from './SiteDossierModal';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  PesamOsUserSummary,
  SitePurchaseRule,
} from '@/lib/fintable/types';
import type { SiteAuditResult, SiteAuditSkill } from '@/lib/fintable/siteAuditSkills';

type ModalTab = 'manager' | 'aliases' | 'rules' | 'dossier';

interface SiteDetailCreatorModalProps {
  site: ConstructionSite | null;
  allRecords: IncomingDocumentRecord[];
  pesamUsers: PesamOsUserSummary[];
  initialTab?: ModalTab;
  getAuthToken?: () => Promise<string | null>;
  onClose: () => void;
  onUpdateSite: (
    siteId: string,
    patch: {
      name?: string;
      addressHint?: string;
      managerName?: string;
      managerEmail?: string;
      purchaseRules?: SitePurchaseRule[];
      inactive?: boolean;
    }
  ) => void;
  onAddAlias: (siteId: string, alias: string) => void;
  onRemoveAlias: (siteId: string, alias: string) => void;
  onOpenDocumentInWorkspace?: (documentId: string) => void;
  onSkillsChanged?: () => void;
}

type CompiledRuleDraft = Omit<SitePurchaseRule, 'id' | 'active' | 'createdAtIso'>;

export function SiteDetailCreatorModal({
  site,
  allRecords,
  pesamUsers,
  initialTab = 'rules',
  getAuthToken,
  onClose,
  onUpdateSite,
  onAddAlias,
  onRemoveAlias,
  onOpenDocumentInWorkspace,
  onSkillsChanged,
}: SiteDetailCreatorModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);

  // Tab 1: Manager & basic data
  const [nameDraft, setNameDraft] = useState('');
  const [addressDraft, setAddressDraft] = useState('');
  const [managerNameDraft, setManagerNameDraft] = useState('');
  const [managerEmailDraft, setManagerEmailDraft] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  // Tab 2: Aliases
  const [aliasInput, setAliasInput] = useState('');

  // Tab 3: Realtime 0 zł purchase rules
  const [ruleText, setRuleText] = useState('');
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [compiledDraft, setCompiledDraft] = useState<CompiledRuleDraft | null>(null);

  // Tab 3: On-demand Audit + JSON-DSL Retriever Skills
  const [auditQuery, setAuditQuery] = useState('');
  const [autoSaveSkill, setAutoSaveSkill] = useState(true);
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<SiteAuditResult | null>(null);
  const [savedSkills, setSavedSkills] = useState<SiteAuditSkill[]>([]);
  const [busySkillId, setBusySkillId] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, site?.id]);

  useEffect(() => {
    if (!site) return;
    setNameDraft(site.name);
    setAddressDraft(site.addressHint ?? '');
    setManagerNameDraft(site.managerName ?? '');
    setManagerEmailDraft(site.managerEmail ?? '');
    setSavedNotice(false);
    setRuleError(null);
    setCompiledDraft(null);
    setAuditResult(null);
    setAuditError(null);
  }, [site]);

  const loadSkills = useCallback(async () => {
    if (!site || !getAuthToken) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/fintable/sites/audit-skills?siteId=${encodeURIComponent(site.id)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      );
      const json = (await res.json()) as { success?: boolean; skills?: SiteAuditSkill[] };
      if (json.success && Array.isArray(json.skills)) {
        setSavedSkills(json.skills);
      }
    } catch {
      // cichy fallback
    }
  }, [site, getAuthToken]);

  useEffect(() => {
    if (site && tab === 'rules') {
      void loadSkills();
    }
  }, [site, tab, loadSkills]);

  // Sugerowane aliasy z dokumentów (np. niejednoznaczne / surowe teksty lokalizacji)
  const suggestedAliases = useMemo(() => {
    if (!site) return [];
    const existingNorm = new Set(
      [site.name, ...site.aliases].map((s) => s.trim().toLowerCase())
    );
    const candidates = new Map<string, number>();
    for (const r of allRecords) {
      const raw = String(
        r.polaDodatkowe?.surowaLokalizacja ||
          r.polaDodatkowe?.rawSiteHint ||
          r.nabywca?.adres ||
          ''
      ).trim();
      if (raw.length < 3 || raw.length > 60) continue;
      const norm = raw.toLowerCase();
      if (existingNorm.has(norm)) continue;
      if (
        norm.includes(site.name.toLowerCase().split(' ')[0]) ||
        site.aliases.some((a) => a.length >= 3 && norm.includes(a.toLowerCase()))
      ) {
        candidates.set(raw, (candidates.get(raw) ?? 0) + 1);
      }
    }
    return Array.from(candidates.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([text, count]) => ({ text, count }));
  }, [site, allRecords]);

  if (!site) return null;

  const handleSaveManager = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    onUpdateSite(site.id, {
      name: nameDraft.trim(),
      addressHint: addressDraft.trim() || undefined,
      managerName: managerNameDraft.trim() || undefined,
      managerEmail: managerEmailDraft.trim() || undefined,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handlePickUser = (uid: string) => {
    const u = pesamUsers.find((item) => item.uid === uid);
    if (!u) return;
    setManagerNameDraft(u.displayName);
    setManagerEmailDraft(u.email);
  };

  const handleAddAliasSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = aliasInput.trim();
    if (!clean) return;
    onAddAlias(site.id, clean);
    setAliasInput('');
  };

  const handleCompileRule = async () => {
    const txt = ruleText.trim();
    if (!txt) return;
    setRuleBusy(true);
    setRuleError(null);
    try {
      const res = await fetch('/api/fintable/sites/compile-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ naturalText: txt }),
      });
      const json = (await res.json()) as { compiled?: CompiledRuleDraft; error?: string };
      if (!res.ok || !json.compiled) {
        throw new Error(json.error || 'Nie udało się skompilować zasady.');
      }
      setCompiledDraft(json.compiled);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : 'Błąd kompilacji zasady.');
    } finally {
      setRuleBusy(false);
    }
  };

  const handleConfirmRule = () => {
    if (!compiledDraft) return;
    const newRule: SitePurchaseRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...compiledDraft,
      active: true,
      createdAtIso: new Date().toISOString(),
    };
    onUpdateSite(site.id, {
      purchaseRules: [...(site.purchaseRules ?? []), newRule],
    });
    setCompiledDraft(null);
    setRuleText('');
  };

  const handleRunAdhocAudit = async () => {
    const txt = auditQuery.trim();
    if (!txt || !getAuthToken) return;
    setAuditBusy(true);
    setAuditError(null);
    setAuditResult(null);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Wymagane zalogowanie.');
      const res = await fetch('/api/fintable/sites/audit', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          siteId: site.id,
          siteName: site.name,
          customRuleText: txt,
          autoSaveSkill,
          records: allRecords.slice(0, 200),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        result?: SiteAuditResult;
        savedSkill?: SiteAuditSkill;
        error?: string;
      };
      if (!res.ok || !json.success || !json.result) {
        throw new Error(json.error || 'Nie udało się uruchomić audytu zasad.');
      }
      setAuditResult(json.result);
      if (json.savedSkill) {
        setSavedSkills((prev) => [json.savedSkill!, ...prev.filter((s) => s.id !== json.savedSkill!.id)]);
        onSkillsChanged?.();
      }
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Błąd audytu zasad budowy.');
    } finally {
      setAuditBusy(false);
    }
  };

  const handleRunSavedSkill = async (skill: SiteAuditSkill) => {
    if (!getAuthToken) return;
    setBusySkillId(skill.id);
    setAuditError(null);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Wymagane zalogowanie.');
      const res = await fetch('/api/fintable/sites/audit', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          siteId: site.id,
          siteName: site.name,
          skillId: skill.id,
          records: allRecords.slice(0, 200),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        result?: SiteAuditResult;
        updatedSkill?: SiteAuditSkill;
        error?: string;
      };
      if (!res.ok || !json.success || !json.result) {
        throw new Error(json.error || 'Błąd uruchomienia skilla.');
      }
      setAuditResult(json.result);
      if (json.updatedSkill) {
        setSavedSkills((prev) =>
          prev.map((s) => (s.id === json.updatedSkill!.id ? json.updatedSkill! : s))
        );
      } else {
        void loadSkills();
      }
      onSkillsChanged?.();
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Błąd uruchomienia skilla.');
    } finally {
      setBusySkillId(null);
    }
  };

  const handleDeleteSkill = async (skillId: string) => {
    if (!getAuthToken) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
      await fetch(`/api/fintable/sites/audit-skills?id=${encodeURIComponent(skillId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setSavedSkills((prev) => prev.filter((s) => s.id !== skillId));
      onSkillsChanged?.();
    } catch {
      // ignore
    }
  };

  const handleSaveProposedSkill = async () => {
    if (!auditResult?.proposedSkill || !getAuthToken) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/fintable/sites/audit-skills', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          siteId: site.id,
          siteName: site.name,
          skill: auditResult.proposedSkill,
        }),
      });
      const json = (await res.json()) as { success?: boolean; skill?: SiteAuditSkill };
      if (json.success && json.skill) {
        setSavedSkills((prev) => [json.skill!, ...prev]);
        setAuditResult((prev) => (prev ? { ...prev, skillId: json.skill!.id } : null));
        onSkillsChanged?.();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1060] bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          tab === 'dossier' ? 'max-w-5xl' : 'max-w-3xl'
        } max-h-[90vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 truncate">{site.name}</h3>
              <p className="text-xs text-slate-500 truncate">
                Kreator budowy: kierownik, aliasy OCR, zasady zakupowe i audyt ze skillami JSON
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-2 bg-white">
          {(
            [
              { id: 'rules', label: `Zasady i Audyt (${(site.purchaseRules ?? []).length})`, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
              { id: 'manager', label: 'Kierownik i Dane', icon: <UserCheck className="w-3.5 h-3.5" /> },
              { id: 'aliases', label: `Aliasy OCR (${site.aliases.length})`, icon: <Tag className="w-3.5 h-3.5" /> },
              { id: 'dossier', label: 'Teczka JSON & Łańcuch', icon: <BookOpen className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition cursor-pointer ${
                tab === t.id
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === 'dossier' && (
            <SiteDossierModal siteName={site.name} inline />
          )}

          {tab === 'manager' && (
            <form onSubmit={handleSaveManager} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Status budowy: {site.inactive ? 'Nieaktywna / Archiwalna' : 'Aktywna'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Budowy nieaktywne nie zaśmiecają domyślnego widoku śledzonych kafelków.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSite(site.id, { inactive: !site.inactive })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer transition ${
                    site.inactive
                      ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                      : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                  }`}
                >
                  {site.inactive ? 'Przywróć jako aktywną' : 'Oznacz jako nieaktywną'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">Nazwa budowy</span>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">Lokalizacja / opis</span>
                  <input
                    type="text"
                    value={addressDraft}
                    onChange={(e) => setAddressDraft(e.target.value)}
                    placeholder="np. ul. Krakowska 12"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </label>
              </div>

              {pesamUsers.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">
                    Wybierz kierownika z listy użytkowników PESAM
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => handlePickUser(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">— wybierz osobę, aby uzupełnić imię i email —</option>
                    {pesamUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.roleName}) · {u.email}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">Kierownik budowy</span>
                  <input
                    type="text"
                    value={managerNameDraft}
                    onChange={(e) => setManagerNameDraft(e.target.value)}
                    placeholder="np. Jan Kowalski"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">Email kierownika</span>
                  <input
                    type="email"
                    value={managerEmailDraft}
                    onChange={(e) => setManagerEmailDraft(e.target.value)}
                    placeholder="jan@firma.pl"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Zapisz dane budowy
                </button>
                {savedNotice && (
                  <span className="text-xs font-bold text-emerald-700">Zapisano!</span>
                )}
              </div>
            </form>
          )}

          {tab === 'aliases' && (
            <div className="space-y-4">
              <form onSubmit={handleAddAliasSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  placeholder="Nowy alias z faktur/WZ (np. KIELCE, Przychodnia K-ce)..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={!aliasInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Dodaj alias
                </button>
              </form>

              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Aktywne aliasy dopasowania ({site.aliases.length})
                </div>
                {site.aliases.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-slate-500">
                    Brak dodatkowych aliasów. System dopasowuje tylko po nazwie „{site.name}”.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {site.aliases.map((alias) => (
                      <span
                        key={alias}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800"
                      >
                        {alias}
                        <button
                          type="button"
                          onClick={() => onRemoveAlias(site.id, alias)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Usuń alias"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {suggestedAliases.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider">
                    Proponowane aliasy z dokumentów (1-klik akceptacja)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {suggestedAliases.map((s) => (
                      <button
                        key={s.text}
                        type="button"
                        onClick={() => onAddAlias(site.id, s.text)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-xs font-semibold text-indigo-900 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {s.text}
                        <span className="text-[10px] font-mono opacity-70">({s.count}×)</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-6">
              {/* Sekcja 1: Natychmiastowe reguły 0 zł (kompilowane raz) */}
              <section className="space-y-3">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    Stałe zasady zakupowe (egzekwowane automatycznie za 0 zł)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Nie obciążają modelu podczas skanowania. Zapisane jako kategorie i słowa kluczowe działają w 1 ms.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ruleText}
                    onChange={(e) => setRuleText(e.target.value)}
                    placeholder="np. Na tej budowie nie kupujemy paliwa ani elektronarzędzi..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={ruleBusy || !ruleText.trim()}
                    onClick={() => void handleCompileRule()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {ruleBusy ? 'Kompiluję…' : 'Dodaj zasadę'}
                  </button>
                </div>

                {ruleError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                    {ruleError}
                  </div>
                )}

                {compiledDraft && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
                    <div className="font-bold text-indigo-950">Podgląd zasady przed zapisem:</div>
                    <div className="text-[11px] text-slate-700">
                      <b>Akcja:</b> {compiledDraft.action} ({compiledDraft.severity}) ·{' '}
                      <b>Powód:</b> {compiledDraft.reason}
                    </div>
                    {compiledDraft.targetCategoryIds.length > 0 && (
                      <div className="text-[11px] text-slate-600">
                        <b>Kategorie:</b>{' '}
                        {formatCategoryLabelsDeduplicated(compiledDraft.targetCategoryIds).join(', ')}
                      </div>
                    )}
                    {compiledDraft.keywords.length > 0 && (
                      <div className="text-[11px] text-slate-600">
                        <b>Słowa kluczowe:</b> {compiledDraft.keywords.join(', ')}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleConfirmRule}
                        className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Zatwierdź i zapisz
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompiledDraft(null)}
                        className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 cursor-pointer"
                      >
                        Odrzuć
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  {(site.purchaseRules ?? []).length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-slate-200 text-slate-500 text-center text-[11px]">
                      Brak stałych zasad zakupowych dla tej budowy.
                    </div>
                  ) : (
                    (site.purchaseRules ?? []).map((rule) => (
                      <div
                        key={rule.id}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {rule.naturalText}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {rule.severity} · {rule.keywords.join(', ') || `${rule.targetCategoryIds.length} kat.`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const next = (site.purchaseRules ?? []).map((r) =>
                                r.id === rule.id ? { ...r, active: !r.active } : r
                              );
                              onUpdateSite(site.id, { purchaseRules: next });
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                              rule.active
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-slate-100 border-slate-200 text-slate-500'
                            }`}
                          >
                            {rule.active ? 'Aktywna' : 'Wyłączona'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = (site.purchaseRules ?? []).filter((r) => r.id !== rule.id);
                              onUpdateSite(site.id, { purchaseRules: next });
                            }}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Usuń zasadę"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Sekcja 2: Audyt na żądanie + Pobieracz Danych (bezpieczne skille JSON) */}
              <section className="space-y-3 pt-4 border-t border-slate-200">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Search className="w-4 h-4 text-blue-700" />
                    Sprawdź zasady budowy (Pobieracz Danych + Skille JSON)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Uruchamiane na żądanie (zero obciążenia przy skanowaniu). Pobieracz filtruje bazę w pamięci i zapisuje wyłącznie bezpieczny schemat JSON (bez kodu JS).
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      placeholder="np. Sprawdź czy w tym miesiącu wydaliśmy ponad 5000 zł netto..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={auditBusy || !auditQuery.trim()}
                      onClick={() => void handleRunAdhocAudit()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {auditBusy ? 'Sprawdzam…' : 'Sprawdź zasady'}
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSaveSkill}
                      onChange={(e) => setAutoSaveSkill(e.target.checked)}
                    />
                    Zapisz jako wielokrotny skill JSON (do ponownego użycia 1 kliknięciem)
                  </label>
                </div>

                {auditError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                    {auditError}
                  </div>
                )}

                {auditResult && (
                  <div
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      auditResult.passed
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : auditResult.severity === 'VIOLATION'
                          ? 'border-rose-200 bg-rose-50/60'
                          : 'border-amber-200 bg-amber-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                        {auditResult.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                        )}
                        {auditResult.passed ? 'Zasada zachowana' : 'Wykryto naruszenie'}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                        {auditResult.engineUsed === 'DETERMINISTIC_DSL' ? '0 zł JSON-DSL' : 'Flash Lite'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-800">{auditResult.summaryPl}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Pobieracz: {auditResult.retrieverStats.matchedDocCount} dok. ·{' '}
                      {auditResult.retrieverStats.matchedLineCount} poz. · Netto{' '}
                      {auditResult.retrieverStats.totalNet.toFixed(2)} zł · Proj:{' '}
                      {auditResult.retrieverStats.projection}
                    </div>
                    {auditResult.findings.length > 0 && (
                      <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white overflow-hidden">
                        {auditResult.findings.slice(0, 8).map((f, idx) => (
                          <div key={idx} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-slate-900">{f.documentNumber}</span>
                              {f.productName ? ` · ${f.productName}` : ''}
                              <div className="text-slate-600 truncate">{f.reason}</div>
                            </div>
                            {onOpenDocumentInWorkspace && (
                              <button
                                type="button"
                                onClick={() => onOpenDocumentInWorkspace(f.documentId)}
                                className="text-blue-700 font-bold hover:underline shrink-0 cursor-pointer"
                              >
                                Fiszki
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {!auditResult.skillId && auditResult.proposedSkill && (
                      <button
                        type="button"
                        onClick={() => void handleSaveProposedSkill()}
                        className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                      >
                        + Zapisz ten schemat jako skill JSON
                      </button>
                    )}
                  </div>
                )}

                {savedSkills.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Zapisane skille Pobieracza (JSON) ({savedSkills.length})
                    </div>
                    {savedSkills.map((sk) => (
                      <div
                        key={sk.id}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{sk.name}</span>
                            {typeof sk.lastPassed === 'boolean' && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                  sk.lastPassed
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : sk.lastSeverity === 'VIOLATION'
                                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                                      : 'bg-amber-50 border-amber-200 text-amber-800'
                                }`}
                              >
                                {sk.lastPassed ? 'OK' : 'Naruszenie'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {sk.querySpec.datePreset} · {sk.querySpec.projection} · {sk.evaluation.kind}
                            {sk.evaluation.thresholdPln !== undefined ? ` (${sk.evaluation.thresholdPln} zł)` : ''}
                            {' · '}uruchomień: {sk.successCount}
                          </div>
                          {sk.lastSummaryPl && (
                            <div className="text-[10px] text-slate-600 truncate max-w-md">
                              Ostatnio: {sk.lastSummaryPl}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busySkillId === sk.id}
                            onClick={() => void handleRunSavedSkill(sk)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-bold cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            {busySkillId === sk.id ? '…' : 'Uruchom'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSkill(sk.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Usuń skill"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
