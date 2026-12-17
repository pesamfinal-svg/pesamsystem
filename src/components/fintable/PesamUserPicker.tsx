'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, Search, UserPlus } from 'lucide-react';
import type { PesamOsUserSummary } from '@/lib/fintable/types';

interface PesamUserPickerProps {
  users: PesamOsUserSummary[];
  existingUids?: Set<string>;
  selectedUid?: string | null;
  onSelectUser: (user: PesamOsUserSummary) => void;
  title?: string;
  actionLabel?: string;
  showDesktopBadge?: boolean;
  emptyMessage?: string;
}

export function PesamUserPicker({
  users,
  existingUids,
  selectedUid,
  onSelectUser,
  title = 'Wybierz osobę z listy użytkowników PESAM',
  actionLabel = 'Wybierz',
  showDesktopBadge = false,
  emptyMessage = 'Brak użytkowników spełniających kryteria.',
}: PesamUserPickerProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q)
    );
  }, [users, query]);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5 text-blue-700" />
          {title}
        </div>
        <Link
          href="/dashboard/admin/users"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
        >
          Dodaj pracownika w PESAM
          <ExternalLink className="w-3 h-3" />
        </Link>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Szukaj po imieniu, nazwisku, e-mailu lub roli..."
          className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/25"
        />
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-3 text-xs text-slate-500 text-center space-y-1">
            <div>{emptyMessage}</div>
            <div>
              Nowe konta zakłada się wyłącznie w{' '}
              <Link
                href="/dashboard/admin/users"
                className="font-semibold text-blue-700 hover:underline"
              >
                Zarządzaniu Pracownikami
              </Link>
              .
            </div>
          </div>
        ) : (
          filtered.map((u) => {
            const alreadyInList = existingUids?.has(u.uid) ?? false;
            const isSelected = selectedUid === u.uid;
            return (
              <div
                key={u.uid}
                className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 truncate">
                      {u.displayName}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                      {u.roleName}
                    </span>
                    {u.isAdmin && (
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                        Admin OS
                      </span>
                    )}
                    {showDesktopBadge && u.hasDesktop && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        Ma pulpit
                      </span>
                    )}
                    {alreadyInList && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        <Check className="w-2.5 h-2.5" />
                        Dodany
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {u.email || u.uid}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={alreadyInList}
                  onClick={() => onSelectUser(u)}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    alreadyInList
                      ? 'bg-slate-100 text-slate-400 cursor-default'
                      : isSelected
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {alreadyInList ? 'Dodany' : actionLabel}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
