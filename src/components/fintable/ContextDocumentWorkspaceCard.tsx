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
  verifyContractTableMath,
  type ContextDocumentRecord,
  type ContractBlankField,
  type ContractLineItem,
  type ContractSettlementModel,
} from '@/lib/fintable/contextDocumentTypes';
import type { AgentTraceStep, ConstructionSite } from '@/lib/fintable/types';

interface ContextDocumentWorkspaceCardProps {
  record: ContextDocumentRecord;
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

      const updatedRecord: ContextDocumentRecord = {
        ...record,
        dokument: {
          ...record.dokument,
          numer: docNumber.trim() || record.dokument.numer,
          ...(startDateBlank ? { okresOd: startDateBlank } : {}),
          ...(endDateBlank ? { okresDo: endDateBlank } : {}),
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
        polaWykropkowane: blankFields,
        polaDoUzupelnienia: remainingLabels,
        protocolPolicy,
      };

      const wantAlias = Boolean(
        addAliasChecked &&
          canManageTemplates &&
          !isFieldOnly &&
          record.budowa.surowyTekstZBudowy?.trim()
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

      {/* 3-Step Fixed-Height Modal Wizard (ALL blank fields in one place, zero page scroll) */}
      {wizardOpen && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl h-[82vh] max-h-[680px] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Wizard header + stepper */}
            <header className="px-5 py-3.5 bg-slate-900 text-white shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-amber-200" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black truncate">
                      Kreator wprowadzenia: {record.dokument.typ}
                    </h3>
                    <p className="text-[11px] text-slate-300 truncate">
                      {record.dostawca.nazwa} · Uzupełniono {filledBlanksCount}/{blankFields.length} pól
                    </p>
                  </div>
                </div>
                {selectedSiteId && (
                  <button
                    type="button"
                    onClick={() => setWizardOpen(false)}
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {[
                  { n: 1 as const, label: '1. Budowa' },
                  { n: 2 as const, label: `2. Pola ze wzoru (${blankFields.length})` },
                  { n: 3 as const, label: '3. Etapy i protokół' },
                ].map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => setWizardStep(s.n)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold text-left truncate cursor-pointer transition ${
                      wizardStep === s.n
                        ? 'bg-amber-400 text-amber-950'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs">
              {wizardStep === 1 && (
                <div className="space-y-4">
                  {record.meta.updatedExistingDuplicate && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-emerald-950 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">Wykryto i połączono istniejącą umowę</div>
                        <p className="text-[11px] text-emerald-800">
                          Zaktualizowano poprzedni wpis w systemie zamiast tworzyć duplikat.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-1">
                    <div className="font-bold text-indigo-950">
                      {MODEL_LABELS[settlementModel]} ({items.length} etapów/poz.)
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">{record.streszczeniePl}</p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-extrabold text-slate-900">
                      Przypisz umowę do budowy (wymagane)
                    </label>
                    <select
                      value={selectedSiteId}
                      onChange={(e) => setSelectedSiteId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value="">— Wybierz budowę —</option>
                      {constructionSites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {record.budowa.surowyTekstZBudowy && !isFieldOnly && canManageTemplates && (
                      <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-slate-700">
                        <input
                          type="checkbox"
                          checked={addAliasChecked}
                          onChange={(e) => setAddAliasChecked(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <span>
                          Dopisz odczytaną z umowy nazwę obiektu{' '}
                          <strong>„{record.budowa.surowyTekstZBudowy}”</strong> jako alias wybranej budowy
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Wszystkie wykropkowane miejsca z umowy ({filledBlanksCount}/{blankFields.length} uzupełnionych)
                    </span>
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Zostaw puste na później →
                    </button>
                  </div>

                  {settlementBlanks.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2">
                      <div className="text-[10px] font-extrabold uppercase text-amber-950">
                        Kluczowe do rozliczania faktur
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {settlementBlanks.map((field) => (
                          <div key={field.id}>
                            <label className="block text-[10px] font-bold text-amber-900 mb-1">
                              {field.label}{' '}
                              {field.paragraf && <span className="font-normal">({field.paragraf})</span>}
                            </label>
                            <input
                              type="text"
                              value={field.value ?? ''}
                              onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                              placeholder={
                                field.target === 'CONTRACT_NUMBER'
                                  ? 'np. UM/01/11/2026'
                                  : field.target === 'UNIT_RATE_NET'
                                    ? 'np. 12,50'
                                    : field.target === 'PAYMENT_DAYS'
                                      ? 'np. 30'
                                      : 'Wpisz…'
                              }
                              className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {formalBlanks.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="text-[10px] font-extrabold uppercase text-slate-600">
                        Pozostałe pola formalne ({formalBlanks.length}) — opcjonalne teraz
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {formalBlanks.map((field) => (
                          <div key={field.id}>
                            <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                              {field.label}{' '}
                              {field.paragraf && (
                                <span className="font-normal text-slate-400">({field.paragraf})</span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={field.value ?? ''}
                              onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                              placeholder="—"
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {blankFields.length === 0 && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                      Wszystkie pola w umowie są już uzupełnione.
                    </div>
                  )}
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="font-extrabold text-slate-900">
                      Czy wymagać protokołów odbioru przy rozliczaniu faktur z tej umowy?
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {(
                        [
                          {
                            code: 'WARN' as const,
                            title: 'Przypominaj informacyjnie (zalecane)',
                            desc: 'Nie blokuje rozliczenia — Biuro może zatwierdzić spięcie bez protokołu jednym kliknięciem.',
                          },
                          {
                            code: 'NONE' as const,
                            title: 'Nie wymagaj protokołów dla tej umowy',
                            desc: 'Rozliczaj faktury bezpośrednio z etapami umowy, bez przypomnień.',
                          },
                          {
                            code: 'REQUIRED' as const,
                            title: 'Wymagaj wgrania skanu protokołu odbioru',
                            desc: 'Blokuje zamknięcie spięcia dopóki protokół nie zostanie wgrany na budowę.',
                          },
                        ]
                      ).map((opt) => (
                        <label
                          key={opt.code}
                          className={`rounded-xl border p-2.5 flex items-start gap-2.5 cursor-pointer ${
                            protocolPolicy === opt.code
                              ? 'border-indigo-500 bg-indigo-50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            checked={protocolPolicy === opt.code}
                            onChange={() => setProtocolPolicy(opt.code)}
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{opt.title}</div>
                            <div className="text-[11px] text-slate-600">{opt.desc}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900">
                        Podgląd etapów ({items.length})
                      </span>
                      <span className="font-mono text-[11px] font-bold text-slate-700">
                        Suma: {fmtPln(parsedLimit ?? liveAudit.sumaPozycjiNetto)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {items.map((it, idx) => (
                        <div key={`prev-${idx}`} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-slate-800">
                            {it.lp || idx + 1}. {it.opis}
                          </span>
                          <span className="font-mono shrink-0 text-slate-600">
                            {it.ilosc ?? '—'} {it.jm ?? ''} · {fmtPln(it.wartoscNetto)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                {wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Wstecz
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = [...items, { lp: items.length + 1, opis: `Etap ${items.length + 1}`, ilosc: null, jm: null, cenaJednNetto: null, wartoscNetto: null }];
                    setItems(next);
                  }}
                  className="hidden"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {wizardStep < 3 ? (
                  <button
                    type="button"
                    disabled={wizardStep === 1 && !selectedSiteId}
                    onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Dalej
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving || !selectedSiteId}
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Zatwierdź i zapisz umowę
                  </button>
                )}
              </div>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
