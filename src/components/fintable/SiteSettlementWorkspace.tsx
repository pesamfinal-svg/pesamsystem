'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  Scale,
  Send,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import {
  applyApprovedSettlementToRecords,
  buildDefaultPresetSchema,
  extractLineDescriptors,
} from '@/lib/fintable/settlementEngine';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  OperatorProfile,
  SettlementChatMessage,
  SettlementLearnedAlias,
  SettlementLineMatch,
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
  onApproveSettlement: (updatedRecords: IncomingDocumentRecord[], run: SettlementRunResult) => Promise<void>;
  onSyncFromFirestore: () => Promise<void>;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  isSyncingFirestore?: boolean;
}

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
}: {
  doc: IncomingDocumentRecord | null;
  roleLabel: string;
  highlightLp?: number | null;
  getAuthToken: () => Promise<string | null>;
  onOpenFullModal: (rec: IncomingDocumentRecord) => void;
}) {
  const [tab, setTab] = useState<'scan' | 'json'>('scan');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);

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

  if (!doc) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
        Kliknij wiersz w tabeli lub zakładkę powyżej, aby otworzyć {roleLabel}.
      </div>
    );
  }

  const lines = extractLineDescriptors(doc, false);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col h-[460px]">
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

      <div className="flex-1 overflow-auto bg-slate-50 p-2">
        {tab === 'scan' ? (
          loadingPreview ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Ładowanie podglądu...
            </div>
          ) : previewUrl ? (
            previewMime.includes('pdf') ? (
              <iframe
                src={previewUrl}
                title={doc.dokument.numer}
                className="w-full h-full border-0 rounded bg-white"
              />
            ) : (
              <img
                src={previewUrl}
                alt={doc.dokument.numer}
                className="w-full h-auto rounded border border-slate-200 bg-white"
              />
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
  const [pinnedLeftDocId, setPinnedLeftDocId] = useState<string | null>(null);
  const [pinnedRightDocId, setPinnedRightDocId] = useState<string | null>(null);
  const [highlightInvLp, setHighlightInvLp] = useState<number | null>(null);
  const [highlightWzLp, setHighlightWzLp] = useState<number | null>(null);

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
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/execute-settlement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          siteName: activeSiteBucket.siteName,
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          invoices: activeSupplier.openInvoices,
          wzDocs: activeSupplier.allDocs.filter(isWzDoc),
          schema: schemaToUse,
          manualPairHints: manualHints,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        result?: SettlementRunResult;
        suggestedAliases?: SettlementLearnedAlias[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.result) {
        throw new Error(json.error || 'Nie udało się wykonać rozliczenia ze schematu.');
      }
      setRunResult(json.result);
      setSuggestedAliases(json.suggestedAliases || []);
      if (json.result.invoiceIds[0]) setPinnedLeftDocId(json.result.invoiceIds[0]);
      if (json.result.wzIdsMatched[0]) setPinnedRightDocId(json.result.wzIdsMatched[0]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd uruchamiania rozliczenia.');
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
          siteName: activeSiteBucket.siteName,
          supplierNip: activeSupplier.supplierNip,
          supplierName: activeSupplier.supplierName,
          userPrompt: promptText.trim(),
          invoices: activeSupplier.openInvoices,
          wzDocs: activeSupplier.allDocs.filter(isWzDoc),
          existingSchema: activeSchema || draftSchema,
          lastRunResult: runResult,
          chatHistory: chatMessages,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        modelUsed?: string;
        replyPl?: string;
        clarificationChips?: string[];
        proposedSchema?: SettlementSchema;
        overridePairHints?: SettlementSemanticPairHint[];
        error?: string;
      };
      if (!res.ok || !json.success) {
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

      // If expert returned specific override pair hints on an active schema, re-run immediately!
      if (json.overridePairHints && json.overridePairHints.length > 0 && (activeSchema || json.proposedSchema)) {
        await callExecuteWithFlash(json.proposedSchema || activeSchema!, json.overridePairHints);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd rozmowy z Gemini 4.');
    } finally {
      setIsConsultingGemini4(false);
    }
  };

  const handleSaveDraftSchemaAndRun = async (schemaToSave: SettlementSchema) => {
    onSaveSchema(schemaToSave);
    setDraftSchema(null);
    setNoticeMsg(
      `Zapisano schemat dla dostawcy ${schemaToSave.supplierName} (NIP ${schemaToSave.supplierNip}) — będzie działał na każdej kolejnej budowie! Uruchamiam Flash + JS...`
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

  const handleApproveCurrentRun = async () => {
    if (!runResult) return;
    setIsApproving(true);
    try {
      const updated = applyApprovedSettlementToRecords(records, runResult, activeOperator.name);
      await onApproveSettlement(updated, runResult);
      setNoticeMsg(
        `✅ Zatwierdzono rozliczenie budowy ${runResult.siteName} (${runResult.supplierName}). Wszystkie WZ i miniaturki ~200 KB zostały zachowane w systemie, a do telefonów Android wysłano sygnał skasowania ciężkich zdjęć HD.`
      );
      setRunResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się zatwierdzić rozliczenia.');
    } finally {
      setIsApproving(false);
    }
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
    <div className="space-y-4">
      {/* Górny pasek modułu rozliczeń */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-blue-700" />
            <span>Moduł Rozliczeń Budów (WZ ↔ Faktura) — QDŁATY OS</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            <strong>Gemini 4 (Architekt)</strong> tworzy schemat dla dostawcy po NIP i odpowiada na Twoje pytania ·{' '}
            <strong>Flash-Lite + JS</strong> automatycznie rozlicza kolejne budowy wg zapisanego schematu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncingFirestore}
            onClick={() => void onSyncFromFirestore()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingFirestore ? 'animate-spin' : ''}`} />
            <span>{isSyncingFirestore ? 'Synchronizuję WZ z terenu...' : 'Pobierz WZ z Firestore / Placu'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSplitViewer((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
              showSplitViewer
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Biurko 2 dokumentów</span>
          </button>
        </div>
      </div>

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
          </div>

          {/* GŁÓWNY PANEL ROBOCZY */}
          <div className="lg:col-span-9 space-y-4">
            {activeSiteBucket && activeSupplier && (
              <>
                {/* Karta wybranego dostawcy + akcje Rozlicz / Architekt Gemini 4 */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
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
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Otwarte faktury: <strong>{activeSupplier.openInvoices.length}</strong> · Otwarte WZ:{' '}
                        <strong>{activeSupplier.openWzDocs.length}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSchema ? (
                        <>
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
                            <span>⚡ Rozlicz ze schematu (Flash + JS)</span>
                          </button>
                          <button
                            type="button"
                            disabled={isConsultingGemini4}
                            onClick={() =>
                              void callGemini4Architect(
                                'DESIGN_SCHEMA',
                                'Przejrzyj aktualny schemat tego dostawcy i zasugeruj ewentualne usprawnienia.'
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 px-3 py-2 text-xs font-bold text-purple-900 cursor-pointer disabled:opacity-40"
                          >
                            <Bot className="h-3.5 w-3.5" />
                            <span>🧠 Edytuj schemat (Gemini 4)</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isConsultingGemini4}
                            onClick={() => void callGemini4Architect('DESIGN_SCHEMA', '')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer disabled:opacity-40"
                          >
                            {isConsultingGemini4 ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Bot className="h-3.5 w-3.5" />
                            )}
                            <span>🧠 Ustal schemat rozliczenia z Gemini 4</span>
                          </button>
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
                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            Szybki preset: Typ Ogrodnik (po budowie, WZ ≥ FV)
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
                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            Szybki preset: Typ CMB (po nr WZ)
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {activeSchema && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900">
                          🟢 Aktywny schemat dostawcy v{activeSchema.version}: {activeSchema.schemaName}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                          {activeSchema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
                            ? 'Łączenie: po numerach WZ z faktury'
                            : 'Łączenie: pula otwartych WZ z budowy'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                          Ceny: {activeSchema.pricePolicy.mode}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                          Aliasy: {activeSchema.learnedItemAliases.length}
                        </span>
                      </div>
                      <p className="text-slate-600">{activeSchema.verbalGuidelines}</p>
                    </div>
                  )}
                </div>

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
                    <div className="rounded-xl border border-emerald-300 bg-white p-3 space-y-2 text-xs">
                      <div className="font-extrabold text-emerald-900">
                        ✨ Proponowany Schemat Dostawcy (do zapisania dla NIP {draftSchema.supplierNip}):
                      </div>
                      <div className="text-slate-700">
                        <strong>{draftSchema.schemaName}</strong> — {draftSchema.verbalGuidelines}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-600">
                        <span>Łączenie: {draftSchema.documentLinking}</span>
                        <span>·</span>
                        <span>Ceny: {draftSchema.pricePolicy.mode}</span>
                        <span>·</span>
                        <span>Transport osobno: {draftSchema.completenessPolicy.separateTransportAndPallets ? 'TAK' : 'NIE'}</span>
                      </div>
                      <div className="flex justify-end gap-2">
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
                          ✅ Zapisz schemat dla dostawcy i uruchom Flash + JS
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

                {/* WYNIK ROZLICZENIA (Live Trace AI + KPI + Matryca połączeń WZ ↔ FV) */}
                {runResult && (
                  <div className="space-y-4">
                    {/* Pasek żywego śladu AI: co robiło AI krok po kroku */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-blue-600" />
                          <span>Co zrobiło AI (Ślad wykonania schematu — {runResult.executorModel})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={exportCsvCard}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Karta Spięcia CSV</span>
                          </button>
                          <button
                            type="button"
                            disabled={isApproving}
                            onClick={() => void handleApproveCurrentRun()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {isApproving
                                ? 'Zatwierdzanie...'
                                : 'Zatwierdź rozliczenie (i wyczyść HD na telefonach)'}
                            </span>
                          </button>
                        </div>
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
                    </div>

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
                          {runResult.summary.priceAlertCount +
                            runResult.summary.extraInvoiceLinesCount +
                            runResult.summary.missingWzDocsCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                        <div className="text-[10px] font-bold uppercase text-amber-800">Otwarte resztki WZ</div>
                        <div className="text-sm font-black font-mono text-amber-900 mt-0.5">
                          {runResult.summary.openWzRemaindersCount} poz.
                        </div>
                      </div>
                    </div>

                    {/* Alerty brakujących dokumentów WZ (np. CMB) */}
                    {runResult.missingWzAlerts.length > 0 && (
                      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 space-y-2">
                        <div className="text-xs font-black text-rose-900 flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-rose-600" />
                          <span>Brakujące dokumenty WZ w systemie ({runResult.missingWzAlerts.length})</span>
                        </div>
                        {runResult.missingWzAlerts.map((al, i) => (
                          <div
                            key={`${al.invoiceDocumentId}-${al.missingWzNumber}-${i}`}
                            className="text-xs text-rose-800 bg-white rounded-xl border border-rose-200 px-3 py-2"
                          >
                            🚨 {al.messagePl}
                          </div>
                        ))}
                      </div>
                    )}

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

                    {/* MATRYCA POŁĄCZEŃ POZYCJI WZ ↔ FAKTURA */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <FileSpreadsheet className="h-4 w-4 text-blue-700" />
                          <span>Matryca połączeń pozycji Faktura ↔ WZ ({runResult.lineMatches.length})</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Kliknij wiersz, aby otworzyć powiązaną WZ i Fakturę w Biurku 2 dokumentów
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50/70 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                              <th className="p-2.5">Pozycja na Fakturze</th>
                              <th className="p-2.5">Powiązane WZ (źródła)</th>
                              <th className="p-2.5 text-right">Ilość FV / WZ</th>
                              <th className="p-2.5 text-right">Netto WZ → FV</th>
                              <th className="p-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {runResult.lineMatches.map((m) => {
                              const pill = statusPill(m.status);
                              const isExp = Boolean(expandedRows[m.id]);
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
                                    className="hover:bg-blue-50/40 cursor-pointer"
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
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="p-2.5">
                                      {m.wzSources.length === 0 ? (
                                        <span className="text-[11px] text-slate-400 italic">Brak powiązanej WZ</span>
                                      ) : (
                                        <div className="flex flex-wrap gap-1">
                                          {m.wzSources.map((s, idx) => (
                                            <span
                                              key={`${s.wzDocumentId}-${s.wzLineLp}-${idx}`}
                                              className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[10px] font-bold text-blue-900"
                                            >
                                              {s.wzNumber} ({s.wzQuantityAllocated} {s.wzUnit})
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
                                      {m.discountNetPln !== null && Math.abs(m.discountNetPln) > 0.01 && (
                                        <div
                                          className={`text-[10px] font-bold ${
                                            m.discountNetPln > 0 ? 'text-teal-700' : 'text-rose-700'
                                          }`}
                                        >
                                          {m.discountNetPln > 0
                                            ? `Rabat -${m.discountNetPln.toFixed(2)} zł (${m.discountPct?.toFixed(1)}%)`
                                            : `Drożej +${Math.abs(m.discountNetPln).toFixed(2)} zł`}
                                        </div>
                                      )}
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
                                                  setShowSplitViewer(true);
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
                                setShowSplitViewer(true);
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
                  </div>
                )}

                {/* WIELODOKUMENTOWE BIURKO PORÓWNAWCZE (Szybkie oglądanie kilku dokumentów w jednym miejscu) */}
                {showSplitViewer && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <Columns2 className="h-4 w-4 text-blue-700" />
                        <span>Biurko Wielodokumentowe — szybkie przełączanie Faktur i WZ</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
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
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <DocumentQuickPreviewPane
                        doc={pinnedLeftDocId ? docById.get(pinnedLeftDocId) || null : null}
                        roleLabel="FAKTURA"
                        highlightLp={highlightInvLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={onOpenOriginalModal}
                      />
                      <DocumentQuickPreviewPane
                        doc={pinnedRightDocId ? docById.get(pinnedRightDocId) || null : null}
                        roleLabel="DOKUMENT WZ"
                        highlightLp={highlightWzLp}
                        getAuthToken={getAuthToken}
                        onOpenFullModal={onOpenOriginalModal}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
