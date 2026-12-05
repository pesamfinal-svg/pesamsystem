'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import type { OfflineMeldunekMode, PendingMeldunek } from '@/lib/db/plac-offline-db';

interface WizardShellProps {
  isStart: boolean;
  trackLabel: string;
  stepNumber: number;
  totalSteps: number;
  onBack: () => void;
  // Site badge
  siteName?: string;
  showSiteBadge?: boolean;
  onChangeSite?: () => void;
  // Status / offline / date
  isOnline: boolean;
  pendingQueue: PendingMeldunek[];
  isSyncingQueue: boolean;
  onSyncQueue: () => void;
  eventDate: string;
  dateChipText: string;
  isCustomDate: boolean;
  isDateEditorOpen: boolean;
  onToggleDateEditor: () => void;
  onSelectDate: (dateStr: string) => void;
  todayStr: string;
  yesterdayStr: string;
  twoDaysAgoStr: string;
  // Errors
  errorMsg: string | null;
  onClearError: () => void;
  offlineFallbackReady: OfflineMeldunekMode | null;
  onSaveOfflineFallback: (mode: OfflineMeldunekMode) => void;
  children: React.ReactNode;
}

export function WizardShell({
  isStart,
  trackLabel,
  stepNumber,
  totalSteps,
  onBack,
  siteName,
  showSiteBadge,
  onChangeSite,
  isOnline,
  pendingQueue,
  isSyncingQueue,
  onSyncQueue,
  eventDate,
  dateChipText,
  isCustomDate,
  isDateEditorOpen,
  onToggleDateEditor,
  onSelectDate,
  todayStr,
  yesterdayStr,
  twoDaysAgoStr,
  errorMsg,
  onClearError,
  offlineFallbackReady,
  onSaveOfflineFallback,
  children,
}: WizardShellProps) {
  useEffect(() => {
    if (errorMsg && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [errorMsg]);

  return (
    <div className="min-h-[100dvh] bg-[#0B1220] text-slate-100 flex flex-col">
      {/* Górny pasek */}
      <header className="sticky top-0 z-30 border-b border-[#33415c] bg-[#0B1220]/95 backdrop-blur">
        <div className="max-w-md mx-auto h-14 px-3 flex items-center justify-between gap-2">
          {isStart ? (
            <Link
              href="/plac"
              className="min-h-[40px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 active:scale-95 transition whitespace-nowrap flex items-center"
            >
              ← Wróć
            </Link>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 active:scale-95 transition whitespace-nowrap"
            >
              ← Wstecz
            </button>
          )}

          <div className="min-w-0 text-center flex-1">
            {isStart ? (
              <h1 className="text-sm font-black tracking-wide text-slate-100 truncate">
                Meldunek Zakupu
              </h1>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <span className="text-sm font-black text-slate-100 truncate">{trackLabel}</span>
                {totalSteps > 0 && (
                  <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
                    {stepNumber} z {totalSteps}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {pendingQueue.length > 0 && (
              <button
                type="button"
                onClick={onSyncQueue}
                disabled={!isOnline || isSyncingQueue}
                aria-label="Wyślij kolejkę offline"
                className="min-h-[40px] rounded-xl border border-[#fbbf24]/60 bg-[#fbbf24]/20 px-2.5 py-2 text-[11px] font-black text-[#fbbf24] whitespace-nowrap disabled:opacity-60"
                title="Kolejka offline"
              >
                📡 {pendingQueue.length}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDateEditor}
              aria-label="Zmień datę zakupu"
              className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-black transition active:scale-95 whitespace-nowrap ${
                isCustomDate
                  ? 'border-[#fbbf24] bg-[#fbbf24]/20 text-[#fbbf24]'
                  : 'border-[#33415c] bg-[#111b2e] text-slate-200'
              }`}
            >
              📅 {dateChipText}
            </button>
          </div>
        </div>

        {/* Pasek postępu z M segmentów */}
        {!isStart && totalSteps > 0 && (
          <div className="max-w-md mx-auto px-3 pb-2.5 flex items-center gap-1.5">
            {Array.from({ length: totalSteps }).map((_, idx) => {
              const active = idx < stepNumber;
              return (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    active ? 'bg-[#34d399]' : 'bg-[#1e293b]'
                  }`}
                />
              );
            })}
          </div>
        )}
      </header>

      {/* Kompaktowy pasek statusu offline / synchronizacji */}
      {(!isOnline || pendingQueue.length > 0) && (
        <div className="border-b border-[#fbbf24]/30 bg-amber-950/50 px-3 py-2">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-200">
              {!isOnline
                ? `Tryb offline${pendingQueue.length > 0 ? ` · ${pendingQueue.length} czekają` : ' — zapiszemy w telefonie'}`
                : isSyncingQueue
                ? `Wysyłanie zaległych (${pendingQueue.length})...`
                : `Do wysłania z kolejki: ${pendingQueue.length}`}
            </span>
            {isOnline && pendingQueue.length > 0 && (
              <button
                type="button"
                disabled={isSyncingQueue}
                onClick={onSyncQueue}
                className="rounded-xl bg-[#fbbf24] text-slate-950 px-3 py-1.5 font-black text-[11px] shrink-0 active:scale-95 disabled:opacity-50"
              >
                Wyślij ({pendingQueue.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rozwijany panel wyboru daty (±2 dni) */}
      {isDateEditorOpen && (
        <div className="border-b border-[#33415c] bg-[#111b2e] px-4 py-3">
          <div className="max-w-md mx-auto space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#9fb3d1]">Data zakupu / dokumentu</span>
              <button
                type="button"
                onClick={onToggleDateEditor}
                className="text-xs font-bold text-[#9fb3d1] hover:text-white px-2 py-1"
              >
                Zamknij ✕
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Dzisiaj', target: todayStr },
                { label: 'Wczoraj', target: yesterdayStr },
                { label: '-2 dni', target: twoDaysAgoStr },
              ].map(btn => {
                const active = eventDate === btn.target;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => onSelectDate(btn.target)}
                    className={`min-h-[52px] rounded-xl border text-xs font-black transition ${
                      active
                        ? 'border-[#fbbf24] bg-[#fbbf24]/20 text-[#fbbf24]'
                        : 'border-[#33415c] bg-[#0B1220] text-slate-200'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
            <input
              type="date"
              value={eventDate}
              onChange={e => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 py-2 text-sm font-bold text-white"
            />
          </div>
        </div>
      )}

      {/* Plakietka wybranej budowy */}
      {!isStart && showSiteBadge && siteName && (
        <div className="max-w-md mx-auto w-full px-4 pt-3">
          <button
            type="button"
            onClick={onChangeSite}
            disabled={!onChangeSite}
            className="inline-flex items-center gap-2 rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3.5 py-1.5 text-xs font-black text-[#34d399] active:scale-95 transition"
          >
            <span>{siteName}</span>
            {onChangeSite && <span className="text-[10px] opacity-75">zmień</span>}
          </button>
        </div>
      )}

      {/* Alerty błędów + przycisk awaryjnego zapisu do kolejki offline */}
      {errorMsg && (
        <div className="max-w-md mx-auto w-full px-4 pt-3 space-y-2.5">
          <div className="rounded-2xl border border-rose-500/60 bg-rose-950/70 px-4 py-3 text-sm font-bold text-rose-200 flex items-start justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={onClearError}
              aria-label="Zamknij komunikat błędu"
              className="text-rose-300 hover:text-white shrink-0 px-1"
            >
              ✕
            </button>
          </div>
          {offlineFallbackReady && (
            <button
              type="button"
              onClick={() => onSaveOfflineFallback(offlineFallbackReady)}
              className="w-full min-h-[56px] rounded-2xl border-2 border-[#fbbf24] bg-[#fbbf24] text-slate-950 text-sm font-black shadow-lg active:scale-[0.98] transition"
            >
              Brak połączenia — zapisz do wysłania w zasięgu
            </button>
          )}
        </div>
      )}

      {children}
    </div>
  );
}

interface BottomCtaProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'emerald' | 'sky' | 'amber' | 'offline';
  secondaryLabel?: string;
  onSecondaryClick?: () => void;
  secondaryDisabled?: boolean;
}

export function BottomCta({
  label,
  onClick,
  disabled,
  variant = 'emerald',
  secondaryLabel,
  onSecondaryClick,
  secondaryDisabled,
}: BottomCtaProps) {
  const colorClasses =
    variant === 'sky'
      ? 'bg-[#38bdf8] hover:bg-sky-300 text-slate-950'
      : variant === 'amber' || variant === 'offline'
      ? 'bg-[#fbbf24] hover:bg-amber-300 text-slate-950'
      : 'bg-[#34d399] hover:bg-emerald-300 text-slate-950';

  return (
    <div className="sticky bottom-0 z-20 bg-[#0B1220]/95 backdrop-blur border-t border-[#33415c] p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="max-w-md mx-auto space-y-2.5">
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          className={`w-full min-h-[64px] rounded-2xl text-base font-black shadow-xl active:scale-[0.98] transition disabled:opacity-40 disabled:cursor-not-allowed ${colorClasses}`}
        >
          {label}
        </button>
        {secondaryLabel && onSecondaryClick && (
          <button
            type="button"
            disabled={secondaryDisabled}
            onClick={onSecondaryClick}
            className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:bg-slate-800 text-sm font-black text-slate-100 active:scale-[0.98] transition disabled:opacity-40"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
