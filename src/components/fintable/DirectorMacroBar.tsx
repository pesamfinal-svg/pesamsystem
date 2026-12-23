'use client';

import React from 'react';
import { Pencil, Pin, PinOff, Plus, Sparkles, Table2, Trash2 } from 'lucide-react';
import type { DirectorMacroRecord } from '@/lib/fintable/types';

interface DirectorMacroBarProps {
  macros: DirectorMacroRecord[];
  activeMacroId: string | null; // null = Arkusz bazowy
  onSelectMacro: (macroId: string | null) => void;
  onOpenNewAssistant: () => void;
  onEditMacro: (macro: DirectorMacroRecord, mode: 'ai' | 'form') => void;
  onTogglePin?: (macro: DirectorMacroRecord) => void;
  onDeleteMacro?: (macro: DirectorMacroRecord) => void;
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
  const pinned = macros
    .filter((m) => m.pinned)
    .sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0));

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 bg-slate-100/90 border-b border-slate-200">
      <button
        type="button"
        onClick={() => onSelectMacro(null)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
          activeMacroId === null
            ? 'bg-white text-slate-900 border-slate-300 shadow-2xs'
            : 'bg-transparent text-slate-600 border-transparent hover:bg-white/60'
        }`}
      >
        <Table2 className="w-3.5 h-3.5 text-slate-500" />
        Arkusz bazowy
      </button>

      {pinned.map((m) => {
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
              <Sparkles className={`w-3 h-3 shrink-0 ${active ? 'text-indigo-200' : 'text-indigo-500'}`} />
              <span className="truncate">{m.name}</span>
            </button>
            <button
              type="button"
              onClick={() => onEditMacro(m, 'form')}
              title="Edytuj makro (formularz / AI)"
              className={`p-0.5 rounded cursor-pointer ${
                active ? 'hover:bg-indigo-500 text-indigo-100' : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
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
                  active ? 'hover:bg-indigo-500 text-indigo-100' : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
                }`}
              >
                {m.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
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
        onClick={onOpenNewAssistant}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-indigo-400 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer ml-auto"
      >
        <Plus className="w-3.5 h-3.5" />
        Nowe makro AI
      </button>
    </div>
  );
}
