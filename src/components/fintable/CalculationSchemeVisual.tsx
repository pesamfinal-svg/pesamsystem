'use client';
import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Info,
  Play,
} from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type {
  ContractorTemplate,
  ExtractedFinancialDocument,
  MathVerificationReport,
} from '@/lib/fintable/types';

interface CalculationSchemeVisualProps {
  document: ExtractedFinancialDocument;
  report: MathVerificationReport;
  template: ContractorTemplate;
  selectedLineNo: number | null;
  onSelectLine: (lineNo: number | null) => void;
  onReplayAudit: () => void;
  embedded?: boolean;
}

export function CalculationSchemeVisual({
  document: doc,
  report,
  template,
  selectedLineNo,
  onSelectLine,
  onReplayAudit,
  embedded = false,
}: CalculationSchemeVisualProps) {
  const mathProfile = template.mathProfile;
  const isQuantityOnly = doc.mathMode === 'QUANTITY_ONLY';
  const isBruttoDriven = doc.mathMode === 'BRUTTO_DRIVEN';

  const netFormulaExpr =
    mathProfile?.lineFormulas.find((f) => f.targetField === 'lineItems[].netValue')?.expression ??
    (isBruttoDriven ? 'round2(grossValue / (1 + vatRateDecimal))' : 'round2(quantity * unitNetPrice)');
  const vatFormulaExpr =
    mathProfile?.lineFormulas.find((f) => f.targetField === 'lineItems[].vatValue')?.expression ??
    'round2(netValue * vatRateDecimal)';
  const grossFormulaExpr =
    mathProfile?.lineFormulas.find((f) => f.targetField === 'lineItems[].grossValue')?.expression ??
    'round2(netValue + vatValue)';

  return (
    <section
      aria-label="Graficzny schemat obliczania wartości na dokumencie"
      data-testid="calculation-scheme-visual"
      className={
        embedded ? 'bg-white' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Calculator className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Graficzny schemat obliczania dokumentu i wartości
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Metoda: {mathProfile?.pricingBasis ?? doc.mathMode} · Zaokrąglenia:{' '}
              {mathProfile?.roundingPolicy ?? 'HALF_UP_2DP'} · Agregacja VAT:{' '}
              {report.vatAggregationDetected}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReplayAudit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          Odtwórz sprawdzanie na fakturze
        </button>
      </div>

      <div className="p-4 space-y-5">
        {/* Stage 1: Visual Calculation Pipeline Flow */}
        {!isQuantityOnly ? (() => {
          const lineBaseFailures = report.checks.filter(
            (c) =>
              c.scope === 'LINE' &&
              (!c.passed || c.severity === 'ERROR') &&
              (c.targetField === 'netValue' || c.targetField === 'grossValue' || /ilo[sś][cć]|net|brutt/i.test(c.label)) &&
              !/vat/i.test(c.targetField || '')
          );
          const vatBucketFailures = report.checks.filter(
            (c) =>
              (!c.passed || c.severity === 'ERROR') &&
              (c.scope === 'BUCKET' || /vat/i.test(c.targetField || ''))
          );
          const lineInvariantFailures = report.checks.filter(
            (c) =>
              c.scope === 'LINE' &&
              (!c.passed || c.severity === 'ERROR') &&
              /netto\s*\+\s*vat|gross|brutto/i.test(c.label) &&
              /vat/i.test(c.label)
          );
          const firstBaseFail = lineBaseFailures[0] ?? null;
          const docSummaryConsistent =
            Math.abs(report.computedTotalNet + report.computedTotalVat - report.computedTotalGross) <= 0.02 &&
            Math.abs(report.deltaNet) <= 0.02 &&
            Math.abs(report.deltaVat) <= 0.02 &&
            Math.abs(report.deltaGross) <= 0.02;

          return (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
            <div
              className={`border rounded-md p-3 flex flex-col justify-between ${
                firstBaseFail
                  ? 'bg-red-50/80 border-red-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">1. Baza pozycji</div>
              <div className="mt-1 font-mono text-xs font-semibold text-slate-900">
                {isBruttoDriven ? 'Ilość × Cena Brutto' : 'Ilość × Cena Netto'}
              </div>
              {firstBaseFail ? (
                <div className="mt-1.5 text-[11px] font-semibold text-red-800 leading-snug">
                  <div className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Błąd w poz. {firstBaseFail.lineNo ?? '?'}</span>
                  </div>
                  <div className="font-mono text-[10px] mt-0.5 break-words">
                    {firstBaseFail.expected} ≠ {firstBaseFail.actual} (Δ{' '}
                    {firstBaseFail.delta > 0 ? '+' : ''}
                    {firstBaseFail.delta.toFixed(2)})
                  </div>
                </div>
              ) : (
                <div className="mt-1.5 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Pozycje spójne</span>
                </div>
              )}
            </div>

            <div
              className={`border rounded-md p-3 flex flex-col justify-between ${
                vatBucketFailures.length > 0
                  ? 'bg-red-50/80 border-red-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">2. Podatek VAT</div>
              <div className="mt-1 font-mono text-xs font-semibold text-slate-900">
                {report.hasRoundingAnnotation
                  ? 'Test ceny jedn. + tol. 0,005×il.'
                  : report.vatAggregationDetected === 'PER_LINE'
                    ? 'Wartość × Stawka VAT (wiersz)'
                    : 'Suma koszyka × Stawka VAT'}
              </div>
              <div
                className={`mt-1.5 text-[11px] font-semibold flex items-center gap-1 ${
                  vatBucketFailures.length > 0 ? 'text-red-800' : 'text-emerald-700'
                }`}
              >
                {vatBucketFailures.length > 0 ? (
                  <>
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Sprawdź stawkę/kwotę VAT</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>VAT spójny</span>
                  </>
                )}
              </div>
            </div>

            <div
              className={`border rounded-md p-3 flex flex-col justify-between ${
                lineInvariantFailures.length > 0
                  ? 'bg-red-50/80 border-red-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">3. Niezmiennik wiersza</div>
              <div className="mt-1 font-mono text-xs font-semibold text-slate-900">
                Netto + VAT = Brutto
              </div>
              <div
                className={`mt-1.5 text-[11px] font-semibold flex items-center gap-1 ${
                  lineInvariantFailures.length > 0 ? 'text-red-800' : 'text-emerald-700'
                }`}
              >
                {lineInvariantFailures.length > 0 ? (
                  <>
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Niezgodny wiersz</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>Δ = 0,00</span>
                  </>
                )}
              </div>
            </div>

            <div
              className={`border rounded-md p-3 flex flex-col justify-between ${
                report.isVerified
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : docSummaryConsistent
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-red-50/70 border-red-200'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-600">4. Razem dokument</div>
              <div className="mt-1 font-mono tabular-nums text-xs font-bold text-slate-900">
                {fmtMoney(report.computedTotalNet)} + {fmtMoney(report.computedTotalVat)} ={' '}
                {fmtMoney(report.computedTotalGross)} {doc.currency}
              </div>
              <div
                className={`mt-1.5 text-[11px] font-semibold flex items-center gap-1 ${
                  report.isVerified
                    ? 'text-emerald-800'
                    : docSummaryConsistent
                      ? 'text-amber-900'
                      : 'text-red-800'
                }`}
              >
                {report.isVerified ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Suma zgodna</span>
                  </>
                ) : docSummaryConsistent ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                    <span>Suma VAT spójna (uwaga w poz. {firstBaseFail?.lineNo ?? '—'})</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Niezgodność sumy końcowej</span>
                  </>
                )}
              </div>
            </div>
          </div>
          );
        })() : (
          <div className="border border-slate-200 rounded-md p-3 bg-slate-50 text-xs text-slate-700">
            Schemat ilościowy (WZ bez wyceny): sprawdzana jest kompletność nazw towarów, jednostek oraz niezerowa ilość ({doc.lineItems.length} pozycji).
          </div>
        )}

        {/* Stage 2: AI Explanation */}
        {mathProfile?.aiRationale && (
          <div className="border border-slate-200 rounded-md px-3.5 py-2.5 bg-slate-50/60 text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900">
              Wyjaśnienie AI ({mathProfile.proposedByModel}):{' '}
            </span>
            {mathProfile.aiRationale}
          </div>
        )}

        {/* Stage 3: Per-line concrete graphical math steps (interactive with document grid) */}
        {!isQuantityOnly && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                Przebieg obliczeń dla poszczególnych pozycji (kliknij wiersz, aby wskazać na siatce faktury)
              </span>
              <span className="text-slate-500">{doc.lineItems.length} pozycji</span>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
              {doc.lineItems.map((line, lineIdx) => {
                const lineChecks = report.checks.filter((c) => c.lineNo === line.lineNo);
                const hasError = lineChecks.some((c) => !c.passed || c.severity === 'ERROR');
                const vatInfoCheck = lineChecks.find((c) => c.severity === 'INFO');
                const isSelected = selectedLineNo === line.lineNo;

                const unitPrice = isBruttoDriven
                  ? (line.unitGrossPrice ?? 0)
                  : (line.unitNetPrice ?? 0);
                const primaryResult = isBruttoDriven
                  ? (line.grossValue ?? 0)
                  : (line.netValue ?? 0);

                return (
                  <button
                    key={`${line.lineNo}-${lineIdx}`}
                    type="button"
                    onClick={() => onSelectLine(isSelected ? null : line.lineNo)}
                    className={`w-full text-left px-3 py-2.5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs ${
                      isSelected
                        ? 'bg-blue-50/90'
                        : hasError
                          ? 'bg-red-50/40 hover:bg-red-50/70'
                          : vatInfoCheck
                            ? 'bg-sky-50/40 hover:bg-sky-50/70'
                            : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 lg:w-56 shrink-0">
                      <div className="font-semibold text-slate-900 truncate">
                        Poz. {line.lineNo}: {line.productName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Stawka VAT: {line.vatRateLabel} · J.m.: {line.unit}
                      </div>
                    </div>

                    {/* Visual Equation Nodes with Concrete Values */}
                    <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px]">
                      <span className="px-2 py-1 bg-slate-100 border border-slate-200 rounded text-slate-800">
                        {line.quantity} × {fmtMoney(unitPrice)}
                        {line.discountPercent ? ` × (1-${line.discountPercent}%)` : ''}
                      </span>
                      <span className="text-slate-400">=</span>
                      <span className="px-2 py-1 bg-white border border-slate-300 rounded font-semibold text-slate-900">
                        {fmtMoney(primaryResult)} {isBruttoDriven ? 'Brutto' : 'Netto'}
                      </span>

                      {line.vatValue !== undefined && (
                        <>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span
                            className={`px-2 py-1 border rounded ${
                              vatInfoCheck
                                ? 'bg-sky-100/80 border-sky-300 text-sky-900'
                                : hasError
                                  ? 'bg-red-100/80 border-red-300 text-red-900'
                                  : 'bg-slate-100 border-slate-200 text-slate-800'
                            }`}
                          >
                            VAT: {fmtMoney(line.vatValue)}
                            {vatInfoCheck ? ` (zaokr. z ${vatInfoCheck.expected})` : ''}
                          </span>
                        </>
                      )}

                      {line.grossValue !== undefined && line.netValue !== undefined && line.vatValue !== undefined && (
                        <>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span className="px-2 py-1 bg-emerald-50 border border-emerald-200 rounded font-semibold text-emerald-900">
                            {fmtMoney(line.netValue)} + {fmtMoney(line.vatValue)} ={' '}
                            {fmtMoney(line.grossValue)} Brutto
                          </span>
                        </>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1 font-medium whitespace-nowrap">
                      {hasError ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Rozbieżność
                        </span>
                      ) : vatInfoCheck ? (
                        <span className="inline-flex items-center gap-1 text-sky-700">
                          <Info className="w-3.5 h-3.5" />
                          OK (zaokr. jedn.)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Zgodne
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Stage 4: Hard Vertical Totals Proof */}
        {!isQuantityOnly && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
            <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50 flex items-center justify-between">
              <span className="text-slate-600">Σ Netto pozycji:</span>
              <span className="font-semibold text-slate-900">
                {fmtMoney(report.computedTotalNet)} {doc.currency} (Δ {fmtMoney(report.deltaNet)})
              </span>
            </div>
            <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50 flex items-center justify-between">
              <span className="text-slate-600">Σ VAT pozycji:</span>
              <span className="font-semibold text-slate-900">
                {fmtMoney(report.computedTotalVat)} {doc.currency} (Δ {fmtMoney(report.deltaVat)})
              </span>
            </div>
            <div className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50 flex items-center justify-between">
              <span className="text-slate-600">Σ Brutto pozycji:</span>
              <span className="font-semibold text-slate-900">
                {fmtMoney(report.computedTotalGross)} {doc.currency} (Δ {fmtMoney(report.deltaGross)})
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
