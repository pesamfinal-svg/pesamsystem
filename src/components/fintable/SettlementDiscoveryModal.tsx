'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Layers,
  Link2,
  Loader2,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import {
  buildFallbackDiscoveryPlan,
  getEffectiveSchemaStreams,
  runDeterministicSettlement,
  type SupplierDocumentLandscape,
} from '@/lib/fintable/settlementEngine';
import type {
  ContractorTemplate,
  IncomingDocumentRecord,
  SettlementSchema,
  SettlementStreamKind,
  SettlementWizardQuestion,
} from '@/lib/fintable/types';

interface SettlementDiscoveryModalProps {
  open: boolean;
  mode: 'DESIGN_SCHEMA' | 'EXTEND_NEW_STREAM';
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  commercialDocs: IncomingDocumentRecord[];
  contractDocs: ContextDocumentRecord[];
  supplierTemplates: ContractorTemplate[];
  landscape: SupplierDocumentLandscape;
  existingSchema: SettlementSchema | null;
  getAuthToken: () => Promise<string | null>;
  onSaveSchemaAndRun: (schema: SettlementSchema) => void;
  onClose: () => void;
}

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function streamKindBadge(kind: SettlementStreamKind): { label: string; cls: string } {
  switch (kind) {
    case 'WZ_DELIVERY':
      return { label: 'WZ ↔ FV', cls: 'bg-blue-100 text-blue-900 border-blue-200' };
    case 'COMMERCIAL_POOL':
      return { label: 'Rezerwacja / Inny ↔ FV', cls: 'bg-purple-100 text-purple-900 border-purple-200' };
    case 'CONTRACT_SERVICE':
      return { label: 'Umowa ↔ FV', cls: 'bg-amber-100 text-amber-900 border-amber-200' };
  }
}

export function SettlementDiscoveryModal({
  open,
  mode,
  siteName,
  supplierNip,
  supplierName,
  invoices,
  wzDocs,
  commercialDocs,
  contractDocs,
  supplierTemplates,
  landscape,
  existingSchema,
  getAuthToken,
  onSaveSchemaAndRun,
  onClose,
}: SettlementDiscoveryModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const initialFallback = useMemo(
    () =>
      buildFallbackDiscoveryPlan({
        siteName,
        supplierNip,
        supplierName,
        landscape,
        existingSchema,
      }),
    [siteName, supplierNip, supplierName, landscape, existingSchema]
  );

  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiModelUsed, setAiModelUsed] = useState<string | null>(null);
  const [landscapeSummaryPl, setLandscapeSummaryPl] = useState<string>(landscape.summaryPl);
  const [aiReplyPl, setAiReplyPl] = useState<string>(initialFallback.replyPl);
  const [questions, setQuestions] = useState<SettlementWizardQuestion[]>(
    initialFallback.wizardQuestions
  );
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const q of initialFallback.wizardQuestions) {
      const rec = q.options.find((o) => o.recommended) ?? q.options[0];
      if (rec) init[q.id] = rec.value;
    }
    return init;
  });
  const [customNote, setCustomNote] = useState('');
  const [aiProposedSchema, setAiProposedSchema] = useState<SettlementSchema>(
    initialFallback.proposedSchema
  );

  const prefetchedKeyRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);

  const callArchitectApi = async (noteOverride?: string, answersOverride?: Record<string, string>) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 35_000);
    setIsLoadingAi(true);
    setAiError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/compile-settlement-schema', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mode,
          siteName,
          supplierNip,
          supplierName,
          userPrompt: (noteOverride ?? customNote).trim(),
          invoices,
          wzDocs,
          commercialDocs,
          contractDocs,
          supplierTemplates,
          wizardAnswers: answersOverride ?? answers,
          existingSchema,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        modelUsed?: string;
        landscapeSummaryPl?: string;
        replyPl?: string;
        wizardQuestions?: SettlementWizardQuestion[];
        proposedSchema?: SettlementSchema;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Błąd serwera (${res.status}).`);
      }
      if (json.modelUsed) setAiModelUsed(json.modelUsed);
      if (json.landscapeSummaryPl) setLandscapeSummaryPl(json.landscapeSummaryPl);
      if (json.replyPl) setAiReplyPl(json.replyPl);
      if (Array.isArray(json.wizardQuestions) && json.wizardQuestions.length > 0) {
        setQuestions(json.wizardQuestions);
        setAnswers((prev) => {
          const next = { ...prev };
          for (const q of json.wizardQuestions!) {
            if (!next[q.id]) {
              const rec = q.options.find((o) => o.recommended) ?? q.options[0];
              if (rec) next[q.id] = rec.value;
            }
          }
          return next;
        });
      }
      if (json.proposedSchema) {
        setAiProposedSchema(json.proposedSchema);
      }
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setAiError(
        isAbort
          ? 'Analiza AI przekroczyła limit czasu (35 s) — użyto analizy lokalnej JS. Możesz kliknąć „Przeanalizuj z AI” ponownie.'
          : err instanceof Error
            ? `Użyto analizy lokalnej JS (${err.message}).`
            : 'Model AI chwilowo niedostępny — użyto analizy lokalnej JS.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoadingAi(false);
    }
  };

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      setIsLoadingAi(false);
      return;
    }
    const key = `${mode}::${siteName}::${supplierNip}::${existingSchema?.version ?? 0}::${invoices.length}::${wzDocs.length}::${commercialDocs.length}::${contractDocs.length}`;
    if (prefetchedKeyRef.current === key) return;
    prefetchedKeyRef.current = key;
    setStep(1);
    setAiProposedSchema(initialFallback.proposedSchema);
    setQuestions(initialFallback.wizardQuestions);
    setLandscapeSummaryPl(landscape.summaryPl);
    setAiReplyPl(initialFallback.replyPl);
    setAiError(null);
    // Nie uruchamiaj automatycznie ciężkiej analizy AI, jeśli firma ma już zapisany schemat —
    // użytkownik widzi zapisany schemat od razu i może ręcznie kliknąć „Przeanalizuj z AI”.
    if (!existingSchema) {
      void callArchitectApi('', answers);
    } else {
      setIsLoadingAi(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, siteName, supplierNip, existingSchema?.version]);

  // Apply user's Step 2 choices deterministically onto candidate schema for Step 3 live preview
  const effectiveCandidateSchema = useMemo<SettlementSchema>(() => {
    const base = aiProposedSchema ?? initialFallback.proposedSchema;
    const streams = getEffectiveSchemaStreams(base).map((st) => {
      let nextLinking = st.linkingMode;
      let nextPrice = st.pricePolicyMode;
      let nextPartial = st.allowPartialConsumption;
      let nextReqProto = st.requireSignedProtocol;

      if (answers.commercial_linking === 'CASCADE_VIA_WZ' && st.kind === 'COMMERCIAL_POOL') {
        nextLinking = 'CASCADE_VIA_WZ';
      } else if (answers.commercial_linking === 'DIRECT_POOL' && st.kind === 'COMMERCIAL_POOL') {
        nextLinking = 'BY_SITE_POOL';
      }
      if (answers.price_policy === 'STRICT_1_TO_1') nextPrice = 'STRICT_1_TO_1';
      else if (answers.price_policy === 'ALLOW_VARIANCE_PCT') nextPrice = 'ALLOW_VARIANCE_PCT';
      else if (answers.price_policy === 'WZ_CAN_BE_HIGHER') nextPrice = 'BASE_CAN_BE_HIGHER';

      if (answers.partial_consumption === 'FULL_ONLY') nextPartial = false;
      else if (answers.partial_consumption === 'ALLOW_PARTIAL') nextPartial = true;

      if (st.kind === 'CONTRACT_SERVICE') {
        if (answers.require_protocol === 'NO_PROTOCOL') nextReqProto = false;
        else if (answers.require_protocol === 'REQUIRE_PROTOCOL') nextReqProto = true;
      }

      return {
        ...st,
        linkingMode: nextLinking,
        pricePolicyMode: nextPrice,
        allowPartialConsumption: nextPartial,
        ...(nextReqProto !== undefined ? { requireSignedProtocol: nextReqProto } : {}),
      };
    });

    // Guarantee newly detected streams from landscape are preserved when in EXTEND_NEW_STREAM or first time
    const existingKinds = new Set(streams.map((s) => s.kind));
    const fallbackStreams = getEffectiveSchemaStreams(initialFallback.proposedSchema);
    for (const fs of fallbackStreams) {
      if (!existingKinds.has(fs.kind)) {
        streams.push(fs);
      }
    }

    const mappedPriceMode: SettlementSchema['pricePolicy']['mode'] =
      answers.price_policy === 'STRICT_1_TO_1'
        ? 'STRICT_1_TO_1'
        : answers.price_policy === 'ALLOW_VARIANCE_PCT'
          ? 'ALLOW_VARIANCE_PCT'
          : answers.price_policy === 'WZ_CAN_BE_HIGHER'
            ? 'WZ_CAN_BE_HIGHER'
            : base.pricePolicy.mode;

    return {
      ...base,
      version: existingSchema ? existingSchema.version + 1 : base.version || 1,
      pricePolicy: {
        ...base.pricePolicy,
        mode: mappedPriceMode,
      },
      completenessPolicy: {
        ...base.completenessPolicy,
        allowPartialWzSettlement:
          answers.partial_consumption === 'FULL_ONLY'
            ? false
            : answers.partial_consumption === 'ALLOW_PARTIAL'
              ? true
              : base.completenessPolicy.allowPartialWzSettlement,
      },
      verbalGuidelines: customNote.trim()
        ? `${base.verbalGuidelines} Uwaga użytkownika: ${customNote.trim()}`
        : base.verbalGuidelines,
      streams,
    };
  }, [aiProposedSchema, initialFallback, answers, customNote, existingSchema]);

  const dryRunResult = useMemo(
    () =>
      runDeterministicSettlement({
        siteName,
        supplierNip,
        supplierName,
        invoices,
        wzDocs,
        commercialDocs,
        contractDocs,
        supplierTemplates,
        schema: effectiveCandidateSchema,
        executorModel: 'Symulacja Kreatora (0 zł)',
      }),
    [
      siteName,
      supplierNip,
      supplierName,
      invoices,
      wzDocs,
      commercialDocs,
      contractDocs,
      supplierTemplates,
      effectiveCandidateSchema,
    ]
  );

  if (!open) return null;

  const existingStreamKinds = new Set<SettlementStreamKind>(
    existingSchema ? getEffectiveSchemaStreams(existingSchema).map((s) => s.kind) : []
  );

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-5 py-3.5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  mode === 'EXTEND_NEW_STREAM' && landscape.unhandledCandidateStreams.length > 0
                    ? 'bg-amber-400 text-slate-950'
                    : existingSchema
                      ? 'bg-emerald-500 text-white'
                      : 'bg-purple-500 text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                {mode === 'EXTEND_NEW_STREAM' && landscape.unhandledCandidateStreams.length > 0
                  ? `Nowy typ dokumentów — dopisz ścieżkę (v${existingSchema?.version ?? 1} → v${(existingSchema?.version ?? 1) + 1})`
                  : existingSchema
                    ? `Zapisany schemat rozliczeń (v${existingSchema.version})`
                    : 'Kreator 1. schematu rozliczeń'}
              </span>
              {aiModelUsed && (
                <span className="text-[10px] font-mono text-slate-300">({aiModelUsed})</span>
              )}
            </div>
            <h3 className="text-sm font-black truncate">
              {supplierName} · Budowa: {siteName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* 3-Step progress bar */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2 overflow-x-auto shrink-0">
          {(
            [
              { n: 1, label: '1. Co znalazłem na budowie' },
              { n: 2, label: '2. Zasady rozliczania (AI)' },
              { n: 3, label: '3. Próbne spięcie i zapis' },
            ] as const
          ).map((item) => {
            const active = step === item.n;
            const done = step > item.n;
            return (
              <button
                key={item.n}
                type="button"
                onClick={() => setStep(item.n)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : done
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-white border border-slate-200 text-slate-500'
                }`}
              >
                {done && <Check className="w-3.5 h-3.5" />}
                {item.label}
              </button>
            );
          })}
          {isLoadingAi ? (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 shrink-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              AI analizuje strukturę…
            </span>
          ) : existingSchema ? (
            <button
              type="button"
              onClick={() => void callArchitectApi('', answers)}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 text-[11px] font-bold cursor-pointer shrink-0"
              title="Uruchom ponownie analizę struktury przez AI"
            >
              <Sparkles className="w-3 h-3" />
              Przeanalizuj z AI
            </button>
          ) : null}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {aiError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {/* STEP 1: LANDSCAPE */}
          {step === 1 && (
            <div className="space-y-4">
              {existingSchema && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold">
                      ✓ Zapisany schemat rozliczeń: {existingSchema.schemaName} (v{existingSchema.version})
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 font-semibold text-emerald-900">
                        {existingSchema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
                          ? 'Łączenie: po nr WZ z FV'
                          : existingSchema.documentLinking === 'HYBRID'
                            ? 'Łączenie: nr WZ + pula budowy'
                            : 'Łączenie: pula budowy'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 font-semibold text-emerald-900">
                        {existingSchema.pricePolicy.mode === 'STRICT_1_TO_1'
                          ? 'Ceny: 1:1'
                          : existingSchema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
                            ? `Ceny: tolerancja ${existingSchema.pricePolicy.maxVariancePct ?? 5}%`
                            : 'Ceny: rabat OK, drożej = alert'}
                      </span>
                      {(existingSchema.streams ?? [])
                        .filter((st) => st.enabled !== false)
                        .map((st) => (
                          <span
                            key={st.id}
                            className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold"
                          >
                            {st.label}
                          </span>
                        ))}
                    </div>
                  </div>
                  {(existingSchema.verbalGuidelines || existingSchema.aiRationale) && (
                    <p className="text-[11px] text-emerald-900 leading-relaxed">
                      {existingSchema.verbalGuidelines || existingSchema.aiRationale}
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-950 flex items-start gap-2.5">
                <Bot className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">Podsumowanie struktury na budowie</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed">{landscapeSummaryPl}</p>
                </div>
              </div>

              {/* 4 inventory tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3">
                  <div className="text-[10px] font-bold uppercase text-orange-800 flex items-center gap-1">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Faktury
                  </div>
                  <div className="text-xl font-black text-orange-950 mt-1">
                    {landscape.counts.invoices}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
                  <div className="text-[10px] font-bold uppercase text-blue-800 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    Dokumenty WZ
                  </div>
                  <div className="text-xl font-black text-blue-950 mt-1">
                    {landscape.counts.wz}
                  </div>
                </div>
                <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
                  <div className="text-[10px] font-bold uppercase text-purple-800 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    Rezerwacje / Inne
                  </div>
                  <div className="text-xl font-black text-purple-950 mt-1">
                    {landscape.counts.commercial}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <div className="text-[10px] font-bold uppercase text-amber-800 flex items-center gap-1">
                    <ScrollText className="w-3.5 h-3.5" />
                    Umowy / Protokoły
                  </div>
                  <div className="text-xl font-black text-amber-950 mt-1">
                    {landscape.counts.contracts}
                  </div>
                </div>
              </div>

              {/* Detected pair previews — grouped per (streamKind, invoiceId) so N WZ sum accurately against 1 FV */}
              <div className="space-y-2">
                {(() => {
                  const groupsMap = new Map<
                    string,
                    {
                      key: string;
                      streamKind: (typeof landscape.detectedPairPreviews)[number]['streamKind'];
                      invoiceNumber: string;
                      invoiceNetTotal: number | null;
                      invoiceQty: number | null;
                      unit: string;
                      sampleProductName: string;
                      items: typeof landscape.detectedPairPreviews;
                    }
                  >();
                  for (const pair of landscape.detectedPairPreviews) {
                    const gKey = `${pair.streamKind}::${pair.invoiceId}`;
                    const existing = groupsMap.get(gKey);
                    if (existing) {
                      existing.items.push(pair);
                    } else {
                      groupsMap.set(gKey, {
                        key: gKey,
                        streamKind: pair.streamKind,
                        invoiceNumber: pair.invoiceNumber,
                        invoiceNetTotal: pair.invoiceNetTotal,
                        invoiceQty: pair.invoiceQty,
                        unit: pair.unit,
                        sampleProductName: pair.sampleProductName,
                        items: [pair],
                      });
                    }
                  }
                  const groups = Array.from(groupsMap.values());

                  return (
                    <>
                      <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Link2 className="w-4 h-4 text-emerald-600" />
                        Wykryte powiązania pozycji i kwot ({landscape.detectedPairPreviews.length} dok. w {groups.length}{' '}
                        {groups.length === 1 ? 'pakiecie' : 'pakietach'})
                      </h4>
                      {groups.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-[11px] text-slate-600">
                          Nie znalazłem jeszcze bezpośrednich par po nazwie/ilości — przejdź do kroku 2,
                          aby wskazać zasady parowania dla tego dostawcy.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {groups.map((grp) => {
                            const badge = streamKindBadge(grp.streamKind);
                            const sumBaseNet = Math.round(
                              grp.items.reduce((acc, p) => acc + (p.baseNetTotal ?? 0), 0) * 100
                            ) / 100;
                            const hasAllBaseNet = grp.items.every((p) => p.baseNetTotal !== null);
                            const sumBaseQty = Math.round(
                              grp.items.reduce((acc, p) => acc + (p.baseQty ?? 0), 0) * 1000
                            ) / 1000;
                            const diffNet =
                              hasAllBaseNet && grp.invoiceNetTotal !== null
                                ? Math.round((sumBaseNet - grp.invoiceNetTotal) * 100) / 100
                                : null;
                            const isDiscount = diffNet !== null && diffNet > 0.05;
                            const isPartial =
                              grp.invoiceQty !== null && sumBaseQty > 0 && sumBaseQty < grp.invoiceQty - 0.01;

                            return (
                              <div
                                key={grp.key}
                                className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 font-mono font-bold text-slate-900 text-[11px]">
                                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-900 border border-orange-200">
                                      FV: {grp.invoiceNumber}
                                    </span>
                                    <span className="text-emerald-700 font-black">↔</span>
                                    <span className="px-2 py-0.5 rounded bg-white text-slate-900 border border-slate-300">
                                      {grp.items.length === 1
                                        ? `${grp.items[0].baseDocRoleLabel}: ${grp.items[0].baseDocNumber}`
                                        : `${grp.items.length} × ${grp.items[0].baseDocRoleLabel}`}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                </div>

                                <div className="text-[11px] text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span>
                                    Pozycja: <strong>{grp.sampleProductName}</strong> (
                                    {grp.invoiceQty} {grp.unit} ↔ łącznie {sumBaseQty} {grp.unit})
                                  </span>
                                  {hasAllBaseNet && grp.invoiceNetTotal !== null && (
                                    <span className="font-mono">
                                      {fmtPln(sumBaseNet)} → {fmtPln(grp.invoiceNetTotal)}
                                      {!isPartial && diffNet !== null && Math.abs(diffNet) > 0.05 && (
                                        <strong
                                          className={
                                            isDiscount
                                              ? ' text-emerald-700 ml-1'
                                              : ' text-rose-700 ml-1'
                                          }
                                        >
                                          (
                                          {isDiscount
                                            ? `Rabat ${fmtPln(diffNet)}`
                                            : `Dopłata +${fmtPln(Math.abs(diffNet))}`}
                                          )
                                        </strong>
                                      )}
                                      {isPartial && (
                                        <strong className="text-amber-700 ml-1 font-sans">
                                          (częściowe pokrycie: brakuje{' '}
                                          {Math.round(((grp.invoiceQty ?? 0) - sumBaseQty) * 1000) / 1000}{' '}
                                          {grp.unit})
                                        </strong>
                                      )}
                                    </span>
                                  )}
                                </div>

                                {grp.items.length > 1 && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {grp.items.map((p) => (
                                      <span
                                        key={p.id}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-700"
                                      >
                                        <span className="font-bold">{p.baseDocNumber}</span>
                                        <span className="text-slate-500">
                                          · {p.baseQty} {p.unit}
                                          {p.baseNetTotal !== null ? ` · ${fmtPln(p.baseNetTotal)}` : ''}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Templates & Contracts overview */}
              {(landscape.templatesOverview.length > 0 ||
                landscape.contractsOverview.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {landscape.templatesOverview.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px]">
                        <FileJson className="w-3.5 h-3.5 text-indigo-600" />
                        Pobrane wzorce JSON (contractorTemplates)
                      </div>
                      <ul className="space-y-1">
                        {landscape.templatesOverview.map((t) => (
                          <li
                            key={t.templateId}
                            className="text-[11px] text-slate-700 bg-white rounded-lg border border-slate-200 px-2.5 py-1.5"
                          >
                            <div className="font-bold text-slate-900">
                              {t.inferredRoleLabel}{' '}
                              <span className="text-[10px] font-mono text-slate-500">
                                ({t.documentType})
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              Kolumny: {t.columnHeaders.join(', ') || '—'}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {landscape.contractsOverview.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px]">
                        <ScrollText className="w-3.5 h-3.5 text-amber-600" />
                        Pobrane umowy i protokoły wykonawcy
                      </div>
                      <ul className="space-y-1">
                        {landscape.contractsOverview.map((c) => (
                          <li
                            key={c.documentId}
                            className="text-[11px] text-slate-700 bg-white rounded-lg border border-slate-200 px-2.5 py-1.5"
                          >
                            <div className="font-bold text-slate-900">
                              {c.typ} · <span className="font-mono">{c.numer}</span>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Model: {c.modelRozliczenia}
                              {c.limitKwotyNetto !== null
                                ? ` · Limit: ${fmtPln(c.limitKwotyNetto)}`
                                : ''}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: AI QUESTIONS */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-purple-200 bg-purple-50/60 px-4 py-2.5 text-[11px] text-purple-950 flex items-start gap-2">
                <Bot className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                <span>{aiReplyPl}</span>
              </div>

              <div className="space-y-3">
                {questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                  >
                    <div className="space-y-0.5">
                      <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center">
                          {qIdx + 1}
                        </span>
                        {q.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 pl-6">{q.explanationPl}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                      {q.options.map((opt) => {
                        const active = answers[q.id] === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: opt.value }))
                            }
                            className={`text-left px-3 py-2 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                              active
                                ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-500 text-indigo-950 font-bold'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <span className="text-[11px]">{opt.label}</span>
                            {opt.recommended && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold shrink-0">
                                Polecane
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  Dodatkowa zasada własnymi słowami (opcjonalnie):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Np. „Rezerwacja jest ceną maksymalną, FV może być tańsza”…"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={isLoadingAi}
                    onClick={() => void callArchitectApi(customNote, answers)}
                    className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {isLoadingAi && <Loader2 className="w-3 h-3 animate-spin" />}
                    Przelicz z AI
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: LIVE DRY-RUN PREVIEW */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">
                    Spięte pozycje
                  </div>
                  <div className="text-xl font-black text-emerald-950 mt-0.5">
                    {dryRunResult.summary.matchedLinesCount}/{dryRunResult.lineMatches.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-600">
                    Kwota faktur
                  </div>
                  <div className="text-sm font-black font-mono text-slate-900 mt-1.5">
                    {fmtPln(dryRunResult.summary.totalInvoiceNet)}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-blue-800">
                    Podpięte bazowe
                  </div>
                  <div className="text-sm font-black font-mono text-blue-950 mt-1.5">
                    {fmtPln(dryRunResult.summary.totalWzMatchedNet)}
                  </div>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-teal-800">
                    Rabat / różnica
                  </div>
                  <div className="text-sm font-black font-mono text-teal-950 mt-1.5">
                    {fmtPln(dryRunResult.summary.totalDiscountSavedNet)}
                  </div>
                </div>
              </div>

              {/* Streams saved in schema */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <div className="text-[11px] font-extrabold text-slate-900">
                  Aktywne ścieżki w schemacie v{effectiveCandidateSchema.version} wykonawcy{' '}
                  {supplierName}:
                </div>
                <div className="flex flex-wrap gap-2">
                  {getEffectiveSchemaStreams(effectiveCandidateSchema).map((st) => {
                    const isNew =
                      mode === 'EXTEND_NEW_STREAM' && !existingStreamKinds.has(st.kind);
                    const badge = streamKindBadge(st.kind);
                    return (
                      <div
                        key={st.id}
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${badge.cls}`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{st.label}</span>
                        {isNew && (
                          <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black">
                            NOWA ŚCIEŻKA
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preview matched lines */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-600 font-bold">
                    <tr>
                      <th className="p-2">Pozycja faktury</th>
                      <th className="p-2">Dopasowany dokument bazowy</th>
                      <th className="p-2 text-right">FV netto</th>
                      <th className="p-2">Wynik</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dryRunResult.lineMatches.slice(0, 10).map((m) => (
                      <tr key={m.id}>
                        <td className="p-2 font-semibold text-slate-900">{m.invoiceProductName}</td>
                        <td className="p-2 text-slate-700 font-mono text-[10px]">
                          {m.wzSources.length > 0
                            ? m.wzSources
                                .map((s) => `${s.sourceRoleLabel || 'WZ'}: ${s.wzNumber}`)
                                .join(', ')
                            : 'Brak pokrycia'}
                        </td>
                        <td className="p-2 text-right font-mono">{fmtPln(m.invoiceNetValue)}</td>
                        <td className="p-2 text-[10px]">
                          {m.status === 'MATCHED_OK'
                            ? '✅ Zgodne 1:1'
                            : m.status === 'MATCHED_WITH_DISCOUNT'
                              ? `🏷️ Rabat ${fmtPln(m.discountNetPln)}`
                              : m.status === 'TRANSPORT_OR_PALLET'
                                ? '🚚 Transport'
                                : m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE'
                                  ? '🚨 Drożej na FV'
                                  : '❌ Niesparowane'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                ← Wstecz
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
            >
              Później
            </button>
          </div>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold cursor-pointer"
            >
              <span>
                {step === 1
                  ? 'Dalej: Ustal zasady rozliczania'
                  : 'Dalej: Zobacz próbne spięcie'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSaveSchemaAndRun(effectiveCandidateSchema)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>
                {mode === 'EXTEND_NEW_STREAM'
                  ? `Dopisz ścieżkę (v${effectiveCandidateSchema.version}) i sparuj na Stole`
                  : `Zapisz schemat (v${effectiveCandidateSchema.version}) i sparuj na Stole`}
              </span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
