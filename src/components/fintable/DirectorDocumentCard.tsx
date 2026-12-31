'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  GripVertical,
  Link2,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  DirectorStandaloneInvoiceRecord,
  IncomingDocumentRecord,
  PackageSignatureSummary,
  SettlementReportRecord,
} from '@/lib/fintable/types';

function fmtPln(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function formatMonthLabelPl(monthKey: string | undefined): string {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || '—';
  const [y, m] = monthKey.split('-').map(Number);
  const months = [
    'styczeń',
    'luty',
    'marzec',
    'kwiecień',
    'maj',
    'czerwiec',
    'lipiec',
    'sierpień',
    'wrzesień',
    'październik',
    'listopad',
    'grudzień',
  ];
  return `${months[(m - 1) % 12] ?? monthKey} ${y}`;
}

export function getSignatureBadgeStyle(verdict: PackageSignatureSummary['verdict']): {
  cls: string;
  dot: string;
} {
  switch (verdict) {
    case 'OK':
      return {
        cls: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        dot: 'bg-emerald-500',
      };
    case 'PARTIAL':
      return {
        cls: 'bg-amber-50 text-amber-900 border-amber-300',
        dot: 'bg-amber-500',
      };
    case 'PENDING_REVIEW':
      return {
        cls: 'bg-yellow-50 text-yellow-900 border-yellow-300',
        dot: 'bg-yellow-500',
      };
    case 'NOT_REQUIRED':
      return {
        cls: 'bg-slate-100 text-slate-700 border-slate-300',
        dot: 'bg-slate-400',
      };
    case 'NEEDS_DECISION':
      return {
        cls: 'bg-indigo-50 text-indigo-900 border-indigo-200',
        dot: 'bg-indigo-500',
      };
    case 'MISSING':
    default:
      return {
        cls: 'bg-rose-50 text-rose-900 border-rose-300',
        dot: 'bg-rose-500',
      };
  }
}

export function daysSinceIso(iso?: string | null): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
}

function stageBadge(stage: SettlementReportRecord['obiegAkceptacji']['etap']): {
  label: string;
  cls: string;
} {
  switch (stage) {
    case 'ROBOCZE':
      return { label: 'Szkic (roboczy)', cls: 'bg-slate-100 text-slate-700 border-slate-300' };
    case 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA':
      return { label: 'Do podpisu', cls: 'bg-amber-50 text-amber-900 border-amber-300' };
    case 'PODPISANE_DYREKTOR_DO_PREZESA':
      return { label: 'Do Prezesa', cls: 'bg-indigo-50 text-indigo-900 border-indigo-300' };
    case 'ZATWIERDZONE_PREZES':
      return { label: 'Zatwierdzone', cls: 'bg-emerald-50 text-emerald-900 border-emerald-300' };
    default:
      return { label: 'Uwagi / Biuro', cls: 'bg-rose-50 text-rose-900 border-rose-300' };
  }
}

interface ReportCardProps {
  report: SettlementReportRecord;
  inSheet: boolean;
  expanded: boolean;
  incomingRecords: IncomingDocumentRecord[];
  loadingIncomingRecords: boolean;
  canDecideSignature: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onFocus: () => void;
  onToggleWorkspace: () => void;
  onToggleExpand: () => void;
  onOpenPreview: (opts?: { initialInvoiceId?: string; initialWzId?: string }) => void;
  onOpenSignatureMenu?: (invoiceDocId: string) => void;
}

export function DirectorReportDocumentCard({
  report,
  inSheet,
  expanded,
  incomingRecords,
  loadingIncomingRecords,
  canDecideSignature,
  onDragStart,
  onFocus,
  onToggleWorkspace,
  onToggleExpand,
  onOpenPreview,
  onOpenSignatureMenu,
}: ReportCardProps) {
  const stage = stageBadge(report.obiegAkceptacji?.etap);
  const sig = report.podpisy;
  const sigStyle = getSignatureBadgeStyle(sig?.verdict ?? 'MISSING');
  const rawMatchedWzIds = report.meta.wzIdsMatched ?? [];
  const attachedWzIds = rawMatchedWzIds.filter((id) => !id.startsWith('ctx_'));
  const syntheticContractIds = rawMatchedWzIds.filter((id) => id.startsWith('ctx_'));
  const linkedDocs = sig?.linkedSupportingDocs ?? [];
  const matchedContractIds = report.meta.contextDocIdsMatched ?? [];
  const contractCount = Math.max(matchedContractIds.length, syntheticContractIds.length);
  const totalSupportDocs = attachedWzIds.length + linkedDocs.length;
  const hasContractOnly = totalSupportDocs === 0 && contractCount > 0;
  const isUnpricedContractBase =
    hasContractOnly && (report.bilans?.sumaSparowanychWzNetto ?? 0) === 0;

  const netTotal = report.bilans?.sumaFakturNetto;
  const grossTotal = sig?.sumaFakturBrutto ?? null;
  const diffNet = report.bilans?.roznicaNetto ?? 0;
  const ruleProblems = report.kategoryzacja?.liczbaProblemow ?? 0;
  const unmatchedWzCount = report.kategoryzacja?.liczbaWzNiepolaczonych ?? 0;
  const waitDays =
    report.obiegAkceptacji?.etap === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA'
      ? daysSinceIso(report.biuroPrzekazalo?.czasIso)
      : null;

  // Max 2 secondary alert badges so card stays scannable
  const alerts: Array<{ key: string; label: string; cls: string }> = [];
  if (ruleProblems > 0) {
    alerts.push({
      key: 'rules',
      label: `Blokada reguł (${ruleProblems})`,
      cls: 'bg-rose-50 text-rose-900 border-rose-300',
    });
  }
  if (isUnpricedContractBase) {
    alerts.push({
      key: 'contract_base',
      label: 'FV ↔ Umowa (bez stawek)',
      cls: 'bg-amber-50 text-amber-900 border-amber-300',
    });
  } else if (Math.abs(diffNet) > 0.01) {
    alerts.push({
      key: 'diff',
      label: `Różnica ${diffNet > 0 ? '+' : ''}${fmtPln(diffNet)}`,
      cls: 'bg-orange-50 text-orange-900 border-orange-300',
    });
  }
  if (unmatchedWzCount > 0 && alerts.length < 2) {
    alerts.push({
      key: 'unmatched',
      label: `Wolne WZ (${unmatchedWzCount})`,
      cls: 'bg-amber-50 text-amber-900 border-amber-300',
    });
  }
  if (waitDays !== null && waitDays > 3 && alerts.length < 2) {
    alerts.push({
      key: 'wait',
      label: `Czeka ${waitDays} dni`,
      cls: 'bg-amber-50 text-amber-900 border-amber-300',
    });
  }

  return (
    <div
      className={`transition border-b border-slate-100 ${
        inSheet ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600' : 'hover:bg-slate-50/90'
      }`}
    >
      <div
        draggable
        onDragStart={onDragStart}
        className="px-2.5 pt-2.5 pb-1.5 flex items-start gap-1.5 cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-3.5 h-3.5 text-slate-300 mt-1 shrink-0" />
        <div className="flex-1 min-w-0 space-y-1" onClick={onFocus}>
          {/* Row 1: Full invoice number + Netto & Brutto */}
          <div className="flex items-start justify-between gap-2">
            <span className="font-mono font-extrabold text-slate-900 text-[11px] leading-snug break-all">
              {report.meta.invoiceNumbers.join(', ') || report.id}
            </span>
            <div className="text-right shrink-0 leading-tight">
              <div className="font-mono font-extrabold text-slate-900 text-[11px]">
                {fmtPln(netTotal)}
              </div>
              {grossTotal !== null && (
                <div className="font-mono text-[9.5px] text-slate-500">
                  {fmtPln(grossTotal)} br.
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Supplier (primary recognition line) */}
          <div className="text-[11px] font-semibold text-slate-800 truncate">
            {report.meta.supplierName}
          </div>

          {/* Row 3: Site · Month · doc count */}
          <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700 truncate max-w-[140px]">
              <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
              {report.meta.siteName}
            </span>
            <span>·</span>
            <span>{formatMonthLabelPl(report.meta.monthKey)}</span>
            <span>·</span>
            <span className="font-mono font-semibold text-slate-600">
              {hasContractOnly
                ? `${contractCount} ${contractCount === 1 ? 'UMOWA' : 'umów'}`
                : `${totalSupportDocs} ${linkedDocs.length > 0 ? 'dok.' : 'WZ'}`}
            </span>
          </div>

          {/* Row 4: Stage + Signature verdict + max 2 alert badges */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className={`inline-block px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${stage.cls}`}>
              {stage.label}
            </span>
            {sig && (
              <span
                title={sig.detailReason}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${sigStyle.cls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${sigStyle.dot}`} />
                {sig.label}
              </span>
            )}
            {alerts.map((al) => (
              <span
                key={al.key}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${al.cls}`}
              >
                <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                {al.label}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleWorkspace}
          title={inSheet ? 'Usuń ze stołu roboczego' : 'Dodaj do stołu roboczego'}
          className={`p-1.5 rounded-lg border shrink-0 cursor-pointer transition mt-0.5 ${
            inSheet
              ? 'bg-indigo-600 text-white border-indigo-700'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
          }`}
        >
          {inSheet ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Compact non-draggable action bar */}
      <div
        draggable={false}
        onDragStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="px-2.5 pb-2 pl-7 flex items-center justify-between gap-1.5"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer transition"
        >
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          Szczegóły ({totalSupportDocs})
        </button>

        <div className="flex items-center gap-1">
          {canDecideSignature && onOpenSignatureMenu && report.meta.invoiceIds?.[0] && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenSignatureMenu(report.meta.invoiceIds[0]);
              }}
              title="Zmień decyzję o podpisie kierownika dla faktury"
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
            >
              <ShieldCheck className="w-3 h-3" />
              Podpis ▾
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPreview();
            }}
            title="Podgląd skanów i pozycji FV ↔ WZ"
            className="p-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer transition"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable details */}
      {expanded && (
        <div className="mx-2.5 mb-2.5 rounded-xl border border-slate-200 bg-white p-2 space-y-2 text-[10px]">
          {/* Meta summary: diff, discount, Biuro handoff */}
          <div className="grid grid-cols-2 gap-1.5 text-slate-600">
            <div>
              Różnica FV↔WZ:{' '}
              <strong className={Math.abs(diffNet) > 0.01 ? 'text-rose-700 font-mono' : 'text-emerald-700 font-mono'}>
                {diffNet > 0 ? '+' : ''}
                {fmtPln(diffNet)}
              </strong>
            </div>
            <div>
              Rabat:{' '}
              <strong className="text-slate-800 font-mono">
                {fmtPln(report.bilans?.zaoszczedzonyRabatNetto ?? 0)}
              </strong>
            </div>
          </div>

          {report.biuroPrzekazalo && (
            <div className="flex items-start gap-1 text-slate-600 border-t border-slate-100 pt-1.5">
              <Clock className="w-3 h-3 text-slate-400 mt-0.5 shrink-0" />
              <span>
                Przekazało Biuro: <strong className="text-slate-800">{report.biuroPrzekazalo.osoba}</strong>
                {waitDays !== null ? ` (${waitDays} dni temu)` : ''}
                {report.biuroPrzekazalo.komentarz ? ` — „${report.biuroPrzekazalo.komentarz}”` : ''}
              </span>
            </div>
          )}

          {sig?.detailReason && (
            <div className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1 text-slate-600">
              <strong className="text-slate-800">Podpisy:</strong> {sig.detailReason}
              {sig.signers.length > 0 && (
                <div className="text-[9.5px] text-slate-500 mt-0.5">
                  Podpisali / decyzja: {sig.signers.join(', ')}
                </div>
              )}
            </div>
          )}

          {/* Attached WZ docs with ✓/✗ */}
          <div className="space-y-0.5 border-t border-slate-100 pt-1.5">
            <div className="flex items-center justify-between text-[9px] font-extrabold uppercase text-slate-500">
              <span>
                {hasContractOnly
                  ? `Podpięte umowy (${contractCount})`
                  : `Podpięte WZ (${attachedWzIds.length})`}
              </span>
              {loadingIncomingRecords && incomingRecords.length === 0 && (
                <Loader2 className="w-2.5 h-2.5 animate-spin text-blue-600" />
              )}
            </div>
            {attachedWzIds.length === 0 && contractCount > 0 ? (
              <div className="text-indigo-800 font-semibold text-[10px]">
                {(report.postepUmow ?? []).length > 0
                  ? (report.postepUmow ?? [])
                      .map(
                        (cp) =>
                          `${cp.contractNumber}: ${cp.settledStagesCount}/${cp.totalStagesCount} etapów`
                      )
                      .join(' · ')
                  : `Spięto z umową (${contractCount} dok. kontekstowy)`}
              </div>
            ) : attachedWzIds.length === 0 ? (
              <div className="text-slate-400">Brak podpiętych WZ.</div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-0.5">
                {attachedWzIds.map((wzId) => {
                  const wzDoc = incomingRecords.find((d) => d.meta.documentId === wzId);
                  const wzNum = wzDoc?.dokument?.numer || wzId;
                  const wzDate = wzDoc?.dokument?.dataWystawienia || '';
                  const wzNet = wzDoc?.podsumowanie?.razemNetto;
                  const isUnsigned = sig?.unsignedDocs?.some((u) => u.id === wzId);
                  return (
                    <button
                      key={wzId}
                      type="button"
                      onClick={() =>
                        onOpenPreview({
                          initialInvoiceId: report.meta.invoiceIds?.[0],
                          initialWzId: wzId,
                        })
                      }
                      className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-lg hover:bg-blue-50 text-left cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 truncate">
                        {isUnsigned ? (
                          <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        )}
                        <FileText className="w-2.5 h-2.5 text-blue-600 shrink-0" />
                        {wzNum}
                        {wzDate ? <span className="text-slate-400 font-normal">({wzDate})</span> : null}
                      </span>
                      {wzNet !== undefined && wzNet !== null && (
                        <span className="font-mono text-slate-700 shrink-0">{fmtPln(wzNet)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {linkedDocs.length > 0 && (
            <div className="space-y-0.5 border-t border-slate-100 pt-1.5">
              <div className="text-[9px] font-extrabold uppercase text-purple-700">
                Dodatkowe dok. (Etap 2: {linkedDocs.length})
              </div>
              {linkedDocs.map((ld) => (
                <div key={ld.documentId} className="flex items-center justify-between gap-1 px-1.5 py-0.5">
                  <span className="inline-flex items-center gap-1 font-mono text-slate-800 truncate">
                    {ld.signed || ld.notRequired ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                    )}
                    <Link2 className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                    {ld.documentNumber} ({ld.docType})
                  </span>
                  <span className="font-mono text-slate-600 shrink-0">{fmtPln(ld.totalNet)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface StandaloneCardProps {
  invoice: DirectorStandaloneInvoiceRecord;
  inSheet: boolean;
  canDecideSignature: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onToggleWorkspace: () => void;
  onOpenPreview: () => void;
  onOpenMatcher: () => void;
  onOpenSignatureMenu?: (invoiceDocId: string) => void;
}

export function DirectorStandaloneInvoiceCard({
  invoice,
  inSheet,
  canDecideSignature,
  onDragStart,
  onToggleWorkspace,
  onOpenPreview,
  onOpenMatcher,
  onOpenSignatureMenu,
}: StandaloneCardProps) {
  const [expanded, setExpanded] = useState(false);
  const sig = invoice.podpisy;
  const sigStyle = getSignatureBadgeStyle(
    sig?.verdict ?? (invoice.signed ? 'OK' : 'MISSING')
  );
  const linkedDocs = sig?.linkedSupportingDocs ?? [];

  return (
    <div
      className={`border-b border-slate-100 transition ${
        inSheet ? 'bg-amber-50/80 border-l-4 border-l-amber-500' : 'hover:bg-slate-50/90'
      }`}
    >
      <div
        draggable
        onDragStart={onDragStart}
        className="px-2.5 pt-2.5 pb-1.5 flex items-start gap-1.5 cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-3.5 h-3.5 text-slate-300 mt-1 shrink-0" />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <span className="font-mono font-extrabold text-slate-900 text-[11px] leading-snug break-all">
              {invoice.invoiceNumber}
            </span>
            <div className="text-right shrink-0 leading-tight">
              <div className="font-mono font-extrabold text-slate-900 text-[11px]">
                {fmtPln(invoice.totalNet)}
              </div>
              {invoice.totalGross > 0 && (
                <div className="font-mono text-[9.5px] text-slate-500">
                  {fmtPln(invoice.totalGross)} br.
                </div>
              )}
            </div>
          </div>

          <div className="text-[11px] font-semibold text-slate-800 truncate">
            {invoice.supplierName}
          </div>

          <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700 truncate max-w-[140px]">
              <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
              {invoice.siteName}
            </span>
            <span>·</span>
            <span>{invoice.issueDate || formatMonthLabelPl(invoice.monthKey)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span
              className={`inline-block px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${
                linkedDocs.length > 0
                  ? 'bg-purple-50 text-purple-900 border-purple-200'
                  : 'bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              {linkedDocs.length > 0 ? `${linkedDocs.length} dok. wspier.` : 'Bez dokumentów'}
            </span>
            <span
              title={sig?.detailReason}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${sigStyle.cls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${sigStyle.dot}`} />
              {sig?.label ?? (invoice.signed ? 'FV podpisana' : 'FV bez podpisu')}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleWorkspace}
          title={inSheet ? 'Usuń ze stołu roboczego' : 'Dodaj do stołu roboczego'}
          className={`p-1.5 rounded-lg border shrink-0 cursor-pointer transition mt-0.5 ${
            inSheet
              ? 'bg-amber-500 text-white border-amber-600'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700'
          }`}
        >
          {inSheet ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </button>
      </div>

      <div
        draggable={false}
        onDragStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="px-2.5 pb-2 pl-7 flex flex-wrap items-center justify-between gap-1"
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMatcher();
            }}
            title="Etap 2: wyszukaj pasującą rezerwację / dokument (także z innych budów)"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-[10px] font-bold cursor-pointer"
          >
            <Search className="w-3 h-3" />
            Dopasuj (AI)
          </button>
          {linkedDocs.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
            >
              {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              {linkedDocs.length}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          {canDecideSignature && onOpenSignatureMenu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenSignatureMenu(invoice.documentId);
              }}
              title="Ustaw wymóg podpisu kierownika"
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
            >
              <ShieldCheck className="w-3 h-3" />
              Podpis ▾
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPreview();
            }}
            title="Podgląd skanu i pozycji faktury"
            className="p-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {expanded && linkedDocs.length > 0 && (
        <div className="mx-2.5 mb-2 rounded-xl border border-purple-200 bg-white p-2 space-y-1 text-[10px]">
          <div className="text-[9px] font-extrabold uppercase text-purple-800">
            Podpięte dokumenty wspierające ({linkedDocs.length})
          </div>
          {linkedDocs.map((ld) => (
            <div key={ld.documentId} className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 font-mono text-slate-800 truncate">
                {ld.signed || ld.notRequired ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                )}
                {ld.documentNumber} ({ld.docType})
              </span>
              <span className="text-slate-500 shrink-0">{ld.siteName}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
