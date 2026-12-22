'use client';
import React, { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  ExternalLink,
  Globe,
  Loader2,
  Maximize2,
  Plus,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  BoundingBox,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentClassificationProfile,
  ExtractedFinancialDocument,
  MagnifierResult,
  VisualCommandBookmark,
} from '@/lib/fintable/types';
import { getApplicableBookmarks } from '@/lib/fintable/visualBookmarks';

interface AiMagnifierPanelProps {
  filePayload: { base64: string; mimeType: string } | null;
  document: ExtractedFinancialDocument;
  template: ContractorTemplate;
  bookmarks?: VisualCommandBookmark[];
  onHighlightRegion: (highlight: { bbox: BoundingBox; label: string; found: boolean } | null) => void;
  onAddCustomRuleToTemplate: (rule: CustomMetadataRule) => void;
  onRemoveCustomRuleFromTemplate: (fieldKey: string) => void;
  onApplyClassification: (profile: DocumentClassificationProfile) => void;
  onOpenMetadataTab?: () => void;
  onOpenFullLoupeModal?: () => void;
  embedded?: boolean;
}

export function AiMagnifierPanel({
  filePayload,
  document: doc,
  template,
  bookmarks = [],
  onHighlightRegion,
  onAddCustomRuleToTemplate,
  onApplyClassification,
  onOpenMetadataTab,
  onOpenFullLoupeModal,
  embedded = false,
}: AiMagnifierPanelProps) {
  const [query, setQuery] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MagnifierResult | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [addedFieldKey, setAddedFieldKey] = useState<string | null>(null);

  const activeRules = template.extractionRules.customMetadataRules ?? [];
  const applicableBookmarks = getApplicableBookmarks(
    bookmarks,
    doc.seller.nip || template.contractorNip,
    template.id
  );

  const runMagnifier = async (overrideQuery?: string, overrideWebSearch?: boolean) => {
    const q = (overrideQuery ?? query).trim();
    const searchFlag = overrideWebSearch ?? useWebSearch;
    if (!q || !filePayload) return;

    setQuery(q);
    setUseWebSearch(searchFlag);
    setIsLoading(true);
    setError(null);
    setShowDetails(false);
    setAddedFieldKey(null);

    try {
      const res = await fetch('/api/fintable/agent/magnifier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: filePayload.base64,
          mimeType: filePayload.mimeType,
          query: q,
          useWebSearch: searchFlag,
          documentContext: {
            documentNumber: doc.documentNumber,
            documentType: doc.documentType,
            sellerName: doc.seller.name,
            sellerNip: doc.seller.nip,
            existingFieldKeys: activeRules.map((r) => r.fieldKey),
          },
        }),
      });
      const data = (await res.json()) as MagnifierResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Błąd podczas pracy Lupy AI.');
      }
      setResult(data);
      if (data.bbox) {
        const shortLabel =
          data.suggestedJsonRule?.label ||
          (data.query.length > 26 ? `${data.query.slice(0, 26)}…` : data.query);
        onHighlightRegion({
          bbox: data.bbox,
          label: shortLabel,
          found: data.found,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się uruchomić Lupy AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddRule = (rule: CustomMetadataRule) => {
    onAddCustomRuleToTemplate(rule);
    setAddedFieldKey(rule.fieldKey);
  };

  const formatMetaValue = (val: string | number | boolean | null | undefined) => {
    if (val === true) return 'TAK';
    if (val === false) return 'NIE';
    if (val === null || val === undefined || val === '') return 'brak';
    return String(val);
  };

  const shortVerdict = result
    ? result.extractedValue !== null &&
      result.extractedValue !== undefined &&
      String(result.extractedValue).trim() !== ''
      ? formatMetaValue(result.extractedValue)
      : result.answer.split(/(?<=[.!?])\s+/)[0] || result.answer
    : '';

  const effectiveSuggestedRule: CustomMetadataRule | null = (() => {
    if (!result || !result.found) return null;
    if (result.suggestedJsonRule) return result.suggestedJsonRule;
    const rawLabel = (query.trim() || shortVerdict || 'Wskazane pole').slice(0, 120);
    const isSite = /budow|komentarz|uwag|dostaw|przeznacz|projekt|obiekt|lokalizacj|miejsce/i.test(
      `${rawLabel} ${shortVerdict}`
    );
    const slug = rawLabel
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/Ł/g, 'L')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 4)
      .map((w, idx) => (idx === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
      .join('');
    return {
      fieldKey: isSite ? 'constructionSiteLocation' : slug || 'customField',
      label: rawLabel,
      dataType: 'string',
      verbalInstruction: `Odczytaj wartość odpowiadającą na pytanie „${rawLabel}” (przykład z dokumentu: „${shortVerdict.slice(0, 80)}”).`,
      ...(result.bbox ? { regionHint: result.bbox } : {}),
    };
  })();

  return (
    <section
      aria-label="Lupa AI"
      data-testid="ai-magnifier-panel"
      className={
        embedded ? 'bg-white' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      <div className="p-4 space-y-3.5">
        {/* 1. Search Input FIRST — immediate focus for operator queries */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runMagnifier();
          }}
          className="space-y-2.5"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={!filePayload || isLoading}
              placeholder={`Wpisz pytanie do skanu (np. kto wystawił, czy jest podpis na ${doc.documentNumber})...`}
              className="flex-1 text-xs text-slate-900 bg-white border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-violet-600 disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!filePayload || !query.trim() || isLoading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-violet-700 rounded-md hover:bg-violet-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Szukam...
                </>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" />
                  Szukaj na skanie
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!filePayload || isLoading}
                onClick={() =>
                  runMagnifier(
                    `Czy dokument ${doc.documentNumber} posiada odręczny podpis lub pieczątkę w polach Wystawił / Towar odebrał?`,
                    false
                  )
                }
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                Podpis / pieczątka
              </button>
              <button
                type="button"
                disabled={!filePayload || isLoading}
                onClick={() =>
                  runMagnifier(
                    'Odczytaj komentarz magazynowy, formę płatności oraz ewentualne adnotacje dodatkowe na dokumencie.',
                    false
                  )
                }
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                Komentarz / płatność
              </button>
              <button
                type="button"
                disabled={!filePayload || isLoading}
                onClick={() =>
                  runMagnifier(
                    `Sklasyfikuj ze świeżą głową typ tego dokumentu (WZ, FV, faktura zaliczkowa, inny), sprawdź z jakiego programu ERP/magazynowego pochodzi ten wydruk i o jakiej sytuacji księgowej świadczy symbol ${doc.documentNumber}.`,
                    true
                  )
                }
                className="px-2.5 py-1 text-[11px] font-medium text-violet-800 bg-violet-50 border border-violet-200 rounded hover:bg-violet-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                Klasyfikacja ERP (Google)
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useWebSearch}
                onChange={(e) => setUseWebSearch(e.target.checked)}
                className="rounded border-slate-300 text-violet-700 focus:ring-violet-600"
              />
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span>Google Search</span>
            </label>
          </div>

          {(applicableBookmarks.length > 0 || onOpenFullLoupeModal) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                {applicableBookmarks.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Bookmark className="w-3 h-3 text-violet-700" />
                    Zakładki:
                  </span>
                )}
                {applicableBookmarks.map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    disabled={!filePayload || isLoading}
                    onClick={() => {
                      if (bm.defaultRegions[0]) {
                        onHighlightRegion({
                          bbox: bm.defaultRegions[0].bbox,
                          label: bm.name,
                          found: true,
                        });
                      } else {
                        void runMagnifier(bm.searchPrompt || bm.name, false);
                      }
                    }}
                    className="px-2 py-0.5 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap"
                    title={bm.summary}
                  >
                    {bm.name}
                    {bm.defaultRegions.length > 0 ? ` (${bm.defaultRegions.length} CUT)` : ''}
                  </button>
                ))}
              </div>
              {onOpenFullLoupeModal && (
                <button
                  type="button"
                  onClick={onOpenFullLoupeModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded hover:bg-violet-100 transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  Pełny modal Lupy (wycinki CUT i zakładki)
                </button>
              )}
            </div>
          )}
        </form>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* 2. Short Concise Answer Card FIRST + Expandable Details */}
        {result && (
          <div className="border border-slate-200 rounded-md p-3.5 space-y-2.5 text-xs bg-slate-50/40">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {result.found ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 break-words">
                    {shortVerdict}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {result.found ? 'Znaleziono' : 'Brak na skanie'} · pewność {result.confidence}% ·{' '}
                    {result.durationMs} ms
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {showDetails ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Zwiń szczegóły
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Rozwiń szczegóły
                  </>
                )}
              </button>
            </div>

            {/* Primary quick actions directly accessible without scrolling */}
            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700">
                Co możesz zrobić z tym wynikiem:
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {result.bbox && (
                    <button
                      type="button"
                      onClick={() =>
                        onHighlightRegion({
                          bbox: result.bbox!,
                          label:
                            effectiveSuggestedRule?.label ||
                            formatMetaValue(result.extractedValue),
                          found: result.found,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-violet-800 bg-white border border-violet-300 rounded hover:bg-violet-50 transition-colors whitespace-nowrap"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      Zaznacz na skanie
                    </button>
                  )}
                  {result.bbox && (
                    <button
                      type="button"
                      onClick={() => onHighlightRegion(null)}
                      className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                    >
                      Ukryj ramkę
                    </button>
                  )}
                </div>

                {effectiveSuggestedRule && (
                  <button
                    type="button"
                    onClick={() => handleAddRule(effectiveSuggestedRule)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addedFieldKey === effectiveSuggestedRule.fieldKey
                      ? `Dopisano "${effectiveSuggestedRule.fieldKey}"`
                      : `Dopisz "${effectiveSuggestedRule.fieldKey}" do wzorca`}
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Extended Details */}
            {showDetails && (
              <div className="pt-2.5 mt-2 border-t border-slate-200 space-y-2.5">
                <p className="text-slate-800 leading-relaxed">{result.answer}</p>

                {result.evidenceQuote && (
                  <div className="bg-white border border-slate-200 rounded px-2.5 py-1.5 text-[11px] text-slate-700">
                    <span className="font-semibold text-slate-900">Cytat ze skanu:</span>{' '}
                    {result.evidenceQuote}
                  </div>
                )}

                {result.documentForensics && (
                  <div className="bg-white border border-slate-200 rounded p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-violet-700" />
                        {result.documentForensics.documentType} —{' '}
                        {result.documentForensics.documentSubtype}
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyClassification(result.documentForensics!)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-800 rounded hover:bg-slate-900 transition-colors"
                      >
                        Zapisz w Metadanych
                      </button>
                    </div>
                    {result.documentForensics.detectedErpSoftware && (
                      <div className="text-slate-700">
                        <strong>System ERP:</strong>{' '}
                        {result.documentForensics.detectedErpSoftware}
                      </div>
                    )}
                    <div className="text-slate-700 leading-relaxed">
                      <strong>Księgowość:</strong> {result.documentForensics.accountingMeaning}
                    </div>
                  </div>
                )}

                {result.suggestedJsonRule && (
                  <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-2.5 py-1.5">
                    <span className="font-semibold text-slate-800">
                      Reguła JSON (
                      <span className="font-mono text-violet-700">
                        customMetadata.{result.suggestedJsonRule.fieldKey}
                      </span>
                      , {result.suggestedJsonRule.dataType}):
                    </span>{' '}
                    {result.suggestedJsonRule.verbalInstruction}
                  </div>
                )}

                {result.webSources && result.webSources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {result.webSources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px] text-blue-700 hover:underline max-w-[260px] truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}

                <div className="text-[11px] font-mono text-slate-500">
                  Model: {result.modelUsed}
                  {result.usedWebSearch ? ' + Google Search' : ''}
                  {result.bbox ? ` · bbox [${result.bbox.join(', ')}]` : ''}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Compact link to Metadane / Wzorzec fiszka */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100">
          <span>
            Klasyfikacja ERP, opisy i zapisane reguły JSON ({activeRules.length}) znajdują się w fiszce{' '}
            <strong className="text-slate-700">Metadane</strong>.
          </span>
          {onOpenMetadataTab && (
            <button
              type="button"
              onClick={onOpenMetadataTab}
              className="text-amber-800 hover:underline font-medium whitespace-nowrap"
            >
              Otwórz Metadane i Wzorzec
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
