'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  ListChecks,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import type { UnresolvedAmbiguousColumn } from '@/lib/fintable/documentEnrichmentJs';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import { buildDocumentDecisions } from '@/lib/fintable/documentDecisions';
import { DocumentDecisionCard } from './DocumentDecisionCard';
import { DocumentNotesSection } from './DocumentNotesSection';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ColumnInterpretationKind,
  ColumnInterpretationRule,
  ConstructionSite,
  ContractorBusinessRole,
  ContractorTemplate,
  DocumentType,
  IncomingDocumentRecord,
  OperatorPermissions,
  OperatorProfile,
  RoutingPath,
} from '@/lib/fintable/types';

export type DeskDrawerTab = 'overview' | 'items' | 'ocr_json';

interface DocumentDeskDrawerProps {
  record: IncomingDocumentRecord;
  contextDocuments?: ContextDocumentRecord[];
  siteLabel: string;
  contractorKey: string;
  contractorRole: ContractorBusinessRole;
  origin: {
    label: string;
    shortLabel: string;
    badgeClass: string;
    isSigned: boolean;
  };
  shortage: {
    hasShortage: boolean;
    shortageQty: number;
    shortageValue: number;
    ignoredByRule?: ColumnInterpretationRule;
  };
  matchedTemplate?: ContractorTemplate | null;
  unresolvedColumns?: UnresolvedAmbiguousColumn[];
  onSaveColumnInterpretation?: (params: {
    templateId?: string | null;
    supplierNip: string;
    supplierName: string;
    documentType: DocumentType;
    rule: ColumnInterpretationRule;
  }) => Promise<void> | void;
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  permissions: OperatorPermissions;
  initialTab?: DeskDrawerTab;
  currentIndex: number;
  totalCount: number;
  getAuthToken?: () => Promise<string | null>;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleContractorRole: (key: string, current: ContractorBusinessRole) => void;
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

export function DocumentDeskDrawer({
  record,
  contextDocuments = [],
  siteLabel,
  contractorKey,
  contractorRole,
  origin,
  shortage,
  matchedTemplate = null,
  unresolvedColumns = [],
  onSaveColumnInterpretation,
  constructionSites,
  activeOperator,
  permissions,
  initialTab = 'overview',
  currentIndex,
  totalCount,
  getAuthToken,
  onClose,
  onPrev,
  onNext,
  onToggleContractorRole,
  onOpenOriginalModal,
  onOpenDocumentInWorkspace,
  onSignDocument,
  onSendToAccountingReview,
  onApproveCorrection,
  onDeleteDocument,
  onReassignDocumentSite,
}: DocumentDeskDrawerProps) {
  const [activeTab, setActiveTab] = useState<DeskDrawerTab>(initialTab);
  const decisionSummary = buildDocumentDecisions({ record, matchedTemplate, contextDocuments });
  const sigRequiredMissing = decisionSummary.signature.status === 'REQUIRED_MISSING';
  const [zoom, setZoom] = useState(1);
  const [customNoteForCol, setCustomNoteForCol] = useState<string | null>(null);
  const [customNoteDraft, setCustomNoteDraft] = useState('');
  const [savingColKey, setSavingColKey] = useState<string | null>(null);

  const handleChooseColumnInterpretation = async (
    col: UnresolvedAmbiguousColumn,
    interpretation: ColumnInterpretationKind,
    userNote?: string
  ) => {
    if (!onSaveColumnInterpretation) return;
    setSavingColKey(col.columnKey);
    try {
      await onSaveColumnInterpretation({
        templateId: matchedTemplate?.id ?? record.meta.templateId ?? null,
        supplierNip: record.dostawca.nip ?? '',
        supplierName: record.dostawca.nazwa ?? '',
        documentType: record.dokument.typ,
        rule: {
          columnKey: col.columnKey,
          sourceHeader: col.sourceHeader,
          interpretation,
          ...(userNote?.trim() ? { userNote: userNote.trim() } : {}),
          optional: true,
          decidedBy: activeOperator.name,
          decidedAtIso: new Date().toISOString(),
        },
      });
      setCustomNoteForCol(null);
      setCustomNoteDraft('');
    } finally {
      setSavingColKey(null);
    }
  };
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(true);

  const [correctionNote, setCorrectionNote] = useState('');
  const [showCorrectionInput, setShowCorrectionInput] = useState(false);
  const [showReassignSite, setShowReassignSite] = useState(false);
  const [reassignTargetSiteId, setReassignTargetSiteId] = useState('');
  const [reassignAddAlias, setReassignAddAlias] = useState(false);
  const [isReassigningSite, setIsReassigningSite] = useState(false);
  const [sendingToManager, setSendingToManager] = useState(false);
  const [managerSendMsg, setManagerSendMsg] = useState<string | null>(null);
  const [showManagerPicker, setShowManagerPicker] = useState(false);
  const [managerCandidates, setManagerCandidates] = useState<
    Array<{ uid: string; displayName: string; roleName?: string; managedSiteIds?: string[] }>
  >([]);
  const [selectedManagerUids, setSelectedManagerUids] = useState<string[]>([]);
  const [managerCustomNote, setManagerCustomNote] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, record.meta.documentId]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setZoom(1);
    setLoadingPreview(true);
    setShowCorrectionInput(false);
    setShowReassignSite(false);

    (async () => {
      try {
        const local = await getDocumentOriginalFile(record.meta.documentId);
        if (local?.dataUrl && active) {
          setPreviewUrl(local.dataUrl);
          setPreviewMime(local.mimeType || 'image/jpeg');
          setLoadingPreview(false);
          return;
        }
        const storagePath =
          typeof record.polaDodatkowe?.storagePath === 'string'
            ? record.polaDodatkowe.storagePath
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
  }, [record.meta.documentId, record.polaDodatkowe?.storagePath, getAuthToken]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (!isInput && e.key === 'ArrowUp') {
        e.preventDefault();
        onPrev();
      } else if (!isInput && e.key === 'ArrowDown') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(record, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.meta.documentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const roleBadge = getContractorRoleBadge(contractorRole);
  const mathVerified = record.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1320px] xl:w-[88vw] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact sticky header */}
        <header className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold shrink-0">
              {record.dokument.typ}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-extrabold text-slate-900 truncate">
                  {record.dokument.numer}
                </h2>
                <button
                  type="button"
                  onClick={() => onToggleContractorRole(contractorKey, contractorRole)}
                  title="Kliknij, aby przełączyć typ kontrahenta: Dostawca / Podwykonawca / Mieszany"
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer ${roleBadge.cls}`}
                >
                  {roleBadge.label} ↻
                </button>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${origin.badgeClass}`}>
                  {origin.label}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {record.dostawca.nazwa} · NIP {record.dostawca.nip} · Budowa:{' '}
                <strong className="text-slate-700">{siteLabel}</strong> ·{' '}
                <strong className="font-mono text-slate-900">
                  {fmtMoney(record.podsumowanie.razemBrutto ?? 0)} zł
                </strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {sigRequiredMissing && permissions.canSignDocuments && (
              <button
                type="button"
                onClick={() => onSignDocument(record.meta.documentId, activeOperator.name)}
                title={
                  activeOperator.role === 'KIEROWNIK'
                    ? 'Cyfrowo potwierdź odbiór towaru na budowie'
                    : 'Potwierdź podpis ręcznie (np. gdy na skanie widoczny jest fizyczny podpis kierownika)'
                }
                className={
                  activeOperator.role === 'KIEROWNIK'
                    ? 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer'
                    : 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold cursor-pointer'
                }
              >
                <Check className="w-3.5 h-3.5" />
                {activeOperator.role === 'KIEROWNIK'
                  ? 'Podpisz odbiór towaru'
                  : 'Potwierdź podpis ze skanu'}
              </button>
            )}

            {(record.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' ||
              decisionSummary.hasMathIssue) &&
              permissions.canApproveCorrections && (
                <button
                  type="button"
                  onClick={() => onApproveCorrection(record.meta.documentId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {record.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ'
                    ? 'Zatwierdź korektę'
                    : 'Potwierdź kwotę'}
                </button>
              )}

            <button
              type="button"
              onClick={() => onOpenDocumentInWorkspace(record.meta.documentId)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Fiszki
            </button>

            <button
              type="button"
              onClick={() => onOpenOriginalModal(record)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              title="Otwórz w pełnym oknie z Lupą AI"
            >
              <Search className="w-3.5 h-3.5 text-indigo-600" />
              Lupa AI
            </button>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={onPrev}
                disabled={totalCount <= 1}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Poprzedni dokument (↑)"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
                {currentIndex + 1}/{totalCount}
              </span>
              <button
                type="button"
                onClick={onNext}
                disabled={totalCount <= 1}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Następny dokument (↓)"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Zamknij Biurko (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Split body: Left full-height scan | Right tabbed data & diagnostics */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT HALF: FULL-HEIGHT SCAN */}
          <section className="lg:w-[52%] h-[42vh] lg:h-full border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-100 flex flex-col min-h-0 relative">
            <div className="shrink-0 px-3 py-1.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600 truncate">
                Oryginał dokumentu
                {record.meta.originalFileName ? ` · ${record.meta.originalFileName}` : ''}
              </span>
              <div className="flex items-center gap-1 shrink-0">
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
              className="flex-1 min-h-0 overflow-auto flex items-start justify-center p-3"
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
                <div className="m-auto flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Ładowanie oryginału...
                </div>
              ) : previewUrl ? (
                previewMime.includes('pdf') ? (
                  <iframe
                    src={previewUrl}
                    title={record.dokument.numer}
                    className="w-full h-full border-0 rounded bg-white shadow"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt={record.dokument.numer}
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                    className="max-w-full rounded shadow-sm bg-white transition-transform"
                  />
                )
              ) : (
                <div className="m-auto text-center text-xs text-slate-500 space-y-1.5">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <div>Brak lokalnego pliku obrazu — sprawdź pozycje lub zakładkę OCR / JSON.</div>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT HALF: TABS (Przegląd & Obieg | Pozycje | OCR & JSON) */}
          <section className="flex-1 min-w-0 flex flex-col min-h-0 bg-white">
            <div className="shrink-0 px-3 pt-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
                    activeTab === 'overview'
                      ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Obieg i decyzje
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('items')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
                    activeTab === 'items'
                      ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  Pozycje ({record.tabelaPozycji.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ocr_json')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
                    activeTab === 'ocr_json'
                      ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  OCR i JSON
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                      mathVerified
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {mathVerified ? '100%' : 'Sprawdź'}
                  </span>
                </button>
              </div>
            </div>

            {activeTab === 'overview' && (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
                {/* Unified Decision Card: Math discrepancy + coherent signature policy status */}
                <DocumentDecisionCard
                  decision={decisionSummary}
                  canApprove={permissions.canApproveCorrections}
                  canSign={permissions.canSignDocuments}
                  onApproveMathAsIs={(note) => onApproveCorrection(record.meta.documentId, note)}
                  onEditLineItem={() => setActiveTab('items')}
                  onSendToAccountingReview={
                    permissions.canSendToAccountingReview
                      ? (reason) => onSendToAccountingReview(record.meta.documentId, reason)
                      : undefined
                  }
                  onSignDocument={() => onSignDocument(record.meta.documentId, activeOperator.name)}
                  onRequestManagerSignature={
                    getAuthToken
                      ? () => {
                          setManagerSendMsg(null);
                          setShowManagerPicker(true);
                          void (async () => {
                            try {
                              const token = await getAuthToken();
                              let list = managerCandidates;
                              if (list.length === 0) {
                                const uRes = await fetch('/api/fintable/os/users?mode=recipients', {
                                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                                });
                                const uJson = (await uRes.json().catch(() => null)) as {
                                  users?: Array<{ uid: string; displayName: string; roleName?: string }>;
                                } | null;
                                list = Array.isArray(uJson?.users) ? uJson.users : [];
                                setManagerCandidates(list);
                              }
                            } catch {
                              // ignore
                            }
                          })();
                        }
                      : undefined
                  }
                />

                {managerSendMsg && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-900">
                    {managerSendMsg}
                  </div>
                )}

                {showManagerPicker && (
                  <div className="rounded-xl border border-indigo-300 bg-indigo-50/70 p-3 space-y-2 text-[11px]">
                    <div className="font-bold text-indigo-950">
                      Wybierz kierownika / osobę, do której wysłać prośbę o podpis:
                    </div>
                    {managerCandidates.length === 0 ? (
                      <div className="text-slate-500">Ładuję listę użytkowników…</div>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1 bg-white border border-indigo-200 rounded-lg p-2">
                        {managerCandidates.map((u) => {
                          const checked = selectedManagerUids.includes(u.uid);
                          return (
                            <label
                              key={u.uid}
                              className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-indigo-50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedManagerUids((prev) =>
                                    checked ? prev.filter((id) => id !== u.uid) : [...prev, u.uid]
                                  )
                                }
                              />
                              <span className="font-semibold text-slate-900">{u.displayName}</span>
                              {u.roleName && (
                                <span className="text-[10px] text-slate-500">({u.roleName})</span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-indigo-900 mb-1">
                        Dodatkowa uwaga / prośba o wyjaśnienie pozycji (opcjonalnie)
                      </label>
                      <textarea
                        rows={2}
                        value={managerCustomNote}
                        onChange={(e) => setManagerCustomNote(e.target.value)}
                        placeholder="np. Proszę sprawdzić poz. 2 (ilość / budowa) i potwierdzić podpisem…"
                        className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowManagerPicker(false);
                          setSelectedManagerUids([]);
                          setManagerCustomNote('');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                      >
                        Anuluj
                      </button>
                      <button
                        type="button"
                        disabled={sendingToManager || selectedManagerUids.length === 0 || !getAuthToken}
                        onClick={() => {
                          if (!getAuthToken || selectedManagerUids.length === 0) return;
                          setSendingToManager(true);
                          void (async () => {
                            try {
                              const token = await getAuthToken();
                              const res = await fetch('/api/fintable/os/sync-documents', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                },
                                body: JSON.stringify({
                                  action: 'REQUEST_SITE_MANAGER_SIGNATURE',
                                  documentId: record.meta.documentId,
                                  targetRecipientUids: selectedManagerUids,
                                  customNote: managerCustomNote.trim() || undefined,
                                }),
                              });
                              const json = (await res.json().catch(() => null)) as {
                                success?: boolean;
                                notifiedManagers?: number;
                                notifiedCount?: number;
                                error?: string;
                              } | null;
                              if (res.ok && json?.success) {
                                const cnt = json.notifiedManagers ?? json.notifiedCount ?? 0;
                                setManagerSendMsg(
                                  `Wysłano prośbę o podpis na Messenger do ${cnt} wybranej(ych) osoby(ób).`
                                );
                                setShowManagerPicker(false);
                                setSelectedManagerUids([]);
                                setManagerCustomNote('');
                              } else {
                                setManagerSendMsg(json?.error || 'Nie udało się wysłać wiadomości.');
                              }
                            } finally {
                              setSendingToManager(false);
                            }
                          })();
                        }}
                        className="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold cursor-pointer"
                      >
                        {sendingToManager ? 'Wysyłam…' : `Wyślij do wybranych (${selectedManagerUids.length})`}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Brutto
                    </div>
                    <div className="text-sm font-mono font-extrabold text-slate-900 mt-0.5">
                      {fmtMoney(record.podsumowanie.razemBrutto ?? 0)} zł
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Data dokumentu
                    </div>
                    <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                      {record.dokument.dataWystawienia || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Audyt OCR
                    </div>
                    <div
                      className={`text-sm font-bold mt-0.5 flex items-center gap-1 ${
                        mathVerified ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {mathVerified ? 'Spójny 100%' : 'Do weryfikacji'}
                    </div>
                  </div>
                </div>

                {/* Workflow events */}
                <div className="space-y-2 text-[11px]">
                  {record.obiegPodpisow?.wprowadzil && (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        Wprowadził: {record.obiegPodpisow.wprowadzil.osoba} (
                        {record.obiegPodpisow.wprowadzil.rola})
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {record.obiegPodpisow.powodStatusu} ·{' '}
                        {record.obiegPodpisow.wprowadzil.czasIso.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                  )}

                  {typeof record.polaDodatkowe?.driverNoteComment === 'string' &&
                    record.polaDodatkowe.driverNoteComment.trim() && (
                      <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-950">
                        <div className="font-semibold">Notatka kierowcy z terenu:</div>
                        <div className="mt-0.5">{record.polaDodatkowe.driverNoteComment}</div>
                      </div>
                    )}

                  {record.polaDodatkowe?.budowaDoPotwierdzenia === true && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2">
                      <Building2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Budowa do potwierdzenia</div>
                        <div>
                          {typeof record.polaDodatkowe?.wykrytaLokalizacja === 'string' &&
                          record.polaDodatkowe.wykrytaLokalizacja.trim()
                            ? `Wykryto na skanie: „${record.polaDodatkowe.wykrytaLokalizacja}” — wybierz właściwą budowę poniżej.`
                            : 'Nie dopasowano jednoznacznie budowy — wybierz właściwą budowę poniżej.'}
                        </div>
                      </div>
                    </div>
                  )}

                  {record.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Wysłane do księgowej</div>
                        <div>{record.obiegKorekty.requestReason || 'Do weryfikacji'}</div>
                      </div>
                    </div>
                  )}

                  <DocumentNotesSection record={record} />

                  {unresolvedColumns.length > 0 && onSaveColumnInterpretation && (
                    <div className="space-y-2">
                      {unresolvedColumns.map((col) => {
                        const isSavingThis = savingColKey === col.columnKey;
                        const isCustomOpen = customNoteForCol === col.columnKey;
                        return (
                          <div
                            key={col.columnKey}
                            className="p-3 rounded-lg bg-indigo-50/90 border border-indigo-200 text-indigo-950 space-y-2"
                          >
                            <div className="flex items-start gap-2">
                              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="font-semibold text-xs text-indigo-950">
                                  Pytanie AI: jak interpretować kolumnę „{col.sourceHeader}”?
                                </div>
                                <div className="text-[11px] text-indigo-800 mt-0.5">
                                  Wartości na skanie:{' '}
                                  <span className="font-mono font-semibold">
                                    {col.sampleValues.join(', ')}
                                  </span>
                                  . Decyzja zapisze się jako kolumna opcjonalna dla wzorca{' '}
                                  <span className="font-semibold">
                                    {matchedTemplate?.templateName || record.dostawca.nazwa}
                                  </span>
                                  .
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() =>
                                  void handleChooseColumnInterpretation(col, 'IGNORE_INTERNAL')
                                }
                                className="px-2.5 py-1.5 rounded-md bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-900 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Wewnętrzny zapis dostawcy — ignoruj
                              </button>
                              {col.isShortageLike && (
                                <button
                                  type="button"
                                  disabled={isSavingThis}
                                  onClick={() =>
                                    void handleChooseColumnInterpretation(col, 'ACTUAL_SHORTAGE')
                                  }
                                  className="px-2.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Rzeczywisty brak towaru (częściowe wydanie)
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => {
                                  setCustomNoteForCol(isCustomOpen ? null : col.columnKey);
                                  setCustomNoteDraft('');
                                }}
                                className="px-2.5 py-1.5 rounded-md bg-indigo-100/70 hover:bg-indigo-200/70 text-indigo-900 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                              >
                                Inne znaczenie…
                              </button>
                            </div>
                            {isCustomOpen && (
                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={customNoteDraft}
                                  onChange={(e) => setCustomNoteDraft(e.target.value)}
                                  placeholder="Np. kaucja zwrotna, ilość zarezerwowana…"
                                  className="flex-1 px-2.5 py-1.5 rounded-md border border-indigo-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                />
                                <button
                                  type="button"
                                  disabled={isSavingThis || !customNoteDraft.trim()}
                                  onClick={() =>
                                    void handleChooseColumnInterpretation(
                                      col,
                                      'CUSTOM_NOTE',
                                      customNoteDraft
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Zapisz w schemacie
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {shortage.hasShortage &&
                    !unresolvedColumns.some((c) => c.isShortageLike) && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-950 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Wykryto kolumnę „Brak” (częściowe wydanie)</div>
                          <div>
                            Brakująca ilość: {shortage.shortageQty}
                            {shortage.shortageValue > 0
                              ? ` · wartość: ${fmtMoney(shortage.shortageValue)} zł`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}

                  {shortage.ignoredByRule && (
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px] flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        Kolumna „{shortage.ignoredByRule.sourceHeader}” zapisana we wzorcu jako{' '}
                        {shortage.ignoredByRule.interpretation === 'IGNORE_INTERNAL'
                          ? 'wewnętrzny zapis dostawcy (ignorowana)'
                          : shortage.ignoredByRule.userNote || 'kolumna informacyjna'}
                        .
                      </span>
                    </div>
                  )}

                  {origin.isSigned && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <strong>Podpisany cyfrowo</strong>
                        {record.obiegPodpisow?.podpisal
                          ? ` przez ${record.obiegPodpisow.podpisal}`
                          : ''}
                        {record.obiegPodpisow?.podpisanoIso
                          ? ` · ${record.obiegPodpisow.podpisanoIso.slice(0, 16).replace('T', ' ')}`
                          : ''}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sigRequiredMissing && getAuthToken && (
                      <button
                        type="button"
                        disabled={sendingToManager}
                        onClick={() => {
                          setManagerSendMsg(null);
                          setShowManagerPicker(true);
                          void (async () => {
                            try {
                              const token = await getAuthToken();
                              let list = managerCandidates;
                              if (list.length === 0) {
                                const uRes = await fetch('/api/fintable/os/users?mode=recipients', {
                                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                                  cache: 'no-store',
                                });
                                if (uRes.ok) {
                                  const uJson = (await uRes.json().catch(() => null)) as {
                                    users?: Array<{
                                      uid: string;
                                      displayName: string;
                                      roleName?: string;
                                      managedSiteIds?: string[];
                                    }>;
                                  } | null;
                                  if (Array.isArray(uJson?.users)) {
                                    list = uJson.users;
                                    setManagerCandidates(list);
                                  }
                                }
                              }
                              const siteId =
                                typeof record.polaDodatkowe?.budowaId === 'string'
                                  ? record.polaDodatkowe.budowaId
                                  : '';
                              const autoSelected = siteId
                                ? list
                                    .filter((u) => (u.managedSiteIds ?? []).includes(siteId))
                                    .map((u) => u.uid)
                                : [];
                              setSelectedManagerUids((prev) =>
                                prev.length > 0 ? prev : autoSelected
                              );
                            } catch {
                              setManagerSendMsg('Nie udało się pobrać listy użytkowników.');
                            }
                          })();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-900 font-semibold cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        {sendingToManager ? 'Wysyłam…' : 'Wyślij do podpisu (kierownik)'}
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
                              typeof record.polaDodatkowe?.budowaId === 'string'
                                ? record.polaDodatkowe.budowaId
                                : constructionSites[0]?.id ?? '';
                            setReassignTargetSiteId(currentId);
                            const rawHint =
                              (typeof record.polaDodatkowe?.wykrytaLokalizacja === 'string'
                                ? record.polaDodatkowe.wykrytaLokalizacja
                                : typeof record.polaDodatkowe?.budowaZDokumentu === 'string'
                                  ? record.polaDodatkowe.budowaZDokumentu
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
                        if (window.confirm(`Usunąć dokument ${record.dokument.numer}?`)) {
                          onDeleteDocument(record.meta.documentId);
                          onClose();
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Usuń
                    </button>
                  )}
                </div>

                {showCorrectionInput && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onSendToAccountingReview(
                        record.meta.documentId,
                        correctionNote.trim() || 'Wysłano do weryfikacji księgowej'
                      );
                      setCorrectionNote('');
                      setShowCorrectionInput(false);
                    }}
                    className="flex items-center gap-2"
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
                    (typeof record.polaDodatkowe?.wykrytaLokalizacja === 'string'
                      ? record.polaDodatkowe.wykrytaLokalizacja
                      : typeof record.polaDodatkowe?.budowaZDokumentu === 'string'
                        ? record.polaDodatkowe.budowaZDokumentu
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
                            documentId: record.meta.documentId,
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
                        <label className="font-semibold text-slate-700 shrink-0">Nowa budowa:</label>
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
                          {isReassigningSite ? 'Zapisuję…' : 'Zapisz'}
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
                          Dopisz „{detectedHint}” jako alias wybranej budowy
                        </label>
                      )}
                    </form>
                  );
                })()}
              </div>
            )}

            {activeTab === 'items' && (
              <div className="flex-1 min-h-0 overflow-y-auto p-3">
                {record.tabelaPozycji.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Brak rozpoznanych pozycji w tabeli tego dokumentu.
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-2.5 py-2 w-10">Lp.</th>
                          <th className="px-2.5 py-2">Nazwa towaru / usługi</th>
                          <th className="px-2.5 py-2 text-right">Ilość</th>
                          <th className="px-2.5 py-2 text-right">Netto</th>
                          <th className="px-2.5 py-2 text-right">Brutto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {record.tabelaPozycji.map((row) => {
                          const raw = row.zWydruku ?? {};
                          const calc = row.wirtualneWyliczone ?? {};
                          const findByKey = (
                            dict: Record<string, string | number | null | undefined>,
                            include: RegExp,
                            exclude?: RegExp
                          ): string | number | null => {
                            for (const [k, v] of Object.entries(dict)) {
                              if (v === null || v === undefined || v === '') continue;
                              if (include.test(k) && (!exclude || !exclude.test(k))) return v;
                            }
                            return null;
                          };
                          const name =
                            findByKey(
                              raw,
                              /nazwa|towar|us[łl]ug|opis|asortyment|produkt/i,
                              /^kod|indeks|pkwiu|gtin|ean/i
                            ) ??
                            Object.entries(raw).find(
                              ([k, v]) =>
                                typeof v === 'string' &&
                                v.trim().length > 2 &&
                                !/^(lp\.?|kod|indeks|j\.?m\.?|jednostk|vat|stawka|pkwiu|gtin|ean|ilo[sś][cć]|cena|wart|netto|brutto|odchyl)/i.test(
                                  k.trim()
                                )
                            )?.[1] ??
                            `Pozycja #${row.lp}`;
                          const qty =
                            findByKey(raw, /ilo[sś][cć]|^qty$/i, /brak/i) ??
                            findByKey(calc, /ilo[sś][cć]|^qty$/i, /brak/i) ??
                            '';
                          const unit =
                            findByKey(raw, /^j\.?m\.?$|jednostk|^unit$/i) ??
                            findByKey(calc, /^j\.?m\.?$|jednostk|^unit$/i) ??
                            '';
                          const nettoVal =
                            findByKey(
                              raw,
                              /wart.*netto|^netto$|wartoscNetto|^netValue$/i,
                              /^cena\b|cena\s+jedn/i
                            ) ??
                            findByKey(
                              calc,
                              /wart.*netto|^netto$|wartoscNetto|^netValue$/i,
                              /^cena\b|cena\s+jedn/i
                            ) ??
                            null;
                          const bruttoVal =
                            findByKey(
                              raw,
                              /wart.*brutto|^brutto$|wartoscBrutto|^grossValue$/i,
                              /^cena\b|cena\s+jedn/i
                            ) ??
                            findByKey(
                              calc,
                              /wart.*brutto|^brutto$|wartoscBrutto|^grossValue$/i,
                              /^cena\b|cena\s+jedn/i
                            ) ??
                            null;
                          return (
                            <tr
                              key={row.lp}
                              onClick={() => onOpenDocumentInWorkspace(record.meta.documentId, row.lp)}
                              className="hover:bg-blue-50/50 cursor-pointer"
                              title="Kliknij, aby otworzyć tę pozycję w Fiszkach"
                            >
                              <td className="px-2.5 py-2 font-mono text-slate-500">{row.lp}</td>
                              <td className="px-2.5 py-2 font-medium text-slate-900">
                                <div>{String(name)}</div>
                                {row.klasyfikacja?.categoryId && (
                                  <div className="text-[10px] text-slate-500">
                                    {row.klasyfikacja.categoryId}
                                  </div>
                                )}
                              </td>
                              <td className="px-2.5 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                {qty !== '' && qty !== null && qty !== undefined
                                  ? `${qty}${unit ? ` ${unit}` : ''}`
                                  : '—'}
                              </td>
                              <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {typeof nettoVal === 'number'
                                  ? `${fmtMoney(nettoVal)} zł`
                                  : nettoVal
                                    ? String(nettoVal)
                                    : '—'}
                              </td>
                              <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                {typeof bruttoVal === 'number'
                                  ? `${fmtMoney(bruttoVal)} zł`
                                  : bruttoVal
                                    ? String(bruttoVal)
                                    : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-mono font-extrabold text-slate-900 text-xs">
                        <tr>
                          <td colSpan={3} className="px-2.5 py-2 font-sans text-right text-[11px] text-slate-600">
                            Razem dokument ({record.tabelaPozycji.length} poz.):
                          </td>
                          <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {record.podsumowanie.razemNetto !== null &&
                            record.podsumowanie.razemNetto !== undefined
                              ? `${fmtMoney(record.podsumowanie.razemNetto)} zł`
                              : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {record.podsumowanie.razemBrutto !== null &&
                            record.podsumowanie.razemBrutto !== undefined
                              ? `${fmtMoney(record.podsumowanie.razemBrutto)} zł`
                              : '—'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'ocr_json' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="shrink-0 px-3 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setShowRawJson(false)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        !showRawJson ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Diagnostyka OCR
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRawJson(true)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        showRawJson ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Drzewko JSON
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyJson()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedJson ? 'Skopiowano!' : 'Kopiuj JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Pobierz JSON
                    </button>
                  </div>
                </div>

                {!showRawJson ? (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          Metadane przetwarzania i diagnostyka Modułu 0
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {record.meta.routingPath} · v{record.meta.templateVersion}
                        </span>
                      </div>
                      <dl className="divide-y divide-slate-100">
                        <DiagRow
                          label="Wzorzec i wersja"
                          value={`${record.meta.templateId} · v${record.meta.templateVersion} (${record.meta.templateLifecycleStatus})`}
                          mono
                        />
                        <DiagRow
                          label="Ścieżka przetwarzania"
                          value={routingPathLabel(record.meta.routingPath)}
                        />
                        <DiagRow
                          label="Strategia modeli"
                          value={record.meta.modelStrategy}
                          mono
                        />
                        <DiagRow
                          label="Audyt matematyczny"
                          value={`${record.audytMatematyczny.status} (${record.audytMatematyczny.zdaneTesty}/${record.audytMatematyczny.wszystkieTesty}) — ${record.audytMatematyczny.podsumowanie}`}
                        />
                        {record.meta.originalFileName && (
                          <DiagRow
                            label="Oryginalny plik"
                            value={`${record.meta.originalFileName} (${record.meta.originalMimeType || 'image'})`}
                            mono
                          />
                        )}
                        {record.meta.zrodloUrzadzenia && (
                          <DiagRow
                            label="Źródło urządzenia"
                            value={`${record.meta.zrodloUrzadzenia.platform} · ${record.meta.zrodloUrzadzenia.browser} · ${record.meta.zrodloUrzadzenia.deviceId} (${record.meta.zrodloUrzadzenia.deviceType})`}
                            mono
                          />
                        )}
                      </dl>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-auto bg-slate-950 text-slate-100 p-4 font-mono text-[11px] leading-relaxed">
                    <DrawerJsonBranch label="meta" value={record.meta} defaultOpen />
                    <DrawerJsonBranch label="dostawca" value={record.dostawca} defaultOpen />
                    <DrawerJsonBranch label="dokument" value={record.dokument} defaultOpen />
                    <DrawerJsonBranch label="podsumowanie" value={record.podsumowanie} defaultOpen />
                    <DrawerJsonBranch
                      label={`tabelaPozycji (${record.tabelaPozycji.length})`}
                      value={record.tabelaPozycji}
                    />
                    <DrawerJsonBranch label="obiegPodpisow" value={record.obiegPodpisow ?? null} />
                    <DrawerJsonBranch label="stanRozliczenia" value={record.stanRozliczenia ?? null} />
                    <DrawerJsonBranch label="audytMatematyczny" value={record.audytMatematyczny} />
                    <DrawerJsonBranch label="polaDodatkowe" value={record.polaDodatkowe} />
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function DiagRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 px-3 py-2">
      <dt className="sm:col-span-4 text-slate-500 font-medium">{label}</dt>
      <dd className={`sm:col-span-8 text-slate-900 break-words ${mono ? 'font-mono text-[11px]' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

function DrawerJsonBranch({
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
