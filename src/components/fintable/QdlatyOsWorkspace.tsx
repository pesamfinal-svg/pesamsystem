'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GridLayout, type Layout } from 'react-grid-layout';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bookmark,
  Bot,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  Fingerprint,
  GripVertical,
  HardHat,
  HelpCircle,
  Layers,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pin,
  Search,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCategoryFullLabel } from '@/lib/fintable/categoryCatalog';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  OS_MANUAL_TOOLS,
  OS_MANUAL_UI_BLOCKS,
  describeWorkspaceFunctionExecution,
  parseQdlatyOsJsonPack,
} from '@/lib/fintable/osCapabilityManual';
import {
  BUILTIN_WIDGET_CATALOG,
  ensureWidgetGridRects,
  getDefaultPermissionsForRole,
  isSystemAppKind,
  moveWidgetByOffset,
  setWidgetPresenceOnDesktop,
  sortIncomingRecords,
  toggleWidgetColSpan,
  toggleWidgetTileMode,
} from '@/lib/fintable/osDesktopEngine';
import type {
  ConstructionSite,
  DocumentType,
  EmployeeProfile,
  FunctionSignatureHit,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsChatTurn,
  OsClarificationOption,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsRouterBuildResponse,
  OsVisibleTabs,
  OsWidgetSortField,
  PesamOsUserSummary,
  QdlatyOsJsonPack,
  SignaturePolicyConfig,
  UserOsSettings,
  VisualCommandBookmark,
  WorkspaceFunction,
  WorkspaceFunctionExecutionResult,
  WorkspaceParamKey,
  WorkspaceSystemActionType,
} from '@/lib/fintable/types';
import {
  applyRuntimeParamOverrides,
  executeWorkspaceFunction,
  isFunctionVisibleToOperator,
  matchSavedFunctionOrInstantAction,
} from '@/lib/fintable/workspaceFunctions';
import { OsControlStrip, type OsStageView } from './OsControlStrip';
import { OsPermissionsView } from './OsPermissionsView';
import { OsShareFunctionModal } from './OsShareFunctionModal';
import { OsUiBlockRenderer } from './OsUiBlockRenderer';
import { SiteSettlementWorkspace } from './SiteSettlementWorkspace';
import type { SettlementRunResult, SettlementSchema } from '@/lib/fintable/types';

interface QdlatyOsWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  employees: EmployeeProfile[];
  operators: OperatorProfile[];
  activeOperator: OperatorProfile;
  loggedInOperator: OperatorProfile;
  isAdmin: boolean;
  pesamUsers?: PesamOsUserSummary[];
  editingTargetUid?: string;
  onSelectEditingTarget?: (uid: string) => void;
  onChangeActiveOperator: (operatorId: string) => void;
  activeSettings: UserOsSettings;
  allUserSettings: Record<string, UserOsSettings>;
  onUpdateActiveWidgets: (widgets: OsDesktopWidgetConfig[]) => void;
  onResetActiveWidgets: () => void;
  onUpdateUserPermissions: (operatorId: string, permissions: OperatorPermissions) => void;
  onUpdateUserVisibleTabs?: (operatorId: string, visibleTabs: OsVisibleTabs) => void;
  onUpdateUserLocked?: (operatorId: string, locked: boolean) => void;
  onSaveStarterDesktop?: (uid?: string) => Promise<void>;
  isSavingStarterDesktop?: boolean;
  onRestoreStarterDesktop?: () => Promise<void>;
  hasPersonalChanges?: boolean;
  starterUpdatedNotice?: boolean;
  hasLegacyLocalDesktops?: boolean;
  onImportLegacyLocalDesktops?: () => Promise<void>;
  initialFullscreen?: boolean;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  signaturePolicy: SignaturePolicyConfig;
  onUpdateSignaturePolicy: (policy: SignaturePolicyConfig) => void;
  workspaceFunctions: WorkspaceFunction[];
  visualBookmarks: VisualCommandBookmark[];
  onSaveWorkspaceFunction: (fn: WorkspaceFunction) => void;
  onDeleteWorkspaceFunction: (fnId: string) => void;
  onImportJsonPack: (pack: QdlatyOsJsonPack) => void;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onOpenDocumentInWorkspace: (documentId: string, lineNo?: number | null) => void;
  onSignDocument: (documentId: string, signerName: string, note?: string) => void;
  onApproveCorrection: (documentId: string, note?: string) => void;
  onSendToAccountingReview: (documentId: string, reason: string) => void;
  onApproveSignatureDecision: (
    hit: FunctionSignatureHit,
    assignedEmployeeId: string,
    alsoSaveAsNewVersion: boolean
  ) => void;
  onRejectSignatureDecision: (hit: FunctionSignatureHit) => void;
  onTriggerUpload: () => void;
  onQuickAddEmployee: (
    employee: Omit<EmployeeProfile, 'id' | 'signatureReferences' | 'createdAtIso'>
  ) => EmployeeProfile;
  onNavigateDatabase: () => void;
  settlementSchemas?: SettlementSchema[];
  getAuthToken?: () => Promise<string | null>;
  onSaveSettlementSchema?: (schema: SettlementSchema) => void;
  onApproveSettlement?: (updatedRecords: IncomingDocumentRecord[], run: SettlementRunResult) => Promise<void>;
  onSyncFromFirestore?: () => Promise<void>;
  isSyncingFirestore?: boolean;
  renderUploadApp?: () => React.ReactNode;
  renderDatabaseApp?: () => React.ReactNode;
  renderTemplatesApp?: () => React.ReactNode;
  renderSitesApp?: () => React.ReactNode;
  renderEmployeesApp?: () => React.ReactNode;
  renderMathSkillsApp?: () => React.ReactNode;
  onOpenAndroidApk?: () => void;
  templatesCount?: number;
  sitesCount?: number;
  employeesCount?: number;
  openAppRequest?: OsDesktopWidgetKind | null;
  onClearOpenAppRequest?: () => void;
  onShareWorkspaceFunction?: (
    fn: WorkspaceFunction,
    pinForUids?: string[]
  ) => Promise<void> | void;
  onUpdateTargetUserWidgets?: (
    operatorId: string,
    nextWidgets: OsDesktopWidgetConfig[]
  ) => void;
  resetPersonalOnSave?: boolean;
  onChangeResetPersonalOnSave?: (val: boolean) => void;
}

const STARTER_COMMANDS = [
  { label: 'Worki na śmieci', query: 'Pokaż mi dokumenty które zawierają materiały typu worki na śmieci' },
  { label: 'Podpis fizyczny Wacka', query: 'Wyszukaj dokumenty z fizycznym podpisem Wacka' },
  { label: 'Ranking budów (wykres)', query: 'Pokaż wykres rankingowy kosztów według budów' },
  { label: 'Podpisy Tak/Nie', query: 'Pokaż fizyczne podpisy oczekujące na zatwierdzenie Tak/Nie' },
  { label: 'Wgraj dokument', query: 'Wgraj nowy dokument' },
];

const ROLE_LABELS: Record<OperatorRole, string> = {
  SZEF: 'Szef / Właściciel',
  BIURO: 'Biuro / Księgowość',
  KIEROWNIK: 'Kierownik budowy',
  ZAOPATRZENIE: 'Zaopatrzenie',
  PRACOWNIK: 'Pracownik',
};

function formatPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} PLN`;
}

function downloadJsonFile(filename: string, obj: unknown) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface OsChatMessagePlan {
  steps: string[];
  engine?: string;
  filters?: string[];
  uiBlocks?: string[];
  jsonFields?: string[];
}

interface OsChatMessageItem {
  id: string;
  role: 'user' | 'ai';
  text: string;
  badge?: string;
  fnContext?: string;
  plan?: OsChatMessagePlan;
}

function buildPlanFromFunction(
  fn: WorkspaceFunction,
  aiSteps?: string[]
): { plan: OsChatMessagePlan; fnContext: string } {
  const breakdown = describeWorkspaceFunctionExecution(fn);
  const steps =
    aiSteps && aiSteps.length > 0
      ? aiSteps
      : [
          `Uruchamiam silnik ${breakdown.engineCode} (${breakdown.engineTitle}).`,
          breakdown.filters.length > 0
            ? `Nakładam filtry: ${breakdown.filters.join('; ')}.`
            : 'Przeszukuję cały aktualny rejestr dokumentów JSON.',
          `Renderuję wynik klockami: ${breakdown.uiBlockTitles.join(' → ')}.`,
        ];

  return {
    plan: {
      steps,
      engine: `${breakdown.engineCode} — ${breakdown.engineTitle}`,
      filters: breakdown.filters,
      uiBlocks: breakdown.uiBlockTitles,
      jsonFields: breakdown.jsonFields,
    },
    fnContext: `${fn.name} | kind=${fn.spec.kind} | spec=${JSON.stringify(fn.spec)}`,
  };
}

export const QdlatyOsWorkspace: React.FC<QdlatyOsWorkspaceProps> = ({
  records,
  constructionSites,
  employees,
  operators,
  activeOperator,
  loggedInOperator,
  isAdmin,
  pesamUsers = [],
  editingTargetUid,
  onSelectEditingTarget,
  onChangeActiveOperator: _onChangeActiveOperator,
  activeSettings,
  allUserSettings,
  onUpdateActiveWidgets,
  onResetActiveWidgets,
  onUpdateUserPermissions,
  onUpdateUserVisibleTabs,
  onUpdateUserLocked,
  onSaveStarterDesktop,
  isSavingStarterDesktop = false,
  onRestoreStarterDesktop,
  hasPersonalChanges = false,
  starterUpdatedNotice = false,
  hasLegacyLocalDesktops = false,
  onImportLegacyLocalDesktops,
  initialFullscreen,
  onFullscreenChange,
  signaturePolicy,
  onUpdateSignaturePolicy,
  workspaceFunctions,
  visualBookmarks,
  onSaveWorkspaceFunction,
  onDeleteWorkspaceFunction,
  onImportJsonPack,
  onOpenOriginalModal,
  onOpenDocumentInWorkspace,
  onSignDocument,
  onApproveCorrection,
  onSendToAccountingReview,
  onApproveSignatureDecision,
  onRejectSignatureDecision,
  onTriggerUpload,
  onQuickAddEmployee,
  onNavigateDatabase,
  settlementSchemas = [],
  getAuthToken,
  onSaveSettlementSchema,
  onApproveSettlement,
  onSyncFromFirestore,
  isSyncingFirestore = false,
  renderUploadApp,
  renderDatabaseApp,
  renderTemplatesApp,
  renderSitesApp,
  renderEmployeesApp,
  renderMathSkillsApp,
  onOpenAndroidApk,
  templatesCount = 0,
  sitesCount,
  employeesCount,
  openAppRequest = null,
  onClearOpenAppRequest,
  onShareWorkspaceFunction,
  onUpdateTargetUserWidgets,
  resetPersonalOnSave = true,
  onChangeResetPersonalOnSave,
}) => {
  const perms = activeSettings.permissions;
  const activeVisibleTabs = activeSettings.visibleTabs ?? { settlements: isAdmin };
  const isLayoutLocked = Boolean(activeSettings.locked);
  const canEditLayout = isAdmin || !isLayoutLocked;
  const widgets = useMemo(
    () => ensureWidgetGridRects(activeSettings.widgets),
    [activeSettings.widgets]
  );

  // Left OS canvas views & Fullscreen mode
  const [stageView, setStageView] = useState<OsStageView>('desktop');
  const [openAppKind, setOpenAppKind] = useState<OsDesktopWidgetKind | null>(null);
  const [liveParamValuesByFnId, setLiveParamValuesByFnId] = useState<
    Record<string, Partial<Record<WorkspaceParamKey, unknown>>>
  >({});
  const [shareTargetFn, setShareTargetFn] = useState<WorkspaceFunction | null>(null);
  const [isSharingFn, setIsSharingFn] = useState(false);
  const [settlementInitialSite, setSettlementInitialSite] = useState<string | null>(null);
  const fullscreenPrefKey = `qdlaty_os_fullscreen_pref_${loggedInOperator.id}`;
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof initialFullscreen === 'boolean') return initialFullscreen;
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem(fullscreenPrefKey);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return window.innerWidth < 768;
    } catch {
      return false;
    }
  });
  const [mobileAiOpen, setMobileAiOpen] = useState(false);
  const [showAddWidgetPicker, setShowAddWidgetPicker] = useState(false);
  const [editingPermOperatorId, setEditingPermOperatorId] = useState<string>(
    editingTargetUid ?? activeOperator.id
  );

  // Guard stageView against unauthorized views for non-admins
  useEffect(() => {
    if (!isAdmin && (stageView === 'permissions' || stageView === 'manual')) {
      setStageView('desktop');
      return;
    }
    if (!isAdmin && stageView === 'settlements' && !activeVisibleTabs.settlements) {
      setStageView('desktop');
    }
  }, [isAdmin, stageView, activeVisibleTabs.settlements]);

  useEffect(() => {
    if (editingTargetUid) {
      setEditingPermOperatorId(editingTargetUid);
    }
  }, [editingTargetUid]);

  useEffect(() => {
    if (!openAppRequest) return;
    if (openAppRequest === 'APP_ANDROID_APK') {
      onOpenAndroidApk?.();
    } else if (openAppRequest === 'APP_SETTLEMENTS') {
      setStageView('settlements');
      setOpenAppKind(null);
    } else {
      setStageView('desktop');
      setOpenAppKind(openAppRequest);
    }
    onClearOpenAppRequest?.();
  }, [openAppRequest, onClearOpenAppRequest, onOpenAndroidApk]);

  useEffect(() => {
    if (typeof initialFullscreen === 'boolean') {
      setIsFullscreen(initialFullscreen);
    }
  }, [initialFullscreen]);

  useEffect(() => {
    try {
      localStorage.setItem(fullscreenPrefKey, isFullscreen ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, fullscreenPrefKey, onFullscreenChange]);

  // Right QDŁATY OS persistent AI conversation rail (always pinned & visible)
  const [railTab, setRailTab] = useState<'commands' | 'bookmarks'>('commands');
  const [commandInput, setCommandInput] = useState('');
  const [isRunningCommand, setIsRunningCommand] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [commandNotice, setCommandNotice] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<WorkspaceFunctionExecutionResult | null>(null);
  const [chatMessages, setChatMessages] = useState<OsChatMessageItem[]>([]);
  const [pendingClarification, setPendingClarification] = useState<{
    originalPrompt: string;
    question: string;
    options: OsClarificationOption[];
  } | null>(null);
  const [unsupportedInfo, setUnsupportedInfo] = useState<{
    reason: string;
    missing: string[];
    closestAlternativeFn?: WorkspaceFunction;
  } | null>(null);

  // Inline note inputs for accounting correction workflow
  const [correctionReasonById, setCorrectionReasonById] = useState<Record<string, string>>({});
  const [packImportError, setPackImportError] = useState<string | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const aiInputRef = useRef<HTMLInputElement | null>(null);

  // Accurate ResizeObserver width measurement for react-grid-layout (never stuck at 320px!)
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState<number>(1120);
  const [gridMounted, setGridMounted] = useState<boolean>(false);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = Math.floor(el.getBoundingClientRect().width);
      if (nextW > 100) {
        setGridWidth(nextW);
        setGridMounted(true);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [stageView, isFullscreen]);

  // Esc key exits fullscreen cleanly
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Keep in-app fullscreen independent if user didn't press Esc, or sync if exited via browser
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreen]);

  // Auto-scroll AI chat to latest message
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatMessages, pendingClarification, unsupportedInfo, commandNotice, commandError]);

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {
          // Graceful fallback inside iframe: fixed inset-0 still gives true 100% viewport fullscreen
        });
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  const appendChatMessage = (
    role: 'user' | 'ai',
    text: string,
    opts?: { badge?: string; fnContext?: string; plan?: OsChatMessagePlan }
  ) => {
    setChatMessages((prev) => [
      ...prev.slice(-24),
      {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role,
        text,
        badge: opts?.badge,
        fnContext: opts?.fnContext,
        plan: opts?.plan,
      },
    ]);
  };

  const knownSites = useMemo(() => {
    const s = new Set<string>();
    for (const site of constructionSites) s.add(site.name);
    for (const r of records) {
      const lbl = extractSiteLabel(r);
      if (lbl && lbl !== 'Nieprzypisana') s.add(lbl);
    }
    return Array.from(s);
  }, [constructionSites, records]);

  const knownSuppliers = useMemo(() => {
    const s = new Set<string>();
    for (const r of records) {
      if (r.dostawca.nazwa) s.add(r.dostawca.nazwa);
    }
    return Array.from(s);
  }, [records]);

  const knownEmployees = useMemo(
    () => employees.map((e) => `${e.name} (${e.role}, wzorów: ${e.signatureReferences.length})`),
    [employees]
  );

  const visibleSavedFunctions = useMemo(
    () =>
      workspaceFunctions.filter((f) =>
        isFunctionVisibleToOperator(f, activeOperator.id, activeOperator.role)
      ),
    [workspaceFunctions, activeOperator.id, activeOperator.role]
  );

  // Pending physical signatures for SIGNATURE_APPROVALS widget
  const pendingSignatureResult = useMemo<WorkspaceFunctionExecutionResult>(() => {
    const fn: WorkspaceFunction = {
      id: 'fn_live_sig_queue',
      name: 'Podpisy fizyczne do zatwierdzenia',
      summary: 'Kolejka decyzji Tak/Nie dla podpisów fizycznych.',
      sourcePrompt: '',
      commandTriggers: [],
      spec: {
        kind: 'SEARCH_SIGNATURES',
        physicalSignatureStatus: 'PENDING_APPROVAL',
        preferredView: 'DECISION_QUEUE',
        limit: 20,
      },
      scope: 'SHARED',
      pinnedByOperatorIds: [],
      createdAtIso: '2026-01-01T00:00:00.000Z',
    };
    return executeWorkspaceFunction(fn, records, constructionSites);
  }, [records, constructionSites]);

  // All signature hits for quick count
  const totalPendingSignatures = pendingSignatureResult.signatureHits?.length ?? 0;

  // Aggregates for built-in chart widgets
  const siteSummaryRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; fullName: string; docs: number; net: number; gross: number; alerts: number }
    >();
    for (const rec of records) {
      const site = extractSiteLabel(rec);
      const cur = map.get(site) ?? {
        name: site.length > 16 ? `${site.slice(0, 15)}…` : site,
        fullName: site,
        docs: 0,
        net: 0,
        gross: 0,
        alerts: 0,
      };
      cur.docs += 1;
      cur.net += rec.podsumowanie.razemNetto ?? 0;
      cur.gross += rec.podsumowanie.razemBrutto ?? 0;
      cur.alerts += rec.kontrolaZasadBudowy?.naruszenia?.length ?? 0;
      map.set(site, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.gross - a.gross);
  }, [records]);

  const supplierSummaryRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; fullName: string; nip: string; docs: number; net: number; gross: number }
    >();
    for (const rec of records) {
      const key = rec.dostawca.nip || rec.dostawca.nazwa;
      const cur = map.get(key) ?? {
        name:
          rec.dostawca.nazwa.length > 18
            ? `${rec.dostawca.nazwa.slice(0, 17)}…`
            : rec.dostawca.nazwa,
        fullName: rec.dostawca.nazwa,
        nip: rec.dostawca.nip,
        docs: 0,
        net: 0,
        gross: 0,
      };
      cur.docs += 1;
      cur.net += rec.podsumowanie.razemNetto ?? 0;
      cur.gross += rec.podsumowanie.razemBrutto ?? 0;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.gross - a.gross);
  }, [records]);

  // Trigger system action from OS Router or Action Bar
  const executeSystemAction = (
    actionType: WorkspaceSystemActionType,
    payload?: WorkspaceFunction['spec']['actionPayload']
  ) => {
    if (actionType === 'UPLOAD_DOCUMENT') {
      if (perms.canUploadDocuments) onTriggerUpload();
      else setCommandError('Twoje konto nie ma uprawnień do wgrywania dokumentów.');
      return;
    }
    if (actionType === 'ADD_EMPLOYEE' && payload?.employeeName) {
      const q = payload.employeeName.trim().toLowerCase();
      const matched = pesamUsers.find(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
      if (!matched) {
        setCommandError(
          `Nie znaleziono „${payload.employeeName}” na liście użytkowników PESAM. Nową osobę zakłada się w Zarządzaniu Pracownikami (/dashboard/admin/users).`
        );
        return;
      }
      const already = employees.find((e) => e.pesamUid === matched.uid);
      if (already) {
        setCommandNotice(
          `Użytkownik ${matched.displayName} (${ROLE_LABELS[matched.operatorRole]}) jest już w kartotece.`
        );
        return;
      }
      const added = onQuickAddEmployee({
        pesamUid: matched.uid,
        name: matched.displayName,
        role: matched.operatorRole,
        ...(matched.email ? { email: matched.email } : {}),
      });
      setCommandNotice(
        `Dodano pracownika z PESAM: ${added.name} (${ROLE_LABELS[added.role]}).`
      );
      return;
    }
    if (actionType === 'OPEN_SCAN') {
      const q = (payload?.documentQuery || '').toLowerCase();
      const target =
        (q
          ? records.find(
              (r) =>
                r.dokument.numer.toLowerCase().includes(q) ||
                r.dostawca.nazwa.toLowerCase().includes(q)
            )
          : undefined) ?? records[0];
      if (target) onOpenOriginalModal(target);
      else setCommandError('Brak zapisanych dokumentów do podglądu skanu.');
      return;
    }
    if (actionType === 'CONFIGURE_SIGNATURE_POLICY') {
      const nextAuto = payload?.autoApproveThreshold ?? signaturePolicy.autoApproveThreshold;
      const nextReview = payload?.reviewMinThreshold ?? signaturePolicy.reviewMinThreshold;
      onUpdateSignaturePolicy({
        ...signaturePolicy,
        autoApproveThreshold: Math.max(0.55, Math.min(0.99, nextAuto)),
        reviewMinThreshold: Math.max(0.3, Math.min(nextAuto - 0.02, nextReview)),
      });
      setCommandNotice(
        `Zaktualizowano progi podpisów: auto ≥ ${nextAuto.toFixed(2)}, kolejka Tak/Nie ≥ ${nextReview.toFixed(2)}.`
      );
      setStageView('permissions');
      return;
    }
    if (actionType === 'EXPORT_JSON_PACK') {
      handleExportJsonPack();
      return;
    }
    if (actionType === 'OPEN_DATABASE' || actionType === 'OPEN_EMPLOYEES' || actionType === 'OPEN_SITES') {
      onNavigateDatabase();
    }
  };

  // Run any compiled function locally at 0 PLN AI
  const runCompiledFunction = (fn: WorkspaceFunction, note?: string) => {
    const paramOverrides = liveParamValuesByFnId[fn.id];
    const effectiveFn = paramOverrides
      ? { ...fn, spec: applyRuntimeParamOverrides(fn.spec, paramOverrides) }
      : fn;
    const res = executeWorkspaceFunction(effectiveFn, records, constructionSites);
    if (fn.spec.kind === 'SYSTEM_ACTION' && fn.spec.actionType) {
      executeSystemAction(fn.spec.actionType, fn.spec.actionPayload);
    }
    setActiveResult(res);
    setOpenAppKind(null);
    setStageView('desktop');
    setPendingClarification(null);
    setUnsupportedInfo(null);
    if (note) setCommandNotice(note);
  };

  const handleOpenAppTile = (kind: OsDesktopWidgetKind) => {
    if (kind === 'APP_ANDROID_APK') {
      onOpenAndroidApk?.();
      return;
    }
    if (kind === 'APP_SETTLEMENTS') {
      setOpenAppKind(null);
      setStageView('settlements');
      return;
    }
    setStageView('desktop');
    setOpenAppKind(kind);
  };

  const handleChangeFnParams = (
    fn: WorkspaceFunction,
    nextParams: Partial<Record<WorkspaceParamKey, unknown>>
  ) => {
    setLiveParamValuesByFnId((prev) => ({ ...prev, [fn.id]: nextParams }));
    if (activeResult && activeResult.fn.id === fn.id) {
      const overriddenSpec = applyRuntimeParamOverrides(fn.spec, nextParams);
      const nextRes = executeWorkspaceFunction(
        { ...fn, spec: overriddenSpec },
        records,
        constructionSites
      );
      setActiveResult(nextRes);
    }
  };

  // Main QDŁATY OS Router call:
  // 1) Preserves full session conversationHistory + currently open activeFunction
  // 2) Fast 0-PLN exact match against saved bookmarks & instant actions (skipped on contextual follow-ups)
  // 3) Otherwise calls `/api/os/build-function` with the FULL OS Capability Manual + session context
  const runOsCommand = async (
    rawQuery: string,
    opts?: {
      preferredViewOverride?: WorkspaceFunction['spec']['preferredView'];
      isClarificationAnswer?: boolean;
    }
  ) => {
    const q = rawQuery.trim();
    if (!q) return;

    // Capture session history BEFORE appending current turn so Gemini gets clean prior turns
    const conversationHistory: OsChatTurn[] = chatMessages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
      ...(m.fnContext ? { fnContext: m.fnContext } : {}),
    }));
    const hasActiveContext = conversationHistory.length > 0 || Boolean(activeResult);
    const isContextualFollowUp =
      hasActiveContext &&
      /\b(ale|jego|jej|ich|zmie[ńn]|zamiast|teraz|na\s+tym|ka[żz]d[aąeyo]|przegl[aą]da|jako\s+galeri|w\s+galeri|galeri[aęią]|wycink|tylko|te[żz]|dodaj|rozwi[ńn]|ten\s+sam|t[aą]\s+sam)\b/i.test(
        q
      );

    setRailTab('commands');
    setCommandInput('');
    appendChatMessage('user', q);
    setIsRunningCommand(true);
    setCommandError(null);
    setCommandNotice(null);

    try {
      if (!opts?.isClarificationAnswer && !opts?.preferredViewOverride && !isContextualFollowUp) {
        const localMatch = matchSavedFunctionOrInstantAction(
          q,
          workspaceFunctions,
          activeOperator.id,
          activeOperator.role
        );
        if (localMatch) {
          const msg = `Uruchomiłem gotową zakładkę „${localMatch.name}” (bez wywołania AI). Wynik otworzyłem po lewej — możesz go przypiąć jako okno na pulpicie.`;
          const { plan, fnContext } = buildPlanFromFunction(localMatch);
          appendChatMessage('ai', msg, { badge: '0 zł AI', fnContext, plan });
          runCompiledFunction(localMatch);
          return;
        }
      }

      const response = await fetch('/api/fintable/os/build-function', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          operatorId: activeOperator.id,
          operatorName: activeOperator.name,
          operatorRole: activeOperator.role,
          knownSites,
          knownSuppliers,
          knownEmployees,
          existingFunctions: visibleSavedFunctions,
          existingVisualBookmarks: visualBookmarks,
          signaturePolicy,
          preferredViewOverride: opts?.preferredViewOverride,
          isClarificationAnswer: opts?.isClarificationAnswer === true,
          conversationHistory,
          activeFunction: activeResult?.fn ?? null,
        }),
      });

      const data = (await response.json()) as OsRouterBuildResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Nie udało się wykonać polecenia w QDŁATY OS.');
      }

      if (data.status === 'REUSE_EXISTING' && data.fn) {
        const msg =
          data.routerNote ||
          `Rozpoznałem istniejącą zakładkę „${data.fn.name}” i uruchomiłem ją na pulpicie.`;
        const { plan, fnContext } = buildPlanFromFunction(data.fn, data.executionPlan);
        appendChatMessage('ai', msg, { badge: 'Zakładka', fnContext, plan });
        runCompiledFunction(data.fn);
        return;
      }

      if (
        data.status === 'NEEDS_CLARIFICATION' &&
        data.clarificationQuestion &&
        data.clarificationOptions &&
        data.clarificationOptions.length >= 2
      ) {
        const clarificationPlan: OsChatMessagePlan | undefined =
          data.executionPlan && data.executionPlan.length > 0
            ? {
                steps: data.executionPlan,
                engine: data.usedTools?.join(', '),
                uiBlocks: data.usedUiBlocks,
                jsonFields: data.usedJsonFields,
              }
            : undefined;
        appendChatMessage('ai', data.clarificationQuestion, {
          badge: 'Wybierz widok',
          plan: clarificationPlan,
        });
        setPendingClarification({
          originalPrompt: q,
          question: data.clarificationQuestion,
          options: data.clarificationOptions,
        });
        setUnsupportedInfo(null);
        setCommandNotice(null);
        return;
      }

      if (data.status === 'UNSUPPORTED_CAPABILITY') {
        const reason =
          data.unsupportedReason ||
          'Z obecnych klocków i pól JSON w QDŁATY OS nie można jeszcze zbudować dokładnie takiego widoku.';
        const altPlan = data.closestAlternativeFn
          ? buildPlanFromFunction(data.closestAlternativeFn, data.executionPlan).plan
          : data.executionPlan && data.executionPlan.length > 0
            ? { steps: data.executionPlan }
            : undefined;
        appendChatMessage('ai', reason, { badge: 'Brak klocka', plan: altPlan });
        setUnsupportedInfo({
          reason,
          missing: data.missingCapabilities ?? [],
          closestAlternativeFn: data.closestAlternativeFn,
        });
        setPendingClarification(null);
        return;
      }

      if (data.fn) {
        const msg =
          data.routerNote ||
          `Zbudowałem nowy widok „${data.fn.name}” z Instrukcji QDŁATY OS i zapisałem w Zakładkach.`;
        const { plan, fnContext } = buildPlanFromFunction(data.fn, data.executionPlan);
        appendChatMessage('ai', msg, { badge: 'Nowa funkcja', fnContext, plan });
        onSaveWorkspaceFunction(data.fn);
        runCompiledFunction(data.fn);
      }
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Wystąpił błąd podczas uruchamiania polecenia.';
      appendChatMessage('ai', errMsg, { badge: 'Błąd' });
      setCommandError(errMsg);
    } finally {
      setIsRunningCommand(false);
    }
  };

  // Pin any AI-composed function onto the operator's react-grid-layout desktop
  const handlePinFunctionAsWidget = (
    fn: WorkspaceFunction,
    mode: 'ICON' | 'EXPANDED' = 'ICON'
  ) => {
    onSaveWorkspaceFunction(fn);
    const already = widgets.find((w) => w.customFunctionId === fn.id);
    if (already) {
      setCommandNotice(`Skrót „${fn.name}” jest już na Twoim pulpicie.`);
      return;
    }
    const maxY = widgets.reduce((m, w) => Math.max(m, w.gridRect.y + w.gridRect.h), 0);
    const isWide =
      mode === 'EXPANDED' &&
      (fn.spec.kind === 'SEARCH_ITEMS' ||
        fn.spec.kind === 'SEARCH_DOCUMENTS' ||
        fn.spec.kind === 'SEARCH_SIGNATURES');
    const nextWidget: OsDesktopWidgetConfig = {
      id: `w_fn_${Date.now()}`,
      kind: 'CUSTOM_FUNCTION',
      title: fn.name,
      colSpan: isWide ? 2 : 1,
      sortBy: 'date',
      sortDir: 'desc',
      customFunctionId: fn.id,
      tileMode: mode,
      gridRect:
        mode === 'ICON'
          ? { x: 0, y: maxY, w: 3, h: 3 }
          : { x: 0, y: maxY, w: isWide ? 12 : 6, h: 7 },
    };
    onUpdateActiveWidgets([...widgets, nextWidget]);
    setCommandNotice(
      mode === 'ICON'
        ? `Dodano ikonę-skrót „${fn.name}” na Pulpit QDŁATY OS.`
        : `Przypięto okno „${fn.name}” na Pulpit QDŁATY OS.`
    );
  };

  const handleAddBuiltinWidget = (kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>) => {
    const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
    if (!meta) return;
    if (meta.category === 'APP' && widgets.some((w) => w.kind === kind)) {
      setCommandNotice(`Ikona „${meta.defaultTitle}” jest już na pulpicie.`);
      setShowAddWidgetPicker(false);
      return;
    }
    const maxY = widgets.reduce((m, w) => Math.max(m, w.gridRect.y + w.gridRect.h), 0);
    const isIcon = meta.defaultTileMode === 'ICON';
    const nextWidget: OsDesktopWidgetConfig = {
      id: `w_${kind.toLowerCase()}_${Date.now()}`,
      kind,
      title: meta.defaultTitle,
      colSpan: isIcon ? 1 : meta.defaultColSpan,
      sortBy: meta.defaultSortBy,
      sortDir: 'desc',
      tileMode: meta.defaultTileMode,
      gridRect: isIcon
        ? { x: 0, y: maxY, w: 3, h: 3 }
        : { x: 0, y: maxY, w: meta.defaultColSpan === 2 ? 12 : 6, h: 7 },
    };
    onUpdateActiveWidgets([...widgets, nextWidget]);
    setShowAddWidgetPicker(false);
  };

  const handleUpdateWidget = (widgetId: string, patch: Partial<OsDesktopWidgetConfig>) => {
    onUpdateActiveWidgets(
      widgets.map((w) => (w.id === widgetId ? { ...w, ...patch } : w))
    );
  };

  const handleRemoveWidget = (widgetId: string) => {
    onUpdateActiveWidgets(widgets.filter((w) => w.id !== widgetId));
  };

  const handleGridLayoutChange = (nextLayout: Layout) => {
    const byId = new Map(nextLayout.map((item) => [item.i, item]));
    let changed = false;
    const updated = widgets.map((w) => {
      const li = byId.get(w.id);
      if (!li) return w;
      if (
        w.gridRect.x !== li.x ||
        w.gridRect.y !== li.y ||
        w.gridRect.w !== li.w ||
        w.gridRect.h !== li.h
      ) {
        changed = true;
        return {
          ...w,
          colSpan: (li.w >= 9 ? 2 : 1) as 1 | 2,
          gridRect: { x: li.x, y: li.y, w: li.w, h: li.h },
        };
      }
      return w;
    });
    if (changed) {
      onUpdateActiveWidgets(updated);
    }
  };

  const handleExportJsonPack = () => {
    const pack: QdlatyOsJsonPack = {
      packFormat: 'QDLATY_OS_PACK_V1',
      packName: `Paczka QDŁATY OS — ${activeOperator.name}`,
      exportedAtIso: new Date().toISOString(),
      exportedBy: activeOperator.name,
      functions: visibleSavedFunctions,
      visualBookmarks,
      desktopWidgets: widgets,
      signaturePolicy,
    };
    downloadJsonFile(
      `qdlaty_os_pack_${new Date().toISOString().slice(0, 10)}.qdlaty.json`,
      pack
    );
    setCommandNotice('Wyeksportowano paczkę funkcji, zakładek i układu pulpitu (.qdlaty.json).');
  };

  const handleImportPackFile = async (file: File) => {
    setPackImportError(null);
    try {
      const text = await file.text();
      const pack = parseQdlatyOsJsonPack(text);
      onImportJsonPack(pack);
      setCommandNotice(
        `Wgrano paczkę „${pack.packName}” (funkcje: ${pack.functions.length}, zakładki Lupy: ${
          pack.visualBookmarks?.length ?? 0
        }).`
      );
    } catch (err) {
      setPackImportError(
        err instanceof Error ? err.message : 'Nie udało się wczytać pliku paczki JSON.'
      );
    }
  };

  const gridLayoutItems = useMemo<Layout>(
    () =>
      widgets.map((w) => {
        const isIcon =
          w.tileMode === 'ICON' || (isSystemAppKind(w.kind) && w.tileMode !== 'EXPANDED');
        return {
          i: w.id,
          x: w.gridRect.x,
          y: w.gridRect.y,
          w: w.gridRect.w,
          h: w.gridRect.h,
          minW: isIcon ? 2 : 4,
          minH: isIcon ? 2 : 5,
        };
      }),
    [widgets]
  );

  const getAppTileMeta = (
    kind: OsDesktopWidgetKind,
    customFn?: WorkspaceFunction
  ): {
    icon: React.ReactNode;
    accentBg: string;
    badgeText: string;
    subtitle: string;
  } => {
    switch (kind) {
      case 'APP_UPLOAD':
        return {
          icon: <Upload className="w-6 h-6 text-blue-700" />,
          accentBg: 'bg-blue-50 border-blue-200',
          badgeText: 'OCR + Fiszki',
          subtitle: 'Wgraj PDF, skan lub zdjęcie WZ/FV',
        };
      case 'APP_DATABASE':
        return {
          icon: <Database className="w-6 h-6 text-slate-800" />,
          accentBg: 'bg-slate-100 border-slate-300',
          badgeText: `${records.length} dok.`,
          subtitle: 'Spływające, rejestr, koszty i katalog',
        };
      case 'APP_SETTLEMENTS':
        return {
          icon: <FileCheck2 className="w-6 h-6 text-indigo-700" />,
          accentBg: 'bg-indigo-50 border-indigo-200',
          badgeText: 'WZ ↔ FV',
          subtitle: 'Parowanie WZ z fakturami i rabaty',
        };
      case 'APP_EMPLOYEES':
        return {
          icon: <Users className="w-6 h-6 text-emerald-700" />,
          accentBg: 'bg-emerald-50 border-emerald-200',
          badgeText: `${employeesCount ?? employees.length} osób`,
          subtitle: 'Kartoteka i wzorce podpisów SVG',
        };
      case 'APP_SITES':
        return {
          icon: <HardHat className="w-6 h-6 text-amber-700" />,
          accentBg: 'bg-amber-50 border-amber-200',
          badgeText: `${sitesCount ?? constructionSites.length} budów`,
          subtitle: 'Inwestycje, aliasy i zasady zakupowe',
        };
      case 'APP_TEMPLATES':
        return {
          icon: <Building2 className="w-6 h-6 text-cyan-700" />,
          accentBg: 'bg-cyan-50 border-cyan-200',
          badgeText: `${templatesCount} wzorców`,
          subtitle: 'Szablony kontrahentów i kolumny OCR',
        };
      case 'APP_MATH_SKILLS':
        return {
          icon: <Calculator className="w-6 h-6 text-violet-700" />,
          accentBg: 'bg-violet-50 border-violet-200',
          badgeText: 'big.js',
          subtitle: 'Zamrożone reguły matematyki i VAT',
        };
      case 'APP_ANDROID_APK':
        return {
          icon: <Smartphone className="w-6 h-6 text-emerald-700" />,
          accentBg: 'bg-emerald-50 border-emerald-200',
          badgeText: 'APK',
          subtitle: 'Aplikacja PESAM PLAC na telefon',
        };
      case 'CUSTOM_FUNCTION':
      default:
        return {
          icon: <Sparkles className="w-6 h-6 text-indigo-700" />,
          accentBg: 'bg-indigo-50 border-indigo-200',
          badgeText: '0 zł AI',
          subtitle: customFn?.summary || 'Zapisany skrót wyszukiwania i raportu',
        };
    }
  };

  const renderPuzzleIconTile = (w: OsDesktopWidgetConfig) => {
    const customFn =
      w.kind === 'CUSTOM_FUNCTION'
        ? workspaceFunctions.find((f) => f.id === w.customFunctionId)
        : undefined;
    const meta = getAppTileMeta(w.kind, customFn);
    const isCustom = w.kind === 'CUSTOM_FUNCTION';
    const isSystemApp = isSystemAppKind(w.kind);

    return (
      <div className="h-full w-full p-2.5 flex flex-col justify-between">
        <button
          type="button"
          onClick={() => {
            if (isSystemApp) {
              handleOpenAppTile(w.kind);
            } else if (isCustom && customFn) {
              runCompiledFunction(customFn);
            } else {
              onUpdateActiveWidgets(toggleWidgetTileMode(widgets, w.id));
            }
          }}
          className="flex-1 text-left flex flex-col justify-between group cursor-pointer rounded-lg p-1.5 hover:bg-slate-50/90 transition-colors"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${meta.accentBg}`}
            >
              {meta.icon}
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-mono font-semibold text-slate-700 shrink-0">
              {meta.badgeText}
            </span>
          </div>
          <div className="pt-2 min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-700">
              {w.title}
            </div>
            <div className="text-[11px] text-slate-500 line-clamp-2 leading-snug mt-0.5">
              {meta.subtitle}
            </div>
          </div>
        </button>
      </div>
    );
  };

  // Render body of each desktop window inside react-grid-layout
  const renderWidgetBody = (w: OsDesktopWidgetConfig) => {
    const isIcon =
      w.tileMode === 'ICON' || (isSystemAppKind(w.kind) && w.tileMode !== 'EXPANDED');
    if (isIcon) {
      return renderPuzzleIconTile(w);
    }

    if (w.kind === 'CUSTOM_FUNCTION') {
      const fn = workspaceFunctions.find((f) => f.id === w.customFunctionId);
      if (!fn) {
        return (
          <div className="p-4 text-xs text-slate-500">
            Funkcja źródłowa została usunięta z zakładek.
          </div>
        );
      }
      const overrides = liveParamValuesByFnId[fn.id];
      const effectiveFn = overrides
        ? { ...fn, spec: applyRuntimeParamOverrides(fn.spec, overrides) }
        : fn;
      const res = executeWorkspaceFunction(effectiveFn, records, constructionSites);
      return (
        <div className="p-3">
          <OsUiBlockRenderer
            result={res}
            employees={employees}
            permissions={perms}
            signaturePolicy={signaturePolicy}
            compact
            knownSites={knownSites}
            knownSuppliers={knownSuppliers}
            paramValues={overrides}
            onChangeParamValues={(next) => handleChangeFnParams(fn, next)}
            allRecords={records}
            onOpenOriginalModal={onOpenOriginalModal}
            onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
            onApproveSignatureDecision={onApproveSignatureDecision}
            onRejectSignatureDecision={onRejectSignatureDecision}
            onSignDocument={(docId) => onSignDocument(docId, activeOperator.name)}
            onSendToAccountingReview={onSendToAccountingReview}
            onRunSystemAction={(act) => executeSystemAction(act, fn.spec.actionPayload)}
            getAuthToken={getAuthToken}
          />
        </div>
      );
    }

    if (w.kind === 'SIGNATURE_APPROVALS') {
      return (
        <div className="p-3">
          <OsUiBlockRenderer
            result={pendingSignatureResult}
            employees={employees}
            permissions={perms}
            signaturePolicy={signaturePolicy}
            compact
            allRecords={records}
            onOpenOriginalModal={onOpenOriginalModal}
            onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
            onApproveSignatureDecision={onApproveSignatureDecision}
            onRejectSignatureDecision={onRejectSignatureDecision}
          />
        </div>
      );
    }

    if (w.kind === 'INCOMING_FEED') {
      const filtered = sortIncomingRecords(
        records.filter((r) => {
          if (w.docTypeFilter && w.docTypeFilter !== 'ALL' && r.dokument.typ !== w.docTypeFilter) {
            return false;
          }
          const q = (w.filterText || '').trim().toLowerCase();
          if (!q) return true;
          return `${r.dokument.numer} ${r.dostawca.nazwa} ${extractSiteLabel(r)} ${
            r.weryfikacjaPodpisuFizycznego?.pracownikNazwa ?? ''
          }`
            .toLowerCase()
            .includes(q);
        }),
        w.sortBy,
        w.sortDir
      );

      return (
        <div className="p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={w.filterText || ''}
              onChange={(e) => handleUpdateWidget(w.id, { filterText: e.target.value })}
              placeholder="Szukaj dokumentu, dostawcy, budowy, podpisu..."
              className="flex-1 min-w-[160px] px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            />
            <select
              aria-label="Typ dokumentu"
              value={w.docTypeFilter || 'ALL'}
              onChange={(e) =>
                handleUpdateWidget(w.id, {
                  docTypeFilter: e.target.value as 'ALL' | DocumentType,
                })
              }
              className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              <option value="ALL">Wszystkie typy</option>
              <option value="WZ">WZ</option>
              <option value="FAKTURA_VAT">Faktura VAT</option>
              <option value="PARAGON">Paragon</option>
              <option value="KOREKTA">Korekta</option>
            </select>
            <select
              aria-label="Sortuj według"
              value={w.sortBy}
              onChange={(e) =>
                handleUpdateWidget(w.id, { sortBy: e.target.value as OsWidgetSortField })
              }
              className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              <option value="date">Data</option>
              <option value="gross">Kwota brutto</option>
              <option value="supplier">Dostawca</option>
              <option value="docNo">Numer</option>
            </select>
            <button
              type="button"
              onClick={() =>
                handleUpdateWidget(w.id, { sortDir: w.sortDir === 'desc' ? 'asc' : 'desc' })
              }
              className="p-1.5 border border-slate-200 rounded-md bg-white text-slate-600 hover:text-slate-900"
              title="Zmień kierunek sortowania"
            >
              {w.sortDir === 'desc' ? (
                <ArrowDown className="w-3.5 h-3.5" />
              ) : (
                <ArrowUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Brak dokumentów w widoku. Wgraj skan PDF lub zmień filtr.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden bg-white">
              {filtered.slice(0, 15).map((rec) => {
                const corrStatus = rec.obiegKorekty?.status;
                const physSig = rec.weryfikacjaPodpisuFizycznego;
                return (
                  <div
                    key={rec.meta.documentId}
                    className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-slate-50 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {rec.dokument.numer}{' '}
                        <span className="font-normal text-slate-500">· {rec.dokument.typ}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {rec.dostawca.nazwa} · {extractSiteLabel(rec)} ·{' '}
                        {rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10)}
                        {physSig?.pracownikNazwa && (
                          <span className="text-emerald-700 font-medium">
                            {' '}
                            · Podpis: {physSig.pracownikNazwa} ({physSig.score.toFixed(2)})
                          </span>
                        )}
                        {corrStatus === 'DO_WERYFIKACJI_KSIEGOWEJ' && (
                          <span className="text-amber-700 font-medium"> · Do korekty księgowej</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatPln(rec.podsumowanie.razemBrutto)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenDocumentInWorkspace(rec.meta.documentId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold"
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        Fiszki
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenOriginalModal(rec)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold"
                      >
                        <Eye className="w-3 h-3" />
                        Skan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (w.kind === 'APPROVAL_CORRECTIONS') {
      const pending = records.filter(
        (r) =>
          r.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' ||
          r.obiegPodpisow?.status === 'OCZEKUJE_NA_PODPIS'
      );
      return (
        <div className="p-3 space-y-2">
          {pending.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Brak dokumentów oczekujących na podpis lub korektę księgową.
            </div>
          ) : (
            pending.slice(0, 10).map((rec) => {
              const needsCorrection = rec.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ';
              const reasonVal = correctionReasonById[rec.meta.documentId] ?? '';
              return (
                <div
                  key={rec.meta.documentId}
                  className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {rec.dokument.numer} · {rec.dostawca.nazwa}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {needsCorrection
                          ? `Korekta księgowa: ${rec.obiegKorekty?.requestReason || 'zgłoszona do weryfikacji'}`
                          : `Oczekuje na podpis odbioru · ${extractSiteLabel(rec)}`}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatPln(rec.podsumowanie.razemBrutto)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInWorkspace(rec.meta.documentId)}
                      className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold"
                    >
                      Otwórz fiszki
                    </button>
                    {needsCorrection && perms.canApproveCorrections && (
                      <button
                        type="button"
                        onClick={() => onApproveCorrection(rec.meta.documentId)}
                        className="px-2 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800 text-[11px] font-semibold"
                      >
                        Zatwierdź korektę
                      </button>
                    )}
                    {!needsCorrection && perms.canSignDocuments && (
                      <button
                        type="button"
                        onClick={() => onSignDocument(rec.meta.documentId, activeOperator.name)}
                        className="px-2 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800 text-[11px] font-semibold"
                      >
                        Podpisz odbiór
                      </button>
                    )}
                    {!needsCorrection && perms.canSendToAccountingReview && (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={reasonVal}
                          onChange={(e) =>
                            setCorrectionReasonById((p) => ({
                              ...p,
                              [rec.meta.documentId]: e.target.value,
                            }))
                          }
                          placeholder="Uwaga do księgowości..."
                          className="w-32 px-2 py-1 text-[11px] border border-slate-200 rounded bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onSendToAccountingReview(
                              rec.meta.documentId,
                              reasonVal || 'Do weryfikacji kwot w księgowości'
                            );
                            setCorrectionReasonById((p) => ({ ...p, [rec.meta.documentId]: '' }));
                          }}
                          className="px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-[11px] font-semibold"
                        >
                          Do księgowości
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      );
    }

    if (w.kind === 'SITE_COSTS') {
      return (
        <div className="p-3 space-y-3">
          {siteSummaryRows.length > 0 && (
            <div style={{ width: '100%', height: 155 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={siteSummaryRows.slice(0, 6)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatPln(Number(val))}
                    labelFormatter={(_, payload) =>
                      (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? ''
                    }
                  />
                  <Bar dataKey="gross" name="Brutto" fill="#1d4ed8" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white text-xs">
            {siteSummaryRows.length === 0 ? (
              <div className="p-4 text-center text-slate-500">Brak danych budów.</div>
            ) : (
              siteSummaryRows.map((row) => (
                <div key={row.fullName} className="flex items-center justify-between px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{row.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {row.docs} dok.{row.alerts > 0 ? ` · alerty: ${row.alerts}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-slate-900">{formatPln(row.gross)}</div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-end gap-2">
                      <span>Netto {formatPln(row.net)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSettlementInitialSite(row.fullName);
                          setStageView('settlements');
                        }}
                        className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[10px] font-bold transition cursor-pointer font-sans"
                      >
                        ⚖️ Rozlicz
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (w.kind === 'SUPPLIER_COSTS') {
      return (
        <div className="p-3 space-y-3">
          {supplierSummaryRows.length > 0 && (
            <div style={{ width: '100%', height: 150 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={supplierSummaryRows.slice(0, 6)}
                  margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
                >
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis hide />
                  <Tooltip
                    formatter={(val: unknown) => formatPln(Number(val))}
                    labelFormatter={(_, payload) =>
                      (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? ''
                    }
                  />
                  <Bar dataKey="gross" name="Brutto" fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white text-xs">
            {supplierSummaryRows.length === 0 ? (
              <div className="p-4 text-center text-slate-500">Brak dostawców.</div>
            ) : (
              supplierSummaryRows.map((row) => (
                <div key={row.fullName + row.nip} className="flex items-center justify-between px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{row.fullName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {row.nip ? `NIP ${row.nip} · ` : ''}
                      {row.docs} dok.
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatPln(row.gross)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (w.kind === 'ITEM_CATALOG') {
      const q = (w.filterText || '').trim().toLowerCase();
      const rows = records.flatMap((rec) =>
        rec.tabelaPozycji.map((row) => {
          const name = String(
            Object.entries(row.zWydruku).find(([k, v]) => /nazwa|towar|opis/i.test(k) && v)?.[1] ??
              `Pozycja #${row.lp}`
          );
          const gtin = String(
            Object.entries(row.zWydruku).find(([k, v]) => /gtin|ean|kod/i.test(k) && v)?.[1] ?? ''
          );
          const grossRaw =
            Object.entries(row.zWydruku).find(([k, v]) => /brutto/i.test(k) && v !== null)?.[1] ??
            Object.entries(row.wirtualneWyliczone).find(([k, v]) => /brutto/i.test(k) && v !== null)?.[1] ??
            null;
          const gross = typeof grossRaw === 'number' ? grossRaw : Number(String(grossRaw ?? '').replace(',', '.')) || 0;
          const cat = row.klasyfikacja?.categoryId
            ? formatCategoryFullLabel(row.klasyfikacja.categoryId)
            : '';
          return {
            key: `${rec.meta.documentId}_${row.lp}`,
            documentId: rec.meta.documentId,
            docNo: rec.dokument.numer,
            lp: row.lp,
            name,
            gtin,
            cat,
            gross,
          };
        })
      );
      const filtered = q
        ? rows.filter((r) => `${r.name} ${r.gtin} ${r.cat} ${r.docNo}`.toLowerCase().includes(q))
        : rows;

      return (
        <div className="p-3 space-y-2">
          <input
            type="text"
            value={w.filterText || ''}
            onChange={(e) => handleUpdateWidget(w.id, { filterText: e.target.value })}
            placeholder="Szukaj materiału, worków, GTIN, kategorii..."
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
          />
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white text-xs">
            {filtered.slice(0, 12).map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{item.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {item.docNo}
                    {item.gtin ? ` · GTIN ${item.gtin}` : ''}
                    {item.cat ? ` · ${item.cat}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatPln(item.gross)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDocumentInWorkspace(item.documentId, item.lp)}
                    className="text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    Fiszki
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="p-4 text-center text-slate-500">Brak pasujących pozycji.</div>
            )}
          </div>
        </div>
      );
    }

    // RULE_ALERTS
    const alertDocs = records.filter((r) => r.kontrolaZasadBudowy?.maNaruszenia);
    return (
      <div className="p-3 space-y-2 text-xs">
        {alertDocs.length === 0 ? (
          <div className="py-6 text-center text-slate-500">
            Brak naruszeń zasad zakupowych na budowach.
          </div>
        ) : (
          alertDocs.map((rec) => (
            <div
              key={rec.meta.documentId}
              className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {rec.dokument.numer} · {extractSiteLabel(rec)}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDocumentInWorkspace(rec.meta.documentId)}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Sprawdź fiszki
                </button>
              </div>
              {rec.kontrolaZasadBudowy?.naruszenia.slice(0, 3).map((v, i) => (
                <div key={i} className="text-[11px] text-amber-950">
                  {v.severity === 'BLOCK' ? 'Blokada' : 'Ostrzeżenie'}: {v.reason}
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    );
  };

  // Editing permissions target user
  const targetOperator =
    operators.find((o) => o.id === editingPermOperatorId) ?? activeOperator;
  const targetUserSettings = allUserSettings[targetOperator.id];
  const targetPerms =
    targetUserSettings?.permissions ??
    getDefaultPermissionsForRole(targetOperator.role);
  const targetWidgets = targetUserSettings?.widgets ?? activeSettings.widgets;
  const targetVisibleTabs = targetUserSettings?.visibleTabs ?? {
    settlements: targetOperator.role === 'SZEF',
  };
  const targetLocked = Boolean(targetUserSettings?.locked);

  const effectiveStageView: OsStageView =
    !isAdmin && (stageView === 'permissions' || stageView === 'manual')
      ? 'desktop'
      : !isAdmin && stageView === 'settlements' && !activeVisibleTabs.settlements
        ? 'desktop'
        : stageView;

  const workspaceContent = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[1000] h-screen w-screen bg-white overflow-hidden flex flex-col lg:flex-row'
          : 'h-full w-full bg-white overflow-hidden flex flex-col lg:flex-row'
      }
    >
      {/* =================================================================== */}
      {/* LEFT MAIN OS CANVAS (Fluid Stage: react-grid-layout Desktop / Views) */}
      {/* =================================================================== */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-slate-50/70 overflow-hidden relative">
        <OsControlStrip
          isAdmin={isAdmin}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          stageView={effectiveStageView}
          onChangeStageView={(v) => {
            setOpenAppKind(null);
            setStageView(v);
          }}
          widgetsCount={widgets.length}
          activeOperator={activeOperator}
          loggedInOperator={loggedInOperator}
          visibleTabs={activeVisibleTabs}
          locked={isLayoutLocked}
          hasPersonalChanges={hasPersonalChanges}
          starterUpdatedNotice={starterUpdatedNotice}
          pesamUsers={pesamUsers}
          editingTargetUid={editingTargetUid ?? activeOperator.id}
          onSelectEditingTarget={onSelectEditingTarget}
          onSaveStarterDesktop={
            onSaveStarterDesktop
              ? () => onSaveStarterDesktop(editingTargetUid ?? activeOperator.id)
              : undefined
          }
          isSavingStarter={isSavingStarterDesktop}
          onToggleLocked={
            isAdmin && onUpdateUserLocked
              ? () => onUpdateUserLocked(activeOperator.id, !isLayoutLocked)
              : undefined
          }
          onRestoreStarterDesktop={onRestoreStarterDesktop}
          onResetRoleDefaultWidgets={onResetActiveWidgets}
          showAddWidgetPicker={showAddWidgetPicker}
          onToggleAddWidgetPicker={() => setShowAddWidgetPicker((v) => !v)}
          hasLegacyLocalDesktops={hasLegacyLocalDesktops}
          onImportLegacyLocalDesktops={onImportLegacyLocalDesktops}
          roleLabels={ROLE_LABELS}
        />

        {/* Add Window / Tile Picker Drawer */}
        {effectiveStageView === 'desktop' && canEditLayout && showAddWidgetPicker && (
          <div className="bg-white border-b border-slate-200 p-4 space-y-4 max-h-[55vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Dodaj kafelek / okno na pulpit ({activeOperator.name})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddWidgetPicker(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-blue-800">
                Aplikacje systemu (ikony-puzzle)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                {BUILTIN_WIDGET_CATALOG.filter((c) => c.category === 'APP').map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => handleAddBuiltinWidget(item.kind)}
                    className="text-left rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 hover:border-blue-300 p-2.5 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900">{item.defaultTitle}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Widżety na żywo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {BUILTIN_WIDGET_CATALOG.filter((c) => c.category === 'WIDGET').map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => handleAddBuiltinWidget(item.kind)}
                    className="text-left rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-emerald-300 p-2.5 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900">{item.defaultTitle}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {visibleSavedFunctions.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-800">
                  Zapisane funkcje i skróty AI (0 zł)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {visibleSavedFunctions.map((fn) => (
                    <button
                      key={fn.id}
                      type="button"
                      onClick={() => {
                        handlePinFunctionAsWidget(fn, 'ICON');
                        setShowAddWidgetPicker(false);
                      }}
                      className="text-left rounded-lg border border-indigo-200 bg-indigo-50/40 hover:bg-indigo-100/60 p-2.5 transition-colors"
                    >
                      <div className="text-xs font-semibold text-slate-900">{fn.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{fn.summary}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MAIN STAGE BODY */}
        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {effectiveStageView === 'desktop' && openAppKind !== null && (
            <div className="space-y-3">
              {/* OS Embedded Application Window Header + Quick Taskbar Switcher */}
              <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenAppKind(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Wróć na Pulpit OS
                  </button>
                  <span className="text-xs font-bold text-slate-900">
                    {BUILTIN_WIDGET_CATALOG.find((c) => c.kind === openAppKind)?.defaultTitle ??
                      openAppKind}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {widgets
                    .filter(
                      (w) =>
                        isSystemAppKind(w.kind) &&
                        w.kind !== 'APP_ANDROID_APK' &&
                        w.kind !== openAppKind
                    )
                    .map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleOpenAppTile(w.kind)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-medium text-slate-700"
                      >
                        {w.title}
                      </button>
                    ))}
                </div>
              </div>

              {/* Embedded Unmodified FinTable Module */}
              {openAppKind === 'APP_UPLOAD' && renderUploadApp?.()}
              {openAppKind === 'APP_DATABASE' && renderDatabaseApp?.()}
              {openAppKind === 'APP_TEMPLATES' && renderTemplatesApp?.()}
              {openAppKind === 'APP_SITES' && renderSitesApp?.()}
              {openAppKind === 'APP_EMPLOYEES' && renderEmployeesApp?.()}
              {openAppKind === 'APP_MATH_SKILLS' && renderMathSkillsApp?.()}
            </div>
          )}

          {effectiveStageView === 'desktop' && openAppKind === null && (
            <>
              {/* Active AI-Composed Result Stage */}
              {activeResult && (
                <section className="rounded-xl border border-blue-200 bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900 text-white">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{activeResult.fn.name}</div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {activeResult.fn.summary}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePinFunctionAsWidget(activeResult.fn, 'ICON')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        <Pin className="w-3.5 h-3.5" />
                        Dodaj skrót na pulpit
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareTargetFn(activeResult.fn)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Udostępnij…
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveResult(null)}
                        className="p-1 text-slate-300 hover:text-white rounded"
                        title="Zamknij podgląd wyniku"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="p-4">
                    <OsUiBlockRenderer
                      result={activeResult}
                      employees={employees}
                      permissions={perms}
                      signaturePolicy={signaturePolicy}
                      knownSites={knownSites}
                      knownSuppliers={knownSuppliers}
                      paramValues={liveParamValuesByFnId[activeResult.fn.id]}
                      onChangeParamValues={(next) => handleChangeFnParams(activeResult.fn, next)}
                      allRecords={records}
                      onOpenOriginalModal={onOpenOriginalModal}
                      onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
                      onApproveSignatureDecision={onApproveSignatureDecision}
                      onRejectSignatureDecision={onRejectSignatureDecision}
                      onSignDocument={(docId) => onSignDocument(docId, activeOperator.name)}
                      onSendToAccountingReview={onSendToAccountingReview}
                      onRunSystemAction={(act) =>
                        executeSystemAction(act, activeResult.fn.spec.actionPayload)
                      }
                      getAuthToken={getAuthToken}
                    />
                  </div>
                </section>
              )}

              {/* Quiet OS Summary Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
                <span>
                  {canEditLayout
                    ? 'Pulpit jak ekran komputera: kliknij kafelek, aby otworzyć moduł, lub przeciągnij i układaj puzzle dla: '
                    : 'Układ pulpitu zablokowany przez administratora — aktywny profil: '}
                  <strong className="text-slate-900">{activeOperator.name}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  Dokumenty: {records.length} · Podpisy Tak/Nie: {totalPendingSignatures} · Auto próg:{' '}
                  {signaturePolicy.autoApproveThreshold.toFixed(2)}
                </span>
              </div>

              {/* REAL DRAGGABLE & RESIZABLE REACT-GRID-LAYOUT DESKTOP */}
              <div ref={gridContainerRef} className="w-full min-h-[420px]">
                {gridMounted && widgets.length > 0 ? (
                  <GridLayout
                    width={Math.max(320, gridWidth)}
                    layout={gridLayoutItems}
                    gridConfig={{ cols: 12, rowHeight: 46, margin: [14, 14], containerPadding: [0, 0] }}
                    dragConfig={{ enabled: canEditLayout, handle: '.os-window-drag-handle' }}
                    resizeConfig={{ enabled: canEditLayout, handles: ['se', 'e', 's'] }}
                    onLayoutChange={handleGridLayoutChange}
                  >
                    {widgets.map((w, idx) => {
                      const isIcon =
                        w.tileMode === 'ICON' ||
                        (isSystemAppKind(w.kind) && w.tileMode !== 'EXPANDED');
                      const isSystemApp = isSystemAppKind(w.kind);
                      return (
                        <div
                          key={w.id}
                          className={`rounded-xl border bg-white flex flex-col overflow-hidden transition-shadow ${
                            isIcon
                              ? 'border-slate-200/90 hover:border-blue-300 shadow-2xs hover:shadow-sm'
                              : 'border-slate-200'
                          }`}
                        >
                          <div
                            className={`${
                              canEditLayout
                                ? 'os-window-drag-handle cursor-grab active:cursor-grabbing'
                                : ''
                            } flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-100 bg-slate-50/90 select-none`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {canEditLayout && (
                                <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span className="text-[11px] font-semibold text-slate-700 truncate">
                                {isIcon ? (isSystemApp ? 'Aplikacja' : 'Skrót 0 zł') : w.title}
                              </span>
                            </div>
                            {canEditLayout && (
                              <div className="flex items-center gap-1 shrink-0">
                                {!isIcon && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateActiveWidgets(moveWidgetByOffset(widgets, w.id, -1))
                                      }
                                      disabled={idx === 0}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                      title="Przesuń wcześniej"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateActiveWidgets(moveWidgetByOffset(widgets, w.id, 1))
                                      }
                                      disabled={idx === widgets.length - 1}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                      title="Przesuń później"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const toggled = toggleWidgetColSpan(widgets, w.id).map((item) =>
                                          item.id === w.id
                                            ? {
                                                ...item,
                                                gridRect: {
                                                  ...(item.gridRect ?? w.gridRect),
                                                  w: item.colSpan === 2 ? 12 : 6,
                                                },
                                              }
                                            : item
                                        );
                                        onUpdateActiveWidgets(toggled);
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] font-mono text-slate-500 hover:text-slate-900 border border-slate-200 rounded bg-white"
                                      title="Przełącz szerokość 1/2 kolumny"
                                    >
                                      {w.gridRect.w >= 9 ? '12/12' : '6/12'}
                                    </button>
                                  </>
                                )}
                                {!isSystemApp && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateActiveWidgets(toggleWidgetTileMode(widgets, w.id))
                                    }
                                    className="p-1 text-slate-400 hover:text-blue-700"
                                    title={isIcon ? 'Rozwiń podgląd na żywo' : 'Zwiń do ikony'}
                                  >
                                    {isIcon ? (
                                      <Maximize2 className="w-3 h-3" />
                                    ) : (
                                      <Minimize2 className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveWidget(w.id)}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                  title="Usuń kafelek z pulpitu"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="flex-1 overflow-y-auto">{renderWidgetBody(w)}</div>
                        </div>
                      );
                    })}
                  </GridLayout>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                    <div className="text-sm font-semibold text-slate-800">
                      Pulpit jest pusty
                    </div>
                    <p className="text-xs text-slate-500">
                      Kliknij „Dodaj kafelek / okno” albo napisz polecenie po prawej stronie, aby przypiąć
                      skróty na pulpit.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* VIEW 2: UPRAWNIENIA UŻYTKOWNIKÓW + POLITYKA PODPISÓW (0.90)     */}
          {/* =============================================================== */}
          {(isAdmin || activeVisibleTabs.settlements) && effectiveStageView === 'settlements' && (
            <SiteSettlementWorkspace
              records={records}
              constructionSites={constructionSites}
              settlementSchemas={settlementSchemas}
              activeOperator={activeOperator}
              initialSiteName={settlementInitialSite}
              getAuthToken={getAuthToken || (async () => null)}
              onSaveSchema={(schema) => onSaveSettlementSchema?.(schema)}
              onApproveSettlement={async (updated, run) => {
                if (onApproveSettlement) {
                  await onApproveSettlement(updated, run);
                }
              }}
              onSyncFromFirestore={async () => {
                if (onSyncFromFirestore) {
                  await onSyncFromFirestore();
                }
              }}
              onOpenOriginalModal={onOpenOriginalModal}
              isSyncingFirestore={isSyncingFirestore}
            />
          )}

          {isAdmin && effectiveStageView === 'permissions' && (
            <OsPermissionsView
              signaturePolicy={signaturePolicy}
              onUpdateSignaturePolicy={onUpdateSignaturePolicy}
              pesamUsers={pesamUsers}
              operators={operators}
              targetOperator={targetOperator}
              onSelectTargetOperator={(uid) => {
                setEditingPermOperatorId(uid);
                onSelectEditingTarget?.(uid);
              }}
              targetPerms={targetPerms}
              targetWidgets={targetWidgets}
              targetVisibleTabs={targetVisibleTabs}
              targetLocked={targetLocked}
              canManagePermissions={isAdmin || perms.canManagePermissions}
              onUpdateUserPermissions={onUpdateUserPermissions}
              onToggleTargetWidgetKind={(uid, kind, enabled) => {
                const currentWidgets =
                  allUserSettings[uid]?.widgets ?? targetWidgets;
                const next = setWidgetPresenceOnDesktop(currentWidgets, kind, enabled);
                onUpdateTargetUserWidgets?.(uid, next);
              }}
              onUpdateUserVisibleTabs={(uid, nextTabs) =>
                onUpdateUserVisibleTabs?.(uid, nextTabs)
              }
              onUpdateUserLocked={(uid, nextLocked) =>
                onUpdateUserLocked?.(uid, nextLocked)
              }
              resetPersonalOnSave={resetPersonalOnSave}
              onChangeResetPersonalOnSave={(val) => onChangeResetPersonalOnSave?.(val)}
              onSaveUserSettingsToCloud={
                onSaveStarterDesktop ? (uid) => onSaveStarterDesktop(uid) : undefined
              }
              isSavingUserSettings={isSavingStarterDesktop}
              roleLabels={ROLE_LABELS}
            />
          )}

          {/* =============================================================== */}
          {/* VIEW 3: INSTRUKCJA OBSŁUGI OS + PACZKI / ŁATKI JSON             */}
          {/* =============================================================== */}
          {isAdmin && effectiveStageView === 'manual' && (
            <div className="space-y-4">
              {/* Declarative JSON Pack Import / Export */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Paczki i łatki konfiguracyjne JSON (.qdlaty.json)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Eksportuj lub dograj gotowy zestaw funkcji, zakładek Lupy AI, układu okien i
                    progów podpisów jako bezpieczny plik JSON.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportJsonPack}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Eksportuj paczkę JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => packInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Wgraj łatkę .json
                  </button>
                  <input
                    ref={packInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImportPackFile(f);
                      e.target.value = '';
                    }}
                  />
                </div>
                {packImportError && (
                  <div className="w-full rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {packImportError}
                  </div>
                )}
              </div>

              {/* Authoritative OS Manual Catalog (Tools + UI Blocks) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Instrukcja Routera: Silniki zapytań JSON ({OS_MANUAL_TOOLS.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Z tej instrukcji korzysta AI Router, gdy nie znajdzie gotowej zakładki i
                      komponuje nowe narzędzie.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {OS_MANUAL_TOOLS.map((tool) => (
                      <div key={tool.kind} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{tool.title}</span>
                          <span className="font-mono text-[10px] text-slate-500">{tool.kind}</span>
                        </div>
                        <p className="text-[11px] text-slate-600">{tool.description}</p>
                        <div className="text-[11px] text-slate-400 font-mono truncate">
                          Filtry: {tool.supportedFilters.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Biblioteka klocków interfejsu ({OS_MANUAL_UI_BLOCKS.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Z tych klocków (Recharts, TanStack Table, karty Tak/Nie, galeria podpisów)
                      QDŁATY OS składa interfejsy. Jeśli czegoś brakuje, AI informuje uczciwie.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {OS_MANUAL_UI_BLOCKS.map((blk) => (
                      <div key={blk.type} className="py-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{blk.title}</span>
                          <span className="font-mono text-[10px] text-blue-700">{blk.type}</span>
                        </div>
                        <p className="text-[11px] text-slate-600">{blk.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile AI Drawer Launch Button */}
        <button
          type="button"
          onClick={() => setMobileAiOpen(true)}
          className="lg:hidden fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-indigo-700"
        >
          <Bot className="w-4 h-4" />
          Asystent AI
        </button>
      </div>

      {/* =================================================================== */}
      {/* RIGHT PERSISTENT QDŁATY OS AI CHAT & BOOKMARKS RAIL (Pinned Full-H) */}
      {/* =================================================================== */}
      <aside
        className={`${
          mobileAiOpen
            ? 'fixed inset-x-0 bottom-0 h-[72vh] z-[1010] shadow-2xl flex'
            : 'hidden lg:flex'
        } w-full lg:w-[390px] xl:w-[420px] shrink-0 lg:h-full min-h-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex-col overflow-hidden`}
      >
        {/* Clean 2-Tab Header (exact visual DNA of Scan Modal right rail) */}
        <div className="shrink-0 p-3 border-b border-slate-200 bg-white flex items-center gap-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg flex-1">
            <button
              type="button"
              onClick={() => setRailTab('commands')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold transition-colors ${
                railTab === 'commands'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
              Rozmowa z AI
            </button>
            <button
              type="button"
              onClick={() => setRailTab('bookmarks')}
              className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors ${
                railTab === 'bookmarks'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Zakładki ({visibleSavedFunctions.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMobileAiOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            title="Zamknij panel AI"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rail Scrollable Body (independently scrolls; bottom input stays locked!) */}
        <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
          {railTab === 'commands' ? (
            <>
              {/* Starter Guidance Card (same crisp card as Scan Modal Lupa) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Bot className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Asystent QDŁATY OS</span>
                  </div>
                  {chatMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setChatMessages([]);
                        setPendingClarification(null);
                        setUnsupportedInfo(null);
                        setCommandNotice(null);
                        setCommandError(null);
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Wyczyść wątek
                    </button>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Napisz poniżej czego szukasz (np. materiały, podpisy, ranking kosztów). Najpierw
                  sprawdzam gotowe zakładki za 0 zł AI, a jeśli trzeba — pytam o tabelę lub wykres i
                  buduję nowe okno.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_COMMANDS.map((cmd) => (
                    <button
                      key={cmd.label}
                      type="button"
                      disabled={isRunningCommand}
                      onClick={() => {
                        void runOsCommand(cmd.query);
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 text-[11px] font-medium text-slate-800 transition-colors"
                    >
                      {cmd.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live AI Conversation Thread */}
              {chatMessages.length > 0 && (
                <div className="space-y-2.5">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[95%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-slate-900 text-white rounded-br-sm'
                            : 'bg-slate-50 text-slate-900 border border-slate-200 rounded-bl-sm'
                        }`}
                      >
                        {msg.badge && (
                          <div className="text-[10px] font-mono font-semibold text-indigo-700 mb-0.5">
                            QDŁATY OS · {msg.badge}
                          </div>
                        )}
                        <div>{msg.text}</div>

                        {/* Execution transparency breakdown: how AI runs the query & what functions/blocks/JSON fields it uses */}
                        {msg.role === 'ai' && msg.plan && (
                          <div className="mt-2 pt-2 border-t border-slate-200/80 space-y-1.5 text-[11px] text-slate-700">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Jak to wykonuję
                            </div>
                            {msg.plan.steps.length > 0 && (
                              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-700">
                                {msg.plan.steps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            )}
                            <div className="pt-1 space-y-0.5 text-[10px] leading-snug text-slate-600">
                              {msg.plan.engine && (
                                <div>
                                  <span className="font-semibold text-slate-700">Silnik:</span>{' '}
                                  <span className="font-mono text-slate-800">{msg.plan.engine}</span>
                                </div>
                              )}
                              {msg.plan.filters && msg.plan.filters.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-700">Filtry:</span>{' '}
                                  <span>{msg.plan.filters.join(' · ')}</span>
                                </div>
                              )}
                              {msg.plan.uiBlocks && msg.plan.uiBlocks.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-700">Klocki UI:</span>{' '}
                                  <span className="text-indigo-700 font-medium">
                                    {msg.plan.uiBlocks.join(' → ')}
                                  </span>
                                </div>
                              )}
                              {msg.plan.jsonFields && msg.plan.jsonFields.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-700">Pola JSON:</span>{' '}
                                  <span className="font-mono text-[10px] text-slate-600">
                                    {msg.plan.jsonFields.join(', ')}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {isRunningCommand && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 px-1 py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      <span>Router QDŁATY OS analizuje kontekst rozmowy, Instrukcję i JSON…</span>
                    </div>
                  )}
                </div>
              )}

              {/* Clarification Card (NEEDS_CLARIFICATION: AI asks Table vs Ranking Chart etc.) */}
              {pendingClarification && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <HelpCircle className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        {pendingClarification.question}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Wybierz układ klocków — po utworzeniu zapisze się w zakładkach (0 zł AI).
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {pendingClarification.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isRunningCommand}
                        onClick={() =>
                          void runOsCommand(opt.refinedPrompt, {
                            preferredViewOverride: opt.preferredView,
                            isClarificationAnswer: true,
                          })
                        }
                        className="w-full text-left rounded-lg border border-blue-200 bg-white hover:bg-blue-600 hover:text-white hover:border-blue-600 px-3 py-2 transition-colors group"
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        {opt.description && (
                          <div className="text-[11px] text-slate-500 group-hover:text-blue-100 mt-0.5">
                            {opt.description}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Honest Capability Gap Card (UNSUPPORTED_CAPABILITY) */}
              {unsupportedInfo && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-amber-950">
                        Tego nie złożę jeszcze z obecnych klocków OS
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        {unsupportedInfo.reason}
                      </p>
                    </div>
                  </div>
                  {unsupportedInfo.missing.length > 0 && (
                    <ul className="text-[11px] text-amber-900 list-disc pl-5 space-y-0.5">
                      {unsupportedInfo.missing.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  )}
                  {unsupportedInfo.closestAlternativeFn && (
                    <button
                      type="button"
                      onClick={() => {
                        const alt = unsupportedInfo.closestAlternativeFn!;
                        onSaveWorkspaceFunction(alt);
                        const { plan, fnContext } = buildPlanFromFunction(alt);
                        appendChatMessage(
                          'ai',
                          `Uruchomiłem najbliższą alternatywę z obecnych klocków: „${alt.name}”.`,
                          { badge: 'Alternatywa', fnContext, plan }
                        );
                        runCompiledFunction(alt);
                      }}
                      className="w-full rounded-md bg-slate-900 text-white px-3 py-2 text-xs font-semibold hover:bg-slate-800"
                    >
                      Uruchom najbliższą alternatywę: {unsupportedInfo.closestAlternativeFn.name}
                    </button>
                  )}
                </div>
              )}

              {/* Status / Notice / Error (shown for non-chat actions like pinning widgets or pack import) */}
              {commandNotice &&
                chatMessages[chatMessages.length - 1]?.text !== commandNotice && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{commandNotice}</span>
                  </div>
                )}
              {commandError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {commandError}
                </div>
              )}

              {/* Quick 0-PLN Bookmarks Shortcut List (mirroring "Szybkie zakładki CUT" in Scan Modal) */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-600">
                    Szybkie narzędzia z zakładek (0 zł AI)
                  </span>
                  <button
                    type="button"
                    onClick={() => setRailTab('bookmarks')}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Wszystkie ({visibleSavedFunctions.length})
                  </button>
                </div>
                <div className="space-y-1.5">
                  {visibleSavedFunctions.slice(0, 5).map((fn) => (
                    <button
                      key={fn.id}
                      type="button"
                      onClick={() => {
                        const { plan, fnContext } = buildPlanFromFunction(fn);
                        appendChatMessage('ai', `Uruchomiłem zakładkę „${fn.name}” (0 zł AI).`, {
                          badge: '0 zł AI',
                          fnContext,
                          plan,
                        });
                        runCompiledFunction(fn);
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50 px-3 py-2 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {fn.spec.kind === 'SEARCH_SIGNATURES' ? (
                          <Fingerprint className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : fn.spec.preferredView?.startsWith('CHART') ||
                          fn.spec.kind === 'SITE_SUMMARY' ||
                          fn.spec.kind === 'CATEGORY_SUMMARY' ? (
                          <BarChart3 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        ) : (
                          <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                        <span className="text-xs font-medium text-slate-900 truncate">
                          {fn.name}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">0 zł</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: ALL SAVED BOOKMARKS (OS Functions + Lupa Visual Bookmarks) */
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-600">
                  Zapisane funkcje i widoki QDŁATY OS ({visibleSavedFunctions.length})
                </div>
                {visibleSavedFunctions.map((fn) => {
                  const isPinned = widgets.some((w) => w.customFunctionId === fn.id);
                  return (
                    <div
                      key={fn.id}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {fn.name}
                          </div>
                          <div className="text-[11px] text-slate-500">{fn.summary}</div>
                        </div>
                        {fn.createdByModel !== 'built-in' && (
                          <button
                            type="button"
                            onClick={() => onDeleteWorkspaceFunction(fn.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            title="Usuń zakładkę"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const { plan, fnContext } = buildPlanFromFunction(fn);
                            appendChatMessage(
                              'ai',
                              `Uruchomiłem zapisaną zakładkę „${fn.name}” (0 zł AI).`,
                              { badge: '0 zł AI', fnContext, plan }
                            );
                            runCompiledFunction(fn);
                            setRailTab('commands');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800"
                        >
                          Uruchom
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePinFunctionAsWidget(fn, 'ICON')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold ${
                            isPinned
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {isPinned ? <Check className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                          {isPinned ? 'Na pulpicie' : 'Dodaj skrót'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareTargetFn(fn)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold"
                          title="Udostępnij funkcję innym osobom"
                        >
                          <Share2 className="w-3 h-3" />
                          Udostępnij
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {visualBookmarks.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Zakładki Lupy AI (wycinki CUT na skanach · {visualBookmarks.length})
                  </div>
                  {visualBookmarks.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate flex items-center gap-1.5">
                          <Bookmark className="w-3 h-3 text-slate-500 shrink-0" />
                          {b.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {b.documentType || 'Wszystkie typy'} · stref CUT:{' '}
                          {b.defaultRegions?.length ?? 0}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">Lupa</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Pinned AI Conversation Input Bar (ALWAYS visible, never scrolls off-screen) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runOsCommand(commandInput);
          }}
          className="shrink-0 p-3 border-t border-slate-200 bg-white shadow-[0_-4px_14px_-8px_rgba(15,23,42,0.12)] flex items-center gap-2"
        >
          <input
            ref={aiInputRef}
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Napisz do QDŁATY OS AI (np. worki, podpis Wacka)..."
            className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600/25 focus:border-indigo-600"
          />
          <button
            type="submit"
            disabled={isRunningCommand || !commandInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            {isRunningCommand ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Wyślij
          </button>
        </form>
      </aside>

      <OsShareFunctionModal
        fn={shareTargetFn}
        pesamUsers={pesamUsers}
        isAdmin={isAdmin}
        isSaving={isSharingFn}
        onClose={() => setShareTargetFn(null)}
        onConfirmShare={async (updatedFn, pinForUids) => {
          setIsSharingFn(true);
          try {
            if (onShareWorkspaceFunction) {
              await onShareWorkspaceFunction(updatedFn, pinForUids);
            } else {
              onSaveWorkspaceFunction(updatedFn);
            }
            setCommandNotice(
              `Udostępniono funkcję „${updatedFn.name}”${
                pinForUids?.length ? ` i przypięto ją u ${pinForUids.length} osób.` : '.'
              }`
            );
          } finally {
            setIsSharingFn(false);
          }
        }}
      />
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(workspaceContent, document.body);
  }
  return workspaceContent;
};
