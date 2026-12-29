'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calculator,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FolderKanban,
  HardHat,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Pin,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  Users,
  Wand2,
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
  addWidgetInstanceToDesktop,
  ensureWidgetGridRects,
  filterVisiblePagesForViewer,
  getDefaultOsPagesForRole,
  getDefaultPermissionsForRole,
  isSystemAppKind,
  isWidgetAllowedForOperator,
  moveWidgetByOffset,
  resolveOsDesktopPages,
  setWidgetPresenceOnDesktop,
  sortIncomingRecords,
  toggleWidgetColSpan,
  toggleWidgetTileMode,
} from '@/lib/fintable/osDesktopEngine';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ColumnInterpretationRule,
  ConstructionSite,
  ContractorTemplate,
  DocumentType,
  EmployeeProfile,
  EmployeeSignatureReference,
  FunctionSignatureHit,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsChatTurn,
  OsClarificationOption,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsFunctionalRole,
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
import {
  ComplianceAndSodKpiWidget,
  OpenDocsAgingKpiWidget,
  SettlementAiQualityKpiWidget,
} from './OsP2pKpiWidgets';
import { OsStaffAndSettingsCockpit } from './OsStaffAndSettingsCockpit';
import { OsShareFunctionModal } from './OsShareFunctionModal';
import { OsUiBlockRenderer } from './OsUiBlockRenderer';
import { SiteSettlementWorkspace } from './SiteSettlementWorkspace';
import { DirectorDeskWorkspace } from './DirectorDeskWorkspace';
import { OsDropzoneHero } from './OsDropzoneHero';
import { OsLiveQueuesBar, type QueueJumpTarget } from './OsLiveQueuesBar';
import { OsBlockPickerModal } from './OsBlockPickerModal';
import { OsWidgetConfigPopover } from './OsWidgetConfigPopover';
import {
  IngestCounterKpiWidget,
  MobileTaskMonitorWidget,
  OcrExceptionsQueueWidget,
} from './OsIngestPipelineWidgets';
import {
  SiteSettlementStatusWidget,
  SitesOverviewGridWidget,
} from './OsSitesCockpitWidgets';
import { OsMessengerWorkspace } from './OsMessengerWorkspace';
import { SiteDetailCreatorModal } from './SiteDetailCreatorModal';
import type { SitePurchaseRule } from '@/lib/fintable/types';
import type { SiteAuditSkill } from '@/lib/fintable/siteAuditSkills';
import {
  OsSlideOutAssistant,
  type OsChatMessageItem,
  type OsChatMessagePlan,
  type ReportAssistantContext,
} from './OsSlideOutAssistant';
import {
  DocumentExplorerWorkspace,
  type ExplorerFolderFilter,
} from './DocumentExplorerWorkspace';
import { MonthlyExecutiveReportWorkspace } from './MonthlyExecutiveReportWorkspace';
import { OsGrillInterviewModal } from './OsGrillInterviewModal';
import { OsFeatureRequestsModal } from './OsFeatureRequestsModal';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import type { SettlementReportRecord, SettlementRunResult, SettlementSchema } from '@/lib/fintable/types';

interface QdlatyOsWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  employees: EmployeeProfile[];
  operators: OperatorProfile[];
  activeOperator: OperatorProfile;
  loggedInOperator: OperatorProfile;
  isAdmin: boolean;
  pesamUsers?: PesamOsUserSummary[];
  availablePesamSites?: Array<{ id: string; name: string }>;
  managedSiteIds?: string[];
  preselectedUploadSiteId?: string;
  onChangePreselectedUploadSiteId?: (siteId: string) => void;
  ocrEngine?: 'standard' | 'docling';
  onChangeOcrEngine?: (engine: 'standard' | 'docling') => void;
  defaultOcrEngine?: 'standard' | 'docling';
  ocrSettingsMeta?: {
    defaultEngine: 'standard' | 'docling';
    updatedAtIso?: string;
    updatedByName?: string;
  } | null;
  isSavingOcrSettings?: boolean;
  onSaveDefaultOcrEngine?: (engine: 'standard' | 'docling') => Promise<void> | void;
  onPasteFromClipboard?: (siteId?: string) => Promise<void> | void;
  editingTargetUid?: string;
  onSelectEditingTarget?: (uid: string) => void;
  onChangeActiveOperator: (operatorId: string) => void;
  activeSettings: UserOsSettings;
  allUserSettings: Record<string, UserOsSettings>;
  onUpdateActiveWidgets: (widgets: OsDesktopWidgetConfig[]) => void;
  onUpdateActivePages?: (pages: OsDesktopPage[]) => void;
  onUploadFileDirect?: (file: File, siteId?: string, ingestTaskId?: string) => void;
  onDeleteDocument?: (documentId: string) => void;
  onReassignDocumentSite?: (params: {
    documentId: string;
    targetSiteId: string;
    targetSiteName: string;
    addAliasText?: string;
  }) => Promise<void> | void;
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
  contextDocuments?: ContextDocumentRecord[];
  getAuthToken?: () => Promise<string | null>;
  onSaveSettlementSchema?: (schema: SettlementSchema) => void;
  onDeleteSettlementSchema?: (schemaId: string) => void;
  onApproveSettlement?: (
    updatedRecords: IncomingDocumentRecord[],
    run: SettlementRunResult,
    settlementReport?: SettlementReportRecord
  ) => Promise<void>;
  onSyncFromFirestore?: () => Promise<void>;
  isSyncingFirestore?: boolean;
  renderUploadApp?: () => React.ReactNode;
  renderDatabaseApp?: () => React.ReactNode;
  renderTemplatesApp?: () => React.ReactNode;
  renderSitesApp?: () => React.ReactNode;
  onUpdateSite?: (
    siteId: string,
    patch: {
      name?: string;
      addressHint?: string;
      managerName?: string;
      managerEmail?: string;
      purchaseRules?: SitePurchaseRule[];
      inactive?: boolean;
    }
  ) => void;
  onAddSiteAlias?: (siteId: string, alias: string) => void;
  onRemoveSiteAlias?: (siteId: string, alias: string) => void;
  renderEmployeesApp?: () => React.ReactNode;
  renderMathSkillsApp?: () => React.ReactNode;
  renderGatekeepersApp?: () => React.ReactNode;
  onOpenAndroidApk?: () => void;
  templates?: ContractorTemplate[];
  onSaveColumnInterpretation?: (params: {
    templateId?: string | null;
    supplierNip: string;
    supplierName: string;
    documentType: DocumentType;
    rule: ColumnInterpretationRule;
  }) => Promise<void> | void;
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
  onUpdateTargetUserPages?: (uid: string, pages: OsDesktopPage[]) => void;
  onUpdateTargetUserOsRoles?: (uid: string, roles: OsFunctionalRole[]) => void;
  onUpdateUserManagedSites?: (uid: string, managedSiteIds: string[]) => Promise<void>;
  onRefreshPesamUsers?: () => Promise<number>;
  isRefreshingPesamUsers?: boolean;
  onUpsertEmployeeForPesamUser?: (
    pesamUser: PesamOsUserSummary,
    patch: Partial<Pick<EmployeeProfile, 'phone' | 'email' | 'deviceLabel' | 'deviceId'>>
  ) => void;
  onEnsureEmployeeForPesamUser?: (pesamUser: PesamOsUserSummary) => EmployeeProfile;
  onAddSignatureToEmployee?: (employeeId: string, ref: EmployeeSignatureReference) => void;
  onDeleteSignatureFromEmployee?: (employeeId: string, signatureId: string) => void;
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
  availablePesamSites = [],
  managedSiteIds = [],
  preselectedUploadSiteId,
  onChangePreselectedUploadSiteId,
  ocrEngine = 'standard',
  onChangeOcrEngine,
  defaultOcrEngine = 'standard',
  ocrSettingsMeta = null,
  isSavingOcrSettings = false,
  onSaveDefaultOcrEngine,
  onPasteFromClipboard,
  editingTargetUid,
  onSelectEditingTarget,
  onChangeActiveOperator: _onChangeActiveOperator,
  activeSettings,
  allUserSettings,
  onUpdateActiveWidgets,
  onUpdateActivePages,
  onUploadFileDirect,
  onDeleteDocument,
  onReassignDocumentSite,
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
  contextDocuments,
  getAuthToken,
  onSaveSettlementSchema,
  onDeleteSettlementSchema,
  onApproveSettlement,
  onSyncFromFirestore,
  isSyncingFirestore = false,
  renderUploadApp,
  renderDatabaseApp,
  renderTemplatesApp,
  renderSitesApp,
  onUpdateSite,
  onAddSiteAlias,
  onRemoveSiteAlias,
  renderEmployeesApp,
  renderMathSkillsApp,
  renderGatekeepersApp,
  onOpenAndroidApk,
  templates = [],
  onSaveColumnInterpretation,
  templatesCount = 0,
  sitesCount,
  employeesCount,
  openAppRequest = null,
  onClearOpenAppRequest,
  onShareWorkspaceFunction,
  onUpdateTargetUserWidgets,
  onUpdateTargetUserPages,
  onUpdateTargetUserOsRoles,
  onUpdateUserManagedSites,
  onRefreshPesamUsers,
  isRefreshingPesamUsers = false,
  onUpsertEmployeeForPesamUser,
  onEnsureEmployeeForPesamUser,
  onAddSignatureToEmployee,
  onDeleteSignatureFromEmployee,
  resetPersonalOnSave = true,
  onChangeResetPersonalOnSave,
}) => {
  const perms = activeSettings.permissions;
  const activeVisibleTabs = activeSettings.visibleTabs ?? {
    settlements: isAdmin,
    monthlyReports: isAdmin,
  };
  const isLayoutLocked = Boolean(activeSettings.locked);
  const canEditLayout = isAdmin || !isLayoutLocked;

  // Tryb edycji domyślnie WYŁĄCZONY (czysty tryb pracy!)
  const [isEditingDesktop, setIsEditingDesktop] = useState(false);

  // Wieloekranowe nazwane pulpity (filtrowane pod kątem uprawnień i flagi enabled)
  const rawPages = useMemo<OsDesktopPage[]>(
    () => resolveOsDesktopPages(activeSettings, activeOperator.role),
    [activeSettings, activeOperator.role]
  );
  const pages = useMemo<OsDesktopPage[]>(
    () =>
      filterVisiblePagesForViewer(
        rawPages,
        perms,
        isAdmin,
        activeVisibleTabs,
        isAdmin && isEditingDesktop
      ),
    [rawPages, perms, isAdmin, activeVisibleTabs, isEditingDesktop]
  );
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id ?? 'page_ingest');
  const appliedUrlTabRef = useRef(false);
  const [messengerUnreadCount, setMessengerUnreadCount] = useState<number>(0);
  const [pendingMessengerDraft, setPendingMessengerDraft] = useState<{
    documentId: string;
    siteId?: string;
    siteName?: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && !appliedUrlTabRef.current) {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'messenger') {
        const msgPage = pages.find(
          (p) => p.id === 'page_messenger' || /messenger/i.test(p.name)
        );
        if (msgPage) {
          appliedUrlTabRef.current = true;
          if (activePageId !== msgPage.id) {
            setActivePageId(msgPage.id);
          }
          // Usuń ?tab=messenger z adresu, aby później można było swobodnie zmieniać zakładki w Biurze
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('tab');
            window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
          } catch {
            // ignoruj
          }
          return;
        }
      }
    }
    if (pages.length > 0 && !pages.some((p) => p.id === activePageId)) {
      setActivePageId(pages[0].id);
    }
  }, [pages, activePageId]);

  useEffect(() => {
    const handleOpenMessenger = (ev: Event) => {
      const customEv = ev as CustomEvent<{
        documentId?: string;
        siteId?: string;
        siteName?: string;
      }>;
      const msgPage = pages.find(
        (p) => p.id === 'page_messenger' || /messenger/i.test(p.name)
      );
      if (msgPage) {
        setActivePageId(msgPage.id);
        setOpenAppKind(null);
        setStageView('desktop');
      }
      if (customEv?.detail?.documentId) {
        setPendingMessengerDraft({
          documentId: customEv.detail.documentId,
          siteId: customEv.detail.siteId,
          siteName: customEv.detail.siteName,
          nonce: Date.now(),
        });
      }
    };
    window.addEventListener('pesam-open-messenger', handleOpenMessenger);
    return () => window.removeEventListener('pesam-open-messenger', handleOpenMessenger);
  }, [pages]);

  useEffect(() => {
    if (!getAuthToken) return;
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/messenger', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          totalUnreadCount?: number;
          contacts?: Array<{ unreadCount?: number }>;
        } | null;
        if (json?.success && !cancelled) {
          const total =
            typeof json.totalUnreadCount === 'number'
              ? json.totalUnreadCount
              : Array.isArray(json.contacts)
                ? json.contacts.reduce(
                    (sum, c) => sum + (typeof c.unreadCount === 'number' ? c.unreadCount : 0),
                    0
                  )
                : 0;
          setMessengerUnreadCount(total);
        }
      } catch {
        // cichy fallback licznika
      }
    };
    void fetchUnread();
    const interval = window.setInterval(() => void fetchUnread(), 30000);
    const onRefresh = () => void fetchUnread();
    window.addEventListener('pesam-acceptances-updated', onRefresh);
    window.addEventListener('pesam-messenger-updated', onRefresh);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('pesam-acceptances-updated', onRefresh);
      window.removeEventListener('pesam-messenger-updated', onRefresh);
    };
  }, [getAuthToken, activePageId]);

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0],
    [pages, activePageId]
  );
  const widgets = useMemo(
    () => ensureWidgetGridRects(activePage?.widgets ?? []),
    [activePage]
  );

  // Panel Asystenta AI domyślnie SCHOWANY na prawo
  const assistantPrefKey = `qdlaty_os_assistant_open_${loggedInOperator.id}`;
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(false);
  const [reportAssistantContext, setReportAssistantContext] =
    useState<ReportAssistantContext | null>(null);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);

  // Kontekst otwarcia Przeglądarki Dokumentów
  const [explorerInitialFolder, setExplorerInitialFolder] = useState<ExplorerFolderFilter>('ALL');
  const [explorerInitialDocId, setExplorerInitialDocId] = useState<string | null>(null);
  // Wybrana budowa sterująca Pulpitem 3 (Budowy i Zasady)
  const [selectedSiteIdOnSitesDesktop, setSelectedSiteIdOnSitesDesktop] = useState<string | null>(
    constructionSites[0]?.id ?? null
  );
  const [siteCreatorModalSiteId, setSiteCreatorModalSiteId] = useState<string | null>(null);
  const [siteCreatorInitialTab, setSiteCreatorInitialTab] = useState<
    'rules' | 'manager' | 'aliases' | 'dossier'
  >('rules');
  const [showSitesDictionaryModal, setShowSitesDictionaryModal] = useState(false);
  const [fullscreenWidgetId, setFullscreenWidgetId] = useState<string | null>(null);
  const [resizingWidget, setResizingWidget] = useState<{ id: string; startY: number; startH: number } | null>(null);
  const [liveDragHeight, setLiveDragHeight] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!fullscreenWidgetId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenWidgetId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenWidgetId]);

  useEffect(() => {
    if (!resizingWidget) return;
    const onMove = (e: PointerEvent) => {
      const nextH = Math.max(180, Math.min(920, Math.round(resizingWidget.startH + (e.clientY - resizingWidget.startY))));
      setLiveDragHeight((prev) => ({ ...prev, [resizingWidget.id]: nextH }));
    };
    const onUp = (e: PointerEvent) => {
      const finalH = Math.max(180, Math.min(920, Math.round(resizingWidget.startH + (e.clientY - resizingWidget.startY))));
      setLiveDragHeight((prev) => {
        const copy = { ...prev };
        delete copy[resizingWidget.id];
        return copy;
      });
      setResizingWidget(null);
      const target = widgets.find((wg) => wg.id === resizingWidget.id);
      if (target) {
        handleUpdateWidget(target.id, {
          settings: { ...(target.settings ?? {}), customHeightPx: finalH },
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resizingWidget]);
  const [auditSkillsRefreshTick, setAuditSkillsRefreshTick] = useState(0);
  const [allSiteAuditSkills, setAllSiteAuditSkills] = useState<SiteAuditSkill[]>([]);

  useEffect(() => {
    if (!getAuthToken) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/sites/audit-skills', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return;
        const json = (await res.json()) as { success?: boolean; skills?: SiteAuditSkill[] };
        if (json.success && Array.isArray(json.skills) && !cancelled) {
          setAllSiteAuditSkills(json.skills);
        }
      } catch {
        // cichy fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAuthToken, auditSkillsRefreshTick]);

  const auditSkillsBySiteId = useMemo(() => {
    const map: Record<string, SiteAuditSkill[]> = {};
    for (const sk of allSiteAuditSkills) {
      if (!sk.siteId) continue;
      if (!map[sk.siteId]) map[sk.siteId] = [];
      map[sk.siteId].push(sk);
    }
    return map;
  }, [allSiteAuditSkills]);

  // Agent Wywiadu "Grill" (dostosowanie kart) + kolejka zapisanych zadań dla Admina
  const [grillTargetWidget, setGrillTargetWidget] = useState<OsDesktopWidgetConfig | null>(null);
  const [showFeatureRequestsModal, setShowFeatureRequestsModal] = useState(false);
  const [openFeatureRequestsCount, setOpenFeatureRequestsCount] = useState(0);

  useEffect(() => {
    if (!isAdmin || !getAuthToken) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/feature-requests', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return;
        const json = (await res.json()) as { success?: boolean; openCount?: number };
        if (json.success && !cancelled && typeof json.openCount === 'number') {
          setOpenFeatureRequestsCount(json.openCount);
        }
      } catch {
        // cichy fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, getAuthToken]);

  const commitActivePageWidgets = (nextWidgets: OsDesktopWidgetConfig[]) => {
    const updatedPages = pages.map((p) =>
      p.id === activePage?.id ? { ...p, widgets: nextWidgets } : p
    );
    if (onUpdateActivePages) {
      onUpdateActivePages(updatedPages);
    } else {
      onUpdateActiveWidgets(nextWidgets);
    }
  };

  const handleAddPage = () => {
    const newId = `page_${Date.now().toString(36)}`;
    const nextPages: OsDesktopPage[] = [
      ...pages,
      { id: newId, name: `Pulpit ${pages.length + 1}`, widgets: [] },
    ];
    onUpdateActivePages?.(nextPages);
    setActivePageId(newId);
    setIsEditingDesktop(true);
  };

  const handleRenamePage = (pageId: string, nextName: string) => {
    const nextPages = pages.map((p) => (p.id === pageId ? { ...p, name: nextName } : p));
    onUpdateActivePages?.(nextPages);
  };

  const handleDeletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((p) => p.id !== pageId);
    onUpdateActivePages?.(nextPages);
    if (activePageId === pageId) {
      setActivePageId(nextPages[0].id);
    }
  };

  // Left OS canvas views & Fullscreen mode
  const [stageView, setStageView] = useState<OsStageView>('desktop');
  const [openAppKind, setOpenAppKind] = useState<OsDesktopWidgetKind | null>(null);
  const [openOcrSettings, setOpenOcrSettings] = useState(false);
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
      // Avoid double-counting WZ documents that are already settled/matched to an Invoice (FV)
      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        cur.net += rec.podsumowanie.razemNetto ?? 0;
        cur.gross += rec.podsumowanie.razemBrutto ?? 0;
      }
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
      // Avoid double-counting WZ documents that are already settled/matched to an Invoice (FV)
      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        cur.net += rec.podsumowanie.razemNetto ?? 0;
        cur.gross += rec.podsumowanie.razemBrutto ?? 0;
      }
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
    setOpenOcrSettings(false);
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

  const handleQueueJump = (target: QueueJumpTarget) => {
    const hasEmbeddedExplorer = widgets.some((w) => w.kind === 'APP_DOCUMENT_EXPLORER');
    if (target === 'BIURO_REVIEW') {
      setExplorerInitialFolder('BIURO_REVIEW');
      setExplorerInitialDocId(null);
      if (!hasEmbeddedExplorer) {
        setStageView('desktop');
        setOpenAppKind('APP_DOCUMENT_EXPLORER');
      }
      return;
    }
    if (target === 'DRIVER_WAITING_MANAGER') {
      setExplorerInitialFolder('DRIVER_WAITING_MANAGER');
      setExplorerInitialDocId(null);
      if (!hasEmbeddedExplorer) {
        setStageView('desktop');
        setOpenAppKind('APP_DOCUMENT_EXPLORER');
      }
      return;
    }
    if (target === 'OPEN_WZ_SETTLEMENTS') {
      setOpenAppKind(null);
      setStageView('settlements');
      return;
    }
    // SIGNATURE_APPROVALS -> otwórz kolejkę podpisów fizycznych w widoku wyniku
    setOpenAppKind(null);
    setStageView('desktop');
    setActiveResult(pendingSignatureResult);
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

  // Pin any AI-composed function onto the selected named desktop page
  const handlePinFunctionAsWidget = (
    fn: WorkspaceFunction,
    mode: 'ICON' | 'EXPANDED' = 'ICON',
    targetPageId?: string
  ) => {
    onSaveWorkspaceFunction(fn);
    const destPageId = targetPageId || activePage?.id || pages[0]?.id;
    const destPage = pages.find((p) => p.id === destPageId) ?? activePage;
    if (!destPage) return;
    const already = destPage.widgets.find(
      (w) => w.customFunctionId === fn.id && w.tileMode === mode
    );
    if (already) {
      setCommandNotice(`Klocek „${fn.name}” jest już na pulpicie „${destPage.name}”.`);
      return;
    }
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
    };
    const nextPages = pages.map((p) =>
      p.id === destPage.id ? { ...p, widgets: [...p.widgets, nextWidget] } : p
    );
    onUpdateActivePages?.(nextPages);
    setCommandNotice(
      `Dodano „${fn.name}” na pulpit „${destPage.name}”.`
    );
  };

  const handleAddBuiltinWidget = (kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>) => {
    const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
    if (!meta) return;
    if (!meta.allowMultipleInstances && widgets.some((w) => w.kind === kind)) {
      setCommandNotice(`Klocek „${meta.defaultTitle}” jest już na tym pulpicie.`);
      setShowAddWidgetPicker(false);
      return;
    }
    commitActivePageWidgets(addWidgetInstanceToDesktop(widgets, kind));
    setShowAddWidgetPicker(false);
  };

  const handleUpdateWidget = (widgetId: string, patch: Partial<OsDesktopWidgetConfig>) => {
    commitActivePageWidgets(
      widgets.map((w) => (w.id === widgetId ? { ...w, ...patch } : w))
    );
  };

  const handleRemoveWidget = (widgetId: string) => {
    commitActivePageWidgets(widgets.filter((w) => w.id !== widgetId));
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
      case 'APP_DOCUMENT_EXPLORER': {
        const waitingCount = records.filter(
          (r) => getDocumentOriginStatus(r).kind === 'DRIVER_WAITING_MANAGER'
        ).length;
        return {
          icon: <FolderKanban className="w-6 h-6 text-blue-700" />,
          accentBg: 'bg-blue-50 border-blue-200',
          badgeText: waitingCount > 0 ? `${waitingCount} czeka` : `${records.length} dok.`,
          subtitle: '3-kolumnowa przeglądarka, skan, Messenger i drzewko JSON',
        };
      }
      case 'APP_MONTHLY_REPORT':
        return {
          icon: <FileSpreadsheet className="w-6 h-6 text-emerald-700" />,
          accentBg: 'bg-emerald-50 border-emerald-200',
          badgeText: 'PDF A4 + AI',
          subtitle: 'Raport zamknięcia miesiąca dla Szefa (budowa / podwykonawca)',
        };
      case 'APP_UPLOAD':
        return {
          icon: <Upload className="w-6 h-6 text-blue-700" />,
          accentBg: 'bg-blue-50 border-blue-200',
          badgeText: 'OCR + Fiszki',
          subtitle: 'Pełny analizator PDF, skanów i zdjęć WZ/FV',
        };
      case 'APP_DATABASE':
        return {
          icon: <Database className="w-6 h-6 text-slate-800" />,
          accentBg: 'bg-slate-100 border-slate-300',
          badgeText: `${records.length} dok.`,
          subtitle: 'Spływające, rejestr, koszty i katalog',
        };
      case 'APP_SETTLEMENTS': {
        const openWzCount = records.filter(
          (r) => r.dokument.typ === 'WZ' && r.stanRozliczenia?.status !== 'ROZLICZONA'
        ).length;
        return {
          icon: <FileCheck2 className="w-6 h-6 text-indigo-700" />,
          accentBg: 'bg-indigo-50 border-indigo-200',
          badgeText: openWzCount > 0 ? `${openWzCount} otw. WZ` : 'WZ ↔ FV',
          subtitle: 'Parowanie dokumentów WZ z fakturami VAT i kontrola rabatów',
        };
      }
      case 'APP_DIRECTOR_DESK':
        return {
          icon: <FileSpreadsheet className="w-6 h-6 text-purple-700" />,
          accentBg: 'bg-purple-50 border-purple-200',
          badgeText: 'DYREKCJA',
          subtitle: 'Arkusz a\'la Excel, raport AI, kategorie, przepisywanie budów i podpis do Szefa',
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
      case 'APP_GATEKEEPERS':
        return {
          icon: <ShieldCheck className="w-6 h-6 text-indigo-700" />,
          accentBg: 'bg-indigo-50 border-indigo-200',
          badgeText: 'Krok 0',
          subtitle: 'Klasyfikacja wejściowa i 3 szuflady',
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

  // Render body of each desktop window inside section layout
  const renderWidgetBody = (w: OsDesktopWidgetConfig, isFullscreenMode = false) => {
    if (w.kind === 'HERO_UPLOAD_DROPZONE') {
      return (
        <OsDropzoneHero
          recentRecords={records}
          constructionSites={constructionSites}
          managedSiteIds={managedSiteIds}
          selectedSiteId={preselectedUploadSiteId}
          onChangeSelectedSiteId={onChangePreselectedUploadSiteId}
          ocrEngine={ocrEngine}
          onChangeOcrEngine={onChangeOcrEngine}
          defaultSiteFilter={w.settings?.siteFilter}
          getAuthToken={getAuthToken}
          onUploadFileDirect={onUploadFileDirect}
          onPasteFromClipboard={onPasteFromClipboard}
          onTriggerUpload={onTriggerUpload}
          onOpenRecentExplorer={(docId) => {
            setExplorerInitialFolder('ALL');
            setExplorerInitialDocId(docId ?? null);
            const docsPage = pages.find((p) =>
              p.widgets.some((pw) => pw.kind === 'APP_DOCUMENT_EXPLORER')
            );
            if (docsPage) {
              setActivePageId(docsPage.id);
              setOpenAppKind(null);
            } else {
              setStageView('desktop');
              setOpenAppKind('APP_DOCUMENT_EXPLORER');
            }
          }}
        />
      );
    }

    if (w.kind === 'INGEST_COUNTER_KPI') {
      return (
        <IngestCounterKpiWidget
          records={records}
          settings={w.settings}
          getAuthToken={getAuthToken}
        />
      );
    }

    if (w.kind === 'MOBILE_TASK_MONITOR') {
      return (
        <MobileTaskMonitorWidget
          settings={w.settings}
          getAuthToken={getAuthToken}
          onOpenDocumentInWorkspace={(docId) => onOpenDocumentInWorkspace(docId)}
        />
      );
    }

    if (w.kind === 'OCR_EXCEPTIONS_QUEUE') {
      return (
        <OcrExceptionsQueueWidget
          records={records}
          settings={w.settings}
          onOpenDocumentInWorkspace={(docId) => onOpenDocumentInWorkspace(docId)}
        />
      );
    }

    if (w.kind === 'SITES_OVERVIEW_GRID') {
      return (
        <SitesOverviewGridWidget
          sites={constructionSites}
          records={records}
          auditSkillsBySiteId={auditSkillsBySiteId}
          selectedSiteId={selectedSiteIdOnSitesDesktop}
          hiddenSiteIds={w.settings?.hiddenSiteIds ?? []}
          isFullscreen={isFullscreenMode}
          onSelectSite={(siteId) => setSelectedSiteIdOnSitesDesktop(siteId)}
          onChangeHiddenSiteIds={(nextHiddenIds) =>
            handleUpdateWidget(w.id, {
              settings: { ...(w.settings ?? {}), hiddenSiteIds: nextHiddenIds },
            })
          }
          onToggleSiteInactive={(siteId, inactive) => onUpdateSite?.(siteId, { inactive })}
          onOpenSitesDictionaryModal={() => setShowSitesDictionaryModal(true)}
          onOpenSiteCreator={(siteId, tab) => {
            setSiteCreatorInitialTab(tab || 'rules');
            setSiteCreatorModalSiteId(siteId);
          }}
          onOpenDocumentInWorkspace={(docId) => onOpenDocumentInWorkspace(docId)}
          onOpenSettlementForSite={(siteName) => {
            setSettlementInitialSite(siteName);
            setStageView('settlements');
          }}
        />
      );
    }

    if (w.kind === 'OS_MESSENGER') {
      return (
        <OsMessengerWorkspace
          activeOperator={activeOperator}
          constructionSites={constructionSites}
          records={records}
          getAuthToken={getAuthToken}
          pendingDraft={pendingMessengerDraft}
          onConsumePendingDraft={() => setPendingMessengerDraft(null)}
        />
      );
    }

    if (w.kind === 'SITE_SETTINGS_AND_RULES') {
      return <div className="p-3">{renderSitesApp?.()}</div>;
    }

    if (w.kind === 'SITE_SETTLEMENT_STATUS') {
      return (
        <SiteSettlementStatusWidget
          sites={constructionSites}
          records={records}
          contextDocuments={contextDocuments}
          selectedSiteId={selectedSiteIdOnSitesDesktop}
          getAuthToken={getAuthToken}
          onAfterRollback={onSyncFromFirestore}
          onOpenSettlementForSite={(siteName) => {
            setSettlementInitialSite(siteName);
            setStageView('settlements');
          }}
        />
      );
    }

    if (w.kind === 'APP_DIRECTOR_DESK' && w.tileMode === 'EXPANDED') {
      return (
        <div className="p-3">
          <DirectorDeskWorkspace
            constructionSites={constructionSites}
            activeOperator={activeOperator}
            getAuthToken={getAuthToken || (async () => null)}
          />
        </div>
      );
    }

    if (w.kind === 'APP_SETTLEMENTS' && w.tileMode === 'EXPANDED') {
      return (
        <div className="p-3">
          <SiteSettlementWorkspace
            records={records}
            constructionSites={constructionSites}
            settlementSchemas={settlementSchemas}
            templates={templates}
            contextDocuments={contextDocuments}
            activeOperator={activeOperator}
            initialSiteName={settlementInitialSite}
            getAuthToken={getAuthToken || (async () => null)}
            onSaveSchema={(schema) => onSaveSettlementSchema?.(schema)}
            onDeleteSchema={onDeleteSettlementSchema}
            onApproveSettlement={async (updated, run, settlementReport) => {
              if (onApproveSettlement) {
                await onApproveSettlement(updated, run, settlementReport);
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
        </div>
      );
    }

    if (w.kind === 'OPEN_DOCS_AGING_KPI') {
      return (
        <OpenDocsAgingKpiWidget
          records={records}
          onOpenDocumentInWorkspace={(docId) => {
            const rec = records.find((r) => r.meta.documentId === docId);
            if (rec) onOpenOriginalModal(rec);
          }}
        />
      );
    }

    if (w.kind === 'SETTLEMENT_AI_QUALITY_KPI') {
      return (
        <SettlementAiQualityKpiWidget
          records={records}
          getAuthToken={getAuthToken}
        />
      );
    }

    if (w.kind === 'COMPLIANCE_AND_SOD_KPI') {
      return (
        <ComplianceAndSodKpiWidget
          records={records}
          sites={constructionSites}
          getAuthToken={getAuthToken}
        />
      );
    }

    if (w.kind === 'APP_DOCUMENT_EXPLORER' && w.tileMode === 'EXPANDED') {
      return (
        <DocumentExplorerWorkspace
          records={records}
          contextDocuments={contextDocuments}
          templates={templates}
          constructionSites={constructionSites}
          activeOperator={activeOperator}
          permissions={perms}
          initialFolder={explorerInitialFolder}
          initialDocumentId={explorerInitialDocId}
          initialSiteFilter={w.settings?.siteFilter}
          initialSourceFilter={w.settings?.sourceFilter}
          initialGroupBy={w.settings?.groupBy}
          embedded
          pendingSignaturesCount={totalPendingSignatures}
          renderSignaturesPanel={() => (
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
          )}
          getAuthToken={getAuthToken}
          onOpenOriginalModal={onOpenOriginalModal}
          onOpenDocumentInWorkspace={(docId, lineNo) => {
            setExplorerInitialDocId(docId);
            onOpenDocumentInWorkspace(docId, lineNo);
          }}
          onSignDocument={onSignDocument}
          onSendToAccountingReview={onSendToAccountingReview}
          onApproveCorrection={onApproveCorrection}
          onDeleteDocument={onDeleteDocument}
          onReassignDocumentSite={onReassignDocumentSite}
          onSaveColumnInterpretation={onSaveColumnInterpretation}
        />
      );
    }

    if (w.kind === 'LIVE_QUEUES_BAR') {
      return (
        <OsLiveQueuesBar
          records={records}
          pendingPhysicalSignatures={totalPendingSignatures}
          getAuthToken={getAuthToken}
          onSelectQueue={handleQueueJump}
        />
      );
    }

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
                    <div className="text-[11px] text-slate-500">
                      Netto {formatPln(row.net)}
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
    const explicitSiteFilter = w.settings?.siteFilter;
    const isOnSitesDesktop = activePage?.id === 'page_sites';
    const selectedSiteObj = isOnSitesDesktop
      ? constructionSites.find((s) => s.id === selectedSiteIdOnSitesDesktop) ?? null
      : null;
    const effectiveRuleSiteFilter =
      explicitSiteFilter && explicitSiteFilter !== 'ALL'
        ? explicitSiteFilter
        : selectedSiteObj?.name ?? 'ALL';
    const alertDocs = records.filter((r) => {
      if (!r.kontrolaZasadBudowy?.maNaruszenia) return false;
      if (effectiveRuleSiteFilter === 'ALL') return true;
      const lbl = extractSiteLabel(r);
      if (effectiveRuleSiteFilter === 'UNASSIGNED') {
        return !lbl || lbl === 'Nieprzypisana';
      }
      return lbl.toLowerCase() === effectiveRuleSiteFilter.toLowerCase();
    });
    return (
      <div className="p-3 space-y-2 text-xs">
        {effectiveRuleSiteFilter !== 'ALL' && (
          <div className="text-[11px] font-semibold text-slate-500">
            Filtr budowy: <span className="text-slate-900">{effectiveRuleSiteFilter === 'UNASSIGNED' ? 'Nieprzypisane' : effectiveRuleSiteFilter}</span>
          </div>
        )}
        {alertDocs.length === 0 ? (
          <div className="py-6 text-center text-slate-500">
            Brak naruszeń zasad zakupowych na budowach{effectiveRuleSiteFilter !== 'ALL' ? ` (${effectiveRuleSiteFilter})` : ''}.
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

  const openAppTitle =
    openAppKind !== null
      ? BUILTIN_WIDGET_CATALOG.find((c) => c.kind === openAppKind)?.defaultTitle ?? openAppKind
      : null;

  // Podział klocków aktywnego pulpitu na czytelne strefy bez ucinania wysokości
  const heroWidgets = widgets.filter(
    (w) => w.kind === 'HERO_UPLOAD_DROPZONE' || w.kind === 'LIVE_QUEUES_BAR'
  );
  const primaryAppWidgets = widgets.filter(
    (w) =>
      (w.kind === 'APP_DOCUMENT_EXPLORER' && w.tileMode === 'ICON') ||
      w.kind === 'APP_SETTLEMENTS' ||
      (w.kind === 'APP_DIRECTOR_DESK' && w.tileMode === 'ICON') ||
      w.kind === 'APP_MONTHLY_REPORT'
  );
  const secondaryAppWidgets = widgets.filter(
    (w) =>
      isSystemAppKind(w.kind) &&
      w.kind !== 'APP_DOCUMENT_EXPLORER' &&
      w.kind !== 'APP_SETTLEMENTS' &&
      w.kind !== 'APP_DIRECTOR_DESK' &&
      w.kind !== 'APP_MONTHLY_REPORT' &&
      w.kind !== 'APP_ANDROID_APK'
  );
  const analyticalWidgets = widgets.filter(
    (w) =>
      w.kind !== 'HERO_UPLOAD_DROPZONE' &&
      w.kind !== 'LIVE_QUEUES_BAR' &&
      ((w.kind === 'APP_DOCUMENT_EXPLORER' && w.tileMode !== 'ICON') ||
        (w.kind === 'APP_DIRECTOR_DESK' && w.tileMode !== 'ICON') ||
        !isSystemAppKind(w.kind))
  );

  const isShowingStaffCockpit =
    (isAdmin || perms.canManagePermissions) &&
    ((effectiveStageView === 'desktop' &&
      openAppKind === null &&
      activePage?.id === 'page_staff_settings') ||
      (effectiveStageView === 'desktop' && openAppKind === 'APP_EMPLOYEES') ||
      effectiveStageView === 'permissions');

  useEffect(() => {
    if (isShowingStaffCockpit && isAdmin && onRefreshPesamUsers) {
      void onRefreshPesamUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShowingStaffCockpit, isAdmin]);

  const renderStaffCockpit = () => (
    <OsStaffAndSettingsCockpit
      pesamUsers={pesamUsers}
      availableSites={availablePesamSites}
      employees={employees}
      allUserSettings={allUserSettings}
      loggedInOperator={loggedInOperator}
      selectedUid={editingPermOperatorId || loggedInOperator.id}
      onSelectUid={(uid) => {
        setEditingPermOperatorId(uid);
      }}
      isAdmin={isAdmin}
      canManagePermissions={isAdmin || perms.canManagePermissions}
      signaturePolicy={signaturePolicy}
      onUpdateSignaturePolicy={onUpdateSignaturePolicy}
      onUpdateTargetUserPages={(uid, nextPages) => onUpdateTargetUserPages?.(uid, nextPages)}
      onUpdateTargetUserOsRoles={(uid, nextRoles) => onUpdateTargetUserOsRoles?.(uid, nextRoles)}
      onUpdateUserPermissions={onUpdateUserPermissions}
      onUpdateUserVisibleTabs={(uid, nextTabs) => onUpdateUserVisibleTabs?.(uid, nextTabs)}
      onUpdateUserLocked={(uid, nextLocked) => onUpdateUserLocked?.(uid, nextLocked)}
      resetPersonalOnSave={resetPersonalOnSave}
      onChangeResetPersonalOnSave={(val) => onChangeResetPersonalOnSave?.(val)}
      onSaveUserSettingsToCloud={
        onSaveStarterDesktop ? (uid) => onSaveStarterDesktop(uid) : async () => {}
      }
      onUpdateUserManagedSites={
        onUpdateUserManagedSites ? onUpdateUserManagedSites : async () => {}
      }
      onRefreshPesamUsers={onRefreshPesamUsers}
      isRefreshingPesamUsers={isRefreshingPesamUsers}
      isSavingUserSettings={isSavingStarterDesktop}
      onUpsertEmployeeForPesamUser={
        onUpsertEmployeeForPesamUser ?? (() => {})
      }
      onAddSignatureToEmployee={onAddSignatureToEmployee ?? (() => {})}
      onEnsureEmployeeForPesamUser={
        onEnsureEmployeeForPesamUser ??
        ((u) =>
          onQuickAddEmployee({
            pesamUid: u.uid,
            name: u.displayName,
            role: u.operatorRole,
            ...(u.email ? { email: u.email } : {}),
          }))
      }
      onDeleteSignatureFromEmployee={onDeleteSignatureFromEmployee ?? (() => {})}
    />
  );

  const renderEditToolbar = (w: OsDesktopWidgetConfig, showWidthToggle = false) => {
    if (!isEditingDesktop || !canEditLayout) return null;
    const idx = widgets.findIndex((item) => item.id === w.id);
    return (
      <div className="flex items-center gap-1 shrink-0 bg-slate-100 rounded-lg px-1.5 py-0.5 border border-slate-200">
        <button
          type="button"
          onClick={() => setGrillTargetWidget(w)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
          title="Uruchom wywiad z Agentem Grill — zgłoś czego brakuje w tej karcie"
        >
          <Wand2 className="w-3 h-3" />
          Dostosuj
        </button>
        <button
          type="button"
          onClick={() => commitActivePageWidgets(moveWidgetByOffset(widgets, w.id, -1))}
          disabled={idx <= 0}
          className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
          title="Przesuń wcześniej"
        >
          <ArrowUp className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => commitActivePageWidgets(moveWidgetByOffset(widgets, w.id, 1))}
          disabled={idx >= widgets.length - 1}
          className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
          title="Przesuń później"
        >
          <ArrowDown className="w-3 h-3" />
        </button>
        {showWidthToggle && (
          <button
            type="button"
            onClick={() => commitActivePageWidgets(toggleWidgetColSpan(widgets, w.id))}
            className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-700 hover:bg-white rounded cursor-pointer"
            title="Przełącz szerokość 50% / 100%"
          >
            {w.colSpan === 2 ? '100%' : '50%'}
          </button>
        )}
        <button
          type="button"
          onClick={() => handleRemoveWidget(w.id)}
          className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
          title="Usuń z tego pulpitu"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const workspaceContent = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[1000] h-screen w-screen bg-white overflow-hidden flex flex-col lg:flex-row'
          : 'h-full w-full min-h-0 bg-white overflow-hidden flex flex-col lg:flex-row'
      }
    >
      {/* =================================================================== */}
      {/* LEFT MAIN OS CANVAS — czysty tryb pracy / wieloekranowe pulpity      */}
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
          openAppTitle={openAppTitle}
          onBackToDesktop={() => {
            setOpenAppKind(null);
            setStageView('desktop');
            setActiveResult(null);
            setReportAssistantContext(null);
          }}
          pages={pages}
          activePageId={activePage?.id ?? 'page_daily'}
          messengerUnreadCount={messengerUnreadCount}
          onSelectPage={(pid) => {
            appliedUrlTabRef.current = true;
            setActivePageId(pid);
            setOpenAppKind(null);
            setStageView('desktop');
            setActiveResult(null);
            setExplorerInitialDocId(null);
          }}
          onAddPage={handleAddPage}
          onRenamePage={handleRenamePage}
          onDeletePage={handleDeletePage}
          isEditingDesktop={isEditingDesktop}
          onToggleEditingDesktop={() => setIsEditingDesktop((v) => !v)}
          isAssistantOpen={isAssistantOpen}
          onToggleAssistant={() => setIsAssistantOpen((v) => !v)}
          onTriggerUpload={onTriggerUpload}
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
          onOpenAddBlockModal={() => setShowAddWidgetPicker(true)}
          onOpenFeatureRequests={isAdmin ? () => setShowFeatureRequestsModal(true) : undefined}
          openFeatureRequestsCount={openFeatureRequestsCount}
          hasLegacyLocalDesktops={hasLegacyLocalDesktops}
          onImportLegacyLocalDesktops={onImportLegacyLocalDesktops}
          roleLabels={ROLE_LABELS}
        />

        <OsBlockPickerModal
          open={effectiveStageView === 'desktop' && canEditLayout && showAddWidgetPicker}
          pageName={activePage?.name ?? 'Pulpit'}
          currentWidgetKinds={widgets.map((w) => w.kind)}
          currentCustomFnIds={widgets
            .filter((w) => w.customFunctionId)
            .map((w) => w.customFunctionId!)}
          permissions={perms}
          isAdmin={isAdmin}
          visibleTabs={activeVisibleTabs}
          savedFunctions={visibleSavedFunctions}
          onClose={() => setShowAddWidgetPicker(false)}
          onAddBuiltin={handleAddBuiltinWidget}
          onAddFunction={(fn, mode) => {
            handlePinFunctionAsWidget(fn, mode, activePage?.id);
            setShowAddWidgetPicker(false);
          }}
        />

        {/* MAIN STAGE BODY — pełna naturalna wysokość, zero podwójnego scrolla na pulpicie Pracownicy i Ustawienia */}
        <div
          className={
            isShowingStaffCockpit
              ? 'flex-1 min-h-0 p-3 overflow-hidden flex flex-col'
              : 'flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto space-y-5'
          }
        >
          {!isAdmin && pages.length === 0 && (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2 shadow-xs">
                <h3 className="text-base font-extrabold text-slate-900">
                  Brak aktywnych pulpitów biurowych dla Twojego konta
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Administrator nie włączył obecnie żadnego pulpitu w module Biuro (QDŁATY OS) dla tego konta PESAM. Skontaktuj się z administratorem, jeśli potrzebujesz dostępu.
                </p>
              </div>
            </div>
          )}

          {isShowingStaffCockpit && renderStaffCockpit()}

          {!isShowingStaffCockpit && effectiveStageView === 'desktop' && openAppKind !== null && (
            <div className="space-y-3">
              {openAppKind === 'APP_DOCUMENT_EXPLORER' && (
                <DocumentExplorerWorkspace
                  records={records}
                  contextDocuments={contextDocuments}
                  templates={templates}
                  constructionSites={constructionSites}
                  activeOperator={activeOperator}
                  permissions={perms}
                  initialFolder={explorerInitialFolder}
                  initialDocumentId={explorerInitialDocId}
                  pendingSignaturesCount={totalPendingSignatures}
                  renderSignaturesPanel={() => (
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
                  )}
                  getAuthToken={getAuthToken}
                  onOpenOriginalModal={onOpenOriginalModal}
                  onOpenDocumentInWorkspace={(docId, lineNo) => {
                    setExplorerInitialDocId(docId);
                    onOpenDocumentInWorkspace(docId, lineNo);
                  }}
                  onSignDocument={onSignDocument}
                  onSendToAccountingReview={onSendToAccountingReview}
                  onApproveCorrection={onApproveCorrection}
                  onDeleteDocument={onDeleteDocument}
                  onReassignDocumentSite={onReassignDocumentSite}
                  onSaveColumnInterpretation={onSaveColumnInterpretation}
                />
              )}
              {openAppKind === 'APP_MONTHLY_REPORT' && (
                <MonthlyExecutiveReportWorkspace
                  records={records}
                  constructionSites={constructionSites}
                  activeOperator={activeOperator}
                  isAdmin={isAdmin}
                  getAuthToken={getAuthToken}
                  onOpenOriginalModal={onOpenOriginalModal}
                  onAskAiAboutReport={(ctx) => {
                    setReportAssistantContext(ctx);
                    setIsAssistantOpen(true);
                  }}
                />
              )}
              {openAppKind === 'APP_DIRECTOR_DESK' && (
                <DirectorDeskWorkspace
                  constructionSites={constructionSites}
                  activeOperator={activeOperator}
                  getAuthToken={getAuthToken || (async () => null)}
                />
              )}
              {openAppKind === 'APP_UPLOAD' && renderUploadApp?.()}
              {openAppKind === 'APP_DATABASE' && renderDatabaseApp?.()}
              {openAppKind === 'APP_TEMPLATES' && renderTemplatesApp?.()}
              {openAppKind === 'APP_SITES' && renderSitesApp?.()}
              {openAppKind === 'APP_EMPLOYEES' && renderEmployeesApp?.()}
              {openAppKind === 'APP_MATH_SKILLS' && renderMathSkillsApp?.()}
              {openAppKind === 'APP_GATEKEEPERS' && renderGatekeepersApp?.()}
            </div>
          )}

          {!isShowingStaffCockpit && effectiveStageView === 'desktop' && openAppKind === null && pages.length > 0 && (
            <>
              {/* STREFA 1: Dropzone i Kolejki Dnia na Żywo */}
              {heroWidgets.map((w) => (
                <div key={w.id} className="space-y-1.5">
                  {isEditingDesktop && (
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-slate-500">{w.title}</span>
                      {renderEditToolbar(w, false)}
                    </div>
                  )}
                  {renderWidgetBody(w)}
                </div>
              ))}

              {/* STREFA 2A: Główne Moduły Operacyjne (Poziom 1 — duże karty ze statusem na żywo) */}
              {primaryAppWidgets.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-0.5">
                    Moduły operacyjne
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {primaryAppWidgets.map((w) => {
                      const meta = getAppTileMeta(w.kind);
                      return (
                        <div
                          key={w.id}
                          className="rounded-2xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md transition-all p-5 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => handleOpenAppTile(w.kind)}
                              className="flex items-start gap-3.5 text-left flex-1 min-w-0 cursor-pointer group"
                            >
                              <div
                                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${meta.accentBg}`}
                              >
                                {meta.icon}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700 leading-snug">
                                  {w.title}
                                </div>
                                <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                                  {meta.subtitle}
                                </div>
                              </div>
                            </button>
                            {renderEditToolbar(w, false)}
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-mono font-semibold text-slate-700">
                              {meta.badgeText}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenAppTile(w.kind)}
                              className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                            >
                              Otwórz →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* STREFA 2B: Kartoteki i konfiguracja (Poziom 2 — kompaktowe pigułki) */}
              {(() => {
                const hasEmbeddedDocExplorer = analyticalWidgets.some(
                  (w) => w.kind === 'APP_DOCUMENT_EXPLORER'
                );
                const visibleSecondary = secondaryAppWidgets.filter((w) => {
                  // Na pulpicie z wbudowanym Centrum Dokumentów ukrywamy zdublowane skróty
                  // (Archiwum, Materiały i Podpisy są teraz bezpośrednio wewnątrz Centrum Dokumentów).
                  if (
                    hasEmbeddedDocExplorer &&
                    (w.kind === 'APP_DATABASE' ||
                      w.kind === 'ITEM_CATALOG' ||
                      w.kind === 'SIGNATURE_APPROVALS') &&
                    !isEditingDesktop
                  ) {
                    return false;
                  }
                  return true;
                });
                const isRegistryPage =
                  activePage?.id === 'page_registry' ||
                  visibleSecondary.some(
                    (w) => w.kind === 'APP_TEMPLATES' || w.kind === 'APP_MATH_SKILLS'
                  );
                if (visibleSecondary.length === 0 && !isRegistryPage) return null;
                return (
                  <section className="space-y-3">
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-0.5">
                        Kartoteki i narzędzia
                      </h3>
                      <div className="flex flex-wrap gap-2.5">
                        {visibleSecondary.map((w) => {
                          const meta = getAppTileMeta(w.kind);
                          return (
                            <div
                              key={w.id}
                              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs px-3 py-2 transition"
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenAppTile(w.kind)}
                                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-blue-700 cursor-pointer"
                              >
                                <span className="text-slate-600">{w.title}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] text-slate-600">
                                  {meta.badgeText}
                                </span>
                              </button>
                              {renderEditToolbar(w, false)}
                            </div>
                          );
                        })}
                        {isRegistryPage &&
                          renderGatekeepersApp &&
                          !visibleSecondary.some((w) => w.kind === 'APP_GATEKEEPERS') && (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs px-3 py-2 transition">
                              <button
                                type="button"
                                onClick={() => handleOpenAppTile('APP_GATEKEEPERS')}
                                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-indigo-700 cursor-pointer"
                              >
                                <span className="text-slate-600">Bramkarze</span>
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 font-mono text-[10px] font-bold text-indigo-700">
                                  Krok 0
                                </span>
                              </button>
                            </div>
                          )}
                        {isRegistryPage && onSaveDefaultOcrEngine && (
                          <div
                            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 transition ${
                              openOcrSettings
                                ? 'border-indigo-500 bg-indigo-50/70 shadow-xs'
                                : 'border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setOpenOcrSettings((prev) => !prev)}
                              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-indigo-700 cursor-pointer"
                            >
                              <span className={openOcrSettings ? 'text-indigo-800' : 'text-slate-700'}>
                                Ustawienia odczytu
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                                  defaultOcrEngine === 'docling'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {defaultOcrEngine === 'docling' ? 'Document AI' : 'Standard'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {isRegistryPage && openOcrSettings && onSaveDefaultOcrEngine && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4 max-w-3xl">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              Domyślny silnik odczytu dokumentów
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Wybrana opcja zostanie zapisana w systemie jako domyślna przy każdym otwarciu Biura.
                              Na ekranie wgrywania dokumentów nadal możesz ją jednorazowo przełączyć.
                            </p>
                          </div>
                          {ocrSettingsMeta?.updatedAtIso && (
                            <span className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                              Zapisano:{' '}
                              {new Date(ocrSettingsMeta.updatedAtIso).toLocaleString('pl-PL')}
                              {ocrSettingsMeta.updatedByName
                                ? ` · ${ocrSettingsMeta.updatedByName}`
                                : ''}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            disabled={isSavingOcrSettings}
                            onClick={() => void onSaveDefaultOcrEngine('standard')}
                            className={`text-left rounded-xl border p-3.5 transition cursor-pointer disabled:opacity-60 ${
                              defaultOcrEngine === 'standard'
                                ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900/15'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900">
                                Standard (Gemini Vision)
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  defaultOcrEngine === 'standard'
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {defaultOcrEngine === 'standard' ? 'Aktywny domyślnie' : 'Wybierz'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                              Obecny silnik multimodalny PESAM — bezpośredni odczyt obrazu przez Gemini Vision,
                              z podświetlaniem współrzędnych wierszy (bbox) i weryfikacją big.js.
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={isSavingOcrSettings}
                            onClick={() => void onSaveDefaultOcrEngine('docling')}
                            className={`text-left rounded-xl border p-3.5 transition cursor-pointer disabled:opacity-60 ${
                              defaultOcrEngine === 'docling'
                                ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600/20'
                                : 'border-slate-200 bg-white hover:border-indigo-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-indigo-950">
                                Document AI (Layout Parser)
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  defaultOcrEngine === 'docling'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-indigo-50 text-indigo-700'
                                }`}
                              >
                                {defaultOcrEngine === 'docling' ? 'Aktywny domyślnie' : 'Wybierz'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                              Google Cloud Document AI Layout Parser — precyzyjna struktura tabel (zachowanie pustych kolumn jak PKWiU),
                              automatyczne owijanie JPG/PNG w PDF, kontekstowy triage AI i pełne schematy PESAM.
                            </p>
                          </button>
                        </div>

                        {ocrEngine !== defaultOcrEngine && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                            <span>
                              W bieżącej sesji masz ręcznie przełączony silnik na{' '}
                              <strong>{ocrEngine === 'docling' ? 'Document AI' : 'Standard'}</strong>.
                            </span>
                            {onChangeOcrEngine && (
                              <button
                                type="button"
                                onClick={() => onChangeOcrEngine(defaultOcrEngine)}
                                className="font-bold underline hover:text-amber-950 cursor-pointer"
                              >
                                Przywróć domyślny ({defaultOcrEngine === 'docling' ? 'Document AI' : 'Standard'})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* STREFA 3: Widżety analityczne — kompaktowy układ bez scrollowania + 1-klik Pełny ekran + rozciąganie wysokości */}
              {analyticalWidgets.length > 0 && (
                <section className="grid grid-cols-1 xl:grid-cols-2 gap-3 pb-4">
                  {analyticalWidgets
                    .filter((w) => {
                      // Na pulpicie „Budowy i Zasady” z głównym oknem budów ukrywamy
                      // zdublowane bloki pod spodem (Alerty zasad są w zakładce wewnątrz, a Rozliczenia mają własny pulpit).
                      const hasSitesOverview = analyticalWidgets.some(
                        (aw) => aw.kind === 'SITES_OVERVIEW_GRID'
                      );
                      if (
                        activePage?.id === 'page_sites' &&
                        hasSitesOverview &&
                        !isEditingDesktop &&
                        (w.kind === 'SITE_SETTINGS_AND_RULES' ||
                          w.kind === 'RULE_ALERTS' ||
                          w.kind === 'SITE_SETTLEMENT_STATUS')
                      ) {
                        return false;
                      }
                      // Na pulpicie „Dokumenty i Obieg” z wbudowanym Centrum Dokumentów ukrywamy
                      // zdublowane bloki pod spodem — wszystko jest jedną aplikacją (Dokumenty / Materiały / Podpisy).
                      const hasEmbeddedDocExplorer = analyticalWidgets.some(
                        (aw) => aw.kind === 'APP_DOCUMENT_EXPLORER'
                      );
                      if (
                        hasEmbeddedDocExplorer &&
                        !isEditingDesktop &&
                        (w.kind === 'INCOMING_FEED' ||
                          w.kind === 'APPROVAL_CORRECTIONS' ||
                          w.kind === 'ITEM_CATALOG' ||
                          w.kind === 'SIGNATURE_APPROVALS' ||
                          w.kind === 'LIVE_QUEUES_BAR')
                      ) {
                        return false;
                      }
                      return true;
                    })
                    .map((w) => {
                      const isIcon = w.tileMode === 'ICON';
                      const isWide = w.colSpan === 2 && !isIcon;
                      const customH = liveDragHeight[w.id] ?? w.settings?.customHeightPx;
                      const isSitesPageLower =
                        activePage?.id === 'page_sites' &&
                        (w.kind === 'RULE_ALERTS' || w.kind === 'SITE_SETTLEMENT_STATUS');
                      const isStandaloneFullPageWidget =
                        w.kind === 'APP_DOCUMENT_EXPLORER' ||
                        w.kind === 'APP_SETTLEMENTS' ||
                        w.kind === 'APP_DIRECTOR_DESK' ||
                        w.kind === 'SITE_SETTLEMENT_STATUS' ||
                        w.kind === 'SITES_OVERVIEW_GRID' ||
                        w.kind === 'OS_MESSENGER' ||
                        w.kind === 'OS_STAFF_AND_SETTINGS';
                      const shouldCapViewportHeight =
                        !customH && !isStandaloneFullPageWidget && !isSitesPageLower && analyticalWidgets.length > 1;
                      return (
                        <div
                          key={w.id}
                          className={`${
                            isWide ? 'xl:col-span-2' : ''
                          } rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col`}
                        >
                          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
                            <div className="min-w-0 flex items-center gap-2">
                              <h3 className="text-xs font-bold text-slate-900 truncate">{w.title}</h3>
                              {w.settings?.siteFilter && w.settings.siteFilter !== 'ALL' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-semibold text-blue-700 shrink-0">
                                  {w.settings.siteFilter === 'UNASSIGNED'
                                    ? 'Nieprzypisane'
                                    : w.settings.siteFilter}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {w.kind !== 'CUSTOM_FUNCTION' &&
                                Boolean(
                                  BUILTIN_WIDGET_CATALOG.find((c) => c.kind === w.kind)
                                    ?.configurableFields?.length
                                ) && (
                                  <OsWidgetConfigPopover
                                    widget={w}
                                    constructionSites={constructionSites}
                                    onSave={(patch) =>
                                      handleUpdateWidget(w.id, {
                                        title: patch.title,
                                        settings: patch.settings,
                                      })
                                    }
                                  />
                                )}
                              {!isIcon && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(w.id, { colSpan: isWide ? 1 : 2 })
                                  }
                                  title={isWide ? 'Zmniejsz do połowy szerokości' : 'Rozciągnij na pełną szerokość'}
                                  className="p-1 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                >
                                  <MoveHorizontal className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setFullscreenWidgetId(w.id)}
                                title="Pełny ekran (1 kliknięcie)"
                                className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>
                              {renderEditToolbar(w, !isIcon)}
                            </div>
                          </div>
                          <div
                            className={`flex-1 overflow-y-auto ${
                              !customH && isSitesPageLower
                                ? 'max-h-[34vh]'
                                : shouldCapViewportHeight
                                  ? 'max-h-[44vh]'
                                  : ''
                            }`}
                            style={customH ? { height: `${customH}px` } : undefined}
                          >
                            {renderWidgetBody(w, false)}
                          </div>
                          {/* Dolny uchwyt rozciągania wysokości przez użytkownika (podwójny klik resetuje) */}
                          <div
                            role="separator"
                            aria-orientation="horizontal"
                            title="Przeciągnij w górę/dół aby zmienić wysokość (podwójny klik = auto)"
                            onPointerDown={(e) => {
                              const bodyEl = e.currentTarget.previousElementSibling as HTMLElement | null;
                              const startH = customH ?? bodyEl?.getBoundingClientRect().height ?? 260;
                              setResizingWidget({ id: w.id, startY: e.clientY, startH });
                            }}
                            onDoubleClick={() =>
                              handleUpdateWidget(w.id, {
                                settings: { ...(w.settings ?? {}), customHeightPx: undefined },
                              })
                            }
                            className="h-2 bg-slate-50 hover:bg-indigo-100 border-t border-slate-100 cursor-ns-resize flex items-center justify-center group transition-colors"
                          >
                            <span className="w-10 h-0.5 rounded-full bg-slate-300 group-hover:bg-indigo-500" />
                          </div>
                        </div>
                      );
                    })}
                </section>
              )}

              {widgets.length === 0 && (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
                  <div className="text-sm font-bold text-slate-900">
                    Ten pulpit („{activePage?.name}”) jest jeszcze pusty
                  </div>
                  <p className="text-xs text-slate-500">
                    Dodaj wybrane moduły, wykresy lub zapisane funkcje AI.
                  </p>
                  {canEditLayout && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingDesktop(true);
                        setShowAddWidgetPicker(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                    >
                      + Dodaj pierwszy klocek
                    </button>
                  )}
                </div>
              )}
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
              templates={templates}
              contextDocuments={contextDocuments}
              activeOperator={activeOperator}
              initialSiteName={settlementInitialSite}
              getAuthToken={getAuthToken || (async () => null)}
              onSaveSchema={(schema) => onSaveSettlementSchema?.(schema)}
              onDeleteSchema={onDeleteSettlementSchema}
              onApproveSettlement={async (updated, run, settlementReport) => {
                if (onApproveSettlement) {
                  await onApproveSettlement(updated, run, settlementReport);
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

      </div>

      <OsSlideOutAssistant
        open={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        starterCommands={STARTER_COMMANDS}
        chatMessages={chatMessages}
        onClearChat={() => {
          setChatMessages([]);
          setPendingClarification(null);
          setUnsupportedInfo(null);
          setCommandNotice(null);
          setCommandError(null);
        }}
        commandInput={commandInput}
        onChangeCommandInput={setCommandInput}
        onSubmitCommand={(q, opts) => void runOsCommand(q, opts)}
        isRunningCommand={isRunningCommand}
        pendingClarification={pendingClarification}
        unsupportedInfo={unsupportedInfo}
        onRunAlternative={(alt) => {
          onSaveWorkspaceFunction(alt);
          const { plan, fnContext } = buildPlanFromFunction(alt);
          appendChatMessage(
            'ai',
            `Uruchomiłem najbliższą alternatywę: „${alt.name}”.`,
            { badge: 'Alternatywa', fnContext, plan }
          );
          runCompiledFunction(alt);
        }}
        commandNotice={commandNotice}
        commandError={commandError}
        reportContext={reportAssistantContext}
        onClearReportContext={() => setReportAssistantContext(null)}
        onOpenCitedDocument={(docId) => {
          const found = records.find((r) => r.meta.documentId === docId);
          if (found) onOpenOriginalModal(found);
        }}
        getAuthToken={getAuthToken}
      />

      <OsGrillInterviewModal
        widget={grillTargetWidget}
        activeOperator={loggedInOperator}
        getAuthToken={getAuthToken}
        onClose={() => setGrillTargetWidget(null)}
        onSavedRequest={(title) => {
          setOpenFeatureRequestsCount((c) => c + 1);
          setCommandNotice(`Zapisano zadanie z wywiadu Grill: „${title}”.`);
        }}
      />

      <OsFeatureRequestsModal
        open={showFeatureRequestsModal}
        getAuthToken={getAuthToken}
        onClose={() => setShowFeatureRequestsModal(false)}
        onCountChange={setOpenFeatureRequestsCount}
      />

      {activeResult && (
        <div
          className="fixed inset-0 z-[1040] bg-slate-950/60 backdrop-blur-xs p-2 sm:p-4 flex items-center justify-center"
          onClick={() => {
            setPinMenuOpen(false);
            setActiveResult(null);
          }}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-blue-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-900 text-white shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{activeResult.fn.name}</div>
                <div className="text-[11px] text-slate-300 truncate">
                  {activeResult.fn.summary}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 relative">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPinMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    Przypnij na pulpit…
                  </button>
                  {pinMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl py-1 z-30">
                      {pages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            handlePinFunctionAsWidget(activeResult.fn, 'EXPANDED', p.id);
                            setPinMenuOpen(false);
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs hover:bg-blue-50 font-medium cursor-pointer"
                        >
                          Na pulpit: <strong>{p.name}</strong>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShareTargetFn(activeResult.fn)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Udostępnij
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPinMenuOpen(false);
                    setActiveResult(null);
                  }}
                  className="p-1.5 text-slate-300 hover:text-white rounded cursor-pointer"
                  title="Zamknij podgląd wyniku"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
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
          </div>
        </div>
      )}

      {fullscreenWidgetId && (() => {
        const fw = widgets.find((wg) => wg.id === fullscreenWidgetId);
        if (!fw) return null;
        return (
          <div
            className="fixed inset-0 z-[1050] bg-slate-950/60 backdrop-blur-xs p-2 sm:p-4 flex flex-col"
            onClick={() => setFullscreenWidgetId(null)}
          >
            <div
              className="flex-1 rounded-2xl border-2 border-indigo-400 bg-white shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-2">
                <h3 className="text-sm font-black truncate">{fw.title}</h3>
                <button
                  type="button"
                  onClick={() => setFullscreenWidgetId(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Wróć do oryginalnego rozmiaru (Esc)</span>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-1">
                {renderWidgetBody(fw, true)}
              </div>
            </div>
          </div>
        );
      })()}

      {showSitesDictionaryModal && (
        <div
          className="fixed inset-0 z-[1055] bg-slate-950/60 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => setShowSitesDictionaryModal(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900">
                Słownik budów — dodawanie, edycja i zasady zakupowe
              </h3>
              <button
                type="button"
                onClick={() => setShowSitesDictionaryModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {renderSitesApp?.()}
            </div>
          </div>
        </div>
      )}

      <SiteDetailCreatorModal
        site={constructionSites.find((s) => s.id === siteCreatorModalSiteId) ?? null}
        allRecords={records}
        pesamUsers={pesamUsers}
        initialTab={siteCreatorInitialTab}
        getAuthToken={getAuthToken}
        onClose={() => setSiteCreatorModalSiteId(null)}
        onUpdateSite={(siteId, patch) => onUpdateSite?.(siteId, patch)}
        onAddAlias={(siteId, alias) => onAddSiteAlias?.(siteId, alias)}
        onRemoveAlias={(siteId, alias) => onRemoveSiteAlias?.(siteId, alias)}
        onOpenDocumentInWorkspace={(docId) => {
          setSiteCreatorModalSiteId(null);
          onOpenDocumentInWorkspace(docId);
        }}
        onSkillsChanged={() => setAuditSkillsRefreshTick((t) => t + 1)}
      />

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
