'use client';
import React from 'react';
import {
  Building2,
  Calculator,
  Check,
  Copy,
  Cpu,
  Crosshair,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { AgentTracePanel } from './AgentTracePanel';
import { AiMagnifierPanel } from './AiMagnifierPanel';
import { CalculationSchemeVisual } from './CalculationSchemeVisual';
import { ContractorJsonPanel } from './ContractorJsonPanel';
import { DocumentDecisionCard } from './DocumentDecisionCard';
import { buildDocumentDecisions } from '@/lib/fintable/documentDecisions';
import type { DocumentFocusRegion } from './DocumentViewer';
import type { LivePipelineState } from './LivePipelineFlowchart';
import { MathProofPanel } from './MathProofPanel';
import { SiteMatchBanner } from './SiteMatchBanner';
import { VirtualCostTable } from './VirtualCostTable';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  AgentTraceStep,
  BoundingBox,
  ConstructionSite,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentClassificationProfile,
  ExtractedFinancialDocument,
  IncomingDocumentRecord,
  MathAuditSkillId,
  MathVerificationReport,
  OperatorProfile,
  VisualCommandBookmark,
} from '@/lib/fintable/types';

export type FiszkaId = 'items' | 'math' | 'parties' | 'magnifier' | 'trace' | 'markdown';

interface FiszkaMeta {
  id: FiszkaId;
  label: string;
  shortHint: string;
  description: string;
  activeTabClass: string;
  inactiveDotClass: string;
  topBarClass: string;
  iconBgClass: string;
  iconTextClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

function formatCustomMetaValue(val: string | number | boolean | null | undefined): string {
  if (val === true) return 'TAK';
  if (val === false) return 'NIE';
  if (val === null || val === undefined || val === '') return 'brak';
  return String(val);
}

/**
 * Pure mapper computing the auto-zoom target area on the paper sheet ("Kartka dokumentu")
 * whenever the operator clicks a colored sticky tab ("fiszka") or selects a specific line item.
 */
export function getFiszkaFocusViewport(
  activeFiszka: FiszkaId,
  doc: ExtractedFinancialDocument | null,
  mathReport: MathVerificationReport | null,
  selectedLineNo: number | null,
  magnifierHighlight: { bbox: BoundingBox; label: string; found: boolean } | null
): DocumentFocusRegion | null {
  if (!doc) return null;

  const findLineBox = (lineNo: number): BoundingBox | null => {
    const idx = doc.lineItems.findIndex((l) => l.lineNo === lineNo);
    if (idx < 0) return null;
    const line = doc.lineItems[idx];
    if (line.bbox) return line.bbox;
    const [tMinY, tMinX, tMaxY, tMaxX] = doc.tableBbox ?? [380, 45, 730, 955];
    const headerOffset = Math.min(45, (tMaxY - tMinY) * 0.14);
    const bodyTop = tMinY + headerOffset;
    const rowH = Math.max(24, (tMaxY - bodyTop) / Math.max(1, doc.lineItems.length));
    const y1 = Math.round(bodyTop + idx * rowH);
    const y2 = Math.round(Math.min(960, y1 + rowH - 2));
    return [y1, tMinX, Math.max(y1 + 18, y2), tMaxX];
  };

  switch (activeFiszka) {
    case 'items': {
      if (selectedLineNo !== null) {
        const lineBox = findLineBox(selectedLineNo);
        if (lineBox) {
          return {
            bbox: lineBox,
            label: `Pozycja ${selectedLineNo} w tabeli`,
            tone: 'blue',
            autoZoom: 1.55,
          };
        }
      }
      return {
        bbox: doc.tableBbox ?? [350, 40, 740, 960],
        label: `Tabela pozycji (${doc.lineItems.length})`,
        tone: 'blue',
        autoZoom: 1.15,
      };
    }

    case 'math': {
      const tone = mathReport && !mathReport.isVerified ? 'red' : 'emerald';
      if (selectedLineNo !== null) {
        const lineBox = findLineBox(selectedLineNo);
        if (lineBox) {
          return {
            bbox: lineBox,
            label: `Obliczenia pozycji ${selectedLineNo}`,
            tone,
            autoZoom: 1.55,
          };
        }
      }
      return {
        bbox: doc.summaryBbox ?? [710, 380, 910, 965],
        label: 'Podsumowanie finansowe i VAT',
        tone,
        autoZoom: 1.4,
      };
    }

    case 'parties':
      return {
        bbox: [15, 25, 385, 975],
        label: 'Sprzedawca, Nabywca i nagłówek',
        tone: 'amber',
        autoZoom: 1.25,
      };

    case 'magnifier': {
      if (magnifierHighlight?.bbox) {
        return {
          bbox: magnifierHighlight.bbox,
          label: magnifierHighlight.label,
          tone: 'violet',
          autoZoom: 1.65,
        };
      }
      if (doc.classification?.titleBbox) {
        return {
          bbox: doc.classification.titleBbox,
          label: 'Nagłówek i klasyfikacja ERP',
          tone: 'violet',
          autoZoom: 1.25,
        };
      }
      return null;
    }

    case 'trace':
    default:
      return null;
  }
}

interface FiszkaWorkspaceProps {
  activeFiszka: FiszkaId;
  onSelectFiszka: (id: FiszkaId) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  document: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  template: ContractorTemplate;
  savedTemplates: ContractorTemplate[];
  matchedExistingId: string | null;
  filePayload: { base64: string; mimeType: string } | null;
  selectedLineNo: number | null;
  agentTrace: AgentTraceStep[];
  pipelineState?: LivePipelineState | null;
  modelStrategyUsed: string;
  totalDurationMs: number;
  isSavingTemplate: boolean;
  isSignedIn: boolean;
  onSelectLine: (lineNo: number | null) => void;
  onUpdateDocument: (updated: ExtractedFinancialDocument) => void;
  onReplayAudit: () => void;
  onSaveTemplate: (template: ContractorTemplate) => void;
  onHighlightRegion: (highlight: { bbox: BoundingBox; label: string; found: boolean } | null) => void;
  onAddCustomRuleToTemplate: (rule: CustomMetadataRule) => void;
  onRemoveCustomRuleFromTemplate: (fieldKey: string) => void;
  onApplyClassification: (profile: DocumentClassificationProfile) => void;
  constructionSites: ConstructionSite[];
  onConfirmSiteMatch: (siteId: string, addAlias: boolean) => void;
  onCreateSiteFromClue: (siteName: string, aliasText: string) => void;
  onRejectSiteMatch: () => void;
  onOpenSitesManager: () => void;
  visualBookmarks?: VisualCommandBookmark[];
  onOpenFullLoupeModal?: () => void;
  canEditAmounts?: boolean;
  canApproveCorrections?: boolean;
  canSendToAccountingReview?: boolean;
  activeOperator?: OperatorProfile;
  activeRecord?: IncomingDocumentRecord | null;
  contextDocuments?: ContextDocumentRecord[];
  hasPendingEdits?: boolean;
  onSendToAccountingReview?: (reason: string) => void;
  onSaveAndApproveCorrection?: (note?: string) => void;
  onAcceptRoundingSkill?: (skillId: MathAuditSkillId) => Promise<void> | void;
}

export function FiszkaWorkspace({
  activeFiszka,
  onSelectFiszka,
  isExpanded,
  onToggleExpand,
  document: doc,
  mathReport,
  template,
  savedTemplates,
  matchedExistingId,
  filePayload,
  selectedLineNo,
  agentTrace,
  pipelineState,
  modelStrategyUsed,
  totalDurationMs,
  isSavingTemplate,
  isSignedIn,
  onSelectLine,
  onUpdateDocument,
  onReplayAudit,
  onSaveTemplate,
  onHighlightRegion,
  onAddCustomRuleToTemplate,
  onRemoveCustomRuleFromTemplate,
  onApplyClassification,
  constructionSites,
  onConfirmSiteMatch,
  onCreateSiteFromClue,
  onRejectSiteMatch,
  onOpenSitesManager,
  visualBookmarks = [],
  onOpenFullLoupeModal,
  canEditAmounts = true,
  canApproveCorrections = true,
  canSendToAccountingReview = true,
  activeOperator,
  activeRecord = null,
  contextDocuments = [],
  hasPendingEdits = false,
  onSendToAccountingReview,
  onSaveAndApproveCorrection,
  onAcceptRoundingSkill,
}: FiszkaWorkspaceProps) {
  const decisionSummary = buildDocumentDecisions({
    record: activeRecord,
    document: doc,
    mathReport,
    matchedTemplate: template,
    contextDocuments,
  });
  const mathHasError = decisionSummary.hasMathIssue;
  const classification = doc.classification ?? template.extractionRules.classificationProfile;
  const activeCustomRules = template.extractionRules.customMetadataRules ?? [];
  const extractedCustom = doc.customMetadata ?? {};
  const doclingMarkdown = doc.doclingMarkdown ?? activeRecord?.doclingMarkdown ?? '';
  const doclingLayoutJson = doc.doclingLayoutJson ?? activeRecord?.doclingLayoutJson ?? '';
  const [copiedMd, setCopiedMd] = React.useState(false);
  const [rawViewFormat, setRawViewFormat] = React.useState<'md' | 'json'>('md');

  const fiszki: FiszkaMeta[] = [
    {
      id: 'items',
      label: 'Pozycje',
      shortHint: `${doc.lineItems.length} poz.`,
      description: 'Edytowalna wirtualna tabela pozycji z przeliczaniem big.js na żywo',
      activeTabClass: 'bg-blue-700 text-white border-blue-800 shadow-xs',
      inactiveDotClass: 'bg-blue-600',
      topBarClass: 'bg-blue-700',
      iconBgClass: 'bg-blue-50',
      iconTextClass: 'text-blue-700',
      Icon: Table2,
    },
    {
      id: 'math',
      label: 'Matematyka',
      shortHint: mathHasError ? 'Błąd sum' : 'Spójna',
      description: 'Schemat liczenia pozycji oraz twardy dowód równań w big.js',
      activeTabClass: mathHasError
        ? 'bg-red-700 text-white border-red-800 shadow-xs'
        : 'bg-emerald-700 text-white border-emerald-800 shadow-xs',
      inactiveDotClass: mathHasError ? 'bg-red-600' : 'bg-emerald-600',
      topBarClass: mathHasError ? 'bg-red-700' : 'bg-emerald-700',
      iconBgClass: mathHasError ? 'bg-red-50' : 'bg-emerald-50',
      iconTextClass: mathHasError ? 'text-red-700' : 'text-emerald-700',
      Icon: Calculator,
    },
    {
      id: 'parties',
      label: 'Metadane',
      shortHint: `${doc.documentType} · JSON`,
      description: 'Kontrahenci, klasyfikacja księgowa ERP, reguły Lupy oraz wzorzec JSON',
      activeTabClass: 'bg-amber-700 text-white border-amber-800 shadow-xs',
      inactiveDotClass: 'bg-amber-600',
      topBarClass: 'bg-amber-600',
      iconBgClass: 'bg-amber-50',
      iconTextClass: 'text-amber-700',
      Icon: Building2,
    },
    {
      id: 'magnifier',
      label: 'Lupa AI',
      shortHint: 'Szukaj',
      description: 'Szybkie zapytania o podpis, pieczątkę lub detal na dokumencie',
      activeTabClass: 'bg-violet-700 text-white border-violet-800 shadow-xs',
      inactiveDotClass: 'bg-violet-600',
      topBarClass: 'bg-violet-700',
      iconBgClass: 'bg-violet-50',
      iconTextClass: 'text-violet-700',
      Icon: Search,
    },
    {
      id: 'trace',
      label: 'Przebieg AI',
      shortHint: `${totalDurationMs} ms`,
      description: 'Lista wywołanych skilli agenta, użytych modeli oraz czasów wykonania',
      activeTabClass: 'bg-slate-800 text-white border-slate-900 shadow-xs',
      inactiveDotClass: 'bg-slate-600',
      topBarClass: 'bg-slate-700',
      iconBgClass: 'bg-slate-100',
      iconTextClass: 'text-slate-700',
      Icon: Cpu,
    },
    ...(doclingMarkdown
      ? [
          {
            id: 'markdown' as const,
            label: 'Markdown',
            shortHint: 'Docling',
            description: 'Czytelny zapis dokumentu w Markdown wygenerowany przez Docling (obok JSON)',
            activeTabClass: 'bg-indigo-700 text-white border-indigo-800 shadow-xs',
            inactiveDotClass: 'bg-indigo-600',
            topBarClass: 'bg-indigo-600',
            iconBgClass: 'bg-indigo-50',
            iconTextClass: 'text-indigo-700',
            Icon: FileText,
          },
        ]
      : []),
  ];

  const activeMeta = fiszki.find((f) => f.id === activeFiszka) ?? fiszki[0];
  const ActiveIcon = activeMeta.Icon;

  /**
   * Pure synchronous mapper populating the single shared modal container
   * depending on which colored sticky tab ("fiszka") is selected.
   */
  const renderActiveFiszkaPanel = (fiszkaId: FiszkaId): React.ReactNode => {
    switch (fiszkaId) {
      case 'items':
        return (
          <VirtualCostTable
            document={doc}
            template={template}
            mathReport={mathReport}
            selectedLineNo={selectedLineNo}
            onSelectLine={onSelectLine}
            onUpdateDocument={onUpdateDocument}
            canEditAmounts={canEditAmounts}
            canApproveCorrections={canApproveCorrections}
            canSendToAccountingReview={canSendToAccountingReview}
            activeOperator={activeOperator}
            activeRecord={activeRecord}
            hasPendingEdits={hasPendingEdits}
            onSendToAccountingReview={onSendToAccountingReview}
            onSaveAndApproveCorrection={onSaveAndApproveCorrection}
          />
        );

      case 'math':
        return (
          <div className="divide-y divide-slate-200">
            <CalculationSchemeVisual
              embedded
              document={doc}
              report={mathReport}
              template={template}
              selectedLineNo={selectedLineNo}
              onSelectLine={onSelectLine}
              onReplayAudit={onReplayAudit}
            />
            <MathProofPanel
              embedded
              report={mathReport}
              currency={doc.currency}
              templateDocType={template?.documentType}
              templateName={template?.templateName}
              onAcceptRoundingSkill={onAcceptRoundingSkill}
            />
          </div>
        );

      case 'parties':
        return (
          <div className="divide-y divide-slate-200">
            {/* Parties + Accounting Classification / ERP Forensics + Custom Metadata Rules */}
            <div className="p-4 space-y-3 bg-amber-50/20 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-md p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    Sprzedawca / Wystawca
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{doc.seller.name}</div>
                  <div className="font-mono text-slate-700">NIP: {doc.seller.nip}</div>
                  <div className="text-slate-600">{doc.seller.address || 'Brak adresu na skanie'}</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    Nabywca / Odbiorca
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {doc.buyer.name || 'Brak danych nabywcy'}
                  </div>
                  <div className="font-mono text-slate-700">NIP: {doc.buyer.nip || 'brak'}</div>
                  <div className="text-slate-600">{doc.buyer.address || 'Brak adresu na skanie'}</div>
                </div>
              </div>

              {classification && (
                <div className="bg-white border border-slate-200 rounded-md p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      Klasyfikacja księgowa: {classification.documentSubtype}
                    </div>
                    <div className="font-mono text-slate-600">
                      Pewność: <strong className="text-emerald-700">{classification.confidence}%</strong>
                    </div>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{classification.accountingMeaning}</p>
                  {classification.detectedErpSoftware && (
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">System / ERP:</span>{' '}
                      {classification.detectedErpSoftware}
                    </div>
                  )}
                  {classification.evidencePhrases.length > 0 && (
                    <div className="text-slate-500 font-mono text-[11px]">
                      Dowody na wydruku: {classification.evidencePhrases.join(' · ')}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    Przypisanie budowy (embeddingi + aliasy)
                  </div>
                  {doc.siteMatch && doc.siteMatch.status !== 'REJECTED' ? (
                    <div className="text-slate-800">
                      {doc.siteMatch.matchedSiteName ? (
                        <>
                          <strong>{doc.siteMatch.matchedSiteName}</strong>{' '}
                          <span className="text-slate-500">
                            (z pola {doc.siteMatch.sourceLabel}: „{doc.siteMatch.rawText}”
                            {doc.siteMatch.similarityScore !== undefined
                              ? ` · ${Math.round(doc.siteMatch.similarityScore * 100)}%`
                              : ''}
                            )
                          </span>
                        </>
                      ) : (
                        <span>
                          Wykryto „{doc.siteMatch.rawText}” ({doc.siteMatch.sourceLabel}) — oczekuje na przypisanie.
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-slate-500">
                      {constructionSites.length > 0
                        ? `Brak przypisanej budowy na tym skanie (${constructionSites.length} budów w słowniku).`
                        : 'Dodaj budowy w zakładce „Budowy i Aliasy”, aby agent automatycznie dopasowywał dokumenty.'}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onOpenSitesManager}
                  className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                >
                  Zarządzaj budowami ({constructionSites.length})
                </button>
              </div>

              {(activeCustomRules.length > 0 || Object.keys(extractedCustom).length > 0) && (
                <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
                    Dodatkowe pola z Lupy AI ({activeCustomRules.length}) — odczyt flash-lite
                  </div>
                  <div className="divide-y divide-slate-200">
                    {activeCustomRules.map((rule) => {
                      const hasVal = rule.fieldKey in extractedCustom;
                      const val = extractedCustom[rule.fieldKey];
                      return (
                        <div
                          key={rule.fieldKey}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-violet-700 font-medium">
                                customMetadata.{rule.fieldKey}
                              </span>
                              <span className="text-slate-800 font-medium">{rule.label}</span>
                            </div>
                            <div className="text-slate-500 text-[11px] truncate">
                              {rule.verbalInstruction}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-semibold text-slate-900">
                              {hasVal ? formatCustomMetaValue(val) : 'kolejny skan'}
                            </span>
                            {rule.regionHint && (
                              <button
                                type="button"
                                title="Wskaż zapisany obszar na kartce"
                                onClick={() =>
                                  onHighlightRegion({
                                    bbox: rule.regionHint!,
                                    label: rule.label,
                                    found: val !== false,
                                  })
                                }
                                className="p-1 text-slate-500 hover:text-violet-700 border border-slate-200 rounded"
                              >
                                <Crosshair className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Usuń regułę ze wzorca"
                              onClick={() => onRemoveCustomRuleFromTemplate(rule.fieldKey)}
                              className="p-1 text-slate-400 hover:text-red-600 border border-slate-200 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <ContractorJsonPanel
              embedded
              template={template}
              document={doc}
              mathReport={mathReport}
              savedTemplates={savedTemplates}
              matchedExistingId={matchedExistingId}
              isSaving={isSavingTemplate}
              isSignedIn={isSignedIn}
              onSaveTemplate={onSaveTemplate}
            />
          </div>
        );

      case 'magnifier':
        return (
          <AiMagnifierPanel
            embedded
            filePayload={filePayload}
            document={doc}
            template={template}
            bookmarks={visualBookmarks}
            onHighlightRegion={onHighlightRegion}
            onAddCustomRuleToTemplate={onAddCustomRuleToTemplate}
            onRemoveCustomRuleFromTemplate={onRemoveCustomRuleFromTemplate}
            onApplyClassification={onApplyClassification}
            onOpenMetadataTab={() => onSelectFiszka('parties')}
            onOpenFullLoupeModal={onOpenFullLoupeModal}
          />
        );

      case 'trace':
      default:
        return (
          <AgentTracePanel
            embedded
            trace={agentTrace}
            pipelineState={pipelineState}
            modelStrategy={modelStrategyUsed}
            totalDurationMs={totalDurationMs}
          />
        );

      case 'markdown': {
        const showJson = rawViewFormat === 'json' && Boolean(doclingLayoutJson);
        const activeRawContent = showJson ? doclingLayoutJson : doclingMarkdown;
        return (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>
                  Odczyt z <strong>Document AI</strong> ({activeRawContent.length.toLocaleString('pl-PL')} znaków, bez pól image/base64)
                </span>
                {doclingLayoutJson && (
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setRawViewFormat('md')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                        !showJson
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Markdown (.md)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRawViewFormat('json')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                        showJson
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      JSON bloków
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(activeRawContent).then(() => {
                      setCopiedMd(true);
                      setTimeout(() => setCopiedMd(false), 2000);
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {copiedMd ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Skopiowano
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {showJson ? 'Kopiuj JSON' : 'Kopiuj Markdown'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const safeName = (doc.documentNumber || 'dokument')
                      .replace(/[^a-zA-Z0-9_-]+/g, '_')
                      .slice(0, 80);
                    const blob = new Blob([doclingMarkdown], {
                      type: 'text/markdown;charset=utf-8',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = window.document.createElement('a');
                    a.href = url;
                    a.download = `${safeName}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Pobierz .md
                </button>
                {doclingLayoutJson && (
                  <button
                    type="button"
                    onClick={() => {
                      const safeName = (doc.documentNumber || 'dokument')
                        .replace(/[^a-zA-Z0-9_-]+/g, '_')
                        .slice(0, 80);
                      const blob = new Blob([doclingLayoutJson], {
                        type: 'application/json;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = window.document.createElement('a');
                      a.href = url;
                      a.download = `${safeName}_documentai.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-900 text-xs font-medium text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Pobierz .json
                  </button>
                )}
              </div>
            </div>
            <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-mono whitespace-pre-wrap break-words max-h-[65vh] overflow-y-auto leading-relaxed">
              {activeRawContent}
            </pre>
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-2.5">
      {doc.siteMatch && doc.siteMatch.status !== 'REJECTED' && (
        <SiteMatchBanner
          siteMatch={doc.siteMatch}
          constructionSites={constructionSites}
          onConfirmExistingSite={onConfirmSiteMatch}
          onCreateSiteFromClue={onCreateSiteFromClue}
          onRejectSiteMatch={onRejectSiteMatch}
          onHighlightBbox={(bbox, label) =>
            onHighlightRegion({ bbox, label, found: true })
          }
          onOpenSitesManager={onOpenSitesManager}
        />
      )}

      {(decisionSummary.hasMathIssue || decisionSummary.mathAcceptedByBiuro) && (
        <DocumentDecisionCard
          decision={decisionSummary}
          compact
          canApprove={canApproveCorrections}
          onApproveMathAsIs={
            onSaveAndApproveCorrection
              ? (note) => onSaveAndApproveCorrection(note)
              : undefined
          }
          onEditLineItem={(lineNo) => {
            onSelectFiszka('items');
            if (lineNo !== null) onSelectLine(lineNo);
          }}
          onSendToAccountingReview={
            canSendToAccountingReview && onSendToAccountingReview
              ? (reason) => onSendToAccountingReview(reason)
              : undefined
          }
        />
      )}

      <div
        data-testid="fiszka-workspace"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs"
      >
        <div className={`h-1 w-full ${activeMeta.topBarClass}`} />

        {/* Unified calm horizontal tab bar (same style as document modal, no side clipping) */}
        <div className="px-3 pt-2 bg-slate-50/80 border-b border-slate-200 flex items-end justify-between gap-2">
          <div
            role="tablist"
            aria-label="Fiszki dokumentu"
            className="flex items-center gap-1 overflow-x-auto min-w-0 -mb-px"
          >
            {fiszki.map((tab) => {
              const isActive = tab.id === activeFiszka;
              const TabIcon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectFiszka(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-t-md border-x border-t transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 border-slate-200 border-b-white'
                      : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${tab.inactiveDotClass}`}
                  />
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  <span className="font-mono text-[10px] font-medium text-slate-500">
                    {tab.shortHint}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleExpand}
            className="hidden xl:inline-flex items-center gap-1.5 mb-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Widok obok kartki
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Poszerz panel
              </>
            )}
          </button>
        </div>

        {/* Rendered Active Fiszka Body */}
        <div role="tabpanel" aria-label={`Fiszka: ${activeMeta.label}`}>
          {renderActiveFiszkaPanel(activeMeta.id)}
        </div>
      </div>
    </div>
  );
}
