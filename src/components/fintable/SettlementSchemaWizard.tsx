'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Link2,
  Loader2,
  Scale,
  Send,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {
  buildDefaultPresetSchema,
  normalizeSettlementText,
  probeSupplierSettlementSample,
} from '@/lib/fintable/settlementEngine';
import type {
  IncomingDocumentRecord,
  SettlementChatMessage,
  SettlementLearnedAlias,
  SettlementSchema,
} from '@/lib/fintable/types';

interface SettlementSchemaWizardProps {
  siteName: string;
  supplierName: string;
  supplierNip: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  existingSchema?: SettlementSchema | null;
  driftReasonPl?: string | null;
  isConsultingAi: boolean;
  chatMessages: SettlementChatMessage[];
  draftSchema: SettlementSchema | null;
  onAskAi: (promptText: string) => void;
  onSaveSchemaAndRun: (schema: SettlementSchema) => void;
  onDismissDraft?: () => void;
  onCancel?: () => void;
}

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function SettlementSchemaWizard({
  siteName,
  supplierName,
  supplierNip,
  invoices,
  wzDocs,
  existingSchema = null,
  driftReasonPl = null,
  isConsultingAi,
  chatMessages,
  draftSchema,
  onAskAi,
  onSaveSchemaAndRun,
  onDismissDraft,
  onCancel,
}: SettlementSchemaWizardProps) {
  const probe = useMemo(
    () => probeSupplierSettlementSample(invoices, wzDocs),
    [invoices, wzDocs]
  );

  const [documentLinking, setDocumentLinking] = useState<
    'BY_EXPLICIT_WZ_NUMBERS' | 'BY_SITE_POOL' | 'HYBRID'
  >(existingSchema?.documentLinking ?? probe.suggestedLinking);

  const [priceMode, setPriceMode] = useState<
    'WZ_CAN_BE_HIGHER' | 'STRICT_1_TO_1' | 'ALLOW_VARIANCE_PCT'
  >(existingSchema?.pricePolicy.mode ?? 'WZ_CAN_BE_HIGHER');

  const [separateTransport, setSeparateTransport] = useState<boolean>(
    existingSchema?.completenessPolicy.separateTransportAndPallets ?? true
  );

  const [confirmedAliasIds, setConfirmedAliasIds] = useState<Record<string, boolean>>({});
  const [aiNote, setAiNote] = useState('');
  const [showAiPanel, setShowAiPanel] = useState(
    Boolean(driftReasonPl) || chatMessages.length > 0 || Boolean(draftSchema)
  );

  const toggleAlias = (id: string) => {
    setConfirmedAliasIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleBuildAndSave = () => {
    const base =
      existingSchema ??
      buildDefaultPresetSchema({
        supplierNip,
        supplierName,
        preset:
          documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
            ? 'CMB_EXPLICIT_WZ'
            : 'OGRODNIK_SITE_POOL',
      });

    const newAliases: SettlementLearnedAlias[] = [];
    const nowIso = new Date().toISOString();
    const existingKeys = new Set(
      (existingSchema?.learnedItemAliases ?? []).map(
        (a) => `${a.wzNameNormalized}::${a.invoiceNameNormalized}`
      )
    );

    for (const cand of probe.ambiguousAliasCandidates) {
      if (!confirmedAliasIds[cand.id]) continue;
      const wzNorm = normalizeSettlementText(cand.wzProductName);
      const invNorm = normalizeSettlementText(cand.invoiceProductName);
      const key = `${wzNorm}::${invNorm}`;
      if (!wzNorm || !invNorm || existingKeys.has(key)) continue;
      existingKeys.add(key);
      newAliases.push({
        wzNameNormalized: wzNorm,
        invoiceNameNormalized: invNorm,
        wzSample: cand.wzProductName,
        invoiceSample: cand.invoiceProductName,
        createdAtIso: nowIso,
      });
    }

    const linkingLabel =
      documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
        ? 'po numerach WZ z faktury'
        : documentLinking === 'HYBRID'
          ? 'hybrydowo (numery WZ + pula budowy)'
          : 'z puli otwartych WZ na budowie';
    const priceLabel =
      priceMode === 'WZ_CAN_BE_HIGHER'
        ? 'cena na WZ może być wyższa niż na FV (rabat = OK, drożej na FV = alert)'
        : priceMode === 'STRICT_1_TO_1'
          ? 'ceny na WZ i FV muszą być zgodne 1:1'
          : 'dopuszczalne niewielkie wahanie ceny (%)';

    const guidelines = [
      `Łączenie dokumentów: ${linkingLabel}.`,
      `Polityka cen: ${priceLabel}.`,
      separateTransport
        ? 'Transport, HDS i palety bez WZ wydzielaj jako osobny wiersz (bez błędu braku WZ).'
        : 'Wymagaj pokrycia na WZ także dla pozycji transportowych.',
      aiNote.trim() ? `Uwaga użytkownika: ${aiNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const schema: SettlementSchema = {
      ...base,
      id: existingSchema?.id || `schema_${(supplierNip || 'supplier').replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`,
      supplierNip,
      supplierName,
      scope: 'SUPPLIER_GLOBAL',
      schemaName: `${supplierName} — ${
        documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'Numery WZ'
          : documentLinking === 'HYBRID'
            ? 'Hybryda'
            : 'Pula budowy'
      }`,
      verbalGuidelines: guidelines,
      version: existingSchema ? existingSchema.version + 1 : 1,
      createdAtIso: existingSchema?.createdAtIso ?? nowIso,
      updatedAtIso: nowIso,
      createdByModel: existingSchema?.createdByModel || 'human-in-the-loop-wizard',
      documentLinking,
      pricePolicy: {
        ...base.pricePolicy,
        mode: priceMode,
        ...(priceMode === 'ALLOW_VARIANCE_PCT' ? { maxVariancePct: base.pricePolicy.maxVariancePct ?? 5 } : {}),
      },
      completenessPolicy: {
        ...base.completenessPolicy,
        separateTransportAndPallets: separateTransport,
      },
      learnedItemAliases: [...(existingSchema?.learnedItemAliases ?? []), ...newAliases],
    };

    onSaveSchemaAndRun(schema);
  };

  const priceSample = probe.priceDifferenceSamples[0] ?? null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              {existingSchema ? `Przebudowa schematu (v${existingSchema.version} → v${existingSchema.version + 1})` : 'Kreator 1. spięcia'}
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 truncate">
              {supplierName} · {siteName}
            </h3>
          </div>
          <p className="text-[11px] text-slate-500">
            Przeanalizowałem próbkę: <strong>{invoices.length} FV</strong> ({probe.totalInvoiceLines} poz.) i{' '}
            <strong>{wzDocs.length} WZ</strong> ({probe.totalWzLines} poz.) — znalazłem{' '}
            <strong>{probe.confidentPairsCount} pewnych par</strong>. Potwierdź 3 krótkie decyzje i przejdziemy na Stół Księgowej.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAiPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            Pomóż z AI
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 cursor-pointer"
              title="Anuluj"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Optional drift warning banner */}
      {driftReasonPl && (
        <div className="mx-5 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Wykryto zmianę u dostawcy:</strong> {driftReasonPl} Sprawdź kroki poniżej lub poproś AI o analizę nowych dokumentów.
          </div>
        </div>
      )}

      <div className="p-5 space-y-5 text-xs">
        {/* KROK 1: Łączenie dokumentów */}
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
                1
              </span>
              <Link2 className="w-3.5 h-3.5 text-blue-600" />
              Jak łączyć faktury z dokumentami WZ?
            </h4>
            <span className="text-[11px] text-slate-500">
              {probe.detectedWzRefsOnInvoices.length > 0
                ? `Wykryłem na FV numery WZ: ${probe.detectedWzRefsOnInvoices.slice(0, 3).join(', ')}`
                : 'Na próbce faktur nie widać jawnych numerów WZ'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'BY_SITE_POOL',
                  title: 'Z puli otwartych WZ budowy',
                  desc: 'Gdy faktura nie wymienia numerów WZ (np. typ Ogrodnik).',
                  badge: probe.suggestedLinking === 'BY_SITE_POOL' ? 'Sugerowane' : undefined,
                },
                {
                  id: 'BY_EXPLICIT_WZ_NUMBERS',
                  title: 'Po numerach WZ z faktury',
                  desc: 'Gdy faktura wypisuje dokładne numery WZ (np. typ CMB).',
                  badge: probe.suggestedLinking === 'BY_EXPLICIT_WZ_NUMBERS' ? 'Sugerowane' : undefined,
                },
                {
                  id: 'HYBRID',
                  title: 'Hybrydowo (oba sposoby)',
                  desc: 'Najpierw po numerze WZ, a resztę dopina z puli budowy.',
                },
              ] as const
            ).map((opt) => {
              const active = documentLinking === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDocumentLinking(opt.id)}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-900">{opt.title}</span>
                    {'badge' in opt && opt.badge && (
                      <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* KROK 2: Polityka cen i rabatów */}
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
                2
              </span>
              <Tag className="w-3.5 h-3.5 text-teal-600" />
              Jak traktować różnice cen między WZ a fakturą?
            </h4>
            {priceSample && (
              <span className="px-2 py-0.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-medium">
                Próbka: <strong>{priceSample.productName}</strong> — WZ {fmtPln(priceSample.wzPrice)} → FV{' '}
                {fmtPln(priceSample.fvPrice)} ({priceSample.cheaperOnInvoice ? `taniej o ${fmtPln(priceSample.diffPln)}` : `drożej o ${fmtPln(Math.abs(priceSample.diffPln))}`})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'WZ_CAN_BE_HIGHER',
                  title: 'Faktura może być tańsza (Rabat)',
                  desc: 'Niższa cena na FV = OK (liczy rabat). Droższa na FV = alert.',
                },
                {
                  id: 'STRICT_1_TO_1',
                  title: 'Ceny dokładnie 1:1',
                  desc: 'Każda różnica ceny między WZ a FV zgłasza uwagę.',
                },
                {
                  id: 'ALLOW_VARIANCE_PCT',
                  title: 'Tolerancja niewielkiej różnicy (%)',
                  desc: 'Dopuszczalne małe zaokrąglenia i wahania cennika.',
                },
              ] as const
            ).map((opt) => {
              const active = priceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPriceMode(opt.id)}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                    active
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 leading-snug">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* KROK 3: Wiedza człowieka na próbce (Aliasy + Transport) */}
        <section className="space-y-2.5">
          <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
            <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center font-mono">
              3
            </span>
            <Scale className="w-3.5 h-3.5 text-indigo-600" />
            Potwierdź szczegóły z dokumentów (wiedza człowieka)
          </h4>

          {probe.ambiguousAliasCandidates.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
              <div className="text-[11px] font-bold text-indigo-950">
                Czy poniższe pozycje to ten sam towar? (zaznaczone zapiszę jako alias — kolejnym razem sparują się za 0 zł):
              </div>
              <div className="space-y-1.5">
                {probe.ambiguousAliasCandidates.map((cand) => {
                  const checked = Boolean(confirmedAliasIds[cand.id]);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => toggleAlias(cand.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 transition cursor-pointer ${
                        checked
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0 flex-1 text-[11px]">
                        <span className="font-semibold">WZ:</span> {cand.wzProductName}{' '}
                        <span className="text-slate-400">({cand.wzUnit}, {fmtPln(cand.wzNet)})</span>
                        <span className="mx-1.5 text-indigo-500 font-bold">↔</span>
                        <span className="font-semibold">FV:</span> {cand.invoiceProductName}{' '}
                        <span className="text-slate-400">({cand.invoiceUnit}, {fmtPln(cand.invoiceNet)})</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${
                          checked
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        {checked ? 'Ten sam towar' : 'Połącz jako alias'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={separateTransport}
              onChange={(e) => setSeparateTransport(e.target.checked)}
              className="mt-0.5 accent-blue-600"
            />
            <div className="space-y-0.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-slate-500" />
                Wydzielaj transport, HDS i palety bez osobnej WZ (bez błędu braku WZ)
              </div>
              {probe.transportCandidates.length > 0 && (
                <div className="text-[11px] text-slate-500">
                  Wykryto na fakturze: {probe.transportCandidates.map((t) => t.productName).join(', ')}
                </div>
              )}
            </div>
          </label>

          {/* Optional AI Assistant drawer */}
          {showAiPanel && (
            <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-purple-950 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-purple-700" />
                  <span>Asystent AI (Gemini 4) — jeśli dostawca ma nietypowe zasady</span>
                </div>
                {isConsultingAi && (
                  <span className="text-[11px] font-semibold text-purple-700 flex items-center gap-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Analizuję...
                  </span>
                )}
              </div>

              {chatMessages.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg p-2.5 text-[11px] ${
                        msg.role === 'user'
                          ? 'bg-slate-900 text-white ml-8'
                          : 'bg-white border border-purple-200 text-slate-800 mr-4'
                      }`}
                    >
                      <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                      {msg.clarificationChips && msg.clarificationChips.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {msg.clarificationChips.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              disabled={isConsultingAi}
                              onClick={() => onAskAi(chip)}
                              className="px-2 py-0.5 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 text-[10px] font-semibold cursor-pointer"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {draftSchema && (
                <div className="rounded-lg border-2 border-emerald-400 bg-white p-3 space-y-2">
                  <div className="font-bold text-emerald-900">
                    Propozycja schematu od AI: {draftSchema.schemaName}
                  </div>
                  <p className="text-[11px] text-slate-600">{draftSchema.verbalGuidelines}</p>
                  <div className="flex justify-end gap-2">
                    {onDismissDraft && (
                      <button
                        type="button"
                        onClick={onDismissDraft}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                      >
                        Odrzuć
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSaveSchemaAndRun(draftSchema)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      Zastosuj propozycję AI i przejdź na Stół
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={aiNote}
                  onChange={(e) => setAiNote(e.target.value)}
                  placeholder="Np. „Transport zawsze bez WZ, kaucje za palety pomijaj, FV ma rabat zbiorczy 5%”..."
                  className="flex-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                />
                <button
                  type="button"
                  disabled={isConsultingAi}
                  onClick={() => onAskAi(aiNote.trim() || 'Przeanalizuj nowe dokumenty i zaproponuj optymalny schemat.')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Zapytaj AI
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Primary CTA Footer */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Schemat zapisze się dla dostawcy <strong>{supplierName}</strong> (NIP {supplierNip || '—'}).
          </span>
          <button
            type="button"
            onClick={handleBuildAndSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Zapisz schemat i przejdź do Stołu Księgowej</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
