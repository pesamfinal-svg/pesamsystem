'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  FileSearch,
  LogIn,
  LogOut,
  Maximize2,
  Monitor,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AgentTracePanel } from '@/components/fintable/AgentTracePanel';
import { ConstructionSitesView } from '@/components/fintable/ConstructionSitesView';
import { DocumentViewer } from '@/components/fintable/DocumentViewer';
import { EmployeesSignaturesView } from '@/components/fintable/EmployeesSignaturesView';
import { ErrorBoundary } from '@/components/fintable/ErrorBoundary';
import { QdlatyOsWorkspace } from '@/components/fintable/QdlatyOsWorkspace';
import type { HelpBiuroAction } from '@/lib/help/pesamHelpManual';
import {
  type FiszkaId,
  FiszkaWorkspace,
  getFiszkaFocusViewport,
} from '@/components/fintable/FiszkaWorkspace';
import {
  type DatabaseSubTab,
  DocumentsDatabaseWorkspace,
} from '@/components/fintable/DocumentsDatabaseWorkspace';
import {
  applyPipelineEvent,
  createInitialPipelineState,
  LivePipelineFlowchart,
  type LivePipelineState,
} from '@/components/fintable/LivePipelineFlowchart';
import { MathAndSkillsView } from '@/components/fintable/MathAndSkillsView';
import { GatekeepersView } from '@/components/fintable/GatekeepersView';
import { GatekeeperDecisionModal } from '@/components/fintable/GatekeeperModals';
import {
  OriginalDocumentModal,
  type OriginalPreviewRequest,
} from '@/components/fintable/OriginalDocumentModal';
import { TemplatesLibraryView } from '@/components/fintable/TemplatesLibraryView';
import AndroidApkReleaseModal from '@/components/shared/AndroidApkReleaseModal';
import {
  buildProductMemoryKeys,
  evaluateApprovalWorkflow,
  evaluateSitePurchaseRules,
  getDepartmentIdFromCategory,
  normalizeProductKey,
} from '@/lib/fintable/categoryCatalog';
import { hasSameDocumentContent } from '@/lib/fintable/documentDeduplication';
import {
  clearAllDocumentOriginalFiles,
  deleteDocumentOriginalFile,
  getDocumentOriginalFile,
  saveDocumentOriginalFile,
} from '@/lib/fintable/documentImageStore';
import { captureCurrentDeviceOrigin } from '@/lib/fintable/deviceInfo';
import {
  computeDatabaseKpis,
  extractSiteLabel,
  flattenIncomingLineItems,
} from '@/lib/fintable/documentsDatabaseAnalytics';
import { auth, googleProvider } from '@/lib/fintable/firebase';
import {
  deleteTemplateFromFirestore,
  fetchUserAudits,
  fetchUserTemplates,
  saveDocumentAuditToFirestore,
  saveTemplateToFirestore,
} from '@/lib/fintable/firestoreStore';
import { getTemplateLifecycleStatus, getTemplateSchemaVersion } from '@/lib/fintable/incomingRouter';
import { fmtMoney, normalizeNip, verifyDocumentMath } from '@/lib/fintable/mathEngine';
import { PRESET_CONTRACTOR_TEMPLATES } from '@/lib/fintable/presetTemplates';
import { normalizeSiteText } from '@/lib/fintable/siteMatcher';
import {
  approveTemplateVersion,
  findMatchingContractorTemplate,
  synthesizeContractorTemplate,
} from '@/lib/fintable/templateSynthesizer';
import { DEFAULT_SIGNATURE_POLICY } from '@/lib/fintable/osCapabilityManual';
import {
  OS_DESKTOP_LAYOUT_VERSION,
  applyCorrectionToIncomingRecord,
  buildNextEmployeeSignatureVersion,
  getDefaultOsWidgetsForRole,
  rehydrateDocumentForWorkspace,
  requestAccountingCorrection,
  resolveUserOsSettings,
  upsertPhysicalSignatureOnRecord,
} from '@/lib/fintable/osDesktopEngine';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  isFieldOnlyOperator,
  isOsAdmin,
  pesamUserToOperator,
  resolveDefaultUploadSiteId,
} from '@/lib/fintable/osAccess';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import { ContextDocumentWorkspaceCard } from '@/components/fintable/ContextDocumentWorkspaceCard';
import {
  deleteOsEmployee,
  deleteSharedOsFunction,
  fetchDesktopForUser,
  fetchMyOsDesktop,
  fetchOsEmployees,
  fetchOsUsersAndSites,
  fetchSharedOsFunctions,
  saveDefaultOcrEngine,
  saveMyPersonalWidgets,
  type OcrSettingsConfig,
  saveStarterDesktopForUser,
  updateUserManagedSites,
  upsertOsEmployee,
  upsertSharedOsFunction,
} from '@/lib/fintable/osDesktopStore';
import { DEFAULT_WORKSPACE_FUNCTIONS } from '@/lib/fintable/workspaceFunctions';
import {
  SignatureDecisionDialog,
  type SignatureDecisionPayload,
} from './SignatureDecisionDialog';
import {
  DocumentIngestWizardModal,
  type DocumentIngestWizardResult,
  type DocumentIngestWizardSession,
} from './DocumentIngestWizardModal';
import type {
  AgentAnalysisResult,
  AgentStreamEvent,
  AgentTraceStep,
  BoundingBox,
  ColumnInterpretationRule,
  ConstructionSite,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentAuditRecord,
  DocumentClassificationProfile,
  DocumentGatekeeperClassification,
  DocumentType,
  EmployeeProfile,
  EmployeeSignatureReference,
  ExtractedFinancialDocument,
  FunctionSignatureHit,
  GatekeeperDecisionRequiredPayload,
  GatekeeperResolutionOverride,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsFunctionalRole,
  OsVisibleTabs,
  PesamOsUserSummary,
  PhysicalSignatureVerification,
  ProductCategoryMemoryEntry,
  QdlatyOsJsonPack,
  SettlementReportRecord,
  SettlementRunResult,
  SettlementSchema,
  SignaturePolicyConfig,
  SiteDossierCustomEntry,
  SitePurchaseRule,
  StoredOsDesktop,
  UserOsSettings,
  VisualCommandBookmark,
  WorkspaceFunction,
} from '@/lib/fintable/types';

type ActiveWorkspace = 'upload' | 'database' | 'os';
type ActiveTab = 'analyzer' | 'templates' | 'sites' | 'employees' | 'math-skills';

const LOCAL_TEMPLATES_KEY = 'fintable_saved_templates_v2';
const LOCAL_INCOMING_DOCS_KEY = 'fintable_incoming_documents_v1';
const LOCAL_SITES_KEY = 'fintable_construction_sites_v1';
const LOCAL_CATEGORY_MEMORY_KEY = 'fintable_category_memory_v1';
const LOCAL_VISUAL_BOOKMARKS_KEY = 'fintable_visual_bookmarks_v1';
const LOCAL_EMPLOYEES_KEY = 'fintable_employees_v1';
const LOCAL_WORKSPACE_FUNCTIONS_KEY = 'fintable_workspace_functions_v1';
const LOCAL_QDLATY_OS_SETTINGS_KEY = 'fintable_qdlaty_os_settings_v1';
const LOCAL_QDLATY_SIGNATURE_POLICY_KEY = 'fintable_qdlaty_signature_policy_v1';
const LOCAL_DEFAULT_OCR_ENGINE_KEY = 'fintable_default_ocr_engine_v1';
const LOCAL_SETTLEMENT_SCHEMAS_KEY = 'fintable_settlement_schemas_v1';
const DELETED_PRESETS_KEY = 'fintable_deleted_preset_templates_v1';

const GUEST_OPERATOR: OperatorProfile = {
  id: 'guest',
  name: 'Użytkownik PESAM',
  role: 'PRACOWNIK',
};

function storedDesktopToUserOsSettings(d: StoredOsDesktop): UserOsSettings {
  return {
    operatorId: d.uid,
    widgets: d.widgets,
    ...(Array.isArray(d.pages) ? { pages: d.pages } : {}),
    ...(typeof d.layoutVersion === 'number' ? { layoutVersion: d.layoutVersion } : {}),
    ...(Array.isArray(d.osRoles) ? { osRoles: d.osRoles } : {}),
    permissions: d.permissions,
    visibleTabs: d.visibleTabs,
    ...(Array.isArray(d.personalWidgets) ? { personalWidgets: d.personalWidgets } : {}),
    ...(Array.isArray(d.personalPages) ? { personalPages: d.personalPages } : {}),
    ...(d.personalUpdatedAtIso ? { personalUpdatedAtIso: d.personalUpdatedAtIso } : {}),
    locked: Boolean(d.locked),
    starterUpdatedAtIso: d.updatedAtIso,
    updatedByUid: d.updatedByUid,
    updatedAtIso: d.updatedAtIso,
  };
}

function loadDeletedPresetIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_PRESETS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function mergeWithPresets(existing: ContractorTemplate[]): ContractorTemplate[] {
  const deleted = loadDeletedPresetIds();
  const presetById = new Map(PRESET_CONTRACTOR_TEMPLATES.map((p) => [p.id, p]));
  const merged = existing.map((tpl) => {
    const preset = presetById.get(tpl.id);
    if (!preset) return tpl;
    const needsBlueprint = Boolean(preset.extractionRules.layoutBlueprint && !tpl.extractionRules.layoutBlueprint);
    const needsClassification = Boolean(
      preset.extractionRules.classificationProfile && !tpl.extractionRules.classificationProfile
    );
    const needsDocTypeUpgrade = tpl.documentType === 'INNY' && preset.documentType !== 'INNY';
    const needsVirtualColsUpgrade =
      preset.columns.some((c) => c.columnSource === 'VIRTUAL') &&
      !tpl.columns.some((c) => c.columnSource === 'VIRTUAL');
    const needsAuditSkillsUpgrade = Boolean(
      preset.mathProfile?.auditSkillIds?.length && !tpl.mathProfile?.auditSkillIds?.length
    );
    if (
      needsBlueprint ||
      needsClassification ||
      needsDocTypeUpgrade ||
      needsVirtualColsUpgrade ||
      needsAuditSkillsUpgrade
    ) {
      return {
        ...tpl,
        documentType: needsDocTypeUpgrade ? preset.documentType : tpl.documentType,
        templateName: needsDocTypeUpgrade ? preset.templateName : tpl.templateName,
        ...(needsVirtualColsUpgrade ? { columns: preset.columns } : {}),
        ...(needsAuditSkillsUpgrade && tpl.mathProfile && preset.mathProfile
          ? {
              mathProfile: {
                ...tpl.mathProfile,
                auditSkillIds: preset.mathProfile.auditSkillIds,
                usesCustomFallbackFormula: preset.mathProfile.usesCustomFallbackFormula ?? false,
              },
            }
          : {}),
        extractionRules: {
          ...tpl.extractionRules,
          ...(needsBlueprint ? { layoutBlueprint: preset.extractionRules.layoutBlueprint } : {}),
          ...(needsClassification
            ? { classificationProfile: preset.extractionRules.classificationProfile }
            : {}),
        },
      };
    }
    return tpl;
  });
  const byId = new Map(merged.map((t) => [t.id, t]));
  for (const preset of PRESET_CONTRACTOR_TEMPLATES) {
    if (!byId.has(preset.id) && !deleted.has(preset.id)) {
      merged.push(preset);
    }
  }
  return merged;
}

function loadLocalTemplates(): ContractorTemplate[] {
  try {
    const raw = localStorage.getItem(LOCAL_TEMPLATES_KEY);
    if (!raw) return mergeWithPresets([]);
    const parsed = JSON.parse(raw) as ContractorTemplate[];
    return mergeWithPresets(Array.isArray(parsed) ? parsed : []);
  } catch {
    return mergeWithPresets([]);
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Nie udało się odczytać pliku.'));
    reader.readAsDataURL(file);
  });
}

function loadLocalSites(): ConstructionSite[] {
  try {
    const raw = localStorage.getItem(LOCAL_SITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ConstructionSite[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalIncomingDocuments(): IncomingDocumentRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_INCOMING_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as IncomingDocumentRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalCategoryMemory(): ProductCategoryMemoryEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_CATEGORY_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ProductCategoryMemoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalOperator(): OperatorProfile {
  return GUEST_OPERATOR;
}

function loadLocalVisualBookmarks(): VisualCommandBookmark[] {
  try {
    const raw = localStorage.getItem(LOCAL_VISUAL_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VisualCommandBookmark[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalEmployees(): EmployeeProfile[] {
  try {
    const raw = localStorage.getItem(LOCAL_EMPLOYEES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EmployeeProfile[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((emp) => ({
        ...emp,
        signatureReferences: Array.isArray(emp.signatureReferences) ? emp.signatureReferences : [],
      }));
    }
    return [];
  } catch {
    return [];
  }
}

function loadLocalWorkspaceFunctions(): WorkspaceFunction[] {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_FUNCTIONS_KEY);
    if (!raw) return DEFAULT_WORKSPACE_FUNCTIONS;
    const parsed = JSON.parse(raw) as WorkspaceFunction[];
    if (!Array.isArray(parsed)) return DEFAULT_WORKSPACE_FUNCTIONS;
    const byId = new Map(parsed.map((f) => [f.id, f]));
    for (const def of DEFAULT_WORKSPACE_FUNCTIONS) {
      if (!byId.has(def.id)) {
        byId.set(def.id, def);
      }
    }
    return Array.from(byId.values());
  } catch {
    return DEFAULT_WORKSPACE_FUNCTIONS;
  }
}

function loadLocalOsSettings(): Record<string, UserOsSettings> {
  try {
    const raw = localStorage.getItem(LOCAL_QDLATY_OS_SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UserOsSettings>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadLocalSignaturePolicy(): SignaturePolicyConfig {
  try {
    const raw = localStorage.getItem(LOCAL_QDLATY_SIGNATURE_POLICY_KEY);
    if (!raw) return DEFAULT_SIGNATURE_POLICY;
    const parsed = JSON.parse(raw) as Partial<SignaturePolicyConfig>;
    return {
      autoApproveThreshold:
        typeof parsed.autoApproveThreshold === 'number'
          ? parsed.autoApproveThreshold
          : DEFAULT_SIGNATURE_POLICY.autoApproveThreshold,
      reviewMinThreshold:
        typeof parsed.reviewMinThreshold === 'number'
          ? parsed.reviewMinThreshold
          : DEFAULT_SIGNATURE_POLICY.reviewMinThreshold,
      autoAddApprovedAsNewVersion:
        typeof parsed.autoAddApprovedAsNewVersion === 'boolean'
          ? parsed.autoAddApprovedAsNewVersion
          : DEFAULT_SIGNATURE_POLICY.autoAddApprovedAsNewVersion,
    };
  } catch {
    return DEFAULT_SIGNATURE_POLICY;
  }
}

function loadLocalDefaultOcrEngine(): 'standard' | 'docling' {
  try {
    const raw = localStorage.getItem(LOCAL_DEFAULT_OCR_ENGINE_KEY);
    return raw === 'docling' ? 'docling' : 'standard';
  } catch {
    return 'standard';
  }
}

function loadLocalSettlementSchemas(): SettlementSchema[] {
  try {
    const raw = localStorage.getItem(LOCAL_SETTLEMENT_SCHEMAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SettlementSchema[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function FinTableWorkspace() {
  const { user: pesamUser } = useAuth();
  const isAdmin = useMemo(() => isOsAdmin(pesamUser), [pesamUser]);
  const [activeWorkspace, setActiveWorkspace] = useState<ActiveWorkspace>('os');
  const [openOsAppRequest, setOpenOsAppRequest] = useState<OsDesktopWidgetKind | null>(null);
  const [resetPersonalOnSave, setResetPersonalOnSave] = useState<boolean>(true);
  const [showAndroidApkModal, setShowAndroidApkModal] = useState(false);
  const [signatureDecisionQueue, setSignatureDecisionQueue] = useState<IncomingDocumentRecord[]>([]);
  const [savingSignatureDecision, setSavingSignatureDecision] = useState(false);
  const [duplicateConflict, setDuplicateConflict] = useState<{
    incomingDoc: IncomingDocumentRecord;
    existingDocumentId: string;
    existingSummary?: {
      documentId: string;
      numer: string;
      typ: string;
      dataWystawienia: string;
      dostawca: string;
      budowa: string;
      razemNetto: number | null;
      razemBrutto: number | null;
      statusPodpisu: string;
      savedAtIso: string;
    };
    error: string;
    overwriting?: boolean;
    previewingOriginal?: boolean;
  } | null>(null);
  const [pendingSiteConflictHint, setPendingSiteConflictHint] = useState<{
    rawText: string;
    sourceLabel: string;
    chosenSiteId: string;
    chosenSiteName: string;
    aiSuggestedSiteId?: string;
    aiSuggestedSiteName?: string;
    isConflict: boolean;
    documentId: string;
  } | null>(null);
  const [pendingDraftTemplateAlert, setPendingDraftTemplateAlert] = useState<{
    template: ContractorTemplate;
    documentId?: string;
    documentNumber?: string;
    isAmbiguous?: boolean;
    reason?: string;
  } | null>(null);
  const [isNotifyingDraftTemplate, setIsNotifyingDraftTemplate] = useState(false);
  const [ingestWizardSession, setIngestWizardSession] =
    useState<DocumentIngestWizardSession | null>(null);
  const [savingIngestWizard, setSavingIngestWizard] = useState(false);
  const [contextDocuments, setContextDocuments] = useState<ContextDocumentRecord[]>([]);
  const [activeContextDoc, setActiveContextDoc] = useState<ContextDocumentRecord | null>(null);
  const [activeSiteKnowledge, setActiveSiteKnowledge] = useState<{
    siteName: string;
    taxonomyKey: string;
    categoryLabel: string;
    entry?: SiteDossierCustomEntry;
    classification?: DocumentGatekeeperClassification;
  } | null>(null);
  const reanalyzeCarryoverRef = useRef<{
    replaceDocId: string;
    originalRecord?: IncomingDocumentRecord;
    obiegPodpisow?: IncomingDocumentRecord['obiegPodpisow'];
    polaDodatkowe?: IncomingDocumentRecord['polaDodatkowe'];
  } | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analyzer');
  const [activeDatabaseTab, setActiveDatabaseTab] = useState<DatabaseSubTab>('incoming');
  const [openedFromWorkspace, setOpenedFromWorkspace] = useState<ActiveWorkspace | null>(null);
  const [hasPendingDocumentEdits, setHasPendingDocumentEdits] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [pesamUsers, setPesamUsers] = useState<PesamOsUserSummary[]>([]);
  const [availablePesamSites, setAvailablePesamSites] = useState<Array<{ id: string; name: string }>>([]);
  const [isRefreshingPesamUsers, setIsRefreshingPesamUsers] = useState(false);
  const [preselectedUploadSiteId, setPreselectedUploadSiteId] = useState<string>('');
  const [uploadHasPhysicalSignature, setUploadHasPhysicalSignature] = useState<boolean>(false);
  const hasAutoSelectedSiteRef = useRef<boolean>(false);
  const [editingTargetUid, setEditingTargetUid] = useState<string>('');
  const [isSavingStarterDesktop, setIsSavingStarterDesktop] = useState(false);
  const [osInitialFullscreen, setOsInitialFullscreen] = useState<boolean | undefined>(undefined);
  const [hasLegacyLocalDesktops, setHasLegacyLocalDesktops] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_QDLATY_OS_SETTINGS_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return Boolean(parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0);
    } catch {
      return false;
    }
  });
  const personalSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const globalUploadRef = useRef<HTMLInputElement>(null);

  // Saved Contractor Templates, Incoming Document Records (Module 2), Construction Sites, Employees, Category Memory, Visual Bookmarks & Audits
  const [templates, setTemplates] = useState<ContractorTemplate[]>(loadLocalTemplates);
  const [incomingDocuments, setIncomingDocuments] = useState<IncomingDocumentRecord[]>(
    loadLocalIncomingDocuments
  );
  const [constructionSites, setConstructionSites] = useState<ConstructionSite[]>(loadLocalSites);
  const [employees, setEmployees] = useState<EmployeeProfile[]>(loadLocalEmployees);
  const [productCategoryMemory, setProductCategoryMemory] = useState<ProductCategoryMemoryEntry[]>(
    loadLocalCategoryMemory
  );
  const [visualBookmarks, setVisualBookmarks] = useState<VisualCommandBookmark[]>(
    loadLocalVisualBookmarks
  );
  const [workspaceFunctions, setWorkspaceFunctions] = useState<WorkspaceFunction[]>(
    loadLocalWorkspaceFunctions
  );
  const [userOsSettingsMap, setUserOsSettingsMap] =
    useState<Record<string, UserOsSettings>>(loadLocalOsSettings);
  const [signaturePolicy, setSignaturePolicy] =
    useState<SignaturePolicyConfig>(loadLocalSignaturePolicy);
  const [settlementSchemas, setSettlementSchemas] = useState<SettlementSchema[]>(
    loadLocalSettlementSchemas
  );
  const [isSyncingFirestoreDocs, setIsSyncingFirestoreDocs] = useState(false);
  const [activeOperator, setActiveOperator] = useState<OperatorProfile>(loadLocalOperator);
  const [originalPreviewRequest, setOriginalPreviewRequest] =
    useState<OriginalPreviewRequest | null>(null);
  const [isClassifyingUncategorized, setIsClassifyingUncategorized] = useState(false);
  const [audits, setAudits] = useState<DocumentAuditRecord[]>([]);

  // Uploaded file state
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedMimeType, setUploadedMimeType] = useState<string | null>(null);
  const [uploadedFileData, setUploadedFileData] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);

  const [documentState, setDocumentState] = useState<ExtractedFinancialDocument | null>(null);
  const [strategy, setStrategy] = useState<'economical' | 'precise'>('economical');
  const [defaultOcrEngine, setDefaultOcrEngine] = useState<'standard' | 'docling'>(
    loadLocalDefaultOcrEngine
  );
  const [ocrSettingsMeta, setOcrSettingsMeta] = useState<OcrSettingsConfig | null>(null);
  const [isSavingOcrSettings, setIsSavingOcrSettings] = useState(false);
  const [ocrEngine, setOcrEngine] = useState<'standard' | 'docling'>(loadLocalDefaultOcrEngine);

  // Agent execution state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentTrace, setAgentTrace] = useState<AgentTraceStep[]>([]);
  const [pipelineState, setPipelineState] = useState<LivePipelineState | null>(null);
  const [pendingGatekeeperDecision, setPendingGatekeeperDecision] = useState<{
    payload: GatekeeperDecisionRequiredPayload;
    filePayload: { base64: string; mimeType: string };
    fileName?: string | null;
    explicitSiteId?: string;
    ingestTaskId?: string;
  } | null>(null);
  const [activeIncomingDocId, setActiveIncomingDocId] = useState<string | null>(null);
  const [modelStrategyUsed, setModelStrategyUsed] = useState<string>(
    'gemini-3.5-flash + gemini-4-hydrogen'
  );
  const [totalDurationMs, setTotalDurationMs] = useState<number>(0);

  // Save feedback state
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isSavingAudit, setIsSavingAudit] = useState(false);
  const [confirmQuickClear, setConfirmQuickClear] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [selectedLineNo, setSelectedLineNo] = useState<number | null>(null);
  const [replaySignal, setReplaySignal] = useState(0);
  const [activeFiszka, setActiveFiszka] = useState<FiszkaId>('items');
  const [isPanelExpanded, setIsPanelExpanded] = useState(false);
  const [magnifierHighlight, setMagnifierHighlight] = useState<{
    bbox: BoundingBox;
    label: string;
    found: boolean;
  } | null>(null);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl && uploadedPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPreviewUrl);
      }
    };
  }, [uploadedPreviewUrl]);

  // Subscribe to Firebase Auth and load Firestore data when signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [cloudTemplates, cloudAudits] = await Promise.all([
            fetchUserTemplates(nextUser.uid),
            fetchUserAudits(nextUser.uid),
          ]);
          setTemplates(mergeWithPresets(cloudTemplates));
          setAudits(cloudAudits);
        } catch (err) {
          console.error('Firestore load error:', err);
        }
      } else {
        setTemplates(loadLocalTemplates());
        setAudits([]);
      }
    });
    return unsub;
  }, []);

  // Persist local templates when not signed in
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_INCOMING_DOCS_KEY, JSON.stringify(incomingDocuments.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [incomingDocuments]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify(templates));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [templates, user]);

  // Persist construction sites dictionary locally
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_SITES_KEY, JSON.stringify(constructionSites));
    } catch {
      // Ignore storage quota errors
    }
  }, [constructionSites]);

  // Persist product category dictionary (Layer 1 O(1) memory) locally
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_CATEGORY_MEMORY_KEY,
        JSON.stringify(productCategoryMemory.slice(0, 600))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [productCategoryMemory]);

  useEffect(() => {
    return () => {
      if (personalSaveTimerRef.current) {
        clearTimeout(personalSaveTimerRef.current);
      }
    };
  }, []);

  // Persist user's Lupa AI visual command bookmarks locally
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_VISUAL_BOOKMARKS_KEY, JSON.stringify(visualBookmarks.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [visualBookmarks]);

  // Persist employees & their SVG vector signatures locally
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_EMPLOYEES_KEY, JSON.stringify(employees.slice(0, 200)));
    } catch {
      // Ignore storage quota errors
    }
  }, [employees]);

  // Persist user's Command OS functions & per-user pinned widget preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_WORKSPACE_FUNCTIONS_KEY,
        JSON.stringify(workspaceFunctions.slice(0, 120))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceFunctions]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_QDLATY_OS_SETTINGS_KEY, JSON.stringify(userOsSettingsMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [userOsSettingsMap]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_QDLATY_SIGNATURE_POLICY_KEY, JSON.stringify(signaturePolicy));
    } catch {
      // Ignore storage quota errors
    }
  }, [signaturePolicy]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_SETTLEMENT_SCHEMAS_KEY, JSON.stringify(settlementSchemas));
    } catch {
      // Ignore storage quota errors
    }
  }, [settlementSchemas]);

  const getFintableAuthToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const loggedInOperator = useMemo<OperatorProfile>(() => {
    if (pesamUser) return pesamUserToOperator(pesamUser);
    if (user) {
      return {
        id: user.uid,
        name: user.displayName || user.email || 'Użytkownik PESAM',
        role: 'PRACOWNIK',
        ...(user.email ? { email: user.email } : {}),
      };
    }
    return GUEST_OPERATOR;
  }, [pesamUser, user]);

  // Keep activeOperator locked to loggedInOperator for non-admins; default for admin
  useEffect(() => {
    if (!isAdmin) {
      setActiveOperator(loggedInOperator);
      setEditingTargetUid(loggedInOperator.id);
      return;
    }
    setActiveOperator((prev) =>
      prev.id === 'guest' ? loggedInOperator : prev
    );
    setEditingTargetUid((prev) => prev || loggedInOperator.id);
  }, [isAdmin, loggedInOperator]);

  // Load current user's desktop, employees/signatures (+ PESAM users & sites if admin) from Firestore API
  useEffect(() => {
    let cancelled = false;
    const loadOsFromServer = async () => {
      const token = await getFintableAuthToken();
      if (!token || cancelled) return;
      try {
        const myRes = await fetchMyOsDesktop(token);
        if (cancelled) return;
        if (myRes?.desktop) {
          const mapped = storedDesktopToUserOsSettings(myRes.desktop);
          setUserOsSettingsMap((prev) => ({
            ...prev,
            [myRes.desktop!.uid]: mapped,
          }));
        }
        if (myRes?.signaturePolicy) {
          setSignaturePolicy(myRes.signaturePolicy);
        }
        if (myRes?.ocrSettings?.defaultEngine) {
          const savedEngine = myRes.ocrSettings.defaultEngine;
          setDefaultOcrEngine(savedEngine);
          setOcrSettingsMeta(myRes.ocrSettings);
          setOcrEngine(savedEngine);
          try {
            localStorage.setItem(LOCAL_DEFAULT_OCR_ENGINE_KEY, savedEngine);
          } catch {
            // ignore storage errors
          }
        }
        if (isAdmin) {
          const { users: usersList, availableSites } = await fetchOsUsersAndSites(token);
          if (!cancelled && usersList.length > 0) {
            setPesamUsers(usersList);
          }
          if (!cancelled && availableSites.length > 0) {
            setAvailablePesamSites(availableSites);
          }
        }
        // Synchronizuj bazę pracowników i wzorów podpisów SVG z Firestore (+ jednorazowa migracja z localStorage)
        const remoteEmployees = await fetchOsEmployees(token).catch(() => []);
        if (!cancelled) {
          const localRaw = loadLocalEmployees();
          if (remoteEmployees.length > 0) {
            const byKey = new Map<string, EmployeeProfile>();
            for (const re of remoteEmployees) {
              byKey.set(re.pesamUid || re.id, re);
            }
            for (const le of localRaw) {
              const k = le.pesamUid || le.id;
              if (!byKey.has(k)) {
                byKey.set(k, le);
                void upsertOsEmployee(token, le).catch(() => {});
              }
            }
            setEmployees(Array.from(byKey.values()));
          } else if (localRaw.length > 0) {
            for (const le of localRaw) {
              void upsertOsEmployee(token, le).catch(() => {});
            }
          }
        }
        const sharedFns = await fetchSharedOsFunctions(token).catch(() => []);
        if (!cancelled && sharedFns.length > 0) {
          setWorkspaceFunctions((prev) => {
            const map = new Map<string, WorkspaceFunction>();
            for (const f of prev) map.set(f.id, f);
            for (const f of sharedFns) map.set(f.id, f);
            return Array.from(map.values());
          });
        }
      } catch (err) {
        console.warn('[FinTable] Nie udało się pobrać pulpitu OS z serwera:', err);
      }
    };
    if (user || pesamUser) {
      void loadOsFromServer();
    }
    return () => {
      cancelled = true;
    };
  }, [user, pesamUser, isAdmin, getFintableAuthToken]);

  // Automatyczny domyślny wybór budowy dla Kierownika (na podstawie managedSiteIds z PESAM)
  useEffect(() => {
    if (hasAutoSelectedSiteRef.current) return;
    if (!pesamUser || constructionSites.length === 0) return;
    const defaultSiteId = resolveDefaultUploadSiteId(
      pesamUser.managedSiteIds,
      constructionSites,
      isAdmin,
      loggedInOperator.role
    );
    if (defaultSiteId) {
      setPreselectedUploadSiteId(defaultSiteId);
      hasAutoSelectedSiteRef.current = true;
    }
  }, [pesamUser, constructionSites, isAdmin, loggedInOperator.role]);

  // When admin selects another PESAM user to configure their starter desktop, load it from Firestore
  useEffect(() => {
    if (!isAdmin || !editingTargetUid || editingTargetUid === loggedInOperator.id) return;
    let cancelled = false;
    const loadTarget = async () => {
      const token = await getFintableAuthToken();
      if (!token || cancelled) return;
      try {
        const desktop = await fetchDesktopForUser(token, editingTargetUid);
        if (cancelled || !desktop) return;
        setUserOsSettingsMap((prev) => ({
          ...prev,
          [editingTargetUid]: storedDesktopToUserOsSettings(desktop),
        }));
      } catch {
        // fallback to role defaults
      }
    };
    void loadTarget();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, editingTargetUid, loggedInOperator.id, getFintableAuthToken]);

  const handleSyncFromFirestore = useCallback(async (opts?: { replaceLocal?: boolean }) => {
    const token = await getFintableAuthToken();
    if (!token) return;
    setIsSyncingFirestoreDocs(true);
    try {
      const res = await fetch('/api/fintable/os/sync-documents', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return;
      const json = (await res.json()) as {
        success?: boolean;
        documents?: IncomingDocumentRecord[];
        settlementSchemas?: SettlementSchema[];
        sites?: Array<{ id: string; name: string; aliases: string[] }>;
        contextDocuments?: ContextDocumentRecord[];
      };
      if (!res.ok || !json.success) return;

      if (Array.isArray(json.contextDocuments)) {
        setContextDocuments(json.contextDocuments);
      }

      if (Array.isArray(json.documents)) {
        setIncomingDocuments((prev) => {
          const remoteIds = new Set(json.documents!.map((d) => d.meta.documentId));
          const map = new Map<string, IncomingDocumentRecord>();
          // Zachowaj lokalne niezesynchronizowane jeszcze dokumenty (nie zaczynające się od del_/audit_),
          // chyba że wymuszono pełne zastąpienie (np. po czyszczeniu danych w Strefie Admina)
          if (!opts?.replaceLocal) {
            for (const localDoc of prev) {
              const lid = localDoc.meta.documentId;
              if (!lid.startsWith('del_') && !lid.startsWith('audit_') && !remoteIds.has(lid)) {
                map.set(lid, localDoc);
              }
            }
          }
          for (const remoteDoc of json.documents!) {
            map.set(remoteDoc.meta.documentId, remoteDoc);
          }
          return Array.from(map.values())
            .sort((a, b) =>
              (b.meta?.processedAtIso || b.dokument.dataWystawienia || '').localeCompare(
                a.meta?.processedAtIso || a.dokument.dataWystawienia || ''
              )
            )
            .slice(0, 250);
        });
      }

      if (Array.isArray(json.settlementSchemas)) {
        setSettlementSchemas(json.settlementSchemas);
        try {
          localStorage.setItem(LOCAL_SETTLEMENT_SCHEMAS_KEY, JSON.stringify(json.settlementSchemas));
        } catch {
          // ignore
        }
      }

      if (Array.isArray(json.sites) && json.sites.length > 0) {
        setConstructionSites((prev) => {
          const byName = new Map(prev.map((s) => [s.name.trim().toLowerCase(), s]));
          for (const rs of json.sites!) {
            const key = rs.name.trim().toLowerCase();
            const existing = byName.get(key);
            if (!existing) {
              byName.set(key, {
                id: rs.id,
                name: rs.name,
                aliases: rs.aliases || [],
              });
            } else if (Array.isArray(rs.aliases) && rs.aliases.length > 0) {
              const seen = new Set(existing.aliases.map((a) => normalizeSiteText(a)));
              const mergedAliases = [...existing.aliases];
              for (const ra of rs.aliases) {
                const norm = normalizeSiteText(ra);
                if (norm && !seen.has(norm)) {
                  seen.add(norm);
                  mergedAliases.push(ra);
                }
              }
              if (mergedAliases.length !== existing.aliases.length) {
                byName.set(key, { ...existing, aliases: mergedAliases });
              }
            }
          }
          return Array.from(byName.values());
        });
      }
    } catch (err) {
      console.error('[FinTable] Sync from Firestore warning:', err);
    } finally {
      setIsSyncingFirestoreDocs(false);
    }
  }, [getFintableAuthToken]);

  useEffect(() => {
    if (user) {
      void handleSyncFromFirestore();
    }
  }, [user, handleSyncFromFirestore]);

  useEffect(() => {
    const onAdminReset = (ev: Event) => {
      const detail = (ev as CustomEvent<{ targets?: string[] }>).detail;
      const targets = Array.isArray(detail?.targets) ? detail.targets : [];
      const clearedAllDocs = targets.includes('fintable_documents');
      const clearedContextDocs = targets.includes('fintable_context_documents');
      const touchedDocs =
        clearedAllDocs ||
        clearedContextDocs ||
        targets.includes('fintable_exception_documents') ||
        targets.includes('documentAudits') ||
        targets.includes('reconciled_deliveries') ||
        targets.includes('doc_messenger_notes') ||
        targets.includes('doc_signatures');
      if (clearedAllDocs) {
        setIncomingDocuments([]);
        setActiveIncomingDocId(null);
        try {
          localStorage.removeItem(LOCAL_INCOMING_DOCS_KEY);
        } catch {
          // ignore
        }
        void clearAllDocumentOriginalFiles().catch(() => {});
      }
      if (clearedContextDocs) {
        setContextDocuments([]);
        setActiveContextDoc(null);
      }
      if (targets.includes('contractorTemplates')) {
        setTemplates([]);
        setProductCategoryMemory([]);
        setVisualBookmarks([]);
        try {
          localStorage.removeItem(LOCAL_TEMPLATES_KEY);
          localStorage.removeItem(LOCAL_CATEGORY_MEMORY_KEY);
          localStorage.removeItem(LOCAL_VISUAL_BOOKMARKS_KEY);
        } catch {
          // ignore
        }
      }
      if (targets.includes('settlement_schemas')) {
        setSettlementSchemas([]);
        try {
          localStorage.removeItem(LOCAL_SETTLEMENT_SCHEMAS_KEY);
        } catch {
          // ignore
        }
      }
      if (touchedDocs || targets.includes('settlement_schemas') || targets.includes('contractorTemplates')) {
        void handleSyncFromFirestore({ replaceLocal: true });
      }
    };
    window.addEventListener('pesam-admin-data-reset', onAdminReset);
    const onSiteAliasAdded = (ev: Event) => {
      const detail = (ev as CustomEvent<{ siteId?: string; siteName?: string; alias?: string }>).detail;
      if (!detail?.siteId || !detail?.alias) return;
      const newAlias = detail.alias.trim();
      setConstructionSites((prev) =>
        prev.map((s) => {
          if (s.id !== detail.siteId) return s;
          if ((s.aliases ?? []).some((a) => a.trim().toLowerCase() === newAlias.toLowerCase())) {
            return s;
          }
          return { ...s, aliases: [...(s.aliases ?? []), newAlias] };
        })
      );
    };
    window.addEventListener('pesam-site-alias-added', onSiteAliasAdded);
    return () => {
      window.removeEventListener('pesam-admin-data-reset', onAdminReset);
      window.removeEventListener('pesam-site-alias-added', onSiteAliasAdded);
    };
  }, [handleSyncFromFirestore]);

  const handleSaveSettlementSchema = useCallback(
    (schema: SettlementSchema) => {
      setSettlementSchemas((prev) => [schema, ...prev.filter((s) => s.id !== schema.id)]);
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await fetch('/api/fintable/os/sync-documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'UPSERT_SCHEMA', schema }),
        }).catch(() => {});
      })();
    },
    [getFintableAuthToken]
  );

  const handleDeleteSettlementSchema = useCallback(
    (schemaId: string) => {
      setSettlementSchemas((prev) => {
        const next = prev.filter((s) => s.id !== schemaId);
        try {
          localStorage.setItem(LOCAL_SETTLEMENT_SCHEMAS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await fetch('/api/fintable/os/sync-documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'DELETE_SCHEMA', schemaId }),
        }).catch(() => {});
      })();
    },
    [getFintableAuthToken]
  );

  const handleClearAllSettlementSchemas = useCallback(() => {
    setSettlementSchemas([]);
    try {
      localStorage.removeItem(LOCAL_SETTLEMENT_SCHEMAS_KEY);
    } catch {
      // ignore
    }
    void (async () => {
      const token = await getFintableAuthToken();
      if (!token) return;
      await fetch('/api/fintable/os/sync-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'CLEAR_ALL_SCHEMAS' }),
      }).catch(() => {});
    })();
  }, [getFintableAuthToken]);

  const handleApproveSettlement = useCallback(
    async (
      updatedRecords: IncomingDocumentRecord[],
      run: SettlementRunResult,
      settlementReport?: SettlementReportRecord
    ) => {
      setIncomingDocuments(updatedRecords);
      const token = await getFintableAuthToken();
      if (!token) return;
      const touchedIds = new Set([...run.invoiceIds, ...run.wzIdsMatched]);
      const settledDocuments = updatedRecords.filter((r) => touchedIds.has(r.meta.documentId));
      await fetch('/api/fintable/os/sync-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'APPROVE_SETTLEMENT',
          settledDocuments,
          ...(settlementReport ? { settlementReport } : {}),
        }),
      });
    },
    [getFintableAuthToken]
  );

  const handleSaveVisualBookmark = useCallback(
    (bookmark: VisualCommandBookmark, alsoAddTemplateRule?: CustomMetadataRule) => {
      const normName = bookmark.name.trim().toLowerCase();
      setVisualBookmarks((prev) => [
        bookmark,
        ...prev.filter((b) => {
          if (b.id === bookmark.id) return false;
          // Prevent duplicates for the same bookmark name on the same template/scope
          const sameName = b.name.trim().toLowerCase() === normName;
          const sameScope = b.scope === bookmark.scope;
          const sameTemplate = (b.templateId || '') === (bookmark.templateId || '');
          const sameDocType = (b.documentType || '') === (bookmark.documentType || '');
          return !(sameName && sameScope && sameTemplate && sameDocType);
        }),
      ]);
      // Synchronizuj zakładkę Lupy do Firestore (`visual_bookmarks` + `os_pipeline_functions`)
      void (async () => {
        try {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/pipeline-functions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ kind: 'BOOKMARK', bookmark }),
          });
        } catch {
          // Cichy fallback — localStorage już ma kopię
        }
      })();
      if (alsoAddTemplateRule) {
        const normNip = bookmark.contractorNip ? normalizeNip(bookmark.contractorNip) : '';
        setTemplates((prev) =>
          prev.map((tpl) => {
            // Strict templateId match first so WZ rules never leak onto KSeF FV templates of the same supplier
            const matchesTpl = bookmark.templateId
              ? tpl.id === bookmark.templateId
              : Boolean(
                  normNip &&
                    normalizeNip(tpl.contractorNip) === normNip &&
                    (!bookmark.documentType || tpl.documentType === bookmark.documentType)
                );
            if (!matchesTpl) return tpl;
            const existingRules = tpl.extractionRules.customMetadataRules ?? [];
            const nextRules = [
              ...existingRules.filter((r) => r.fieldKey !== alsoAddTemplateRule.fieldKey),
              alsoAddTemplateRule,
            ];
            return {
              ...tpl,
              extractionRules: {
                ...tpl.extractionRules,
                customMetadataRules: nextRules,
              },
              updatedAt: new Date().toISOString(),
            };
          })
        );
      }
    },
    [getFintableAuthToken]
  );

  const handleUpdateVisualBookmarkRegions = useCallback(
    (bookmarkId: string, regions: { label: string; bbox: BoundingBox }[]) => {
      let updatedBookmark: VisualCommandBookmark | null = null;
      setVisualBookmarks((prev) =>
        prev.map((bm) => {
          if (bm.id !== bookmarkId) return bm;
          updatedBookmark = {
            ...bm,
            defaultRegions: regions,
            updatedAtIso: new Date().toISOString(),
          };
          return updatedBookmark;
        })
      );
      void (async () => {
        try {
          if (!updatedBookmark) return;
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/pipeline-functions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ kind: 'BOOKMARK', bookmark: updatedBookmark }),
          });
        } catch {
          // ignore
        }
      })();
    },
    [getFintableAuthToken]
  );

  const handleDeleteVisualBookmark = useCallback(
    (bookmarkId: string) => {
      setVisualBookmarks((prev) => prev.filter((bm) => bm.id !== bookmarkId));
      void (async () => {
        try {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch(
            `/api/fintable/os/pipeline-functions?id=${encodeURIComponent(bookmarkId)}&kind=BOOKMARK`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }
          );
        } catch {
          // ignore
        }
      })();
    },
    [getFintableAuthToken]
  );

  // Jednorazowe dociągnięcie zakładek Lupy AI z Firestore (scalenie z localStorage)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getFintableAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/pipeline-functions', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          success?: boolean;
          bookmarks?: VisualCommandBookmark[];
        };
        if (json.success && Array.isArray(json.bookmarks) && json.bookmarks.length > 0 && !cancelled) {
          setVisualBookmarks((prev) => {
            const byId = new Map<string, VisualCommandBookmark>();
            for (const bm of prev) byId.set(bm.id, bm);
            for (const bm of json.bookmarks!) byId.set(bm.id, bm);
            return Array.from(byId.values());
          });
        }
      } catch {
        // cichy fallback na localStorage
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getFintableAuthToken]);

  const persistEmployeeToCloud = useCallback(
    (emp: EmployeeProfile) => {
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await upsertOsEmployee(token, emp).catch((err) => {
          console.warn('[FinTable] Nie udało się zapisać pracownika w chmurze:', err);
        });
      })();
    },
    [getFintableAuthToken]
  );

  const handleAddEmployee = useCallback(
    (empData: Omit<EmployeeProfile, 'id' | 'signatureReferences' | 'createdAtIso'>): EmployeeProfile => {
      const created: EmployeeProfile = {
        ...empData,
        id: empData.pesamUid || `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        signatureReferences: [],
        createdAtIso: new Date().toISOString(),
      };
      setEmployees((prev) => [...prev.filter((e) => e.id !== created.id), created]);
      persistEmployeeToCloud(created);
      return created;
    },
    [persistEmployeeToCloud]
  );

  const handleEnsureEmployeeForPesamUser = useCallback(
    (u: PesamOsUserSummary): EmployeeProfile => {
      const existing = employees.find(
        (e) =>
          e.pesamUid === u.uid ||
          (u.email && e.email && e.email.toLowerCase() === u.email.toLowerCase())
      );
      if (existing) return existing;
      return handleAddEmployee({
        pesamUid: u.uid,
        name: u.displayName,
        role: u.operatorRole,
        ...(u.email ? { email: u.email } : {}),
      });
    },
    [employees, handleAddEmployee]
  );

  const handleUpsertEmployeeForPesamUser = useCallback(
    (
      u: PesamOsUserSummary,
      patch: Partial<Pick<EmployeeProfile, 'phone' | 'email' | 'deviceLabel' | 'deviceId'>>
    ) => {
      setEmployees((prev) => {
        const idx = prev.findIndex(
          (e) =>
            e.pesamUid === u.uid ||
            (u.email && e.email && e.email.toLowerCase() === u.email.toLowerCase())
        );
        if (idx >= 0) {
          const updated: EmployeeProfile = {
            ...prev[idx],
            pesamUid: u.uid,
            name: u.displayName,
            role: u.operatorRole,
            ...patch,
          };
          persistEmployeeToCloud(updated);
          return prev.map((e, i) => (i === idx ? updated : e));
        }
        const created: EmployeeProfile = {
          id: u.uid,
          pesamUid: u.uid,
          name: u.displayName,
          role: u.operatorRole,
          ...(u.email ? { email: u.email } : {}),
          ...patch,
          signatureReferences: [],
          createdAtIso: new Date().toISOString(),
        };
        persistEmployeeToCloud(created);
        return [...prev, created];
      });
    },
    [persistEmployeeToCloud]
  );

  const handleUpdateEmployee = useCallback(
    (
      employeeId: string,
      patch: Partial<
        Pick<
          EmployeeProfile,
          'pesamUid' | 'name' | 'role' | 'phone' | 'email' | 'deviceLabel' | 'deviceId'
        >
      >
    ) => {
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== employeeId) return emp;
          const updated = { ...emp, ...patch };
          persistEmployeeToCloud(updated);
          return updated;
        })
      );
    },
    [persistEmployeeToCloud]
  );

  const handleDeleteEmployee = useCallback(
    (employeeId: string) => {
      const target = employees.find((e) => e.id === employeeId);
      setEmployees((prev) => prev.filter((emp) => emp.id !== employeeId));
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await deleteOsEmployee(token, target?.pesamUid || employeeId).catch(() => {});
      })();
    },
    [employees, getFintableAuthToken]
  );

  const handleAddSignatureToEmployee = useCallback(
    (employeeId: string, ref: EmployeeSignatureReference) => {
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== employeeId) return emp;
          const updated: EmployeeProfile = {
            ...emp,
            signatureReferences: [ref, ...emp.signatureReferences],
          };
          persistEmployeeToCloud(updated);
          return updated;
        })
      );
    },
    [persistEmployeeToCloud]
  );

  const handleDeleteSignatureFromEmployee = useCallback(
    (employeeId: string, signatureId: string) => {
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== employeeId) return emp;
          const updated: EmployeeProfile = {
            ...emp,
            signatureReferences: emp.signatureReferences.filter((s) => s.id !== signatureId),
          };
          persistEmployeeToCloud(updated);
          return updated;
        })
      );
    },
    [persistEmployeeToCloud]
  );

  const handleVerifyPhysicalSignature = useCallback(
    (documentId: string, verification: PhysicalSignatureVerification) => {
      setIncomingDocuments((prev) =>
        prev.map((rec) =>
          rec.meta.documentId === documentId
            ? upsertPhysicalSignatureOnRecord(rec, verification)
            : rec
        )
      );
      const statusLabel =
        verification.status === 'OCZEKUJE_NA_ZATWIERDZENIE'
          ? 'wysłano do kolejki Tak/Nie'
          : verification.status === 'ODRZUCONO_PODPIS'
            ? 'odrzucono podpis'
            : 'zapisano w JSON';
      setActionBanner(
        `Podpis fizyczny (${verification.pracownikNazwa ?? 'Nieznany'}, score ${verification.score.toFixed(2)}): ${statusLabel}.`
      );
      setTimeout(() => setActionBanner(null), 4500);
    },
    []
  );

  const osTargetOperator = useMemo<OperatorProfile>(() => {
    if (!isAdmin) return loggedInOperator;
    const targetUid = editingTargetUid || loggedInOperator.id;
    const found = pesamUsers.find((u) => u.uid === targetUid);
    if (found) {
      return {
        id: found.uid,
        name: found.displayName,
        role: found.operatorRole,
        ...(found.email ? { email: found.email } : {}),
      };
    }
    return loggedInOperator;
  }, [isAdmin, editingTargetUid, pesamUsers, loggedInOperator]);

  // Active operator's QDŁATY OS desktop layout & granular permissions (persisted per user)
  const rawTargetOsSettings = useMemo(
    () => resolveUserOsSettings(osTargetOperator, userOsSettingsMap),
    [osTargetOperator, userOsSettingsMap]
  );

  // For non-admins, show personalWidgets/personalPages if customized; for admin, edit starter directly
  const activeUserOsSettings = useMemo<UserOsSettings>(() => {
    if (!isAdmin) {
      const hasPw = Array.isArray(rawTargetOsSettings.personalWidgets);
      const hasPp = Array.isArray(rawTargetOsSettings.personalPages);
      if (hasPw || hasPp) {
        return {
          ...rawTargetOsSettings,
          ...(hasPw ? { widgets: rawTargetOsSettings.personalWidgets! } : {}),
          ...(hasPp ? { pages: rawTargetOsSettings.personalPages! } : {}),
        };
      }
    }
    return rawTargetOsSettings;
  }, [isAdmin, rawTargetOsSettings]);

  const hasPersonalChanges = Boolean(
    !isAdmin &&
      (Array.isArray(rawTargetOsSettings.personalWidgets) ||
        Array.isArray(rawTargetOsSettings.personalPages))
  );
  const starterUpdatedNotice = Boolean(
    !isAdmin &&
      (Array.isArray(rawTargetOsSettings.personalWidgets) ||
        Array.isArray(rawTargetOsSettings.personalPages)) &&
      rawTargetOsSettings.starterUpdatedAtIso &&
      rawTargetOsSettings.personalUpdatedAtIso &&
      rawTargetOsSettings.starterUpdatedAtIso > rawTargetOsSettings.personalUpdatedAtIso
  );

  // Permissions for FinTable actions always come from the logged-in user (never from previewed user)
  const loggedInOsSettings = useMemo(
    () => resolveUserOsSettings(loggedInOperator, userOsSettingsMap, { isAdmin }),
    [loggedInOperator, userOsSettingsMap, isAdmin]
  );
  const activePermissions = loggedInOsSettings.permissions;

  const handleUpdateActiveWidgets = useCallback(
    (nextWidgets: OsDesktopWidgetConfig[]) => {
      if (!isAdmin) {
        if (rawTargetOsSettings.locked) return;
        const now = new Date().toISOString();
        setUserOsSettingsMap((prev) => {
          const current = resolveUserOsSettings(loggedInOperator, prev);
          return {
            ...prev,
            [loggedInOperator.id]: {
              ...current,
              personalWidgets: nextWidgets,
              personalUpdatedAtIso: now,
            },
          };
        });
        if (personalSaveTimerRef.current) {
          clearTimeout(personalSaveTimerRef.current);
        }
        personalSaveTimerRef.current = setTimeout(async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          try {
            await saveMyPersonalWidgets(token, nextWidgets);
          } catch (err) {
            console.warn('[FinTable] Nie udało się zapisać układu okna:', err);
          }
        }, 450);
        return;
      }

      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(osTargetOperator, prev);
        return {
          ...prev,
          [osTargetOperator.id]: {
            ...current,
            widgets: nextWidgets,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [
      isAdmin,
      rawTargetOsSettings.locked,
      loggedInOperator,
      osTargetOperator,
      getFintableAuthToken,
    ]
  );

  const handleUpdateActivePages = useCallback(
    (nextPages: OsDesktopPage[]) => {
      const flattened = nextPages.flatMap((p) => p.widgets);
      if (!isAdmin) {
        if (rawTargetOsSettings.locked) return;
        const now = new Date().toISOString();
        setUserOsSettingsMap((prev) => {
          const current = resolveUserOsSettings(loggedInOperator, prev);
          return {
            ...prev,
            [loggedInOperator.id]: {
              ...current,
              layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
              personalPages: nextPages,
              personalWidgets: flattened,
              personalUpdatedAtIso: now,
            },
          };
        });
        if (personalSaveTimerRef.current) {
          clearTimeout(personalSaveTimerRef.current);
        }
        personalSaveTimerRef.current = setTimeout(async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          try {
            await saveMyPersonalWidgets(token, flattened, nextPages);
          } catch (err) {
            console.warn('[FinTable] Nie udało się zapisać nazwanych pulpitów:', err);
          }
        }, 450);
        return;
      }

      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(osTargetOperator, prev);
        return {
          ...prev,
          [osTargetOperator.id]: {
            ...current,
            layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
            pages: nextPages,
            widgets: flattened,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [
      isAdmin,
      rawTargetOsSettings.locked,
      loggedInOperator,
      osTargetOperator,
      getFintableAuthToken,
    ]
  );

  const handleResetActiveWidgets = useCallback(() => {
    setUserOsSettingsMap((prev) => {
      const current = resolveUserOsSettings(osTargetOperator, prev);
      const { pages: _oldPages, ...rest } = current;
      return {
        ...prev,
        [osTargetOperator.id]: {
          ...rest,
          widgets: getDefaultOsWidgetsForRole(osTargetOperator.role),
          updatedAtIso: new Date().toISOString(),
        },
      };
    });
    setActionBanner(`Przywrócono domyślny układ roli dla: ${osTargetOperator.name}.`);
    setTimeout(() => setActionBanner(null), 4000);
  }, [osTargetOperator]);

  const handleRestoreStarterDesktop = useCallback(async () => {
    setUserOsSettingsMap((prev) => {
      const current = resolveUserOsSettings(loggedInOperator, prev);
      const { personalWidgets: _pw, personalPages: _pp, personalUpdatedAtIso: _pu, ...rest } = current;
      return {
        ...prev,
        [loggedInOperator.id]: rest,
      };
    });
    const token = await getFintableAuthToken();
    if (token) {
      try {
        const updated = await saveMyPersonalWidgets(token, null, null);
        if (updated) {
          setUserOsSettingsMap((prev) => ({
            ...prev,
            [loggedInOperator.id]: storedDesktopToUserOsSettings(updated),
          }));
        }
      } catch (err) {
        console.warn('[FinTable] Nie udało się przywrócić pulpitu startowego:', err);
      }
    }
    setActionBanner('Przywrócono Twój pulpit startowy ustawiony przez administratora.');
    setTimeout(() => setActionBanner(null), 4000);
  }, [loggedInOperator, getFintableAuthToken]);

  const handleUpdateOperatorPermissions = useCallback(
    (operatorId: string, nextPermissions: OperatorPermissions) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
            ...(foundPesam.email ? { email: foundPesam.email } : {}),
          }
        : employees.find((e) => e.id === operatorId) ?? osTargetOperator;
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            permissions: nextPermissions,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
      setActionBanner(`Zmieniono uprawnienia dla ${targetOp.name} (kliknij „Zapisz w chmurze” lub „Zapisz jako pulpit startowy”).`);
      setTimeout(() => setActionBanner(null), 3500);
    },
    [isAdmin, pesamUsers, employees, osTargetOperator]
  );

  const handleUpdateUserVisibleTabs = useCallback(
    (operatorId: string, nextVisibleTabs: OsVisibleTabs) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
          }
        : osTargetOperator;
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            visibleTabs: nextVisibleTabs,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [isAdmin, pesamUsers, osTargetOperator]
  );

  const handleUpdateUserLocked = useCallback(
    (operatorId: string, nextLocked: boolean) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
          }
        : osTargetOperator;
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            locked: nextLocked,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [isAdmin, pesamUsers, osTargetOperator]
  );

  const handleSaveStarterDesktop = useCallback(
    async (uidOverride?: string) => {
      if (!isAdmin) return;
      const targetUid = uidOverride || osTargetOperator.id;
      const foundPesam = pesamUsers.find((u) => u.uid === targetUid);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
            ...(foundPesam.email ? { email: foundPesam.email } : {}),
          }
        : osTargetOperator;
      const token = await getFintableAuthToken();
      if (!token) {
        setActionBanner('Brak sesji uwierzytelnienia — zaloguj się ponownie.');
        return;
      }
      setIsSavingStarterDesktop(true);
      try {
        const resolved = resolveUserOsSettings(targetOp, userOsSettingsMap);
        const saved = await saveStarterDesktopForUser(token, targetUid, {
          widgets: resolved.widgets,
          ...(Array.isArray(resolved.pages) ? { pages: resolved.pages } : {}),
          ...(Array.isArray(resolved.osRoles) ? { osRoles: resolved.osRoles } : {}),
          permissions: resolved.permissions,
          visibleTabs: resolved.visibleTabs ?? {
            settlements: targetOp.role === 'SZEF',
          },
          locked: Boolean(resolved.locked),
          resetPersonalWidgets: resetPersonalOnSave,
          signaturePolicy,
        });
        if (saved) {
          setUserOsSettingsMap((prev) => ({
            ...prev,
            [targetUid]: storedDesktopToUserOsSettings(saved),
          }));
          setPesamUsers((prev) =>
            prev.map((u) => (u.uid === targetUid ? { ...u, hasDesktop: true } : u))
          );
        }
        setActionBanner(`Zapisano pulpit startowy w chmurze dla: ${targetOp.name}.`);
        setTimeout(() => setActionBanner(null), 4000);
      } catch (err) {
        setActionBanner(
          err instanceof Error ? err.message : 'Nie udało się zapisać pulpitu startowego.'
        );
      } finally {
        setIsSavingStarterDesktop(false);
      }
    },
    [
      isAdmin,
      osTargetOperator,
      pesamUsers,
      getFintableAuthToken,
      userOsSettingsMap,
      signaturePolicy,
      resetPersonalOnSave,
    ]
  );

  const handleUpdateTargetUserWidgets = useCallback(
    (operatorId: string, nextWidgets: OsDesktopWidgetConfig[]) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
            ...(foundPesam.email ? { email: foundPesam.email } : {}),
          }
        : employees.find((e) => e.id === operatorId) ?? osTargetOperator;
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            widgets: nextWidgets,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [isAdmin, pesamUsers, employees, osTargetOperator]
  );

  const handleUpdateTargetUserPages = useCallback(
    (operatorId: string, nextPages: OsDesktopPage[]) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
            ...(foundPesam.email ? { email: foundPesam.email } : {}),
          }
        : osTargetOperator;
      const flattened = nextPages.filter((p) => p.enabled !== false).flatMap((p) => p.widgets);
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
            pages: nextPages,
            widgets: flattened,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [isAdmin, pesamUsers, osTargetOperator]
  );

  const handleUpdateTargetUserOsRoles = useCallback(
    (operatorId: string, nextRoles: OsFunctionalRole[]) => {
      if (!isAdmin) return;
      const foundPesam = pesamUsers.find((u) => u.uid === operatorId);
      const targetOp: OperatorProfile = foundPesam
        ? {
            id: foundPesam.uid,
            name: foundPesam.displayName,
            role: foundPesam.operatorRole,
            ...(foundPesam.email ? { email: foundPesam.email } : {}),
          }
        : osTargetOperator;
      setUserOsSettingsMap((prev) => {
        const current = resolveUserOsSettings(targetOp, prev);
        return {
          ...prev,
          [operatorId]: {
            ...current,
            osRoles: nextRoles,
            updatedAtIso: new Date().toISOString(),
          },
        };
      });
    },
    [isAdmin, pesamUsers, osTargetOperator]
  );

  const handleRefreshPesamUsers = useCallback(async (): Promise<number> => {
    if (!isAdmin) return 0;
    const token = await getFintableAuthToken();
    if (!token) return 0;
    setIsRefreshingPesamUsers(true);
    try {
      const { users: usersList, availableSites } = await fetchOsUsersAndSites(token);
      if (usersList.length > 0) {
        setPesamUsers(usersList);
      }
      if (availableSites.length > 0) {
        setAvailablePesamSites(availableSites);
      }
      return usersList.length;
    } catch (err) {
      console.warn('[FinTable] Nie udało się odświeżyć listy użytkowników PESAM:', err);
      return 0;
    } finally {
      setIsRefreshingPesamUsers(false);
    }
  }, [isAdmin, getFintableAuthToken]);

  const handleUpdateUserManagedSites = useCallback(
    async (uid: string, managedSiteIds: string[]) => {
      if (!isAdmin) return;
      const token = await getFintableAuthToken();
      if (!token) throw new Error('Brak sesji uwierzytelnienia.');
      const res = await updateUserManagedSites(token, uid, managedSiteIds);
      setPesamUsers((prev) =>
        prev.map((u) =>
          u.uid === uid
            ? {
                ...u,
                managedSiteIds: res.managedSiteIds,
                managedSiteNames: res.managedSiteNames,
              }
            : u
        )
      );
    },
    [isAdmin, getFintableAuthToken]
  );

  const handleImportLegacyLocalDesktops = useCallback(async () => {
    if (!isAdmin) return;
    const token = await getFintableAuthToken();
    if (!token) return;
    try {
      const raw = localStorage.getItem(LOCAL_QDLATY_OS_SETTINGS_KEY);
      if (!raw) {
        setHasLegacyLocalDesktops(false);
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, UserOsSettings>;
      let importedCount = 0;
      for (const [legacyKey, entry] of Object.entries(parsed)) {
        if (!entry || !Array.isArray(entry.widgets)) continue;
        let targetUid: string | null = null;
        if (pesamUsers.some((u) => u.uid === legacyKey)) {
          targetUid = legacyKey;
        } else if (legacyKey === 'op_boss') {
          targetUid = loggedInOperator.id;
        } else if (legacyKey === 'op_office') {
          targetUid = pesamUsers.find((u) => u.operatorRole === 'BIURO')?.uid ?? null;
        } else if (legacyKey === 'op_procurement') {
          targetUid = pesamUsers.find((u) => u.operatorRole === 'ZAOPATRZENIE')?.uid ?? null;
        }
        if (!targetUid) continue;
        await saveStarterDesktopForUser(token, targetUid, {
          widgets: entry.widgets,
          permissions: entry.permissions,
          visibleTabs: entry.visibleTabs ?? { settlements: targetUid === loggedInOperator.id },
          locked: Boolean(entry.locked),
        });
        importedCount += 1;
      }
      localStorage.removeItem(LOCAL_QDLATY_OS_SETTINGS_KEY);
      setHasLegacyLocalDesktops(false);
      setActionBanner(
        importedCount > 0
          ? `Zaimportowano ${importedCount} lokalnych pulpitów do Firestore.`
          : 'Brak pasujących lokalnych pulpitów do zaimportowania.'
      );
      setTimeout(() => setActionBanner(null), 4500);
    } catch (err) {
      setActionBanner(
        err instanceof Error ? err.message : 'Błąd importu lokalnych pulpitów.'
      );
    }
  }, [isAdmin, getFintableAuthToken, pesamUsers, loggedInOperator.id]);

  const handleSaveWorkspaceFunction = useCallback(
    (fn: WorkspaceFunction) => {
      setWorkspaceFunctions((prev) =>
        prev.some((f) => f.id === fn.id) ? prev.map((f) => (f.id === fn.id ? fn : f)) : [fn, ...prev]
      );
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await upsertSharedOsFunction(token, fn).catch(() => {});
      })();
      setActionBanner(`Zapisano widok „${fn.name}” w QDŁATY OS.`);
      setTimeout(() => setActionBanner(null), 4000);
    },
    [getFintableAuthToken]
  );

  const handleShareWorkspaceFunction = useCallback(
    async (fn: WorkspaceFunction, pinForUids?: string[]) => {
      setWorkspaceFunctions((prev) =>
        prev.some((f) => f.id === fn.id) ? prev.map((f) => (f.id === fn.id ? fn : f)) : [fn, ...prev]
      );
      const token = await getFintableAuthToken();
      if (token) {
        await upsertSharedOsFunction(token, fn, pinForUids);
      }
      setActionBanner(`Udostępniono funkcję „${fn.name}”.`);
      setTimeout(() => setActionBanner(null), 4000);
    },
    [getFintableAuthToken]
  );

  const handleDeleteWorkspaceFunction = useCallback(
    (fnId: string) => {
      setWorkspaceFunctions((prev) => prev.filter((f) => f.id !== fnId));
      void (async () => {
        const token = await getFintableAuthToken();
        if (!token) return;
        await deleteSharedOsFunction(token, fnId).catch(() => {});
      })();
      setActionBanner('Usunięto zakładkę z QDŁATY OS.');
      setTimeout(() => setActionBanner(null), 3000);
    },
    [getFintableAuthToken]
  );

  const handleApproveSignatureDecision = useCallback(
    (hit: FunctionSignatureHit, assignedEmployeeId: string, alsoSaveAsNewVersion: boolean) => {
      if (!activePermissions.canApproveSignatures) {
        setAgentError('Twoje konto nie ma uprawnień do zatwierdzania podpisów fizycznych.');
        return;
      }
      const emp = employees.find((e) => e.id === assignedEmployeeId);
      if (!emp) return;

      const prevVer = hit.verification;
      const now = new Date().toISOString();
      let savedVersionRef: EmployeeSignatureReference | null = null;
      if (
        alsoSaveAsNewVersion &&
        prevVer.candidateSvgPath &&
        prevVer.candidatePoints &&
        prevVer.candidatePoints.length >= 16
      ) {
        savedVersionRef = buildNextEmployeeSignatureVersion({
          employee: emp,
          svgPath: prevVer.candidateSvgPath,
          width: prevVer.candidateWidth ?? 220,
          height: prevVer.candidateHeight ?? 90,
          points: prevVer.candidatePoints,
          documentNumber: hit.documentNumber,
          approvedByName: activeOperator.name,
          matchedFromScore: prevVer.score,
        });
        setEmployees((prev) =>
          prev.map((e) => {
            if (e.id !== emp.id) return e;
            const updated: EmployeeProfile = {
              ...e,
              signatureReferences: [...e.signatureReferences, savedVersionRef!],
            };
            persistEmployeeToCloud(updated);
            return updated;
          })
        );
      }

      const nextVerification: PhysicalSignatureVerification = {
        ...prevVer,
        status: 'DOPASOWANO_DO_PRACOWNIKA',
        pracownikId: emp.id,
        pracownikNazwa: emp.name,
        ...(emp.phone ? { pracownikTelefon: emp.phone } : {}),
        wzorzecId: savedVersionRef?.id ?? prevVer.wzorzecId ?? emp.signatureReferences[0]?.id,
        wzorzecWersja:
          savedVersionRef?.versionNumber ??
          prevVer.wzorzecWersja ??
          emp.signatureReferences[0]?.versionNumber ??
          1,
        wzorzecEtykieta:
          savedVersionRef?.label ?? prevVer.wzorzecEtykieta ?? emp.signatureReferences[0]?.label,
        zweryfikowanoIso: now,
        zatwierdzilNazwa: activeOperator.name,
        zatwierdzilRola: activeOperator.role,
        zatwierdzonoIso: now,
      };

      setIncomingDocuments((prev) =>
        prev.map((rec) =>
          rec.meta.documentId === hit.documentId
            ? upsertPhysicalSignatureOnRecord(rec, nextVerification)
            : rec
        )
      );

      setActionBanner(
        savedVersionRef
          ? `Zatwierdzono podpis ${emp.name} na ${hit.documentNumber} i dopisano wzorzec ${savedVersionRef.label} (oryginał v1 zachowany).`
          : `Zatwierdzono fizyczny podpis ${emp.name} na dokumencie ${hit.documentNumber}.`
      );
      setTimeout(() => setActionBanner(null), 5000);
    },
    [activePermissions.canApproveSignatures, activeOperator, employees, persistEmployeeToCloud]
  );

  const handleRejectSignatureDecision = useCallback(
    (hit: FunctionSignatureHit) => {
      if (!activePermissions.canApproveSignatures) {
        setAgentError('Twoje konto nie ma uprawnień do odrzucania podpisów fizycznych.');
        return;
      }
      const now = new Date().toISOString();
      const rejected: PhysicalSignatureVerification = {
        ...hit.verification,
        status: 'ODRZUCONO_PODPIS',
        zweryfikowanoIso: now,
        zatwierdzilNazwa: activeOperator.name,
        zatwierdzilRola: activeOperator.role,
        zatwierdzonoIso: now,
      };
      setIncomingDocuments((prev) =>
        prev.map((rec) =>
          rec.meta.documentId === hit.documentId
            ? upsertPhysicalSignatureOnRecord(rec, rejected)
            : rec
        )
      );
      setActionBanner(`Odrzucono dopasowanie podpisu na dokumencie ${hit.documentNumber}.`);
      setTimeout(() => setActionBanner(null), 4000);
    },
    [activePermissions.canApproveSignatures, activeOperator]
  );

  const handleImportJsonPack = useCallback(
    (pack: QdlatyOsJsonPack) => {
      if (pack.functions && pack.functions.length > 0) {
        setWorkspaceFunctions((prev) => {
          const byId = new Map(prev.map((f) => [f.id, f]));
          for (const fn of pack.functions!) {
            byId.set(fn.id, fn);
          }
          return Array.from(byId.values());
        });
      }
      if (pack.visualBookmarks && pack.visualBookmarks.length > 0) {
        setVisualBookmarks((prev) => {
          const byId = new Map(prev.map((b) => [b.id, b]));
          for (const bm of pack.visualBookmarks!) {
            byId.set(bm.id, bm);
          }
          return Array.from(byId.values());
        });
      }
      if (pack.desktopWidgets && pack.desktopWidgets.length > 0) {
        handleUpdateActiveWidgets(pack.desktopWidgets);
      }
      if (pack.signaturePolicy) {
        setSignaturePolicy(pack.signaturePolicy);
      }
      setActionBanner(`Wgrano paczkę QDŁATY OS „${pack.packName}” (${pack.functions?.length ?? 0} zakładek).`);
      setTimeout(() => setActionBanner(null), 5000);
    },
    [handleUpdateActiveWidgets]
  );

  /**
   * Reopens ANY saved document (from QDŁATY OS, Baza dokumentów, Spływające Dokumenty, or OriginalDocumentModal)
   * back into the full split-view Kartka dokumentu + colorful Fiszki workspace.
   */
  const resetUploadWorkspaceState = useCallback(() => {
    setDocumentState(null);
    setActiveContextDoc(null);
    setActiveSiteKnowledge(null);
    setUploadedFileName(null);
    setUploadedMimeType(null);
    setUploadedPreviewUrl(null);
    setUploadedFileData(null);
    setAgentTrace([]);
    setPipelineState(null);
    setActiveIncomingDocId(null);
    setSelectedLineNo(null);
    setMagnifierHighlight(null);
    setHasPendingDocumentEdits(false);
    setAgentError(null);
    setPendingSiteConflictHint(null);
    setPendingDraftTemplateAlert(null);
    setIngestWizardSession(null);
  }, []);

  const handleReassignDocumentSite = useCallback(
    async (params: {
      documentId: string;
      targetSiteId: string;
      targetSiteName: string;
      addAliasText?: string;
    }) => {
      const { documentId, targetSiteId, targetSiteName, addAliasText } = params;
      setIncomingDocuments((prev) =>
        prev.map((rec) =>
          rec.meta.documentId === documentId
            ? {
                ...rec,
                polaDodatkowe: {
                  ...(rec.polaDodatkowe ?? {}),
                  przypisanaBudowa: targetSiteName,
                  budowaId: targetSiteId || null,
                  budowaDopasowanie: 'MANUAL_REASSIGNED',
                  budowaDoPotwierdzenia: false,
                },
              }
            : rec
        )
      );
      if (activeIncomingDocId === documentId && documentState) {
        setDocumentState({
          ...documentState,
          siteMatch: {
            rawText: addAliasText || documentState.siteMatch?.rawText || targetSiteName,
            sourceLabel: 'Przepisano ręcznie',
            matchedSiteId: targetSiteId,
            matchedSiteName: targetSiteName,
            matchedVia: addAliasText ? 'ALIAS' : 'EXACT_NAME',
            status: 'CONFIRMED',
          },
        });
      }
      if (addAliasText?.trim() && targetSiteId) {
        handleAddAliasToSite(targetSiteId, addAliasText.trim());
      }
      setPendingSiteConflictHint((prev) =>
        prev && prev.documentId === documentId ? null : prev
      );
      try {
        const token = await getFintableAuthToken();
        if (token) {
          const res = await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: 'REASSIGN_DOCUMENT_SITE',
              documentId,
              targetSiteId,
              targetSiteName,
              ...(addAliasText?.trim() ? { addAliasText: addAliasText.trim() } : {}),
            }),
          });
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            setAgentError(errJson.error || 'Nie udało się zapisać zmiany budowy na serwerze.');
            return;
          }
        }
        setActionBanner(
          `Przepisano dokument na budowę „${targetSiteName}”${addAliasText?.trim() ? ` i dopisano alias „${addAliasText.trim()}”` : ''}. Ślad zapisano w Księdze Budowy.`
        );
        setTimeout(() => setActionBanner(null), 4500);
      } catch (err) {
        setAgentError(
          err instanceof Error ? err.message : 'Błąd zapisu zmiany budowy.'
        );
      }
    },
    [activeIncomingDocId, documentState, getFintableAuthToken]
  );

  const handleNotifyDraftTemplate = useCallback(async () => {
    if (!pendingDraftTemplateAlert) return;
    setIsNotifyingDraftTemplate(true);
    try {
      const token = await getFintableAuthToken();
      if (!token) {
        setAgentError('Zaloguj się, aby wysłać powiadomienie do Księgowej.');
        return;
      }
      const tpl = pendingDraftTemplateAlert.template;
      const res = await fetch('/api/fintable/os/sync-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'NOTIFY_DRAFT_TEMPLATE',
          templateInfo: {
            templateId: tpl.id,
            templateName: tpl.templateName,
            documentType: tpl.documentType,
            supplierName: tpl.contractorName,
            schemaVersion: getTemplateSchemaVersion(tpl),
            ...(pendingDraftTemplateAlert.documentId
              ? { documentId: pendingDraftTemplateAlert.documentId }
              : {}),
            ...(pendingDraftTemplateAlert.documentNumber
              ? { documentNumber: pendingDraftTemplateAlert.documentNumber }
              : {}),
            ...(pendingDraftTemplateAlert.reason
              ? { reason: pendingDraftTemplateAlert.reason }
              : {}),
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        notifiedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wysłać wiadomości w Messengerze.');
      }
      setActionBanner(
        `Wysłano powiadomienie o wzorcu DRAFT „${tpl.templateName}” w Messengerze (odbiorców: ${json.notifiedCount ?? 0}).`
      );
      setTimeout(() => setActionBanner(null), 4500);
      setPendingDraftTemplateAlert(null);
    } catch (err) {
      setAgentError(
        err instanceof Error ? err.message : 'Błąd wysyłki powiadomienia o wzorcu.'
      );
    } finally {
      setIsNotifyingDraftTemplate(false);
    }
  }, [pendingDraftTemplateAlert, getFintableAuthToken]);

  const handleOpenDocumentInWorkspace = useCallback(
    async (documentId: string, lineNo?: number | null) => {
      const rec = incomingDocuments.find((r) => r.meta.documentId === documentId);
      if (!rec) return;

      const matchedTpl =
        templates.find((t) => t.id === rec.meta.templateId) ??
        findMatchingContractorTemplate(
          templates,
          rec.dostawca.nip,
          rec.dokument.typ,
          rec.dostawca.nazwa
        );

      const { document: rehydratedDoc } = rehydrateDocumentForWorkspace(
        rec,
        matchedTpl,
        constructionSites
      );

      setOpenedFromWorkspace(activeWorkspace === 'upload' ? null : activeWorkspace);
      setActiveIncomingDocId(rec.meta.documentId);
      setDocumentState(rehydratedDoc);
      setAgentTrace(Array.isArray(rec.agentTrace) ? rec.agentTrace : []);
      setTotalDurationMs(typeof rec.totalDurationMs === 'number' ? rec.totalDurationMs : 0);
      setModelStrategyUsed(rec.meta.modelStrategy || 'economical');
      setPipelineState(null);
      setSelectedLineNo(lineNo ?? null);
      setMagnifierHighlight(null);
      setHasPendingDocumentEdits(false);
      setActiveFiszka('items');
      setAgentError(null);
      if (activeWorkspace === 'os') {
        setOpenOsAppRequest('APP_UPLOAD');
      } else {
        setActiveWorkspace('upload');
        setActiveTab('analyzer');
      }

      // Hydrate original scan/PDF from IndexedDB first, then fallback to Firebase Storage / Drive
      const storedFile = await getDocumentOriginalFile(rec.meta.documentId);
      if (storedFile && storedFile.dataUrl) {
        setUploadedFileName(storedFile.fileName || rec.meta.originalFileName || rec.dokument.numer);
        setUploadedMimeType(storedFile.mimeType || rec.meta.originalMimeType || 'image/png');
        setUploadedPreviewUrl(storedFile.dataUrl);
        setUploadedFileData({
          base64: storedFile.dataUrl,
          mimeType: storedFile.mimeType || rec.meta.originalMimeType || 'image/png',
        });
      } else {
        const storagePath =
          typeof rec.polaDodatkowe?.storagePath === 'string'
            ? rec.polaDodatkowe.storagePath.trim()
            : '';
        const driveFileId =
          typeof rec.polaDodatkowe?.driveFileId === 'string'
            ? rec.polaDodatkowe.driveFileId.trim()
            : '';
        const canFetchCloud =
          (storagePath.startsWith('biuro_originals/') && !storagePath.includes('..')) ||
          driveFileId.length >= 10;

        setUploadedFileName(rec.meta.originalFileName || rec.dokument.numer);
        setUploadedMimeType(rec.meta.originalMimeType || null);
        setUploadedPreviewUrl(null);
        setUploadedFileData(null);

        if (canFetchCloud) {
          try {
            const token = await getFintableAuthToken();
            const qs = new URLSearchParams();
            if (driveFileId) qs.set('driveFileId', driveFileId);
            if (storagePath) qs.set('path', storagePath);
            const res = await fetch(
              `/api/shared/document-preview?${qs.toString()}`,
              token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
            );
            if (res.ok) {
              const blob = await res.blob();
              const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(blob);
              });
              if (dataUrl) {
                const resolvedMime = blob.type || rec.meta.originalMimeType || 'image/jpeg';
                setUploadedMimeType(resolvedMime);
                setUploadedPreviewUrl(dataUrl);
                setUploadedFileData({
                  base64: dataUrl,
                  mimeType: resolvedMime,
                });
              }
            }
          } catch {
            // Leave placeholder if remote original cannot be loaded
          }
        }
      }

      setActionBanner(
        `Otwarto dokument ${rec.dokument.numer} w widoku kartki i fiszek (${rehydratedDoc.lineItems.length} poz.).`
      );
      setTimeout(() => setActionBanner(null), 4000);
    },
    [incomingDocuments, templates, constructionSites, activeWorkspace, getFintableAuthToken]
  );

  const handleSendDocumentToAccounting = useCallback(
    (documentId: string, reason: string) => {
      if (!activePermissions.canSendToAccountingReview) return;
      let updatedToPersist: IncomingDocumentRecord | null = null;
      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          if (rec.meta.documentId !== documentId) return rec;
          const next = requestAccountingCorrection(rec, activeOperator, reason);
          updatedToPersist = next;
          return next;
        })
      );
      if (updatedToPersist) {
        const docToSave = updatedToPersist;
        void (async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'UPSERT_DOCUMENT', document: docToSave }),
          }).catch(() => {});
        })();
      }
      const docNo =
        incomingDocuments.find((r) => r.meta.documentId === documentId)?.dokument.numer ??
        documentId;
      setActionBanner(
        `Dokument ${docNo} wysłano do weryfikacji i korekty w Księgowości.`
      );
      setTimeout(() => setActionBanner(null), 4500);
    },
    [activePermissions.canSendToAccountingReview, activeOperator, incomingDocuments, getFintableAuthToken]
  );

  const handleApproveCorrectionQuick = useCallback(
    (documentId: string, note?: string) => {
      if (!activePermissions.canApproveCorrections) {
        setAgentError('Twoje konto nie ma uprawnień do zatwierdzania korekt księgowych.');
        return;
      }
      const now = new Date().toISOString();
      let updatedToPersist: IncomingDocumentRecord | null = null;
      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          if (rec.meta.documentId !== documentId) return rec;
          const next: IncomingDocumentRecord = {
            ...rec,
            audytMatematyczny: {
              ...rec.audytMatematyczny,
              zaakceptowanoPrzezBiuro: {
                osoba: activeOperator.name,
                rola: activeOperator.role,
                czasIso: now,
                notatka: note?.trim() || 'Potwierdzono kwotę z faktury przez Biuro.',
              },
            },
            obiegKorekty: {
              ...(rec.obiegKorekty ?? {}),
              status: 'ZATWIERDZONY_PO_KOREKCIE',
              approvedByName: activeOperator.name,
              approvedByRole: activeOperator.role,
              approvedAtIso: now,
              correctionNote: note?.trim() || 'Zatwierdzono korektę księgową.',
              history: [
                ...(rec.obiegKorekty?.history ?? []),
                {
                  atIso: now,
                  actorName: activeOperator.name,
                  actorRole: activeOperator.role,
                  action: 'ZATWIERDZONO_KOREKTE',
                  note: note?.trim() || 'Zatwierdzono korektę księgową.',
                  previousGross: rec.podsumowanie.razemBrutto,
                  newGross: rec.podsumowanie.razemBrutto,
                },
              ],
            },
          };
          updatedToPersist = next;
          return next;
        })
      );
      if (updatedToPersist) {
        const docToSave = updatedToPersist;
        void (async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'UPSERT_DOCUMENT', document: docToSave }),
          }).catch(() => {});
        })();
      }
      setActionBanner(`Księgowość (${activeOperator.name}) zatwierdziła dokument w obiegu korekt.`);
      setTimeout(() => setActionBanner(null), 4500);
    },
    [activePermissions.canApproveCorrections, activeOperator, getFintableAuthToken]
  );

  // Selectable operators for admin "Wprowadza:" switcher (strictly sourced from PESAM users)
  const availableOperators = useMemo<OperatorProfile[]>(() => {
    if (!isAdmin) return [loggedInOperator];
    const list: OperatorProfile[] = pesamUsers.map((u) => ({
      id: u.uid,
      name: u.displayName,
      role: u.operatorRole,
      ...(u.email ? { email: u.email } : {}),
    }));
    if (!list.some((o) => o.id === loggedInOperator.id)) {
      list.unshift(loggedInOperator);
    }
    return list;
  }, [isAdmin, pesamUsers, loggedInOperator]);

  // Aggregate business KPIs for the Baza dokumentów workspace toolbar
  const databaseKpis = useMemo(
    () => computeDatabaseKpis(incomingDocuments),
    [incomingDocuments]
  );

  // Match existing contractor template strictly by NIP + documentType
  const matchedExistingTemplate = useMemo(() => {
    if (!documentState) return null;
    return findMatchingContractorTemplate(
      templates,
      documentState.seller.nip,
      documentState.documentType,
      documentState.seller.name,
      { rawHeaders: documentState.rawHeaders }
    );
  }, [templates, documentState]);

  // Real-time mathematical verification whenever documentState or active contractor template changes
  const mathReport = useMemo(
    () => (documentState ? verifyDocumentMath(documentState, matchedExistingTemplate) : null),
    [documentState, matchedExistingTemplate]
  );

  // Synthesize contractor JSON pattern from current extracted table & math verification
  const generatedTemplate = useMemo(
    () =>
      documentState
        ? synthesizeContractorTemplate(documentState, matchedExistingTemplate, mathReport)
        : null,
    [documentState, matchedExistingTemplate, mathReport]
  );

  const focusRegion = useMemo(
    () =>
      getFiszkaFocusViewport(
        activeFiszka,
        documentState,
        mathReport,
        selectedLineNo,
        magnifierHighlight
      ),
    [activeFiszka, documentState, mathReport, selectedLineNo, magnifierHighlight]
  );

  const handleSelectFiszka = useCallback((nextId: FiszkaId) => {
    setActiveFiszka(nextId);
    if (nextId !== 'magnifier') {
      setMagnifierHighlight(null);
    }
    if (nextId === 'parties' || nextId === 'trace' || nextId === 'magnifier') {
      setSelectedLineNo(null);
    }
  }, []);

  // Global Help Assistant live navigation hook (works across routes and inside modals)
  useEffect(() => {
    const applyHelpNav = (action: HelpBiuroAction | null | undefined) => {
      if (!action) return;
      if (action.closeModals) {
        setOriginalPreviewRequest(null);
      }
      if (action.workspace === 'sites') {
        setOpenOsAppRequest('APP_SITES');
        setActiveWorkspace('os');
      } else if (action.workspace === 'upload') {
        setOpenOsAppRequest('APP_UPLOAD');
        setActiveWorkspace('os');
      } else if (action.workspace === 'os') {
        setActiveWorkspace('os');
      }
      if (action.fiszka) {
        handleSelectFiszka(action.fiszka);
      }
    };

    try {
      const pendingRaw = sessionStorage.getItem('pesam_pending_help_nav');
      if (pendingRaw) {
        sessionStorage.removeItem('pesam_pending_help_nav');
        applyHelpNav(JSON.parse(pendingRaw) as HelpBiuroAction);
      }
    } catch {
      // ignore storage errors
    }

    const onHelpNavigate = (ev: Event) => {
      const customEv = ev as CustomEvent<HelpBiuroAction>;
      applyHelpNav(customEv.detail);
      try {
        sessionStorage.removeItem('pesam_pending_help_nav');
      } catch {
        // ignore
      }
    };
    window.addEventListener('pesam:help-navigate', onHelpNavigate);
    return () => window.removeEventListener('pesam:help-navigate', onHelpNavigate);
  }, [handleSelectFiszka]);

  const showBanner = useCallback((msg: string) => {
    setActionBanner(msg);
    setTimeout(() => setActionBanner(null), 4500);
  }, []);

  const handleSaveColumnInterpretation = useCallback(
    async (params: {
      templateId?: string | null;
      supplierNip: string;
      supplierName: string;
      documentType: DocumentType;
      rule: ColumnInterpretationRule;
    }) => {
      const normSupplierNip = normalizeNip(params.supplierNip);
      const targetTemplate =
        (params.templateId ? templates.find((t) => t.id === params.templateId) : undefined) ??
        templates.find(
          (t) =>
            normSupplierNip.length >= 6 &&
            normalizeNip(t.contractorNip) === normSupplierNip &&
            t.documentType === params.documentType
        ) ??
        null;

      if (!targetTemplate) {
        showBanner(
          `Brak zapisanego wzorca dla ${params.supplierName || 'tego dostawcy'} — otwórz Fiszki, aby utworzyć wzorzec i zapisać regułę kolumny „${params.rule.sourceHeader}”.`
        );
        return;
      }

      const prevRules = targetTemplate.extractionRules.columnInterpretations ?? [];
      const nextRules = [
        ...prevRules.filter((r) => r.columnKey !== params.rule.columnKey),
        params.rule,
      ];
      const updatedTemplate: ContractorTemplate = {
        ...targetTemplate,
        extractionRules: {
          ...targetTemplate.extractionRules,
          columnInterpretations: nextRules,
        },
        updatedAt: new Date().toISOString(),
      };

      setTemplates((prev) =>
        prev.map((t) => (t.id === updatedTemplate.id ? updatedTemplate : t))
      );

      if (user?.uid) {
        try {
          const isExistingCloud = targetTemplate.source === 'firestore';
          const saved = await saveTemplateToFirestore(user.uid, updatedTemplate, isExistingCloud);
          setTemplates((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
        } catch (err) {
          console.error('Nie udało się zapisać interpretacji kolumny we wzorcu:', err);
        }
      }

      showBanner(
        `Zapisano interpretację kolumny „${params.rule.sourceHeader}” w schemacie „${updatedTemplate.templateName}”.`
      );
    },
    [templates, user, showBanner]
  );

  const runAgentOnFile = useCallback(
    async (
      filePayload: { base64: string; mimeType: string },
      fileNameOverride?: string | null,
      explicitSiteId?: string,
      ingestTaskId?: string,
      gatekeeperOverride?: GatekeeperResolutionOverride
    ) => {
      const displayFileName = fileNameOverride ?? uploadedFileName;
      const chosenSiteId =
        explicitSiteId !== undefined ? explicitSiteId : preselectedUploadSiteId;
      const chosenSite = chosenSiteId
        ? constructionSites.find((s) => s.id === chosenSiteId) ?? null
        : null;
      let resolvedSavedDocId: string | null = null;
      setIsAnalyzing(true);
      setAgentError(null);
      setActiveContextDoc(null);
      setActiveSiteKnowledge(null);
      setPipelineState(createInitialPipelineState(displayFileName));

      try {
        const res = await fetch('/api/fintable/agent/analyze-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: filePayload.base64,
            mimeType: filePayload.mimeType,
            knownTemplates: templates,
            constructionSites,
            strategy,
            ocrEngine,
            uploadedBy: activeOperator,
            productCategoryMemory,
            fileName: displayFileName ?? undefined,
            preselectedSiteId: chosenSite?.id ?? undefined,
            ...(gatekeeperOverride ? { gatekeeperOverride } : {}),
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          let errMsg = 'Agent AI zwrócił błąd podczas analizy dokumentu.';
          try {
            const parsedErr = JSON.parse(errText) as { error?: string };
            if (parsedErr.error) errMsg = parsedErr.error;
          } catch {
            if (errText) errMsg = errText;
          }
          throw new Error(errMsg);
        }

        let streamedResult: AgentAnalysisResult | null = null;
        let streamedContextResult: {
          record: ContextDocumentRecord;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null = null;
        let streamedGatekeeperDecision: {
          decisionPayload: GatekeeperDecisionRequiredPayload;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null = null;
        let streamedSiteKnowledge: {
          siteName: string;
          taxonomyKey: string;
          categoryLabel: string;
          entry?: SiteDossierCustomEntry;
          classification?: DocumentGatekeeperClassification;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null = null;
        const handleStreamLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          const evt = JSON.parse(trimmed) as AgentStreamEvent;
          if (evt.type === 'progress') {
            setPipelineState((prev) =>
              prev ? applyPipelineEvent(prev, evt) : applyPipelineEvent(createInitialPipelineState(displayFileName), evt)
            );
          } else if (evt.type === 'result') {
            streamedResult = evt.data;
          } else if (evt.type === 'context_document_result') {
            streamedContextResult = {
              record: evt.record,
              trace: evt.trace,
              totalDurationMs: evt.totalDurationMs,
            };
          } else if (evt.type === 'gatekeeper_decision_required') {
            streamedGatekeeperDecision = {
              decisionPayload: evt.decisionPayload,
              trace: evt.trace,
              totalDurationMs: evt.totalDurationMs,
            };
          } else if (evt.type === 'site_knowledge_result') {
            streamedSiteKnowledge = {
              siteName: evt.siteName,
              taxonomyKey: evt.taxonomyKey,
              categoryLabel: evt.categoryLabel,
              entry: evt.entry,
              classification: evt.classification,
              trace: evt.trace,
              totalDurationMs: evt.totalDurationMs,
            };
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Agent AI zwrócił błąd podczas analizy dokumentu.');
          }
        };

        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (value) {
              buffer += decoder.decode(value, { stream: !done });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                handleStreamLine(line);
              }
            }
            if (done) {
              if (buffer.trim()) {
                handleStreamLine(buffer);
              }
              break;
            }
          }
        } else {
          const fullText = await res.text();
          for (const line of fullText.split('\n')) {
            handleStreamLine(line);
          }
        }

        const gkDecision = streamedGatekeeperDecision as {
          decisionPayload: GatekeeperDecisionRequiredPayload;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null;
        if (gkDecision) {
          setAgentTrace(gkDecision.trace);
          setTotalDurationMs(gkDecision.totalDurationMs);
          setPendingGatekeeperDecision({
            payload: gkDecision.decisionPayload,
            filePayload,
            fileName: displayFileName,
            explicitSiteId: chosenSite?.id,
            ingestTaskId,
          });
          return;
        }

        const siteKnowResult = streamedSiteKnowledge as {
          siteName: string;
          taxonomyKey: string;
          categoryLabel: string;
          entry?: SiteDossierCustomEntry;
          classification?: DocumentGatekeeperClassification;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null;
        if (siteKnowResult) {
          setPipelineState((prev) => (prev ? { ...prev, finishedAtMs: Date.now() } : prev));
          setDocumentState(null);
          setActiveContextDoc(null);
          setActiveSiteKnowledge({
            siteName: siteKnowResult.siteName,
            taxonomyKey: siteKnowResult.taxonomyKey,
            categoryLabel: siteKnowResult.categoryLabel,
            entry: siteKnowResult.entry,
            classification: siteKnowResult.classification,
          });
          setAgentTrace(siteKnowResult.trace);
          setTotalDurationMs(siteKnowResult.totalDurationMs);
          setModelStrategyUsed(
            siteKnowResult.trace?.[siteKnowResult.trace.length - 1]?.modelUsed ||
              siteKnowResult.trace?.[0]?.modelUsed ||
              'gemini-3.5-flash'
          );
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('pesam-site-dossiers-updated'));
          }
          showBanner(
            `Zapisano w Teczce Budowy „${siteKnowResult.siteName}” → ${siteKnowResult.categoryLabel} (sekcja: ${siteKnowResult.taxonomyKey}, dokument niekosztowy).`
          );
          return;
        }

        const ctxResult = streamedContextResult as {
          record: ContextDocumentRecord;
          trace: AgentTraceStep[];
          totalDurationMs: number;
        } | null;
        if (ctxResult) {
          // Przełączono na Specjalistę ds. Umów — dokument kontekstowy (nie koszt)
          const ctxRecord = ctxResult.record;
          setPipelineState((prev) => (prev ? { ...prev, finishedAtMs: Date.now() } : prev));
          setDocumentState(null);
          setActiveContextDoc(ctxRecord);
          setAgentTrace(ctxResult.trace);
          setTotalDurationMs(ctxResult.totalDurationMs);
          if (ctxRecord.meta?.modelUsed) setModelStrategyUsed(ctxRecord.meta.modelUsed);
          setContextDocuments((prev) => [
            ctxRecord,
            ...prev.filter((c) => c.meta.documentId !== ctxRecord.meta.documentId),
          ]);
          void saveDocumentOriginalFile({
            documentId: ctxRecord.meta.documentId,
            dataUrl: filePayload.base64,
            mimeType: filePayload.mimeType,
            fileName: displayFileName || ctxRecord.dokument.numer || 'umowa',
            savedAtIso: new Date().toISOString(),
          });
          // Upload contract scan/PDF to Firebase Storage so Dyrekcja can open it anywhere
          void (async () => {
            try {
              const token = await getFintableAuthToken();
              if (!token || !filePayload.base64) return;
              const uploadRes = await fetch('/api/fintable/os/sync-documents', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  action: 'UPLOAD_ORIGINAL_SCAN',
                  targetCollection: 'fintable_context_documents',
                  documentId: ctxRecord.meta.documentId,
                  originalFileBase64: filePayload.base64,
                  originalFileMimeType: filePayload.mimeType,
                  originalFileName: displayFileName || ctxRecord.dokument.numer || 'umowa',
                }),
              });
              const uploadJson = (await uploadRes.json().catch(() => null)) as {
                success?: boolean;
                storagePath?: string;
              } | null;
              if (uploadRes.ok && uploadJson?.success && uploadJson.storagePath) {
                const pathVal = uploadJson.storagePath;
                setActiveContextDoc((prev) =>
                  prev && prev.meta.documentId === ctxRecord.meta.documentId
                    ? { ...prev, meta: { ...prev.meta, storagePath: pathVal } }
                    : prev
                );
                setContextDocuments((prev) =>
                  prev.map((c) =>
                    c.meta.documentId === ctxRecord.meta.documentId
                      ? { ...c, meta: { ...c.meta, storagePath: pathVal } }
                      : c
                  )
                );
              }
            } catch {
              // fail-soft — IndexedDB copy still works locally
            }
          })();
          if (ingestTaskId) {
            void (async () => {
              try {
                const token = await getFintableAuthToken();
                if (!token) return;
                await fetch('/api/plac/ingest-tasks', {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    taskId: ingestTaskId,
                    status: 'COMPLETED',
                    resultDocumentId: ctxRecord.meta.documentId,
                    extractedDocNumber: ctxRecord.dokument.numer ?? null,
                    contractorName: ctxRecord.dostawca?.nazwa ?? null,
                    totalGross: null,
                    durationMs: ctxResult.totalDurationMs,
                  }),
                });
              } catch {
                // nie blokuj UI
              }
            })();
          }
          showBanner(
            `Przełączono na Specjalistę ds. Umów — ułożono ${ctxRecord.dokument.typ} (${ctxRecord.dostawca?.nazwa || 'kontrahent'}). Dokument zapisany jako kontekst budowy (nie koszt).`
          );
          return;
        }

        if (!streamedResult) {
          throw new Error('Strumień analizy zakończył się bez wyniku końcowego.');
        }
        const data: AgentAnalysisResult = streamedResult;

        setPipelineState((prev) =>
          prev ? { ...prev, finishedAtMs: Date.now() } : prev
        );
        const rawAiSiteMatch = data.document.siteMatch;
        const nextDocWithSite: ExtractedFinancialDocument = chosenSite
          ? {
              ...data.document,
              siteMatch: {
                rawText: chosenSite.name,
                sourceLabel: 'Wybrano przed wgraniem',
                matchedSiteId: chosenSite.id,
                matchedSiteName: chosenSite.name,
                matchedVia: 'EXACT_NAME',
                status: 'CONFIRMED',
              },
            }
          : data.document;
        setDocumentState(nextDocWithSite);
        setAgentTrace(data.trace);
        setModelStrategyUsed(data.modelStrategy);
        setTotalDurationMs(data.totalDurationMs);
        setSelectedLineNo(null);
        setMagnifierHighlight(null);
        setActiveFiszka(data.mathReport.isVerified ? 'items' : 'math');

        const fieldOnlyUser = isFieldOnlyOperator(activeOperator, activePermissions);
        let savedRecordForWizard: IncomingDocumentRecord | null = null;
        if (data.incomingDocumentRecord) {
          const savedAtIso = new Date().toISOString();
          const resolvedOriginalFileName =
            displayFileName || uploadedFileName || data.incomingDocumentRecord.dokument.numer;
          const deviceOrigin = captureCurrentDeviceOrigin(activeOperator.deviceLabel);
          const carryover = reanalyzeCarryoverRef.current;
          reanalyzeCarryoverRef.current = null;

          const baseRec = data.incomingDocumentRecord;
          const canPreserveCarryoverSignature =
            carryover?.obiegPodpisow &&
            (carryover.obiegPodpisow.status === 'PODPISANY_AUTOMATYCZNIE' ||
              carryover.obiegPodpisow.status === 'PODPISANY_RECZNIE' ||
              carryover.obiegPodpisow.status === 'NIE_WYMAGA_PODPISU') &&
            (!carryover.originalRecord ||
              hasSameDocumentContent(carryover.originalRecord, baseRec));
          const preservedObieg = canPreserveCarryoverSignature
            ? carryover!.obiegPodpisow
            : baseRec.obiegPodpisow;

          const preselectedRules = chosenSite
            ? evaluateSitePurchaseRules(baseRec.tabelaPozycji, chosenSite)
            : null;
          const matchedTplForSig = templates.find((t) => t.id === baseRec.meta.templateId);
          const tplSigPolicy =
            matchedTplForSig?.extractionRules?.versioning?.signaturePolicy ??
            matchedTplForSig?.signaturePolicy ??
            null;
          const preselectedApproval =
            !(
              preservedObieg &&
              (preservedObieg.status === 'PODPISANY_AUTOMATYCZNIE' ||
                preservedObieg.status === 'PODPISANY_RECZNIE' ||
                preservedObieg.status === 'NIE_WYMAGA_PODPISU')
            ) && (chosenSite || (Boolean(activePermissions.canDecideManagerSignature) && !tplSigPolicy))
              ? evaluateApprovalWorkflow({
                  operator: activeOperator,
                  assignedSite: chosenSite,
                  timestampIso: baseRec.obiegPodpisow?.wprowadzil.czasIso ?? baseRec.meta.processedAtIso,
                  templateSignaturePolicy: tplSigPolicy,
                  canDecideManagerSignature: Boolean(activePermissions.canDecideManagerSignature),
                })
              : preservedObieg;

          const rec: IncomingDocumentRecord = {
            ...baseRec,
            meta: {
              ...baseRec.meta,
              documentId: carryover?.replaceDocId || baseRec.meta.documentId,
              originalFileName: resolvedOriginalFileName,
              originalMimeType: filePayload.mimeType,
              originalSavedAtIso: savedAtIso,
              zrodloUrzadzenia: deviceOrigin,
            },
            ...(preselectedRules
              ? {
                  tabelaPozycji: preselectedRules.rowsWithAlerts,
                  kontrolaZasadBudowy: preselectedRules.auditSummary,
                }
              : {}),
            ...(preselectedApproval ? { obiegPodpisow: preselectedApproval } : {}),
            ...(baseRec.agentTrace?.length
              ? { agentTrace: baseRec.agentTrace }
              : data.trace?.length
                ? { agentTrace: data.trace }
                : {}),
            ...(typeof baseRec.totalDurationMs === 'number' && baseRec.totalDurationMs > 0
              ? { totalDurationMs: baseRec.totalDurationMs }
              : typeof data.totalDurationMs === 'number' && data.totalDurationMs > 0
                ? { totalDurationMs: data.totalDurationMs }
                : {}),
            polaDodatkowe: {
              ...(carryover?.polaDodatkowe || {}),
              ...(baseRec.polaDodatkowe || {}),
              ...(chosenSite
                ? {
                    przypisanaBudowa: chosenSite.name,
                    budowaId: chosenSite.id,
                    budowaDopasowanie: 'MANUAL_PRESELECT',
                  }
                : {}),
              needsSchemaBuilding: false,
              biuroNeedsConfirmation: false,
              aiProcessingStatus: 'READY',
              ...(uploadHasPhysicalSignature ? { podpisFizycznyNaSkanie: true } : {}),
            },
          };
          resolvedSavedDocId = rec.meta.documentId;
          savedRecordForWizard = rec;
          setActiveIncomingDocId(rec.meta.documentId);
          const recDedupKey = `${rec.dokument.typ}::${normalizeNip(rec.dostawca?.nip || '')}::${(rec.dokument.numer || '').trim().toUpperCase()}`;
          const displacedExistingDocs = incomingDocuments.filter((r) => {
            if (r.meta.documentId === rec.meta.documentId) return false;
            const rKey = `${r.dokument.typ}::${normalizeNip(r.dostawca?.nip || '')}::${(r.dokument.numer || '').trim().toUpperCase()}`;
            return rKey === recDedupKey;
          });
          setIncomingDocuments((prev) =>
            [
              rec,
              ...prev.filter((r) => {
                if (r.meta.documentId === rec.meta.documentId) return false;
                const rKey = `${r.dokument.typ}::${normalizeNip(r.dostawca?.nip || '')}::${(r.dokument.numer || '').trim().toUpperCase()}`;
                return rKey !== recDedupKey;
              }),
            ].slice(0, 100)
          );
          // Decyzja o podpisie kierownika dla nowo wgranego dokumentu jest teraz obsługiwana w DocumentIngestWizardModal
          // Zapisz zaktualizowany dokument również w Firestore (i wykryj 409 duplikat, żeby dać człowiekowi decyzję)
          void (async () => {
            const token = await getFintableAuthToken();
            if (!token) return;
            try {
              const upsertRes = await fetch('/api/fintable/os/sync-documents', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  action: 'UPSERT_DOCUMENT',
                  document: rec,
                  notifyAccountantsOnDuplicate: !activePermissions.canApproveCorrections,
                  sourceChannel: 'WWW',
                }),
              });
              const upsertJson = (await upsertRes.json().catch(() => null)) as {
                success?: boolean;
                duplicate?: boolean;
                existingDocumentId?: string;
                existingSummary?: {
                  documentId: string;
                  numer: string;
                  typ: string;
                  dataWystawienia: string;
                  dostawca: string;
                  budowa: string;
                  razemNetto: number | null;
                  razemBrutto: number | null;
                  statusPodpisu: string;
                  savedAtIso: string;
                };
                error?: string;
              } | null;
              if (upsertRes.status === 409 && upsertJson?.duplicate && upsertJson.existingDocumentId) {
                // Roll back the optimistic insert AND restore the original document(s) in local state
                setIncomingDocuments((prev) => {
                  const withoutNew = prev.filter((r) => r.meta.documentId !== rec.meta.documentId);
                  const existingIds = new Set(withoutNew.map((r) => r.meta.documentId));
                  const restored = displacedExistingDocs.filter(
                    (d) => !existingIds.has(d.meta.documentId)
                  );
                  return [...restored, ...withoutNew].slice(0, 100);
                });
                setDuplicateConflict({
                  incomingDoc: rec,
                  existingDocumentId: upsertJson.existingDocumentId,
                  existingSummary: upsertJson.existingSummary,
                  error: upsertJson.error || 'Ten dokument już istnieje w systemie.',
                });
              } else if (upsertRes.ok && filePayload?.base64) {
                // Upload original scan from WWW to Firebase Storage (biuro_originals/...) just like Android
                try {
                  const uploadRes = await fetch('/api/fintable/os/sync-documents', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      action: 'UPLOAD_ORIGINAL_SCAN',
                      documentId: rec.meta.documentId,
                      originalFileBase64: filePayload.base64,
                      originalFileMimeType: filePayload.mimeType,
                      originalFileName: resolvedOriginalFileName,
                    }),
                  });
                  const uploadJson = (await uploadRes.json().catch(() => null)) as {
                    success?: boolean;
                    storagePath?: string;
                  } | null;
                  if (uploadRes.ok && uploadJson?.success && uploadJson.storagePath) {
                    const savedStoragePath = uploadJson.storagePath;
                    setIncomingDocuments((prev) =>
                      prev.map((r) =>
                        r.meta.documentId === rec.meta.documentId
                          ? {
                              ...r,
                              polaDodatkowe: {
                                ...(r.polaDodatkowe ?? {}),
                                storagePath: savedStoragePath,
                              },
                            }
                          : r
                      )
                    );
                  }
                } catch {
                  // fail-soft — IndexedDB copy still works locally
                }
              }
            } catch {
              // ignore transient network errors
            }
          })();
          // Persist original uploaded scan/PDF into IndexedDB for instant zoomable modal preview
          void saveDocumentOriginalFile({
            documentId: rec.meta.documentId,
            dataUrl: filePayload.base64,
            mimeType: filePayload.mimeType,
            fileName: resolvedOriginalFileName,
            savedAtIso,
          });
          // Learn high-confidence line item categories into Layer 1 O(1) memory
          const learnedEntries: ProductCategoryMemoryEntry[] = [];
          const nowIso = new Date().toISOString();
          for (const li of data.document.lineItems) {
            const cat = li.categoryAssignment;
            if (!cat || cat.categoryId === '99.02' || cat.confidence < 0.85) continue;
            const keys = buildProductMemoryKeys({
              supplierNip: data.document.seller.nip,
              code: li.codePkwiu,
              productName: li.productName,
            });
            for (const key of keys) {
              learnedEntries.push({
                key,
                supplierNip: normalizeNip(data.document.seller.nip) || undefined,
                code: li.codePkwiu,
                normalizedName: normalizeProductKey(li.productName),
                sampleName: li.productName,
                categoryId: cat.categoryId,
                itemType: cat.itemType,
                usageTag: cat.usageTag,
                updatedAtIso: nowIso,
              });
            }
          }
          if (learnedEntries.length > 0) {
            setProductCategoryMemory((prev) => {
              const map = new Map(prev.map((e) => [e.key, e]));
              for (const entry of learnedEntries) {
                map.set(entry.key, entry);
              }
              return Array.from(map.values()).slice(0, 600);
            });
          }
        }

        let autoSavedMessage = '';
        const newNip = normalizeNip(data.generatedTemplate?.contractorNip ?? '');
        const hasValidTaxId =
          newNip.length >= 6 &&
          !/^(BRAK|BRAKNIP|NONE|NULL)$/i.test(newNip) &&
          /\d{6,}/.test(newNip);
        const newContractorName = (data.generatedTemplate?.contractorName ?? '').trim();
        const looksLikeBogusSeller =
          !newContractorName ||
          /^(nieznany sprzedawca|brak|magazyn\b|budowa\b|komentarz\b)/i.test(newContractorName);

        const matchedPrev = data.matchedExistingTemplateId
          ? templates.find((t) => t.id === data.matchedExistingTemplateId)
          : null;
        const wasDraftAndUpdated =
          Boolean(matchedPrev) &&
          data.mathReport.isVerified &&
          getTemplateLifecycleStatus(matchedPrev!) === 'DRAFT';

        const shouldPersistGenerated =
          data.mathReport.isVerified &&
          Boolean(data.generatedTemplate) &&
          hasValidTaxId &&
          !looksLikeBogusSeller &&
          (!data.matchedExistingTemplateId || Boolean(data.isNewVersionFromDrift) || wasDraftAndUpdated);

        let savedTemplateForWizard: ContractorTemplate | null =
          data.generatedTemplate ?? matchedPrev ?? null;

        if (shouldPersistGenerated) {
          const tplToSave = data.generatedTemplate;
          const ver = getTemplateSchemaVersion(tplToSave);
          const status = getTemplateLifecycleStatus(tplToSave);
          const statusText = status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT (oczekuje na zatwierdzenie)';
          const isExistingCloud = Boolean(matchedPrev?.source === 'firestore' && !data.isNewVersionFromDrift);

          if (user) {
            try {
              const saved = await saveTemplateToFirestore(user.uid, tplToSave, isExistingCloud);
              savedTemplateForWizard = saved;
              setTemplates((prev) =>
                prev.some((t) => t.id === saved.id)
                  ? prev.map((t) => (t.id === saved.id ? saved : t))
                  : [saved, ...prev]
              );
              autoSavedMessage = data.isNewVersionFromDrift
                ? ` Wykryto zmianę kolumn — zapisano nową wersję wzorca v${ver} [${statusText}] w Firestore.`
                : wasDraftAndUpdated && status === 'ACTIVE'
                  ? ` Wzorzec ${saved.contractorName} v${ver} automatycznie awansował do ACTIVE (odblokowano szybką ścieżkę Flash).`
                  : ` Zapisano wzorzec ${saved.contractorName} (${saved.documentType}) v${ver} [${statusText}] w Firestore.`;
            } catch {
              const localSaved: ContractorTemplate = { ...tplToSave, source: 'builtin' };
              savedTemplateForWizard = localSaved;
              setTemplates((prev) =>
                prev.some((t) => t.id === localSaved.id)
                  ? prev.map((t) => (t.id === localSaved.id ? localSaved : t))
                  : [localSaved, ...prev]
              );
              autoSavedMessage = ` Zapisano wzorzec ${localSaved.contractorName} (${localSaved.documentType}) v${ver} [${statusText}] lokalnie.`;
            }
          } else {
            const localSaved: ContractorTemplate = { ...tplToSave, source: 'builtin' };
            savedTemplateForWizard = localSaved;
            setTemplates((prev) =>
              prev.some((t) => t.id === localSaved.id)
                ? prev.map((t) => (t.id === localSaved.id ? localSaved : t))
                : [localSaved, ...prev]
            );
            autoSavedMessage = data.isNewVersionFromDrift
              ? ` Wykryto zmianę kolumn — utworzono nową wersję wzorca v${ver} [${statusText}].`
              : wasDraftAndUpdated && status === 'ACTIVE'
                ? ` Wzorzec ${localSaved.contractorName} v${ver} awansował do ACTIVE (odblokowano szybką ścieżkę Flash).`
                : ` Zapisano wzorzec ${localSaved.contractorName} (${localSaved.documentType}) v${ver} [${statusText}].`;
          }
        }

        // Ustal budowę (wybraną przed wgraniem lub rozpoznaną przez AI)
        const autoMatchedSite =
          !chosenSite && rawAiSiteMatch?.matchedSiteId && rawAiSiteMatch.status === 'AUTO_MATCHED'
            ? constructionSites.find((s) => s.id === rawAiSiteMatch.matchedSiteId) ?? null
            : null;
        const resolvedSiteForWizard = chosenSite ?? autoMatchedSite;
        const hasAssignedSite = Boolean(
          resolvedSiteForWizard ||
            (typeof savedRecordForWizard?.polaDodatkowe?.przypisanaBudowa === 'string' &&
              savedRecordForWizard.polaDodatkowe.przypisanaBudowa.trim())
        );

        let computedSiteAliasHint: DocumentIngestWizardSession['siteAliasHint'] = null;
        if (rawAiSiteMatch?.rawText?.trim()) {
          const normClue = normalizeSiteText(rawAiSiteMatch.rawText);
          if (normClue) {
            if (resolvedSiteForWizard) {
              const knownForChosen = [
                resolvedSiteForWizard.name,
                ...(resolvedSiteForWizard.aliases ?? []),
              ].map(normalizeSiteText);
              const alreadyKnown = knownForChosen.includes(normClue);
              if (!alreadyKnown) {
                const isConflict = Boolean(
                  rawAiSiteMatch.matchedSiteId &&
                    rawAiSiteMatch.matchedSiteId !== resolvedSiteForWizard.id
                );
                computedSiteAliasHint = {
                  rawText: rawAiSiteMatch.rawText.trim(),
                  sourceLabel: rawAiSiteMatch.sourceLabel || 'Skan',
                  aiSuggestedSiteId: rawAiSiteMatch.matchedSiteId,
                  aiSuggestedSiteName: rawAiSiteMatch.matchedSiteName,
                  isConflict,
                };
              }
            } else if (rawAiSiteMatch.status === 'NEEDS_CONFIRMATION') {
              computedSiteAliasHint = {
                rawText: rawAiSiteMatch.rawText.trim(),
                sourceLabel: rawAiSiteMatch.sourceLabel || 'Skan',
                aiSuggestedSiteId: rawAiSiteMatch.matchedSiteId,
                aiSuggestedSiteName: rawAiSiteMatch.matchedSiteName,
                isConflict: false,
              };
            }
          }
        }

        const isDraftTpl = Boolean(
          savedTemplateForWizard && getTemplateLifecycleStatus(savedTemplateForWizard) === 'DRAFT'
        );
        const isAmbiguousTpl = (data.routerDiagnostics?.ambiguousTemplateIds?.length ?? 0) > 1;
        const draftInfo =
          savedTemplateForWizard && (isDraftTpl || isAmbiguousTpl)
            ? {
                isAmbiguous: isAmbiguousTpl,
                reason: isAmbiguousTpl
                  ? data.routerDiagnostics?.driftReason
                  : data.isNewVersionFromDrift
                    ? data.routerDiagnostics?.driftReason || 'Wykryto zmianę układu kolumn.'
                    : 'Nowy wzorzec dostawcy oczekuje na akceptację.',
              }
            : null;

        const existingTplSigPolicy =
          savedTemplateForWizard?.extractionRules?.versioning?.signaturePolicy ??
          savedTemplateForWizard?.signaturePolicy ??
          matchedPrev?.extractionRules?.versioning?.signaturePolicy ??
          matchedPrev?.signaturePolicy ??
          null;
        const needsSignaturePolicy = Boolean(
          !fieldOnlyUser &&
            activePermissions.canDecideManagerSignature &&
            (!existingTplSigPolicy ||
              savedRecordForWizard?.obiegPodpisow?.status === 'DO_DECYZJI_BIURA')
        );

        // Wyczyść stare stany banerów inline
        setPendingSiteConflictHint(null);
        setPendingDraftTemplateAlert(null);

        if (savedRecordForWizard) {
          if (fieldOnlyUser) {
            // Kierownik / Kierowca na WWW: żadnych modali o wzorcach, aliasach i podpisie.
            // Jedynie jeśli nie ma wybranej budowy, pokazujemy prosty wybór budowy.
            const notifyFieldAliasAndDraft = (targetSite: ConstructionSite | null) => {
              void (async () => {
                const token = await getFintableAuthToken();
                if (!token) return;
                if (targetSite && rawAiSiteMatch?.rawText?.trim()) {
                  const normClue = normalizeSiteText(rawAiSiteMatch.rawText);
                  const known = [targetSite.name, ...(targetSite.aliases ?? [])].map(normalizeSiteText);
                  if (normClue && !known.includes(normClue)) {
                    await fetch('/api/fintable/os/sync-documents', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({
                        action: 'NOTIFY_SITE_ALIAS_PROPOSAL',
                        targetSiteId: targetSite.id,
                        targetSiteName: targetSite.name,
                        proposedAlias: rawAiSiteMatch.rawText.trim(),
                        aiSuggestedSiteId: rawAiSiteMatch.matchedSiteId,
                        aiSuggestedSiteName: rawAiSiteMatch.matchedSiteName,
                        documentId: savedRecordForWizard!.meta.documentId,
                        documentNumber: data.document.documentNumber,
                        documentType: data.document.documentType,
                        supplierName: data.document.seller.name,
                        sourceChannel: 'WWW',
                      }),
                    }).catch(() => {});
                  }
                }
                if (draftInfo && savedTemplateForWizard) {
                  await fetch('/api/fintable/os/sync-documents', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      action: 'NOTIFY_DRAFT_TEMPLATE',
                      templateInfo: {
                        templateId: savedTemplateForWizard.id,
                        templateName: savedTemplateForWizard.templateName,
                        documentType: savedTemplateForWizard.documentType,
                        supplierName: savedTemplateForWizard.contractorName,
                        schemaVersion: getTemplateSchemaVersion(savedTemplateForWizard),
                        documentId: savedRecordForWizard!.meta.documentId,
                        documentNumber: data.document.documentNumber,
                        reason: draftInfo.reason,
                      },
                    }),
                  }).catch(() => {});
                }
              })();
            };

            if (!hasAssignedSite) {
              setIngestWizardSession({
                documentRecord: savedRecordForWizard,
                template: savedTemplateForWizard,
                mathVerified: data.mathReport.isVerified,
                mathSummary: data.mathReport.summaryMessage,
                isFieldOnly: true,
                initialSiteId: '',
                needsSiteSelection: true,
                siteAliasHint: computedSiteAliasHint,
                draftTemplateInfo: draftInfo,
                needsSignaturePolicy: false,
              });
            } else {
              notifyFieldAliasAndDraft(resolvedSiteForWizard);
            }
          } else {
            // Księgowość / Biuro / Admin: otwórz jeden Modal Kreatora tylko gdy wymagana jest decyzja
            const needsWizard =
              !hasAssignedSite ||
              Boolean(computedSiteAliasHint) ||
              Boolean(draftInfo) ||
              needsSignaturePolicy;
            if (needsWizard) {
              setIngestWizardSession({
                documentRecord: savedRecordForWizard,
                template: savedTemplateForWizard,
                mathVerified: data.mathReport.isVerified,
                mathSummary: data.mathReport.summaryMessage,
                isFieldOnly: false,
                initialSiteId: resolvedSiteForWizard?.id || '',
                needsSiteSelection: !hasAssignedSite,
                siteAliasHint: computedSiteAliasHint,
                draftTemplateInfo: draftInfo,
                needsSignaturePolicy,
              });
            }
          }
        }

        showBanner(
          (data.mathReport.isVerified
            ? data.mathReport.hasRoundingAnnotation
              ? 'Agent AI wyekstrahował dokument — SPÓJNY_MATEMATYCZNIE (różnice VAT wynikają z zaokrąglenia jednostkowego dostawcy).'
              : 'Agent AI wyekstrahował dokument i potwierdził pełną zgodność matematyczną.'
            : 'Agent AI wyekstrahował dokument i wykrył rozbieżności (BŁĄD_DO_WERYFIKACJI) — sprawdź szczegóły.') +
            autoSavedMessage
        );

        if (ingestTaskId) {
          void (async () => {
            try {
              const token = await getFintableAuthToken();
              if (!token) return;
              await fetch('/api/plac/ingest-tasks', {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  taskId: ingestTaskId,
                  status: data.mathReport.isVerified ? 'COMPLETED' : 'NEEDS_BIURO_REVIEW',
                  resultDocumentId: resolvedSavedDocId ?? null,
                  extractedDocNumber: data.document.documentNumber ?? null,
                  contractorName: data.document.seller?.name ?? null,
                  totalGross: data.document.summary?.totalGross ?? null,
                  durationMs: data.totalDurationMs,
                }),
              });
            } catch {
              // Nie blokuj UI po udanej analizie
            }
          })();
        }
      } catch (err) {
        setPipelineState((prev) =>
          prev ? { ...prev, finishedAtMs: Date.now() } : prev
        );
        const errMessage =
          err instanceof Error ? err.message : 'Nieoczekiwany błąd komunikacji z agentem AI.';
        setAgentError(errMessage);
        if (ingestTaskId) {
          void (async () => {
            try {
              const token = await getFintableAuthToken();
              if (!token) return;
              await fetch('/api/plac/ingest-tasks', {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  taskId: ingestTaskId,
                  status: 'FAILED',
                  stage: 'OCR_PIPELINE',
                  errorMessage: errMessage,
                }),
              });
            } catch {
              // cichy fallback
            }
          })();
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [
      templates,
      constructionSites,
      strategy,
      ocrEngine,
      showBanner,
      user,
      uploadedFileName,
      activeOperator,
      productCategoryMemory,
      preselectedUploadSiteId,
      uploadHasPhysicalSignature,
    ]
  );

  const handleUploadFile = useCallback(
    async (file: File, explicitSiteId?: string, ingestTaskId?: string) => {
      resetUploadWorkspaceState();
      if (explicitSiteId !== undefined) {
        setPreselectedUploadSiteId(explicitSiteId);
      }
      if (activeWorkspace === 'os') {
        setOpenOsAppRequest('APP_UPLOAD');
      } else {
        setActiveWorkspace('upload');
        setActiveTab('analyzer');
      }

      const resolvedMime =
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');

      const dataUrl = await fileToBase64(file);
      const previewUrl =
        resolvedMime === 'application/pdf' ? URL.createObjectURL(file) : dataUrl;

      setUploadedFileName(file.name);
      setUploadedMimeType(resolvedMime);
      setUploadedPreviewUrl(previewUrl);
      setUploadedFileData({
        base64: dataUrl,
        mimeType: resolvedMime,
      });

      await runAgentOnFile(
        {
          base64: dataUrl,
          mimeType: resolvedMime,
        },
        file.name,
        explicitSiteId,
        ingestTaskId
      );
    },
    [runAgentOnFile, activeWorkspace, resetUploadWorkspaceState]
  );

  const handlePasteFromClipboard = useCallback(
    async (siteId?: string) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.read) {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imgType = item.types.find((t) => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              const file = new File([blob], `zrzut_ekranu_${Date.now()}.png`, { type: imgType });
              await handleUploadFile(file, siteId ?? preselectedUploadSiteId);
              return;
            }
          }

        showBanner('W schowku nie znaleziono obrazu. Zrób zrzut ekranu (Win+Shift+S) i wklej ponownie.');
          return;
        }
      } catch {
        // Fallback info below
      }
      showBanner('Naciśnij Ctrl+V na klawiaturze, aby wkleić zrzut ekranu ze schowka.');
    },
    [handleUploadFile, preselectedUploadSiteId, showBanner]
  );

  // Support Ctrl+V / Cmd+V screenshot or PDF paste anywhere in the workspace
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const namedFile =
              file.name && file.name !== 'image.png'
                ? file
                : new File([file], `zrzut_ekranu_${Date.now()}.png`, {
                    type: file.type || 'image/png',
                  });
            void handleUploadFile(namedFile, preselectedUploadSiteId);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadFile, preselectedUploadSiteId]);

  const handleClearFile = () => {
    setActiveContextDoc(null);
    setActiveSiteKnowledge(null);
    setUploadedFileName(null);
    setUploadedMimeType(null);
    setUploadedPreviewUrl(null);
    setUploadedFileData(null);
    setDocumentState(null);
    setAgentTrace([]);
    setPipelineState(null);
    setActiveIncomingDocId(null);
    setAgentError(null);
    setSelectedLineNo(null);
    setMagnifierHighlight(null);
  };

  const handleSaveTemplate = async (templateToSave: ContractorTemplate) => {
    setIsSavingTemplate(true);
    setAgentError(null);
    try {
      const existingInCloud = templates.some(
        (t) => t.id === templateToSave.id && t.source === 'firestore'
      );
      if (user) {
        const saved = await saveTemplateToFirestore(user.uid, templateToSave, existingInCloud);
        setTemplates((prev) => {
          const idx = prev.findIndex((t) => t.id === saved.id);
          if (idx >= 0) {
            return prev.map((t, i) => (i === idx ? saved : t));
          }
          return [saved, ...prev];
        });

        showBanner(`Zapisano wzorzec JSON dla ${saved.contractorName} w bazie Firestore.`);
      } else {
        const localSaved: ContractorTemplate = { ...templateToSave, source: 'builtin' };
        setTemplates((prev) => {
          const idx = prev.findIndex((t) => t.id === localSaved.id);
          if (idx >= 0) {
            return prev.map((t, i) => (i === idx ? localSaved : t));
          }
          return [localSaved, ...prev];
        });

        showBanner(
          `Zapisano wzorzec JSON dla ${localSaved.contractorName} lokalnie. Zaloguj się przez Google, aby zsynchronizować z Firestore.`
        );
      }
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Nie udało się zapisać wzorca.');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleApproveTemplate = async (templateToApprove: ContractorTemplate) => {
    setIsSavingTemplate(true);
    setAgentError(null);
    try {
      const { approved, deprecatedOthers } = approveTemplateVersion(templateToApprove, templates);
      const updatedMap = new Map<string, ContractorTemplate>([
        [approved.id, approved],
        ...deprecatedOthers.map((d): [string, ContractorTemplate] => [d.id, d]),
      ]);

      if (user) {
        const persistedApproved = await saveTemplateToFirestore(
          user.uid,
          approved,
          approved.source === 'firestore'
        );
        updatedMap.set(persistedApproved.id, persistedApproved);
        for (const dep of deprecatedOthers) {
          const persistedDep = await saveTemplateToFirestore(
            user.uid,
            dep,
            dep.source === 'firestore'
          );
          updatedMap.set(persistedDep.id, persistedDep);
        }
      }

      setTemplates((prev) =>
        prev.map((t) => updatedMap.get(t.id) ?? t)
      );
      {
        const hasPolicy = Boolean(
          approved.extractionRules?.versioning?.signaturePolicy ?? approved.signaturePolicy
        );
        if (!hasPolicy && activePermissions.canDecideManagerSignature) {
          const matchingDoc = incomingDocuments.find((d) => d.meta.templateId === approved.id);
          if (matchingDoc) {
            setSignatureDecisionQueue((prev) =>
              prev.some((d) => d.meta.documentId === matchingDoc.meta.documentId)
                ? prev
                : [...prev, matchingDoc]
            );
          }
        }
      }
      showBanner(
        `Zatwierdzono wzorzec ${approved.contractorName} (${approved.documentType}) v${getTemplateSchemaVersion(approved)} jako ACTIVE — szybka ścieżka Flash jest odblokowana.`
      );
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Nie udało się zatwierdzić wzorca.');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleAddCustomRuleToTemplate = async (rule: CustomMetadataRule) => {
    if (!generatedTemplate) return;
    const prevRules = generatedTemplate.extractionRules.customMetadataRules ?? [];
    const nextRules = [
      ...prevRules.filter((r) => r.fieldKey !== rule.fieldKey),
      rule,
    ];
    const updatedTemplate: ContractorTemplate = {
      ...generatedTemplate,
      extractionRules: {
        ...generatedTemplate.extractionRules,
        customMetadataRules: nextRules,
      },
    };
    await handleSaveTemplate(updatedTemplate);
    showBanner(
      `Dopisano pole "${rule.fieldKey}" (${rule.label}) do wzorca ${updatedTemplate.contractorName} — kolejne skany odczyta już szybki flash-lite!`
    );
  };

  const handleRemoveCustomRuleFromTemplate = async (fieldKey: string) => {
    if (!generatedTemplate) return;
    const prevRules = generatedTemplate.extractionRules.customMetadataRules ?? [];
    const nextRules = prevRules.filter((r) => r.fieldKey !== fieldKey);
    const updatedTemplate: ContractorTemplate = {
      ...generatedTemplate,
      extractionRules: {
        ...generatedTemplate.extractionRules,
        customMetadataRules: nextRules,
      },
    };
    await handleSaveTemplate(updatedTemplate);
    showBanner(`Usunięto regułę "${fieldKey}" ze wzorca.`);
  };

  const handleApplyClassification = async (profile: DocumentClassificationProfile) => {
    if (documentState) {
      setDocumentState({
        ...documentState,
        documentType: profile.documentType,
        classification: profile,
      });
    }
    if (generatedTemplate) {
      const updatedTemplate: ContractorTemplate = {
        ...generatedTemplate,
        documentType: profile.documentType,
        extractionRules: {
          ...generatedTemplate.extractionRules,
          classificationProfile: profile,
        },
      };
      await handleSaveTemplate(updatedTemplate);
      showBanner(`Zapisano klasyfikację "${profile.documentSubtype}" we wzorcu kontrahenta.`);
    }
  };

  const reevaluateIncomingDocsAgainstSites = useCallback((sitesList: ConstructionSite[]) => {
    setIncomingDocuments((prev) =>
      prev.map((rec) => {
        const siteId =
          typeof rec.polaDodatkowe?.budowaId === 'string' ? rec.polaDodatkowe.budowaId : undefined;
        const siteLabel = extractSiteLabel(rec);
        const matchedSite =
          sitesList.find(
            (s) =>
              (siteId && s.id === siteId) ||
              (siteLabel !== 'Nieprzypisana budowa' &&
                s.name.trim().toLowerCase() === siteLabel.trim().toLowerCase())
          ) ?? null;

        const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(
          rec.tabelaPozycji,
          matchedSite
        );

        let nextApproval = rec.obiegPodpisow;
        if (
          matchedSite &&
          rec.obiegPodpisow &&
          rec.obiegPodpisow.status !== 'PODPISANY_RECZNIE' &&
          rec.obiegPodpisow.status !== 'ZAKWESTIONOWANY' &&
          rec.obiegPodpisow.status !== 'NIE_WYMAGA_PODPISU' &&
          rec.obiegPodpisow.status !== 'DO_DECYZJI_BIURA' &&
          rec.obiegPodpisow.zrodloDecyzji !== 'BIURO_MANUAL' &&
          rec.obiegPodpisow.zrodloDecyzji !== 'PAPER_CONFIRMED'
        ) {
          nextApproval = evaluateApprovalWorkflow({
            operator: {
              id: 'recheck',
              name: rec.obiegPodpisow.wprowadzil.osoba,
              role: (rec.obiegPodpisow.wprowadzil.rola as OperatorProfile['role']) || 'BIURO',
              email: rec.obiegPodpisow.wprowadzil.email,
            },
            assignedSite: matchedSite,
            timestampIso: rec.obiegPodpisow.wprowadzil.czasIso,
          });
        }

        return {
          ...rec,
          tabelaPozycji: rowsWithAlerts,
          kontrolaZasadBudowy: auditSummary,
          ...(nextApproval ? { obiegPodpisow: nextApproval } : {}),
        };
      })
    );
  }, []);

  const handleAddConstructionSite = (input: {
    name: string;
    addressHint?: string;
    managerName?: string;
    managerEmail?: string;
    aliases: string[];
  }) => {
    const newSite: ConstructionSite = {
      id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: input.name,
      addressHint: input.addressHint,
      managerName: input.managerName,
      managerEmail: input.managerEmail,
      aliases: Array.from(new Set(input.aliases.map((a) => a.trim()).filter(Boolean))),
      purchaseRules: [],
      createdAt: new Date().toISOString(),
    };
    const nextSites = [newSite, ...constructionSites];
    setConstructionSites(nextSites);
    reevaluateIncomingDocsAgainstSites(nextSites);
    showBanner(`Dodano budowę „${newSite.name}” do słownika.`);
  };

  const handleUpdateConstructionSite = (
    siteId: string,
    patch: {
      name?: string;
      addressHint?: string;
      managerName?: string;
      managerEmail?: string;
      purchaseRules?: SitePurchaseRule[];
      inactive?: boolean;
    }
  ) => {
    const nextSites = constructionSites.map((s) =>
      s.id === siteId
        ? {
            ...s,
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.addressHint !== undefined ? { addressHint: patch.addressHint } : {}),
            ...(patch.managerName !== undefined ? { managerName: patch.managerName } : {}),
            ...(patch.managerEmail !== undefined ? { managerEmail: patch.managerEmail } : {}),
            ...(patch.purchaseRules !== undefined ? { purchaseRules: patch.purchaseRules } : {}),
            ...(patch.inactive !== undefined ? { inactive: patch.inactive } : {}),
          }
        : s
    );
    setConstructionSites(nextSites);
    reevaluateIncomingDocsAgainstSites(nextSites);
    showBanner('Zapisano zmiany na budowie i przeliczono reguły zakupowe (0 zł AI).');
  };

  const handleAddAliasToSite = (siteId: string, aliasText: string) => {
    const clean = aliasText.trim();
    if (!clean) return;
    setConstructionSites((prev) =>
      prev.map((s) => {
        if (s.id !== siteId) return s;
        const normClean = normalizeSiteText(clean);
        const already =
          normalizeSiteText(s.name) === normClean ||
          s.aliases.some((a) => normalizeSiteText(a) === normClean);
        if (already) return s;
        return { ...s, aliases: [...s.aliases, clean] };
      })
    );
  };

  const handleRemoveAliasFromSite = (siteId: string, aliasText: string) => {
    setConstructionSites((prev) =>
      prev.map((s) =>
        s.id === siteId
          ? { ...s, aliases: s.aliases.filter((a) => a !== aliasText) }
          : s
      )
    );
  };

  const handleDeleteConstructionSite = (siteId: string) => {
    const nextSites = constructionSites.filter((s) => s.id !== siteId);
    setConstructionSites(nextSites);
    reevaluateIncomingDocsAgainstSites(nextSites);
    showBanner('Usunięto budowę ze słownika.');
  };

  const handleUpdateDocumentApproval = useCallback(
    (documentId: string, nextStatus: 'PODPISANY_RECZNIE' | 'ZAKWESTIONOWANY') => {
      const nowIso = new Date().toISOString();
      let updatedToPersist: IncomingDocumentRecord | null = null;
      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          if (rec.meta.documentId !== documentId) return rec;
          const base = rec.obiegPodpisow ?? {
            status: 'OCZEKUJE_NA_PODPIS' as const,
            wprowadzil: {
              osoba: activeOperator.name,
              rola: activeOperator.role,
              czasIso: rec.meta.processedAtIso,
            },
            powodStatusu: '',
          };
          const next: IncomingDocumentRecord = {
            ...rec,
            obiegPodpisow: {
              ...base,
              status: nextStatus,
              podpisal: activeOperator.name,
              podpisanoIso: nowIso,
              powodStatusu:
                nextStatus === 'PODPISANY_RECZNIE'
                  ? `Podpisano ręcznie przez ${activeOperator.name} (${activeOperator.role}).`
                  : `Zakwestionowano przez ${activeOperator.name} (${activeOperator.role}).`,
            },
          };
          updatedToPersist = next;
          return next;
        })
      );
      if (updatedToPersist) {
        const docToSave = updatedToPersist;
        void (async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'UPSERT_DOCUMENT', document: docToSave }),
          }).catch(() => {});
        })();
      }
      showBanner(
        nextStatus === 'PODPISANY_RECZNIE'
          ? `Dokument podpisany przez ${activeOperator.name}.`
          : `Oznaczono dokument jako zakwestionowany.`
      );
    },
    [activeOperator, showBanner, getFintableAuthToken]
  );

  const handleReassignLineCategory = useCallback(
    (input: {
      documentId: string;
      lp: number;
      productName: string;
      supplierNip?: string;
      code?: string;
      nextCategoryId: string;
      applyToAllMatching?: boolean;
    }) => {
      const targetNorm = normalizeProductKey(input.productName);
      const nextDeptId = getDepartmentIdFromCategory(input.nextCategoryId);
      const nowIso = new Date().toISOString();

      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          let changed = false;
          const updatedRows = rec.tabelaPozycji.map((row) => {
            const isExactRow = rec.meta.documentId === input.documentId && row.lp === input.lp;
            const rowText = Object.values(row.zWydruku ?? {})
              .filter((v): v is string => typeof v === 'string')
              .some((v) => normalizeProductKey(v) === targetNorm);
            if (isExactRow || (input.applyToAllMatching && targetNorm && rowText)) {
              changed = true;
              return {
                ...row,
                klasyfikacja: {
                  ...(row.klasyfikacja ?? {
                    itemType: input.nextCategoryId === '99.01' ? ('USLUGA' as const) : ('TOWAR' as const),
                    confidence: 1,
                    source: 'MANUAL' as const,
                  }),
                  categoryId: input.nextCategoryId,
                  departmentId: nextDeptId,
                  confidence: 1,
                  source: 'MANUAL' as const,
                },
              };
            }
            return row;
          });
          if (!changed) return rec;
          const siteLabel = extractSiteLabel(rec);
          const siteObj =
            constructionSites.find(
              (s) => s.name.trim().toLowerCase() === siteLabel.trim().toLowerCase()
            ) ?? null;
          const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(updatedRows, siteObj);
          return {
            ...rec,
            tabelaPozycji: rowsWithAlerts,
            kontrolaZasadBudowy: auditSummary,
          };
        })
      );

      // Teach Layer 1 O(1) product memory immediately
      const keys = buildProductMemoryKeys({
        supplierNip: input.supplierNip,
        code: input.code,
        productName: input.productName,
      });
      setProductCategoryMemory((prev) => {
        const map = new Map(prev.map((e) => [e.key, e]));
        for (const key of keys) {
          map.set(key, {
            key,
            supplierNip: normalizeNip(input.supplierNip || '') || undefined,
            code: input.code,
            normalizedName: targetNorm,
            sampleName: input.productName,
            categoryId: input.nextCategoryId,
            itemType: input.nextCategoryId === '99.01' ? 'USLUGA' : 'TOWAR',
            updatedAtIso: nowIso,
          });
        }
        return Array.from(map.values()).slice(0, 600);
      });

      showBanner(
        `Zmieniono kategorię „${input.productName}” na ${input.nextCategoryId} i zapamiętano w słowniku (0 zł AI w kolejnych skanach).`
      );
    },
    [constructionSites, showBanner]
  );

  const handleClassifyUncategorized = useCallback(async () => {
    const flat = flattenIncomingLineItems(incomingDocuments);
    const pending = flat.filter((r) => !r.categoryId || r.categoryId === '99.02');
    if (pending.length === 0) return;

    setIsClassifyingUncategorized(true);
    try {
      const res = await fetch('/api/fintable/categories/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: pending.slice(0, 100).map((r) => ({
            id: r.id,
            productName: r.productName,
            code: r.code,
            unit: r.unit,
          })),
          productCategoryMemory,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd klasyfikacji pozycji.');
      const assignments = (data.assignments ?? {}) as Record<
        string,
        IncomingDocumentRecord['tabelaPozycji'][number]['klasyfikacja']
      >;

      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          let changed = false;
          const nextRows = rec.tabelaPozycji.map((row) => {
            const key = `${rec.meta.documentId}_lp_${row.lp}`;
            const assigned = assignments[key];
            if (!assigned) return row;
            changed = true;
            return { ...row, klasyfikacja: assigned };
          });
          if (!changed) return rec;
          const siteLabel = extractSiteLabel(rec);
          const siteObj =
            constructionSites.find(
              (s) => s.name.trim().toLowerCase() === siteLabel.trim().toLowerCase()
            ) ?? null;
          const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(nextRows, siteObj);
          return {
            ...rec,
            tabelaPozycji: rowsWithAlerts,
            kontrolaZasadBudowy: auditSummary,
          };
        })
      );
      showBanner(`Sklasyfikowano ${Object.keys(assignments).length} pozycji do drzewa 16+2 działów.`);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Błąd klasyfikacji pozycji.');
    } finally {
      setIsClassifyingUncategorized(false);
    }
  }, [incomingDocuments, productCategoryMemory, constructionSites, showBanner]);

  const syncSiteToIncomingDocument = useCallback(
    (
      doc: ExtractedFinancialDocument,
      siteInfo: {
        siteId: string;
        siteName: string;
        matchedVia: string;
        rawText?: string;
      } | null
    ) => {
      const targetDocNo = doc.documentNumber;
      const targetNip = normalizeNip(doc.seller.nip);
      const matchedSiteObj = siteInfo
        ? constructionSites.find((s) => s.id === siteInfo.siteId) ?? null
        : null;

      setIncomingDocuments((prev) =>
        prev.map((rec) => {
          const isMatch = activeIncomingDocId
            ? rec.meta.documentId === activeIncomingDocId
            : rec.dokument.numer === targetDocNo &&
              normalizeNip(rec.dostawca.nip) === targetNip;
          if (!isMatch) return rec;
          const nextExtra = { ...rec.polaDodatkowe };
          if (siteInfo) {
            nextExtra.przypisanaBudowa = siteInfo.siteName;
            nextExtra.budowaId = siteInfo.siteId;
            nextExtra.budowaDopasowanie = siteInfo.matchedVia;
            if (siteInfo.rawText) {
              nextExtra.budowaZDokumentu = siteInfo.rawText;
            }
          } else {
            delete nextExtra.przypisanaBudowa;
            delete nextExtra.budowaId;
            delete nextExtra.budowaDopasowanie;
          }
          const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(
            rec.tabelaPozycji,
            matchedSiteObj
          );
          const nextApproval =
            rec.obiegPodpisow?.status === 'PODPISANY_RECZNIE' ||
            rec.obiegPodpisow?.status === 'ZAKWESTIONOWANY' ||
            rec.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU' ||
            rec.obiegPodpisow?.status === 'DO_DECYZJI_BIURA' ||
            rec.obiegPodpisow?.zrodloDecyzji === 'BIURO_MANUAL' ||
            rec.obiegPodpisow?.zrodloDecyzji === 'PAPER_CONFIRMED'
              ? rec.obiegPodpisow
              : evaluateApprovalWorkflow({
                  operator: activeOperator,
                  assignedSite: matchedSiteObj,
                  timestampIso: rec.obiegPodpisow?.wprowadzil.czasIso ?? rec.meta.processedAtIso,
                });
          return {
            ...rec,
            tabelaPozycji: rowsWithAlerts,
            kontrolaZasadBudowy: auditSummary,
            obiegPodpisow: nextApproval,
            polaDodatkowe: nextExtra,
          };
        })
      );
    },
    [activeIncomingDocId, constructionSites, activeOperator]
  );

  const handleConfirmSiteMatch = async (siteId: string, addAlias: boolean) => {
    if (!documentState?.siteMatch) return;
    const site = constructionSites.find((s) => s.id === siteId);
    if (!site) return;
    const rawAlias = documentState.siteMatch.rawText.trim();
    if (addAlias && rawAlias) {
      handleAddAliasToSite(site.id, rawAlias);
    }
    if (generatedTemplate) {
      const rule: CustomMetadataRule = documentState.siteMatch.suggestedRule ?? {
        fieldKey: documentState.siteMatch.ruleKey || 'constructionSiteLocation',
        label: documentState.siteMatch.sourceLabel || 'Komentarz / Budowa',
        dataType: 'string',
        verbalInstruction: `Odczytaj tekst wskazujący budowę lub skrót z pola „${documentState.siteMatch.sourceLabel || 'Komentarz / Uwagi'}” (np. „${rawAlias || site.name}”).`,
        ...(documentState.siteMatch.bbox ? { regionHint: documentState.siteMatch.bbox } : {}),
      };
      const existingRules = generatedTemplate.extractionRules.customMetadataRules ?? [];
      if (!existingRules.some((r) => r.fieldKey === rule.fieldKey)) {
        await handleAddCustomRuleToTemplate(rule);
      }
    }
    const matchedVia = addAlias ? 'ALIAS' : documentState.siteMatch.matchedVia;
    setDocumentState({
      ...documentState,
      siteMatch: {
        ...documentState.siteMatch,
        matchedSiteId: site.id,
        matchedSiteName: site.name,
        matchedVia,
        status: 'CONFIRMED',
      },
    });
    syncSiteToIncomingDocument(documentState, {
      siteId: site.id,
      siteName: site.name,
      matchedVia,
      rawText: rawAlias,
    });

    const targetDocId =
      activeIncomingDocId ??
      incomingDocuments.find(
        (rec) =>
          rec.dokument.numer === documentState.documentNumber &&
          normalizeNip(rec.dostawca.nip) === normalizeNip(documentState.seller.nip)
      )?.meta.documentId ??
      null;

    if (targetDocId) {
      try {
        const token = await getFintableAuthToken();
        if (token) {
          const res = await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: 'REASSIGN_DOCUMENT_SITE',
              documentId: targetDocId,
              targetSiteId: site.id,
              targetSiteName: site.name,
              ...(addAlias && rawAlias ? { addAliasText: rawAlias } : {}),
            }),
          });
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            setAgentError(
              errJson.error || 'Przypisano lokalnie, ale nie udało się zapisać budowy/aliasu w chmurze.'
            );
          }
        }
      } catch (err) {
        setAgentError(
          err instanceof Error ? err.message : 'Błąd zapisu budowy i aliasu w Firestore.'
        );
      }
    }

    showBanner(
      addAlias && rawAlias
        ? `Przypisano budowę „${site.name}”, zapisano alias „${rawAlias}” w chmurze i dopisano regułę odczytu do wzorca.`
        : `Przypisano budowę „${site.name}” i zapisano w chmurze.`
    );
  };

  const handleCreateSiteFromClue = async (siteName: string, aliasText: string) => {
    const cleanName = siteName.trim();
    const cleanAlias = aliasText.trim();
    if (!cleanName) return;
    const sameAsName = normalizeSiteText(cleanName) === normalizeSiteText(cleanAlias);
    const newSite: ConstructionSite = {
      id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      aliases: cleanAlias && !sameAsName ? [cleanAlias] : [],
      createdAt: new Date().toISOString(),
    };
    setConstructionSites((prev) => [newSite, ...prev]);

    if (documentState?.siteMatch?.suggestedRule && generatedTemplate) {
      const rule = documentState.siteMatch.suggestedRule;
      const existingRules = generatedTemplate.extractionRules.customMetadataRules ?? [];
      if (!existingRules.some((r) => r.fieldKey === rule.fieldKey)) {
        await handleAddCustomRuleToTemplate(rule);
      }
    }

    if (documentState?.siteMatch) {
      const matchedVia = sameAsName ? 'EXACT_NAME' : 'ALIAS';
      setDocumentState({
        ...documentState,
        siteMatch: {
          ...documentState.siteMatch,
          matchedSiteId: newSite.id,
          matchedSiteName: newSite.name,
          matchedVia,
          status: 'CONFIRMED',
        },
      });
      syncSiteToIncomingDocument(documentState, {
        siteId: newSite.id,
        siteName: newSite.name,
        matchedVia,
        rawText: cleanAlias || documentState.siteMatch.rawText,
      });
    }
    showBanner(
      newSite.aliases.length > 0
        ? `Utworzono budowę „${newSite.name}” z aliasem „${cleanAlias}”.`
        : `Utworzono budowę „${newSite.name}”.`
    );
  };

  const handleRejectSiteMatch = () => {
    if (!documentState?.siteMatch) return;
    setDocumentState({
      ...documentState,
      siteMatch: {
        ...documentState.siteMatch,
        status: 'REJECTED',
      },
    });
    syncSiteToIncomingDocument(documentState, null);
  };

  const handleDeleteTemplate = async (templateId: string) => {
    const target = templates.find((t) => t.id === templateId);
    if (user && target?.source === 'firestore') {
      await deleteTemplateFromFirestore(templateId);
    }
    if (PRESET_CONTRACTOR_TEMPLATES.some((p) => p.id === templateId)) {
      try {
        const deleted = loadDeletedPresetIds();
        deleted.add(templateId);
        localStorage.setItem(DELETED_PRESETS_KEY, JSON.stringify(Array.from(deleted)));
      } catch {
        // ignore storage errors
      }
    }
    setTemplates((prev) => prev.filter((t) => t.id !== templateId));
    showBanner('Usunięto wzorzec kontrahenta.');
  };

  const handleClearAllTemplates = async () => {
    setIsSavingTemplate(true);
    setAgentError(null);
    try {
      if (user) {
        const cloudTemplates = templates.filter((t) => t.source === 'firestore');
        await Promise.all(cloudTemplates.map((t) => deleteTemplateFromFirestore(t.id)));
      }
      try {
        const deleted = loadDeletedPresetIds();
        for (const p of PRESET_CONTRACTOR_TEMPLATES) {
          deleted.add(p.id);
        }
        localStorage.setItem(DELETED_PRESETS_KEY, JSON.stringify(Array.from(deleted)));
        localStorage.setItem(LOCAL_TEMPLATES_KEY, JSON.stringify([]));
      } catch {
        // ignore storage errors
      }
      setTemplates([]);
      setConfirmQuickClear(false);
      showBanner(
        'Wyczyszczono wszystkie wzorce kontrahentów. Kolejny skan uruchomi pełne „pierwsze uderzenie” (klasyfikacja, mapa czytania i wzory od zera).'
      );
    } catch (err) {
      setAgentError(
        err instanceof Error ? err.message : 'Nie udało się wyczyścić wszystkich wzorców.'
      );
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleRestorePresets = () => {
    try {
      localStorage.removeItem(DELETED_PRESETS_KEY);
    } catch {
      // ignore storage errors
    }
    setTemplates((prev) => mergeWithPresets(prev));
    showBanner('Przywrócono domyślny wzorzec bazowy.');
  };

  const handleSaveAudit = async () => {
    if (!documentState || !mathReport || !generatedTemplate) return;
    if (!user) {
      showBanner('Zaloguj się przez Google, aby zapisać audyt dokumentu w bazie Firestore.');
      return;
    }
    setIsSavingAudit(true);
    try {
      const saved = await saveDocumentAuditToFirestore(
        user.uid,
        documentState,
        mathReport,
        generatedTemplate.id
      );
      setAudits((prev) => [saved, ...prev]);
      showBanner(`Zapisano audyt dokumentu ${saved.documentNumber} w Firestore.`);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Błąd zapisu audytu.');
    } finally {
      setIsSavingAudit(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAgentError(
        err instanceof Error ? err.message : 'Nie udało się zalogować przez Google.'
      );
    }
  };

  const renderUploadModule = () => (
    <div className="space-y-3">
      {activeWorkspace === 'os' && (
        <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-700">Tryb analizy:</span>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => setStrategy('economical')}
                className={`px-2 py-1 rounded text-[11px] font-medium ${
                  strategy === 'economical'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ekonomiczna (3.5-flash + 4-hydrogen)
              </button>
              <button
                type="button"
                onClick={() => setStrategy('precise')}
                className={`px-2 py-1 rounded text-[11px] font-medium ${
                  strategy === 'precise'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Precyzyjna (4-hydrogen Medium)
              </button>
            </div>
            <span className="font-medium text-slate-700 ml-1">Silnik OCR:</span>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => setOcrEngine('standard')}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  ocrEngine === 'standard'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Obecny system PESAM (bez zmian)"
              >
                Standard (obecny)
              </button>
              <button
                type="button"
                onClick={() => setOcrEngine('docling')}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  ocrEngine === 'docling'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-indigo-700'
                }`}
                title="Google Cloud Document AI (Layout Parser + schematy PESAM)"
              >
                Document AI
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {constructionSites.length > 0 && (
              <select
                aria-label="Budowa dla wgrywanego dokumentu"
                value={preselectedUploadSiteId}
                onChange={(e) => setPreselectedUploadSiteId(e.target.value)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold max-w-[220px] cursor-pointer ${
                  preselectedUploadSiteId &&
                  (pesamUser?.managedSiteIds ?? []).includes(preselectedUploadSiteId)
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                <option value="">Budowa: rozpoznaj auto</option>
                {(pesamUser?.managedSiteIds ?? []).length > 0 &&
                constructionSites.some((s) => (pesamUser?.managedSiteIds ?? []).includes(s.id)) ? (
                  <>
                    <optgroup label="Twoje budowy">
                      {constructionSites
                        .filter((s) => (pesamUser?.managedSiteIds ?? []).includes(s.id))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            ★ {s.name}
                          </option>
                        ))}
                    </optgroup>
                    {constructionSites.some((s) => !(pesamUser?.managedSiteIds ?? []).includes(s.id)) && (
                      <optgroup label="Pozostałe budowy (np. zastępstwo)">
                        {constructionSites
                          .filter((s) => !(pesamUser?.managedSiteIds ?? []).includes(s.id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </>
                ) : (
                  constructionSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            )}
            <label
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap select-none ${
                uploadHasPhysicalSignature
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Zaznacz, jeśli na skanie WZ jest już podpis fizyczny — system nie będzie wysyłać prośby o podpis cyfrowy do kierownika."
            >
              <input
                type="checkbox"
                checked={uploadHasPhysicalSignature}
                onChange={(e) => setUploadHasPhysicalSignature(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>Podpis fizyczny na skanie</span>
            </label>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard(preselectedUploadSiteId)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-md cursor-pointer whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-indigo-700" />
              Wklej zrzut
            </button>
            {uploadedFileData && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => runAgentOnFile(uploadedFileData)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md disabled:opacity-60"
              >
                <Bot className="w-3.5 h-3.5" />
                {isAnalyzing ? 'Analizuję…' : 'Analizuj ponownie'}
              </button>
            )}
            <button
              type="button"
              onClick={() => globalUploadRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md"
            >
              <Upload className="w-3.5 h-3.5" />
              Wgraj PDF / skan
            </button>
          </div>
        </div>
      )}

      {activeWorkspace === 'os' && actionBanner && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2 text-xs text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{actionBanner}</span>
        </div>
      )}

      {activeWorkspace === 'os' && agentError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-xs text-red-900"
        >
          <strong>Komunikat agenta:</strong> {agentError}
        </div>
      )}

      <div
        className={
          isPanelExpanded
            ? 'grid grid-cols-1 gap-4 items-start'
            : 'grid grid-cols-1 xl:grid-cols-[minmax(380px,43%)_minmax(0,1fr)] gap-4 items-start'
        }
      >
        <div className={isPanelExpanded ? 'w-full' : 'xl:sticky xl:top-3 space-y-4'}>
          <DocumentViewer
            uploadedFileName={uploadedFileName}
            uploadedMimeType={uploadedMimeType}
            uploadedPreviewUrl={uploadedPreviewUrl}
            document={documentState}
            mathReport={mathReport}
            isAnalyzing={isAnalyzing}
            selectedLineNo={selectedLineNo}
            replaySignal={replaySignal}
            magnifierHighlight={magnifierHighlight}
            focusRegion={focusRegion}
            constructionSites={constructionSites}
            managedSiteIds={pesamUser?.managedSiteIds ?? []}
            selectedSiteId={preselectedUploadSiteId}
            onChangeSelectedSiteId={setPreselectedUploadSiteId}
            onPasteFromClipboard={(siteId) => handlePasteFromClipboard(siteId)}
            onSelectLine={(lineNo) => {
              setMagnifierHighlight(null);
              setSelectedLineNo(lineNo);
              if (lineNo !== null && activeFiszka !== 'items' && activeFiszka !== 'math') {
                setActiveFiszka('items');
              }
            }}
            onUploadFile={(file) => {
              setMagnifierHighlight(null);
              handleUploadFile(file);
            }}
            onClearFile={handleClearFile}
            onReanalyze={() => {
              setMagnifierHighlight(null);
              if (uploadedFileData) runAgentOnFile(uploadedFileData);
            }}
            onOpenModalLoupe={() => {
              if (!uploadedFileData && !uploadedPreviewUrl) return;
              const docId =
                activeIncomingDocId ||
                (documentState?.documentNumber
                  ? `live_${documentState.documentNumber}`
                  : activeContextDoc?.meta.documentId || 'live_preview');
              setOriginalPreviewRequest({
                documentId: docId,
                documentNumber:
                  documentState?.documentNumber ||
                  activeContextDoc?.dokument.numer ||
                  uploadedFileName ||
                  'Bieżący skan',
                supplierName: documentState?.seller?.name ?? activeContextDoc?.dostawca?.nazwa,
                supplierNip: documentState?.seller?.nip ?? activeContextDoc?.dostawca?.nip ?? undefined,
                templateId: matchedExistingTemplate?.id || generatedTemplate?.id,
                fallbackDataUrl: uploadedFileData?.base64 ?? uploadedPreviewUrl ?? null,
                fallbackMimeType: uploadedFileData?.mimeType ?? uploadedMimeType ?? undefined,
                initialLoupeOpen: true,
              });
            }}
          />
        </div>

        <div className={isPanelExpanded ? 'w-full' : 'min-w-0 w-full'}>
          {isAnalyzing ? (
            <LivePipelineFlowchart
              pipeline={pipelineState ?? createInitialPipelineState(uploadedFileName)}
              isLive
            />
          ) : activeContextDoc ? (
            <ContextDocumentWorkspaceCard
              key={activeContextDoc.meta.documentId}
              record={activeContextDoc}
              previewDataUrl={uploadedFileData?.base64 ?? uploadedPreviewUrl ?? null}
              previewMimeType={uploadedFileData?.mimeType ?? uploadedMimeType ?? null}
              constructionSites={constructionSites}
              canManageTemplates={Boolean(activePermissions.canManageTemplates)}
              isFieldOnly={isFieldOnlyOperator(activeOperator, activePermissions)}
              agentTrace={agentTrace}
              totalDurationMs={totalDurationMs}
              getAuthToken={getFintableAuthToken}
              onRecordUpdated={(updated, addedAlias) => {
                setActiveContextDoc(updated);
                setContextDocuments((prev) => [
                  updated,
                  ...prev.filter((c) => c.meta.documentId !== updated.meta.documentId),
                ]);
                if (addedAlias) handleAddAliasToSite(addedAlias.siteId, addedAlias.alias);
              }}
              onRecordDeleted={(deletedId) => {
                setContextDocuments((prev) => prev.filter((c) => c.meta.documentId !== deletedId));
                setActiveContextDoc(null);
                showBanner('Usunięto umowę / duplikat z kartoteki budowy.');
              }}
              onOpenSettlementsForSite={() => {
                setOpenOsAppRequest('APP_SETTLEMENTS');
                setActiveWorkspace('os');
              }}
            />
          ) : documentState && mathReport && generatedTemplate ? (
            <div className="space-y-2.5">
              <FiszkaWorkspace
              activeFiszka={activeFiszka}
              onSelectFiszka={handleSelectFiszka}
              isExpanded={isPanelExpanded}
              onToggleExpand={() => setIsPanelExpanded((v) => !v)}
              document={documentState}
              mathReport={mathReport}
              template={generatedTemplate}
              savedTemplates={templates}
              matchedExistingId={matchedExistingTemplate?.id ?? null}
              filePayload={uploadedFileData}
              selectedLineNo={selectedLineNo}
              agentTrace={agentTrace}
              pipelineState={pipelineState}
              modelStrategyUsed={modelStrategyUsed}
              totalDurationMs={totalDurationMs}
              isSavingTemplate={isSavingTemplate}
              isSignedIn={Boolean(user)}
              onSelectLine={setSelectedLineNo}
              onUpdateDocument={(updated) => {
                setDocumentState(updated);
                if (activeIncomingDocId) setHasPendingDocumentEdits(true);
              }}
              canEditAmounts={activePermissions.canEditAmounts}
              canApproveCorrections={activePermissions.canApproveCorrections}
              canSendToAccountingReview={activePermissions.canSendToAccountingReview}
              activeOperator={activeOperator}
              contextDocuments={contextDocuments}
              activeRecord={
                activeIncomingDocId
                  ? incomingDocuments.find((r) => r.meta.documentId === activeIncomingDocId) ??
                    null
                  : null
              }
              hasPendingEdits={hasPendingDocumentEdits}
              onSendToAccountingReview={
                activeIncomingDocId
                  ? (reason) => handleSendDocumentToAccounting(activeIncomingDocId, reason)
                  : undefined
              }
              onSaveAndApproveCorrection={
                activeIncomingDocId && documentState && mathReport && generatedTemplate
                  ? (note) => {
                      if (!activePermissions.canApproveCorrections) return;
                      const targetRec = incomingDocuments.find(
                        (r) => r.meta.documentId === activeIncomingDocId
                      );
                      if (!targetRec) return;
                      const assignedSite = documentState.siteMatch?.matchedSiteId
                        ? constructionSites.find(
                            (s) => s.id === documentState.siteMatch?.matchedSiteId
                          ) ?? null
                        : null;
                      const corrected = applyCorrectionToIncomingRecord({
                        record: targetRec,
                        updatedDocument: documentState,
                        mathReport,
                        template: generatedTemplate,
                        actor: activeOperator,
                        note,
                        assignedSite,
                      });
                      setIncomingDocuments((prev) =>
                        prev.map((r) =>
                          r.meta.documentId === activeIncomingDocId ? corrected : r
                        )
                      );
                      setHasPendingDocumentEdits(false);

        showBanner(
                        `Księgowość (${activeOperator.name}) zapisała i zatwierdziła korektę dokumentu ${corrected.dokument.numer}.`
                      );
                    }
                  : undefined
              }
              onReplayAudit={() => {
                setSelectedLineNo(null);
                setReplaySignal((s) => s + 1);
              }}
              onAcceptRoundingSkill={async (skillId) => {
                const targetTpl = matchedExistingTemplate ?? generatedTemplate;
                if (!targetTpl || !documentState) return;
                const prevProfile: NonNullable<ContractorTemplate['mathProfile']> =
                  targetTpl.mathProfile ?? {
                    proposedByModel: 'accounting-approval',
                    pricingBasis: 'NET_UNIT_TO_NET_AND_VAT',
                    vatAggregationMode: 'PER_LINE',
                    roundingPolicy: 'HALF_UP_2DP',
                    scaledVatTolerancePerUnit: 0.005,
                    hardInvariants: [],
                    lineFormulas: [],
                    summaryFormulas: [],
                    auditSkillIds: [],
                    aiRationale: '',
                  };
                const nextSkills = Array.from(
                  new Set([
                    ...(prevProfile.auditSkillIds ?? []),
                    skillId,
                  ])
                );
                const updatedTpl: ContractorTemplate = {
                  ...targetTpl,
                  mathProfile: {
                    ...prevProfile,
                    roundingPolicy: 'GROSS_UNIT_ROUNDING_ALLOWED',
                    scaledVatTolerancePerUnit:
                      prevProfile.scaledVatTolerancePerUnit ?? 0.005,
                    auditSkillIds: nextSkills,
                  },
                };
                await handleSaveTemplate(updatedTpl);
                const freshReport = verifyDocumentMath(documentState, updatedTpl);
                if (activeIncomingDocId) {
                  const targetRec = incomingDocuments.find(
                    (r) => r.meta.documentId === activeIncomingDocId
                  );
                  if (targetRec) {
                    const assignedSite = documentState.siteMatch?.matchedSiteId
                      ? constructionSites.find(
                          (s) => s.id === documentState.siteMatch?.matchedSiteId
                        ) ?? null
                      : null;
                    const corrected = applyCorrectionToIncomingRecord({
                      record: targetRec,
                      updatedDocument: documentState,
                      mathReport: freshReport,
                      template: updatedTpl,
                      actor: activeOperator,
                      note: `Zaakceptowano zaokrąglenie ERP (${skillId}) dla typu ${updatedTpl.documentType}.`,
                      assignedSite,
                    });
                    setIncomingDocuments((prev) =>
                      prev.map((r) =>
                        r.meta.documentId === activeIncomingDocId ? corrected : r
                      )
                    );
                  }
                }
                showBanner(
                  `Zapisano regułę ${skillId} wyłącznie w szablonie ${updatedTpl.contractorName} (${updatedTpl.documentType}) — bez zmian w kolumnach i fakturach.`
                );
              }}
              onSaveTemplate={handleSaveTemplate}
              onHighlightRegion={(highlight) => {
                setMagnifierHighlight(highlight);
                if (highlight) setActiveFiszka('magnifier');
              }}
              onAddCustomRuleToTemplate={handleAddCustomRuleToTemplate}
              onRemoveCustomRuleFromTemplate={handleRemoveCustomRuleFromTemplate}
              onApplyClassification={handleApplyClassification}
              constructionSites={constructionSites}
              onConfirmSiteMatch={handleConfirmSiteMatch}
              onCreateSiteFromClue={handleCreateSiteFromClue}
              onRejectSiteMatch={handleRejectSiteMatch}
              onOpenSitesManager={() => {
                if (activeWorkspace === 'os') setOpenOsAppRequest('APP_SITES');
                else setActiveTab('sites');
              }}
              visualBookmarks={visualBookmarks}
              onOpenFullLoupeModal={() => {
                const docId =
                  activeIncomingDocId ||
                  (documentState?.documentNumber
                    ? `live_${documentState.documentNumber}`
                    : 'live_preview');
                setOriginalPreviewRequest({
                  documentId: docId,
                  documentNumber:
                    documentState?.documentNumber || uploadedFileName || 'Bieżący skan',
                  supplierName: documentState?.seller?.name,
                  supplierNip: documentState?.seller?.nip,
                  templateId: matchedExistingTemplate?.id || generatedTemplate?.id,
                  fallbackDataUrl: uploadedFileData?.base64 ?? uploadedPreviewUrl ?? null,
                  fallbackMimeType: uploadedFileData?.mimeType ?? uploadedMimeType ?? undefined,
                  initialLoupeOpen: true,
                });
              }}
            />
            </div>
          ) : (
            <div className="space-y-4">
              {activeSiteKnowledge ? (
                <section
                  aria-label="Zapisano do Teczki Budowy"
                  className="bg-white border border-emerald-200 rounded-xl p-5 space-y-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-black border border-emerald-200">
                          SZUFLADA 3 · NIEKOSZTOWY
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 text-[10px] font-bold border border-indigo-200">
                          {activeSiteKnowledge.siteName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-mono">
                          {activeSiteKnowledge.taxonomyKey}
                        </span>
                        {activeSiteKnowledge.classification && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                            Bramkarz: {Math.round(activeSiteKnowledge.classification.confidence)}%
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        {activeSiteKnowledge.entry?.title || activeSiteKnowledge.categoryLabel}
                      </h2>
                      <p className="text-xs text-slate-600">
                        Kategoria: <strong className="text-slate-800">{activeSiteKnowledge.categoryLabel}</strong> · zapisano w Teczce Budowy oraz Łańcuchu SHA-256 (nie trafia do kosztów ani faktur).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleClearFile}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Nowy dokument
                      </button>
                    </div>
                  </div>

                  {activeSiteKnowledge.entry?.summary && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 leading-relaxed">
                      {activeSiteKnowledge.entry.summary}
                    </div>
                  )}

                  {activeSiteKnowledge.entry?.extractedFields &&
                    Object.keys(activeSiteKnowledge.entry.extractedFields).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Wyodrębnione pola (JSON → Rozliczeniowiec i Raportowiec)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {Object.entries(activeSiteKnowledge.entry.extractedFields).map(([k, v]) => (
                            <div
                              key={k}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="text-[10px] font-mono text-slate-500">{k}</div>
                              <div className="font-semibold text-slate-900 break-words mt-0.5">
                                {v === null || v === undefined || String(v).trim() === ''
                                  ? '—'
                                  : String(v)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border-t border-slate-100">
                    <span>
                      Gdzie szukać później: <strong>Dokumenty i Obieg → Wiedza i notatki</strong> lub <strong>Budowy → {activeSiteKnowledge.siteName} → Teczka</strong>.
                    </span>
                  </div>
                </section>
              ) : (
              <section
                aria-label="Oczekiwanie na dokument"
                className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4"
              >
                <FileSearch className="w-9 h-9 text-slate-400 mx-auto" />
                <div className="max-w-lg mx-auto space-y-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Wgraj PDF, skan lub zrzut ekranu, aby otworzyć fiszki robocze
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Po wgraniu dokumentu kartka pozostaje zawsze widoczna po lewej stronie, a kolorowe fiszki z boku otwierają we wspólnym panelu odpowiednią sekcję i automatycznie przybliżają właściwy fragment:
                  </p>
                </div>
                <div className="max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs pt-2">
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="font-semibold text-blue-800">Pozycje (niebieska fiszka)</div>
                    <div className="text-slate-600 mt-0.5">
                      Edytowalna wirtualna tabela z przeliczaniem big.js na żywo i zoomem na tabelę lub wybrany wiersz.
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="font-semibold text-emerald-800">Matematyka (zielona fiszka)</div>
                    <div className="text-slate-600 mt-0.5">
                      Schemat liczenia i dowód równań w big.js z automatycznym zbliżeniem na sumy finansowe.
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="font-semibold text-amber-800">Kontrahenci (bursztynowa fiszka)</div>
                    <div className="text-slate-600 mt-0.5">
                      Dane sprzedawcy i nabywcy, wzorzec JSON oraz zoom na górną strefę dokumentu.
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="font-semibold text-violet-800">Lupa AI (fioletowa fiszka)</div>
                    <div className="text-slate-600 mt-0.5">
                      Pytania o podpisy, pieczątki i program ERP z natychmiastowym przybliżeniem detalu na skanie.
                    </div>
                  </div>
                </div>
              </section>
              )}

              {agentTrace.length > 0 && (
                <AgentTracePanel
                  trace={agentTrace}
                  modelStrategy={modelStrategyUsed}
                  totalDurationMs={totalDurationMs}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderTemplatesModule = () => (
    <TemplatesLibraryView
      templates={templates}
      audits={audits}
      isSignedIn={Boolean(user)}
      isSaving={isSavingTemplate}
      onSaveTemplate={handleSaveTemplate}
      onApproveTemplate={handleApproveTemplate}
      onDeleteTemplate={handleDeleteTemplate}
      onClearAllTemplates={handleClearAllTemplates}
      onRestorePresets={handleRestorePresets}
      settlementSchemas={settlementSchemas}
      onDeleteSettlementSchema={handleDeleteSettlementSchema}
      onClearAllSettlementSchemas={handleClearAllSettlementSchemas}
      onApplyTemplateToEditor={(tpl) => {
        if (activeWorkspace === 'os') {
          setOpenOsAppRequest('APP_UPLOAD');
        } else {
          setActiveWorkspace('upload');
          setActiveTab('analyzer');
        }

        showBanner(
          `Wzorzec ${tpl.contractorName} (NIP: ${tpl.contractorNip}) gotowy — wgraj teraz dokument tego kontrahenta.`
        );
      }}
    />
  );

  const renderSitesModule = () => (
    <ConstructionSitesView
      sites={constructionSites}
      onAddSite={handleAddConstructionSite}
      onUpdateSite={handleUpdateConstructionSite}
      onAddAlias={handleAddAliasToSite}
      onRemoveAlias={handleRemoveAliasFromSite}
      onDeleteSite={handleDeleteConstructionSite}
    />
  );

  const renderEmployeesModule = () => (
    <EmployeesSignaturesView
      employees={employees}
      pesamUsers={pesamUsers}
      isAdmin={isAdmin}
      onAddEmployee={handleAddEmployee}
      onUpdateEmployee={handleUpdateEmployee}
      onDeleteEmployee={handleDeleteEmployee}
      onAddSignatureToEmployee={handleAddSignatureToEmployee}
      onDeleteSignatureFromEmployee={handleDeleteSignatureFromEmployee}
    />
  );

  const renderMathSkillsModule = () => <MathAndSkillsView />;
  const renderGatekeepersModule = () => <GatekeepersView getAuthToken={getFintableAuthToken} />;

  const renderDatabaseModule = () => (
    <DocumentsDatabaseWorkspace
      activeSubTab={activeDatabaseTab}
      onSelectSubTab={setActiveDatabaseTab}
      records={incomingDocuments}
      constructionSites={constructionSites}
      onDeleteRecord={(docId) => {
        setIncomingDocuments((prev) => prev.filter((r) => r.meta.documentId !== docId));
        void deleteDocumentOriginalFile(docId);
        void (async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'DELETE_DOCUMENT', documentId: docId }),
          }).catch(() => {});
          window.dispatchEvent(new Event('pesam-acceptances-updated'));
        })();
      }}
      onClearAllRecords={() => {
        const idsToDelete = incomingDocuments.map((r) => r.meta.documentId);
        setIncomingDocuments([]);
        void clearAllDocumentOriginalFiles();

        showBanner('Usuwanie dokumentów z bazy Firestore...');
        void (async () => {
          const token = await getFintableAuthToken();
          if (!token) return;
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'DELETE_DOCUMENTS_BULK', documentIds: idsToDelete }),
          }).catch(() => {});
          window.dispatchEvent(new Event('pesam-acceptances-updated'));

        showBanner(`Usunięto trwale ${idsToDelete.length} dokumentów z bazy Firestore.`);
        })();
      }}
      onRequestUpload={() => {
        if (activeWorkspace === 'os') {
          setOpenOsAppRequest('APP_UPLOAD');
        } else {
          setActiveWorkspace('upload');
          setActiveTab('analyzer');
        }
        globalUploadRef.current?.click();
      }}
      onUpdateApproval={handleUpdateDocumentApproval}
      onReassignLineCategory={handleReassignLineCategory}
      onClassifyUncategorized={handleClassifyUncategorized}
      isClassifyingUncategorized={isClassifyingUncategorized}
      onOpenOriginal={(req) =>
        setOriginalPreviewRequest({
          ...req,
          fallbackDataUrl:
            req.documentId === activeIncomingDocId ? uploadedFileData?.base64 ?? null : null,
          fallbackMimeType:
            req.documentId === activeIncomingDocId ? uploadedFileData?.mimeType : undefined,
        })
      }
      onOpenInWorkspace={(docId, lineNo) => {
        void handleOpenDocumentInWorkspace(docId, lineNo);
      }}
      onAnalyzeInFintable={(rec) => {
        const storagePath =
          typeof rec.polaDodatkowe?.storagePath === 'string'
            ? rec.polaDodatkowe.storagePath
            : '';
        if (!storagePath) {

        showBanner('Ten rekord nie ma zapisanego zdjęcia w Firebase Storage.');
          return;
        }
        void (async () => {
          try {

        showBanner(`Ładowanie skanu ${rec.dokument.numer} do Analizatora FinTable...`);
            const token = await getFintableAuthToken();
            const res = await fetch(
              `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`,
              token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
            );
            if (!res.ok) {
              throw new Error('Nie udało się pobrać zdjęcia ze Storage.');
            }
            const blob = await res.blob();
            const mimeType = blob.type || rec.meta.originalMimeType || 'image/jpeg';
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('Błąd odczytu pliku obrazu.'));
              reader.readAsDataURL(blob);
            });
            const fileName = rec.meta.originalFileName || `${rec.dokument.numer}.jpg`;
            reanalyzeCarryoverRef.current = {
              replaceDocId: rec.meta.documentId,
              originalRecord: rec,
              obiegPodpisow: rec.obiegPodpisow,
              polaDodatkowe: rec.polaDodatkowe,
            };
            setUploadedFileName(fileName);
            setUploadedMimeType(mimeType);
            setUploadedPreviewUrl(dataUrl);
            setUploadedFileData({ base64: dataUrl, mimeType });
            if (activeWorkspace === 'os') {
              setOpenOsAppRequest('APP_UPLOAD');
            } else {
              setActiveWorkspace('upload');
              setActiveTab('analyzer');
            }
            void runAgentOnFile({ base64: dataUrl, mimeType }, fileName);
          } catch (err) {

        showBanner(
              err instanceof Error
                ? err.message
                : 'Nie udało się uruchomić analizy w FinTable.'
            );
          }
        })();
      }}
    />
  );

  return (
    <div
      className={
        activeWorkspace === 'os'
          ? 'h-full min-h-0 overflow-hidden bg-[#F8FAFC] text-slate-900 flex flex-col'
          : 'min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col'
      }
    >
      <input
        ref={globalUploadRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,image/*"
        aria-label="Wgraj dokument finansowy"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUploadFile(file);
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract (ukryty w zintegrowanym trybie QDŁATY OS, który ma jeden spójny pasek) */}
      {activeWorkspace !== 'os' && (
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 md:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveWorkspace('upload');
            setActiveTab('analyzer');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          FinTable AI
        </a>

        <nav
          aria-label="Główny wybór modułu"
          className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setActiveWorkspace('upload')}
            className={`px-3.5 sm:px-4 py-1.5 rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeWorkspace === 'upload'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Wgraj dokument
          </button>
          <button
            type="button"
            onClick={() => setActiveWorkspace('database')}
            className={`px-3.5 sm:px-4 py-1.5 rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeWorkspace === 'database'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Baza dokumentów ({incomingDocuments.length})
          </button>
          <div className="inline-flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setOsInitialFullscreen(undefined);
                setActiveWorkspace('os');
              }}
              title="Otwórz inteligentny pulpit QDŁATY OS (okna, widgety, AI i podpisy)"
              className="group relative inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-l-md text-xs sm:text-sm font-bold tracking-tight transition-all whitespace-nowrap shrink-0 border bg-slate-900 text-slate-100 border-slate-700 hover:bg-indigo-950 hover:border-indigo-400/60 shadow-xs"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect
                  x="1.5"
                  y="2.5"
                  width="17"
                  height="15"
                  rx="3"
                  className="stroke-indigo-400 fill-slate-800/90"
                  strokeWidth="1.5"
                />
                <rect x="4" y="5" width="7" height="5" rx="1" className="fill-indigo-400" />
                <rect x="4" y="11.5" width="7" height="3.5" rx="1" className="fill-sky-400/90" />
                <rect x="12.5" y="5" width="3.5" height="10" rx="1" className="fill-emerald-400/90" />
              </svg>
              <span className="tracking-wide">QDŁATY</span>
              <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded leading-none bg-indigo-500/25 text-indigo-200 border border-indigo-400/30">
                OS
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOsInitialFullscreen(true);
                setActiveWorkspace('os');
              }}
              title="Otwórz QDŁATY OS od razu na pełnym ekranie"
              aria-label="Otwórz QDŁATY OS na pełnym ekranie"
              className="inline-flex items-center justify-center px-2 py-1.5 rounded-r-md border border-l-0 border-slate-700 bg-slate-900 text-slate-300 hover:bg-indigo-950 hover:text-white transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAndroidApkModal(true)}
            title="Aplikacja Android PESAM PLAC (.apk) — wgraj nową wersję lub pobierz aktualny APK"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold tracking-tight transition-all whitespace-nowrap shrink-0 border bg-emerald-950 text-emerald-100 border-emerald-700/70 hover:bg-emerald-900 hover:border-emerald-400/70 shadow-xs cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
              <path
                d="M17.6 9.48l1.84-3.18a.5.5 0 00-.18-.68.5.5 0 00-.68.18l-1.87 3.24A11.35 11.35 0 0012 8c-1.71 0-3.32.38-4.71 1.04L5.42 5.8a.5.5 0 00-.68-.18.5.5 0 00-.18.68L6.4 9.48A10.17 10.17 0 002 17.5h20a10.17 10.17 0 00-4.4-8.02zM8.5 14.5a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2z"
                fill="#34d399"
              />
            </svg>
            <span className="hidden sm:inline">APK</span>
          </button>
        </nav>

        <div className="shrink-0">
          {activeWorkspace === 'upload' && uploadedFileData ? (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => {
                setActiveWorkspace('upload');
                setActiveTab('analyzer');
                runAgentOnFile(uploadedFileData);
              }}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4" />
              {isAnalyzing ? 'Agent pracuje...' : 'Analizuj ponownie'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveWorkspace('upload');
                setActiveTab('analyzer');
                globalUploadRef.current?.click();
              }}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Wgraj PDF / skan
            </button>
          )}
        </div>
      </header>
      )}

      {/* Contextual Workspace Sub-Tabs Bar (hidden in unified QDŁATY OS desktop) */}
      {activeWorkspace !== 'os' && (
        <nav
          aria-label={
            activeWorkspace === 'upload'
              ? 'Zakładki strefy Wgraj dokument'
              : 'Zakładki strefy Baza dokumentów'
          }
          className="bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center gap-6 text-xs sm:text-sm font-medium text-slate-600 overflow-x-auto"
        >
          {activeWorkspace === 'upload' ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('analyzer')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'analyzer'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Analizator Dokumentu
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('templates')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'templates'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Wzorce Kontrahentów ({templates.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sites')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'sites'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Budowy i Aliasy ({constructionSites.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('employees')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'employees'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Pracownicy i Podpisy ({employees.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('math-skills')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'math-skills'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Matematyka i Skille
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveDatabaseTab('incoming')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeDatabaseTab === 'incoming'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Spływające Dokumenty ({incomingDocuments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveDatabaseTab('ledger')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeDatabaseTab === 'ledger'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Rejestr i Rozliczenia
              </button>
              <button
                type="button"
                onClick={() => setActiveDatabaseTab('costs')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeDatabaseTab === 'costs'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Koszty i Kontrahenci
              </button>
              <button
                type="button"
                onClick={() => setActiveDatabaseTab('catalog')}
                className={`py-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeDatabaseTab === 'catalog'
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Katalog Pozycji i Cen
              </button>
            </>
          )}
        </nav>
      )}

      {/* Main Content Container */}
      <main
        className={
          activeWorkspace === 'os'
            ? 'flex-1 w-full min-h-0 overflow-hidden'
            : 'flex-1 w-full max-w-[1760px] mx-auto px-3 sm:px-5 py-4 space-y-4'
        }
      >
        {/* Contextual Workspace Toolbar (hidden in QDŁATY OS which has its own OS header) */}
        {activeWorkspace !== 'os' && (
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          {activeWorkspace === 'upload' ? (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 max-w-full">
              <span className="font-medium text-slate-700">Aktywne modele agenta:</span>
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-md max-w-full">
                <button
                  type="button"
                  onClick={() => setStrategy('economical')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    strategy === 'economical'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ekonomiczna (3.5-flash + 4-hydrogen)
                </button>
                <button
                  type="button"
                  onClick={() => setStrategy('precise')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    strategy === 'precise'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Precyzyjna (4-hydrogen Medium)
                </button>
              </div>
              <span className="font-medium text-slate-700">Silnik OCR:</span>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                <button
                  type="button"
                  onClick={() => setOcrEngine('standard')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    ocrEngine === 'standard'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standard (obecny)
                </button>
                <button
                  type="button"
                  onClick={() => setOcrEngine('docling')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    ocrEngine === 'docling'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-indigo-700'
                  }`}
                  title="Google Cloud Document AI (Layout Parser + schematy PESAM)"
                >
                  Document AI
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">Baza dokumentów</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums">{databaseKpis.documentCount} dok.</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums">
                Netto {fmtMoney(databaseKpis.totalNet)} PLN
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums font-semibold text-blue-700">
                Brutto {fmtMoney(databaseKpis.totalGross)} PLN
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="tabular-nums">
                Spójne 100%: {databaseKpis.verifiedCount}/{databaseKpis.documentCount}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Active Operator: selectable by admin (on behalf of someone), fixed text for regular users */}
            {isAdmin ? (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span className="font-medium text-slate-700 whitespace-nowrap">Wprowadza:</span>
                <select
                  aria-label="Aktywny operator wprowadzający dokumenty"
                  value={activeOperator.id}
                  onChange={(e) => {
                    const found = availableOperators.find((o) => o.id === e.target.value);
                    if (found) setActiveOperator(found);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {availableOperators.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.name} ({op.role})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span className="font-medium text-slate-700 whitespace-nowrap">Wprowadza:</span>
                <span className="font-semibold text-slate-900">{loggedInOperator.name}</span>
              </div>
            )}

            {activeWorkspace === 'upload' &&
              templates.length > 0 &&
              (confirmQuickClear ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSavingTemplate}
                    onClick={handleClearAllTemplates}
                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    Potwierdź wyczyszczenie ({templates.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmQuickClear(false)}
                    className="px-2 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    Anuluj
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmQuickClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Wyczyść wzorce ({templates.length})
                </button>
              ))}

            {activeWorkspace === 'upload' && activeTab === 'analyzer' && documentState && (
              <button
                type="button"
                disabled={isSavingAudit}
                onClick={handleSaveAudit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                {isSavingAudit ? 'Zapisywanie...' : 'Zapisz audyt w historii'}
              </button>
            )}

            {authReady &&
              (user ? (
                <div className="flex items-center gap-2 text-slate-700">
                  <Cloud className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="truncate max-w-[180px]">{user.email}</span>
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Wyloguj
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Zaloguj Google (Sync Firestore)
                </button>
              ))}
          </div>
        </div>
        )}

        {/* Quick return bar when a saved document was opened from QDŁATY OS or Baza dokumentów */}
        {activeWorkspace === 'upload' &&
          activeTab === 'analyzer' &&
          openedFromWorkspace &&
          documentState && (
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setActiveWorkspace(openedFromWorkspace);
                    setOpenedFromWorkspace(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Wróć do {openedFromWorkspace === 'os' ? 'QDŁATY OS' : 'Bazy dokumentów'}
                </button>
                <span className="text-slate-400">·</span>
                <span>
                  Otwarty dokument z bazy: <strong className="text-slate-900">{documentState.documentNumber}</strong>
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                Rola: <strong className="text-slate-700">{activeOperator.name}</strong>
              </span>
            </div>
          )}

        {/* Action Banner / Errors */}
        {actionBanner && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionBanner}</span>
          </div>
        )}

        {agentError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-900"
          >
            <strong>Komunikat agenta:</strong> {agentError}
          </div>
        )}

        {/* Active Workspace: Wgraj dokument — Analizator */}
        {activeWorkspace === 'upload' && activeTab === 'analyzer' && renderUploadModule()}

        {activeWorkspace === 'upload' && activeTab === 'templates' && renderTemplatesModule()}

        {activeWorkspace === 'upload' && activeTab === 'sites' && renderSitesModule()}

        {activeWorkspace === 'upload' && activeTab === 'employees' && renderEmployeesModule()}

        {activeWorkspace === 'upload' && activeTab === 'math-skills' && renderMathSkillsModule()}

        {/* Active Workspace: Baza dokumentów (4 business tabs including Spływające Dokumenty) */}
        {activeWorkspace === 'database' && renderDatabaseModule()}

        {/* Active Workspace: QDŁATY OS — Unified Puzzle/Icon Desktop, Embedded Apps & AI Router */}
        {activeWorkspace === 'os' && (
          <QdlatyOsWorkspace
            records={incomingDocuments}
            constructionSites={constructionSites}
            employees={employees}
            operators={availableOperators}
            activeOperator={osTargetOperator}
            loggedInOperator={loggedInOperator}
            isAdmin={isAdmin}
            pesamUsers={pesamUsers}
            availablePesamSites={availablePesamSites}
            managedSiteIds={pesamUser?.managedSiteIds ?? []}
            preselectedUploadSiteId={preselectedUploadSiteId}
            onChangePreselectedUploadSiteId={setPreselectedUploadSiteId}
            ocrEngine={ocrEngine}
            onChangeOcrEngine={setOcrEngine}
            defaultOcrEngine={defaultOcrEngine}
            ocrSettingsMeta={ocrSettingsMeta}
            isSavingOcrSettings={isSavingOcrSettings}
            onSaveDefaultOcrEngine={async (nextDefault) => {
              setDefaultOcrEngine(nextDefault);
              setOcrEngine(nextDefault);
              try {
                localStorage.setItem(LOCAL_DEFAULT_OCR_ENGINE_KEY, nextDefault);
              } catch {
                // ignore storage errors
              }
              setIsSavingOcrSettings(true);
              try {
                const token = await getFintableAuthToken();
                if (token) {
                  const saved = await saveDefaultOcrEngine(token, nextDefault);
                  if (saved) setOcrSettingsMeta(saved);
                }
                showBanner(
                  `Zapisano domyślny silnik odczytu w systemie: ${
                    nextDefault === 'docling' ? 'Document AI' : 'Standard'
                  }.`
                );
              } catch (err) {
                showBanner(
                  err instanceof Error
                    ? err.message
                    : 'Nie udało się zapisać domyślnego silnika odczytu.'
                );
              } finally {
                setIsSavingOcrSettings(false);
              }
            }}
            onPasteFromClipboard={(siteId) => handlePasteFromClipboard(siteId)}
            editingTargetUid={editingTargetUid || loggedInOperator.id}
            onSelectEditingTarget={(uid) => setEditingTargetUid(uid)}
            onChangeActiveOperator={(operatorId) => {
              if (!isAdmin) return;
              setEditingTargetUid(operatorId);
            }}
            activeSettings={activeUserOsSettings}
            allUserSettings={userOsSettingsMap}
            onUpdateActiveWidgets={handleUpdateActiveWidgets}
            onUpdateActivePages={handleUpdateActivePages}
            onResetActiveWidgets={handleResetActiveWidgets}
            onUploadFileDirect={(file, siteId, ingestTaskId) => {
              setOpenOsAppRequest('APP_UPLOAD');
              void handleUploadFile(file, siteId, ingestTaskId);
            }}
            onDeleteDocument={(docId) => {
              setIncomingDocuments((prev) => prev.filter((r) => r.meta.documentId !== docId));
              void deleteDocumentOriginalFile(docId);
              void (async () => {
                const token = await getFintableAuthToken();
                if (!token) return;
                await fetch('/api/fintable/os/sync-documents', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({ action: 'DELETE_DOCUMENT', documentId: docId }),
                }).catch(() => {});
                window.dispatchEvent(new Event('pesam-acceptances-updated'));
              })();
            }}
            onReassignDocumentSite={handleReassignDocumentSite}
            templates={templates}
            onSaveColumnInterpretation={handleSaveColumnInterpretation}
            onUpdateUserPermissions={handleUpdateOperatorPermissions}
            onUpdateUserVisibleTabs={handleUpdateUserVisibleTabs}
            onUpdateUserLocked={handleUpdateUserLocked}
            onSaveStarterDesktop={handleSaveStarterDesktop}
            isSavingStarterDesktop={isSavingStarterDesktop}
            onRestoreStarterDesktop={handleRestoreStarterDesktop}
            hasPersonalChanges={hasPersonalChanges}
            starterUpdatedNotice={starterUpdatedNotice}
            hasLegacyLocalDesktops={hasLegacyLocalDesktops}
            onImportLegacyLocalDesktops={handleImportLegacyLocalDesktops}
            initialFullscreen={osInitialFullscreen}
            onFullscreenChange={(fs) => {
              if (!fs) setOsInitialFullscreen(undefined);
            }}
            signaturePolicy={signaturePolicy}
            onUpdateSignaturePolicy={setSignaturePolicy}
            workspaceFunctions={workspaceFunctions}
            visualBookmarks={visualBookmarks}
            onSaveWorkspaceFunction={handleSaveWorkspaceFunction}
            onDeleteWorkspaceFunction={handleDeleteWorkspaceFunction}
            onImportJsonPack={handleImportJsonPack}
            onOpenDocumentInWorkspace={(docId, lineNo) => {
              void handleOpenDocumentInWorkspace(docId, lineNo);
            }}
            onOpenOriginalModal={(rec) =>
              setOriginalPreviewRequest({
                documentId: rec.meta.documentId,
                documentNumber: rec.dokument.numer,
                supplierName: rec.dostawca.nazwa,
                supplierNip: rec.dostawca.nip,
                templateId: rec.meta.templateId,
                fallbackDataUrl:
                  rec.meta.documentId === activeIncomingDocId
                    ? uploadedFileData?.base64 ?? null
                    : null,
                fallbackMimeType:
                  rec.meta.documentId === activeIncomingDocId
                    ? uploadedFileData?.mimeType
                    : undefined,
                initialLoupeOpen: true,
              })
            }
            onSignDocument={(docId) => handleUpdateDocumentApproval(docId, 'PODPISANY_RECZNIE')}
            onSendToAccountingReview={handleSendDocumentToAccounting}
            onApproveCorrection={handleApproveCorrectionQuick}
            onApproveSignatureDecision={handleApproveSignatureDecision}
            onRejectSignatureDecision={handleRejectSignatureDecision}
            onTriggerUpload={() => {
              resetUploadWorkspaceState();
              setOpenOsAppRequest('APP_UPLOAD');
              setTimeout(() => globalUploadRef.current?.click(), 50);
            }}
            onQuickAddEmployee={handleAddEmployee}
            onNavigateDatabase={() => setOpenOsAppRequest('APP_DATABASE')}
            settlementSchemas={settlementSchemas}
            contextDocuments={contextDocuments}
            getAuthToken={getFintableAuthToken}
            onSaveSettlementSchema={handleSaveSettlementSchema}
            onDeleteSettlementSchema={handleDeleteSettlementSchema}
            onApproveSettlement={handleApproveSettlement}
            onSyncFromFirestore={handleSyncFromFirestore}
            isSyncingFirestore={isSyncingFirestoreDocs}
            renderUploadApp={renderUploadModule}
            renderDatabaseApp={renderDatabaseModule}
            renderTemplatesApp={renderTemplatesModule}
            renderSitesApp={renderSitesModule}
            onUpdateSite={handleUpdateConstructionSite}
            onAddSiteAlias={handleAddAliasToSite}
            onRemoveSiteAlias={handleRemoveAliasFromSite}
            renderEmployeesApp={renderEmployeesModule}
            renderMathSkillsApp={renderMathSkillsModule}
            renderGatekeepersApp={renderGatekeepersModule}
            onOpenAndroidApk={() => setShowAndroidApkModal(true)}
            templatesCount={templates.length}
            sitesCount={constructionSites.length}
            employeesCount={employees.length}
            openAppRequest={openOsAppRequest}
            onClearOpenAppRequest={() => setOpenOsAppRequest(null)}
            onShareWorkspaceFunction={handleShareWorkspaceFunction}
            onUpdateTargetUserWidgets={handleUpdateTargetUserWidgets}
            onUpdateTargetUserPages={handleUpdateTargetUserPages}
            onUpdateTargetUserOsRoles={handleUpdateTargetUserOsRoles}
            onUpdateUserManagedSites={handleUpdateUserManagedSites}
            onRefreshPesamUsers={handleRefreshPesamUsers}
            isRefreshingPesamUsers={isRefreshingPesamUsers}
            onUpsertEmployeeForPesamUser={handleUpsertEmployeeForPesamUser}
            onEnsureEmployeeForPesamUser={handleEnsureEmployeeForPesamUser}
            onAddSignatureToEmployee={handleAddSignatureToEmployee}
            onDeleteSignatureFromEmployee={handleDeleteSignatureFromEmployee}
            resetPersonalOnSave={resetPersonalOnSave}
            onChangeResetPersonalOnSave={setResetPersonalOnSave}
          />
        )}
      </main>

      {/* Fast zoomable original document preview modal + Lupa AI Command OS & Function Bookmarks */}
      {(() => {
        const previewRecord = originalPreviewRequest
          ? incomingDocuments.find((r) => r.meta.documentId === originalPreviewRequest.documentId) ??
            null
          : null;
        const previewNip =
          originalPreviewRequest?.supplierNip || previewRecord?.dostawca?.nip || '';
        const normPreviewNip = previewNip ? normalizeNip(previewNip) : '';
        const previewTemplate = originalPreviewRequest
          ? templates.find(
              (t) =>
                (originalPreviewRequest.templateId && t.id === originalPreviewRequest.templateId) ||
                (previewRecord?.meta.templateId && t.id === previewRecord.meta.templateId)
            ) ??
            (normPreviewNip
              ? templates.find(
                  (t) =>
                    normalizeNip(t.contractorNip) === normPreviewNip &&
                    (!previewRecord?.dokument?.typ || t.documentType === previewRecord.dokument.typ)
                )
              : undefined) ??
            (originalPreviewRequest.documentId === activeIncomingDocId ||
            originalPreviewRequest.documentId.startsWith('live_')
              ? generatedTemplate
              : null)
          : null;

        const previewDocId = originalPreviewRequest?.documentId ?? '';
        const addRuleToModalTemplate = async (rule: CustomMetadataRule) => {
          const baseTpl = previewTemplate ?? generatedTemplate;
          if (!baseTpl) return;
          const prevRules = baseTpl.extractionRules.customMetadataRules ?? [];
          const nextRules = [
            ...prevRules.filter((r) => r.fieldKey !== rule.fieldKey),
            rule,
          ];
          const updatedTemplate: ContractorTemplate = {
            ...baseTpl,
            extractionRules: {
              ...baseTpl.extractionRules,
              customMetadataRules: nextRules,
            },
          };
          await handleSaveTemplate(updatedTemplate);
          showBanner(
            `Dopisano pole "${rule.fieldKey}" (${rule.label}) do wzorca ${updatedTemplate.contractorName} — kolejne skany odczyta już szybki flash-lite!`
          );
        };

        return (
          <OriginalDocumentModal
            request={originalPreviewRequest}
            onClose={() => {
              setOriginalPreviewRequest(null);
              setDuplicateConflict((prev) =>
                prev && prev.previewingOriginal ? { ...prev, previewingOriginal: false } : prev
              );
            }}
            record={previewRecord}
            template={previewTemplate}
            bookmarks={visualBookmarks}
            onSaveBookmark={handleSaveVisualBookmark}
            onUpdateBookmarkRegions={handleUpdateVisualBookmarkRegions}
            onDeleteBookmark={handleDeleteVisualBookmark}
            employees={employees}
            onAddEmployee={handleAddEmployee}
            onAddSignatureToEmployee={handleAddSignatureToEmployee}
            onVerifyPhysicalSignature={handleVerifyPhysicalSignature}
            onOpenInWorkspace={(docId) => {
              void handleOpenDocumentInWorkspace(docId);
            }}
            onAddCustomRuleToTemplate={addRuleToModalTemplate}
            constructionSites={constructionSites}
            onAssignSiteFromLoupe={async ({ siteId, siteName, rawText, addAlias, rule }) => {
              if (addAlias && rawText.trim()) {
                handleAddAliasToSite(siteId, rawText.trim());
              }
              if (rule) {
                await addRuleToModalTemplate(rule);
              }
              const targetDocId = previewRecord?.meta.documentId ?? previewDocId;
              setIncomingDocuments((prev) =>
                prev.map((rec) =>
                  rec.meta.documentId === targetDocId
                    ? {
                        ...rec,
                        polaDodatkowe: {
                          ...(rec.polaDodatkowe ?? {}),
                          przypisanaBudowa: siteName,
                          budowaId: siteId,
                          budowaDopasowanie: addAlias ? 'ALIAS' : 'EXACT_NAME',
                          budowaDoPotwierdzenia: false,
                          ...(rawText.trim() ? { budowaZDokumentu: rawText.trim() } : {}),
                        },
                      }
                    : rec
                )
              );
              if (activeIncomingDocId === targetDocId && documentState) {
                setDocumentState({
                  ...documentState,
                  siteMatch: {
                    rawText: rawText.trim() || siteName,
                    sourceLabel: rule?.label || 'Lupa AI',
                    matchedSiteId: siteId,
                    matchedSiteName: siteName,
                    matchedVia: addAlias ? 'ALIAS' : 'EXACT_NAME',
                    status: 'CONFIRMED',
                  },
                });
              }
              try {
                const token = await getFintableAuthToken();
                if (token && targetDocId && !targetDocId.startsWith('live_')) {
                  await fetch('/api/fintable/os/sync-documents', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      action: 'REASSIGN_DOCUMENT_SITE',
                      documentId: targetDocId,
                      targetSiteId: siteId,
                      targetSiteName: siteName,
                      ...(addAlias && rawText.trim() ? { addAliasText: rawText.trim() } : {}),
                    }),
                  });
                }
              } catch (err) {
                setAgentError(
                  err instanceof Error ? err.message : 'Błąd zapisu budowy i aliasu w Firestore.'
                );
              }
              showBanner(
                `Przypisano budowę „${siteName}”${addAlias && rawText.trim() ? ` z aliasem „${rawText.trim()}”` : ''} i dopisano regułę do wzorca.`
              );
            }}
            signaturePolicy={signaturePolicy}
            canApproveSignatures={activePermissions.canApproveSignatures}
            activeOperatorName={activeOperator.name}
            onScanAttached={(info) => {
              setIncomingDocuments((prev) =>
                prev.map((rec) =>
                  rec.meta.documentId === info.documentId
                    ? {
                        ...rec,
                        meta: {
                          ...rec.meta,
                          originalFileName: info.fileName,
                          originalMimeType: info.mimeType,
                          originalSavedAtIso: info.savedAtIso,
                        },
                      }
                    : rec
                )
              );

        showBanner(`Podpięto oryginalny skan „${info.fileName}” i zapisano jego nazwę w JSON dokumentu.`);
            }}
          />
        );
      })()}
      <AndroidApkReleaseModal
        open={showAndroidApkModal}
        onClose={() => setShowAndroidApkModal(false)}
      />

      {/* Modal wykrytego duplikatu dokumentu (decyzja człowieka: otwórz istniejący / odrzuć / nadpisz) */}
      {duplicateConflict && !duplicateConflict.previewingOriginal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => !duplicateConflict.overwriting && setDuplicateConflict(null)}
        >
          <div
            className="bg-white w-full max-w-xl rounded-2xl border border-amber-300 shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-black text-amber-950">
                    Wykryto duplikat dokumentu
                  </h3>
                  <p className="text-[11px] text-amber-800">
                    {duplicateConflict.error} Wybierz, co chcesz zrobić.
                  </p>
                </div>
              </div>
            </header>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Już w systemie (oryginał)
                </div>
                <div className="font-mono font-black text-slate-900">
                  {duplicateConflict.existingSummary?.numer || duplicateConflict.incomingDoc.dokument.numer}
                </div>
                <div className="text-[11px] text-slate-700">
                  {duplicateConflict.existingSummary?.dostawca || duplicateConflict.incomingDoc.dostawca.nazwa}
                </div>
                <div className="text-[10px] text-slate-500">
                  Data: {duplicateConflict.existingSummary?.dataWystawienia || '—'} · Budowa:{' '}
                  {duplicateConflict.existingSummary?.budowa || '—'}
                </div>
                <div className="font-mono font-bold text-slate-900 pt-1">
                  Netto: {fmtMoney(duplicateConflict.existingSummary?.razemNetto ?? 0)} zł · Brutto:{' '}
                  {fmtMoney(duplicateConflict.existingSummary?.razemBrutto ?? 0)} zł
                </div>
                {duplicateConflict.existingSummary?.savedAtIso && (
                  <div className="text-[10px] text-slate-400">
                    Wgrano: {duplicateConflict.existingSummary.savedAtIso.slice(0, 16).replace('T', ' ')}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase text-amber-800">
                  Nowo wgrany plik (duplikat)
                </div>
                <div className="font-mono font-black text-slate-900">
                  {duplicateConflict.incomingDoc.dokument.numer}
                </div>
                <div className="text-[11px] text-slate-700">
                  {duplicateConflict.incomingDoc.dostawca.nazwa}
                </div>
                <div className="text-[10px] text-slate-500">
                  Data: {duplicateConflict.incomingDoc.dokument.dataWystawienia || '—'} · Budowa:{' '}
                  {duplicateConflict.incomingDoc.polaDodatkowe?.przypisanaBudowa || 'Nieprzypisana'}
                </div>
                <div className="font-mono font-bold text-slate-900 pt-1">
                  Netto: {fmtMoney(duplicateConflict.incomingDoc.podsumowanie.razemNetto ?? 0)} zł · Brutto:{' '}
                  {fmtMoney(duplicateConflict.incomingDoc.podsumowanie.razemBrutto ?? 0)} zł
                </div>
              </div>
            </div>

            <footer className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={duplicateConflict.overwriting}
                onClick={() => {
                  const targetId = duplicateConflict.existingDocumentId;
                  const existingLocal = incomingDocuments.find(
                    (d) => d.meta.documentId === targetId
                  );
                  if (existingLocal) {
                    setDuplicateConflict((prev) =>
                      prev ? { ...prev, previewingOriginal: true } : null
                    );
                    setOriginalPreviewRequest({
                      documentId: existingLocal.meta.documentId,
                      documentNumber: existingLocal.dokument.numer,
                      supplierName: existingLocal.dostawca.nazwa,
                      supplierNip: existingLocal.dostawca.nip,
                      templateId: existingLocal.meta.templateId,
                      fallbackMimeType: existingLocal.meta.originalMimeType || undefined,
                    });
                  } else {
                    setDuplicateConflict(null);
                    showBanner(
                      `Otwórz dokument „${duplicateConflict.existingSummary?.numer || duplicateConflict.incomingDoc.dokument.numer}” z listy Spływające.`
                    );
                  }
                }}
                className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold cursor-pointer"
              >
                Otwórz istniejący dokument
              </button>

              {activePermissions.canApproveCorrections ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={duplicateConflict.overwriting}
                    onClick={() => {
                      const resolvedDupId = duplicateConflict.existingDocumentId;
                      setDuplicateConflict(null);
                      void (async () => {
                        const token = await getFintableAuthToken();
                        if (token) {
                          await fetch('/api/fintable/os/sync-documents', {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                              action: 'RESOLVE_DUPLICATE_ALERT',
                              existingDocumentId: resolvedDupId,
                            }),
                          }).catch(() => {});
                        }
                      })();
                      showBanner(
                        'Duplikat odrzucony — powiadomienie zostało usunięte u pozostałych księgowych.'
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                  >
                    Odrzuć duplikat
                  </button>
                  <button
                    type="button"
                    disabled={duplicateConflict.overwriting}
                    onClick={() => {
                      const overwriteDoc: IncomingDocumentRecord = {
                        ...duplicateConflict.incomingDoc,
                        meta: {
                          ...duplicateConflict.incomingDoc.meta,
                          documentId: duplicateConflict.existingDocumentId,
                        },
                      };
                      setDuplicateConflict((prev) => (prev ? { ...prev, overwriting: true } : null));
                      void (async () => {
                        try {
                          const token = await getFintableAuthToken();
                          if (token) {
                            const res = await fetch('/api/fintable/os/sync-documents', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`,
                              },
                              body: JSON.stringify({
                                action: 'UPSERT_DOCUMENT',
                                allowUpdateExisting: true,
                                document: overwriteDoc,
                              }),
                            });
                            if (res.ok) {
                              setIncomingDocuments((prev) => [
                                overwriteDoc,
                                ...prev.filter((r) => r.meta.documentId !== overwriteDoc.meta.documentId),
                              ]);
                              showBanner(
                                `Nadpisano istniejący dokument ${overwriteDoc.dokument.numer} — alert duplikatu zamknięty u wszystkich księgowych.`
                              );
                            }
                          }
                        } finally {
                          setDuplicateConflict(null);
                        }
                      })();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {duplicateConflict.overwriting ? 'Nadpisuję…' : 'Nadpisz istniejący'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-amber-900">
                    Przekazano na Messenger do weryfikacji księgowości.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDuplicateConflict(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                  >
                    Rozumiem
                  </button>
                </div>
              )}
            </footer>
          </div>
        </div>
      )}
      <DocumentIngestWizardModal
        key={ingestWizardSession?.documentRecord.meta.documentId || 'closed'}
        session={ingestWizardSession}
        constructionSites={constructionSites}
        canManageTemplates={Boolean(activePermissions.canManageTemplates)}
        saving={savingIngestWizard}
        onClose={() => setIngestWizardSession(null)}
        onComplete={async (wizardResult: DocumentIngestWizardResult) => {
          if (!ingestWizardSession) return;
          setSavingIngestWizard(true);
          try {
            const doc = ingestWizardSession.documentRecord;
            const docId = doc.meta.documentId;
            const token = await getFintableAuthToken();
            const nowIso = new Date().toISOString();

            // 1. Przypisanie budowy + ewentualny alias / zgłoszenie aliasu na Messenger
            const targetSite = constructionSites.find((s) => s.id === wizardResult.siteId) ?? null;
            if (targetSite) {
              const curSiteId =
                typeof doc.polaDodatkowe?.budowaId === 'string' ? doc.polaDodatkowe.budowaId : '';
              if (curSiteId !== targetSite.id || wizardResult.addSiteAliasText) {
                await handleReassignDocumentSite({
                  documentId: docId,
                  targetSiteId: targetSite.id,
                  targetSiteName: targetSite.name,
                  ...(wizardResult.addSiteAliasText
                    ? { addAliasText: wizardResult.addSiteAliasText }
                    : {}),
                });
                setDocumentState((prev) =>
                  prev
                    ? {
                        ...prev,
                        siteMatch: {
                          rawText: targetSite.name,
                          sourceLabel: 'Wybrano w kreatorze',
                          matchedSiteId: targetSite.id,
                          matchedSiteName: targetSite.name,
                          matchedVia: 'EXACT_NAME',
                          status: 'CONFIRMED',
                        },
                      }
                    : prev
                );
              }
              if (
                token &&
                (wizardResult.sendSiteAliasToMessenger ||
                  (ingestWizardSession.isFieldOnly && ingestWizardSession.siteAliasHint?.rawText))
              ) {
                const aliasText = ingestWizardSession.siteAliasHint?.rawText;
                if (aliasText) {
                  await fetch('/api/fintable/os/sync-documents', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      action: 'NOTIFY_SITE_ALIAS_PROPOSAL',
                      targetSiteId: targetSite.id,
                      targetSiteName: targetSite.name,
                      proposedAlias: aliasText,
                      aiSuggestedSiteId: ingestWizardSession.siteAliasHint?.aiSuggestedSiteId,
                      aiSuggestedSiteName: ingestWizardSession.siteAliasHint?.aiSuggestedSiteName,
                      documentId: docId,
                      documentNumber: doc.dokument.numer,
                      documentType: doc.dokument.typ,
                      supplierName: doc.dostawca.nazwa,
                      sourceChannel: 'WWW',
                    }),
                  }).catch(() => {});
                }
              }
            }

            // Field-only operator ends here (+ cicha notyfikacja o DRAFT wzorcu dla Księgowości)
            if (ingestWizardSession.isFieldOnly) {
              if (token && ingestWizardSession.draftTemplateInfo && ingestWizardSession.template) {
                const tpl = ingestWizardSession.template;
                await fetch('/api/fintable/os/sync-documents', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    action: 'NOTIFY_DRAFT_TEMPLATE',
                    templateInfo: {
                      templateId: tpl.id,
                      templateName: tpl.templateName,
                      documentType: tpl.documentType,
                      supplierName: tpl.contractorName,
                      schemaVersion: getTemplateSchemaVersion(tpl),
                      documentId: docId,
                      documentNumber: doc.dokument.numer,
                      reason: ingestWizardSession.draftTemplateInfo.reason,
                    },
                  }),
                }).catch(() => {});
              }
              setIngestWizardSession(null);
              showBanner(`Przypisano dokument do budowy „${wizardResult.siteName}”.`);
              return;
            }

            // 2. Wzorzec JSON (korekta typu + zatwierdzenie ACTIVE lub wysłanie do Księgowej)
            let workingTemplate = ingestWizardSession.template;
            if (workingTemplate && wizardResult.correctedDocumentType && wizardResult.correctedDocumentType !== workingTemplate.documentType) {
              workingTemplate = {
                ...workingTemplate,
                documentType: wizardResult.correctedDocumentType,
              };
              setIncomingDocuments((prev) =>
                prev.map((r) =>
                  r.meta.documentId === docId
                    ? { ...r, dokument: { ...r.dokument, typ: wizardResult.correctedDocumentType! } }
                    : r
                )
              );
              setDocumentState((prev) =>
                prev ? { ...prev, documentType: wizardResult.correctedDocumentType! } : prev
              );
              setTemplates((prev) =>
                prev.map((t) => (t.id === workingTemplate!.id ? workingTemplate! : t))
              );
            }

            const shouldApproveActive =
              Boolean(workingTemplate && wizardResult.templateAction === 'APPROVE_ACTIVE');

            if (
              token &&
              workingTemplate &&
              wizardResult.templateAction === 'SEND_TO_ACCOUNTING'
            ) {
              await fetch('/api/fintable/os/sync-documents', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  action: 'NOTIFY_DRAFT_TEMPLATE',
                  templateInfo: {
                    templateId: workingTemplate.id,
                    templateName: workingTemplate.templateName,
                    documentType: workingTemplate.documentType,
                    supplierName: workingTemplate.contractorName,
                    schemaVersion: getTemplateSchemaVersion(workingTemplate),
                    documentId: docId,
                    documentNumber: doc.dokument.numer,
                    reason: ingestWizardSession.draftTemplateInfo?.reason,
                  },
                }),
              }).catch(() => {});
            }

            // 3. Decyzja o podpisie kierownika + zapis signaturePolicy w contractorTemplates
            const sig = wizardResult.signatureDecision;
            let savedSigPolicy = workingTemplate?.signaturePolicy ?? null;
            if (sig) {
              const res = await fetch('/api/fintable/os/signature-decision', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                  action: 'SET_DOCUMENT_SIGNATURE_DECISION',
                  documentIds: [docId],
                  decision: sig.decision,
                  ...(sig.reason ? { reason: sig.reason } : {}),
                  ...(sig.paperSignerName ? { paperSignerName: sig.paperSignerName } : {}),
                  ...(sig.saveToTemplate && workingTemplate?.id
                    ? {
                        saveToTemplateId: workingTemplate.id,
                        templateManagerSignature: sig.templateManagerSignature,
                        templateSnapshot: workingTemplate,
                        approveTemplateActive: shouldApproveActive,
                      }
                    : {}),
                }),
              });
              const json = (await res.json().catch(() => null)) as {
                success?: boolean;
                templatePolicySaved?: boolean;
                savedPolicy?: ContractorTemplate['signaturePolicy'];
                error?: string;
              } | null;
              if (!res.ok || !json?.success) {
                setAgentError(json?.error || 'Nie udało się zapisać decyzji o podpisie.');
              } else {
                const nextObieg = evaluateApprovalWorkflow({
                  operator: {
                    id: activeOperator.id,
                    name: doc.obiegPodpisow?.wprowadzil.osoba || activeOperator.name,
                    role:
                      (doc.obiegPodpisow?.wprowadzil.rola as OperatorProfile['role']) ||
                      activeOperator.role,
                  },
                  assignedSite: targetSite,
                  timestampIso: nowIso,
                  explicitDecision: {
                    mode: sig.decision,
                    reason: sig.reason,
                    actorUid: activeOperator.id,
                    actorName: activeOperator.name,
                    actorRole: activeOperator.role,
                    paperSignerName: sig.paperSignerName,
                  },
                });
                setIncomingDocuments((prev) =>
                  prev.map((r) =>
                    r.meta.documentId === docId ? { ...r, obiegPodpisow: nextObieg } : r
                  )
                );
                if (json.savedPolicy) {
                  savedSigPolicy = json.savedPolicy;
                } else if (sig.saveToTemplate) {
                  savedSigPolicy = {
                    managerSignature: sig.templateManagerSignature,
                    ...(sig.templateManagerSignature === 'NOT_REQUIRED' && sig.reason
                      ? { reason: sig.reason }
                      : {}),
                    decidedByName: activeOperator.name,
                    decidedByUid: activeOperator.id,
                    decidedAtIso: nowIso,
                    decidedOnVersion: workingTemplate ? getTemplateSchemaVersion(workingTemplate) : 1,
                  };
                }
              }
            }

            if (workingTemplate) {
              const templateWithPolicy: ContractorTemplate = {
                ...workingTemplate,
                ...(savedSigPolicy ? { signaturePolicy: savedSigPolicy } : {}),
                extractionRules: {
                  ...workingTemplate.extractionRules,
                  ...(workingTemplate.extractionRules.versioning
                    ? {
                        versioning: {
                          ...workingTemplate.extractionRules.versioning,
                          ...(savedSigPolicy ? { signaturePolicy: savedSigPolicy } : {}),
                        },
                      }
                    : {}),
                },
              };
              if (shouldApproveActive) {
                await handleApproveTemplate(templateWithPolicy);
              } else if (savedSigPolicy) {
                setTemplates((prev) =>
                  prev.map((t) => (t.id === templateWithPolicy.id ? templateWithPolicy : t))
                );
                if (user) {
                  await saveTemplateToFirestore(
                    user.uid,
                    templateWithPolicy,
                    templateWithPolicy.source === 'firestore'
                  ).catch(() => {});
                }
              }
            }

            setIngestWizardSession(null);
            showBanner(
              shouldApproveActive
                ? 'Zapisano ustawienia dokumentu, zatwierdzono wzorzec (ACTIVE) i dopisano regułę podpisu do JSON-a.'
                : 'Zapisano ustawienia kreatora wprowadzenia dokumentu.'
            );
          } finally {
            setSavingIngestWizard(false);
          }
        }}
      />
      <SignatureDecisionDialog
        open={signatureDecisionQueue.length > 0}
        documents={signatureDecisionQueue}
        saving={savingSignatureDecision}
        onClose={() => setSignatureDecisionQueue([])}
        onSubmit={async (payload: SignatureDecisionPayload) => {
          setSavingSignatureDecision(true);
          try {
            const token = await getFintableAuthToken();
            const res = await fetch('/api/fintable/os/signature-decision', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                action: 'SET_DOCUMENT_SIGNATURE_DECISION',
                ...payload,
              }),
            });
            const json = (await res.json().catch(() => null)) as {
              success?: boolean;
              templatePolicySaved?: boolean;
              error?: string;
            } | null;
            if (!res.ok || !json?.success) {
              setAgentError(json?.error || 'Nie udało się zapisać decyzji o podpisie.');
              return;
            }
            const idSet = new Set(payload.documentIds);
            const nowIso = new Date().toISOString();
            setIncomingDocuments((prev) =>
              prev.map((doc) => {
                if (!idSet.has(doc.meta.documentId)) return doc;
                const prevObieg = doc.obiegPodpisow;
                const nextObieg = evaluateApprovalWorkflow({
                  operator: {
                    id: activeOperator.id,
                    name: prevObieg?.wprowadzil.osoba || activeOperator.name,
                    role: (prevObieg?.wprowadzil.rola as OperatorProfile['role']) || activeOperator.role,
                  },
                  assignedSite: constructionSites.find(
                    (s) => s.id === doc.polaDodatkowe?.budowaId || s.name === doc.polaDodatkowe?.przypisanaBudowa
                  ) ?? null,
                  timestampIso: nowIso,
                  explicitDecision: {
                    mode: payload.decision,
                    reason: payload.reason,
                    actorUid: activeOperator.id,
                    actorName: activeOperator.name,
                    actorRole: activeOperator.role,
                    paperSignerName: payload.paperSignerName,
                  },
                });
                return { ...doc, obiegPodpisow: nextObieg };
              })
            );
            if (json.templatePolicySaved && payload.saveToTemplateId && payload.decision !== 'PAPER_SIGNED') {
              const savedPolicy = {
                managerSignature: (payload.decision === 'NOT_REQUIRED' ? 'NOT_REQUIRED' : 'REQUIRED') as 'REQUIRED' | 'NOT_REQUIRED',
                ...(payload.decision === 'NOT_REQUIRED' && payload.reason ? { reason: payload.reason } : {}),
                decidedByName: activeOperator.name,
                decidedByUid: activeOperator.id,
                decidedAtIso: nowIso,
                decidedOnVersion: 1,
              };
              setTemplates((prev) =>
                prev.map((t) =>
                  t.id === payload.saveToTemplateId
                    ? {
                        ...t,
                        signaturePolicy: savedPolicy,
                        extractionRules: {
                          ...t.extractionRules,
                          ...(t.extractionRules.versioning
                            ? {
                                versioning: {
                                  ...t.extractionRules.versioning,
                                  signaturePolicy: savedPolicy,
                                },
                              }
                            : {}),
                        },
                      }
                    : t
                )
              );
            }
            setSignatureDecisionQueue((prev) => prev.filter((d) => !idSet.has(d.meta.documentId)));
            showBanner(
              payload.decision === 'NOT_REQUIRED'
                ? 'Oznaczono jako niewymagające podpisu kierownika.'
                : payload.decision === 'PAPER_SIGNED'
                  ? 'Potwierdzono podpis kierownika na papierze.'
                  : 'Wysłano dokument do podpisu kierownika.'
            );
          } finally {
            setSavingSignatureDecision(false);
          }
        }}
      />
      {pendingGatekeeperDecision && (
        <GatekeeperDecisionModal
          payload={pendingGatekeeperDecision.payload}
          getAuthToken={getFintableAuthToken}
          onCancel={() => {
            setPendingGatekeeperDecision(null);
            setPipelineState((prev) => (prev ? { ...prev, finishedAtMs: Date.now() } : prev));
          }}
          onConfirm={(override) => {
            const pending = pendingGatekeeperDecision;
            setPendingGatekeeperDecision(null);
            void runAgentOnFile(
              pending.filePayload,
              pending.fileName,
              pending.explicitSiteId,
              pending.ingestTaskId,
              override
            );
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FinTableWorkspace />
    </ErrorBoundary>
  );
}
