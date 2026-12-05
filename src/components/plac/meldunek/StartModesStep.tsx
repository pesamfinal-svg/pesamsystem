'use client';

import React from 'react';
import type { PendingMeldunek } from '@/lib/db/plac-offline-db';
import type { DriverNoteItem } from './types';

interface StartModesStepProps {
  onSelectWz: () => void;
  onSelectInvoice: () => void;
  onSelectParagon: () => void;
  pendingQueue: PendingMeldunek[];
  isOnline: boolean;
  isSyncingQueue: boolean;
  onSyncQueue: () => void;
  recentNotes: DriverNoteItem[];
  onDeleteNote?: (noteId: string) => void;
}

export function StartModesStep({
  onSelectWz,
  onSelectInvoice,
  onSelectParagon,
  pendingQueue,
  isOnline,
  isSyncingQueue,
  onSyncQueue,
  recentNotes,
  onDeleteNote,
}: StartModesStepProps) {
  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-6">
      <div className="space-y-1 pt-1">
        <h2 className="text-[28px] leading-tight font-black text-slate-100">Co dziś zgłaszasz?</h2>
        <p className="text-base text-[#9fb3d1]">Wybierz jedną z 3 ścieżek — resztę zrobi AI</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <button
          type="button"
          onClick={onSelectWz}
          className="min-h-[104px] rounded-3xl border-2 border-[#34d399]/60 bg-[#111b2e] hover:border-[#34d399] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
        >
          <span className="text-4xl shrink-0">📦</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-[#34d399]">Mam WZ</div>
            <p className="text-sm text-[#9fb3d1] mt-0.5 leading-snug">
              Zdjęcie kwitu (1 lub wiele stron) albo zgłoszenie głosem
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
            <div className="text-xl font-black text-[#38bdf8]">Faktura</div>
            <p className="text-sm text-[#9fb3d1] mt-0.5 leading-snug">
              Głosem na KSeF albo zdjęcie papierowej faktury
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
              Drobny wydatek gotówką lub kartą — zdjęcie lub głos
            </p>
          </div>
        </button>
      </div>

      {/* Karta kolejki offline tylko gdy są zaległe */}
      {pendingQueue.length > 0 && (
        <section className="rounded-3xl border border-[#fbbf24]/50 bg-amber-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-[#fbbf24]">
                {isOnline ? 'Oczekujące w telefonie' : 'Brak sieci'} · {pendingQueue.length} czekają
              </h3>
              <p className="text-xs text-amber-200/80">
                Wyślą się automatycznie po odzyskaniu zasięgu
              </p>
            </div>
            {isOnline && (
              <button
                type="button"
                disabled={isSyncingQueue}
                onClick={onSyncQueue}
                className="min-h-[44px] rounded-xl bg-[#fbbf24] text-slate-950 px-4 text-xs font-black shrink-0 active:scale-95 disabled:opacity-50"
              >
                {isSyncingQueue ? 'Wysyłam...' : 'Wyślij'}
              </button>
            )}
          </div>
          <div className="space-y-2">
            {pendingQueue.map(item => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#fbbf24]/30 bg-[#0B1220] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-amber-200 truncate">
                    {item.site_name} • {item.mode}
                  </div>
                  <div className="text-[11px] text-amber-300/80 truncate">
                    {item.image_blobs.length > 0
                      ? `${item.image_blobs.length} str.`
                      : item.raw_text || 'Nagranie audio'}
                    {item.error_msg ? ` • ${item.error_msg}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-black px-2 py-1 rounded-full bg-[#fbbf24]/20 text-amber-200 shrink-0">
                  {item.status === 'SYNCING' ? 'Wysyła...' : 'Offline'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ostatnie meldunki (3–5) */}
      {recentNotes.length > 0 && (
        <section className="space-y-2.5 border-t border-[#33415c]/60 pt-4 pb-6">
          <h3 className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Ostatnie meldunki ({recentNotes.length})
          </h3>
          <div className="space-y-2">
            {recentNotes.map(n => {
              const isMatched = Boolean(n.matched_document_no);
              return (
                <div
                  key={n.id}
                  className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-100 truncate">
                      {n.site_hint || 'Brak budowy'} • {n.vendor_hint || 'Sklep ?'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                          isMatched
                            ? 'bg-[#34d399]/20 text-[#34d399] border border-[#34d399]/40'
                            : 'bg-[#fbbf24]/15 text-[#fbbf24] border border-[#fbbf24]/40'
                        }`}
                      >
                        {isMatched ? `Powiązano: ${n.matched_document_no}` : 'Czeka na WZ/FV'}
                      </span>
                      {onDeleteNote && (
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          title="Usuń meldunek"
                          className="rounded-full px-2 py-0.5 text-[10px] font-black text-rose-300 hover:bg-rose-500/20 border border-rose-500/30 transition"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#9fb3d1] line-clamp-1">{n.raw_text}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
