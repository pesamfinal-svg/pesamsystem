'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Code2,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import type {
  SiteDossierRecord,
  SiteDossierTaxonomyEntry,
} from '@/lib/fintable/types';

interface SiteDossierModalProps {
  siteName: string;
  onClose: () => void;
}

type DossierTab = 'MONTHS' | 'SUPPLIERS' | 'MATERIALS' | 'AI' | 'CUSTOM' | 'JSON';

function fmtPln(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export const SiteDossierModal: React.FC<SiteDossierModalProps> = ({
  siteName,
  onClose,
}) => {
  const { firebaseUser } = useAuth();
  const [dossier, setDossier] = useState<SiteDossierRecord | null>(null);
  const [taxonomy, setTaxonomy] = useState<SiteDossierTaxonomyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [rebuilding, setRebuilding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<DossierTab>('MONTHS');

  // Formularz dodawania wpisu z rejestrem taksonomii (wybierz najpierw z istniejących)
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>('material_checks');
  const [creatingNewSection, setCreatingNewSection] = useState(false);
  const [newSectionLabel, setNewSectionLabel] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');
  const [entryTitle, setEntryTitle] = useState('');
  const [entrySummary, setEntrySummary] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      const res = await fetch(
        `/api/fintable/os/site-dossiers?siteName=${encodeURIComponent(siteName)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        dossier?: SiteDossierRecord;
        taxonomy?: SiteDossierTaxonomyEntry[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.dossier) {
        throw new Error(json.error || 'Nie udało się załadować Teczki JSON Budowy.');
      }
      setDossier(json.dossier);
      if (Array.isArray(json.taxonomy)) {
        setTaxonomy(json.taxonomy);
        if (json.taxonomy.length > 0 && !json.taxonomy.some((t) => t.key === selectedSectionKey)) {
          setSelectedSectionKey(json.taxonomy[0].key);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania teczki.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, siteName, selectedSectionKey]);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  const handleRebuild = async () => {
    setRebuilding(true);
    setErrorMsg(null);
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      const res = await fetch('/api/fintable/os/site-dossiers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'REBUILD', siteName }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        dossier?: SiteDossierRecord;
        taxonomy?: SiteDossierTaxonomyEntry[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.dossier) {
        throw new Error(json.error || 'Nie udało się przeliczyć Teczki.');
      }
      setDossier(json.dossier);
      if (Array.isArray(json.taxonomy)) setTaxonomy(json.taxonomy);
      setNoticeMsg('Przeliczono i zaktualizowano Teczkę JSON Budowy z pełnej historii.');
      setTimeout(() => setNoticeMsg(null), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd przeliczania.');
    } finally {
      setRebuilding(false);
    }
  };

  const handleAddCustomEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const sectionKeyOrLabel = creatingNewSection ? newSectionLabel.trim() : selectedSectionKey;
    if (!sectionKeyOrLabel || !entryTitle.trim() || !entrySummary.trim()) return;
    setSavingEntry(true);
    setErrorMsg(null);
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      const res = await fetch('/api/fintable/os/site-dossiers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'ADD_CUSTOM_ENTRY',
          siteName,
          sectionKeyOrLabel,
          sectionDescription: creatingNewSection ? newSectionDesc.trim() : undefined,
          allowCreateNewSection: creatingNewSection,
          title: entryTitle.trim(),
          summary: entrySummary.trim(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        dossier?: SiteDossierRecord;
        taxonomy?: SiteDossierTaxonomyEntry[];
        resolvedKey?: string;
        matchedExistingTaxonomy?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success || !json.dossier) {
        throw new Error(json.error || 'Nie udało się zapisać wpisu.');
      }
      setDossier(json.dossier);
      if (Array.isArray(json.taxonomy)) setTaxonomy(json.taxonomy);
      if (json.resolvedKey) setSelectedSectionKey(json.resolvedKey);
      setCreatingNewSection(false);
      setNewSectionLabel('');
      setNewSectionDesc('');
      setEntryTitle('');
      setEntrySummary('');
      setNoticeMsg(
        json.matchedExistingTaxonomy
          ? `Zapisano wpis w istniejącej sekcji kanonicznej: "${json.resolvedKey}" (uniknięto duplikatu).`
          : `Zarejestrowano nową sekcję "${json.resolvedKey}" w globalnym słowniku i zapisano wpis.`
      );
      setTimeout(() => setNoticeMsg(null), 6000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu wpisu.');
    } finally {
      setSavingEntry(false);
    }
  };

  const downloadJson = () => {
    if (!dossier) return;
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dossier.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthEntries = dossier
    ? Object.values(dossier.miesiace || {}).sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    : [];
  const customSections = dossier ? Object.values(dossier.sekcjeDodatkowe || {}) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        {/* Nagłówek */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-black">
                Żywa Teczka JSON Budowy: {siteName}
              </h3>
              <p className="text-[11px] text-slate-300">
                Skategoryzowane dane pochodne (rozliczenia, dostawcy, indeks materiałów, wnioski AI i kontrolowane sekcje dodatkowe)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rebuilding || loading}
              onClick={() => void handleRebuild()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rebuilding ? 'animate-spin' : ''}`} />
              <span>Przelicz z historii</span>
            </button>
            {dossier && (
              <button
                type="button"
                onClick={downloadJson}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Treść */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {noticeMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
              ✅ {noticeMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800">
              ❌ {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Ładowanie Teczki JSON Budowy...
            </div>
          ) : dossier ? (
            <>
              {/* KPI */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Faktury netto</div>
                  <div className="text-sm font-black font-mono text-indigo-950 mt-0.5">
                    {fmtPln(dossier.bilansCalkowity.sumaFakturNetto)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Rabaty netto</div>
                  <div className="text-sm font-black font-mono text-emerald-950 mt-0.5">
                    {fmtPln(dossier.bilansCalkowity.zaoszczedzonyRabatNetto)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Drobne wydatki</div>
                  <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                    {fmtPln(dossier.bilansCalkowity.sumaDrobnychWydatkow)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Podpisane FV</div>
                  <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                    {dossier.bilansCalkowity.procentPodpisanychFaktur}%
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Indeks materiałów</div>
                  <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                    {dossier.indeksMaterialow.length} poz.
                  </div>
                </div>
              </div>

              {/* Zakładki */}
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                {(
                  [
                    { id: 'MONTHS', label: `Miesiące (${monthEntries.length})` },
                    { id: 'SUPPLIERS', label: `Dostawcy (${dossier.dostawcy.length})` },
                    { id: 'MATERIALS', label: `Indeks materiałów (${dossier.indeksMaterialow.length})` },
                    { id: 'AI', label: `Wnioski AI (${dossier.wiedzaZRaportowAi.length})` },
                    { id: 'CUSTOM', label: `Sekcje dodatkowe (${customSections.length})` },
                    { id: 'JSON', label: 'Surowy JSON' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      tab === t.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'MONTHS' && (
                <div className="space-y-2">
                  {monthEntries.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center py-6">
                      Brak rozliczonych miesięcy — kliknij „Przelicz z historii” lub zatwierdź pierwsze rozliczenie.
                    </div>
                  ) : (
                    monthEntries.map((m) => (
                      <div
                        key={m.monthKey}
                        className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-black text-slate-900 mr-2">{m.monthKey}</span>
                          <span className="text-slate-600">
                            Rozliczeń: {m.liczbaRozliczen} · Podpisane FV: {m.podpisaneFaktury}/{m.wszystkieFaktury}
                          </span>
                        </div>
                        <div className="font-mono font-bold text-slate-900">
                          FV: {fmtPln(m.sumaFakturNetto)} · Rabat: {fmtPln(m.zaoszczedzonyRabatNetto)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'SUPPLIERS' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Dostawca</th>
                        <th className="px-3 py-2 text-right">Faktury netto</th>
                        <th className="px-3 py-2 text-right">Rabat</th>
                        <th className="px-3 py-2 text-right">Rozliczeń</th>
                        <th className="px-3 py-2 text-left">Ostatni zakup</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dossier.dostawcy.map((s) => (
                        <tr key={s.supplierNip || s.supplierName}>
                          <td className="px-3 py-2 font-bold text-slate-900">{s.supplierName}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmtPln(s.sumaFakturNetto)}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700">
                            {fmtPln(s.zaoszczedzonyRabatNetto)}
                          </td>
                          <td className="px-3 py-2 text-right">{s.liczbaRozliczen}</td>
                          <td className="px-3 py-2 font-mono text-slate-500">{s.ostatniZakupDate || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'MATERIALS' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Materiał</th>
                        <th className="px-3 py-2 text-right">Łączna ilość</th>
                        <th className="px-3 py-2 text-right">Suma netto</th>
                        <th className="px-3 py-2 text-left">Dostawcy</th>
                        <th className="px-3 py-2 text-left">Ostatni dok.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dossier.indeksMaterialow.slice(0, 50).map((m) => (
                        <tr key={m.normalizedName}>
                          <td className="px-3 py-2 font-semibold text-slate-900">{m.productName}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {m.totalQuantity} {m.unit}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">{fmtPln(m.totalNet)}</td>
                          <td className="px-3 py-2 text-slate-600">{m.suppliers.join(', ')}</td>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {m.lastDocumentNumber || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'AI' && (
                <div className="space-y-2.5">
                  {dossier.wiedzaZRaportowAi.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center py-6">
                      Brak zapisanych wniosków AI — wygeneruj pierwszy raport w Agencie Raportowcu.
                    </div>
                  ) : (
                    dossier.wiedzaZRaportowAi.map((w) => (
                      <div key={w.reportId} className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-slate-900">{w.title}</span>
                          <span className="font-mono text-[10px] text-slate-500">{w.monthKey || w.generatedAtIso.slice(0, 10)}</span>
                        </div>
                        {w.adHocPrompt && (
                          <div className="text-[11px] font-bold text-indigo-800">Pytanie: „{w.adHocPrompt}”</div>
                        )}
                        <div className="text-slate-700">{w.summary}</div>
                        {w.recommendation && (
                          <div className="text-[11px] font-bold text-emerald-800">→ {w.recommendation}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'CUSTOM' && (
                <div className="space-y-4">
                  {/* Formularz z kontrolowaną taksonomią */}
                  <form
                    onSubmit={(e) => void handleAddCustomEntry(e)}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5"
                  >
                    <div className="text-xs font-black text-indigo-950">
                      Dodaj wpis do sekcji dodatkowej (najpierw wybierz z istniejących kategorii)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        disabled={creatingNewSection}
                        value={selectedSectionKey}
                        onChange={(e) => setSelectedSectionKey(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold flex-1 min-w-[220px] disabled:opacity-50"
                      >
                        {taxonomy.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.label} ({t.key})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setCreatingNewSection((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-bold text-indigo-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {creatingNewSection ? 'Wróć do istniejących' : 'Żadna nie pasuje — nowa sekcja'}
                      </button>
                    </div>

                    {creatingNewSection && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newSectionLabel}
                          onChange={(e) => setNewSectionLabel(e.target.value)}
                          placeholder="Nazwa nowej sekcji (system sprawdzi czy nie istnieje podobna)..."
                          className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={newSectionDesc}
                          onChange={(e) => setNewSectionDesc(e.target.value)}
                          placeholder="Krótki opis dla innych budów i agentów..."
                          className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={entryTitle}
                        onChange={(e) => setEntryTitle(e.target.value)}
                        placeholder="Tytuł wpisu..."
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={entrySummary}
                        onChange={(e) => setEntrySummary(e.target.value)}
                        placeholder="Treść / ustalenie..."
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingEntry || !entryTitle.trim() || !entrySummary.trim()}
                        className="rounded-lg bg-indigo-700 hover:bg-indigo-800 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                      >
                        {savingEntry ? 'Zapisywanie...' : 'Zapisz w Teczce Budowy'}
                      </button>
                    </div>
                  </form>

                  {customSections.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center py-4">
                      Brak jeszcze dodatkowych wpisów dla tej budowy.
                    </div>
                  ) : (
                    customSections.map((sec) => (
                      <div key={sec.taxonomyKey} className="rounded-xl border border-slate-200 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-black text-slate-900">{sec.label}</span>
                          <span className="font-mono text-[10px] text-slate-500">{sec.taxonomyKey}</span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {sec.entries.map((ent) => (
                            <div key={ent.id} className="py-1.5 text-xs">
                              <div className="font-bold text-slate-800">{ent.title}</div>
                              <div className="text-slate-600">{ent.summary}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'JSON' && (
                <div className="rounded-xl border border-slate-200 bg-slate-950 text-emerald-200 p-4 overflow-x-auto max-h-96">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-2">
                    <Code2 className="h-3.5 w-3.5" /> {dossier.id}.json ({dossier.formatVersion})
                  </div>
                  <pre className="text-[11px] font-mono whitespace-pre-wrap">
                    {JSON.stringify(dossier, null, 2)}
                  </pre>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
