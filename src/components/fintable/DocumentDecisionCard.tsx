'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  MessageSquareWarning,
  ShieldCheck,
  ShieldOff,
  Send,
  PenLine,
} from 'lucide-react';
import type { DocumentDecisionSummary } from '@/lib/fintable/documentDecisions';

interface DocumentDecisionCardProps {
  decision: DocumentDecisionSummary;
  compact?: boolean;
  canApprove?: boolean;
  canSign?: boolean;
  onApproveMathAsIs?: (note?: string) => void;
  onEditLineItem?: (lineNo: number | null) => void;
  onSendToAccountingReview?: (reason: string) => void;
  onSignDocument?: () => void;
  onRequestManagerSignature?: () => void;
}

function fmtPlnCompact(val: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function DocumentDecisionCard({
  decision,
  compact = false,
  canApprove = true,
  canSign = false,
  onApproveMathAsIs,
  onEditLineItem,
  onSendToAccountingReview,
  onSignDocument,
  onRequestManagerSignature,
}: DocumentDecisionCardProps) {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const { hasMathIssue, mathAcceptedByBiuro, signature } = decision;

  // All good single-line bar
  if (!hasMathIssue && signature.status !== 'REQUIRED_MISSING') {
    return (
      <div
        data-testid="document-decision-card-ok"
        className={`rounded-xl border border-emerald-200 bg-emerald-50/80 ${
          compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
        } flex flex-wrap items-center justify-between gap-2 text-xs`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="min-w-0">
            <span className="font-bold text-emerald-950">{decision.primaryTitlePl}</span>
            {mathAcceptedByBiuro && decision.primaryDetailPl && (
              <span className="text-[11px] text-emerald-800 ml-2">· {decision.primaryDetailPl}</span>
            )}
            {decision.contractHintPl && (
              <div className="text-[10px] font-semibold text-indigo-800 mt-0.5">
                {decision.contractHintPl}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {signature.status === 'SIGNED' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-[10px] font-bold text-emerald-900">
              <ShieldCheck className="w-3 h-3" />
              Podpisany ✓
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700"
              title={signature.reasonPl}
            >
              <ShieldOff className="w-3 h-3 text-slate-500" />
              Podpis niewymagany
            </span>
          )}
          {signature.status === 'NOT_REQUIRED' && onRequestManagerSignature && (
            <button
              type="button"
              onClick={onRequestManagerSignature}
              className="text-[10px] font-semibold text-indigo-700 hover:underline cursor-pointer"
            >
              Wyślij mimo to
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="document-decision-card"
      className="rounded-xl border border-amber-300 bg-amber-50/75 p-3 space-y-2.5 text-xs shadow-2xs"
    >
      {/* 1. Math discrepancy block */}
      {hasMathIssue && (
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <div className="font-extrabold text-slate-900 leading-snug">
                Wymagana decyzja Biura: {decision.primaryTitlePl}
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                {decision.primaryDetailPl}
              </p>
              {decision.contractHintPl && (
                <p className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-md px-2 py-0.5 mt-1">
                  {decision.contractHintPl}
                </p>
              )}
            </div>
          </div>

          {showNoteInput && (
            <div className="flex items-center gap-1.5 pl-6">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Opcjonalna notatka (np. rabat ujęty w kwocie netto)"
                className="flex-1 min-w-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pl-6">
            {canApprove && onApproveMathAsIs && (
              <button
                type="button"
                onClick={() => {
                  onApproveMathAsIs(
                    noteDraft.trim() || 'Potwierdzono kwotę z faktury przez Biuro.'
                  );
                  setShowNoteInput(false);
                  setNoteDraft('');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shadow-2xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Potwierdzam — kwota z faktury
                {decision.printedTotalNet !== null ? ` (${fmtPlnCompact(decision.printedTotalNet)})` : ''} jest OK
              </button>
            )}

            {canApprove && onApproveMathAsIs && !showNoteInput && (
              <button
                type="button"
                onClick={() => setShowNoteInput(true)}
                className="px-2 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-[10px] font-semibold cursor-pointer"
              >
                + notatka
              </button>
            )}

            {onEditLineItem && (
              <button
                type="button"
                onClick={() => onEditLineItem(decision.focusLineNo)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-semibold cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                Popraw odczyt w tabeli
              </button>
            )}

            {onSendToAccountingReview && (
              <button
                type="button"
                onClick={() =>
                  onSendToAccountingReview(
                    noteDraft.trim() || decision.primaryTitlePl
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-semibold cursor-pointer"
              >
                <MessageSquareWarning className="w-3 h-3" />
                Do wyjaśnienia / korekty
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Signature row */}
      {hasMathIssue && <div className="border-t border-amber-200/80" />}

      {signature.status === 'REQUIRED_MISSING' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <PenLine className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-bold text-rose-950 text-[11px]">
                Brak wymaganego podpisu kierownika budowy
              </div>
              <div className="text-[11px] text-rose-800/90 leading-snug">
                {signature.reasonPl}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {canSign && onSignDocument && (
              <button
                type="button"
                onClick={onSignDocument}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3" />
                Potwierdź podpis
              </button>
            )}
            {onRequestManagerSignature && (
              <button
                type="button"
                onClick={onRequestManagerSignature}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-semibold cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Wyślij do podpisu
              </button>
            )}
          </div>
        </div>
      ) : signature.status === 'NOT_REQUIRED' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-700">
            <ShieldOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>
              <strong>Podpis kierownika niewymagany</strong> — {signature.reasonPl}
            </span>
          </div>
          {onRequestManagerSignature && (
            <button
              type="button"
              onClick={onRequestManagerSignature}
              className="text-[10px] font-semibold text-indigo-700 hover:underline cursor-pointer shrink-0"
            >
              Wyślij mimo to do kierownika
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{signature.reasonPl}</span>
        </div>
      )}
    </div>
  );
}
