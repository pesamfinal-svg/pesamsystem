'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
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
  onSelectSite: (siteId: string) => void;
  onOpenSiteCreator?: (siteId: string, tab?: 'rules' | 'manager' | 'aliases') => void;
  onOpenSettlementForSite?: (siteName: string) => void;
}

export function SitesOverviewGridWidget({
  sites,
  records,
  auditSkillsBySiteId = {},
  selectedSiteId,
  onSelectSite,
  onOpenSiteCreator,
  onOpenSettlementForSite,
}: SitesOverviewGridWidgetProps) {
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
      };
    });
  }, [sites, records, auditSkillsBySiteId]);

  if (sites.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-500">
        Brak dodanych budów. Dodaj pierwszą inwestycję poniżej w ustawieniach.
      </div>
    );
  }

  return (
    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {enrichedSites.map(({ site, docCount, gross, net, openWz, alerts, activeRules, savedSkillsCount, totalRulesCount, skillViolations }) => {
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
            className={`rounded-2xl border p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
              isSelected
                ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/15 shadow-sm'
                : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      {site.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate inline-flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      {site.managerName || 'Brak kierownika'}
                    </div>
                  </div>
                </div>
                {alerts > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold shrink-0">
                    <AlertTriangle className="w-3 h-3" />
                    {alerts}
                  </span>
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                <div className="rounded-lg bg-slate-50 border border-slate-100 py-1 px-1.5">
                  <div className="text-[10px] text-slate-500">Dokumenty</div>
                  <div className="text-xs font-mono font-bold text-slate-900">{docCount}</div>
                </div>
                <div className="rounded-lg bg-indigo-50/70 border border-indigo-100 py-1 px-1.5">
                  <div className="text-[10px] text-indigo-700">Otwarte WZ</div>
                  <div className="text-xs font-mono font-bold text-indigo-900">{openWz}</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSite(site.id);
                    onOpenSiteCreator?.(site.id, 'rules');
                  }}
                  title={`Stałe reguły 0 zł: ${activeRules} · Skille Pobieracza: ${savedSkillsCount}${skillViolations > 0 ? ` · Ostatnie naruszenia: ${skillViolations}` : ''}`}
                  className={`rounded-lg border py-1 px-1.5 transition cursor-pointer relative ${
                    skillViolations > 0
                      ? 'bg-rose-50 border-rose-200 hover:border-rose-400'
                      : 'bg-emerald-50/70 border-emerald-100 hover:border-emerald-400'
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold ${
                      skillViolations > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    Zasady
                  </div>
                  <div
                    className={`text-xs font-mono font-bold inline-flex items-center gap-0.5 justify-center ${
                      skillViolations > 0 ? 'text-rose-900' : 'text-emerald-900'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {totalRulesCount}
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="font-mono">
                <div className="text-xs font-extrabold text-slate-900">{fmtPln(gross)}</div>
                <div className="text-[10px] text-slate-500">Netto {fmtPln(net)}</div>
              </div>
              <div className="flex items-center gap-1.5">
                {onOpenSiteCreator && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSite(site.id);
                      onOpenSiteCreator(site.id);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold transition cursor-pointer"
                  >
                    <Settings2 className="w-3 h-3" />
                    Zasady i ustawienia
                  </button>
                )}
                {onOpenSettlementForSite && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSettlementForSite(site.name);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white text-[10px] font-bold transition cursor-pointer"
                  >
                    <Scale className="w-3 h-3" />
                    Rozlicz
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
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
