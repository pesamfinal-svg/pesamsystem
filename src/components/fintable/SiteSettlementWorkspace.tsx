'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Brain,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Columns2,
  Cpu,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  Sparkles,
  Tag,
  Truck,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { SettlementApprovalsWorkspace } from './SettlementApprovalsWorkspace';
import { PesamUserPicker } from './PesamUserPicker';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { resolveDocumentMonthKey } from '@/lib/shared/date-utils';
import {
  applyApprovedSettlementToRecords,
  buildDefaultPresetSchema,
  buildSettlementReportRecord,
  describeSettlementSchemaMathFunctions,
  extractLineDescriptors,
} from '@/lib/fintable/settlementEngine';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  OperatorProfile,
  PesamOsUserSummary,
  SettlementChatMessage,
  SettlementLearnedAlias,
  SettlementLineMatch,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementRunResult,
  SettlementSchema,
  SettlementSemanticPairHint,
} from '@/lib/fintable/types';

interface SiteSettlementWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  settlementSchemas: SettlementSchema[];
  activeOperator: OperatorProfile;
  initialSiteName?: string | null;
  getAuthToken: () => Promise<string | null>;
  onSaveSchema: (schema: SettlementSchema) => void;
  onApproveSettlement: (
    updatedRecords: IncomingDocumentRecord[],
    run: SettlementRunResult,
    settlementReport?: SettlementReportRecord
  ) => Promise<void>;
  onSyncFromFirestore: () => Promise<void>;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  isSyncingFirestore?: boolean;
}

interface BrainStepEvent {
  id: string;
  tool: string;
  category: 'DATA' | 'TOOL' | 'MODEL' | 'JS_ENGINE' | 'SCHEMA';
  title: string;
  detail: string;
  status: 'running' | 'done' | 'warning' | 'error';
  model?: string;
  durationMs?: number;
  payload?: unknown;
  timestampIso: string;
}

async function consumeSettlementStream<T>(
  res: Response,
  onStep: (step: BrainStepEvent) => void
): Promise<T> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('ndjson') || !res.body) {
    const json = (await res.json()) as T & { success?: boolean; error?: string };
    if (!res.ok || json.success === false) {
      throw new Error(json.error || `Błąd serwera (${res.status}).`);
    }
    return json;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: T | null = null;
  let streamError: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      try {
        const evt = JSON.parse(line) as {
          type?: 'step' | 'result' | 'error';
          step?: BrainStepEvent;
          data?: T;
          error?: string;
        };
        if (evt.type === 'step' && evt.step) {
          onStep(evt.step);
        } else if (evt.type === 'result' && evt.data) {
          finalResult = evt.data;
        } else if (evt.type === 'error') {
          streamError = evt.error || 'Błąd wykonania po stronie serwera.';
        }
      } catch {
        // ignore partial chunk noise
      }
    }
  }
  if (buffer.trim()) {
    try {
      const evt = JSON.parse(buffer.trim()) as {
        type?: 'step' | 'result' | 'error';
        step?: BrainStepEvent;
        data?: T;
        error?: string;
      };
      if (evt.type === 'step' && evt.step) onStep(evt.step);
      else if (evt.type === 'result' && evt.data) finalResult = evt.data;
      else if (evt.type === 'error') streamError = evt.error || 'Błąd wykonania.';
    } catch {
      // ignore
    }
  }

  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalResult) {
    throw new Error('Strumień AI zakończył się bez wyniku końcowego.');
  }
  return finalResult;
}

const describeSchemaMathFunctions = describeSettlementSchemaMathFunctions;

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function isInvoiceDoc(rec: IncomingDocumentRecord): boolean {
  return (
    rec.dokument.typ === 'FAKTURA_VAT' ||
    rec.dokument.typ === 'FAKTURA_ZALICZKOWA' ||
    rec.dokument.typ === 'KOREKTA' ||
    rec.dokument.typ === 'RACHUNEK'
  );
}

function isWzDoc(rec: IncomingDocumentRecord): boolean {
  return rec.dokument.typ === 'WZ';
}

function statusPill(status: SettlementLineMatch['status']): { label: string; cls: string } {
  switch (status) {
    case 'MATCHED_OK':
      return { label: '✅ Zgodne 1:1', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'MATCHED_WITH_DISCOUNT':
      return { label: '🏷️ Zgodne z rabatem', cls: 'bg-teal-50 text-teal-800 border-teal-200' };
    case 'PRICE_ALERT_HIGHER_ON_INVOICE':
      return { label: '🚨 Drożej na FV niż WZ!', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
    case 'QTY_MISMATCH':
      return { label: '⚠️ Różnica ilości', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
    case 'MISSING_TYPICAL_DISCOUNT':
      return { label: '💡 Brak typowego rabatu', cls: 'bg-yellow-50 text-yellow-800 border-yellow-300' };
    case 'EXTRA_ON_INVOICE_NO_WZ':
      return { label: '❌ Brak na WZ', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
    case 'TRANSPORT_OR_PALLET':
      return { label: '🚚 Transport / Paleta', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
}

function DocumentQuickPreviewPane({
  doc,
  roleLabel,
  highlightLp,
  getAuthToken,
  onOpenFullModal,
  tall = false,
}: {
  doc: IncomingDocumentRecord | null;
  roleLabel: string;
  highlightLp?: number | null;
  getAuthToken: () => Promise<string | null>;
  onOpenFullModal: (rec: IncomingDocumentRecord) => void;
  tall?: boolean;
}) {
  const [tab, setTab] = useState<'scan' | 'json'>('scan');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [zoom, setZoom] = useState<number>(100);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number; left: number; top: number } | null>(null);
  const scrollBoxRef = React.useRef<HTMLDivElement | null>(null);

  const clampZoom = (next: number) => Math.max(50, Math.min(350, Math.round(next / 10) * 10));

  useEffect(() => {
    setZoom(100);
  }, [doc?.meta.documentId]);

  useEffect(() => {
    if (!doc) {
      setPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    (async () => {
      setLoadingPreview(true);
      try {
        // 1. Try local IndexedDB original first
        const local = await getDocumentOriginalFile(doc.meta.documentId);
        if (local?.dataUrl && active) {
          setPreviewUrl(local.dataUrl);
          setPreviewMime(local.mimeType || 'image/jpeg');
          setLoadingPreview(false);
          return;
        }
        // 2. Fallback to lightweight ~200KB thumbnail in Firebase Storage (driver app WZ)
        const storagePath =
          typeof doc.polaDodatkowe?.storagePath === 'string'
            ? doc.polaDodatkowe.storagePath
            : null;
        if (storagePath && storagePath.startsWith('biuro_originals/')) {
          const token = await getAuthToken();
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
  }, [doc, getAuthToken]);

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (tab !== 'scan' || !previewUrl) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 20 : -20;
    setZoom((z) => clampZoom(z + delta));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tab !== 'scan' || zoom <= 100 || !scrollBoxRef.current) return;
    setIsPanning(true);
    setPanStart({
      x: e.clientX,
      y: e.clientY,
      left: scrollBoxRef.current.scrollLeft,
      top: scrollBoxRef.current.scrollTop,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || !panStart || !scrollBoxRef.current) return;
    scrollBoxRef.current.scrollLeft = panStart.left - (e.clientX - panStart.x);
    scrollBoxRef.current.scrollTop = panStart.top - (e.clientY - panStart.y);
  };

  const stopPanning = () => {
    setIsPanning(false);
    setPanStart(null);
  };

  if (!doc) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
        Kliknij wiersz w tabeli lub zakładkę powyżej, aby otworzyć {roleLabel}.
      </div>
    );
  }

  const lines = extractLineDescriptors(doc, false);
  const isPdf = previewMime.includes('pdf');

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col ${
        tall ? 'h-[calc(100vh-175px)] min-h-[520px]' : 'h-[520px]'
      }`}
    >
      {/* Górny pasek dokumentu */}
      <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs shrink-0">
        <div className="min-w-0 truncate">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1.5">
            {roleLabel}
          </span>
          <span className="font-mono font-bold">{doc.dokument.numer}</span>
          <span className="text-slate-400 ml-1.5">({doc.dokument.dataWystawienia})</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
              tab === 'scan' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            Skan
          </button>
          <button
            type="button"
            onClick={() => setTab('json')}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
              tab === 'json' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            Pozycje JSON ({lines.length})
          </button>
          <button
            type="button"
            onClick={() => onOpenFullModal(doc)}
            title="Otwórz w pełnym oknie"
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Pasek lupy + / - / reset (dla obu okien: PDF i Skan!) */}
      {tab === 'scan' && previewUrl && (
        <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] shrink-0">
          <span className="text-slate-500 truncate">
            Scroll: powiększanie · {zoom > 100 ? 'Przeciągnij myszką, aby przesunąć' : 'Użyj + / − lub rolki myszy'}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 25))}
              title="Pomniejsz (−)"
              className="p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800 min-w-[48px] text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 25))}
              title="Powiększ (+)"
              className="p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              title="Reset 100%"
              className="p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      <div
        ref={scrollBoxRef}
        onWheel={handleWheelZoom}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopPanning}
        onMouseLeave={stopPanning}
        className={`flex-1 overflow-auto bg-slate-50 p-2 ${
          tab === 'scan' && zoom > 100 ? (isPanning ? 'cursor-grabbing select-none' : 'cursor-grab') : ''
        }`}
      >
        {tab === 'scan' ? (
          loadingPreview ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Ładowanie podglądu...
            </div>
          ) : previewUrl ? (
            isPdf ? (
              <div
                style={{
                  width: `${zoom}%`,
                  height: `${Math.max(100, zoom)}%`,
                  minWidth: '100%',
                  minHeight: '100%',
                }}
                className="relative bg-white rounded border border-slate-200"
              >
                <iframe
                  src={`${previewUrl}#toolbar=1&zoom=${zoom}`}
                  title={doc.dokument.numer}
                  className="w-full h-full border-0 rounded bg-white"
                />
              </div>
            ) : (
              <div className="min-w-full min-h-full flex items-start justify-center">
                <img
                  src={previewUrl}
                  alt={doc.dokument.numer}
                  draggable={false}
                  style={{ width: `${zoom}%`, maxWidth: 'none' }}
                  className="h-auto rounded border border-slate-200 bg-white shadow-xs transition-[width] duration-75"
                />
              </div>
            )
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-4 text-xs text-slate-500 space-y-2">
              <FileText className="h-8 w-8 text-slate-300" />
              <div>Brak skanu lokalnie — przełącz na zakładkę „Pozycje JSON”.</div>
              <button
                type="button"
                onClick={() => setTab('json')}
                className="px-3 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
              >
                Pokaż tabelę JSON
              </button>
            </div>
          )
        ) : (
          <table className="w-full text-left text-[11px] bg-white rounded border border-slate-200">
            <thead className="bg-slate-100 text-slate-600 font-semibold">
              <tr>
                <th className="p-1.5">Lp</th>
                <th className="p-1.5">Nazwa</th>
                <th className="p-1.5 text-right">Ilość</th>
                <th className="p-1.5 text-right">Cena n.</th>
                <th className="p-1.5 text-right">Wart. n.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l) => (
                <tr
                  key={`${doc.meta.documentId}-${l.lp}`}
                  className={highlightLp === l.lp ? 'bg-blue-50 font-semibold' : ''}
                >
                  <td className="p-1.5 font-mono text-slate-500">{l.lp}</td>
                  <td className="p-1.5 text-slate-900">{l.productName}</td>
                  <td className="p-1.5 text-right font-mono">
                    {l.quantity} {l.unit}
                  </td>
                  <td className="p-1.5 text-right font-mono">{fmtPln(l.unitNetPrice)}</td>
                  <td className="p-1.5 text-right font-mono">{fmtPln(l.netValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export const SiteSettlementWorkspace: React.FC<SiteSettlementWorkspaceProps> = ({
  records,
  constructionSites,
  settlementSchemas,
  activeOperator,
  initialSiteName,
  getAuthToken,
  onSaveSchema,
  onApproveSettlement,
  onSyncFromFirestore,
  onOpenOriginalModal,
  isSyncingFirestore = false,
}) => {
  // Build site buckets from records + registered sites
  const siteBuckets = useMemo(() => {
    const map = new Map<
      string,
      {
        siteName: string;
        openWzCount: number;
        openInvCount: number;
        settledCount: number;
        wzNet: number;
        invNet: number;
        docs: IncomingDocumentRecord[];
      }
    >();

    for (const site of constructionSites) {
      map.set(site.name, {
        siteName: site.name,
        openWzCount: 0,
        openInvCount: 0,
        settledCount: 0,
        wzNet: 0,
        invNet: 0,
        docs: [],
      });
    }

    for (const rec of records) {
      const sName = extractSiteLabel(rec);
      const cur = map.get(sName) ?? {
        siteName: sName,
        openWzCount: 0,
        openInvCount: 0,
        settledCount: 0,
        wzNet: 0,
        invNet: 0,
        docs: [],
      };
      cur.docs.push(rec);
      const isSettled = rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (isSettled) cur.settledCount += 1;
      if (isWzDoc(rec)) {
        if (!isSettled) cur.openWzCount += 1;
        cur.wzNet += rec.podsumowanie.razemNetto ?? 0;
      } else if (isInvoiceDoc(rec)) {
        if (!isSettled) cur.openInvCount += 1;
        cur.invNet += rec.podsumowanie.razemNetto ?? 0;
      }
      map.set(sName, cur);
    }

    return Array.from(map.values())
      .filter((b) => b.docs.length > 0)
      .sort((a, b) => b.openInvCount + b.openWzCount - (a.openInvCount + a.openWzCount));
  }, [records, constructionSites]);

  const [selectedSiteName, setSelectedSiteName] = useState<string>(
    initialSiteName || siteBuckets[0]?.siteName || ''
  );

  useEffect(() => {
    if (initialSiteName) {
      setSelectedSiteName(initialSiteName);
    } else if (!selectedSiteName && siteBuckets[0]) {
      setSelectedSiteName(siteBuckets[0].siteName);
    }
  }, [initialSiteName, siteBuckets, selectedSiteName]);

  const activeSiteBucket = useMemo(
    () => siteBuckets.find((b) => b.siteName === selectedSiteName) || siteBuckets[0] || null,
    [siteBuckets, selectedSiteName]
  );

  // Group selected site's documents by Supplier (NIP)
  const supplierGroups = useMemo(() => {
    if (!activeSiteBucket) return [];
    const map = new Map<
      string,
      {
        supplierKey: string;
        supplierNip: string;
        supplierName: string;
        openInvoices: IncomingDocumentRecord[];
        openWzDocs: IncomingDocumentRecord[];
        allDocs: IncomingDocumentRecord[];
      }
    >();

    for (const rec of activeSiteBucket.docs) {
      const nip = normalizeNip(rec.dostawca.nip || '');
      const key = nip || rec.dostawca.nazwa.trim().toLowerCase();
      const cur = map.get(key) ?? {
        supplierKey: key,
        supplierNip: nip || rec.dostawca.nip || 'BRAK',
        supplierName: rec.dostawca.nazwa || 'Dostawca',
        openInvoices: [],
        openWzDocs: [],
        allDocs: [],
      };
      cur.allDocs.push(rec);
      const isSettled = rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettled && isInvoiceDoc(rec)) cur.openInvoices.push(rec);
      if (!isSettled && isWzDoc(rec)) cur.openWzDocs.push(rec);
      map.set(key, cur);
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.openInvoices.length + b.openWzDocs.length - (a.openInvoices.length + a.openWzDocs.length)
    );
  }, [activeSiteBucket]);

  const [selectedSupplierKey, setSelectedSupplierKey] = useState<string>('');

  useEffect(() => {
    if (supplierGroups.length > 0 && !supplierGroups.some((g) => g.supplierKey === selectedSupplierKey)) {
      setSelectedSupplierKey(supplierGroups[0].supplierKey);
    }
  }, [supplierGroups, selectedSupplierKey]);

  const activeSupplier = useMemo(
    () => supplierGroups.find((g) => g.supplierKey === selectedSupplierKey) || supplierGroups[0] || null,
    [supplierGroups, selectedSupplierKey]
  );

  // Find saved supplier schema (by NIP globally, reusable across all sites!)
  const activeSchema = useMemo(() => {
    if (!activeSupplier) return null;
    const normNip = normalizeNip(activeSupplier.supplierNip);
    return (
      settlementSchemas.find(
        (s) =>
          (normNip && normalizeNip(s.supplierNip) === normNip) ||
          s.supplierName.trim().toLowerCase() === activeSupplier.supplierName.trim().toLowerCase()
      ) || null
    );
  }, [activeSupplier, settlementSchemas]);

  // Settlement run, AI chat (Gemini 4), Multi-Doc Split Viewer states
  const [runResult, setRunResult] = useState<SettlementRunResult | null>(null);
  const [suggestedAliases, setSuggestedAliases] = useState<SettlementLearnedAlias[]>([]);
  const [isExecutingFlash, setIsExecutingFlash] = useState(false);
  const [isConsultingGemini4, setIsConsultingGemini4] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<SettlementChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [draftSchema, setDraftSchema] = useState<SettlementSchema | null>(null);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showSplitViewer, setShowSplitViewer] = useState<boolean>(true);
  const [splitDeskExpanded, setSplitDeskExpanded] = useState<boolean>(false);
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'PROBLEMS' | 'MATCHED' | 'DISCOUNT'>('ALL');
  const [biuroNote, setBiuroNote] = useState('');
  const [settlementMonthKey, setSettlementMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [sendPickerOpen, setSendPickerOpen] = useState(false);
  const [recipientUsers, setRecipientUsers] = useState<PesamOsUserSummary[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState<PesamOsUserSummary | null>(null);
  const [sendEmailToo, setSendEmailToo] = useState(false);
  const [initialFocusReportId, setInitialFocusReportId] = useState<string | null>(null);
  const [reportJsonModalOpen, setReportJsonModalOpen] = useState(false);
  const [lastSavedReport, setLastSavedReport] = useState<SettlementReportRecord | null>(null);
  const [workspaceView, setWorkspaceView] = useState<'SETTLE' | 'APPROVALS'>('SETTLE');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'approvals') {
      setWorkspaceView('APPROVALS');
    }
    const repId = params.get('reportId');
    if (repId) {
      setInitialFocusReportId(repId);
    }
  }, []);

  useEffect(() => {
    if (!activeSupplier) return;
    const detectedMonth = activeSupplier.openInvoices
      .map((i) => resolveDocumentMonthKey(i.dokument?.dataWystawienia))
      .find((m) => /^\d{4}-\d{2}$/.test(m));
    if (detectedMonth) {
      setSettlementMonthKey(detectedMonth);
    }
  }, [activeSupplier]);

  const loadRecipients = async () => {
    if (recipientUsers.length > 0 || loadingRecipients) return;
    setLoadingRecipients(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/users?mode=recipients', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = (await res.json()) as { success?: boolean; users?: PesamOsUserSummary[] };
      if (res.ok && json.success && Array.isArray(json.users)) {
        setRecipientUsers(json.users);
      }
    } catch {
      // ignore
    } finally {
      setLoadingRecipients(false);
    }
  };

  const knownSiteNames = useMemo(() => {
    const names = new Set<string>();
    for (const s of constructionSites) {
      if (s?.name) names.add(s.name);
    }
    for (const r of records) {
      const lbl = extractSiteLabel(r);
      if (lbl && lbl !== 'Nieprzypisana') names.add(lbl);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [constructionSites, records]);
  const [workspaceFullscreen, setWorkspaceFullscreen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'RESULTS' | 'DESK' | 'SCHEMA_AI' | 'TRACE'>('RESULTS');
  const [pinnedLeftDocId, setPinnedLeftDocId] = useState<string | null>(null);
  const [pinnedRightDocId, setPinnedRightDocId] = useState<string | null>(null);
  const [highlightInvLp, setHighlightInvLp] = useState<number | null>(null);
  const [highlightWzLp, setHighlightWzLp] = useState<number | null>(null);

  // Live Brain Activity Modal state
  const [brainModalOpen, setBrainModalOpen] = useState(false);
  const [brainSessionTitle, setBrainSessionTitle] = useState('');
  const [brainSessionSubtitle, setBrainSessionSubtitle] = useState('');
  const [brainSessionStatus, setBrainSessionStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [brainSessionError, setBrainSessionError] = useState<string | null>(null);
  const [brainSteps, setBrainSteps] = useState<BrainStepEvent[]>([]);
  const [brainStartedAtMs, setBrainStartedAtMs] = useState<number | null>(null);
  const [brainElapsedMs, setBrainElapsedMs] = useState(0);
  const [expandedBrainPayloads, setExpandedBrainPayloads] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (brainSessionStatus !== 'running' || !brainStartedAtMs) return;
    const timer = setInterval(() => {
      setBrainElapsedMs(Date.now() - brainStartedAtMs);
    }, 100);
    return () => clearInterval(timer);
  }, [brainSessionStatus, brainStartedAtMs]);

  const upsertBrainStep = (step: BrainStepEvent) => {
    setBrainSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === step.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...prev[idx], ...step, payload: step.payload ?? prev[idx].payload };
        return next;
      }
      return [...prev, step];
    });
  };

  const startBrainSession = (title: string, subtitle: string, initialStep: BrainStepEvent) => {
    const now = Date.now();
    setBrainSessionTitle(title);
    setBrainSessionSubtitle(subtitle);
    setBrainSessionStatus('running');
    setBrainSessionError(null);
    setBrainStartedAtMs(now);
    setBrainElapsedMs(0);
    setExpandedBrainPayloads({});
    setBrainSteps([initialStep]);
    setBrainModalOpen(true);
  };

  useEffect(() => {
    setRunResult(null);
    setSuggestedAliases([]);
    setDraftSchema(null);
    setChatMessages([]);
    setErrorMsg(null);
    setPinnedLeftDocId(activeSupplier?.openInvoices[0]?.meta.documentId || null);
    setPinnedRightDocId(activeSupplier?.openWzDocs[0]?.meta.documentId || null);
  }, [activeSiteBucket?.siteName, activeSupplier?.supplierKey]);

  const docById = useMemo(() => {
    const m = new Map<string, IncomingDocumentRecord>();
    for (const r of records) m.set(r.meta.documentId, r);
    return m;
  }, [records]);

  const callExecuteWithFlash = async (
    schemaToUse: SettlementSchema,
    manualHints: SettlementSemanticPairHint[] = []
  ) => {
    if (!activeSiteBucket || !activeSupplier) return;
    setIsExecutingFlash(true);
    setErrorMsg(null);
    const wzList = activeSupplier.allDocs.filter(isWzDoc);
    startBrainSession(
      'Wykonawca Rozliczeń — JS + Flash-Lite',
      `${activeSupplier.supplierName} · Budowa: ${activeSiteBucket.siteName}`,
      {
        id: 'client_prepare_exec',
        tool: 'prepare_request',
        category: 'DATA',
        title: 'Wysyłam paczkę dokumentów i schemat do silnika rozliczeń',
        detail: `Faktury: ${activeSupplier.openInvoices.length} · WZ: ${wzList.length} · Schemat: ${schemaToUse.schemaName}`,
        status: 'done',
        timestampIso: new Date().toISOString(),
      }
    );
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/execute-settlement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          stream: true,
          siteName: activeSiteBucket.siteName,
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          invoices: activeSupplier.openInvoices,
          wzDocs: wzList,
          schema: schemaToUse,
          manualPairHints: manualHints,
        }),
      });
      const json = await consumeSettlementStream<{
        success?: boolean;
        result?: SettlementRunResult;
        suggestedAliases?: SettlementLearnedAlias[];
        error?: string;
      }>(res, upsertBrainStep);
      if (!json.success || !json.result) {
        throw new Error(json.error || 'Nie udało się wykonać rozliczenia ze schematu.');
      }
      setRunResult(json.result);
      setSuggestedAliases(json.suggestedAliases || []);
      if (json.result.invoiceIds[0]) setPinnedLeftDocId(json.result.invoiceIds[0]);
      if (json.result.wzIdsMatched[0]) setPinnedRightDocId(json.result.wzIdsMatched[0]);
      setActiveSubTab('RESULTS');
      setBrainSessionStatus('done');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd uruchamiania rozliczenia.';
      setErrorMsg(msg);
      setBrainSessionError(msg);
      setBrainSessionStatus('error');
    } finally {
      setIsExecutingFlash(false);
    }
  };

  const callGemini4Architect = async (
    mode: 'DESIGN_SCHEMA' | 'ASK_EXPERT',
    promptText: string
  ) => {
    if (!activeSiteBucket || !activeSupplier) return;
    setIsConsultingGemini4(true);
    setErrorMsg(null);
    const wzList = activeSupplier.allDocs.filter(isWzDoc);

    startBrainSession(
      mode === 'DESIGN_SCHEMA'
        ? 'Mózg AI (Gemini 4 Hydrogen) — Architekt Schematu'
        : 'Mózg AI (Gemini 4 Hydrogen) — Konsultacja Eksperta',
      `${activeSupplier.supplierName} (NIP ${activeSupplier.supplierNip || 'brak'}) · Budowa: ${activeSiteBucket.siteName}`,
      {
        id: 'client_prepare_arch',
        tool: 'prepare_request',
        category: 'DATA',
        title: 'Przygotowano paczkę JSON do wysłania do Mózgu AI',
        detail: `Faktury: ${activeSupplier.openInvoices.length} · WZ: ${wzList.length}${promptText.trim() ? ` · Polecenie: „${promptText.trim()}”` : ' · Automatyczna analiza dokumentów'}`,
        status: 'done',
        timestampIso: new Date().toISOString(),
      }
    );

    if (promptText.trim()) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}`,
          role: 'user',
          text: promptText.trim(),
          createdAtIso: new Date().toISOString(),
        },
      ]);
    }

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/compile-settlement-schema', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mode,
          stream: true,
          siteName: activeSiteBucket.siteName,
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          userPrompt: promptText.trim(),
          invoices: activeSupplier.openInvoices,
          wzDocs: wzList,
          existingSchema: activeSchema || draftSchema,
          lastRunResult: runResult,
          chatHistory: chatMessages,
        }),
      });
      const json = await consumeSettlementStream<{
        success?: boolean;
        modelUsed?: string;
        replyPl?: string;
        clarificationChips?: string[];
        proposedSchema?: SettlementSchema;
        overridePairHints?: SettlementSemanticPairHint[];
        error?: string;
      }>(res, upsertBrainStep);
      if (!json.success) {
        throw new Error(json.error || 'Błąd komunikacji z Gemini 4.');
      }

      if (json.proposedSchema) {
        setDraftSchema(json.proposedSchema);
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          role: 'ai',
          modelUsed: json.modelUsed || 'gemini-4-hydrogen',
          text: json.replyPl || 'Gotowe.',
          createdAtIso: new Date().toISOString(),
          proposedSchema: json.proposedSchema,
          clarificationChips: json.clarificationChips,
        },
      ]);

      setBrainSessionStatus('done');

      // If expert returned specific override pair hints on an active schema, re-run immediately!
      if (json.overridePairHints && json.overridePairHints.length > 0 && (activeSchema || json.proposedSchema)) {
        await callExecuteWithFlash(json.proposedSchema || activeSchema!, json.overridePairHints);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd rozmowy z Gemini 4.';
      setErrorMsg(msg);
      setBrainSessionError(msg);
      setBrainSessionStatus('error');
    } finally {
      setIsConsultingGemini4(false);
    }
  };

  const handleSaveDraftSchemaAndRun = async (schemaToSave: SettlementSchema) => {
    onSaveSchema(schemaToSave);
    setDraftSchema(null);
    setActiveSubTab('RESULTS');
    setNoticeMsg(
      `Zapisano schemat dla dostawcy ${schemaToSave.supplierName} (NIP ${schemaToSave.supplierNip}) — uruchamiam rozliczenie Flash + JS...`
    );
    setTimeout(() => setNoticeMsg(null), 5000);
    await callExecuteWithFlash(schemaToSave);
  };

  const handleSaveLearnedAliases = () => {
    if (!activeSchema || suggestedAliases.length === 0) return;
    const existingKeys = new Set(
      activeSchema.learnedItemAliases.map(
        (a) => `${a.wzNameNormalized}::${a.invoiceNameNormalized}`
      )
    );
    const merged = [
      ...activeSchema.learnedItemAliases,
      ...suggestedAliases.filter(
        (a) => !existingKeys.has(`${a.wzNameNormalized}::${a.invoiceNameNormalized}`)
      ),
    ];
    onSaveSchema({ ...activeSchema, learnedItemAliases: merged, updatedAtIso: new Date().toISOString() });
    setSuggestedAliases([]);
    setNoticeMsg('Zapisano nowe aliasy nazw towarów w schemacie dostawcy — kolejnym razem sparują się w JS za 0 zł!');
    setTimeout(() => setNoticeMsg(null), 4500);
  };

  const liveReportRecord = useMemo<SettlementReportRecord | null>(() => {
    if (!runResult || !activeSupplier) return null;
    const effectiveSchema =
      activeSchema ||
      draftSchema ||
      buildDefaultPresetSchema({
        supplierNip: activeSupplier.supplierNip,
        supplierName: activeSupplier.supplierName,
        preset: 'OGRODNIK_SITE_POOL',
      });
    return buildSettlementReportRecord({
      run: runResult,
      schema: effectiveSchema,
      invoices: activeSupplier.openInvoices,
      allSupplierWzDocs: activeSupplier.allDocs.filter(isWzDoc),
      biuroStamp: null,
    });
  }, [runResult, activeSupplier, activeSchema, draftSchema]);

  const handleApproveCurrentRun = async () => {
    if (!runResult || !activeSupplier) return;
    setIsApproving(true);
    try {
      const effectiveSchema =
        activeSchema ||
        draftSchema ||
        buildDefaultPresetSchema({
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          preset: 'OGRODNIK_SITE_POOL',
        });
      const nowIso = new Date().toISOString();
      const routing: SettlementRoutingInfo | null = selectedRecipient
        ? {
            assignedToUid: selectedRecipient.uid,
            assignedToName: selectedRecipient.displayName,
            assignedToRole: selectedRecipient.roleName || selectedRecipient.operatorRole || 'DYREKTOR',
            ...(selectedRecipient.email ? { assignedToEmail: selectedRecipient.email } : {}),
            routedByUid: activeOperator.id || 'biuro',
            routedByName: activeOperator.name,
            routedAtIso: nowIso,
            visibleToBoss: true,
            visibleToUids: [selectedRecipient.uid, activeOperator.id].filter(Boolean),
            ...(biuroNote.trim() ? { note: biuroNote.trim() } : {}),
            emailSent: false,
          }
        : null;

      const reportWithStamp = buildSettlementReportRecord({
        run: runResult,
        schema: effectiveSchema,
        invoices: activeSupplier.openInvoices,
        allSupplierWzDocs: activeSupplier.allDocs.filter(isWzDoc),
        monthKey: settlementMonthKey,
        routing,
        biuroStamp: {
          rola: 'BIURO',
          osoba: activeOperator.name,
          czasIso: nowIso,
          decyzja: 'ZAAKCEPTOWANO',
          ...(biuroNote.trim() ? { komentarz: biuroNote.trim() } : {}),
        },
      });
      const updated = applyApprovedSettlementToRecords(records, runResult, activeOperator.name);
      await onApproveSettlement(updated, runResult, reportWithStamp);

      let emailNotice = '';
      if (selectedRecipient && sendEmailToo && selectedRecipient.email) {
        try {
          const token = await getAuthToken();
          const routeRes = await fetch('/api/fintable/os/settlement-reports', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              action: 'ROUTE_TO_RECIPIENT',
              reportId: reportWithStamp.id,
              assignedToUid: selectedRecipient.uid,
              assignedToName: selectedRecipient.displayName,
              assignedToRole: selectedRecipient.roleName || 'DYREKTOR',
              assignedToEmail: selectedRecipient.email,
              operatorName: activeOperator.name,
              note: biuroNote.trim(),
              sendEmail: true,
            }),
          });
          const routeJson = (await routeRes.json()) as { emailSent?: boolean };
          emailNotice = routeJson.emailSent
            ? ' (wysłano również powiadomienie e-mail)'
            : ' (powiadomienie e-mail pominięte — brak konfiguracji SMTP)';
        } catch {
          emailNotice = '';
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('pesam-acceptances-updated'));
      }

      setLastSavedReport(reportWithStamp);
      setBiuroNote('');
      setSendPickerOpen(false);
      setNoticeMsg(
        selectedRecipient
          ? `✅ Zaakceptowano rozliczenie (${activeOperator.name}) i wysłano do: ${selectedRecipient.displayName} (widoczne również dla Szefa/Prezesa w Messengerze i panelu akceptacji)${emailNotice}.`
          : `✅ Zaakceptowano rozliczenie (Pieczątka Biura: ${activeOperator.name}) i zapisano raport JSON (${reportWithStamp.id}) do akceptacji Dyrektora → Prezesa.`
      );
      setSelectedRecipient(null);
      setSendEmailToo(false);
      setRunResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się zatwierdzić rozliczenia.');
    } finally {
      setIsApproving(false);
    }
  };

  const exportExcelReport = () => {
    if (!liveReportRecord) return;
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      ['Raport Rozliczenia Budowy (WZ ↔ Faktura)', liveReportRecord.id],
      ['Budowa', liveReportRecord.meta.siteName],
      ['Dostawca', `${liveReportRecord.meta.supplierName} (NIP: ${liveReportRecord.meta.supplierNip})`],
      ['Schemat', `${liveReportRecord.meta.schemaName} (v${liveReportRecord.meta.schemaVersion})`],
      ['Data wygenerowania', liveReportRecord.createdAtIso],
      ['Status ogólny', liveReportRecord.kategoryzacja.statusOgolny],
      ['Faktury', liveReportRecord.meta.invoiceNumbers.join(', ')],
      ['Sparowane WZ', liveReportRecord.meta.wzNumbersMatched.join(', ') || 'brak'],
      ['Niepołączone WZ', liveReportRecord.meta.wzNumbersUnmatched.join(', ') || 'brak'],
      ['Suma Faktur netto (PLN)', liveReportRecord.bilans.sumaFakturNetto],
      ['Suma sparowanych WZ netto (PLN)', liveReportRecord.bilans.sumaSparowanychWzNetto],
      ['Zaoszczędzony rabat netto (PLN)', liveReportRecord.bilans.zaoszczedzonyRabatNetto],
      ['Średni rabat (%)', liveReportRecord.bilans.sredniRabatProcent ?? 0],
      ['Ocena AI', liveReportRecord.ocenaAi.podsumowaniePl],
      ['Rekomendacja', liveReportRecord.ocenaAi.rekomendacjaPl],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Podsumowanie');

    const lineRows = liveReportRecord.powiazaniaPozycji.map((m) => ({
      Faktura: m.invoiceNumber,
      'Lp FV': m.invoiceLineLp,
      'Towar na FV': m.invoiceProductName,
      'Ilość FV': m.invoiceQuantity,
      'J.m.': m.invoiceUnit,
      'Cena netto FV': m.invoiceUnitNetPrice ?? '',
      'Wartość netto FV': m.invoiceNetValue ?? '',
      'Powiązane WZ': m.wzSources.map((s) => `${s.wzNumber} (${s.wzQuantityAllocated} ${s.wzUnit})`).join(' + '),
      'Wartość netto WZ': m.wzTotalNetMatched ?? '',
      'Rabat / Różnica PLN': m.discountNetPln ?? 0,
      'Rabat %': m.discountPct ?? 0,
      Status: statusPill(m.status).label,
      Wyjaśnienie: m.explanationPl,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lineRows), 'Polaczenia FV-WZ');

    const unmatchedRows = [
      ...liveReportRecord.pozostaleNiepolaczone.caleNiepolaczoneWz.map((w) => ({
        Typ: 'CAŁA NIEPOŁĄCZONA WZ',
        Dokument: w.wzNumber,
        Pozycja: `${w.itemCount} pozycji`,
        'Wartość netto PLN': w.totalNet,
        'Ocena AI': w.ocenaAi,
      })),
      ...liveReportRecord.pozostaleNiepolaczone.pozostalePozycjeWz.map((r) => ({
        Typ: 'RESZTKA POZYCJI WZ',
        Dokument: r.wzNumber,
        Pozycja: `${r.productName} (zostało ${r.remainingQuantity}/${r.originalQuantity} ${r.unit})`,
        'Wartość netto PLN': r.remainingNetValue ?? 0,
        'Ocena AI': 'Przejdzie na kolejną fakturę',
      })),
      ...liveReportRecord.pozostaleNiepolaczone.brakujaceWzDokumenty.map((a) => ({
        Typ: 'BRAKUJĄCA WZ',
        Dokument: a.missingWzNumber,
        Pozycja: a.invoiceNumber,
        'Wartość netto PLN': '',
        'Ocena AI': a.messagePl,
      })),
    ];
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        unmatchedRows.length > 0
          ? unmatchedRows
          : [{ Typ: 'OK', Dokument: '-', Pozycja: 'Brak niepołączonych WZ i braków', 'Wartość netto PLN': 0, 'Ocena AI': 'Kompletne spięcie 100%' }]
      ),
      'Pozostale i Braki'
    );

    const schemaRows = liveReportRecord.schematMatematyczny.funkcjeMatematyczne.map((f) => ({
      Kod: f.code,
      Opis: f.label,
      'Wzór matematyczny': f.formula,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(schemaRows), 'Schemat i Wzory');

    const safeName = `${liveReportRecord.meta.siteName}_${liveReportRecord.meta.supplierName}`
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 50);
    XLSX.writeFile(wb, `Rozliczenie_${safeName}.xlsx`);
  };

  const downloadReportJson = (report: SettlementReportRecord) => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsvCard = () => {
    if (!runResult) return;
    const header = [
      'Budowa',
      'Dostawca',
      'Nr Faktury',
      'Lp FV',
      'Pozycja FV',
      'Ilość FV',
      'Netto FV',
      'Powiązane WZ',
      'Netto WZ',
      'Rabat Netto PLN',
      'Status',
      'Wyjaśnienie',
    ].join(';');
    const rows = runResult.lineMatches.map((m) =>
      [
        runResult.siteName,
        runResult.supplierName,
        m.invoiceNumber,
        m.invoiceLineLp,
        `"${m.invoiceProductName.replace(/"/g, '""')}"`,
        `${m.invoiceQuantity} ${m.invoiceUnit}`,
        m.invoiceNetValue ?? '',
        `"${m.wzSources.map((s) => `${s.wzNumber} (${s.wzQuantityAllocated} ${s.wzUnit})`).join(', ')}"`,
        m.wzTotalNetMatched ?? '',
        m.discountNetPln ?? '',
        m.status,
        `"${m.explanationPl.replace(/"/g, '""')}"`,
      ].join(';')
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rozliczenie_${runResult.siteName.replace(/\s+/g, '_')}_${runResult.supplierName.slice(0, 20).replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={
        workspaceFullscreen
          ? 'fixed inset-0 z-40 bg-slate-50 overflow-y-auto p-4 sm:p-5 space-y-3'
          : 'space-y-3'
      }
    >
      {/* Jeden kompaktowy górny pasek narzędziowy */}
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWorkspaceView('SETTLE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              workspaceView === 'SETTLE'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Rozliczenia (Biuro)</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceView('APPROVALS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              workspaceView === 'APPROVALS'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Akceptacja (Dyrektor → Prezes) &amp; AI Raport</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {workspaceView === 'SETTLE' && (
            <>
              <button
                type="button"
                disabled={isSyncingFirestore}
                onClick={() => void onSyncFromFirestore()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingFirestore ? 'animate-spin' : ''}`} />
                <span>{isSyncingFirestore ? 'Synchronizuję...' : 'Synchronizuj WZ'}</span>
              </button>
              {brainSteps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBrainModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    brainSessionStatus === 'running'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  <Brain className={`h-3.5 w-3.5 ${brainSessionStatus === 'running' ? 'animate-pulse' : ''}`} />
                  <span>
                    {brainSessionStatus === 'running'
                      ? `Mózg (${(brainElapsedMs / 1000).toFixed(1)}s)...`
                      : `Mózg (${brainSteps.length})`}
                  </span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setWorkspaceFullscreen((v) => !v)}
            title={workspaceFullscreen ? 'Wyjdź z pełnego ekranu' : 'Powiększ cały moduł na pełny ekran'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
              workspaceFullscreen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
            }`}
          >
            {workspaceFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Zwiń ekran</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Pełny ekran</span>
              </>
            )}
          </button>
        </div>
      </div>

      {workspaceView === 'APPROVALS' ? (
        <SettlementApprovalsWorkspace
          activeOperator={activeOperator}
          getAuthToken={getAuthToken}
          knownSites={knownSiteNames}
          initialFocusReportId={initialFocusReportId}
        />
      ) : (
      <>

      {noticeMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span>{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2">
          <span>❌ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {siteBuckets.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Building2 className="h-9 w-9 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">Brak dokumentów JSON do rozliczenia</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Wgraj faktury lub kliknij „Pobierz WZ z Firestore / Placu”, aby zaciągnąć dokumenty WZ wgrane przez kierowców.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEWY PANEL: Wybór budowy i dostawcy */}
          <div className="lg:col-span-3 space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                1. Wybierz budowę ({siteBuckets.length})
              </div>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {siteBuckets.map((b) => {
                  const active = b.siteName === activeSiteBucket?.siteName;
                  return (
                    <button
                      key={b.siteName}
                      type="button"
                      onClick={() => setSelectedSiteName(b.siteName)}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="font-bold truncate">📍 {b.siteName}</div>
                      <div
                        className={`text-[10px] mt-0.5 flex items-center gap-2 ${
                          active ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        <span>📦 WZ: {b.openWzCount}</span>
                        <span>🧾 FV: {b.openInvCount}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeSiteBucket && (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                  2. Dostawcy na budowie ({supplierGroups.length})
                </div>
                <div className="space-y-1.5">
                  {supplierGroups.map((g) => {
                    const active = g.supplierKey === activeSupplier?.supplierKey;
                    const normNip = normalizeNip(g.supplierNip);
                    const hasSchema = settlementSchemas.some(
                      (s) =>
                        (normNip && normalizeNip(s.supplierNip) === normNip) ||
                        s.supplierName.trim().toLowerCase() === g.supplierName.trim().toLowerCase()
                    );
                    return (
                      <button
                        key={g.supplierKey}
                        type="button"
                        onClick={() => setSelectedSupplierKey(g.supplierKey)}
                        className={`w-full text-left p-2.5 rounded-xl border text-xs transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="font-bold truncate">{g.supplierName}</div>
                        <div
                          className={`text-[10px] mt-1 flex flex-wrap items-center gap-1.5 ${
                            active ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          <span>WZ: {g.openWzDocs.length}</span>
                          <span>·</span>
                          <span>FV: {g.openInvoices.length}</span>
                          <span
                            className={`ml-auto px-1.5 py-0.5 rounded font-bold ${
                              hasSchema
                                ? 'bg-emerald-500/20 text-emerald-700'
                                : 'bg-purple-500/15 text-purple-700'
                            }`}
                          >
                            {hasSchema ? '🟢 Schemat' : '🟣 Nowy'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Zapisane schematy rozliczeń (zawsze widoczne w lewym panelu!) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-1 flex items-center justify-between">
                <span>3. Zapisane schematy ({settlementSchemas.length})</span>
              </div>
              {settlementSchemas.length === 0 ? (
                <div className="text-[11px] text-slate-400 px-1 py-1">
                  Brak zapisanych schematów dostawców.
                </div>
              ) : (
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {settlementSchemas.map((sc) => {
                    const isCurrent = activeSchema?.id === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          const matchGroup = supplierGroups.find(
                            (g) =>
                              normalizeNip(g.supplierNip) === normalizeNip(sc.supplierNip) ||
                              g.supplierName.trim().toLowerCase() === sc.supplierName.trim().toLowerCase()
                          );
                          if (matchGroup) setSelectedSupplierKey(matchGroup.supplierKey);
                          setActiveSubTab('SCHEMA_AI');
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl border text-[11px] cursor-pointer transition ${
                          isCurrent
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:border-emerald-300'
                        }`}
                      >
                        <div className="font-bold truncate flex items-center justify-between gap-1">
                          <span className="truncate">🟢 {sc.supplierName}</span>
                          <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-white border border-slate-200 shrink-0">
                            v{sc.version}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                          NIP {sc.supplierNip || '—'} · Aliasy: {sc.learnedItemAliases.length}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* GŁÓWNY PANEL ROBOCZY (Zakładki zamiast ściany tekstu!) */}
          <div className="lg:col-span-9 space-y-3">
            {activeSiteBucket && activeSupplier && (
              <>
                {/* Kompaktowy nagłówek dostawcy + 1 główna akcja + zakładki */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-slate-900">
                          {activeSupplier.supplierName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                          NIP: {activeSupplier.supplierNip}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">
                          📍 {activeSiteBucket.siteName}
                        </span>
                        <span className="text-xs text-slate-500">
                          FV: <strong>{activeSupplier.openInvoices.length}</strong> · WZ:{' '}
                          <strong>{activeSupplier.openWzDocs.length}</strong>
                        </span>
                        {activeSchema && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                            🟢 Schemat v{activeSchema.version}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {activeSchema ? (
                        <button
                          type="button"
                          disabled={isExecutingFlash || activeSupplier.openInvoices.length === 0}
                          onClick={() => void callExecuteWithFlash(activeSchema)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer disabled:opacity-40"
                        >
                          {isExecutingFlash ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>⚡ Rozlicz teraz (Flash + JS)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isConsultingGemini4}
                          onClick={() => {
                            setActiveSubTab('SCHEMA_AI');
                            void callGemini4Architect('DESIGN_SCHEMA', '');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer disabled:opacity-40"
                        >
                          {isConsultingGemini4 ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Bot className="h-3.5 w-3.5" />
                          )}
                          <span>🧠 Ustal schemat z Gemini 4</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4 czyste zakładki robocze */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    {(
                      [
                        {
                          id: 'RESULTS',
                          label: runResult
                            ? `📊 Wynik i Akceptacja (${runResult.lineMatches.length} poz.)`
                            : '📊 Wynik i Akceptacja',
                        },
                        {
                          id: 'DESK',
                          label: `🗂️ Biurko 2 dokumentów (${activeSupplier.openInvoices.length} FV / ${activeSupplier.allDocs.filter(isWzDoc).length} WZ)`,
                        },
                        {
                          id: 'SCHEMA_AI',
                          label: activeSchema
                            ? `⚙️ Schemat v${activeSchema.version} i Asystent AI`
                            : '⚙️ Schemat i Asystent AI (Nowy)',
                        },
                        {
                          id: 'TRACE',
                          label: `🔍 Ślad techniczny${runResult ? ` (${runResult.trace.length})` : ''}`,
                        },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveSubTab(t.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          activeSubTab === t.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ZAKŁADKA 3: SCHEMAT I ASYSTENT AI (schowana przed oczami podczas sprawdzania wyników!) */}
                {activeSubTab === 'SCHEMA_AI' && (
                  <div className="space-y-3">
                    {!activeSchema && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-700 mr-1">Szybkie presety:</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleSaveDraftSchemaAndRun(
                              buildDefaultPresetSchema({
                                supplierNip: activeSupplier.supplierNip,
                                supplierName: activeSupplier.supplierName,
                                preset: 'OGRODNIK_SITE_POOL',
                              })
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Typ Ogrodnik (po budowie, WZ ≥ FV)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleSaveDraftSchemaAndRun(
                              buildDefaultPresetSchema({
                                supplierNip: activeSupplier.supplierNip,
                                supplierName: activeSupplier.supplierName,
                                preset: 'CMB_EXPLICIT_WZ',
                              })
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Typ CMB (po nr WZ)
                        </button>
                      </div>
                    )}

                    {activeSchema && (
                      <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900">
                            🟢 Aktywny schemat dostawcy v{activeSchema.version}: {activeSchema.schemaName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                            Aliasy nazw: {activeSchema.learnedItemAliases.length}
                          </span>
                        </div>
                        <p className="text-slate-600">{activeSchema.verbalGuidelines}</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                          {describeSchemaMathFunctions(activeSchema).map((fn) => (
                            <div
                              key={fn.code}
                              className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 space-y-0.5"
                            >
                              <div className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-800">
                                <Calculator className="h-3 w-3 shrink-0" />
                                <span className="font-mono">{fn.code}</span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600 font-semibold truncate">{fn.label}</span>
                              </div>
                              <div className="font-mono text-[11px] font-bold text-slate-900">
                                {fn.formula}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Czat z Gemini 4 (Architekt Schematu + Powrót Eksperta na każde pytanie) */}
                    <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
                      <Bot className="h-4 w-4 text-purple-700" />
                      <span>
                        Asystent Rozliczeń (Gemini 4 Hydrogen) — wskazówki do schematu i pytania do rozliczenia
                      </span>
                    </div>
                    {isConsultingGemini4 && (
                      <span className="text-[11px] font-bold text-purple-700 flex items-center gap-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analizuję JSON-y dokumentów...
                      </span>
                    )}
                  </div>

                  {chatMessages.length > 0 && (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {chatMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-xl p-3 text-xs ${
                            msg.role === 'user'
                              ? 'bg-slate-900 text-white ml-8'
                              : 'bg-white border border-purple-200 text-slate-800 mr-4'
                          }`}
                        >
                          {msg.role === 'ai' && (
                            <div className="text-[10px] font-bold text-purple-700 mb-1">
                              🧠 {msg.modelUsed || 'gemini-4-hydrogen'}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                          {msg.clarificationChips && msg.clarificationChips.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {msg.clarificationChips.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  disabled={isConsultingGemini4}
                                  onClick={() =>
                                    void callGemini4Architect(
                                      runResult ? 'ASK_EXPERT' : 'DESIGN_SCHEMA',
                                      chip
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 text-[11px] font-semibold cursor-pointer"
                                >
                                  {chip}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {draftSchema && (
                    <div className="rounded-xl border-2 border-emerald-400 bg-white p-3.5 space-y-2.5 text-xs shadow-xs">
                      <div className="font-extrabold text-emerald-900">
                        ✨ Proponowany Schemat Dostawcy (do zapisania dla NIP {draftSchema.supplierNip}):
                      </div>
                      <div className="text-slate-700">
                        <strong>{draftSchema.schemaName}</strong> — {draftSchema.verbalGuidelines}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {describeSchemaMathFunctions(draftSchema).map((fn) => (
                          <div
                            key={fn.code}
                            className="rounded-lg bg-emerald-50/50 border border-emerald-200 px-2.5 py-1.5 space-y-0.5"
                          >
                            <div className="text-[10px] font-bold text-emerald-900 flex items-center gap-1">
                              <Calculator className="h-3 w-3 shrink-0" />
                              <span className="font-mono">{fn.code}</span>
                              <span className="text-emerald-700 font-normal">· {fn.label}</span>
                            </div>
                            <div className="font-mono text-[11px] font-bold text-slate-900">
                              {fn.formula}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setDraftSchema(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
                        >
                          Odrzuć
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveDraftSchemaAndRun(draftSchema)}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                        >
                          ✅ Zapisz schemat i uruchom rozliczenie (Flash + JS)
                        </button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatInput.trim() || isConsultingGemini4) return;
                      const txt = chatInput;
                      setChatInput('');
                      void callGemini4Architect(runResult ? 'ASK_EXPERT' : 'DESIGN_SCHEMA', txt);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={
                        runResult
                          ? 'Zapytaj Gemini 4 o to rozliczenie (np. „Czemu pozycja #2 świeci na czerwono?” albo „Zmień zasadę transportu”)...'
                          : 'Wpisz wskazówki jak rozliczać tego dostawcę (np. „Ogrodnik pisze tylko budowę, cena na WZ wyższa niż na FV”)...'
                      }
                      className="flex-1 rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-purple-500"
                    />
                    <button
                      type="submit"
                      disabled={isConsultingGemini4 || !chatInput.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Wyślij do Gemini 4</span>
                    </button>
                    </form>
                  </div>
                </div>
                )}

                {/* ZAKŁADKA 1: WYNIK ROZLICZENIA I AKCEPTACJA BIURA */}
                {activeSubTab === 'RESULTS' && !runResult && (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <Scale className="h-9 w-9 text-slate-300 mx-auto" />
                    <div className="text-sm font-black text-slate-800">
                      {activeSchema
                        ? `Gotowy do rozliczenia wg schematu „${activeSchema.schemaName}”`
                        : 'Ten dostawca nie ma jeszcze zapisanego schematu rozliczenia'}
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {activeSchema
                        ? 'Kliknij zielony przycisk „⚡ Rozlicz teraz (Flash + JS)”, aby w kilka sekund sparować faktury z WZ i zobaczyć gotową kartę do akceptacji.'
                        : 'Przejdź do zakładki „⚙️ Schemat i Asystent AI” lub kliknij „🧠 Ustal schemat z Gemini 4”, aby jednorazowo ustalić zasady dla tego dostawcy.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      {activeSchema ? (
                        <button
                          type="button"
                          disabled={isExecutingFlash || activeSupplier.openInvoices.length === 0}
                          onClick={() => void callExecuteWithFlash(activeSchema)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>⚡ Rozlicz teraz (Flash + JS)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('SCHEMA_AI')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 px-5 py-2.5 text-xs font-extrabold text-white cursor-pointer"
                        >
                          <Bot className="h-4 w-4" />
                          <span>Przejdź do ustalania schematu</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeSubTab === 'RESULTS' && runResult && (() => {
                  const totalIssues =
                    runResult.summary.priceAlertCount +
                    runResult.summary.extraInvoiceLinesCount +
                    runResult.summary.missingWzDocsCount;
                  const unmatchedLines = runResult.lineMatches.filter(
                    (m) =>
                      m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
                      m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                      m.status === 'QTY_MISMATCH' ||
                      m.status === 'MISSING_TYPICAL_DISCOUNT'
                  );
                  const matchedOkCount = runResult.lineMatches.filter(
                    (m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
                  ).length;
                  const discountCount = runResult.lineMatches.filter(
                    (m) => m.status === 'MATCHED_WITH_DISCOUNT'
                  ).length;
                  const filteredMatches = runResult.lineMatches.filter((m) => {
                    if (matchFilter === 'PROBLEMS') {
                      return (
                        m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
                        m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                        m.status === 'QTY_MISMATCH' ||
                        m.status === 'MISSING_TYPICAL_DISCOUNT'
                      );
                    }
                    if (matchFilter === 'MATCHED') {
                      return m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT';
                    }
                    if (matchFilter === 'DISCOUNT') {
                      return m.status === 'MATCHED_WITH_DISCOUNT';
                    }
                    return true;
                  });
                  const matchedWzNumbers = Array.from(
                    new Set(
                      runResult.lineMatches.flatMap((m) => m.wzSources.map((s) => s.wzNumber))
                    )
                  );
                  const verdictTone =
                    totalIssues > 0
                      ? {
                          box: 'border-rose-300 bg-rose-50/70',
                          badge: 'bg-rose-600 text-white',
                          title: `🚨 DO WYJAŚNIENIA — wykryto ${totalIssues} ${totalIssues === 1 ? 'problem' : 'problemy/braki'}`,
                        }
                      : runResult.summary.openWzRemaindersCount > 0
                        ? {
                            box: 'border-amber-300 bg-amber-50/70',
                            badge: 'bg-amber-600 text-white',
                            title: '✅ FAKTURA SPINA SIĘ Z WZ (zostały otwarte resztki na kolejną fakturę)',
                          }
                        : {
                            box: 'border-emerald-300 bg-emerald-50/70',
                            badge: 'bg-emerald-600 text-white',
                            title: '✅ ROZLICZENIE SPINA SIĘ W 100% — GOTOWE DO ZATWIERDZENIA',
                          };

                  return (
                  <div className="space-y-4">
                    {/* KARTA DECYZYJNA DLA KSIĘGOWEJ / BIURA */}
                    <div className={`rounded-2xl border-2 p-4 space-y-3 ${verdictTone.box}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-black ${verdictTone.badge}`}>
                            {verdictTone.title}
                          </span>
                          <p className="text-xs text-slate-800 leading-relaxed pt-1">
                            Sparowano <strong>{matchedOkCount} z {runResult.lineMatches.length}</strong> pozycji faktury
                            {matchedWzNumbers.length > 0 ? (
                              <>
                                {' '}z dokumentami WZ:{' '}
                                <span className="font-mono font-bold text-blue-900">
                                  {matchedWzNumbers.join(', ')}
                                </span>
                              </>
                            ) : (
                              ' (brak dopasowanych dokumentów WZ)'
                            )}
                            .
                            {runResult.summary.totalDiscountSavedNet > 0.01 && (
                              <>
                                {' '}Na fakturze jest <strong>taniej niż na WZ o {fmtPln(runResult.summary.totalDiscountSavedNet)}</strong>
                                {runResult.summary.averageDiscountPct !== null
                                  ? ` (rabat ${runResult.summary.averageDiscountPct.toFixed(1)}%)`
                                  : ''}{' '}
                                — zgodne ze schematem.
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={exportExcelReport}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900 cursor-pointer"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            <span>Eksport Excel (.xlsx)</span>
                          </button>
                          <button
                            type="button"
                            onClick={exportCsvCard}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportJsonModalOpen(true)}
                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-xs font-bold text-indigo-900 cursor-pointer"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            <span>JSON rozliczenia</span>
                          </button>
                        </div>
                      </div>

                      {/* Równanie matematyczne spięcia */}
                      <div className="rounded-xl bg-white/90 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="inline-flex items-center gap-1 text-[10px] font-sans font-extrabold uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                          <Calculator className="h-3 w-3" /> Bilans matematyczny
                        </span>
                        <span className="text-slate-700">
                          ∑ WZ: <strong className="text-slate-900">{fmtPln(runResult.summary.totalWzMatchedNet)}</strong>
                        </span>
                        <span className="text-slate-400">−</span>
                        <span className="text-slate-700">
                          ∑ FV: <strong className="text-slate-900">{fmtPln(runResult.summary.totalInvoiceNet)}</strong>
                        </span>
                        <span className="text-slate-400">=</span>
                        <span
                          className={`font-black ${
                            runResult.summary.totalDiscountSavedNet >= -0.01
                              ? 'text-teal-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {runResult.summary.totalDiscountSavedNet > 0.01
                            ? `Rabat +${fmtPln(runResult.summary.totalDiscountSavedNet)} taniej na FV`
                            : runResult.summary.totalDiscountSavedNet < -0.01
                              ? `Drożej na FV o ${fmtPln(Math.abs(runResult.summary.totalDiscountSavedNet))}`
                              : '0,00 zł (idealnie 1:1)'}
                        </span>
                      </div>

                      {/* Czego prawdopodobnie brakuje / co zostało do wyjaśnienia */}
                      {(unmatchedLines.length > 0 || runResult.missingWzAlerts.length > 0 || runResult.openWzRemainders.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                          {(unmatchedLines.length > 0 || runResult.missingWzAlerts.length > 0) && (
                            <div className="rounded-xl bg-white border border-rose-200 p-3 space-y-1.5">
                              <div className="text-[11px] font-black text-rose-800 flex items-center gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                                <span>Co wymaga uwagi / czego prawdopodobnie brakuje:</span>
                              </div>
                              <ul className="text-[11px] text-slate-700 space-y-1 list-disc pl-4">
                                {runResult.missingWzAlerts.map((al, i) => (
                                  <li key={`mwa-${i}`} className="text-rose-800 font-semibold">
                                    Brak dokumentu WZ <span className="font-mono">{al.missingWzNumber}</span> w systemie (wskazany na fakturze).
                                  </li>
                                ))}
                                {unmatchedLines.map((ul) => (
                                  <li key={`ul-${ul.id}`}>
                                    <strong>{ul.invoiceProductName}</strong> ({ul.invoiceQuantity} {ul.invoiceUnit}, {fmtPln(ul.invoiceNetValue)}):{' '}
                                    {ul.status === 'EXTRA_ON_INVOICE_NO_WZ'
                                      ? 'brak pokrycia w wgranych WZ — prawdopodobnie brakuje skanu WZ z budowy lub towar ma inną nazwę na WZ.'
                                      : ul.explanationPl}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {runResult.openWzRemainders.length > 0 && (
                            <div className="rounded-xl bg-white border border-amber-200 p-3 space-y-1.5">
                              <div className="text-[11px] font-black text-amber-900 flex items-center gap-1.5">
                                <Truck className="h-3.5 w-3.5 text-amber-600" />
                                <span>Co pozostało otwarte na WZ ({runResult.openWzRemainders.length} poz.):</span>
                              </div>
                              <ul className="text-[11px] text-slate-700 space-y-1 list-disc pl-4">
                                {runResult.openWzRemainders.slice(0, 5).map((r, i) => (
                                  <li key={`rem-${i}`}>
                                    <span className="font-mono font-bold">{r.wzNumber}</span> · {r.productName} — zostało{' '}
                                    <strong>{r.remainingQuantity} {r.unit}</strong> ({fmtPln(r.remainingNetValue)}) na kolejną fakturę.
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* WIZUALNA MAPA SPIĘCIA: FAKTURA ↔ WZ + NIEPOŁĄCZONE WZ + OCENA AI */}
                    {liveReportRecord && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                            <Scale className="h-4 w-4 text-indigo-700" />
                            <span>Wizualne połączenia dokumentów (co z czym się spięło i co zostało)</span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Kliknij dowolny dokument, aby podejrzeć go w Biurku 2 dokumentów
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
                          {/* Kolumna 1: Faktury */}
                          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                            <div className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                              1. Faktury do rozliczenia ({activeSupplier.openInvoices.length})
                            </div>
                            {activeSupplier.openInvoices.map((inv) => (
                              <button
                                key={inv.meta.documentId}
                                type="button"
                                onClick={() => {
                                  setPinnedLeftDocId(inv.meta.documentId);
                                  setActiveSubTab('DESK');
                                }}
                                className="w-full text-left rounded-lg bg-white border border-indigo-200 hover:border-indigo-400 p-2.5 shadow-2xs cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-xs font-black text-indigo-950">
                                    🧾 {inv.dokument.numer}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-slate-900">
                                    {fmtPln(inv.podsumowanie.razemNetto)}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  Data: {inv.dokument.dataWystawienia} · {extractLineDescriptors(inv, false).length} poz.
                                </div>
                              </button>
                            ))}
                          </div>

                          {/* Kolumna 2: Sparowane WZ */}
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                              2. Połączone WZ ({liveReportRecord.meta.wzIdsMatched.length})
                            </div>
                            {liveReportRecord.meta.wzIdsMatched.length === 0 ? (
                              <div className="rounded-lg bg-white border border-dashed border-rose-300 p-3 text-[11px] text-rose-700 font-semibold">
                                ❌ Żadna WZ nie połączyła się z fakturą.
                              </div>
                            ) : (
                              liveReportRecord.meta.wzIdsMatched.map((wzId) => {
                                const wzDoc = docById.get(wzId);
                                if (!wzDoc) return null;
                                const hasRem = runResult.openWzRemainders.some(
                                  (r) => r.wzDocumentId === wzId
                                );
                                return (
                                  <button
                                    key={wzId}
                                    type="button"
                                    onClick={() => {
                                      setPinnedRightDocId(wzId);
                                      setActiveSubTab('DESK');
                                    }}
                                    className="w-full text-left rounded-lg bg-white border border-emerald-200 hover:border-emerald-400 p-2.5 shadow-2xs cursor-pointer"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono text-xs font-black text-emerald-950">
                                        📦 {wzDoc.dokument.numer}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          hasRem
                                            ? 'bg-amber-100 text-amber-900'
                                            : 'bg-emerald-100 text-emerald-900'
                                        }`}
                                      >
                                        {hasRem ? 'Częściowo' : '100% spięta'}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5 flex justify-between">
                                      <span>Data: {wzDoc.dokument.dataWystawienia}</span>
                                      <span className="font-mono font-semibold text-slate-700">
                                        {fmtPln(wzDoc.podsumowanie.razemNetto)}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>

                          {/* Kolumna 3: Pozostałe niepołączone WZ + Ocena AI */}
                          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
                            <div className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                              3. Niepołączone WZ ({liveReportRecord.pozostaleNiepolaczone.caleNiepolaczoneWz.length}) &amp; Ocena AI
                            </div>
                            {liveReportRecord.pozostaleNiepolaczone.caleNiepolaczoneWz.length === 0 ? (
                              <div className="rounded-lg bg-white border border-emerald-200 p-2.5 text-[11px] text-emerald-800 font-semibold">
                                ✅ Wszystkie dostępne WZ zostały uwzględnione w tym rozliczeniu.
                              </div>
                            ) : (
                              liveReportRecord.pozostaleNiepolaczone.caleNiepolaczoneWz.map((uw) => (
                                <div
                                  key={uw.wzDocumentId}
                                  onClick={() => {
                                    setPinnedRightDocId(uw.wzDocumentId);
                                    setActiveSubTab('DESK');
                                  }}
                                  className="rounded-lg bg-white border border-amber-300 hover:border-amber-500 p-2.5 space-y-1 cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-xs font-black text-amber-950">
                                      ⏳ {uw.wzNumber}
                                    </span>
                                    <span className="font-mono text-xs font-bold text-slate-800">
                                      {fmtPln(uw.totalNet)}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-600 leading-snug">
                                    🤖 {uw.ocenaAi}
                                  </p>
                                </div>
                              ))
                            )}
                            <div className="rounded-lg bg-slate-900 text-slate-100 p-2.5 text-[11px] space-y-1">
                              <div className="font-bold text-purple-300 flex items-center gap-1">
                                <Bot className="h-3.5 w-3.5" />
                                <span>Ocena modelu:</span>
                              </div>
                              <p className="leading-snug">{liveReportRecord.ocenaAi.podsumowaniePl}</p>
                              <p className="text-emerald-300 font-semibold leading-snug">
                                → {liveReportRecord.ocenaAi.rekomendacjaPl}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Karty KPI rozliczenia */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Faktury netto</div>
                        <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                          {fmtPln(runResult.summary.totalInvoiceNet)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Sparowane WZ netto</div>
                        <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                          {fmtPln(runResult.summary.totalWzMatchedNet)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                        <div className="text-[10px] font-bold uppercase text-teal-800 flex items-center gap-1">
                          <Tag className="h-3 w-3" /> Zaoszczędzony rabat
                        </div>
                        <div className="text-sm font-black font-mono text-teal-900 mt-0.5">
                          {fmtPln(runResult.summary.totalDiscountSavedNet)}
                          {runResult.summary.averageDiscountPct !== null
                            ? ` (${runResult.summary.averageDiscountPct.toFixed(1)}%)`
                            : ''}
                        </div>
                      </div>
                      <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                        <div className="text-[10px] font-bold uppercase text-rose-700">Alerty cenowe / Brak WZ</div>
                        <div className="text-sm font-black font-mono text-rose-900 mt-0.5">
                          {totalIssues}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                        <div className="text-[10px] font-bold uppercase text-amber-800">Otwarte resztki WZ</div>
                        <div className="text-sm font-black font-mono text-amber-900 mt-0.5">
                          {runResult.summary.openWzRemaindersCount} poz.
                        </div>
                      </div>
                    </div>

                    {/* Propozycja zapisania aliasów od Flash-Lite */}
                    {suggestedAliases.length > 0 && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-blue-950">
                          <strong>⚡ Flash-Lite znalazł {suggestedAliases.length} nowe pary nazw towarów</strong> (np. „
                          {suggestedAliases[0].wzSample}” ↔ „{suggestedAliases[0].invoiceSample}”). Zapisać w schemacie dostawcy, aby kolejnym razem parowały się w JS za 0 zł?
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveLearnedAliases}
                          className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
                        >
                          💾 Zapamiętaj aliasy dla dostawcy
                        </button>
                      </div>
                    )}

                    {/* MATRYCA POŁĄCZEŃ POZYCJI WZ ↔ FAKTURA (z filtrami dla Biura) */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <FileSpreadsheet className="h-4 w-4 text-blue-700" />
                          <span>Jak się sparowały pozycje: Faktura ↔ WZ ({filteredMatches.length} / {runResult.lineMatches.length})</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'ALL', label: `Wszystkie (${runResult.lineMatches.length})` },
                              { id: 'PROBLEMS', label: `🚨 Problemy (${unmatchedLines.length})` },
                              { id: 'MATCHED', label: `✅ Sparowane (${matchedOkCount})` },
                              { id: 'DISCOUNT', label: `🏷️ Z rabatem (${discountCount})` },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setMatchFilter(f.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                matchFilter === f.id
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50/70 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                              <th className="p-2.5">Pozycja na Fakturze</th>
                              <th className="p-2.5">Powiązane WZ (co się spięło)</th>
                              <th className="p-2.5 text-right">Ilość FV / WZ</th>
                              <th className="p-2.5 text-right">Matematyka (WZ → FV)</th>
                              <th className="p-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredMatches.map((m) => {
                              const pill = statusPill(m.status);
                              const isExp = Boolean(expandedRows[m.id]);
                              const isProblemRow =
                                m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
                                m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                                m.status === 'QTY_MISMATCH';
                              return (
                                <React.Fragment key={m.id}>
                                  <tr
                                    onClick={() => {
                                      setExpandedRows((prev) => ({ ...prev, [m.id]: !prev[m.id] }));
                                      setPinnedLeftDocId(m.invoiceDocumentId);
                                      setHighlightInvLp(m.invoiceLineLp);
                                      if (m.wzSources[0]) {
                                        setPinnedRightDocId(m.wzSources[0].wzDocumentId);
                                        setHighlightWzLp(m.wzSources[0].wzLineLp);
                                      }
                                    }}
                                    className={`cursor-pointer ${
                                      isProblemRow
                                        ? 'bg-rose-50/40 hover:bg-rose-50/80'
                                        : 'hover:bg-blue-50/40'
                                    }`}
                                  >
                                    <td className="p-2.5">
                                      <div className="flex items-start gap-1.5">
                                        {isExp ? (
                                          <ChevronDown className="h-3.5 w-3.5 mt-0.5 text-slate-400 shrink-0" />
                                        ) : (
                                          <ChevronRight className="h-3.5 w-3.5 mt-0.5 text-slate-400 shrink-0" />
                                        )}
                                        <div>
                                          <div className="font-bold text-slate-900">
                                            {m.invoiceProductName}
                                          </div>
                                          <div className="text-[10px] font-mono text-slate-500">
                                            {m.invoiceNumber} · Lp {m.invoiceLineLp}
                                            {m.invoiceCode ? ` · Kod ${m.invoiceCode}` : ''}
                                            {m.invoiceUnitNetPrice !== null
                                              ? ` · ${m.invoiceQuantity} ${m.invoiceUnit} × ${fmtPln(m.invoiceUnitNetPrice)}`
                                              : ''}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="p-2.5">
                                      {m.wzSources.length === 0 ? (
                                        <span className="text-[11px] text-rose-700 font-semibold italic">
                                          Brak powiązanej WZ
                                        </span>
                                      ) : (
                                        <div className="flex flex-wrap gap-1">
                                          {m.wzSources.map((s, idx) => (
                                            <span
                                              key={`${s.wzDocumentId}-${s.wzLineLp}-${idx}`}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[10px] font-bold text-blue-900"
                                            >
                                              <span>{s.wzNumber}</span>
                                              <ArrowRight className="h-2.5 w-2.5 text-blue-400" />
                                              <span>
                                                {s.wzQuantityAllocated} {s.wzUnit} × {fmtPln(s.wzUnitNetPrice)}
                                              </span>
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-2.5 text-right font-mono whitespace-nowrap">
                                      {m.invoiceQuantity} {m.invoiceUnit} / {m.matchedQuantityTotal}
                                    </td>
                                    <td className="p-2.5 text-right font-mono whitespace-nowrap">
                                      <div>
                                        <span className="text-slate-500">{fmtPln(m.wzTotalNetMatched)}</span>
                                        {' → '}
                                        <strong className="text-slate-900">{fmtPln(m.invoiceNetValue)}</strong>
                                      </div>
                                      {m.discountNetPln !== null && Math.abs(m.discountNetPln) > 0.01 ? (
                                        <div
                                          className={`text-[10px] font-bold ${
                                            m.discountNetPln > 0 ? 'text-teal-700' : 'text-rose-700'
                                          }`}
                                        >
                                          {m.discountNetPln > 0
                                            ? `Rabat −${m.discountNetPln.toFixed(2)} zł (${m.discountPct?.toFixed(1)}%)`
                                            : `Drożej +${Math.abs(m.discountNetPln).toFixed(2)} zł`}
                                        </div>
                                      ) : m.wzSources.length > 0 ? (
                                        <div className="text-[10px] text-emerald-700 font-semibold">
                                          Różnica: 0,00 zł
                                        </div>
                                      ) : null}
                                    </td>
                                    <td className="p-2.5 whitespace-nowrap">
                                      <span
                                        className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${pill.cls}`}
                                      >
                                        {pill.label}
                                      </span>
                                    </td>
                                  </tr>
                                  {isExp && (
                                    <tr className="bg-slate-50/80">
                                      <td colSpan={5} className="px-6 py-2.5 text-[11px] text-slate-700 space-y-1">
                                        <div>
                                          <strong>Wyjaśnienie ({m.matchMethod}):</strong> {m.explanationPl}
                                        </div>
                                        {m.wzSources.length > 0 && (
                                          <div className="flex flex-wrap gap-2 pt-1">
                                            {m.wzSources.map((s, idx) => (
                                              <button
                                                key={`btn-${s.wzDocumentId}-${idx}`}
                                                type="button"
                                                onClick={() => {
                                                  setPinnedRightDocId(s.wzDocumentId);
                                                  setHighlightWzLp(s.wzLineLp);
                                                  setActiveSubTab('DESK');
                                                }}
                                                className="px-2 py-1 rounded bg-white border border-slate-300 hover:border-blue-500 text-[10px] font-bold text-slate-800 cursor-pointer"
                                              >
                                                📦 Podgląd {s.wzNumber} (Lp {s.wzLineLp}: {s.wzProductName} · {fmtPln(s.wzUnitNetPrice)})
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Otwarte resztki WZ (Rollover na kolejną fakturę) */}
                    {runResult.openWzRemainders.length > 0 && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                        <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-amber-700" />
                          <span>
                            Niezafakturowane / otwarte pozycje WZ (przejdą na kolejną fakturę: {runResult.openWzRemainders.length})
                          </span>
                        </div>
                        <div className="divide-y divide-amber-200/70 bg-white rounded-xl border border-amber-200">
                          {runResult.openWzRemainders.map((r, idx) => (
                            <div
                              key={`${r.wzDocumentId}-${r.wzLineLp}-${idx}`}
                              onClick={() => {
                                setPinnedRightDocId(r.wzDocumentId);
                                setHighlightWzLp(r.wzLineLp);
                                setActiveSubTab('DESK');
                              }}
                              className="px-3 py-2 text-xs flex items-center justify-between gap-3 hover:bg-amber-50 cursor-pointer"
                            >
                              <div>
                                <span className="font-mono font-bold text-slate-900">{r.wzNumber}</span>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="font-semibold text-slate-800">{r.productName}</span>
                              </div>
                              <div className="font-mono text-amber-900 font-bold whitespace-nowrap">
                                Zostało: {r.remainingQuantity} / {r.originalQuantity} {r.unit} ({fmtPln(r.remainingNetValue)})
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* AKCEPTACJA BIURA (MONIKA) — WIRTUALNA PIECZĄTKA I PRZEKAZANIE DO DYREKTORA → PREZESA */}
                    {liveReportRecord && (
                      <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              <span>Akceptacja Biura i przekazanie do Dyrektora → Prezesa</span>
                            </h4>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Zapisuje pełny, skategoryzowany raport JSON (<span className="font-mono">{liveReportRecord.id}</span>) w bazie z wirtualną pieczątką Biura, gotowy do podpisu w pulpicie Akceptacji Rozliczeń i do AI Raportu dla Szefa.
                            </p>
                          </div>
                          {/* Podgląd wirtualnej pieczątki */}
                          <div className="rounded-xl border-2 border-dashed border-emerald-600/70 bg-white/90 px-3.5 py-2 text-[10px] font-mono text-emerald-900">
                            <div className="font-black uppercase tracking-wider text-emerald-700">
                              ✓ PIECZĄTKA BIURA (PODGLĄD)
                            </div>
                            <div>Osoba: {activeOperator.name}</div>
                            <div>Obieg: Biuro ✓ → Dyrektor ⏳ → Prezes ⏳</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <label className="font-bold text-emerald-900">Miesiąc rozliczenia:</label>
                          <input
                            type="month"
                            value={settlementMonthKey}
                            onChange={(e) => setSettlementMonthKey(e.target.value)}
                            className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-mono font-bold text-slate-800"
                          />
                          {selectedRecipient && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 border border-indigo-300 px-2.5 py-0.5 font-bold text-indigo-900">
                              Odbiorca: {selectedRecipient.displayName} ({selectedRecipient.roleName})
                              <button
                                type="button"
                                onClick={() => setSelectedRecipient(null)}
                                className="ml-1 cursor-pointer hover:text-rose-700"
                              >
                                ×
                              </button>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                          <input
                            type="text"
                            value={biuroNote}
                            onChange={(e) => setBiuroNote(e.target.value)}
                            placeholder="Opcjonalna uwaga Biura dla Dyrektora / Prezesa (np. „Rabat 6% zgodny z umową, WZ nr 1646 przechodzi na grudzień”)..."
                            className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setSendPickerOpen((v) => !v);
                              void loadRecipients();
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 px-4 py-2.5 text-xs font-bold text-indigo-900 cursor-pointer shrink-0"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {selectedRecipient
                                ? 'Zmień odbiorcę'
                                : 'Wybierz odbiorcę (Wyślij do...)'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isApproving}
                            onClick={() => void handleApproveCurrentRun()}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-black text-white shadow-sm cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {isApproving
                                ? 'Zapisywanie raportu i pieczątki...'
                                : selectedRecipient
                                  ? `✅ Akceptuj i wyślij do: ${selectedRecipient.displayName}`
                                  : '✅ Akceptuj rozliczenie (Pieczątka Biura) i wyślij do Dyrektora'}
                            </span>
                          </button>
                        </div>

                        {sendPickerOpen && (
                          <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2.5">
                            <div className="text-[11px] font-semibold text-indigo-900 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5">
                              ℹ️ Po wysłaniu rozliczenie zobaczy <b>wybrana osoba</b> w swoim Messengerze i panelu akceptacji oraz <b>Szef / Prezes</b> w swoim podglądzie zarządczym.
                            </div>
                            {loadingRecipients ? (
                              <div className="text-xs text-slate-500 py-3 text-center">
                                Ładowanie listy użytkowników PESAM...
                              </div>
                            ) : (
                              <PesamUserPicker
                                users={recipientUsers}
                                selectedUid={selectedRecipient?.uid ?? null}
                                onSelectUser={(u) => setSelectedRecipient(u)}
                                title="Wybierz osobę, do której chcesz wysłać rozliczenie"
                                actionLabel="Wybierz"
                              />
                            )}
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={sendEmailToo}
                                onChange={(e) => setSendEmailToo(e.target.checked)}
                              />
                              <span>Wyślij też powiadomienie e-mail do wybranego odbiorcy (opcjonalnie)</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                  );
                })()}

                {/* ZAKŁADKA 4: ŚLAD TECHNICZNY WYKONANIA */}
                {activeSubTab === 'TRACE' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    {!runResult ? (
                      <div className="text-xs text-slate-500 text-center py-6">
                        Uruchom rozliczenie, aby zobaczyć krok po kroku ślad silnika JS i Flash-Lite.
                      </div>
                    ) : (
                      <>
                        <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-blue-600" />
                          <span>Ślad techniczny wykonania ({runResult.executorModel})</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          {runResult.trace.map((step) => (
                            <div
                              key={step.stepNo}
                              className={`rounded-xl border p-2.5 text-[11px] ${
                                step.status === 'warning'
                                  ? 'bg-amber-50/70 border-amber-200'
                                  : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold text-slate-800">
                                <span>
                                  {step.stepNo}. {step.title}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500">
                                  {step.durationMs}ms
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-blue-700 mt-0.5">
                                {step.engine} · {step.functionName}
                              </div>
                              <div className="text-slate-600 mt-1">{step.detail}</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* ZAKŁADKA 2: WIELODOKUMENTOWE BIURKO PORÓWNAWCZE (Powiększalne + scroll zoom + pełny ekran) */}
                {activeSubTab === 'DESK' && (
                  <div
                    className={
                      splitDeskExpanded
                        ? 'fixed inset-3 z-40 rounded-2xl border border-slate-300 bg-white shadow-2xl p-4 flex flex-col space-y-3 overflow-hidden'
                        : 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <Columns2 className="h-4 w-4 text-blue-700" />
                        <span>Biurko Wielodokumentowe — szybkie przełączanie Faktur i WZ</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeSupplier.openInvoices.map((inv) => (
                          <button
                            key={inv.meta.documentId}
                            type="button"
                            onClick={() => setPinnedLeftDocId(inv.meta.documentId)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                              pinnedLeftDocId === inv.meta.documentId
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                            }`}
                          >
                            🧾 {inv.dokument.numer}
                          </button>
                        ))}
                        {activeSupplier.allDocs.filter(isWzDoc).map((wz) => (
                          <button
                            key={wz.meta.documentId}
                            type="button"
                            onClick={() => setPinnedRightDocId(wz.meta.documentId)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                              pinnedRightDocId === wz.meta.documentId
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-slate-50 text-slate-800 border-slate-200'
                            }`}
                          >
                            📦 {wz.dokument.numer}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setSplitDeskExpanded((v) => !v)}
                          title={splitDeskExpanded ? 'Zwiń biurko' : 'Powiększ biurko na cały ekran'}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-300 bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                        >
                          {splitDeskExpanded ? (
                            <>
                              <Minimize2 className="h-3.5 w-3.5" />
                              <span>Zwiń</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="h-3.5 w-3.5" />
                              <span>Powiększ biurko</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-h-0">
                      <DocumentQuickPreviewPane
                        doc={pinnedLeftDocId ? docById.get(pinnedLeftDocId) || null : null}
                        roleLabel="FAKTURA"
                        highlightLp={highlightInvLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={onOpenOriginalModal}
                        tall={splitDeskExpanded}
                      />
                      <DocumentQuickPreviewPane
                        doc={pinnedRightDocId ? docById.get(pinnedRightDocId) || null : null}
                        roleLabel="DOKUMENT WZ"
                        highlightLp={highlightWzLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={onOpenOriginalModal}
                        tall={splitDeskExpanded}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
      </>
      )}

      {/* Modal: Podgląd skategoryzowanego JSON-a rozliczenia */}
      {reportJsonModalOpen && (liveReportRecord || lastSavedReport) && (() => {
        const activeRep = liveReportRecord || lastSavedReport!;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
            onClick={() => setReportJsonModalOpen(false)}
          >
            <div
              className="w-full max-w-3xl max-h-[86vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-black flex items-center gap-2">
                    <Code2 className="h-4 w-4 text-indigo-300" />
                    <span>Skategoryzowany JSON Rozliczenia ({activeRep.id})</span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Format: {activeRep.formatVersion} · Gotowy dla modeli AI i Pulpitu Akceptacji (Biuro → Dyrektor → Prezes)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadReportJson(activeRep)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Pobierz JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportJsonModalOpen(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 bg-slate-950">
                <pre className="text-[11px] font-mono text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {JSON.stringify(activeRep, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Podgląd pracy Mózgu AI na żywo (narzędzia, kontekst JSON, modele, czasy) */}
      {brainModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setBrainModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header modalu */}
            <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Brain
                    className={`h-5 w-5 text-purple-300 shrink-0 ${
                      brainSessionStatus === 'running' ? 'animate-pulse' : ''
                    }`}
                  />
                  <h3 className="text-sm font-black tracking-tight truncate">
                    {brainSessionTitle || 'Podgląd pracy Mózgu AI'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                      brainSessionStatus === 'running'
                        ? 'bg-purple-500/30 text-purple-100 border border-purple-400/40'
                        : brainSessionStatus === 'done'
                          ? 'bg-emerald-500/30 text-emerald-100 border border-emerald-400/40'
                          : brainSessionStatus === 'error'
                            ? 'bg-rose-500/30 text-rose-100 border border-rose-400/40'
                            : 'bg-slate-500/30 text-slate-200'
                    }`}
                  >
                    {brainSessionStatus === 'running'
                      ? 'Pracuje na żywo'
                      : brainSessionStatus === 'done'
                        ? 'Zakończono'
                        : brainSessionStatus === 'error'
                          ? 'Błąd'
                          : 'Gotowy'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 truncate">
                  {brainSessionSubtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-mono text-slate-100">
                  <Clock className="h-3 w-3 text-purple-300" />
                  {(brainElapsedMs / 1000).toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={() => setBrainModalOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="Zamknij / Zminimalizuj"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Lista kroków i narzędzi na żywo */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70">
              {brainSteps.map((step, index) => {
                const isPayloadOpen = Boolean(expandedBrainPayloads[step.id]);
                const hasPayload = step.payload !== undefined && step.payload !== null;
                const catMeta =
                  step.category === 'DATA'
                    ? {
                        label: 'KONTEKST / DANE',
                        icon: <Database className="h-3.5 w-3.5" />,
                        cls: 'bg-sky-50 text-sky-800 border-sky-200',
                      }
                    : step.category === 'TOOL'
                      ? {
                          label: 'NARZĘDZIE',
                          icon: <Wrench className="h-3.5 w-3.5" />,
                          cls: 'bg-amber-50 text-amber-800 border-amber-200',
                        }
                      : step.category === 'JS_ENGINE'
                        ? {
                            label: 'SILNIK JS (0 zł)',
                            icon: <Cpu className="h-3.5 w-3.5" />,
                            cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          }
                        : step.category === 'SCHEMA'
                          ? {
                              label: 'SCHEMAT',
                              icon: <Code2 className="h-3.5 w-3.5" />,
                              cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                            }
                          : {
                              label: 'MODEL AI',
                              icon: <Sparkles className="h-3.5 w-3.5" />,
                              cls: 'bg-purple-50 text-purple-800 border-purple-200',
                            };

                return (
                  <div
                    key={step.id}
                    className={`rounded-xl border bg-white p-3.5 shadow-xs transition-all ${
                      step.status === 'running'
                        ? 'border-purple-300 ring-2 ring-purple-100'
                        : step.status === 'error'
                          ? 'border-rose-300 bg-rose-50/30'
                          : step.status === 'warning'
                            ? 'border-amber-300 bg-amber-50/20'
                            : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {step.status === 'running' ? (
                          <Loader2 className="h-4 w-4 text-purple-600 animate-spin" />
                        ) : step.status === 'done' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : step.status === 'warning' ? (
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-rose-600" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            #{index + 1}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${catMeta.cls}`}
                          >
                            {catMeta.icon}
                            <span>{catMeta.label}</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                            {step.tool}
                          </span>
                          {step.model && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-mono text-[10px] font-semibold">
                              {step.model}
                            </span>
                          )}
                          {typeof step.durationMs === 'number' && (
                            <span className="ml-auto text-[10px] font-mono text-slate-500">
                              {step.durationMs >= 1000
                                ? `${(step.durationMs / 1000).toFixed(2)} s`
                                : `${step.durationMs} ms`}
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-900">{step.title}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          {step.detail}
                        </p>

                        {hasPayload && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedBrainPayloads((prev) => ({
                                  ...prev,
                                  [step.id]: !prev[step.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                            >
                              {isPayloadOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isPayloadOpen
                                  ? 'Ukryj podgląd JSON (co widzi mózg)'
                                  : 'Pokaż podgląd JSON (co widzi / pobrał mózg)'}
                              </span>
                            </button>
                            {isPayloadOpen && (
                              <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg bg-slate-950 text-slate-100 p-3 text-[10px] font-mono leading-relaxed border border-slate-800">
                                {JSON.stringify(step.payload, null, 2)}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {brainSessionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                  ❌ {brainSessionError}
                </div>
              )}
            </div>

            {/* Stopka modalu */}
            <div className="px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {brainSessionStatus === 'running'
                  ? 'Możesz zminimalizować okno — analiza dalej działa w tle i możesz tu wrócić przyciskiem „Mózg pracuje”.'
                  : 'Wszystkie kroki zapisane w historii tej sesji — możesz przejrzeć JSON w każdym etapie.'}
              </span>
              <button
                type="button"
                onClick={() => setBrainModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {brainSessionStatus === 'running' ? 'Zminimalizuj' : 'Zamknij i zobacz wynik'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
