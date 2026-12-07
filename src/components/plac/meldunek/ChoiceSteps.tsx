'use client';

import React from 'react';
import type { RecordingContext } from './types';

interface InputMethodChoiceStepProps {
  title: string;
  subtitle: string;
  photoLabel: string;
  photoDesc: string;
  voiceLabel: string;
  voiceDesc: string;
  accent?: 'emerald' | 'amber';
  onChoosePhoto: () => void;
  onChooseVoice: () => void;
  // Opcjonalnie bezpośrednie nagrywanie (dla Paragon -> Powiedz wydatek)
  directVoiceRecording?: boolean;
  recordingContext?: RecordingContext;
  recordingSec?: number;
  isParsingAi?: boolean;
  isOnline?: boolean;
  hasRecordedParagonVoice?: boolean;
  onSaveParagonVoiceOffline?: () => void;
}

export function InputMethodChoiceStep({
  title,
  subtitle,
  photoLabel,
  photoDesc,
  voiceLabel,
  voiceDesc,
  accent = 'emerald',
  onChoosePhoto,
  onChooseVoice,
  directVoiceRecording = false,
  recordingContext,
  recordingSec = 0,
  isParsingAi = false,
  isOnline = true,
  hasRecordedParagonVoice = false,
  onSaveParagonVoiceOffline,
}: InputMethodChoiceStepProps) {
  const borderAccent =
    accent === 'amber'
      ? 'border-[#fbbf24]/70 hover:border-[#fbbf24]'
      : 'border-[#34d399]/70 hover:border-[#34d399]';
  const titleAccent = accent === 'amber' ? 'text-[#fbbf24]' : 'text-[#34d399]';

  const isRecordingParagon = directVoiceRecording && recordingContext === 'PARAGON_VOICE';

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-black text-slate-100">{title}</h1>
        <p className="text-base text-[#9fb3d1]">{subtitle}</p>
      </div>

      {isParsingAi ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-full min-h-[200px] rounded-3xl border border-[#fbbf24]/50 bg-[#111b2e] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="text-4xl animate-pulse">✨</span>
            <p className="text-lg font-black text-[#fbbf24]">AI analizuje wydatek...</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          <button
            type="button"
            disabled={isRecordingParagon}
            onClick={onChoosePhoto}
            className={`w-full min-h-[120px] rounded-3xl border-2 bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg disabled:opacity-40 ${borderAccent}`}
          >
            <span className="text-4xl shrink-0">📷</span>
            <div className="min-w-0">
              <div className={`text-xl font-black ${titleAccent}`}>{photoLabel}</div>
              <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">{photoDesc}</p>
            </div>
          </button>

          {isRecordingParagon ? (
            <button
              type="button"
              onClick={onChooseVoice}
              className="w-full min-h-[140px] rounded-3xl border-2 border-rose-400 bg-[#dc2626] p-5 text-center flex flex-col items-center justify-center gap-2 active:scale-[0.98] transition shadow-xl animate-pulse"
            >
              <span className="text-4xl">⏹️</span>
              <span className="text-xl font-black text-white">Zakończ ({recordingSec}s)</span>
              <span className="text-xs font-bold text-rose-100">
                Kliknij, gdy skończysz mówić
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onChooseVoice}
              className="w-full min-h-[120px] rounded-3xl border-2 border-[#33415c] hover:border-slate-400 bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
            >
              <span className="text-4xl shrink-0">🎙️</span>
              <div className="min-w-0">
                <div className="text-xl font-black text-slate-100">{voiceLabel}</div>
                <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">{voiceDesc}</p>
              </div>
            </button>
          )}

          {!isOnline && hasRecordedParagonVoice && onSaveParagonVoiceOffline && (
            <button
              type="button"
              onClick={onSaveParagonVoiceOffline}
              className="w-full min-h-[56px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black shadow-lg active:scale-[0.98]"
            >
              Zapisz nagranie w kolejce offline
            </button>
          )}
        </div>
      )}
    </main>
  );
}

interface InvoiceChoiceStepProps {
  onSelectKsef: () => void;
  onSelectPaper: () => void;
}

export function InvoiceChoiceStep({ onSelectKsef, onSelectPaper }: InvoiceChoiceStepProps) {
  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-black text-slate-100">
          Jaką masz fakturę?
        </h1>
        <p className="text-base text-[#9fb3d1]">Wybierz, czy masz wydruk w ręku, czy poszła od razu na KSeF</p>
      </div>

      <div className="space-y-3.5">
        <button
          type="button"
          onClick={onSelectPaper}
          className="w-full min-h-[128px] rounded-3xl border-2 border-[#34d399]/70 hover:border-[#34d399] bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0">📄</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-[#34d399]">Mam fakturę papierową</div>
            <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">
              Uruchom aparat i zrób zdjęcie faktury (1 lub wiele stron) albo wybierz PDF.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSelectKsef}
          className="w-full min-h-[132px] rounded-3xl border-2 border-[#38bdf8]/70 hover:border-[#38bdf8] bg-[#111b2e] p-5 text-left flex items-start gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0 pt-1">📲</span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xl font-black text-[#38bdf8]">Faktura poszła na KSeF</span>
              <span className="rounded-full bg-[#38bdf8]/20 border border-[#38bdf8]/50 px-2.5 py-0.5 text-[10px] font-black text-[#38bdf8] shrink-0">
                BEZ WYDRUKU
              </span>
            </div>
            <p className="text-sm text-[#9fb3d1] leading-snug">
              Podaj sklep i kupione pozycje ręcznie albo podyktuj głosem — Biuro zepnie to z KSeF.
            </p>
          </div>
        </button>
      </div>
    </main>
  );
}
