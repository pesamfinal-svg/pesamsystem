'use client';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  LayoutPanelLeft,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CONSTRUCTION_DEPARTMENTS,
  STARTER_SUBCATEGORIES,
  getDepartmentById,
} from '@/lib/fintable/categoryCatalog';
import {
  aggregateProductCatalog,
  buildCatalogLinesCsv,
  buildCostBreakdown,
  buildLedgerCsv,
  buildSiteDepartmentTree,
  computeDatabaseKpis,
  type CostGroupingDimension,
  extractSiteLabel,
  flattenIncomingLineItems,
  getDocumentApprovalStatus,
  isDocumentSigned,
} from '@/lib/fintable/documentsDatabaseAnalytics';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  hasValidDocumentDate,
} from '@/lib/shared/date-utils';
import type { ConstructionSite, DocumentApprovalStatus, IncomingDocumentRecord } from '@/lib/fintable/types';
import { IncomingDocumentsView } from './IncomingDocumentsView';
import type { OriginalPreviewRequest } from './OriginalDocumentModal';

export type DatabaseSubTab = 'incoming' | 'ledger' | 'costs' | 'catalog';

interface DocumentsDatabaseWorkspaceProps {
  activeSubTab: DatabaseSubTab;
  onSelectSubTab: (tab: DatabaseSubTab) => void;
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  onDeleteRecord: (documentId: string) => void;
  onClearAllRecords: () => void;
  onRequestUpload: () => void;
  onUpdateApproval: (
    documentId: string,
    nextStatus: 'PODPISANY_RECZNIE' | 'ZAKWESTIONOWANY'
  ) => void;
  onReassignLineCategory: (input: {
    documentId: string;
    lp: number;
    productName: string;
    supplierNip?: string;
    code?: string;
    nextCategoryId: string;
    applyToAllMatching?: boolean;
  }) => void;
  onClassifyUncategorized: () => Promise<void>;
  isClassifyingUncategorized?: boolean;
  onOpenOriginal: (req: OriginalPreviewRequest) => void;
  onOpenInWorkspace?: (documentId: string, lineNo?: number | null) => void;
  onAnalyzeInFintable?: (record: IncomingDocumentRecord) => void;
}

type SortKey = 'date' | 'gross' | 'net' | 'supplier' | 'docNo';
type ApprovalFilter = 'ALL' | 'SIGNED' | 'PENDING' | 'ALERTS';
type SiteCardTab = 'tree' | 'items' | 'docs';

function downloadTextFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function approvalBadgeInfo(status: DocumentApprovalStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'PODPISANY_AUTOMATYCZNIE':
      return { label: 'Podpisany (auto)', className: 'text-emerald-700' };
    case 'PODPISANY_RECZNIE':
      return { label: 'Podpisany', className: 'text-emerald-700' };
    case 'NIE_WYMAGA_PODPISU':
      return { label: 'Nie wymaga podpisu', className: 'text-slate-600' };
    case 'DO_DECYZJI_BIURA':
      return { label: 'Do decyzji Biura', className: 'text-indigo-700' };
    case 'ZAKWESTIONOWANY':
      return { label: 'Zakwestionowany', className: 'text-red-700' };
    default:
      return { label: 'Oczekuje', className: 'text-amber-700' };
  }
}

function CategorySelect({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (nextId: string) => void;
  compact?: boolean;
}) {
  return (
    <select
      aria-label="Kategoria budowlana"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none ${
        compact ? 'max-w-[210px] px-1.5 py-0.5 text-[11px]' : 'max-w-[240px] px-2 py-1 text-xs'
      }`}
    >
      {CONSTRUCTION_DEPARTMENTS.map((dept) => (
        <optgroup key={dept.id} label={`${dept.id} ${dept.name}`}>
          {STARTER_SUBCATEGORIES.filter((s) => s.departmentId === dept.id).map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.id} {sub.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function EmptyDatabaseState({
  title,
  description,
  onRequestUpload,
}: {
  title: string;
  description: string;
  onRequestUpload: () => void;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center space-y-3">
      <FolderOpen className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
      <div className="mx-auto max-w-md space-y-1">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <p className="text-xs leading-relaxed text-slate-600">{description}</p>
      </div>
      <div className="pt-1">
        <button
          type="button"
          onClick={onRequestUpload}
          className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Wgraj pierwszy dokument
        </button>
      </div>
    </section>
  );
}

export function DocumentsDatabaseWorkspace({
  activeSubTab,
  onSelectSubTab,
  records,
  constructionSites,
  onDeleteRecord,
  onClearAllRecords,
  onRequestUpload,
  onUpdateApproval,
  onReassignLineCategory,
  onClassifyUncategorized,
  isClassifyingUncategorized = false,
  onOpenOriginal,
  onOpenInWorkspace,
  onAnalyzeInFintable,
}: DocumentsDatabaseWorkspaceProps) {
  const [deepLinkedDocId, setDeepLinkedDocId] = useState<string | null>(null);

  // Ledger tab state
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [ledgerStatus, setLedgerStatus] = useState<'ALL' | 'VERIFIED' | 'ERROR'>('ALL');
  const [ledgerApprovalFilter, setLedgerApprovalFilter] = useState<ApprovalFilter>('ALL');
  const [ledgerDocType, setLedgerDocType] = useState<string>('ALL');
  const [ledgerSite, setLedgerSite] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Cost breakdown & Site Card state
  const [costDimension, setCostDimension] = useState<CostGroupingDimension>('site');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [siteCardTab, setSiteCardTab] = useState<SiteCardTab>('tree');
  const [siteCardSearch, setSiteCardSearch] = useState('');
  const [siteCardDeptFilter, setSiteCardDeptFilter] = useState<string>('ALL');
  const [siteCardDocApproval, setSiteCardDocApproval] = useState<ApprovalFilter>('ALL');
  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({});
  const [expandedSubs, setExpandedSubs] = useState<Record<string, boolean>>({});

  // Catalog tab state
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogDeptFilter, setCatalogDeptFilter] = useState<string>('ALL');
  const [catalogMode, setCatalogMode] = useState<'grouped' | 'lines'>('grouped');

  const kpis = useMemo(() => computeDatabaseKpis(records), [records]);

  const availableDocTypes = useMemo(
    () => Array.from(new Set(records.map((r) => r.dokument.typ))).sort(),
    [records]
  );

  const availableSites = useMemo(
    () => Array.from(new Set(records.map((r) => extractSiteLabel(r)))).sort(),
    [records]
  );

  const filteredLedgerRecords = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    const filtered = records.filter((rec) => {
      if (ledgerStatus === 'VERIFIED' && rec.audytMatematyczny.status !== 'SPÓJNY_MATEMATYCZNIE') {
        return false;
      }
      if (ledgerStatus === 'ERROR' && rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE') {
        return false;
      }
      if (ledgerApprovalFilter === 'SIGNED' && !isDocumentSigned(rec)) {
        return false;
      }
      if (
        ledgerApprovalFilter === 'PENDING' &&
        getDocumentApprovalStatus(rec) !== 'OCZEKUJE_NA_PODPIS'
      ) {
        return false;
      }
      if (ledgerApprovalFilter === 'ALERTS' && !rec.kontrolaZasadBudowy?.maNaruszenia) {
        return false;
      }
      if (ledgerDocType !== 'ALL' && rec.dokument.typ !== ledgerDocType) {
        return false;
      }
      if (ledgerSite !== 'ALL' && extractSiteLabel(rec) !== ledgerSite) {
        return false;
      }
      if (!q) return true;
      const site = extractSiteLabel(rec).toLowerCase();
      return (
        rec.dokument.numer.toLowerCase().includes(q) ||
        rec.dostawca.nazwa.toLowerCase().includes(q) ||
        rec.dostawca.nip.toLowerCase().includes(q) ||
        rec.dokument.typ.toLowerCase().includes(q) ||
        site.includes(q)
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'date':
          return (
            compareDocumentDates(a.dokument.dataWystawienia, b.dokument.dataWystawienia) *
            mult
          );
        case 'gross':
          return ((a.podsumowanie.razemBrutto ?? 0) - (b.podsumowanie.razemBrutto ?? 0)) * mult;
        case 'net':
          return ((a.podsumowanie.razemNetto ?? 0) - (b.podsumowanie.razemNetto ?? 0)) * mult;
        case 'supplier':
          return a.dostawca.nazwa.localeCompare(b.dostawca.nazwa) * mult;
        case 'docNo':
          return a.dokument.numer.localeCompare(b.dokument.numer) * mult;
      }
    });
  }, [
    records,
    ledgerQuery,
    ledgerStatus,
    ledgerApprovalFilter,
    ledgerDocType,
    ledgerSite,
    sortKey,
    sortDir,
  ]);

  const filteredLedgerKpis = useMemo(
    () => computeDatabaseKpis(filteredLedgerRecords),
    [filteredLedgerRecords]
  );

  const costGroups = useMemo(
    () => buildCostBreakdown(records, costDimension),
    [records, costDimension]
  );

  const activeCostGroup = useMemo(
    () => costGroups.find((g) => g.key === selectedGroupKey) ?? costGroups[0] ?? null,
    [costGroups, selectedGroupKey]
  );

  const activeSiteMeta = useMemo(() => {
    if (costDimension !== 'site' || !activeCostGroup) return null;
    const low = activeCostGroup.label.trim().toLowerCase();
    return constructionSites.find((s) => s.name.trim().toLowerCase() === low) ?? null;
  }, [costDimension, activeCostGroup, constructionSites]);

  const activeSiteDepartmentTree = useMemo(
    () => (activeCostGroup && costDimension === 'site' ? buildSiteDepartmentTree(activeCostGroup.documents) : []),
    [activeCostGroup, costDimension]
  );

  const activeSiteFlatLines = useMemo(() => {
    if (!activeCostGroup || costDimension !== 'site') return [];
    const lines = flattenIncomingLineItems(activeCostGroup.documents);
    const q = siteCardSearch.trim().toLowerCase();
    return lines.filter((r) => {
      if (siteCardDeptFilter === 'REVIEW_9902' && r.categoryId !== '99.02') return false;
      if (
        siteCardDeptFilter !== 'ALL' &&
        siteCardDeptFilter !== 'REVIEW_9902' &&
        r.departmentId !== siteCardDeptFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        r.documentNumber.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q) ||
        r.categoryId.includes(q)
      );
    });
  }, [activeCostGroup, costDimension, siteCardSearch, siteCardDeptFilter]);

  const activeSiteFilteredDocs = useMemo(() => {
    if (!activeCostGroup || costDimension !== 'site') return [];
    const q = siteCardSearch.trim().toLowerCase();
    return activeCostGroup.documents.filter((doc) => {
      if (siteCardDocApproval === 'SIGNED' && !isDocumentSigned(doc)) return false;
      if (
        siteCardDocApproval === 'PENDING' &&
        getDocumentApprovalStatus(doc) !== 'OCZEKUJE_NA_PODPIS'
      ) {
        return false;
      }
      if (siteCardDocApproval === 'ALERTS' && !doc.kontrolaZasadBudowy?.maNaruszenia) return false;
      if (!q) return true;
      return (
        doc.dokument.numer.toLowerCase().includes(q) ||
        doc.dostawca.nazwa.toLowerCase().includes(q) ||
        doc.dokument.dataWystawienia.toLowerCase().includes(q)
      );
    });
  }, [activeCostGroup, costDimension, siteCardSearch, siteCardDocApproval]);

  const allFlatLines = useMemo(() => flattenIncomingLineItems(records), [records]);

  const filteredFlatLines = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    return allFlatLines.filter((r) => {
      if (catalogDeptFilter === 'REVIEW_9902' && r.categoryId !== '99.02') return false;
      if (
        catalogDeptFilter !== 'ALL' &&
        catalogDeptFilter !== 'REVIEW_9902' &&
        r.departmentId !== catalogDeptFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.documentNumber.toLowerCase().includes(q) ||
        r.siteName.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q) ||
        r.departmentName.toLowerCase().includes(q) ||
        r.categoryId.includes(q)
      );
    });
  }, [allFlatLines, catalogQuery, catalogDeptFilter]);

  const groupedCatalog = useMemo(
    () => aggregateProductCatalog(filteredFlatLines),
    [filteredFlatLines]
  );

  const openDocumentInIncoming = (documentId: string) => {
    setDeepLinkedDocId(documentId);
    onSelectSubTab('incoming');
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'supplier' || key === 'docNo' ? 'asc' : 'desc');
    }
  };

  // Tab 1: Spływające Dokumenty (Moduł 2 JSON)
  if (activeSubTab === 'incoming') {
    if (records.length === 0) {
      return (
        <EmptyDatabaseState
          title="Brak spływających dokumentów w bazie"
          description="Po przeanalizowaniu faktury lub dokumentu WZ w strefie „Wgraj dokument”, gotowy ujednolicony JSON (Moduł 2) wraz ze statusem podpisu i kategoryzacją pozycji pojawi się automatycznie w tej bazie."
          onRequestUpload={onRequestUpload}
        />
      );
    }
    return (
      <IncomingDocumentsView
        records={records}
        initialSelectedId={deepLinkedDocId}
        onDeleteRecord={onDeleteRecord}
        onClearAllRecords={onClearAllRecords}
        onUpdateApproval={onUpdateApproval}
        onOpenOriginal={onOpenOriginal}
        onOpenInWorkspace={onOpenInWorkspace}
        onAnalyzeInFintable={onAnalyzeInFintable}
      />
    );
  }

  // Tab 2: Rejestr i Rozliczenia
  if (activeSubTab === 'ledger') {
    if (records.length === 0) {
      return (
        <EmptyDatabaseState
          title="Rejestr księgowy jest pusty"
          description="Wgraj dokumenty w strefie „Wgraj dokument”, aby zasilić rejestr rozliczeń, kontrolować podpisy kierowników, alerty zasad szefa oraz sumy Netto/VAT/Brutto."
          onRequestUpload={onRequestUpload}
        />
      );
    }

    return (
      <div className="space-y-4">
        {/* Flat single-elevation 4-column KPI strip */}
        <section
          aria-label="Podsumowanie finansowe bazy dokumentów"
          className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0"
        >
          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-500">Dokumenty w rejestrze</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {filteredLedgerKpis.documentCount}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              Spójne 100%: {filteredLedgerKpis.verifiedCount}/{filteredLedgerKpis.documentCount} ·{' '}
              {filteredLedgerKpis.totalLineItems} poz.
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-500">Łączna wartość Netto</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {fmtMoney(filteredLedgerKpis.totalNet)} PLN
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              VAT: {fmtMoney(filteredLedgerKpis.totalVat)} PLN · Budowy:{' '}
              {filteredLedgerKpis.uniqueSitesCount}
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-500">Obieg podpisów kierowników</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {filteredLedgerKpis.signedCount}/{filteredLedgerKpis.documentCount}
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums">
              {filteredLedgerKpis.pendingApprovalCount > 0 ? (
                <span className="font-medium text-amber-700">
                  Oczekuje na podpis: {filteredLedgerKpis.pendingApprovalCount} dok.
                </span>
              ) : (
                <span className="text-emerald-700">Wszystkie podpisane</span>
              )}
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-500">Łączna wartość Brutto</div>
            <div className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums">
              {fmtMoney(filteredLedgerKpis.totalGross)} PLN
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums">
              {filteredLedgerKpis.ruleViolationDocsCount > 0 ? (
                <span className="font-medium text-amber-700">
                  Alerty zasad szefa: {filteredLedgerKpis.ruleViolationDocsCount} dok.
                </span>
              ) : (
                <span className="text-slate-500">Brak naruszeń zasad budowy</span>
              )}
            </div>
          </div>
        </section>

        {/* Filter & Export Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[190px] max-w-xs flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={ledgerQuery}
                onChange={(e) => setLedgerQuery(e.target.value)}
                placeholder="Szukaj numeru, dostawcy, NIP, budowy..."
                className="w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
              {(
                [
                  ['ALL', 'Wszystkie'],
                  ['SIGNED', 'Podpisane'],
                  ['PENDING', 'Oczekujące'],
                  ['ALERTS', 'Z alertem'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLedgerApprovalFilter(val)}
                  className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                    ledgerApprovalFilter === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtruj po audycie"
              value={ledgerStatus}
              onChange={(e) => setLedgerStatus(e.target.value as 'ALL' | 'VERIFIED' | 'ERROR')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Audyt: wszystkie</option>
              <option value="VERIFIED">Spójne 100%</option>
              <option value="ERROR">Do weryfikacji</option>
            </select>

            <select
              aria-label="Filtruj po typie dokumentu"
              value={ledgerDocType}
              onChange={(e) => setLedgerDocType(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Wszystkie typy</option>
              {availableDocTypes.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtruj po budowie"
              value={ledgerSite}
              onChange={(e) => setLedgerSite(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Wszystkie budowy</option>
              {availableSites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  buildLedgerCsv(filteredLedgerRecords),
                  `rejestr_dokumentow_${new Date().toISOString().slice(0, 10)}.csv`,
                  'text/csv;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Eksportuj CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  JSON.stringify(filteredLedgerRecords, null, 2),
                  `baza_dokumentow_${new Date().toISOString().slice(0, 10)}.json`,
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              Eksportuj JSON
            </button>
          </div>
        </div>

        {/* High-Density Accounting Ledger Table */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Data
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('docNo')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Dokument
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('supplier')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Dostawca / NIP
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Budowa</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('net')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Netto
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('gross')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Brutto
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Podpis kierownika</th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Audyt / Zasady</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Akcje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLedgerRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      Brak dokumentów pasujących do wybranych filtrów.
                    </td>
                  </tr>
                ) : (
                  filteredLedgerRecords.map((rec) => {
                    const isVerified = rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE';
                    const site = extractSiteLabel(rec);
                    const approvalStatus = getDocumentApprovalStatus(rec);
                    const approvalInfo = approvalBadgeInfo(approvalStatus);
                    const signed = isDocumentSigned(rec);
                    const alertCount = rec.kontrolaZasadBudowy?.naruszenia.length ?? 0;

                    return (
                      <tr
                        key={rec.meta.documentId}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600 tabular-nums">
                          {hasValidDocumentDate(rec.dokument.dataWystawienia) ? (
                            rec.dokument.dataWystawienia
                          ) : (
                            <span className="font-sans text-[11px] font-semibold text-amber-700">
                              {UNREADABLE_DOCUMENT_DATE_LABEL}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{rec.dokument.numer}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.dokument.typ} · {rec.tabelaPozycji.length} poz.
                          </div>
                        </td>
                        <td className="max-w-[230px] px-3 py-2.5">
                          <div className="truncate font-medium text-slate-900">
                            {rec.dostawca.nazwa}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            NIP {rec.dostawca.nip || 'brak'}
                          </div>
                        </td>
                        <td className="max-w-[160px] truncate px-3 py-2.5 text-slate-700">
                          <span
                            className={
                              site === 'Nieprzypisana budowa' ? 'text-slate-400' : 'text-slate-800'
                            }
                          >
                            {site}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                          {rec.podsumowanie.razemNetto !== null
                            ? fmtMoney(rec.podsumowanie.razemNetto)
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {rec.podsumowanie.razemBrutto !== null
                            ? `${fmtMoney(rec.podsumowanie.razemBrutto)} ${rec.dokument.waluta}`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${approvalInfo.className}`}
                              title={rec.obiegPodpisow?.powodStatusu}
                            >
                              {signed ? (
                                <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                              )}
                              {approvalInfo.label}
                            </span>
                            {!signed && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateApproval(rec.meta.documentId, 'PODPISANY_RECZNIE')
                                }
                                className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                Podpisz
                              </button>
                            )}
                          </div>
                          {rec.obiegPodpisow?.wprowadzil.osoba && (
                            <div className="text-[11px] text-slate-400">
                              Wpr.: {rec.obiegPodpisow.wprowadzil.osoba}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div
                            className={`inline-flex items-center gap-1 font-medium ${
                              isVerified ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            {isVerified ? 'Spójny 100%' : 'Do weryfikacji'}
                          </div>
                          {alertCount > 0 && (
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                              <ShieldAlert className="h-3 w-3 text-amber-600" />
                              {alertCount} alert zasad
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2.5">
                            {onOpenInWorkspace && (
                              <button
                                type="button"
                                onClick={() => onOpenInWorkspace(rec.meta.documentId)}
                                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900"
                                title="Otwórz pełny widok kartki dokumentu z fiszkami"
                              >
                                <LayoutPanelLeft className="h-3.5 w-3.5" />
                                Fiszki
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenOriginal({
                                  documentId: rec.meta.documentId,
                                  documentNumber: rec.dokument.numer,
                                  supplierName: rec.dostawca.nazwa,
                                })
                              }
                              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-700"
                              title="Szybki podgląd oryginału z zoomem"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Skan
                            </button>
                            <button
                              type="button"
                              onClick={() => openDocumentInIncoming(rec.meta.documentId)}
                              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                            >
                              JSON
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredLedgerRecords.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                    <td colSpan={4} className="px-3 py-2.5">
                      Razem (widoczne {filteredLedgerRecords.length} dok. ·{' '}
                      {filteredLedgerKpis.totalLineItems} poz.)
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtMoney(filteredLedgerKpis.totalNet)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-blue-700 tabular-nums">
                      {fmtMoney(filteredLedgerKpis.totalGross)} PLN
                    </td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      </div>
    );
  }

  // Tab 3: Koszty i Kontrahenci (with scalable Karta Budowy for `site` dimension!)
  if (activeSubTab === 'costs') {
    if (records.length === 0) {
      return (
        <EmptyDatabaseState
          title="Brak danych do analizy kosztów"
          description="Po wgraniu dokumentów zobaczysz tutaj zestawienie wydatków w podziale na budowy (z Kartą Budowy wg 16 działów), kontrahentów i typy dokumentów."
          onRequestUpload={onRequestUpload}
        />
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-700">Grupuj koszty:</span>
            <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
              {(
                [
                  ['site', 'Według Budów (Karta Budowy)'],
                  ['supplier', 'Według Kontrahentów'],
                  ['docType', 'Według Typu Dokumentu'],
                ] as const
              ).map(([dim, label]) => (
                <button
                  key={dim}
                  type="button"
                  onClick={() => {
                    setCostDimension(dim);
                    setSelectedGroupKey(null);
                  }}
                  className={`whitespace-nowrap rounded px-3 py-1 font-medium transition-colors ${
                    costDimension === dim
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="font-mono text-xs text-slate-600 tabular-nums">
            Łącznie: {fmtMoney(kpis.totalNet)} Netto · {fmtMoney(kpis.totalGross)} Brutto PLN
          </div>
        </div>

        {/* SCALABLE SITE CARD LAYOUT FOR "Według Budów" */}
        {costDimension === 'site' ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Left sidebar: List of construction sites */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-4">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  Budowy ({costGroups.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Wybierz budowę, aby otworzyć jej budżet wg 16 działów i dokumenty WZ/FV
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {costGroups.map((group) => {
                  const isSelected = activeCostGroup?.key === group.key;
                  return (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => {
                        setSelectedGroupKey(group.key);
                        setSiteCardSearch('');
                      }}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {group.label}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {fmtMoney(group.totalGross)} PLN
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {group.documentCount} dok. · {group.lineItemCount} poz. · podpisane{' '}
                          {group.signedCount}/{group.documentCount}
                        </span>
                        <span>{group.sharePercent.toFixed(1)}%</span>
                      </div>
                      {group.ruleAlertCount > 0 && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                          <ShieldAlert className="h-3 w-3 text-amber-600" />
                          {group.ruleAlertCount} alert(y) zasad szefa
                        </div>
                      )}
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, Math.max(2, group.sharePercent))}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right main panel: Karta Budowy */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-8">
              {activeCostGroup && (
                <>
                  {/* Site Card Header */}
                  <div className="border-b border-slate-200 px-4 py-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-blue-700" />
                          <h2 className="text-sm font-semibold text-slate-900">
                            Karta Budowy: {activeCostGroup.label}
                          </h2>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                          <span>
                            Kierownik:{' '}
                            <strong className="font-medium text-slate-800">
                              {activeSiteMeta?.managerName || 'nieprzypisany'}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>{activeCostGroup.documentCount} dok.</span>
                          <span>·</span>
                          <span>{activeCostGroup.lineItemCount} poz.</span>
                          <span>·</span>
                          <span>
                            Podpisane: {activeCostGroup.signedCount}/{activeCostGroup.documentCount}
                          </span>
                          {activeSiteMeta?.purchaseRules && activeSiteMeta.purchaseRules.length > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                Aktywne zasady szefa:{' '}
                                {activeSiteMeta.purchaseRules.filter((r) => r.active).length}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-blue-700">
                          {fmtMoney(activeCostGroup.totalGross)} PLN
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Netto {fmtMoney(activeCostGroup.totalNet)} · VAT{' '}
                          {fmtMoney(activeCostGroup.totalVat)}
                        </div>
                      </div>
                    </div>

                    {/* Site Card Sub-tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
                        {(
                          [
                            ['tree', `Budżet wg 16 działów (${activeSiteDepartmentTree.length})`],
                            ['items', `Pozycje (${activeCostGroup.lineItemCount})`],
                            ['docs', `Dokumenty WZ / FV (${activeCostGroup.documentCount})`],
                          ] as const
                        ).map(([tabKey, label]) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setSiteCardTab(tabKey)}
                            className={`whitespace-nowrap rounded px-3 py-1 font-medium transition-colors ${
                              siteCardTab === tabKey
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {siteCardTab !== 'tree' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={siteCardSearch}
                              onChange={(e) => setSiteCardSearch(e.target.value)}
                              placeholder={
                                siteCardTab === 'items'
                                  ? 'Szukaj towaru, kategorii, WZ...'
                                  : 'Szukaj numeru WZ, dostawcy...'
                              }
                              className="w-48 rounded border border-slate-300 py-1 pl-7 pr-2.5 text-xs focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                          {siteCardTab === 'items' && (
                            <select
                              aria-label="Filtruj pozycje wg działu"
                              value={siteCardDeptFilter}
                              onChange={(e) => setSiteCardDeptFilter(e.target.value)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                            >
                              <option value="ALL">Wszystkie działy</option>
                              <option value="REVIEW_9902">99.02 Do przeglądu</option>
                              {CONSTRUCTION_DEPARTMENTS.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.id} {d.shortName}
                                </option>
                              ))}
                            </select>
                          )}
                          {siteCardTab === 'docs' && (
                            <select
                              aria-label="Filtruj dokumenty wg podpisu"
                              value={siteCardDocApproval}
                              onChange={(e) =>
                                setSiteCardDocApproval(e.target.value as ApprovalFilter)
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                            >
                              <option value="ALL">Wszystkie statusy</option>
                              <option value="SIGNED">Podpisane</option>
                              <option value="PENDING">Oczekujące na podpis</option>
                              <option value="ALERTS">Z alertem zasad</option>
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Site Card Tab 1: 16+2 Collapsible Budget Tree */}
                  {siteCardTab === 'tree' && (
                    <div className="divide-y divide-slate-200">
                      {activeSiteDepartmentTree.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          Brak pozycji towarowych na dokumentach tej budowy.
                        </div>
                      ) : (
                        activeSiteDepartmentTree.map((dept) => {
                          const isDeptOpen = expandedDepts[dept.departmentId] ?? true;
                          return (
                            <div key={dept.departmentId}>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDepts((prev) => ({
                                    ...prev,
                                    [dept.departmentId]: !isDeptOpen,
                                  }))
                                }
                                className="flex w-full items-center justify-between gap-3 bg-slate-50/70 px-4 py-2.5 text-left hover:bg-slate-100/70"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  {isDeptOpen ? (
                                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                                  )}
                                  <span className="font-mono text-xs font-semibold text-blue-700">
                                    {dept.departmentId}
                                  </span>
                                  <span className="truncate text-xs font-semibold text-slate-900">
                                    {dept.name}
                                  </span>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    ({dept.itemCount} poz.)
                                  </span>
                                  {dept.alertCount > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                      <ShieldAlert className="h-3 w-3 text-amber-600" />
                                      {dept.alertCount} alert
                                    </span>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                                  <span className="text-[11px] text-slate-500">
                                    {dept.sharePercent.toFixed(1)}%
                                  </span>
                                  <span className="font-semibold text-slate-900">
                                    {fmtMoney(dept.totalGross)} PLN
                                  </span>
                                </div>
                              </button>

                              {isDeptOpen && (
                                <div className="divide-y divide-slate-100 bg-white">
                                  {dept.subcategories.map((sub) => {
                                    const isSubOpen = expandedSubs[sub.subcategoryId] ?? true;
                                    return (
                                      <div key={sub.subcategoryId}>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedSubs((prev) => ({
                                              ...prev,
                                              [sub.subcategoryId]: !isSubOpen,
                                            }))
                                          }
                                          className="flex w-full items-center justify-between gap-2 py-2 pl-9 pr-4 text-left text-xs hover:bg-slate-50"
                                        >
                                          <div className="flex min-w-0 items-center gap-2">
                                            {isSubOpen ? (
                                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                            ) : (
                                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                            )}
                                            <span className="font-mono text-[11px] text-slate-500">
                                              {sub.subcategoryId}
                                            </span>
                                            <span className="truncate font-medium text-slate-800">
                                              {sub.name}
                                            </span>
                                            <span className="text-[11px] text-slate-400 tabular-nums">
                                              ({sub.itemCount})
                                            </span>
                                            {sub.alertCount > 0 && (
                                              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                            )}
                                          </div>
                                          <span className="shrink-0 font-mono text-xs font-medium text-slate-800 tabular-nums">
                                            {fmtMoney(sub.totalGross)} PLN
                                          </span>
                                        </button>

                                        {isSubOpen && (
                                          <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/30">
                                            {sub.items.map((item) => (
                                              <div
                                                key={item.id}
                                                className="flex flex-wrap items-center justify-between gap-2 py-2 pl-14 pr-4 text-xs"
                                              >
                                                <div className="min-w-0 flex-1">
                                                  <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-medium text-slate-900">
                                                      {item.productName}
                                                    </span>
                                                    {item.usageTag && (
                                                      <span className="text-[11px] text-slate-500">
                                                        ({item.usageTag})
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                                                    <span>{item.issueDate || '—'}</span>
                                                    <span>·</span>
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        openDocumentInIncoming(item.documentId)
                                                      }
                                                      className="font-mono text-blue-700 hover:underline"
                                                    >
                                                      {item.documentNumber}
                                                    </button>
                                                    <span>·</span>
                                                    <span>
                                                      {item.quantity ?? '—'} {item.unit}
                                                    </span>
                                                    <span>·</span>
                                                    <CategorySelect
                                                      compact
                                                      value={item.categoryId}
                                                      onChange={(nextId) =>
                                                        onReassignLineCategory({
                                                          documentId: item.documentId,
                                                          lp: item.lp,
                                                          productName: item.productName,
                                                          supplierNip: item.supplierNip,
                                                          code: item.code,
                                                          nextCategoryId: nextId,
                                                          applyToAllMatching: true,
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  {item.alertyZasad.length > 0 && (
                                                    <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                                      {item.alertyZasad[0].reason}
                                                    </div>
                                                  )}
                                                </div>

                                                <div className="flex shrink-0 items-center gap-3">
                                                  <div className="text-right font-mono tabular-nums">
                                                    <div className="font-semibold text-slate-900">
                                                      {item.grossValue !== null
                                                        ? `${fmtMoney(item.grossValue)} ${item.currency}`
                                                        : '—'}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">
                                                      Netto{' '}
                                                      {item.netValue !== null
                                                        ? fmtMoney(item.netValue)
                                                        : '—'}
                                                    </div>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      onOpenOriginal({
                                                        documentId: item.documentId,
                                                        documentNumber: item.documentNumber,
                                                        supplierName: item.supplierName,
                                                        highlightLabel: `${item.productName} (Lp.${item.lp})`,
                                                        highlightBbox: item.bbox,
                                                      })
                                                    }
                                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                                                    title="Podejrzyj tę pozycję na oryginale dokumentu"
                                                  >
                                                    <Eye className="h-3 w-3" />
                                                    Skan
                                                  </button>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Site Card Tab 2: Searchable Flat Line Items on This Site */}
                  {siteCardTab === 'items' && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-3 py-2 font-semibold">Towar / usługa</th>
                            <th className="px-3 py-2 font-semibold">Kategoria (16+2)</th>
                            <th className="px-3 py-2 font-semibold">Dokument</th>
                            <th className="px-3 py-2 text-right font-semibold">Ilość</th>
                            <th className="px-3 py-2 text-right font-semibold">Brutto</th>
                            <th className="px-3 py-2 text-right font-semibold">Oryginał</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeSiteFlatLines.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-500">
                                Brak pozycji spełniających kryterium wyszukiwania.
                              </td>
                            </tr>
                          ) : (
                            activeSiteFlatLines.map((row) => (
                              <tr key={row.id} className="hover:bg-slate-50">
                                <td className="px-3 py-2">
                                  <div className="font-medium text-slate-900">
                                    {row.productName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {row.supplierName}
                                    {row.usageTag ? ` · ${row.usageTag}` : ''}
                                  </div>
                                  {row.alertyZasad.length > 0 && (
                                    <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                      <ShieldAlert className="h-3 w-3 text-amber-600" />
                                      {row.alertyZasad[0].reason}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  <CategorySelect
                                    compact
                                    value={row.categoryId}
                                    onChange={(nextId) =>
                                      onReassignLineCategory({
                                        documentId: row.documentId,
                                        lp: row.lp,
                                        productName: row.productName,
                                        supplierNip: row.supplierNip,
                                        code: row.code,
                                        nextCategoryId: nextId,
                                        applyToAllMatching: true,
                                      })
                                    }
                                  />
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => openDocumentInIncoming(row.documentId)}
                                    className="text-blue-700 hover:underline"
                                  >
                                    {row.documentNumber}
                                  </button>
                                  <div className="text-slate-400">{row.issueDate || '—'}</div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">
                                  {row.quantity ?? '—'} {row.unit}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold tabular-nums">
                                  {row.grossValue !== null
                                    ? `${fmtMoney(row.grossValue)} ${row.currency}`
                                    : '—'}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenOriginal({
                                        documentId: row.documentId,
                                        documentNumber: row.documentNumber,
                                        supplierName: row.supplierName,
                                        highlightLabel: `${row.productName} (Lp.${row.lp})`,
                                        highlightBbox: row.bbox,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-700 font-medium"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Skan
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Site Card Tab 3: Searchable WZ / FV Documents List */}
                  {siteCardTab === 'docs' && (
                    <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                      {activeSiteFilteredDocs.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          Brak dokumentów pasujących do filtra.
                        </div>
                      ) : (
                        activeSiteFilteredDocs.map((doc) => {
                          const st = getDocumentApprovalStatus(doc);
                          const stInfo = approvalBadgeInfo(st);
                          const signed = isDocumentSigned(doc);
                          const alerts = doc.kontrolaZasadBudowy?.naruszenia.length ?? 0;

                          return (
                            <div
                              key={doc.meta.documentId}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {doc.dokument.numer}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {doc.dokument.typ} ·{' '}
                                    {hasValidDocumentDate(doc.dokument.dataWystawienia)
                                      ? doc.dokument.dataWystawienia
                                      : UNREADABLE_DOCUMENT_DATE_LABEL}{' '}
                                    · {doc.tabelaPozycji.length} poz.
                                  </span>
                                  <span className={`font-medium ${stInfo.className}`}>
                                    · {stInfo.label}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-600">
                                  {doc.dostawca.nazwa}
                                  {doc.obiegPodpisow?.wprowadzil.osoba
                                    ? ` · wprowadził(a): ${doc.obiegPodpisow.wprowadzil.osoba}`
                                    : ''}
                                </div>
                                {alerts > 0 && (
                                  <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                    {alerts} alert(y) zasad budowy:{' '}
                                    {doc.kontrolaZasadBudowy?.naruszenia[0]?.reason}
                                  </div>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-3">
                                <div className="text-right font-mono font-semibold text-slate-900 tabular-nums">
                                  {doc.podsumowanie.razemBrutto !== null
                                    ? `${fmtMoney(doc.podsumowanie.razemBrutto)} ${doc.dokument.waluta}`
                                    : '—'}
                                </div>
                                {!signed && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateApproval(doc.meta.documentId, 'PODPISANY_RECZNIE')
                                    }
                                    className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                  >
                                    Podpisz
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenOriginal({
                                      documentId: doc.meta.documentId,
                                      documentNumber: doc.dokument.numer,
                                      supplierName: doc.dostawca.nazwa,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:text-blue-700"
                                >
                                  <Eye className="h-3 w-3" />
                                  Skan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDocumentInIncoming(doc.meta.documentId)}
                                  className="text-[11px] font-medium text-blue-700 hover:underline"
                                >
                                  JSON
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        ) : (
          /* Standard Supplier / DocType 8+4 Cost Breakdown */
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-8">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 font-semibold">
                        {costDimension === 'supplier' ? 'Kontrahent' : 'Typ dokumentu'}
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Dok.
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Netto
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        VAT
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Brutto
                      </th>
                      <th className="w-32 whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Udział
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {costGroups.map((group) => {
                      const isSelected = activeCostGroup?.key === group.key;
                      return (
                        <tr
                          key={group.key}
                          onClick={() => setSelectedGroupKey(group.key)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-900">{group.label}</div>
                            {group.sublabel && (
                              <div className="font-mono text-[11px] text-slate-500">
                                {group.sublabel} · {group.lineItemCount} poz.
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                            {group.documentCount}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                            {fmtMoney(group.totalNet)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                            {fmtMoney(group.totalVat)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {fmtMoney(group.totalGross)} PLN
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                              {group.sharePercent.toFixed(1)}%
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{
                                  width: `${Math.min(100, Math.max(2, group.sharePercent))}%`,
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <aside className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-4">
              {activeCostGroup && (
                <>
                  <div className="border-b border-slate-200 px-4 py-3">
                    <div className="text-xs font-semibold text-slate-900">
                      {activeCostGroup.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {activeCostGroup.documentCount} dok. · Podpisane:{' '}
                      {activeCostGroup.signedCount}/{activeCostGroup.documentCount} ·{' '}
                      {fmtMoney(activeCostGroup.totalGross)} PLN
                    </div>
                  </div>
                  <div className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
                    {activeCostGroup.documents.map((doc) => (
                      <div
                        key={doc.meta.documentId}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">
                            {doc.dokument.numer}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {hasValidDocumentDate(doc.dokument.dataWystawienia)
                              ? doc.dokument.dataWystawienia
                              : UNREADABLE_DOCUMENT_DATE_LABEL}{' '}
                            · {doc.dokument.typ}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {doc.podsumowanie.razemBrutto !== null
                              ? `${fmtMoney(doc.podsumowanie.razemBrutto)} ${doc.dokument.waluta}`
                              : '—'}
                          </div>
                          <div className="mt-0.5 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenOriginal({
                                  documentId: doc.meta.documentId,
                                  documentNumber: doc.dokument.numer,
                                  supplierName: doc.dostawca.nazwa,
                                })
                              }
                              className="text-[11px] font-medium text-slate-600 hover:text-blue-700"
                            >
                              Skan
                            </button>
                            <button
                              type="button"
                              onClick={() => openDocumentInIncoming(doc.meta.documentId)}
                              className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                            >
                              JSON
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </aside>
          </div>
        )}
      </div>
    );
  }

  // Tab 4: Katalog Pozycji i Cen (with 16+2 Category Filter, Reassign & Original Preview)
  if (records.length === 0) {
    return (
      <EmptyDatabaseState
        title="Katalog pozycji i cen jest pusty"
        description="Po przetworzeniu dokumentów wszystkie pozycje towarowe trafią do katalogu z kategoryzacją 16+2 działów, historią cen jednostkowych netto i podglądem skanu."
        onRequestUpload={onRequestUpload}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
        <div className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[190px] max-w-xs flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Szukaj towaru, kategorii, dostawcy, budowy..."
              className="w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            aria-label="Filtruj katalog po dziale budowlanym"
            value={catalogDeptFilter}
            onChange={(e) => setCatalogDeptFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Wszystkie 16+2 działy</option>
            <option value="REVIEW_9902">
              99.02 Kolejka do przeglądu ({kpis.uncategorizedItemsCount})
            </option>
            {CONSTRUCTION_DEPARTMENTS.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.id} {dept.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setCatalogMode('grouped')}
              className={`whitespace-nowrap rounded px-3 py-1 font-medium transition-colors ${
                catalogMode === 'grouped'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Zestawienie cen ({groupedCatalog.length})
            </button>
            <button
              type="button"
              onClick={() => setCatalogMode('lines')}
              className={`whitespace-nowrap rounded px-3 py-1 font-medium transition-colors ${
                catalogMode === 'lines'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Wszystkie zakupy ({filteredFlatLines.length})
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {kpis.uncategorizedItemsCount > 0 && (
            <button
              type="button"
              disabled={isClassifyingUncategorized}
              onClick={onClassifyUncategorized}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isClassifyingUncategorized
                ? 'Klasyfikowanie...'
                : `Klasyfikuj nieprzypisane (${kpis.uncategorizedItemsCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                buildCatalogLinesCsv(filteredFlatLines),
                `katalog_pozycji_${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Eksportuj CSV
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          {catalogMode === 'grouped' ? (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-semibold">Nazwa towaru / usługi</th>
                  <th className="px-3 py-2.5 font-semibold">Kategoria (16+2)</th>
                  <th className="px-3 py-2.5 font-semibold">Dostawcy</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Łączna ilość
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Śr. netto
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Łącznie Brutto
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Oryginał
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedCatalog.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Brak pozycji spełniających kryterium wyszukiwania.
                    </td>
                  </tr>
                ) : (
                  groupedCatalog.map((item) => (
                    <tr key={item.key} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{item.productName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.deliveryCount} dost. · ost. {item.lastDate || '—'}
                          {item.usageTag ? ` · ${item.usageTag}` : ''}
                          {item.priceSpreadPercent !== null && (
                            <span className="font-medium text-amber-700">
                              {' '}
                              · rozpiętość +{item.priceSpreadPercent}%
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <CategorySelect
                          compact
                          value={item.categoryId}
                          onChange={(nextId) =>
                            onReassignLineCategory({
                              documentId: item.sampleDocumentId,
                              lp: 0,
                              productName: item.productName,
                              supplierNip: item.sampleSupplierNip,
                              code: item.sampleCode,
                              nextCategoryId: nextId,
                              applyToAllMatching: true,
                            })
                          }
                        />
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {getDepartmentById(item.departmentId).shortName} · {item.itemType}
                        </div>
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-2.5 text-slate-700">
                        {item.suppliers.join(', ') || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                        {item.totalQuantity} {item.unit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                        {item.avgUnitNet !== null ? fmtMoney(item.avgUnitNet) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {fmtMoney(item.totalGross)} {item.currency}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenOriginal({
                              documentId: item.sampleDocumentId,
                              documentNumber: item.sampleDocumentNumber,
                              supplierName: item.suppliers[0],
                              highlightLabel: item.productName,
                              highlightBbox: item.sampleBbox,
                            })
                          }
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Skan
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Data / Dok.</th>
                  <th className="px-3 py-2.5 font-semibold">Towar / usługa</th>
                  <th className="px-3 py-2.5 font-semibold">Kategoria (16+2)</th>
                  <th className="px-3 py-2.5 font-semibold">Budowa</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Ilość</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Cena netto
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Brutto</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    Oryginał
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFlatLines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Brak pozycji spełniających kryterium wyszukiwania.
                    </td>
                  </tr>
                ) : (
                  filteredFlatLines.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] tabular-nums">
                        <div className="text-slate-600">{row.issueDate || '—'}</div>
                        <button
                          type="button"
                          onClick={() => openDocumentInIncoming(row.documentId)}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          {row.documentNumber}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{row.productName}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.supplierName}
                          {row.code ? ` · ${row.code}` : ''}
                        </div>
                        {row.alertyZasad.length > 0 && (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                            <ShieldAlert className="h-3 w-3 text-amber-600" />
                            {row.alertyZasad[0].reason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <CategorySelect
                          compact
                          value={row.categoryId}
                          onChange={(nextId) =>
                            onReassignLineCategory({
                              documentId: row.documentId,
                              lp: row.lp,
                              productName: row.productName,
                              supplierNip: row.supplierNip,
                              code: row.code,
                              nextCategoryId: nextId,
                              applyToAllMatching: true,
                            })
                          }
                        />
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-2.5 text-slate-700">
                        {row.siteName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.quantity ?? '—'} {row.unit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.unitNetPrice !== null ? fmtMoney(row.unitNetPrice) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.grossValue !== null
                          ? `${fmtMoney(row.grossValue)} ${row.currency}`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenOriginal({
                              documentId: row.documentId,
                              documentNumber: row.documentNumber,
                              supplierName: row.supplierName,
                              highlightLabel: `${row.productName} (Lp.${row.lp})`,
                              highlightBbox: row.bbox,
                            })
                          }
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Skan
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
