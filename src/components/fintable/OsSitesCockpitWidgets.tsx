'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Filter,
  FolderOpen,
  Info,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Settings2,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import { ReportSettlementDeskTab } from './SettlementStapledDesk';
import { DocumentQuickPreviewPane } from './SiteSettlementWorkspace';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ConstructionSite,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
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
        const isSettledWz =
          r.dokument.typ === 'WZ' && r.stanRozliczenia?.status === 'ROZLICZONA';
        if (!isSettledWz) {
          gross += r.podsumowanie.razemBrutto ?? 0;
          net += r.podsumowanie.razemNetto ?? 0;
        }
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
  contextDocuments?: ContextDocumentRecord[];
  selectedSiteId: string | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenSettlementForSite: (siteName: string) => void;
  onAfterRollback?: () => Promise<void> | void;
}

export function SiteSettlementStatusWidget({
  sites,
  records,
  contextDocuments,
  selectedSiteId,
  getAuthToken,
  onOpenSettlementForSite,
  onAfterRollback,
}: SiteSettlementStatusWidgetProps) {
  const [onlyWorkingSites, setOnlyWorkingSites] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [openDocsTab, setOpenDocsTab] = useState<'WZ' | 'FV' | 'OTHER'>('WZ');
  const [siteSettlementReports, setSiteSettlementReports] = useState<SettlementReportRecord[]>([]);
  const [aiReports, setAiReports] = useState<GeneratedExecutiveReport[]>([]);
  const [contextDocs, setContextDocs] = useState<ContextDocumentRecord[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState<{
    reportId: string;
    resetSchemaToo: boolean;
  } | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [reopeningSite, setReopeningSite] = useState(false);
  const [confirmReopenSite, setConfirmReopenSite] = useState(false);
  const [rollbackNotice, setRollbackNotice] = useState<string | null>(null);
  const [viewingAiReport, setViewingAiReport] = useState<GeneratedExecutiveReport | null>(null);
  const [viewingAiSettlementReport, setViewingAiSettlementReport] =
    useState<SettlementReportRecord | null>(null);
  const [reportModalFullscreen, setReportModalFullscreen] = useState(false);
  const [reportModalTab, setReportModalTab] = useState<'report' | 'desk'>('report');
  const [activeInfoPopup, setActiveInfoPopup] = useState<{
    title: string;
    value: string;
    description: string;
    details?: string[];
  } | null>(null);
  const [infoPopupSearch, setInfoPopupSearch] = useState('');

  const loadSiteSettlementHistory = useCallback(async () => {
    if (!getAuthToken) return;
    setLoadingReports(true);
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [srRes, aiRes, ctxRes] = await Promise.all([
        fetch('/api/fintable/os/settlement-reports', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/report-agent', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/context-documents', { headers, cache: 'no-store' }),
      ]);
      if (srRes.ok) {
        const srJson = (await srRes.json()) as {
          success?: boolean;
          reports?: SettlementReportRecord[];
        };
        if (srJson.success) setSiteSettlementReports(srJson.reports ?? []);
      }
      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as {
          success?: boolean;
          reports?: GeneratedExecutiveReport[];
        };
        if (aiJson.success) setAiReports(aiJson.reports ?? []);
      }
      if (ctxRes.ok) {
        const ctxJson = (await ctxRes.json()) as {
          success?: boolean;
          documents?: ContextDocumentRecord[];
        };
        if (ctxJson.success) setContextDocs(ctxJson.documents ?? []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingReports(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadSiteSettlementHistory();
  }, [loadSiteSettlementHistory, records.length, selectedSiteId]);

  const handleReopenSiteDocuments = async () => {
    const targetName = activeSite?.name?.trim();
    if (!targetName || !getAuthToken || reopeningSite) return;
    setReopeningSite(true);
    setRollbackNotice(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'REOPEN_SITE_DOCUMENTS',
          siteName: targetName,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        reopenedCount?: number;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Nie udało się cofnąć rozliczenia dokumentów.');
      }
      setConfirmReopenSite(false);
      setRollbackNotice(
        `✅ Odblokowano ${json.reopenedCount ?? 0} dokumentów budowy „${targetName}” (status: OTWARTA).`
      );
      if (onAfterRollback) await onAfterRollback();
    } catch (err) {
      setRollbackNotice(
        `❌ ${err instanceof Error ? err.message : 'Błąd odblokowywania dokumentów.'}`
      );
    } finally {
      setReopeningSite(false);
    }
  };

  const handleRollback = async (reportId: string, resetSchemaToo: boolean) => {
    if (!getAuthToken) return;
    setRollingBackId(reportId);
    setRollbackNotice(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/sync-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'ROLLBACK_SETTLEMENT',
          reportId,
          resetSchemaToo,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        unlockedDocsCount?: number;
        deletedSchemaId?: string | null;
        error?: string;
      };
      if (res.ok && json.success) {
        setConfirmRollback(null);
        setRollbackNotice(
          resetSchemaToo
            ? `↩️ Cofnięto rozliczenie do stanu 0: odblokowano ${json.unlockedDocsCount ?? 0} dok. (FV/WZ zachowane) i usunięto schemat dostawcy.`
            : `↩️ Cofnięto rozliczenie: odblokowano ${json.unlockedDocsCount ?? 0} dok. (FV/WZ zachowane) i usunięto raport.`
        );
        await loadSiteSettlementHistory();
        await onAfterRollback?.();
      } else {
        setRollbackNotice(json.error || 'Nie udało się cofnąć rozliczenia.');
      }
    } catch {
      setRollbackNotice('Błąd połączenia podczas cofania rozliczenia.');
    } finally {
      setRollingBackId(null);
    }
  };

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

  const siteScopeMonths = useMemo(() => {
    const activeNameLow = activeSite?.name.trim().toLowerCase() ?? '';
    const set = new Set<string>();
    for (const r of records) {
      if (activeNameLow && extractSiteLabel(r).toLowerCase() !== activeNameLow) continue;
      const mk = resolveDocumentMonthKey(r.dokument.dataWystawienia);
      if (mk && /^\d{4}-\d{2}$/.test(mk)) set.add(mk);
    }
    for (const sr of siteSettlementReports) {
      if (activeNameLow && sr.meta?.siteName?.trim().toLowerCase() !== activeNameLow) continue;
      if (sr.meta?.monthKey && /^\d{4}-\d{2}$/.test(sr.meta.monthKey)) set.add(sr.meta.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSite, records, siteSettlementReports]);

  const stats = useMemo(() => {
    const siteDocs = activeSite
      ? records.filter((r) => extractSiteLabel(r).toLowerCase() === activeSite.name.toLowerCase())
      : records;
    const scopeDocs =
      selectedMonth === 'ALL'
        ? siteDocs
        : siteDocs.filter((r) => resolveDocumentMonthKey(r.dokument.dataWystawienia) === selectedMonth);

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
    const openFvDocs = fvDocs.filter((r) => r.stanRozliczenia?.status !== 'ROZLICZONA');
    const openOtherDocs = otherDocs.filter((r) => r.stanRozliczenia?.status !== 'ROZLICZONA');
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
      scopeDocs,
      openWzDocs,
      openFvDocs,
      openOtherDocs,
      unsignedDocs,
      settledDocs,
      openWzCount: openWzDocs.length,
      openFvCount: openFvDocs.length,
      settledCount: settledDocs.length,
      unsignedCount: unsignedDocs.length,
      biuroReviewCount: biuroReviewDocs.length,
      openNet,
      openGross,
      discountSaved,
    };
  }, [activeSite, records, selectedMonth]);

  const summarizeBySupplier = (docs: IncomingDocumentRecord[]) => {
    const map = new Map<string, { name: string; wz: number; fv: number; net: number }>();
    for (const d of docs) {
      const name = d.dostawca.nazwa || 'Nieznany dostawca';
      const key = name.trim().toLowerCase();
      const cur = map.get(key) ?? { name, wz: 0, fv: 0, net: 0 };
      if (d.dokument.typ === 'WZ') cur.wz += 1;
      else cur.fv += 1;
      cur.net += d.podsumowanie.razemNetto ?? 0;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.net - a.net)
      .slice(0, 4)
      .map(
        (s) =>
          `${s.name}: ${s.wz > 0 ? `${s.wz} WZ` : ''}${s.wz > 0 && s.fv > 0 ? ', ' : ''}${
            s.fv > 0 ? `${s.fv} FV` : ''
          } — ${fmtPln(s.net)} netto`
      );
  };

  const metricCards = [
    {
      label: 'Dokumenty razem',
      value: String(stats.totalCount),
      sub: `WZ: ${stats.wzCount} · FV: ${stats.fvCount}${stats.otherCount > 0 ? ` · Inne: ${stats.otherCount}` : ''}`,
      tooltip:
        'Łączna liczba wszystkich dokumentów (WZ, Faktury VAT, paragony i korekty) przypisanych do tej budowy w wybranym okresie.',
      details: summarizeBySupplier(stats.scopeDocs),
      cls: 'border-slate-200 bg-white hover:border-slate-400',
      titleCls: 'text-slate-500',
      valCls: 'text-slate-900',
    },
    {
      label: 'Otwarte WZ (bez FV)',
      value: String(stats.openWzCount),
      sub: `Netto: ${fmtPln(stats.openNet)}`,
      tooltip:
        'Dokumenty wydania WZ, które nie zostały jeszcze sparowane i rozliczone z fakturą VAT od dostawcy.',
      details:
        stats.openWzDocs.length > 0
          ? summarizeBySupplier(stats.openWzDocs)
          : ['Brak otwartych WZ — wszystkie dostawy z tego okresu są rozliczone.'],
      cls: 'border-indigo-200 bg-indigo-50/50 hover:border-indigo-400',
      titleCls: 'text-indigo-700',
      valCls: 'text-indigo-950',
    },
    {
      label: 'Do podpisu / Biura',
      value: String(stats.unsignedCount),
      sub: `Do księgowej: ${stats.biuroReviewCount}`,
      tooltip:
        'Dokumenty oczekujące na podpis odbioru przez kierownika lub przekazane do weryfikacji w biurze / księgowości.',
      details: [
        `Oczekujące na podpis odbioru: ${stats.unsignedCount} dok.`,
        `Przekazane do księgowej / Biura: ${stats.biuroReviewCount} dok.`,
        ...summarizeBySupplier(stats.unsignedDocs),
      ],
      cls: 'border-amber-200 bg-amber-50/50 hover:border-amber-400',
      titleCls: 'text-amber-800',
      valCls: 'text-amber-950',
    },
    {
      label: 'Rozliczone / Rabaty',
      value: String(stats.settledCount),
      sub: `Rabat: ${fmtPln(stats.discountSaved)}`,
      tooltip:
        'Liczba dokumentów w pełni rozliczonych oraz łączna kwota rabatów wypracowanych i zweryfikowanych na fakturach.',
      details: [
        `Łącznie rozliczonych dokumentów: ${stats.settledCount} (${fmtPln(stats.discountSaved)} rabatu)`,
        ...summarizeBySupplier(stats.settledDocs),
      ],
      cls: 'border-emerald-200 bg-emerald-50/50 hover:border-emerald-400',
      titleCls: 'text-emerald-700',
      valCls: 'text-emerald-950',
    },
  ];

  return (
    <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-xs">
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
              {siteScopeMonths.length > 0 && (
                <select
                  aria-label="Wybierz miesiąc rozliczeń"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2 py-0.5 rounded-full border border-indigo-200 bg-indigo-50/70 text-[10px] font-bold text-indigo-900 cursor-pointer"
                >
                  <option value="ALL">Wszystkie miesiące</option>
                  {siteScopeMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      Miesiąc: {mk}
                    </option>
                  ))}
                </select>
              )}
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

        {/* Kafelki informacyjne — klikalne ze wskaźnikiem (i), dymek zawsze na środku ekranu */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {metricCards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() =>
                setActiveInfoPopup({
                  title: card.label,
                  value: `${card.value} (${card.sub})`,
                  description: card.tooltip,
                  details: card.details,
                })
              }
              className={`text-left relative rounded-xl border p-3 transition hover:shadow-sm cursor-pointer ${card.cls}`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className={`text-[10px] font-bold uppercase tracking-wider ${card.titleCls}`}>
                  {card.label}
                </div>
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-blue-600 text-white font-serif font-black text-[11px] leading-none shadow-2xs shrink-0"
                >
                  i
                </span>
              </div>
              <div className={`text-xl font-extrabold font-mono mt-1 ${card.valCls}`}>
                {card.value}
              </div>
              <div className={`text-[11px] mt-0.5 ${card.titleCls}`}>{card.sub}</div>
            </button>
          ))}
        </div>

        {/* Pasek podsumowania dla wybranej budowy i miesiąca: Rozliczenia w okresie + Pozostało do rozliczenia */}
        {(() => {
          const activeNameLow = activeSite?.name.trim().toLowerCase() ?? '';
          const scopedReports = siteSettlementReports.filter((sr) => {
            if (activeNameLow && sr.meta?.siteName?.trim().toLowerCase() !== activeNameLow) {
              return false;
            }
            if (selectedMonth !== 'ALL' && sr.meta?.monthKey !== selectedMonth) {
              return false;
            }
            return true;
          });
          const latestReport = scopedReports[0] ?? null;
          const totalSettledNet = scopedReports.reduce(
            (s, sr) => s + (sr.bilans?.sumaFakturNetto ?? 0),
            0
          );
          const totalSettledWz = scopedReports.reduce(
            (s, sr) => s + (sr.meta.wzIdsMatched?.length ?? 0),
            0
          );
          const totalSettledFv = scopedReports.reduce(
            (s, sr) => s + (sr.meta.invoiceIds?.length ?? 0),
            0
          );
          const biuroActor =
            latestReport?.obiegAkceptacji?.pieczatki?.find((p) => p.rola === 'BIURO')?.osoba ||
            latestReport?.obiegAkceptacji?.routing?.routedByName ||
            'Biuro';
          const periodLabel = selectedMonth === 'ALL' ? 'wszystkie miesiące' : selectedMonth;
          const hasOpen = stats.openWzCount > 0 || stats.openFvCount > 0;

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  setActiveInfoPopup({
                    title: `Rozliczenia (${periodLabel})`,
                    value: `${scopedReports.length} rozliczeń · ${totalSettledWz} WZ ↔ ${totalSettledFv} FV (${fmtPln(totalSettledNet)})`,
                    description:
                      'Wszystkie zatwierdzone paczki rozliczeniowe (FV ↔ WZ) wykonane dla tej budowy w wybranym okresie. W jednym miesiącu może być ich wiele (np. z 15. i 30. dnia).',
                    details: scopedReports.map((sr) => {
                      const biuroStamp = sr.obiegAkceptacji?.pieczatki?.find((p) => p.rola === 'BIURO');
                      const dirStamp = sr.obiegAkceptacji?.pieczatki?.find((p) => p.rola === 'DYREKTOR');
                      const bossStamp = sr.obiegAkceptacji?.pieczatki?.find((p) => p.rola === 'PREZES');
                      const routedTo = sr.obiegAkceptacji?.routing?.assignedToName;
                      const hasAi = aiReports.some((ar) => ar.reportIds?.includes(sr.id));
                      const invText = sr.meta.invoiceNumbers.join(', ') || sr.id;
                      const biuroLine = biuroStamp
                        ? `Zatwierdzone przez księgowość (${biuroStamp.osoba}, ${biuroStamp.czasIso.slice(0, 16).replace('T', ' ')})`
                        : 'Oczekuje na zatwierdzenie księgowości';
                      const dirLine = dirStamp
                        ? dirStamp.decyzja === 'UWAGI'
                          ? `Dyrektor zgłosił uwagi (${dirStamp.osoba})`
                          : `Podpisane przez Dyrektora (${dirStamp.osoba}, ${dirStamp.czasIso.slice(0, 16).replace('T', ' ')})`
                        : routedTo
                          ? `Dyrektor: oczekuje na podpis (wysłano do: ${routedTo})`
                          : 'Dyrektor: oczekuje na podpis';
                      const bossLine = bossStamp
                        ? `Prezes: zatwierdzone (${bossStamp.osoba})`
                        : dirStamp && dirStamp.decyzja === 'ZAAKCEPTOWANO'
                          ? 'Prezes: oczekuje na akceptację'
                          : 'Prezes: czeka na podpis Dyrektora';
                      return `${invText} — sparowana z ${sr.meta.wzIdsMatched.length} WZ (${fmtPln(sr.bilans?.sumaFakturNetto ?? 0)} netto)\n• ${biuroLine}\n• ${dirLine}\n• ${bossLine}\n• Raport AI: ${hasAi ? 'wygenerowany' : 'brak'}`;
                    }),
                  })
                }
                className="text-left rounded-xl border border-slate-200 hover:border-slate-400 bg-white px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition"
              >
                {scopedReports.length > 0 && latestReport ? (
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Rozliczenia ({periodLabel}): {scopedReports.length}
                    </div>
                    <div className="font-semibold text-slate-900 truncate">
                      Ostatnie: {latestReport.createdAtIso?.slice(0, 10)} · {biuroActor} ·{' '}
                      <span className="font-mono">
                        {totalSettledWz} WZ ↔ {totalSettledFv} FV ({fmtPln(totalSettledNet)})
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500 flex-1">
                    Brak rozliczeń w okresie ({periodLabel}).
                  </div>
                )}
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-blue-600 text-white font-serif font-black text-[11px] leading-none shadow-2xs shrink-0"
                >
                  i
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInfoPopupSearch('');
                  setActiveInfoPopup({
                    title: `Pozostało do rozliczenia (${periodLabel})`,
                    value: hasOpen
                      ? `${stats.openWzCount} WZ (${fmtPln(stats.openNet)}) · ${stats.openFvCount} FV`
                      : '0 otwartych WZ / 0 FV',
                    description:
                      'Podsumowanie otwartych dokumentów WZ i Faktur VAT z wybranego okresu wg dostawców (bez czekania na spięcie).',
                    details: hasOpen
                      ? summarizeBySupplier([...stats.openFvDocs, ...stats.openWzDocs])
                      : ['Wszystkie dokumenty z tego okresu są już rozliczone.'],
                  });
                }}
                className={`text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                  hasOpen
                    ? 'border-amber-300 hover:border-amber-500 bg-amber-50/70 text-amber-950'
                    : 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/50 text-emerald-900'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                    Pozostało do rozliczenia ({periodLabel})
                  </div>
                  <div className="font-bold truncate">
                    {hasOpen
                      ? `${stats.openWzCount} WZ (${fmtPln(stats.openNet)}) · ${stats.openFvCount} FV czeka na spięcie`
                      : 'Wszystkie dokumenty z tego okresu rozliczone (0 WZ / 0 FV)'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hasOpen && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white font-mono text-[10px] font-extrabold">
                      {stats.openWzCount + stats.openFvCount}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-blue-600 text-white font-serif font-black text-[11px] leading-none shadow-2xs shrink-0"
                  >
                    i
                  </span>
                </div>
              </button>
            </div>
          );
        })()}

        {/* Lista otwartych dokumentów (przełącznik: WZ | FV | Inne/Umowy + sumy netto/brutto) */}
        {(() => {
          const normKey = (s: string) =>
            String(s || '')
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/ł/g, 'l')
              .replace(/[^a-z0-9]+/g, ' ')
              .trim();
          const activeNorm = normKey(activeSite?.name || '');
          const activeAliasesNorm = new Set<string>(
            [activeSite?.name || '', ...(activeSite?.aliases ?? [])]
              .map(normKey)
              .filter(Boolean)
          );
          const effectiveContextDocs =
            contextDocuments && contextDocuments.length > 0 ? contextDocuments : contextDocs;
          const siteContextDocs = effectiveContextDocs.filter((cd) => {
            if (!activeSite) return true;
            if (cd.budowa?.budowaId && activeSite.id && cd.budowa.budowaId === activeSite.id) {
              return true;
            }
            const cdSite = normKey(cd.budowa?.przypisanaBudowa || '');
            const cdRaw = normKey(cd.budowa?.surowyTekstZBudowy || '');
            if (cdSite && (cdSite === activeNorm || activeAliasesNorm.has(cdSite))) return true;
            if (cdRaw && (cdRaw === activeNorm || activeAliasesNorm.has(cdRaw))) return true;
            return false;
          });
          const activeList =
            openDocsTab === 'FV'
              ? stats.openFvDocs
              : openDocsTab === 'OTHER'
                ? stats.openOtherDocs
                : stats.openWzDocs;
          const otherTotalCount = stats.openOtherDocs.length + siteContextDocs.length;
          const tabNet = activeList.reduce((s, r) => s + (r.podsumowanie.razemNetto ?? 0), 0);
          const tabGross = activeList.reduce((s, r) => s + (r.podsumowanie.razemBrutto ?? 0), 0);
          const anyOpenAtAll =
            stats.openWzDocs.length + stats.openFvDocs.length + otherTotalCount > 0;

          if (!anyOpenAtAll) {
            return (
              <div className="py-3 text-center text-[11px] text-emerald-700 bg-emerald-50/40 border border-emerald-200 rounded-xl flex items-center justify-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {activeSite
                    ? `Brak otwartych dokumentów oczekujących na rozliczenie dla budowy ${activeSite.name}.`
                    : 'Brak otwartych dokumentów oczekujących na rozliczenie.'}
                </span>
              </div>
            );
          }

          return (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70">
                  {(
                    [
                      { id: 'WZ', label: `WZ (${stats.openWzDocs.length})` },
                      { id: 'FV', label: `FV (${stats.openFvDocs.length})` },
                      { id: 'OTHER', label: `Inne / Umowy (${otherTotalCount})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOpenDocsTab(t.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                        openDocsTab === t.id
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-slate-900">
                  Netto: {fmtPln(tabNet)} · Brutto: {fmtPln(tabGross)}
                </span>
              </div>

              {activeList.length === 0 && !(openDocsTab === 'OTHER' && siteContextDocs.length > 0) ? (
                <div className="px-3 py-4 text-center text-[11px] text-slate-500">
                  Brak otwartych dokumentów w tej zakładce.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                  {openDocsTab === 'OTHER' &&
                    siteContextDocs.map((cd) => (
                      <div key={cd.meta.documentId} className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50/40">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-950 font-mono text-[9px] font-bold">
                              {cd.dokument.typ}
                            </span>
                            <span className="font-mono font-semibold text-slate-900 truncate">
                              {cd.dokument.numer}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {cd.dokument.dataWystawienia || '—'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {cd.dostawca.nazwa} · {cd.tabelaPozycjiUmownych?.length ?? 0} etapów/poz. · dokument kontekstowy (niekosztowy)
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-amber-900 shrink-0">
                          {cd.warunkiFinansowe?.limitKwotyNetto != null
                            ? fmtPln(cd.warunkiFinansowe.limitKwotyNetto)
                            : 'Wzór'}
                        </span>
                      </div>
                    ))}
                  {activeList.map((r) => (
                    <div key={r.meta.documentId} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-mono text-[9px] font-bold">
                            {r.dokument.typ === 'FAKTURA_VAT' || r.dokument.typ === 'FAKTURA_ZALICZKOWA'
                              ? 'FV'
                              : r.dokument.typ}
                          </span>
                          <span className="font-mono font-semibold text-slate-900 truncate">
                            {r.dokument.numer}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {r.dokument.dataWystawienia}
                          </span>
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
              )}
            </div>
          );
        })()}

        {/* Historia rozliczeń tej budowy (wiele rozliczeń w miesiącu + cofanie przed raportem / do stanu 0) */}
        {(() => {
          const activeNameLow = activeSite?.name.trim().toLowerCase() ?? '';
          const activeSiteReports = siteSettlementReports.filter((sr) => {
            if (activeNameLow && sr.meta?.siteName?.trim().toLowerCase() !== activeNameLow) {
              return false;
            }
            if (selectedMonth !== 'ALL' && sr.meta?.monthKey !== selectedMonth) {
              return false;
            }
            return true;
          });
          return (
            <div id="site-settlement-history" className="border border-slate-200 rounded-xl overflow-hidden bg-white scroll-mt-4">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  Historia rozliczeń tej budowy ({activeSiteReports.length})
                </span>
                {loadingReports && (
                  <span className="text-[10px] text-slate-400">Odświeżam…</span>
                )}
              </div>

              {rollbackNotice && (
                <div className="px-3 py-2 bg-indigo-50 border-b border-indigo-200 text-[11px] font-semibold text-indigo-950">
                  {rollbackNotice}
                </div>
              )}

              {activeSiteReports.length === 0 ? (
                <div className="px-3 py-3 text-[11px] text-slate-500 text-center">
                  Brak zapisanych rozliczeń dla tej budowy.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {activeSiteReports.map((sr) => {
                    const matchedAiReport = aiReports.find((ar) => ar.reportIds?.includes(sr.id)) ?? null;
                    const stage = sr.obiegAkceptacji?.etap;
                    const stageLabel =
                      stage === 'ROBOCZE'
                        ? 'Robocze (bez raportu)'
                        : stage === 'ZATWIERDZONE_PREZES'
                          ? 'Zatwierdzone (Prezes)'
                          : stage === 'PODPISANE_DYREKTOR_DO_PREZESA'
                            ? 'Podpisane przez Dyrektora'
                            : stage === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA'
                              ? 'Wysłano do Dyrektora'
                              : 'Do akceptacji Biura';
                    const stageBadgeCls =
                      stage === 'ROBOCZE'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : stage === 'ZATWIERDZONE_PREZES'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-900';
                    const routedTo = sr.obiegAkceptacji?.routing?.assignedToName;
                    const isConfirming = confirmRollback?.reportId === sr.id;
                    const isBusy = rollingBackId === sr.id;

                    return (
                      <div key={sr.id} className="px-3 py-2.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-extrabold text-slate-900">
                                {sr.meta.invoiceNumbers.join(', ') || sr.id}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                · {sr.meta.wzIdsMatched.length} WZ · {sr.meta.supplierName}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>
                                Rozliczono: {sr.createdAtIso?.slice(0, 16).replace('T', ' ')}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded-full border font-semibold ${stageBadgeCls}`}>
                                {stageLabel}
                                {routedTo ? ` (${routedTo})` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingAiReport(matchedAiReport);
                                  setViewingAiSettlementReport(sr);
                                  setReportModalTab('desk');
                                }}
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-bold cursor-pointer transition"
                                title="Otwórz stół faktur i spięcie WZ ↔ FV dla tego rozliczenia"
                              >
                                <Eye className="w-2.5 h-2.5" />
                                Podgląd FV↔WZ
                              </button>
                              {matchedAiReport && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingAiReport(matchedAiReport);
                                    setViewingAiSettlementReport(sr);
                                    setReportModalTab('report');
                                  }}
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-purple-100 hover:bg-purple-200 border border-purple-300 text-purple-900 font-bold cursor-pointer transition"
                                  title="Kliknij, aby wyświetlić wygenerowany Raport AI"
                                >
                                  <Bot className="w-2.5 h-2.5" />
                                  Raport AI (otwórz)
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="text-right font-mono shrink-0">
                            <div className="font-bold text-slate-900">
                              {fmtPln(sr.bilans?.sumaFakturNetto ?? 0)}{' '}
                              <span className="text-[10px] font-normal text-slate-500">netto</span>
                            </div>
                            {(sr.bilans?.zaoszczedzonyRabatNetto ?? 0) > 0 && (
                              <div className="text-[10px] text-emerald-700 font-semibold">
                                Rabat: {fmtPln(sr.bilans.zaoszczedzonyRabatNetto)}
                              </div>
                            )}
                          </div>
                        </div>

                        {getAuthToken && (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {isConfirming ? (
                              <div className="flex flex-wrap items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 text-[10px]">
                                <span className="font-bold text-rose-900">
                                  {confirmRollback.resetSchemaToo
                                    ? 'Odblokować FV/WZ i usunąć schemat dostawcy (stan 0)?'
                                    : 'Cofnąć rozliczenie i odblokować FV/WZ (skany zostają)?'}
                                </span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleRollback(sr.id, confirmRollback.resetSchemaToo)
                                  }
                                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? 'Cofam…' : 'Potwierdź'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmRollback(null)}
                                  className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                                >
                                  Anuluj
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmRollback({ reportId: sr.id, resetSchemaToo: false })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-semibold cursor-pointer"
                                  title="Odblokuje FV i WZ (bez usuwania skanów) oraz usunie ten raport"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  Cofnij rozliczenie
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmRollback({ reportId: sr.id, resetSchemaToo: true })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 text-[10px] font-semibold cursor-pointer"
                                  title="Odblokuje FV/WZ i usunie schemat dostawcy — po wejściu w Rozlicz budowę uruchomi się Kreator od zera"
                                >
                                  Reset do stanu 0
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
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
          {(() => {
            const hasOpenDocsToSettle = stats.openWzCount > 0 || stats.openFvCount > 0;
            return (
              <button
                type="button"
                disabled={!hasOpenDocsToSettle}
                onClick={() => hasOpenDocsToSettle && onOpenSettlementForSite(activeSite?.name ?? '')}
                title={
                  hasOpenDocsToSettle
                    ? 'Przejdź do silnika parowania WZ z fakturami VAT'
                    : 'Brak otwartych dokumentów do rozliczenia dla tej budowy'
                }
                className={`w-full py-3.5 px-4 rounded-xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition ${
                  hasOpenDocsToSettle
                    ? 'bg-blue-700 hover:bg-blue-800 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                }`}
              >
                <Scale className="w-4 h-4" />
                <span>{hasOpenDocsToSettle ? 'Rozlicz budowę' : 'Wszystko rozliczone'}</span>
                {hasOpenDocsToSettle && <ChevronRight className="w-4 h-4" />}
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('site-settlement-history');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-indigo-600" />
            <span>Historia rozliczeń</span>
          </button>

          {activeSite?.name && stats.settledCount > 0 && (
            confirmReopenSite ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 space-y-2 text-[11px] text-amber-950">
                <div className="font-bold leading-snug">
                  Odblokować {stats.settledCount} rozliczonych dokumentów budowy „{activeSite.name}” do stanu OTWARTA? (Skany i podpisy zostaną zachowane.)
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={reopeningSite}
                    onClick={() => void handleReopenSiteDocuments()}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {reopeningSite ? 'Odblokowuję…' : 'Tak, cofnij'}
                  </button>
                  <button
                    type="button"
                    disabled={reopeningSite}
                    onClick={() => setConfirmReopenSite(false)}
                    className="py-1.5 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                  >
                    Anuluj
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReopenSite(true)}
                className="w-full py-2 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Cofnij rozliczenie ({stats.settledCount})</span>
              </button>
            )
          )}

          <div className="text-[11px] text-center text-slate-500">
            Kierownik: {activeSite?.managerName || 'Brak przypisanego'}
          </div>
        </div>
      </div>

      {/* Modal: Podgląd wygenerowanego Raportu AI + osadzony Stół faktur */}
      {(viewingAiReport || viewingAiSettlementReport) && (
        <div
          className={`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center ${
            reportModalFullscreen ? 'p-0' : 'p-4'
          }`}
          onClick={() => {
            setViewingAiReport(null);
            setViewingAiSettlementReport(null);
            setReportModalFullscreen(false);
          }}
        >
          <div
            className={`bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${
              reportModalFullscreen
                ? 'w-screen h-screen rounded-none'
                : 'w-full max-w-5xl max-h-[90vh] rounded-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Bot className="w-4 h-4 text-purple-700 shrink-0" />
                <span>
                  {viewingAiReport
                    ? viewingAiReport.title
                    : `Stół rozliczenia: ${viewingAiSettlementReport?.meta.invoiceNumbers.join(', ') || viewingAiSettlementReport?.id}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {viewingAiSettlementReport && viewingAiReport && (
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setReportModalTab('report')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${
                        reportModalTab === 'report'
                          ? 'bg-purple-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Raport Zarządczy
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportModalTab('desk')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${
                        reportModalTab === 'desk'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Stół faktur ({viewingAiSettlementReport.meta.invoiceIds.length})
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setReportModalFullscreen((f) => !f)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                  title={reportModalFullscreen ? 'Zmniejsz okno' : 'Pełny ekran'}
                >
                  {reportModalFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      Okno
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      Pełny ekran
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingAiReport(null);
                    setViewingAiSettlementReport(null);
                    setReportModalFullscreen(false);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  title="Zamknij"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>
            <div className="p-4 overflow-y-auto flex-1">
              {reportModalTab === 'desk' && viewingAiSettlementReport ? (
                <ReportSettlementDeskTab
                  reportRecord={viewingAiSettlementReport}
                  records={records}
                  renderDualScanPane={({
                    leftDoc,
                    rightDoc,
                    highlightInvLp,
                    highlightWzLp,
                    highlightInvLps,
                    highlightWzLps,
                    onSelectInvLp,
                    onSelectWzLp,
                  }) => (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <DocumentQuickPreviewPane
                        doc={leftDoc}
                        roleLabel="FAKTURA"
                        highlightLp={highlightInvLp}
                        highlightLps={highlightInvLps}
                        onSelectLine={onSelectInvLp}
                        getAuthToken={getAuthToken ?? (async () => null)}
                        onOpenFullModal={() => {}}
                        tall
                      />
                      <DocumentQuickPreviewPane
                        doc={rightDoc}
                        roleLabel="DOKUMENT WZ"
                        highlightLp={highlightWzLp}
                        highlightLps={highlightWzLps}
                        onSelectLine={onSelectWzLp}
                        getAuthToken={getAuthToken ?? (async () => null)}
                        onOpenFullModal={() => {}}
                        tall
                      />
                    </div>
                  )}
                />
              ) : viewingAiReport ? (
                <ExecutiveReportRenderer report={viewingAiReport} getAuthToken={getAuthToken} />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Wyśrodkowany dymek/modal z informacją po kliknięciu w dowolny kafelek */}
      {activeInfoPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setActiveInfoPopup(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div className="font-extrabold text-xs text-slate-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>{activeInfoPopup.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveInfoPopup(null)}
                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="Zamknij"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </header>
            <div className="p-4 space-y-2.5 text-xs">
              <div className="font-mono font-extrabold text-sm text-slate-900">
                {activeInfoPopup.value}
              </div>
              <p className="text-slate-600 leading-relaxed">{activeInfoPopup.description}</p>
              {activeInfoPopup.details && activeInfoPopup.details.length > 0 && (() => {
                const q = infoPopupSearch.trim().toLowerCase();
                const visibleDetails = q
                  ? activeInfoPopup.details.filter((line) => line.toLowerCase().includes(q))
                  : activeInfoPopup.details;
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2 max-h-60 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Podsumowanie ({visibleDetails.length})
                      </span>
                      {activeInfoPopup.details.length > 4 && (
                        <input
                          type="text"
                          value={infoPopupSearch}
                          onChange={(e) => setInfoPopupSearch(e.target.value)}
                          placeholder="Filtruj…"
                          className="w-36 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] focus:outline-none"
                        />
                      )}
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-sans text-slate-800 list-disc list-inside">
                      {visibleDetails.map((line, i) => (
                        <li key={i} className="whitespace-pre-line leading-relaxed">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
