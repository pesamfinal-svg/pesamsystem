'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Filter,
  Plus,
  Scale,
  Settings2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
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
  onOpenSettlementForSite,
}: SitesOverviewGridWidgetProps) {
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
  const visibleSites =
    filterMode === 'TRACKED'
      ? trackedSites
      : filterMode === 'INACTIVE_OR_HIDDEN'
        ? inactiveOrHiddenSites
        : enrichedSites;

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
      {/* Kompaktowy pasek filtrów: Śledzone / Aktywne · Nieaktywne / Ukryte · Wybierz budowy */}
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

        <div className="flex flex-wrap items-center gap-1.5">
          {onChangeHiddenSiteIds && (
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
              Wybierz budowy ({trackedSites.length}/{enrichedSites.length})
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
                    {onOpenSettlementForSite && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSettlementForSite(site.name);
                        }}
                        title="Rozlicz WZ ↔ FV"
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white text-[10px] font-bold cursor-pointer"
                      >
                        <Scale className="w-2.5 h-2.5" />
                        Rozlicz
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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
  const activeSite = sites.find((s) => s.id === selectedSiteId) ?? sites[0] ?? null;

  const stats = useMemo(() => {
    const scopeDocs = activeSite
      ? records.filter((r) => extractSiteLabel(r).toLowerCase() === activeSite.name.toLowerCase())
      : records;
    const openWzDocs = scopeDocs.filter(
      (r) => r.dokument.typ === 'WZ' && r.stanRozliczenia?.status !== 'ROZLICZONA'
    );
    const settledDocs = scopeDocs.filter((r) => r.stanRozliczenia?.status === 'ROZLICZONA');
    const openNet = openWzDocs.reduce((s, r) => s + (r.podsumowanie.razemNetto ?? 0), 0);
    const discountSaved = scopeDocs.reduce(
      (s, r) => s + (r.stanRozliczenia?.sumaRabatuNetto ?? 0),
      0
    );
    return {
      openWzDocs,
      openWzCount: openWzDocs.length,
      settledCount: settledDocs.length,
      openNet,
      discountSaved,
    };
  }, [activeSite, records]);

  return (
    <div className="p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-slate-900 truncate">
          {activeSite ? activeSite.name : 'Wszystkie budowy'}
        </div>
        {activeSite && (
          <button
            type="button"
            onClick={() => onOpenSettlementForSite(activeSite.name)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5" />
            Uruchom rozliczanie
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-2.5">
          <div className="text-[10px] font-semibold text-indigo-700">Otwarte WZ</div>
          <div className="text-lg font-extrabold font-mono text-slate-900">{stats.openWzCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="text-[10px] font-semibold text-slate-600">Nierozliczone netto</div>
          <div className="text-sm font-extrabold font-mono text-slate-900 mt-1">
            {fmtPln(stats.openNet)}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
          <div className="text-[10px] font-semibold text-emerald-700">Wypracowane rabaty</div>
          <div className="text-sm font-extrabold font-mono text-emerald-900 mt-1">
            {fmtPln(stats.discountSaved)}
          </div>
        </div>
      </div>

      {stats.openWzDocs.length > 0 ? (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {stats.openWzDocs.slice(0, 5).map((r) => (
            <div key={r.meta.documentId} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="font-mono font-semibold text-slate-900 truncate">
                  {r.dokument.numer}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{r.dostawca.nazwa}</div>
              </div>
              <span className="font-mono font-bold text-slate-800 shrink-0">
                {fmtPln(r.podsumowanie.razemNetto ?? 0)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-4 text-center text-[11px] text-emerald-700 bg-emerald-50/40 border border-emerald-200 rounded-xl">
          Brak otwartych WZ oczekujących na fakturę.
        </div>
      )}
    </div>
  );
}
