'use client';

import React, { useMemo, useState } from 'react';
import { Check, Layers, Plus, Search, Sparkles, X } from 'lucide-react';
import {
  BUILTIN_WIDGET_CATALOG,
  isWidgetAllowedForOperator,
} from '@/lib/fintable/osDesktopEngine';
import type {
  OperatorPermissions,
  OsDesktopWidgetKind,
  OsVisibleTabs,
  WorkspaceFunction,
} from '@/lib/fintable/types';

interface OsBlockPickerModalProps {
  open: boolean;
  pageName: string;
  currentWidgetKinds: OsDesktopWidgetKind[];
  currentCustomFnIds: string[];
  permissions: OperatorPermissions;
  isAdmin: boolean;
  visibleTabs?: OsVisibleTabs;
  savedFunctions: WorkspaceFunction[];
  onClose: () => void;
  onAddBuiltin: (kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>) => void;
  onAddFunction: (fn: WorkspaceFunction, mode: 'ICON' | 'EXPANDED') => void;
}

export function OsBlockPickerModal({
  open,
  pageName,
  currentWidgetKinds,
  currentCustomFnIds,
  permissions,
  isAdmin,
  visibleTabs,
  savedFunctions,
  onClose,
  onAddBuiltin,
  onAddFunction,
}: OsBlockPickerModalProps) {
  const [query, setQuery] = useState('');

  const allowedCatalog = useMemo(
    () =>
      BUILTIN_WIDGET_CATALOG.filter((item) => {
        if (item.kind === 'APP_ANDROID_APK') return false; // Przeniesione do menu użytkownika
        return isWidgetAllowedForOperator(item.kind, permissions, isAdmin, visibleTabs);
      }),
    [permissions, isAdmin, visibleTabs]
  );

  const q = query.trim().toLowerCase();
  const match = (title: string, desc: string) =>
    !q || title.toLowerCase().includes(q) || desc.toLowerCase().includes(q);

  const heroItems = allowedCatalog.filter(
    (c) => c.tier === 'HERO' && match(c.defaultTitle, c.description)
  );
  const appItems = allowedCatalog.filter(
    (c) => c.category === 'APP' && match(c.defaultTitle, c.description)
  );
  const widgetItems = allowedCatalog.filter(
    (c) => c.category === 'WIDGET' && c.tier !== 'HERO' && match(c.defaultTitle, c.description)
  );
  const fnItems = savedFunctions.filter((fn) => match(fn.name, fn.summary));

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1050] bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Dodaj klocek na pulpit: <span className="text-blue-700">{pageName}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Widzisz wyłącznie moduły, widżety i funkcje AI zgodne z Twoimi uprawnieniami.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Szukaj modułu, wykresu, kolejki lub zapisanej funkcji AI..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {heroItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
                Szybka akcja i kolejki na żywo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {heroItems.map((item) => {
                  const already = currentWidgetKinds.includes(item.kind);
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      disabled={already}
                      onClick={() => onAddBuiltin(item.kind)}
                      className={`text-left rounded-xl border p-3 transition flex items-start justify-between gap-2 ${
                        already
                          ? 'border-emerald-200 bg-emerald-50/50 cursor-default'
                          : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">{item.defaultTitle}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                      </div>
                      <span className="shrink-0 mt-0.5">
                        {already ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Plus className="w-4 h-4 text-blue-600" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {appItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Moduły operacyjne i kartoteki
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {appItems.map((item) => {
                  const already = currentWidgetKinds.includes(item.kind);
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      disabled={already}
                      onClick={() => onAddBuiltin(item.kind)}
                      className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                        already
                          ? 'border-emerald-200 bg-emerald-50/50 cursor-default'
                          : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900">{item.defaultTitle}</div>
                        {already ? (
                          <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                            Na ekranie
                          </span>
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">
                        {item.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {widgetItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Widżety analityczne i listy na żywo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {widgetItems.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onAddBuiltin(item.kind)}
                    className="text-left rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/40 p-3 transition cursor-pointer flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-slate-900">{item.defaultTitle}</div>
                      <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug">
                      {item.description}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {fnItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                Zapisane funkcje i raporty AI (0 zł ponowne uruchomienie)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {fnItems.map((fn) => {
                  const pinned = currentCustomFnIds.includes(fn.id);
                  return (
                    <div
                      key={fn.id}
                      className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate">{fn.name}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                          {fn.summary}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onAddFunction(fn, 'EXPANDED')}
                          className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {pinned ? 'Dodaj jako okno' : '+ Jako okno na żywo'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddFunction(fn, 'ICON')}
                          className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-semibold cursor-pointer"
                        >
                          + Jako skrót
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
