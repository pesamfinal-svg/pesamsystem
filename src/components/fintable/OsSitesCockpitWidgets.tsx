'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Plus,
  Scale,
  Search,
  Settings2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
} from '@/lib/fintable/types';
import type { SiteAuditSkill } from '@/lib/fintable/siteAuditSkills';

function fmtPln(v: number): string {
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} PLN`;
}

interface SitesOverviewGridWidgetProps {
  sites: ConstructionSite[];
  records: IncomingDocumentRecord[];
  auditSkillsBySiteId?: Record<string, SiteAuditSkill[]>;
  selectedSiteId: string | null;
  hiddenSiteIds?: string[];
  isFullscreen?: boolean;
  onSelectSite: (siteId: string) => void;
  onChangeHiddenSiteIds?: (nextHiddenIds: string[]) => void;
  onToggleSiteInactive?: (siteId: string, inactive: boolean) => void;
  onOpenSitesDictionaryModal?: () => void;
  onOpenSiteCreator?: (siteId: string, tab?: 'rules' | 'manager' | 'aliases' | 'dossier') => void;
  onOpenSettlementForSite?: (siteName: string) => void;
  onOpenDocumentInWorkspace?: (documentId: string) => void;
}

export function SitesOverviewGridWidget({
  sites,
  records,
  auditSkillsBySiteId = {},
  selectedSiteId,
  hiddenSiteIds = [],
  isFullscreen = false,
  onSelectSite,
  onChangeHiddenSiteIds,
  onToggleSiteInactive,
  onOpenSitesDictionaryModal,
  onOpenSiteCreator,
  onOpenDocumentInWorkspace,
}: SitesOverviewGridWidgetProps) {
  const [viewTab, setViewTab] = useState<'sites' | 'alerts'>('sites');
  const [siteSearch, setSiteSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'TRACKED' | 'INACTIVE_OR_HIDDEN' | 'ALL'>('TRACKED');
  const [showPicker, setShowPicker] = useState(false);

  const hiddenSet = useMemo(() => new Set(hiddenSiteIds), [hiddenSiteIds]);

  const enrichedSites = useMemo(() => {
    return sites.map((site) => {
      const siteDocs = records.filter(
        (r) => extractSiteLabel(r).toLowerCase() === site.name.toLowerCase()
      );
      let gross = 0;
      let net = 0;
      let openWz = 0;
      let alerts = 0;
      for (const r of siteDocs) {
        gross += r.podsumowanie.razemBrutto ?? 0;
        net += r.podsumowanie.razemNetto ?? 0;
        if (r.dokument.typ === 'WZ' && r.stanRozliczenia?.status !== 'ROZLICZONA') {
          openWz += 1;
        }
        alerts += r.kontrolaZasadBudowy?.naruszenia?.length ?? 0;
      }
      const activeRules = (site.purchaseRules ?? []).filter((pr) => pr.active).length;
      const savedSkills = auditSkillsBySiteId[site.id] ?? [];
      const skillViolations = savedSkills.filter((sk) => sk.lastPassed === false).length;
      const isHidden = hiddenSet.has(site.id);
      const isInactive = Boolean(site.inactive);
      return {
        site,
        docCount: siteDocs.length,
        gross,
        net,
        openWz,
        alerts,
        activeRules,
        savedSkillsCount: savedSkills.length,
        totalRulesCount: activeRules + savedSkills.length,
        skillViolations,
        isHidden,
        isInactive,
      };
    });
  }, [sites, records, auditSkillsBySiteId, hiddenSet]);

  const trackedSites = enrichedSites.filter((e) => !e.isHidden && !e.isInactive);
  const inactiveOrHiddenSites = enrichedSites.filter((e) => e.isHidden || e.isInactive);
  const q = siteSearch.trim().toLowerCase();
  const baseVisibleSites =
    filterMode === 'TRACKED'
      ? trackedSites
      : filterMode === 'INACTIVE_OR_HIDDEN'
        ? inactiveOrHiddenSites
        : enrichedSites;
  const visibleSites = q
    ? baseVisibleSites.filter((e) =>
        `${e.site.name} ${e.site.managerName ?? ''}`.toLowerCase().includes(q)
      )
    : baseVisibleSites;

  const alertDocs = useMemo(
    () => records.filter((r) => r.kontrolaZasadBudowy?.maNaruszenia),
    [records]
  );
  const selectedSiteObj = sites.find((s) => s.id === selectedSiteId) ?? null;

  const toggleHidden = (siteId: string) => {
    if (!onChangeHiddenSiteIds) return;
    const next = hiddenSet.has(siteId)
      ? hiddenSiteIds.filter((id) => id !== siteId)
      : [...hiddenSiteIds, siteId];
    onChangeHiddenSiteIds(next);
  };

  const applyQuickSelection = (mode: 'ALL_ACTIVE' | 'ONLY_WITH_DOCS' | 'HIDE_ALL') => {
    if (!onChangeHiddenSiteIds) return;
    if (mode === 'ALL_ACTIVE') {
      onChangeHiddenSiteIds(enrichedSites.filter((e) => e.isInactive).map((e) => e.site.id));
    } else if (mode === 'ONLY_WITH_DOCS') {
      onChangeHiddenSiteIds(
        enrichedSites
          .filter((e) => e.docCount === 0 && e.totalRulesCount === 0)
          .map((e) => e.site.id)
      );
    } else {
      onChangeHiddenSiteIds(enrichedSites.map((e) => e.site.id));
    }
  };

  if (sites.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 space-y-2">
        <div>Brak dodanych budów.</div>
        {onOpenSitesDictionaryModal && (
          <button
            type="button"
            onClick={onOpenSitesDictionaryModal}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Dodaj pierwszą budowę
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2.5">
      {/* Jednoliniowy pasek trybów (Budowy | Alerty zasad) + wyszukiwarka + akcje */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-bold">
          <button
            type="button"
            onClick={() => setViewTab('sites')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md cursor-pointer transition ${
              viewTab === 'sites'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            Budowy ({trackedSites.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('alerts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md cursor-pointer transition ${
              viewTab === 'alerts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle
              className={`w-3.5 h-3.5 ${alertDocs.length > 0 ? 'text-amber-600' : 'text-slate-400'}`}
            />
            Alerty zasad
            {alertDocs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 font-mono text-[10px]">
                {alertDocs.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end min-w-[240px]">
          {viewTab === 'sites' && (
            <div className="relative flex-1 max-w-xs min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={siteSearch}
                onChange={(e) => setSiteSearch(e.target.value)}
                placeholder="Szukaj budowy lub kierownika..."
                className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          )}
          {onChangeHiddenSiteIds && viewTab === 'sites' && (
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                showPicker
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <Filter className="w-3 h-3" />
              Wybierz ({trackedSites.length}/{enrichedSites.length})
            </button>
          )}
          {onOpenSitesDictionaryModal && (
            <button
              type="button"
              onClick={onOpenSitesDictionaryModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Słownik / Dodaj budowę
            </button>
          )}
        </div>
      </div>

      {viewTab === 'alerts' ? (
        <div className="space-y-2 text-xs">
          {selectedSiteObj && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              <span className="text-slate-600">
                Wybrana budowa: <strong className="text-slate-900">{selectedSiteObj.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => onOpenSiteCreator?.(selectedSiteObj.id, 'rules')}
                className="text-blue-700 font-semibold hover:underline cursor-pointer"
              >
                Edytuj zasady tej budowy →
              </button>
            </div>
          )}
          {alertDocs.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              Brak naruszeń zasad zakupowych na budowach.
            </div>
          ) : (
            alertDocs.map((rec) => (
              <div
                key={rec.meta.documentId}
                className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">
                    {rec.dokument.numer} · {extractSiteLabel(rec)}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {rec.dostawca.nazwa} · Naruszeń: {rec.kontrolaZasadBudowy?.naruszenia?.length ?? 0}
                  </div>
                </div>
                {onOpenDocumentInWorkspace && (
                  <button
                    type="button"
                    onClick={() => onOpenDocumentInWorkspace(rec.meta.documentId)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-bold hover:bg-amber-100 cursor-pointer shrink-0"
                  >
                    Sprawdź fiszki
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
      <>
      {/* Kompaktowy pasek filtrów: Śledzone / Aktywne · Nieaktywne / Ukryte */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setFilterMode('TRACKED')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
              filterMode === 'TRACKED'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Śledzone i aktywne ({trackedSites.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('INACTIVE_OR_HIDDEN')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
              filterMode === 'INACTIVE_OR_HIDDEN'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Nieaktywne / ukryte ({inactiveOrHiddenSites.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
              filterMode === 'ALL'
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Wszystkie ({enrichedSites.length})
          </button>
        </div>
      </div>

      {/* Panel wyboru śledzonych i aktywnych budów */}
      {showPicker && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-indigo-950">
              Zaznacz budowy widoczne na Twoim pulpicie lub oznacz jako nieaktywne:
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickSelection('ALL_ACTIVE')}
                className="px-2 py-0.5 rounded bg-white border border-indigo-200 font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                Pokaż aktywne
              </button>
              <button
                type="button"
                onClick={() => applyQuickSelection('ONLY_WITH_DOCS')}
                className="px-2 py-0.5 rounded bg-white border border-indigo-200 font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
              >
                Tylko z dok./zasadami
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1">
            {enrichedSites.map(({ site, docCount, isHidden, isInactive }) => (
              <div
                key={site.id}
                className="flex items-center justify-between gap-1.5 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px]"
              >
                <label className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={!isHidden}
                    onChange={() => toggleHidden(site.id)}
                  />
                  <span className={`truncate font-semibold ${isInactive ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                    {site.name}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">({docCount})</span>
                </label>
                {onToggleSiteInactive && (
                  <button
                    type="button"
                    onClick={() => onToggleSiteInactive(site.id, !isInactive)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0 cursor-pointer ${
                      isInactive
                        ? 'bg-slate-100 text-slate-600 border-slate-300'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                    title={isInactive ? 'Przywróć jako aktywną' : 'Oznacz jako nieaktywną'}
                  >
                    {isInactive ? 'Nieakt.' : 'Akt.'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Kompaktowa siatka kart budów — bez wypychania dolnych widżetów pod ekran */}
      {visibleSites.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
          {filterMode === 'TRACKED'
            ? 'Nie śledzisz jeszcze żadnej aktywnej budowy. Kliknij „Wybierz budowy” lub zakładkę „Wszystkie”.'
            : 'Brak budów w tym filtrze.'}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 ${
            isFullscreen ? '' : 'max-h-[38vh] overflow-y-auto pr-1'
          }`}
        >
          {visibleSites.map(({ site, docCount, gross, net, openWz, alerts, activeRules, savedSkillsCount, totalRulesCount, skillViolations, isHidden, isInactive }) => {
            const isSelected = selectedSiteId === site.id;
            return (
              <div
                key={site.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSite(site.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSite(site.id);
                  }
                }}
                className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/15 shadow-xs'
                    : isInactive || isHidden
                      ? 'border-slate-200 bg-slate-50/80 opacity-80 hover:opacity-100'
                      : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-2xs'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-slate-900 truncate leading-tight">
                          {site.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate inline-flex items-center gap-0.5">
                          <UserCheck className="w-2.5 h-2.5" />
                          {site.managerName || 'Brak kierownika'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {alerts > 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {alerts}
                        </span>
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      {onChangeHiddenSiteIds && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleHidden(site.id);
                          }}
                          title={isHidden ? 'Pokaż budowę w śledzonych' : 'Ukryj z mojego widoku'}
                          className="p-0.5 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-center">
                    <div className="rounded bg-slate-50 border border-slate-100 py-0.5 px-1">
                      <span className="text-[9px] text-slate-500 mr-1">Dok</span>
                      <span className="text-[10px] font-mono font-bold text-slate-900">{docCount}</span>
                    </div>
                    <div className="rounded bg-indigo-50/70 border border-indigo-100 py-0.5 px-1">
                      <span className="text-[9px] text-indigo-700 mr-1">WZ</span>
                      <span className="text-[10px] font-mono font-bold text-indigo-900">{openWz}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSite(site.id);
                        onOpenSiteCreator?.(site.id, 'rules');
                      }}
                      title={`Stałe reguły 0 zł: ${activeRules} · Skille Pobieracza: ${savedSkillsCount}${skillViolations > 0 ? ` · Naruszenia: ${skillViolations}` : ''}`}
                      className={`rounded border py-0.5 px-1 transition cursor-pointer inline-flex items-center justify-center gap-0.5 ${
                        skillViolations > 0
                          ? 'bg-rose-50 border-rose-200 hover:border-rose-400 text-rose-900'
                          : 'bg-emerald-50/70 border-emerald-100 hover:border-emerald-400 text-emerald-900'
                      }`}
                    >
                      <ShieldCheck className="w-2.5 h-2.5" />
                      <span className="text-[10px] font-mono font-bold">{totalRulesCount}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-100">
                  <div className="font-mono leading-tight">
                    <div className="text-[11px] font-extrabold text-slate-900">{fmtPln(gross)}</div>
                    <div className="text-[9px] text-slate-500">N: {fmtPln(net)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    {onOpenSiteCreator && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSite(site.id);
                            onOpenSiteCreator(site.id, 'rules');
                          }}
                          title="Zasady, kierownik, aliasy OCR"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                        >
                          <Settings2 className="w-2.5 h-2.5" />
                          Zasady
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSite(site.id);
                            onOpenSiteCreator(site.id, 'dossier');
                          }}
                          title="Teczka JSON & Łańcuch Wiedzy SHA-256"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
                        >
                          <BookOpen className="w-2.5 h-2.5" />
                          Teczka
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}
    </div>
  );
}

interface SiteSettlementStatusWidgetProps {
  sites: ConstructionSite[];
  records: IncomingDocumentRecord[];
  selectedSiteId: string | null;
  onOpenSettlementForSite: (siteName: string) => void;
}

export function SiteSettlementStatusWidget({
  sites,
  records,
  selectedSiteId,
  onOpenSettlementForSite,
}: SiteSettlementStatusWidgetProps) {
  const [onlyWorkingSites, setOnlyWorkingSites] = useState(true);

  const { workingSites, allOrderedSites } = useMemo(() => {
    const active = sites.filter((s) => !s.inactive);
    const base = active.length > 0 ? active : sites;

    // Zlicz dokumenty i otwarte WZ per budowa
    const countsByName = new Map<string, { total: number; openWz: number }>();
    for (const r of records) {
      const lbl = extractSiteLabel(r);
      if (!lbl || lbl === 'Nieprzypisana') continue;
      const key = lbl.toLowerCase();
      const cur = countsByName.get(key) ?? { total: 0, openWz: 0 };
      cur.total += 1;
      if (r.dokument.typ === 'WZ' && r.stanRozliczenia?.status !== 'ROZLICZONA') {
        cur.openWz += 1;
      }
      countsByName.set(key, cur);
    }

    let list: ConstructionSite[] = base;
    if (list.length === 0) {
      const names = Array.from(countsByName.keys());
      list = names.map((key, idx) => {
        const original =
          records.find((r) => extractSiteLabel(r).toLowerCase() === key) ?? null;
        return {
          id: `local_site_${idx}`,
          name: original ? extractSiteLabel(original) : key,
          aliases: [],
        } as ConstructionSite;
      });
    }

    // Sortuj tak, aby budowy z dokumentami (szczególnie z otwartymi WZ) były zawsze na początku
    const sorted = [...list].sort((a, b) => {
      const ca = countsByName.get(a.name.toLowerCase()) ?? { total: 0, openWz: 0 };
      const cb = countsByName.get(b.name.toLowerCase()) ?? { total: 0, openWz: 0 };
      if (cb.openWz !== ca.openWz) return cb.openWz - ca.openWz;
      if (cb.total !== ca.total) return cb.total - ca.total;
      return a.name.localeCompare(b.name, 'pl');
    });

    const working = sorted.filter(
      (s) => (countsByName.get(s.name.toLowerCase())?.total ?? 0) > 0
    );
    return { workingSites: working, allOrderedSites: sorted };
  }, [sites, records]);

  const orderedSites =
    onlyWorkingSites && workingSites.length > 0 ? workingSites : allOrderedSites;

  const [carouselIdx, setCarouselIdx] = useState<number>(() => {
    if (!selectedSiteId) return 0;
    const found = orderedSites.findIndex((s) => s.id === selectedSiteId);
    return found >= 0 ? found : 0;
  });

  const safeIdx =
    orderedSites.length > 0
      ? ((carouselIdx % orderedSites.length) + orderedSites.length) % orderedSites.length
      : 0;
  const activeSite = orderedSites[safeIdx] ?? null;

  const goPrev = () => {
    if (orderedSites.length <= 1) return;
    setCarouselIdx((i) => (i - 1 + orderedSites.length) % orderedSites.length);
  };

  const goNext = () => {
    if (orderedSites.length <= 1) return;
    setCarouselIdx((i) => (i + 1) % orderedSites.length);
  };

  const stats = useMemo(() => {
    const scopeDocs = activeSite
      ? records.filter((r) => extractSiteLabel(r).toLowerCase() === activeSite.name.toLowerCase())
      : records;

    const wzDocs = scopeDocs.filter((r) => r.dokument.typ === 'WZ');
    const fvDocs = scopeDocs.filter(
      (r) => r.dokument.typ === 'FAKTURA_VAT' || r.dokument.typ === 'FAKTURA_ZALICZKOWA'
    );
    const otherDocs = scopeDocs.filter(
      (r) =>
        r.dokument.typ !== 'WZ' &&
        r.dokument.typ !== 'FAKTURA_VAT' &&
        r.dokument.typ !== 'FAKTURA_ZALICZKOWA'
    );

    const openWzDocs = wzDocs.filter((r) => r.stanRozliczenia?.status !== 'ROZLICZONA');
    const settledDocs = scopeDocs.filter((r) => r.stanRozliczenia?.status === 'ROZLICZONA');
    const unsignedDocs = scopeDocs.filter((r) => !getDocumentOriginStatus(r).isSigned);
    const biuroReviewDocs = scopeDocs.filter((r) => getDocumentOriginStatus(r).needsBiuro);

    const openNet = openWzDocs.reduce((s, r) => s + (r.podsumowanie.razemNetto ?? 0), 0);
    const openGross = openWzDocs.reduce((s, r) => s + (r.podsumowanie.razemBrutto ?? 0), 0);
    const discountSaved = scopeDocs.reduce(
      (s, r) => s + (r.stanRozliczenia?.sumaRabatuNetto ?? 0),
      0
    );

    return {
      totalCount: scopeDocs.length,
      wzCount: wzDocs.length,
      fvCount: fvDocs.length,
      otherCount: otherDocs.length,
      openWzDocs,
      openWzCount: openWzDocs.length,
      settledCount: settledDocs.length,
      unsignedCount: unsignedDocs.length,
      biuroReviewCount: biuroReviewDocs.length,
      openNet,
      openGross,
      discountSaved,
    };
  }, [activeSite, records]);

  const metricCards = [
    {
      label: 'Dokumenty razem',
      value: String(stats.totalCount),
      sub: `WZ: ${stats.wzCount} · FV: ${stats.fvCount}${stats.otherCount > 0 ? ` · Inne: ${stats.otherCount}` : ''}`,
      tooltip:
        'Łączna liczba wszystkich dokumentów (WZ, Faktury VAT, paragony i korekty) przypisanych do tej budowy.',
      cls: 'border-slate-200 bg-white',
      titleCls: 'text-slate-500',
      valCls: 'text-slate-900',
    },
    {
      label: 'Otwarte WZ (bez FV)',
      value: String(stats.openWzCount),
      sub: `Netto: ${fmtPln(stats.openNet)}`,
      tooltip:
        'Dokumenty wydania WZ, które nie zostały jeszcze sparowane i rozliczone z fakturą VAT od dostawcy.',
      cls: 'border-indigo-200 bg-indigo-50/50',
      titleCls: 'text-indigo-700',
      valCls: 'text-indigo-950',
    },
    {
      label: 'Do podpisu / Biura',
      value: String(stats.unsignedCount),
      sub: `Do księgowej: ${stats.biuroReviewCount}`,
      tooltip:
        'Dokumenty oczekujące na podpis odbioru przez kierownika lub przekazane do weryfikacji w biurze / księgowości.',
      cls: 'border-amber-200 bg-amber-50/50',
      titleCls: 'text-amber-800',
      valCls: 'text-amber-950',
    },
    {
      label: 'Rozliczone / Rabaty',
      value: String(stats.settledCount),
      sub: `Rabat: ${fmtPln(stats.discountSaved)}`,
      tooltip:
        'Liczba dokumentów w pełni rozliczonych oraz łączna kwota rabatów wypracowanych i zweryfikowanych na fakturach.',
      cls: 'border-emerald-200 bg-emerald-50/50',
      titleCls: 'text-emerald-700',
      valCls: 'text-emerald-950',
    },
  ];

  return (
    <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      {/* LEWY DUŻY WIDGET: TABLICA INFORMACYJNA BUDOWY ZE STRZAŁKAMI I PODPOWIEDZIAMI */}
      <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
        {/* Pasek ze strzałkami po bokach i dużą nazwą budowy w środku */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-2xs">
          <button
            type="button"
            onClick={goPrev}
            disabled={orderedSites.length <= 1}
            className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer shrink-0"
            title="Poprzednia budowa"
            aria-label="Poprzednia budowa"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0 flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-2 max-w-full">
              <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
              {orderedSites.length > 0 ? (
                <select
                  aria-label="Wybierz budowę"
                  value={safeIdx}
                  onChange={(e) => setCarouselIdx(Number(e.target.value))}
                  className="font-extrabold text-base text-slate-900 bg-transparent focus:outline-none cursor-pointer truncate max-w-[340px] text-center"
                >
                  {orderedSites.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-extrabold text-base text-slate-900">
                  Wszystkie budowy (brak zdefiniowanych)
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-center gap-2 flex-wrap">
              <span>
                Budowa {orderedSites.length > 0 ? `${safeIdx + 1} z ${orderedSites.length}` : '0 / 0'}
              </span>
              {allOrderedSites.length > workingSites.length && workingSites.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyWorkingSites((v) => !v);
                    setCarouselIdx(0);
                  }}
                  className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-semibold text-slate-700 cursor-pointer"
                >
                  {onlyWorkingSites
                    ? `Tylko pracujące (${workingSites.length}) · Pokaż wszystkie (${allOrderedSites.length})`
                    : `Wszystkie (${allOrderedSites.length}) · Tylko pracujące (${workingSites.length})`}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={goNext}
            disabled={orderedSites.length <= 1}
            className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer shrink-0"
            title="Następna budowa"
            aria-label="Następna budowa"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Kafelki informacyjne z objaśnieniem po najechaniu myszką */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {metricCards.map((card) => (
            <div
              key={card.label}
              title={card.tooltip}
              className={`group relative rounded-xl border p-3 transition hover:shadow-sm cursor-help ${card.cls}`}
            >
              <div className={`text-[10px] font-bold uppercase tracking-wider ${card.titleCls}`}>
                {card.label}
              </div>
              <div className={`text-xl font-extrabold font-mono mt-1 ${card.valCls}`}>
                {card.value}
              </div>
              <div className={`text-[11px] mt-0.5 ${card.titleCls}`}>{card.sub}</div>

              {/* Dymek objaśniający po najechaniu myszką */}
              <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 rounded-xl bg-slate-900 text-white p-2.5 text-[11px] leading-relaxed shadow-xl z-30">
                <div className="font-bold text-blue-300 mb-0.5">{card.label}</div>
                <div>{card.tooltip}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Lista otwartych WZ dla wybranej budowy */}
        {stats.openWzDocs.length > 0 ? (
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
              <span>Otwarte dostawy WZ czekające na fakturę ({stats.openWzDocs.length})</span>
              <span className="font-mono text-slate-900">
                Netto: {fmtPln(stats.openNet)} · Brutto: {fmtPln(stats.openGross)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
              {stats.openWzDocs.map((r) => (
                <div key={r.meta.documentId} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-900 truncate">
                      {r.dokument.numer}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{r.dostawca.nazwa}</div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="font-bold text-slate-900">
                      {fmtPln(r.podsumowanie.razemNetto ?? 0)}{' '}
                      <span className="text-[10px] font-normal text-slate-500">netto</span>
                    </div>
                    {r.podsumowanie.razemBrutto !== null && r.podsumowanie.razemBrutto !== undefined && (
                      <div className="text-[10px] text-slate-500">
                        {fmtPln(r.podsumowanie.razemBrutto)} brutto
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-5 text-center text-[11px] text-emerald-700 bg-emerald-50/40 border border-emerald-200 rounded-xl flex items-center justify-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            <span>
              {activeSite
                ? `Brak otwartych WZ oczekujących na fakturę dla budowy ${activeSite.name}.`
                : 'Brak otwartych WZ oczekujących na fakturę.'}
            </span>
          </div>
        )}
      </div>

      {/* PRAWY WIDGET: GUZIK „ROZLICZ BUDOWĘ” PROWADZĄCY DO SILNIKA ROZLICZEŃ */}
      <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/60 p-5 space-y-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wider">
            <Scale className="w-3 h-3" />
            Silnik rozliczeń WZ ↔ FV
          </div>
          <h3 className="text-base font-extrabold text-slate-900 leading-snug">
            {activeSite?.name ?? 'Wszystkie budowy'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {stats.openWzCount > 0
              ? `Na tej budowie czeka ${stats.openWzCount} otwartych WZ o wartości ${fmtPln(stats.openNet)} netto do sparowania z fakturami VAT.`
              : 'Kliknij poniżej, aby przejść do pełnego panelu parowania WZ z fakturami VAT, schematów dostawców i rabatów.'}
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onOpenSettlementForSite(activeSite?.name ?? '')}
            className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            <span>Rozlicz budowę</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="text-[11px] text-center text-slate-500">
            Kierownik: {activeSite?.managerName || 'Brak przypisanego'}
          </div>
        </div>
      </div>
    </div>
  );
}
