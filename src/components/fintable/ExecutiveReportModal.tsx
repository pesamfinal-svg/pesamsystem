'use client';

import React, { useEffect, useState } from 'react';
import { Bot, Loader2, Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import type { GeneratedExecutiveReport } from '@/lib/fintable/types';

interface ExecutiveReportModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  reports: GeneratedExecutiveReport[];
  generating?: boolean;
  onGenerate?: () => void;
  onClose: () => void;
  getAuthToken?: () => Promise<string | null>;
}

export function ExecutiveReportModal({
  open,
  title,
  subtitle,
  reports,
  generating = false,
  onGenerate,
  onClose,
  getAuthToken,
}: ExecutiveReportModalProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isFullscreen
            ? 'fixed inset-2 rounded-2xl'
            : 'w-full max-w-5xl max-h-[90vh] rounded-2xl'
        }`}
      >
        {/* Top bar */}
        <header className="shrink-0 px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-purple-100 border border-purple-200 text-purple-700 shrink-0">
              <Bot className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onGenerate && (
              <button
                type="button"
                disabled={generating}
                onClick={onGenerate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {generating ? 'Analizuję dane…' : 'Generuj / Odśwież raport AI'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Mniejsze okno' : 'Pełny ekran'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Zamknij i wróć do arkusza
            </button>
          </div>
        </header>

        {/* Scrollable report body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 bg-slate-50/40">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
              <Bot className="w-8 h-8 text-purple-300 mx-auto" />
              <div className="text-xs text-slate-600">
                Brak wygenerowanego raportu AI dla wybranego pakietu.
              </div>
              {onGenerate && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={onGenerate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Generuj raport AI teraz
                </button>
              )}
            </div>
          ) : (
            reports.map((ar) => (
              <div
                key={ar.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <ExecutiveReportRenderer
                  report={ar}
                  getAuthToken={getAuthToken}
                  onClose={onClose}
                />
              </div>
            ))
          )}
        </div>

        {/* Footer reminder */}
        <footer className="shrink-0 px-4 py-2 border-t border-slate-200 bg-white flex items-center justify-between text-[11px] text-slate-500">
          <span>Twój arkusz Excel pod spodem zachował wszystkie filtry i niezapisane edycje.</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
            ESC — zamknij
          </span>
        </footer>
      </div>
    </div>
  );
}
