'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  syncBlankFieldsIntoContractRecord,
  verifyContractTableMath,
  type ContextDocumentRecord,
  type ContractBlankField,
  type ContractLineItem,
  type ContractSettlementModel,
} from '@/lib/fintable/contextDocumentTypes';
import type { AgentTraceStep, ConstructionSite } from '@/lib/fintable/types';
import { ContractComparatorModal } from './ContractComparatorModal';

interface ContextDocumentWorkspaceCardProps {
  record: ContextDocumentRecord;
  previewDataUrl?: string | null;
  previewMimeType?: string | null;
  constructionSites: ConstructionSite[];
  canManageTemplates: boolean;
  isFieldOnly: boolean;
  agentTrace?: AgentTraceStep[];
  totalDurationMs?: number;
  getAuthToken: () => Promise<string | null>;
  onRecordUpdated: (
    updated: ContextDocumentRecord,
    addedAlias?: { siteId: string; alias: string }
  ) => void;
  onRecordDeleted?: (documentId: string) => void;
  onOpenSettlementsForSite?: (siteName: string) => void;
}

const MODEL_LABELS: Record<ContractSettlementModel, string> = {
  ETAPOWY: 'Rozliczanie etapami (faktury częściowe)',
  RYCZALT: 'Ryczałt całościowy',
  STAWKI_JEDNOSTKOWE: 'Stawki jednostkowe × obmiar',
  KOSZTORYS_POWYKONAWCZY: 'Kosztorys powykonawczy',
  NIEOKRESLONY: 'Do określenia',
};

const POLICY_LABELS: Record<'WARN' | 'NONE' | 'REQUIRED', { short: string; cls: string }> = {
  WARN: { short: 'Protokół: przypominaj', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  NONE: { short: 'Protokół: niewymagany', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  REQUIRED: { short: 'Protokół: wymagany', cls: 'bg-rose-100 text-rose-900 border-rose-300' },
};

function fmtPln(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function parsePlNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(',', '.').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function ContextDocumentWorkspaceCard({
  record,
  previewDataUrl = null,
  previewMimeType = null,
  constructionSites,
  canManageTemplates,
  isFieldOnly,
  agentTrace = [],
  totalDurationMs = 0,
  getAuthToken,
  onRecordUpdated,
  onRecordDeleted,
  onOpenSettlementsForSite,
}: ContextDocumentWorkspaceCardProps) {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(record.budowa.budowaId || '');
  const [addAliasChecked, setAddAliasChecked] = useState<boolean>(
    Boolean(
      !isFieldOnly &&
        record.budowa.surowyTekstZBudowy &&
        record.budowa.przypisanaBudowa &&
        record.budowa.surowyTekstZBudowy.trim().toLowerCase() !==
          record.budowa.przypisanaBudowa.trim().toLowerCase()
    )
  );
  const [docNumber, setDocNumber] = useState<string>(record.dokument.numer || '');
  const [limitNetInput, setLimitNetInput] = useState<string>(
    record.warunkiFinansowe.limitKwotyNetto !== null
      ? String(record.warunkiFinansowe.limitKwotyNetto)
      : ''
  );
  const [paymentDaysInput, setPaymentDaysInput] = useState<string>(
    record.warunkiFinansowe.terminPlatnosciDni !== null
      ? String(record.warunkiFinansowe.terminPlatnosciDni)
      : ''
  );
  const [settlementModel, setSettlementModel] = useState<ContractSettlementModel>(
    record.warunkiFinansowe.modelRozliczenia || 'NIEOKRESLONY'
  );
  const [protocolPolicy, setProtocolPolicy] = useState<'WARN' | 'NONE' | 'REQUIRED'>(
    getContractProtocolPolicy(record)
  );
  const [items, setItems] = useState<ContractLineItem[]>(
    record.tabelaPozycjiUmownych?.length ? record.tabelaPozycjiUmownych : []
  );
  const [blankFields, setBlankFields] = useState<ContractBlankField[]>(() =>
    normalizeContractBlankFields(record)
  );

  // Compact card tab (fits 1 screen height next to document preview)
  const [activeCardTab, setActiveCardTab] = useState<'stages' | 'blanks' | 'details'>('stages');

  // 3-step Modal Wizard
  const needsWizardOnMount =
    record.budowa.statusDopasowania !== 'AUTO_MATCHED' ||
    (!isFieldOnly && blankFields.some((f) => !f.value || !f.value.trim()));
  const [wizardOpen, setWizardOpen] = useState<boolean>(needsWizardOnMount);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filledBlanksCount = useMemo(
    () => blankFields.filter((f) => Boolean(f.value && f.value.trim())).length,
    [blankFields]
  );
  const settlementBlanks = useMemo(
    () => blankFields.filter((f) => f.requiredForSettlement),
    [blankFields]
  );
  const formalBlanks = useMemo(
    () => blankFields.filter((f) => !f.requiredForSettlement),
    [blankFields]
  );

  const parsedLimit = parsePlNumber(limitNetInput);
  const liveAudit = useMemo(
    () => verifyContractTableMath(items, parsedLimit),
    [items, parsedLimit]
  );

  const selectedSiteObj = useMemo(
    () => constructionSites.find((s) => s.id === selectedSiteId) ?? null,
    [constructionSites, selectedSiteId]
  );

  const rawAliasCandidate = (record.budowa.surowyTekstZBudowy || '').trim();
  const aliasAlreadyExists = useMemo(() => {
    if (!rawAliasCandidate || !selectedSiteObj) return false;
    const norm = rawAliasCandidate.toLowerCase();
    if ((selectedSiteObj.name || '').trim().toLowerCase() === norm) return true;
    return (selectedSiteObj.aliases ?? []).some(
      (a) => String(a || '').trim().toLowerCase() === norm
    );
  }, [rawAliasCandidate, selectedSiteObj]);

  const applyUnitRateToAllStages = (rawRate: string) => {
    const rate = parsePlNumber(rawRate);
    if (rate === null || rate <= 0) return;
    const nextItems = items.map((it) => {
      const qty = typeof it.ilosc === 'number' && Number.isFinite(it.ilosc) ? it.ilosc : null;
      return {
        ...it,
        cenaJednNetto: rate,
        wartoscNetto: qty !== null ? Number((qty * rate).toFixed(2)) : it.wartoscNetto,
      };
    });
    setItems(nextItems);
    const totalSum = nextItems.reduce(
      (acc, it) => acc + (typeof it.wartoscNetto === 'number' ? it.wartoscNetto : 0),
      0
    );
    if (totalSum > 0) {
      setLimitNetInput(totalSum.toFixed(2));
    }
  };

  const handleBlankFieldChange = (field: ContractBlankField, rawVal: string) => {
    const nextVal = rawVal;
    setBlankFields((prev) =>
      prev.map((f) => (f.id === field.id ? { ...f, value: nextVal || null } : f))
    );
    if (field.target === 'CONTRACT_NUMBER') {
      setDocNumber(rawVal);
    } else if (field.target === 'UNIT_RATE_NET') {
      applyUnitRateToAllStages(rawVal);
    } else if (field.target === 'TOTAL_LIMIT_NET') {
      setLimitNetInput(rawVal);
    } else if (field.target === 'PAYMENT_DAYS') {
      setPaymentDaysInput(rawVal);
    }
  };

  const handleItemChange = (
    idx: number,
    field: 'opis' | 'ilosc' | 'jm' | 'cenaJednNetto' | 'wartoscNetto',
    rawVal: string
  ) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (field === 'opis') return { ...it, opis: rawVal };
        if (field === 'jm') return { ...it, jm: rawVal || null };
        const n = parsePlNumber(rawVal);
        const updated = { ...it, [field]: n };
        if (
          (field === 'ilosc' || field === 'cenaJednNetto') &&
          typeof updated.ilosc === 'number' &&
          typeof updated.cenaJednNetto === 'number'
        ) {
          updated.wartoscNetto = Number((updated.ilosc * updated.cenaJednNetto).toFixed(2));
        }
        return updated;
      })
    );
  };

  const handleSave = async (closeWizardAfter = false) => {
    if (!selectedSiteObj) {
      setErrorMsg('Wybierz budowę przed zapisaniem umowy.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const cleanedItems = items.map((it, idx) => ({
        ...it,
        lp: it.lp || idx + 1,
      }));
      const remainingLabels = blankFields
        .filter((f) => !f.value || !f.value.trim())
        .map((f) => (f.paragraf ? `${f.label} (${f.paragraf})` : f.label));
      const startDateBlank = blankFields.find((f) => f.target === 'START_DATE')?.value?.trim();
      const endDateBlank = blankFields.find((f) => f.target === 'END_DATE')?.value?.trim();
      const effectivePayDays = parsePlNumber(paymentDaysInput);

      const baseRecord: ContextDocumentRecord = {
        ...record,
        dokument: {
          ...record.dokument,
          numer: docNumber.trim() || record.dokument.numer,
        },
        budowa: {
          przypisanaBudowa: selectedSiteObj.name,
          budowaId: selectedSiteObj.id,
          statusDopasowania: 'AUTO_MATCHED',
          surowyTekstZBudowy: record.budowa.surowyTekstZBudowy,
        },
        warunkiFinansowe: {
          ...record.warunkiFinansowe,
          modelRozliczenia: settlementModel,
          limitKwotyNetto: parsedLimit,
          terminPlatnosciDni: effectivePayDays,
        },
        tabelaPozycjiUmownych: cleanedItems,
        audytMatematycznyKontraktu: liveAudit,
        protocolPolicy,
      };
      const updatedRecord = syncBlankFieldsIntoContractRecord(baseRecord, blankFields);

      const wantAlias = Boolean(
        addAliasChecked &&
          !aliasAlreadyExists &&
          canManageTemplates &&
          !isFieldOnly &&
          rawAliasCandidate
      );
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/context-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'UPDATE_RECORD',
          record: updatedRecord,
          ...(wantAlias
            ? {
                addSiteAlias: {
                  siteId: selectedSiteObj.id,
                  alias: record.budowa.surowyTekstZBudowy!.trim(),
                },
              }
            : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        record?: ContextDocumentRecord;
        addedAlias?: string | null;
        error?: string;
      } | null;

      if (!res.ok || !json?.success || !json.record) {
        throw new Error(json?.error || 'Nie udało się zapisać zmian w umowie.');
      }

      onRecordUpdated(
        json.record,
        json.addedAlias ? { siteId: selectedSiteObj.id, alias: json.addedAlias } : undefined
      );
      setStatusMsg(
        `Zapisano w kartotece budowy „${selectedSiteObj.name}”${json.addedAlias ? ` · dopisano alias „${json.addedAlias}”` : ''}.`
      );
      if (closeWizardAfter) setWizardOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu umowy.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Usunąć umowę „${record.dokument.numer}” (${record.dostawca.nazwa}) z systemu?`)) {
      return;
    }
    setDeleting(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/context-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'DELETE',
          documentId: record.meta.documentId,
        }),
      });
      if (!res.ok) {
        throw new Error('Nie udało się usunąć dokumentu.');
      }
      onRecordDeleted?.(record.meta.documentId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd usuwania umowy.');
      setDeleting(false);
    }
  };

  const policyBadge = POLICY_LABELS[protocolPolicy];

  return (
    <>
      {/* Compact Tabbed Card fitting 1 screen height right next to DocumentViewer */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col max-h-[82vh]">
        {/* Header */}
        <header className="px-4 py-2.5 bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-amber-200" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-amber-950 text-[10px] font-black">
                  {record.dokument.typ}
                </span>
                <span className="text-xs font-extrabold truncate">{record.dostawca.nazwa}</span>
                {record.meta.updatedExistingDuplicate && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 text-[10px] font-bold">
                    Połączono duplikat
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-1.5 mt-0.5">
                <span>{selectedSiteObj?.name || 'Brak budowy'}</span>
                <span>·</span>
                <span className="font-mono">{docNumber || '—'}</span>
                <span>·</span>
                <span>Nie jest kosztem</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWizardStep(1);
                setWizardOpen(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-amber-950 text-[11px] font-extrabold cursor-pointer"
            >
              Kreator ({filledBlanksCount}/{blankFields.length || 0})
            </button>
            {onOpenSettlementsForSite && selectedSiteObj && (
              <button
                type="button"
                onClick={() => onOpenSettlementsForSite(selectedSiteObj.name)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-emerald-950 text-[11px] font-extrabold cursor-pointer"
              >
                Rozliczenia
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white cursor-pointer"
              title="Usuń umowę / duplikat"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* Compact Status & Tabs Bar */}
        <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            {[
              { id: 'stages' as const, label: `Etapy (${items.length})` },
              {
                id: 'blanks' as const,
                label: `Pola do uzupełnienia (${filledBlanksCount}/${blankFields.length})`,
              },
              { id: 'details' as const, label: 'Szczegóły i akcje' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveCardTab(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activeCardTab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${policyBadge.cls}`}
          >
            {policyBadge.short}
          </span>
        </div>

        {(statusMsg || errorMsg) && (
          <div
            className={`px-3.5 py-1.5 text-[11px] font-semibold shrink-0 border-b ${
              errorMsg
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {errorMsg || statusMsg}
          </div>
        )}

        {/* Tab body (bounded height, no giant page scroll) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
          {activeCardTab === 'stages' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Budowa</div>
                  <div className="font-bold text-slate-900 mt-0.5 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="truncate">{selectedSiteObj?.name || 'Nieprzypisana'}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Model rozliczenia</div>
                  <div className="font-bold text-slate-900 mt-0.5 truncate">
                    {MODEL_LABELS[settlementModel]}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Wartość / limit netto</div>
                  <div className="font-mono font-extrabold text-slate-900 mt-0.5">
                    {fmtPln(parsedLimit ?? liveAudit.sumaPozycjiNetto)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-left px-2.5 py-1.5 w-8">Lp</th>
                      <th className="text-left px-2.5 py-1.5">Etap / zakres</th>
                      <th className="text-right px-2.5 py-1.5 w-16">Ilość</th>
                      <th className="text-left px-2 py-1.5 w-12">Jm</th>
                      <th className="text-right px-2.5 py-1.5 w-20">Stawka</th>
                      <th className="text-right px-2.5 py-1.5 w-24">Netto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((it, idx) => (
                      <tr key={`row-${idx}`} className="hover:bg-slate-50">
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">{it.lp || idx + 1}</td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="text"
                            value={it.opis}
                            onChange={(e) => handleItemChange(idx, 'opis', e.target.value)}
                            className="w-full bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 rounded px-1 py-0.5"
                          />
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{it.ilosc ?? '—'}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-500">{it.jm ?? '—'}</td>
                        <td className="px-2.5 py-1.5 text-right">
                          <input
                            type="text"
                            value={it.cenaJednNetto ?? ''}
                            onChange={(e) => handleItemChange(idx, 'cenaJednNetto', e.target.value)}
                            placeholder="brak"
                            className="w-16 text-right font-mono bg-amber-50/70 border border-amber-200 rounded px-1.5 py-0.5"
                          />
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold text-slate-900">
                          {fmtPln(it.wartoscNetto)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-600">
                  {liveAudit.status === 'SPÓJNY_MATEMATYCZNIE' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  <span>{liveAudit.podsumowanie}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSave(false)}
                  disabled={saving || !selectedSiteObj}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Zapisz zmiany
                </button>
              </div>
            </>
          )}

          {activeCardTab === 'blanks' && (
            <div className="space-y-3">
              {blankFields.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Brak wykropkowanych miejsc do uzupełnienia.</span>
                </div>
              ) : (
                <>
                  {settlementBlanks.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase text-amber-900">
                        Kluczowe do rozliczania faktur ({settlementBlanks.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {settlementBlanks.map((field) => (
                          <div
                            key={field.id}
                            className="rounded-lg border border-amber-200 bg-amber-50/50 p-2"
                          >
                            <label className="block text-[10px] font-bold text-slate-800 mb-1">
                              {field.label}{' '}
                              {field.paragraf && (
                                <span className="text-slate-500 font-normal">({field.paragraf})</span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={field.value ?? ''}
                              onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                              placeholder="Wpisz wartość…"
                              className="w-full rounded border border-amber-300 bg-white px-2 py-1 text-xs font-mono"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {formalBlanks.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase text-slate-600">
                        Pozostałe pola formalne z umowy ({formalBlanks.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {formalBlanks.map((field) => (
                          <div key={field.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-2">
                            <label className="block text-[10px] font-bold text-slate-700 mb-1">
                              {field.label}{' '}
                              {field.paragraf && (
                                <span className="text-slate-400 font-normal">({field.paragraf})</span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={field.value ?? ''}
                              onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                              placeholder="Możesz uzupełnić później"
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSave(false)}
                      disabled={saving || !selectedSiteObj}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Zapisz uzupełnione pola
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeCardTab === 'details' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-[11px] text-slate-700 leading-relaxed">
                <div className="font-bold text-indigo-950 mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Streszczenie Specjalisty ds. Umów ({record.meta.modelUsed})
                </div>
                {record.streszczeniePl}
              </div>

              {(record.warunkiFinansowe.formaPlatnosci ||
                record.warunkiFinansowe.terminPlatnosciDni ||
                record.warunkiFinansowe.kaucjaGwarancyjna ||
                record.warunkiFinansowe.gwarancjaMiesiace ||
                record.warunkiFinansowe.karaDziennaProcent ||
                (record.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="text-[10px] font-extrabold uppercase text-slate-600">
                    Warunki handlowe i zobowiązania z umowy
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {record.warunkiFinansowe.formaPlatnosci && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-800">
                        Płatność: {record.warunkiFinansowe.formaPlatnosci}
                      </span>
                    )}
                    {typeof record.warunkiFinansowe.terminPlatnosciDni === 'number' && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-800">
                        Termin: {record.warunkiFinansowe.terminPlatnosciDni} dni
                      </span>
                    )}
                    {record.warunkiFinansowe.kaucjaGwarancyjna && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900">
                        Kaucja: {record.warunkiFinansowe.kaucjaGwarancyjna}
                      </span>
                    )}
                    {typeof record.warunkiFinansowe.gwarancjaMiesiace === 'number' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900">
                        Gwarancja: {record.warunkiFinansowe.gwarancjaMiesiace} mies.
                      </span>
                    )}
                    {typeof record.warunkiFinansowe.karaDziennaProcent === 'number' && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-900">
                        Kara: {record.warunkiFinansowe.karaDziennaProcent}%/dzień
                        {typeof record.warunkiFinansowe.karaMaksymalnaProcent === 'number'
                          ? ` (max ${record.warunkiFinansowe.karaMaksymalnaProcent}%)`
                          : ''}
                      </span>
                    )}
                  </div>
                  {(record.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                      {record.zobowiazaniaIAlertyDlaRozliczenia.map((ob, i) => (
                        <li key={i}>{ob}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Zasada protokołów odbioru w Rozliczeniach
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['WARN', 'Przypominaj (nie blokuj)'],
                      ['NONE', 'Nie wymagaj protokołów'],
                      ['REQUIRED', 'Wymagaj skanu protokołu'],
                    ] as const
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setProtocolPolicy(code)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        protocolPolicy === code
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {record.meta.storagePath && (
                <div className="text-[11px] text-emerald-700 flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Plik oryginału umowy zapisany w chmurze dla Dyrekcji ({record.meta.storagePath})
                </div>
              )}

              {agentTrace.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-2.5 text-[11px] text-slate-600">
                  Czas analizy: <span className="font-mono font-bold">{totalDurationMs} ms</span> · Kroki:{' '}
                  {agentTrace.map((s) => s.skillName).join(' → ')}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Usuń umowę / duplikat
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave(false)}
                  disabled={saving || !selectedSiteObj}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Zapisz ustawienia
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ContractComparatorModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        record={record}
        effectiveStoragePath={record.meta.storagePath ?? null}
        previewDataUrl={previewDataUrl}
        previewMimeType={previewMimeType}
        constructionSites={constructionSites}
        canManageTemplates={canManageTemplates}
        isFieldOnly={isFieldOnly}
        getAuthToken={getAuthToken}
        onRecordUpdated={(updated, addedAlias) => {
          setSelectedSiteId(updated.budowa.budowaId || '');
          setDocNumber(updated.dokument.numer || '');
          setLimitNetInput(updated.warunkiFinansowe.limitKwotyNetto !== null ? String(updated.warunkiFinansowe.limitKwotyNetto) : '');
          setPaymentDaysInput(updated.warunkiFinansowe.terminPlatnosciDni !== null ? String(updated.warunkiFinansowe.terminPlatnosciDni) : '');
          setProtocolPolicy(getContractProtocolPolicy(updated));
          setItems(updated.tabelaPozycjiUmownych ?? []);
          setBlankFields(normalizeContractBlankFields(updated));
          onRecordUpdated(updated, addedAlias);
        }}
        onRecordDeleted={onRecordDeleted}
      />
    </>
  );
}