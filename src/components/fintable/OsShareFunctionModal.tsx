'use client';

import React, { useEffect, useState } from 'react';
import { Share2, Users, X } from 'lucide-react';
import type {
  OperatorRole,
  PesamOsUserSummary,
  WorkspaceFunction,
} from '@/lib/fintable/types';

interface OsShareFunctionModalProps {
  fn: WorkspaceFunction | null;
  pesamUsers: PesamOsUserSummary[];
  isAdmin: boolean;
  isSaving?: boolean;
  onClose: () => void;
  onConfirmShare: (
    updatedFn: WorkspaceFunction,
    pinForUids?: string[]
  ) => Promise<void> | void;
}

const ROLE_OPTIONS: { role: OperatorRole; label: string }[] = [
  { role: 'SZEF', label: 'Szef / Właściciel' },
  { role: 'BIURO', label: 'Biuro / Księgowość' },
  { role: 'KIEROWNIK', label: 'Kierownik budowy' },
  { role: 'ZAOPATRZENIE', label: 'Zaopatrzenie / Magazyn' },
  { role: 'PRACOWNIK', label: 'Pracownik' },
];

export function OsShareFunctionModal({
  fn,
  pesamUsers,
  isAdmin,
  isSaving = false,
  onClose,
  onConfirmShare,
}: OsShareFunctionModalProps) {
  const [scope, setScope] = useState<'PERSONAL' | 'SHARED'>('PERSONAL');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<OperatorRole[]>([]);
  const [pinOnDesktop, setPinOnDesktop] = useState<boolean>(false);

  useEffect(() => {
    if (!fn) return;
    setScope(fn.scope);
    setSelectedUids(fn.sharedWithUids ?? []);
    setSelectedRoles(fn.sharedWithRoles ?? []);
    setPinOnDesktop(false);
  }, [fn]);

  if (!fn) return null;

  const toggleUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const toggleRole = (role: OperatorRole) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]
    );
  };

  const handleSubmit = async () => {
    const updated: WorkspaceFunction = {
      ...fn,
      scope,
      sharedWithUids: selectedUids,
      sharedWithRoles: selectedRoles,
      updatedAtIso: new Date().toISOString(),
    };
    const pinUids =
      isAdmin && pinOnDesktop
        ? scope === 'SHARED'
          ? pesamUsers.map((u) => u.uid)
          : Array.from(
              new Set([
                ...selectedUids,
                ...pesamUsers
                  .filter((u) => selectedRoles.includes(u.operatorRole))
                  .map((u) => u.uid),
              ])
            )
        : undefined;
    await onConfirmShare(updated, pinUids);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1100] bg-slate-950/55 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-900 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-blue-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">
                Udostępnij funkcję: {fn.name}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                Funkcja działa u innych osób za 0 zł AI na ich uprawnieniach.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-300 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          <div className="space-y-2">
            <div className="font-semibold text-slate-900">Widoczność funkcji</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('PERSONAL')}
                className={`text-left rounded-lg border p-2.5 transition-colors ${
                  scope === 'PERSONAL'
                    ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold">Wybrane osoby lub role</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Widzisz Ty oraz zaznaczeni poniżej współpracownicy.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setScope('SHARED')}
                className={`text-left rounded-lg border p-2.5 transition-colors ${
                  scope === 'SHARED'
                    ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold">Wszyscy w firmie</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Każdy zalogowany użytkownik zobaczy funkcję na liście zakładek.
                </div>
              </button>
            </div>
          </div>

          {scope === 'PERSONAL' && (
            <>
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-900">Udostępnij dla ról</div>
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_OPTIONS.map((r) => {
                    const active = selectedRoles.includes(r.role);
                    return (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => toggleRole(r.role)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Udostępnij konkretnym osobom</span>
                </div>
                {pesamUsers.length === 0 ? (
                  <div className="text-[11px] text-slate-500">
                    Brak załadowanej listy użytkowników PESAM.
                  </div>
                ) : (
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {pesamUsers.map((u) => (
                      <label
                        key={u.uid}
                        className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {u.displayName}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {u.roleName} · {u.email}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={selectedUids.includes(u.uid)}
                          onChange={() => toggleUid(u.uid)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-700"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {isAdmin && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-indigo-200 bg-indigo-50/60 cursor-pointer">
              <input
                type="checkbox"
                checked={pinOnDesktop}
                onChange={(e) => setPinOnDesktop(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
              />
              <div>
                <div className="font-semibold text-indigo-950">
                  Przypnij od razu jako ikonę na pulpicie wybranych osób
                </div>
                <div className="text-[11px] text-indigo-800 mt-0.5">
                  Po zapisie doda kafelek-skrót do ich pulpitu QDŁATY OS w chmurze.
                </div>
              </div>
            </label>
          )}
        </div>

        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSubmit()}
            className="px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-xs font-semibold text-white"
          >
            {isSaving ? 'Zapisywanie…' : 'Zapisz i udostępnij'}
          </button>
        </div>
      </div>
    </div>
  );
}
