'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  HardHat,
  Loader2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildDeterministicDocumentSummary,
  detectDocumentShortage,
  extractDocumentSeries,
  getContractorRoleKey,
  getDocumentOriginStatus,
  inferContractorBusinessRole,
} from '@/lib/fintable/documentEnrichmentJs';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type { SemanticSearchHit } from '@/lib/fintable/semanticSearchEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import type {
  ConstructionSite,
  ContractorBusinessRole,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
} from '@/lib/fintable/types';

export type ExplorerFolderFilter =
  | 'ALL'
  | 'AUTO_SIGNED_MANAGER'
  | 'DRIVER_WAITING_MANAGER'
  | 'DISPUTES'
  | 'BIURO_REVIEW'
  | 'OPEN_WZ';

export type ExplorerGroupBy =
  | 'NONE'
  | 'SITE'
  | 'DOC_TYPE'
  | 'CONTRACTOR'
  | 'MONTH'
  | 'WORKFLOW_STATUS';

interface DocumentExplorerWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  permissions: OperatorPermissions;
  initialFolder?: ExplorerFolderFilter;
  initialDocumentId?: string | null;
  initialSiteFilter?: string;
  initialSourceFilter?: 'ALL' | 'ANDROID' | 'WEB';
  initialGroupBy?: ExplorerGroupBy;
  embedded?: boolean;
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

export function DocumentExplorerWorkspace({
  records,
  constructionSites,
  activeOperator,
  permissions,
  initialFolder = 'ALL',
  initialDocumentId = null,
  initialSiteFilter,
  initialSourceFilter = 'ALL',
  initialGroupBy = 'NONE',
  embedded = false,
  getAuthToken,
  onOpenOriginalModal,
  onOpenDocumentInWorkspace,
  onSignDocument,
  onSendToAccountingReview,
  onApproveCorrection,
  onDeleteDocument,
  onReassignDocumentSite,
}: DocumentExplorerWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeFolder, setActiveFolder] = useState<ExplorerFolderFilter>(initialFolder);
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

  const [selectedDocId, setSelectedDocId] = useState<string | null>(initialDocumentId);
  const [rightTab, setRightTab] = useState<'scan' | 'json'>('scan');
  const [zoom, setZoom] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [correctionNote, setCorrectionNote] = useState('');
  const [showCorrectionInput, setShowCorrectionInput] = useState(false);
  const [showReassignSite, setShowReassignSite] = useState(false);
  const [reassignTargetSiteId, setReassignTargetSiteId] = useState('');
  const [reassignAddAlias, setReassignAddAlias] = useState(false);
  const [isReassigningSite, setIsReassigningSite] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [disputeDocNumbers, setDisputeDocNumbers] = useState<Set<string>>(new Set());

  const [contractorRoleOverrides, setContractorRoleOverrides] = useState<
    Record<string, ContractorBusinessRole>
  >(loadContractorRoles);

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
    if (initialDocumentId) setSelectedDocId(initialDocumentId);
  }, [initialDocumentId]);

  useEffect(() => {
    try {
      localStorage.setItem(CONTRACTOR_ROLE_STORAGE_KEY, JSON.stringify(contractorRoleOverrides));
    } catch {
      // ignore
    }
  }, [contractorRoleOverrides]);

  // Pobierz lekką informację o sporach/uwagach z Messengera (/api/acceptances)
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
    return records.map((rec) => {
      const origin = getDocumentOriginStatus(rec);
      const series =
        (typeof rec.polaDodatkowe?.seriaDokumentu === 'string'
          ? rec.polaDodatkowe.seriaDokumentu
          : null) || extractDocumentSeries(rec.dokument.numer);
      const shortage = detectDocumentShortage(rec);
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
      return {
        rec,
        origin,
        series,
        shortage,
        summary,
        siteLabel,
        contractorKey,
        hasOpenDispute,
        dateKey,
        monthKey,
        hasDateIssue,
      };
    });
  }, [records, disputeDocNumbers]);

  const contractorGroups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; recs: IncomingDocumentRecord[]; totalGross: number }>();
    for (const item of enrichedRecords) {
      const existing = map.get(item.contractorKey);
      if (existing) {
        existing.recs.push(item.rec);
        existing.totalGross += item.rec.podsumowanie.razemBrutto ?? 0;
      } else {
        map.set(item.contractorKey, {
          key: item.contractorKey,
          name: item.rec.dostawca.nazwa || item.rec.dostawca.nip || 'Kontrahent',
          recs: [item.rec],
          totalGross: item.rec.podsumowanie.razemBrutto ?? 0,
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
    const map = new Map<string, { name: string; count: number; totalGross: number }>();
    for (const s of constructionSites) {
      map.set(s.name, { name: s.name, count: 0, totalGross: 0 });
    }
    for (const item of enrichedRecords) {
      const cur = map.get(item.siteLabel) ?? { name: item.siteLabel, count: 0, totalGross: 0 };
      cur.count += 1;
      cur.totalGross += item.rec.podsumowanie.razemBrutto ?? 0;
      map.set(item.siteLabel, cur);
    }
    return Array.from(map.values())
      .filter((s) => s.count > 0)
      .sort((a, b) => b.totalGross - a.totalGross);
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

  const folderCounts = useMemo(() => {
    return {
      ALL: enrichedRecords.length,
      AUTO_SIGNED_MANAGER: enrichedRecords.filter((x) => x.origin.kind === 'AUTO_SIGNED_MANAGER').length,
      DRIVER_WAITING_MANAGER: enrichedRecords.filter((x) => x.origin.kind === 'DRIVER_WAITING_MANAGER').length,
      DISPUTES: enrichedRecords.filter((x) => x.hasOpenDispute).length,
      BIURO_REVIEW: enrichedRecords.filter((x) => x.origin.needsBiuro).length,
      OPEN_WZ: enrichedRecords.filter(
        (x) => x.rec.dokument.typ === 'WZ' && x.rec.stanRozliczenia?.status !== 'ROZLICZONA'
      ).length,
    };
  }, [enrichedRecords]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRecords.filter((item) => {
      if (activeFolder === 'AUTO_SIGNED_MANAGER' && item.origin.kind !== 'AUTO_SIGNED_MANAGER') return false;
      if (activeFolder === 'DRIVER_WAITING_MANAGER' && item.origin.kind !== 'DRIVER_WAITING_MANAGER') return false;
      if (activeFolder === 'DISPUTES' && !item.hasOpenDispute) return false;
      if (activeFolder === 'BIURO_REVIEW' && !item.origin.needsBiuro) return false;
      if (
        activeFolder === 'OPEN_WZ' &&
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
      return [{ key: 'ALL', label: '', items: filteredList, totalGross: 0, totalNet: 0 }];
    }
    const map = new Map<string, { key: string; label: string; items: typeof filteredList; totalGross: number; totalNet: number }>();
    for (const item of filteredList) {
      let key = 'INNE';
      let label = 'Inne';
      if (groupBy === 'SITE') {
        key = item.siteLabel || 'Nieprzypisana';
        label = key;
      } else if (groupBy === 'DOC_TYPE') {
        key = item.rec.dokument.typ;
        label = key;
      } else if (groupBy === 'CONTRACTOR') {
        key = item.contractorKey;
        label = item.rec.dostawca.nazwa || 'Kontrahent';
      } else if (groupBy === 'MONTH') {
        key = item.monthKey || UNREADABLE_DOCUMENT_DATE_LABEL;
        label = key;
      } else if (groupBy === 'WORKFLOW_STATUS') {
        key = item.origin.kind;
        label = item.origin.label;
      }
      const cur = map.get(key) ?? { key, label, items: [], totalGross: 0, totalNet: 0 };
      cur.items.push(item);
      cur.totalGross += item.rec.podsumowanie.razemBrutto ?? 0;
      cur.totalNet += item.rec.podsumowanie.razemNetto ?? 0;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalGross - a.totalGross);
  }, [filteredList, groupBy]);

  const handleExportFilteredCsv = () => {
    const header = 'Numer;Typ;Data;Budowa;Dostawca;NIP;Netto;Brutto;Status;Zrodlo';
    const rows = filteredList.map((item) => {
      const r = item.rec;
      const src = r.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP' ? 'ANDROID' : 'WEB';
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      return [
        esc(r.dokument.numer),
        esc(r.dokument.typ),
        esc(r.dokument.dataWystawienia || item.monthKey),
        esc(item.siteLabel),
        esc(r.dostawca.nazwa),
        esc(r.dostawca.nip),
        esc(r.podsumowanie.razemNetto ?? ''),
        esc(r.podsumowanie.razemBrutto ?? ''),
        esc(item.origin.shortLabel),
        esc(src),
      ].join(';');
    });
    const csv = `\uFEFF${[header, ...rows].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesam_dokumenty_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeEntry = useMemo(() => {
    if (selectedDocId) {
      const found = filteredList.find((x) => x.rec.meta.documentId === selectedDocId);
      if (found) return found;
      const anyFound = enrichedRecords.find((x) => x.rec.meta.documentId === selectedDocId);
      if (anyFound) return anyFound;
    }
    return filteredList[0] ?? null;
  }, [filteredList, enrichedRecords, selectedDocId]);

  // Ładowanie oryginalnego skanu (IndexedDB -> Storage preview endpoint)
  useEffect(() => {
    const doc = activeEntry?.rec;
    if (!doc) {
      setPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setZoom(1);

    (async () => {
      setLoadingPreview(true);
      try {
        const local = await getDocumentOriginalFile(doc.meta.documentId);
        if (local?.dataUrl && active) {
          setPreviewUrl(local.dataUrl);
          setPreviewMime(local.mimeType || 'image/jpeg');
          setLoadingPreview(false);
          return;
        }
        const storagePath =
          typeof doc.polaDodatkowe?.storagePath === 'string'
            ? doc.polaDodatkowe.storagePath
            : null;
        if (storagePath && storagePath.startsWith('biuro_originals/')) {
          const token = getAuthToken ? await getAuthToken() : null;
          const res = await fetch(
            `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          );
          if (res.ok && active) {
            const blob = await res.blob();
            objectUrl = URL.createObjectURL(blob);
            setPreviewUrl(objectUrl);
            setPreviewMime(blob.type || 'image/jpeg');
            setLoadingPreview(false);
            return;
          }
        }
        if (active) {
          setPreviewUrl(null);
          setLoadingPreview(false);
        }
      } catch {
        if (active) {
          setPreviewUrl(null);
          setLoadingPreview(false);
        }
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeEntry?.rec.meta.documentId, getAuthToken]);

  const toggleContractorRole = (key: string, current: ContractorBusinessRole) => {
    const next: ContractorBusinessRole =
      current === 'DOSTAWCA_MATERIALOW'
        ? 'PODWYKONAWCA_USLUG'
        : current === 'PODWYKONAWCA_USLUG'
          ? 'MIESZANY'
          : 'DOSTAWCA_MATERIALOW';
    setContractorRoleOverrides((prev) => ({ ...prev, [key]: next }));
  };

  const handleCopyJson = async () => {
    if (!activeEntry) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(activeEntry.rec, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    if (!activeEntry) return;
    const blob = new Blob([JSON.stringify(activeEntry.rec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeEntry.rec.meta.documentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const queueFolders: Array<{ id: ExplorerFolderFilter; label: string; count: number; dot: string }> = [
    { id: 'ALL', label: 'Wszystkie dokumenty', count: folderCounts.ALL, dot: 'bg-slate-400' },
    { id: 'BIURO_REVIEW', label: 'Do księgowej / Biura', count: folderCounts.BIURO_REVIEW, dot: 'bg-amber-500' },
    { id: 'DRIVER_WAITING_MANAGER', label: 'Od kierowcy → Kierownik', count: folderCounts.DRIVER_WAITING_MANAGER, dot: 'bg-sky-500' },
    { id: 'AUTO_SIGNED_MANAGER', label: 'Auto-podpis kierownika', count: folderCounts.AUTO_SIGNED_MANAGER, dot: 'bg-emerald-500' },
    { id: 'DISPUTES', label: 'Uwagi i spory', count: folderCounts.DISPUTES, dot: 'bg-rose-500' },
    { id: 'OPEN_WZ', label: 'Otwarte WZ bez FV', count: folderCounts.OPEN_WZ, dot: 'bg-indigo-500' },
  ];

  const activeDoc = activeEntry?.rec ?? null;
  const activeRole = activeEntry
    ? contractorRoleByKey.get(activeEntry.contractorKey) ?? 'DOSTAWCA_MATERIALOW'
    : 'DOSTAWCA_MATERIALOW';

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col lg:flex-row ${
        embedded ? 'min-h-[600px] lg:h-[680px]' : 'min-h-[680px] lg:h-[calc(100vh-150px)]'
      }`}
    >
      {/* ================================================================= */}
      {/* KOLUMNA 1: LEWY ZWIJANY PANEL FOLDERÓW (Kolejki / Budowy / Firmy) */}
      {/* ================================================================= */}
      {sidebarOpen ? (
        <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 flex flex-col overflow-y-auto">
          <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-blue-600" />
              Foldery obiegu
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              title="Zwiń lewą kolumnę"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2 space-y-4 text-xs">
            {/* Kolejki obiegu */}
            <div className="space-y-0.5">
              {queueFolders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setActiveFolder(f.id);
                    setSelectedSite('ALL');
                    setSelectedContractorKey('ALL');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition cursor-pointer ${
                    activeFolder === f.id && selectedSite === 'ALL' && selectedContractorKey === 'ALL'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        activeFolder === f.id && selectedSite === 'ALL' && selectedContractorKey === 'ALL'
                          ? 'bg-white'
                          : f.dot
                      }`}
                    />
                    <span className="truncate">{f.label}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Budowy */}
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <HardHat className="w-3 h-3" />
                Budowy ({siteGroups.length})
              </div>
              <div className="space-y-0.5 max-h-44 overflow-y-auto">
                {siteGroups.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => {
                      setSelectedSite(selectedSite === s.name ? 'ALL' : s.name);
                      setActiveFolder('ALL');
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                      selectedSite === s.name
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-80 shrink-0">
                      {s.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Kontrahenci: Dostawcy / Podwykonawcy */}
            <div className="space-y-1.5">
              <div className="px-2 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  Kontrahenci
                </span>
              </div>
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
              <div className="space-y-0.5 max-h-52 overflow-y-auto">
                {contractorGroups
                  .filter((g) => {
                    if (contractorTypeFilter === 'PODWYKONAWCA') return g.role !== 'DOSTAWCA_MATERIALOW';
                    if (contractorTypeFilter === 'DOSTAWCA') return g.role !== 'PODWYKONAWCA_USLUG';
                    return true;
                  })
                  .slice(0, 20)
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
            </div>
          </div>
        </aside>
      ) : (
        <div className="shrink-0 border-r border-slate-200 bg-slate-50 p-1.5 flex lg:flex-col items-center">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
            title="Rozwiń kolumnę folderów"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* KOLUMNA 2: ŚRODKOWA LISTA DOKUMENTÓW + FILTRY                     */}
      {/* ================================================================= */}
      <section className="w-full lg:w-[360px] xl:w-[400px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 bg-white">
        <div className="p-3 border-b border-slate-200 space-y-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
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
                placeholder="Szukaj nr, firmy, kodu towaru, materiału..."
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
                title="Wyszukaj po znaczeniu w dokumentach WZ/FV oraz umowach i protokołach"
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
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 space-y-1.5 max-h-56 overflow-y-auto">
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
                  title="Zamknij wyniki po znaczeniu"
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
                        setSelectedDocId(hit.documentId);
                      }
                    }}
                    className="w-full text-left rounded-md border border-indigo-100 bg-white hover:bg-indigo-50 px-2.5 py-1.5 text-[11px] transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        {hit.docNumber}{' '}
                        <span className="font-normal text-slate-500">· {hit.docType}</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          hit.kind === 'CONTEXT_DOC'
                            ? 'bg-purple-50 text-purple-800 border border-purple-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {hit.kind === 'CONTEXT_DOC'
                          ? 'Umowa / Kontekst (0 zł kosztu)'
                          : `${Math.round(hit.combinedScore * 100)}%`}
                      </span>
                    </div>
                    <div className="text-slate-600 truncate">
                      {hit.supplierName} · {hit.siteName}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {hit.matchedSnippet}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Filtr miesiąca"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Wszystkie miesiące</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtr typu dokumentu"
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Wszystkie typy</option>
              <option value="WZ">WZ</option>
              <option value="FAKTURA_VAT">Faktura VAT</option>
              <option value="FAKTURA_ZALICZKOWA">Zaliczkowa</option>
              <option value="PARAGON">Paragon</option>
              <option value="KOREKTA">Korekta</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Filtr źródła"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | 'ANDROID' | 'WEB')}
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Źródło: wszystkie</option>
              <option value="ANDROID">Android (kierowcy)</option>
              <option value="WEB">Biuro (Web)</option>
            </select>
            <select
              aria-label="Filtr rozliczenia"
              value={settlementFilter}
              onChange={(e) => setSettlementFilter(e.target.value as 'ALL' | 'OTWARTA' | 'ROZLICZONA')}
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Rozliczenie: wszystkie</option>
              <option value="OTWARTA">Otwarte / nierozliczone</option>
              <option value="ROZLICZONA">Rozliczone</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Segreguj i grupuj według"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as ExplorerGroupBy)}
              className="flex-1 min-w-0 rounded-lg border border-blue-200 bg-blue-50/60 px-2 py-1 text-[11px] font-bold text-blue-900"
            >
              <option value="NONE">Segreguj: Płaska lista</option>
              <option value="SITE">Segreguj: Wg budów</option>
              <option value="DOC_TYPE">Segreguj: Wg typów</option>
              <option value="CONTRACTOR">Segreguj: Wg kontrahentów</option>
              <option value="MONTH">Segreguj: Wg miesięcy</option>
              <option value="WORKFLOW_STATUS">Segreguj: Wg statusu obiegu</option>
            </select>
            <button
              type="button"
              onClick={handleExportFilteredCsv}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0"
              title="Eksportuj przefiltrowaną listę do CSV"
            >
              <Download className="w-3 h-3" />
              CSV
            </button>
          </div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between">
            <span>
              Wyników: <strong className="text-slate-900">{filteredList.length}</strong>
            </span>
            {(selectedSite !== 'ALL' || selectedContractorKey !== 'ALL' || sourceFilter !== 'ALL' || settlementFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSite('ALL');
                  setSelectedContractorKey('ALL');
                  setSourceFilter('ALL');
                  setSettlementFilter('ALL');
                }}
                className="text-blue-700 font-semibold hover:underline cursor-pointer"
              >
                Wyczyść filtry
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Brak dokumentów spełniających wybrane filtry.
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
                  {!isCollapsed &&
                    group.items.map((item) => {
              const isSelected = activeDoc?.meta.documentId === item.rec.meta.documentId;
              return (
                <div
                  key={item.rec.meta.documentId}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedDocId(item.rec.meta.documentId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDocId(item.rec.meta.documentId);
                    }
                  }}
                  className={`group w-full p-3 text-left transition cursor-pointer space-y-1.5 ${
                    isSelected ? 'bg-blue-50/80 border-l-4 border-l-blue-600' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.rec.dokument.numer}
                        </span>
                        {item.series && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-600">
                            {item.series}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 truncate">
                        {item.rec.dostawca.nazwa}
                      </div>
                    </div>
                    <div className="flex items-start gap-1.5 shrink-0">
                      <div className="text-right">
                        <div className="text-xs font-mono font-bold tabular-nums text-slate-900">
                          {fmtMoney(item.rec.podsumowanie.razemBrutto ?? 0)} zł
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {item.hasDateIssue ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-800 font-sans font-semibold">
                              {UNREADABLE_DOCUMENT_DATE_LABEL}
                            </span>
                          ) : (
                            item.rec.dokument.dataWystawienia
                          )}
                        </div>
                      </div>
                      {permissions.canDeleteDocuments && onDeleteDocument && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Usunąć dokument ${item.rec.dokument.numer}?`)) {
                              onDeleteDocument(item.rec.meta.documentId);
                            }
                          }}
                          className="p-1 rounded-md border border-transparent text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition cursor-pointer"
                          title="Usuń dokument"
                          aria-label={`Usuń dokument ${item.rec.dokument.numer}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Deterministyczny 1-zdaniowy skrót JS (0 zł AI) */}
                  <div className="text-[11px] text-slate-500 line-clamp-1">{item.summary}</div>

                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${item.origin.badgeClass}`}
                    >
                      {item.origin.shortLabel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium truncate max-w-[140px]">
                      {item.siteLabel}
                    </span>
                    {item.shortage.hasShortage && (
                      <span className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-800 text-[10px] font-bold">
                        Brak: {item.shortage.shortageQty || item.shortage.shortageValue}
                      </span>
                    )}
                    {item.hasOpenDispute && (
                      <span className="px-1.5 py-0.5 rounded border border-rose-300 bg-rose-600 text-white text-[10px] font-bold">
                        Spór
                      </span>
                    )}
                  </div>
                </div>
              );
            })
                }
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* KOLUMNA 3: PRAWA POŁOWA — SKAN + MESSENGER / DRZEWKO JSON          */}
      {/* ================================================================= */}
      <section className="flex-1 min-w-0 flex flex-col bg-slate-50/40 min-h-0">
        {!activeDoc || !activeEntry ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-xs text-slate-500 gap-2">
            <FileText className="w-9 h-9 text-slate-300" />
            <div>Wybierz dokument z listy, aby zobaczyć oryginał, obieg podpisów i drzewko JSON.</div>
          </div>
        ) : (
          <>
            {/* Nagłówek wybranego dokumentu */}
            <div className="shrink-0 px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-extrabold text-slate-900 truncate">
                    {activeDoc.dokument.numer}
                  </h3>
                  <button
                    type="button"
                    onClick={() => toggleContractorRole(activeEntry.contractorKey, activeRole)}
                    title="Kliknij, aby przełączyć typ kontrahenta: Dostawca / Podwykonawca / Mieszany"
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer ${
                      getContractorRoleBadge(activeRole).cls
                    }`}
                  >
                    {getContractorRoleBadge(activeRole).label} ↻
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {activeDoc.dostawca.nazwa} · NIP {activeDoc.dostawca.nip} · Budowa: {activeEntry.siteLabel}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setRightTab('scan')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${
                      rightTab === 'scan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Skan i Obieg
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('json')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${
                      rightTab === 'json' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    Drzewko JSON
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDocumentInWorkspace(activeDoc.meta.documentId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Fiszki
                </button>
                <button
                  type="button"
                  onClick={() => onOpenOriginalModal(activeDoc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                  title="Otwórz w pełnym oknie z Lupą AI"
                >
                  Lupa AI
                </button>
                {permissions.canDeleteDocuments && onDeleteDocument && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Usunąć dokument ${activeDoc.dokument.numer}?`)) {
                        onDeleteDocument(activeDoc.meta.documentId);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-[11px] font-semibold cursor-pointer"
                    title="Usuń dokument"
                    aria-label={`Usuń dokument ${activeDoc.dokument.numer}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Usuń</span>
                  </button>
                )}
              </div>
            </div>

            {rightTab === 'scan' ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                {/* Podgląd oryginału z zoomem */}
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-3 py-1.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">Oryginał dokumentu</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(1))))}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div
                    className="h-[340px] overflow-auto bg-slate-100 flex items-center justify-center p-2"
                    onWheel={(e) => {
                      if (e.ctrlKey || e.metaKey) {
                        e.preventDefault();
                        setZoom((z) =>
                          Math.max(0.6, Math.min(2.6, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))
                        );
                      }
                    }}
                  >
                    {loadingPreview ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Ładowanie oryginału...
                      </div>
                    ) : previewUrl ? (
                      previewMime.includes('pdf') ? (
                        <iframe
                          src={previewUrl}
                          title={activeDoc.dokument.numer}
                          className="w-full h-full border-0 rounded bg-white"
                        />
                      ) : (
                        <img
                          src={previewUrl}
                          alt={activeDoc.dokument.numer}
                          style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                          className="max-w-full rounded shadow-sm bg-white transition-transform"
                        />
                      )
                    ) : (
                      <div className="text-center text-xs text-slate-500 space-y-1.5">
                        <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                        <div>Brak lokalnego pliku obrazu — zobacz pozycje w zakładce „Drzewko JSON”.</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Wątek Obiegu i Messengera (Kierowca -> Kierownik -> Księgowa) */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-blue-600" />
                      Status obiegu i potwierdzenia
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${activeEntry.origin.badgeClass}`}
                    >
                      {activeEntry.origin.label}
                    </span>
                  </div>

                  {/* Oś czasu zdarzeń */}
                  <div className="space-y-2 text-[11px]">
                    {activeDoc.obiegPodpisow?.wprowadzil && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          Wprowadził: {activeDoc.obiegPodpisow.wprowadzil.osoba} (
                          {activeDoc.obiegPodpisow.wprowadzil.rola})
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {activeDoc.obiegPodpisow.powodStatusu} ·{' '}
                          {activeDoc.obiegPodpisow.wprowadzil.czasIso.slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    )}

                    {typeof activeDoc.polaDodatkowe?.driverNoteComment === 'string' &&
                      activeDoc.polaDodatkowe.driverNoteComment.trim() && (
                        <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-950">
                          <div className="font-semibold">Notatka kierowcy z terenu:</div>
                          <div className="mt-0.5">{activeDoc.polaDodatkowe.driverNoteComment}</div>
                        </div>
                      )}

                    {activeDoc.polaDodatkowe?.budowaDoPotwierdzenia === true && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2">
                        <Building2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Budowa do potwierdzenia</div>
                          <div>
                            {typeof activeDoc.polaDodatkowe?.wykrytaLokalizacja === 'string' &&
                            activeDoc.polaDodatkowe.wykrytaLokalizacja.trim()
                              ? `Wykryto na skanie: „${activeDoc.polaDodatkowe.wykrytaLokalizacja}” — wybierz właściwą budowę przyciskiem „Zmień budowę”.`
                              : 'Nie dopasowano jednoznacznie budowy — wybierz właściwą budowę przyciskiem „Zmień budowę”.'}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeDoc.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Wysłane do księgowej</div>
                          <div>{activeDoc.obiegKorekty.requestReason || 'Do weryfikacji'}</div>
                        </div>
                      </div>
                    )}

                    {activeEntry.shortage.hasShortage && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-950 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Wykryto kolumnę „Brak” (częściowe wydanie)</div>
                          <div>
                            Brakująca ilość: {activeEntry.shortage.shortageQty}
                            {activeEntry.shortage.shortageValue > 0
                              ? ` · wartość: ${fmtMoney(activeEntry.shortage.shortageValue)} zł`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeEntry.origin.isSigned && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <strong>Podpisany cyfrowo</strong>
                          {activeDoc.obiegPodpisow?.podpisal
                            ? ` przez ${activeDoc.obiegPodpisow.podpisal}`
                            : ''}
                          {activeDoc.obiegPodpisow?.podpisanoIso
                            ? ` · ${activeDoc.obiegPodpisow.podpisanoIso.slice(0, 16).replace('T', ' ')}`
                            : ''}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Przyciski szybkiej decyzji */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!activeEntry.origin.isSigned && permissions.canSignDocuments && (
                        <button
                          type="button"
                          onClick={() =>
                            onSignDocument(activeDoc.meta.documentId, activeOperator.name)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Podpisz odbiór
                        </button>
                      )}

                      {activeDoc.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' &&
                        permissions.canApproveCorrections && (
                          <button
                            type="button"
                            onClick={() => onApproveCorrection(activeDoc.meta.documentId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Zatwierdź korektę
                          </button>
                        )}

                      {permissions.canSendToAccountingReview && (
                        <button
                          type="button"
                          onClick={() => setShowCorrectionInput((v) => !v)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Przekaż do księgowej
                        </button>
                      )}

                      {onReassignDocumentSite && constructionSites.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextOpen = !showReassignSite;
                            setShowReassignSite(nextOpen);
                            if (nextOpen) {
                              const currentId =
                                typeof activeDoc.polaDodatkowe?.budowaId === 'string'
                                  ? activeDoc.polaDodatkowe.budowaId
                                  : constructionSites[0]?.id ?? '';
                              setReassignTargetSiteId(currentId);
                              const rawHint =
                                (typeof activeDoc.polaDodatkowe?.wykrytaLokalizacja === 'string'
                                  ? activeDoc.polaDodatkowe.wykrytaLokalizacja
                                  : typeof activeDoc.polaDodatkowe?.budowaZDokumentu === 'string'
                                    ? activeDoc.polaDodatkowe.budowaZDokumentu
                                    : '') || '';
                              setReassignAddAlias(Boolean(rawHint.trim()));
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5 text-slate-600" />
                          Zmień budowę
                        </button>
                      )}
                    </div>

                    {permissions.canDeleteDocuments && onDeleteDocument && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Usunąć dokument ${activeDoc.dokument.numer}?`)) {
                            onDeleteDocument(activeDoc.meta.documentId);
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Usuń dokument"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {showCorrectionInput && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onSendToAccountingReview(
                          activeDoc.meta.documentId,
                          correctionNote.trim() || 'Wysłano do weryfikacji księgowej'
                        );
                        setCorrectionNote('');
                        setShowCorrectionInput(false);
                      }}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={correctionNote}
                        onChange={(e) => setCorrectionNote(e.target.value)}
                        placeholder="Np. błąd w cenie / nowy schemat / brak rabatu..."
                        className="flex-1 rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-1.5 text-xs focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Wyślij
                      </button>
                    </form>
                  )}

                  {showReassignSite && onReassignDocumentSite && constructionSites.length > 0 && (() => {
                    const detectedHint =
                      (typeof activeDoc.polaDodatkowe?.wykrytaLokalizacja === 'string'
                        ? activeDoc.polaDodatkowe.wykrytaLokalizacja
                        : typeof activeDoc.polaDodatkowe?.budowaZDokumentu === 'string'
                          ? activeDoc.polaDodatkowe.budowaZDokumentu
                          : '')?.trim() || '';
                    return (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const targetSite = constructionSites.find((s) => s.id === reassignTargetSiteId);
                          if (!targetSite) return;
                          setIsReassigningSite(true);
                          void Promise.resolve(
                            onReassignDocumentSite({
                              documentId: activeDoc.meta.documentId,
                              targetSiteId: targetSite.id,
                              targetSiteName: targetSite.name,
                              ...(reassignAddAlias && detectedHint ? { addAliasText: detectedHint } : {}),
                            })
                          ).finally(() => {
                            setIsReassigningSite(false);
                            setShowReassignSite(false);
                          });
                        }}
                        className="rounded-lg border border-slate-300 bg-slate-50 p-2.5 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="font-semibold text-slate-700 shrink-0">
                            Nowa budowa:
                          </label>
                          <select
                            value={reassignTargetSiteId}
                            onChange={(e) => setReassignTargetSiteId(e.target.value)}
                            className="flex-1 min-w-[180px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none"
                          >
                            {constructionSites.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={isReassigningSite || !reassignTargetSiteId}
                            className="px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            {isReassigningSite ? 'Zapisuję…' : 'Zapisz budowę'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowReassignSite(false)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-600 text-xs cursor-pointer"
                          >
                            Anuluj
                          </button>
                        </div>
                        {detectedHint && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={reassignAddAlias}
                              onChange={(e) => setReassignAddAlias(e.target.checked)}
                              className="accent-emerald-700"
                            />
                            Dopisz „{detectedHint}” jako alias wybranej budowy (historia trafi do Księgi Budowy)
                          </label>
                        )}
                      </form>
                    );
                  })()}
                </div>
              </div>
            ) : (
              /* ZAKŁADKA: DRZEWKO JSON (dla zaawansowanych — podgląd nowych pól z dokumentów) */
              <div className="flex-1 min-h-0 flex flex-col bg-slate-950 text-slate-100">
                <div className="shrink-0 px-4 py-2 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-400">
                    {activeDoc.meta.documentId}.json · {activeDoc.tabelaPozycji.length} poz.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyJson()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedJson ? 'Skopiowano!' : 'Kopiuj JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Pobierz
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-auto p-4 font-mono text-[11px] leading-relaxed">
                  <JsonTreeBranch label="meta" value={activeDoc.meta} defaultOpen={false} />
                  <JsonTreeBranch label="dostawca" value={activeDoc.dostawca} defaultOpen />
                  <JsonTreeBranch label="dokument" value={activeDoc.dokument} defaultOpen />
                  <JsonTreeBranch label="podsumowanie" value={activeDoc.podsumowanie} defaultOpen />
                  <JsonTreeBranch
                    label={`tabelaPozycji (${activeDoc.tabelaPozycji.length})`}
                    value={activeDoc.tabelaPozycji}
                    defaultOpen
                  />
                  <JsonTreeBranch
                    label="obiegPodpisow"
                    value={activeDoc.obiegPodpisow ?? null}
                    defaultOpen
                  />
                  <JsonTreeBranch
                    label="stanRozliczenia"
                    value={activeDoc.stanRozliczenia ?? null}
                    defaultOpen={false}
                  />
                  <JsonTreeBranch
                    label="audytMatematyczny"
                    value={activeDoc.audytMatematyczny}
                    defaultOpen={false}
                  />
                  <JsonTreeBranch
                    label="polaDodatkowe"
                    value={activeDoc.polaDodatkowe}
                    defaultOpen
                  />
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function JsonTreeBranch({
  label,
  value,
  defaultOpen = false,
}: {
  label: string;
  value: unknown;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-800/80 py-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-1.5 text-left text-indigo-300 hover:text-indigo-200 font-semibold cursor-pointer"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        <span>{label}</span>
      </button>
      {open && (
        <pre className="mt-1 pl-5 text-slate-200 whitespace-pre-wrap break-words">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}
