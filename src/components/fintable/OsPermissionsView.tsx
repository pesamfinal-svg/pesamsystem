'use client';

import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { BUILTIN_WIDGET_CATALOG, PERMISSION_DESCRIPTORS } from '@/lib/fintable/osDesktopEngine';
import type {
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsVisibleTabs,
  PesamOsUserSummary,
  SignaturePolicyConfig,
} from '@/lib/fintable/types';

interface OsPermissionsViewProps {
  signaturePolicy: SignaturePolicyConfig;
  onUpdateSignaturePolicy: (policy: SignaturePolicyConfig) => void;
  pesamUsers: PesamOsUserSummary[];
  operators: OperatorProfile[];
  targetOperator: OperatorProfile;
  onSelectTargetOperator: (operatorId: string) => void;
  targetPerms: OperatorPermissions;
  targetWidgets: OsDesktopWidgetConfig[];
  targetVisibleTabs: OsVisibleTabs;
  targetLocked: boolean;
  canManagePermissions: boolean;
  onUpdateUserPermissions: (operatorId: string, permissions: OperatorPermissions) => void;
  onToggleTargetWidgetKind: (
    operatorId: string,
    kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
    enabled: boolean
  ) => void;
  onUpdateUserVisibleTabs: (operatorId: string, visibleTabs: OsVisibleTabs) => void;
  onUpdateUserLocked: (operatorId: string, locked: boolean) => void;
  resetPersonalOnSave: boolean;
  onChangeResetPersonalOnSave: (val: boolean) => void;
  onSaveUserSettingsToCloud?: (operatorId: string) => Promise<void> | void;
  isSavingUserSettings?: boolean;
  roleLabels: Record<OperatorRole, string>;
}

export function OsPermissionsView({
  signaturePolicy,
  onUpdateSignaturePolicy,
  pesamUsers,
  operators,
  targetOperator,
  onSelectTargetOperator,
  targetPerms,
  targetWidgets,
  targetVisibleTabs,
  targetLocked,
  canManagePermissions,
  onUpdateUserPermissions,
  onToggleTargetWidgetKind,
  onUpdateUserVisibleTabs,
  onUpdateUserLocked,
  resetPersonalOnSave,
  onChangeResetPersonalOnSave,
  onSaveUserSettingsToCloud,
  isSavingUserSettings = false,
  roleLabels,
}: OsPermissionsViewProps) {
  const appItems = BUILTIN_WIDGET_CATALOG.filter((c) => c.category === 'APP');
  const widgetItems = BUILTIN_WIDGET_CATALOG.filter((c) => c.category === 'WIDGET');
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* Signature Policy Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Polityka rozpoznawania podpisów fizycznych
            </h3>
            <p className="text-xs text-slate-500">
              Globalne progi 3 stref pewności wektorowej (SVG / ICP) i automatycznego
              wersjonowania wzorców (v1 oryginał, v2, v3…).
            </p>
          </div>
          <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <div className="space-y-4">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800">
                Próg automatycznego dopasowania (Strefa zielona)
              </span>
              <span className="font-mono tabular-nums font-bold text-emerald-700">
                ≥ {signaturePolicy.autoApproveThreshold.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={0.98}
              step={0.01}
              value={signaturePolicy.autoApproveThreshold}
              onChange={(e) => {
                const nextAuto = Number(e.target.value);
                onUpdateSignaturePolicy({
                  ...signaturePolicy,
                  autoApproveThreshold: nextAuto,
                  reviewMinThreshold: Math.min(
                    signaturePolicy.reviewMinThreshold,
                    Number((nextAuto - 0.05).toFixed(2))
                  ),
                });
              }}
              className="w-full accent-emerald-700"
            />
            <p className="text-[11px] text-slate-500">
              Podpisy z wynikiem równym lub wyższym niż{' '}
              {signaturePolicy.autoApproveThreshold.toFixed(2)} są rozpoznawane automatycznie
              (np. 0.97 zawsze przechodzi jako zgodne).
            </p>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800">
                Dolny próg kolejki decyzyjnej Tak / Nie (Strefa żółta)
              </span>
              <span className="font-mono tabular-nums font-bold text-amber-700">
                {signaturePolicy.reviewMinThreshold.toFixed(2)} –{' '}
                {signaturePolicy.autoApproveThreshold.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={Number((signaturePolicy.autoApproveThreshold - 0.03).toFixed(2))}
              step={0.01}
              value={signaturePolicy.reviewMinThreshold}
              onChange={(e) =>
                onUpdateSignaturePolicy({
                  ...signaturePolicy,
                  reviewMinThreshold: Number(e.target.value),
                })
              }
              className="w-full accent-amber-600"
            />
            <p className="text-[11px] text-slate-500">
              Podpisy z tej strefy trafiają jako karta Tak/Nie do osoby z uprawnieniem{' '}
              <strong>Zatwierdzanie fizycznych podpisów</strong>.
            </p>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={signaturePolicy.autoAddApprovedAsNewVersion}
              onChange={(e) =>
                onUpdateSignaturePolicy({
                  ...signaturePolicy,
                  autoAddApprovedAsNewVersion: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 text-blue-700"
            />
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                Automatycznie dopisuj zatwierdzony podpis jako kolejną wersję (v2, v3…)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Oryginał bazowy (v1) pozostaje nienaruszony. Kolejne zatwierdzone warianty
                zwiększają skuteczność rozpoznawania podpisów tego pracownika za 0 zł AI.
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Per-User Granular Role Permissions & Visible Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Uprawnienia i zakładki użytkownika QDŁATY OS
            </h3>
            <p className="text-xs text-slate-500">
              Wybierz osobę z PESAM i zdecyduj, co widzi oraz co może robić na swoim pulpicie.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Edytowany użytkownik"
              value={targetOperator.id}
              onChange={(e) => onSelectTargetOperator(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              {pesamUsers.length > 0
                ? pesamUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.roleName})
                    </option>
                  ))
                : operators.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.name} ({roleLabels[op.role]})
                    </option>
                  ))}
            </select>
            {onSaveUserSettingsToCloud && (
              <button
                type="button"
                disabled={isSavingUserSettings}
                onClick={() => void onSaveUserSettingsToCloud(targetOperator.id)}
                className="rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
              >
                {isSavingUserSettings ? 'Zapisywanie…' : 'Zapisz w chmurze'}
              </button>
            )}
          </div>
        </div>

        {/* Widoczność zakładek i blokada pulpitu */}
        <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-blue-900">
            Widoczność zakładek i układ pulpitu
          </div>
          <label className="flex items-start justify-between gap-3 py-1 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Zakładka „Rozliczenia budów”
              </div>
              <div className="text-[11px] text-slate-600">
                Włącza lub ukrywa zakładkę parowania WZ ↔ Faktura dla tego użytkownika.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canManagePermissions}
              checked={Boolean(targetVisibleTabs.settlements)}
              onChange={(e) =>
                onUpdateUserVisibleTabs(targetOperator.id, {
                  ...targetVisibleTabs,
                  settlements: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>
          <label className="flex items-start justify-between gap-3 py-1 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Zablokuj układ pulpitu (tylko admin może przesuwać okna)
              </div>
              <div className="text-[11px] text-slate-600">
                Gdy odznaczone, użytkownik może sam przesuwać i dodawać okna oraz przywrócić pulpit startowy.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canManagePermissions}
              checked={targetLocked}
              onChange={(e) => onUpdateUserLocked(targetOperator.id, e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>
          <label className="flex items-start justify-between gap-3 py-1 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Nadpisz własny układ użytkownika przy zapisie w chmurze
              </div>
              <div className="text-[11px] text-slate-600">
                Zaznaczone = zmiana kafelków i uprawnień będzie widoczna od razu na koncie tego użytkownika.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canManagePermissions}
              checked={resetPersonalOnSave}
              onChange={(e) => onChangeResetPersonalOnSave(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-700"
            />
          </label>
        </div>

        {/* Kafelki i moduły na pulpicie użytkownika */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
            Kafelki i moduły na pulpicie użytkownika ({targetWidgets.length})
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-600">
              Aplikacje systemowe (ikony-puzzle)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {appItems.map((item) => {
                const enabled = targetWidgets.some((w) => w.kind === item.kind);
                return (
                  <label
                    key={item.kind}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                      enabled
                        ? 'border-blue-300 bg-white text-slate-900 font-medium'
                        : 'border-slate-200 bg-slate-100/60 text-slate-500'
                    }`}
                  >
                    <span className="truncate">{item.defaultTitle}</span>
                    <input
                      type="checkbox"
                      disabled={!canManagePermissions}
                      checked={enabled}
                      onChange={(e) =>
                        onToggleTargetWidgetKind(targetOperator.id, item.kind, e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <div className="text-[11px] font-semibold text-slate-600">
              Widżety na żywo na pulpicie
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {widgetItems.map((item) => {
                const enabled = targetWidgets.some((w) => w.kind === item.kind);
                return (
                  <label
                    key={item.kind}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                      enabled
                        ? 'border-emerald-300 bg-white text-slate-900 font-medium'
                        : 'border-slate-200 bg-slate-100/60 text-slate-500'
                    }`}
                  >
                    <span className="truncate">{item.defaultTitle}</span>
                    <input
                      type="checkbox"
                      disabled={!canManagePermissions}
                      checked={enabled}
                      onChange={(e) =>
                        onToggleTargetWidgetKind(targetOperator.id, item.kind, e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {PERMISSION_DESCRIPTORS.map((desc) => {
            const checked = Boolean(targetPerms[desc.key]);
            return (
              <label
                key={desc.key}
                className="flex items-start justify-between gap-3 py-2.5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{desc.label}</div>
                  <div className="text-[11px] text-slate-500">{desc.description}</div>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManagePermissions}
                  checked={checked}
                  onChange={(e) =>
                    onUpdateUserPermissions(targetOperator.id, {
                      ...targetPerms,
                      [desc.key]: e.target.checked,
                    })
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 disabled:opacity-50"
                />
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
