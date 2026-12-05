'use client';

import React, { useMemo, useState } from 'react';
import { BottomCta } from './WizardShell';
import type { DriverNoteItem, SiteOption } from './types';

interface SitePickerStepProps {
  sites: SiteOption[];
  recentNotes: DriverNoteItem[];
  selectedSiteId: string;
  siteSearch: string;
  onSiteSearchChange: (q: string) => void;
  onSelectSite: (site: SiteOption) => void;
  onNext: () => void;
  accent?: 'emerald' | 'sky' | 'amber';
}

export function SitePickerStep({
  sites,
  recentNotes,
  selectedSiteId,
  siteSearch,
  onSiteSearchChange,
  onSelectSite,
  onNext,
  accent = 'emerald',
}: SitePickerStepProps) {
  const [showAllAZ, setShowAllAZ] = useState(false);

  // Wyznaczamy "Ostatnio używane" na podstawie recentNotes lub pierwszych 4 budów
  const recentSites = useMemo(() => {
    const picked: SiteOption[] = [];
    const seen = new Set<string>();
    for (const note of recentNotes) {
      const hint = note.site_hint?.trim().toLowerCase();
      if (!hint) continue;
      const found = sites.find(
        s => s.name.toLowerCase() === hint || s.name.toLowerCase().includes(hint)
      );
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        picked.push(found);
      }
      if (picked.length >= 6) break;
    }
    if (picked.length < 4) {
      for (const s of sites) {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          picked.push(s);
        }
        if (picked.length >= 4) break;
      }
    }
    return picked;
  }, [sites, recentNotes]);

  const filteredAZ = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    const list = q
      ? sites.filter(
          s =>
            s.name.toLowerCase().includes(q) ||
            (s.location && s.location.toLowerCase().includes(q))
        )
      : sites;
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }, [sites, siteSearch]);

  const isSearching = siteSearch.trim().length > 0;
  const displayList = isSearching || showAllAZ ? filteredAZ : recentSites;

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Na jaką budowę?</h1>
          <p className="text-base text-[#9fb3d1]">Dotknij kafelka lub wyszukaj budowę</p>
        </div>

        <input
          type="text"
          value={siteSearch}
          onChange={e => onSiteSearchChange(e.target.value)}
          placeholder="Szukaj budowy..."
          aria-label="Szukaj budowy"
          className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white placeholder:text-[#9fb3d1]/60"
        />

        {!isSearching && !showAllAZ && (
          <div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Ostatnio używane
          </div>
        )}
        {(isSearching || showAllAZ) && (
          <div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            {isSearching ? `Wyniki (${filteredAZ.length})` : `Wszystkie budowy (A–Z, ${filteredAZ.length})`}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          {displayList.map(s => {
            const active = selectedSiteId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSite(s)}
                className={`min-h-[68px] rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] flex flex-col justify-center ${
                  active
                    ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                    : 'border-[#33415c] bg-[#111b2e] text-slate-100 hover:border-slate-500'
                }`}
              >
                <span className="text-sm font-black leading-snug line-clamp-2">{s.name}</span>
                {s.location && (
                  <span className="text-[11px] font-medium text-[#9fb3d1] mt-0.5 line-clamp-1">
                    {s.location}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {displayList.length === 0 && (
          <p className="text-sm text-[#9fb3d1] text-center py-4">
            Brak pasujących budów w liście / cache offline.
          </p>
        )}

        {!isSearching && sites.length > recentSites.length && (
          <button
            type="button"
            onClick={() => setShowAllAZ(v => !v)}
            className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:bg-slate-800 px-4 py-3 text-sm font-black text-slate-200 active:scale-[0.98] transition"
          >
            {showAllAZ ? 'Pokaż tylko ostatnio używane' : `Wszystkie budowy (A–Z · ${sites.length})`}
          </button>
        )}
      </div>

      <BottomCta
        label="Dalej"
        disabled={!selectedSiteId}
        onClick={onNext}
        variant={accent}
      />
    </main>
  );
}
