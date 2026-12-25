'use client';
import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type { MathAuditSkillId, MathVerificationReport } from '@/lib/fintable/types';

interface MathProofPanelProps {
  report: MathVerificationReport;
  currency: string;
  embedded?: boolean;
  templateDocType?: string;
  templateName?: string;
  onAcceptRoundingSkill?: (skillId: MathAuditSkillId) => Promise<void> | void;
}

export function MathProofPanel({
  report,
  currency,
  embedded = false,
  templateDocType,
  templateName,
  onAcceptRoundingSkill,
}: MathProofPanelProps) {
  const isInfoBanner = report.isVerified && report.hasRoundingAnnotation;
  const [acceptingSkill, setAcceptingSkill] = React.useState(false);

  const canOfferRoundingSkill =
    !report.isVerified &&
    Boolean(onAcceptRoundingSkill) &&
    Math.abs(report.deltaGross) <= 0.005 &&
    Math.abs(report.deltaNet) <= 0.005 &&
    Math.abs(report.deltaVat) <= 0.005 &&
    report.checks.some(
      (c) =>
        (!c.passed || c.severity === 'ERROR') &&
        (c.targetField === 'lineItems[].vatValue' ||
          c.targetField === 'summary.vatBuckets[].vatTotal') &&
        Math.abs(c.delta) <= 0.05
    );

  return (
    <section
      aria-label="Dowód i weryfikacja matematyczna"
      data-testid="math-proof-panel"
      className={
        embedded ? 'bg-white' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      <div
        className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
          report.isVerified
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-red-50/70 border-red-200'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {report.isVerified ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {report.documentStatus === 'SPÓJNY_MATEMATYCZNIE'
                  ? 'SPÓJNY_MATEMATYCZNIE (Prawda = TRUE)'
                  : 'BŁĄD_DO_WERYFIKACJI (Prawda = FALSE)'}
              </h2>
              {isInfoBanner && (
                <span className="text-[11px] font-medium text-sky-800 bg-sky-100/80 border border-sky-200 px-2 py-0.5 rounded">
                  Adnotacja: zaokrąglenie jednostkowe dostawcy ({report.roundingInfoCount})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-700 mt-0.5">{report.summaryMessage}</p>
          </div>
        </div>

        <div className="text-left sm:text-right font-mono tabular-nums text-xs text-slate-700 shrink-0">
          <div>
            Tryb: {report.mathModeDetected} · VAT: {report.vatAggregationDetected}
          </div>
          <div className="mt-0.5 font-semibold text-slate-900">
            Obliczono: {fmtMoney(report.computedTotalNet)} Netto · {fmtMoney(report.computedTotalVat)} VAT ·{' '}
            {fmtMoney(report.computedTotalGross)} Brutto ({currency})
          </div>
        </div>
      </div>

      {canOfferRoundingSkill && onAcceptRoundingSkill && (
        <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="font-bold text-amber-950">
              Wszystkie sumy dokumentu zgadzają się co do grosza (Δ 0,00 {currency})
            </div>
            <div className="text-[11px] text-amber-900">
              Różnica dotyczy wyłącznie zaokrąglenia VAT na pozycji (np.{' '}
              <code className="font-mono">brutto − netto</code>). Zaakceptowanie doda regułę{' '}
              <code className="font-mono font-semibold">LINE_VAT_ROUNDED_UNIT_GROSS_PAIR</code>{' '}
              <strong>wyłącznie</strong> do szablonu{' '}
              <strong>{templateName || templateDocType || 'tego typu dokumentu'}</strong> (nie
              zmienia faktur ani mapowania kolumn).
            </div>
          </div>
          <button
            type="button"
            disabled={acceptingSkill}
            onClick={() => {
              setAcceptingSkill(true);
              void Promise.resolve(
                onAcceptRoundingSkill('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR')
              ).finally(() => setAcceptingSkill(false));
            }}
            className="shrink-0 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold cursor-pointer transition shadow-xs"
          >
            {acceptingSkill
              ? 'Zapisuję regułę…'
              : `Akceptuj zaokrąglenie (${templateDocType || 'szablon'})`}
          </button>
        </div>
      )}

      {report.activeAuditSkills && report.activeAuditSkills.length > 0 && (
        <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            Wymagane <strong className="font-semibold text-slate-800">100% PASS</strong> ({report.checks.filter((c) => c.passed).length}/{report.checks.length} testów)
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            Aktywne skille ({report.activeAuditSkills.length}): {report.activeAuditSkills.join(' · ')}
          </span>
        </div>
      )}

      {/* Individual checks table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2 px-3 font-medium">Testowany niezmiennik</th>
              <th className="py-2 px-3 font-medium">Równanie</th>
              <th className="py-2 px-3 font-medium text-right">Wyliczono</th>
              <th className="py-2 px-3 font-medium text-right">Na dokumencie</th>
              <th className="py-2 px-3 font-medium text-right">Różnica</th>
              <th className="py-2 px-3 font-medium text-right">Wynik</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {report.checks.map((chk, chkIdx) => {
              const severity = chk.severity ?? (chk.passed ? 'PASS' : 'ERROR');
              const rowClass =
                severity === 'INFO'
                  ? 'bg-sky-50/40'
                  : severity === 'ERROR'
                    ? 'bg-red-50/40'
                    : 'bg-white';

              return (
                <tr key={`${chk.id}-${chkIdx}`} className={rowClass}>
                  <td className="py-2 px-3 text-slate-900 font-medium">
                    <div>{chk.label}</div>
                    {chk.skillId && (
                      <div className="font-mono text-[10px] font-normal text-slate-400">
                        {chk.skillId}
                      </div>
                    )}
                    {chk.diagnosticNote && (
                      <div
                        className={`mt-0.5 font-mono text-[11px] font-normal ${
                          severity === 'INFO' ? 'text-sky-800' : 'text-red-700'
                        }`}
                      >
                        {chk.reasonCode ? `${chk.reasonCode}: ` : ''}
                        {chk.diagnosticNote}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600">{chk.formula}</td>
                  <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-900">
                    {chk.expected}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-900">
                    {chk.actual}
                  </td>
                  <td
                    className={`py-2 px-3 font-mono tabular-nums text-right ${
                      severity === 'ERROR' && chk.delta > 0
                        ? 'text-red-700 font-semibold'
                        : severity === 'INFO'
                          ? 'text-sky-700 font-medium'
                          : 'text-slate-500'
                    }`}
                  >
                    {fmtMoney(chk.delta)}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    {severity === 'INFO' ? (
                      <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                        <Info className="w-3.5 h-3.5" />
                        Info (zaokr.)
                      </span>
                    ) : severity === 'PASS' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Prawda
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Błąd
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
