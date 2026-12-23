'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  Table2,
  UserCheck,
  X,
} from 'lucide-react';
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
  docById: Map<string, IncomingDocumentRecord>;
  activeSchema: SettlementSchema | null;
  runResult: SettlementRunResult | null;
  liveReportRecord: SettlementReportRecord | null;
  suggestedAliases: SettlementLearnedAlias[];
  activeOperator: OperatorProfile;
  isExecuting: boolean;
  isApproving: boolean;
  settlementMonthKey: string;
  biuroNote: string;
  selectedRecipient: PesamOsUserSummary | null;
  recipientUsers: PesamOsUserSummary[];
  loadingRecipients: boolean;
  sendEmailToo: boolean;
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
  getAuthToken?: () => Promise<string | null>;
  auditExplanations?: SettlementAuditExplanation[];
  onAddAuditExplanation?: (item: SettlementAuditExplanation) => void;
  onRemoveAuditExplanation?: (id: string) => void;
  renderDualScanPane: (params: {
    leftDoc: IncomingDocumentRecord | null;
    rightDoc: IncomingDocumentRecord | null;
    highlightInvLp: number | null;
    highlightWzLp: number | null;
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
      return { label: 'Brak na WZ', cls: 'bg-rose-50 text-rose-800 border-rose-300' };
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
  docById,
  activeSchema,
  runResult,
  liveReportRecord,
  suggestedAliases,
  activeOperator,
  isExecuting,
  isApproving,
  settlementMonthKey,
  biuroNote,
  selectedRecipient,
  recipientUsers,
  loadingRecipients,
  sendEmailToo,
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
  getAuthToken,
  auditExplanations = [],
  onAddAuditExplanation,
  onRemoveAuditExplanation,
  renderDualScanPane,
}: SettlementStapledDeskProps) {
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<Record<string, boolean>>({});
  const [reportWizardOpen, setReportWizardOpen] = useState(false);
  const [showAllRecipients, setShowAllRecipients] = useState(false);
  const [isEditingRecipient, setIsEditingRecipient] = useState(false);

  // Step 3: Report content checklist (what AI should include — never invents missing data)
  const [repIncludeSignatures, setRepIncludeSignatures] = useState(true);
  const [repIncludeTelemetry, setRepIncludeTelemetry] = useState(false);
  const [repIncludeHistory, setRepIncludeHistory] = useState(false);
  const [repIncludeExpenses, setRepIncludeExpenses] = useState(false);
  const [repCustomFocus, setRepCustomFocus] = useState('');

  const directorCandidates = useMemo(() => {
    const strictDirectors = recipientUsers.filter((u) =>
      /DYREKTOR|DIRECTOR/i.test(String(u.roleName ?? ''))
    );
    if (strictDirectors.length > 0) return strictDirectors;
    return recipientUsers.filter((u) => {
      const roleStr = `${u.roleName ?? ''} ${u.operatorRole ?? ''}`.toUpperCase();
      return /DYREKTOR|DIRECTOR|PREZES|SZEF/.test(roleStr);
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
    (runResult?.openWzRemainders.length ?? 0);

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

    const sentences: string[] = [];
    sentences.push(
      `Spięto ${matchedOkCount}/${lines.length} pozycji z ${openInvoices.length} FV i ${stapledWzCount} WZ.`
    );
    if (Math.abs(diffPln) <= 0.005) {
      sentences.push('Suma netto na fakturach i podpiętych WZ zgadza się 1:1 co do grosza.');
    } else if (diffPln < 0) {
      sentences.push(
        `Faktury są łącznie tańsze od WZ o ${fmtPln(Math.abs(diffPln))}${discountTotal > 0.01 ? ' (rabat)' : ''}.`
      );
    } else {
      const sample = higherLines
        .slice(0, 2)
        .map((m) => m.invoiceProductName)
        .join(', ');
      sentences.push(
        `Kwota na FV jest wyższa od sumy WZ o +${fmtPln(diffPln)}${
          higherLines.length > 0
            ? ` (${higherLines.length} poz.: ${sample}${higherLines.length > 2 ? '…' : ''})`
            : ''
        }.`
      );
    }
    if (unmatchedTotalCount === 0) {
      sentences.push('Brak niesparowanych WZ i pozycji bez pokrycia — komplet gotowy do pieczątki.');
    } else {
      sentences.push(`Na stole zostało ${unmatchedTotalCount} elementów wymagających uwagi.`);
    }

    return {
      totalFvNet,
      totalWzNet,
      diffPln,
      stapledWzCount,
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
                  Na podpiętych WZ (netto)
                </span>
                <Table2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700" />
              </div>
              <div className="mt-0.5 font-mono text-lg font-black text-slate-900">
                {fmtPln(settlementOverview.totalWzNet)}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                <span>
                  {settlementOverview.stapledWzCount} WZ · {settlementOverview.matchedOkCount}/{settlementOverview.totalLines} sparowanych
                </span>
                <span className="text-[10px] font-semibold text-slate-700">Tabela WZ →</span>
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
                  Różnica (FV − WZ)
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
                            WZ: {wzSummary} ={' '}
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
                          Wycinek FV ↔ WZ
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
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
            {/* Braki WZ wskazane na FV */}
            {(runResult?.missingWzAlerts ?? []).map((al, idx) => (
              <div key={`miss-${idx}`} className="px-3.5 py-2.5 bg-rose-50/60 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white font-mono text-[10px] font-bold">
                      BRAK
                    </span>
                    <span className="font-mono font-bold text-rose-950 truncate">{al.missingWzNumber}</span>
                  </div>
                  <div className="text-[11px] text-rose-800 mt-0.5">
                    Wskazana na {al.invoiceNumber} — brak skanu WZ w systemie.
                  </div>
                </div>
              </div>
            ))}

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

            {/* Częściowe resztki WZ */}
            {(runResult?.openWzRemainders ?? []).map((rem, idx) => (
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
              (runResult?.openWzRemainders.length ?? 0) === 0 && (
                <div className="p-8 text-center text-xs text-emerald-700 space-y-1">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <div className="font-bold">Stół jest czysty!</div>
                  <div className="text-[11px] text-slate-500">
                    Wszystkie dokumenty WZ są przypięte do faktur.
                  </div>
                </div>
              )}
          </div>
        </section>
        )}

        {/* RIGHT / FULL-WIDTH COLUMN: Spięte pakiety (Zszywacz: Faktura na górze + podpięte WZ) */}
        <section className={isTableClean ? 'space-y-3' : 'lg:col-span-7 space-y-3'}>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                Spięte pakiety (Faktura + podpięte WZ)
              </span>
              {activeSchema && (
                <span className="text-[10px] font-mono text-slate-500">
                  Schemat v{activeSchema.version}
                </span>
              )}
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
                  const isExpanded = Boolean(expandedInvoiceIds[invId]);
                  const matchedOkCount = invMatches.filter(
                    (m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
                  ).length;
                  const hoverSummary =
                    invMatches.length > 0
                      ? `Spięto ${matchedOkCount}/${invMatches.length} pozycji z ${stapledWzIds.length} WZ` +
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
                      {/* Schematic Invoice Card Header */}
                      <div
                        onClick={() =>
                          setExpandedInvoiceIds((prev) => ({ ...prev, [invId]: !prev[invId] }))
                        }
                        className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="px-2 py-0.5 rounded bg-blue-700 text-white font-mono text-[10px] font-bold shrink-0">
                            FV
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-extrabold text-slate-900 truncate">
                              {inv.dokument.numer}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {inv.dokument.dataWystawienia} · {extractLineDescriptors(inv, false).length} poz.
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

                      {/* Expanded stapled WZs underneath invoice */}
                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 space-y-2.5 text-xs">
                          {stapledWzIds.length === 0 ? (
                            <div className="text-[11px] text-rose-700 font-semibold">
                              Żadna WZ nie została jeszcze przypięta do tej faktury.
                            </div>
                          ) : (
                            <div className="space-y-1.5 border-l-2 border-blue-400 pl-3 ml-1.5">
                              {stapledWzIds.map((wzId) => {
                                const wzDoc = docById.get(wzId);
                                if (!wzDoc) return null;
                                const linesFromWz = invMatches.filter((m) =>
                                  m.wzSources.some((s) => s.wzDocumentId === wzId)
                                ).length;
                                return (
                                  <div
                                    key={wzId}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0 flex items-center gap-2">
                                      <span className="px-1.5 py-0.2 rounded bg-slate-900 text-white font-mono text-[9px] font-bold">
                                        WZ
                                      </span>
                                      <span className="font-mono font-bold text-slate-900 truncate">
                                        {wzDoc.dokument.numer}
                                      </span>
                                      <span className="text-[10px] text-slate-500">
                                        {wzDoc.dokument.dataWystawienia} · {linesFromWz} poz.
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-mono font-semibold text-slate-800">
                                        {fmtPln(wzDoc.podsumowanie.razemNetto ?? wzDoc.podsumowanie.razemBrutto)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onOpenOriginalModal(wzDoc)}
                                        className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                                        title="Podgląd skanu WZ"
                                      >
                                        <Eye className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openDetailsDrawer({
                                            invoiceId: invId,
                                            wzId,
                                            tab: 'scans',
                                          })
                                        }
                                        className="px-2 py-0.5 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold cursor-pointer"
                                      >
                                        Porównaj
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  openDetailsDrawer({
                                    invoiceId: invId,
                                    wzId: stapledWzIds[0] ?? null,
                                    tab: 'table',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Table2 className="w-3.5 h-3.5" />
                                Szczegóły dopasowań ({invMatches.length} poz.)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openDetailsDrawer({
                                    invoiceId: invId,
                                    wzId: stapledWzIds[0] ?? null,
                                    tab: 'scans',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer"
                              >
                                <Columns2 className="w-3.5 h-3.5" />
                                Porównaj skany FV ↔ WZ
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Compact Report Generation Trigger Strip (opens the Next-Step Report Wizard) */}
          {runResult && liveReportRecord && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <div className="font-extrabold text-emerald-950">
                    Gotowe do zamknięcia i przekazania dalej ({activeOperator.name})
                  </div>
                  <div className="text-[11px] text-emerald-800/90">
                    Okres: <span className="font-mono font-bold">{settlementMonthKey}</span>
                    {selectedRecipient
                      ? ` · Odbiorca: ${selectedRecipient.displayName}`
                      : ' · Wybierz Dyrektora / odbiorcę w kreatorze'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onExportExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={onOpenReportJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-bold cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={openReportWizard}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Wygeneruj raport i prześlij dalej
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* COMPACT CLEAN-TABLE FOOTER BAR (moved to bottom when 0 unmatched) */}
        {isTableClean && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold">Stół jest czysty!</span>
              <span className="text-emerald-800/90">
                Wszystkie dokumenty WZ ({settlementOverview?.stapledWzCount ?? 0}) są przypięte do faktur — 0 niesparowanych.
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 font-mono text-[10px] font-bold text-emerald-800">
              0 niesparowanych
            </span>
          </div>
        )}
      </div>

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
                  <h4 className="font-extrabold text-purple-950 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] inline-flex items-center justify-center font-mono">
                      3
                    </span>
                    <Bot className="w-3.5 h-3.5 text-purple-700" />
                    Co według Ciebie powinno znaleźć się w tym raporcie?
                  </h4>
                  <p className="text-[11px] text-purple-900/80 pl-6">
                    Zaznacz punkty dla Agenta Raportowca. Jeśli do czegoś nie ma danych w systemie, napisze to wprost i niczego nie zmyśli.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pl-6">
                  {[
                    {
                      checked: repIncludeSignatures,
                      toggle: () => setRepIncludeSignatures((v) => !v),
                      label: 'Status podpisów FV i WZ',
                    },
                    {
                      checked: repIncludeTelemetry,
                      toggle: () => setRepIncludeTelemetry((v) => !v),
                      label: 'Kanały wgrania i czasy (SLA)',
                    },
                    {
                      checked: repIncludeHistory,
                      toggle: () => setRepIncludeHistory((v) => !v),
                      label: 'Porównanie cen z historią',
                    },
                    {
                      checked: repIncludeExpenses,
                      toggle: () => setRepIncludeExpenses((v) => !v),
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
                                Różnica (FV − WZ): {scanDiff > 0 ? '+' : ''}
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

                {renderDualScanPane({
                  leftDoc: drawerInvoiceId ? docById.get(drawerInvoiceId) ?? null : openInvoices[0] ?? null,
                  rightDoc: drawerWzId ? docById.get(drawerWzId) ?? null : allWzDocs[0] ?? null,
                  highlightInvLp,
                  highlightWzLp,
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
