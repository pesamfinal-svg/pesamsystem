'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Code2,
  FileCheck2,
  Loader2,
  Plus,
  Save,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  verifyContractTableMath,
  type ContextDocumentRecord,
  type ContractLineItem,
  type ContractSettlementModel,
} from '@/lib/fintable/contextDocumentTypes';
import { normalizeSiteText } from '@/lib/fintable/siteMatcher';
import type { AgentTraceStep, ConstructionSite } from '@/lib/fintable/types';

interface ContextDocumentWorkspaceCardProps {
  record: ContextDocumentRecord;
  constructionSites: ConstructionSite[];
  canManageTemplates: boolean;
  isFieldOnly: boolean;
  agentTrace?: AgentTraceStep[];
  totalDurationMs?: number;
  getAuthToken: () => Promise<string | null>;
  onRecordUpdated: (updated: ContextDocumentRecord, addedAlias?: { siteId: string; alias: string }) => void;
  onOpenSettlementsForSite?: (siteName: string) => void;
}

const MODEL_LABELS: Record<ContractSettlementModel, string> = {
  ETAPOWY: 'Rozliczanie etapami (faktury częściowe)',
  RYCZALT: 'Ryczałt całościowy',
  STAWKI_JEDNOSTKOWE: 'Stawki jednostkowe × obmiar',
  KOSZTORYS_POWYKONAWCZY: 'Kosztorys powykonawczy',
  NIEOKRESLONY: 'Do określenia',
};

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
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
  onOpenSettlementsForSite,
}: ContextDocumentWorkspaceCardProps) {
  // Suggest closest matching site if `surowyTekstZBudowy` partially matches (e.g. "Ryglice" -> "SIM RYGLICE")
  const suggestedSite = useMemo(() => {
    if (record.budowa.budowaId) {
      return constructionSites.find((s) => s.id === record.budowa.budowaId) ?? null;
    }
    const raw = normalizeSiteText(record.budowa.surowyTekstZBudowy || '');
    if (!raw) return null;
    return (
      constructionSites.find((s) => {
        const sNorm = normalizeSiteText(s.name);
        if (sNorm && (sNorm.includes(raw) || raw.includes(sNorm))) return true;
        return (s.aliases ?? []).some((a) => {
          const aNorm = normalizeSiteText(a);
          return Boolean(aNorm && (aNorm.includes(raw) || raw.includes(aNorm)));
        });
      }) ?? null
    );
  }, [record.budowa, constructionSites]);

  const initialNeedsWizard = Boolean(
    record.budowa.statusDopasowania !== 'AUTO_MATCHED' ||
      !record.budowa.budowaId ||
      (!isFieldOnly && (record.polaDoUzupelnienia?.length ?? 0) > 0)
  );

  const [wizardOpen, setWizardOpen] = useState<boolean>(initialNeedsWizard);
  const [showRawJson, setShowRawJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable contract fields
  const [selectedSiteId, setSelectedSiteId] = useState<string>(
    record.budowa.budowaId || suggestedSite?.id || ''
  );
  const [addAliasChecked, setAddAliasChecked] = useState<boolean>(() => {
    if (!canManageTemplates || isFieldOnly) return false;
    const raw = normalizeSiteText(record.budowa.surowyTekstZBudowy || '');
    if (!raw || !suggestedSite) return false;
    const known = [suggestedSite.name, ...(suggestedSite.aliases ?? [])].map(normalizeSiteText);
    return !known.includes(raw);
  });
  const [docNumber, setDocNumber] = useState<string>(record.dokument.numer || '');
  const [settlementModel, setSettlementModel] = useState<ContractSettlementModel>(
    record.warunkiFinansowe.modelRozliczenia
  );
  const [limitNetInput, setLimitNetInput] = useState<string>(
    record.warunkiFinansowe.limitKwotyNetto !== null
      ? String(record.warunkiFinansowe.limitKwotyNetto)
      : ''
  );
  const [bulkUnitRateInput, setBulkUnitRateInput] = useState<string>('');
  const [items, setItems] = useState<ContractLineItem[]>(record.tabelaPozycjiUmownych ?? []);

  const selectedSiteObj = useMemo(
    () => constructionSites.find((s) => s.id === selectedSiteId) ?? null,
    [constructionSites, selectedSiteId]
  );

  const parsedLimitNet = useMemo(() => {
    const cleaned = limitNetInput.replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }, [limitNetInput]);

  const liveMathAudit = useMemo(
    () => verifyContractTableMath(items, parsedLimitNet),
    [items, parsedLimitNet]
  );

  const applyBulkUnitRate = () => {
    const cleaned = bulkUnitRateInput.replace(/\s+/g, '').replace(',', '.');
    const rate = Number(cleaned);
    if (!Number.isFinite(rate) || rate <= 0) return;
    const nextItems = items.map((it) => {
      const qty = typeof it.ilosc === 'number' && Number.isFinite(it.ilosc) ? it.ilosc : null;
      return {
        ...it,
        cenaJednNetto: rate,
        wartoscNetto: qty !== null ? Number((qty * rate).toFixed(2)) : it.wartoscNetto,
      };
    });
    setItems(nextItems);
    const sum = nextItems.reduce(
      (acc, it) => acc + (typeof it.wartoscNetto === 'number' ? it.wartoscNetto : 0),
      0
    );
    if (sum > 0 && !limitNetInput.trim()) {
      setLimitNetInput(String(Number(sum.toFixed(2))));
    }
  };

  const updateItemField = (
    idx: number,
    field: 'opis' | 'ilosc' | 'jm' | 'cenaJednNetto' | 'wartoscNetto',
    rawVal: string
  ) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (field === 'opis') return { ...it, opis: rawVal };
        if (field === 'jm') return { ...it, jm: rawVal || null };
        const cleaned = rawVal.replace(/\s+/g, '').replace(',', '.');
        const num = cleaned === '' ? null : Number(cleaned);
        const safeNum = num !== null && Number.isFinite(num) ? num : null;
        const next: ContractLineItem = { ...it, [field]: safeNum };
        if (field === 'ilosc' || field === 'cenaJednNetto') {
          if (typeof next.ilosc === 'number' && typeof next.cenaJednNetto === 'number') {
            next.wartoscNetto = Number((next.ilosc * next.cenaJednNetto).toFixed(2));
          }
        }
        return next;
      })
    );
  };

  const handleSaveContract = async (closeWizardAfter = false) => {
    if (!selectedSiteObj) {
      setErrorMsg('Wybierz budowę, do której należy ta umowa / dokument.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const updatedRecord: ContextDocumentRecord = {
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
          limitKwotyNetto: parsedLimitNet,
        },
        tabelaPozycjiUmownych: items,
        audytMatematycznyKontraktu: liveMathAudit,
      };

      const rawClue = (record.budowa.surowyTekstZBudowy || '').trim();
      const shouldAddAlias = Boolean(
        !isFieldOnly && canManageTemplates && addAliasChecked && rawClue
      );

      const res = await fetch('/api/fintable/os/context-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'UPDATE_RECORD',
          record: updatedRecord,
          ...(shouldAddAlias
            ? { addSiteAlias: { siteId: selectedSiteObj.id, alias: rawClue } }
            : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        record?: ContextDocumentRecord;
        addedAlias?: string | null;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Nie udało się zapisać zmian w kontrakcie.');
      }

      // If field-only user assigned site and rawClue was an unknown alias, silently notify Accounting on Messenger
      if (isFieldOnly && token && rawClue) {
        const known = [selectedSiteObj.name, ...(selectedSiteObj.aliases ?? [])].map(
          normalizeSiteText
        );
        if (!known.includes(normalizeSiteText(rawClue))) {
          await fetch('/api/fintable/os/sync-documents', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: 'NOTIFY_SITE_ALIAS_PROPOSAL',
              targetSiteId: selectedSiteObj.id,
              targetSiteName: selectedSiteObj.name,
              proposedAlias: rawClue,
              documentId: updatedRecord.meta.documentId,
              documentNumber: updatedRecord.dokument.numer,
              documentType: updatedRecord.dokument.typ,
              supplierName: updatedRecord.dostawca.nazwa,
              sourceChannel: 'WWW',
            }),
          }).catch(() => {});
        }
      }

      onRecordUpdated(
        json.record ?? updatedRecord,
        json.addedAlias ? { siteId: selectedSiteObj.id, alias: json.addedAlias } : undefined
      );
      if (closeWizardAfter) setWizardOpen(false);
      setSaveBanner(
        `Zapisano ${updatedRecord.dokument.typ} (${updatedRecord.dokument.numer}) dla budowy „${selectedSiteObj.name}” — gotowe do rozliczeń.`
      );
      setTimeout(() => setSaveBanner(null), 4500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu kontraktu.');
    } finally {
      setSaving(false);
    }
  };

  const missingFields = record.polaDoUzupelnienia ?? [];

  return (
    <div className="space-y-3">
      {/* Main Contract Specialist Card */}
      <div className="rounded-2xl border border-indigo-200 bg-white shadow-xs overflow-hidden">
        {/* Header */}
        <header className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0">
              <ScrollText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                  Specjalista ds. Umów i Protokołów
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-emerald-300 text-[10px] font-bold">
                  Nie księguj jako koszt (ksiegujJakoKoszt: false)
                </span>
              </div>
              <h3 className="text-sm font-black truncate mt-0.5">
                {record.dokument.typ}: {docNumber || record.dokument.numer} ·{' '}
                {record.dostawca.nazwa}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Kreator umowy
            </button>
            <button
              type="button"
              onClick={() => setShowRawJson((v) => !v)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Code2 className="w-3.5 h-3.5" />
              JSON
            </button>
          </div>
        </header>

        <div className="p-5 space-y-4 text-xs">
          {saveBanner && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveBanner}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-900 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Streszczenie */}
          {record.streszczeniePl && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-slate-800 leading-relaxed">
              <strong className="text-indigo-950">Podsumowanie kontraktu: </strong>
              {record.streszczeniePl}
            </div>
          )}

          {/* Wykryte wykropkowania / pola do uzupełnienia */}
          {missingFields.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2 text-amber-950">
              <div className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Wykryto niewypełnione / wykropkowane miejsca w dokumencie ({missingFields.length}):
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {missingFields.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-800">
                Możesz uzupełnić numer umowy, budowę oraz stawkę jednostkową poniżej, aby silnik
                rozliczeń mógł automatycznie weryfikować przyszłe faktury częściowe.
              </p>
            </div>
          )}

          {/* Strony, Budowa i Warunki finansowe */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Wykonawca / Podwykonawca
              </div>
              <div className="font-extrabold text-slate-900">{record.dostawca.nazwa}</div>
              <div className="font-mono text-[11px] text-slate-600">
                NIP: {record.dostawca.nip}
              </div>
              {record.dostawca.adres && (
                <div className="text-[11px] text-slate-500">{record.dostawca.adres}</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                Przypisana budowa
              </div>
              <select
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
              >
                <option value="">— Wybierz budowę —</option>
                {constructionSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {record.budowa.surowyTekstZBudowy && (
                <div className="text-[10px] text-slate-500">
                  Z treści umowy: <strong>„{record.budowa.surowyTekstZBudowy}”</strong>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Model i warunki rozliczenia
              </div>
              <select
                value={settlementModel}
                onChange={(e) => setSettlementModel(e.target.value as ContractSettlementModel)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
              >
                {Object.entries(MODEL_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {(record.warunkiFinansowe.wymaganeDokumentyPrzedFaktura ?? []).map((reqDoc, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-950 text-[10px] font-bold"
                  >
                    <FileCheck2 className="w-3 h-3" />
                    Wymagany: {reqDoc}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Szybka edycja numeru umowy, limitu i zbiorczej stawki jednostkowej */}
          {!isFieldOnly && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Numer umowy / dokumentu
                </label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Np. UM/01/11/2026"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Limit / wartość umowy netto (PLN)
                </label>
                <input
                  type="text"
                  value={limitNetInput}
                  onChange={(e) => setLimitNetInput(e.target.value)}
                  placeholder="Np. 120000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Ustaw stawkę jedn. netto dla etapów
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={bulkUnitRateInput}
                    onChange={(e) => setBulkUnitRateInput(e.target.value)}
                    placeholder="Np. 65,00"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={applyBulkUnitRate}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Przelicz
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tabela etapów / pozycji umownych */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-slate-900">
                Ułożone etapy, zakresy i stawki umowne ({items.length})
              </h4>
              {!isFieldOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      {
                        lp: prev.length + 1,
                        opis: `Etap ${prev.length + 1}`,
                        ilosc: 1,
                        jm: 'kpl.',
                        cenaJednNetto: null,
                        wartoscNetto: null,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Dodaj etap / pozycję
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 text-slate-600 font-bold">
                  <tr>
                    <th className="p-2 w-10">Lp</th>
                    <th className="p-2">Opis etapu / zakresu robót</th>
                    <th className="p-2 w-24 text-right">Ilość / Obmiar</th>
                    <th className="p-2 w-16">J.m.</th>
                    <th className="p-2 w-28 text-right">Stawka netto</th>
                    <th className="p-2 w-28 text-right">Wartość netto</th>
                    {!isFieldOnly && <th className="p-2 w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-slate-500">
                        Brak wydzielonych etapów/pozycji — umowa ryczałtowa lub ramowa.
                      </td>
                    </tr>
                  ) : (
                    items.map((it, idx) => (
                      <tr key={`${it.lp}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="p-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="p-2">
                          <input
                            type="text"
                            disabled={isFieldOnly}
                            value={it.opis}
                            onChange={(e) => updateItemField(idx, 'opis', e.target.value)}
                            className="w-full rounded border border-transparent hover:border-slate-300 focus:border-indigo-400 bg-transparent px-1.5 py-1 font-semibold text-slate-900"
                          />
                          {it.etapLubUwagi && (
                            <div className="text-[10px] text-slate-500 px-1.5">
                              {it.etapLubUwagi}
                            </div>
                          )}
                        </td>
                        <td className="p-2 text-right">
                          <input
                            type="text"
                            disabled={isFieldOnly}
                            value={it.ilosc ?? ''}
                            onChange={(e) => updateItemField(idx, 'ilosc', e.target.value)}
                            placeholder="—"
                            className="w-full text-right font-mono rounded border border-slate-200 bg-white px-1.5 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            disabled={isFieldOnly}
                            value={it.jm ?? ''}
                            onChange={(e) => updateItemField(idx, 'jm', e.target.value)}
                            placeholder="m2"
                            className="w-full font-mono rounded border border-slate-200 bg-white px-1.5 py-1"
                          />
                        </td>
                        <td className="p-2 text-right">
                          <input
                            type="text"
                            disabled={isFieldOnly}
                            value={it.cenaJednNetto ?? ''}
                            onChange={(e) => updateItemField(idx, 'cenaJednNetto', e.target.value)}
                            placeholder="uzupełnij"
                            className="w-full text-right font-mono rounded border border-slate-200 bg-white px-1.5 py-1"
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-slate-900">
                          {fmtPln(it.wartoscNetto)}
                        </td>
                        {!isFieldOnly && (
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Usuń wiersz"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <span className="text-slate-600">
                Audyt matematyczny kontraktu (big.js): <strong>{liveMathAudit.podsumowanie}</strong>
              </span>
              {totalDurationMs > 0 && (
                <span className="text-slate-400 font-mono">
                  {record.meta.modelUsed} · {totalDurationMs} ms · kroków: {agentTrace.length}
                </span>
              )}
            </div>
          </div>

          {/* Zobowiązania dla rozliczenia */}
          {(record.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Zasady wyłapane przez Specjalistę do kontroli przyszłych faktur:
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-700">
                {record.zobowiazaniaIAlertyDlaRozliczenia.map((z, i) => (
                  <li key={i}>{z}</li>
                ))}
              </ul>
            </div>
          )}

          {showRawJson && (
            <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-[10px] font-mono overflow-x-auto max-h-80">
              {JSON.stringify(record, null, 2)}
            </pre>
          )}

          {/* Dolny pasek akcji */}
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            {onOpenSettlementsForSite && selectedSiteObj ? (
              <button
                type="button"
                onClick={() => onOpenSettlementsForSite(selectedSiteObj.name)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 text-xs font-bold cursor-pointer"
              >
                <span>Przejdź do Rozliczeń budowy „{selectedSiteObj.name}”</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              disabled={saving || !selectedSiteId}
              onClick={() => void handleSaveContract(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Zapisz warunki umowy na budowie
            </button>
          </div>
        </div>
      </div>

      {/* Modal Kreatora Wprowadzenia Umowy / Kontraktu */}
      {wizardOpen && (
        <div
          className="fixed inset-0 z-[95] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget && selectedSiteId && !saving) {
              setWizardOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <header className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-xl bg-amber-400 text-slate-950 shrink-0">
                  <ScrollText className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-black truncate">
                    Kreator wprowadzenia: {record.dokument.typ}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    Przełączono na Specjalistę ds. Umów · {record.dostawca.nazwa}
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
            </header>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-1">
                <div className="font-bold text-indigo-950">
                  Rozpoznano: {MODEL_LABELS[settlementModel]} ({items.length} etapów/poz.)
                </div>
                <p className="text-[11px] text-slate-700">{record.streszczeniePl}</p>
              </div>

              {/* 1. Budowa */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-slate-900">
                  1. Przypisz umowę do budowy (wymagane)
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
                      <strong>„{record.budowa.surowyTekstZBudowy}”</strong> jako alias wybranej
                      budowy
                    </span>
                  </label>
                )}
              </div>

              {/* 2. Uzupełnienie wykropkowanych danych (opcjonalnie od razu w kreatorze) */}
              {!isFieldOnly && missingFields.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5">
                  <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    2. Wzór ma wykropkowane pola — uzupełnij teraz lub później:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-1">
                        Numer umowy
                      </label>
                      <input
                        type="text"
                        value={docNumber}
                        onChange={(e) => setDocNumber(e.target.value)}
                        placeholder="Np. UM/01/11/2026"
                        className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-1">
                        Stawka jedn. netto (opcjonalnie)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={bulkUnitRateInput}
                          onChange={(e) => setBulkUnitRateInput(e.target.value)}
                          placeholder="Np. 65,00"
                          className="flex-1 min-w-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={applyBulkUnitRate}
                          className="px-2 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Wstaw
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              {selectedSiteId ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setWizardOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
                >
                  Podgląd szczegółów
                </button>
              ) : (
                <span className="text-[11px] text-amber-700 font-semibold">
                  Wybierz budowę, aby zapisać umowę
                </span>
              )}

              <button
                type="button"
                disabled={saving || !selectedSiteId}
                onClick={() => void handleSaveContract(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Zatwierdź i zapisz umowę
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
