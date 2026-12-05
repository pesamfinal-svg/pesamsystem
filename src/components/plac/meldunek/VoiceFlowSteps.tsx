'use client';

import React, { useMemo, useState } from 'react';
import { BottomCta } from './WizardShell';
import type { ParsedItem, RecordingContext, SiteOption, VendorTile } from './types';

interface VoiceSpeakStepProps {
  recordingContext: RecordingContext;
  recordingSec: number;
  isParsingAi: boolean;
  isOnline: boolean;
  hasAudioBlob: boolean;
  onStartRecord: () => void;
  onStopRecord: () => void;
  onSaveOffline: () => void;
  onFillManually: () => void;
}

export function VoiceSpeakStep({
  recordingContext,
  recordingSec,
  isParsingAi,
  isOnline,
  hasAudioBlob,
  onStartRecord,
  onStopRecord,
  onSaveOffline,
  onFillManually,
}: VoiceSpeakStepProps) {
  const isRecording = recordingContext === 'START';

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col justify-between p-4 space-y-4">
      <div className="space-y-3">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">
            Powiedz jednym zdaniem
          </h1>
          <p className="text-base text-[#9fb3d1]">AI rozpozna budowę, sklep, dokument i towar</p>
        </div>

        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-4 space-y-2 text-sm">
          <div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Przykład wypowiedzi
          </div>
          <p className="text-slate-100 font-bold leading-snug">
            „Brico, budowa Tuchów, WZ 44, zawiasy i wkręty”
          </p>
          <p className="text-xs text-[#9fb3d1] leading-snug">
            Na KSeF: „Ryglice z Maluxa, faktura na KSeF, 4 farby”
          </p>
        </div>
      </div>

      <div className="my-auto py-2">
        {isParsingAi ? (
          <div className="w-full min-h-[200px] rounded-3xl border border-[#34d399]/50 bg-[#111b2e] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="text-4xl animate-pulse">✨</span>
            <p className="text-lg font-black text-[#34d399]">AI sprawdza…</p>
          </div>
        ) : isRecording ? (
          <button
            type="button"
            onClick={onStopRecord}
            className="w-full min-h-[200px] rounded-3xl border-2 border-rose-400 bg-[#dc2626] hover:bg-rose-600 active:scale-[0.98] transition shadow-2xl flex flex-col items-center justify-center gap-2 p-6 animate-pulse"
          >
            <span className="text-5xl">⏹️</span>
            <span className="text-2xl font-black text-white">Zakończ ({recordingSec}s)</span>
            <span className="text-xs font-bold text-rose-100">Kliknij, gdy skończysz mówić</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartRecord}
            className="w-full min-h-[200px] rounded-3xl border-2 border-rose-500/80 bg-[#dc2626] hover:bg-rose-600 active:scale-[0.98] transition shadow-2xl flex flex-col items-center justify-center gap-2 p-6"
          >
            <span className="text-5xl">🎙️</span>
            <span className="text-2xl font-black text-white">Nagraj meldunek</span>
            <span className="text-xs font-bold text-rose-100">Naciśnij i mów</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5 pb-[max(8px,env(safe-area-inset-bottom))]">
        {!isOnline && hasAudioBlob && (
          <button
            type="button"
            onClick={onSaveOffline}
            className="w-full min-h-[56px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black shadow-lg active:scale-[0.98]"
          >
            Zapisz nagranie w kolejce offline
          </button>
        )}
        <button
          type="button"
          disabled={isParsingAi || isRecording}
          onClick={onFillManually}
          className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:bg-slate-800 active:scale-[0.98] transition px-4 py-3 text-sm font-black text-slate-200 disabled:opacity-50"
        >
          Wypełnij ręcznie
        </button>
      </div>
    </main>
  );
}

export type VoiceMissingKind = 'site' | 'vendor' | 'mode' | 'wz_ref';

interface VoiceQuestionStepProps {
  missingKind: VoiceMissingKind;
  // Co AI już zrozumiało (zielone plakietki)
  recognizedSite?: string;
  recognizedVendor?: string;
  recognizedMode?: string;
  recognizedItems?: string;
  // Dane do pytania
  sites: SiteOption[];
  siteCandidates: SiteOption[];
  siteSearch: string;
  onSiteSearchChange: (q: string) => void;
  onSelectSite: (site: SiteOption) => void;
  vendorTiles: VendorTile[];
  vendorHint: string;
  customVendorMode: boolean;
  onSelectVendorTile: (tile: VendorTile) => void;
  onEnableCustomVendor: () => void;
  onChangeVendorHint: (val: string) => void;
  onConfirmCustomVendor: () => void;
  onSelectMode: (mode: 'WZ_DELIVERY' | 'DIRECT_KSEF') => void;
  wzRef: string;
  onChangeWzRef: (val: string) => void;
  recordingContext: RecordingContext;
  recordingSec: number;
  onToggleRecordWzRef: () => void;
  onFinishWzRef: () => void;
}

export function VoiceQuestionStep({
  missingKind,
  recognizedSite,
  recognizedVendor,
  recognizedMode,
  recognizedItems,
  sites,
  siteCandidates,
  siteSearch,
  onSiteSearchChange,
  onSelectSite,
  vendorTiles,
  vendorHint,
  customVendorMode,
  onSelectVendorTile,
  onEnableCustomVendor,
  onChangeVendorHint,
  onConfirmCustomVendor,
  onSelectMode,
  wzRef,
  onChangeWzRef,
  recordingContext,
  recordingSec,
  onToggleRecordWzRef,
  onFinishWzRef,
}: VoiceQuestionStepProps) {
  const [showOtherSiteSearch, setShowOtherSiteSearch] = useState(siteCandidates.length <= 1);

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    const list = q
      ? sites.filter(
          s =>
            s.name.toLowerCase().includes(q) ||
            (s.location && s.location.toLowerCase().includes(q))
        )
      : sites;
    return list;
  }, [sites, siteSearch]);

  const title =
    missingKind === 'site'
      ? siteCandidates.length > 1
        ? 'Która budowa?'
        : 'Wybierz budowę'
      : missingKind === 'vendor'
      ? 'Gdzie kupiłeś?'
      : missingKind === 'mode'
      ? 'Jaki dokument?'
      : 'Numer WZ?';

  const subtitle =
    missingKind === 'site'
      ? siteCandidates.length > 1
        ? 'AI znalazło kilka pasujących budów'
        : 'Nie rozpoznano budowy z nagrania'
      : missingKind === 'vendor'
      ? 'Dotknij hurtowni lub wpisz nazwę'
      : missingKind === 'mode'
      ? 'Wybierz WZ lub Fakturę KSeF'
      : 'Podaj lub podyktuj numer WZ (możesz też pominąć)';

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        {/* Zielone plakietki tego, co AI już zrozumiało */}
        {(recognizedSite || recognizedVendor || recognizedMode || recognizedItems) && (
          <div className="flex flex-wrap gap-1.5">
            {recognizedSite && (
              <span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedSite}
              </span>
            )}
            {recognizedVendor && (
              <span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedVendor}
              </span>
            )}
            {recognizedMode && (
              <span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedMode}
              </span>
            )}
            {recognizedItems && (
              <span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399] max-w-full truncate">
                ✓ {recognizedItems}
              </span>
            )}
          </div>
        )}

        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">{title}</h1>
          <p className="text-base text-[#9fb3d1]">{subtitle}</p>
        </div>

        {/* Pytanie 1: Budowa */}
        {missingKind === 'site' && (
          <div className="space-y-3">
            {siteCandidates.length > 1 && (
              <div className="space-y-2.5">
                {siteCandidates.map(cand => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => onSelectSite(cand)}
                    className="w-full min-h-[60px] rounded-2xl border-2 border-[#fbbf24] bg-[#fbbf24]/15 hover:bg-[#fbbf24]/25 px-4 py-3.5 text-left text-base font-black text-[#fbbf24] active:scale-[0.98] transition"
                  >
                    {cand.name}
                  </button>
                ))}
                {!showOtherSiteSearch && (
                  <button
                    type="button"
                    onClick={() => setShowOtherSiteSearch(true)}
                    className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-sm font-black text-slate-200"
                  >
                    Inna budowa (szukaj)
                  </button>
                )}
              </div>
            )}

            {showOtherSiteSearch && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={siteSearch}
                  onChange={e => onSiteSearchChange(e.target.value)}
                  placeholder="Szukaj budowy..."
                  className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white"
                />
                <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
                  {filteredSites.map(s => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSite(s)}
                      className="min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:border-[#34d399] p-3 text-left text-sm font-black text-slate-100 active:scale-[0.98]"
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pytanie 2: Sklep */}
        {missingKind === 'vendor' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {vendorTiles.map(v => (
                <button
                  key={v.vendor_hint}
                  type="button"
                  onClick={() => onSelectVendorTile(v)}
                  className="min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:border-[#34d399] px-3.5 py-3 text-sm font-black text-slate-100 active:scale-[0.98] transition"
                >
                  {v.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onEnableCustomVendor}
                className={`min-h-[60px] rounded-2xl border px-3.5 py-3 text-sm font-black transition active:scale-[0.98] ${
                  customVendorMode
                    ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                    : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]'
                }`}
              >
                Inny sklep…
              </button>
            </div>

            {customVendorMode && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={vendorHint}
                  onChange={e => onChangeVendorHint(e.target.value)}
                  placeholder="Wpisz nazwę sklepu / hurtowni..."
                  className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white"
                />
                <button
                  type="button"
                  disabled={!vendorHint.trim()}
                  onClick={onConfirmCustomVendor}
                  className="w-full min-h-[56px] rounded-2xl bg-[#34d399] text-slate-950 text-base font-black disabled:opacity-40"
                >
                  Dalej
                </button>
              </div>
            )}
          </div>
        )}

        {/* Pytanie 3: Typ dokumentu */}
        {missingKind === 'mode' && (
          <div className="grid grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => onSelectMode('WZ_DELIVERY')}
              className="min-h-[84px] rounded-3xl border-2 border-[#34d399]/60 bg-[#111b2e] hover:border-[#34d399] p-5 text-left flex items-center gap-4 active:scale-[0.98]"
            >
              <span className="text-3xl">📦</span>
              <div>
                <div className="text-lg font-black text-[#34d399]">Na WZ</div>
                <div className="text-xs text-[#9fb3d1]">Odbiór towaru na dokument WZ</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('DIRECT_KSEF')}
              className="min-h-[84px] rounded-3xl border-2 border-[#38bdf8]/60 bg-[#111b2e] hover:border-[#38bdf8] p-5 text-left flex items-center gap-4 active:scale-[0.98]"
            >
              <span className="text-3xl">🧾</span>
              <div>
                <div className="text-lg font-black text-[#38bdf8]">Faktura KSeF</div>
                <div className="text-xs text-[#9fb3d1]">Zakup bezpośrednio na fakturę</div>
              </div>
            </button>
          </div>
        )}

        {/* Pytanie 4: Numer WZ */}
        {missingKind === 'wz_ref' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={wzRef}
                onChange={e => onChangeWzRef(e.target.value.toUpperCase())}
                placeholder="np. WZP/1653"
                className="flex-1 min-h-[56px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 text-base font-black text-white"
              />
              <button
                type="button"
                aria-label="Podyktuj numer WZ"
                onClick={onToggleRecordWzRef}
                className={`min-h-[56px] px-5 rounded-2xl border text-base font-black ${
                  recordingContext === 'WZ_REF'
                    ? 'border-rose-400 bg-[#dc2626] text-white animate-pulse'
                    : 'border-[#33415c] bg-[#111b2e] text-white'
                }`}
              >
                {recordingContext === 'WZ_REF' ? `${recordingSec}s` : '🎙️'}
              </button>
            </div>
          </div>
        )}
      </div>

      {missingKind === 'wz_ref' && (
        <BottomCta
          label={wzRef.trim() ? 'Dalej' : 'Pomiń numer WZ'}
          onClick={onFinishWzRef}
          variant="emerald"
        />
      )}
    </main>
  );
}

interface VoiceSummaryStepProps {
  rawText: string;
  onChangeRawText: (val: string) => void;
  siteName: string;
  isSiteCertain: boolean;
  vendorHint: string;
  isVendorOk: boolean;
  purchaseMode: '' | 'DIRECT_KSEF' | 'WZ_DELIVERY';
  wzRef: string;
  isModeOk: boolean;
  parsedItems: ParsedItem[];
  manualItemInput: string;
  onChangeManualItemInput: (val: string) => void;
  onAddManualItem: (name: string) => void;
  onRemoveParsedItem: (idx: number) => void;
  onEditField: (field: 'site' | 'vendor' | 'mode' | 'wz_ref') => void;
  recordingContext: RecordingContext;
  recordingSec: number;
  isParsingAi: boolean;
  submitting: boolean;
  onToggleFollowupRecord: () => void;
  onSubmit: () => void;
}

export function VoiceSummaryStep({
  rawText,
  onChangeRawText,
  siteName,
  isSiteCertain,
  vendorHint,
  isVendorOk,
  purchaseMode,
  wzRef,
  isModeOk,
  parsedItems,
  manualItemInput,
  onChangeManualItemInput,
  onAddManualItem,
  onRemoveParsedItem,
  onEditField,
  recordingContext,
  recordingSec,
  isParsingAi,
  submitting,
  onToggleFollowupRecord,
  onSubmit,
}: VoiceSummaryStepProps) {
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [isEditingItems, setIsEditingItems] = useState(false);

  const itemsText =
    parsedItems.length > 0
      ? parsedItems.map(i => (i.quantity ? `${i.quantity}x ${i.name}` : i.name)).join(', ')
      : manualItemInput.trim() || 'Opcjonalnie (dotknij, aby dodać)';

  const docText =
    purchaseMode === 'WZ_DELIVERY'
      ? wzRef
        ? `Na WZ: ${wzRef}`
        : 'Na WZ'
      : purchaseMode === 'DIRECT_KSEF'
      ? 'Faktura KSeF'
      : 'Wybierz dokument';

  const isFollowupRec = recordingContext === 'FOLLOWUP';

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-3 pb-40">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Sprawdź i wyślij</h1>
          <p className="text-base text-[#9fb3d1]">Dotknij wiersza, aby coś zmienić</p>
        </div>

        {/* Podgląd i edycja transkrypcji głosu */}
        {(rawText || isEditingTranscript) && (
          <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] px-3.5 py-2.5">
            {isEditingTranscript ? (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={rawText}
                  onChange={e => onChangeRawText(e.target.value)}
                  className="w-full rounded-xl border border-[#33415c] bg-[#0B1220] px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => setIsEditingTranscript(false)}
                  className="text-xs font-black text-[#34d399]"
                >
                  Gotowe ✓
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingTranscript(true)}
                className="w-full text-left flex items-start justify-between gap-2"
              >
                <p className="text-xs text-[#9fb3d1] line-clamp-2">„{rawText}”</p>
                <span className="text-xs font-bold text-[#9fb3d1] shrink-0">✏️</span>
              </button>
            )}
          </div>
        )}

        {/* Wiersz: Budowa */}
        <button
          type="button"
          onClick={() => onEditField('site')}
          className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Budowa</div>
            <div
              className={`text-base font-black truncate ${
                isSiteCertain ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {isSiteCertain ? `✓ ${siteName}` : 'Wybierz budowę'}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {/* Wiersz: Sklep */}
        <button
          type="button"
          onClick={() => onEditField('vendor')}
          className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Sklep</div>
            <div
              className={`text-base font-black truncate ${
                isVendorOk ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {isVendorOk ? `✓ ${vendorHint}` : 'Wybierz sklep (opcjonalnie)'}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {/* Wiersz: Dokument */}
        <button
          type="button"
          onClick={() => onEditField('mode')}
          className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Dokument</div>
            <div
              className={`text-base font-black truncate ${
                isModeOk ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {isModeOk ? `✓ ${docText}` : docText}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {purchaseMode === 'WZ_DELIVERY' && (
          <button
            type="button"
            onClick={() => onEditField('wz_ref')}
            className="w-full min-h-[56px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-2.5 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Numer WZ</div>
              <div className="text-sm font-black text-slate-100 truncate">
                {wzRef || 'Brak (opcjonalnie)'}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
          </button>
        )}

        {/* Wiersz: Co kupiłeś (rozwijane) */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsEditingItems(v => !v)}
            className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Co kupiłeś</div>
              <div
                className={`text-base font-black line-clamp-2 ${
                  parsedItems.length > 0 || manualItemInput.trim()
                    ? 'text-[#34d399]'
                    : 'text-[#9fb3d1]'
                }`}
              >
                {parsedItems.length > 0 ? `✓ ${itemsText}` : itemsText}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {isEditingItems ? 'Zwiń' : 'Edytuj'}
            </span>
          </button>

          {isEditingItems && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] space-y-3">
              {parsedItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {parsedItems.map((it, idx) => (
                    <span
                      key={`${it.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#34d399]/40 bg-[#34d399]/15 px-3 py-1 text-xs font-bold text-[#34d399]"
                    >
                      {it.quantity ? `${it.quantity} ${it.unit || 'szt'} ` : ''}
                      {it.name}
                      <button
                        type="button"
                        aria-label={`Usuń ${it.name}`}
                        onClick={() => onRemoveParsedItem(idx)}
                        className="hover:text-white"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => onAddManualItem('Różne materiały (bez szczegółów)')}
                className="w-full min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-xs font-bold text-slate-200"
              >
                Różne materiały (bez szczegółów)
              </button>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualItemInput}
                  onChange={e => onChangeManualItemInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddManualItem(manualItemInput);
                    }
                  }}
                  placeholder="np. płyty OSB, pianka i kołki..."
                  className="flex-1 min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-sm font-bold text-white"
                />
                {manualItemInput.trim() && (
                  <button
                    type="button"
                    onClick={() => onAddManualItem(manualItemInput)}
                    className="min-h-[48px] rounded-xl bg-[#34d399] px-4 text-xs font-black text-slate-950"
                  >
                    Dodaj
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <BottomCta
        label={submitting ? 'Wysyłanie...' : 'Wyślij meldunek'}
        disabled={!isSiteCertain || !isModeOk || submitting || isParsingAi || isFollowupRec}
        onClick={onSubmit}
        variant="emerald"
        secondaryLabel={
          isFollowupRec
            ? `Zakończ dogrywkę (${recordingSec}s)`
            : isParsingAi
            ? 'AI przetwarza...'
            : 'Dopowiedz głosem'
        }
        onSecondaryClick={onToggleFollowupRecord}
        secondaryDisabled={submitting || (isParsingAi && !isFollowupRec)}
      />
    </main>
  );
}
