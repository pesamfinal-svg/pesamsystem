'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ClipboardList,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  OperatorProfile,
  OperatorRole,
  OsDesktopPage,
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
  openAppTitle?: string | null;
  onBackToDesktop?: () => void;
  pages: OsDesktopPage[];
  activePageId: string;
  messengerUnreadCount?: number;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onRenamePage: (pageId: string, nextName: string) => void;
  onDeletePage: (pageId: string) => void;
  isEditingDesktop: boolean;
  onToggleEditingDesktop: () => void;
  isAssistantOpen: boolean;
  onToggleAssistant: () => void;
  onTriggerUpload: () => void;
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
  onOpenAddBlockModal: () => void;
  onOpenFeatureRequests?: () => void;
  openFeatureRequestsCount?: number;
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
  openAppTitle,
  onBackToDesktop,
  pages,
  activePageId,
  messengerUnreadCount = 0,
  onSelectPage,
  onAddPage,
  onRenamePage,
  onDeletePage,
  isEditingDesktop,
  onToggleEditingDesktop,
  isAssistantOpen,
  onToggleAssistant,
  onTriggerUpload,
  activeOperator,
  loggedInOperator,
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
  onOpenAddBlockModal,
  onOpenFeatureRequests,
  openFeatureRequestsCount = 0,
  hasLegacyLocalDesktops = false,
  onImportLegacyLocalDesktops,
  roleLabels,
}: OsControlStripProps) {
  const [showUserPickerModal, setShowUserPickerModal] = useState(false);
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const isEditingOtherUser = isAdmin && editingTargetUid !== loggedInOperator.id;
  const canEditDesktopLayout = isAdmin || !locked;
  const selectedPesamUser = pesamUsers.find((u) => u.uid === editingTargetUid);
  const selectedRoleDisplay = selectedPesamUser?.roleName || roleLabels[activeOperator.role];
  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const isInSubView = stageView !== 'desktop' || Boolean(openAppTitle);

  const commitRename = () => {
    if (renamingPageId && renameDraft.trim()) {
      onRenamePage(renamingPageId, renameDraft.trim());
    }
    setRenamingPageId(null);
    setRenameDraft('');
  };

  return (
    <div className="shrink-0 bg-white border-b border-slate-200 print:hidden">
      {isEditingOtherUser && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span>
            Tryb administratora — konfigurujesz <strong>pulpit startowy</strong> dla:{' '}
            <strong>{selectedPesamUser?.displayName || activeOperator.name}</strong> ({selectedRoleDisplay})
          </span>
          <button
            type="button"
            onClick={() => onSelectEditingTarget?.(loggedInOperator.id)}
            className="text-[11px] font-semibold text-amber-900 underline hover:text-amber-950 cursor-pointer"
          >
            Wróć do swojego pulpitu
          </button>
        </div>
      )}

      {!isAdmin && starterUpdatedNotice && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
          <span>
            Administrator zaktualizował Twój pulpit startowy. Nadal widzisz swoje własne ustawienia.
          </span>
          {onRestoreStarterDesktop && (
            <button
              type="button"
              onClick={() => void onRestoreStarterDesktop()}
              className="rounded bg-blue-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              Przywróć pulpit startowy
            </button>
          )}
        </div>
      )}

      {/* JEDEN CZYSTY GŁÓWNY PASEK QDŁATY OS */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {isFullscreen && (
            <div className="inline-flex items-center gap-1.5 pr-2.5 mr-0.5 border-r border-slate-200">
              <span className="text-xs font-extrabold tracking-wide text-slate-900">QDŁATY</span>
              <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-indigo-600 text-white leading-none">
                OS
              </span>
            </div>
          )}

          {isInSubView ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (onBackToDesktop) onBackToDesktop();
                  else onChangeStageView('desktop');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Wróć na pulpit: {activePage?.name || 'Pulpit'}
              </button>
              {openAppTitle && (
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  {openAppTitle}
                </span>
              )}
              {stageView === 'settlements' && !openAppTitle && (
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  Rozliczenia budów (WZ ↔ FV)
                </span>
              )}
              {stageView === 'permissions' && (
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  Uprawnienia i progi podpisów
                </span>
              )}
              {stageView === 'manual' && (
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  Instrukcja OS i paczki JSON
                </span>
              )}
            </div>
          ) : (
            <nav aria-label="Nazwane pulpity użytkownika" className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {pages.map((page) => {
                const isActive = page.id === activePage?.id;
                const isRenaming = renamingPageId === page.id;
                if (isRenaming) {
                  return (
                    <form
                      key={page.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      className="inline-flex items-center gap-1 px-1"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={commitRename}
                        className="w-32 rounded-md border border-blue-400 bg-white px-2 py-1 text-xs font-semibold text-slate-900 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        title="Zapisz nazwę"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </form>
                  );
                }

                const isMessengerTab =
                  page.id === 'page_messenger' || /messenger/i.test(page.name);
                const hasUnreadMessenger = isMessengerTab && messengerUnreadCount > 0;

                return (
                  <div key={page.id} className="inline-flex items-center group">
                    <button
                      type="button"
                      onClick={() => onSelectPage(page.id)}
                      onDoubleClick={() => {
                        if (isEditingDesktop && canEditDesktopLayout) {
                          setRenamingPageId(page.id);
                          setRenameDraft(page.name);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer border ${
                        hasUnreadMessenger
                          ? isActive
                            ? 'bg-rose-600 text-white border-rose-500 ring-2 ring-rose-500/30 animate-pulse shadow-xs'
                            : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-500 ring-2 ring-rose-500/30 animate-pulse shadow-xs'
                          : isMessengerTab
                            ? isActive
                              ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                              : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                            : isActive
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      {hasUnreadMessenger && (
                        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-90" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
                        </span>
                      )}
                      {isMessengerTab && <MessageSquare className="w-3.5 h-3.5 shrink-0" />}
                      {page.name}
                      {hasUnreadMessenger && (
                        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-rose-700 text-[10px] font-black leading-none shadow-xs">
                          {messengerUnreadCount}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}

              {isEditingDesktop && canEditDesktopLayout && (
                <button
                  type="button"
                  onClick={onAddPage}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-blue-700 hover:bg-blue-50 transition cursor-pointer whitespace-nowrap"
                  title="Utwórz nowy nazwany pulpit"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nowy pulpit
                </button>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Wgraj dokument</span>
            <span className="sm:hidden">Wgraj</span>
          </button>

          {canEditDesktopLayout && !isInSubView && (
            <button
              type="button"
              onClick={onToggleEditingDesktop}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                isEditingDesktop
                  ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isEditingDesktop ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Gotowe
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Dostosuj pulpit</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Wyjdź z pełnego ekranu (Esc)' : 'Pełny ekran'}
            className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition cursor-pointer ${
              isFullscreen
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleAssistant}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              isAssistantOpen
                ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Asystent AI</span>
          </button>
        </div>
      </div>

      {/* PASEK TRYBU EDYCJI — widoczny WYŁĄCZNIE po kliknięciu "Dostosuj pulpit" */}
      {isEditingDesktop && canEditDesktopLayout && !isInSubView && (
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenAddBlockModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj klocek na ten pulpit
            </button>

            {activePage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingPageId(activePage.id);
                    setRenameDraft(activePage.name);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3 h-3" />
                  Zmień nazwę
                </button>
                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeletePage(activePage.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                    Usuń pulpit
                  </button>
                )}
              </>
            )}

            {!isAdmin && hasPersonalChanges && onRestoreStarterDesktop && (
              <button
                type="button"
                onClick={() => void onRestoreStarterDesktop()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 font-semibold cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Przywróć pulpit startowy
              </button>
            )}
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Pulpit dla:
                </span>
                <select
                  aria-label="Użytkownik PESAM, którego pulpit konfigurujesz"
                  value={editingTargetUid}
                  onChange={(e) => onSelectEditingTarget?.(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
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
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  title="Wybierz osobę z listy użytkowników PESAM"
                >
                  <UserPlus className="w-3.5 h-3.5 text-blue-700" />
                </button>
              </div>

              {onToggleLocked && (
                <button
                  type="button"
                  onClick={onToggleLocked}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                    locked
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  {locked ? 'Zablokowany' : 'Zablokuj'}
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeStageView('permissions')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5" />
                Uprawnienia i progi
              </button>

              <button
                type="button"
                onClick={() => onChangeStageView('manual')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Paczki JSON
              </button>

              {onOpenFeatureRequests && (
                <button
                  type="button"
                  onClick={onOpenFeatureRequests}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-semibold cursor-pointer whitespace-nowrap"
                  title="Zobacz zapisane wywiady Grill i zadania od użytkowników"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Zadania
                  {openFeatureRequestsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                      {openFeatureRequestsCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onResetRoleDefaultWidgets}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Resetuj
              </button>

              {hasLegacyLocalDesktops && onImportLegacyLocalDesktops && (
                <button
                  type="button"
                  onClick={() => void onImportLegacyLocalDesktops()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importuj lokalne
                </button>
              )}

              {onSaveStarterDesktop && (
                <button
                  type="button"
                  disabled={isSavingStarter}
                  onClick={() => void onSaveStarterDesktop()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSavingStarter ? 'Zapisywanie…' : 'Zapisz jako startowy'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {isAdmin && stageView === 'permissions' && onSaveStarterDesktop && (
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            disabled={isSavingStarter}
            onClick={() => void onSaveStarterDesktop()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isSavingStarter ? 'Zapisywanie…' : 'Zapisz uprawnienia dla użytkownika'}
          </button>
        </div>
      )}

      {isAdmin && showUserPickerModal && isEditingDesktop && (
        <div className="px-4 pb-3 pt-2 border-t border-slate-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-900">
              Wybierz użytkownika PESAM do konfiguracji pulpitu
            </span>
            <button
              type="button"
              onClick={() => setShowUserPickerModal(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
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
