'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  Layers,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import type { DirectorMacroRecord } from '@/lib/fintable/types';

interface DirectorMacroBarProps {
  macros: DirectorMacroRecord[];
  activeMacroId: string | null; // null = Arkusz bazowy
  onSelectMacro: (macroId: string | null) => void;
  onOpenNewAssistant: (defaultTabGroup?: string) => void;
  onEditMacro: (macro: DirectorMacroRecord, mode: 'ai' | 'form') => void;
  onTogglePin?: (macro: DirectorMacroRecord) => void;
  onDeleteMacro?: (macro: DirectorMacroRecord) => void;
}

interface TabGroupBucket {
  groupName: string;
  macros: DirectorMacroRecord[];
  directMacros: DirectorMacroRecord[];
  subGroups: Array<{ subName: string; macros: DirectorMacroRecord[] }>;
}

export function DirectorMacroBar({
  macros,
  activeMacroId,
  onSelectMacro,
  onOpenNewAssistant,
  onEditMacro,
  onTogglePin,
  onDeleteMacro,
}: DirectorMacroBarProps) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openSubGroup, setOpenSubGroup] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openGroup) return;
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
        setOpenSubGroup(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenGroup(null);
        setOpenSubGroup(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openGroup]);

  const pinned = useMemo(
    () =>
      macros
        .filter((m) => m.pinned)
        .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0)),
    [macros]
  );

  const { groupedTabs, ungroupedMacros } = useMemo(() => {
    const groupMap = new Map<string, DirectorMacroRecord[]>();
    const ungrouped: DirectorMacroRecord[] = [];

    for (const m of pinned) {
      const grp = (m.tabGroup || '').trim();
      if (!grp) {
        ungrouped.push(m);
      } else {
        const list = groupMap.get(grp) ?? [];
        list.push(m);
        groupMap.set(grp, list);
      }
    }

    const tabs: TabGroupBucket[] = Array.from(groupMap.entries()).map(
      ([groupName, list]) => {
        const directMacros: DirectorMacroRecord[] = [];
        const subMap = new Map<string, DirectorMacroRecord[]>();

        for (const m of list) {
          const sub = (m.subGroup || '').trim();
          if (!sub) {
            directMacros.push(m);
          } else {
            const subList = subMap.get(sub) ?? [];
            subList.push(m);
            subMap.set(sub, subList);
          }
        }

        return {
          groupName,
          macros: list,
          directMacros,
          subGroups: Array.from(subMap.entries()).map(([subName, subList]) => ({
            subName,
            macros: subList,
          })),
        };
      }
    );

    return { groupedTabs: tabs, ungroupedMacros: ungrouped };
  }, [pinned]);

  const renderMacroMenuItem = (m: DirectorMacroRecord) => {
    const isActive = activeMacroId === m.id;
    return (
      <div
        key={m.id}
        role="menuitem"
        onClick={() => {
          onSelectMacro(m.id);
          setOpenGroup(null);
          setOpenSubGroup(null);
        }}
        title={m.description || m.name}
        className={`group/item flex items-center gap-2.5 px-3 py-2 mx-1.5 rounded-lg text-[12px] transition cursor-pointer ${
          isActive
            ? 'bg-indigo-50 text-indigo-900 font-semibold'
            : 'text-slate-700 hover:bg-slate-100/90 font-medium'
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {isActive ? (
            <Check className="w-3.5 h-3.5 text-indigo-600" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-slate-400 group-hover/item:text-indigo-500" />
          )}
        </span>
        <span className="flex-1 truncate">{m.name}</span>
        <div className="flex items-center gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenGroup(null);
              setOpenSubGroup(null);
              onEditMacro(m, 'form');
            }}
            title="Edytuj makro"
            className="p-1 rounded hover:bg-slate-200/80 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
          </button>
          {onTogglePin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(m);
              }}
              title="Odepnij z zakładki"
              className="p-1 rounded hover:bg-slate-200/80 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <PinOff className="w-3 h-3" />
            </button>
          )}
          {onDeleteMacro && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenGroup(null);
                setOpenSubGroup(null);
                onDeleteMacro(m);
              }}
              title="Usuń makro"
              className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={barRef}
      className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 bg-slate-100/90 border-b border-slate-200 relative"
    >
      <button
        type="button"
        onClick={() => {
          setOpenGroup(null);
          setOpenSubGroup(null);
          onSelectMacro(null);
        }}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
          activeMacroId === null
            ? 'bg-white text-slate-900 border-slate-300 shadow-2xs'
            : 'bg-transparent text-slate-600 border-transparent hover:bg-white/60'
        }`}
      >
        <Table2 className="w-3.5 h-3.5 text-slate-500" />
        Arkusz bazowy
      </button>

      {/* Ogólne zakładki z menu w stylu Chrome */}
      {groupedTabs.map((bucket) => {
        const isOpen = openGroup === bucket.groupName;
        const activeInside = bucket.macros.find((m) => m.id === activeMacroId);

        return (
          <div key={bucket.groupName} className="relative">
            <button
              type="button"
              onClick={() => {
                if (isOpen) {
                  setOpenGroup(null);
                  setOpenSubGroup(null);
                } else {
                  setOpenGroup(bucket.groupName);
                  setOpenSubGroup(null);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                activeInside
                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                  : isOpen
                  ? 'bg-white text-slate-900 border-slate-300 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
              }`}
            >
              <Layers
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeInside ? 'text-indigo-200' : 'text-indigo-500'
                }`}
              />
              <span>{bucket.groupName}</span>
              {activeInside && (
                <span className="text-[10px] font-semibold opacity-90 max-w-[110px] truncate">
                  · {activeInside.name}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                  isOpen ? 'rotate-180' : ''
                } ${activeInside ? 'text-indigo-200' : 'text-slate-400'}`}
              />
            </button>

            {isOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1.5 z-50 min-w-[250px] max-w-[310px] rounded-2xl border border-slate-200/90 bg-white py-1.5 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)]"
              >
                {bucket.subGroups.map((sg) => {
                  const subOpen = openSubGroup === sg.subName;
                  const subActive = sg.macros.some((m) => m.id === activeMacroId);
                  return (
                    <div
                      key={sg.subName}
                      className="relative"
                      onMouseEnter={() => setOpenSubGroup(sg.subName)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSubGroup((prev) =>
                            prev === sg.subName ? null : sg.subName
                          )
                        }
                        className={`w-[calc(100%-12px)] mx-1.5 px-3 py-2 rounded-lg flex items-center gap-2.5 text-[12px] transition cursor-pointer ${
                          subOpen || subActive
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'text-slate-700 hover:bg-slate-100/90 font-medium'
                        }`}
                      >
                        <Folder className="w-4 h-4 text-slate-500 shrink-0" />
                        <span className="flex-1 text-left truncate">
                          {sg.subName}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>

                      {subOpen && (
                        <div
                          role="menu"
                          className="absolute top-0 left-full ml-1.5 z-50 min-w-[230px] max-w-[290px] rounded-2xl border border-slate-200/90 bg-white py-1.5 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)]"
                        >
                          {sg.macros.map((m) => renderMacroMenuItem(m))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {bucket.directMacros.map((m) => (
                  <div
                    key={m.id}
                    onMouseEnter={() => setOpenSubGroup(null)}
                  >
                    {renderMacroMenuItem(m)}
                  </div>
                ))}

                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenGroup(null);
                    setOpenSubGroup(null);
                    onOpenNewAssistant(bucket.groupName);
                  }}
                  className="w-[calc(100%-12px)] mx-1.5 px-3 py-1.5 rounded-lg flex items-center gap-2 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50/80 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Dodaj makro do „{bucket.groupName}”
                  </span>
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Pojedyncze makra bez przypisanej zakładki ogólnej (kompatybilność wsteczna) */}
      {ungroupedMacros.map((m) => {
        const active = activeMacroId === m.id;
        return (
          <div
            key={m.id}
            className={`group inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-bold border transition ${
              active
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectMacro(m.id)}
              className="inline-flex items-center gap-1 cursor-pointer max-w-[180px]"
              title={m.description || m.name}
            >
              <Sparkles
                className={`w-3 h-3 shrink-0 ${
                  active ? 'text-indigo-200' : 'text-indigo-500'
                }`}
              />
              <span className="truncate">{m.name}</span>
            </button>
            <button
              type="button"
              onClick={() => onEditMacro(m, 'form')}
              title="Edytuj makro (formularz / AI)"
              className={`p-0.5 rounded cursor-pointer ${
                active
                  ? 'hover:bg-indigo-500 text-indigo-100'
                  : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            {onTogglePin && (
              <button
                type="button"
                onClick={() => onTogglePin(m)}
                title={m.pinned ? 'Odepnij zakładkę' : 'Przypnij zakładkę'}
                className={`p-0.5 rounded cursor-pointer ${
                  active
                    ? 'hover:bg-indigo-500 text-indigo-100'
                    : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
                }`}
              >
                {m.pinned ? (
                  <PinOff className="w-3 h-3" />
                ) : (
                  <Pin className="w-3 h-3" />
                )}
              </button>
            )}
            {onDeleteMacro && active && (
              <button
                type="button"
                onClick={() => onDeleteMacro(m)}
                title="Usuń makro"
                className="p-0.5 rounded hover:bg-rose-500 text-indigo-100 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => onOpenNewAssistant()}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-indigo-400 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer ml-auto"
      >
        <Plus className="w-3.5 h-3.5" />
        Nowe makro AI
      </button>
    </div>
  );
}
