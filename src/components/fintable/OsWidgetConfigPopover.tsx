'use client';

import React, { useState } from 'react';
import { Settings2, X } from 'lucide-react';
import { BUILTIN_WIDGET_CATALOG } from '@/lib/fintable/osDesktopEngine';
import type {
  ConstructionSite,
  DocumentType,
  OsDesktopWidgetConfig,
  OsWidgetInstanceSettings,
} from '@/lib/fintable/types';

interface OsWidgetConfigPopoverProps {
  widget: OsDesktopWidgetConfig;
  constructionSites: ConstructionSite[];
  onSave: (patch: { title: string; settings: OsWidgetInstanceSettings }) => void;
}

const DOC_TYPE_OPTIONS: Array<{ value: DocumentType; label: string }> = [
  { value: 'WZ', label: 'WZ' },
  { value: 'FAKTURA_VAT', label: 'Faktura VAT' },
  { value: 'FAKTURA_ZALICZKOWA', label: 'Zaliczkowa' },
  { value: 'PARAGON', label: 'Paragon' },
  { value: 'KOREKTA', label: 'Korekta' },
];

export function OsWidgetConfigPopover({
  widget,
  constructionSites,
  onSave,
}: OsWidgetConfigPopoverProps) {
  const [open, setOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(widget.title);
  const [settingsDraft, setSettingsDraft] = useState<OsWidgetInstanceSettings>(
    widget.settings ?? {}
  );

  const catalogMeta =
    widget.kind !== 'CUSTOM_FUNCTION'
      ? BUILTIN_WIDGET_CATALOG.find((c) => c.kind === widget.kind)
      : undefined;
  const fields = catalogMeta?.configurableFields ?? [];

  const handleOpen = () => {
    setTitleDraft(widget.title);
    setSettingsDraft(widget.settings ?? {});
    setOpen((v) => !v);
  };

  const toggleDocType = (dt: DocumentType) => {
    const cur = settingsDraft.docTypes ?? [];
    const next = cur.includes(dt) ? cur.filter((x) => x !== dt) : [...cur, dt];
    setSettingsDraft((prev) => ({
      ...prev,
      docTypes: next.length > 0 ? next : undefined,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      title: titleDraft.trim() || widget.title,
      settings: settingsDraft,
    });
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleOpen}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition cursor-pointer whitespace-nowrap ${
          open
            ? 'border-blue-600 bg-blue-600 text-white'
            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700'
        }`}
        title="Konfiguruj parametry tego kafelka"
      >
        <Settings2 className="w-3 h-3" />
        Konfiguruj
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[1040] bg-slate-900/20 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h4 className="text-xs font-extrabold text-slate-900 truncate">
                  Konfiguracja kafelka
                </h4>
                {catalogMeta?.purposeLabel && (
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Cel: {catalogMeta.purposeLabel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-700">Własny tytuł</span>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </label>

              {fields.includes('datePreset') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Okres danych</span>
                  <select
                    value={settingsDraft.datePreset || 'ALL'}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        datePreset: e.target.value as OsWidgetInstanceSettings['datePreset'],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ALL">Cała historia</option>
                    <option value="TODAY">Dzisiaj</option>
                    <option value="LAST_7_DAYS">Ostatnie 7 dni</option>
                    <option value="THIS_MONTH">Ten miesiąc</option>
                  </select>
                </label>
              )}

              {fields.includes('siteFilter') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Budowa</span>
                  <select
                    value={settingsDraft.siteFilter || 'ALL'}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        siteFilter: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ALL">Wszystkie budowy</option>
                    <option value="UNASSIGNED">Tylko nieprzypisane</option>
                    {constructionSites.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {fields.includes('sourceFilter') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Kanał / źródło</span>
                  <select
                    value={settingsDraft.sourceFilter || 'ALL'}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        sourceFilter: e.target.value as OsWidgetInstanceSettings['sourceFilter'],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ALL">Wszystkie (Android + Web)</option>
                    <option value="ANDROID">Tylko z telefonu (Android)</option>
                    <option value="WEB">Tylko wgrane przez Biuro (Web)</option>
                  </select>
                </label>
              )}

              {fields.includes('groupBy') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Domyślna segregacja / grupowanie
                  </span>
                  <select
                    value={settingsDraft.groupBy || 'NONE'}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        groupBy: e.target.value as OsWidgetInstanceSettings['groupBy'],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="NONE">Płaska lista</option>
                    <option value="SITE">Według budów</option>
                    <option value="DOC_TYPE">Według typów dokumentów</option>
                    <option value="CONTRACTOR">Według kontrahentów</option>
                    <option value="MONTH">Według miesięcy</option>
                    <option value="WORKFLOW_STATUS">Według statusu obiegu</option>
                  </select>
                </label>
              )}

              {fields.includes('staleThresholdMinutes') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Próg alarmowy utkniętego zadania (minuty)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={settingsDraft.staleThresholdMinutes ?? 15}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        staleThresholdMinutes: Math.max(1, Number(e.target.value) || 15),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
              )}

              {fields.includes('docTypes') && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-700">
                    Typy dokumentów (brak zaznaczenia = wszystkie)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DOC_TYPE_OPTIONS.map((opt) => {
                      const active = Boolean(settingsDraft.docTypes?.includes(opt.value));
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleDocType(opt.value)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSettingsDraft({});
                  setTitleDraft(catalogMeta?.defaultTitle ?? widget.title);
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Resetuj filtry
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                >
                  Zastosuj
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
