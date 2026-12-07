'use client';

import React from 'react';
import type { PendingMeldunek } from '@/lib/db/plac-offline-db';
import type { DriverTodaySubmission } from '@/app/api/plac/my-today/route';

interface StartModesStepProps {
  onSelectWz: () => void;
  onSelectInvoice: () => void;
  onSelectParagon: () => void;
  pendingQueue: PendingMeldunek[];
  isOnline: boolean;
  isSyncingQueue: boolean;
  onSyncQueue: () => void;
  todaySubmissions: DriverTodaySubmission[];
  onRefreshToday?: () => void;
  onOpenHistory?: () => void;
  onEditSubmission?: (sub: DriverTodaySubmission) => void;
}

function docKindLabel(kind: DriverTodaySubmission['doc_kind']): string {
  if (kind === 'WZ') return 'WZ';
  if (kind === 'FAKTURA_BEZ_WZ') return 'Zakup bez WZ';
  return 'Paragon';
}

export function StartModesStep({
  onSelectWz,
  onSelectInvoice,
  onSelectParagon,
  pendingQueue,
  isOnline,
  isSyncingQueue,
  onSyncQueue,
  todaySubmissions,
  onRefreshToday,
  onOpenHistory,
  onEditSubmission,
}: StartModesStepProps) {
  const hasErrorsInQueue = pendingQueue.some(item => item.status === 'ERROR');

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-6">
      <div className="space-y-1 pt-1">
        <h2 className="text-[28px] leading-tight font-black text-slate-100">Co dziś zgłaszasz?</h2>
        <p className="text-base text-[#9fb3d1]">
          Zrób zdjęcie dokumentu — opis głosowy służy tylko jako dodatkowa uwaga
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <button
          type="button"
          onClick={onSelectWz}
          className="min-h-[104px] rounded-3xl border-2 border-[#34d399]/60 bg-[#111b2e] hover:border-[#34d399] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0">📦</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-[#34d399]">WZ</div>
            <p className="text-sm text-[#9fb3d1] mt-0.5 leading-snug">
              Zdjęcie kwitu dostawy WZ (1 lub wiele stron) + opcjonalny opis naprawy
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSelectInvoice}
          className="min-h-[104px] rounded-3xl border-2 border-[#38bdf8]/60 bg-[#111b2e] hover:border-[#38bdf8] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0">🧾</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-[#38bdf8]">Zakup bez WZ</div>
            <p className="text-sm text-[#9fb3d1] mt-0.5 leading-snug">
              Zdjęcie faktury od ręki (paliwo, usługa, zakupy bezpośrednie bez WZ)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSelectParagon}
          className="min-h-[104px] rounded-3xl border-2 border-[#fbbf24]/60 bg-[#111b2e] hover:border-[#fbbf24] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0">🧾</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-[#fbbf24]">Paragon</div>
            <p className="text-sm text-[#9fb3d1] mt-0.5 leading-snug">
              Drobny zakup gotówką lub kartą — zdjęcie paragonu + opcjonalna uwaga
            </p>
          </div>
        </button>
      </div>

      {/* Kolejka lokalna offline / błędy wysyłki */}
      {pendingQueue.length > 0 && (
        <section
          className={`rounded-3xl border p-4 space-y-3 ${hasErrorsInQueue
              ? 'border-rose-500/60 bg-rose-950/30'
              : 'border-[#fbbf24]/50 bg-amber-950/30'
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3
                className={`text-sm font-black ${hasErrorsInQueue ? 'text-rose-300' : 'text-[#fbbf24]'
                  }`}
              >
                {hasErrorsInQueue
                  ? `🔴 Błąd wysyłki (${pendingQueue.length})`
                  : isOnline
                    ? `Czeka na wysłanie (${pendingQueue.length})`
                    : `Brak sieci · ${pendingQueue.length} czekają`}
              </h3>
              <p className="text-xs text-slate-300/80">
                {hasErrorsInQueue
                  ? 'Zdjęcia są bezpieczne w telefonie — kliknij Ponów'
                  : 'Wyślą się automatycznie po odzyskaniu zasięgu'}
              </p>
            </div>
            {isOnline && (
              <button
                type="button"
                disabled={isSyncingQueue}
                onClick={onSyncQueue}
                className={`min-h-[44px] rounded-xl px-4 text-xs font-black shrink-0 active:scale-95 disabled:opacity-50 ${hasErrorsInQueue
                    ? 'bg-rose-500 text-white'
                    : 'bg-[#fbbf24] text-slate-950'
                  }`}
              >
                {isSyncingQueue ? 'Wysyłam...' : 'Ponów'}
              </button>
            )}
          </div>
          <div className="space-y-2">
            {pendingQueue.map(item => (
              <div
                key={item.id}
                className="rounded-2xl border border-white/10 bg-[#0B1220] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-100 truncate">
                    {item.site_name} • {item.wz_ref || item.mode}
                  </div>
                  <div className="text-[11px] text-[#9fb3d1] truncate">
                    {item.image_blobs.length > 0
                      ? `${item.image_blobs.length} str.`
                      : item.raw_text || 'Dokument'}
                    {item.error_msg ? ` • ${item.error_msg}` : ''}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${item.status === 'ERROR'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-[#fbbf24]/20 text-amber-200 border border-[#fbbf24]/40'
                    }`}
                >
                  {item.status === 'ERROR'
                    ? '🔴 Błąd — ponów'
                    : item.status === 'SYNCING'
                      ? 'Wysyła...'
                      : '🟡 Offline'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Lista statusów z dzisiejszego dnia */}
      <section className="space-y-2.5 border-t border-[#33415c]/60 pt-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Wysłane dzisiaj ({todaySubmissions.length})
          </h3>
          <div className="flex items-center gap-3">
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="px-2.5 py-1 rounded-xl border border-[#38bdf8]/40 bg-[#38bdf8]/10 text-[11px] font-black text-[#38bdf8] hover:bg-[#38bdf8]/20"
              >
                📜 Historia
              </button>
            )}
            {onRefreshToday && (
              <button
                type="button"
                onClick={onRefreshToday}
                className="text-[11px] font-bold text-[#9fb3d1] hover:text-white"
              >
                Odśwież
              </button>
            )}
          </div>
        </div>

        {todaySubmissions.length === 0 ? (
          <div className="rounded-2xl border border-[#33415c]/60 bg-[#111b2e]/50 p-4 text-center text-xs text-[#9fb3d1]">
            Brak wysłanych dokumentów dzisiaj. Po wysyłce zobaczysz tutaj status każdego dokumentu.
          </div>
        ) : (
          <div className="space-y-2">
            {todaySubmissions.map(sub => {
              const badgeClass =
                sub.status_badge === 'BOOKED'
                  ? 'bg-[#34d399]/15 text-[#34d399] border border-[#34d399]/40'
                  : sub.status_badge === 'WAITING_BIURO'
                    ? 'bg-[#fbbf24]/15 text-[#fbbf24] border border-[#fbbf24]/40'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/40';
              const emoji =
                sub.status_badge === 'BOOKED'
                  ? '🟢'
                  : sub.status_badge === 'WAITING_BIURO'
                    ? '🟡'
                    : '🔴';

              return (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-100 truncate">
                      {docKindLabel(sub.doc_kind)} {sub.doc_number ? `• ${sub.doc_number}` : ''}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black shrink-0 ${badgeClass}`}>
                      {emoji} {sub.status_label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-[#9fb3d1] truncate">
                      {sub.event_date ? `${sub.event_date} • ` : ''}
                      {sub.site_name}
                      {sub.vendor_name ? ` • ${sub.vendor_name}` : ''}
                      {sub.reason_hint ? ` (${sub.reason_hint})` : ''}
                    </div>
                    {sub.editable && onEditSubmission && (
                      <button
                        type="button"
                        onClick={() => onEditSubmission(sub)}
                        className="px-2 py-1 rounded-lg border border-[#38bdf8]/40 bg-[#38bdf8]/10 text-[10px] font-black text-[#38bdf8] shrink-0"
                      >
                        ✏️ Edytuj
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
