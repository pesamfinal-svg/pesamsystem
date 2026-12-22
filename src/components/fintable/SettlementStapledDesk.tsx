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
  X,
} from 'lucide-react';
import { detectSettlementSchemaDrift, extractLineDescriptors } from '@/lib/fintable/settlementEngine';
import { PesamUserPicker } from './PesamUserPicker';
import type {
  IncomingDocumentRecord,
  OperatorProfile,
  PesamOsUserSummary,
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
  onApproveComplete: () => void;
  onSaveLearnedAliases: () => void;
  onRebuildSchemaWithAi: (reasonPl?: string) => void;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onOpenReportJson: () => void;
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
  renderDualScanPane,
}: SettlementStapledDeskProps) {
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<Record<string, boolean>>({});
  const [sendPickerOpen, setSendPickerOpen] = useState(false);

  // Slide-over drawer for detailed matching table or 2-scan comparison
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'table' | 'scans'>('table');
  const [drawerFilter, setDrawerFilter] = useState<'ALL' | 'PROBLEMS' | 'DISCOUNT'>('ALL');
  const [drawerInvoiceId, setDrawerInvoiceId] = useState<string | null>(null);
  const [drawerWzId, setDrawerWzId] = useState<string | null>(null);
  const [highlightInvLp, setHighlightInvLp] = useState<number | null>(null);
  const [highlightWzLp, setHighlightWzLp] = useState<number | null>(null);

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

  const drawerMatches = useMemo(() => {
    if (!runResult) return [];
    const base = drawerInvoiceId
      ? runResult.lineMatches.filter((m) => m.invoiceDocumentId === drawerInvoiceId)
      : runResult.lineMatches;
    if (drawerFilter === 'PROBLEMS') {
      return base.filter(
        (m) =>
          m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
          m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
          m.status === 'QTY_MISMATCH' ||
          m.status === 'MISSING_TYPICAL_DISCOUNT'
      );
    }
    if (drawerFilter === 'DISCOUNT') {
      return base.filter((m) => m.status === 'MATCHED_WITH_DISCOUNT');
    }
    return base;
  }, [runResult, drawerInvoiceId, drawerFilter]);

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

      {/* MAIN 2-COLUMN STAPLED DESK */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* LEFT COLUMN: Niesparowane na stole (luźne WZ + braki + resztki) */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Pozostałe na stole (Niesparowane)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-200/80 font-mono text-[10px] font-bold text-slate-700">
              {looseWzDocs.length + unmatchedInvoiceLines.length + (runResult?.missingWzAlerts.length ?? 0)}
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

        {/* RIGHT COLUMN: Spięte pakiety (Zszywacz: Faktura na górze + podpięte WZ) */}
        <section className="lg:col-span-7 space-y-3">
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

                          <span className="font-mono text-xs font-extrabold text-slate-900 min-w-[78px] text-right">
                            {fmtPln(inv.podsumowanie.razemNetto ?? inv.podsumowanie.razemBrutto)}
                          </span>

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

          {/* Compact Approval Strip (when runResult exists) */}
          {runResult && liveReportRecord && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Zatwierdzenie kompletu ({activeOperator.name})</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <input
                    type="month"
                    value={settlementMonthKey}
                    onChange={(e) => onChangeMonthKey(e.target.value)}
                    className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-mono font-bold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={onExportExcel}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={onExportCsv}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={onOpenReportJson}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-bold cursor-pointer"
                  >
                    <Code2 className="w-3 h-3" />
                    JSON
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={biuroNote}
                  onChange={(e) => onChangeBiuroNote(e.target.value)}
                  placeholder="Krótka notatka Biura dla Szefa / Dyrektora (opcjonalnie)..."
                  className="flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSendPickerOpen((v) => !v);
                    onLoadRecipients();
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-900 text-xs font-bold cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  {selectedRecipient ? selectedRecipient.displayName : 'Odbiorca'}
                </button>
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={onApproveComplete}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isApproving ? 'Zapisuję...' : 'Zepnij komplet (Pieczątka Biura)'}
                </button>
              </div>

              {sendPickerOpen && (
                <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
                  {loadingRecipients ? (
                    <div className="text-xs text-slate-500 text-center py-2">Ładuję użytkowników...</div>
                  ) : (
                    <PesamUserPicker
                      users={recipientUsers}
                      selectedUid={selectedRecipient?.uid ?? null}
                      onSelectUser={(u) => onSelectRecipient(u)}
                      title="Wybierz odbiorcę rozliczenia"
                      actionLabel="Wybierz"
                    />
                  )}
                  <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendEmailToo}
                      onChange={(e) => onToggleSendEmail(e.target.checked)}
                    />
                    Wyślij także powiadomienie e-mail
                  </label>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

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
                        { id: 'ALL', label: 'Wszystkie' },
                        { id: 'PROBLEMS', label: 'Problemy' },
                        { id: 'DISCOUNT', label: 'Z rabatem' },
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
              <div className="flex-1 min-h-0 overflow-auto p-4">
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
              <div className="flex-1 min-h-0 overflow-auto p-3">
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
