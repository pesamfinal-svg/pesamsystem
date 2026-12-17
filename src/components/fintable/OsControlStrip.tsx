'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  OperatorProfile,
  OperatorRole,
  OsVisibleTabs,
  PesamOsUserSummary,
} from '@/lib/fintable/types';
import { PesamUserPicker } from './PesamUserPicker';

export type OsStageView = 'desktop' | 'settlements' | 'permissions' | 'manual';

interface OsControlStripProps {
  isAdmin: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  stageView: OsStageView;
  onChangeStageView: (view: OsStageView) => void;
  widgetsCount: number;
  activeOperator: OperatorProfile;
  loggedInOperator: OperatorProfile;
  visibleTabs: OsVisibleTabs;
  locked: boolean;
  hasPersonalChanges: boolean;
  starterUpdatedNotice: boolean;
  pesamUsers: PesamOsUserSummary[];
  editingTargetUid: string;
  onSelectEditingTarget?: (uid: string) => void;
  onSaveStarterDesktop?: () => Promise<void> | void;
  isSavingStarter?: boolean;
  onToggleLocked?: () => void;
  onRestoreStarterDesktop?: () => Promise<void> | void;
  onResetRoleDefaultWidgets: () => void;
  showAddWidgetPicker: boolean;
  onToggleAddWidgetPicker: () => void;
  hasLegacyLocalDesktops?: boolean;
  onImportLegacyLocalDesktops?: () => Promise<void> | void;
  roleLabels: Record<OperatorRole, string>;
}

export function OsControlStrip({
  isAdmin,
  isFullscreen,
  onToggleFullscreen,
  stageView,
  onChangeStageView,
  widgetsCount,
  activeOperator,
  loggedInOperator,
  visibleTabs,
  locked,
  hasPersonalChanges,
  starterUpdatedNotice,
  pesamUsers,
  editingTargetUid,
  onSelectEditingTarget,
  onSaveStarterDesktop,
  isSavingStarter = false,
  onToggleLocked,
  onRestoreStarterDesktop,
  onResetRoleDefaultWidgets,
  showAddWidgetPicker,
  onToggleAddWidgetPicker,
  hasLegacyLocalDesktops = false,
  onImportLegacyLocalDesktops,
  roleLabels,
}: OsControlStripProps) {
  const [showUserPickerModal, setShowUserPickerModal] = useState(false);

  const isEditingOtherUser = isAdmin && editingTargetUid !== loggedInOperator.id;
  const canEditDesktopLayout = isAdmin || !locked;
  const showSettlementsTab = isAdmin || visibleTabs.settlements;
  const selectedPesamUser = pesamUsers.find((u) => u.uid === editingTargetUid);
  const selectedRoleDisplay =
    selectedPesamUser?.roleName || roleLabels[activeOperator.role];

  return (
    <div className="shrink-0 bg-white border-b border-slate-200">
      {isEditingOtherUser && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span>
            Tryb administratora — ustawiasz <strong>pulpit startowy</strong> dla:{' '}
            <strong>{selectedPesamUser?.displayName || activeOperator.name}</strong> (
            {selectedRoleDisplay})
          </span>
          <button
            type="button"
            onClick={() => onSelectEditingTarget?.(loggedInOperator.id)}
            className="text-[11px] font-semibold text-amber-900 underline hover:text-amber-950"
          >
            Wróć do swojego pulpitu
          </button>
        </div>
      )}

      {!isAdmin && starterUpdatedNotice && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
          <span>
            Admin zaktualizował Twój pulpit startowy. Nadal widzisz swoje własne ustawienia okien.
          </span>
          {onRestoreStarterDesktop && (
            <button
              type="button"
              onClick={() => void onRestoreStarterDesktop()}
              className="rounded bg-blue-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-800"
            >
              Przywróć pulpit startowy
            </button>
          )}
        </div>
      )}

      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          {isFullscreen && (
            <div className="inline-flex items-center gap-1.5 pr-2 border-r border-slate-200">
              <span className="text-xs font-extrabold tracking-wide text-slate-900">QDŁATY</span>
              <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-indigo-600 text-white leading-none">
                OS
              </span>
            </div>
          )}

          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">Ustawiasz pulpit dla:</span>
              <select
                aria-label="Użytkownik PESAM, którego pulpit startowy konfigurujesz"
                value={editingTargetUid}
                onChange={(e) => onSelectEditingTarget?.(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {pesamUsers.length > 0 ? (
                  pesamUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.roleName})
                      {u.uid === loggedInOperator.id ? ' — Ty' : ''}
                    </option>
                  ))
                ) : (
                  <option value={activeOperator.id}>
                    {activeOperator.name} ({roleLabels[activeOperator.role]})
                  </option>
                )}
              </select>
              <button
                type="button"
                onClick={() => setShowUserPickerModal((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                title="Wybierz osobę z listy użytkowników PESAM"
              >
                <UserPlus className="w-3.5 h-3.5 text-blue-700" />
                <span className="hidden sm:inline">+ Osoba z PESAM</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Pulpit:</span>
              <span className="text-xs font-semibold text-slate-900">{activeOperator.name}</span>
              {locked && (
                <span
                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                  title="Układ okien został zablokowany przez administratora"
                >
                  <Lock className="w-2.5 h-2.5" />
                  Zablokowany
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeStageView('desktop')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                stageView === 'desktop'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pulpit OS ({widgetsCount})
            </button>

            {showSettlementsTab && (
              <button
                type="button"
                onClick={() => onChangeStageView('settlements')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  stageView === 'settlements'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ⚖️ Rozliczenia budów
              </button>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onChangeStageView('permissions')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    stageView === 'permissions'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Uprawnienia i progi
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStageView('manual')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    stageView === 'manual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Instrukcja OS i paczki
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stageView === 'desktop' && (
            <>
              {canEditDesktopLayout && (
                <button
                  type="button"
                  onClick={onToggleAddWidgetPicker}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                    showAddWidgetPicker
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Dodaj kafelek / okno
                </button>
              )}

              {isAdmin && onToggleLocked && (
                <button
                  type="button"
                  onClick={onToggleLocked}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap ${
                    locked
                      ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                  title={
                    locked
                      ? 'Układ zablokowany — użytkownik nie może przesuwać okien'
                      : 'Układ odblokowany — użytkownik może sam przesuwać i dodawać okna'
                  }
                >
                  {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  {locked ? 'Układ zablokowany' : 'Zablokuj układ'}
                </button>
              )}

              {isAdmin && onSaveStarterDesktop && (
                <button
                  type="button"
                  disabled={isSavingStarter}
                  onClick={() => void onSaveStarterDesktop()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                  title="Zapisz obecny układ okien, zakładki i uprawnienia jako pulpit startowy tej osoby"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSavingStarter ? 'Zapisywanie…' : 'Zapisz jako pulpit startowy'}
                </button>
              )}

              {!isAdmin && hasPersonalChanges && onRestoreStarterDesktop && (
                <button
                  type="button"
                  onClick={() => void onRestoreStarterDesktop()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 text-xs font-semibold whitespace-nowrap"
                  title="Wróć do pulpitu startowego ustawionego przez administratora"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Przywróć pulpit startowy
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={onResetRoleDefaultWidgets}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 text-xs font-medium whitespace-nowrap"
                  title="Przywróć domyślny szablon okien dla roli"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resetuj do roli
                </button>
              )}

              {isAdmin && hasLegacyLocalDesktops && onImportLegacyLocalDesktops && (
                <button
                  type="button"
                  onClick={() => void onImportLegacyLocalDesktops()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 text-xs font-semibold whitespace-nowrap"
                  title="Przenieś stare ustawienia zapisane w przeglądarce do Firestore"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importuj lokalne pulpity
                </button>
              )}
            </>
          )}

          {stageView === 'permissions' && isAdmin && onSaveStarterDesktop && (
            <button
              type="button"
              disabled={isSavingStarter}
              onClick={() => void onSaveStarterDesktop()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {isSavingStarter ? 'Zapisywanie…' : 'Zapisz dla użytkownika'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap ${
              isFullscreen
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-950'
            }`}
            title={isFullscreen ? 'Wyjdź z pełnego ekranu (Esc)' : 'Rozwiń QDŁATY OS na pełny ekran'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Wyjdź z pełnego ekranu
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Pełny ekran
              </>
            )}
          </button>
        </div>
      </div>

      {isAdmin && showUserPickerModal && (
        <div className="px-4 pb-3 pt-1 border-t border-slate-100 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-900">
              Wybierz użytkownika PESAM do konfiguracji pulpitu
            </span>
            <button
              type="button"
              onClick={() => setShowUserPickerModal(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <PesamUserPicker
            users={pesamUsers}
            selectedUid={editingTargetUid}
            showDesktopBadge
            actionLabel="Edytuj pulpit"
            onSelectUser={(u) => {
              onSelectEditingTarget?.(u.uid);
              setShowUserPickerModal(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
