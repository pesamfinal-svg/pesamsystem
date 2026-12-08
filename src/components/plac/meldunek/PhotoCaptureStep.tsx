'use client';

import React from 'react';
import { BottomCta } from './WizardShell';
import type { PhotoPage } from './types';

interface PhotoCaptureStepProps {
  title: string;
  subtitle: string;
  photoPages: PhotoPage[];
  isCompressingPhoto: boolean;
  isParsingAi: boolean;
  isOnline: boolean;
  allowMultiple: boolean;
  accent?: 'emerald' | 'sky' | 'amber';
  onAddFiles: (files: FileList | null) => void;
  onRemovePage: (idx: number) => void;
  onSubmitOnline: () => void;
  onSaveOffline: () => void;
  onSkipPreview?: () => void;
  onNoPaperKsef?: () => void;
  onBackToChoice?: () => void;
}

export function PhotoCaptureStep({
  title,
  subtitle,
  photoPages,
  isCompressingPhoto,
  isParsingAi,
  isOnline,
  allowMultiple,
  accent = 'emerald',
  onAddFiles,
  onRemovePage,
  onSubmitOnline,
  onSaveOffline,
  onSkipPreview,
  onNoPaperKsef,
  onBackToChoice,
}: PhotoCaptureStepProps) {
  const accentBorder =
    accent === 'sky'
      ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8]'
      : accent === 'amber'
      ? 'border-[#fbbf24] bg-[#fbbf24]/15 text-[#fbbf24]'
      : 'border-[#34d399] bg-[#34d399]/15 text-[#34d399]';

  const readyLabel = allowMultiple
    ? isParsingAi
      ? 'AI odczytuje strony...'
      : `Gotowe — odczytaj (${photoPages.length} str.)`
    : isParsingAi
    ? 'AI odczytuje paragon...'
    : 'Gotowe — odczytaj paragon';

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">{title}</h1>
          <p className="text-base text-[#9fb3d1]">{subtitle}</p>
        </div>

        {/* Duży obszar wizjera / podglądu ostatniego zdjęcia + spust aparatu */}
        <div className="rounded-3xl border border-[#33415c] bg-[#111b2e] p-4 space-y-4">
          {photoPages.length > 0 ? (
            <div className="relative rounded-2xl border border-[#33415c] bg-[#0B1220] overflow-hidden aspect-[4/3] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPages[photoPages.length - 1].previewUrl}
                alt={`Podgląd strony ${photoPages.length}`}
                className="w-full h-full object-contain"
              />
              <span className="absolute top-2.5 left-2.5 rounded-full bg-[#0B1220]/90 border border-[#33415c] px-3 py-1 text-xs font-black text-white">
                Strona {photoPages.length}
              </span>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-[#33415c] bg-[#0B1220] aspect-[4/3] flex flex-col items-center justify-center gap-2 text-center p-4">
              <span className="text-5xl">📷</span>
              <span className="text-sm font-bold text-[#9fb3d1]">
                {allowMultiple
                  ? 'Naciśnij przycisk poniżej, aby zrobić zdjęcie pierwszej strony'
                  : 'Naciśnij przycisk poniżej, aby zrobić zdjęcie paragonu'}
              </span>
            </div>
          )}

          {/* Główny spust aparatu */}
          <label
            className={`min-h-[64px] w-full rounded-2xl border-2 px-4 py-3 flex items-center justify-center gap-2 text-base font-black cursor-pointer active:scale-[0.98] transition ${accentBorder}`}
          >
            <span>
              {isCompressingPhoto
                ? 'Kompresowanie zdjęcia...'
                : photoPages.length > 0 && allowMultiple
                ? '📷 Dodaj kolejną stronę'
                : photoPages.length > 0
                ? '📷 Zrób inne zdjęcie'
                : '📷 Zrób zdjęcie'}
            </span>
            <input
              type="file"
              accept={allowMultiple ? 'image/*,application/pdf' : 'image/*'}
              capture="environment"
              multiple={allowMultiple}
              className="hidden"
              onChange={e => {
                onAddFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {/* Opcjonalny wybór z galerii / PDF (bez wymuszania capture) */}
          <label className="min-h-[52px] w-full rounded-2xl border border-[#33415c] bg-[#0B1220] hover:bg-slate-900 px-4 py-2.5 flex items-center justify-center text-xs font-bold text-[#9fb3d1] cursor-pointer active:scale-[0.98] transition">
            <span>{allowMultiple ? 'Wybierz z galerii lub plik PDF' : 'Wybierz zdjęcie z galerii'}</span>
            <input
              type="file"
              accept={allowMultiple ? 'image/*,application/pdf' : 'image/*'}
              multiple={allowMultiple}
              className="hidden"
              onChange={e => {
                onAddFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {/* Ostrzeżenie jakości (ostrość / oświetlenie) dla ostatniego zdjęcia */}
        {photoPages.length > 0 && photoPages[photoPages.length - 1].qualityWarning && (
          <div className="rounded-2xl border border-[#fbbf24]/70 bg-[#fbbf24]/15 p-3.5 text-left space-y-1">
            <div className="text-xs font-black uppercase tracking-wider text-[#fbbf24]">
              ⚠️ Sprawdź czytelność zdjęcia
            </div>
            <p className="text-xs text-slate-200 leading-snug">
              {photoPages[photoPages.length - 1].qualityWarning}
            </p>
          </div>
        )}

        {/* Miniatury stron */}
        {photoPages.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
              Dodane strony ({photoPages.length})
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {photoPages.map((p, idx) => (
                <div
                  key={`${p.previewUrl}-${idx}`}
                  className="relative rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden aspect-[3/4]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.previewUrl}
                    alt={`Strona ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 rounded-md bg-[#0B1220]/90 px-1.5 py-0.5 text-[10px] font-black text-white">
                    Str. {idx + 1}
                  </span>
                  <span className="absolute bottom-1 right-1 rounded-md bg-[#0B1220]/90 px-1.5 py-0.5 text-[9px] font-mono text-[#34d399]">
                    {Math.round(p.file.size / 1024)}KB
                  </span>
                  <button
                    type="button"
                    aria-label={`Usuń stronę ${idx + 1}`}
                    onClick={() => onRemovePage(idx)}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#dc2626] text-white text-xs font-black flex items-center justify-center shadow"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {onNoPaperKsef && (
          <button
            type="button"
            onClick={onNoPaperKsef}
            className="w-full rounded-3xl border-2 border-[#38bdf8]/60 bg-[#111b2e] hover:border-[#38bdf8] p-4 text-left flex items-center gap-3.5 active:scale-[0.98] transition shadow"
          >
            <span className="text-3xl shrink-0">📄</span>
            <div className="min-w-0">
              <div className="text-base font-black text-[#38bdf8]">
                Nie mam wydruku — faktura poszła na KSeF
              </div>
              <p className="text-xs text-[#9fb3d1] mt-0.5 leading-snug">
                Podaj sklep i min. 1 kupiony towar bez robienia zdjęcia
              </p>
            </div>
          </button>
        )}

        {onBackToChoice && (
          <button
            type="button"
            onClick={onBackToChoice}
            disabled={isParsingAi}
            className="w-full min-h-[56px] rounded-2xl border-2 border-[#33415c] bg-[#111b2e] hover:border-slate-400 text-slate-200 text-base font-black active:scale-[0.98] transition disabled:opacity-50"
          >
            ← Cofnij do wyboru (Papierowa / KSeF)
          </button>
        )}

        {isParsingAi && (
          <div className="rounded-2xl border border-[#34d399]/50 bg-[#111b2e] p-4 text-center space-y-1">
            <div className="text-sm font-black text-[#34d399] animate-pulse">
              ✨ AI odczytuje dokument ({photoPages.length} str.)…
            </div>
            <div className="text-xs text-[#9fb3d1]">
              Przy kilku stronach może to potrwać do kilkudziesięciu sekund.
            </div>
          </div>
        )}
      </div>

      {photoPages.length > 0 && (
        isOnline ? (
          <BottomCta
            label={readyLabel}
            disabled={isParsingAi || isCompressingPhoto}
            onClick={onSubmitOnline}
            variant={accent}
            secondaryLabel={
              onSkipPreview && allowMultiple ? 'Przejdź dalej bez podglądu AI' : undefined
            }
            onSecondaryClick={onSkipPreview}
            secondaryDisabled={isCompressingPhoto}
          />
        ) : (
          <BottomCta
            label="Zapisz w kolejce offline"
            disabled={isCompressingPhoto}
            onClick={onSaveOffline}
            variant="offline"
          />
        )
      )}
    </main>
  );
}
