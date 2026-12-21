'use client';

import React, { useMemo, useState } from 'react';
import { Check, Layers, Plus, Search, Settings2, Sparkles, X } from 'lucide-react';
import {
  BUILTIN_WIDGET_CATALOG,
  OS_DOMAIN_META,
  isWidgetAllowedForOperator,
} from '@/lib/fintable/osDesktopEngine';
import type {
  OperatorPermissions,
  OsDesktopDomainCategory,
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

type PickerTab = 'ALL' | OsDesktopDomainCategory | 'AI_FN';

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
  const [activeTab, setActiveTab] = useState<PickerTab>('ALL');

  const allowedCatalog = useMemo(
    () =>
      BUILTIN_WIDGET_CATALOG.filter((item) => {
        if (item.kind === 'APP_ANDROID_APK') return false;
        return isWidgetAllowedForOperator(item.kind, permissions, isAdmin, visibleTabs);
      }),
    [permissions, isAdmin, visibleTabs]
  );

  const q = query.trim().toLowerCase();
  const match = (title: string, desc: string, purpose?: string) =>
    !q ||
    title.toLowerCase().includes(q) ||
    desc.toLowerCase().includes(q) ||
    (purpose || '').toLowerCase().includes(q);

  const domainOrder: OsDesktopDomainCategory[] = [
    'INGEST',
    'DOCUMENTS',
    'SITES',
    'ANALYTICS',
    'SYSTEM_CONFIG',
    'MESSENGER',
    'STAFF_AND_SETTINGS',
  ];

  const fnItems =
    activeTab === 'ALL' || activeTab === 'AI_FN'
      ? savedFunctions.filter((fn) => match(fn.name, fn.summary))
      : [];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1050] bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Dodaj kafelek na pulpit: <span className="text-blue-700">{pageName}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Klocki są pogrupowane według celu dla człowieka. Widżety oznaczone jako konfigurowalne możesz dodać wielokrotnie (np. osobno dla różnych budów).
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

        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Szukaj po nazwie, celu (np. utknięte zadania, budowy, rules, raport)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-400'
              }`}
            >
              Wszystkie
            </button>
            {domainOrder.map((domain) => (
              <button
                key={domain}
                type="button"
                onClick={() => setActiveTab(domain)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  activeTab === domain
                    ? 'bg-blue-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-blue-300'
                }`}
              >
                {OS_DOMAIN_META[domain].label}
              </button>
            ))}
            {savedFunctions.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('AI_FN')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                  activeTab === 'AI_FN'
                    ? 'bg-indigo-700 text-white'
                    : 'bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Funkcje AI ({savedFunctions.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {domainOrder
            .filter((d) => activeTab === 'ALL' || activeTab === d)
            .map((domain) => {
              const items = allowedCatalog.filter(
                (c) =>
                  c.domain === domain &&
                  match(c.defaultTitle, c.description, c.purposeLabel)
              );
              if (items.length === 0) return null;
              const dMeta = OS_DOMAIN_META[domain];
              return (
                <section key={domain} className="space-y-2.5">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                      {dMeta.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{dMeta.description}</div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {items.map((item) => {
                      const already = currentWidgetKinds.includes(item.kind);
                      const isDisabled = already && !item.allowMultipleInstances;
                      const hasConfig = Boolean(item.configurableFields?.length);
                      return (
                        <button
                          key={item.kind}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => onAddBuiltin(item.kind)}
                          className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                            isDisabled
                              ? 'border-emerald-200 bg-emerald-50/50 cursor-default'
                              : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/30 cursor-pointer'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-extrabold text-slate-900">
                                {item.defaultTitle}
                              </div>
                              <span className="shrink-0">
                                {isDisabled ? (
                                  <Check className="w-4 h-4 text-emerald-600" />
                                ) : item.allowMultipleInstances ? (
                                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                                ) : (
                                  <Plus className="w-4 h-4 text-slate-400" />
                                )}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 leading-snug">
                              {item.description}
                            </div>
                            <div className="text-[10px] text-slate-500 leading-snug pt-0.5">
                              <span className="font-bold text-slate-700">Cel:</span>{' '}
                              {item.purposeLabel}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-100">
                            {hasConfig ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                <Settings2 className="w-2.5 h-2.5" />
                                Konfigurowalny
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Moduł gotowy</span>
                            )}
                            {already && item.allowMultipleInstances ? (
                              <span className="text-[10px] font-bold text-blue-700">
                                + Kolejna kopia
                              </span>
                            ) : already ? (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                Na pulpicie
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}

          {fnItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                Zapisane funkcje i raporty AI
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
