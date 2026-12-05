'use client';

import React from 'react';
import { BottomCta } from './WizardShell';
import type { SubmittedSummary } from './types';

interface DoneStepProps {
  summary: SubmittedSummary;
  onNewReport: () => void;
}

export function DoneStep({ summary, onNewReport }: DoneStepProps) {
  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="rounded-3xl border border-[#34d399]/50 bg-[#111b2e] p-5 space-y-4 text-center">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#34d399]/20 border-2 border-[#34d399] flex items-center justify-center text-3xl text-[#34d399] font-black">
            ✓
          </div>
          <h1 className="text-[28px] leading-tight font-black text-[#34d399]">Wysłano do biura</h1>
          <p className="text-sm text-[#9fb3d1]">{summary.title}</p>

          <div className="text-left rounded-2xl bg-[#0B1220] border border-[#33415c] p-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#9fb3d1] font-bold">Data</span>
              <span className="font-black text-slate-100">{summary.date}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#9fb3d1] font-bold">Budowa</span>
              <span className="font-black text-slate-100 text-right">{summary.site}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#9fb3d1] font-bold">Sklep</span>
              <span className="font-black text-slate-100 text-right">{summary.vendor}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#9fb3d1] font-bold">Dokument</span>
              <span className="font-black text-slate-100 text-right">
                {summary.modeLabel}
                {summary.wzRef ? ` (${summary.wzRef})` : ''}
              </span>
            </div>
            <div className="border-t border-[#33415c] pt-2">
              <div className="text-xs text-[#9fb3d1] font-bold mb-0.5">Pozycje / szczegóły</div>
              <div className="font-bold text-slate-200">{summary.itemsText}</div>
            </div>
            {summary.extraNote && (
              <div className="border-t border-[#33415c] pt-2">
                <div className="text-xs text-[#9fb3d1] font-bold mb-0.5">Notatka</div>
                <div className="text-xs text-slate-300 italic">{summary.extraNote}</div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-xs text-[#9fb3d1] leading-relaxed">
          Bez sieci? Zapiszemy w telefonie i wyślemy same. Zdjęcia i nagranie nie przepadną.
        </div>
      </div>

      <BottomCta label="Kolejny meldunek" onClick={onNewReport} variant="emerald" />
    </main>
  );
}
