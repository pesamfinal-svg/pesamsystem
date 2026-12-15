'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Info, Save } from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import {
  compareTemplateFormulasWithMathReport,
  formatTemplateAsJson,
  validateContractorTemplateJson,
} from '@/lib/fintable/templateSynthesizer';
import { TemplateJsonTreeView } from './TemplateJsonTreeView';
import type {
  ContractorTemplate,
  ExtractedFinancialDocument,
  MathVerificationReport,
} from '@/lib/fintable/types';

interface ContractorJsonPanelProps {
  template: ContractorTemplate;
  document: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  savedTemplates: ContractorTemplate[];
  matchedExistingId: string | null;
  isSaving: boolean;
  isSignedIn: boolean;
  onSaveTemplate: (template: ContractorTemplate) => void;
  embedded?: boolean;
}

export function ContractorJsonPanel({
  template,
  document,
  mathReport,
  savedTemplates,
  matchedExistingId,
  isSaving,
  isSignedIn,
  onSaveTemplate,
  embedded = false,
}: ContractorJsonPanelProps) {
  const [jsonDraft, setJsonDraft] = useState(() => formatTemplateAsJson(template));
  const [verbalDraft, setVerbalDraft] = useState(template.verbalDescription);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [baselineId, setBaselineId] = useState<string>(matchedExistingId ?? '');
  const [expandedRuleKeys, setExpandedRuleKeys] = useState<Record<string, boolean>>({});
  const [jsonViewMode, setJsonViewMode] = useState<'tree' | 'json'>('tree');

  useEffect(() => {
    setJsonDraft(formatTemplateAsJson(template));
    setVerbalDraft(template.verbalDescription);
    setValidationError(null);
    setExpandedRuleKeys({});
  }, [template]);

  useEffect(() => {
    setBaselineId(matchedExistingId ?? '');
  }, [matchedExistingId]);

  const baselineTemplate = useMemo(
    () => savedTemplates.find((t) => t.id === baselineId) ?? null,
    [savedTemplates, baselineId]
  );

  const formulaComparisons = useMemo(
    () =>
      compareTemplateFormulasWithMathReport(
        template,
        mathReport,
        document,
        baselineTemplate
      ),
    [template, mathReport, document, baselineTemplate]
  );

  const handleVerbalChange = (nextVerbal: string) => {
    setVerbalDraft(nextVerbal);
    const updated: ContractorTemplate = {
      ...template,
      verbalDescription: nextVerbal,
    };
    setJsonDraft(formatTemplateAsJson(updated));
    setValidationError(null);
  };

  const handleJsonEdit = (nextJson: string) => {
    setJsonDraft(nextJson);
    const check = validateContractorTemplateJson(nextJson);
    if (!check.valid) {
      setValidationError(check.error ?? 'Nieprawidłowy schemat JSON wzorca.');
    } else {
      setValidationError(null);
      if (check.data) {
        setVerbalDraft(check.data.verbalDescription);
      }
    }
  };

  const handleSave = () => {
    const check = validateContractorTemplateJson(jsonDraft);
    if (!check.valid || !check.data) {
      setValidationError(check.error ?? 'Popraw składnię JSON przed zapisem.');
      return;
    }
    onSaveTemplate({
      ...template,
      ...check.data,
      id: check.data.id ?? template.id,
      sampleCount: template.sampleCount,
    });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(jsonDraft);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      aria-label="Słowny wzorzec tabeli JSON dla kontrahenta"
      data-testid="contractor-json-panel"
      className={
        embedded ? 'bg-white' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Wzorzec JSON tabeli i reguł liczenia dla kontrahenta
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            NIP: {template.contractorNip} · {template.contractorName} ·{' '}
            {matchedExistingId
              ? 'Dopasowano istniejący wzorzec'
              : 'Nowo wygenerowany wzorzec z dokumentu'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Skopiowano' : 'Kopiuj JSON'}
          </button>

          <button
            type="button"
            disabled={Boolean(validationError) || isSaving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving
              ? 'Zapisywanie...'
              : isSignedIn
                ? 'Zapisz wzorzec w Firestore'
                : 'Zapisz wzorzec kontrahenta'}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {template.mathProfile && (
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-slate-900">
                Wzór obliczeniowy AI i porównanie 1:1 ze sprawdzaczem JS ({template.mathProfile.proposedByModel})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-slate-600">
                  {template.mathProfile.pricingBasis} · {template.mathProfile.roundingPolicy}
                </span>
                {savedTemplates.length > 0 && (
                  <label className="flex items-center gap-1.5 text-slate-700">
                    <span>Porównaj z zapisanym:</span>
                    <select
                      aria-label="Porównaj wzór z zapisanym szablonem"
                      value={baselineId}
                      onChange={(e) => setBaselineId(e.target.value)}
                      className="text-xs border border-slate-300 rounded px-2 py-0.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="">Brak wzorca bazowego</option>
                      {savedTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.contractorName} ({t.documentType})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
            <div className="px-3 py-2 text-xs text-slate-700 border-b border-slate-200 bg-white">
              {template.mathProfile.aiRationale}
            </div>
            {formulaComparisons.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-1.5 px-3 font-medium">Pole JSON (kanoniczne)</th>
                      <th className="py-1.5 px-3 font-medium">Wzór AI (wyrażenie)</th>
                      <th className="py-1.5 px-3 font-medium text-right">
                        Wyniki wg wzoru AI vs Dokument (pozycje)
                      </th>
                      <th className="py-1.5 px-3 font-medium text-right">
                        Zgodność JS / Wzorzec
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {formulaComparisons.map((item, itemIdx) => {
                      const ruleKey = `${item.targetField}-${item.expression}-${itemIdx}`;
                      const breakdown = item.rowBreakdown ?? [];
                      const isExpanded = Boolean(expandedRuleKeys[ruleKey]);
                      const visibleRows =
                        breakdown.length > 5 && !isExpanded ? breakdown.slice(0, 3) : breakdown;

                      return (
                        <tr key={ruleKey} className="bg-white align-top">
                          <td className="py-2 px-3 font-mono text-blue-700 whitespace-nowrap">
                            {item.targetField}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-800">{item.expression}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700">
                            {breakdown.length > 0 ? (
                              <div className="flex flex-col items-end gap-0.5">
                                {breakdown.length > 1 && (
                                  <div className="text-[11px] text-slate-500 mb-0.5">
                                    {breakdown.length} poz. ·{' '}
                                    <span
                                      className={
                                        item.formulaMatchesDocument
                                          ? 'text-emerald-700 font-medium'
                                          : 'text-red-700 font-semibold'
                                      }
                                    >
                                      max Δ {fmtMoney(item.formulaDelta ?? 0)}
                                    </span>
                                  </div>
                                )}
                                {visibleRows.map((row, rIdx) => (
                                  <div
                                    key={`${ruleKey}-r-${rIdx}-${row.lineNo ?? ''}`}
                                    className="text-[11px] whitespace-nowrap leading-snug"
                                  >
                                    {breakdown.length > 1 && (
                                      <span className="text-slate-400 mr-1.5">{row.label}:</span>
                                    )}
                                    <span>
                                      {fmtMoney(row.evaluatedValue)} vs {fmtMoney(row.actualValue)}
                                    </span>{' '}
                                    <span
                                      className={
                                        row.matched
                                          ? 'text-emerald-700 font-medium'
                                          : 'text-red-700 font-semibold'
                                      }
                                    >
                                      (Δ {fmtMoney(row.delta)})
                                    </span>
                                  </div>
                                ))}
                                {breakdown.length > 5 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedRuleKeys((prev) => ({
                                        ...prev,
                                        [ruleKey]: !prev[ruleKey],
                                      }))
                                    }
                                    className="mt-0.5 text-[11px] font-sans text-blue-700 hover:underline"
                                  >
                                    {isExpanded
                                      ? 'Zwiń pozycje'
                                      : `Pokaż wszystkie ${breakdown.length} pozycji`}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">brak próbki</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="flex flex-col items-end gap-0.5">
                              {item.status === 'MATCHED_PASS' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Potwierdzono w JS ({item.passedJsChecksCount}/{item.matchedJsChecksCount})
                                </span>
                              ) : item.status === 'MATCHED_INFO_ROUNDING' ? (
                                <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                                  <Info className="w-3.5 h-3.5" />
                                  Zgodne z toler. zaokr. ({item.infoJsChecksCount} info)
                                </span>
                              ) : item.status === 'MISMATCH_ERROR' ? (
                                <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {item.errorJsChecksCount > 0
                                    ? `Rozbieżność w JS (${item.errorJsChecksCount})`
                                    : `Wzór AI niezgodny (Δ ${fmtMoney(item.formulaDelta ?? 0)})`}
                                </span>
                              ) : (
                                <span className="text-slate-500">Pomocnicza reguła</span>
                              )}
                              {item.templateComparisonStatus === 'MATCH' && (
                                <span className="text-[11px] font-mono text-emerald-700">
                                  = Zgodny ze wzorcem bazowym
                                </span>
                              )}
                              {item.templateComparisonStatus === 'DIFF' && (
                                <span className="text-[11px] font-mono text-amber-700">
                                  ≠ Różny od wzorca ({item.templateExpression ?? 'brak'})
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor="verbal-template-description"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Słowny opis wzorca (instrukcja ekstrakcji i reguły liczenia dla tego kontrahenta)
          </label>
          <textarea
            id="verbal-template-description"
            rows={2}
            value={verbalDraft}
            onChange={(e) => handleVerbalChange(e.target.value)}
            className="w-full text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-md p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label htmlFor="contractor-json-editor" className="text-xs font-medium text-slate-700">
              Skategoryzowane drzewo JSON wzorca ({template.columns.length} kolumn)
            </label>
            <div className="flex items-center gap-3">
              {validationError ? (
                <span className="text-xs text-red-700 font-medium">{validationError}</span>
              ) : (
                <span className="text-xs text-emerald-700 font-medium">Schemat JSON poprawny</span>
              )}
              <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setJsonViewMode('tree')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                    jsonViewMode === 'tree'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Drzewo
                </button>
                <button
                  type="button"
                  onClick={() => setJsonViewMode('json')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                    jsonViewMode === 'json'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Edytuj JSON
                </button>
              </div>
            </div>
          </div>

          {jsonViewMode === 'tree' ? (
            <TemplateJsonTreeView template={template} />
          ) : (
            <textarea
              id="contractor-json-editor"
              rows={15}
              spellCheck={false}
              value={jsonDraft}
              onChange={(e) => handleJsonEdit(e.target.value)}
              className="w-full font-mono text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white leading-relaxed"
            />
          )}
        </div>
      </div>
    </section>
  );
}
