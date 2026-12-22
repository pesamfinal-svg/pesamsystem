'use client';
import React, { useEffect, useState } from 'react';
import { Building, Check, Crosshair, MapPin, Plus, X } from 'lucide-react';
import type { BoundingBox, ConstructionSite, SiteMatchResult } from '@/lib/fintable/types';

interface SiteMatchBannerProps {
  siteMatch: SiteMatchResult;
  constructionSites: ConstructionSite[];
  onConfirmExistingSite: (siteId: string, addAlias: boolean) => void;
  onCreateSiteFromClue: (siteName: string, aliasText: string) => void;
  onRejectSiteMatch: () => void;
  onHighlightBbox?: (bbox: BoundingBox, label: string) => void;
  onOpenSitesManager?: () => void;
}

export function SiteMatchBanner({
  siteMatch,
  constructionSites,
  onConfirmExistingSite,
  onCreateSiteFromClue,
  onRejectSiteMatch,
  onHighlightBbox,
  onOpenSitesManager,
}: SiteMatchBannerProps) {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(
    siteMatch.matchedSiteId || ''
  );
  const [createMode, setCreateMode] = useState<boolean>(constructionSites.length === 0);
  const [newSiteName, setNewSiteName] = useState<string>(siteMatch.rawText);

  useEffect(() => {
    setSelectedSiteId(siteMatch.matchedSiteId || '');
    setCreateMode(constructionSites.length === 0);
    setNewSiteName(siteMatch.rawText);
  }, [siteMatch.rawText, siteMatch.matchedSiteId, constructionSites]);

  if (siteMatch.status === 'REJECTED') {
    return null;
  }

  const scorePct =
    siteMatch.similarityScore !== undefined
      ? `${Math.round(siteMatch.similarityScore * 100)}%`
      : null;

  if (siteMatch.status === 'AUTO_MATCHED' || siteMatch.status === 'CONFIRMED') {
    const matchedViaLabel =
      siteMatch.matchedVia === 'EXACT_NAME'
        ? 'dokładna nazwa'
        : siteMatch.matchedVia === 'ALIAS'
          ? 'zapisany alias'
          : siteMatch.matchedVia === 'EMBEDDING'
            ? `embedding ${scorePct ?? ''}`
            : 'potwierdzono ręcznie';

    return (
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span className="text-slate-700">Budowa:</span>
          <strong className="text-slate-900">{siteMatch.matchedSiteName}</strong>
          <span className="text-slate-500">
            (z pola <span className="font-medium text-slate-700">{siteMatch.sourceLabel}</span>: „{siteMatch.rawText}” · {matchedViaLabel})
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {siteMatch.bbox && onHighlightBbox && (
            <button
              type="button"
              onClick={() => onHighlightBbox(siteMatch.bbox!, `${siteMatch.sourceLabel}: ${siteMatch.rawText}`)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              <Crosshair className="w-3 h-3" />
              Pokaż na skanie
            </button>
          )}
          {onOpenSitesManager && (
            <button
              type="button"
              onClick={onOpenSitesManager}
              className="px-2 py-1 text-[11px] font-medium text-emerald-800 hover:underline"
            >
              Słownik budów
            </button>
          )}
        </div>
      </div>
    );
  }

  // NEEDS_CONFIRMATION
  const suggestedSite = siteMatch.matchedSiteId
    ? constructionSites.find((s) => s.id === siteMatch.matchedSiteId)
    : undefined;
  const strongCandidates = (siteMatch.candidateSites ?? []).filter((c) => c.score >= 0.55);

  return (
    <div
      role="region"
      aria-label="Potwierdzenie przypisania budowy"
      className="bg-amber-50/80 border border-amber-300 rounded-lg px-3.5 py-2.5 text-xs space-y-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Building className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <div className="text-slate-900 font-semibold">
              {suggestedSite && !createMode ? (
                <>
                  Czy „{siteMatch.rawText}” ({siteMatch.sourceLabel}) oznacza budowę „{suggestedSite.name}”?
                </>
              ) : strongCandidates.length > 1 && !createMode ? (
                <>
                  Skrót „{siteMatch.rawText}” ({siteMatch.sourceLabel}) pasuje do kilku budów — wybierz właściwą:
                </>
              ) : !createMode ? (
                <>
                  Znaleziono „{siteMatch.rawText}” ({siteMatch.sourceLabel}) — brak pewnego dopasowania, wybierz budowę:
                </>
              ) : (
                <>
                  Znaleziono „{siteMatch.rawText}” ({siteMatch.sourceLabel}) — przypisać do budowy?
                </>
              )}
            </div>
            <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
              {scorePct && (
                <span>
                  Podobieństwo <span className="font-mono">gemini-embedding-2</span>: <strong className="font-mono text-slate-800">{scorePct}</strong>
                </span>
              )}
              {siteMatch.aiReason && <span>· {siteMatch.aiReason}</span>}
              <span>· Po potwierdzeniu „{siteMatch.rawText}” zostanie dopisane jako alias, a reguła tego miejsca trafi do wzorca dla <span className="font-mono">flash-lite</span>.</span>
            </div>
            {siteMatch.alternativeLocations && siteMatch.alternativeLocations.length > 1 && onHighlightBbox && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-500">Znalezione miejsca na skanie:</span>
                {siteMatch.alternativeLocations.map((loc, idx) =>
                  loc.bbox ? (
                    <button
                      key={`${loc.sourceLabel}-${idx}`}
                      type="button"
                      onClick={() => onHighlightBbox(loc.bbox!, `${loc.sourceLabel}: ${loc.rawText}`)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-amber-900 bg-white border border-amber-300 rounded hover:bg-amber-100/60"
                    >
                      <Crosshair className="w-3 h-3" />
                      {loc.sourceLabel} („{loc.rawText}”)
                    </button>
                  ) : null
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {siteMatch.bbox && onHighlightBbox && (!siteMatch.alternativeLocations || siteMatch.alternativeLocations.length <= 1) && (
            <button
              type="button"
              onClick={() => onHighlightBbox(siteMatch.bbox!, `${siteMatch.sourceLabel}: ${siteMatch.rawText}`)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              <Crosshair className="w-3 h-3" />
              Wskaż na skanie
            </button>
          )}
        </div>
      </div>

      {!createMode && constructionSites.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <label htmlFor="confirm-site-select" className="text-[11px] font-medium text-slate-700">
            Budowa w systemie:
          </label>
          <select
            id="confirm-site-select"
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
          >
            {!siteMatch.matchedSiteId && (
              <option value="">— wybierz budowę —</option>
            )}
            {constructionSites.map((s) => {
              const candScore = siteMatch.candidateSites?.find((c) => c.siteId === s.id)?.score;
              return (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {candScore !== undefined ? ` (${Math.round(candScore * 100)}%)` : ''}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            disabled={!selectedSiteId}
            onClick={() => onConfirmExistingSite(selectedSiteId, true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Tak, przypisz i dodaj alias „{siteMatch.rawText}”
          </button>

          <button
            type="button"
            onClick={() => setCreateMode(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nowa budowa
          </button>

          <button
            type="button"
            onClick={onRejectSiteMatch}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Nie dotyczy budowy
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <label htmlFor="new-site-name-input" className="text-[11px] font-medium text-slate-700">
            Nazwa nowej budowy:
          </label>
          <input
            id="new-site-name-input"
            type="text"
            value={newSiteName}
            onChange={(e) => setNewSiteName(e.target.value)}
            placeholder="np. Kielce przychodnia"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600 min-w-[200px]"
          />
          <button
            type="button"
            disabled={!newSiteName.trim()}
            onClick={() => onCreateSiteFromClue(newSiteName.trim(), siteMatch.rawText)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Utwórz budowę i zapisz alias „{siteMatch.rawText}”
          </button>
          {constructionSites.length > 0 && (
            <button
              type="button"
              onClick={() => setCreateMode(false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Wybierz istniejącą
            </button>
          )}
          <button
            type="button"
            onClick={onRejectSiteMatch}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <X className="w-3.5 h-3.5" />
            Nie dotyczy budowy
          </button>
        </div>
      )}
    </div>
  );
}
