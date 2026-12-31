'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Dumbbell,
  Eye,
  Feather,
  FileText,
  FolderKanban,
  GripVertical,
  HardHat,
  Link2,
  Loader2,
  MoreHorizontal,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatCategoryFullLabel } from '@/lib/fintable/categoryCatalog';
import {
  buildDeterministicDocumentSummary,
  detectDocumentShortage,
  detectUnresolvedAmbiguousColumns,
  extractDocumentSeries,
  getContractorRoleKey,
  getDocumentOriginStatus,
  inferContractorBusinessRole,
} from '@/lib/fintable/documentEnrichmentJs';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { resolveSignatureStatus } from '@/lib/fintable/documentDecisions';
import {
  getContractProtocolPolicy,
  groupContextDocumentsForExplorer,
  normalizeContractBlankFields,
  type ContextDocumentRecord,
  type GroupedContractDossier,
} from '@/lib/fintable/contextDocumentTypes';
import {
  extractLineDescriptors,
  inferCommercialSubtypeLabel,
  isSettlementCommercialDoc,
} from '@/lib/fintable/settlementEngine';
import { ContractComparatorModal } from './ContractComparatorModal';
import { GatekeeperConfidenceModal } from './GatekeeperModals';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type { SemanticSearchHit } from '@/lib/fintable/semanticSearchEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import type {
  ColumnInterpretationRule,
  ConstructionSite,
  ContractorBusinessRole,
  ContractorTemplate,
  DocumentType,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
  SettlementReportRecord,
  SiteDossierCustomEntry,
  SiteDossierRecord,
} from '@/lib/fintable/types';
import { DocumentContextMenu, type DocumentContextMenuState } from './DocumentContextMenu';
import { DocumentDeskDrawer, type DeskDrawerTab } from './DocumentDeskDrawer';
import { DocumentNotesBadge } from './DocumentNotesSection';
import { DocumentQuickLookModal } from './DocumentQuickLookModal';

export type ExplorerFolderFilter =
  | 'ALL'
  | 'UNSETTLED'
  | 'SETTLED'
  | 'AUTO_SIGNED_MANAGER'
  | 'DRIVER_WAITING_MANAGER'
  | 'DISPUTES'
  | 'BIURO_REVIEW'
  | 'OPEN_WZ'
  | 'COMMERCIAL_OPEN';

export type ExplorerGroupBy =
  | 'NONE'
  | 'SITE'
  | 'DOC_TYPE'
  | 'CONTRACTOR'
  | 'MONTH'
  | 'WORKFLOW_STATUS';

interface DocumentExplorerWorkspaceProps {
  records: IncomingDocumentRecord[];
  contextDocuments?: ContextDocumentRecord[];
  templates?: ContractorTemplate[];
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  permissions: OperatorPermissions;
  initialFolder?: ExplorerFolderFilter;
  initialDocumentId?: string | null;
  initialSiteFilter?: string;
  initialSourceFilter?: 'ALL' | 'ANDROID' | 'WEB';
  initialGroupBy?: ExplorerGroupBy;
  embedded?: boolean;
  pendingSignaturesCount?: number;
  renderSignaturesPanel?: () => React.ReactNode;
  getAuthToken?: () => Promise<string | null>;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onOpenDocumentInWorkspace: (documentId: string, lineNo?: number | null) => void;
  onSignDocument: (documentId: string, signerName: string, note?: string) => void;
  onSendToAccountingReview: (documentId: string, reason: string) => void;
  onApproveCorrection: (documentId: string, note?: string) => void;
  onDeleteDocument?: (documentId: string) => void;
  onReassignDocumentSite?: (params: {
    documentId: string;
    targetSiteId: string;
    targetSiteName: string;
    addAliasText?: string;
  }) => Promise<void> | void;
  onSaveColumnInterpretation?: (params: {
    templateId?: string | null;
    supplierNip: string;
    supplierName: string;
    documentType: DocumentType;
    rule: ColumnInterpretationRule;
  }) => Promise<void> | void;
  onOpenDocumentInMessenger?: (rec: IncomingDocumentRecord) => void;
}

const CONTRACTOR_ROLE_STORAGE_KEY = 'pesam_contractor_roles_v1';

function loadContractorRoles(): Record<string, ContractorBusinessRole> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CONTRACTOR_ROLE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ContractorBusinessRole>) : {};
  } catch {
    return {};
  }
}

function getContractorRoleBadge(role: ContractorBusinessRole): { label: string; cls: string } {
  switch (role) {
    case 'PODWYKONAWCA_USLUG':
      return { label: 'Podwykonawca', cls: 'bg-purple-50 text-purple-800 border-purple-200' };
    case 'MIESZANY':
      return { label: 'Mieszany', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    default:
      return { label: 'Dostawca', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
}

type QuickChipFilter = 'ALL' | 'UNSIGNED' | 'OCR_CHECK' | 'OPEN_WZ';

export function DocumentExplorerWorkspace({
  records,
  contextDocuments = [],
  templates = [],
  constructionSites,
  activeOperator,
  permissions,
  initialFolder = 'ALL',
  initialDocumentId = null,
  initialSiteFilter,
  initialSourceFilter = 'ALL',
  initialGroupBy = 'NONE',
  embedded = false,
  pendingSignaturesCount = 0,
  renderSignaturesPanel,
  getAuthToken,
  onOpenOriginalModal,
  onOpenDocumentInWorkspace,
  onSignDocument,
  onSendToAccountingReview,
  onApproveCorrection,
  onDeleteDocument,
  onReassignDocumentSite,
  onSaveColumnInterpretation,
  onOpenDocumentInMessenger,
}: DocumentExplorerWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'folders' | 'sites' | 'contractors'>('folders');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [workspaceMode, setWorkspaceMode] = useState<'all' | 'documents' | 'materials' | 'signatures' | 'contracts' | 'knowledge'>(
    initialFolder === 'ALL' ? 'all' : 'documents'
  );
  const [allDrawerFilter, setAllDrawerFilter] = useState<'ALL' | 'S1' | 'S2' | 'S3'>('ALL');
  const [allSearch, setAllSearch] = useState('');
  const [siteDossiers, setSiteDossiers] = useState<SiteDossierRecord[]>([]);
  const [loadingDossiers, setLoadingDossiers] = useState(false);
  const [knowledgeSearch, setKnowledgeSearch] = useState('');
  const [knowledgeSiteFilter, setKnowledgeSiteFilter] = useState<string>('ALL');
  const [knowledgeConfidenceModal, setKnowledgeConfidenceModal] = useState<{
    documentNumber: string;
    classification: NonNullable<SiteDossierCustomEntry['klasyfikacjaBramkarza']>;
  } | null>(null);
  const [deletedContractIds, setDeletedContractIds] = useState<Set<string>>(() => new Set());
  const [contractOverrides, setContractOverrides] = useState<Record<string, ContextDocumentRecord>>({});
  const [deletingContractId, setDeletingContractId] = useState<string | null>(null);
  const [selectedContractIds, setSelectedContractIds] = useState<Set<string>>(() => new Set());
  const [contractSearch, setContractSearch] = useState('');
  const [activeComparatorDossier, setActiveComparatorDossier] = useState<GroupedContractDossier | null>(null);
  const visibleContextDocs = useMemo(
    () =>
      contextDocuments
        .filter((c) => !deletedContractIds.has(c.meta.documentId))
        .map((c) => contractOverrides[c.meta.documentId] ?? c),
    [contextDocuments, deletedContractIds, contractOverrides]
  );
  const groupedContracts = useMemo(
    () => groupContextDocumentsForExplorer(visibleContextDocs),
    [visibleContextDocs]
  );
  const [materialSearch, setMaterialSearch] = useState('');
  const [activeFolder, setActiveFolder] = useState<ExplorerFolderFilter>(initialFolder);
  const [quickChip, setQuickChip] = useState<QuickChipFilter>('ALL');
  const [selectedSite, setSelectedSite] = useState<string>(
    initialSiteFilter && initialSiteFilter !== 'ALL' ? initialSiteFilter : 'ALL'
  );
  const [selectedContractorKey, setSelectedContractorKey] = useState<string>('ALL');
  const [contractorTypeFilter, setContractorTypeFilter] = useState<'ALL' | 'DOSTAWCA' | 'PODWYKONAWCA'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [semanticHits, setSemanticHits] = useState<SemanticSearchHit[] | null>(null);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticMode, setSemanticMode] = useState<'HYBRID' | 'LEXICAL' | null>(null);
  const [semanticError, setSemanticError] = useState<string | null>(null);
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [docTypeFilter, setDocTypeFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'ANDROID' | 'WEB'>(initialSourceFilter);
  const [settlementFilter, setSettlementFilter] = useState<'ALL' | 'OTWARTA' | 'ROZLICZONA'>('ALL');
  const [groupBy, setGroupBy] = useState<ExplorerGroupBy>(initialGroupBy);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [collapsedTreeParents, setCollapsedTreeParents] = useState<Record<string, boolean>>({});
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Active focus row (keyboard), multi-select, Quick Look, Desk Drawer, Context Menu
  const [focusedDocId, setFocusedDocId] = useState<string | null>(initialDocumentId);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickLookDocId, setQuickLookDocId] = useState<string | null>(null);
  const [drawerDocId, setDrawerDocId] = useState<string | null>(initialDocumentId);
  const [drawerTab, setDrawerTab] = useState<DeskDrawerTab>('overview');
  const [contextMenu, setContextMenu] = useState<DocumentContextMenuState | null>(null);

  // Drag & Drop state
  const [draggingDocIds, setDraggingDocIds] = useState<string[]>([]);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Batch site assign menu & toast
  const [batchSiteOpen, setBatchSiteOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [disputeDocNumbers, setDisputeDocNumbers] = useState<Set<string>>(new Set());
  const [gatekeeperInfoRecord, setGatekeeperInfoRecord] = useState<IncomingDocumentRecord | null>(
    null
  );
  const [contractorRoleOverrides, setContractorRoleOverrides] = useState<
    Record<string, ContractorBusinessRole>
  >(loadContractorRoles);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const loadSiteDossiers = useCallback(async () => {
    if (!getAuthToken) return;
    setLoadingDossiers(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/site-dossiers', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) return;
      const json = (await res.json()) as { success?: boolean; dossiers?: SiteDossierRecord[] };
      if (json.success && Array.isArray(json.dossiers)) {
        setSiteDossiers(json.dossiers);
      }
    } catch {
      // silent fail-soft
    } finally {
      setLoadingDossiers(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadSiteDossiers();
    const onUpdated = () => void loadSiteDossiers();
    window.addEventListener('pesam-site-dossiers-updated', onUpdated);
    window.addEventListener('pesam-acceptances-updated', onUpdated);
    return () => {
      window.removeEventListener('pesam-site-dossiers-updated', onUpdated);
      window.removeEventListener('pesam-acceptances-updated', onUpdated);
    };
  }, [loadSiteDossiers]);

  const knowledgeEntries = useMemo(() => {
    const out: Array<{
      siteName: string;
      taxonomyKey: string;
      sectionLabel: string;
      entry: SiteDossierCustomEntry;
    }> = [];
    for (const d of siteDossiers) {
      const sName = d.meta?.siteName || d.id;
      for (const sec of Object.values(d.sekcjeDodatkowe || {})) {
        for (const entry of sec.entries || []) {
          out.push({
            siteName: sName,
            taxonomyKey: sec.taxonomyKey,
            sectionLabel: sec.label || sec.taxonomyKey,
            entry,
          });
        }
      }
    }
    return out.sort((a, b) =>
      String(b.entry.createdAtIso || '').localeCompare(String(a.entry.createdAtIso || ''))
    );
  }, [siteDossiers]);

  // Load settlement reports to display Biuro / Dyrekcja / Prezes approval pills on document rows
  const [settlementReports, setSettlementReports] = useState<SettlementReportRecord[]>([]);
  useEffect(() => {
    let cancelled = false;
    const loadReports = async () => {
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const res = await fetch('/api/fintable/os/settlement-reports', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          reports?: SettlementReportRecord[];
        } | null;
        if (!cancelled && json?.success && Array.isArray(json.reports)) {
          setSettlementReports(json.reports);
        }
      } catch {
        // fail-soft
      }
    };
    void loadReports();
    const handler = () => void loadReports();
    if (typeof window !== 'undefined') {
      window.addEventListener('pesam-acceptances-updated', handler);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pesam-acceptances-updated', handler);
      }
    };
  }, [getAuthToken]);

  type DocApprovalState = {
    rank: number;
    biuro: 'SIGNED' | 'DRAFT' | 'NONE';
    biuroTitle: string;
    dyrekcja: 'SIGNED' | 'WAITING' | 'NONE';
    dyrekcjaTitle: string;
    prezes: 'SIGNED' | 'WAITING' | 'NONE';
    prezesTitle: string;
  };

  const docApprovalMap = useMemo(() => {
    const map = new Map<string, DocApprovalState>();
    const stageRank = (etap?: SettlementReportRecord['obiegAkceptacji']['etap']) => {
      switch (etap) {
        case 'ZATWIERDZONE_PREZES':
          return 4;
        case 'PODPISANE_DYREKTOR_DO_PREZESA':
          return 3;
        case 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA':
          return 2;
        case 'ROBOCZE':
        case 'DO_AKCEPTACJI_BIURA':
          return 1;
        default:
          return 0;
      }
    };

    for (const rep of settlementReports) {
      const etap = rep.obiegAkceptacji?.etap;
      const rank = stageRank(etap);
      if (rank === 0) continue;
      const stamps = rep.obiegAkceptacji?.pieczatki ?? [];
      const biuroStamp = [...stamps].reverse().find((s) => s.rola === 'BIURO' && s.decyzja === 'ZAAKCEPTOWANO');
      const dyrekcjaStamp = [...stamps].reverse().find((s) => s.rola === 'DYREKTOR' && s.decyzja === 'ZAAKCEPTOWANO');
      const prezesStamp = [...stamps].reverse().find((s) => s.rola === 'PREZES' && s.decyzja === 'ZAAKCEPTOWANO');

      const biuro: DocApprovalState['biuro'] =
        rank >= 2 || biuroStamp ? 'SIGNED' : 'DRAFT';
      const dyrekcja: DocApprovalState['dyrekcja'] =
        rank >= 3 || dyrekcjaStamp ? 'SIGNED' : rank === 2 ? 'WAITING' : 'NONE';
      const prezes: DocApprovalState['prezes'] =
        rank >= 4 || prezesStamp ? 'SIGNED' : rank === 3 ? 'WAITING' : 'NONE';

      const fmtStamp = (s?: { osoba: string; czasIso: string }) =>
        s ? `${s.osoba} (${String(s.czasIso || '').slice(0, 10)})` : '';

      const state: DocApprovalState = {
        rank,
        biuro,
        biuroTitle:
          biuro === 'SIGNED'
            ? `Biuro: podpisano${biuroStamp ? ` — ${fmtStamp(biuroStamp)}` : ''}`
            : 'Biuro: szkic roboczy (jeszcze nie wysłano do Dyrekcji)',
        dyrekcja,
        dyrekcjaTitle:
          dyrekcja === 'SIGNED'
            ? `Dyrekcja: podpisano${dyrekcjaStamp ? ` — ${fmtStamp(dyrekcjaStamp)}` : ''}`
            : dyrekcja === 'WAITING'
              ? 'Dyrekcja: czeka na podpis'
              : 'Dyrekcja: jeszcze nie trafiło do podpisu',
        prezes,
        prezesTitle:
          prezes === 'SIGNED'
            ? `Prezes: zatwierdzono${prezesStamp ? ` — ${fmtStamp(prezesStamp)}` : ''}`
            : prezes === 'WAITING'
              ? 'Prezes: czeka na podpis'
              : 'Prezes: jeszcze nie trafiło do podpisu',
      };

      const docIds = [
        ...(rep.meta?.invoiceIds ?? []),
        ...(rep.meta?.wzIdsMatched ?? []),
      ];
      for (const docId of docIds) {
        if (!docId) continue;
        const prev = map.get(docId);
        if (!prev || state.rank >= prev.rank) {
          map.set(docId, state);
        }
      }
    }
    return map;
  }, [settlementReports]);

  // Compact dashboard-style status indicator lights for each document row
  const renderStatusIcons = (opts: {
    gatekeeper?: SiteDossierCustomEntry['klasyfikacjaBramkarza'] | null;
    onClickGatekeeper?: () => void;
    mathVerified?: boolean | null;
    mathTitle?: string;
    signatureState?: 'SIGNED' | 'MISSING' | 'NOT_REQUIRED' | 'NA';
    signatureTitle?: string;
    linkState?: 'LINKED' | 'OPEN_WZ' | 'NA';
    linkTitle?: string;
    alertTitle?: string | null;
    approval?: DocApprovalState | null;
  }) => {
    const gk = opts.gatekeeper;
    const gkCls = !gk
      ? 'bg-slate-100 text-slate-400 border-slate-200'
      : gk.confidence >= 80
        ? 'bg-emerald-100 text-emerald-700 border-emerald-300 shadow-[0_0_0_1px_rgba(16,185,129,0.18)]'
        : gk.confidence >= 50
          ? 'bg-amber-100 text-amber-800 border-amber-300'
          : 'bg-rose-100 text-rose-700 border-rose-300';
    const gkTitle = gk
      ? `Bramkarz: ${gk.categoryLabel} (${Math.round(gk.confidence)}%) — kliknij, aby zobaczyć szczegóły`
      : 'Bramkarz: brak danych (starszy dokument)';

    const mathCls =
      opts.mathVerified === null || opts.mathVerified === undefined
        ? 'bg-slate-100 text-slate-400 border-slate-200'
        : opts.mathVerified
          ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
          : 'bg-rose-100 text-rose-700 border-rose-300';
    const mathTitle =
      opts.mathVerified === null || opts.mathVerified === undefined
        ? 'Matematyka / OCR: nie dotyczy'
        : opts.mathTitle || (opts.mathVerified ? 'Matematyka: spójny 100% (big.js)' : 'Matematyka: rozbieżność / sprawdź OCR');

    const sigCls =
      opts.signatureState === 'SIGNED'
        ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
        : opts.signatureState === 'MISSING'
          ? 'bg-rose-100 text-rose-700 border-rose-300'
          : 'bg-slate-100 text-slate-400 border-slate-200';
    const sigTitle =
      opts.signatureTitle ||
      (opts.signatureState === 'SIGNED'
        ? 'Kierownik: podpisano / zatwierdzono'
        : opts.signatureState === 'MISSING'
          ? 'Kierownik: brak wymaganego podpisu'
          : 'Podpis kierownika: niewymagany / nie dotyczy');

    const linkCls =
      opts.linkState === 'LINKED'
        ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
        : opts.linkState === 'OPEN_WZ'
          ? 'bg-amber-100 text-amber-800 border-amber-300'
          : 'bg-slate-100 text-slate-400 border-slate-200';
    const linkTitle =
      opts.linkTitle ||
      (opts.linkState === 'LINKED'
        ? 'Parowanie: spięty / rozliczony'
        : opts.linkState === 'OPEN_WZ'
          ? 'Parowanie: otwarte WZ bez FV'
          : 'Parowanie: nie dotyczy / brak powiązań');

    const ap = opts.approval ?? null;
    const biuroCls =
      ap?.biuro === 'SIGNED'
        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
        : ap?.biuro === 'DRAFT'
          ? 'bg-amber-100 text-amber-900 border-amber-300'
          : 'bg-slate-100 text-slate-400 border-slate-200';
    const dyrekcjaCls =
      ap?.dyrekcja === 'SIGNED'
        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
        : ap?.dyrekcja === 'WAITING'
          ? 'bg-amber-100 text-amber-900 border-amber-300'
          : 'bg-slate-100 text-slate-400 border-slate-200';
    const prezesCls =
      ap?.prezes === 'SIGNED'
        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
        : ap?.prezes === 'WAITING'
          ? 'bg-amber-100 text-amber-900 border-amber-300'
          : 'bg-slate-100 text-slate-400 border-slate-200';

    return (
      <div className="inline-flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={opts.onClickGatekeeper}
            disabled={!gk || !opts.onClickGatekeeper}
            title={gkTitle}
            aria-label={gkTitle}
            className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition ${gkCls} ${
              gk && opts.onClickGatekeeper ? 'cursor-pointer hover:brightness-95' : 'cursor-default'
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5" />
          </button>
          <span
            title={mathTitle}
            aria-label={mathTitle}
            className={`w-6 h-6 rounded-md border inline-flex items-center justify-center ${mathCls}`}
          >
            <Calculator className="w-3.5 h-3.5" />
          </span>
          <span
            title={sigTitle}
            aria-label={sigTitle}
            className={`w-6 h-6 rounded-md border inline-flex items-center justify-center ${sigCls}`}
          >
            <HardHat className="w-3.5 h-3.5" />
          </span>
          <span
            title={linkTitle}
            aria-label={linkTitle}
            className={`w-6 h-6 rounded-md border inline-flex items-center justify-center ${linkCls}`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </span>
          {opts.alertTitle && (
            <span
              title={opts.alertTitle}
              aria-label={opts.alertTitle}
              className="w-6 h-6 rounded-md border inline-flex items-center justify-center bg-rose-600 text-white border-rose-700"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
        {opts.approval !== undefined && opts.signatureState !== 'NA' && (
          <div className="inline-flex flex-wrap items-center gap-1">
            <span
              title={ap?.biuroTitle || 'Biuro: jeszcze nie rozliczono'}
              aria-label={ap?.biuroTitle || 'Biuro: jeszcze nie rozliczono'}
              className={`h-5 px-1.5 rounded-md border inline-flex items-center gap-1 text-[9px] font-bold leading-none whitespace-nowrap ${biuroCls}`}
            >
              <Building2 className="w-2.5 h-2.5 shrink-0" />
              <span>Biuro</span>
              {ap?.biuro === 'SIGNED' && <Check className="w-2.5 h-2.5 shrink-0" />}
            </span>
            <span
              title={ap?.dyrekcjaTitle || 'Dyrekcja: jeszcze nie trafiło do podpisu'}
              aria-label={ap?.dyrekcjaTitle || 'Dyrekcja: jeszcze nie trafiło do podpisu'}
              className={`h-5 px-1.5 rounded-md border inline-flex items-center gap-1 text-[9px] font-bold leading-none whitespace-nowrap ${dyrekcjaCls}`}
            >
              <PenTool className="w-2.5 h-2.5 shrink-0" />
              <span>Dyrekcja</span>
              {ap?.dyrekcja === 'SIGNED' && <Check className="w-2.5 h-2.5 shrink-0" />}
            </span>
            <span
              title={ap?.prezesTitle || 'Prezes: jeszcze nie trafiło do podpisu'}
              aria-label={ap?.prezesTitle || 'Prezes: jeszcze nie trafiło do podpisu'}
              className={`h-5 px-1.5 rounded-md border inline-flex items-center gap-1 text-[9px] font-bold leading-none whitespace-nowrap ${prezesCls}`}
            >
              <Feather className="w-2.5 h-2.5 shrink-0" />
              <span>Prezes</span>
              {ap?.prezes === 'SIGNED' && <Check className="w-2.5 h-2.5 shrink-0" />}
            </span>
          </div>
        )}
      </div>
    );
  };

  const openSendToManagerModal = useCallback(
    (rec: IncomingDocumentRecord) => {
      if (onOpenDocumentInMessenger) {
        onOpenDocumentInMessenger(rec);
        return;
      }
      const siteId =
        typeof rec.polaDodatkowe?.budowaId === 'string' ? rec.polaDodatkowe.budowaId : undefined;
      const siteName = extractSiteLabel(rec) || undefined;
      window.dispatchEvent(
        new CustomEvent('pesam-open-messenger', {
          detail: {
            documentId: rec.meta.documentId,
            siteId,
            siteName,
          },
        })
      );
    },
    [onOpenDocumentInMessenger]
  );

  useEffect(() => {
    setActiveFolder(initialFolder);
  }, [initialFolder]);

  useEffect(() => {
    if (initialSiteFilter) {
      setSelectedSite(initialSiteFilter === 'ALL' ? 'ALL' : initialSiteFilter);
    }
  }, [initialSiteFilter]);

  useEffect(() => {
    if (initialSourceFilter) setSourceFilter(initialSourceFilter);
  }, [initialSourceFilter]);

  useEffect(() => {
    if (initialGroupBy) setGroupBy(initialGroupBy);
  }, [initialGroupBy]);

  useEffect(() => {
    if (initialDocumentId) {
      setFocusedDocId(initialDocumentId);
      setDrawerDocId(initialDocumentId);
    }
  }, [initialDocumentId]);

  useEffect(() => {
    try {
      localStorage.setItem(CONTRACTOR_ROLE_STORAGE_KEY, JSON.stringify(contractorRoleOverrides));
    } catch {
      // ignore
    }
  }, [contractorRoleOverrides]);

  useEffect(() => {
    let cancelled = false;
    const loadDisputes = async () => {
      if (!getAuthToken) return;
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/acceptances', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          biuroView?: { disputes?: Array<{ docNumber?: string; dispute?: { status?: string } }> } | null;
        };
        const nums = new Set<string>();
        for (const d of json.biuroView?.disputes ?? []) {
          if (d.docNumber && d.dispute?.status === 'OPEN') {
            nums.add(d.docNumber.trim().toUpperCase());
          }
        }
        if (!cancelled) setDisputeDocNumbers(nums);
      } catch {
        // fallback bez sporów z endpointu
      }
    };
    void loadDisputes();
    return () => {
      cancelled = true;
    };
  }, [getAuthToken, records.length]);

  const enrichedRecords = useMemo(() => {
    const normNip = (n?: string | null) => String(n ?? '').replace(/\D/g, '');
    return records.map((rec) => {
      const origin = getDocumentOriginStatus(rec);
      const series =
        (typeof rec.polaDodatkowe?.seriaDokumentu === 'string'
          ? rec.polaDodatkowe.seriaDokumentu
          : null) || extractDocumentSeries(rec.dokument.numer);
      const recNip = normNip(rec.dostawca.nip);
      const matchedTemplate =
        (rec.meta.templateId
          ? templates.find((t) => t.id === rec.meta.templateId)
          : undefined) ??
        templates.find(
          (t) =>
            recNip.length >= 6 &&
            normNip(t.contractorNip) === recNip &&
            t.documentType === rec.dokument.typ
        ) ??
        null;
      const shortage = detectDocumentShortage(rec, matchedTemplate);
      const unresolvedColumns = detectUnresolvedAmbiguousColumns(rec, matchedTemplate);
      const summary =
        (typeof rec.polaDodatkowe?.opisSkrótowyJs === 'string'
          ? rec.polaDodatkowe.opisSkrótowyJs
          : null) || buildDeterministicDocumentSummary(rec);
      const siteLabel = extractSiteLabel(rec);
      const contractorKey = getContractorRoleKey(rec);
      const hasOpenDispute = disputeDocNumbers.has(rec.dokument.numer.trim().toUpperCase());
      const dateKey = resolveDocumentDateKey(rec.dokument.dataWystawienia);
      const monthKey = resolveDocumentMonthKey(rec.dokument.dataWystawienia);
      const hasDateIssue = !dateKey;
      const sigStatus = resolveSignatureStatus(rec, matchedTemplate);
      const mathVerified =
        rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE' ||
        rec.obiegKorekty?.status === 'ZATWIERDZONY_PO_KOREKCIE' ||
        Boolean(rec.audytMatematyczny.zaakceptowanoPrzezBiuro);
      return {
        rec,
        matchedTemplate,
        unresolvedColumns,
        origin,
        sigStatus,
        series,
        shortage,
        summary,
        siteLabel,
        contractorKey,
        hasOpenDispute,
        dateKey,
        monthKey,
        hasDateIssue,
        mathVerified,
      };
    });
  }, [records, templates, disputeDocNumbers]);

  const contractorGroups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; recs: IncomingDocumentRecord[]; totalGross: number }>();
    for (const item of enrichedRecords) {
      const isSettledWz =
        item.rec.dokument.typ === 'WZ' && item.rec.stanRozliczenia?.status === 'ROZLICZONA';
      const addGross = isSettledWz ? 0 : item.rec.podsumowanie.razemBrutto ?? 0;
      const existing = map.get(item.contractorKey);
      if (existing) {
        existing.recs.push(item.rec);
        existing.totalGross += addGross;
      } else {
        map.set(item.contractorKey, {
          key: item.contractorKey,
          name: item.rec.dostawca.nazwa || item.rec.dostawca.nip || 'Kontrahent',
          recs: [item.rec],
          totalGross: addGross,
        });
      }
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        role: inferContractorBusinessRole(g.recs, contractorRoleOverrides),
      }))
      .sort((a, b) => b.totalGross - a.totalGross);
  }, [enrichedRecords, contractorRoleOverrides]);

  const contractorRoleByKey = useMemo(
    () => new Map(contractorGroups.map((g) => [g.key, g.role])),
    [contractorGroups]
  );

  const siteGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string; count: number; totalGross: number }>();
    for (const s of constructionSites) {
      map.set(s.name, { id: s.id, name: s.name, count: 0, totalGross: 0 });
    }
    for (const item of enrichedRecords) {
      const isSettledWz =
        item.rec.dokument.typ === 'WZ' && item.rec.stanRozliczenia?.status === 'ROZLICZONA';
      const cur = map.get(item.siteLabel) ?? { name: item.siteLabel, count: 0, totalGross: 0 };
      cur.count += 1;
      if (!isSettledWz) {
        cur.totalGross += item.rec.podsumowanie.razemBrutto ?? 0;
      }
      map.set(item.siteLabel, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || b.totalGross - a.totalGross);
  }, [enrichedRecords, constructionSites]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    let hasUnreadable = false;
    for (const item of enrichedRecords) {
      if (item.hasDateIssue) {
        hasUnreadable = true;
      } else if (/^\d{4}-\d{2}$/.test(item.monthKey)) {
        set.add(item.monthKey);
      }
    }
    const sorted = Array.from(set).sort((a, b) => b.localeCompare(a));
    if (hasUnreadable) sorted.push(UNREADABLE_DOCUMENT_DATE_LABEL);
    return sorted;
  }, [enrichedRecords]);

  const isSettledOrPaired = (rec: IncomingDocumentRecord): boolean =>
    rec.stanRozliczenia?.status === 'ROZLICZONA' ||
    (rec.stanRozliczenia?.powiazaneDokumenty?.length ?? 0) > 0 ||
    docApprovalMap.get(rec.meta.documentId)?.biuro === 'SIGNED';

  const folderCounts = useMemo(() => {
    return {
      ALL: enrichedRecords.length,
      UNSETTLED: enrichedRecords.filter((x) => !isSettledOrPaired(x.rec)).length,
      SETTLED: enrichedRecords.filter((x) => isSettledOrPaired(x.rec)).length,
      AUTO_SIGNED_MANAGER: enrichedRecords.filter((x) => x.origin.kind === 'AUTO_SIGNED_MANAGER').length,
      DRIVER_WAITING_MANAGER: enrichedRecords.filter((x) => x.origin.kind === 'DRIVER_WAITING_MANAGER').length,
      DISPUTES: enrichedRecords.filter((x) => x.hasOpenDispute).length,
      BIURO_REVIEW: enrichedRecords.filter((x) => x.origin.needsBiuro).length,
      OPEN_WZ: enrichedRecords.filter(
        (x) => x.rec.dokument.typ === 'WZ' && !isSettledOrPaired(x.rec)
      ).length,
      COMMERCIAL_OPEN: enrichedRecords.filter(
        (x) => isSettlementCommercialDoc(x.rec) && !isSettledOrPaired(x.rec)
      ).length,
      UNSIGNED: enrichedRecords.filter((x) => x.sigStatus.status === 'REQUIRED_MISSING').length,
      OCR_CHECK: enrichedRecords.filter((x) => !x.mathVerified).length,
    };
  }, [enrichedRecords, docApprovalMap]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRecords.filter((item) => {
      if (activeFolder === 'UNSETTLED' && isSettledOrPaired(item.rec)) return false;
      if (activeFolder === 'SETTLED' && !isSettledOrPaired(item.rec)) return false;
      if (activeFolder === 'AUTO_SIGNED_MANAGER' && item.origin.kind !== 'AUTO_SIGNED_MANAGER') return false;
      if (activeFolder === 'DRIVER_WAITING_MANAGER' && item.origin.kind !== 'DRIVER_WAITING_MANAGER') return false;
      if (activeFolder === 'DISPUTES' && !item.hasOpenDispute) return false;
      if (activeFolder === 'BIURO_REVIEW' && !item.origin.needsBiuro) return false;
      if (
        activeFolder === 'OPEN_WZ' &&
        !(item.rec.dokument.typ === 'WZ' && !isSettledOrPaired(item.rec))
      ) {
        return false;
      }
      if (
        activeFolder === 'COMMERCIAL_OPEN' &&
        !(isSettlementCommercialDoc(item.rec) && !isSettledOrPaired(item.rec))
      ) {
        return false;
      }

      if (quickChip === 'UNSIGNED' && item.sigStatus.status !== 'REQUIRED_MISSING') return false;
      if (quickChip === 'OCR_CHECK' && item.mathVerified) return false;
      if (
        quickChip === 'OPEN_WZ' &&
        !(item.rec.dokument.typ === 'WZ' && item.rec.stanRozliczenia?.status !== 'ROZLICZONA')
      ) {
        return false;
      }

      if (selectedSite !== 'ALL') {
        if (selectedSite === 'UNASSIGNED') {
          if (item.siteLabel && item.siteLabel !== 'Nieprzypisana') return false;
        } else if (item.siteLabel !== selectedSite) {
          return false;
        }
      }
      if (selectedContractorKey !== 'ALL' && item.contractorKey !== selectedContractorKey) return false;
      if (
        monthFilter !== 'ALL' &&
        (monthFilter === UNREADABLE_DOCUMENT_DATE_LABEL
          ? !item.hasDateIssue
          : item.monthKey !== monthFilter)
      ) {
        return false;
      }
      if (docTypeFilter !== 'ALL' && item.rec.dokument.typ !== docTypeFilter) return false;
      if (sourceFilter === 'ANDROID' && item.rec.polaDodatkowe?.zrodloTerenowe !== 'DRIVER_APP') return false;
      if (sourceFilter === 'WEB' && item.rec.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP') return false;
      if (settlementFilter === 'OTWARTA' && item.rec.stanRozliczenia?.status === 'ROZLICZONA') return false;
      if (settlementFilter === 'ROZLICZONA' && item.rec.stanRozliczenia?.status !== 'ROZLICZONA') return false;

      if (contractorTypeFilter !== 'ALL') {
        const role = contractorRoleByKey.get(item.contractorKey) ?? 'DOSTAWCA_MATERIALOW';
        if (contractorTypeFilter === 'PODWYKONAWCA' && role === 'DOSTAWCA_MATERIALOW') return false;
        if (contractorTypeFilter === 'DOSTAWCA' && role === 'PODWYKONAWCA_USLUG') return false;
      }

      if (q) {
        const haystack = [
          item.rec.dokument.numer,
          item.rec.dostawca.nazwa,
          item.rec.dostawca.nip,
          item.siteLabel,
          item.summary,
          ...item.rec.tabelaPozycji.map((r) => JSON.stringify(r.zWydruku)),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    enrichedRecords,
    activeFolder,
    quickChip,
    selectedSite,
    selectedContractorKey,
    monthFilter,
    docTypeFilter,
    sourceFilter,
    settlementFilter,
    contractorTypeFilter,
    contractorRoleByKey,
    searchQuery,
  ]);

  const groupedList = useMemo(() => {
    if (groupBy === 'NONE') {
      return [
        {
          key: '__ALL__',
          label: 'Wszystkie dokumenty',
          items: filteredList,
          totalGross: filteredList.reduce((s, x) => s + (x.rec.podsumowanie.razemBrutto ?? 0), 0),
        },
      ];
    }
    const groups = new Map<string, { key: string; label: string; items: typeof filteredList; totalGross: number }>();
    for (const item of filteredList) {
      let key = '';
      let label = '';
      if (groupBy === 'SITE') {
        key = item.siteLabel || 'Nieprzypisana';
        label = key;
      } else if (groupBy === 'DOC_TYPE') {
        key = item.rec.dokument.typ || 'INNY';
        label = key;
      } else if (groupBy === 'CONTRACTOR') {
        key = item.contractorKey;
        label = item.rec.dostawca.nazwa || item.rec.dostawca.nip || 'Kontrahent';
      } else if (groupBy === 'MONTH') {
        key = item.hasDateIssue ? UNREADABLE_DOCUMENT_DATE_LABEL : item.monthKey || 'Brak daty';
        label = key;
      } else {
        key = item.origin.kind;
        label = item.origin.label;
      }
      const isSettledWz =
        item.rec.dokument.typ === 'WZ' && item.rec.stanRozliczenia?.status === 'ROZLICZONA';
      const addGross = isSettledWz ? 0 : item.rec.podsumowanie.razemBrutto ?? 0;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalGross += addGross;
      } else {
        groups.set(key, {
          key,
          label,
          items: [item],
          totalGross: addGross,
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.totalGross - a.totalGross);
  }, [filteredList, groupBy]);

  const entryById = useMemo(
    () => new Map(enrichedRecords.map((item) => [item.rec.meta.documentId, item])),
    [enrichedRecords]
  );

  const materialCatalogRows = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    const rows = filteredList.flatMap((item) =>
      item.rec.tabelaPozycji.map((row) => {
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
        const gross =
          typeof grossRaw === 'number'
            ? grossRaw
            : Number(String(grossRaw ?? '').replace(',', '.')) || 0;
        const cat = row.klasyfikacja?.categoryId
          ? formatCategoryFullLabel(row.klasyfikacja.categoryId)
          : '';
        return {
          key: `${item.rec.meta.documentId}_${row.lp}`,
          documentId: item.rec.meta.documentId,
          docNo: item.rec.dokument.numer,
          supplierName: item.rec.dostawca.nazwa,
          siteLabel: item.siteLabel,
          lp: row.lp,
          name,
          gtin,
          cat,
          gross,
        };
      })
    );
    return q
      ? rows.filter((r) =>
          `${r.name} ${r.gtin} ${r.cat} ${r.docNo} ${r.supplierName} ${r.siteLabel}`
            .toLowerCase()
            .includes(q)
        )
      : rows;
  }, [filteredList, materialSearch]);

  // Keyboard navigation on the list (↑/↓, Space = Quick Look, Enter = Drawer, Esc = clear)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (quickLookDocId || drawerDocId || contextMenu) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isInput) return;
      if (filteredList.length === 0) return;

      const idx = focusedDocId
        ? filteredList.findIndex((x) => x.rec.meta.documentId === focusedDocId)
        : -1;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = idx < 0 ? 0 : Math.min(filteredList.length - 1, idx + 1);
        setFocusedDocId(filteredList[nextIdx].rec.meta.documentId);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        setFocusedDocId(filteredList[prevIdx].rec.meta.documentId);
      } else if (e.key === ' ' && (focusedDocId || filteredList[0])) {
        e.preventDefault();
        setQuickLookDocId(focusedDocId ?? filteredList[0].rec.meta.documentId);
      } else if (e.key === 'Enter' && focusedDocId) {
        e.preventDefault();
        setDrawerTab('overview');
        setDrawerDocId(focusedDocId);
      } else if (e.key === 'Escape') {
        setSelectedIds(new Set());
        setFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredList, focusedDocId, quickLookDocId, drawerDocId, contextMenu]);

  const toggleContractorRole = (key: string, current: ContractorBusinessRole) => {
    const next: ContractorBusinessRole =
      current === 'DOSTAWCA_MATERIALOW'
        ? 'PODWYKONAWCA_USLUG'
        : current === 'PODWYKONAWCA_USLUG'
          ? 'MIESZANY'
          : 'DOSTAWCA_MATERIALOW';
    setContractorRoleOverrides((prev) => ({ ...prev, [key]: next }));
  };

  const handleCopyJsonRecord = async (rec: IncomingDocumentRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(rec, null, 2));
      showToast(`Skopiowano JSON dokumentu ${rec.dokument.numer}`);
    } catch {
      // ignore
    }
  };

  const handleDownloadJsonRecord = (rec: IncomingDocumentRecord) => {
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rec.meta.documentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Pobrano ${rec.meta.documentId}.json`);
  };

  const handleExportFilteredCsv = () => {
    const headers = ['Numer', 'Typ', 'Data', 'Dostawca', 'NIP', 'Budowa', 'Brutto', 'Status', 'OCR'];
    const rows = filteredList.map((item) => [
      item.rec.dokument.numer,
      item.rec.dokument.typ,
      item.rec.dokument.dataWystawienia,
      item.rec.dostawca.nazwa,
      item.rec.dostawca.nip,
      item.siteLabel,
      String(item.rec.podsumowanie.razemBrutto ?? 0),
      item.origin.label,
      item.mathVerified ? 'Spójny 100%' : 'Do weryfikacji',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dokumenty-obieg-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Wyeksportowano ${filteredList.length} dokumentów do CSV`);
  };

  // Multi-select helpers
  const toggleRowSelection = (docId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  };

  const allFilteredSelected =
    filteredList.length > 0 && filteredList.every((x) => selectedIds.has(x.rec.meta.documentId));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredList.map((x) => x.rec.meta.documentId)));
    }
  };

  const resolveTargetIds = (fallbackDocId: string): string[] => {
    if (selectedIds.size > 1 && selectedIds.has(fallbackDocId)) {
      return Array.from(selectedIds);
    }
    return [fallbackDocId];
  };

  const handleBatchSign = (docIds: string[]) => {
    let signedCount = 0;
    for (const id of docIds) {
      const entry = entryById.get(id);
      if (entry && !entry.origin.isSigned) {
        onSignDocument(id, activeOperator.name);
        signedCount += 1;
      }
    }
    if (signedCount > 0) {
      showToast(
        signedCount === 1
          ? `Podpisano dokument ${entryById.get(docIds[0])?.rec.dokument.numer ?? ''}`
          : `Podpisano ${signedCount} dokumentów`
      );
      setSelectedIds(new Set());
    }
  };

  const handleBatchSendToAccounting = (docIds: string[]) => {
    for (const id of docIds) {
      onSendToAccountingReview(id, 'Przekazano do weryfikacji księgowej');
    }
    showToast(
      docIds.length === 1
        ? `Przekazano ${entryById.get(docIds[0])?.rec.dokument.numer ?? ''} do księgowej`
        : `Przekazano ${docIds.length} dokumentów do księgowej`
    );
    setSelectedIds(new Set());
  };

  const handleBatchReassignSite = async (docIds: string[], site: ConstructionSite) => {
    if (!onReassignDocumentSite) return;
    for (const id of docIds) {
      await Promise.resolve(
        onReassignDocumentSite({
          documentId: id,
          targetSiteId: site.id,
          targetSiteName: site.name,
        })
      );
    }
    showToast(
      docIds.length === 1
        ? `Przypisano ${entryById.get(docIds[0])?.rec.dokument.numer ?? ''} → ${site.name}`
        : `Przypisano ${docIds.length} dokumentów → ${site.name}`
    );
    setSelectedIds(new Set());
    setBatchSiteOpen(false);
  };

  const handleBatchDelete = (docIds: string[]) => {
    if (!onDeleteDocument || docIds.length === 0) return;
    const msg =
      docIds.length === 1
        ? `Usunąć dokument ${entryById.get(docIds[0])?.rec.dokument.numer ?? ''}?`
        : `Usunąć ${docIds.length} zaznaczonych dokumentów?`;
    if (!window.confirm(msg)) return;
    for (const id of docIds) {
      onDeleteDocument(id);
    }
    setSelectedIds(new Set());
    showToast(docIds.length === 1 ? 'Usunięto dokument' : `Usunięto ${docIds.length} dokumentów`);
  };

  // Drag & Drop handlers
  const handleRowDragStart = (e: React.DragEvent, docId: string) => {
    const ids = resolveTargetIds(docId);
    setDraggingDocIds(ids);
    e.dataTransfer.setData('text/plain', ids.join(','));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleRowDragEnd = () => {
    setDraggingDocIds([]);
    setDragOverTarget(null);
  };

  const handleDropOnSite = (e: React.DragEvent, siteName: string) => {
    e.preventDefault();
    setDragOverTarget(null);
    const site = constructionSites.find((s) => s.name === siteName);
    if (!site || !onReassignDocumentSite) return;
    const raw = e.dataTransfer.getData('text/plain');
    const ids = draggingDocIds.length > 0 ? draggingDocIds : raw ? raw.split(',').filter(Boolean) : [];
    if (ids.length > 0) {
      void handleBatchReassignSite(ids, site);
    }
    setDraggingDocIds([]);
  };

  const handleDropOnAccounting = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    if (!permissions.canSendToAccountingReview) return;
    const raw = e.dataTransfer.getData('text/plain');
    const ids = draggingDocIds.length > 0 ? draggingDocIds : raw ? raw.split(',').filter(Boolean) : [];
    if (ids.length > 0) {
      handleBatchSendToAccounting(ids);
    }
    setDraggingDocIds([]);
  };

  const queueFolders: Array<{
    id: ExplorerFolderFilter;
    label: string;
    count: number;
    dot: string;
    droppable?: boolean;
  }> = [
    { id: 'UNSETTLED', label: 'Do obróbki / niespięte', count: folderCounts.UNSETTLED, dot: 'bg-orange-500' },
    { id: 'SETTLED', label: 'Rozliczone / spięte', count: folderCounts.SETTLED, dot: 'bg-emerald-600' },
    {
      id: 'BIURO_REVIEW',
      label: 'Do księgowej / Biura',
      count: folderCounts.BIURO_REVIEW,
      dot: 'bg-amber-500',
      droppable: permissions.canSendToAccountingReview,
    },
  ];

  const activeAdvancedFilterCount = [
    monthFilter !== 'ALL',
    docTypeFilter !== 'ALL',
    sourceFilter !== 'ALL',
    settlementFilter !== 'ALL',
    groupBy !== 'NONE',
  ].filter(Boolean).length;

  // Quick Look / Drawer navigation helpers
  const quickLookIdx = quickLookDocId
    ? filteredList.findIndex((x) => x.rec.meta.documentId === quickLookDocId)
    : -1;
  const quickLookEntry =
    quickLookDocId ? entryById.get(quickLookDocId) ?? null : null;

  const drawerIdx = drawerDocId
    ? filteredList.findIndex((x) => x.rec.meta.documentId === drawerDocId)
    : -1;
  const drawerEntry = drawerDocId ? entryById.get(drawerDocId) ?? null : null;

  const navigateRelative = (
    currentId: string | null,
    delta: number,
    setter: (id: string | null) => void
  ) => {
    if (!currentId || filteredList.length === 0) return;
    const idx = filteredList.findIndex((x) => x.rec.meta.documentId === currentId);
    if (idx < 0) return;
    const nextIdx = (idx + delta + filteredList.length) % filteredList.length;
    const nextId = filteredList[nextIdx].rec.meta.documentId;
    setter(nextId);
    setFocusedDocId(nextId);
  };

  return (
    <div
      className={`relative rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col lg:flex-row ${
        embedded ? 'min-h-[620px] lg:h-[calc(100vh-165px)]' : 'min-h-[680px] lg:h-[calc(100vh-130px)]'
      }`}
    >
      {/* ================================================================= */}
      {/* LEWY PANEL Z ZAKŁADKAMI: OBIEG | BUDOWY | FIRMY (ZERO SCROLLA)    */}
      {/* ================================================================= */}
      {sidebarOpen ? (
        <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 flex flex-col min-h-0">
          {/* Header + 3 instant tabs */}
          <div className="shrink-0 px-2.5 pt-2.5 pb-2 border-b border-slate-200 space-y-2 bg-slate-50">
            <div className="flex items-center justify-between gap-1">
              <div className="grid grid-cols-3 gap-0.5 bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-bold flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('folders');
                    setSidebarSearch('');
                  }}
                  onDragEnter={() => setSidebarTab('folders')}
                  className={`py-1 px-1.5 rounded-md transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                    sidebarTab === 'folders'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FolderKanban className="w-3 h-3 shrink-0" />
                  <span>Obieg</span>
                  {activeFolder !== 'ALL' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('sites');
                    setSidebarSearch('');
                  }}
                  onDragEnter={() => setSidebarTab('sites')}
                  className={`py-1 px-1.5 rounded-md transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                    sidebarTab === 'sites'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <HardHat className="w-3 h-3 shrink-0" />
                  <span>Budowy</span>
                  {selectedSite !== 'ALL' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('contractors');
                    setSidebarSearch('');
                  }}
                  className={`py-1 px-1.5 rounded-md transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                    sidebarTab === 'contractors'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-3 h-3 shrink-0" />
                  <span>Firmy</span>
                  {selectedContractorKey !== 'ALL' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer shrink-0"
                title="Zwiń lewy panel"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {(sidebarTab === 'sites' || sidebarTab === 'contractors') && (
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder={sidebarTab === 'sites' ? 'Filtruj budowy...' : 'Szukaj kontrahenta...'}
                  className="w-full pl-7 pr-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            )}

            {sidebarTab === 'contractors' && (
              <div className="grid grid-cols-3 gap-0.5 bg-slate-200/70 p-0.5 rounded-lg text-[10px] font-semibold">
                {(['ALL', 'DOSTAWCA', 'PODWYKONAWCA'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setContractorTypeFilter(t)}
                    className={`py-1 rounded-md cursor-pointer ${
                      contractorTypeFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t === 'ALL' ? 'Wszyscy' : t === 'DOSTAWCA' ? 'Dost.' : 'Podw.'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Active sidebar tab body — fills remaining sidebar height cleanly */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 text-xs">
            {sidebarTab === 'folders' && (
              <div className="space-y-3">
                {/* Wspólny przegląd wszystkich 3 szuflad */}
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceMode('all');
                    setAllDrawerFilter('ALL');
                    setSelectedSite('ALL');
                    setSelectedContractorKey('ALL');
                    void loadSiteDossiers();
                  }}
                  className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition cursor-pointer ${
                    workspaceMode === 'all' && selectedSite === 'ALL' && selectedContractorKey === 'ALL'
                      ? 'bg-slate-900 text-white font-bold shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 font-semibold'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        workspaceMode === 'all' ? 'bg-white' : 'bg-slate-500'
                      }`}
                    />
                    <span className="truncate">Wszystkie</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                    {folderCounts.ALL + groupedContracts.length + knowledgeEntries.length}
                  </span>
                </button>

                {/* SZUFLADA 1 — Koszty i rozliczenia */}
                <div className="space-y-0.5">
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-blue-800/80 flex items-center justify-between">
                    <span>Szuflada 1 · Koszty</span>
                    <span className="font-mono text-blue-700">{folderCounts.ALL}</span>
                  </div>
                  {queueFolders.map((f) => {
                    const isActive =
                      workspaceMode === 'documents' &&
                      activeFolder === f.id &&
                      selectedSite === 'ALL' &&
                      selectedContractorKey === 'ALL';
                    const isDropOver = f.droppable && dragOverTarget === `folder:${f.id}`;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setWorkspaceMode('documents');
                          setActiveFolder(f.id);
                          setQuickChip('ALL');
                          setSelectedSite('ALL');
                          setSelectedContractorKey('ALL');
                        }}
                        onDragOver={
                          f.droppable
                            ? (e) => {
                                e.preventDefault();
                                setDragOverTarget(`folder:${f.id}`);
                              }
                            : undefined
                        }
                        onDragLeave={f.droppable ? () => setDragOverTarget(null) : undefined}
                        onDrop={f.droppable ? handleDropOnAccounting : undefined}
                        className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition cursor-pointer ${
                          isDropOver
                            ? 'bg-amber-100 ring-2 ring-amber-500 text-amber-950 font-bold'
                            : isActive
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-700 hover:bg-slate-200/60'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isActive && !isDropOver ? 'bg-white' : f.dot
                            }`}
                          />
                          <span className="truncate">{f.label}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                          {f.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* SZUFLADA 2 — Umowy i protokoły */}
                <div className="space-y-1 pt-1 border-t border-slate-200/80">
                  <div className="px-2 pb-0.5 text-[10px] font-black uppercase tracking-wider text-amber-800/80">
                    Szuflada 2 · Umowy
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceMode('contracts');
                      setSelectedSite('ALL');
                      setSelectedContractorKey('ALL');
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer ${
                      workspaceMode === 'contracts'
                        ? 'bg-amber-500 text-white border-amber-600 font-bold shadow-xs'
                        : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-50 font-semibold'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <FileText
                        className={`w-3.5 h-3.5 shrink-0 ${
                          workspaceMode === 'contracts' ? 'text-white' : 'text-amber-600'
                        }`}
                      />
                      <span className="truncate">Umowy i protokoły</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                        workspaceMode === 'contracts'
                          ? 'bg-white/25 text-white'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {groupedContracts.length}
                    </span>
                  </button>
                </div>

                {/* SZUFLADA 3 — Wiedza i notatki */}
                <div className="space-y-1 pt-1 border-t border-slate-200/80">
                  <div className="px-2 pb-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-800/80">
                    Szuflada 3 · Wiedza
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceMode('knowledge');
                      setSelectedSite('ALL');
                      setSelectedContractorKey('ALL');
                      void loadSiteDossiers();
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer ${
                      workspaceMode === 'knowledge'
                        ? 'bg-emerald-600 text-white border-emerald-700 font-bold shadow-xs'
                        : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50 font-semibold'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <BookOpen
                        className={`w-3.5 h-3.5 shrink-0 ${
                          workspaceMode === 'knowledge' ? 'text-white' : 'text-emerald-600'
                        }`}
                      />
                      <span className="truncate">Wiedza i notatki</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                        workspaceMode === 'knowledge'
                          ? 'bg-white/25 text-white'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {knowledgeEntries.length}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {sidebarTab === 'sites' && (
              <div className="space-y-0.5">
                {draggingDocIds.length > 0 && onReassignDocumentSite && (
                  <div className="px-2 py-1 text-[10px] font-bold text-blue-700 bg-blue-50 rounded-md mb-1">
                    Upuść dokument na wybraną budowę
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSite('ALL')}
                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                    selectedSite === 'ALL'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <span>Wszystkie budowy</span>
                  <span className="font-mono text-[10px] opacity-80">{enrichedRecords.length}</span>
                </button>
                {siteGroups
                  .filter((s) =>
                    !sidebarSearch.trim()
                      ? true
                      : s.name.toLowerCase().includes(sidebarSearch.trim().toLowerCase())
                  )
                  .map((s) => {
                    const isDropTarget = Boolean(s.id && onReassignDocumentSite);
                    const isDropOver = isDropTarget && dragOverTarget === `site:${s.name}`;
                    return (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => {
                          setSelectedSite(selectedSite === s.name ? 'ALL' : s.name);
                          setActiveFolder('ALL');
                        }}
                        onDragOver={
                          isDropTarget
                            ? (e) => {
                                e.preventDefault();
                                setDragOverTarget(`site:${s.name}`);
                              }
                            : undefined
                        }
                        onDragLeave={isDropTarget ? () => setDragOverTarget(null) : undefined}
                        onDrop={isDropTarget ? (e) => handleDropOnSite(e, s.name) : undefined}
                        className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                          isDropOver
                            ? 'bg-emerald-100 ring-2 ring-emerald-600 text-emerald-950 font-bold'
                            : selectedSite === s.name
                              ? 'bg-slate-900 text-white font-semibold'
                              : 'text-slate-700 hover:bg-slate-200/60'
                        }`}
                      >
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono text-[10px] tabular-nums opacity-80 shrink-0">
                          {s.count}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}

            {sidebarTab === 'contractors' && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedContractorKey('ALL')}
                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                    selectedContractorKey === 'ALL'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <span>Wszyscy kontrahenci</span>
                  <span className="font-mono text-[10px] opacity-80">{contractorGroups.length}</span>
                </button>
                {contractorGroups
                  .filter((g) => {
                    if (contractorTypeFilter === 'PODWYKONAWCA') return g.role !== 'DOSTAWCA_MATERIALOW';
                    if (contractorTypeFilter === 'DOSTAWCA') return g.role !== 'PODWYKONAWCA_USLUG';
                    return true;
                  })
                  .filter((g) =>
                    !sidebarSearch.trim()
                      ? true
                      : g.name.toLowerCase().includes(sidebarSearch.trim().toLowerCase())
                  )
                  .map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => {
                        setSelectedContractorKey(selectedContractorKey === g.key ? 'ALL' : g.key);
                        setActiveFolder('ALL');
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                        selectedContractorKey === g.key
                          ? 'bg-slate-900 text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-200/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate">{g.name}</span>
                        <span className="font-mono text-[10px] opacity-75 shrink-0">
                          {g.recs.length}
                        </span>
                      </div>
                      <div className="text-[10px] opacity-70 truncate">
                        {getContractorRoleBadge(g.role).label} · {fmtMoney(g.totalGross)} zł
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </aside>
      ) : (
        <div className="shrink-0 border-r border-slate-200 bg-slate-50 p-1.5 flex lg:flex-col items-center">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
            title="Rozwiń kolumnę folderów i budów"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* GŁÓWNY OBSZAR: JEDNO ZUNIFIKOWANE CENTRUM (DOK / MATERIAŁY / PODP)*/}
      {/* ================================================================= */}
      <section className="flex-1 min-w-0 flex flex-col min-h-0 bg-white relative">
        {/* Pasek trybów głównych: Dokumenty | Materiały i ceny | Podpisy ze skanów */}
        <div className="shrink-0 px-3 pt-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setWorkspaceMode('documents')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-b-2 transition cursor-pointer ${
                workspaceMode === 'documents'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Dokumenty
              <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                {filteredList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceMode('materials')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-b-2 transition cursor-pointer ${
                workspaceMode === 'materials'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <PackageSearch className="w-3.5 h-3.5" />
              Materiały i ceny
              <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                {materialCatalogRows.length}
              </span>
            </button>

            {renderSignaturesPanel && (
              <button
                type="button"
                onClick={() => setWorkspaceMode('signatures')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-b-2 transition cursor-pointer ${
                  workspaceMode === 'signatures'
                    ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                Podpisy ze skanów
                {pendingSignaturesCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-mono text-[10px] font-bold">
                    {pendingSignaturesCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <span className="hidden lg:inline text-[10px] text-slate-400 pb-1">
            Prawy klik = menu pliku · Spacja = podgląd skanu · Przeciągnij na budowę = przypisz
          </span>
        </div>

        {workspaceMode === 'contracts' && (() => {
          const q = contractSearch.trim().toLowerCase();
          const filteredDossiers = groupedContracts.filter((dos) => {
            const p = dos.primary;
            if (selectedSite !== 'ALL') {
              const sName = (p.budowa?.przypisanaBudowa || '').trim();
              if (selectedSite === 'UNASSIGNED') {
                if (sName) return false;
              } else if (sName !== selectedSite) {
                return false;
              }
            }
            if (selectedContractorKey !== 'ALL') {
              const nip = (p.dostawca?.nip || '').replace(/\D+/g, '');
              if (
                !selectedContractorKey.includes(nip) &&
                selectedContractorKey !== p.dostawca?.nazwa
              ) {
                return false;
              }
            }
            if (q) {
              const hay = [
                p.dokument.numer,
                p.dostawca.nazwa,
                p.dostawca.nip,
                p.budowa.przypisanaBudowa,
                p.streszczeniePl,
              ]
                .join(' ')
                .toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });

          const handleMergeDuplicates = async (dos: GroupedContractDossier) => {
            if (!getAuthToken || dos.duplicateRecords.length === 0) return;
            setDeletingContractId(dos.primary.meta.documentId);
            try {
              const token = await getAuthToken();
              // Inherit best scan onto primary before deleting duplicates
              if (!dos.primary.meta.storagePath && dos.effectiveStoragePath) {
                const mergedPrimary: ContextDocumentRecord = {
                  ...dos.primary,
                  meta: { ...dos.primary.meta, storagePath: dos.effectiveStoragePath },
                };
                await fetch('/api/fintable/os/context-documents', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                  },
                  body: JSON.stringify({ action: 'UPDATE_RECORD', record: mergedPrimary }),
                });
                setContractOverrides((prev) => ({ ...prev, [mergedPrimary.meta.documentId]: mergedPrimary }));
              }
              const deletedIds: string[] = [];
              for (const dup of dos.duplicateRecords) {
                const r = await fetch('/api/fintable/os/context-documents', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                  },
                  body: JSON.stringify({ action: 'DELETE', documentId: dup.meta.documentId }),
                });
                if (r.ok) deletedIds.push(dup.meta.documentId);
              }
              if (deletedIds.length > 0) {
                setDeletedContractIds((prev) => {
                  const next = new Set(prev);
                  for (const id of deletedIds) next.add(id);
                  return next;
                });
                showToast(`Scalono umowę — usunięto ${deletedIds.length} starych kopii roboczych.`);
                window.dispatchEvent(new Event('pesam-acceptances-updated'));
              }
            } finally {
              setDeletingContractId(null);
            }
          };

          const handleDeleteSelectedContracts = async () => {
            if (!getAuthToken || selectedContractIds.size === 0) return;
            if (!window.confirm(`Usunąć zaznaczone umowy wraz z ich duplikatami (${selectedContractIds.size} teczek)?`)) return;
            const idsToDelete: string[] = [];
            for (const dos of groupedContracts) {
              if (selectedContractIds.has(dos.primary.meta.documentId)) {
                idsToDelete.push(dos.primary.meta.documentId);
                for (const d of dos.duplicateRecords) idsToDelete.push(d.meta.documentId);
              }
            }
            const token = await getAuthToken();
            const deleted: string[] = [];
            for (const id of idsToDelete) {
              const r = await fetch('/api/fintable/os/context-documents', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ action: 'DELETE', documentId: id }),
              });
              if (r.ok) deleted.push(id);
            }
            if (deleted.length > 0) {
              setDeletedContractIds((prev) => {
                const next = new Set(prev);
                for (const id of deleted) next.add(id);
                return next;
              });
              setSelectedContractIds(new Set());
              showToast(`Usunięto ${deleted.length} rekordów umów.`);
              window.dispatchEvent(new Event('pesam-acceptances-updated'));
            }
          };

          return (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-3 py-2.5 border-b border-slate-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contractSearch}
                    onChange={(e) => setContractSearch(e.target.value)}
                    placeholder="Szukaj umowy, wykonawcy, NIP, budowy..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedContractIds.size > 0 && getAuthToken && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSelectedContracts()}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Usuń zaznaczone ({selectedContractIds.size})
                    </button>
                  )}
                  <span className="text-[11px] font-bold text-amber-950 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-full">
                    {filteredDossiers.length} {filteredDossiers.length === 1 ? 'teczka umowy' : 'teczek umów'}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs">
                {filteredDossiers.length === 0 ? (
                  <div className="py-16 text-center text-slate-500 space-y-1">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                    <div>Brak umów, aneksów ani protokołów spełniających wybrane filtry.</div>
                  </div>
                ) : (
                  filteredDossiers.map((dos) => {
                    const ctx = dos.primary;
                    const blanks = normalizeContractBlankFields(ctx);
                    const filledCount = blanks.filter((b) => Boolean(b.value && b.value.trim())).length;
                    const pct = blanks.length > 0 ? Math.round((filledCount / blanks.length) * 100) : 100;
                    const pol = getContractProtocolPolicy(ctx);
                    const isChecked = selectedContractIds.has(ctx.meta.documentId);
                    const isBusy = deletingContractId === ctx.meta.documentId;

                    // Live execution progress computed from real invoices matching NIP (or seller name fallback) + site
                    const ctxNipDigits = String(ctx.dostawca.nip || '').replace(/\D/g, '');
                    const hasValidCtxNip = ctxNipDigits.length === 10;
                    const normalizeSellerForMatch = (raw: string): string =>
                      raw
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .replace(/[^a-z0-9]+/g, ' ')
                        .trim();
                    const ctxSellerNorm = normalizeSellerForMatch(String(ctx.dostawca.nazwa || ''));
                    const hasValidCtxSeller =
                      ctxSellerNorm.length >= 3 &&
                      ctxSellerNorm !== 'brak' &&
                      ctxSellerNorm !== 'nieznany' &&
                      ctxSellerNorm !== 'nieznany sprzedawca';
                    const ctxSiteNorm = String(ctx.budowa.przypisanaBudowa || '').trim().toLowerCase();
                    const totalContractQty = (ctx.tabelaPozycjiUmownych ?? []).reduce(
                      (sum, it) => sum + (typeof it.ilosc === 'number' && Number.isFinite(it.ilosc) ? it.ilosc : 0),
                      0
                    );
                    const contractUnit =
                      (ctx.tabelaPozycjiUmownych ?? []).find((it) => typeof it.jm === 'string' && it.jm.trim())?.jm?.trim() ||
                      'j.';
                    const matchedInvoices = records.filter((rec) => {
                      const t = rec.dokument?.typ;
                      if (t !== 'FAKTURA_VAT' && t !== 'FAKTURA_ZALICZKOWA') return false;
                      const recNip = String(rec.dostawca?.nip || '').replace(/\D/g, '');
                      const recSite = String(rec.polaDodatkowe?.przypisanaBudowa || '').trim().toLowerCase();
                      if (ctxSiteNorm && recSite && recSite !== ctxSiteNorm) return false;
                      if (hasValidCtxNip) {
                        return recNip === ctxNipDigits;
                      }
                      if (!hasValidCtxSeller) return false;
                      const recSellerNorm = normalizeSellerForMatch(String(rec.dostawca?.nazwa || ''));
                      if (!recSellerNorm || recSellerNorm.length < 3) return false;
                      return (
                        recSellerNorm === ctxSellerNorm ||
                        recSellerNorm.includes(ctxSellerNorm) ||
                        ctxSellerNorm.includes(recSellerNorm)
                      );
                    });
                    const invoicedNet = matchedInvoices.reduce(
                      (sum, inv) => sum + Number(inv.podsumowanie?.razemNetto ?? 0),
                      0
                    );
                    const invoicedQty = matchedInvoices.reduce(
                      (sum, inv) =>
                        sum +
                        extractLineDescriptors(inv, true).reduce(
                          (ls, line) =>
                            ls + (typeof line.quantity === 'number' && Number.isFinite(line.quantity) ? line.quantity : 0),
                          0
                        ),
                      0
                    );
                    const contractLimitNet = ctx.warunkiFinansowe?.limitKwotyNetto ?? null;
                    const execPct =
                      totalContractQty > 0
                        ? Math.min(100, Math.round((invoicedQty / totalContractQty) * 100))
                        : contractLimitNet && contractLimitNet > 0
                          ? Math.min(100, Math.round((invoicedNet / contractLimitNet) * 100))
                          : 0;

                    return (
                      <div
                        key={dos.groupKey}
                        className={`rounded-2xl border bg-white p-3.5 space-y-2.5 transition shadow-2xs ${
                          isChecked ? 'border-amber-500 ring-2 ring-amber-400/30' : 'border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedContractIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(ctx.meta.documentId)) next.delete(ctx.meta.documentId);
                                  else next.add(ctx.meta.documentId);
                                  return next;
                                })
                              }
                              className="mt-1 h-4 w-4 rounded border-slate-300 accent-amber-600 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-amber-400 text-amber-950 text-[10px] font-black">
                                  {ctx.dokument.typ}
                                </span>
                                <span className="text-sm font-black text-slate-900 truncate">
                                  {ctx.dokument.numer}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 text-[10px] font-bold">
                                  {ctx.budowa.przypisanaBudowa || 'Brak budowy'}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                    pol === 'NONE'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : pol === 'REQUIRED'
                                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                                        : 'bg-amber-50 text-amber-900 border-amber-200'
                                  }`}
                                >
                                  Protokół: {pol === 'NONE' ? 'niewymagany' : pol === 'REQUIRED' ? 'wymagany' : 'przypominaj'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600">
                                <strong className="text-slate-800">{ctx.dostawca.nazwa}</strong> · NIP: {ctx.dostawca.nip} · {ctx.dokument.dataWystawienia || '—'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setActiveComparatorDossier(dos)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-300" />
                              Otwórz Porównywarkę i Kreator
                            </button>
                            {getAuthToken && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (!window.confirm(`Usunąć umowę „${ctx.dokument.numer}” (${ctx.dostawca.nazwa})?`)) return;
                                  setDeletingContractId(ctx.meta.documentId);
                                  void (async () => {
                                    try {
                                      const token = await getAuthToken();
                                      const ids = [ctx.meta.documentId, ...dos.duplicateRecords.map((d) => d.meta.documentId)];
                                      for (const id of ids) {
                                        await fetch('/api/fintable/os/context-documents', {
                                          method: 'POST',
                                          headers: {
                                            'Content-Type': 'application/json',
                                            ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                          },
                                          body: JSON.stringify({ action: 'DELETE', documentId: id }),
                                        });
                                      }
                                      setDeletedContractIds((prev) => {
                                        const next = new Set(prev);
                                        for (const id of ids) next.add(id);
                                        return next;
                                      });
                                      window.dispatchEvent(new Event('pesam-acceptances-updated'));
                                    } finally {
                                      setDeletingContractId(null);
                                    }
                                  })();
                                }}
                                className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Usuń
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Progress + stages summary */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-600">
                              Zakres: <strong className="text-slate-900">{ctx.tabelaPozycjiUmownych?.length ?? 0} etapów/poz.</strong>
                            </span>
                            <span className="font-mono font-bold text-slate-900">
                              {contractLimitNet
                                ? `${contractLimitNet.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł netto`
                                : totalContractQty > 0
                                  ? `${totalContractQty.toLocaleString('pl-PL')} ${contractUnit}`
                                  : 'Do uzupełnienia'}
                            </span>
                          </div>

                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <span className="text-slate-600">
                                Uzupełnienie wzoru: {filledCount}/{blanks.length} pól
                              </span>
                              <span className={pct === 100 ? 'text-emerald-700' : 'text-amber-700'}>
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full rounded-full transition-all ${
                                  pct === 100 ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-bold gap-1">
                              <span className="text-indigo-900 truncate">
                                Realizacja z FV:{' '}
                                {totalContractQty > 0
                                  ? `${invoicedQty.toLocaleString('pl-PL')} / ${totalContractQty.toLocaleString('pl-PL')} ${contractUnit}`
                                  : `${matchedInvoices.length} FV`}
                              </span>
                              <span className="text-indigo-700 font-mono shrink-0">
                                {totalContractQty > 0 || (contractLimitNet && contractLimitNet > 0)
                                  ? `${execPct}%`
                                  : fmtMoney(invoicedNet)}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-indigo-200/70 overflow-hidden">
                              <div
                                style={{ width: `${execPct}%` }}
                                className={`h-full rounded-full transition-all ${
                                  execPct >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                                }`}
                              />
                            </div>
                            {matchedInvoices.length > 0 && (
                              <div className="text-[10px] text-indigo-800 font-mono">
                                Zafakturowano: {fmtMoney(invoicedNet)} ({matchedInvoices.length} FV)
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                          {typeof ctx.warunkiFinansowe?.terminPlatnosciDni === 'number' && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                              Termin płatności: {ctx.warunkiFinansowe.terminPlatnosciDni} dni
                            </span>
                          )}
                          {ctx.warunkiFinansowe?.kaucjaGwarancyjna && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-semibold text-amber-900">
                              Kaucja: {ctx.warunkiFinansowe.kaucjaGwarancyjna}
                            </span>
                          )}
                          {ctx.dokument.okresDo && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 font-semibold text-indigo-900">
                              Do: {ctx.dokument.okresDo}
                            </span>
                          )}
                          {(ctx.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 font-semibold text-rose-800">
                              Zobowiązań: {ctx.zobowiazaniaIAlertyDlaRozliczenia.length}
                            </span>
                          )}
                        </div>

                        {dos.relatedDocs.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                            <span className="font-bold text-slate-500">Podpięte:</span>
                            {dos.relatedDocs.map((rel) => (
                              <span
                                key={rel.meta.documentId}
                                className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-semibold text-slate-700"
                              >
                                {rel.dokument.typ}: {rel.dokument.numer}
                              </span>
                            ))}
                          </div>
                        )}

                        {dos.duplicateRecords.length > 0 && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-amber-950">
                              W bazie wykryto <strong>{dos.duplicateRecords.length}</strong>{' '}
                              {dos.duplicateRecords.length === 1 ? 'starszą kopię roboczą' : 'starszych kopii roboczych'} tej samej umowy.
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMergeDuplicates(dos)}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? 'Scalam…' : `Scal i usuń duplikaty (${dos.duplicateRecords.length})`}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
        {workspaceMode === 'knowledge' && (() => {
          const q = knowledgeSearch.trim().toLowerCase();
          const sitesList = Array.from(new Set(knowledgeEntries.map((item) => item.siteName))).sort((a, b) =>
            a.localeCompare(b, 'pl')
          );
          const filtered = knowledgeEntries.filter((item) => {
            if (knowledgeSiteFilter !== 'ALL' && item.siteName !== knowledgeSiteFilter) return false;
            if (!q) return true;
            const fieldsStr = Object.entries(item.entry.extractedFields || {})
              .map(([k, v]) => `${k} ${v ?? ''}`)
              .join(' ');
            const hay = `${item.siteName} ${item.sectionLabel} ${item.taxonomyKey} ${item.entry.title} ${item.entry.summary} ${item.entry.klasyfikacjaBramkarza?.categoryLabel || ''} ${fieldsStr}`.toLowerCase();
            return hay.includes(q);
          });

          return (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-3 py-2.5 border-b border-emerald-200 bg-emerald-50/60 flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={knowledgeSearch}
                    onChange={(e) => setKnowledgeSearch(e.target.value)}
                    placeholder="Szukaj reklamacji, maili z negocjacji, notatek, budowy..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadSiteDossiers()}
                  disabled={loadingDossiers}
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-[11px] font-bold text-emerald-900 cursor-pointer disabled:opacity-60"
                >
                  {loadingDossiers ? 'Odświeżam...' : 'Odśwież'}
                </button>
                <span className="text-[11px] font-bold text-emerald-900 px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-200">
                  {filtered.length} {filtered.length === 1 ? 'wpis w teczkach' : 'wpisów w teczkach'}
                </span>
              </div>

              {sitesList.length > 1 && (
                <div className="shrink-0 px-3 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setKnowledgeSiteFilter('ALL')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      knowledgeSiteFilter === 'ALL'
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Wszystkie budowy
                  </button>
                  {sitesList.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setKnowledgeSiteFilter(s)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        knowledgeSiteFilter === s
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 bg-slate-50/50">
                {loadingDossiers && knowledgeEntries.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                    <div>Ładowanie teczek wiedzy budów...</div>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500 space-y-2">
                    <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                    <div className="font-semibold text-slate-700">
                      Brak wpisów Szuflady 3 (wiedza i notatki)
                    </div>
                    <div>
                      Wgraj maila z negocjacji, reklamację dostawy lub notatkę — Bramkarz zapisze ją tutaj oraz w Teczce Budowy (bez księgowania kosztu).
                    </div>
                  </div>
                ) : (
                  filtered.map(({ siteName, taxonomyKey, sectionLabel, entry }) => {
                    const gk = entry.klasyfikacjaBramkarza;
                    const fields = Object.entries(entry.extractedFields || {}).filter(
                      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ''
                    );
                    const dateLabel = entry.createdAtIso
                      ? entry.createdAtIso.slice(0, 16).replace('T', ' ')
                      : '—';

                    return (
                      <div
                        key={`${siteName}_${taxonomyKey}_${entry.id}`}
                        className="rounded-2xl border border-emerald-200 bg-white p-3.5 space-y-2.5 shadow-2xs hover:border-emerald-300 transition"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                                {gk?.categoryLabel || sectionLabel}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 text-[10px] font-bold">
                                {siteName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono">
                                {taxonomyKey}
                              </span>
                              {gk && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKnowledgeConfidenceModal({
                                      documentNumber: entry.title,
                                      classification: gk,
                                    })
                                  }
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition ${
                                    gk.confidence >= 80
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                                  }`}
                                >
                                  {Math.round(gk.confidence)}%
                                </button>
                              )}
                            </div>
                            <div className="text-sm font-black text-slate-900">{entry.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {dateLabel} · {entry.createdBy || entry.source} · dokument niekosztowy
                            </div>
                          </div>
                        </div>

                        {entry.summary && (
                          <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                            {entry.summary}
                          </div>
                        )}

                        {fields.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                            {fields.map(([k, v]) => (
                              <div
                                key={k}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="text-[10px] font-mono text-slate-500 truncate">{k}</div>
                                <div className="font-semibold text-slate-900 break-words">{String(v)}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {workspaceMode === 'materials' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-3 py-2.5 border-b border-slate-200 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  placeholder="Szukaj materiału, worków, GTIN, kategorii, dostawcy..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <span className="text-[11px] text-slate-500 shrink-0">
                Pozycji: <strong className="text-slate-900">{materialCatalogRows.length}</strong>
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
              {materialCatalogRows.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Brak materiałów spełniających wybrane filtry.
                </div>
              ) : (
                materialCatalogRows.slice(0, 200).map((row) => (
                  <div
                    key={row.key}
                    onClick={() => {
                      setFocusedDocId(row.documentId);
                      setDrawerTab('items');
                      setDrawerDocId(row.documentId);
                    }}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{row.name}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {row.docNo} · {row.siteLabel}
                        {row.gtin ? ` · GTIN ${row.gtin}` : ''}
                        {row.cat ? ` · ${row.cat}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold tabular-nums text-slate-900">
                        {fmtMoney(row.gross)} zł
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDocumentInWorkspace(row.documentId, row.lp);
                        }}
                        className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Fiszki
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {workspaceMode === 'signatures' && renderSignaturesPanel && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3">{renderSignaturesPanel()}</div>
        )}

        {workspaceMode === 'all' && (() => {
          const q = allSearch.trim().toLowerCase();
          type UnifiedRow =
            | {
                kind: 'S1';
                id: string;
                sortDate: string;
                item: (typeof enrichedRecords)[number];
              }
            | {
                kind: 'S2';
                id: string;
                sortDate: string;
                dossier: GroupedContractDossier;
              }
            | {
                kind: 'S3';
                id: string;
                sortDate: string;
                knowledge: (typeof knowledgeEntries)[number];
              };

          const normalizeSortDate = (raw?: string | null): string => {
            const key = resolveDocumentDateKey(raw || '');
            if (key) return key;
            const s = String(raw || '').trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
            return '';
          };
          const allRows: UnifiedRow[] = [];
          if (allDrawerFilter === 'ALL' || allDrawerFilter === 'S1') {
            for (const it of enrichedRecords) {
              if (q) {
                const hay = `${it.rec.dokument.numer} ${it.rec.dostawca.nazwa} ${it.siteLabel} ${it.summary} ${it.rec.dokument.typ}`.toLowerCase();
                if (!hay.includes(q)) continue;
              }
              allRows.push({
                kind: 'S1',
                id: `s1_${it.rec.meta.documentId}`,
                sortDate: normalizeSortDate(it.rec.dokument.dataWystawienia) || normalizeSortDate(it.rec.meta.processedAtIso),
                item: it,
              });
            }
          }
          if (allDrawerFilter === 'ALL' || allDrawerFilter === 'S2') {
            for (const dos of groupedContracts) {
              const ctx = dos.primary;
              if (q) {
                const hay = `${ctx.dokument.numer} ${ctx.dostawca.nazwa} ${ctx.budowa.przypisanaBudowa || ''} ${ctx.dokument.typ}`.toLowerCase();
                if (!hay.includes(q)) continue;
              }
              allRows.push({
                kind: 'S2',
                id: `s2_${dos.groupKey}`,
                sortDate: normalizeSortDate(ctx.dokument.dataWystawienia) || normalizeSortDate(ctx.meta.processedAtIso),
                dossier: dos,
              });
            }
          }
          if (allDrawerFilter === 'ALL' || allDrawerFilter === 'S3') {
            for (const k of knowledgeEntries) {
              if (q) {
                const hay = `${k.siteName} ${k.sectionLabel} ${k.entry.title} ${k.entry.summary} ${k.entry.klasyfikacjaBramkarza?.categoryLabel || ''}`.toLowerCase();
                if (!hay.includes(q)) continue;
              }
              allRows.push({
                kind: 'S3',
                id: `s3_${k.siteName}_${k.taxonomyKey}_${k.entry.id}`,
                sortDate: normalizeSortDate(k.entry.createdAtIso),
                knowledge: k,
              });
            }
          }
          allRows.sort((a, b) => b.sortDate.localeCompare(a.sortDate));

          return (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-3 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={allSearch}
                    onChange={(e) => setAllSearch(e.target.value)}
                    placeholder="Szukaj we wszystkich 3 szufladach (faktury, WZ, umowy, reklamacje, maile)..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { id: 'ALL', label: `Wszystkie (${folderCounts.ALL + groupedContracts.length + knowledgeEntries.length})`, active: 'bg-slate-900 text-white border-slate-900' },
                      { id: 'S1', label: `S1 Koszty (${folderCounts.ALL})`, active: 'bg-blue-600 text-white border-blue-600' },
                      { id: 'S2', label: `S2 Umowy (${groupedContracts.length})`, active: 'bg-amber-500 text-white border-amber-500' },
                      { id: 'S3', label: `S3 Wiedza (${knowledgeEntries.length})`, active: 'bg-emerald-600 text-white border-emerald-600' },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setAllDrawerFilter(chip.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        allDrawerFilter === chip.id
                          ? chip.active
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Column header matching Szuflada 1 table */}
              <div className="shrink-0 px-3 py-1.5 border-b border-slate-200 bg-slate-50 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <div className="md:col-span-4">Dokument i dostawca</div>
                <div className="md:col-span-2">Budowa</div>
                <div className="md:col-span-2 md:text-right">Kwota i data</div>
                <div className="md:col-span-2">Obieg i kontrolki</div>
                <div className="md:col-span-2 md:text-right">Szybkie akcje</div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 bg-white">
                {allRows.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500">
                    Brak dokumentów spełniających wybrane kryteria.
                  </div>
                ) : (
                  allRows.map((row) => {
                    if (row.kind === 'S1') {
                      const it = row.item;
                      const docId = it.rec.meta.documentId;
                      return (
                        <div
                          key={row.id}
                          onClick={() => {
                            setFocusedDocId(docId);
                            setDrawerDocId(docId);
                          }}
                          className="px-3 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center hover:bg-blue-50/40 cursor-pointer transition"
                        >
                          <div className="md:col-span-4 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-black">
                                S1
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                                {it.rec.dokument.typ === 'FAKTURA_VAT' ? 'FV' : it.rec.dokument.typ}
                              </span>
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {it.rec.dokument.numer}
                              </span>
                              {it.series && (
                                <span className="px-1 py-0.2 rounded bg-slate-100 border border-slate-200 font-mono text-[9px] font-semibold text-slate-600">
                                  {it.series}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate mt-0.5">
                              {it.rec.dostawca.nazwa}
                            </div>
                          </div>
                          <div className="md:col-span-2 min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium max-w-full truncate">
                              <HardHat className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{it.siteLabel}</span>
                            </span>
                          </div>
                          <div className="md:col-span-2 md:text-right">
                            <div className="text-xs font-mono font-bold tabular-nums text-slate-900">
                              {fmtMoney(it.rec.podsumowanie.razemBrutto ?? 0)} zł
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {row.sortDate || it.rec.dokument.dataWystawienia || '—'}
                            </div>
                          </div>
                          <div className="md:col-span-2 flex flex-wrap items-center gap-1">
                            {renderStatusIcons({
                              gatekeeper: it.rec.meta.klasyfikacjaBramkarza ?? null,
                              onClickGatekeeper: it.rec.meta.klasyfikacjaBramkarza
                                ? () => setGatekeeperInfoRecord(it.rec)
                                : undefined,
                              mathVerified: it.mathVerified,
                              mathTitle: it.rec.audytMatematyczny.podsumowanie,
                              signatureState: it.origin.isSigned
                                ? 'SIGNED'
                                : it.sigStatus.status === 'REQUIRED_MISSING'
                                  ? 'MISSING'
                                  : 'NOT_REQUIRED',
                              signatureTitle: `Podpis: ${it.origin.shortLabel}`,
                              linkState:
                                it.rec.stanRozliczenia?.status === 'ROZLICZONA' ||
                                (it.rec.stanRozliczenia?.powiazaneDokumenty?.length ?? 0) > 0 ||
                                docApprovalMap.get(it.rec.meta.documentId)?.biuro === 'SIGNED'
                                  ? 'LINKED'
                                  : it.rec.dokument.typ === 'WZ'
                                    ? 'OPEN_WZ'
                                    : 'NA',
                              alertTitle: it.hasOpenDispute
                                ? 'Otwarty spór / uwaga'
                                : it.shortage.hasShortage
                                  ? 'Wykryto brak ilościowy'
                                  : null,
                              approval: docApprovalMap.get(it.rec.meta.documentId) ?? null,
                            })}
                          </div>
                          <div
                            className="md:col-span-2 flex items-center md:justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedDocId(docId);
                                setQuickLookDocId(docId);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
                              title="Szybki podgląd skanu"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {!it.origin.isSigned &&
                              it.sigStatus.status === 'REQUIRED_MISSING' &&
                              permissions.canSignDocuments && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSignDocument(docId, activeOperator.name);
                                    showToast(`Podpisano dokument ${it.rec.dokument.numer}`);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Podpisz
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    }
                    if (row.kind === 'S2') {
                      const ctx = row.dossier.primary;
                      return (
                        <div
                          key={row.id}
                          onClick={() => setActiveComparatorDossier(row.dossier)}
                          className="px-3 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center hover:bg-amber-50/50 cursor-pointer transition"
                        >
                          <div className="md:col-span-4 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black">
                                S2
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold">
                                {ctx.dokument.typ}
                              </span>
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {ctx.dokument.numer}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 truncate mt-0.5">
                              {ctx.dostawca.nazwa}
                            </div>
                          </div>
                          <div className="md:col-span-2 min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-medium max-w-full truncate">
                              <HardHat className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="truncate">{ctx.budowa.przypisanaBudowa || 'Brak budowy'}</span>
                            </span>
                          </div>
                          <div className="md:col-span-2 md:text-right">
                            <div className="text-[10px] font-semibold text-amber-800">Niekosztowy</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {row.sortDate || ctx.dokument.dataWystawienia || '—'}
                            </div>
                          </div>
                          <div className="md:col-span-2 flex flex-wrap items-center gap-1">
                            {renderStatusIcons({
                              gatekeeper: ctx.meta.klasyfikacjaBramkarza ?? null,
                              onClickGatekeeper: ctx.meta.klasyfikacjaBramkarza
                                ? () =>
                                    setKnowledgeConfidenceModal({
                                      documentNumber: ctx.dokument.numer,
                                      classification: ctx.meta.klasyfikacjaBramkarza!,
                                    })
                                : undefined,
                              mathVerified: null,
                              signatureState: 'NA',
                              linkState: 'NA',
                            })}
                          </div>
                          <div className="md:col-span-2 flex items-center md:justify-end">
                            <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold">
                              Otwórz →
                            </span>
                          </div>
                        </div>
                      );
                    }
                    const k = row.knowledge;
                    const gk = k.entry.klasyfikacjaBramkarza;
                    return (
                      <div
                        key={row.id}
                        onClick={() => {
                          setWorkspaceMode('knowledge');
                          setKnowledgeSiteFilter(k.siteName);
                        }}
                        className="px-3 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center hover:bg-emerald-50/50 cursor-pointer transition"
                      >
                        <div className="md:col-span-4 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">
                              S3
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 text-[10px] font-bold truncate max-w-[210px]">
                              {gk?.categoryLabel || k.sectionLabel}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-800 truncate mt-0.5">
                            {k.entry.title}
                          </div>
                        </div>
                        <div className="md:col-span-2 min-w-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 text-[11px] font-medium max-w-full truncate">
                            <HardHat className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate">{k.siteName}</span>
                          </span>
                        </div>
                        <div className="md:col-span-2 md:text-right">
                          <div className="text-[10px] font-semibold text-emerald-800">Niekosztowy</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {row.sortDate || '—'}
                          </div>
                        </div>
                        <div className="md:col-span-2 flex flex-wrap items-center gap-1">
                          {renderStatusIcons({
                            gatekeeper: gk ?? null,
                            onClickGatekeeper: gk
                              ? () =>
                                  setKnowledgeConfidenceModal({
                                    documentNumber: k.entry.title,
                                    classification: gk,
                                  })
                              : undefined,
                            mathVerified: null,
                            signatureState: 'NA',
                            linkState: 'NA',
                          })}
                        </div>
                        <div className="md:col-span-2 flex items-center md:justify-end">
                          <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-bold">
                            Teczka →
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {workspaceMode === 'documents' && (
        <>
        {/* Jednoliniowy, lekki pasek wyszukiwania i szybkich filtrów */}
        <div className="shrink-0 px-3 py-2.5 border-b border-slate-200 space-y-2 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setSemanticHits(null);
                    setSemanticError(null);
                    setSemanticMode(null);
                  }
                }}
                placeholder="Szukaj nr WZ/FV, dostawcy, NIP, materiału..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {getAuthToken && (
              <button
                type="button"
                disabled={semanticLoading || searchQuery.trim().length < 3}
                onClick={() => {
                  void (async () => {
                    setSemanticLoading(true);
                    setSemanticError(null);
                    try {
                      const token = await getAuthToken();
                      if (!token) throw new Error('Zaloguj się, aby wyszukiwać po znaczeniu.');
                      const res = await fetch('/api/fintable/os/semantic-search', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                          query: searchQuery.trim(),
                          includeFinancial: true,
                          includeContext: true,
                          ...(selectedSite !== 'ALL' ? { siteName: selectedSite } : {}),
                        }),
                      });
                      const json = (await res.json()) as {
                        success?: boolean;
                        mode?: 'HYBRID' | 'LEXICAL';
                        hits?: SemanticSearchHit[];
                        error?: string;
                      };
                      if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się wyszukać po znaczeniu.');
                      }
                      setSemanticMode(json.mode ?? 'LEXICAL');
                      setSemanticHits(json.hits ?? []);
                    } catch (err) {
                      setSemanticError(
                        err instanceof Error ? err.message : 'Błąd wyszukiwania po znaczeniu.'
                      );
                    } finally {
                      setSemanticLoading(false);
                    }
                  })();
                }}
                title="Wyszukaj po znaczeniu w dokumentach WZ/FV oraz umowach"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                {semanticLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Po znaczeniu
              </button>
            )}

            {/* Quick status chips */}
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'ALL', label: 'Wszystkie', count: folderCounts.ALL },
                  { id: 'UNSIGNED', label: 'Do podpisu', count: folderCounts.UNSIGNED },
                  { id: 'OCR_CHECK', label: 'Sprawdź OCR', count: folderCounts.OCR_CHECK },
                  { id: 'OPEN_WZ', label: 'Bez FV', count: folderCounts.OPEN_WZ },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickChip(chip.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                    quickChip === chip.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
                </button>
              ))}
            </div>

            {/* Filters Popover trigger + CSV */}
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    activeAdvancedFilterCount > 0 || filtersOpen
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filtry
                  {activeAdvancedFilterCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-mono">
                      {activeAdvancedFilterCount}
                    </span>
                  )}
                </button>

                {filtersOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3 space-y-2.5 z-40 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Filtry i grupowanie</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMonthFilter('ALL');
                          setDocTypeFilter('ALL');
                          setSourceFilter('ALL');
                          setSettlementFilter('ALL');
                          setGroupBy('NONE');
                          setSelectedSite('ALL');
                          setSelectedContractorKey('ALL');
                          setQuickChip('ALL');
                        }}
                        className="text-[11px] text-blue-700 hover:underline font-semibold cursor-pointer"
                      >
                        Resetuj
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase text-slate-500">
                        Miesiąc
                      </label>
                      <select
                        value={monthFilter}
                        onChange={(e) => setMonthFilter(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="ALL">Wszystkie miesiące</option>
                        {availableMonths.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Typ
                        </label>
                        <select
                          value={docTypeFilter}
                          onChange={(e) => setDocTypeFilter(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="ALL">Wszystkie</option>
                          <option value="WZ">WZ</option>
                          <option value="FAKTURA_VAT">Faktura VAT</option>
                          <option value="FAKTURA_ZALICZKOWA">Zaliczkowa</option>
                          <option value="INNY">Rezerwacja / Inny</option>
                          <option value="PROFORMA">Proforma</option>
                          <option value="RACHUNEK">Rachunek</option>
                          <option value="PARAGON">Paragon</option>
                          <option value="KOREKTA">Korekta</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Źródło
                        </label>
                        <select
                          value={sourceFilter}
                          onChange={(e) => setSourceFilter(e.target.value as 'ALL' | 'ANDROID' | 'WEB')}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="ALL">Wszystkie</option>
                          <option value="ANDROID">Android</option>
                          <option value="WEB">Biuro (Web)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Rozliczenie
                        </label>
                        <select
                          value={settlementFilter}
                          onChange={(e) =>
                            setSettlementFilter(e.target.value as 'ALL' | 'OTWARTA' | 'ROZLICZONA')
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="ALL">Wszystkie</option>
                          <option value="OTWARTA">Otwarte</option>
                          <option value="ROZLICZONA">Rozliczone</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Grupuj wg
                        </label>
                        <select
                          value={groupBy}
                          onChange={(e) => setGroupBy(e.target.value as ExplorerGroupBy)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="NONE">Płaska lista</option>
                          <option value="SITE">Budów</option>
                          <option value="DOC_TYPE">Typów</option>
                          <option value="CONTRACTOR">Kontrahentów</option>
                          <option value="MONTH">Miesięcy</option>
                          <option value="WORKFLOW_STATUS">Statusu</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportFilteredCsv}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                title="Eksportuj przefiltrowaną listę do CSV"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          {semanticError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800 flex items-center justify-between gap-2">
              <span>{semanticError}</span>
              <button
                type="button"
                onClick={() => setSemanticError(null)}
                className="text-rose-600 hover:text-rose-900 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {semanticHits !== null && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 space-y-1.5 max-h-52 overflow-y-auto">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-indigo-950">
                  Wyniki po znaczeniu ({semanticHits.length} ·{' '}
                  {semanticMode === 'HYBRID' ? 'hybrydowe AI' : 'tekstowe PL'})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSemanticHits(null);
                    setSemanticMode(null);
                  }}
                  className="text-indigo-700 hover:text-indigo-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {semanticHits.length === 0 ? (
                <div className="text-[11px] text-slate-500 py-1">
                  Brak pasujących dokumentów lub umów.
                </div>
              ) : (
                semanticHits.map((hit) => (
                  <button
                    key={`${hit.kind}-${hit.documentId}`}
                    type="button"
                    onClick={() => {
                      if (hit.kind === 'FINANCIAL_DOC') {
                        setFocusedDocId(hit.documentId);
                        setDrawerTab('overview');
                        setDrawerDocId(hit.documentId);
                      } else {
                        const matched = groupedContracts.find(
                          (d) =>
                            d.primary.meta.documentId === hit.documentId ||
                            d.duplicateRecords.some((x) => x.meta.documentId === hit.documentId) ||
                            d.relatedDocs.some((x) => x.meta.documentId === hit.documentId)
                        );
                        setWorkspaceMode('contracts');
                        if (matched) setActiveComparatorDossier(matched);
                      }
                    }}
                    className="w-full text-left rounded-md border border-indigo-100 bg-white hover:bg-indigo-50 px-2.5 py-1.5 text-[11px] transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        {hit.docNumber} <span className="font-normal text-slate-500">· {hit.docType}</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {hit.kind === 'CONTEXT_DOC'
                          ? 'Umowa / Kontekst'
                          : `${Math.round(hit.combinedScore * 100)}%`}
                      </span>
                    </div>
                    <div className="text-slate-600 truncate">
                      {hit.supplierName} · {hit.siteName}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Micro hint strip */}
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                Dokumentów: <strong className="text-slate-900">{filteredList.length}</strong>
              </span>
              {(selectedSite !== 'ALL' || selectedContractorKey !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSite('ALL');
                    setSelectedContractorKey('ALL');
                  }}
                  className="text-blue-700 font-semibold hover:underline cursor-pointer"
                >
                  Wyczyść filtr ({selectedSite !== 'ALL' ? selectedSite : 'Kontrahent'})
                </button>
              )}
            </div>
            <span className="hidden md:inline text-[10px] text-slate-400">
              Prawy klik = menu pliku · Spacja = szybki podgląd · Przeciągnij na budowę = przypisz
            </span>
          </div>
        </div>

        {/* Column Header Bar */}
        <div className="shrink-0 px-3 py-1.5 bg-slate-50/90 border-b border-slate-200 hidden md:grid md:grid-cols-12 gap-2 items-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <div className="col-span-4 flex items-center gap-2">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAllFiltered}
              aria-label="Zaznacz wszystkie dokumenty"
              className="rounded border-slate-300 accent-blue-600 cursor-pointer"
            />
            <span>Dokument i dostawca</span>
          </div>
          <div className="col-span-2">Budowa</div>
          <div className="col-span-2 text-right">Kwota i data</div>
          <div className="col-span-2">Obieg i OCR</div>
          <div className="col-span-2 text-right">Szybkie akcje</div>
        </div>

        {/* File Rows */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 pb-16">
          {groupedContracts.length > 0 && (() => {
            const matchingCtxCount = groupedContracts.filter((dos) => {
              const p = dos.primary;
              if (selectedSite !== 'ALL') {
                const s = (p.budowa?.przypisanaBudowa || '').trim();
                if (selectedSite === 'UNASSIGNED') {
                  if (s) return false;
                } else if (s !== selectedSite) return false;
              }
              if (selectedContractorKey !== 'ALL') {
                const nip = (p.dostawca?.nip || '').replace(/\D+/g, '');
                if (!selectedContractorKey.includes(nip) && selectedContractorKey !== p.dostawca?.nazwa) return false;
              }
              return true;
            }).length;
            if (matchingCtxCount === 0) return null;
            return (
              <div className="px-3 py-2 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-amber-950 font-semibold">
                  W kartotece zapisano też <strong>{matchingCtxCount}</strong> {matchingCtxCount === 1 ? 'teczkę umowy / protokołu' : 'teczki umów / protokołów'} (dokumenty niekosztowe)
                </span>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('contracts')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
                >
                  Otwórz Umowy i protokoły →
                </button>
              </div>
            );
          })()}
          {filteredList.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <div>Brak dokumentów spełniających wybrane filtry.</div>
            </div>
          ) : (
            groupedList.map((group) => {
              const isCollapsed = Boolean(collapsedGroups[group.key]);
              return (
                <div key={group.key}>
                  {groupBy !== 'NONE' && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((p) => ({ ...p, [group.key]: !p[group.key] }))
                      }
                      className="w-full px-3 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-slate-800 hover:bg-slate-200/70 cursor-pointer sticky top-0 z-10"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">{group.label}</span>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">
                          ({group.items.length})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 shrink-0">
                        {fmtMoney(group.totalGross)} zł
                      </span>
                    </button>
                  )}

                  {!isCollapsed && (() => {
                    const normTxt = (v?: string | null) =>
                      String(v || '')
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    const digitsOnly = (v?: string | null) => String(v || '').replace(/\D+/g, '');

                    const byId = new Map(group.items.map((it) => [it.rec.meta.documentId, it]));
                    const idsByDocNum = new Map<string, string[]>();
                    for (const it of group.items) {
                      const numKey = String(it.rec.dokument.numer || '').trim().toUpperCase();
                      if (!numKey) continue;
                      const list = idsByDocNum.get(numKey) ?? [];
                      list.push(it.rec.meta.documentId);
                      idsByDocNum.set(numKey, list);
                    }
                    const fvItems = group.items.filter((it) => it.rec.dokument.typ === 'FAKTURA_VAT');
                    const fvIds = new Set(fvItems.map((it) => it.rec.meta.documentId));

                    const childDocIdsByFv = new Map<string, string[]>();
                    const nestedDocIds = new Set<string>();
                    const addChild = (fvId: string, childId: string) => {
                      if (fvId === childId || !byId.has(childId) || fvIds.has(childId)) return;
                      const list = childDocIdsByFv.get(fvId) ?? [];
                      if (!list.includes(childId)) {
                        list.push(childId);
                        childDocIdsByFv.set(fvId, list);
                        nestedDocIds.add(childId);
                      }
                    };

                    // 1) Powiązania z zatwierdzonych i roboczych raportów rozliczeniowych (FV ↔ WZ)
                    for (const rep of settlementReports) {
                      const repInvIds = (rep.meta?.invoiceIds ?? []).filter((id) => fvIds.has(id));
                      const repWzIds = (rep.meta?.wzIdsMatched ?? []).filter((id) => byId.has(id));
                      if (repInvIds.length === 0 || repWzIds.length === 0) continue;
                      const primaryFvId = repInvIds[0];
                      for (const wzId of repWzIds) {
                        addChild(primaryFvId, wzId);
                      }
                    }

                    for (const fv of fvItems) {
                      const fvId = fv.rec.meta.documentId;
                      for (const refId of fv.rec.stanRozliczenia?.powiazaneDokumentyIds ?? []) {
                        addChild(fvId, refId);
                      }
                      for (const ref of fv.rec.stanRozliczenia?.powiazaneDokumenty ?? []) {
                        addChild(fvId, ref);
                        const numKey = String(ref || '').trim().toUpperCase();
                        for (const matchedId of idsByDocNum.get(numKey) ?? []) {
                          addChild(fvId, matchedId);
                        }
                      }
                      // Dopinaj też WZ wymienione wprost na fakturze (powiazaneWz / doclingMarkdown) tego samego dostawcy
                      const fvNip = digitsOnly(fv.rec.dostawca?.nip);
                      const fvRefBlob = [
                        typeof fv.rec.polaDodatkowe?.powiazaneWz === 'string'
                          ? fv.rec.polaDodatkowe.powiazaneWz
                          : '',
                        fv.rec.doclingMarkdown || '',
                      ]
                        .join(' ')
                        .toUpperCase();
                      if (fvRefBlob.trim()) {
                        for (const it of group.items) {
                          const cid = it.rec.meta.documentId;
                          if (fvIds.has(cid) || nestedDocIds.has(cid)) continue;
                          if (it.rec.dokument.typ !== 'WZ') continue;
                          const wzNum = (it.rec.dokument.numer || '').trim().toUpperCase();
                          const wzNip = digitsOnly(it.rec.dostawca?.nip);
                          if (wzNum.length >= 4 && (!fvNip || !wzNip || fvNip === wzNip) && fvRefBlob.includes(wzNum)) {
                            addChild(fvId, cid);
                          }
                        }
                      }
                    }
                    for (const it of group.items) {
                      const id = it.rec.meta.documentId;
                      if (fvIds.has(id) || nestedDocIds.has(id)) continue;
                      for (const refId of it.rec.stanRozliczenia?.powiazaneDokumentyIds ?? []) {
                        if (fvIds.has(refId)) {
                          addChild(refId, id);
                          break;
                        }
                      }
                      if (nestedDocIds.has(id)) continue;
                      for (const ref of it.rec.stanRozliczenia?.powiazaneDokumenty ?? []) {
                        if (fvIds.has(ref)) {
                          addChild(ref, id);
                          break;
                        }
                        const numKey = String(ref || '').trim().toUpperCase();
                        const matchedFvId = (idsByDocNum.get(numKey) ?? []).find((cid) => fvIds.has(cid));
                        if (matchedFvId) {
                          addChild(matchedFvId, id);
                          break;
                        }
                      }
                    }

                    const findLinkedContextDocs = (fvRec: IncomingDocumentRecord): ContextDocumentRecord[] => {
                      const fvSiteId = (fvRec.polaDodatkowe as { budowaId?: string } | undefined)?.budowaId || '';
                      const fvSiteNorm = normTxt(String(fvRec.polaDodatkowe?.przypisanaBudowa || ''));
                      const fvNip = digitsOnly(fvRec.dostawca?.nip);
                      const fvNameNorm = normTxt(fvRec.dostawca?.nazwa);
                      return visibleContextDocs.filter((cd) => {
                        const cdSiteId = cd.budowa?.budowaId || '';
                        const cdSiteNorm = normTxt(cd.budowa?.przypisanaBudowa);
                        const siteOk =
                          (fvSiteId && cdSiteId && fvSiteId === cdSiteId) ||
                          (fvSiteNorm && cdSiteNorm && (fvSiteNorm === cdSiteNorm || fvSiteNorm.includes(cdSiteNorm) || cdSiteNorm.includes(fvSiteNorm)));
                        if (!siteOk) return false;
                        const cdNip = digitsOnly(cd.dostawca?.nip);
                        const cdNameNorm = normTxt(cd.dostawca?.nazwa);
                        if (fvNip && cdNip && fvNip === cdNip) return true;
                        if (fvNameNorm && cdNameNorm) {
                          return (
                            fvNameNorm === cdNameNorm ||
                            fvNameNorm.includes(cdNameNorm) ||
                            cdNameNorm.includes(fvNameNorm)
                          );
                        }
                        return false;
                      });
                    };

                    const rootItems = group.items.filter((it) => !nestedDocIds.has(it.rec.meta.documentId));

                    const renderDocRow = (
                      item: typeof group.items[number],
                      opts?: {
                        isTreeChild?: boolean;
                        isLastChild?: boolean;
                        childDocs?: typeof group.items;
                        linkedContracts?: ContextDocumentRecord[];
                      }
                    ) => {
                      const docId = item.rec.meta.documentId;
                      const isChecked = selectedIds.has(docId);
                      const isFocused = focusedDocId === docId;
                      const childDocs = opts?.childDocs ?? [];
                      const linkedContracts = opts?.linkedContracts ?? [];
                      const totalChildren = childDocs.length + linkedContracts.length;
                      const isTreeCollapsed = Boolean(collapsedTreeParents[docId]);
                      return (
                        <React.Fragment key={docId}>
                        <div
                          draggable
                          onDragStart={(e) => handleRowDragStart(e, docId)}
                          onDragEnd={handleRowDragEnd}
                          onClick={(e) => {
                            if (e.ctrlKey || e.metaKey) {
                              toggleRowSelection(docId);
                              return;
                            }
                            setFocusedDocId(docId);
                            setDrawerTab('overview');
                            setDrawerDocId(docId);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setFocusedDocId(docId);
                            const count = selectedIds.has(docId) ? selectedIds.size : 1;
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              record: item.rec,
                              isSigned: item.origin.isSigned,
                              selectedCount: count,
                            });
                          }}
                          className={`group px-3 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center transition cursor-pointer select-none ${
                            opts?.isTreeChild ? 'pl-9 bg-indigo-50/20 border-l-2 border-indigo-200' : ''
                          } ${
                            isChecked
                              ? 'bg-blue-50/90'
                              : isFocused
                                ? 'bg-slate-100/80 ring-1 ring-inset ring-blue-300'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          {/* Col 1-4: Checkbox + Drag grip + Doc & Supplier */}
                          <div className="md:col-span-4 flex items-start gap-2 min-w-0">
                            <div
                              className="flex items-center gap-1 pt-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {opts?.isTreeChild ? (
                                <span className="font-mono text-[11px] text-indigo-400 w-3.5 text-center select-none">
                                  {opts.isLastChild ? '└' : '├'}
                                </span>
                              ) : totalChildren > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedTreeParents((prev) => ({
                                      ...prev,
                                      [docId]: !prev[docId],
                                    }))
                                  }
                                  className="p-0.5 rounded hover:bg-indigo-100 text-indigo-600 cursor-pointer"
                                  title={isTreeCollapsed ? 'Rozwiń powiązane dokumenty' : 'Zwiń powiązane dokumenty'}
                                >
                                  {isTreeCollapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 cursor-grab hidden sm:block" />
                              )}
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleRowSelection(docId)}
                                aria-label={`Zaznacz ${item.rec.dokument.numer}`}
                                className="rounded border-slate-300 accent-blue-600 cursor-pointer"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {(() => {
                                  const isComm = isSettlementCommercialDoc(item.rec);
                                  const commLabel = isComm
                                    ? inferCommercialSubtypeLabel(item.rec, templates)
                                    : null;
                                  const badgeText =
                                    item.rec.dokument.typ === 'FAKTURA_VAT'
                                      ? 'FV'
                                      : commLabel
                                        ? commLabel.toUpperCase()
                                        : item.rec.dokument.typ;
                                  return (
                                    <span
                                      className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-bold shrink-0 ${
                                        isComm
                                          ? 'bg-teal-600 text-white'
                                          : 'bg-slate-900 text-white'
                                      }`}
                                    >
                                      {badgeText}
                                    </span>
                                  );
                                })()}
                                <span className="text-xs font-extrabold text-slate-900 truncate">
                                  {item.rec.dokument.numer}
                                </span>
                                {item.series && (
                                  <span className="px-1 py-0.2 rounded bg-slate-100 border border-slate-200 font-mono text-[9px] font-semibold text-slate-600">
                                    {item.series}
                                  </span>
                                )}
                                {!opts?.isTreeChild && totalChildren > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 text-[9px] font-bold text-indigo-700">
                                    {childDocs.length > 0 ? `${childDocs.length} WZ` : ''}
                                    {childDocs.length > 0 && linkedContracts.length > 0 ? ' · ' : ''}
                                    {linkedContracts.length > 0
                                      ? `${linkedContracts.length} ${linkedContracts.length === 1 ? 'umowa' : 'umowy'}`
                                      : ''}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-medium text-slate-700 truncate mt-0.5">
                                {item.rec.dostawca.nazwa}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {item.summary}
                              </div>
                            </div>
                          </div>

                          {/* Col 5-6: Site */}
                          <div className="md:col-span-2 min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium max-w-full truncate">
                              <HardHat className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{item.siteLabel}</span>
                            </span>
                          </div>

                          {/* Col 7-8: Amount & Date */}
                          <div className="md:col-span-2 md:text-right">
                            <div className="text-xs font-mono font-bold tabular-nums text-slate-900">
                              {fmtMoney(item.rec.podsumowanie.razemBrutto ?? 0)} zł
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {item.hasDateIssue ? (
                                <span className="px-1 py-0.2 rounded bg-amber-50 border border-amber-300 text-amber-800 font-sans font-semibold">
                                  {UNREADABLE_DOCUMENT_DATE_LABEL}
                                </span>
                              ) : (
                                item.rec.dokument.dataWystawienia
                              )}
                            </div>
                          </div>

                          {/* Col 9-10: Status Indicator Lights (dashboard icons) */}
                          <div className="md:col-span-2 flex flex-wrap items-center gap-1">
                            {renderStatusIcons({
                              gatekeeper: item.rec.meta.klasyfikacjaBramkarza ?? null,
                              onClickGatekeeper: item.rec.meta.klasyfikacjaBramkarza
                                ? () => setGatekeeperInfoRecord(item.rec)
                                : undefined,
                              mathVerified: item.mathVerified,
                              mathTitle: item.rec.audytMatematyczny.podsumowanie,
                              signatureState: item.origin.isSigned
                                ? 'SIGNED'
                                : item.sigStatus.status === 'REQUIRED_MISSING'
                                  ? 'MISSING'
                                  : 'NOT_REQUIRED',
                              signatureTitle: `Podpis: ${item.origin.shortLabel}`,
                              linkState:
                                item.rec.stanRozliczenia?.status === 'ROZLICZONA' ||
                                (item.rec.stanRozliczenia?.powiazaneDokumenty?.length ?? 0) > 0 ||
                                linkedContracts.length > 0 ||
                                docApprovalMap.get(item.rec.meta.documentId)?.biuro === 'SIGNED'
                                  ? 'LINKED'
                                  : item.rec.dokument.typ === 'WZ'
                                    ? 'OPEN_WZ'
                                    : 'NA',
                              alertTitle: item.hasOpenDispute
                                ? 'Otwarty spór / uwaga'
                                : item.shortage.hasShortage
                                  ? 'Wykryto brak ilościowy'
                                  : null,
                              approval: docApprovalMap.get(item.rec.meta.documentId) ?? null,
                            })}
                            <DocumentNotesBadge record={item.rec} />
                          </div>

                          {/* Col 11-12: Hover Quick Actions + Context Menu Trigger */}
                          <div
                            className="md:col-span-2 flex items-center md:justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedDocId(docId);
                                setQuickLookDocId(docId);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
                              title="Szybki podgląd skanu (Spacja)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {!item.origin.isSigned &&
                          item.sigStatus.status === 'REQUIRED_MISSING' &&
                          permissions.canSignDocuments && (
                              <button
                                type="button"
                                onClick={() => handleBatchSign([docId])}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                                title="Podpisz odbiór"
                              >
                                <Check className="w-3 h-3" />
                                <span className="hidden xl:inline">Podpisz</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setFocusedDocId(docId);
                                setContextMenu({
                                  x: rect.left - 180,
                                  y: rect.bottom + 4,
                                  record: item.rec,
                                  isSigned: item.origin.isSigned,
                                  selectedCount: selectedIds.has(docId) ? selectedIds.size : 1,
                                });
                              }}
                              className="p-1.5 rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-slate-500 hover:text-slate-900 cursor-pointer"
                              title="Więcej akcji (lub prawy przycisk myszy)"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {!opts?.isTreeChild && !isTreeCollapsed && (
                          <>
                            {childDocs.map((child, idx) =>
                              renderDocRow(child, {
                                isTreeChild: true,
                                isLastChild: idx === childDocs.length - 1 && linkedContracts.length === 0,
                              })
                            )}
                            {linkedContracts.map((cd, idx) => {
                              const isLast = idx === linkedContracts.length - 1;
                              const matchingDossier = groupedContracts.find(
                                (g) =>
                                  g.primary.meta.documentId === cd.meta.documentId ||
                                  g.relatedDocs.some((x) => x.meta.documentId === cd.meta.documentId) ||
                                  g.duplicateRecords.some((x) => x.meta.documentId === cd.meta.documentId)
                              );
                              return (
                                <div
                                  key={`${docId}::ctx::${cd.meta.documentId}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (matchingDossier) {
                                      setActiveComparatorDossier(matchingDossier);
                                    } else {
                                      setWorkspaceMode('contracts');
                                    }
                                  }}
                                  className="pl-9 pr-3 py-2 grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-amber-50/40 hover:bg-amber-50 border-l-2 border-amber-300 border-b border-slate-100 cursor-pointer transition text-[11px]"
                                >
                                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                                    <span className="font-mono text-[11px] text-amber-500 w-3.5 text-center select-none">
                                      {isLast ? '└' : '├'}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono text-[9px] font-bold shrink-0">
                                      {cd.dokument.typ === 'PROTOKOL_ODBIORU' ? 'PROTOKÓŁ' : cd.dokument.typ}
                                    </span>
                                    <span className="font-bold text-slate-900 truncate">
                                      {cd.dokument.numer || 'Dokument umowny'}
                                    </span>
                                    <span className="text-[10px] text-slate-500 truncate">
                                      · {cd.dostawca.nazwa}
                                    </span>
                                  </div>
                                  <div className="md:col-span-4 text-[10px] text-amber-900 font-semibold truncate">
                                    {(cd.polaDoUzupelnienia?.length ?? 0) > 0 ||
                                    (cd.polaWykropkowane ?? []).some((f) => !String(f.value || '').trim())
                                      ? 'Wzór do uzupełnienia — kliknij, aby otworzyć i porównać'
                                      : 'Podpięta umowa / załącznik — kliknij, aby otworzyć'}
                                  </div>
                                  <div className="md:col-span-2 flex items-center md:justify-end">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-amber-300 bg-white text-amber-900 text-[10px] font-bold">
                                      <Eye className="w-3 h-3" />
                                      Otwórz
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        )}
                        </React.Fragment>
                      );
                    };

                    return rootItems.map((item) => {
                      const docId = item.rec.meta.documentId;
                      const isFv = item.rec.dokument.typ === 'FAKTURA_VAT';
                      const childDocs = isFv
                        ? (childDocIdsByFv.get(docId) ?? [])
                            .map((cid) => byId.get(cid))
                            .filter((x): x is typeof group.items[number] => Boolean(x))
                        : [];
                      const linkedContracts = isFv ? findLinkedContextDocs(item.rec) : [];
                      return renderDocRow(item, { childDocs, linkedContracts });
                    });
                  })()}
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Batch Action Bar */}
        {selectedIds.size > 0 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 text-xs">
            <span className="font-bold px-1.5">
              Zaznaczono: <span className="font-mono text-blue-300">{selectedIds.size}</span>
            </span>

            {permissions.canSignDocuments && (
              <button
                type="button"
                onClick={() => handleBatchSign(Array.from(selectedIds))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Podpisz
              </button>
            )}

            {onReassignDocumentSite && constructionSites.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBatchSiteOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-semibold cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Przypisz budowę
                </button>
                {batchSiteOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl py-1">
                    {constructionSites.map((site) => (
                      <button
                        key={site.id}
                        type="button"
                        onClick={() => void handleBatchReassignSite(Array.from(selectedIds), site)}
                        className="w-full px-3 py-1.5 text-left text-xs hover:bg-blue-50 hover:text-blue-800 truncate cursor-pointer"
                      >
                        {site.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {permissions.canSendToAccountingReview && (
              <button
                type="button"
                onClick={() => handleBatchSendToAccounting(Array.from(selectedIds))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Do księgowej
              </button>
            )}

            {permissions.canDeleteDocuments && onDeleteDocument && (
              <button
                type="button"
                onClick={() => handleBatchDelete(Array.from(selectedIds))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600/90 hover:bg-red-500 font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Usuń
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedIds(new Set());
                setBatchSiteOpen(false);
              }}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Odznacz wszystko"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        </>
        )}

        {/* Toast feedback */}
        {toastMsg && (
          <div className="absolute top-3 right-3 z-40 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>{toastMsg}</span>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* MENU KONTEKSTOWE (PRAWY PRZYCISK MYSZY)                           */}
      {/* ================================================================= */}
      {contextMenu && (
        <DocumentContextMenu
          menu={contextMenu}
          constructionSites={constructionSites}
          permissions={permissions}
          onClose={() => setContextMenu(null)}
          onQuickLook={(rec) => setQuickLookDocId(rec.meta.documentId)}
          onOpenDrawer={(rec, tab = 'overview') => {
            setDrawerTab(tab);
            setDrawerDocId(rec.meta.documentId);
          }}
          onSign={(rec) => handleBatchSign(resolveTargetIds(rec.meta.documentId))}
          onSendToSiteManager={(rec) => openSendToManagerModal(rec)}
          onSendToAccounting={(rec) =>
            handleBatchSendToAccounting(resolveTargetIds(rec.meta.documentId))
          }
          onReassignSite={
            onReassignDocumentSite
              ? (rec, site) => {
                  void handleBatchReassignSite(resolveTargetIds(rec.meta.documentId), site);
                }
              : undefined
          }
          onOpenOriginalModal={onOpenOriginalModal}
          onOpenFiszki={(rec) => onOpenDocumentInWorkspace(rec.meta.documentId)}
          onCopyJson={(rec) => void handleCopyJsonRecord(rec)}
          onDownloadJson={handleDownloadJsonRecord}
          onDelete={
            onDeleteDocument
              ? (rec) => handleBatchDelete(resolveTargetIds(rec.meta.documentId))
              : undefined
          }
        />
      )}

      {/* ================================================================= */}
      {/* QUICK LOOK (SPACJA)                                               */}
      {/* ================================================================= */}
      {quickLookEntry && (
        <DocumentQuickLookModal
          record={quickLookEntry.rec}
          siteLabel={quickLookEntry.siteLabel}
          isSigned={quickLookEntry.origin.isSigned}
          statusLabel={quickLookEntry.origin.label}
          statusBadgeClass={quickLookEntry.origin.badgeClass}
          permissions={permissions}
          currentIndex={Math.max(0, quickLookIdx)}
          totalCount={Math.max(1, filteredList.length)}
          getAuthToken={getAuthToken}
          onClose={() => setQuickLookDocId(null)}
          onPrev={() => navigateRelative(quickLookDocId, -1, setQuickLookDocId)}
          onNext={() => navigateRelative(quickLookDocId, 1, setQuickLookDocId)}
          onSign={() => handleBatchSign([quickLookEntry.rec.meta.documentId])}
          onSendToAccounting={() => handleBatchSendToAccounting([quickLookEntry.rec.meta.documentId])}
          onOpenDrawer={() => {
            const id = quickLookEntry.rec.meta.documentId;
            setQuickLookDocId(null);
            setDrawerTab('overview');
            setDrawerDocId(id);
          }}
          onOpenOriginalModal={() => {
            const rec = quickLookEntry.rec;
            setQuickLookDocId(null);
            onOpenOriginalModal(rec);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* BIURKO WERYFIKACJI (WYSUWANY PANEL SPLIT VIEW)                    */}
      {/* ================================================================= */}
      {drawerEntry && (
        <DocumentDeskDrawer
          record={drawerEntry.rec}
          siteLabel={drawerEntry.siteLabel}
          contractorKey={drawerEntry.contractorKey}
          contractorRole={
            contractorRoleByKey.get(drawerEntry.contractorKey) ?? 'DOSTAWCA_MATERIALOW'
          }
          origin={drawerEntry.origin}
          shortage={drawerEntry.shortage}
          matchedTemplate={drawerEntry.matchedTemplate}
          unresolvedColumns={drawerEntry.unresolvedColumns}
          onSaveColumnInterpretation={onSaveColumnInterpretation}
          constructionSites={constructionSites}
          activeOperator={activeOperator}
          permissions={permissions}
          contextDocuments={visibleContextDocs}
          initialTab={drawerTab}
          currentIndex={Math.max(0, drawerIdx)}
          totalCount={Math.max(1, filteredList.length)}
          getAuthToken={getAuthToken}
          onClose={() => setDrawerDocId(null)}
          onPrev={() => navigateRelative(drawerDocId, -1, setDrawerDocId)}
          onNext={() => navigateRelative(drawerDocId, 1, setDrawerDocId)}
          onToggleContractorRole={toggleContractorRole}
          onOpenOriginalModal={onOpenOriginalModal}
          onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
          onSignDocument={(id, signer, note) => {
            onSignDocument(id, signer, note);
            showToast(`Podpisano dokument ${drawerEntry.rec.dokument.numer}`);
          }}
          onSendToAccountingReview={(id, reason) => {
            onSendToAccountingReview(id, reason);
            showToast(`Przekazano ${drawerEntry.rec.dokument.numer} do księgowej`);
          }}
          onApproveCorrection={onApproveCorrection}
          onDeleteDocument={onDeleteDocument}
          onReassignDocumentSite={onReassignDocumentSite}
        />
      )}

      {activeComparatorDossier && getAuthToken && (
        <ContractComparatorModal
          open={Boolean(activeComparatorDossier)}
          onClose={() => setActiveComparatorDossier(null)}
          record={activeComparatorDossier.primary}
          effectiveStoragePath={activeComparatorDossier.effectiveStoragePath}
          constructionSites={constructionSites}
          canManageTemplates={Boolean(permissions.canManageTemplates)}
          isFieldOnly={false}
          duplicateCount={activeComparatorDossier.duplicateRecords.length}
          getAuthToken={getAuthToken}
          onRecordUpdated={(updated) => {
            setContractOverrides((prev) => ({ ...prev, [updated.meta.documentId]: updated }));
            setActiveComparatorDossier((prev) =>
              prev ? { ...prev, primary: updated, effectiveStoragePath: updated.meta.storagePath || prev.effectiveStoragePath } : null
            );
            window.dispatchEvent(new Event('pesam-acceptances-updated'));
          }}
          onRecordDeleted={(deletedId) => {
            setDeletedContractIds((prev) => new Set(prev).add(deletedId));
            setActiveComparatorDossier(null);
            window.dispatchEvent(new Event('pesam-acceptances-updated'));
          }}
        />
      )}
      {gatekeeperInfoRecord?.meta.klasyfikacjaBramkarza && (
        <GatekeeperConfidenceModal
          documentNumber={gatekeeperInfoRecord.dokument.numer}
          classification={gatekeeperInfoRecord.meta.klasyfikacjaBramkarza}
          onClose={() => setGatekeeperInfoRecord(null)}
        />
      )}
      {knowledgeConfidenceModal && (
        <GatekeeperConfidenceModal
          documentNumber={knowledgeConfidenceModal.documentNumber}
          classification={knowledgeConfidenceModal.classification}
          onClose={() => setKnowledgeConfidenceModal(null)}
        />
      )}
    </div>
  );
}
