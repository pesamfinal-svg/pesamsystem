'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Save,
  Scale,
  Send,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { SettlementApprovalsWorkspace } from './SettlementApprovalsWorkspace';
import { SettlementDiscoveryModal } from './SettlementDiscoveryModal';
import { SiteSettlementWizardModal } from './SiteSettlementWizardModal';
import { ReportSettlementDeskTab, SettlementStapledDesk } from './SettlementStapledDesk';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import { PesamUserPicker } from './PesamUserPicker';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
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
  inferCommercialSubtypeLabel,
  isSettlementCommercialDoc,
  isSettlementInvoiceDoc,
  isSettlementWzDoc,
  probeSupplierDocumentLandscape,
} from '@/lib/fintable/settlementEngine';
import type {
  ConstructionSite,
  ContractorTemplate,
  IncomingDocumentRecord,
  OperatorProfile,
  SettlementAuditExplanation,
  PesamOsUserSummary,
  SettlementChatMessage,
  SettlementLearnedAlias,
  SettlementLineMatch,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementRunResult,
  SettlementSchema,
  GeneratedExecutiveReport,
  SettlementSemanticPairHint,
} from '@/lib/fintable/types';

interface SiteSettlementWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  settlementSchemas: SettlementSchema[];
  templates?: ContractorTemplate[];
  contextDocuments?: ContextDocumentRecord[];
  activeOperator: OperatorProfile;
  initialSiteName?: string | null;
  getAuthToken: () => Promise<string | null>;
  onSaveSchema: (schema: SettlementSchema) => void;
  onDeleteSchema?: (schemaId: string) => void;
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

const isInvoiceDoc = isSettlementInvoiceDoc;
const isWzDoc = isSettlementWzDoc;
const isCommercialDoc = isSettlementCommercialDoc;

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
      return { label: '❌ Brak pokrycia', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
    case 'TRANSPORT_OR_PALLET':
      return { label: '🚚 Transport / Paleta', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
}

export function DocumentQuickPreviewPane({
  doc,
  roleLabel,
  highlightLp,
  highlightLps,
  onSelectLine,
  getAuthToken,
  onOpenFullModal,
  tall = false,
}: {
  doc: IncomingDocumentRecord | null;
  roleLabel: string;
  highlightLp?: number | null;
  highlightLps?: number[];
  onSelectLine?: (lp: number) => void;
  getAuthToken: () => Promise<string | null>;
  onOpenFullModal: (rec: IncomingDocumentRecord) => void;
  tall?: boolean;
}) {
  const [tab, setTab] = useState<'scan' | 'json'>('json');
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
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col ${tall ? 'h-[calc(100vh-175px)] min-h-[520px]' : 'h-[520px]'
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
            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${tab === 'scan' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
          >
            Skan
          </button>
          <button
            type="button"
            onClick={() => setTab('json')}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${tab === 'json' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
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
        className={`flex-1 overflow-auto bg-slate-50 p-2 ${tab === 'scan' && zoom > 100 ? (isPanning ? 'cursor-grabbing select-none' : 'cursor-grab') : ''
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
              {lines.map((l) => {
                const isActive = highlightLp === l.lp;
                const isPaired = Boolean(highlightLps && highlightLps.includes(l.lp));
                return (
                  <tr
                    key={`${doc.meta.documentId}-${l.lp}`}
                    onClick={() => onSelectLine?.(l.lp)}
                    className={`${onSelectLine ? 'cursor-pointer hover:bg-blue-50/70' : ''} transition-colors ${isActive
                      ? 'bg-blue-100/90 ring-1 ring-inset ring-blue-400 font-bold'
                      : isPaired
                        ? 'bg-emerald-50 border-l-4 border-l-emerald-500 font-semibold'
                        : ''
                      }`}
                  >
                    <td className="p-1.5 font-mono text-slate-500 whitespace-nowrap">
                      {isPaired && (
                        <span
                          className={`inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle ${isActive ? 'bg-blue-600' : 'bg-emerald-500'
                            }`}
                        />
                      )}
                      {l.lp}
                    </td>
                    <td className="p-1.5 text-slate-900">{l.productName}</td>
                    <td className="p-1.5 text-right font-mono">
                      {l.quantity} {l.unit}
                    </td>
                    <td className="p-1.5 text-right font-mono">{fmtPln(l.unitNetPrice)}</td>
                    <td className="p-1.5 text-right font-mono">{fmtPln(l.netValue)}</td>
                  </tr>
                );
              })}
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
  templates = [],
  contextDocuments,
  activeOperator,
  initialSiteName,
  getAuthToken,
  onSaveSchema,
  onDeleteSchema,
  onApproveSettlement,
  onSyncFromFirestore,
  onOpenOriginalModal,
  isSyncingFirestore = false,
}) => {
  const [fallbackContextDocs, setFallbackContextDocs] = useState<ContextDocumentRecord[]>([]);
  const [discoveryModalMode, setDiscoveryModalMode] = useState<
    'DESIGN_SCHEMA' | 'EXTEND_NEW_STREAM' | null
  >(null);
  const dismissedDiscoveryKeysRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (contextDocuments && contextDocuments.length > 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/context-documents', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json().catch(() => null)) as {
          documents?: ContextDocumentRecord[];
          contextDocuments?: ContextDocumentRecord[];
        } | null;
        const list = json?.documents ?? json?.contextDocuments ?? [];
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setFallbackContextDocs(list);
        }
      } catch {
        // fail-soft
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contextDocuments, getAuthToken]);

  const effectiveContextDocs = useMemo(
    () => (contextDocuments && contextDocuments.length > 0 ? contextDocuments : fallbackContextDocs),
    [contextDocuments, fallbackContextDocs]
  );

  // Build site buckets from records + registered sites + context docs
  const siteBuckets = useMemo(() => {
    const map = new Map<
      string,
      {
        siteName: string;
        openWzCount: number;
        openInvCount: number;
        openCommercialCount: number;
        contractsCount: number;
        settledCount: number;
        wzNet: number;
        invNet: number;
        docs: IncomingDocumentRecord[];
        contractDocs: ContextDocumentRecord[];
      }
    >();

    for (const site of constructionSites) {
      map.set(site.name, {
        siteName: site.name,
        openWzCount: 0,
        openInvCount: 0,
        openCommercialCount: 0,
        contractsCount: 0,
        settledCount: 0,
        wzNet: 0,
        invNet: 0,
        docs: [],
        contractDocs: [],
      });
    }

    for (const rec of records) {
      const sName = extractSiteLabel(rec);
      const cur = map.get(sName) ?? {
        siteName: sName,
        openWzCount: 0,
        openInvCount: 0,
        openCommercialCount: 0,
        contractsCount: 0,
        settledCount: 0,
        wzNet: 0,
        invNet: 0,
        docs: [],
        contractDocs: [],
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
      } else if (isCommercialDoc(rec)) {
        if (!isSettled) cur.openCommercialCount += 1;
      }
      map.set(sName, cur);
    }

    for (const ctx of effectiveContextDocs) {
      const ctxSite = ctx.budowa?.przypisanaBudowa?.trim();
      if (!ctxSite) continue;
      const ctxLower = ctxSite.toLowerCase();
      let bucket = map.get(ctxSite);
      if (!bucket) {
        for (const b of map.values()) {
          if (b.siteName.trim().toLowerCase() === ctxLower) {
            bucket = b;
            break;
          }
        }
      }
      if (!bucket) {
        // Budowa, na której są na razie tylko umowy / protokoły (bez FV i WZ)
        bucket = {
          siteName: ctxSite,
          openWzCount: 0,
          openInvCount: 0,
          openCommercialCount: 0,
          contractsCount: 0,
          settledCount: 0,
          wzNet: 0,
          invNet: 0,
          docs: [],
          contractDocs: [],
        };
        map.set(ctxSite, bucket);
      }
      bucket.contractDocs.push(ctx);
      bucket.contractsCount += 1;
    }

    return Array.from(map.values())
      .filter((b) => b.docs.length > 0 || b.contractDocs.length > 0)
      .sort(
        (a, b) =>
          b.openInvCount +
          b.openWzCount +
          b.openCommercialCount +
          b.contractsCount -
          (a.openInvCount + a.openWzCount + a.openCommercialCount + a.contractsCount)
      );
  }, [records, constructionSites, effectiveContextDocs]);

  const [selectedSiteName, setSelectedSiteName] = useState<string>(
    initialSiteName || siteBuckets[0]?.siteName || ''
  );
  const [siteWizardOpen, setSiteWizardOpen] = useState(false);
  const [auditExplanations, setAuditExplanations] = useState<SettlementAuditExplanation[]>([]);
  const [openReportWizardSignal, setOpenReportWizardSignal] = useState(0);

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

  const [savedSiteReports, setSavedSiteReports] = useState<SettlementReportRecord[]>([]);
  const [savedExecutiveReports, setSavedExecutiveReports] = useState<GeneratedExecutiveReport[]>([]);
  const [loadingSavedReports, setLoadingSavedReports] = useState(false);
  const [activeSavedPackageId, setActiveSavedPackageId] = useState<string | null>(null);
  const [activeSavedTabReportId, setActiveSavedTabReportId] = useState<string | null>(null);
  const [savedReportFocusPrompt, setSavedReportFocusPrompt] = useState('');
  const [savedPkgSignConfirmed, setSavedPkgSignConfirmed] = useState(false);
  const [savedPkgRecipientUid, setSavedPkgRecipientUid] = useState('');
  const [savedPkgSending, setSavedPkgSending] = useState(false);

  const fetchSavedSiteReports = useCallback(async () => {
    if (!activeSiteBucket?.siteName) {
      setSavedSiteReports([]);
      setSavedExecutiveReports([]);
      return;
    }
    setLoadingSavedReports(true);
    try {
      const token = await getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
      const [res, execRes] = await Promise.all([
        fetch('/api/fintable/os/settlement-reports', { headers }),
        fetch('/api/fintable/os/report-agent', { headers }).catch(() => null),
      ]);
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        reports?: SettlementReportRecord[];
      } | null;
      if (res.ok && json?.success && Array.isArray(json.reports)) {
        const targetNorm = activeSiteBucket.siteName.trim().toLowerCase();
        setSavedSiteReports(
          json.reports.filter(
            (r) => String(r.meta?.siteName || '').trim().toLowerCase() === targetNorm
          )
        );
      }
      if (execRes && execRes.ok) {
        const execJson = (await execRes.json().catch(() => null)) as {
          success?: boolean;
          reports?: GeneratedExecutiveReport[];
        } | null;
        if (execJson?.success && Array.isArray(execJson.reports)) {
          setSavedExecutiveReports(execJson.reports);
        }
      }
    } catch {
      // ignore fail-soft
    } finally {
      setLoadingSavedReports(false);
    }
  }, [activeSiteBucket?.siteName, getAuthToken]);

  useEffect(() => {
    void fetchSavedSiteReports();
  }, [fetchSavedSiteReports]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => void fetchSavedSiteReports();
    window.addEventListener('pesam-acceptances-updated', handler);
    return () => window.removeEventListener('pesam-acceptances-updated', handler);
  }, [fetchSavedSiteReports]);

  const savedPackages = useMemo(() => {
    const map = new Map<
      string,
      {
        packageId: string;
        siteName: string;
        monthKey: string;
        isDraft: boolean;
        executiveReport: GeneratedExecutiveReport | null;
        reports: SettlementReportRecord[];
        totalInvoiceNet: number;
        totalInvoiceCount: number;
        totalWzCount: number;
      }
    >();
    for (const rep of savedSiteReports) {
      const pkgKey = rep.meta?.siteBatchId || rep.id;
      const isDraftRep =
        rep.obiegAkceptacji?.etap === 'ROBOCZE' ||
        (rep.obiegAkceptacji?.pieczatki?.length ?? 0) === 0;
      const existing = map.get(pkgKey);
      if (existing) {
        existing.reports.push(rep);
        existing.isDraft = existing.isDraft || isDraftRep;
        existing.totalInvoiceNet += rep.bilans?.sumaFakturNetto ?? 0;
        existing.totalInvoiceCount += rep.meta?.invoiceIds?.length ?? 0;
        existing.totalWzCount += rep.meta?.wzIdsMatched?.length ?? 0;
      } else {
        map.set(pkgKey, {
          packageId: pkgKey,
          siteName: rep.meta?.siteName || activeSiteBucket?.siteName || '',
          monthKey: rep.meta?.monthKey || '—',
          isDraft: isDraftRep,
          executiveReport: null,
          reports: [rep],
          totalInvoiceNet: rep.bilans?.sumaFakturNetto ?? 0,
          totalInvoiceCount: rep.meta?.invoiceIds?.length ?? 0,
          totalWzCount: rep.meta?.wzIdsMatched?.length ?? 0,
        });
      }
    }
    const list = Array.from(map.values());
    for (const pkg of list) {
      const pkgIds = new Set(pkg.reports.map((r) => r.id));
      pkg.executiveReport =
        savedExecutiveReports.find((er) =>
          (er.reportIds ?? []).some((id) => pkgIds.has(id))
        ) ?? null;
    }
    return list;
  }, [savedSiteReports, savedExecutiveReports, activeSiteBucket?.siteName]);

  const getSupplierSavedPackage = useCallback(
    (supplierNip: string, supplierName: string) => {
      const nipNorm = normalizeNip(supplierNip);
      const nameNorm = supplierName.trim().toLowerCase();
      const matching = savedPackages.filter((pkg) =>
        pkg.reports.some((r) => {
          const rNip = normalizeNip(r.meta?.supplierNip || '');
          const rName = String(r.meta?.supplierName || '').trim().toLowerCase();
          return (nipNorm && rNip && rNip === nipNorm) || (nameNorm && rName === nameNorm);
        })
      );
      if (matching.length === 0) return null;
      return (
        matching.find((p) => p.isDraft && p.executiveReport) ??
        matching.find((p) => p.isDraft) ??
        matching[0]
      );
    },
    [savedPackages]
  );

  const activeSavedPackage = useMemo(
    () => savedPackages.find((p) => p.packageId === activeSavedPackageId) ?? null,
    [savedPackages, activeSavedPackageId]
  );

  const activeSavedTabReport = useMemo(() => {
    if (!activeSavedPackage) return null;
    return (
      activeSavedPackage.reports.find((r) => r.id === activeSavedTabReportId) ??
      activeSavedPackage.reports[0] ??
      null
    );
  }, [activeSavedPackage, activeSavedTabReportId]);

  const draftStagedDocIds = useMemo(() => {
    const set = new Set<string>();
    for (const pkg of savedPackages) {
      if (!pkg.isDraft) continue;
      for (const rep of pkg.reports) {
        for (const id of rep.meta?.invoiceIds ?? []) set.add(id);
        for (const id of rep.meta?.wzIdsMatched ?? []) set.add(id);
      }
    }
    return set;
  }, [savedPackages]);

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
        openCommercialDocs: IncomingDocumentRecord[];
        contractDocs: ContextDocumentRecord[];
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
        openCommercialDocs: [],
        contractDocs: [],
        allDocs: [],
      };
      cur.allDocs.push(rec);
      const isSettledOrStaged =
        rec.stanRozliczenia?.status === 'ROZLICZONA' ||
        draftStagedDocIds.has(rec.meta.documentId);
      if (!isSettledOrStaged && isInvoiceDoc(rec)) cur.openInvoices.push(rec);
      if (!isSettledOrStaged && isWzDoc(rec)) cur.openWzDocs.push(rec);
      if (!isSettledOrStaged && isCommercialDoc(rec)) cur.openCommercialDocs.push(rec);
      map.set(key, cur);
    }

    // Attach supplier contract/protocol docs (matching site or unassigned site with same NIP)
    for (const ctx of effectiveContextDocs) {
      const cNip = normalizeNip(ctx.dostawca?.nip || '');
      const ctxSite = (ctx.budowa?.przypisanaBudowa || '').trim().toLowerCase();
      const activeSiteLower = activeSiteBucket.siteName.trim().toLowerCase();
      if (ctxSite && ctxSite !== activeSiteLower) continue;
      let attached = false;
      for (const grp of map.values()) {
        const gNip = normalizeNip(grp.supplierNip);
        const sameNip = Boolean(cNip && gNip && cNip === gNip);
        const sameName =
          grp.supplierName.trim().toLowerCase() ===
          (ctx.dostawca?.nazwa || '').trim().toLowerCase();
        if (sameNip || sameName) {
          grp.contractDocs.push(ctx);
          attached = true;
        }
      }
      if (!attached && ctxSite) {
        // Podwykonawca z samą umową (jeszcze bez FV/WZ) — pokaż od razu na budowie
        const key = cNip || (ctx.dostawca?.nazwa || 'kontrahent').trim().toLowerCase();
        map.set(key, {
          supplierKey: key,
          supplierNip: cNip || ctx.dostawca?.nip || 'BRAK',
          supplierName: ctx.dostawca?.nazwa || 'Kontrahent',
          openInvoices: [],
          openWzDocs: [],
          openCommercialDocs: [],
          contractDocs: [ctx],
          allDocs: [],
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.openInvoices.length +
        b.openWzDocs.length +
        b.openCommercialDocs.length +
        b.contractDocs.length -
        (a.openInvoices.length + a.openWzDocs.length + a.openCommercialDocs.length + a.contractDocs.length)
    );
  }, [activeSiteBucket, effectiveContextDocs]);

  const [selectedSupplierKey, setSelectedSupplierKey] = useState<string>('');
  const [startedSupplierKeys, setStartedSupplierKeys] = useState<Set<string>>(() => new Set());
  const [askSiteOrSingleMode, setAskSiteOrSingleMode] = useState<'SCHEMA' | 'START' | null>(null);
  const [dismissedProtocolReminders, setDismissedProtocolReminders] = useState<Set<string>>(() => new Set());
  const [reportAgentModal, setReportAgentModal] = useState<{
    fullscreen: boolean;
    tab: 'report' | 'desk';
    status: 'running' | 'done' | 'error';
    siteName: string;
    supplierName: string;
    focusPrompt: string;
    settlementReport: SettlementReportRecord;
    settlementReports?: SettlementReportRecord[];
    activeDeskReportId?: string;
    report: GeneratedExecutiveReport | null;
    errorMsg: string | null;
    pendingSendPayload?: {
      siteName: string;
      monthKey: string;
      reports: SettlementReportRecord[];
      updatedDocuments: Array<{
        documentId: string;
        stanRozliczenia: IncomingDocumentRecord['stanRozliczenia'];
      }>;
      updatedContextDocs: Array<{
        documentId: string;
        protocolPolicy: NonNullable<ContextDocumentRecord['protocolPolicy']>;
      }>;
      updatedSchemas: SettlementSchema[];
      assignedToUid?: string;
      assignedToName?: string;
      assignedToRole?: string;
      assignedToEmail?: string;
      operatorName: string;
      note?: string;
    } | null;
    sentToDirector?: boolean;
    sendingNow?: boolean;
  } | null>(null);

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
  const [isSavingDraft, setIsSavingDraft] = useState(false);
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
  const [isEditingSchema, setIsEditingSchema] = useState(false);
  const [wizardDriftReason, setWizardDriftReason] = useState<string | null>(null);
  const [schemaMenuOpen, setSchemaMenuOpen] = useState(false);
  const [traceModalOpen, setTraceModalOpen] = useState(false);
  const lastAutoRunKeyRef = React.useRef<string>('');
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
    setIsEditingSchema(false);
    setWizardDriftReason(null);
    setSchemaMenuOpen(false);
    setPinnedLeftDocId(activeSupplier?.openInvoices[0]?.meta.documentId || null);
    setPinnedRightDocId(activeSupplier?.openWzDocs[0]?.meta.documentId || null);
  }, [activeSiteBucket?.siteName, activeSupplier?.supplierKey]);

  const docById = useMemo(() => {
    const m = new Map<string, IncomingDocumentRecord>();
    for (const r of records) m.set(r.meta.documentId, r);
    return m;
  }, [records]);

  const supplierTemplates = useMemo(() => {
    if (!activeSupplier || templates.length === 0) return [];
    const normNip = normalizeNip(activeSupplier.supplierNip);
    const lowName = activeSupplier.supplierName.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (normNip && normalizeNip(t.contractorNip) === normNip) ||
        (lowName && t.contractorName.trim().toLowerCase() === lowName)
    );
  }, [activeSupplier, templates]);

  const activeSupplierWzDocs = useMemo(
    () => (activeSupplier ? activeSupplier.allDocs.filter(isWzDoc) : []),
    [activeSupplier]
  );
  const activeSupplierCommercialDocs = useMemo(
    () => (activeSupplier ? activeSupplier.allDocs.filter(isCommercialDoc) : []),
    [activeSupplier]
  );
  const activeSupplierSupportingDocs = useMemo(
    () => [...activeSupplierWzDocs, ...activeSupplierCommercialDocs],
    [activeSupplierWzDocs, activeSupplierCommercialDocs]
  );

  const landscape = useMemo(
    () =>
      activeSiteBucket && activeSupplier
        ? probeSupplierDocumentLandscape({
          siteName: activeSiteBucket.siteName,
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          invoices: activeSupplier.openInvoices,
          wzDocs: activeSupplierWzDocs,
          commercialDocs: activeSupplierCommercialDocs,
          contractDocs: activeSupplier.contractDocs,
          supplierTemplates,
          existingSchema: activeSchema,
        })
        : null,
    [
      activeSiteBucket,
      activeSupplier,
      activeSupplierWzDocs,
      activeSupplierCommercialDocs,
      supplierTemplates,
      activeSchema,
    ]
  );

  const discoverySessionKey = useMemo(() => {
    if (!activeSiteBucket || !activeSupplier) return '';
    const openIds = [
      ...activeSupplier.openInvoices.map((d) => d.meta.documentId),
      ...activeSupplier.openWzDocs.map((d) => d.meta.documentId),
      ...activeSupplier.openCommercialDocs.map((d) => d.meta.documentId),
    ]
      .sort()
      .join(',');
    return `${activeSiteBucket.siteName}::${activeSupplier.supplierKey}::v${activeSchema?.version ?? 0}::${openIds}`;
  }, [activeSiteBucket, activeSupplier, activeSchema?.version]);

  // No auto-popup: show SettlementStapledDesk directly and let user open SettlementDiscoveryModal via banner button.

  const callExecuteWithFlash = async (
    schemaToUse: SettlementSchema,
    manualHints: SettlementSemanticPairHint[] = [],
    opts?: { silentModal?: boolean }
  ) => {
    if (!activeSiteBucket || !activeSupplier) return;
    setIsExecutingFlash(true);
    setErrorMsg(null);
    const wzList = activeSupplier.allDocs.filter(isWzDoc);
    const commercialList = activeSupplier.allDocs.filter(isCommercialDoc);
    if (!opts?.silentModal) {
      startBrainSession(
        'Wykonawca Rozliczeń — JS + Flash-Lite',
        `${activeSupplier.supplierName} · Budowa: ${activeSiteBucket.siteName}`,
        {
          id: 'client_prepare_exec',
          tool: 'prepare_request',
          category: 'DATA',
          title: 'Wysyłam paczkę dokumentów i schemat do silnika rozliczeń',
          detail: `Faktury: ${activeSupplier.openInvoices.length} · WZ: ${wzList.length} · Rezerwacje/Inne: ${commercialList.length} · Umowy: ${activeSupplier.contractDocs.length} · Schemat: ${schemaToUse.schemaName}`,
          status: 'done',
          timestampIso: new Date().toISOString(),
        }
      );
    }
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
          commercialDocs: commercialList,
          contractDocs: activeSupplier.contractDocs,
          supplierTemplates,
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
          commercialDocs: activeSupplier.allDocs.filter(isCommercialDoc),
          contractDocs: activeSupplier.contractDocs,
          supplierTemplates,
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
    setIsEditingSchema(false);
    setWizardDriftReason(null);
    setActiveSubTab('RESULTS');
    setNoticeMsg(
      `Zapisano schemat dla dostawcy ${schemaToSave.supplierName} (v${schemaToSave.version}) — spinam dokumenty na Stole Księgowej.`
    );
    setTimeout(() => setNoticeMsg(null), 4500);
    await callExecuteWithFlash(schemaToSave, [], { silentModal: true });
  };

  // Auto-run settlement when a supplier with a saved schema has open invoices (zero extra clicks!)
  useEffect(() => {
    if (
      workspaceView !== 'SETTLE' ||
      !activeSiteBucket ||
      !activeSupplier ||
      !activeSchema ||
      isEditingSchema ||
      isExecutingFlash ||
      activeSupplier.openInvoices.length === 0
    ) {
      return;
    }
    const invKey = activeSupplier.openInvoices
      .map((i) => i.meta.documentId)
      .sort()
      .join(',');
    const runKey = `${activeSiteBucket.siteName}::${activeSupplier.supplierKey}::${activeSchema.id}::v${activeSchema.version}::${invKey}`;
    if (lastAutoRunKeyRef.current === runKey) return;
    lastAutoRunKeyRef.current = runKey;
    void callExecuteWithFlash(activeSchema, [], { silentModal: true });
  }, [
    workspaceView,
    activeSiteBucket,
    activeSupplier,
    activeSchema,
    isEditingSchema,
    isExecutingFlash,
  ]);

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
      allSupplierWzDocs: activeSupplierSupportingDocs,
      biuroStamp: null,
      auditExplanations,
    });
  }, [runResult, activeSupplier, activeSchema, draftSchema, auditExplanations, activeSupplierSupportingDocs]);

  const handleSaveDraft = async () => {
    if (!liveReportRecord || !activeSupplier) return;
    setIsSavingDraft(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SAVE_DRAFT',
          draftReport: liveReportRecord,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Nie udało się zapisać rozliczenia roboczego.');
      }
      setNoticeMsg(
        `Zapisano roboczo (${settlementMonthKey}) w „Historia rozliczeń tej budowy” — bez wysyłki raportu i bez zamykania dokumentów.`
      );
      setTimeout(() => setNoticeMsg(null), 5000);
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu roboczego.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleApproveCurrentRun = async (reportFocusPrompt?: string) => {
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
        allSupplierWzDocs: activeSupplierSupportingDocs,
        monthKey: settlementMonthKey,
        routing,
        auditExplanations,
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

      // Live Agent Raportowiec (Brain -> JS tools -> Flash writer) with visible modal
      const effectiveFocusPrompt = selectedRecipient
        ? `Raport po rozliczeniu Biura dla odbiorcy: ${selectedRecipient.displayName} (${selectedRecipient.roleName || selectedRecipient.operatorRole || 'DYREKTOR'}). ${reportFocusPrompt || 'Podsumuj spięcie FV↔WZ, status podpisów oraz kluczowe wnioski operacyjne (jeśli brakuje danych, nie zmyślaj).'}`
        : `Raport po rozliczeniu Biura. ${reportFocusPrompt || 'Podsumuj spięcie FV↔WZ, status podpisów oraz kluczowe wnioski operacyjne (jeśli brakuje danych, nie zmyślaj).'}`;

      setReportAgentModal({
        fullscreen: false,
        tab: 'report',
        status: 'running',
        siteName: activeSiteBucket?.siteName || reportWithStamp.meta.siteName,
        supplierName: activeSupplier.supplierName,
        focusPrompt: effectiveFocusPrompt,
        settlementReport: reportWithStamp,
        report: null,
        errorMsg: null,
      });

      void (async () => {
        try {
          const token = await getAuthToken();
          const res = await fetch('/api/fintable/os/report-agent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              reportIds: [reportWithStamp.id],
              monthKey: settlementMonthKey,
              saveToHistory: true,
              adHocPrompt: effectiveFocusPrompt,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            report?: GeneratedExecutiveReport;
            error?: string;
          };
          if (!res.ok || !data.report) {
            setReportAgentModal((prev) =>
              prev
                ? {
                  ...prev,
                  status: 'error',
                  errorMsg: data.error || `Błąd serwera (${res.status})`,
                }
                : null
            );
            return;
          }
          setReportAgentModal((prev) =>
            prev
              ? {
                ...prev,
                status: 'done',
                report: data.report ?? null,
              }
              : null
          );
        } catch (err) {
          setReportAgentModal((prev) =>
            prev
              ? {
                ...prev,
                status: 'error',
                errorMsg: err instanceof Error ? err.message : 'Błąd połączenia z Agentem Raportowcem',
              }
              : null
          );
        }
      })();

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
      setAuditExplanations([]);
      setRunResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się zatwierdzić rozliczenia.');
    } finally {
      setIsApproving(false);
    }
  };

  const autoFitSheetCols = (rows: Array<Record<string, unknown>> | unknown[][], minW = 10, maxW = 48) => {
    if (rows.length === 0) return [];
    const widths: number[] = [];
    const isAoa = Array.isArray(rows[0]);
    if (isAoa) {
      for (const row of rows as unknown[][]) {
        row.forEach((cell, idx) => {
          const len = String(cell ?? '').length + 3;
          widths[idx] = Math.min(maxW, Math.max(minW, widths[idx] ?? minW, len));
        });
      }
    } else {
      const objRows = rows as Array<Record<string, unknown>>;
      const keys = Object.keys(objRows[0]);
      keys.forEach((k, idx) => {
        widths[idx] = Math.min(maxW, Math.max(minW, k.length + 3));
      });
      for (const r of objRows) {
        keys.forEach((k, idx) => {
          const len = String(r[k] ?? '').length + 3;
          widths[idx] = Math.min(maxW, Math.max(widths[idx] ?? minW, len));
        });
      }
    }
    return widths.map((wch) => ({ wch }));
  };

  const exportExcelReport = () => {
    if (!liveReportRecord) return;
    const wb = XLSX.utils.book_new();

    const lineRows = liveReportRecord.powiazaniaPozycji.map((m) => {
      const fvNet = m.invoiceNetValue ?? 0;
      const wzNet = m.wzTotalNetMatched ?? 0;
      const diff = Math.round((fvNet - wzNet) * 100) / 100;
      const confPct = Math.round((m.matchConfidence ?? 0) * 100);
      return {
        Faktura: m.invoiceNumber,
        'Lp FV': m.invoiceLineLp,
        'Pozycja na fakturze': m.invoiceProductName,
        'Ilość FV': m.invoiceQuantity,
        'J.m.': m.invoiceUnit,
        'Cena jedn. netto FV': m.invoiceUnitNetPrice ?? '',
        'Wartość netto FV (zł)': fvNet,
        'Podpięte WZ':
          m.wzSources
            .map((s) => `${s.wzNumber} (Lp ${s.wzLineLp}: ${s.wzQuantityAllocated} ${s.wzUnit})`)
            .join(' + ') || 'brak WZ',
        'Wartość netto WZ (zł)': wzNet,
        'Różnica FV − WZ (zł)': diff,
        'Pewność nazw (%)': confPct,
        Status: statusPill(m.status).label,
        Komentarz: m.explanationPl,
      };
    });
    const totalFvSheet = Math.round(lineRows.reduce((s, r) => s + Number(r['Wartość netto FV (zł)'] || 0), 0) * 100) / 100;
    const totalWzSheet = Math.round(lineRows.reduce((s, r) => s + Number(r['Wartość netto WZ (zł)'] || 0), 0) * 100) / 100;
    const totalDiffSheet = Math.round((totalFvSheet - totalWzSheet) * 100) / 100;
    lineRows.push({
      Faktura: 'RAZEM',
      'Lp FV': '' as unknown as number,
      'Pozycja na fakturze': `Łącznie ${liveReportRecord.powiazaniaPozycji.length} pozycji`,
      'Ilość FV': '' as unknown as number,
      'J.m.': '',
      'Cena jedn. netto FV': '',
      'Wartość netto FV (zł)': totalFvSheet,
      'Podpięte WZ': `${liveReportRecord.meta.wzNumbersMatched.length} WZ`,
      'Wartość netto WZ (zł)': totalWzSheet,
      'Różnica FV − WZ (zł)': totalDiffSheet,
      'Pewność nazw (%)': '' as unknown as number,
      Status: liveReportRecord.kategoryzacja.statusOgolny === 'GOTOWE' ? 'Zgodne' : 'Do sprawdzenia',
      Komentarz: '',
    });
    const wsLines = XLSX.utils.json_to_sheet(lineRows);
    wsLines['!cols'] = autoFitSheetCols(lineRows);
    XLSX.utils.book_append_sheet(wb, wsLines, 'Pozycje FV-WZ');

    const prettyDate = liveReportRecord.createdAtIso
      ? liveReportRecord.createdAtIso.slice(0, 16).replace('T', ' ')
      : '';
    const statusPl =
      liveReportRecord.kategoryzacja.statusOgolny === 'GOTOWE'
        ? 'Gotowe (zgodne)'
        : liveReportRecord.kategoryzacja.statusOgolny === 'CZESCIOWE'
          ? 'Częściowe'
          : 'Wymaga sprawdzenia';
    const summaryRows = [
      ['Raport Rozliczenia Budowy (WZ ↔ Faktura)', ''],
      ['Budowa', liveReportRecord.meta.siteName],
      ['Dostawca', `${liveReportRecord.meta.supplierName} (NIP: ${liveReportRecord.meta.supplierNip})`],
      ['Okres rozliczenia', liveReportRecord.meta.monthKey || prettyDate.slice(0, 7)],
      ['Data zestawienia', prettyDate],
      ['Status', statusPl],
      ['Faktury', liveReportRecord.meta.invoiceNumbers.join(', ')],
      ['Liczba podpiętych WZ', liveReportRecord.meta.wzNumbersMatched.length],
      ['Podpięte WZ', liveReportRecord.meta.wzNumbersMatched.join(', ') || 'brak'],
      ['Niepołączone WZ', liveReportRecord.meta.wzNumbersUnmatched.join(', ') || 'brak'],
      ['Suma Faktur netto (zł)', liveReportRecord.bilans.sumaFakturNetto],
      ['Suma podpiętych WZ netto (zł)', liveReportRecord.bilans.sumaSparowanychWzNetto],
      ['Zaoszczędzony rabat netto (zł)', liveReportRecord.bilans.zaoszczedzonyRabatNetto],
      ['Ocena', liveReportRecord.ocenaAi.podsumowaniePl],
      ['Rekomendacja', liveReportRecord.ocenaAi.rekomendacjaPl],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 32 }, { wch: 70 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Podsumowanie');

    const unmatchedRows = [
      ...liveReportRecord.pozostaleNiepolaczone.caleNiepolaczoneWz.map((w) => ({
        Typ: 'CAŁA NIEPOŁĄCZONA WZ',
        Dokument: w.wzNumber,
        Pozycja: `${w.itemCount} pozycji`,
        'Wartość netto (zł)': w.totalNet,
        'Ocena': w.ocenaAi,
      })),
      ...liveReportRecord.pozostaleNiepolaczone.pozostalePozycjeWz.map((r) => ({
        Typ: 'RESZTKA POZYCJI WZ',
        Dokument: r.wzNumber,
        Pozycja: `${r.productName} (zostało ${r.remainingQuantity}/${r.originalQuantity} ${r.unit})`,
        'Wartość netto (zł)': r.remainingNetValue ?? 0,
        'Ocena': 'Przejdzie na kolejną fakturę',
      })),
      ...liveReportRecord.pozostaleNiepolaczone.brakujaceWzDokumenty.map((a) => ({
        Typ: 'BRAKUJĄCA WZ',
        Dokument: a.missingWzNumber,
        Pozycja: a.invoiceNumber,
        'Wartość netto (zł)': '',
        'Ocena': a.messagePl,
      })),
    ];
    const finalUnmatched =
      unmatchedRows.length > 0
        ? unmatchedRows
        : [
          {
            Typ: 'OK',
            Dokument: '—',
            Pozycja: 'Brak niepołączonych WZ i braków',
            'Wartość netto (zł)': 0,
            Ocena: 'Kompletne spięcie 100%',
          },
        ];
    const wsUnmatched = XLSX.utils.json_to_sheet(finalUnmatched);
    wsUnmatched['!cols'] = autoFitSheetCols(finalUnmatched);
    XLSX.utils.book_append_sheet(wb, wsUnmatched, 'Pozostale i Braki');

    const schemaRows = liveReportRecord.schematMatematyczny.funkcjeMatematyczne.map((f) => ({
      Reguła: f.label,
      'Zasada': f.formula,
    }));
    const wsSchema = XLSX.utils.json_to_sheet(schemaRows);
    wsSchema['!cols'] = autoFitSheetCols(schemaRows);
    XLSX.utils.book_append_sheet(wb, wsSchema, 'Zasady rozliczenia');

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
      'Netto FV (zł)',
      'Powiązane WZ',
      'Netto WZ (zł)',
      'Różnica FV - WZ (zł)',
      'Pewność nazw (%)',
      'Status',
      'Wyjaśnienie',
    ].join(';');
    const rows = runResult.lineMatches.map((m) => {
      const fvNet = m.invoiceNetValue ?? 0;
      const wzNet = m.wzTotalNetMatched ?? 0;
      const diff = Math.round((fvNet - wzNet) * 100) / 100;
      const confPct = Math.round((m.matchConfidence ?? 0) * 100);
      return [
        runResult.siteName,
        runResult.supplierName,
        m.invoiceNumber,
        m.invoiceLineLp,
        `"${m.invoiceProductName.replace(/"/g, '""')}"`,
        `${m.invoiceQuantity} ${m.invoiceUnit}`,
        fvNet,
        `"${m.wzSources.map((s) => `${s.wzNumber} (Lp ${s.wzLineLp}: ${s.wzQuantityAllocated} ${s.wzUnit})`).join(' + ')}"`,
        wzNet,
        diff,
        confPct,
        statusPill(m.status).label,
        `"${m.explanationPl.replace(/"/g, '""')}"`,
      ].join(';');
    });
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-colors ${workspaceView === 'SETTLE'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Rozliczenia (Biuro)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {workspaceView === 'SETTLE' && (
            <>
              {activeSiteBucket && supplierGroups.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSiteWizardOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Rozlicz całą budowę ({supplierGroups.length} firm — 1 raport)</span>
                </button>
              )}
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
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${brainSessionStatus === 'running'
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
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${workspaceFullscreen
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
                          className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition cursor-pointer ${active
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:border-blue-300'
                            }`}
                        >
                          <div className="font-bold truncate">📍 {b.siteName}</div>
                          <div
                            className={`text-[10px] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 ${active ? 'text-blue-100' : 'text-slate-500'
                              }`}
                          >
                            <span>📦 WZ: {b.openWzCount}</span>
                            <span>🧾 FV: {b.openInvCount}</span>
                            {b.openCommercialCount > 0 && <span>📋 Inne/Rez: {b.openCommercialCount}</span>}
                            {b.contractsCount > 0 && <span>📜 Umowy: {b.contractsCount}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeSiteBucket && (() => {
                  const openSupplierGroups = supplierGroups.filter(
                    (g) =>
                      g.openInvoices.length > 0 ||
                      g.openWzDocs.length > 0 ||
                      g.openCommercialDocs.length > 0
                  );
                  return (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                        2. Do rozliczenia na budowie ({openSupplierGroups.length})
                      </div>
                      {openSupplierGroups.length === 0 ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 py-2 text-[11px] text-emerald-900 leading-relaxed">
                          Wszystkie bieżące dokumenty są już w zapisanej paczce poniżej lub rozliczone. Gdy dojdą nowe dokumenty, firma pojawi się tu automatycznie.
                        </div>
                      ) : (
                        <>
                          <div className="text-[10px] text-slate-500 px-1 -mt-1">
                            Kliknij firmę, aby rozliczyć ją osobno:
                          </div>
                          <div className="space-y-1.5">
                            {openSupplierGroups.map((g) => {
                              const active = g.supplierKey === activeSupplier?.supplierKey;
                              const normNip = normalizeNip(g.supplierNip);
                              const hasSchema = settlementSchemas.some(
                                (s) =>
                                  (normNip && normalizeNip(s.supplierNip) === normNip) ||
                                  s.supplierName.trim().toLowerCase() === g.supplierName.trim().toLowerCase()
                              );
                              const supPkg = getSupplierSavedPackage(g.supplierNip, g.supplierName);
                              return (
                                <button
                                  key={g.supplierKey}
                                  type="button"
                                  onClick={() => setSelectedSupplierKey(g.supplierKey)}
                                  className={`w-full text-left p-2.5 rounded-xl border text-xs transition cursor-pointer ${active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                                    }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="font-bold truncate">{g.supplierName}</span>
                                    {supPkg && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${!supPkg.isDraft
                                          ? 'bg-emerald-500/20 text-emerald-700'
                                          : supPkg.executiveReport
                                            ? 'bg-indigo-500/20 text-indigo-700'
                                            : 'bg-amber-500/20 text-amber-800'
                                          }`}
                                      >
                                        {!supPkg.isDraft
                                          ? 'WYSŁANY'
                                          : supPkg.executiveReport
                                            ? 'RAPORT AI'
                                            : 'ROBOCZY'}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`text-[10px] mt-1 flex flex-wrap items-center gap-1.5 ${active ? 'text-slate-300' : 'text-slate-500'
                                      }`}
                                  >
                                    <span>WZ: {g.openWzDocs.length}</span>
                                    <span>·</span>
                                    <span>FV: {g.openInvoices.length}</span>
                                    {g.openCommercialDocs.length > 0 && (
                                      <>
                                        <span>·</span>
                                        <span>REZ/INNE: {g.openCommercialDocs.length}</span>
                                      </>
                                    )}
                                    {g.contractDocs.length > 0 && (
                                      <>
                                        <span>·</span>
                                        <span>UMOWY: {g.contractDocs.length}</span>
                                      </>
                                    )}
                                    <span
                                      className={`ml-auto px-1.5 py-0.5 rounded font-bold ${hasSchema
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
                        </>
                      )}
                    </div>
                  );
                })()}

                {activeSiteBucket && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between gap-1 px-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        3. Zapisane rozliczenia / Stół ({savedPackages.length})
                      </div>
                      {loadingSavedReports && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
                    </div>
                    {savedPackages.length === 0 ? (
                      <div className="text-[11px] text-slate-400 px-1 py-1">
                        Brak zapisanych rozliczeń roboczych ani wysłanych dla tej budowy.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {savedPackages.map((pkg) => {
                          const title =
                            pkg.reports.length > 1
                              ? `Paczka budowy (${pkg.reports.length} firm)`
                              : pkg.reports[0]?.meta.supplierName || 'Rozliczenie';
                          return (
                            <button
                              key={pkg.packageId}
                              type="button"
                              onClick={() => {
                                setActiveSavedPackageId(pkg.packageId);
                                setActiveSavedTabReportId(pkg.reports[0]?.id ?? null);
                                setSavedReportFocusPrompt('');
                                setSavedPkgSignConfirmed(false);
                                void loadRecipients();
                              }}
                              className={`w-full text-left p-2.5 rounded-xl border text-xs transition cursor-pointer ${activeSavedPackageId === pkg.packageId
                                ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                                : 'bg-slate-50/70 border-slate-200 hover:border-indigo-300 text-slate-800'
                                }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-bold truncate">{title}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${!pkg.isDraft
                                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                    : pkg.executiveReport
                                      ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                                    }`}
                                >
                                  {!pkg.isDraft
                                    ? 'WYSŁANY'
                                    : pkg.executiveReport
                                      ? 'RAPORT AI'
                                      : 'ROBOCZY'}
                                </span>
                              </div>
                              {pkg.reports.length > 1 && (
                                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                  {pkg.reports.map((r) => r.meta.supplierName).join(' · ')}
                                </div>
                              )}
                              <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between gap-1">
                                <span>
                                  {pkg.monthKey} · {pkg.totalInvoiceCount} FV
                                  {pkg.totalWzCount > 0 ? ` · ${pkg.totalWzCount} WZ` : ''}
                                </span>
                                <span className="font-mono font-bold text-slate-800">
                                  {pkg.totalInvoiceNet.toFixed(2)} zł
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

              </div>

              {/* GŁÓWNY PANEL ROBOCZY: Stan A (Start) albo Stan B (Zwarty stół z zakładkami i stopką) */}
              <div className="lg:col-span-9 space-y-3">
                {activeSiteBucket && activeSupplier && (
                  <>
                    {/* Kompaktowy nagłówek dostawcy + menu ⚙️ Schemat (ukryty w Stanie A, żeby nie dublować karty startowej) */}
                    {(startedSupplierKeys.has(activeSupplier.supplierKey) || isEditingSchema) && (
                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                        <div className="min-w-0 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            {activeSupplier.supplierName}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                            NIP: {activeSupplier.supplierNip}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">
                            {activeSiteBucket.siteName}
                          </span>
                          <span className="text-xs text-slate-500">
                            FV: <strong>{activeSupplier.openInvoices.length}</strong> · WZ:{' '}
                            <strong>{activeSupplier.openWzDocs.length}</strong>
                            {activeSupplier.openCommercialDocs.length > 0 && (
                              <>
                                {' '}· REZ/INNE: <strong>{activeSupplier.openCommercialDocs.length}</strong>
                              </>
                            )}
                            {activeSupplier.contractDocs.length > 0 && (
                              <>
                                {' '}· UMOWY: <strong>{activeSupplier.contractDocs.length}</strong>
                              </>
                            )}
                          </span>
                          {activeSchema ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                              Schemat v{activeSchema.version}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-purple-800 text-[10px] font-bold">
                              Nowy dostawca
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {activeSchema && activeSupplier.openInvoices.length > 0 && !isEditingSchema && (
                            <button
                              type="button"
                              disabled={isExecutingFlash}
                              onClick={() => void callExecuteWithFlash(activeSchema, [], { silentModal: true })}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 cursor-pointer disabled:opacity-50"
                              title="Przelicz ponownie spięcie wg schematu"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isExecutingFlash ? 'animate-spin' : ''}`} />
                              Przelicz
                            </button>
                          )}

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSchemaMenuOpen((v) => !v)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                            >
                              <Settings2 className="h-3.5 w-3.5 text-slate-500" />
                              Schemat
                            </button>

                            {schemaMenuOpen && (
                              <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border border-slate-200 bg-white shadow-xl py-1 z-40 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSchemaMenuOpen(false);
                                    setWizardDriftReason(null);
                                    setDiscoveryModalMode(
                                      activeSchema && (landscape?.unhandledCandidateStreams.length ?? 0) > 0
                                        ? 'EXTEND_NEW_STREAM'
                                        : 'DESIGN_SCHEMA'
                                    );
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-800 cursor-pointer"
                                >
                                  <Bot className="w-3.5 h-3.5 text-purple-600" />
                                  {activeSchema ? 'Kreator / dopisz ścieżkę AI' : 'Otwórz kreator schematu'}
                                </button>

                                {runResult && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSchemaMenuOpen(false);
                                      setTraceModalOpen(true);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-800 cursor-pointer"
                                  >
                                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                                    Ślad techniczny ({runResult.trace.length})
                                  </button>
                                )}

                                {activeSchema && onDeleteSchema && (
                                  <>
                                    <div className="my-1 border-t border-slate-100" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSchemaMenuOpen(false);
                                        if (window.confirm(`Usunąć schemat rozliczeń dla „${activeSchema.supplierName}” (v${activeSchema.version})?`)) {
                                          onDeleteSchema(activeSchema.id);
                                          setRunResult(null);
                                          setIsEditingSchema(false);
                                          setNoticeMsg(`Usunięto schemat rozliczeń dla ${activeSchema.supplierName}.`);
                                        }
                                      }}
                                      className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-semibold text-rose-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                      Usuń schemat dostawcy
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Baner szybkiego otwarcia Kreatora Schematu / Nowej Ścieżki (tylko w Stanie B — w Stanie A jest główny przycisk) */}
                    {(startedSupplierKeys.has(activeSupplier.supplierKey) || isEditingSchema) &&
                      activeSupplier.openInvoices.length > 0 &&
                      !activeSchema && (
                        <div className="rounded-2xl border border-purple-300 bg-purple-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-purple-950">
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-extrabold flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-purple-700" />
                              Brak schematu rozliczeń dla {activeSupplier.supplierName}
                            </div>
                            <div className="text-[11px] text-purple-800">
                              {landscape?.summaryPl || 'Otwórz 3-krokowy kreator AI, aby zobaczyć wykryte połączenia dokumentów.'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDiscoveryModalMode('DESIGN_SCHEMA')}
                            className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer shrink-0"
                          >
                            Otwórz Kreator Schematu AI
                          </button>
                        </div>
                      )}

                    {activeSupplier.openInvoices.length > 0 &&
                      activeSchema &&
                      (landscape?.unhandledCandidateStreams.length ?? 0) > 0 && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-extrabold flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-amber-600" />
                              Wykryto nowy typ dokumentów na budowie (nieobjęty schematem v{activeSchema.version})
                            </div>
                            <div className="text-[11px] text-amber-900">
                              {landscape?.summaryPl}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDiscoveryModalMode('EXTEND_NEW_STREAM')}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0"
                          >
                            Dopisz ścieżkę w Kreatorze AI
                          </button>
                        </div>
                      )}

                    {/* STAN A: Czysta karta startowa wybranej firmy („Od czego zacząć?”) */}
                    {!startedSupplierKeys.has(activeSupplier.supplierKey) && !isEditingSchema ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                            <span>{activeSiteBucket.siteName}</span>
                            <span>·</span>
                            <span className="font-mono">NIP: {activeSupplier.supplierNip}</span>
                          </div>
                          <h3 className="text-lg font-black text-slate-900">
                            {activeSupplier.supplierName}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {(() => {
                              const supPkg = getSupplierSavedPackage(
                                activeSupplier.supplierNip,
                                activeSupplier.supplierName
                              );
                              if (
                                activeSupplier.openInvoices.length === 0 &&
                                activeSupplier.openWzDocs.length === 0 &&
                                activeSupplier.openCommercialDocs.length === 0
                              ) {
                                return (
                                  <>
                                    Brak otwartych dokumentów — wszystko dla tej firmy zostało już rozliczone. (Historię znajdziesz w{' '}
                                    <strong>Rozliczenia → Historia rozliczeń</strong> lub na pulpicie <strong>DYREKCJA</strong>.)
                                  </>
                                );
                              }
                              if (supPkg && !supPkg.isDraft) {
                                return (
                                  <>
                                    Rozliczenie dla tej firmy zostało już <strong>WYSŁANE do Dyrekcji</strong>.
                                  </>
                                );
                              }
                              if (supPkg && supPkg.isDraft && supPkg.executiveReport) {
                                return (
                                  <>
                                    Istnieje zapisana paczka robocza z <strong>gotowym raportem AI</strong> — czeka tylko na Twoją wysyłkę do Dyrekcji (nie musisz generować raportu ponownie).
                                  </>
                                );
                              }
                              if (supPkg && supPkg.isDraft) {
                                return (
                                  <>
                                    Istnieje zapisana paczka <strong>ROBOCZA</strong> w sekcji „3. Zapisane rozliczenia / Stół” — czeka na podpis i wysyłkę do Dyrekcji.
                                  </>
                                );
                              }
                              return (
                                <>
                                  Dokumenty są jeszcze <strong>OTWARTE</strong> — nic nie zostało jeszcze rozliczone ani wysłane.
                                </>
                              );
                            })()}
                          </p>
                          {(() => {
                            const supPkg = getSupplierSavedPackage(
                              activeSupplier.supplierNip,
                              activeSupplier.supplierName
                            );
                            if (!supPkg) return null;
                            return (
                              <div
                                className={`mt-2 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${!supPkg.isDraft
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                  : supPkg.executiveReport
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                                    : 'bg-amber-50 border-amber-200 text-amber-950'
                                  }`}
                              >
                                <div className="font-bold">
                                  {!supPkg.isDraft
                                    ? `✓ Wysłane do Dyrekcji (${supPkg.monthKey})`
                                    : supPkg.executiveReport
                                      ? `📄 Gotowy raport AI (${supPkg.monthKey}) — nie wysłano jeszcze do Dyrekcji`
                                      : `📝 Zapisana paczka robocza (${supPkg.monthKey})`}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSavedPackageId(supPkg.packageId);
                                    setActiveSavedTabReportId(supPkg.reports[0]?.id ?? null);
                                    setSavedReportFocusPrompt('');
                                    setSavedPkgSignConfirmed(false);
                                    void loadRecipients();
                                  }}
                                  className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                                >
                                  Otwórz zapisaną paczkę
                                </button>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-950 text-xs font-extrabold">
                            <FileText className="w-3.5 h-3.5 text-orange-600" />
                            {activeSupplier.openInvoices.length} FV (
                            {fmtPln(
                              activeSupplier.openInvoices.reduce(
                                (s, inv) => s + Number(inv.podsumowanie?.razemNetto ?? 0),
                                0
                              )
                            )}
                            )
                          </span>
                          {activeSupplier.openWzDocs.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 text-xs font-extrabold">
                              {activeSupplier.openWzDocs.length} WZ (
                              {fmtPln(
                                activeSupplier.openWzDocs.reduce(
                                  (s, w) => s + Number(w.podsumowanie?.razemNetto ?? 0),
                                  0
                                )
                              )}
                              )
                            </span>
                          )}
                          {activeSupplier.openCommercialDocs.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-xs font-extrabold">
                              {activeSupplier.openCommercialDocs.length} Rezerwacje / Inne
                            </span>
                          )}
                          {activeSupplier.contractDocs.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-extrabold">
                              {activeSupplier.contractDocs.length}{' '}
                              {activeSupplier.contractDocs.length === 1 ? 'UMOWA' : 'Umowy / Prot.'}
                              {activeSupplier.contractDocs.some(
                                (c) =>
                                  /wzór|do uzupełnienia/i.test(c.dokument.numer || '') ||
                                  (c.warunkiFinansowe?.limitKwotyNetto == null &&
                                    (c.tabelaPozycjiUmownych ?? []).every((i) => i.cenaJednNetto == null))
                              )
                                ? ' (wzór bez stawek)'
                                : ''}
                            </span>
                          )}
                        </div>

                        <div
                          className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${activeSchema
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            : 'bg-purple-50/70 border-purple-200 text-purple-950'
                            }`}
                        >
                          <div className="font-bold">
                            {activeSchema
                              ? `✓ Zapisany schemat rozliczeń: ${activeSchema.schemaName} (v${activeSchema.version})`
                              : 'Nowa firma — brak zapisanego schematu rozliczeń'}
                          </div>
                          {activeSchema && (
                            <span className="text-[11px] font-mono text-emerald-800">
                              {activeSchema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
                                ? 'po numerach WZ z FV'
                                : activeSchema.documentLinking === 'HYBRID'
                                  ? 'nr WZ + pula budowy'
                                  : 'pula budowy'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          {!activeSchema ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (supplierGroups.length > 1) {
                                  setAskSiteOrSingleMode('SCHEMA');
                                } else {
                                  setDiscoveryModalMode('DESIGN_SCHEMA');
                                }
                              }}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-extrabold shadow-xs cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4" />
                              Rozpocznij — utwórz schemat z AI
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (supplierGroups.length > 1) {
                                  setAskSiteOrSingleMode('START');
                                } else {
                                  setStartedSupplierKeys((prev) =>
                                    new Set(prev).add(activeSupplier.supplierKey)
                                  );
                                }
                              }}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-xs cursor-pointer"
                            >
                              <ArrowRight className="w-4 h-4" />
                              Rozpocznij rozliczenie firmy
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDiscoveryModalMode(activeSchema ? 'EXTEND_NEW_STREAM' : 'DESIGN_SCHEMA')
                            }
                            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            {activeSchema ? 'Zmień schemat' : 'Pomiń i zobacz podgląd'}
                          </button>
                          {!activeSchema && (
                            <button
                              type="button"
                              onClick={() =>
                                setStartedSupplierKeys((prev) =>
                                  new Set(prev).add(activeSupplier.supplierKey)
                                )
                              }
                              className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer ml-1"
                            >
                              Pokaż surowy podgląd dokumentów
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Stół Księgowej (Zszywacz) — STAN B */}
                        <SettlementStapledDesk
                          siteName={activeSiteBucket.siteName}
                          supplierName={activeSupplier.supplierName}
                          openInvoices={activeSupplier.openInvoices}
                          allWzDocs={activeSupplierSupportingDocs}
                          openWzDocs={[...activeSupplier.openWzDocs, ...activeSupplier.openCommercialDocs]}
                          contextDocs={activeSupplier.contractDocs}
                          docById={docById}
                          activeSchema={activeSchema}
                          runResult={runResult}
                          liveReportRecord={liveReportRecord}
                          suggestedAliases={suggestedAliases}
                          activeOperator={activeOperator}
                          isExecuting={isExecutingFlash}
                          isApproving={isApproving}
                          isSavingDraft={isSavingDraft}
                          settlementMonthKey={settlementMonthKey}
                          biuroNote={biuroNote}
                          selectedRecipient={selectedRecipient}
                          recipientUsers={recipientUsers}
                          loadingRecipients={loadingRecipients}
                          sendEmailToo={sendEmailToo}
                          onBackToStart={() =>
                            setStartedSupplierKeys((prev) => {
                              const next = new Set(prev);
                              next.delete(activeSupplier.supplierKey);
                              return next;
                            })
                          }
                          onSaveDraft={() => void handleSaveDraft()}
                          onOpenSendWizard={() => setOpenReportWizardSignal((s) => s + 1)}
                          dismissedProtocolIds={dismissedProtocolReminders}
                          onDismissProtocolReminder={(id) =>
                            setDismissedProtocolReminders((prev) => new Set(prev).add(id))
                          }
                          onDisableProtocolForContract={(ctxDoc) => {
                            void (async () => {
                              const updatedRecord = { ...ctxDoc, protocolPolicy: 'NONE' as const };
                              const token = await getAuthToken();
                              await fetch('/api/fintable/os/context-documents', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                },
                                body: JSON.stringify({
                                  action: 'UPDATE_RECORD',
                                  documentId: ctxDoc.meta.documentId,
                                  record: updatedRecord,
                                }),
                              });
                              setFallbackContextDocs((prev) =>
                                prev.map((c) =>
                                  c.meta.documentId === ctxDoc.meta.documentId ? updatedRecord : c
                                )
                              );
                              setNoticeMsg(`✅ Wyłączono przypomnienia o protokole dla umowy „${ctxDoc.dokument.numer}”.`);
                              setTimeout(() => setNoticeMsg(null), 4000);
                            })();
                          }}
                          onChangeMonthKey={setSettlementMonthKey}
                          onChangeBiuroNote={setBiuroNote}
                          onLoadRecipients={() => void loadRecipients()}
                          onSelectRecipient={setSelectedRecipient}
                          onToggleSendEmail={setSendEmailToo}
                          onApproveComplete={(focusPrompt) => void handleApproveCurrentRun(focusPrompt)}
                          onSaveLearnedAliases={handleSaveLearnedAliases}
                          onRebuildSchemaWithAi={(reasonPl) => {
                            setWizardDriftReason(reasonPl || null);
                            setDiscoveryModalMode(
                              activeSchema && (landscape?.unhandledCandidateStreams.length ?? 0) > 0
                                ? 'EXTEND_NEW_STREAM'
                                : 'DESIGN_SCHEMA'
                            );
                          }}
                          onOpenOriginalModal={onOpenOriginalModal}
                          onExportExcel={exportExcelReport}
                          onExportCsv={exportCsvCard}
                          onOpenReportJson={() => setReportJsonModalOpen(true)}
                          openWizardSignal={openReportWizardSignal}
                          getAuthToken={getAuthToken}
                          auditExplanations={auditExplanations}
                          onAddAuditExplanation={(item) =>
                            setAuditExplanations((prev) => [...prev.filter((x) => x.id !== item.id), item])
                          }
                          onRemoveAuditExplanation={(id) =>
                            setAuditExplanations((prev) => prev.filter((x) => x.id !== id))
                          }
                          renderDualScanPane={({
                            leftDoc,
                            rightDoc,
                            highlightInvLp: hInv,
                            highlightWzLp: hWz,
                            highlightInvLps: hInvList,
                            highlightWzLps: hWzList,
                            onSelectInvLp,
                            onSelectWzLp,
                          }) => (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <DocumentQuickPreviewPane
                                doc={leftDoc}
                                roleLabel="FAKTURA"
                                highlightLp={hInv}
                                highlightLps={hInvList}
                                onSelectLine={onSelectInvLp}
                                getAuthToken={getAuthToken}
                                onOpenFullModal={onOpenOriginalModal}
                                tall
                              />
                              <DocumentQuickPreviewPane
                                doc={rightDoc}
                                roleLabel={
                                  rightDoc
                                    ? inferCommercialSubtypeLabel(rightDoc, supplierTemplates).toUpperCase()
                                    : 'DOKUMENT BAZOWY'
                                }
                                highlightLp={hWz}
                                highlightLps={hWzList}
                                onSelectLine={onSelectWzLp}
                                getAuthToken={getAuthToken}
                                onOpenFullModal={onOpenOriginalModal}
                                tall
                              />
                            </div>
                          )}
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Live Mózg Agenta Raportowca — co analizuje, jakie narzędzia pobiera i gotowy raport */}
      {reportAgentModal && (
        <div
          className={`fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center ${reportAgentModal.fullscreen ? 'p-0' : 'p-4'
            }`}
          onClick={() => setReportAgentModal(null)}
        >
          <div
            className={`bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${reportAgentModal.fullscreen
              ? 'w-screen h-screen rounded-none'
              : 'w-full max-w-5xl max-h-[90vh] rounded-2xl'
              }`}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
                <Brain className="w-4 h-4 text-purple-700 shrink-0" />
                <span>
                  Agent Raportowiec: {reportAgentModal.supplierName} · {reportAgentModal.siteName}
                </span>
                {reportAgentModal.status === 'running' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Mózg analizuje dane...
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {reportAgentModal.status === 'done' && (
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        setReportAgentModal((prev) => (prev ? { ...prev, tab: 'report' } : null))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${reportAgentModal.tab === 'report'
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Raport i Ślad Mózgu
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReportAgentModal((prev) => (prev ? { ...prev, tab: 'desk' } : null))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${reportAgentModal.tab === 'desk'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Stół faktur (
                      {(reportAgentModal.settlementReports &&
                      reportAgentModal.settlementReports.length > 0
                        ? reportAgentModal.settlementReports
                        : [reportAgentModal.settlementReport]
                      ).reduce((sum, r) => sum + (r.meta?.invoiceIds?.length ?? 0), 0)}
                      )
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setReportAgentModal((prev) =>
                      prev ? { ...prev, fullscreen: !prev.fullscreen } : null
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  {reportAgentModal.fullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      Okno
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      Pełny ekran
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setReportAgentModal(null)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  title="Zamknij"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {reportAgentModal.status === 'running' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-4 space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-purple-950 text-sm">
                      <Loader2 className="w-4 h-4 animate-spin text-purple-700" />
                      Mózg analizuje rozliczenie i wywołuje narzędzia Pobieracza...
                    </div>
                    <div className="text-[11px] text-purple-900 bg-white/80 rounded-xl border border-purple-200 p-2.5">
                      <strong>Twoje wytyczne:</strong> {reportAgentModal.focusPrompt}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        title: '1. Planer Narzędzi (Mózg)',
                        desc: 'Układa plan pobrania danych dla zaznaczonych ptaszków i pytania ad-hoc',
                      },
                      {
                        title: '2. Audyt Podpisów i Reguł Budowy (Rules)',
                        desc: 'Sprawdza podpisy FV/WZ oraz ewentualne naruszenia zasad zakupowych budowy',
                      },
                      {
                        title: '3. Pobieracz Danych i Historia Cen',
                        desc: 'Porównuje ceny produktów z wcześniejszymi dostawami i skanuje pozycje',
                      },
                      {
                        title: '4. Kanały wgrania (SLA) i Kompozytor',
                        desc: 'Agreguje czasy obiegu, wydatki z placu i składa raport bez zmyślania',
                      },
                    ].map((step) => (
                      <div
                        key={step.title}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5"
                      >
                        <Cpu className="w-4 h-4 text-purple-600 shrink-0 mt-0.5 animate-pulse" />
                        <div>
                          <div className="font-bold text-slate-900">{step.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{step.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reportAgentModal.status === 'error' && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900 space-y-2">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    Nie udało się wygenerować raportu AI
                  </div>
                  <p className="text-xs">{reportAgentModal.errorMsg}</p>
                </div>
              )}

              {reportAgentModal.status === 'done' && reportAgentModal.report && (
                <>
                  {reportAgentModal.tab === 'desk' ? (() => {
                    const allDeskReports =
                      reportAgentModal.settlementReports &&
                      reportAgentModal.settlementReports.length > 0
                        ? reportAgentModal.settlementReports
                        : [reportAgentModal.settlementReport];
                    const activeDeskRep =
                      allDeskReports.find((r) => r.id === reportAgentModal.activeDeskReportId) ??
                      allDeskReports[0] ??
                      reportAgentModal.settlementReport;
                    return (
                      <div className="space-y-3">
                        {allDeskReports.length > 1 && (
                          <div className="rounded-xl border border-slate-200 bg-slate-100 p-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 px-1.5">
                              Firmy w raporcie ({allDeskReports.length}):
                            </span>
                            {allDeskReports.map((rep) => {
                              const isActive = rep.id === activeDeskRep.id;
                              return (
                                <button
                                  key={rep.id}
                                  type="button"
                                  onClick={() =>
                                    setReportAgentModal((prev) =>
                                      prev ? { ...prev, activeDeskReportId: rep.id } : null
                                    )
                                  }
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    isActive
                                      ? 'bg-slate-900 text-white shadow-2xs'
                                      : 'bg-white border border-slate-300 text-slate-700 hover:border-indigo-400'
                                  }`}
                                >
                                  {rep.meta.supplierName} ({(rep.bilans?.sumaFakturNetto ?? 0).toFixed(2)} zł)
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <ReportSettlementDeskTab
                          key={activeDeskRep.id}
                          reportRecord={activeDeskRep}
                          records={records}
                          contextDocs={effectiveContextDocs}
                          getAuthToken={getAuthToken}
                          onOpenOriginalModal={onOpenOriginalModal}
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
                                onOpenFullModal={onOpenOriginalModal}
                                tall
                              />
                              <DocumentQuickPreviewPane
                                doc={rightDoc}
                                roleLabel="DOKUMENT WZ"
                                highlightLp={highlightWzLp}
                                highlightLps={highlightWzLps}
                                onSelectLine={onSelectWzLp}
                                getAuthToken={getAuthToken}
                                onOpenFullModal={onOpenOriginalModal}
                                tall
                              />
                            </div>
                          )}
                        />
                      </div>
                    );
                  })() : (
                    <div className="space-y-4">
                      {/* Domyślnie zwinięty ślad narzędzi Mózgu — żeby od razu było widać sam raport */}
                      {reportAgentModal.report.agentTrace &&
                        reportAgentModal.report.agentTrace.length > 0 && (
                          <details className="rounded-xl border border-indigo-200 bg-indigo-50/40 px-3.5 py-2">
                            <summary className="cursor-pointer font-bold text-indigo-950 flex items-center gap-1.5 text-xs select-none">
                              <Database className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                              Ślad Mózgu: co sprawdził i pobrał ({reportAgentModal.report.agentTrace.length} kroków — kliknij, aby rozwinąć)
                            </summary>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2.5">
                              {reportAgentModal.report.agentTrace.map((step, i) => (
                                <div
                                  key={`${step.tool}-${i}`}
                                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-start justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">
                                      {step.title}
                                    </div>
                                    <div className="text-[11px] text-slate-600 mt-0.5">
                                      {step.detail}
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${step.status === 'OK'
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : step.status === 'WARN'
                                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                      }`}
                                  >
                                    {step.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}

                      <ExecutiveReportRenderer
                        report={reportAgentModal.report}
                        getAuthToken={getAuthToken}
                        onReportUpdated={(updated) =>
                          setReportAgentModal((prev) =>
                            prev ? { ...prev, report: updated } : null
                          )
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Wyraźna stopka akcji końcowej: Wyślij i zakończ LUB potwierdzenie wysłania */}
            {reportAgentModal.status === 'done' && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                {reportAgentModal.pendingSendPayload && !reportAgentModal.sentToDirector ? (
                  <>
                    <div className="text-xs text-slate-700">
                      <strong>Podgląd przed wysyłką</strong> — sprawdź raport, możesz dopisać komentarz lub użyć „Zapytaj AI”, a potem kliknij wyślij.
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(reportAgentModal.sendingNow)}
                        onClick={() => setReportAgentModal(null)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Zostaw jako robocze
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(reportAgentModal.sendingNow)}
                        onClick={async () => {
                          const payload = reportAgentModal.pendingSendPayload;
                          if (!payload) return;
                          setReportAgentModal((prev) => (prev ? { ...prev, sendingNow: true } : null));
                          try {
                            const token = await getAuthToken();
                            const res = await fetch('/api/fintable/os/settlement-reports', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                              },
                              body: JSON.stringify({
                                action: 'APPROVE_SITE_BATCH',
                                ...payload,
                              }),
                            });
                            if (!res.ok) {
                              throw new Error('Nie udało się wysłać paczki do Dyrekcji.');
                            }
                            void fetchSavedSiteReports();
                            void onSyncFromFirestore();
                            if (typeof window !== 'undefined') {
                              window.dispatchEvent(new Event('pesam-acceptances-updated'));
                            }
                            setNoticeMsg(
                              `Podpisano i wysłano rozliczenie całej budowy „${payload.siteName}” (${payload.reports.length} firm) wraz z raportem AI do Dyrekcji.`
                            );
                            setTimeout(() => setNoticeMsg(null), 7000);
                            setReportAgentModal(null);
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Błąd wysyłki paczki do Dyrekcji.'
                            );
                            setReportAgentModal((prev) =>
                              prev ? { ...prev, sendingNow: false } : null
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                      >
                        {reportAgentModal.sendingNow ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Wyślij do Dyrekcji i zakończ
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      Raport zapisany i widoczny dla Dyrekcji — ewentualne komentarze dopisane tutaj zapisują się na bieżąco.
                    </div>
                    <button
                      type="button"
                      onClick={() => setReportAgentModal(null)}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Zakończ i zamknij
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Ślad techniczny wykonania */}
      {traceModalOpen && runResult && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTraceModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[82vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-blue-600" />
                <span>Ślad techniczny wykonania ({runResult.executorModel})</span>
              </div>
              <button
                type="button"
                onClick={() => setTraceModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {runResult.trace.map((step) => (
                <div
                  key={step.stepNo}
                  className={`rounded-xl border p-2.5 text-[11px] ${step.status === 'warning'
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                    }`}
                >
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>#{step.stepNo} {step.title}</span>
                    <span className="font-mono text-[10px] text-slate-500">{step.durationMs}ms</span>
                  </div>
                  <div className="text-[10px] font-mono text-blue-700 mt-0.5">
                    {step.engine} · {step.functionName}
                  </div>
                  <div className="text-slate-600 mt-1">{step.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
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
                    className={`h-5 w-5 text-purple-300 shrink-0 ${brainSessionStatus === 'running' ? 'animate-pulse' : ''
                      }`}
                  />
                  <h3 className="text-sm font-black tracking-tight truncate">
                    {brainSessionTitle || 'Podgląd pracy Mózgu AI'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${brainSessionStatus === 'running'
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
                    className={`rounded-xl border bg-white p-3.5 shadow-xs transition-all ${step.status === 'running'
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
      {discoveryModalMode && activeSiteBucket && activeSupplier && landscape && (
        <SettlementDiscoveryModal
          open={Boolean(discoveryModalMode)}
          mode={discoveryModalMode}
          siteName={activeSiteBucket.siteName}
          supplierNip={activeSupplier.supplierNip}
          supplierName={activeSupplier.supplierName}
          invoices={activeSupplier.openInvoices}
          wzDocs={activeSupplierWzDocs}
          commercialDocs={activeSupplierCommercialDocs}
          contractDocs={activeSupplier.contractDocs}
          supplierTemplates={supplierTemplates}
          landscape={landscape}
          existingSchema={activeSchema}
          getAuthToken={getAuthToken}
          onClose={() => {
            if (discoverySessionKey) {
              dismissedDiscoveryKeysRef.current.add(discoverySessionKey);
            }
            setDiscoveryModalMode(null);
          }}
          onSaveSchemaAndRun={(schema) => {
            if (discoverySessionKey) {
              dismissedDiscoveryKeysRef.current.add(discoverySessionKey);
            }
            if (activeSupplier) {
              setStartedSupplierKeys((prev) => new Set(prev).add(activeSupplier.supplierKey));
            }
            setDiscoveryModalMode(null);
            void handleSaveDraftSchemaAndRun(schema);
          }}
        />
      )}
      {askSiteOrSingleMode && activeSiteBucket && activeSupplier && (
        <div
          className="fixed inset-0 z-[125] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setAskSiteOrSingleMode(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h4 className="text-sm font-black text-slate-900">
                  Rozliczyć całą budowę od razu?
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Na budowie <strong>„{activeSiteBucket.siteName}”</strong> jest obecnie{' '}
                  <strong>{supplierGroups.length} firm</strong> do rozliczenia. Możesz rozliczyć je razem w jednym zbiorczym raporcie dla Dyrekcji albo kontynuować tylko dla{' '}
                  <strong>{activeSupplier.supplierName}</strong>.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const mode = askSiteOrSingleMode;
                  setAskSiteOrSingleMode(null);
                  if (mode === 'SCHEMA') {
                    setDiscoveryModalMode('DESIGN_SCHEMA');
                  } else {
                    setStartedSupplierKeys((prev) =>
                      new Set(prev).add(activeSupplier.supplierKey)
                    );
                  }
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Kontynuuj tylko dla wybranej firmy
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskSiteOrSingleMode(null);
                  setSiteWizardOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Tak, rozlicz całą budowę ({supplierGroups.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {siteWizardOpen && activeSiteBucket && (
        <SiteSettlementWizardModal
          open={siteWizardOpen}
          onClose={() => setSiteWizardOpen(false)}
          siteName={activeSiteBucket.siteName}
          monthKey={settlementMonthKey}
          siteRecords={activeSiteBucket.docs}
          siteContextDocs={effectiveContextDocs}
          constructionSites={constructionSites}
          schemas={settlementSchemas}
          templates={templates}
          activeOperator={activeOperator}
          getAuthToken={getAuthToken}
          onSaveSchema={onSaveSchema}
          onSelectSingleSupplier={(supKey) => setSelectedSupplierKey(supKey)}
          renderSchemaDiscoveryModal={({ supplier, onCloseModal, onSaved }) => {
            const supWzDocs = supplier.supportingDocs.filter((d) => d.dokument.typ === 'WZ');
            const supCommDocs = supplier.supportingDocs.filter((d) => d.dokument.typ !== 'WZ');
            const supTemplates = templates.filter(
              (t) =>
                String(t.contractorNip || '').replace(/\D/g, '') ===
                String(supplier.supplierNip || '').replace(/\D/g, '')
            );
            const supLandscape = probeSupplierDocumentLandscape({
              siteName: activeSiteBucket.siteName,
              supplierNip: supplier.supplierNip,
              supplierName: supplier.supplierName,
              invoices: supplier.invoices,
              wzDocs: supWzDocs,
              commercialDocs: supCommDocs,
              contractDocs: supplier.contractDocs,
              supplierTemplates: supTemplates,
              existingSchema: supplier.isAutoBuiltSchema ? null : supplier.schemaUsed,
            });
            return (
              <SettlementDiscoveryModal
                open
                mode={supplier.isAutoBuiltSchema ? 'DESIGN_SCHEMA' : 'EXTEND_NEW_STREAM'}
                siteName={activeSiteBucket.siteName}
                supplierNip={supplier.supplierNip}
                supplierName={supplier.supplierName}
                invoices={supplier.invoices}
                wzDocs={supWzDocs}
                commercialDocs={supCommDocs}
                contractDocs={supplier.contractDocs}
                supplierTemplates={supTemplates}
                landscape={supLandscape}
                existingSchema={supplier.isAutoBuiltSchema ? null : supplier.schemaUsed}
                getAuthToken={getAuthToken}
                onClose={onCloseModal}
                onSaveSchemaAndRun={onSaved}
              />
            );
          }}
          renderFullDesk={(sup) => {
            const tempReport = buildSettlementReportRecord({
              run: sup.runResult,
              schema: sup.schemaUsed,
              invoices: sup.invoices,
              allSupplierWzDocs: sup.supportingDocs,
              monthKey: settlementMonthKey,
            });
            return (
              <ReportSettlementDeskTab
                reportRecord={tempReport}
                records={[...sup.invoices, ...sup.supportingDocs]}
                contextDocs={sup.contractDocs}
                getAuthToken={getAuthToken}
                onOpenOriginalModal={onOpenOriginalModal}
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
                      onOpenFullModal={onOpenOriginalModal}
                      tall
                    />
                    <DocumentQuickPreviewPane
                      doc={rightDoc}
                      roleLabel="DOKUMENT WZ"
                      highlightLp={highlightWzLp}
                      highlightLps={highlightWzLps}
                      onSelectLine={onSelectWzLp}
                      getAuthToken={getAuthToken}
                      onOpenFullModal={onOpenOriginalModal}
                      tall
                    />
                  </div>
                )}
              />
            );
          }}
          onBatchCompleted={(res) => {
            if (Object.keys(res.updatedProtocolPolicies).length > 0) {
              setFallbackContextDocs((prev) =>
                prev.map((c) =>
                  res.updatedProtocolPolicies[c.meta.documentId]
                    ? { ...c, protocolPolicy: res.updatedProtocolPolicies[c.meta.documentId] }
                    : c
                )
              );
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('pesam-acceptances-updated'));
            }
            if (res.isDraft) {
              void fetchSavedSiteReports();
              if (res.siteBatchId || res.reports[0]?.id) {
                setActiveSavedPackageId(res.siteBatchId || res.reports[0].id);
                setActiveSavedTabReportId(res.reports[0]?.id ?? null);
                setSavedPkgSignConfirmed(false);
                void loadRecipients();
              }
              setNoticeMsg(
                `Zapisano paczkę budowy „${activeSiteBucket.siteName}” (${res.reports.length} firm) do sekcji „3. Zapisane rozliczenia / Stół” — bez wysyłki i bez raportu AI.`
              );
              setTimeout(() => setNoticeMsg(null), 7000);
            } else {
              void fetchSavedSiteReports();
              if (res.aiReport && res.reports[0]) {
                setReportAgentModal({
                  fullscreen: false,
                  tab: 'report',
                  status: 'done',
                  siteName: activeSiteBucket.siteName,
                  supplierName: `Cała budowa (${res.reports.length} firm)`,
                  focusPrompt: `Zbiorczy raport budowy ${activeSiteBucket.siteName}`,
                  settlementReport: res.reports[0],
                  settlementReports: res.reports,
                  activeDeskReportId: res.reports[0].id,
                  report: res.aiReport,
                  errorMsg: null,
                  pendingSendPayload: res.pendingApprovePayload ?? null,
                  sentToDirector: !res.pendingApprovePayload,
                });
              } else {
                setNoticeMsg(
                  `Zapisano roboczą paczkę budowy „${activeSiteBucket.siteName}” (${res.reports.length} firm).`
                );
                setTimeout(() => setNoticeMsg(null), 7000);
              }
            }
          }}
        />
      )}
      {/* Zbiorczy modal stołu zapisanej paczki (1 paczka = wszystkie firmy, 1 podpis, 1 raport AI i wysyłka) */}
      {activeSavedPackage && activeSavedTabReport && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setActiveSavedPackageId(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-extrabold truncate">
                    Stół paczki budowy: {activeSavedPackage.siteName} ({activeSavedPackage.reports.length}{' '}
                    {activeSavedPackage.reports.length === 1 ? 'firma' : 'firm'})
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${!activeSavedPackage.isDraft
                      ? 'bg-emerald-500 text-white'
                      : activeSavedPackage.executiveReport
                        ? 'bg-indigo-500 text-white'
                        : 'bg-amber-400 text-slate-950'
                      }`}
                  >
                    {!activeSavedPackage.isDraft
                      ? 'ZATWIERDZONY / WYSŁANY DO DYREKCJI'
                      : activeSavedPackage.executiveReport
                        ? 'RAPORT AI GOTOWY — czeka na wysyłkę do Dyrekcji'
                        : 'ROBOCZY — do przeglądu, podpisu i wysyłki'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Okres: {activeSavedPackage.monthKey} · {activeSavedPackage.totalInvoiceCount} FV ·{' '}
                  {activeSavedPackage.totalWzCount} WZ · Razem FV netto:{' '}
                  <strong>{activeSavedPackage.totalInvoiceNet.toFixed(2)} zł</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSavedPackageId(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
              >
                Zamknij
              </button>
            </div>

            {/* Pasek akcji: dla ROBOCZEGO formularz wysyłki; dla WYSŁANEGO wyłącznie podgląd już wysłanego raportu (0 zł AI) */}
            {activeSavedPackage.isDraft ? (
              <div className="px-4 py-3 bg-indigo-50/80 border-b border-indigo-200 space-y-2.5 shrink-0">
                {activeSavedPackage.executiveReport && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Raport AI dla tej paczki jest już wygenerowany — nie musisz generować go ponownie.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const pkg = activeSavedPackage;
                        const existingExec = pkg.executiveReport;
                        if (!existingExec) return;
                        const focusText = savedReportFocusPrompt.trim();
                        const recipient =
                          recipientUsers.find((u) => u.uid === savedPkgRecipientUid) ?? null;
                        const nowIso = new Date().toISOString();
                        const stampedReports = pkg.reports.map((r) => ({
                          ...r,
                          obiegAkceptacji: {
                            ...r.obiegAkceptacji,
                            etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA' as const,
                            pieczatki: [
                              ...(r.obiegAkceptacji?.pieczatki ?? []),
                              {
                                rola: 'BIURO' as const,
                                osoba: activeOperator.name,
                                czasIso: nowIso,
                                decyzja: 'ZAAKCEPTOWANO' as const,
                                ...(focusText ? { komentarz: focusText } : {}),
                              },
                            ],
                          },
                        }));
                        setActiveSavedPackageId(null);
                        setReportAgentModal({
                          fullscreen: false,
                          tab: 'report',
                          status: 'done',
                          siteName: pkg.siteName,
                          supplierName:
                            pkg.reports.length > 1
                              ? `Cała budowa (${pkg.reports.length} firm)`
                              : pkg.reports[0].meta.supplierName,
                          focusPrompt:
                            existingExec.title || `Zbiorczy raport budowy ${pkg.siteName}`,
                          settlementReport: pkg.reports[0],
                          settlementReports: pkg.reports,
                          activeDeskReportId: pkg.reports[0].id,
                          report: existingExec,
                          errorMsg: null,
                          pendingSendPayload: {
                            siteName: pkg.siteName,
                            monthKey: pkg.monthKey,
                            reports: stampedReports,
                            updatedDocuments: [],
                            updatedContextDocs: [],
                            updatedSchemas: [],
                            assignedToUid: recipient?.uid,
                            assignedToName: recipient?.displayName,
                            assignedToRole:
                              recipient?.roleName || recipient?.operatorRole || 'DYREKTOR',
                            assignedToEmail: recipient?.email,
                            operatorName: activeOperator.name,
                            note: focusText || undefined,
                          },
                          sentToDirector: false,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-400 bg-white hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Podgląd raportu AI
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select
                    value={savedPkgRecipientUid}
                    onChange={(e) => setSavedPkgRecipientUid(e.target.value)}
                    className="rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                  >
                    <option value="">Odbiorca w Dyrekcji (wszyscy / Zarząd)</option>
                    {recipientUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} {u.roleName ? `(${u.roleName})` : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={savedReportFocusPrompt}
                    onChange={(e) => setSavedReportFocusPrompt(e.target.value)}
                    placeholder="Notatka Biura lub na co AI ma zwrócić uwagę (opcjonalnie)…"
                    className="md:col-span-2 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savedPkgSignConfirmed}
                      onChange={(e) => setSavedPkgSignConfirmed(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600 cursor-pointer"
                    />
                    {activeSavedPackage.executiveReport
                      ? `Podpisuję całą paczkę (${activeSavedPackage.reports.length} ${activeSavedPackage.reports.length === 1 ? 'firma' : 'firm'}) jako ${activeOperator.name} (BIURO)`
                      : `Potwierdzam gotowość paczki (${activeSavedPackage.reports.length} ${activeSavedPackage.reports.length === 1 ? 'firma' : 'firm'}) do podglądu raportu AI jako ${activeOperator.name} (BIURO)`}
                  </label>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeSavedPackage.executiveReport && (
                      <button
                        type="button"
                        disabled={savedPkgSending || !savedPkgSignConfirmed}
                        onClick={async () => {
                          const pkg = activeSavedPackage;
                          const focusText = savedReportFocusPrompt.trim();
                          const recipient = recipientUsers.find((u) => u.uid === savedPkgRecipientUid) ?? null;
                          setSavedPkgSending(true);
                          try {
                            const token = await getAuthToken();
                            const nowIso = new Date().toISOString();
                            const stampedReports = pkg.reports.map((r) => ({
                              ...r,
                              obiegAkceptacji: {
                                ...r.obiegAkceptacji,
                                etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA' as const,
                                pieczatki: [
                                  ...(r.obiegAkceptacji?.pieczatki ?? []),
                                  {
                                    rola: 'BIURO' as const,
                                    osoba: activeOperator.name,
                                    czasIso: nowIso,
                                    decyzja: 'ZAAKCEPTOWANO' as const,
                                    ...(focusText ? { komentarz: focusText } : {}),
                                  },
                                ],
                              },
                            }));
                            const res = await fetch('/api/fintable/os/settlement-reports', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                              },
                              body: JSON.stringify({
                                action: 'APPROVE_SITE_BATCH',
                                siteName: pkg.siteName,
                                monthKey: pkg.monthKey,
                                reports: stampedReports,
                                updatedDocuments: [],
                                updatedContextDocs: [],
                                updatedSchemas: [],
                                assignedToUid: recipient?.uid,
                                assignedToName: recipient?.displayName,
                                assignedToRole: recipient?.roleName || recipient?.operatorRole || 'DYREKTOR',
                                assignedToEmail: recipient?.email,
                                operatorName: activeOperator.name,
                                note: focusText || undefined,
                              }),
                            });
                            if (!res.ok) {
                              throw new Error('Nie udało się wysłać paczki do Dyrekcji.');
                            }
                            void fetchSavedSiteReports();
                            void onSyncFromFirestore();
                            if (typeof window !== 'undefined') {
                              window.dispatchEvent(new Event('pesam-acceptances-updated'));
                            }
                            setNoticeMsg(
                              `Podpisano i wysłano rozliczenie budowy „${pkg.siteName}” (${pkg.reports.length} firm) do Dyrekcji.`
                            );
                            setTimeout(() => setNoticeMsg(null), 7000);
                            setActiveSavedPackageId(null);
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Błąd wysyłki paczki do Dyrekcji.'
                            );
                          } finally {
                            setSavedPkgSending(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
                        title="Zaznacz podpis Biura powyżej, aby wysłać paczkę do Dyrekcji"
                      >
                        {savedPkgSending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Podpisz i wyślij do Dyrekcji →
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={savedPkgSending || !savedPkgSignConfirmed}
                      onClick={async () => {
                        const pkg = activeSavedPackage;
                        const focusText = savedReportFocusPrompt.trim();
                        const recipient = recipientUsers.find((u) => u.uid === savedPkgRecipientUid) ?? null;
                        setSavedPkgSending(true);
                        try {
                          const token = await getAuthToken();
                          const reportIds = pkg.reports.map((r) => r.id);
                          const nowIso = new Date().toISOString();
                          const stampedReports = pkg.reports.map((r) => ({
                            ...r,
                            obiegAkceptacji: {
                              ...r.obiegAkceptacji,
                              etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA' as const,
                              pieczatki: [
                                ...(r.obiegAkceptacji?.pieczatki ?? []),
                                {
                                  rola: 'BIURO' as const,
                                  osoba: activeOperator.name,
                                  czasIso: nowIso,
                                  decyzja: 'ZAAKCEPTOWANO' as const,
                                  ...(focusText ? { komentarz: focusText } : {}),
                                },
                              ],
                            },
                          }));

                          setActiveSavedPackageId(null);
                          setReportAgentModal({
                            fullscreen: false,
                            tab: 'report',
                            status: 'running',
                            siteName: pkg.siteName,
                            supplierName:
                              pkg.reports.length > 1
                                ? `Cała budowa (${pkg.reports.length} firm)`
                                : pkg.reports[0].meta.supplierName,
                            focusPrompt: focusText || `Zbiorczy raport budowy ${pkg.siteName}`,
                            settlementReport: pkg.reports[0],
                            settlementReports: pkg.reports,
                            activeDeskReportId: pkg.reports[0].id,
                            report: null,
                            errorMsg: null,
                            pendingSendPayload: {
                              siteName: pkg.siteName,
                              monthKey: pkg.monthKey,
                              reports: stampedReports,
                              updatedDocuments: [],
                              updatedContextDocs: [],
                              updatedSchemas: [],
                              assignedToUid: recipient?.uid,
                              assignedToName: recipient?.displayName,
                              assignedToRole: recipient?.roleName || recipient?.operatorRole || 'DYREKTOR',
                              assignedToEmail: recipient?.email,
                              operatorName: activeOperator.name,
                              note: focusText || undefined,
                            },
                            sentToDirector: false,
                          });

                          const res = await fetch('/api/fintable/os/report-agent', {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              ...(token ? { Authorization: `Bearer ${token}` } : {}),
                            },
                            body: JSON.stringify({
                              reportIds,
                              monthKey: pkg.monthKey,
                              saveToHistory: true,
                              adHocPrompt:
                                focusText ||
                                `Zbiorczy raport rozliczenia budowy „${pkg.siteName}” (${pkg.reports.length} firm, ${pkg.totalInvoiceCount} FV, ${pkg.totalWzCount} WZ) za okres ${pkg.monthKey}.`,
                            }),
                          });
                          const json = (await res.json().catch(() => null)) as {
                            success?: boolean;
                            report?: GeneratedExecutiveReport;
                            error?: string;
                          } | null;
                          if (!res.ok || !json?.success || !json.report) {
                            throw new Error(json?.error || 'Nie udało się wygenerować zbiorczego raportu AI.');
                          }
                          setReportAgentModal((prev) =>
                            prev ? { ...prev, status: 'done', report: json.report ?? null } : null
                          );
                        } catch (err) {
                          setReportAgentModal((prev) =>
                            prev
                              ? {
                                ...prev,
                                status: 'error',
                                errorMsg:
                                  err instanceof Error ? err.message : 'Błąd generowania raportu AI.',
                              }
                              : null
                          );
                        } finally {
                          setSavedPkgSending(false);
                        }
                      }}
                      className={
                        activeSavedPackage.executiveReport
                          ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-45 text-slate-700 text-xs font-bold cursor-pointer shrink-0'
                          : 'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0'
                      }
                    >
                      {savedPkgSending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {activeSavedPackage.executiveReport
                        ? 'Wygeneruj raport AI ponownie'
                        : 'Wygeneruj raport AI do podglądu →'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-4 py-2.5 bg-emerald-50/90 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  Paczka została podpisana przez Biuro i wysłana do Dyrekcji.
                </div>
                <button
                  type="button"
                  disabled={savedPkgSending}
                  onClick={async () => {
                    const pkg = activeSavedPackage;
                    setSavedPkgSending(true);
                    try {
                      const token = await getAuthToken();
                      const res = await fetch('/api/fintable/os/report-agent', {
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                      });
                      const json = (await res.json().catch(() => null)) as {
                        success?: boolean;
                        reports?: GeneratedExecutiveReport[];
                      } | null;
                      const pkgIds = new Set(pkg.reports.map((r) => r.id));
                      const siteNorm = pkg.siteName.trim().toLowerCase();
                      const existingExec =
                        (json?.reports ?? []).find((er) =>
                          (er.reportIds ?? []).some((id) => pkgIds.has(id))
                        ) ??
                        (json?.reports ?? []).find((er) =>
                          (er.siteNames ?? []).some((s) => s.trim().toLowerCase() === siteNorm) ||
                          String(er.title || '').toLowerCase().includes(siteNorm)
                        ) ??
                        null;
                      if (!existingExec) {
                        setNoticeMsg(
                          'Nie znaleziono jeszcze zapisanego raportu AI dla tej paczki w historii.'
                        );
                        setTimeout(() => setNoticeMsg(null), 5000);
                        return;
                      }
                      setActiveSavedPackageId(null);
                      setReportAgentModal({
                        fullscreen: false,
                        tab: 'report',
                        status: 'done',
                        siteName: pkg.siteName,
                        supplierName:
                          pkg.reports.length > 1
                            ? `Cała budowa (${pkg.reports.length} firm)`
                            : pkg.reports[0].meta.supplierName,
                        focusPrompt: existingExec.title || `Raport budowy ${pkg.siteName}`,
                        settlementReport: pkg.reports[0],
                        settlementReports: pkg.reports,
                        activeDeskReportId: pkg.reports[0].id,
                        report: existingExec,
                        errorMsg: null,
                        sentToDirector: true,
                      });
                    } finally {
                      setSavedPkgSending(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  {savedPkgSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  Otwórz wysłany raport AI
                </button>
              </div>
            )}

            {/* Zakładki firm (teczek) wewnątrz jednej paczki */}
            {activeSavedPackage.reports.length > 1 && (
              <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                  Teczki w paczce:
                </span>
                {activeSavedPackage.reports.map((rep) => {
                  const isTabActive = rep.id === activeSavedTabReport.id;
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setActiveSavedTabReportId(rep.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${isTabActive
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:border-indigo-400'
                        }`}
                    >
                      {rep.meta.supplierName} ({(rep.bilans?.sumaFakturNetto ?? 0).toFixed(2)} zł)
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 bg-slate-50">
              <ReportSettlementDeskTab
                reportRecord={activeSavedTabReport}
                records={records}
                contextDocs={effectiveContextDocs}
                getAuthToken={getAuthToken}
                onOpenOriginalModal={onOpenOriginalModal}
                initialAbacusMode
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
                      onOpenFullModal={onOpenOriginalModal}
                      tall
                    />
                    <DocumentQuickPreviewPane
                      doc={rightDoc}
                      roleLabel="DOKUMENT WZ"
                      highlightLp={highlightWzLp}
                      highlightLps={highlightWzLps}
                      onSelectLine={onSelectWzLp}
                      getAuthToken={getAuthToken}
                      onOpenFullModal={onOpenOriginalModal}
                      tall
                    />
                  </div>
                )}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
