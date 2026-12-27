'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Paperclip,
  Save,
  Send,
  Sparkles,
  Table2,
  UserCheck,
  X,
} from 'lucide-react';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import { detectSettlementSchemaDrift, extractLineDescriptors } from '@/lib/fintable/settlementEngine';
import { PesamUserPicker } from './PesamUserPicker';
import type {
  IncomingDocumentRecord,
  OperatorProfile,
  PesamOsUserSummary,
  SettlementAuditExplanation,
  SettlementLearnedAlias,
  SettlementLineMatch,
  SettlementReportRecord,
  SettlementRunResult,
  SettlementSchema,
} from '@/lib/fintable/types';

interface SettlementStapledDeskProps {
  siteName: string;
  supplierName: string;
  openInvoices: IncomingDocumentRecord[];
  allWzDocs: IncomingDocumentRecord[];
  openWzDocs: IncomingDocumentRecord[];
  contextDocs?: ContextDocumentRecord[];
  docById: Map<string, IncomingDocumentRecord>;
  activeSchema: SettlementSchema | null;
  runResult: SettlementRunResult | null;
  liveReportRecord: SettlementReportRecord | null;
  suggestedAliases: SettlementLearnedAlias[];
  activeOperator: OperatorProfile;
  isExecuting: boolean;
  isApproving: boolean;
  isSavingDraft?: boolean;
  settlementMonthKey: string;
  biuroNote: string;
  selectedRecipient: PesamOsUserSummary | null;
  recipientUsers: PesamOsUserSummary[];
  loadingRecipients: boolean;
  sendEmailToo: boolean;
  onBackToStart?: () => void;
  onSaveDraft?: () => void;
  onOpenSendWizard?: () => void;
  dismissedProtocolIds?: Set<string>;
  onDismissProtocolReminder?: (id: string) => void;
  onDisableProtocolForContract?: (ctxDoc: ContextDocumentRecord) => void;
  onChangeMonthKey: (val: string) => void;
  onChangeBiuroNote: (val: string) => void;
  onLoadRecipients: () => void;
  onSelectRecipient: (user: PesamOsUserSummary | null) => void;
  onToggleSendEmail: (val: boolean) => void;
  onApproveComplete: (reportFocusPrompt?: string) => void;
  onSaveLearnedAliases: () => void;
  onRebuildSchemaWithAi: (reasonPl?: string) => void;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onOpenReportJson: () => void;
  openWizardSignal?: number;
  getAuthToken?: () => Promise<string | null>;
  auditExplanations?: SettlementAuditExplanation[];
  onAddAuditExplanation?: (item: SettlementAuditExplanation) => void;
  onRemoveAuditExplanation?: (id: string) => void;
  embeddedDeskOnly?: boolean;
  initialInvoiceId?: string | null;
  initialWzId?: string | null;
  initialLineId?: string | null;
  initialAbacusMode?: boolean;
  renderDualScanPane: (params: {
    leftDoc: IncomingDocumentRecord | null;
    rightDoc: IncomingDocumentRecord | null;
    highlightInvLp: number | null;
    highlightWzLp: number | null;
    highlightInvLps?: number[];
    highlightWzLps?: number[];
    onSelectInvLp?: (lp: number) => void;
    onSelectWzLp?: (lp: number) => void;
  }) => React.ReactNode;
}

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function statusPill(status: SettlementLineMatch['status']): { label: string; cls: string } {
  switch (status) {
    case 'MATCHED_OK':
      return { label: 'Zgodne 1:1', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'MATCHED_WITH_DISCOUNT':
      return { label: 'Rabat', cls: 'bg-teal-50 text-teal-800 border-teal-200' };
    case 'PRICE_ALERT_HIGHER_ON_INVOICE':
      return { label: 'Drożej na FV', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
    case 'QTY_MISMATCH':
      return { label: 'Różnica ilości', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
    case 'MISSING_TYPICAL_DISCOUNT':
      return { label: 'Brak rabatu', cls: 'bg-yellow-50 text-yellow-800 border-yellow-300' };
    case 'EXTRA_ON_INVOICE_NO_WZ':
      return { label: 'Brak pokrycia', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
    case 'TRANSPORT_OR_PALLET':
      return { label: 'Transport/Paleta', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
}

export function SettlementStapledDesk({
  siteName,
  supplierName,
  openInvoices,
  allWzDocs,
  openWzDocs,
  contextDocs = [],
  docById,
  activeSchema,
  runResult,
  liveReportRecord,
  suggestedAliases,
  activeOperator,
  isExecuting,
  isApproving,
  isSavingDraft = false,
  settlementMonthKey,
  biuroNote,
  selectedRecipient,
  recipientUsers,
  loadingRecipients,
  sendEmailToo,
  onBackToStart,
  onSaveDraft,
  onOpenSendWizard,
  dismissedProtocolIds,
  onDismissProtocolReminder,
  onDisableProtocolForContract,
  onChangeMonthKey,
  onChangeBiuroNote,
  onLoadRecipients,
  onSelectRecipient,
  onToggleSendEmail,
  onApproveComplete,
  onSaveLearnedAliases,
  onRebuildSchemaWithAi,
  onOpenOriginalModal,
  onExportExcel,
  onExportCsv,
  onOpenReportJson,
  openWizardSignal = 0,
  getAuthToken,
  auditExplanations = [],
  onAddAuditExplanation,
  onRemoveAuditExplanation,
  embeddedDeskOnly = false,
  initialInvoiceId = null,
  initialWzId = null,
  initialLineId = null,
  initialAbacusMode = false,
  renderDualScanPane,
}: SettlementStapledDeskProps) {
  const [explorerOpen, setExplorerOpen] = useState(Boolean(embeddedDeskOnly));
  const [explorerFullscreen, setExplorerFullscreen] = useState(false);
  const [explorerInvoiceId, setExplorerInvoiceId] = useState<string | null>(
    () =>
      initialInvoiceId ??
      (embeddedDeskOnly && openInvoices.length === 1 ? openInvoices[0].meta.documentId : null)
  );
  const [explorerWzId, setExplorerWzId] = useState<string | null>(() => initialWzId ?? null);
  const [explorerAbacusMode, setExplorerAbacusMode] = useState<boolean>(
    () => Boolean(initialAbacusMode || initialLineId)
  );
  const [expandedAbacusLineId, setExpandedAbacusLineId] = useState<string | null>(
    () => initialLineId ?? null
  );
  const [focusedOnlyLineId, setFocusedOnlyLineId] = useState<string | null>(
    () => initialLineId ?? null
  );
  const [explorerScanLine, setExplorerScanLine] = useState<{
    active: boolean;
    invLp: number | null;
    wzLp: number | null;
  }>({ active: false, invLp: null, wzLp: null });
  const [reportWizardOpen, setReportWizardOpen] = useState(false);
  const [compactTab, setCompactTab] = useState<'LINES' | 'ISSUES' | 'CONTRACTS'>('LINES');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [previewContextDoc, setPreviewContextDoc] = useState<ContextDocumentRecord | null>(null);
  const [previewContextBlobUrl, setPreviewContextBlobUrl] = useState<string | null>(null);
  const [previewContextLoading, setPreviewContextLoading] = useState(false);

  const openContextDocPreview = async (ctx: ContextDocumentRecord) => {
    setPreviewContextDoc(ctx);
    setPreviewContextBlobUrl(null);
    const path = ctx.meta?.storagePath;
    if (!path) return;
    setPreviewContextLoading(true);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const r = await fetch(`/api/shared/document-preview?path=${encodeURIComponent(path)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!r.ok) return;
      const blob = await r.blob();
      setPreviewContextBlobUrl(URL.createObjectURL(blob));
    } finally {
      setPreviewContextLoading(false);
    }
  };

  const contextChainLabel = useMemo(() => {
    if (contextDocs.length === 0) return '';
    const contracts = contextDocs.filter((c) => c.dokument.typ === 'UMOWA' || c.dokument.typ === 'ANEKS' || c.dokument.typ === 'ZLECENIE').length;
    const protocols = contextDocs.filter((c) => c.dokument.typ === 'PROTOKOL_ODBIORU').length;
    const parts: string[] = [];
    if (contracts > 0) parts.push(`${contracts} ${contracts === 1 ? 'umowa' : 'umowy'}`);
    if (protocols > 0) parts.push(`${protocols} ${protocols === 1 ? 'protokół' : 'protokoły'}`);
    if (parts.length === 0) parts.push(`${contextDocs.length} dok. baz.`);
    return parts.join(' + ');
  }, [contextDocs]);

  useEffect(() => {
    if (!embeddedDeskOnly) return;
    const nextInvId =
      initialInvoiceId ??
      (openInvoices.length === 1 ? openInvoices[0].meta.documentId : null);
    setExplorerInvoiceId(nextInvId);
    setExplorerWzId(initialWzId ?? null);
    if (initialLineId) {
      setExplorerAbacusMode(true);
      setExpandedAbacusLineId(initialLineId);
      setFocusedOnlyLineId(initialLineId);
    } else if (initialAbacusMode) {
      setExplorerAbacusMode(true);
      setFocusedOnlyLineId(null);
    } else {
      setExplorerAbacusMode(false);
      setExpandedAbacusLineId(null);
      setFocusedOnlyLineId(null);
    }
    setExplorerScanLine({ active: false, invLp: null, wzLp: null });
  }, [embeddedDeskOnly, initialInvoiceId, initialWzId, initialLineId, initialAbacusMode, openInvoices]);

  useEffect(() => {
    if (openWizardSignal > 0 && runResult && liveReportRecord) {
      setReportWizardOpen(true);
      setShowAllRecipients(false);
      setIsEditingRecipient(!selectedRecipient);
      onLoadRecipients();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openWizardSignal]);

  const formatMatchMethodLabel = (method: SettlementLineMatch['matchMethod']): string => {
    switch (method) {
      case 'CODE_EXACT':
        return 'Kod 1:1';
      case 'LEARNED_ALIAS':
        return 'Alias';
      case 'NAME_EXACT':
        return 'Nazwa';
      case 'NAME_TOKENS':
        return 'Tokeny nazw';
      case 'UNIT_CONVERSION':
        return 'Przelicznik j.m.';
      case 'FLASH_LITE_SEMANTIC':
        return 'AI semantyczne';
      case 'MANUAL_OVERRIDE':
        return 'Ręcznie';
      default:
        return method;
    }
  };
  const [showAllRecipients, setShowAllRecipients] = useState(false);
  const [isEditingRecipient, setIsEditingRecipient] = useState(false);

  // Step 3: Report content checklist (what AI should include — persisted per supplier)
  const reportPrefsStorageKey = useMemo(() => {
    const rawKey = activeSchema?.supplierNip || supplierName || 'default';
    return `pesam_report_prefs_${rawKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  }, [activeSchema?.supplierNip, supplierName]);

  const [repIncludeSignatures, setRepIncludeSignatures] = useState(true);
  const [repIncludeRules, setRepIncludeRules] = useState(true);
  const [repIncludeTelemetry, setRepIncludeTelemetry] = useState(false);
  const [repIncludeHistory, setRepIncludeHistory] = useState(false);
  const [repIncludeExpenses, setRepIncludeExpenses] = useState(false);
  const [repCustomFocus, setRepCustomFocus] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(reportPrefsStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        signatures: boolean;
        rules: boolean;
        telemetry: boolean;
        history: boolean;
        expenses: boolean;
      }>;
      if (typeof parsed.signatures === 'boolean') setRepIncludeSignatures(parsed.signatures);
      if (typeof parsed.rules === 'boolean') setRepIncludeRules(parsed.rules);
      if (typeof parsed.telemetry === 'boolean') setRepIncludeTelemetry(parsed.telemetry);
      if (typeof parsed.history === 'boolean') setRepIncludeHistory(parsed.history);
      if (typeof parsed.expenses === 'boolean') setRepIncludeExpenses(parsed.expenses);
    } catch {
      // ignore storage errors
    }
  }, [reportPrefsStorageKey]);

  const saveReportPrefs = (next: {
    signatures: boolean;
    rules: boolean;
    telemetry: boolean;
    history: boolean;
    expenses: boolean;
  }) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(reportPrefsStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const directorCandidates = useMemo(() => {
    const matched = recipientUsers.filter((u) => {
      if (u.isAdmin) return true;
      const roleStr = `${u.roleName ?? ''} ${u.operatorRole ?? ''}`.toUpperCase();
      return /DYREKTOR|DIRECTOR|PREZES|SZEF/.test(roleStr);
    });
    return matched.sort((a, b) => {
      const aDir = /DYREKTOR|DIRECTOR/i.test(String(a.roleName ?? '')) ? 0 : 1;
      const bDir = /DYREKTOR|DIRECTOR/i.test(String(b.roleName ?? '')) ? 0 : 1;
      if (aDir !== bDir) return aDir - bDir;
      return a.displayName.localeCompare(b.displayName, 'pl');
    });
  }, [recipientUsers]);

  const openReportWizard = () => {
    setReportWizardOpen(true);
    setShowAllRecipients(false);
    setIsEditingRecipient(!selectedRecipient);
    onLoadRecipients();
  };

  const buildReportFocusPrompt = (): string => {
    const parts: string[] = [];
    parts.push('Bilans FV ↔ WZ i rabaty');
    if (repIncludeSignatures) parts.push('status podpisów FV i WZ (czy podpisane / czego brakuje)');
    if (repIncludeRules) parts.push('kontrola reguł zakupowych budowy (Rules — czy były naruszenia lub blokady)');
    if (repIncludeTelemetry) parts.push('kanały wgrania (telefon vs komputer) i czasy obiegu (SLA)');
    if (repIncludeHistory) parts.push('porównanie cen z wcześniejszymi dostawami (jeśli są dane historyczne)');
    if (repIncludeExpenses) parts.push('drobne wydatki z placu (site_expenses, jeśli istnieją)');
    const base = `Uwzględnij w raporcie: ${parts.join(', ')}.`;
    const custom = repCustomFocus.trim();
    const guard =
      ' Jeśli do któregoś punktu brakuje danych w systemie, napisz to wprost i niczego nie zmyślaj.';
    return custom ? `${base} Dodatkowo sprawdź: ${custom}.${guard}` : `${base}${guard}`;
  };

  // Slide-over drawer for detailed matching table or 2-scan comparison
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'table' | 'scans'>('table');
  const [drawerFilter, setDrawerFilter] = useState<'ALL' | 'PROBLEMS' | 'DISCOUNT'>('ALL');
  const [drawerInvoiceId, setDrawerInvoiceId] = useState<string | null>(null);
  const [drawerWzId, setDrawerWzId] = useState<string | null>(null);
  const [highlightInvLp, setHighlightInvLp] = useState<number | null>(null);
  const [highlightWzLp, setHighlightWzLp] = useState<number | null>(null);

  // Inline Gemini 4 auditor Q&A state
  const [qaOpen, setQaOpen] = useState(false);
  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaMessages, setQaMessages] = useState<
    Array<{
      msgId?: string;
      role: 'user' | 'ai';
      text: string;
      modelUsed?: string;
      verdict?: string;
      mathBreakdown?: string[];
      focusLineId?: string;
      invoiceNumber?: string;
      invoiceLineLp?: number;
      productName?: string;
    }>
  >([]);

  const askGemini4AboutSettlement = async (
    question: string,
    focusLine?: SettlementLineMatch | null
  ) => {
    const cleanQ = question.trim();
    if (!cleanQ || qaLoading || !runResult) return;

    setQaOpen(true);
    setQaError(null);
    setQaInput('');
    setQaLoading(true);
    const nextHistory = [...qaMessages, { role: 'user' as const, text: cleanQ }];
    setQaMessages(nextHistory);

    try {
      const relevantDocIds = new Set<string>([
        ...openInvoices.map((inv) => inv.meta.documentId),
        ...runResult.wzIdsMatched,
      ]);
      const rawDocuments = Array.from(relevantDocIds)
        .map((id) => docById.get(id))
        .filter((d): d is IncomingDocumentRecord => Boolean(d))
        .slice(0, 20)
        .map((d) => ({
          documentId: d.meta.documentId,
          documentNumber: d.dokument.numer,
          docType: d.dokument.typ,
          totalNet: d.podsumowanie.razemNetto ?? null,
          totalGross: d.podsumowanie.razemBrutto ?? null,
          rows: (d.tabelaPozycji ?? []).slice(0, 50).map((r) => ({
            lp: r.lp,
            zWydruku: r.zWydruku ?? {},
            wirtualneWyliczone: r.wirtualneWyliczone ?? {},
          })),
        }));

      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/settlement-qa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question: cleanQ,
          siteName,
          supplierName,
          schemaName: activeSchema?.schemaName ?? runResult.schemaName,
          focusLineId: focusLine?.id ?? null,
          runSummary: runResult.summary,
          lineMatches: runResult.lineMatches.map((m) => ({
            id: m.id,
            invoiceNumber: m.invoiceNumber,
            invoiceLineLp: m.invoiceLineLp,
            invoiceProductName: m.invoiceProductName,
            invoiceQuantity: m.invoiceQuantity,
            invoiceUnit: m.invoiceUnit,
            invoiceUnitNetPrice: m.invoiceUnitNetPrice,
            invoiceNetValue: m.invoiceNetValue,
            wzSources: m.wzSources,
            matchedQuantityTotal: m.matchedQuantityTotal,
            wzWeightedUnitNetPrice: m.wzWeightedUnitNetPrice,
            wzTotalNetMatched: m.wzTotalNetMatched,
            discountNetPln: m.discountNetPln,
            status: m.status,
            matchMethod: m.matchMethod,
            matchConfidence: m.matchConfidence,
            explanationPl: m.explanationPl,
          })),
          trace: runResult.trace,
          rawDocuments,
          history: qaMessages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        answer?: string;
        verdict?: string;
        mathBreakdown?: string[];
        modelUsed?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.answer) {
        setQaError(json.error || 'Nie udało się uzyskać odpowiedzi od Gemini 4.');
      } else {
        setQaMessages((prev) => [
          ...prev,
          {
            msgId: `qa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'ai',
            text: json.answer!,
            modelUsed: json.modelUsed,
            verdict: json.verdict,
            mathBreakdown: json.mathBreakdown,
            focusLineId: focusLine?.id,
            invoiceNumber: focusLine?.invoiceNumber,
            invoiceLineLp: focusLine?.invoiceLineLp,
            productName: focusLine?.invoiceProductName,
          },
        ]);
      }
    } catch {
      setQaError('Błąd połączenia z serwerem audytu Gemini 4.');
    } finally {
      setQaLoading(false);
    }
  };

  const drift = useMemo(
    () =>
      runResult && allWzDocs.length > 0
        ? detectSettlementSchemaDrift(runResult, allWzDocs.length)
        : { hasDrift: false, severity: 'NONE' as const, reasonPl: '', unmatchedRatio: 0 },
    [runResult, allWzDocs.length]
  );

  const looseWzDocs = useMemo(() => {
    if (!runResult) return openWzDocs;
    const matchedIds = new Set(runResult.wzIdsMatched);
    return openWzDocs.filter((wz) => !matchedIds.has(wz.meta.documentId));
  }, [runResult, openWzDocs]);

  // Avoid showing individual lines of a completely loose WZ as duplicate "RESZTKA" entries
  const partialWzRemainders = useMemo(() => {
    const looseIds = new Set(looseWzDocs.map((wz) => wz.meta.documentId));
    return (runResult?.openWzRemainders ?? []).filter(
      (rem) => !looseIds.has(rem.wzDocumentId)
    );
  }, [runResult, looseWzDocs]);

  const unmatchedInvoiceLines = useMemo(() => {
    if (!runResult) return [];
    return runResult.lineMatches.filter(
      (m) =>
        m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
        m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
        m.status === 'QTY_MISMATCH'
    );
  }, [runResult]);

  const openDetailsDrawer = (params: {
    invoiceId: string | null;
    wzId: string | null;
    tab: 'table' | 'scans';
  }) => {
    setDrawerInvoiceId(params.invoiceId);
    setDrawerWzId(params.wzId);
    setDrawerTab(params.tab);
    setDrawerOpen(true);
  };

  const drawerBaseMatches = useMemo(() => {
    if (!runResult) return [];
    return drawerInvoiceId
      ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === drawerInvoiceId)
      : runResult.lineMatches;
  }, [runResult, drawerInvoiceId]);

  const isLineProblemOrDiff = (m: SettlementRunResult['lineMatches'][number]) => {
    const fvNet = m.invoiceNetValue ?? 0;
    const wzNet = m.wzTotalNetMatched ?? 0;
    const higherDiff = m.wzTotalNetMatched !== null && m.invoiceNetValue !== null && fvNet - wzNet > 0.005;
    return (
      m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
      m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
      m.status === 'QTY_MISMATCH' ||
      m.status === 'MISSING_TYPICAL_DISCOUNT' ||
      higherDiff
    );
  };

  const drawerCounts = useMemo(() => {
    const problems = drawerBaseMatches.filter(isLineProblemOrDiff).length;
    const discounts = drawerBaseMatches.filter((m) => m.status === 'MATCHED_WITH_DISCOUNT').length;
    return { all: drawerBaseMatches.length, problems, discounts };
  }, [drawerBaseMatches]);

  const drawerMatches = useMemo(() => {
    if (drawerFilter === 'PROBLEMS') {
      return drawerBaseMatches.filter(isLineProblemOrDiff);
    }
    if (drawerFilter === 'DISCOUNT') {
      return drawerBaseMatches.filter((m) => m.status === 'MATCHED_WITH_DISCOUNT');
    }
    return drawerBaseMatches;
  }, [drawerBaseMatches, drawerFilter]);

  const drawerSummary = useMemo(() => {
    const totalFvNet = drawerBaseMatches.reduce((s, m) => s + (m.invoiceNetValue ?? 0), 0);
    const totalWzNet = drawerBaseMatches.reduce((s, m) => s + (m.wzTotalNetMatched ?? 0), 0);
    const diffPln = Math.round((totalFvNet - totalWzNet) * 100) / 100;
    const exactCount = drawerBaseMatches.filter((m) => {
      const fvNet = m.invoiceNetValue ?? 0;
      const wzNet = m.wzTotalNetMatched ?? 0;
      return (
        m.status === 'MATCHED_OK' &&
        Math.abs(fvNet - wzNet) <= 0.005
      );
    }).length;
    const higherLines = drawerBaseMatches.filter(
      (m) =>
        m.wzTotalNetMatched !== null &&
        m.invoiceNetValue !== null &&
        m.invoiceNetValue - m.wzTotalNetMatched > 0.005
    );
    const discountTotal = drawerBaseMatches.reduce(
      (s, m) => s + (m.discountNetPln && m.discountNetPln > 0 ? m.discountNetPln : 0),
      0
    );
    const noWzCount = drawerBaseMatches.filter((m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ').length;

    const parts: string[] = [];
    parts.push(
      `Zgodnych 1:1 jest ${exactCount} z ${drawerBaseMatches.length} pozycji.`
    );
    if (discountTotal > 0.01) {
      parts.push(`Naliczono rabat łączny −${fmtPln(discountTotal)}.`);
    }
    if (higherLines.length > 0) {
      const sampleNames = higherLines
        .slice(0, 2)
        .map((m) => `${m.invoiceProductName} (+${fmtPln((m.invoiceNetValue ?? 0) - (m.wzTotalNetMatched ?? 0))})`)
        .join(', ');
      parts.push(
        `Drożej na FV na ${higherLines.length} poz.: ${sampleNames}${higherLines.length > 2 ? '…' : ''}.`
      );
    }
    if (noWzCount > 0) {
      parts.push(`Uwaga: ${noWzCount} poz. na FV bez podpiętej WZ.`);
    }
    if (higherLines.length === 0 && noWzCount === 0 && Math.abs(diffPln) <= 0.005) {
      parts.push('Kwoty netto z WZ i FV zgadzają się co do grosza.');
    }

    return {
      totalFvNet,
      totalWzNet,
      diffPln,
      sentence: parts.join(' '),
    };
  }, [drawerBaseMatches]);

  const unmatchedTotalCount =
    looseWzDocs.length +
    unmatchedInvoiceLines.length +
    (runResult?.missingWzAlerts.length ?? 0) +
    partialWzRemainders.length;

  const isTableClean = Boolean(runResult && openInvoices.length > 0 && unmatchedTotalCount === 0);

  const settlementOverview = useMemo(() => {
    if (!runResult || openInvoices.length === 0) return null;
    const lines = runResult.lineMatches;
    const totalFvNet =
      lines.length > 0
        ? lines.reduce((s, m) => s + (m.invoiceNetValue ?? 0), 0)
        : openInvoices.reduce(
            (s, inv) => s + (inv.podsumowanie.razemNetto ?? inv.podsumowanie.razemBrutto ?? 0),
            0
          );
    const totalWzNet = lines.reduce((s, m) => s + (m.wzTotalNetMatched ?? 0), 0);
    const diffPln = Math.round((totalFvNet - totalWzNet) * 100) / 100;
    const stapledWzCount = new Set(
      lines.flatMap((m) => m.wzSources.map((s) => s.wzDocumentId))
    ).size;
    const matchedOkCount = lines.filter(
      (m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
    ).length;
    const higherLines = lines.filter(
      (m) =>
        m.wzTotalNetMatched !== null &&
        m.invoiceNetValue !== null &&
        m.invoiceNetValue - m.wzTotalNetMatched > 0.005
    );
    const diffLines = lines
      .filter(
        (m) =>
          m.wzTotalNetMatched !== null &&
          m.invoiceNetValue !== null &&
          Math.abs(m.invoiceNetValue - m.wzTotalNetMatched) > 0.005
      )
      .sort(
        (a, b) =>
          Math.abs((b.invoiceNetValue ?? 0) - (b.wzTotalNetMatched ?? 0)) -
          Math.abs((a.invoiceNetValue ?? 0) - (a.wzTotalNetMatched ?? 0))
      );
    const discountTotal = lines.reduce(
      (s, m) => s + (m.discountNetPln && m.discountNetPln > 0 ? m.discountNetPln : 0),
      0
    );

    const roleSet = new Set(
      lines.flatMap((m) =>
        m.wzSources.map((s) => s.sourceRoleLabel || (s.sourceDocType === 'UMOWA' ? 'Umowa' : 'WZ'))
      )
    );
    const primarySourceLabel =
      roleSet.size === 1 ? Array.from(roleSet)[0] : roleSet.size > 1 ? 'Dok. bazowe' : 'WZ';

    const sentences: string[] = [];
    sentences.push(
      `Spięto ${matchedOkCount}/${lines.length} pozycji z ${openInvoices.length} FV i ${stapledWzCount} ${primarySourceLabel}.`
    );
    if (Math.abs(diffPln) <= 0.005) {
      sentences.push(`Suma netto na fakturach i podpiętych ${primarySourceLabel} zgadza się 1:1 co do grosza.`);
    } else if (diffPln < 0) {
      sentences.push(
        `Faktury są łącznie tańsze od ${primarySourceLabel} o ${fmtPln(Math.abs(diffPln))}${discountTotal > 0.01 ? ' (rabat)' : ''}.`
      );
    } else {
      const sample = higherLines
        .slice(0, 2)
        .map((m) => m.invoiceProductName)
        .join(', ');
      sentences.push(
        `Kwota na FV jest wyższa od sumy ${primarySourceLabel} o +${fmtPln(diffPln)}${
          higherLines.length > 0
            ? ` (${higherLines.length} poz.: ${sample}${higherLines.length > 2 ? '…' : ''})`
            : ''
        }.`
      );
    }
    if (unmatchedTotalCount === 0) {
      sentences.push(`Brak niesparowanych ${primarySourceLabel} i pozycji bez pokrycia — komplet gotowy do pieczątki.`);
    } else {
      sentences.push(`Na stole zostało ${unmatchedTotalCount} elementów wymagających uwagi.`);
    }

    return {
      totalFvNet,
      totalWzNet,
      diffPln,
      stapledWzCount,
      primarySourceLabel,
      totalLines: lines.length,
      matchedOkCount,
      higherCount: higherLines.length,
      diffLines,
      sentence: sentences.join(' '),
    };
  }, [runResult, openInvoices, unmatchedTotalCount]);

  const openLineScanComparison = (m: SettlementLineMatch, wzSourceIdx = 0) => {
    setDrawerInvoiceId(m.invoiceDocumentId);
    setHighlightInvLp(m.invoiceLineLp);
    setDrawerWzId(m.wzSources[wzSourceIdx]?.wzDocumentId ?? null);
    setHighlightWzLp(m.wzSources[wzSourceIdx]?.wzLineLp ?? null);
    setDrawerTab('scans');
    setDrawerOpen(true);
  };

  const activeScanLine = useMemo(() => {
    if (!runResult || !drawerInvoiceId || highlightInvLp === null) return null;
    return (
      runResult.lineMatches.find(
        (m) => m.invoiceDocumentId === drawerInvoiceId && m.invoiceLineLp === highlightInvLp
      ) ?? null
    );
  }, [runResult, drawerInvoiceId, highlightInvLp]);

  return (
    <div className="space-y-3">
      {!embeddedDeskOnly && onBackToStart && settlementOverview && (() => {
        const lines = runResult?.lineMatches ?? [];
        const hasStamped = Boolean(liveReportRecord?.obiegAkceptacji?.pieczatki?.length);
        const isUnpricedContract =
          contextDocs.length > 0 && settlementOverview.totalWzNet === 0;
        const missingProtocolAlerts = (runResult?.missingWzAlerts ?? []).filter(
          (a) =>
            !dismissedProtocolIds?.has(
              `${a.contractDocumentId || a.invoiceDocumentId}::${a.missingWzNumber}`
            )
        );
        const openRemainders = runResult?.openWzRemainders ?? [];
        const contractProgressList = runResult?.contractProgress ?? [];
        const issuesCount = missingProtocolAlerts.length + openRemainders.length;
        const totalFvNet = settlementOverview.totalFvNet;
        const totalWzNet = settlementOverview.totalWzNet;
        const diffNet = settlementOverview.diffPln;

        return (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            {/* 1-line header + status badge */}
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={onBackToStart}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Wróć
                </button>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${
                    hasStamped
                      ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                      : 'bg-amber-100 border-amber-300 text-amber-950'
                  }`}
                >
                  {hasStamped ? 'Zatwierdzone' : 'Robocze (otwarte)'}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Okres: {settlementMonthKey}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span>
                  <span className="text-slate-500 font-sans font-semibold mr-1">FV netto:</span>
                  <strong className="text-slate-900">{fmtPln(totalFvNet)}</strong>
                </span>
                <span>
                  <span className="text-slate-500 font-sans font-semibold mr-1">
                    {isUnpricedContract ? 'Baza:' : `Baza (${contextChainLabel || settlementOverview.primarySourceLabel}):`}
                  </span>
                  <strong className={isUnpricedContract ? 'text-amber-800 font-sans' : 'text-slate-900'}>
                    {isUnpricedContract ? `${contextChainLabel} (wzór bez stawek)` : fmtPln(totalWzNet)}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500 font-sans font-semibold mr-1">
                    {isUnpricedContract ? 'Uwagi:' : 'Różnica:'}
                  </span>
                  {isUnpricedContract ? (
                    <strong className={issuesCount > 0 ? 'text-amber-800 font-sans' : 'text-emerald-700 font-sans'}>
                      {issuesCount > 0 ? `${issuesCount} do decyzji` : 'brak'}
                    </strong>
                  ) : (
                    <strong
                      className={
                        diffNet < -0.02
                          ? 'text-emerald-700'
                          : diffNet > 0.02
                            ? 'text-rose-700'
                            : 'text-slate-600'
                      }
                    >
                      {diffNet === 0
                        ? '0,00 zł'
                        : `${diffNet > 0 ? '+' : ''}${fmtPln(diffNet)}${diffNet < -0.02 ? ' (rabat)' : ''}`}
                    </strong>
                  )}
                </span>
              </div>
            </div>

            {/* Drift banner if schema needs rebuild */}
            {drift.hasDrift && (
              <div className="px-4 py-2 bg-purple-50 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-purple-950">
                <span>
                  <strong>Uwaga:</strong> {drift.reasonPl}
                </span>
                <button
                  type="button"
                  onClick={() => onRebuildSchemaWithAi(drift.reasonPl)}
                  className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                >
                  Zaktualizuj schemat z AI
                </button>
              </div>
            )}

            {/* 3 crisp tabs */}
            <div className="px-4 pt-2.5 pb-2 border-b border-slate-200 flex flex-wrap items-center gap-1.5 bg-white">
              <button
                type="button"
                onClick={() => setCompactTab('LINES')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  compactTab === 'LINES'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Pozycje i spięcie ({lines.length})
              </button>
              <button
                type="button"
                onClick={() => setCompactTab('ISSUES')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  compactTab === 'ISSUES'
                    ? 'bg-slate-900 text-white'
                    : issuesCount > 0
                      ? 'bg-amber-100 text-amber-950 hover:bg-amber-200'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Decyzje i uwagi ({issuesCount})
              </button>
              {contextDocs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCompactTab('CONTRACTS')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    compactTab === 'CONTRACTS'
                      ? 'bg-slate-900 text-white'
                      : 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                  }`}
                >
                  Umowy i protokoły ({contextDocs.length})
                </button>
              )}
            </div>

            {/* Tab body */}
            <div className="p-3 sm:p-4 min-h-[160px] max-h-[420px] overflow-y-auto">
              {compactTab === 'LINES' && (
                lines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    Brak pozycji faktur do wyświetlenia.
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">FV / Pozycja</th>
                          <th className="px-2 py-2 text-right">Ilość</th>
                          <th className="px-2 py-2 text-right">FV netto</th>
                          <th className="px-2 py-2 text-right">Baza (WZ / Umowa)</th>
                          <th className="px-2 py-2 text-right">Różnica</th>
                          <th className="px-2 py-2 text-left">Status</th>
                          <th className="px-2 py-2 text-right">Skany</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((m) => {
                          const invVal = Number(m.invoiceNetValue ?? 0);
                          const wzVal = Number(m.wzTotalNetMatched ?? 0);
                          const hasBase = wzVal > 0;
                          const diff = Math.round((invVal - wzVal) * 100) / 100;
                          return (
                            <tr key={m.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2">
                                <div className="font-bold text-slate-900">{m.invoiceProductName}</div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {m.invoiceNumber} · Lp {m.invoiceLineLp}
                                  {m.wzSources.length > 0
                                    ? ` · ${m.wzSources.map((w) => w.wzNumber).join(', ')}`
                                    : contextChainLabel
                                      ? ` · ${contextChainLabel}`
                                      : ''}
                                </div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                                {m.invoiceQuantity} {m.invoiceUnit}
                              </td>
                              <td className="px-2 py-2 text-right font-mono font-bold whitespace-nowrap">
                                {fmtPln(m.invoiceNetValue)}
                              </td>
                              <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                                {hasBase ? (
                                  fmtPln(m.wzTotalNetMatched)
                                ) : contextDocs.length > 0 ? (
                                  <span className="text-amber-800 font-sans font-semibold text-[10px]">
                                    wzór bez stawek
                                  </span>
                                ) : (
                                  <span className="text-rose-700 font-sans font-semibold text-[10px]">
                                    brak bazy
                                  </span>
                                )}
                              </td>
                              <td
                                className={`px-2 py-2 text-right font-mono font-bold whitespace-nowrap ${
                                  !hasBase
                                    ? 'text-slate-400'
                                    : diff < -0.02
                                      ? 'text-emerald-700'
                                      : diff > 0.02
                                        ? 'text-rose-700'
                                        : 'text-slate-500'
                                }`}
                              >
                                {!hasBase
                                  ? '—'
                                  : diff === 0
                                    ? '0,00 zł'
                                    : `${diff > 0 ? '+' : ''}${fmtPln(diff)}`}
                              </td>
                              <td className="px-2 py-2 whitespace-nowrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                    m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : isUnpricedContract
                                        ? 'bg-amber-50 text-amber-900 border-amber-200'
                                        : 'bg-rose-50 text-rose-800 border-rose-200'
                                  }`}
                                >
                                  {m.status === 'MATCHED_WITH_DISCOUNT'
                                    ? 'Rabat'
                                    : m.status === 'MATCHED_OK'
                                      ? 'Zgodne'
                                      : isUnpricedContract
                                        ? 'Z umowy'
                                        : 'Do sprawdzenia'}
                                </span>
                              </td>
                              <td className="px-2 py-2 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openLineScanComparison(m)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  <Columns2 className="w-3 h-3" />
                                  Skany
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {compactTab === 'ISSUES' && (
                <div className="space-y-2.5 text-xs">
                  {issuesCount === 0 && contractProgressList.length === 0 ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-emerald-900 font-semibold">
                      Brak otwartych uwag ani przypomnień do potwierdzenia.
                    </div>
                  ) : (
                    <>
                      {missingProtocolAlerts.map((alert) => {
                        const alertKey = `${alert.contractDocumentId || alert.invoiceDocumentId}::${alert.missingWzNumber}`;
                        const linkedCtx = alert.contractDocumentId
                          ? contextDocs.find((c) => c.meta.documentId === alert.contractDocumentId) ?? null
                          : contextDocs[0] ?? null;
                        return (
                          <div
                            key={alertKey}
                            className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2"
                          >
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <div className="font-bold text-amber-950">
                                  {alert.missingWzNumber} ({alert.invoiceNumber})
                                </div>
                                <div className="text-[11px] text-amber-900 mt-0.5">
                                  {alert.messagePl}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pl-6">
                              {onDismissProtocolReminder && (
                                <button
                                  type="button"
                                  onClick={() => onDismissProtocolReminder(alertKey)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  ✓ Wystarczy — rozlicz bez protokołu
                                </button>
                              )}
                              {linkedCtx && onDisableProtocolForContract && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDisableProtocolForContract(linkedCtx);
                                    onDismissProtocolReminder?.(alertKey);
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-semibold cursor-pointer"
                                >
                                  Nie przypominaj dla tej umowy
                                </button>
                              )}
                              {linkedCtx?.meta?.storagePath && (
                                <button
                                  type="button"
                                  onClick={() => void openContextDocPreview(linkedCtx)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  Podgląd umowy
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {openRemainders.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                          <div className="font-bold text-slate-900 text-[11px]">
                            Wolne pozycje WZ pozostałe na stole ({openRemainders.length})
                          </div>
                          {openRemainders.slice(0, 12).map((rem, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-2 text-[11px] text-slate-700"
                            >
                              <span className="truncate">
                                <span className="font-mono font-bold">{rem.wzNumber}</span> · {rem.productName}
                              </span>
                              <span className="font-mono font-bold shrink-0">
                                {fmtPln(rem.remainingNetValue)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {contractProgressList.length > 0 && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
                          <div className="font-bold text-indigo-950 text-[11px]">
                            Pozostałe etapy w umowie (przechodzą na kolejne miesiące)
                          </div>
                          {contractProgressList.map((cp) => (
                            <div
                              key={cp.contractDocumentId}
                              className="flex items-center justify-between gap-2 text-[11px] text-indigo-900"
                            >
                              <span>
                                <strong className="font-mono">{cp.contractNumber}</strong> · rozliczono{' '}
                                {cp.settledStagesCount}/{cp.totalStagesCount} etapów
                              </span>
                              <span className="font-mono font-bold">
                                {cp.totalContractNet && cp.totalContractNet > 0
                                  ? `pozostało ${fmtPln(cp.remainingNet)}`
                                  : `pozostało ${cp.remainingStagesCount} etapów (wzór bez stawek)`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {compactTab === 'CONTRACTS' && (
                <div className="space-y-2">
                  {contextDocs.map((cd) => (
                    <div
                      key={cd.meta.documentId}
                      className="rounded-xl border border-indigo-200 bg-indigo-50/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[9px] font-black">
                            {cd.dokument.typ}
                          </span>
                          <strong className="font-mono text-slate-900">{cd.dokument.numer}</strong>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {cd.dostawca.nazwa} · {cd.tabelaPozycjiUmownych?.length ?? 0} etapów/poz. ·{' '}
                          {cd.warunkiFinansowe?.limitKwotyNetto != null
                            ? fmtPln(cd.warunkiFinansowe.limitKwotyNetto)
                            : 'wzór bez stawek'}
                        </div>
                      </div>
                      {cd.meta?.storagePath && (
                        <button
                          type="button"
                          onClick={() => void openContextDocPreview(cd)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-900 text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Podgląd skanu
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sticky bottom action footer — 1 Zapytaj AI, Eksport dropdown, Zapisz roboczo, Zatwierdź i wyślij */}
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 relative">
                <button
                  type="button"
                  disabled={qaLoading}
                  onClick={() =>
                    void askGemini4AboutSettlement(
                      `Przeanalizuj rozliczenie dostawcy ${supplierName} na budowie ${siteName} (okres ${settlementMonthKey}). Podsumuj najważniejsze różnice i czy można je zatwierdzić.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Bot className="w-3.5 h-3.5 text-purple-700" />
                  Zapytaj AI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExplorerInvoiceId(openInvoices[0]?.meta.documentId ?? null);
                    setExplorerWzId(null);
                    setExplorerAbacusMode(false);
                    setExplorerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Pełny stół skanów
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Eksport
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  {exportMenuOpen && (
                    <div className="absolute left-0 bottom-full mb-1.5 w-36 rounded-xl border border-slate-200 bg-white shadow-xl py-1 z-30 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onExportExcel();
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 text-emerald-900 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onExportCsv();
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          onOpenReportJson();
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 text-indigo-900 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" /> JSON
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onSaveDraft && (
                  <button
                    type="button"
                    disabled={isSavingDraft || isApproving}
                    onClick={onSaveDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 disabled:opacity-50 text-indigo-800 text-xs font-bold cursor-pointer"
                  >
                    {isSavingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Zapisz roboczo
                  </button>
                )}
                {onOpenSendWizard && (
                  <button
                    type="button"
                    disabled={isApproving}
                    onClick={onOpenSendWizard}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Zatwierdź i wyślij do Dyrekcji →
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {!embeddedDeskOnly && !onBackToStart && (
        <>
          {/* Circuit Breaker Drift Banner — only shown when saved schema fails to match new docs */}
      {drift.hasDrift && (
        <div
          className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
            drift.severity === 'CRITICAL'
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${drift.severity === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600'}`} />
            <div>
              <div className="font-extrabold">
                Zapisany schemat może być nieaktualny — dostawca zmienił zasady lub układ?
              </div>
              <div className="text-[11px] mt-0.5 opacity-90">{drift.reasonPl}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRebuildSchemaWithAi(drift.reasonPl)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold shadow-xs cursor-pointer shrink-0"
          >
            <Bot className="w-3.5 h-3.5" />
            Wymyśl / zaktualizuj schemat na nowo z AI
          </button>
        </div>
      )}

      {/* Learned alias suggestion pill */}
      {suggestedAliases.length > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-blue-950">
            <Sparkles className="w-3.5 h-3.5 inline mr-1 text-blue-600" />
            AI znalazło <strong>{suggestedAliases.length}</strong> nowe pary nazw towarów (np. „{suggestedAliases[0].wzSample}” ↔ „{suggestedAliases[0].invoiceSample}”).
          </span>
          <button
            type="button"
            onClick={onSaveLearnedAliases}
            className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
          >
            Zapamiętaj aliasy
          </button>
        </div>
      )}

      {/* TOP HUMAN SUMMARY CARD (3-second verdict: FV vs WZ + plain Polish summary + 1-click audit) */}
      {settlementOverview && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
          {!embeddedDeskOnly &&
            !(liveReportRecord?.obiegAkceptacji?.pieczatki?.length) && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>PODGLĄD ROBOCZY — jeszcze nierozliczone</span>
                </div>
                <span className="text-amber-900">
                  To symulacja według schematu. Dokumenty pozostają <strong>OTWARTE</strong> dopóki nie zapiszesz lub nie wyślesz rozliczenia.
                </span>
              </div>
            )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (openInvoices.length === 1) {
                  onOpenOriginalModal(openInvoices[0]);
                } else {
                  openDetailsDrawer({
                    invoiceId: openInvoices[0]?.meta.documentId ?? null,
                    wzId: runResult?.wzIdsMatched[0] ?? null,
                    tab: 'scans',
                  });
                }
              }}
              className="text-left rounded-xl border border-blue-100 hover:border-blue-400 bg-blue-50/50 hover:bg-blue-50 px-3.5 py-2.5 transition cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  Na fakturach (FV netto)
                </span>
                <Eye className="w-3.5 h-3.5 text-blue-400 group-hover:text-blue-700" />
              </div>
              <div className="mt-0.5 font-mono text-lg font-black text-slate-900">
                {fmtPln(settlementOverview.totalFvNet)}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                <span>
                  {openInvoices.length} FV · {settlementOverview.totalLines} poz.
                </span>
                <span className="text-[10px] font-semibold text-blue-700">Oryginał FV →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerFilter('ALL');
                openDetailsDrawer({
                  invoiceId: openInvoices.length === 1 ? openInvoices[0].meta.documentId : null,
                  wzId: runResult?.wzIdsMatched[0] ?? null,
                  tab: 'table',
                });
              }}
              className="text-left rounded-xl border border-slate-200 hover:border-slate-400 bg-slate-50/70 hover:bg-slate-100/80 px-3.5 py-2.5 transition cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  {runResult?.lineMatches.some((m) =>
                    m.wzSources.some((s) => s.sourceDocType && s.sourceDocType !== 'WZ')
                  )
                    ? 'Na podpiętych dok. bazowych (netto)'
                    : 'Na podpiętych WZ (netto)'}
                </span>
                <Table2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700" />
              </div>
              <div className="mt-0.5 font-mono text-lg font-black text-slate-900">
                {fmtPln(settlementOverview.totalWzNet)}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                <span>
                  {(() => {
                    const labels = Array.from(
                      new Set(
                        (runResult?.lineMatches ?? []).flatMap((m) =>
                          m.wzSources.map((s) => s.sourceRoleLabel || 'WZ')
                        )
                      )
                    );
                    const unit = labels.length > 0 ? labels.join(' / ') : 'dok. bazowych';
                    return `${settlementOverview.stapledWzCount} ${unit} · ${settlementOverview.matchedOkCount}/${settlementOverview.totalLines} sparowanych`;
                  })()}
                </span>
                <span className="text-[10px] font-semibold text-slate-700">Podgląd →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (settlementOverview.diffLines.length === 1) {
                  openLineScanComparison(settlementOverview.diffLines[0]);
                } else {
                  setDrawerFilter(settlementOverview.diffLines.length > 1 ? 'PROBLEMS' : 'ALL');
                  openDetailsDrawer({
                    invoiceId: openInvoices.length === 1 ? openInvoices[0].meta.documentId : null,
                    wzId: runResult?.wzIdsMatched[0] ?? null,
                    tab: 'table',
                  });
                }
              }}
              className={`text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                Math.abs(settlementOverview.diffPln) <= 0.005
                  ? 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/60'
                  : settlementOverview.diffPln < 0
                    ? 'border-teal-200 hover:border-teal-400 bg-teal-50/60'
                    : 'border-rose-300 hover:border-rose-500 bg-rose-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  Różnica (FV − {settlementOverview.primarySourceLabel})
                </span>
                {settlementOverview.diffLines.length > 0 && (
                  <Columns2 className="w-3.5 h-3.5 text-rose-500" />
                )}
              </div>
              <div
                className={`mt-0.5 font-mono text-lg font-black ${
                  Math.abs(settlementOverview.diffPln) <= 0.005
                    ? 'text-emerald-800'
                    : settlementOverview.diffPln < 0
                      ? 'text-teal-800'
                      : 'text-rose-800'
                }`}
              >
                {settlementOverview.diffPln > 0 ? '+' : ''}
                {fmtPln(settlementOverview.diffPln)}
              </div>
              <div className="text-[11px] font-semibold text-slate-700">
                {Math.abs(settlementOverview.diffPln) <= 0.005
                  ? 'Idealnie 1:1'
                  : settlementOverview.diffPln < 0
                    ? `Taniej na FV (${settlementOverview.diffLines.length} poz.) →`
                    : `Sprawdź różnicę (${settlementOverview.diffLines.length} poz.) →`}
              </div>
            </button>
          </div>

          {settlementOverview.diffLines.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-extrabold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  Skąd wynika różnica? ({settlementOverview.diffLines.length}{' '}
                  {settlementOverview.diffLines.length === 1 ? 'pozycja' : 'pozycji'})
                </div>
                {settlementOverview.diffLines.length > 6 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerFilter('PROBLEMS');
                      openDetailsDrawer({
                        invoiceId: openInvoices.length === 1 ? openInvoices[0].meta.documentId : null,
                        wzId: runResult?.wzIdsMatched[0] ?? null,
                        tab: 'table',
                      });
                    }}
                    className="text-[11px] font-bold text-amber-900 hover:underline cursor-pointer"
                  >
                    Pokaż wszystkie ({settlementOverview.diffLines.length})
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {settlementOverview.diffLines.slice(0, 6).map((m) => {
                  const lineDiff = Math.round(((m.invoiceNetValue ?? 0) - (m.wzTotalNetMatched ?? 0)) * 100) / 100;
                  const isHigher = lineDiff > 0;
                  const wzSummary =
                    m.wzSources.length > 0
                      ? m.wzSources
                          .map((s) => `${s.wzNumber} (Lp ${s.wzLineLp}: ${s.wzQuantityAllocated} ${s.wzUnit})`)
                          .join(' + ')
                      : 'brak WZ';
                  return (
                    <div
                      key={m.id}
                      className="rounded-lg border border-amber-200/80 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-slate-900">{m.invoiceProductName}</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {m.invoiceNumber} · Lp {m.invoiceLineLp}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold ${
                              isHigher
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-teal-100 text-teal-800'
                            }`}
                          >
                            {isHigher ? '+' : ''}
                            {fmtPln(lineDiff)}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 leading-snug">
                          <span>
                            FV: {m.invoiceQuantity} {m.invoiceUnit}
                            {m.invoiceUnitNetPrice !== null ? ` × ${fmtPln(m.invoiceUnitNetPrice)}` : ''} ={' '}
                            <strong className="text-slate-900">{fmtPln(m.invoiceNetValue)}</strong>
                          </span>
                          <span className="mx-1.5 text-slate-300">|</span>
                          <span>
                            {m.wzSources[0]?.sourceRoleLabel || 'WZ'}: {wzSummary} ={' '}
                            <strong className="text-slate-900">{fmtPln(m.wzTotalNetMatched)}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void askGemini4AboutSettlement(
                              `Skąd dokładnie wynika różnica ${lineDiff > 0 ? '+' : ''}${fmtPln(lineDiff)} na pozycji "${m.invoiceProductName}" (${m.invoiceNumber} Lp ${m.invoiceLineLp})? Sprawdź krok po kroku surowe dane z FV i WZ oraz logikę parowania.`,
                              m
                            )
                          }
                          disabled={qaLoading}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-900 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Bot className="w-3.5 h-3.5 text-purple-700" />
                          Zapytaj Gemini 4
                        </button>
                        <button
                          type="button"
                          onClick={() => openLineScanComparison(m)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          <Columns2 className="w-3.5 h-3.5" />
                          Wycinek FV ↔ {m.wzSources[0]?.sourceRoleLabel || 'WZ'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(runResult?.operationalWarnings?.length ?? 0) > 0 && (
            <details className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2 text-xs">
              <summary className="font-extrabold text-indigo-950 cursor-pointer select-none">
                Kontrola warunków umowy, zasad budowy i cen historycznych ({runResult!.operationalWarnings!.length})
              </summary>
              <div className="mt-2 space-y-1.5">
                {runResult!.operationalWarnings!.map((w) => (
                  <div
                    key={w.id}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      w.severity === 'WARNING'
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-white border-indigo-200 text-slate-800'
                    }`}
                  >
                    <span className="font-bold">{w.titlePl}:</span> {w.detailPl}
                  </div>
                ))}
              </div>
            </details>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-800">
            <p className="leading-relaxed flex-1 min-w-[240px]">{settlementOverview.sentence}</p>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setQaOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  qaOpen
                    ? 'border-purple-600 bg-purple-700 text-white'
                    : 'border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-900'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                Zapytaj Gemini 4
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerFilter('ALL');
                  openDetailsDrawer({
                    invoiceId: openInvoices.length === 1 ? openInvoices[0].meta.documentId : null,
                    wzId: runResult?.wzIdsMatched[0] ?? null,
                    tab: 'table',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                <Table2 className="w-3.5 h-3.5" />
                Podgląd pozycji ({settlementOverview.totalLines})
              </button>
            </div>
          </div>

          {qaOpen && (
            <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-purple-950 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-purple-700" />
                  Audytor Gemini 4 — weryfikacja parowania i surowych danych OCR
                </div>
                <div className="flex items-center gap-1.5">
                  {qaMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQaMessages([]);
                        setQaError(null);
                      }}
                      className="text-[11px] font-semibold text-purple-700 hover:underline cursor-pointer"
                    >
                      Wyczyść
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQaOpen(false)}
                    className="p-1 rounded-lg hover:bg-purple-100 text-purple-700 cursor-pointer"
                    title="Zamknij panel Gemini 4"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {qaMessages.length === 0 && !qaLoading && (
                <div className="text-[11px] text-purple-900/80">
                  Zapytaj o dowolną pozycję, różnicę kwot, metodę dopasowania z silnika parowania albo poproś o ponowne przeliczenie wierszy z OCR.
                </div>
              )}

              {qaMessages.length > 0 && (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {qaMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-white border border-slate-200 text-slate-900 ml-8'
                          : 'bg-purple-950 text-purple-50 mr-4'
                      }`}
                    >
                      {msg.role === 'ai' && (msg.modelUsed || msg.verdict) && (
                        <div className="flex flex-wrap items-center gap-1.5 mb-1 text-[10px]">
                          {msg.modelUsed && (
                            <span className="px-1.5 py-0.2 rounded bg-purple-800 text-purple-200 font-mono">
                              {msg.modelUsed}
                            </span>
                          )}
                          {msg.verdict && (
                            <span className="px-1.5 py-0.2 rounded bg-white/15 font-bold">
                              {msg.verdict === 'ROUNDING'
                                ? 'Zaokrąglenie'
                                : msg.verdict === 'OCR_CHECK'
                                  ? 'Sprawdź OCR na skanie'
                                  : msg.verdict === 'PRICE_DIFF'
                                    ? 'Różnica cenowa/ilościowa'
                                    : msg.verdict === 'OK'
                                      ? 'Zgodne'
                                      : 'Info'}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                      {msg.mathBreakdown && msg.mathBreakdown.length > 0 && (
                        <ul className="mt-2 pt-2 border-t border-white/15 space-y-0.5 font-mono text-[11px] text-purple-100 list-disc list-inside">
                          {msg.mathBreakdown.map((step, sIdx) => (
                            <li key={sIdx}>{step}</li>
                          ))}
                        </ul>
                      )}
                      {msg.role === 'ai' && msg.msgId && onAddAuditExplanation && (() => {
                        const alreadySaved = auditExplanations.some((e) => e.id === msg.msgId);
                        return (
                          <div className="mt-2.5 pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                            {alreadySaved ? (
                              <>
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Dopisano do teczki rozliczenia
                                </span>
                                {onRemoveAuditExplanation && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveAuditExplanation(msg.msgId!)}
                                    className="text-[11px] text-purple-200 hover:text-white underline cursor-pointer"
                                  >
                                    Usuń
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onAddAuditExplanation({
                                    id: msg.msgId!,
                                    lineId: msg.focusLineId,
                                    invoiceNumber: msg.invoiceNumber,
                                    invoiceLineLp: msg.invoiceLineLp,
                                    productName: msg.productName,
                                    verdict: msg.verdict,
                                    modelUsed: msg.modelUsed,
                                    explanationPl: msg.text,
                                    mathBreakdown: msg.mathBreakdown,
                                    addedBy: activeOperator.name,
                                    addedAtIso: new Date().toISOString(),
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold cursor-pointer transition"
                              >
                                + Dopisz wyjaśnienie{' '}
                                {msg.productName
                                  ? `do pozycji „${msg.productName}”`
                                  : 'do teczki rozliczenia'}{' '}
                                (dla Raportowca i Dyrektora)
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              )}

              {qaLoading && (
                <div className="text-[11px] font-semibold text-purple-800 flex items-center gap-2">
                  <span className="inline-block w-3.5 h-3.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                  Gemini 4 sprawdza surowe wiersze OCR i ślad silnika parowania…
                </div>
              )}

              {qaError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-[11px] text-rose-800">
                  {qaError}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void askGemini4AboutSettlement(qaInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Np. Dlaczego na gwoździach jest +0,04 zł? Sprawdź ceny z WZ i FV…"
                  className="flex-1 rounded-lg border border-purple-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !qaInput.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Wyślij
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* MAIN STAPLED DESK (full-width when table is clean; 2-column when unmatched items exist) */}
      <div
        className={
          isTableClean
            ? 'space-y-3'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start'
        }
      >
        {/* LEFT COLUMN (only at top when there are unmatched items or no invoices yet) */}
        {!isTableClean && (
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Pozostałe na stole (Niesparowane)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-200/80 font-mono text-[10px] font-bold text-slate-700">
              {unmatchedTotalCount}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto text-xs">
            {/* Nieblokujące przypomnienia o protokołach odbioru (tryb 'WARN') */}
            {(runResult?.protocolReminders ?? []).map((rem, idx) => (
              <div key={`prem-${idx}`} className="px-3.5 py-2.5 bg-amber-50/70 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-amber-500 text-white font-mono text-[10px] font-bold">
                      PROTOKÓŁ
                    </span>
                    <span className="font-mono font-bold text-amber-950 truncate">{rem.missingWzNumber}</span>
                  </div>
                  <div className="text-[11px] text-amber-900 mt-0.5 leading-snug">
                    {rem.messagePl}
                  </div>
                </div>
              </div>
            ))}

            {/* Braki WZ lub wymaganych protokołów wskazane na FV */}
            {(runResult?.missingWzAlerts ?? []).map((al, idx) => {
              const isProtocol = al.alertKind === 'MISSING_PROTOCOL' || /protok/i.test(al.missingWzNumber);
              return (
                <div key={`miss-${idx}`} className="px-3.5 py-2.5 bg-rose-50/60 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white font-mono text-[10px] font-bold">
                        {isProtocol ? 'PROTOKÓŁ' : 'BRAK WZ'}
                      </span>
                      <span className="font-mono font-bold text-rose-950 truncate">{al.missingWzNumber}</span>
                    </div>
                    <div className="text-[11px] text-rose-800 mt-0.5 leading-snug">
                      {al.messagePl || `Wskazana na ${al.invoiceNumber} — brak skanu w systemie.`}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Niesparowane pozycje z FV */}
            {unmatchedInvoiceLines.map((line) => (
              <button
                key={`unm-${line.id}`}
                type="button"
                onClick={() =>
                  openDetailsDrawer({
                    invoiceId: line.invoiceDocumentId,
                    wzId: line.wzSources[0]?.wzDocumentId ?? null,
                    tab: 'table',
                  })
                }
                className="w-full text-left px-3.5 py-2.5 hover:bg-rose-50/60 bg-rose-50/30 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-amber-600 text-white font-mono text-[10px] font-bold">
                      FV
                    </span>
                    <span className="font-bold text-slate-900 truncate">{line.invoiceProductName}</span>
                  </div>
                  <div className="text-[11px] text-rose-800 truncate mt-0.5">
                    {line.invoiceNumber} · {statusPill(line.status).label}
                  </div>
                </div>
                <span className="font-mono font-bold text-slate-900 shrink-0">
                  {fmtPln(line.invoiceNetValue)}
                </span>
              </button>
            ))}

            {/* Częściowe resztki WZ (tylko dla częściowo rozliczonych WZ — bez dublowania luźnych WZ) */}
            {partialWzRemainders.map((rem, idx) => (
              <div
                key={`rem-${rem.wzDocumentId}-${rem.wzLineLp}-${idx}`}
                className="px-3.5 py-2.5 bg-amber-50/30 flex items-center justify-between gap-2 hover:bg-amber-50/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[10px] font-bold">
                      RESZTKA
                    </span>
                    <span className="font-mono font-bold text-slate-900 truncate">{rem.wzNumber}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5">
                    {rem.productName} · zostało {rem.remainingQuantity}/{rem.originalQuantity} {rem.unit}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono font-bold text-amber-900">
                    {fmtPln(rem.remainingNetValue)}
                  </span>
                  {docById.get(rem.wzDocumentId) && (
                    <button
                      type="button"
                      onClick={() => onOpenOriginalModal(docById.get(rem.wzDocumentId)!)}
                      className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title="Podgląd skanu WZ"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Luźne otwarte WZ */}
            {looseWzDocs.map((wz) => (
              <div
                key={wz.meta.documentId}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                      WZ
                    </span>
                    <span className="font-mono font-extrabold text-slate-900 truncate">
                      {wz.dokument.numer}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {wz.dokument.dataWystawienia} · {wz.tabelaPozycji.length} poz. ·{' '}
                    {openInvoices.length === 0 ? 'Czeka na fakturę VAT' : 'Niepodpięta do bieżącej FV'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono font-bold text-slate-900">
                    {fmtPln(wz.podsumowanie.razemNetto ?? wz.podsumowanie.razemBrutto)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenOriginalModal(wz)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
                    title="Szybki podgląd skanu WZ"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {looseWzDocs.length === 0 &&
              unmatchedInvoiceLines.length === 0 &&
              (runResult?.missingWzAlerts.length ?? 0) === 0 &&
              (runResult?.protocolReminders?.length ?? 0) === 0 &&
              partialWzRemainders.length === 0 && (
                <div className="p-8 text-center text-xs text-emerald-700 space-y-1">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <div className="font-bold">Stół jest czysty!</div>
                  <div className="text-[11px] text-slate-500">
                    Wszystkie dokumenty bazowe są przypięte do faktur.
                  </div>
                </div>
              )}
          </div>

          {/* Calm separate section for future contract stages (NOT errors / unmatched WZ!) */}
          {(runResult?.contractProgress ?? []).some((cp) => cp.remainingStagesCount > 0) && (
            <div className="border-t border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 space-y-1.5 text-xs">
              <div className="font-extrabold text-indigo-950 text-[11px]">
                Pozostało w umowie na kolejne okresy
              </div>
              {(runResult?.contractProgress ?? []).map((cp) => (
                <div key={cp.contractDocumentId} className="space-y-1 text-[11px] text-indigo-900">
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>
                      Umowa {cp.contractNumber}: rozliczono {cp.settledStagesCount}/{cp.totalStagesCount} etapów
                    </span>
                    <span className="font-mono font-bold">
                      zostało {fmtPln(cp.remainingNet)}
                    </span>
                  </div>
                  <div className="text-[10px] text-indigo-800/90">
                    {cp.remainingStages.map((s) => `Etap ${s.lp}: ${s.opis}`).slice(0, 3).join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        )}

        {/* RIGHT / FULL-WIDTH COLUMN: Spięte pakiety (Zszywacz: Faktura na górze + podpięte WZ) */}
        <section className={isTableClean ? 'space-y-3' : 'lg:col-span-7 space-y-3'}>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                {!embeddedDeskOnly && !(liveReportRecord?.obiegAkceptacji?.pieczatki?.length)
                  ? `Propozycja spięcia (Faktura + ${settlementOverview?.primarySourceLabel || 'WZ'})`
                  : `Spięte pakiety (Faktura + ${settlementOverview?.primarySourceLabel || 'WZ'})`}
              </span>
              <div className="flex items-center gap-2">
                {openInvoices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerInvoiceId(null);
                      setExplorerWzId(null);
                      setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                      setExplorerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer shadow-2xs"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Otwórz stół faktur ({openInvoices.length} FV)
                  </button>
                )}
                {activeSchema && (
                  <span className="text-[10px] font-mono text-slate-500">
                    Schemat v{activeSchema.version}
                  </span>
                )}
              </div>
            </div>

            {openInvoices.length === 0 ? (
              <div className="p-10 text-center space-y-1.5 text-xs text-slate-500">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="font-bold text-slate-800">
                  Brak otwartej Faktury VAT od {supplierName}
                </div>
                <p className="text-[11px] max-w-sm mx-auto">
                  Otwarte dokumenty WZ leżą po lewej stronie i czekają na wgranie faktury VAT, do której system je podepnie.
                </p>
              </div>
            ) : isExecuting && !runResult ? (
              <div className="p-10 text-center text-xs text-slate-500 space-y-2">
                <div className="inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                <div>Spinam faktury z WZ według schematu v{activeSchema?.version}...</div>
              </div>
            ) : (
              <div className="p-3 space-y-2.5">
                {openInvoices.map((inv) => {
                  const invId = inv.meta.documentId;
                  const invMatches = runResult
                    ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === invId)
                    : [];
                  const stapledWzIds = Array.from(
                    new Set(
                      invMatches.flatMap((m) => m.wzSources.map((s) => s.wzDocumentId))
                    )
                  );
                  const problemCount = invMatches.filter(
                    (m) =>
                      m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
                      m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                      m.status === 'QTY_MISMATCH'
                  ).length;
                  const discountTotal = invMatches.reduce(
                    (s, m) => s + (m.discountNetPln && m.discountNetPln > 0 ? m.discountNetPln : 0),
                    0
                  );
                  const invWzNetSum = invMatches.reduce((s, m) => s + (m.wzTotalNetMatched ?? 0), 0);
                  const invFvNetSum =
                    invMatches.length > 0
                      ? invMatches.reduce((s, m) => s + (m.invoiceNetValue ?? 0), 0)
                      : inv.podsumowanie.razemNetto ?? inv.podsumowanie.razemBrutto ?? 0;
                  const invDiffPln = Math.round((invFvNetSum - invWzNetSum) * 100) / 100;
                  const isModalOpenForInv = explorerOpen && explorerInvoiceId === invId;
                  const matchedOkCount = invMatches.filter(
                    (m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
                  ).length;
                  const invSourceLabel =
                    invMatches.flatMap((m) => m.wzSources)[0]?.sourceRoleLabel ||
                    settlementOverview?.primarySourceLabel ||
                    'WZ';
                  const hoverSummary =
                    invMatches.length > 0
                      ? `Spięto ${matchedOkCount}/${invMatches.length} pozycji z ${stapledWzIds.length} ${invSourceLabel}` +
                        (discountTotal > 0.01 ? ` · Rabat: −${fmtPln(discountTotal)}` : '') +
                        (problemCount > 0 ? ` · Uwagi: ${problemCount}` : '')
                      : 'Kliknij, aby zobaczyć szczegóły';

                  const statusTone =
                    problemCount > 0
                      ? { label: `${problemCount} do wyjaśnienia`, cls: 'bg-rose-50 text-rose-800 border-rose-200' }
                      : discountTotal > 0.01
                        ? { label: `Rabat −${fmtPln(discountTotal)}`, cls: 'bg-teal-50 text-teal-800 border-teal-200' }
                        : runResult
                          ? { label: 'Zgodne 100%', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                          : { label: 'Oczekuje', cls: 'bg-slate-100 text-slate-600 border-slate-200' };

                  return (
                    <div
                      key={invId}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs transition hover:border-blue-300"
                    >
                      {/* Schematic Invoice Card Header (opens Explorer modal at this invoice folder) */}
                      <div
                        onClick={() => {
                          setExplorerInvoiceId(invId);
                          setExplorerWzId(null);
                          setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                          setExplorerOpen(true);
                        }}
                        className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 transition ${
                              isModalOpenForInv ? 'text-blue-600' : 'text-slate-400'
                            }`}
                          />
                          <span className="px-2 py-0.5 rounded bg-blue-700 text-white font-mono text-[10px] font-bold shrink-0">
                            FV
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-extrabold text-slate-900 truncate">
                              {inv.dokument.numer}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {inv.dokument.dataWystawienia} · {extractLineDescriptors(inv, false).length} poz. ·{' '}
                              <span className="text-blue-700 font-semibold">kliknij, aby zobaczyć spięte WZ</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                            <Paperclip className="w-3 h-3 text-slate-500" />
                            {stapledWzIds.length} WZ
                          </span>

                          {/* Status pill with hover tooltip */}
                          <div className="group relative">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-help ${statusTone.cls}`}
                            >
                              {statusTone.label}
                            </span>
                            <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 bottom-full mb-2 w-60 rounded-xl bg-slate-900 text-white px-3 py-2 text-[11px] shadow-xl z-30">
                              {hoverSummary}
                            </div>
                          </div>

                          <div className="text-right font-mono text-xs shrink-0">
                            <span className="font-extrabold text-slate-900">
                              FV {fmtPln(invFvNetSum)}
                            </span>
                            {runResult && invMatches.length > 0 && (
                              <span className="text-[10px] text-slate-500 ml-1.5">
                                (WZ {fmtPln(invWzNetSum)}
                                {Math.abs(invDiffPln) > 0.005
                                  ? ` · ${invDiffPln > 0 ? '+' : ''}${fmtPln(invDiffPln)}`
                                  : ''}
                                )
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenOriginalModal(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Podgląd skanu faktury"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
        </>
      )}

      {/* 3-LEVEL EXPLORER MODAL: Stół faktur (kafelki) -> WZ tej faktury -> Pozycje WZ ↔ FV */}
      {(embeddedDeskOnly || explorerOpen) && (() => {
        const selectedInv = explorerInvoiceId
          ? openInvoices.find((i) => i.meta.documentId === explorerInvoiceId) ?? null
          : null;
        const selectedWz = explorerWzId ? docById.get(explorerWzId) ?? null : null;
        const invMatches = selectedInv && runResult
          ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === selectedInv.meta.documentId)
          : [];
        const stapledWzIds = Array.from(
          new Set(invMatches.flatMap((m) => m.wzSources.map((s) => s.wzDocumentId)))
        );
        const wzLineMatches = selectedInv && selectedWz
          ? invMatches.filter((m) =>
              m.wzSources.some((s) => s.wzDocumentId === selectedWz.meta.documentId)
            )
          : [];

        const explorerCard = (
          <div
            className={
              embeddedDeskOnly
                ? 'bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col'
                : `bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${
                    explorerFullscreen
                      ? 'w-screen h-screen rounded-none'
                      : 'w-[95vw] max-w-6xl h-[86vh] rounded-2xl'
                  }`
            }
            onClick={(e) => e.stopPropagation()}
          >
              {/* Explorer Breadcrumb Header */}
              <header className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerInvoiceId(null);
                      setExplorerWzId(null);
                      setExplorerAbacusMode(false);
                      setExpandedAbacusLineId(null);
                      setFocusedOnlyLineId(null);
                      setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      !selectedInv
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Stół faktur ({openInvoices.length})
                  </button>

                  {selectedInv && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          setExplorerWzId(null);
                          setExplorerAbacusMode(false);
                          setExpandedAbacusLineId(null);
                          setFocusedOnlyLineId(null);
                          setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono transition cursor-pointer ${
                          !selectedWz && !explorerScanLine.active && !explorerAbacusMode
                            ? 'bg-blue-700 text-white'
                            : 'bg-white border border-slate-200 text-blue-800 hover:bg-blue-50'
                        }`}
                      >
                        {selectedInv.dokument.numer} (
                        {stapledWzIds.length > 0 && contextChainLabel
                          ? `${stapledWzIds.length} WZ + ${contextChainLabel}`
                          : contextChainLabel
                            ? contextChainLabel
                            : `${stapledWzIds.length} WZ`}
                        )
                      </button>
                    </>
                  )}

                  {selectedWz && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <button
                        type="button"
                        onClick={() =>
                          setExplorerScanLine({ active: false, invLp: null, wzLp: null })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono transition cursor-pointer ${
                          !explorerScanLine.active
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {selectedWz.dokument.numer} ({wzLineMatches.length} poz.)
                      </button>
                    </>
                  )}

                  {explorerAbacusMode && selectedInv && !explorerScanLine.active && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-mono">
                        Rozpisanie pozycji ({invMatches.length})
                      </span>
                    </>
                  )}

                  {explorerScanLine.active && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-700 text-white font-mono">
                        Skany FV ↔ WZ
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedInv && (
                    <button
                      type="button"
                      onClick={() => {
                        setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                        setExplorerWzId(null);
                        setExplorerAbacusMode((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        explorerAbacusMode && !explorerScanLine.active
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                      }`}
                      title="Pokaż jak zsumowały się ilości z wielu WZ na pozycje faktury"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      Rozpisanie pozycji ({invMatches.length})
                    </button>
                  )}
                  {selectedInv && (
                    <button
                      type="button"
                      onClick={() => {
                        if (explorerScanLine.active) {
                          setExplorerScanLine({ active: false, invLp: null, wzLp: null });
                        } else {
                          setExplorerScanLine({
                            active: true,
                            invLp: invMatches[0]?.invoiceLineLp ?? null,
                            wzLp:
                              invMatches[0]?.wzSources.find(
                                (s) =>
                                  s.wzDocumentId ===
                                  (selectedWz?.meta.documentId ?? stapledWzIds[0])
                              )?.wzLineLp ?? null,
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        explorerScanLine.active
                          ? 'border-indigo-600 bg-indigo-700 text-white'
                          : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                      {explorerScanLine.active ? '← Wróć ze skanów' : 'Skany FV ↔ WZ'}
                    </button>
                  )}
                  {!embeddedDeskOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() => setExplorerFullscreen((f) => !f)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                        title={explorerFullscreen ? 'Zmniejsz okno' : 'Pełny ekran'}
                      >
                        {explorerFullscreen ? (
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
                        onClick={() => setExplorerOpen(false)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Zamknij"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </header>

              {/* Explorer Body */}
              <div className="p-5 overflow-y-auto flex-1 text-xs">
                {/* LEVEL 4: Inline Scan Comparison inside the exact same Explorer table */}
                {explorerScanLine.active && selectedInv && (() => {
                  const availableWzIds =
                    stapledWzIds.length > 0
                      ? stapledWzIds
                      : allWzDocs.map((w) => w.meta.documentId);
                  const activeRightWz =
                    selectedWz ??
                    (availableWzIds[0] ? docById.get(availableWzIds[0]) ?? null : null);
                  const activeRightWzId = activeRightWz?.meta.documentId ?? null;
                  const activeWzIdx = activeRightWzId
                    ? availableWzIds.indexOf(activeRightWzId)
                    : -1;

                  // Wszystkie pozycje sparowane między wybraną FV i aktualnie oglądaną WZ
                  const pairMatches = activeRightWzId
                    ? invMatches.filter((m) =>
                        m.wzSources.some((s) => s.wzDocumentId === activeRightWzId)
                      )
                    : [];
                  const highlightInvLps = Array.from(
                    new Set(pairMatches.map((m) => m.invoiceLineLp))
                  );
                  const highlightWzLps = activeRightWzId
                    ? Array.from(
                        new Set(
                          pairMatches.flatMap((m) =>
                            m.wzSources
                              .filter((s) => s.wzDocumentId === activeRightWzId)
                              .map((s) => s.wzLineLp)
                          )
                        )
                      )
                    : [];

                  const switchToWz = (wzId: string) => {
                    const nextMatches = invMatches.filter((m) =>
                      m.wzSources.some((s) => s.wzDocumentId === wzId)
                    );
                    const first = nextMatches[0] ?? null;
                    const firstWzSrc = first?.wzSources.find((s) => s.wzDocumentId === wzId) ?? null;
                    setExplorerWzId(wzId);
                    setExplorerScanLine({
                      active: true,
                      invLp: first?.invoiceLineLp ?? null,
                      wzLp: firstWzSrc?.wzLineLp ?? null,
                    });
                  };

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExplorerScanLine({ active: false, invLp: null, wzLp: null })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            ← Wróć do {selectedWz ? 'pozycji WZ' : 'listy WZ'}
                          </button>

                          {availableWzIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1">
                              <span className="text-[10px] font-black uppercase text-slate-500 mr-1">
                                WZ ({availableWzIds.length}):
                              </span>
                              {availableWzIds.length > 1 && (
                                <button
                                  type="button"
                                  disabled={activeWzIdx <= 0}
                                  onClick={() => {
                                    if (activeWzIdx > 0) switchToWz(availableWzIds[activeWzIdx - 1]);
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                                  title="Poprzednia WZ"
                                >
                                  ←
                                </button>
                              )}
                              {availableWzIds.map((wzId) => {
                                const wDoc = docById.get(wzId);
                                const isCurrent = wzId === activeRightWzId;
                                const matchCount = invMatches.filter((m) =>
                                  m.wzSources.some((s) => s.wzDocumentId === wzId)
                                ).length;
                                return (
                                  <button
                                    key={wzId}
                                    type="button"
                                    onClick={() => switchToWz(wzId)}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold border transition cursor-pointer ${
                                      isCurrent
                                        ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                                    }`}
                                  >
                                    <span>{wDoc?.dokument.numer || wzId}</span>
                                    {matchCount > 0 && (
                                      <span
                                        className={`text-[10px] font-sans font-bold ${
                                          isCurrent ? 'text-indigo-200' : 'text-emerald-700'
                                        }`}
                                      >
                                        ({matchCount})
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                              {availableWzIds.length > 1 && (
                                <button
                                  type="button"
                                  disabled={activeWzIdx < 0 || activeWzIdx >= availableWzIds.length - 1}
                                  onClick={() => {
                                    if (activeWzIdx >= 0 && activeWzIdx < availableWzIds.length - 1) {
                                      switchToWz(availableWzIds[activeWzIdx + 1]);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                                  title="Następna WZ"
                                >
                                  →
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          {pairMatches.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              Zaznaczono sparowane pozycje: {pairMatches.length} (kliknij wiersz, aby podświetlić parę)
                            </span>
                          )}
                        </div>
                      </div>

                      {!activeRightWz && contextDocs.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            {renderDualScanPane({
                              leftDoc: selectedInv,
                              rightDoc: null,
                              highlightInvLp: explorerScanLine.invLp,
                              highlightWzLp: null,
                              highlightInvLps,
                              highlightWzLps: [],
                              onSelectInvLp: (lp) => {
                                setExplorerScanLine({
                                  active: true,
                                  invLp: lp,
                                  wzLp: null,
                                });
                              },
                            })}
                          </div>
                          <div className="rounded-xl border border-amber-200 bg-white overflow-hidden flex flex-col h-[calc(100vh-175px)] min-h-[520px]">
                            <div className="px-3 py-2 bg-amber-900 text-white flex items-center justify-between gap-2 text-xs shrink-0">
                              <div className="min-w-0 truncate">
                                <span className="text-[10px] uppercase tracking-wider text-amber-200 mr-1.5">
                                  Dokument bazowy ({contextDocs.length})
                                </span>
                                <span className="font-bold">
                                  {contextDocs[0].dokument.typ === 'PROTOKOL_ODBIORU'
                                    ? 'PROTOKÓŁ ODBIORU'
                                    : contextDocs[0].dokument.typ}
                                </span>
                              </div>
                            </div>
                            <div className="p-4 space-y-3 overflow-y-auto flex-1 bg-amber-50/30">
                              {contextDocs.map((cd) => {
                                const blankCount = (cd.polaWykropkowane ?? []).filter(
                                  (f) => !String(f.value || '').trim()
                                ).length;
                                const isTemplate =
                                  blankCount > 0 || (cd.polaDoUzupelnienia?.length ?? 0) > 0;
                                const stages = cd.tabelaPozycjiUmownych ?? [];
                                return (
                                  <div
                                    key={cd.meta.documentId}
                                    className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-2.5 shadow-xs"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono text-[9px] font-bold">
                                            {cd.dokument.typ === 'PROTOKOL_ODBIORU'
                                              ? 'PROTOKÓŁ'
                                              : cd.dokument.typ}
                                          </span>
                                          <span className="text-xs font-extrabold text-slate-900">
                                            {cd.dokument.numer || 'Dokument umowny'}
                                          </span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 mt-0.5">
                                          {cd.dostawca.nazwa}
                                          {cd.dokument.dataWystawienia
                                            ? ` · ${cd.dokument.dataWystawienia}`
                                            : ''}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void openContextDocPreview(cd)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        Otwórz skan
                                      </button>
                                    </div>
                                    {isTemplate && (
                                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950 font-semibold">
                                        Wzór do uzupełnienia
                                        {blankCount > 0 ? ` — brakuje ${blankCount} pól (np. stawek lub limitu).` : '.'}
                                      </div>
                                    )}
                                    {stages.length > 0 && (
                                      <div className="text-[11px] text-slate-700">
                                        <strong>Pozycje / etapy umowy ({stages.length}):</strong>{' '}
                                        {stages
                                          .slice(0, 4)
                                          .map((st) => st.opis || `Poz. ${st.lp}`)
                                          .join(', ')}
                                      </div>
                                    )}
                                    {cd.streszczeniePl && (
                                      <div className="text-[11px] text-slate-600 leading-relaxed">
                                        {cd.streszczeniePl}
                                      </div>
                                    )}
                                    <div className="text-[10px] text-slate-400">
                                      Ta faktura jest powiązana z powyższym dokumentem bazowym zamiast WZ.
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ) : (
                        renderDualScanPane({
                          leftDoc: selectedInv,
                          rightDoc: activeRightWz,
                          highlightInvLp: explorerScanLine.invLp,
                          highlightWzLp: explorerScanLine.wzLp,
                          highlightInvLps,
                          highlightWzLps,
                          onSelectInvLp: (lp) => {
                            const match = pairMatches.find((m) => m.invoiceLineLp === lp);
                            const wzSrc = activeRightWzId
                              ? match?.wzSources.find((s) => s.wzDocumentId === activeRightWzId)
                              : undefined;
                            setExplorerScanLine({
                              active: true,
                              invLp: lp,
                              wzLp: wzSrc?.wzLineLp ?? null,
                            });
                          },
                          onSelectWzLp: (lp) => {
                            const match = activeRightWzId
                              ? pairMatches.find((m) =>
                                  m.wzSources.some(
                                    (s) => s.wzDocumentId === activeRightWzId && s.wzLineLp === lp
                                  )
                                )
                              : undefined;
                            setExplorerScanLine({
                              active: true,
                              invLp: match?.invoiceLineLp ?? null,
                              wzLp: lp,
                            });
                          },
                        })
                      )}
                    </div>
                  );
                })()}

                {/* LEVEL 1: Grid of Invoice "folder cards" on the desk */}
                {!explorerScanLine.active && !selectedInv && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {openInvoices.map((inv) => {
                      const invId = inv.meta.documentId;
                      const matches = runResult
                        ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === invId)
                        : [];
                      const wzCount = new Set(
                        matches.flatMap((m) => m.wzSources.map((s) => s.wzDocumentId))
                      ).size;
                      const fvNet =
                        matches.length > 0
                          ? matches.reduce((s, m) => s + (m.invoiceNetValue ?? 0), 0)
                          : inv.podsumowanie.razemNetto ?? inv.podsumowanie.razemBrutto ?? 0;
                      const wzNet = matches.reduce((s, m) => s + (m.wzTotalNetMatched ?? 0), 0);
                      const hasAlerts = matches.some(
                        (m) =>
                          m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
                          m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                          m.status === 'QTY_MISMATCH'
                      );

                      return (
                        <button
                          key={invId}
                          type="button"
                          onClick={() => {
                            setExplorerInvoiceId(invId);
                            setExplorerWzId(null);
                          }}
                          className="text-left rounded-2xl border border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/40 p-4 space-y-2.5 transition cursor-pointer group shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-xs">
                              <FolderOpen className="w-5 h-5" />
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                hasAlerts
                                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              }`}
                            >
                              {hasAlerts ? 'Uwagi' : 'Zgodne 100%'}
                            </span>
                          </div>
                          <div>
                            <div className="font-mono text-sm font-black text-slate-900 group-hover:text-blue-800 truncate">
                              {inv.dokument.numer}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {inv.dokument.dataWystawienia} · {matches.length || extractLineDescriptors(inv, false).length} poz. · {wzCount} WZ
                            </div>
                          </div>
                          <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-500">WZ: {fmtPln(wzNet)}</span>
                            <strong className="text-slate-900">FV: {fmtPln(fvNet)}</strong>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* ABACUS ("Liczydło"): Invoice-centric sum breakdown (e.g. 2 + 8 = 10) */}
                {!explorerScanLine.active && selectedInv && explorerAbacusMode && (() => {
                  const multiSourceCount = invMatches.filter((m) => m.wzSources.length > 1).length;
                  const totalFvSum = invMatches.reduce((s, m) => s + (m.invoiceNetValue ?? 0), 0);
                  const totalWzSum = invMatches.reduce((s, m) => s + (m.wzTotalNetMatched ?? 0), 0);
                  const totalDiff = Math.round((totalFvSum - totalWzSum) * 100) / 100;
                  const visibleMatches = focusedOnlyLineId
                    ? invMatches.filter((m) => m.id === focusedOnlyLineId)
                    : invMatches;
                  const activeList = visibleMatches.length > 0 ? visibleMatches : invMatches;
                  const isFocusedSingle = Boolean(focusedOnlyLineId && visibleMatches.length > 0);
                  return (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <Calculator className="w-4 h-4 text-emerald-700" />
                          <span className="font-extrabold text-emerald-950">
                            {isFocusedSingle
                              ? `Bezpośredni podgląd spięcia wybranej pozycji FV ↔ ${contextChainLabel || 'WZ'}`
                              : contextDocs.length > 0
                                ? `Rozpisanie pozycji faktury względem bazy (${stapledWzIds.length > 0 ? 'WZ + ' : ''}${contextChainLabel})`
                                : 'Rozpisanie pozycji faktury na dokumenty WZ — kliknij wiersz, aby zobaczyć rezerwacje'}
                          </span>
                          {multiSourceCount > 0 && !isFocusedSingle && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-900 text-[10px] font-bold">
                              {multiSourceCount} poz. łączonych z kilku WZ
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {isFocusedSingle && (
                            <button
                              type="button"
                              onClick={() => setFocusedOnlyLineId(null)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
                            >
                              Pokaż wszystkie pozycje faktury ({invMatches.length})
                            </button>
                          )}
                          <div className="font-mono text-[11px] font-bold text-slate-800">
                            {contextDocs.length > 0 && totalWzSum === 0 ? (
                              <>
                                Suma FV: {fmtPln(totalFvSum)} · baza: {contextChainLabel} (brak stawek we wzorze)
                              </>
                            ) : (
                              <>
                                Suma WZ: {fmtPln(totalWzSum)} → Suma FV: {fmtPln(totalFvSum)} (różnica:{' '}
                                {totalDiff > 0 ? '+' : ''}
                                {fmtPln(totalDiff)})
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {contextDocs.length > 0 && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5 space-y-1.5 text-[11px]">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-800">
                            Łańcuch dokumentów bazowych ({contextDocs.length}): umowy, aneksy i protokoły odbioru
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {contextDocs.map((cd) => (
                              <div
                                key={cd.meta.documentId}
                                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 shadow-2xs"
                              >
                                <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[9px] font-black">
                                  {cd.dokument.typ}
                                </span>
                                <span className="font-mono font-bold text-slate-900">
                                  {cd.dokument.numer}
                                </span>
                                {cd.meta?.storagePath && (
                                  <button
                                    type="button"
                                    onClick={() => void openContextDocPreview(cd)}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-bold cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Skan
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        {activeList.map((m) => {
                          const isOpen = expandedAbacusLineId === m.id;
                          const isMulti = m.wzSources.length > 1;
                          const fvNet = m.invoiceNetValue ?? 0;
                          const wzNet = m.wzTotalNetMatched ?? 0;
                          const diff = Math.round((fvNet - wzNet) * 100) / 100;
                          const remaindersForLine = (runResult?.openWzRemainders ?? []).filter((rem) =>
                            m.wzSources.some(
                              (s) => s.wzDocumentId === rem.wzDocumentId && s.wzLineLp === rem.wzLineLp
                            )
                          );
                          const remQty = remaindersForLine.reduce((s, r) => s + r.remainingQuantity, 0);

                          return (
                            <div
                              key={m.id}
                              className={`rounded-xl border transition overflow-hidden ${
                                isMulti
                                  ? 'border-indigo-200 bg-indigo-50/20'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedAbacusLineId(isOpen ? null : m.id)
                                }
                                className="w-full text-left px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-50/80"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {isOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span className="font-mono text-[10px] font-bold text-slate-500 shrink-0">
                                    Lp {m.invoiceLineLp}
                                  </span>
                                  <span className="font-extrabold text-slate-900 truncate">
                                    {m.invoiceProductName}
                                  </span>
                                  {isMulti && (
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shrink-0">
                                      {m.wzSources.length} źródła WZ
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                                  <span className="text-slate-600">
                                    {m.wzSources.map((s) => `${s.wzQuantityAllocated}`).join(' + ') || '0'}{' '}
                                    = <strong>{m.matchedQuantityTotal}</strong> / {m.invoiceQuantity}{' '}
                                    {m.invoiceUnit}
                                  </span>
                                  <span className="font-extrabold text-slate-900">
                                    {fmtPln(wzNet)} → {fmtPln(fvNet)}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                      Math.abs(diff) <= 0.005
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : diff < 0
                                          ? 'bg-teal-100 text-teal-800'
                                          : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    {Math.abs(diff) <= 0.005
                                      ? '0,00 zł'
                                      : `${diff > 0 ? '+' : ''}${fmtPln(diff)}`}
                                  </span>
                                </div>
                              </button>

                              {isOpen && (
                                <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-3 space-y-2.5 text-[11px]">
                                  {m.wzSources.length === 0 ? (
                                    (liveReportRecord?.meta?.contextDocIdsMatched?.length ?? 0) > 0 ||
                                    (liveReportRecord?.postepUmow?.length ?? 0) > 0 ? (
                                      <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 space-y-1 text-indigo-950">
                                        <div className="font-bold flex items-center gap-1.5">
                                          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                          Rozliczono względem umowy / zlecenia (bez dokumentów WZ)
                                        </div>
                                        {(liveReportRecord?.postepUmow ?? []).map((cp) => (
                                          <div key={cp.contractDocumentId} className="text-[11px] text-indigo-900">
                                            Umowa <strong className="font-mono">{cp.contractNumber}</strong> · etapy:{' '}
                                            <strong>
                                              {cp.settledStagesCount}/{cp.totalStagesCount}
                                            </strong>{' '}
                                            {cp.totalContractNet && cp.totalContractNet > 0
                                              ? `(rozliczono ${fmtPln(cp.settledNet)} / ${fmtPln(cp.totalContractNet)})`
                                              : '— brak wpisanych stawek we wzorze umowy (wartość przyjęta z FV)'}
                                          </div>
                                        ))}
                                        {(liveReportRecord?.postepUmow?.length ?? 0) === 0 && (
                                          <div className="text-[11px] text-indigo-900">
                                            Faktura powiązana z umową kontekstową (podgląd oryginału umowy w nagłówku powyżej).
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="text-rose-700 font-bold">
                                        Brak podpiętych WZ do tej pozycji faktury.
                                      </div>
                                    )
                                  ) : (
                                    <div className="space-y-1.5">
                                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                                        Rozbicie po dokumentach WZ (kłódka rezerwacji dla tej faktury)
                                      </div>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {m.wzSources.map((s, idx) => {
                                          const wzDoc = docById.get(s.wzDocumentId);
                                          const origWzQty = wzDoc
                                            ? extractLineDescriptors(wzDoc, false).find(
                                                (l) => l.lp === s.wzLineLp
                                              )?.quantity ?? s.wzQuantityAllocated
                                            : s.wzQuantityAllocated;
                                          const remEntry = (runResult?.openWzRemainders ?? []).find(
                                            (rem) =>
                                              rem.wzDocumentId === s.wzDocumentId &&
                                              rem.wzLineLp === s.wzLineLp
                                          );
                                          const freeQty = remEntry?.remainingQuantity ?? 0;

                                          return (
                                            <div
                                              key={`${s.wzDocumentId}-${s.wzLineLp}-${idx}`}
                                              className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                                            >
                                              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                                                <span className="font-mono font-bold text-slate-700 text-[11px]">
                                                  {s.wzNumber} · Lp {s.wzLineLp}
                                                </span>
                                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                                                  <Lock className="w-3 h-3" />
                                                  Zarezerwowane
                                                </span>
                                              </div>

                                              <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                  <div className="text-[10px] text-slate-600 font-semibold">
                                                    Na WZ było
                                                  </div>
                                                  <div className="font-mono text-sm font-black text-slate-900">
                                                    {origWzQty} {s.wzUnit}
                                                  </div>
                                                </div>

                                                <div>
                                                  <div className="text-[10px] text-slate-600 font-semibold">
                                                    Spięto do tej FV
                                                  </div>
                                                  <div className="font-mono text-sm font-black text-emerald-700">
                                                    {s.wzQuantityAllocated} {s.wzUnit}
                                                  </div>
                                                  <div className="font-mono text-[10px] text-slate-600">
                                                    {fmtPln(s.wzNetAllocated)}
                                                  </div>
                                                </div>

                                                <div className="text-right">
                                                  <div className="text-[10px] text-slate-600 font-semibold">
                                                    Wolne na inne FV
                                                  </div>
                                                  <div
                                                    className={`font-mono text-sm font-black ${
                                                      freeQty > 0.001
                                                        ? 'text-amber-600'
                                                        : 'text-slate-500'
                                                    }`}
                                                  >
                                                    {freeQty} {s.wzUnit}
                                                  </div>
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-slate-700">
                                    <div className="font-mono flex flex-wrap items-center gap-1.5">
                                      <span className="font-sans font-bold text-slate-600">Razem:</span>
                                      <span>
                                        {m.wzSources.map((s) => `${s.wzQuantityAllocated} ${s.wzUnit}`).join(' + ') || '0'}{' '}
                                        = <strong className="text-emerald-800">{m.matchedQuantityTotal} {m.invoiceUnit} ({fmtPln(wzNet)})</strong>
                                      </span>
                                      <span className="text-slate-300">|</span>
                                      <span>
                                        Na FV: <strong>{m.invoiceQuantity} {m.invoiceUnit} ({fmtPln(fvNet)})</strong>
                                      </span>
                                      <span className="text-slate-300">|</span>
                                      <span>
                                        Wolne łącznie: <strong>{remQty} {m.invoiceUnit}</strong>
                                      </span>
                                    </div>
                                    {m.wzSources[0] && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setExplorerWzId(m.wzSources[0].wzDocumentId);
                                          setExplorerScanLine({
                                            active: true,
                                            invLp: m.invoiceLineLp,
                                            wzLp: m.wzSources[0].wzLineLp,
                                          });
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                                      >
                                        Pokaż w Pozycjach JSON →
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* LEVEL 2: WZ folders inside selected Invoice */}
                {!explorerScanLine.active && selectedInv && !selectedWz && !explorerAbacusMode && (
                  <div className="space-y-2">
                    {stapledWzIds.length === 0 ? (
                      <div className="p-8 text-center text-rose-700 font-semibold">
                        Żadna WZ nie została jeszcze przypięta do tej faktury.
                      </div>
                    ) : (
                      stapledWzIds.map((wzId) => {
                        const wzDoc = docById.get(wzId);
                        if (!wzDoc) return null;
                        const wzLines = invMatches.filter((m) =>
                          m.wzSources.some((s) => s.wzDocumentId === wzId)
                        );
                        const avgConfidencePct =
                          wzLines.length > 0
                            ? Math.round(
                                (wzLines.reduce((acc, m) => acc + (m.matchConfidence ?? 0), 0) /
                                  wzLines.length) *
                                  100
                              )
                            : null;
                        const uniqueMethods = Array.from(
                          new Set(wzLines.map((m) => formatMatchMethodLabel(m.matchMethod)))
                        );
                        const hasIssueOnWz = wzLines.some(
                          (m) =>
                            m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
                            m.status === 'QTY_MISMATCH' ||
                            m.status === 'EXTRA_ON_INVOICE_NO_WZ'
                        );
                        const discountOnWz = wzLines.reduce(
                          (s, m) => s + (m.discountNetPln && m.discountNetPln > 0 ? m.discountNetPln : 0),
                          0
                        );

                        return (
                          <div
                            key={wzId}
                            onClick={() => setExplorerWzId(wzId)}
                            className="rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 transition cursor-pointer"
                          >
                            <div className="min-w-[190px] flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold shrink-0">
                                WZ
                              </span>
                              <div className="min-w-0">
                                <div className="font-mono font-extrabold text-slate-900 truncate">
                                  {wzDoc.dokument.numer}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {wzDoc.dokument.dataWystawienia} · {wzLines.length} poz. ·{' '}
                                  <span className="text-blue-700 font-semibold">kliknij, aby zobaczyć pozycje</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex-1 min-w-[200px] flex flex-wrap items-center justify-center gap-1.5">
                              {uniqueMethods.map((methodLabel) => (
                                <span
                                  key={methodLabel}
                                  className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold"
                                >
                                  {methodLabel}
                                </span>
                              ))}
                              {avgConfidencePct !== null && (
                                <span
                                  className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-extrabold ${
                                    avgConfidencePct >= 90
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : avgConfidencePct >= 75
                                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                  }`}
                                >
                                  Pewność nazw: {avgConfidencePct}%
                                </span>
                              )}
                              {hasIssueOnWz ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold">
                                  Uwagi
                                </span>
                              ) : discountOnWz > 0.01 ? (
                                <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold">
                                  Rabat −{fmtPln(discountOnWz)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                                  Zgodne 1:1
                                </span>
                              )}
                            </div>

                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="font-mono font-extrabold text-slate-900 mr-1">
                                {fmtPln(wzDoc.podsumowanie.razemNetto ?? wzDoc.podsumowanie.razemBrutto)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenOriginalModal(wzDoc)}
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                                title="Podgląd skanu WZ"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const firstMatch = wzLines[0];
                                  const firstSrc = firstMatch?.wzSources.find(
                                    (s) => s.wzDocumentId === wzId
                                  );
                                  setExplorerWzId(wzId);
                                  setExplorerScanLine({
                                    active: true,
                                    invLp: firstMatch?.invoiceLineLp ?? null,
                                    wzLp: firstSrc?.wzLineLp ?? null,
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-bold cursor-pointer"
                              >
                                Porównaj
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* LEVEL 3: Line-by-line comparison of selected WZ <-> Invoice */}
                {!explorerScanLine.active && selectedInv && selectedWz && !explorerAbacusMode && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExplorerWzId(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        ← Wróć do listy WZ
                      </button>
                      <span className="text-[11px] text-slate-500">
                        Kliknij pozycję, aby otworzyć skan FV obok skanu WZ z podświetleniem wiersza
                      </span>
                    </div>

                    <table className="w-full text-left text-xs border-collapse rounded-xl overflow-hidden border border-slate-200">
                      <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Pozycja na WZ ({selectedWz.dokument.numer})</th>
                          <th className="p-2.5 text-center">Dopasowanie</th>
                          <th className="p-2.5">Pozycja na FV ({selectedInv.dokument.numer})</th>
                          <th className="p-2.5 text-right">WZ → FV (Netto)</th>
                          <th className="p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {wzLineMatches.map((m) => {
                          const src = m.wzSources.find(
                            (s) => s.wzDocumentId === selectedWz.meta.documentId
                          );
                          const pill = statusPill(m.status);
                          const confPct = Math.round((m.matchConfidence ?? 0) * 100);
                          return (
                            <tr
                              key={m.id}
                              onClick={() => {
                                setExplorerScanLine({
                                  active: true,
                                  invLp: m.invoiceLineLp,
                                  wzLp: src?.wzLineLp ?? null,
                                });
                              }}
                              className="hover:bg-blue-50/40 cursor-pointer"
                            >
                              <td className="p-2.5">
                                <div className="font-bold text-slate-900">
                                  {src?.wzProductName || m.invoiceProductName}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  Lp {src?.wzLineLp ?? '—'} · {src?.wzQuantityAllocated ?? 0} {src?.wzUnit ?? ''}
                                  {src?.wzUnitNetPrice !== null && src?.wzUnitNetPrice !== undefined
                                    ? ` × ${fmtPln(src.wzUnitNetPrice)}`
                                    : ''}
                                </div>
                              </td>
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="inline-flex px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                                  {formatMatchMethodLabel(m.matchMethod)} · {confPct}%
                                </span>
                              </td>
                              <td className="p-2.5">
                                <div className="font-bold text-slate-900">{m.invoiceProductName}</div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  Lp {m.invoiceLineLp} · {m.invoiceQuantity} {m.invoiceUnit}
                                  {m.invoiceUnitNetPrice !== null
                                    ? ` × ${fmtPln(m.invoiceUnitNetPrice)}`
                                    : ''}
                                </div>
                              </td>
                              <td className="p-2.5 text-right font-mono whitespace-nowrap">
                                <span className="text-slate-600">{fmtPln(src?.wzNetAllocated ?? m.wzTotalNetMatched)}</span>
                                {' → '}
                                <strong className="text-slate-900">{fmtPln(m.invoiceNetValue)}</strong>
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${pill.cls}`}>
                                  {pill.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
        );

        if (embeddedDeskOnly) {
          return explorerCard;
        }

        return (
          <div
            className={`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center ${
              explorerFullscreen ? 'p-0' : 'p-3 sm:p-5'
            }`}
            onClick={() => setExplorerOpen(false)}
          >
            {explorerCard}
          </div>
        );
      })()}

      {/* KREATOR RAPORTU I PRZEKAZANIA DALEJ (Biuro -> wybrany Dyrektor / Odbiorca) */}
      {reportWizardOpen && runResult && liveReportRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !isApproving && setReportWizardOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  Kreator raportu i przekazania dalej
                </div>
                <h3 className="text-sm font-black text-slate-900 mt-0.5">
                  {supplierName} · {siteName}
                </h3>
              </div>
              <button
                type="button"
                disabled={isApproving}
                onClick={() => setReportWizardOpen(false)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="Zamknij"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {/* Krok 1: Co wchodzi do raportu */}
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
                      1
                    </span>
                    Podsumowanie raportu (spięte dokumenty)
                  </h4>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    Okres:
                    <input
                      type="month"
                      value={settlementMonthKey}
                      onChange={(e) => onChangeMonthKey(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono font-bold text-slate-900"
                    />
                  </label>
                </div>

                {settlementOverview && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="grid grid-cols-3 gap-2 font-mono">
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 font-sans">FV netto</div>
                        <div className="font-black text-slate-900">
                          {fmtPln(settlementOverview.totalFvNet)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 font-sans">WZ netto</div>
                        <div className="font-black text-slate-900">
                          {fmtPln(settlementOverview.totalWzNet)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 font-sans">Różnica</div>
                        <div
                          className={`font-black ${
                            Math.abs(settlementOverview.diffPln) <= 0.005
                              ? 'text-emerald-700'
                              : settlementOverview.diffPln < 0
                                ? 'text-teal-700'
                                : 'text-amber-800'
                          }`}
                        >
                          {settlementOverview.diffPln > 0 ? '+' : ''}
                          {fmtPln(settlementOverview.diffPln)}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      {settlementOverview.sentence}
                    </p>
                    {auditExplanations.length > 0 && (
                      <div className="rounded-lg border border-purple-200 bg-purple-50/80 px-2.5 py-1.5 space-y-1">
                        <div className="text-[10px] font-extrabold text-purple-900">
                          Dołączone wyjaśnienia audytu AI ({auditExplanations.length}) — widoczne dla Raportowca i Dyrektora
                        </div>
                        <ul className="space-y-0.5 text-[11px] text-purple-950 list-disc list-inside">
                          {auditExplanations.map((e) => (
                            <li key={e.id} className="truncate">
                              {e.productName ? <strong>{e.productName}: </strong> : null}
                              {e.explanationPl}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Krok 2: Wybór odbiorcy (zwija się po wybraniu, żeby oszczędzać miejsce) */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
                      2
                    </span>
                    Do kogo przesłać raport dalej?
                  </h4>
                  {selectedRecipient && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingRecipient) {
                          onSelectRecipient(null);
                        } else {
                          setIsEditingRecipient(true);
                          setShowAllRecipients(false);
                        }
                      }}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      {isEditingRecipient ? 'Wyczyść wybór' : 'Zmień odbiorcę'}
                    </button>
                  )}
                </div>

                {selectedRecipient && !isEditingRecipient ? (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{selectedRecipient.displayName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                          Wybrany
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {selectedRecipient.roleName || selectedRecipient.operatorRole || 'DYREKTOR'}
                        {selectedRecipient.email ? ` · ${selectedRecipient.email}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditingRecipient(true)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
                    >
                      Zmień
                    </button>
                  </div>
                ) : loadingRecipients ? (
                  <div className="rounded-xl border border-slate-200 p-4 text-center text-slate-500">
                    Ładuję listę Dyrektorów i odbiorców…
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {directorCandidates.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Szybki wybór — Dyrektorzy ({directorCandidates.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {directorCandidates.map((u) => {
                            const active = selectedRecipient?.uid === u.uid;
                            return (
                              <button
                                key={u.uid}
                                type="button"
                                onClick={() => {
                                  onSelectRecipient(u);
                                  setIsEditingRecipient(false);
                                }}
                                className={`text-left rounded-xl border p-3 transition cursor-pointer flex items-center justify-between gap-2 ${
                                  active
                                    ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600'
                                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                                    <UserCheck
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        active ? 'text-emerald-600' : 'text-slate-400'
                                      }`}
                                    />
                                    {u.displayName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                    {u.roleName || u.operatorRole || 'DYREKTOR'}
                                    {u.email ? ` · ${u.email}` : ''}
                                  </div>
                                </div>
                                {active && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                                    Wybrany
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(directorCandidates.length === 0 || showAllRecipients) ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-2.5">
                        <PesamUserPicker
                          users={recipientUsers}
                          selectedUid={selectedRecipient?.uid ?? null}
                          onSelectUser={(u) => {
                            onSelectRecipient(u);
                            setIsEditingRecipient(false);
                          }}
                          title="Wszyscy użytkownicy PESAM"
                          actionLabel="Wybierz"
                        />
                      </div>
                    ) : (
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowAllRecipients(true)}
                          className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                        >
                          + Wybierz inną osobę z pełnej listy ({recipientUsers.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <label className="flex items-center gap-2 pt-0.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmailToo}
                    onChange={(e) => onToggleSendEmail(e.target.checked)}
                  />
                  Wyślij także powiadomienie e-mail do wybranego odbiorcy
                </label>
              </section>

              {/* Krok 3: Pytanie AI — co powinno znaleźć się w raporcie */}
              <section className="space-y-2 rounded-xl border border-purple-200 bg-purple-50/40 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-extrabold text-purple-950 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] inline-flex items-center justify-center font-mono">
                        3
                      </span>
                      <Bot className="w-3.5 h-3.5 text-purple-700" />
                      Co według Ciebie powinno znaleźć się w tym raporcie?
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                      Ptaszki zapisywane dla dostawcy
                    </span>
                  </div>
                  <p className="text-[11px] text-purple-900/80 pl-6">
                    Zaznaczone punkty są pamiętane dla tego dostawcy i przekazywane do Mózgu Raportowca. Jeśli do czegoś nie ma danych w systemie, napisze to wprost i niczego nie zmyśli.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pl-6">
                  {[
                    {
                      checked: repIncludeSignatures,
                      toggle: () => {
                        const val = !repIncludeSignatures;
                        setRepIncludeSignatures(val);
                        saveReportPrefs({
                          signatures: val,
                          rules: repIncludeRules,
                          telemetry: repIncludeTelemetry,
                          history: repIncludeHistory,
                          expenses: repIncludeExpenses,
                        });
                      },
                      label: 'Status podpisów FV i WZ',
                    },
                    {
                      checked: repIncludeRules,
                      toggle: () => {
                        const val = !repIncludeRules;
                        setRepIncludeRules(val);
                        saveReportPrefs({
                          signatures: repIncludeSignatures,
                          rules: val,
                          telemetry: repIncludeTelemetry,
                          history: repIncludeHistory,
                          expenses: repIncludeExpenses,
                        });
                      },
                      label: 'Reguły zakupowe budowy (Rules)',
                    },
                    {
                      checked: repIncludeTelemetry,
                      toggle: () => {
                        const val = !repIncludeTelemetry;
                        setRepIncludeTelemetry(val);
                        saveReportPrefs({
                          signatures: repIncludeSignatures,
                          rules: repIncludeRules,
                          telemetry: val,
                          history: repIncludeHistory,
                          expenses: repIncludeExpenses,
                        });
                      },
                      label: 'Kanały wgrania i czasy (SLA)',
                    },
                    {
                      checked: repIncludeHistory,
                      toggle: () => {
                        const val = !repIncludeHistory;
                        setRepIncludeHistory(val);
                        saveReportPrefs({
                          signatures: repIncludeSignatures,
                          rules: repIncludeRules,
                          telemetry: repIncludeTelemetry,
                          history: val,
                          expenses: repIncludeExpenses,
                        });
                      },
                      label: 'Porównanie cen z historią',
                    },
                    {
                      checked: repIncludeExpenses,
                      toggle: () => {
                        const val = !repIncludeExpenses;
                        setRepIncludeExpenses(val);
                        saveReportPrefs({
                          signatures: repIncludeSignatures,
                          rules: repIncludeRules,
                          telemetry: repIncludeTelemetry,
                          history: repIncludeHistory,
                          expenses: val,
                        });
                      },
                      label: 'Drobne wydatki z placu',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={opt.toggle}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        opt.checked
                          ? 'border-purple-600 bg-purple-700 text-white'
                          : 'border-purple-200 bg-white text-purple-900 hover:bg-purple-100/60'
                      }`}
                    >
                      {opt.checked ? '✓ ' : '+ '}
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="pl-6">
                  <input
                    type="text"
                    value={repCustomFocus}
                    onChange={(e) => setRepCustomFocus(e.target.value)}
                    placeholder="Opcjonalnie dopisz własne pytanie dla AI (np. czy były gwoździe lub transport)…"
                    className="w-full rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                  />
                </div>
              </section>

              {/* Krok 4: Notatka Biura */}
              <section className="space-y-1.5">
                <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
                    4
                  </span>
                  Krótka notatka Biura dla odbiorcy (opcjonalna)
                </h4>
                <textarea
                  rows={2}
                  value={biuroNote}
                  onChange={(e) => onChangeBiuroNote(e.target.value)}
                  placeholder="Np. Wszystkie WZ zgodne 1:1, drobne zaokrąglenie +0,04 zł na gwoździach — do dalszego podziału na kategorie…"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </section>
            </div>

            <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onExportExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={() => setReportWizardOpen(false)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={() => {
                    onApproveComplete(buildReportFocusPrompt());
                    setReportWizardOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isApproving
                    ? 'Zapisuję raport…'
                    : selectedRecipient
                      ? `Zatwierdź i wyślij do ${selectedRecipient.displayName}`
                      : 'Zatwierdź pieczątką Biura i zapisz raport'}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* SLIDE-OVER DETAILS DRAWER (Tabela dopasowań pozycji FV ↔ WZ + Porównanie 2 skanów) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-[1280px] xl:w-[88vw] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md cursor-pointer ${
                      drawerTab === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    Tabela dopasowań pozycji ({drawerMatches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('scans')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md cursor-pointer ${
                      drawerTab === 'scans' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    Porównanie 2 skanów (FV | WZ)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {drawerTab === 'table' && (
                  <div className="flex items-center gap-1 text-[11px] font-bold">
                    {(
                      [
                        { id: 'ALL', label: `Wszystkie (${drawerCounts.all})` },
                        { id: 'PROBLEMS', label: `Problemy / Różnice (${drawerCounts.problems})` },
                        { id: 'DISCOUNT', label: `Z rabatem (${drawerCounts.discounts})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDrawerFilter(f.id)}
                        className={`px-2 py-1 rounded-lg border cursor-pointer ${
                          drawerFilter === f.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  title="Zamknij"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {drawerTab === 'table' ? (
              <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3">
                {/* Compact 3-second summary strip inside modal */}
                {drawerBaseMatches.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 font-mono">
                      <span>
                        <span className="text-slate-500">WZ netto:</span>{' '}
                        <strong className="text-slate-900">{fmtPln(drawerSummary.totalWzNet)}</strong>
                      </span>
                      <span className="text-slate-300">→</span>
                      <span>
                        <span className="text-slate-500">FV netto:</span>{' '}
                        <strong className="text-slate-900">{fmtPln(drawerSummary.totalFvNet)}</strong>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          Math.abs(drawerSummary.diffPln) <= 0.005
                            ? 'bg-emerald-100 text-emerald-800'
                            : drawerSummary.diffPln < 0
                              ? 'bg-teal-100 text-teal-800'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        Różnica: {drawerSummary.diffPln > 0 ? '+' : ''}
                        {fmtPln(drawerSummary.diffPln)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-snug">
                      {drawerSummary.sentence}
                    </p>
                  </div>
                )}

                <table className="w-full text-left text-xs border-collapse rounded-xl overflow-hidden border border-slate-200">
                  <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Pozycja na FV</th>
                      <th className="p-2.5">Przypięta WZ</th>
                      <th className="p-2.5 text-right">Ilość FV / WZ</th>
                      <th className="p-2.5 text-right">WZ → FV (Netto)</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drawerMatches.map((m) => {
                      const pill = statusPill(m.status);
                      return (
                        <tr
                          key={m.id}
                          onClick={() => {
                            setDrawerInvoiceId(m.invoiceDocumentId);
                            setHighlightInvLp(m.invoiceLineLp);
                            if (m.wzSources[0]) {
                              setDrawerWzId(m.wzSources[0].wzDocumentId);
                              setHighlightWzLp(m.wzSources[0].wzLineLp);
                            }
                            setDrawerTab('scans');
                          }}
                          className="hover:bg-blue-50/50 cursor-pointer"
                          title="Kliknij, aby porównać tę pozycję na skanach FV i WZ"
                        >
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900">{m.invoiceProductName}</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {m.invoiceNumber} · Lp {m.invoiceLineLp}
                            </div>
                          </td>
                          <td className="p-2.5">
                            {m.wzSources.length === 0 ? (
                              <span className="text-rose-700 italic text-[11px]">Brak WZ</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {m.wzSources.map((s, idx) => (
                                  <span
                                    key={`${s.wzDocumentId}-${s.wzLineLp}-${idx}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[10px] font-bold text-blue-900"
                                  >
                                    {s.wzNumber}
                                    <ArrowRight className="h-2.5 w-2.5 text-blue-400" />
                                    {s.wzQuantityAllocated} {s.wzUnit}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            {m.invoiceQuantity} {m.invoiceUnit} / {m.matchedQuantityTotal}
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <span className="text-slate-500">{fmtPln(m.wzTotalNetMatched)}</span>
                            {' → '}
                            <strong className="text-slate-900">{fmtPln(m.invoiceNetValue)}</strong>
                            {m.discountNetPln !== null && Math.abs(m.discountNetPln) > 0.01 && (
                              <div className={`text-[10px] font-bold ${m.discountNetPln > 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                                {m.discountNetPln > 0 ? `Rabat −${fmtPln(m.discountNetPln)}` : `Drożej +${fmtPln(Math.abs(m.discountNetPln))}`}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${pill.cls}`}>
                              {pill.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {drawerMatches.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-500">
                          Brak pozycji spełniających wybrany filtr.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
                {activeScanLine && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                          Pozycja FV (tabela OCR)
                        </div>
                        <div className="font-bold text-slate-900">
                          {activeScanLine.invoiceProductName}{' '}
                          <span className="font-mono font-normal text-slate-500">
                            · {activeScanLine.invoiceNumber} Lp {activeScanLine.invoiceLineLp}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-700">
                          {activeScanLine.invoiceQuantity} {activeScanLine.invoiceUnit} · cena jedn.:{' '}
                          <strong>{fmtPln(activeScanLine.invoiceUnitNetPrice)}</strong> · netto:{' '}
                          <strong className="text-slate-900">
                            {fmtPln(activeScanLine.invoiceNetValue)}
                          </strong>
                        </div>
                      </div>

                      {(() => {
                        const scanDiff =
                          activeScanLine.invoiceNetValue !== null &&
                          activeScanLine.wzTotalNetMatched !== null
                            ? Math.round(
                                (activeScanLine.invoiceNetValue -
                                  activeScanLine.wzTotalNetMatched) *
                                  100
                              ) / 100
                            : null;
                        return (
                          <div className="text-right font-mono space-y-0.5">
                            <div className="text-[11px] text-slate-600">
                              Suma WZ netto:{' '}
                              <strong className="text-slate-900">
                                {fmtPln(activeScanLine.wzTotalNetMatched)}
                              </strong>
                            </div>
                            {scanDiff !== null && (
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  Math.abs(scanDiff) <= 0.005
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : scanDiff < 0
                                      ? 'bg-teal-100 text-teal-800'
                                      : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                Różnica (FV − {activeScanLine.wzSources[0]?.sourceRoleLabel || settlementOverview?.primarySourceLabel || 'WZ'}): {scanDiff > 0 ? '+' : ''}
                                {fmtPln(scanDiff)}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {activeScanLine.wzSources.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-200/80 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          Podpięte wiersze WZ (tabela OCR — kliknij, aby podświetlić na skanie po prawej)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeScanLine.wzSources.map((s, idx) => {
                            const isActive =
                              drawerWzId === s.wzDocumentId && highlightWzLp === s.wzLineLp;
                            return (
                              <button
                                key={`${s.wzDocumentId}-${s.wzLineLp}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setDrawerWzId(s.wzDocumentId);
                                  setHighlightWzLp(s.wzLineLp);
                                }}
                                className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] transition cursor-pointer ${
                                  isActive
                                    ? 'border-blue-600 bg-blue-600 text-white font-bold shadow-xs'
                                    : 'border-slate-300 bg-white hover:border-blue-400 text-slate-800'
                                }`}
                              >
                                {s.wzNumber} · Lp {s.wzLineLp} · {s.wzQuantityAllocated} {s.wzUnit}
                                {s.wzUnitNetPrice !== null ? ` × ${fmtPln(s.wzUnitNetPrice)}` : ''}
                                {s.wzNetAllocated !== null ? ` = ${fmtPln(s.wzNetAllocated)}` : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(() => {
                  const activeLeftInv = drawerInvoiceId
                    ? docById.get(drawerInvoiceId) ?? null
                    : openInvoices[0] ?? null;
                  const activeLeftInvId = activeLeftInv?.meta.documentId ?? null;
                  const drawerInvMatches =
                    activeLeftInvId && runResult
                      ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === activeLeftInvId)
                      : [];
                  const drawerStapledWzIds = Array.from(
                    new Set(
                      drawerInvMatches.flatMap((m) => m.wzSources.map((s) => s.wzDocumentId))
                    )
                  );
                  const availableDrawerWzIds =
                    drawerStapledWzIds.length > 0
                      ? drawerStapledWzIds
                      : allWzDocs.map((w) => w.meta.documentId);
                  const activeRightWz = drawerWzId
                    ? docById.get(drawerWzId) ?? null
                    : availableDrawerWzIds[0]
                      ? docById.get(availableDrawerWzIds[0]) ?? null
                      : allWzDocs[0] ?? null;
                  const activeRightWzId = activeRightWz?.meta.documentId ?? null;
                  const activeDrawerWzIdx = activeRightWzId
                    ? availableDrawerWzIds.indexOf(activeRightWzId)
                    : -1;

                  const drawerPairMatches = activeRightWzId
                    ? drawerInvMatches.filter((m) =>
                        m.wzSources.some((s) => s.wzDocumentId === activeRightWzId)
                      )
                    : [];
                  const drawerHighlightInvLps = Array.from(
                    new Set(drawerPairMatches.map((m) => m.invoiceLineLp))
                  );
                  const drawerHighlightWzLps = activeRightWzId
                    ? Array.from(
                        new Set(
                          drawerPairMatches.flatMap((m) =>
                            m.wzSources
                              .filter((s) => s.wzDocumentId === activeRightWzId)
                              .map((s) => s.wzLineLp)
                          )
                        )
                      )
                    : [];

                  const switchDrawerWz = (wzId: string) => {
                    const nextMatches = drawerInvMatches.filter((m) =>
                      m.wzSources.some((s) => s.wzDocumentId === wzId)
                    );
                    const first = nextMatches[0] ?? null;
                    const firstWzSrc = first?.wzSources.find((s) => s.wzDocumentId === wzId) ?? null;
                    setDrawerWzId(wzId);
                    setHighlightInvLp(first?.invoiceLineLp ?? null);
                    setHighlightWzLp(firstWzSrc?.wzLineLp ?? null);
                  };

                  return (
                    <div className="space-y-2.5">
                      {availableDrawerWzIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-[10px] font-black uppercase text-slate-500 mr-1">
                              Podpięte {settlementOverview?.primarySourceLabel || 'WZ'} ({availableDrawerWzIds.length}):
                            </span>
                            {availableDrawerWzIds.length > 1 && (
                              <button
                                type="button"
                                disabled={activeDrawerWzIdx <= 0}
                                onClick={() => {
                                  if (activeDrawerWzIdx > 0) {
                                    switchDrawerWz(availableDrawerWzIds[activeDrawerWzIdx - 1]);
                                  }
                                }}
                                className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 text-xs font-bold cursor-pointer"
                                title="Poprzednia WZ"
                              >
                                ←
                              </button>
                            )}
                            {availableDrawerWzIds.map((wzId) => {
                              const wDoc = docById.get(wzId);
                              const isCurrent = wzId === activeRightWzId;
                              const matchCount = drawerInvMatches.filter((m) =>
                                m.wzSources.some((s) => s.wzDocumentId === wzId)
                              ).length;
                              return (
                                <button
                                  key={wzId}
                                  type="button"
                                  onClick={() => switchDrawerWz(wzId)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-mono text-[11px] font-bold border transition cursor-pointer ${
                                    isCurrent
                                      ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                                  }`}
                                >
                                  <span>{wDoc?.dokument.numer || wzId}</span>
                                  {matchCount > 0 && (
                                    <span
                                      className={`text-[10px] font-sans font-bold ${
                                        isCurrent ? 'text-indigo-200' : 'text-emerald-700'
                                      }`}
                                    >
                                      ({matchCount})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                            {availableDrawerWzIds.length > 1 && (
                              <button
                                type="button"
                                disabled={
                                  activeDrawerWzIdx < 0 ||
                                  activeDrawerWzIdx >= availableDrawerWzIds.length - 1
                                }
                                onClick={() => {
                                  if (
                                    activeDrawerWzIdx >= 0 &&
                                    activeDrawerWzIdx < availableDrawerWzIds.length - 1
                                  ) {
                                    switchDrawerWz(availableDrawerWzIds[activeDrawerWzIdx + 1]);
                                  }
                                }}
                                className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 text-xs font-bold cursor-pointer"
                                title="Następna WZ"
                              >
                                →
                              </button>
                            )}
                          </div>

                          {drawerPairMatches.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              Zaznaczono wszystkie sparowane pozycje: {drawerPairMatches.length}
                            </span>
                          )}
                        </div>
                      )}

                      {renderDualScanPane({
                        leftDoc: activeLeftInv,
                        rightDoc: activeRightWz,
                        highlightInvLp,
                        highlightWzLp,
                        highlightInvLps: drawerHighlightInvLps,
                        highlightWzLps: drawerHighlightWzLps,
                        onSelectInvLp: (lp) => {
                          const match = drawerPairMatches.find((m) => m.invoiceLineLp === lp);
                          const wzSrc = activeRightWzId
                            ? match?.wzSources.find((s) => s.wzDocumentId === activeRightWzId)
                            : undefined;
                          setHighlightInvLp(lp);
                          setHighlightWzLp(wzSrc?.wzLineLp ?? null);
                        },
                        onSelectWzLp: (lp) => {
                          const match = activeRightWzId
                            ? drawerPairMatches.find((m) =>
                                m.wzSources.some(
                                  (s) => s.wzDocumentId === activeRightWzId && s.wzLineLp === lp
                                )
                              )
                            : undefined;
                          setHighlightInvLp(match?.invoiceLineLp ?? null);
                          setHighlightWzLp(lp);
                        },
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
      {previewContextDoc && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              if (previewContextBlobUrl) URL.revokeObjectURL(previewContextBlobUrl);
              setPreviewContextBlobUrl(null);
              setPreviewContextDoc(null);
            }
          }}
        >
          <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <header className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[10px] font-black">
                  {previewContextDoc.dokument.typ}
                </span>
                <span className="font-bold text-xs text-slate-900 truncate">
                  {previewContextDoc.dokument.numer} · {previewContextDoc.dostawca.nazwa}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (previewContextBlobUrl) URL.revokeObjectURL(previewContextBlobUrl);
                  setPreviewContextBlobUrl(null);
                  setPreviewContextDoc(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Zamknij
              </button>
            </header>
            <div className="flex-1 min-h-[320px] overflow-auto bg-slate-100 flex items-center justify-center p-3">
              {previewContextLoading ? (
                <div className="text-xs text-slate-600 font-semibold">Ładuję oryginał dokumentu…</div>
              ) : previewContextBlobUrl ? (
                previewContextDoc.meta.originalMimeType?.includes('pdf') ? (
                  <iframe
                    src={previewContextBlobUrl}
                    title={previewContextDoc.dokument.numer}
                    className="w-full h-[75vh] bg-white border-0 rounded"
                  />
                ) : (
                  <img
                    src={previewContextBlobUrl}
                    alt={previewContextDoc.dokument.numer}
                    className="max-h-[75vh] w-auto object-contain bg-white rounded shadow"
                  />
                )
              ) : (
                <div className="text-xs text-slate-500">Brak zapisanego pliku w chmurze.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Osadzony widok Stołu faktur (WZ ↔ FV) do wykorzystania bezpośrednio wewnątrz Raportu Zarządczego
 * lub Pulpitu Dyrekcji — bez zamykania raportu.
 */
export function ReportSettlementDeskTab({
  reportRecord,
  records,
  contextDocs = [],
  onOpenOriginalModal,
  initialInvoiceId,
  initialWzId,
  initialLineId,
  initialAbacusMode,
  getAuthToken,
  renderDualScanPane,
}: {
  reportRecord: SettlementReportRecord;
  records: IncomingDocumentRecord[];
  contextDocs?: ContextDocumentRecord[];
  onOpenOriginalModal?: (record: IncomingDocumentRecord) => void;
  initialInvoiceId?: string | null;
  initialWzId?: string | null;
  initialLineId?: string | null;
  initialAbacusMode?: boolean;
  getAuthToken?: () => Promise<string | null>;
  renderDualScanPane: SettlementStapledDeskProps['renderDualScanPane'];
}) {
  const docById = useMemo(() => {
    const map = new Map<string, IncomingDocumentRecord>();
    for (const r of records) {
      map.set(r.meta.documentId, r);
    }
    return map;
  }, [records]);

  const openInvoices = useMemo(
    () =>
      reportRecord.meta.invoiceIds
        .map((id) => docById.get(id))
        .filter((d): d is IncomingDocumentRecord => Boolean(d)),
    [reportRecord.meta.invoiceIds, docById]
  );

  const allWzDocs = useMemo(() => {
    const ids = Array.from(
      new Set([
        ...reportRecord.meta.wzIdsMatched,
        ...reportRecord.meta.wzIdsUnmatched,
      ])
    );
    return ids
      .map((id) => docById.get(id))
      .filter((d): d is IncomingDocumentRecord => Boolean(d));
  }, [reportRecord.meta.wzIdsMatched, reportRecord.meta.wzIdsUnmatched, docById]);

  const reconstructedRunResult = useMemo<SettlementRunResult>(
    () => ({
      runId: reportRecord.meta.runId,
      executedAtIso: reportRecord.createdAtIso,
      siteName: reportRecord.meta.siteName,
      supplierNip: reportRecord.meta.supplierNip,
      supplierName: reportRecord.meta.supplierName,
      schemaId: reportRecord.meta.schemaId,
      schemaName: reportRecord.meta.schemaName,
      executorModel: reportRecord.meta.executorModel,
      invoiceIds: reportRecord.meta.invoiceIds,
      wzIdsConsidered: [
        ...reportRecord.meta.wzIdsMatched,
        ...reportRecord.meta.wzIdsUnmatched,
      ],
      wzIdsMatched: reportRecord.meta.wzIdsMatched,
      lineMatches: reportRecord.powiazaniaPozycji,
      openWzRemainders: reportRecord.pozostaleNiepolaczone?.pozostalePozycjeWz ?? [],
      missingWzAlerts: reportRecord.pozostaleNiepolaczone?.brakujaceWzDokumenty ?? [],
      trace: reportRecord.sladWykonania ?? [],
      summary: {
        totalInvoiceNet: reportRecord.bilans?.sumaFakturNetto ?? 0,
        totalWzMatchedNet: reportRecord.bilans?.sumaSparowanychWzNetto ?? 0,
        totalDiscountSavedNet: reportRecord.bilans?.zaoszczedzonyRabatNetto ?? 0,
        averageDiscountPct: reportRecord.bilans?.sredniRabatProcent ?? null,
        matchedLinesCount: reportRecord.kategoryzacja?.liczbaPozycjiSparowanych ?? 0,
        discountLinesCount: reportRecord.kategoryzacja?.liczbaPozycjiZRabatem ?? 0,
        priceAlertCount: reportRecord.kategoryzacja?.liczbaProblemow ?? 0,
        extraInvoiceLinesCount:
          reportRecord.pozostaleNiepolaczone?.pozycjeFvBezWz?.length ?? 0,
        transportLinesCount: 0,
        openWzRemaindersCount: reportRecord.kategoryzacja?.liczbaResztekWz ?? 0,
        missingWzDocsCount:
          reportRecord.pozostaleNiepolaczone?.brakujaceWzDokumenty?.length ?? 0,
        overallStatus:
          reportRecord.kategoryzacja?.statusOgolny === 'ALERTY'
            ? 'HAS_ALERTS'
            : reportRecord.kategoryzacja?.statusOgolny === 'CZESCIOWE'
              ? 'NEEDS_REVIEW'
              : 'READY_TO_APPROVE',
      },
    }),
    [reportRecord]
  );

  const noop = () => {};

  return (
    <SettlementStapledDesk
      embeddedDeskOnly
      initialInvoiceId={initialInvoiceId}
      initialWzId={initialWzId}
      initialLineId={initialLineId}
      initialAbacusMode={initialAbacusMode}
      siteName={reportRecord.meta.siteName}
      supplierName={reportRecord.meta.supplierName}
      openInvoices={openInvoices}
      allWzDocs={allWzDocs}
      openWzDocs={[]}
      contextDocs={contextDocs}
      docById={docById}
      getAuthToken={getAuthToken}
      activeSchema={reportRecord.schematMatematyczny?.schema ?? null}
      runResult={reconstructedRunResult}
      liveReportRecord={reportRecord}
      suggestedAliases={[]}
      activeOperator={{
        id: 'report_viewer',
        name: 'Podgląd raportu',
        role: 'BIURO',
      }}
      isExecuting={false}
      isApproving={false}
      settlementMonthKey={reportRecord.meta.monthKey ?? ''}
      biuroNote=""
      selectedRecipient={null}
      recipientUsers={[]}
      loadingRecipients={false}
      sendEmailToo={false}
      onChangeMonthKey={noop}
      onChangeBiuroNote={noop}
      onLoadRecipients={noop}
      onSelectRecipient={noop}
      onToggleSendEmail={noop}
      onApproveComplete={noop}
      onSaveLearnedAliases={noop}
      onRebuildSchemaWithAi={noop}
      onOpenOriginalModal={onOpenOriginalModal ?? noop}
      onExportExcel={noop}
      onExportCsv={noop}
      onOpenReportJson={noop}
      renderDualScanPane={renderDualScanPane}
    />
  );
}
