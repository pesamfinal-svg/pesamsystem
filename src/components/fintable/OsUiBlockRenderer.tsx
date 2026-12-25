'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createSortedRowModel,
  flexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
} from '@tanstack/react-table';

const osTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Fingerprint,
  LayoutGrid,
  LineChart as LineChartIcon,
  Loader2,
  PieChart as PieChartIcon,
  RotateCcw,
  ScanSearch,
  Search,
  Send,
  Table2,
  X,
} from 'lucide-react';
import { getDocumentOriginalFile, saveDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import { resolveUiBlocksForFunction } from '@/lib/fintable/osCapabilityManual';
import type {
  EmployeeProfile,
  FunctionSignatureHit,
  IncomingDocumentRecord,
  OperatorPermissions,
  OsUiBlockSpec,
  OsUiBlockType,
  RelativeDateRange,
  SignaturePolicyConfig,
  WorkspaceFunctionExecutionResult,
  WorkspaceFunctionParamDef,
  WorkspaceParamKey,
  WorkspaceSystemActionType,
} from '@/lib/fintable/types';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  resolveDocumentDateKey,
} from '@/lib/shared/date-utils';

interface BatchInspectFinding {
  documentId: string;
  matched: boolean;
  answer: string;
  confidence: number;
  error?: string;
}

interface OsUiBlockRendererProps {
  result: WorkspaceFunctionExecutionResult;
  employees: EmployeeProfile[];
  permissions: OperatorPermissions;
  signaturePolicy: SignaturePolicyConfig;
  compact?: boolean;
  knownSites?: string[];
  knownSuppliers?: string[];
  paramValues?: Partial<Record<WorkspaceParamKey, unknown>>;
  onChangeParamValues?: (next: Partial<Record<WorkspaceParamKey, unknown>>) => void;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onOpenDocumentInWorkspace: (documentId: string, lineNo?: number | null) => void;
  onApproveSignatureDecision?: (
    hit: FunctionSignatureHit,
    assignedEmployeeId: string,
    alsoSaveAsNewVersion: boolean
  ) => void;
  onRejectSignatureDecision?: (hit: FunctionSignatureHit) => void;
  onSignDocument?: (documentId: string) => void;
  onSendToAccountingReview?: (documentId: string, reason: string) => void;
  onRunSystemAction?: (actionType: WorkspaceSystemActionType) => void;
  getAuthToken?: () => Promise<string | null>;
  allRecords: IncomingDocumentRecord[];
}

interface ChartDatum {
  name: string;
  fullName: string;
  gross: number;
  net: number;
  count: number;
}

const CHART_COLORS = ['#1d4ed8', '#0f172a', '#059669', '#d97706', '#4f46e5', '#0284c7', '#475569'];

function formatPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} PLN`;
}

function truncateLabel(text: string, max = 24): string {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function buildChartDataFromResult(result: WorkspaceFunctionExecutionResult): ChartDatum[] {
  if (result.summaryRows && result.summaryRows.length > 0) {
    return result.summaryRows.slice(0, 12).map((row) => ({
      name: truncateLabel(row.label, 22),
      fullName: row.label,
      gross: Number(row.totalGross.toFixed(2)),
      net: Number(row.totalNet.toFixed(2)),
      count: row.docCount,
    }));
  }

  if (result.items && result.items.length > 0) {
    const map = new Map<string, ChartDatum>();
    for (const item of result.items) {
      const key = item.productName.trim() || 'Pozycja';
      const cur = map.get(key) ?? {
        name: truncateLabel(key, 22),
        fullName: key,
        gross: 0,
        net: 0,
        count: 0,
      };
      cur.gross = Number((cur.gross + (item.grossValue ?? item.netValue ?? 0)).toFixed(2));
      cur.net = Number((cur.net + (item.netValue ?? 0)).toFixed(2));
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.gross - a.gross)
      .slice(0, 12);
  }

  if (result.signatureHits && result.signatureHits.length > 0) {
    const map = new Map<string, ChartDatum>();
    for (const hit of result.signatureHits) {
      const key = hit.verification.pracownikNazwa || 'Nieprzypisany';
      const cur = map.get(key) ?? {
        name: truncateLabel(key, 22),
        fullName: key,
        gross: 0,
        net: 0,
        count: 0,
      };
      cur.count += 1;
      cur.gross = Number((cur.gross + (hit.totalGross ?? 0)).toFixed(2));
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }

  if (result.documents && result.documents.length > 0) {
    const byDate = new Map<string, ChartDatum>();
    for (const doc of result.documents) {
      const dateKey =
        resolveDocumentDateKey(doc.dokument.dataWystawienia) || UNREADABLE_DOCUMENT_DATE_LABEL;
      const cur = byDate.get(dateKey) ?? {
        name: dateKey,
        fullName: dateKey,
        gross: 0,
        net: 0,
        count: 0,
      };
      cur.gross = Number((cur.gross + (doc.podsumowanie.razemBrutto ?? 0)).toFixed(2));
      cur.net = Number((cur.net + (doc.podsumowanie.razemNetto ?? 0)).toFixed(2));
      cur.count += 1;
      byDate.set(dateKey, cur);
    }
    return Array.from(byDate.values()).sort((a, b) => compareDocumentDates(a.name, b.name));
  }

  return [];
}

interface UnifiedTableRow {
  id: string;
  col1: string;
  col1Sub?: string;
  col2: string;
  col3: string;
  net: number;
  gross: number;
  statusText: string;
  documentId?: string;
  lineLp?: number;
}

function buildUnifiedTableRows(result: WorkspaceFunctionExecutionResult): {
  headers: [string, string, string, string];
  rows: UnifiedTableRow[];
} {
  if (result.items && result.items.length > 0) {
    return {
      headers: ['Pozycja / materiał', 'Dokument i dostawca', 'Budowa', 'Wartość brutto'],
      rows: result.items.map((item, idx) => ({
        id: `${item.documentId}_${item.lineLp}_${idx}`,
        col1: item.productName,
        col1Sub:
          item.quantity !== null
            ? `${item.quantity} ${item.unit}${item.categoryLabel ? ` · ${item.categoryLabel}` : ''}`
            : item.categoryLabel,
        col2: `${item.documentNumber} · ${item.supplierName}`,
        col3: item.siteLabel,
        net: item.netValue ?? 0,
        gross: item.grossValue ?? item.netValue ?? 0,
        statusText: item.issueDate,
        documentId: item.documentId,
        lineLp: item.lineLp,
      })),
    };
  }

  if (result.signatureHits && result.signatureHits.length > 0) {
    return {
      headers: ['Dokument', 'Podpisujący i wersja', 'Budowa', 'Pewność / Kwota'],
      rows: result.signatureHits.map((hit, idx) => ({
        id: `${hit.documentId}_sig_${idx}`,
        col1: `${hit.documentNumber} (${hit.documentType})`,
        col1Sub: `${hit.issueDate} · ${hit.supplierName}`,
        col2: `${hit.verification.pracownikNazwa || 'Nieprzypisany'}${
          hit.verification.wzorzecWersja ? ` · v${hit.verification.wzorzecWersja}` : ''
        }`,
        col3: hit.siteLabel,
        net: hit.verification.score,
        gross: hit.totalGross ?? 0,
        statusText: `score ${hit.verification.score.toFixed(2)}`,
        documentId: hit.documentId,
      })),
    };
  }

  if (result.summaryRows && result.summaryRows.length > 0) {
    return {
      headers: ['Nazwa / Grupa', 'Liczba wpisów', 'Netto', 'Brutto'],
      rows: result.summaryRows.map((row, idx) => ({
        id: `sum_${idx}_${row.label}`,
        col1: row.label,
        col1Sub: row.sublabel,
        col2: `${row.docCount} ${row.unsignedCount > 0 ? `· brak podp.: ${row.unsignedCount}` : ''}`,
        col3: formatPln(row.totalNet),
        net: row.totalNet,
        gross: row.totalGross,
        statusText: row.alertCount > 0 ? `Alerty: ${row.alertCount}` : 'OK',
      })),
    };
  }

  const docs = result.documents ?? [];
  return {
    headers: ['Dokument', 'Dostawca', 'Budowa', 'Brutto'],
    rows: docs.map((doc) => ({
      id: doc.meta.documentId,
      col1: `${doc.dokument.numer} (${doc.dokument.typ})`,
      col1Sub: doc.dokument.dataWystawienia || doc.meta.processedAtIso.slice(0, 10),
      col2: doc.dostawca.nazwa,
      col3: extractSiteLabel(doc),
      net: doc.podsumowanie.razemNetto ?? 0,
      gross: doc.podsumowanie.razemBrutto ?? 0,
      statusText:
        doc.weryfikacjaPodpisuFizycznego?.pracownikNazwa
          ? `Podpis: ${doc.weryfikacjaPodpisuFizycznego.pracownikNazwa}`
          : doc.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU'
            ? 'Nie wymaga'
            : doc.obiegPodpisow?.status === 'DO_DECYZJI_BIURA'
              ? 'Do decyzji Biura'
              : doc.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE' ||
                  doc.obiegPodpisow?.status === 'PODPISANY_RECZNIE'
                ? 'Podpisany'
                : 'Oczekuje',
      documentId: doc.meta.documentId,
    })),
  };
}

const OsTanStackTable: React.FC<{
  result: WorkspaceFunctionExecutionResult;
  allRecords: IncomingDocumentRecord[];
  compact?: boolean;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onOpenDocumentInWorkspace: (documentId: string, lineNo?: number | null) => void;
}> = ({ result, allRecords, compact, onOpenOriginalModal, onOpenDocumentInWorkspace }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const { headers, rows } = useMemo(() => buildUnifiedTableRows(result), [result]);

  const recordById = useMemo(() => {
    const m = new Map<string, IncomingDocumentRecord>();
    for (const r of allRecords) m.set(r.meta.documentId, r);
    return m;
  }, [allRecords]);

  const filteredData = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.col1} ${r.col1Sub ?? ''} ${r.col2} ${r.col3} ${r.statusText}`.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const columns = useMemo<ColumnDef<typeof osTableFeatures, UnifiedTableRow>[]>(
    () => [
      {
        accessorKey: 'col1',
        header: headers[0],
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-0">
              <div className="font-medium text-slate-900 truncate max-w-[260px]" title={row.col1}>
                {row.col1}
              </div>
              {row.col1Sub && (
                <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                  {row.col1Sub}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'col2',
        header: headers[1],
        cell: (info) => (
          <span className="text-slate-700 truncate block max-w-[200px]" title={String(info.getValue())}>
            {String(info.getValue())}
          </span>
        ),
      },
      {
        accessorKey: 'col3',
        header: headers[2],
        cell: (info) => <span className="text-slate-600 whitespace-nowrap">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'gross',
        header: headers[3],
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="text-right font-mono tabular-nums whitespace-nowrap">
              <div className="font-semibold text-slate-900">{formatPln(row.gross)}</div>
              <div className="text-[11px] text-slate-500">{row.statusText}</div>
            </div>
          );
        },
      },
    ],
    [headers]
  );

  const table = useTable<typeof osTableFeatures, UnifiedTableRow>({
    features: osTableFeatures,
    data: filteredData,
    columns,
    initialState: {
      sorting: [{ id: 'gross', desc: true }],
    },
  });

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
        {result.headline || 'Brak wierszy spełniających kryteria zapytania.'}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtruj wiersze w tabeli..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
          {filteredData.length} / {rows.length} poz.
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className={`px-3 py-2 font-semibold select-none cursor-pointer hover:text-slate-900 whitespace-nowrap ${
                        header.id === 'gross' ? 'text-right' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-blue-700" />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="w-3 h-3 text-blue-700" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-300" />
                        )}
                      </span>
                    </th>
                  );
                })}
                {rows.some((r) => r.documentId) && (
                  <th className="px-3 py-2 font-semibold text-right whitespace-nowrap">Akcje</th>
                )}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table
              .getRowModel()
              .rows.slice(0, compact ? 8 : 30)
              .map((row) => {
                const orig = row.original;
                const rec = orig.documentId ? recordById.get(orig.documentId) : undefined;
                return (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                    {rows.some((r) => r.documentId) && (
                      <td className="px-3 py-2 align-middle text-right whitespace-nowrap">
                        {orig.documentId && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDocumentInWorkspace(orig.documentId!, orig.lineLp ?? null)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors"
                            >
                              <FileSpreadsheet className="w-3 h-3" />
                              Fiszki
                            </button>
                            {rec && (
                              <button
                                type="button"
                                onClick={() => onOpenOriginalModal(rec)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                              >
                                <Eye className="w-3 h-3" />
                                Skan
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

function csvEscape(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[;"\n,]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvReport(result: WorkspaceFunctionExecutionResult) {
  let headers: string[] = [];
  let rows: string[][] = [];

  if (result.items && result.items.length > 0) {
    headers = ['Dokument', 'Typ', 'Data', 'Dostawca', 'Budowa', 'Pozycja', 'Ilość', 'Jm', 'Netto PLN', 'Brutto PLN'];
    rows = result.items.map((i) => [
      i.documentNumber,
      i.documentType,
      i.issueDate,
      i.supplierName,
      i.siteLabel,
      i.productName,
      String(i.quantity ?? ''),
      i.unit,
      String(i.netValue ?? ''),
      String(i.grossValue ?? ''),
    ]);
  } else if (result.summaryRows && result.summaryRows.length > 0) {
    headers = ['Grupa', 'Podtytuł', 'Liczba dok.', 'Bez podpisu', 'Alerty', 'Netto PLN', 'Brutto PLN'];
    rows = result.summaryRows.map((r) => [
      r.label,
      r.sublabel ?? '',
      String(r.docCount),
      String(r.unsignedCount),
      String(r.alertCount),
      String(r.totalNet),
      String(r.totalGross),
    ]);
  } else if (result.signatureHits && result.signatureHits.length > 0) {
    headers = ['Dokument', 'Typ', 'Data', 'Dostawca', 'Budowa', 'Pracownik', 'Pewność', 'Status', 'Brutto PLN'];
    rows = result.signatureHits.map((h) => [
      h.documentNumber,
      h.documentType,
      h.issueDate,
      h.supplierName,
      h.siteLabel,
      h.verification.pracownikNazwa ?? '',
      h.verification.score.toFixed(2),
      h.verification.status,
      String(h.totalGross ?? ''),
    ]);
  } else {
    headers = ['Dokument', 'Typ', 'Data', 'Dostawca', 'NIP', 'Budowa', 'Obieg podpisów', 'Rozliczenie', 'Netto PLN', 'Brutto PLN'];
    rows = (result.documents ?? []).map((d) => [
      d.dokument.numer,
      d.dokument.typ,
      d.dokument.dataWystawienia || d.meta.processedAtIso.slice(0, 10),
      d.dostawca.nazwa,
      d.dostawca.nip,
      extractSiteLabel(d),
      d.obiegPodpisow?.status ?? 'OCZEKUJE_NA_PODPIS',
      d.stanRozliczenia?.status ?? 'OTWARTA',
      String(d.podsumowanie.razemNetto ?? ''),
      String(d.podsumowanie.razemBrutto ?? ''),
    ]);
  }

  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = result.fn.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  a.href = url;
  a.download = `${slug || 'qdlaty_raport'}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const DEFAULT_PARAM_DEFS: WorkspaceFunctionParamDef[] = [
  { key: 'siteQuery', label: 'Budowa', control: 'SITE_SELECT' },
  { key: 'docTypes', label: 'Typ dokumentu', control: 'DOC_TYPE_MULTI' },
  { key: 'relativeDateRange', label: 'Okres', control: 'DATE_PRESET' },
  { key: 'minGross', label: 'Kwota brutto od (PLN)', control: 'NUMBER_PLN' },
  { key: 'keywords', label: 'Szukaj frazy', control: 'TEXT' },
];

export const OsUiBlockRenderer: React.FC<OsUiBlockRendererProps> = ({
  result,
  employees,
  permissions,
  signaturePolicy,
  compact = false,
  knownSites = [],
  knownSuppliers = [],
  paramValues,
  onChangeParamValues,
  onOpenOriginalModal,
  onOpenDocumentInWorkspace,
  onApproveSignatureDecision,
  onRejectSignatureDecision,
  onSignDocument,
  onSendToAccountingReview,
  onRunSystemAction,
  getAuthToken,
  allRecords,
}) => {
  const defaultBlocks = useMemo(() => resolveUiBlocksForFunction(result.fn), [result.fn]);

  // Interactive CHOICE_PICKER state lets the user flip Table <-> Ranking Chart <-> Bar <-> Pie <-> Gallery at 0 PLN AI
  const initialMode = useMemo<OsUiBlockType>(() => {
    const nonMeta = new Set<OsUiBlockType>(['KPI_STRIP', 'CHOICE_PICKER', 'PARAM_BAR', 'EXPORT_BAR']);
    const primary = defaultBlocks.find((b) => !nonMeta.has(b.type));
    return primary?.type ?? 'DATA_TABLE';
  }, [defaultBlocks]);

  const [activePresentation, setActivePresentation] = useState<OsUiBlockType>(initialMode);
  const [selectedEmpByHit, setSelectedEmpByHit] = useState<Record<string, string>>({});
  const [saveAsVersionByHit, setSaveAsVersionByHit] = useState<Record<string, boolean>>({});
  const [batchFindingsByDocId, setBatchFindingsByDocId] = useState<Record<string, BatchInspectFinding>>({});
  const [isRunningBatchInspect, setIsRunningBatchInspect] = useState(false);
  const [batchInspectError, setBatchInspectError] = useState<string | null>(null);

  // Always sync presentation mode when a new AI function or view is activated
  useEffect(() => {
    setActivePresentation(initialMode);
    setBatchFindingsByDocId({});
    setBatchInspectError(null);
  }, [result.fn.id, initialMode]);

  const chartData = useMemo(() => buildChartDataFromResult(result), [result]);
  const recordById = useMemo(() => {
    const m = new Map<string, IncomingDocumentRecord>();
    for (const r of allRecords) m.set(r.meta.documentId, r);
    return m;
  }, [allRecords]);

  const hasSignatures = (result.signatureHits?.length ?? 0) > 0;
  const hasDocuments = (result.documents?.length ?? 0) > 0;
  const hasStacked = (result.stackedSeries?.length ?? 0) > 0;
  const hasPivot =
    Boolean(result.pivotMatrix && result.pivotMatrix.rowHeaders.length > 0 && result.pivotMatrix.colHeaders.length > 0);
  const hasParamBar =
    !compact &&
    Boolean(onChangeParamValues) &&
    (defaultBlocks.some((b) => b.type === 'PARAM_BAR') ||
      (result.fn.spec.runtimeParams?.length ?? 0) > 0);
  const hasExportBar =
    !compact &&
    (defaultBlocks.some((b) => b.type === 'EXPORT_BAR') ||
      hasDocuments ||
      (result.items?.length ?? 0) > 0 ||
      (result.summaryRows?.length ?? 0) > 0);

  const chartMetricKey =
    result.fn.spec.kind === 'SEARCH_SIGNATURES' && chartData.every((d) => d.gross === 0)
      ? 'count'
      : 'gross';

  const availableModes: { type: OsUiBlockType; label: string; icon: React.ReactNode }[] = [
    { type: 'DATA_TABLE', label: 'Tabela', icon: <Table2 className="w-3.5 h-3.5" /> },
    ...(hasDocuments
      ? [
          {
            type: 'AUDIT_CARDS' as OsUiBlockType,
            label: 'Karty audytu',
            icon: <ScanSearch className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(hasSignatures || hasDocuments
      ? [
          {
            type: 'CUTOUT_GALLERY' as OsUiBlockType,
            label: hasSignatures ? 'Galeria podpisów' : 'Galeria kart',
            icon: <LayoutGrid className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(hasSignatures
      ? [
          {
            type: 'DECISION_QUEUE' as OsUiBlockType,
            label: 'Decyzje Tak/Nie',
            icon: <Fingerprint className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    { type: 'CHART_RANKING', label: 'Ranking', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { type: 'CHART_BAR', label: 'Słupki', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { type: 'CHART_PIE', label: 'Udziały', icon: <PieChartIcon className="w-3.5 h-3.5" /> },
    { type: 'CHART_LINE', label: 'Trend', icon: <LineChartIcon className="w-3.5 h-3.5" /> },
    ...(hasStacked
      ? [
          {
            type: 'CHART_STACKED_BAR' as OsUiBlockType,
            label: 'Skumulowany',
            icon: <BarChart3 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(hasPivot
      ? [
          {
            type: 'PIVOT_MATRIX' as OsUiBlockType,
            label: 'Macierz',
            icon: <Table2 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
  ];

  const renderChart = (type: OsUiBlockType) => {
    if (chartData.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          Brak danych liczbowych do wyrysowania wykresu.
        </div>
      );
    }

    const height = compact ? 210 : 280;

    if (type === 'CHART_RANKING') {
      return (
        <div style={{ width: '100%', height }} className="bg-white rounded-lg border border-slate-200 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 6, right: 24, left: 10, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                type="category"
                dataKey="name"
                width={130}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                formatter={(val: unknown) =>
                  chartMetricKey === 'count' ? `${Number(val)} szt.` : formatPln(Number(val))
                }
                labelFormatter={(_, payload) =>
                  (payload?.[0]?.payload as ChartDatum | undefined)?.fullName ?? ''
                }
              />
              <Bar
                dataKey={chartMetricKey}
                name={chartMetricKey === 'count' ? 'Liczba' : 'Brutto'}
                fill="#1d4ed8"
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (type === 'CHART_PIE') {
      return (
        <div style={{ width: '100%', height }} className="bg-white rounded-lg border border-slate-200 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey={chartMetricKey}
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={compact ? 42 : 58}
                outerRadius={compact ? 72 : 96}
                paddingAngle={2}
              >
                {chartData.map((entry, idx) => (
                  <Cell key={entry.fullName} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val: unknown) =>
                  chartMetricKey === 'count' ? `${Number(val)} szt.` : formatPln(Number(val))
                }
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (type === 'CHART_LINE') {
      return (
        <div style={{ width: '100%', height }} className="bg-white rounded-lg border border-slate-200 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 20, left: 6, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip formatter={(val: unknown) => formatPln(Number(val))} />
              <Line
                type="monotone"
                dataKey="gross"
                name="Brutto"
                stroke="#1d4ed8"
                strokeWidth={2}
                dot={{ r: 4, fill: '#1d4ed8' }}
              />
              <Line
                type="monotone"
                dataKey="net"
                name="Netto"
                stroke="#0f172a"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (type === 'CHART_STACKED_BAR') {
      const series = result.stackedSeries ?? [];
      if (series.length === 0) {
        return (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
            Brak danych do wykresu skumulowanego.
          </div>
        );
      }
      return (
        <div style={{ width: '100%', height }} className="bg-white rounded-lg border border-slate-200 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 8, right: 20, left: 6, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip formatter={(val: unknown) => formatPln(Number(val))} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="signedGross" stackId="sig" name="Podpisane (PLN)" fill="#059669" />
              <Bar dataKey="unsignedGross" stackId="sig" name="Bez podpisu (PLN)" fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    }

    // Default: CHART_BAR (Netto vs Brutto vertical comparison)
    return (
      <div style={{ width: '100%', height }} className="bg-white rounded-lg border border-slate-200 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 20, left: 6, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
            <Tooltip
              formatter={(val: unknown) =>
                chartMetricKey === 'count' ? `${Number(val)} szt.` : formatPln(Number(val))
              }
              labelFormatter={(_, payload) =>
                (payload?.[0]?.payload as ChartDatum | undefined)?.fullName ?? ''
              }
            />
            {chartMetricKey === 'count' ? (
              <Bar dataKey="count" name="Liczba" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
            ) : (
              <>
                <Bar dataKey="net" name="Netto" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="gross" name="Brutto" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  const renderDecisionQueue = (specBlock?: OsUiBlockSpec) => {
    const hits = result.signatureHits ?? [];
    if (hits.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
          Brak podpisów fizycznych oczekujących na decyzję Tak / Nie.
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {!permissions.canApproveSignatures && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Twoja rola nie ma uprawnienia <strong>Zatwierdzanie fizycznych podpisów</strong> — widzisz
            kolejkę w trybie podglądu.
          </div>
        )}
        {hits.map((hit, idx) => {
          const hitKey = `${hit.documentId}_${idx}`;
          const rec = recordById.get(hit.documentId);
          const chosenEmpId =
            selectedEmpByHit[hitKey] ?? hit.verification.pracownikId ?? employees[0]?.id ?? '';
          const saveVersion =
            saveAsVersionByHit[hitKey] ?? signaturePolicy.autoAddApprovedAsNewVersion;
          const emp = employees.find((e) => e.id === chosenEmpId);
          const nextVer = (emp?.signatureReferences.length ?? 0) + 1;

          return (
            <div
              key={hitKey}
              className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">
                    {hit.documentNumber} · {hit.supplierName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {hit.issueDate} · {hit.siteLabel} · {hit.verification.wycinekEtykieta}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs font-bold text-slate-900">
                    Pewność {hit.verification.score.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {hit.verification.status === 'DOPASOWANO_DO_PRACOWNIKA'
                      ? 'Zatwierdzony'
                      : hit.verification.status === 'OCZEKUJE_NA_ZATWIERDZENIE'
                        ? 'Oczekuje Tak/Nie'
                        : hit.verification.status === 'ODRZUCONO_PODPIS'
                          ? 'Odrzucony'
                          : 'Nieznany'}
                  </div>
                </div>
              </div>

              {hit.verification.overlaySvg && (
                <div
                  className="rounded border border-slate-200 bg-slate-50/50 p-2 flex items-center justify-center max-h-28 overflow-hidden [&_svg]:max-h-24 [&_svg]:w-auto"
                  dangerouslySetInnerHTML={{ __html: hit.verification.overlaySvg }}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Przypisz pracownika"
                    disabled={!permissions.canApproveSignatures}
                    value={chosenEmpId}
                    onChange={(e) =>
                      setSelectedEmpByHit((prev) => ({ ...prev, [hitKey]: e.target.value }))
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} (wzorców: {e.signatureReferences.length})
                      </option>
                    ))}
                  </select>

                  {hit.verification.candidatePoints && hit.verification.candidatePoints.length >= 8 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!permissions.canApproveSignatures}
                        checked={saveVersion}
                        onChange={(e) =>
                          setSaveAsVersionByHit((prev) => ({
                            ...prev,
                            [hitKey]: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-blue-700"
                      />
                      <span>Dopisz jako wersję v{nextVer}</span>
                    </label>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {permissions.canApproveSignatures && onApproveSignatureDecision && (
                    <button
                      type="button"
                      disabled={!chosenEmpId}
                      onClick={() => onApproveSignatureDecision(hit, chosenEmpId, saveVersion)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {specBlock?.yesLabel || 'Tak, zatwierdź'}
                    </button>
                  )}
                  {permissions.canApproveSignatures && onRejectSignatureDecision && (
                    <button
                      type="button"
                      onClick={() => onRejectSignatureDecision(hit)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      {specBlock?.noLabel || 'Nie'}
                    </button>
                  )}
                  {rec && (
                    <button
                      type="button"
                      onClick={() => onOpenOriginalModal(rec)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Skan
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderCutoutGallery = () => {
    const hits = result.signatureHits ?? [];
    if (hits.length > 0) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {hits.map((hit, idx) => {
            const rec = recordById.get(hit.documentId);
            return (
              <div
                key={`${hit.documentId}_gal_${idx}`}
                className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {hit.documentNumber}{' '}
                      <span className="font-normal text-slate-500">({hit.documentType})</span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {hit.verification.pracownikNazwa || 'Nieprzypisany podpis'} · {hit.issueDate}
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                    {hit.verification.score.toFixed(2)}
                  </span>
                </div>

                {hit.verification.overlaySvg ? (
                  <div
                    className="rounded border border-slate-200 bg-slate-50/70 p-2 flex items-center justify-center h-24 overflow-hidden [&_svg]:max-h-20 [&_svg]:w-auto"
                    dangerouslySetInnerHTML={{ __html: hit.verification.overlaySvg }}
                  />
                ) : hit.verification.candidateSvgPath &&
                  hit.verification.candidateWidth &&
                  hit.verification.candidateHeight ? (
                  <div className="rounded border border-slate-200 bg-slate-50/70 p-2 flex items-center justify-center h-24">
                    <svg
                      viewBox={`0 0 ${hit.verification.candidateWidth} ${hit.verification.candidateHeight}`}
                      className="max-h-20 w-auto"
                    >
                      <path
                        d={hit.verification.candidateSvgPath}
                        fill="#0f172a"
                        fillRule="evenodd"
                      />
                    </svg>
                  </div>
                ) : (
                  <div className="rounded border border-slate-200 bg-slate-50/70 px-2.5 py-4 text-[11px] text-slate-500 text-center">
                    {hit.verification.wycinekEtykieta}
                    {hit.verification.wzorzecWersja
                      ? ` · wzór v${hit.verification.wzorzecWersja}`
                      : ''}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-600 truncate font-mono tabular-nums">
                    {hit.siteLabel} · {formatPln(hit.totalGross)}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInWorkspace(hit.documentId)}
                      className="font-semibold text-blue-700 hover:underline"
                    >
                      Fiszki
                    </button>
                    {rec && (
                      <button
                        type="button"
                        onClick={() => onOpenOriginalModal(rec)}
                        className="font-semibold text-slate-800 hover:underline"
                      >
                        Otwórz skan
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    const docs = result.documents ?? [];
    if (docs.length > 0) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {docs.map((doc) => {
            const sig =
              doc.fizycznePodpisy?.[0] ?? doc.weryfikacjaPodpisuFizycznego ?? undefined;
            const site = extractSiteLabel(doc);
            return (
              <div
                key={doc.meta.documentId}
                className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {doc.dokument.numer}{' '}
                      <span className="font-normal text-slate-500">({doc.dokument.typ})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {doc.dostawca.nazwa} · {doc.dokument.dataWystawienia || '—'}
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatPln(doc.podsumowanie.razemBrutto)}
                  </span>
                </div>

                {sig?.overlaySvg ? (
                  <div className="space-y-1">
                    <div
                      className="rounded border border-slate-200 bg-slate-50/70 p-2 flex items-center justify-center h-24 overflow-hidden [&_svg]:max-h-20 [&_svg]:w-auto"
                      dangerouslySetInnerHTML={{ __html: sig.overlaySvg }}
                    />
                    <div className="flex items-center justify-between text-[11px] text-emerald-800">
                      <span className="font-medium truncate">
                        Podpis: {sig.pracownikNazwa || 'Wykryty wycinek'}
                      </span>
                      <span className="font-mono tabular-nums font-bold">
                        {sig.score.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : sig?.candidateSvgPath && sig.candidateWidth && sig.candidateHeight ? (
                  <div className="space-y-1">
                    <div className="rounded border border-slate-200 bg-slate-50/70 p-2 flex items-center justify-center h-24">
                      <svg
                        viewBox={`0 0 ${sig.candidateWidth} ${sig.candidateHeight}`}
                        className="max-h-20 w-auto"
                      >
                        <path d={sig.candidateSvgPath} fill="#0f172a" fillRule="evenodd" />
                      </svg>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-emerald-800">
                      <span className="font-medium truncate">
                        Podpis: {sig.pracownikNazwa || sig.wycinekEtykieta}
                      </span>
                      <span className="font-mono tabular-nums font-bold">
                        {sig.score.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : sig ? (
                  <div className="rounded border border-emerald-200 bg-emerald-50/50 px-3 py-3 text-[11px] text-emerald-900">
                    <div className="font-semibold">
                      Fizyczny podpis: {sig.pracownikNazwa || 'Zarejestrowany'}
                    </div>
                    <div className="text-emerald-700 font-mono tabular-nums mt-0.5">
                      Pewność {sig.score.toFixed(2)} · {sig.wycinekEtykieta}
                    </div>
                  </div>
                ) : (
                  <div className="rounded border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-[11px] text-slate-500 text-center">
                    Brak wycinka podpisu fizycznego w JSON — kliknij „Otwórz skan”, aby zaznaczyć
                    podpis w Lupie AI.
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-500 truncate">
                    {site} · poz.: {doc.tabelaPozycji.length}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInWorkspace(doc.meta.documentId)}
                      className="font-semibold text-blue-700 hover:underline"
                    >
                      Fiszki
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOriginalModal(doc)}
                      className="font-semibold text-slate-800 hover:underline"
                    >
                      Otwórz skan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
        {result.headline}
      </div>
    );
  };

  const handleRunBatchInspect = async () => {
    const docs = (result.documents ?? []).slice(0, 20);
    const prompt =
      result.fn.spec.visionInspectionPrompt ||
      'Sprawdź dokładnie, czy na tym dokumencie znajduje się odręczny podpis fizyczny odbiorcy.';
    if (docs.length === 0) return;

    setIsRunningBatchInspect(true);
    setBatchInspectError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const loadedItems: Array<{
        documentId: string;
        documentNumber: string;
        documentType: string;
        supplierName: string;
        supplierNip: string;
        imageBase64: string;
        mimeType: string;
      }> = [];

      for (const doc of docs) {
        let stored = await getDocumentOriginalFile(doc.meta.documentId);
        if (!stored) {
          const driveId =
            typeof doc.polaDodatkowe?.driveFileId === 'string'
              ? doc.polaDodatkowe.driveFileId
              : '';
          const storagePath =
            typeof doc.polaDodatkowe?.storagePath === 'string'
              ? doc.polaDodatkowe.storagePath
              : '';
          const url = driveId
            ? `/api/shared/document-preview?driveFileId=${encodeURIComponent(driveId)}`
            : storagePath
              ? `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`
              : '';
          if (url) {
            try {
              const res = await fetch(
                url,
                token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
              );
              if (res.ok) {
                const blob = await res.blob();
                const mimeType = blob.type || doc.meta.originalMimeType || 'image/jpeg';
                const dataUrl = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result ?? ''));
                  reader.onerror = () => reject(new Error('Błąd odczytu pliku'));
                  reader.readAsDataURL(blob);
                });
                if (dataUrl) {
                  stored = {
                    documentId: doc.meta.documentId,
                    dataUrl,
                    mimeType,
                    fileName: doc.meta.originalFileName || doc.dokument.numer,
                    savedAtIso: new Date().toISOString(),
                  };
                  void saveDocumentOriginalFile(stored);
                }
              }
            } catch {
              // ignore per-doc fetch failure
            }
          }
        }
        if (stored?.dataUrl) {
          const base64 = stored.dataUrl.includes(',')
            ? stored.dataUrl.split(',')[1]
            : stored.dataUrl;
          loadedItems.push({
            documentId: doc.meta.documentId,
            documentNumber: doc.dokument.numer,
            documentType: doc.dokument.typ,
            supplierName: doc.dostawca.nazwa,
            supplierNip: doc.dostawca.nip,
            imageBase64: base64,
            mimeType: stored.mimeType || 'image/jpeg',
          });
        }
      }

      if (loadedItems.length === 0) {
        setBatchInspectError(
          'Żaden z wyfiltrowanych dokumentów nie ma jeszcze podpiętego skanu (JPG/PNG/PDF). Otwórz kartę dokumentu i podepnij skan.'
        );
        return;
      }

      const res = await fetch('/api/fintable/os/inspect-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prompt, items: loadedItems }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        results?: BatchInspectFinding[];
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd prześwietlania skanów.');
      }

      const nextMap: Record<string, BatchInspectFinding> = {};
      for (const r of json.results ?? []) {
        nextMap[r.documentId] = r;
      }
      setBatchFindingsByDocId(nextMap);
    } catch (err) {
      setBatchInspectError(
        err instanceof Error ? err.message : 'Nie udało się prześwietlić skanów.'
      );
    } finally {
      setIsRunningBatchInspect(false);
    }
  };

  const renderParamBar = () => {
    if (!hasParamBar || !onChangeParamValues) return null;
    const paramDefs =
      result.fn.spec.runtimeParams && result.fn.spec.runtimeParams.length > 0
        ? result.fn.spec.runtimeParams
        : DEFAULT_PARAM_DEFS;
    const current = paramValues ?? {};

    const updateKey = (key: WorkspaceParamKey, val: unknown) => {
      onChangeParamValues({ ...current, [key]: val });
    };

    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/90 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
            <Filter className="w-3.5 h-3.5 text-blue-700" />
            <span>Filtry na żywo</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px]">
              0 zł AI
            </span>
          </div>
          {Object.keys(current).length > 0 && (
            <button
              type="button"
              onClick={() => onChangeParamValues({})}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="w-3 h-3" />
              Resetuj filtry
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2">
          {paramDefs.map((p) => {
            const val = current[p.key] ?? (result.fn.spec as unknown as Record<string, unknown>)[p.key];
            if (p.control === 'SITE_SELECT') {
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <select
                    value={String(val ?? '')}
                    onChange={(e) => updateKey(p.key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Wszystkie budowy</option>
                    {knownSites.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            if (p.control === 'SUPPLIER_SELECT') {
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <select
                    value={String(val ?? '')}
                    onChange={(e) => updateKey(p.key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Wszyscy dostawcy</option>
                    {knownSuppliers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            if (p.control === 'DOC_TYPE_MULTI') {
              const curDoc = Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <select
                    value={curDoc}
                    onChange={(e) =>
                      updateKey(p.key, e.target.value ? [e.target.value] : [])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Wszystkie typy</option>
                    <option value="WZ">WZ</option>
                    <option value="FAKTURA_VAT">Faktura VAT</option>
                    <option value="PARAGON">Paragon</option>
                    <option value="KOREKTA">Korekta</option>
                  </select>
                </label>
              );
            }
            if (p.control === 'DATE_PRESET') {
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <select
                    value={String(val ?? 'ALL')}
                    onChange={(e) => updateKey(p.key, e.target.value as RelativeDateRange | 'ALL')}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ALL">Cały okres</option>
                    <option value="TODAY">Dziś</option>
                    <option value="LAST_7_DAYS">Ostatnie 7 dni</option>
                    <option value="LAST_30_DAYS">Ostatnie 30 dni</option>
                    <option value="THIS_MONTH">Ten miesiąc</option>
                    <option value="LAST_MONTH">Poprzedni miesiąc</option>
                    <option value="THIS_YEAR">Ten rok</option>
                  </select>
                </label>
              );
            }
            if (p.control === 'STATUS_SELECT') {
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <select
                    value={String(val ?? 'ALL')}
                    onChange={(e) => updateKey(p.key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ALL">Wszystkie</option>
                    {p.key === 'settlementStatus' ? (
                      <>
                        <option value="OTWARTA">Otwarta</option>
                        <option value="CZESCIOWO_ROZLICZONA">Częściowo rozliczona</option>
                        <option value="ROZLICZONA">Rozliczona</option>
                      </>
                    ) : p.key === 'physicalSignatureStatus' ? (
                      <>
                        <option value="UNVERIFIED">Bez zweryfikowanego podpisu</option>
                        <option value="VERIFIED">Zweryfikowany podpis</option>
                        <option value="PENDING_APPROVAL">Do decyzji Tak/Nie</option>
                      </>
                    ) : (
                      <>
                        <option value="UNSIGNED">Oczekuje na podpis</option>
                        <option value="SIGNED">Podpisany</option>
                        <option value="QUESTIONED">Zakwestionowany</option>
                      </>
                    )}
                  </select>
                </label>
              );
            }
            if (p.control === 'NUMBER_PLN') {
              return (
                <label key={p.key} className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={val === undefined || val === null ? '' : String(val)}
                    placeholder="np. 500"
                    onChange={(e) => updateKey(p.key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 font-mono"
                  />
                </label>
              );
            }
            const textVal = Array.isArray(val) ? val.join(', ') : String(val ?? '');
            return (
              <label key={p.key} className="block space-y-0.5">
                <span className="text-[10px] font-semibold text-slate-500">{p.label}</span>
                <input
                  type={p.control === 'DATE_RANGE' ? 'date' : 'text'}
                  value={textVal}
                  placeholder="Wpisz frazę…"
                  onChange={(e) => updateKey(p.key, e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                />
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  const renderPivotMatrix = () => {
    const pm = result.pivotMatrix;
    if (!pm || pm.rowHeaders.length === 0 || pm.colHeaders.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          Brak danych do macierzy krzyżowej.
        </div>
      );
    }
    return (
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 text-left font-semibold text-slate-700">Budowa \ Okres</th>
              {pm.colHeaders.map((c) => (
                <th key={c} className="px-3 py-2 text-right font-semibold text-slate-700 whitespace-nowrap">
                  {c}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-bold text-slate-900">Suma</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pm.rowHeaders.map((r) => {
              const rowTotal = pm.colHeaders.reduce((s, c) => s + (pm.cells[r]?.[c] ?? 0), 0);
              return (
                <tr key={r} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">{r}</td>
                  {pm.colHeaders.map((c) => {
                    const v = pm.cells[r]?.[c] ?? 0;
                    return (
                      <td
                        key={c}
                        className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap ${
                          v > 0 ? 'text-slate-900 bg-blue-50/30' : 'text-slate-300'
                        }`}
                      >
                        {v > 0 ? formatPln(v) : '—'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-blue-700 whitespace-nowrap">
                    {formatPln(rowTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderAuditCards = () => {
    const docs = result.documents ?? [];
    if (docs.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
          {result.headline || 'Brak dokumentów spełniających kryteria audytu.'}
        </div>
      );
    }

    const inspectCount = Math.min(docs.length, 20);
    const hasVisionPrompt = Boolean(result.fn.spec.visionInspectionPrompt);

    return (
      <div className="space-y-3">
        {/* Opt-in On-Demand Scan Inspection Banner — NEVER runs automatically */}
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
              <ScanSearch className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>
                {hasVisionPrompt
                  ? `Inspekcja skanów na życzenie: „${result.fn.spec.visionInspectionPrompt}”`
                  : 'Sprawdzenie skanów przez Vision AI (wyłącznie na Twoje kliknięcie)'}
              </span>
            </div>
            <div className="text-[11px] text-indigo-800">
              Wyfiltrowano za 0 zł: <strong>{docs.length}</strong> dok.
              {docs.length > 20 ? ' (prześwietli pierwszych 20 szt. — limit bezpieczeństwa).' : '.'}{' '}
              Nic nie uruchamia się automatycznie.
            </div>
          </div>
          <button
            type="button"
            disabled={isRunningBatchInspect}
            onClick={() => void handleRunBatchInspect()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {isRunningBatchInspect ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Prześwietlanie ({inspectCount} dok.)…
              </>
            ) : (
              <>
                <ScanSearch className="w-3.5 h-3.5" />
                Prześwietl {inspectCount} skanów (Vision AI)
              </>
            )}
          </button>
        </div>

        {batchInspectError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {batchInspectError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {docs.slice(0, compact ? 6 : 30).map((doc) => {
            const site = extractSiteLabel(doc);
            const sigCount =
              (doc.fizycznePodpisy?.length ?? 0) +
              (doc.weryfikacjaPodpisuFizycznego && !(doc.fizycznePodpisy?.length ?? 0) ? 1 : 0);
            const finding = batchFindingsByDocId[doc.meta.documentId];
            const isSigned =
              doc.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE' ||
              doc.obiegPodpisow?.status === 'PODPISANY_RECZNIE' ||
              doc.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU';
            return (
              <div
                key={doc.meta.documentId}
                className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {doc.dokument.numer}{' '}
                      <span className="font-normal text-slate-500">({doc.dokument.typ})</span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {doc.dostawca.nazwa} · {doc.dokument.dataWystawienia || doc.meta.processedAtIso.slice(0, 10)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">Budowa: {site}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                      {formatPln(doc.podsumowanie.razemBrutto)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Netto {formatPln(doc.podsumowanie.razemNetto)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span
                    className={`px-1.5 py-0.5 rounded font-semibold ${
                      isSigned
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {isSigned ? 'Podpisany w obiegu' : 'Oczekuje na podpis'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-semibold ${
                      sigCount > 0
                        ? 'bg-blue-50 text-blue-800 border border-blue-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {sigCount > 0 ? `Wycinków podpisu: ${sigCount}` : 'Brak wycinka podpisu'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                    Rozliczenie: {doc.stanRozliczenia?.status ?? 'OTWARTA'}
                  </span>
                </div>

                {finding && (
                  <div
                    className={`rounded-md border px-2.5 py-2 text-[11px] ${
                      finding.error
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : finding.matched
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <div className="font-semibold">
                      Wynik Vision AI ({finding.confidence}%):{' '}
                      {finding.matched ? 'Wykryto / Tak' : 'Brak / Nie wykryto'}
                    </div>
                    <div className="mt-0.5">{finding.answer}</div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenOriginalModal(doc)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800"
                    >
                      <Eye className="w-3 h-3" />
                      Skan
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDocumentInWorkspace(doc.meta.documentId)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-blue-700"
                    >
                      <FileSpreadsheet className="w-3 h-3" />
                      Fiszki
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isSigned && permissions.canSignDocuments && onSignDocument && (
                      <button
                        type="button"
                        onClick={() => onSignDocument(doc.meta.documentId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-[11px] font-semibold text-white"
                      >
                        <Check className="w-3 h-3" />
                        Podpisz
                      </button>
                    )}
                    {permissions.canSendToAccountingReview && onSendToAccountingReview && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendToAccountingReview(
                            doc.meta.documentId,
                            result.fn.spec.visionInspectionPrompt || 'Wysłano z audytu QDŁATY OS'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-900"
                      >
                        <Send className="w-3 h-3" />
                        Korekta
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const countValue =
    result.items?.length ??
    result.signatureHits?.length ??
    result.summaryRows?.length ??
    result.documents?.length ??
    0;

  return (
    <div className="space-y-3">
      {/* KPI_STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100 text-xs">
        <div className="text-slate-700 font-medium">{result.headline}</div>
        <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600">
          <span>
            Wyników: <strong className="text-slate-900">{countValue}</strong>
          </span>
          {result.totalNet > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Netto: <strong className="text-slate-900">{formatPln(result.totalNet)}</strong>
              </span>
            </>
          )}
          {result.totalGross > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Brutto: <strong className="text-blue-700">{formatPln(result.totalGross)}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* PARAM_BAR — 0 PLN live runtime filters */}
      {renderParamBar()}

      {/* CHOICE_PICKER — interactive view switcher (0 PLN AI) */}
      {result.fn.spec.kind !== 'SYSTEM_ACTION' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {availableModes.map((m) => (
              <button
                key={m.type}
                type="button"
                onClick={() => setActivePresentation(m.type)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  activePresentation === m.type
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>

          {hasExportBar && (
            <button
              type="button"
              onClick={() => downloadCsvReport(result)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap"
              title="Eksportuj aktualne wyniki do pliku CSV (Excel)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              Eksport CSV (0 zł)
            </button>
          )}
        </div>
      )}

      {/* Primary rendered block */}
      {result.fn.spec.kind === 'SYSTEM_ACTION' ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-700">{result.actionNotice || result.headline}</div>
          {result.fn.spec.actionType && onRunSystemAction && (
            <button
              type="button"
              onClick={() => onRunSystemAction(result.fn.spec.actionType!)}
              className="px-3 py-1.5 rounded-md bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Uruchom ponownie
            </button>
          )}
        </div>
      ) : activePresentation === 'AUDIT_CARDS' ? (
        renderAuditCards()
      ) : activePresentation === 'PIVOT_MATRIX' ? (
        renderPivotMatrix()
      ) : activePresentation === 'DECISION_QUEUE' ? (
        renderDecisionQueue(defaultBlocks.find((b) => b.type === 'DECISION_QUEUE'))
      ) : activePresentation === 'CUTOUT_GALLERY' ? (
        renderCutoutGallery()
      ) : activePresentation === 'CHART_RANKING' ||
        activePresentation === 'CHART_BAR' ||
        activePresentation === 'CHART_PIE' ||
        activePresentation === 'CHART_LINE' ||
        activePresentation === 'CHART_STACKED_BAR' ? (
        <div className="space-y-3">
          {renderChart(activePresentation)}
          {!compact && (
            <OsTanStackTable
              result={result}
              allRecords={allRecords}
              compact
              onOpenOriginalModal={onOpenOriginalModal}
              onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
            />
          )}
        </div>
      ) : (
        <OsTanStackTable
          result={result}
          allRecords={allRecords}
          compact={compact}
          onOpenOriginalModal={onOpenOriginalModal}
          onOpenDocumentInWorkspace={onOpenDocumentInWorkspace}
        />
      )}
    </div>
  );
};
