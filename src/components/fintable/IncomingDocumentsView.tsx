'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileCheck2,
  LayoutPanelLeft,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { formatCategoryFullLabel } from '@/lib/fintable/categoryCatalog';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type { DocumentApprovalStatus, IncomingDocumentRecord, RoutingPath } from '@/lib/fintable/types';
import type { OriginalPreviewRequest } from './OriginalDocumentModal';

interface IncomingDocumentsViewProps {
  records: IncomingDocumentRecord[];
  initialSelectedId?: string | null;
  onDeleteRecord: (documentId: string) => void;
  onClearAllRecords: () => void;
  onUpdateApproval?: (documentId: string, nextStatus: 'PODPISANY_RECZNIE' | 'ZAKWESTIONOWANY') => void;
  onOpenOriginal?: (req: OriginalPreviewRequest) => void;
  onOpenInWorkspace?: (documentId: string, lineNo?: number | null) => void;
  onAnalyzeInFintable?: (record: IncomingDocumentRecord) => void;
}

type StatusFilter = 'ALL' | 'VERIFIED' | 'ERROR';
type RoutingFilter = 'ALL' | RoutingPath;

type DocBranchKey =
  | 'meta'
  | 'obiegPodpisow'
  | 'kontrolaZasadBudowy'
  | 'strony'
  | 'dokument'
  | 'tabelaPozycji'
  | 'podsumowanie'
  | 'audytMatematyczny'
  | 'polaDodatkowe';

const ALL_DOC_BRANCHES: DocBranchKey[] = [
  'meta',
  'obiegPodpisow',
  'kontrolaZasadBudowy',
  'strony',
  'dokument',
  'tabelaPozycji',
  'podsumowanie',
  'audytMatematyczny',
  'polaDodatkowe',
];

function approvalStatusLabel(status?: DocumentApprovalStatus): { text: string; className: string } {
  switch (status) {
    case 'PODPISANY_AUTOMATYCZNIE':
      return { text: 'Podpisany (auto · kierownik)', className: 'text-emerald-700 font-semibold' };
    case 'PODPISANY_RECZNIE':
      return { text: 'Podpisany ręcznie', className: 'text-emerald-700 font-semibold' };
    case 'NIE_WYMAGA_PODPISU':
      return { text: 'Nie wymaga podpisu kierownika', className: 'text-slate-600 font-semibold' };
    case 'DO_DECYZJI_BIURA':
      return { text: 'Do decyzji Biura', className: 'text-indigo-700 font-semibold' };
    case 'ZAKWESTIONOWANY':
      return { text: 'Zakwestionowany', className: 'text-red-700 font-semibold' };
    default:
      return { text: 'Oczekuje na podpis', className: 'text-amber-700 font-semibold' };
  }
}

function routingPathLabel(path: RoutingPath): string {
  switch (path) {
    case 'FAST_PATH':
      return 'Szybka ścieżka (Flash)';
    case 'ESCALATED_AFTER_CIRCUIT_BREAKER':
      return 'Eskalacja (Circuit Breaker)';
    case 'FIRST_SCAN_HEAVY':
      return 'Pierwszy skan / Weryfikacja';
  }
}

function LeafRow({
  jsonKey,
  label,
  value,
  monoValue = false,
}: {
  jsonKey: string;
  label: string;
  value: React.ReactNode;
  monoValue?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 px-3 text-xs border-t border-slate-100 first:border-t-0">
      <div className="sm:col-span-4 flex flex-col">
        <span className="font-mono text-[11px] text-slate-500">{jsonKey}</span>
        <span className="text-[11px] text-slate-600">{label}</span>
      </div>
      <div
        className={`sm:col-span-8 text-slate-900 break-words ${
          monoValue ? 'font-mono text-[11px] tabular-nums' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export function IncomingDocumentsView({
  records,
  initialSelectedId,
  onDeleteRecord,
  onClearAllRecords,
  onUpdateApproval,
  onOpenOriginal,
  onOpenInWorkspace,
  onAnalyzeInFintable,
}: IncomingDocumentsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [routingFilter, setRoutingFilter] = useState<RoutingFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId ?? records[0]?.meta.documentId ?? ''
  );

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);
  const [viewMode, setViewMode] = useState<'tree' | 'json'>('tree');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [openBranches, setOpenBranches] = useState<Record<DocBranchKey, boolean>>({
    meta: true,
    obiegPodpisow: true,
    kontrolaZasadBudowy: true,
    strony: true,
    dokument: true,
    tabelaPozycji: true,
    podsumowanie: true,
    audytMatematyczny: true,
    polaDodatkowe: true,
  });

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter === 'VERIFIED' && rec.audytMatematyczny.status !== 'SPÓJNY_MATEMATYCZNIE') {
        return false;
      }
      if (statusFilter === 'ERROR' && rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE') {
        return false;
      }
      if (routingFilter !== 'ALL' && rec.meta.routingPath !== routingFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.dokument.numer.toLowerCase().includes(q) ||
        rec.dostawca.nazwa.toLowerCase().includes(q) ||
        rec.dostawca.nip.toLowerCase().includes(q) ||
        rec.dokument.typ.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter, routingFilter]);

  const activeRecord = useMemo(
    () =>
      filteredRecords.find((r) => r.meta.documentId === selectedId) ??
      filteredRecords[0] ??
      null,
    [filteredRecords, selectedId]
  );

  const toggleBranch = (key: DocBranchKey) =>
    setOpenBranches((prev) => ({ ...prev, [key]: !prev[key] }));

  const setAllBranches = (open: boolean) => {
    const next = {} as Record<DocBranchKey, boolean>;
    for (const k of ALL_DOC_BRANCHES) next[k] = open;
    setOpenBranches(next);
  };

  const handleCopyJson = async (rec: IncomingDocumentRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(rec, null, 2));
      setCopiedId(rec.meta.documentId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in iframe fallback ignored silently
    }
  };

  const handleDownloadJson = (rec: IncomingDocumentRecord) => {
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rec.meta.documentId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderBranchHeader = (key: DocBranchKey, jsonKey: string, title: string, summary: string) => {
    const isOpen = openBranches[key];
    return (
      <button
        type="button"
        onClick={() => toggleBranch(key)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100/80 text-left transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          )}
          <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">{jsonKey}</span>
          <span className="text-xs font-medium text-slate-800 truncate">{title}</span>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">{summary}</span>
      </button>
    );
  };

  return (
    <div className="space-y-5" data-testid="incoming-documents-view">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Szukaj po numerze, dostawcy, NIP lub typie..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive status filter segmented control */}
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {(
              [
                ['ALL', 'Wszystkie'],
                ['VERIFIED', 'Spójne 100%'],
                ['ERROR', 'Do weryfikacji'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  statusFilter === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Interactive routing path filter segmented control */}
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {(
              [
                ['ALL', 'Wszystkie ścieżki'],
                ['FAST_PATH', 'Szybka (Flash)'],
                ['ESCALATED_AFTER_CIRCUIT_BREAKER', 'Circuit Breaker'],
                ['FIRST_SCAN_HEAVY', '1. skan'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRoutingFilter(val)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  routingFilter === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List of Processed Incoming Documents */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Spływające dokumenty ({filteredRecords.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Moduł 2 · ujednolicony JSON bez AI (0 zł)
              </p>
            </div>

            {records.length > 0 &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearAllRecords();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 rounded hover:bg-red-800 transition-colors"
                  >
                    Usuń ({records.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2 py-1 text-xs font-medium text-slate-600 border border-slate-300 rounded hover:bg-slate-50"
                  >
                    Anuluj
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Wyczyść
                </button>
              ))}
          </div>

          {filteredRecords.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1">
              <p className="font-medium text-slate-700">Brak zapisanych spływających dokumentów.</p>
              <p>
                Przeanalizuj dowolny dokument w zakładce Analizator Dokumentu — Moduł 2 automatycznie
                złoży tutaj jego ustandaryzowany JSON.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
              {filteredRecords.map((rec) => {
                const isSelected = activeRecord?.meta.documentId === rec.meta.documentId;
                const isOk = rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE';
                return (
                  <div
                    key={rec.meta.documentId}
                    className={`flex items-start justify-between gap-2 px-3.5 py-2.5 transition-colors ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(rec.meta.documentId)}
                      className="text-left flex-1 min-w-0 space-y-0.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate font-mono">
                          {rec.dokument.numer}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 shrink-0">
                          {rec.podsumowanie.razemBrutto !== null
                            ? `${fmtMoney(rec.podsumowanie.razemBrutto)} ${rec.dokument.waluta}`
                            : '—'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 truncate">{rec.dostawca.nazwa}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {rec.dokument.typ} · v{rec.meta.templateVersion} ·{' '}
                        <span className={isOk ? 'text-emerald-700 font-sans font-medium' : 'text-red-700 font-sans font-medium'}>
                          {isOk ? 'Spójny 100%' : 'Do weryfikacji'}
                        </span>{' '}
                        ·{' '}
                        <span className="font-sans">
                          {rec.meta.routingPath === 'FAST_PATH'
                            ? 'Flash'
                            : rec.meta.routingPath === 'ESCALATED_AFTER_CIRCUIT_BREAKER'
                              ? 'Circuit Breaker'
                              : '1. skan'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`Usuń dokument ${rec.dokument.numer}`}
                      onClick={() => onDeleteRecord(rec.meta.documentId)}
                      className="p-1 text-slate-400 hover:text-red-600 transition-colors shrink-0 mt-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail Panel: Standardized Document JSON Tree or Raw JSON */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {activeRecord ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    <span className="font-mono text-blue-700">{activeRecord.dokument.typ}</span>{' '}
                    {activeRecord.dokument.numer} · {activeRecord.dostawca.nazwa}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    NIP: {activeRecord.dostawca.nip} · Wzorzec v{activeRecord.meta.templateVersion} (
                    {activeRecord.meta.templateLifecycleStatus}) ·{' '}
                    <span className="font-sans text-slate-700 font-medium">
                      {routingPathLabel(activeRecord.meta.routingPath)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('tree')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors ${
                        viewMode === 'tree'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Drzewo Dokumentu
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('json')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors ${
                        viewMode === 'json'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Surowy JSON
                    </button>
                  </div>

                  {onAnalyzeInFintable &&
                    typeof activeRecord.polaDodatkowe?.storagePath === 'string' &&
                    activeRecord.polaDodatkowe.storagePath.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAnalyzeInFintable(activeRecord)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                          activeRecord.polaDodatkowe?.needsSchemaBuilding ||
                          activeRecord.audytMatematyczny.status !== 'SPÓJNY_MATEMATYCZNIE'
                            ? 'text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs'
                            : 'text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100'
                        }`}
                        title="Załaduj zdjęcie tego dokumentu do Analizatora FinTable i zbuduj pełny schemat + kwoty"
                      >
                        <span>🧠</span>
                        <span>
                          {activeRecord.polaDodatkowe?.needsSchemaBuilding
                            ? 'Zbuduj schemat w FinTable'
                            : 'Przeanalizuj w FinTable'}
                        </span>
                      </button>
                    )}

                  {onOpenInWorkspace && (
                    <button
                      type="button"
                      onClick={() => onOpenInWorkspace(activeRecord.meta.documentId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
                    >
                      <LayoutPanelLeft className="w-3.5 h-3.5" />
                      Kartka i fiszki
                    </button>
                  )}

                  {onOpenOriginal && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenOriginal({
                          documentId: activeRecord.meta.documentId,
                          documentNumber: activeRecord.dokument.numer,
                          supplierName: activeRecord.dostawca.nazwa,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Podgląd oryginału
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyJson(activeRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                  >
                    {copiedId === activeRecord.meta.documentId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === activeRecord.meta.documentId ? 'Skopiowano' : 'Kopiuj JSON'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadJson(activeRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Pobierz JSON
                  </button>
                </div>
              </div>

              <div className="p-4">
                {viewMode === 'json' ? (
                  <pre className="text-[11px] font-mono bg-slate-950 text-slate-100 p-4 rounded-md overflow-x-auto max-h-[640px] leading-relaxed">
                    {JSON.stringify(activeRecord, null, 2)}
                  </pre>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono">
                        documentId:{' '}
                        <span className="text-slate-800 font-medium">
                          {activeRecord.meta.documentId}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAllBranches(true)}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Rozwiń drzewo
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => setAllBranches(false)}
                          className="text-slate-600 hover:underline font-medium"
                        >
                          Zwiń wszystko
                        </button>
                      </div>
                    </div>

                    {/* 1. META & ROUTING */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'meta',
                        'meta',
                        'Metadane przetwarzania i diagnostyka Modułu 0',
                        `${activeRecord.meta.routingPath} · v${activeRecord.meta.templateVersion}`
                      )}
                      {openBranches.meta && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="meta.templateId"
                            label="Użyty wzorzec i wersja"
                            value={`${activeRecord.meta.templateId} · v${activeRecord.meta.templateVersion} (${activeRecord.meta.templateLifecycleStatus})`}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="meta.routingPath"
                            label="Ścieżka przetwarzania"
                            value={routingPathLabel(activeRecord.meta.routingPath)}
                          />
                          <LeafRow
                            jsonKey="meta.matcherDiagnostics"
                            label="Diagnostyka routera (NIP + Levenshtein + Odcisk kolumn)"
                            value={`NIP=${activeRecord.meta.matcherDiagnostics.nipMatched ? activeRecord.meta.matcherDiagnostics.matchedNip : 'brak'} (${activeRecord.meta.matcherDiagnostics.supplierSource}) · Typ=${activeRecord.meta.matcherDiagnostics.docTypeStatus}${activeRecord.meta.matcherDiagnostics.docTypeMatchedVia ? `/${activeRecord.meta.matcherDiagnostics.docTypeMatchedVia}` : ''}${activeRecord.meta.matcherDiagnostics.titleEditDistance !== undefined ? ` (dist=${activeRecord.meta.matcherDiagnostics.titleEditDistance})` : ''} · Odcisk kolumn=${activeRecord.meta.matcherDiagnostics.headerFingerprintMatched ? 'OK' : 'DRIFT'}${activeRecord.meta.matcherDiagnostics.circuitBreakerTriggered ? ' · CIRCUIT BREAKER' : ''}`}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="meta.modelStrategy"
                            label="Strategia modeli"
                            value={activeRecord.meta.modelStrategy}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="meta.originalFileName"
                            label="Oryginalny plik skanu (IndexedDB)"
                            value={
                              activeRecord.meta.originalFileName
                                ? `${activeRecord.meta.originalFileName}${activeRecord.meta.originalMimeType ? ` (${activeRecord.meta.originalMimeType})` : ''}`
                                : 'Brak przypiętego pliku (starszy rekord — otwórz Podgląd oryginału, aby podpiąć)'
                            }
                            monoValue={Boolean(activeRecord.meta.originalFileName)}
                          />
                          {activeRecord.meta.zrodloUrzadzenia && (
                            <LeafRow
                              jsonKey="meta.zrodloUrzadzenia"
                              label="Urządzenie źródłowe (skąd wgrano skan)"
                              value={`${activeRecord.meta.zrodloUrzadzenia.deviceLabel} · ID ${activeRecord.meta.zrodloUrzadzenia.deviceId} · ${activeRecord.meta.zrodloUrzadzenia.deviceType} · ${activeRecord.meta.zrodloUrzadzenia.platform} / ${activeRecord.meta.zrodloUrzadzenia.browser}${activeRecord.meta.zrodloUrzadzenia.screenResolution ? ` · ${activeRecord.meta.zrodloUrzadzenia.screenResolution}` : ''}${activeRecord.meta.zrodloUrzadzenia.timezone ? ` · ${activeRecord.meta.zrodloUrzadzenia.timezone}` : ''}`}
                              monoValue
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* 1B. OBIEG PODPISÓW (KTO WPROWADZIŁ -> AUTO PODPIS KIEROWNIKA LUB OCZEKUJE) */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'obiegPodpisow',
                        'obiegPodpisow',
                        'Obieg podpisów i weryfikacja osoby wprowadzającej',
                        approvalStatusLabel(activeRecord.obiegPodpisow?.status).text
                      )}
                      {openBranches.obiegPodpisow && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="obiegPodpisow.status"
                            label="Status podpisu"
                            value={
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={
                                    approvalStatusLabel(activeRecord.obiegPodpisow?.status).className
                                  }
                                >
                                  {approvalStatusLabel(activeRecord.obiegPodpisow?.status).text}
                                </span>
                                {onUpdateApproval &&
                                  activeRecord.obiegPodpisow?.status !== 'PODPISANY_AUTOMATYCZNIE' &&
                                  activeRecord.obiegPodpisow?.status !== 'PODPISANY_RECZNIE' &&
                                  activeRecord.obiegPodpisow?.status !== 'NIE_WYMAGA_PODPISU' && (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateApproval(
                                            activeRecord.meta.documentId,
                                            'PODPISANY_RECZNIE'
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                      >
                                        <FileCheck2 className="h-3 w-3" />
                                        Podpisz dokument
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateApproval(
                                            activeRecord.meta.documentId,
                                            'ZAKWESTIONOWANY'
                                          )
                                        }
                                        className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                                      >
                                        Zakwestionuj
                                      </button>
                                    </div>
                                  )}
                              </div>
                            }
                          />
                          <LeafRow
                            jsonKey="obiegPodpisow.wprowadzil"
                            label="Osoba wprowadzająca"
                            value={
                              activeRecord.obiegPodpisow
                                ? `${activeRecord.obiegPodpisow.wprowadzil.osoba} (${activeRecord.obiegPodpisow.wprowadzil.rola})${activeRecord.obiegPodpisow.wprowadzil.email ? ` · ${activeRecord.obiegPodpisow.wprowadzil.email}` : ''}`
                                : 'Starszy rekord (brak danych operatora)'
                            }
                          />
                          {activeRecord.obiegPodpisow?.przypisanyKierownikBudowy && (
                            <LeafRow
                              jsonKey="obiegPodpisow.przypisanyKierownikBudowy"
                              label="Kierownik przypisany do budowy"
                              value={activeRecord.obiegPodpisow.przypisanyKierownikBudowy}
                            />
                          )}
                          {activeRecord.obiegPodpisow?.podpisal && (
                            <LeafRow
                              jsonKey="obiegPodpisow.podpisal"
                              label="Podpisał(a)"
                              value={`${activeRecord.obiegPodpisow.podpisal} (${activeRecord.obiegPodpisow.podpisanoIso?.slice(0, 16).replace('T', ' ') ?? ''})`}
                              monoValue
                            />
                          )}
                          <LeafRow
                            jsonKey="obiegPodpisow.powodStatusu"
                            label="Uzasadnienie statusu"
                            value={
                              activeRecord.obiegPodpisow?.powodStatusu ??
                              'Wymaga podpisu kierownika budowy.'
                            }
                          />
                          {activeRecord.weryfikacjaPodpisuFizycznego && (
                            <LeafRow
                              jsonKey="weryfikacjaPodpisuFizycznego"
                              label="Weryfikacja odręcznego podpisu (SVG + ICP)"
                              value={
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-emerald-700">
                                    {activeRecord.weryfikacjaPodpisuFizycznego.pracownikNazwa ||
                                      'Dopasowany pracownik'}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.pracownikTelefon
                                      ? ` · tel. ${activeRecord.weryfikacjaPodpisuFizycznego.pracownikTelefon}`
                                      : ''}
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                                    score {activeRecord.weryfikacjaPodpisuFizycznego.score.toFixed(2)} · skala{' '}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.skala.toFixed(2)}× · obrót{' '}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.obrotStopnie >= 0
                                      ? '+'
                                      : ''}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.obrotStopnie.toFixed(1)}° · błąd{' '}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.bladProcentRozmiaru.toFixed(1)}% ·{' '}
                                    {activeRecord.weryfikacjaPodpisuFizycznego.wycinekEtykieta} (
                                    {activeRecord.weryfikacjaPodpisuFizycznego.zweryfikowanoIso
                                      .slice(0, 16)
                                      .replace('T', ' ')}
                                    )
                                  </div>
                                </div>
                              }
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* 1C. KONTROLA ZASAD ZAKUPOWYCH SZEFA (0 ZŁ AI) */}
                    {activeRecord.kontrolaZasadBudowy && (
                      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                        {renderBranchHeader(
                          'kontrolaZasadBudowy',
                          'kontrolaZasadBudowy',
                          'Kontrola zasad zakupowych szefa (0 zł AI)',
                          activeRecord.kontrolaZasadBudowy.maNaruszenia
                            ? `${activeRecord.kontrolaZasadBudowy.naruszenia.length} alert(y)`
                            : 'Zgodny z zasadami'
                        )}
                        {openBranches.kontrolaZasadBudowy && (
                          <div className="border-t border-slate-200">
                            {!activeRecord.kontrolaZasadBudowy.maNaruszenia ? (
                              <div className="px-3 py-2 text-xs text-emerald-700 font-medium">
                                Brak naruszeń zasad zakupowych zdefiniowanych dla tej budowy.
                              </div>
                            ) : (
                              activeRecord.kontrolaZasadBudowy.naruszenia.map((v, i) => (
                                <LeafRow
                                  key={`${v.ruleId}_${v.lineLp}_${i}`}
                                  jsonKey={`naruszenie[${i}] · Lp.${v.lineLp}`}
                                  label={`${v.severity === 'BLOCK' ? 'BLOKADA' : 'OSTRZEŻENIE'} · kat. ${v.categoryId}`}
                                  value={
                                    <span className="text-amber-900">
                                      <ShieldAlert className="inline h-3.5 w-3.5 mr-1 text-amber-600" />
                                      <strong>{v.productName}</strong> — {v.reason}
                                    </span>
                                  }
                                />
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2. DOSTAWCA & NABYWCA */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'strony',
                        'dostawca / nabywca',
                        'Strony transakcji',
                        `NIP: ${activeRecord.dostawca.nip}`
                      )}
                      {openBranches.strony && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="dostawca"
                            label="Sprzedawca / Wystawca"
                            value={`${activeRecord.dostawca.nazwa} · NIP: ${activeRecord.dostawca.nip}${activeRecord.dostawca.adres ? ` · ${activeRecord.dostawca.adres}` : ''}`}
                          />
                          <LeafRow
                            jsonKey="nabywca"
                            label="Nabywca / Odbiorca"
                            value={`${activeRecord.nabywca.nazwa} · NIP: ${activeRecord.nabywca.nip}${activeRecord.nabywca.adres ? ` · ${activeRecord.nabywca.adres}` : ''}`}
                          />
                        </div>
                      )}
                    </div>

                    {/* 3. DOKUMENT */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'dokument',
                        'dokument',
                        'Dane nagłówkowe dokumentu',
                        `${activeRecord.dokument.typ} · ${activeRecord.dokument.dataWystawienia || '—'}`
                      )}
                      {openBranches.dokument && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="dokument.typ"
                            label="Typ dokumentu"
                            value={activeRecord.dokument.typ}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="dokument.numer"
                            label="Numer dokumentu"
                            value={activeRecord.dokument.numer}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="dokument.dataWystawienia"
                            label="Data wystawienia"
                            value={activeRecord.dokument.dataWystawienia || '—'}
                            monoValue
                          />
                          <LeafRow
                            jsonKey="dokument.waluta"
                            label="Waluta"
                            value={activeRecord.dokument.waluta}
                            monoValue
                          />
                        </div>
                      )}
                    </div>

                    {/* 4. TABELA POZYCJI (WYDRUK vs WIRTUALNE) */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'tabelaPozycji',
                        'tabelaPozycji',
                        'Pozycje dokumentu (rozdział: Wydruk Flash vs Wirtualne JS)',
                        `${activeRecord.tabelaPozycji.length} pozycji`
                      )}
                      {openBranches.tabelaPozycji && (
                        <div className="border-t border-slate-200 divide-y divide-slate-200">
                          {activeRecord.tabelaPozycji.map((row) => (
                            <div key={row.lp} className="p-3 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                                    Pozycja #{row.lp}
                                  </span>
                                  {row.klasyfikacja && (
                                    <span className="text-[11px] text-slate-600">
                                      · <strong className="font-mono text-blue-700">{row.klasyfikacja.categoryId}</strong>{' '}
                                      {formatCategoryFullLabel(row.klasyfikacja.categoryId)}
                                      {row.klasyfikacja.usageTag ? ` (${row.klasyfikacja.usageTag})` : ''}
                                      {' · '}
                                      <span className="font-mono text-slate-500">{row.klasyfikacja.itemType}</span>
                                    </span>
                                  )}
                                </div>
                                {onOpenOriginal && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenOriginal({
                                        documentId: activeRecord.meta.documentId,
                                        documentNumber: activeRecord.dokument.numer,
                                        supplierName: activeRecord.dostawca.nazwa,
                                        highlightLabel: `Pozycja #${row.lp}`,
                                        highlightBbox: row.bbox,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                                  >
                                    <Eye className="h-3 w-3" />
                                    Pokaż na skanie
                                  </button>
                                )}
                              </div>
                              {row.alertyZasad && row.alertyZasad.length > 0 && (
                                <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                                  {row.alertyZasad.map((a, idx) => (
                                    <div key={idx} className="flex items-start gap-1.5">
                                      <ShieldAlert className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                                      <span>
                                        <strong>{a.severity === 'BLOCK' ? 'Blokada zasady:' : 'Alert zasady:'}</strong>{' '}
                                        {a.reason}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-slate-500">
                                    zWydruku (przepisane przez Flash)
                                  </div>
                                  <div className="divide-y divide-slate-100 border border-slate-100 rounded">
                                    {Object.entries(row.zWydruku).map(([k, v]) => (
                                      <div
                                        key={k}
                                        className="flex items-baseline justify-between gap-2 px-2.5 py-1 text-[11px]"
                                      >
                                        <span className="text-slate-600 truncate">{k}</span>
                                        <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                                          {v === null || v === undefined ? '—' : String(v)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-blue-700">
                                    wirtualneWyliczone (doliczone deterministycznie w JS)
                                  </div>
                                  {Object.keys(row.wirtualneWyliczone).length === 0 ? (
                                    <div className="text-[11px] text-slate-400 italic py-1">
                                      Brak kolumn wirtualnych dla tego wzorca.
                                    </div>
                                  ) : (
                                    <div className="divide-y divide-blue-100 border border-blue-100 bg-blue-50/30 rounded">
                                      {Object.entries(row.wirtualneWyliczone).map(([k, v]) => (
                                        <div
                                          key={k}
                                          className="flex items-baseline justify-between gap-2 px-2.5 py-1 text-[11px]"
                                        >
                                          <span className="text-slate-700 truncate">{k}</span>
                                          <span className="font-mono tabular-nums text-blue-900 font-semibold shrink-0">
                                            {v === null || v === undefined ? '—' : String(v)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 5. PODSUMOWANIE */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'podsumowanie',
                        'podsumowanie',
                        'Sumy dokumentu i koszyki VAT',
                        activeRecord.podsumowanie.razemBrutto !== null
                          ? `${fmtMoney(activeRecord.podsumowanie.razemBrutto)} ${activeRecord.dokument.waluta}`
                          : '—'
                      )}
                      {openBranches.podsumowanie && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="podsumowanie.razemNetto"
                            label="Razem Netto"
                            value={
                              activeRecord.podsumowanie.razemNetto !== null
                                ? `${fmtMoney(activeRecord.podsumowanie.razemNetto)} ${activeRecord.dokument.waluta}`
                                : '—'
                            }
                            monoValue
                          />
                          <LeafRow
                            jsonKey="podsumowanie.razemVat"
                            label="Razem VAT"
                            value={
                              activeRecord.podsumowanie.razemVat !== null
                                ? `${fmtMoney(activeRecord.podsumowanie.razemVat)} ${activeRecord.dokument.waluta}`
                                : '—'
                            }
                            monoValue
                          />
                          <LeafRow
                            jsonKey="podsumowanie.razemBrutto"
                            label="Razem Brutto"
                            value={
                              activeRecord.podsumowanie.razemBrutto !== null
                                ? `${fmtMoney(activeRecord.podsumowanie.razemBrutto)} ${activeRecord.dokument.waluta}`
                                : '—'
                            }
                            monoValue
                          />
                          {activeRecord.podsumowanie.koszykiVat.length > 0 && (
                            <LeafRow
                              jsonKey="podsumowanie.koszykiVat"
                              label="Rozbicie stawek VAT"
                              value={activeRecord.podsumowanie.koszykiVat
                                .map(
                                  (b) =>
                                    `${b.stawka}: Netto ${fmtMoney(b.netto)} / VAT ${fmtMoney(b.vat)} / Brutto ${fmtMoney(b.brutto)}`
                                )
                                .join(' · ')}
                              monoValue
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* 6. AUDYT MATEMATYCZNY */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'audytMatematyczny',
                        'audytMatematyczny',
                        'Wynik bezpiecznika matematycznego (100% PASS)',
                        `${activeRecord.audytMatematyczny.zdaneTesty}/${activeRecord.audytMatematyczny.wszystkieTesty} testów`
                      )}
                      {openBranches.audytMatematyczny && (
                        <div className="border-t border-slate-200">
                          <LeafRow
                            jsonKey="audytMatematyczny.status"
                            label="Werdykt"
                            value={
                              <span
                                className={
                                  activeRecord.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE'
                                    ? 'font-semibold text-emerald-700'
                                    : 'font-semibold text-red-700'
                                }
                              >
                                {activeRecord.audytMatematyczny.status}
                              </span>
                            }
                          />
                          <LeafRow
                            jsonKey="audytMatematyczny.podsumowanie"
                            label="Opis audytu"
                            value={activeRecord.audytMatematyczny.podsumowanie}
                          />
                          <LeafRow
                            jsonKey="audytMatematyczny.uzyteSkille"
                            label="Aktywne skille audytu"
                            value={activeRecord.audytMatematyczny.uzyteSkille.join(' · ') || '—'}
                            monoValue
                          />
                        </div>
                      )}
                    </div>

                    {/* 7. POLA DODATKOWE */}
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      {renderBranchHeader(
                        'polaDodatkowe',
                        'polaDodatkowe',
                        'Dodatkowe pola (Lupa AI / przypisana budowa)',
                        `${Object.keys(activeRecord.polaDodatkowe).length} pól`
                      )}
                      {openBranches.polaDodatkowe && (
                        <div className="border-t border-slate-200">
                          {Object.keys(activeRecord.polaDodatkowe).length === 0 ? (
                            <div className="px-3 py-2 text-xs text-slate-500">
                              Brak dodatkowych pól wyekstrahowanych dla tego dokumentu.
                            </div>
                          ) : (
                            Object.entries(activeRecord.polaDodatkowe).map(([k, v]) => (
                              <LeafRow
                                key={k}
                                jsonKey={`polaDodatkowe.${k}`}
                                label={k}
                                value={v === null || v === undefined ? '—' : String(v)}
                                monoValue
                              />
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-10 text-center text-xs text-slate-500">
              Wybierz dokument z listy po lewej, aby przejrzeć jego ustandaryzowane drzewo JSON.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
