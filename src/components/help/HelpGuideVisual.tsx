'use client';
import React from 'react';
import type { HelpVisualId } from '@/lib/help/pesamHelpManual';

function Pin({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white ring-2 ring-white shadow-sm shrink-0 ${className ?? ''}`}
    >
      {n}
    </span>
  );
}

export function HelpGuideVisual({ visualId }: { visualId: HelpVisualId }) {
  if (visualId === 'ocr-upload-site') {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
        <div className="flex items-center justify-between bg-slate-900 px-2.5 py-1.5 text-white">
          <span className="font-bold tracking-wide">QDŁATY <span className="rounded bg-indigo-500 px-1 text-[9px]">OS</span></span>
          <span className="text-slate-300">Analizator Fiszek OCR</span>
          <span className="rounded bg-blue-600 px-1.5 py-0.5 font-semibold">Wgraj PDF / skan</span>
        </div>
        <div className="p-2 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 rounded bg-white border border-slate-200 px-2 py-1.5">
            <span className="relative inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-700">
              Budowa: rozpoznaj auto ▾
              <Pin n={1} className="-ml-0.5" />
            </span>
            <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">
              ☐ Podpis fizyczny
            </span>
            <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-indigo-800 font-semibold">
              Wklej zrzut
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-amber-950">
            <span className="font-medium">
              Wykryto <strong>„TC”</strong> (Komentarz) → przypisać budowę?
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-emerald-700 px-1.5 py-0.5 font-semibold text-white">
              Tak, dodaj alias
              <Pin n={2} />
            </span>
          </div>
          <div className="grid grid-cols-[90px_1fr] gap-1.5">
            <div className="space-y-1">
              <div className="rounded bg-blue-600 px-1.5 py-1 font-semibold text-white">Pozycje</div>
              <div className="rounded bg-emerald-600 px-1.5 py-1 font-semibold text-white">Matematyka</div>
              <div className="flex items-center justify-between rounded bg-amber-500 px-1.5 py-1 font-semibold text-white">
                Metadane <Pin n={3} className="h-4 w-4 text-[9px]" />
              </div>
              <div className="rounded bg-violet-700 px-1.5 py-1 font-semibold text-white">Lupa AI</div>
            </div>
            <div className="rounded border border-slate-200 bg-white p-2 text-slate-600 flex flex-col justify-between">
              <div className="font-semibold text-slate-900">Fiszka: Pozycje</div>
              <div className="h-1.5 w-3/4 rounded bg-slate-200" />
              <div className="h-1.5 w-1/2 rounded bg-slate-200" />
              <div className="text-[9px] font-bold text-emerald-700">SPÓJNY MATEMATYCZNIE</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (visualId === 'lupa-template') {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
        <div className="flex items-center justify-between bg-violet-800 px-2.5 py-1.5 text-white">
          <span className="font-bold">Lupa AI (Fiszka lub Pełny Modal)</span>
          <span className="rounded bg-white/20 px-1.5 py-0.5">Szukaj na skanie</span>
        </div>
        <div className="p-2 space-y-1.5">
          <div className="rounded border border-slate-200 bg-white p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <div className="flex-1 rounded border border-violet-300 bg-violet-50 px-2 py-1 text-slate-800 font-mono">
                Komentarz : TC
              </div>
              <Pin n={1} />
            </div>
            <div className="flex flex-wrap gap-1">
              <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-medium text-slate-700">
                Komentarz / budowa
              </span>
              <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-medium text-slate-700">
                Fizyczne podpisy
              </span>
            </div>
          </div>
          <div className="rounded border border-slate-300 bg-slate-50 p-2 space-y-1.5">
            <div className="font-semibold text-slate-800">Co możesz zrobić z tym wycinkiem:</div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 font-semibold text-white">
                + Dopisz do wzorca (auto)
                <Pin n={2} className="h-4 w-4 text-[9px]" />
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-100 px-2 py-1 font-semibold text-amber-950">
                Przypisz budowę / alias
                <Pin n={3} className="h-4 w-4 text-[9px]" />
              </span>
              <span className="rounded border border-violet-300 bg-white px-2 py-1 font-semibold text-violet-800">
                Zapisz CUT
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (visualId === 'metadane-wzorzec') {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
        <div className="flex items-center justify-between bg-amber-600 px-2.5 py-1.5 text-white">
          <span className="font-bold">Fiszka: Metadane · WZ · JSON</span>
          <Pin n={1} className="h-4 w-4 text-[9px]" />
        </div>
        <div className="p-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded border border-slate-200 bg-white p-1.5">
              <div className="text-[9px] font-bold text-amber-700">SPRZEDAWCA</div>
              <div className="font-semibold text-slate-800 truncate">Ogrodnik Ruciak Sp.J.</div>
            </div>
            <div className="rounded border border-slate-200 bg-white p-1.5">
              <div className="text-[9px] font-bold text-slate-500">NABYWCA</div>
              <div className="font-semibold text-slate-800 truncate">PESAM Sp. z o.o.</div>
            </div>
          </div>
          <div className="flex items-center justify-between rounded border border-emerald-300 bg-emerald-50 px-2 py-1.5">
            <span className="text-emerald-950 font-semibold">Dodatkowe pola z Lupy AI (1) — odczyt flash-lite</span>
            <Pin n={2} className="h-4 w-4 text-[9px]" />
          </div>
          <div className="flex items-center justify-between rounded border border-slate-200 bg-white px-2 py-1.5">
            <span className="font-mono text-slate-700">Wzorzec JSON kontrahenta</span>
            <span className="inline-flex items-center gap-1 rounded bg-blue-700 px-1.5 py-0.5 font-semibold text-white">
              Zapisz wzorzec w Firestore
              <Pin n={3} className="h-4 w-4 text-[9px]" />
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (visualId === 'budowy-aliasy') {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
        <div className="flex items-center justify-between bg-slate-900 px-2.5 py-1.5 text-white">
          <span className="font-bold">QDŁATY OS · Słownik Budów i Aliasów</span>
          <Pin n={1} className="h-4 w-4 text-[9px]" />
        </div>
        <div className="p-2 space-y-1.5">
          <div className="rounded border border-slate-200 bg-white p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900">Tuwima Centrala</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                Aktywna
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 font-mono font-semibold text-indigo-900">
                TC ×
              </span>
              <span className="rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 font-mono font-semibold text-indigo-900">
                TUWIMA ×
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-dashed border-slate-400 px-1.5 py-0.5 text-slate-600">
                + Dodaj alias
                <Pin n={2} className="h-4 w-4 text-[9px]" />
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between rounded border border-blue-200 bg-blue-50 px-2 py-1 text-blue-900">
            <span>Aliasy scalają się automatycznie z chmurą Firestore</span>
            <Pin n={3} className="h-4 w-4 text-[9px]" />
          </div>
        </div>
      </div>
    );
  }

  if (visualId === 'obieg-podpisy') {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
        <div className="flex items-center justify-between bg-slate-900 px-2.5 py-1.5 text-white">
          <span className="font-bold">WZP/1621/2026/D · Oczekuje na podpis</span>
          <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 font-semibold">
            Podpisz odbiór
            <Pin n={1} className="h-4 w-4 text-[9px]" />
          </span>
        </div>
        <div className="p-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-white border border-slate-300 px-2 py-0.5 text-slate-700">
              Obieg i decyzje
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 font-semibold text-white">
              Pozycje (5)
              <Pin n={2} className="h-4 w-4 text-[9px]" />
            </span>
            <span className="rounded bg-white border border-slate-300 px-2 py-0.5 text-slate-700">
              OCR i JSON
            </span>
          </div>
          <div className="flex items-center justify-between rounded border border-pink-300 bg-pink-50 px-2 py-1.5 text-pink-950 font-semibold">
            <span>Centrum Akceptacji (górny pasek PESAM)</span>
            <Pin n={3} className="h-4 w-4 text-[9px]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden text-[10px] shadow-xs">
      <div className="grid grid-cols-[108px_1fr] min-h-[126px]">
        <div className="bg-slate-900 p-2 text-slate-200 space-y-1">
          <div className="flex items-center justify-between font-bold text-blue-400 pb-0.5">
            <span>PESAM</span>
            <Pin n={1} className="h-4 w-4 text-[9px]" />
          </div>
          <div className="rounded bg-white/10 px-1.5 py-0.5">Pulpit</div>
          <div className="rounded bg-blue-600/80 px-1.5 py-0.5 font-semibold text-white">Biuro / OCR</div>
          <div className="px-1.5 py-0.5 text-slate-300">Sklep / Zamów.</div>
          <div className="px-1.5 py-0.5 text-slate-300">Budowy</div>
          <div className="px-1.5 py-0.5 text-slate-300">Protokoły</div>
        </div>
        <div className="p-2 flex flex-col justify-between bg-white">
          <div className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1">
            <span className="font-semibold text-slate-800">Pulpit roboczy</span>
            <span className="inline-flex items-center gap-1 rounded bg-pink-100 px-1.5 py-0.5 font-semibold text-pink-800">
              Akceptacje
              <Pin n={2} className="h-4 w-4 text-[9px]" />
            </span>
          </div>
          <div className="space-y-1 text-slate-600">
            <div className="h-1.5 w-4/5 rounded bg-slate-200" />
            <div className="h-1.5 w-2/3 rounded bg-slate-200" />
          </div>
          <div className="flex justify-end">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-2 py-0.5 font-bold text-white shadow">
              ? Pomoc
              <Pin n={3} className="h-4 w-4 text-[9px]" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
