'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileText,
  GripVertical,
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
import { DirectorRowQuestionModal } from './DirectorRowQuestionModal';
import { DirectorSpreadsheetGrid } from './DirectorSpreadsheetGrid';
import { DirectorVirtualSplitModal } from './DirectorVirtualSplitModal';
import { ExecutiveReportModal } from './ExecutiveReportModal';
import { ReportSettlementDeskTab } from './SettlementStapledDesk';
import { DocumentQuickPreviewPane } from './SiteSettlementWorkspace';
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

type DirectorFilter =
  | 'TO_DIRECTOR'
  | 'ROUTED_TO_ME'
  | 'HISTORY'
  | 'TO_BOSS'
  | 'APPROVED'
  | 'NO_WZ'
  | 'ALL';

const LOCAL_PREFS_KEY = 'pesam_director_sheet_prefs_v1';

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function stageBadge(stage: SettlementReportRecord['obiegAkceptacji']['etap']): {
  label: string;
  cls: string;
} {
  switch (stage) {
    case 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA':
      return { label: 'Do podpisu Dyrektora', cls: 'bg-amber-50 text-amber-900 border-amber-300' };
    case 'PODPISANE_DYREKTOR_DO_PREZESA':
      return { label: 'Do podpisu Prezesa', cls: 'bg-indigo-50 text-indigo-900 border-indigo-300' };
    case 'ZATWIERDZONE_PREZES':
      return { label: 'Zatwierdzone', cls: 'bg-emerald-50 text-emerald-900 border-emerald-300' };
    default:
      return { label: 'Uwagi / Biuro', cls: 'bg-rose-50 text-rose-900 border-rose-300' };
  }
}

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

  const [queueFilter, setQueueFilter] = useState<DirectorFilter>('TO_DIRECTOR');
  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');

  // Workspace basket: keys like "FV_WZ:<id>" or "FV_NO_WZ:<docId>"
  const [workspaceKeys, setWorkspaceKeys] = useState<string[]>([]);
  const [focusedReportId, setFocusedReportId] = useState<string | null>(null);
  const [dragOverSheet, setDragOverSheet] = useState(false);

  // Fullscreen & sidebar layout prefs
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
  const [liveSidebarW, setLiveSidebarW] = useState<number | null>(null);
  const prefsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidebarDragRef = useRef<{ startX: number; startW: number } | null>(null);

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
        };
        const docs = json.documents ?? json.records ?? [];
        if (json.success && Array.isArray(docs)) {
          setIncomingRecords(docs);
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

      if (deskData?.desktop?.directorSheetPrefs) {
        setPrefs((prev) => ({ ...prev, ...deskData.desktop!.directorSheetPrefs }));
      }
    } catch {
      setError('Błąd połączenia przy ładowaniu Pulpitu Dyrekcji.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allSiteOptions = useMemo(() => {
    const names = new Set<string>(constructionSites.map((s) => s.name));
    for (const r of reports) if (r.meta?.siteName) names.add(r.meta.siteName);
    for (const i of standaloneInvoices) if (i.siteName) names.add(i.siteName);
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [constructionSites, reports, standaloneInvoices]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) if (r.meta?.monthKey) set.add(r.meta.monthKey);
    for (const i of standaloneInvoices) if (i.monthKey) set.add(i.monthKey);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports, standaloneInvoices]);

  const filteredReports = useMemo(() => {
    if (queueFilter === 'NO_WZ') return [];
    return reports.filter((r) => {
      const stage = r.obiegAkceptacji?.etap;
      if (queueFilter === 'TO_DIRECTOR' && stage !== 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA') return false;
      if (queueFilter === 'ROUTED_TO_ME' && r.obiegAkceptacji?.routing?.assignedToUid !== activeOperator.id) return false;
      if (
        queueFilter === 'HISTORY' &&
        stage !== 'PODPISANE_DYREKTOR_DO_PREZESA' &&
        stage !== 'ZATWIERDZONE_PREZES'
      ) {
        return false;
      }
      if (queueFilter === 'TO_BOSS' && stage !== 'PODPISANE_DYREKTOR_DO_PREZESA') return false;
      if (queueFilter === 'APPROVED' && stage !== 'ZATWIERDZONE_PREZES') return false;
      if (siteFilter !== 'ALL' && r.meta?.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && r.meta?.monthKey !== monthFilter) return false;
      return true;
    });
  }, [reports, queueFilter, siteFilter, monthFilter, activeOperator.id]);

  const filteredStandalone = useMemo(() => {
    if (queueFilter !== 'ALL' && queueFilter !== 'NO_WZ') return [];
    return standaloneInvoices.filter((i) => {
      if (siteFilter !== 'ALL' && i.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && i.monthKey !== monthFilter) return false;
      return true;
    });
  }, [standaloneInvoices, queueFilter, siteFilter, monthFilter]);

  const counts = useMemo(() => ({
    toDirector: reports.filter((r) => r.obiegAkceptacji?.etap === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA').length,
    routedToMe: reports.filter((r) => r.obiegAkceptacji?.routing?.assignedToUid === activeOperator.id).length,
    toBoss: reports.filter((r) => r.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA').length,
    approved: reports.filter((r) => r.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES').length,
    history: reports.filter(
      (r) =>
        r.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA' ||
        r.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES'
    ).length,
    noWz: standaloneInvoices.length,
    all: reports.length + standaloneInvoices.length,
  }), [reports, standaloneInvoices, activeOperator.id]);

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

  const handleGenerateAiReport = async () => {
    const targetIds = workspaceReports.map((r) => r.id);
    if (targetIds.length === 0 && focusedReport) targetIds.push(focusedReport.id);
    if (targetIds.length === 0) return;
    setGeneratingAi(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/report-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportIds: targetIds,
          monthKey: focusedReport?.meta?.monthKey,
          saveToHistory: true,
          adHocPrompt: `Raport dla Dyrekcji (${targetIds.length} pakietów rozliczeń). Podsumuj spięcie FV↔WZ, podpisane dokumenty, korekty Dyrektora i kluczowe wnioski.`,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: GeneratedExecutiveReport;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        setError(json.error || 'Nie udało się wygenerować raportu AI.');
      } else {
        setAiReports((prev) => [json.report!, ...prev]);
        setReportModalOpen(true);
        setNotice('✅ Wygenerowano raport AI.');
      }
    } catch {
      setError('Błąd połączenia z Agentem Raportowcem.');
    } finally {
      setGeneratingAi(false);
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            Raport AI &amp; Ślad ({linkedAiReports.length})
          </button>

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

      {/* Filter bar */}
      <div className="shrink-0 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          title={sidebarCollapsed ? 'Pokaż panel dokumentów' : 'Ukryj panel dokumentów'}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
          Dokumenty
        </button>

        {(
          [
            { id: 'TO_DIRECTOR', label: `Do podpisu (${counts.toDirector})` },
            { id: 'ROUTED_TO_ME', label: `Do mnie (${counts.routedToMe})` },
            { id: 'HISTORY', label: `Historia (${counts.history})` },
            { id: 'NO_WZ', label: `FV bez WZ (${counts.noWz})` },
            { id: 'ALL', label: `Wszystkie (${counts.all})` },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setQueueFilter(c.id)}
            className={`px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${
              queueFilter === c.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}

        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="ml-auto rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold"
        >
          <option value="ALL">Wszystkie budowy</option>
          {allSiteOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold"
        >
          <option value="ALL">Wszystkie miesiące</option>
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Main split pane: resizable left document list + spreadsheet workspace */}
      <div className={`flex items-stretch gap-0 ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        {!sidebarCollapsed && (
          <>
            <aside
              style={{ width: sidebarWidth }}
              className="shrink-0 rounded-2xl border border-slate-200 bg-white flex flex-col overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-1">
                <span className="font-extrabold text-slate-800 text-[11px]">
                  Dokumenty ({filteredReports.length + filteredStandalone.length})
                </span>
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
                      const inSheet = workspaceKeys.includes(key);
                      const badge = stageBadge(r.obiegAkceptacji?.etap);
                      const wzExpanded = Boolean(expandedWzCardIds[r.id]);
                      const attachedWzIds = r.meta.wzIdsMatched ?? [];
                      return (
                        <div
                          key={key}
                          className={`transition ${
                            inSheet ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div
                            draggable
                            onDragStart={(e) => onDragStartDoc(e, key)}
                            className="px-2.5 pt-2.5 pb-1.5 flex items-start gap-1.5 cursor-grab active:cursor-grabbing"
                          >
                            <GripVertical className="w-3.5 h-3.5 text-slate-300 mt-1 shrink-0" />
                            <div className="flex-1 min-w-0 space-y-0.5" onClick={() => setFocusedReportId(r.id)}>
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-extrabold text-slate-900 truncate text-[11px]">
                                  {r.meta.invoiceNumbers.join(', ') || r.id}
                                </span>
                                <span className="font-mono font-bold text-slate-800 shrink-0 text-[10px]">
                                  {fmtPln(r.bilans?.sumaFakturNetto)}
                                </span>
                              </div>
                              <div className="text-[10px] font-semibold text-slate-700 truncate flex items-center gap-1">
                                <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                {r.meta.siteName}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">{r.meta.supplierName}</div>
                              <div className="pt-0.5">
                                <span className={`inline-block px-1.5 rounded-full border text-[9px] font-bold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleWorkspaceKey(key)}
                              title={inSheet ? 'Usuń ze stołu roboczego' : 'Dodaj do stołu roboczego'}
                              className={`p-1.5 rounded-lg border shrink-0 cursor-pointer transition ${
                                inSheet
                                  ? 'bg-indigo-600 text-white border-indigo-700'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
                              }`}
                            >
                              {inSheet ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          {/* Dedykowany, nieprzeciągany pasek akcji karty (łatwy do kliknięcia) */}
                          <div
                            draggable={false}
                            onDragStart={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            className="px-2.5 pb-2.5 pl-7 flex flex-wrap items-center gap-1.5"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void ensureIncomingRecords();
                                setExpandedWzCardIds((prev) => ({
                                  ...prev,
                                  [r.id]: !prev[r.id],
                                }));
                              }}
                              title="Kliknij, aby rozwinąć listę podpiętych dokumentów WZ"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-mono font-bold cursor-pointer transition"
                            >
                              {wzExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              {attachedWzIds.length} WZ
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReportPreview(r);
                              }}
                              title="Otwórz podgląd skanów i pozycji (okno dzielone FV ↔ WZ)"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Podgląd FV↔WZ
                            </button>
                          </div>

                          {wzExpanded && (
                            <div className="mx-2.5 mb-2 rounded-xl border border-blue-200 bg-white/95 p-1.5 space-y-1">
                              <div className="flex items-center justify-between px-1 text-[9px] font-extrabold uppercase text-blue-900">
                                <span>Podpięte dokumenty WZ ({attachedWzIds.length})</span>
                                {loadingIncomingRecords && incomingRecords.length === 0 && (
                                  <Loader2 className="w-2.5 h-2.5 animate-spin text-blue-600" />
                                )}
                              </div>
                              {attachedWzIds.length === 0 ? (
                                <div className="px-1 text-[10px] text-slate-400">Brak podpiętych WZ.</div>
                              ) : (
                                <div className="max-h-40 overflow-y-auto space-y-0.5">
                                  {attachedWzIds.map((wzId) => {
                                    const wzDoc = incomingRecords.find((d) => d.meta.documentId === wzId);
                                    const wzNum = wzDoc?.dokument?.numer || wzId;
                                    const wzDate = wzDoc?.dokument?.dataWystawienia || '';
                                    const wzNet = wzDoc?.podsumowanie?.razemNetto;
                                    return (
                                      <button
                                        key={wzId}
                                        type="button"
                                        onClick={() =>
                                          openReportPreview(r, {
                                            initialInvoiceId: r.meta.invoiceIds?.[0],
                                            initialWzId: wzId,
                                          })
                                        }
                                        className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-lg hover:bg-blue-50 text-left text-[10px] cursor-pointer"
                                      >
                                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 truncate">
                                          <FileText className="w-2.5 h-2.5 text-blue-600 shrink-0" />
                                          {wzNum}
                                          {wzDate ? <span className="text-slate-400 font-normal">({wzDate})</span> : null}
                                        </span>
                                        {wzNet !== undefined && wzNet !== null && (
                                          <span className="font-mono text-slate-700 shrink-0">
                                            {fmtPln(wzNet)}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {filteredStandalone.map((inv) => {
                      const key = `FV_NO_WZ:${inv.documentId}`;
                      const inSheet = workspaceKeys.includes(key);
                      return (
                        <div
                          key={key}
                          draggable
                          onDragStart={(e) => onDragStartDoc(e, key)}
                          className={`px-2.5 py-2.5 flex items-start gap-1.5 transition cursor-grab active:cursor-grabbing ${
                            inSheet ? 'bg-amber-50/80 border-l-4 border-l-amber-500' : 'hover:bg-slate-50'
                          }`}
                        >
                          <GripVertical className="w-3.5 h-3.5 text-slate-300 mt-1 shrink-0" />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-extrabold text-slate-900 truncate text-[11px]">
                                {inv.invoiceNumber}
                              </span>
                              <span className="font-mono font-bold text-slate-800 shrink-0 text-[10px]">
                                {fmtPln(inv.totalNet)}
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-slate-700 truncate flex items-center gap-1">
                              <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                              {inv.siteName}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">{inv.supplierName}</div>
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              <span className="inline-block px-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-bold">
                                FV bez WZ · {inv.monthKey}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDocumentPreview(inv.documentId);
                                }}
                                title="Podgląd skanu i pozycji faktury"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Podgląd FV
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleWorkspaceKey(key)}
                            title={inSheet ? 'Usuń ze stołu roboczego' : 'Dodaj do stołu roboczego'}
                            className={`p-1.5 rounded-lg border shrink-0 cursor-pointer transition ${
                              inSheet
                                ? 'bg-amber-500 text-white border-amber-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700'
                            }`}
                          >
                            {inSheet ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                          </button>
                        </div>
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
        title="Raport AI & Ślad Audytu"
        subtitle={
          focusedReport
            ? `${focusedReport.meta.siteName} · ${focusedReport.meta.supplierName}`
            : undefined
        }
        reports={linkedAiReports}
        generating={generatingAi}
        onGenerate={() => void handleGenerateAiReport()}
        onClose={() => setReportModalOpen(false)}
        getAuthToken={getAuthToken}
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
                    <p className="text-[10px] text-slate-500 truncate">
                      {previewTarget.report.meta.siteName} · {previewTarget.report.meta.supplierName}
                    </p>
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
