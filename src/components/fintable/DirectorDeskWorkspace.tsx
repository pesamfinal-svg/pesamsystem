'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  buildUnifiedDirectorRows,
  type DirectorSheetRow,
} from '@/lib/fintable/directorMacroEngine';
import { fetchMyOsDesktop, saveDirectorSheetPrefs } from '@/lib/fintable/osDesktopStore';
import { DirectorMacroAssistantDrawer } from './DirectorMacroAssistantDrawer';
import { DirectorMacroBar } from './DirectorMacroBar';
import {
  DirectorReportDocumentCard,
  DirectorStandaloneInvoiceCard,
} from './DirectorDocumentCard';
import {
  DirectorFilterBar,
  type DirectorQueueFilter,
  type DirectorSignatureFilter,
  type DirectorTypeFilter,
} from './DirectorFilterBar';
import { DirectorRowQuestionModal } from './DirectorRowQuestionModal';
import { DirectorSpreadsheetGrid } from './DirectorSpreadsheetGrid';
import { DirectorVirtualSplitModal } from './DirectorVirtualSplitModal';
import { ExecutiveReportModal } from './ExecutiveReportModal';
import {
  SignatureDecisionDialog,
  type SignatureDecisionPayload,
} from './SignatureDecisionDialog';
import { ReportSettlementDeskTab } from './SettlementStapledDesk';
import { DocumentQuickPreviewPane } from './SiteSettlementWorkspace';
import { UnpairedDocMatcherModal } from './UnpairedDocMatcherModal';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ConstructionSite,
  DirectorCustomColumnDef,
  DirectorLineOverride,
  DirectorMacroRecord,
  DirectorMacroStep,
  DirectorSheetUserPreferences,
  DirectorStandaloneInvoiceRecord,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  OperatorProfile,
  OsMessengerMessage,
  PesamOsUserSummary,
  SettlementReportRecord,
  VirtualCostSplitEntry,
} from '@/lib/fintable/types';

interface DirectorDeskWorkspaceProps {
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  getAuthToken: () => Promise<string | null>;
}

const LOCAL_PREFS_KEY = 'pesam_director_sheet_prefs_v1';

export function DirectorDeskWorkspace({
  constructionSites,
  activeOperator,
  getAuthToken,
}: DirectorDeskWorkspaceProps) {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);
  const [standaloneInvoices, setStandaloneInvoices] = useState<DirectorStandaloneInvoiceRecord[]>([]);
  const [aiReports, setAiReports] = useState<GeneratedExecutiveReport[]>([]);
  const [macros, setMacros] = useState<DirectorMacroRecord[]>([]);
  const [customColumns, setCustomColumns] = useState<DirectorCustomColumnDef[]>([]);
  const [users, setUsers] = useState<PesamOsUserSummary[]>([]);
  const [rowMessages, setRowMessages] = useState<OsMessengerMessage[]>([]);
  const [currentUserUid, setCurrentUserUid] = useState<string>(activeOperator.id || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Fullscreen & sidebar layout prefs (declared BEFORE filter states that read initial values)
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [prefs, setPrefs] = useState<DirectorSheetUserPreferences>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_PREFS_KEY);
      return raw ? (JSON.parse(raw) as DirectorSheetUserPreferences) : {};
    } catch {
      return {};
    }
  });
  const [canDecideSignature, setCanDecideSignature] = useState<boolean>(
    activeOperator.role === 'BIURO' ||
      activeOperator.role === 'ZAOPATRZENIE' ||
      activeOperator.role === 'SZEF'
  );
  const [liveSidebarW, setLiveSidebarW] = useState<number | null>(null);
  const prefsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidebarDragRef = useRef<{ startX: number; startW: number } | null>(null);
  const userTouchedFiltersRef = useRef(false);

  const [queueFilter, setQueueFilter] = useState<DirectorQueueFilter>(() => {
    const saved = prefs.lastQueueFilter;
    if (saved === 'TO_DIRECTOR' || saved === 'ROUTED_TO_ME' || saved === 'HISTORY' || saved === 'ALL') {
      return saved;
    }
    return 'TO_DIRECTOR';
  });
  const [siteFilter, setSiteFilter] = useState<string>(() => prefs.lastSiteFilter || 'ALL');
  const [monthFilter, setMonthFilter] = useState<string>(() => prefs.lastMonthFilter || 'ALL');
  const [typeFilter, setTypeFilter] = useState<DirectorTypeFilter>(() => {
    const saved = prefs.lastTypeFilter;
    if (saved === 'ALL' || saved === 'PACKAGES' || saved === 'NO_DOCS') return saved;
    return 'ALL';
  });
  const [signatureFilter, setSignatureFilter] = useState<DirectorSignatureFilter>(() => {
    const saved = prefs.lastSignatureFilter;
    if (saved === 'ALL' || saved === 'MISSING' || saved === 'NOT_REQUIRED') return saved;
    return 'ALL';
  });
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matcherInvoice, setMatcherInvoice] = useState<DirectorStandaloneInvoiceRecord | null>(null);
  const [sigMenuDocId, setSigMenuDocId] = useState<string | null>(null);
  const [savingSigDecision, setSavingSigDecision] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{
    current: number;
    total: number;
    currentSite?: string;
  } | null>(null);

  // Workspace basket: keys like "FV_WZ:<id>" or "FV_NO_WZ:<docId>"
  const [workspaceKeys, setWorkspaceKeys] = useState<string[]>([]);
  const [focusedReportId, setFocusedReportId] = useState<string | null>(null);
  const [dragOverSheet, setDragOverSheet] = useState(false);

  // Macro state
  const [activeMacroId, setActiveMacroId] = useState<string | null>(null);
  const [tempSteps, setTempSteps] = useState<DirectorMacroStep[] | null>(null);
  const [tempName, setTempName] = useState<string | undefined>(undefined);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'ai' | 'form'>('ai');
  const [editingMacro, setEditingMacro] = useState<DirectorMacroRecord | null>(null);
  const [assistantDefaultTabGroup, setAssistantDefaultTabGroup] = useState<string | undefined>(
    undefined
  );

  const existingTabGroups = useMemo(() => {
    const set = new Set<string>();
    for (const m of macros) {
      const grp = (m.tabGroup || '').trim();
      if (grp) set.add(grp);
    }
    return Array.from(set);
  }, [macros]);

  const existingSubGroupsByTab = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    const allSubs = new Set<string>();
    for (const m of macros) {
      const grp = (m.tabGroup || '').trim();
      const sub = (m.subGroup || '').trim();
      if (!sub) continue;
      allSubs.add(sub);
      if (grp) {
        if (!map[grp]) map[grp] = new Set<string>();
        map[grp].add(sub);
      }
    }
    const result: Record<string, string[]> = { __all__: Array.from(allSubs) };
    for (const [grp, set] of Object.entries(map)) {
      result[grp] = Array.from(set);
    }
    return result;
  }, [macros]);

  // Draft edits keyed by `${sourceType}:${sourceId}` -> { [lineId]: DirectorLineOverride }
  const [draftEditsBySource, setDraftEditsBySource] = useState<
    Record<string, Record<string, DirectorLineOverride>>
  >({});
  const [dirty, setDirty] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);

  // Modals
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [questionRow, setQuestionRow] = useState<DirectorSheetRow | null>(null);
  const [splitRow, setSplitRow] = useState<DirectorSheetRow | null>(null);
  const [incomingRecords, setIncomingRecords] = useState<IncomingDocumentRecord[]>([]);
  const [contextDocuments, setContextDocuments] = useState<ContextDocumentRecord[]>([]);
  const [loadingIncomingRecords, setLoadingIncomingRecords] = useState(false);
  const [expandedWzCardIds, setExpandedWzCardIds] = useState<Record<string, boolean>>({});
  const [previewTarget, setPreviewTarget] = useState<
    | {
        kind: 'report';
        report: SettlementReportRecord;
        initialInvoiceId?: string;
        initialWzId?: string;
        initialLineId?: string;
      }
    | { kind: 'doc'; documentId: string; title: string; highlightLp?: number | null }
    | null
  >(null);

  const ensureIncomingRecords = useCallback(async () => {
    if (incomingRecords.length > 0 || loadingIncomingRecords) return;
    setLoadingIncomingRecords(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/sync-documents', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as {
          success?: boolean;
          documents?: IncomingDocumentRecord[];
          records?: IncomingDocumentRecord[];
          contextDocuments?: ContextDocumentRecord[];
        };
        const docs = json.documents ?? json.records ?? [];
        if (json.success && Array.isArray(docs)) {
          setIncomingRecords(docs);
        }
        if (json.success && Array.isArray(json.contextDocuments)) {
          setContextDocuments(json.contextDocuments);
        }
      }
    } catch {
      // fail-soft
    } finally {
      setLoadingIncomingRecords(false);
    }
  }, [getAuthToken, incomingRecords.length, loadingIncomingRecords]);

  const openReportPreview = useCallback(
    (
      report: SettlementReportRecord,
      opts?: { initialInvoiceId?: string; initialWzId?: string; initialLineId?: string }
    ) => {
      void ensureIncomingRecords();
      setPreviewTarget({
        kind: 'report',
        report,
        initialInvoiceId: opts?.initialInvoiceId ?? report.meta.invoiceIds?.[0],
        initialWzId: opts?.initialWzId,
        initialLineId: opts?.initialLineId,
      });
    },
    [ensureIncomingRecords]
  );

  const openRowPreview = useCallback(
    (row: DirectorSheetRow) => {
      void ensureIncomingRecords();
      if (row.sourceType === 'FV_WZ') {
        const matchedReport = reports.find((rep) => rep.id === row.sourceId);
        if (matchedReport) {
          setPreviewTarget({
            kind: 'report',
            report: matchedReport,
            initialInvoiceId: row.documentId ?? matchedReport.meta.invoiceIds?.[0],
            initialLineId: row.lineId,
          });
          return;
        }
      }
      const docId = row.documentId || row.sourceId;
      const matchedStandalone = standaloneInvoices.find((inv) => inv.documentId === docId);
      setPreviewTarget({
        kind: 'doc',
        documentId: docId,
        title: matchedStandalone
          ? `Faktura ${matchedStandalone.invoiceNumber} · ${row.productName}`
          : row.productName || 'Podgląd dokumentu',
        highlightLp: row.invoiceLineLp,
      });
    },
    [ensureIncomingRecords, reports, standaloneInvoices]
  );

  const openDocumentPreview = useCallback(
    (id: string) => {
      void ensureIncomingRecords();
      const matchedReport = reports.find(
        (rep) => rep.id === id || rep.meta.invoiceIds.includes(id)
      );
      if (matchedReport) {
        setPreviewTarget({
          kind: 'report',
          report: matchedReport,
          initialInvoiceId: matchedReport.meta.invoiceIds?.[0],
        });
        return;
      }
      const matchedStandalone = standaloneInvoices.find((inv) => inv.documentId === id);
      setPreviewTarget({
        kind: 'doc',
        documentId: id,
        title: matchedStandalone ? `Faktura ${matchedStandalone.invoiceNumber}` : 'Podgląd dokumentu',
      });
    },
    [ensureIncomingRecords, reports, standaloneInvoices]
  );

  useEffect(() => {
    if (!previewTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewTarget]);

  // Stamp bar
  const [directorComment, setDirectorComment] = useState('');
  const [stamping, setStamping] = useState(false);

  const persistPrefs = useCallback(
    (patch: Partial<DirectorSheetUserPreferences>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        try {
          window.localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        if (prefsSaveTimer.current) clearTimeout(prefsSaveTimer.current);
        prefsSaveTimer.current = setTimeout(() => {
          void (async () => {
            const token = await getAuthToken();
            if (token) {
              await saveDirectorSheetPrefs(token, next).catch(() => {});
            }
          })();
        }, 600);
        return next;
      });
    },
    [getAuthToken]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [srRes, aiRes, macroRes, usersRes, msgRes, deskData] = await Promise.all([
        fetch('/api/fintable/os/settlement-reports?includeStandaloneInvoices=1', {
          headers,
          cache: 'no-store',
        }),
        fetch('/api/fintable/os/report-agent', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/director-macros', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/users', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/messenger', { headers, cache: 'no-store' }),
        token ? fetchMyOsDesktop(token).catch(() => null) : Promise.resolve(null),
      ]);

      const srJson = (await srRes.json()) as {
        success?: boolean;
        reports?: SettlementReportRecord[];
        standaloneInvoices?: DirectorStandaloneInvoiceRecord[];
        currentUserUid?: string;
        error?: string;
      };
      if (!srRes.ok || !srJson.success) {
        setError(srJson.error || 'Nie udało się pobrać rozliczeń dla Dyrekcji.');
      } else {
        const list = srJson.reports ?? [];
        const standalone = srJson.standaloneInvoices ?? [];
        setReports(list);
        setStandaloneInvoices(standalone);
        if (srJson.currentUserUid) setCurrentUserUid(srJson.currentUserUid);

        setWorkspaceKeys((prev) => {
          if (prev.length > 0) return prev;
          if (list[0]) return [`FV_WZ:${list[0].id}`];
          if (standalone[0]) return [`FV_NO_WZ:${standalone[0].documentId}`];
          return [];
        });
        setFocusedReportId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null
        );
      }

      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as {
          success?: boolean;
          reports?: GeneratedExecutiveReport[];
        };
        if (aiJson.success) setAiReports(aiJson.reports ?? []);
      }

      if (macroRes.ok) {
        const mJson = (await macroRes.json()) as {
          success?: boolean;
          macros?: DirectorMacroRecord[];
          customColumns?: DirectorCustomColumnDef[];
        };
        if (mJson.success) {
          setMacros(mJson.macros ?? []);
          setCustomColumns(mJson.customColumns ?? []);
        }
      }

      if (usersRes.ok) {
        const uJson = (await usersRes.json()) as {
          success?: boolean;
          users?: PesamOsUserSummary[];
        };
        if (uJson.success) setUsers(uJson.users ?? []);
      }

      if (msgRes.ok) {
        const msgJson = (await msgRes.json()) as {
          success?: boolean;
          messages?: OsMessengerMessage[];
        };
        if (msgJson.success) setRowMessages(msgJson.messages ?? []);
      }

      if (deskData?.desktop?.permissions && typeof deskData.desktop.permissions.canDecideManagerSignature === 'boolean') {
        setCanDecideSignature(
          Boolean(
            deskData.desktop.permissions.canDecideManagerSignature ||
              deskData.desktop.osRoles?.includes('ADMIN')
          )
        );
      } else if (deskData?.desktop?.osRoles?.length) {
        setCanDecideSignature(
          Boolean(
            deskData.desktop.osRoles.includes('ADMIN') ||
              deskData.desktop.osRoles.includes('BIURO')
          )
        );
      }

      if (deskData?.desktop?.directorSheetPrefs) {
        const remote = deskData.desktop.directorSheetPrefs;
        setPrefs((prev) => ({ ...prev, ...remote }));
        if (!userTouchedFiltersRef.current) {
          if (
            remote.lastQueueFilter === 'TO_DIRECTOR' ||
            remote.lastQueueFilter === 'ROUTED_TO_ME' ||
            remote.lastQueueFilter === 'HISTORY' ||
            remote.lastQueueFilter === 'ALL'
          ) {
            setQueueFilter(remote.lastQueueFilter);
          }
          if (remote.lastSiteFilter) setSiteFilter(remote.lastSiteFilter);
          if (remote.lastMonthFilter) setMonthFilter(remote.lastMonthFilter);
          if (
            remote.lastTypeFilter === 'ALL' ||
            remote.lastTypeFilter === 'PACKAGES' ||
            remote.lastTypeFilter === 'NO_DOCS'
          ) {
            setTypeFilter(remote.lastTypeFilter);
          }
          if (
            remote.lastSignatureFilter === 'ALL' ||
            remote.lastSignatureFilter === 'MISSING' ||
            remote.lastSignatureFilter === 'NOT_REQUIRED'
          ) {
            setSignatureFilter(remote.lastSignatureFilter);
          }
        }
      }
    } catch {
      setError('Błąd połączenia przy ładowaniu Pulpitu Dyrekcji.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const allSiteOptions = useMemo(() => {
    const names = new Set<string>(constructionSites.map((s) => s.name));
    for (const r of reports) if (r.meta?.siteName) names.add(r.meta.siteName);
    for (const i of standaloneInvoices) if (i.siteName) names.add(i.siteName);
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [constructionSites, reports, standaloneInvoices]);

  const siteOptionsWithCounts = useMemo(() => {
    const countsMap = new Map<string, number>();
    for (const name of allSiteOptions) countsMap.set(name, 0);
    for (const r of reports) {
      if (monthFilter !== 'ALL' && r.meta?.monthKey !== monthFilter) continue;
      if (r.meta?.siteName) {
        countsMap.set(r.meta.siteName, (countsMap.get(r.meta.siteName) ?? 0) + 1);
      }
    }
    for (const i of standaloneInvoices) {
      if (monthFilter !== 'ALL' && i.monthKey !== monthFilter) continue;
      if (i.siteName) {
        countsMap.set(i.siteName, (countsMap.get(i.siteName) ?? 0) + 1);
      }
    }
    return allSiteOptions.map((name) => ({ name, count: countsMap.get(name) ?? 0 }));
  }, [allSiteOptions, reports, standaloneInvoices, monthFilter]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) if (r.meta?.monthKey) set.add(r.meta.monthKey);
    for (const i of standaloneInvoices) if (i.monthKey) set.add(i.monthKey);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports, standaloneInvoices]);

  const updateFilterPrefs = useCallback(
    (patch: Partial<DirectorSheetUserPreferences>) => {
      userTouchedFiltersRef.current = true;
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const isMissingSigVerdict = (verdict?: string) =>
    verdict === 'MISSING' ||
    verdict === 'PARTIAL' ||
    verdict === 'PENDING_REVIEW' ||
    verdict === 'NEEDS_DECISION';

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredReports = useMemo(() => {
    if (typeFilter === 'NO_DOCS') return [];
    return reports.filter((r) => {
      const stage = r.obiegAkceptacji?.etap;
      if (stage === 'ROBOCZE') return false;
      if (queueFilter === 'TO_DIRECTOR' && stage !== 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA') return false;
      if (queueFilter === 'ROUTED_TO_ME' && r.obiegAkceptacji?.routing?.assignedToUid !== activeOperator.id) return false;
      if (
        queueFilter === 'HISTORY' &&
        stage !== 'PODPISANE_DYREKTOR_DO_PREZESA' &&
        stage !== 'ZATWIERDZONE_PREZES'
      ) {
        return false;
      }
      if (siteFilter !== 'ALL' && r.meta?.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && r.meta?.monthKey !== monthFilter) return false;
      if (signatureFilter === 'MISSING' && !isMissingSigVerdict(r.podpisy?.verdict ?? 'MISSING')) {
        return false;
      }
      if (signatureFilter === 'NOT_REQUIRED' && r.podpisy?.verdict !== 'NOT_REQUIRED') {
        return false;
      }
      if (problemsOnly) {
        const hasProblem =
          (r.kategoryzacja?.liczbaProblemow ?? 0) > 0 ||
          Math.abs(r.bilans?.roznicaNetto ?? 0) > 0.01 ||
          (r.kategoryzacja?.liczbaWzNiepolaczonych ?? 0) > 0 ||
          (r.podpisy ? r.podpisy.verdict !== 'OK' && r.podpisy.verdict !== 'NOT_REQUIRED' : true);
        if (!hasProblem) return false;
      }
      if (normalizedSearch) {
        const hay = `${(r.meta.invoiceNumbers ?? []).join(' ')} ${r.meta.supplierName} ${r.meta.supplierNip} ${r.meta.siteName}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [reports, queueFilter, siteFilter, monthFilter, typeFilter, signatureFilter, problemsOnly, normalizedSearch, activeOperator.id]);

  const filteredStandalone = useMemo(() => {
    if (typeFilter === 'PACKAGES') return [];
    if (queueFilter !== 'ALL' && queueFilter !== 'TO_DIRECTOR') return [];
    return standaloneInvoices.filter((i) => {
      if (siteFilter !== 'ALL' && i.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && i.monthKey !== monthFilter) return false;
      const verdict = i.podpisy?.verdict ?? (i.signed ? 'OK' : 'MISSING');
      if (signatureFilter === 'MISSING' && !isMissingSigVerdict(verdict)) return false;
      if (signatureFilter === 'NOT_REQUIRED' && verdict !== 'NOT_REQUIRED') return false;
      if (problemsOnly && (verdict === 'OK' || verdict === 'NOT_REQUIRED')) return false;
      if (normalizedSearch) {
        const hay = `${i.invoiceNumber} ${i.supplierName} ${i.supplierNip} ${i.siteName}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [standaloneInvoices, queueFilter, siteFilter, monthFilter, typeFilter, signatureFilter, problemsOnly, normalizedSearch]);

  const counts = useMemo(() => {
    const scopeReports = reports.filter((r) => {
      if (r.obiegAkceptacji?.etap === 'ROBOCZE') return false;
      if (siteFilter !== 'ALL' && r.meta?.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && r.meta?.monthKey !== monthFilter) return false;
      return true;
    });
    const scopeStandalone = standaloneInvoices.filter((i) => {
      if (siteFilter !== 'ALL' && i.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && i.monthKey !== monthFilter) return false;
      return true;
    });
    return {
      toDirector:
        scopeReports.filter((r) => r.obiegAkceptacji?.etap === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA').length +
        scopeStandalone.length,
      routedToMe: scopeReports.filter((r) => r.obiegAkceptacji?.routing?.assignedToUid === activeOperator.id).length,
      history: scopeReports.filter(
        (r) =>
          r.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA' ||
          r.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES'
      ).length,
      noDocs: scopeStandalone.length,
      all: scopeReports.length + scopeStandalone.length,
    };
  }, [reports, standaloneInvoices, siteFilter, monthFilter, activeOperator.id]);

  const workspaceReports = useMemo(() => {
    const keySet = new Set(workspaceKeys);
    return reports.filter((r) => keySet.has(`FV_WZ:${r.id}`));
  }, [reports, workspaceKeys]);

  const workspaceStandalone = useMemo(() => {
    const keySet = new Set(workspaceKeys);
    return standaloneInvoices.filter((i) => keySet.has(`FV_NO_WZ:${i.documentId}`));
  }, [standaloneInvoices, workspaceKeys]);

  const unifiedRows = useMemo(
    () =>
      buildUnifiedDirectorRows({
        reports: workspaceReports,
        standaloneInvoices: workspaceStandalone,
        draftEditsBySource,
      }),
    [workspaceReports, workspaceStandalone, draftEditsBySource]
  );

  const rowMessageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of rowMessages) {
      const lid = m.context?.settlementLineId;
      if (lid) map[lid] = (map[lid] ?? 0) + 1;
    }
    return map;
  }, [rowMessages]);

  const activeMacro = useMemo(
    () => macros.find((m) => m.id === activeMacroId) ?? null,
    [macros, activeMacroId]
  );

  const activeSteps = tempSteps ?? activeMacro?.steps ?? [];
  const activeMacroName = tempSteps ? tempName : activeMacro?.name;

  const focusedReport = useMemo(
    () =>
      reports.find((r) => r.id === focusedReportId) ??
      workspaceReports[0] ??
      null,
    [reports, focusedReportId, workspaceReports]
  );

  const linkedAiReports = useMemo(() => {
    const wsIds = new Set(workspaceReports.map((r) => r.id));
    if (wsIds.size === 0 && focusedReport) wsIds.add(focusedReport.id);
    return aiReports.filter((ar) => (ar.reportIds ?? []).some((id) => wsIds.has(id)));
  }, [aiReports, workspaceReports, focusedReport]);

  const toggleWorkspaceKey = (key: string) => {
    setWorkspaceKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    if (key.startsWith('FV_WZ:')) {
      setFocusedReportId(key.slice(6));
    }
  };

  const addWorkspaceKey = (key: string) => {
    setWorkspaceKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    if (key.startsWith('FV_WZ:')) setFocusedReportId(key.slice(6));
  };

  const handleLoadAllVisible = () => {
    const keys = [
      ...filteredReports.map((r) => `FV_WZ:${r.id}`),
      ...filteredStandalone.map((i) => `FV_NO_WZ:${i.documentId}`),
    ];
    setWorkspaceKeys(Array.from(new Set(keys)));
    if (filteredReports[0]) setFocusedReportId(filteredReports[0].id);
    setNotice(`Załadowano ${keys.length} dokumentów do stołu roboczego.`);
  };

  const handleUpdateRow = useCallback(
    (row: DirectorSheetRow, patch: Partial<DirectorLineOverride>) => {
      const sourceKey = `${row.sourceType}:${row.sourceId}`;
      setDraftEditsBySource((prev) => {
        const prevSource = prev[sourceKey] ?? {};
        const prevLine = prevSource[row.lineId] ?? {};
        return {
          ...prev,
          [sourceKey]: {
            ...prevSource,
            [row.lineId]: {
              ...prevLine,
              ...patch,
              ...(patch.customFields
                ? { customFields: { ...(prevLine.customFields ?? {}), ...patch.customFields } }
                : {}),
            },
          },
        };
      });
      setDirty(true);
      setNotice(null);
    },
    []
  );

  const handleSaveVirtualSplit = (
    row: DirectorSheetRow,
    split: VirtualCostSplitEntry[] | undefined
  ) => {
    handleUpdateRow(row, { virtualSplit: split });
  };

  const handleSaveBatch = async () => {
    const entries = Object.entries(draftEditsBySource);
    if (entries.length === 0) return;
    setSavingEdits(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getAuthToken();
      const batchItems = entries.map(([sourceKey, edits]) => {
        const sep = sourceKey.indexOf(':');
        const sourceType = sourceKey.slice(0, sep) as 'FV_WZ' | 'FV_NO_WZ';
        const sourceId = sourceKey.slice(sep + 1);
        return { sourceType, sourceId, directorEdits: edits };
      });
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SAVE_DIRECTOR_EDITS_BATCH',
          operatorName: activeOperator.name,
          batchItems,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        updatedReports?: SettlementReportRecord[];
        updatedStandalone?: Array<{
          sourceId: string;
          korektyDyrektora: Record<string, DirectorLineOverride>;
        }>;
        refreshedSites?: string[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || 'Nie udało się zapisać zmian w arkuszu.');
      } else {
        if (json.updatedReports?.length) {
          const map = new Map(json.updatedReports.map((r) => [r.id, r]));
          setReports((prev) => prev.map((r) => map.get(r.id) ?? r));
        }
        if (json.updatedStandalone?.length) {
          const map = new Map(json.updatedStandalone.map((u) => [u.sourceId, u.korektyDyrektora]));
          setStandaloneInvoices((prev) =>
            prev.map((i) =>
              map.has(i.documentId)
                ? { ...i, korektyDyrektora: map.get(i.documentId) }
                : i
            )
          );
        }
        setDraftEditsBySource({});
        setDirty(false);
        const siteMsg = json.refreshedSites?.length
          ? ` Zaktualizowano Księgę Budowy: ${json.refreshedSites.join(', ')}.`
          : '';
        setNotice(`✅ Zapisano zmiany Dyrektora.${siteMsg}`);
      }
    } catch {
      setError('Błąd połączenia podczas zapisu arkusza.');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleSaveMacro = async (payload: {
    macroId?: string;
    name: string;
    tabGroup?: string;
    subGroup?: string;
    description: string;
    pinned: boolean;
    visibility: 'SHARED_MANAGEMENT' | 'PRIVATE';
    steps: DirectorMacroStep[];
  }) => {
    const token = await getAuthToken();
    const res = await fetch('/api/fintable/os/director-macros', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        action: payload.macroId ? 'UPDATE_MACRO' : 'SAVE_MACRO',
        ...payload,
      }),
    });
    const json = (await res.json()) as {
      success?: boolean;
      macro?: DirectorMacroRecord;
      error?: string;
    };
    if (!res.ok || !json.success || !json.macro) {
      throw new Error(json.error || 'Nie udało się zapisać makra.');
    }
    setMacros((prev) => {
      const rest = prev.filter((m) => m.id !== json.macro!.id);
      return [...rest, json.macro!].sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0));
    });
    setActiveMacroId(json.macro.id);
    setTempSteps(null);
    setNotice(`✅ Zapisano zakładkę makra: „${json.macro.name}”.`);
  };

  const handleTogglePin = async (macro: DirectorMacroRecord) => {
    await handleSaveMacro({
      macroId: macro.id,
      name: macro.name,
      tabGroup: macro.tabGroup,
      subGroup: macro.subGroup,
      description: macro.description,
      pinned: !macro.pinned,
      visibility: macro.visibility,
      steps: macro.steps,
    });
  };

  const handleDeleteMacro = async (macro: DirectorMacroRecord) => {
    const token = await getAuthToken();
    const res = await fetch('/api/fintable/os/director-macros', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action: 'DELETE_MACRO', macroId: macro.id }),
    });
    if (res.ok) {
      setMacros((prev) => prev.filter((m) => m.id !== macro.id));
      if (activeMacroId === macro.id) setActiveMacroId(null);
      setNotice(`Usunięto makro „${macro.name}”.`);
    }
  };

  const handleAddCustomColumn = async (col: Partial<DirectorCustomColumnDef>) => {
    const token = await getAuthToken();
    const res = await fetch('/api/fintable/os/director-macros', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action: 'UPSERT_CUSTOM_COLUMN', column: col }),
    });
    const json = (await res.json()) as {
      success?: boolean;
      column?: DirectorCustomColumnDef;
      error?: string;
    };
    if (res.ok && json.success && json.column) {
      setCustomColumns((prev) => [...prev.filter((c) => c.key !== json.column!.key), json.column!]);
      setNotice(`✅ Dodano kolumnę „${json.column.label}”.`);
    } else {
      setError(json.error || 'Nie udało się dodać kolumny.');
    }
  };

  const handleGenerateAiReport = async (mode: 'COMBINED' | 'PER_SITE' = 'COMBINED') => {
    const targetReports =
      workspaceReports.length > 0
        ? workspaceReports
        : focusedReport
          ? [focusedReport]
          : [];
    if (targetReports.length === 0) return;

    setGeneratingAi(true);
    setError(null);
    try {
      const token = await getAuthToken();

      const runOne = async (ids: string[], label: string, monthKey?: string) => {
        const res = await fetch('/api/fintable/os/report-agent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            reportIds: ids,
            monthKey,
            saveToHistory: true,
            adHocPrompt: `Raport zarządczy dla Dyrekcji (${label}, ${ids.length} pakietów). Oceniaj spięcie FV↔WZ, podpisy WZ/dokumentów, korekty i blokady reguł.`,
          }),
        });
        const json = (await res.json()) as {
          success?: boolean;
          report?: GeneratedExecutiveReport;
          error?: string;
        };
        if (!res.ok || !json.success || !json.report) {
          throw new Error(json.error || `Nie udało się wygenerować raportu AI (${label}).`);
        }
        return json.report;
      };

      if (mode === 'PER_SITE') {
        const bySite = new Map<string, SettlementReportRecord[]>();
        for (const r of targetReports) {
          const sn = r.meta?.siteName || 'Nieprzypisana';
          const arr = bySite.get(sn) ?? [];
          arr.push(r);
          bySite.set(sn, arr);
        }
        const entries = Array.from(bySite.entries());
        const generated: GeneratedExecutiveReport[] = [];
        for (let i = 0; i < entries.length; i += 1) {
          const [sn, siteReps] = entries[i];
          setGenerationProgress({ current: i + 1, total: entries.length, currentSite: sn });
          const rep = await runOne(
            siteReps.map((x) => x.id),
            sn,
            siteReps[0]?.meta?.monthKey
          );
          generated.push(rep);
          setAiReports((prev) => [rep, ...prev]);
        }
        setReportModalOpen(true);
        setNotice(`✅ Wygenerowano ${generated.length} osobnych raportów AI (wg budowy).`);
      } else {
        const targetIds = targetReports.map((r) => r.id);
        setGenerationProgress({ current: 1, total: 1 });
        const rep = await runOne(
          targetIds,
          'zbiorczy',
          focusedReport?.meta?.monthKey
        );
        setAiReports((prev) => [rep, ...prev]);
        setReportModalOpen(true);
        setNotice('✅ Wygenerowano raport AI.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Błąd połączenia z Agentem Raportowcem.'
      );
    } finally {
      setGeneratingAi(false);
      setGenerationProgress(null);
    }
  };

  const selectedReportIds = useMemo(
    () =>
      workspaceReports.length > 0
        ? workspaceReports.map((r) => r.id)
        : focusedReport
          ? [focusedReport.id]
          : [],
    [workspaceReports, focusedReport]
  );

  const selectedSiteNames = useMemo(() => {
    const set = new Set<string>();
    for (const r of workspaceReports) if (r.meta?.siteName) set.add(r.meta.siteName);
    if (set.size === 0 && focusedReport?.meta?.siteName) set.add(focusedReport.meta.siteName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [workspaceReports, focusedReport]);

  const sigMenuDocument: IncomingDocumentRecord | null = useMemo(() => {
    if (!sigMenuDocId) return null;
    const fromRecords = incomingRecords.find((d) => d.meta.documentId === sigMenuDocId);
    if (fromRecords) return fromRecords;
    const st = standaloneInvoices.find((i) => i.documentId === sigMenuDocId);
    if (st) {
      return {
        meta: {
          documentId: st.documentId,
          processedAtIso: st.issueDate,
          templateId: '',
          templateName: '',
          templateVersion: 1,
          templateLifecycleStatus: 'ACTIVE',
          routingPath: 'FAST_PATH',
          modelStrategy: '',
        },
        dostawca: { nazwa: st.supplierName, nip: st.supplierNip },
        nabywca: { nazwa: 'PESAM', nip: '' },
        dokument: {
          typ: st.docType,
          numer: st.invoiceNumber,
          dataWystawienia: st.issueDate,
          waluta: 'PLN',
        },
        tabelaPozycji: [],
        podsumowanie: { razemNetto: st.totalNet, razemVat: 0, razemBrutto: st.totalGross },
        walidacjaMatematyczna: { poprawna: true, liczbaBledow: 0, liczbaTestow: 0, liczbaPozytywnych: 0 },
        polaDodatkowe: { przypisanaBudowa: st.siteName },
        ...(st.obiegPodpisow ? { obiegPodpisow: st.obiegPodpisow } : {}),
      } as unknown as IncomingDocumentRecord;
    }
    const rep = reports.find((r) => (r.meta.invoiceIds ?? []).includes(sigMenuDocId));
    if (rep) {
      return {
        meta: {
          documentId: sigMenuDocId,
          processedAtIso: rep.createdAtIso,
          templateId: '',
          templateName: '',
          templateVersion: 1,
          templateLifecycleStatus: 'ACTIVE',
          routingPath: 'FAST_PATH',
          modelStrategy: '',
        },
        dostawca: { nazwa: rep.meta.supplierName, nip: rep.meta.supplierNip },
        nabywca: { nazwa: 'PESAM', nip: '' },
        dokument: {
          typ: 'FAKTURA_VAT',
          numer: rep.meta.invoiceNumbers?.[0] || sigMenuDocId,
          dataWystawienia: rep.meta.monthKey || '',
          waluta: 'PLN',
        },
        tabelaPozycji: [],
        podsumowanie: {
          razemNetto: rep.bilans?.sumaFakturNetto ?? 0,
          razemVat: 0,
          razemBrutto: rep.podpisy?.sumaFakturBrutto ?? null,
        },
        walidacjaMatematyczna: { poprawna: true, liczbaBledow: 0, liczbaTestow: 0, liczbaPozytywnych: 0 },
        polaDodatkowe: { przypisanaBudowa: rep.meta.siteName },
      } as unknown as IncomingDocumentRecord;
    }
    return null;
  }, [sigMenuDocId, incomingRecords, standaloneInvoices, reports]);

  const handleSaveSignatureDecisionFromDesk = async (payload: SignatureDecisionPayload) => {
    setSavingSigDecision(true);
    setError(null);
    try {
      const token = await getAuthToken();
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
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setError(json?.error || 'Nie udało się zapisać decyzji o podpisie.');
      } else {
        setSigMenuDocId(null);
        setNotice('✅ Zapisano decyzję o podpisie kierownika.');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('pesam-acceptances-updated'));
        }
        await loadData();
      }
    } catch {
      setError('Błąd połączenia przy zapisie decyzji o podpisie.');
    } finally {
      setSavingSigDecision(false);
    }
  };

  const handleStamp = async (decision: 'ZAAKCEPTOWANO' | 'UWAGI') => {
    if (!focusedReport) return;
    setStamping(true);
    setError(null);
    try {
      if (dirty) await handleSaveBatch();
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'STAMP_APPROVAL',
          reportId: focusedReport.id,
          stampRole: 'DYREKTOR',
          operatorName: activeOperator.name,
          decision,
          comment: directorComment.trim(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: SettlementReportRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        setError(json.error || 'Nie udało się zapisać decyzji Dyrektora.');
      } else {
        setReports((prev) => prev.map((r) => (r.id === json.report!.id ? json.report! : r)));
        setDirectorComment('');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('pesam-acceptances-updated'));
        }
        setNotice(
          decision === 'ZAAKCEPTOWANO'
            ? '✅ Podpisano jako Dyrektor i przekazano do Pulpitu Szefa.'
            : '↩️ Zgłoszono uwagi i zwrócono rozliczenie do Biura.'
        );
      }
    } catch {
      setError('Błąd połączenia podczas zatwierdzania.');
    } finally {
      setStamping(false);
    }
  };

  // Sidebar width resize
  const sidebarWidth = liveSidebarW ?? prefs.sidebarWidthPx ?? 300;
  const onStartSidebarResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    sidebarDragRef.current = { startX: e.clientX, startW: sidebarWidth };
    const onMove = (ev: PointerEvent) => {
      if (!sidebarDragRef.current) return;
      const nextW = Math.max(220, Math.min(480, Math.round(sidebarDragRef.current.startW + (ev.clientX - sidebarDragRef.current.startX))));
      setLiveSidebarW(nextW);
    };
    const onUp = (ev: PointerEvent) => {
      if (!sidebarDragRef.current) return;
      const finalW = Math.max(220, Math.min(480, Math.round(sidebarDragRef.current.startW + (ev.clientX - sidebarDragRef.current.startX))));
      sidebarDragRef.current = null;
      setLiveSidebarW(null);
      persistPrefs({ sidebarWidthPx: finalW });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Drag & Drop handlers for left document list
  const onDragStartDoc = (e: React.DragEvent, key: string) => {
    e.dataTransfer.setData('text/pesam-doc-key', key);
    e.dataTransfer.effectAllowed = 'copy';
  };
  const onDropSheet = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverSheet(false);
    const key = e.dataTransfer.getData('text/pesam-doc-key');
    if (key) {
      addWorkspaceKey(key);
      setNotice('Dodano dokument do stołu roboczego.');
    }
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-50 p-3 flex flex-col gap-2.5 overflow-hidden text-xs'
          : 'space-y-3 text-xs'
      }
    >
      {/* Top header */}
      <div className="shrink-0 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-slate-900 truncate">
              Pulpit Dyrekcji — Arkusz Rozliczeń (Excel + Makra AI)
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              Przeciągnij dokumenty z lewego panelu lub kliknij „→”, aby pracować na całej budowie i miesiącu naraz.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold shadow-xs cursor-pointer transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Raport AI</span>
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white/25 text-[10px] font-mono font-black">
              {linkedAiReports.length > 0 ? linkedAiReports.length : aiReports.length}
            </span>
          </button>

          <span className="hidden sm:block h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            disabled={savingEdits || !dirty}
            onClick={() => void handleSaveBatch()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingEdits ? 'Zapisuję…' : dirty ? 'Zapisz zmiany *' : 'Zapisano'}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Wyjdź' : 'Full screen'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Odśwież
          </button>
        </div>
      </div>

      {error && (
        <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-900 font-semibold">
          {notice}
        </div>
      )}

      {/* Two-tier filter bar */}
      <DirectorFilterBar
        queueFilter={queueFilter}
        onChangeQueue={(q) => {
          setQueueFilter(q);
          updateFilterPrefs({ lastQueueFilter: q });
        }}
        counts={counts}
        siteFilter={siteFilter}
        onChangeSite={(s) => {
          setSiteFilter(s);
          updateFilterPrefs({ lastSiteFilter: s });
        }}
        siteOptions={siteOptionsWithCounts}
        monthFilter={monthFilter}
        onChangeMonth={(m) => {
          setMonthFilter(m);
          updateFilterPrefs({ lastMonthFilter: m });
        }}
        monthOptions={monthOptions}
        typeFilter={typeFilter}
        onChangeType={(t) => {
          setTypeFilter(t);
          updateFilterPrefs({ lastTypeFilter: t });
        }}
        signatureFilter={signatureFilter}
        onChangeSignature={(s) => {
          setSignatureFilter(s);
          updateFilterPrefs({ lastSignatureFilter: s });
        }}
        problemsOnly={problemsOnly}
        onToggleProblemsOnly={() => setProblemsOnly((p) => !p)}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
        onResetRefinements={() => {
          setSiteFilter('ALL');
          setMonthFilter('ALL');
          setTypeFilter('ALL');
          setSignatureFilter('ALL');
          setProblemsOnly(false);
          setSearchQuery('');
          updateFilterPrefs({
            lastSiteFilter: 'ALL',
            lastMonthFilter: 'ALL',
            lastTypeFilter: 'ALL',
            lastSignatureFilter: 'ALL',
          });
        }}
      />

      {/* Collapsible contract budget, guarantees & Biuro protocol notes bar */}
      {(() => {
        const progressItems = reports.flatMap((r) => r.postepUmow ?? []);
        const protoNotes = reports.flatMap((r) => r.przypomnieniaProtokolow ?? []);
        if (progressItems.length === 0 && protoNotes.length === 0) return null;
        const uniqueContracts = Array.from(
          new Map(progressItems.map((p) => [p.contractDocumentId, p])).values()
        );
        const totalContracted = uniqueContracts.reduce(
          (a, c) => a + (c.totalContractNet ?? c.settledNet + c.remainingNet),
          0
        );
        const totalSettled = uniqueContracts.reduce((a, c) => a + c.settledNet, 0);
        return (
          <details className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-1.5 text-xs">
            <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 font-bold text-indigo-950">
              <span>
                Budżet umów na budowach ({uniqueContracts.length} umów · zafakturowano{' '}
                <span className="font-mono">{totalSettled.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł</span> /{' '}
                <span className="font-mono">{totalContracted.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł</span>)
              </span>
              {protoNotes.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                  Rozliczono bez protokołu: {protoNotes.length}
                </span>
              )}
            </summary>
            <div className="mt-2 space-y-1.5 pb-1">
              {uniqueContracts.map((cp) => {
                const denom = cp.totalContractNet ?? cp.settledNet + cp.remainingNet;
                const pct = denom > 0 ? Math.min(100, Math.round((cp.settledNet / denom) * 100)) : 0;
                const ctx = contextDocuments.find((c) => c.meta.documentId === cp.contractDocumentId);
                return (
                  <div
                    key={cp.contractDocumentId}
                    className="rounded-lg bg-white border border-indigo-100 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {cp.supplierName} · Umowa <span className="font-mono">{cp.contractNumber}</span>{' '}
                        <span className="text-slate-500 font-normal">
                          (etapy: {cp.settledStagesCount}/{cp.totalStagesCount})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {ctx?.warunkiFinansowe?.kaucjaGwarancyjna && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                            Kaucja: {ctx.warunkiFinansowe.kaucjaGwarancyjna}
                          </span>
                        )}
                        {typeof ctx?.warunkiFinansowe?.gwarancjaMiesiace === 'number' && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                            Gwarancja: {ctx.warunkiFinansowe.gwarancjaMiesiace} mies.
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-44 shrink-0 space-y-0.5">
                      <div className="flex justify-between font-mono text-[10px] font-bold">
                        <span>{pct}%</span>
                        <span>zostało {cp.remainingNet.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-indigo-600" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        );
      })()}

      {/* Main split pane: resizable left document list + spreadsheet workspace */}
      <div className={`flex items-stretch gap-0 ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        {sidebarCollapsed && (
          <div className="shrink-0 mr-2 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Pokaż panel dokumentów"
              className="inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer shadow-2xs"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {!sidebarCollapsed && (
          <>
            <aside
              style={{ width: sidebarWidth }}
              className="shrink-0 rounded-2xl border border-slate-200 bg-white flex flex-col overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    title="Ukryj panel dokumentów"
                    className="p-1 rounded hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-extrabold text-slate-800 text-[11px] truncate">
                    Dokumenty ({filteredReports.length + filteredStandalone.length})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleLoadAllVisible}
                    title="Dodaj wszystkie widoczne do stołu roboczego"
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    <Layers className="w-2.5 h-2.5" />
                    Wszystkie →
                  </button>
                  {workspaceKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setWorkspaceKeys([])}
                      title="Wyczyść stół roboczy"
                      className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className={`divide-y divide-slate-100 overflow-y-auto ${isFullscreen ? 'flex-1' : 'max-h-[68vh]'}`}>
                {loading ? (
                  <div className="p-6 text-center text-slate-500">Ładuję dokumenty…</div>
                ) : filteredReports.length === 0 && filteredStandalone.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    Brak dokumentów w wybranym filtrze.
                  </div>
                ) : (
                  <>
                    {filteredReports.map((r) => {
                      const key = `FV_WZ:${r.id}`;
                      return (
                        <DirectorReportDocumentCard
                          key={key}
                          report={r}
                          inSheet={workspaceKeys.includes(key)}
                          expanded={Boolean(expandedWzCardIds[r.id])}
                          incomingRecords={incomingRecords}
                          loadingIncomingRecords={loadingIncomingRecords}
                          canDecideSignature={canDecideSignature}
                          onDragStart={(e) => onDragStartDoc(e, key)}
                          onFocus={() => setFocusedReportId(r.id)}
                          onToggleWorkspace={() => toggleWorkspaceKey(key)}
                          onToggleExpand={() => {
                            void ensureIncomingRecords();
                            setExpandedWzCardIds((prev) => ({ ...prev, [r.id]: !prev[r.id] }));
                          }}
                          onOpenPreview={(opts) => openReportPreview(r, opts)}
                          onOpenSignatureMenu={(invId) => {
                            void ensureIncomingRecords();
                            setSigMenuDocId(invId);
                          }}
                        />
                      );
                    })}

                    {filteredStandalone.map((inv) => {
                      const key = `FV_NO_WZ:${inv.documentId}`;
                      return (
                        <DirectorStandaloneInvoiceCard
                          key={key}
                          invoice={inv}
                          inSheet={workspaceKeys.includes(key)}
                          canDecideSignature={canDecideSignature}
                          onDragStart={(e) => onDragStartDoc(e, key)}
                          onToggleWorkspace={() => toggleWorkspaceKey(key)}
                          onOpenPreview={() => openDocumentPreview(inv.documentId)}
                          onOpenMatcher={() => setMatcherInvoice(inv)}
                          onOpenSignatureMenu={(invId) => {
                            void ensureIncomingRecords();
                            setSigMenuDocId(invId);
                          }}
                        />
                      );
                    })}
                  </>
                )}
              </div>
            </aside>

            {/* Horizontal sidebar width resize handle */}
            <div
              onPointerDown={onStartSidebarResize}
              title="Zmień szerokość panelu dokumentów"
              className="w-2 shrink-0 cursor-ew-resize hover:bg-indigo-200/70 transition rounded mx-0.5"
            />
          </>
        )}

        {/* Right: Spreadsheet Dropzone + Macro Bar + Grid + Decision Bar */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragOverSheet) setDragOverSheet(true);
          }}
          onDragLeave={() => setDragOverSheet(false)}
          onDrop={onDropSheet}
          className={`flex-1 min-w-0 flex flex-col gap-2.5 ${
            dragOverSheet ? 'ring-2 ring-indigo-500 ring-offset-2 rounded-2xl' : ''
          }`}
        >
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
            {/* Active basket summary strip */}
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span className="font-bold text-slate-800">
                  Stół roboczy: {workspaceReports.length} pakietów FV↔WZ
                  {workspaceStandalone.length > 0 ? ` + ${workspaceStandalone.length} FV bez WZ` : ''}
                  {' · '}
                  {unifiedRows.length} pozycji
                </span>
                {dragOverSheet && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white font-bold text-[10px]">
                    Upuść dokument, aby dodać do arkusza
                  </span>
                )}
              </div>
              {tempSteps && (
                <button
                  type="button"
                  onClick={() => {
                    setTempSteps(null);
                    setTempName(undefined);
                  }}
                  className="text-[10px] font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Wyczyść tymczasowy podgląd makra
                </button>
              )}
            </div>

            <DirectorSpreadsheetGrid
              rows={unifiedRows}
              siteOptions={allSiteOptions}
              customColumns={customColumns}
              activeMacroSteps={activeSteps}
              activeMacroName={activeMacroName}
              prefs={prefs}
              onPrefsChange={persistPrefs}
              onUpdateRow={handleUpdateRow}
              onOpenRowQuestion={(row) => setQuestionRow(row)}
              onOpenVirtualSplit={(row) => setSplitRow(row)}
              onPreviewDocument={openDocumentPreview}
              onPreviewRow={openRowPreview}
              onAddCustomColumn={handleAddCustomColumn}
              getAuthToken={getAuthToken}
              rowMessageCounts={rowMessageCounts}
              isFullscreen={isFullscreen}
              headerSlot={
                <DirectorMacroBar
                  macros={macros}
                  activeMacroId={tempSteps ? '__temp__' : activeMacroId}
                  onSelectMacro={(id) => {
                    setTempSteps(null);
                    setTempName(undefined);
                    setActiveMacroId(id);
                  }}
                  onOpenNewAssistant={(defaultTabGroup) => {
                    setEditingMacro(null);
                    setAssistantDefaultTabGroup(defaultTabGroup);
                    setAssistantMode('ai');
                    setAssistantOpen(true);
                  }}
                  onEditMacro={(macro, mode) => {
                    setEditingMacro(macro);
                    setAssistantDefaultTabGroup(undefined);
                    setAssistantMode(mode);
                    setAssistantOpen(true);
                  }}
                  onTogglePin={(m) => void handleTogglePin(m)}
                  onDeleteMacro={(m) => void handleDeleteMacro(m)}
                />
              }
            />
          </div>

          {/* Bottom decision bar for focused settlement report */}
          {focusedReport && (
            <div className="shrink-0 rounded-2xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 pr-28 sm:pr-36 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-indigo-900 px-2 py-0.5 rounded bg-white border border-indigo-200">
                Decyzja dla: {focusedReport.meta.invoiceNumbers.join(', ')}
              </span>
              <input
                type="text"
                value={directorComment}
                onChange={(e) => setDirectorComment(e.target.value)}
                placeholder="Krótki komentarz Dyrektora dla Szefa (lub powód zwrotu do Biura)…"
                className="flex-1 min-w-[200px] rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={stamping}
                onClick={() => void handleStamp('UWAGI')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 font-bold cursor-pointer disabled:opacity-50"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Uwagi (Biuro)
              </button>
              <button
                type="button"
                disabled={stamping}
                onClick={() => void handleStamp('ZAAKCEPTOWANO')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {stamping ? 'Zapisuję…' : 'Podpisz i przekaż do Szefa'}
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Modals & Drawers */}
      <ExecutiveReportModal
        open={reportModalOpen}
        title="Raport AI"
        subtitle={
          selectedSiteNames.length > 0
            ? `${selectedSiteNames.join(', ')}${focusedReport?.meta?.supplierName && selectedSiteNames.length === 1 ? ` · ${focusedReport.meta.supplierName}` : ''}`
            : 'Historia i generowanie raportów zarządczych'
        }
        reports={linkedAiReports}
        allReports={aiReports}
        selectedReportIds={selectedReportIds}
        selectedSiteNames={selectedSiteNames}
        availableSites={allSiteOptions}
        availableMonths={monthOptions}
        generating={generatingAi}
        generationProgress={generationProgress}
        onGenerateMode={(m) => void handleGenerateAiReport(m)}
        onReportUpdated={(updated) =>
          setAiReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
        }
        onClose={() => setReportModalOpen(false)}
        getAuthToken={getAuthToken}
      />

      <UnpairedDocMatcherModal
        open={Boolean(matcherInvoice)}
        invoiceDocumentId={matcherInvoice?.documentId ?? null}
        invoiceNumber={matcherInvoice?.invoiceNumber ?? ''}
        invoiceSiteName={matcherInvoice?.siteName ?? ''}
        invoiceSupplierName={matcherInvoice?.supplierName ?? ''}
        getAuthToken={getAuthToken}
        onLinked={() => {
          setNotice('✅ Podpięto dokument wspierający do faktury.');
          void loadData();
        }}
        onClose={() => setMatcherInvoice(null)}
      />

      <SignatureDecisionDialog
        open={Boolean(sigMenuDocId && sigMenuDocument)}
        documents={sigMenuDocument ? [sigMenuDocument] : []}
        saving={savingSigDecision}
        title="Decyzja o podpisie kierownika"
        onSubmit={handleSaveSignatureDecisionFromDesk}
        onClose={() => setSigMenuDocId(null)}
      />

      <DirectorMacroAssistantDrawer
        open={assistantOpen}
        initialMode={assistantMode}
        editingMacro={editingMacro}
        defaultTabGroup={assistantDefaultTabGroup}
        existingTabGroups={existingTabGroups}
        existingSubGroupsByTab={existingSubGroupsByTab}
        allRows={unifiedRows}
        customColumns={customColumns}
        getAuthToken={getAuthToken}
        onSaveMacro={handleSaveMacro}
        onApplyTempSteps={(steps, nm) => {
          setTempSteps(steps);
          setTempName(nm);
        }}
        onAddCustomColumn={handleAddCustomColumn}
        onClose={() => setAssistantOpen(false)}
      />

      <DirectorRowQuestionModal
        row={questionRow}
        currentUserUid={currentUserUid}
        messages={rowMessages}
        users={users}
        getAuthToken={getAuthToken}
        onMessageSent={(msg) => setRowMessages((prev) => [...prev, msg])}
        onClose={() => setQuestionRow(null)}
      />

      <DirectorVirtualSplitModal
        row={splitRow}
        siteOptions={allSiteOptions}
        onSave={handleSaveVirtualSplit}
        onClose={() => setSplitRow(null)}
      />

      {/* Fullscreen-safe Split Preview Modal (Skany FV ↔ WZ + Pozycje JSON) */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTarget(null);
          }}
        >
          <div className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <header className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    {previewTarget.kind === 'report'
                      ? `Podgląd FV ↔ WZ: ${previewTarget.report.meta.invoiceNumbers.join(', ') || previewTarget.report.id}`
                      : previewTarget.title}
                  </h3>
                  {previewTarget.kind === 'report' && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <p className="text-[10px] text-slate-500 truncate">
                        {previewTarget.report.meta.siteName} · {previewTarget.report.meta.supplierName}
                      </p>
                      {(previewTarget.report.meta.contextDocIdsMatched ?? []).map((ctxId) => {
                        const ctx = contextDocuments.find((c) => c.meta.documentId === ctxId);
                        const path = ctx?.meta?.storagePath;
                        if (!ctx || !path) return null;
                        return (
                          <button
                            key={ctxId}
                            type="button"
                            onClick={() => {
                              void (async () => {
                                const token = await getAuthToken();
                                const r = await fetch(
                                  `/api/shared/document-preview?path=${encodeURIComponent(path)}`,
                                  { headers: token ? { Authorization: `Bearer ${token}` } : {} }
                                );
                                if (!r.ok) return;
                                const blob = await r.blob();
                                const url = URL.createObjectURL(blob);
                                window.open(url, '_blank', 'noopener,noreferrer');
                              })();
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-[10px] font-bold cursor-pointer"
                            title="Otwórz oryginalny plik umowy / protokołu z chmury"
                          >
                            <FileText className="w-3 h-3" />
                            Oryginał: {ctx.dokument.typ} {ctx.dokument.numer}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                Zamknij
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {loadingIncomingRecords && incomingRecords.length === 0 ? (
                <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  Ładuję skany i pozycje dokumentów…
                </div>
              ) : previewTarget.kind === 'report' ? (
                <ReportSettlementDeskTab
                  reportRecord={previewTarget.report}
                  records={incomingRecords}
                  contextDocs={contextDocuments.filter((c) => {
                    const matched = previewTarget.report.meta.contextDocIdsMatched ?? [];
                    if (matched.includes(c.meta.documentId)) return true;
                    const rNip = String(previewTarget.report.meta.supplierNip || '').replace(/\D/g, '');
                    const cNip = String(c.dostawca?.nip || '').replace(/\D/g, '');
                    const rSite = String(previewTarget.report.meta.siteName || '').trim().toLowerCase();
                    const cSite = String(c.budowa?.przypisanaBudowa || '').trim().toLowerCase();
                    return Boolean(rNip && cNip === rNip && (!rSite || !cSite || rSite === cSite));
                  })}
                  getAuthToken={getAuthToken}
                  initialInvoiceId={previewTarget.initialInvoiceId}
                  initialWzId={previewTarget.initialWzId}
                  initialLineId={previewTarget.initialLineId}
                  renderDualScanPane={({
                    leftDoc,
                    rightDoc,
                    highlightInvLp,
                    highlightWzLp,
                    highlightInvLps,
                    highlightWzLps,
                    onSelectInvLp,
                    onSelectWzLp,
                  }) => (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <DocumentQuickPreviewPane
                        doc={leftDoc}
                        roleLabel="FAKTURA"
                        highlightLp={highlightInvLp}
                        highlightLps={highlightInvLps}
                        onSelectLine={onSelectInvLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={() => {}}
                        tall
                      />
                      <DocumentQuickPreviewPane
                        doc={rightDoc}
                        roleLabel="DOKUMENT WZ"
                        highlightLp={highlightWzLp}
                        highlightLps={highlightWzLps}
                        onSelectLine={onSelectWzLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={() => {}}
                        tall
                      />
                    </div>
                  )}
                />
              ) : (
                <DocumentQuickPreviewPane
                  doc={
                    incomingRecords.find((d) => d.meta.documentId === previewTarget.documentId) ??
                    null
                  }
                  roleLabel="FAKTURA"
                  highlightLp={previewTarget.highlightLp ?? null}
                  getAuthToken={getAuthToken}
                  onOpenFullModal={() => {}}
                  tall
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
