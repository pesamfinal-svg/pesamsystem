'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bot,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
  Undo2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import type {
  ConstructionSite,
  DirectorLineOverride,
  GeneratedExecutiveReport,
  OperatorProfile,
  SettlementReportRecord,
} from '@/lib/fintable/types';

interface DirectorDeskWorkspaceProps {
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  getAuthToken: () => Promise<string | null>;
}

type DirectorFilter =
  | 'TO_DIRECTOR'
  | 'ROUTED_TO_ME'
  | 'TO_BOSS'
  | 'APPROVED'
  | 'ALL';

type RowFilter = 'ALL' | 'DIFFS' | 'DISCOUNT' | 'EDITED';

type SortKey = 'lp' | 'product' | 'wz' | 'fvNet' | 'wzNet' | 'diff' | 'category';

const SUGGESTED_CATEGORIES = [
  'Narzędzia i osprzęt',
  'Materiały budowlane',
  'Sucha zabudowa (G-K)',
  'Chemia budowlana / kleje',
  'Elektryka',
  'Hydraulika / HVAC',
  'Izolacje / ocieplenie',
  'BHP i ochrona',
  'Transport / HDS / palety',
  'Łączniki / gwoździe / śruby',
  'Inne / koszty ogólne',
];

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function stageBadge(stage: SettlementReportRecord['obiegAkceptacji']['etap']): {
  label: string;
  cls: string;
} {
  switch (stage) {
    case 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA':
      return { label: 'Do podpisu Dyrektora', cls: 'bg-amber-50 text-amber-900 border-amber-300' };
    case 'PODPISANE_DYREKTOR_DO_PREZESA':
      return { label: 'Do podpisu Prezesa', cls: 'bg-indigo-50 text-indigo-900 border-indigo-300' };
    case 'ZATWIERDZONE_PREZES':
      return { label: 'Zatwierdzone', cls: 'bg-emerald-50 text-emerald-900 border-emerald-300' };
    default:
      return { label: 'Uwagi / Biuro', cls: 'bg-rose-50 text-rose-900 border-rose-300' };
  }
}

export function DirectorDeskWorkspace({
  constructionSites,
  activeOperator,
  getAuthToken,
}: DirectorDeskWorkspaceProps) {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);
  const [aiReports, setAiReports] = useState<GeneratedExecutiveReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [queueFilter, setQueueFilter] = useState<DirectorFilter>('TO_DIRECTOR');
  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'sheet' | 'report'>('sheet');

  // Spreadsheet state
  const [draftEdits, setDraftEdits] = useState<Record<string, DirectorLineOverride>>({});
  const [dirty, setDirty] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);
  const [rowSearch, setRowSearch] = useState('');
  const [rowFilter, setRowFilter] = useState<RowFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('lp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // AI Report & Decision state
  const [generatingAi, setGeneratingAi] = useState(false);
  const [directorComment, setDirectorComment] = useState('');
  const [stamping, setStamping] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [srRes, aiRes] = await Promise.all([
        fetch('/api/fintable/os/settlement-reports', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/report-agent', { headers, cache: 'no-store' }),
      ]);
      const srJson = (await srRes.json()) as {
        success?: boolean;
        reports?: SettlementReportRecord[];
        error?: string;
      };
      if (!srRes.ok || !srJson.success) {
        setError(srJson.error || 'Nie udało się pobrać rozliczeń dla Dyrekcji.');
      } else {
        const list = srJson.reports ?? [];
        setReports(list);
        setSelectedReportId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null
        );
      }
      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as {
          success?: boolean;
          reports?: GeneratedExecutiveReport[];
        };
        if (aiJson.success) {
          setAiReports(aiJson.reports ?? []);
        }
      }
    } catch {
      setError('Błąd połączenia przy ładowaniu Pulpitu Dyrekcji.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allSiteOptions = useMemo(() => {
    const names = new Set<string>(constructionSites.map((s) => s.name));
    for (const r of reports) {
      if (r.meta?.siteName) names.add(r.meta.siteName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [constructionSites, reports]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      if (r.meta?.monthKey) set.add(r.meta.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      const stage = r.obiegAkceptacji?.etap;
      if (queueFilter === 'TO_DIRECTOR' && stage !== 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA') return false;
      if (
        queueFilter === 'ROUTED_TO_ME' &&
        r.obiegAkceptacji?.routing?.assignedToUid !== activeOperator.id
      ) {
        return false;
      }
      if (queueFilter === 'TO_BOSS' && stage !== 'PODPISANE_DYREKTOR_DO_PREZESA') return false;
      if (queueFilter === 'APPROVED' && stage !== 'ZATWIERDZONE_PREZES') return false;
      if (siteFilter !== 'ALL' && r.meta?.siteName !== siteFilter) return false;
      if (monthFilter !== 'ALL' && r.meta?.monthKey !== monthFilter) return false;
      return true;
    });
  }, [reports, queueFilter, siteFilter, monthFilter, activeOperator.id]);

  const counts = useMemo(() => {
    return {
      toDirector: reports.filter((r) => r.obiegAkceptacji?.etap === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA')
        .length,
      routedToMe: reports.filter((r) => r.obiegAkceptacji?.routing?.assignedToUid === activeOperator.id)
        .length,
      toBoss: reports.filter((r) => r.obiegAkceptacji?.etap === 'PODPISANE_DYREKTOR_DO_PREZESA').length,
      approved: reports.filter((r) => r.obiegAkceptacji?.etap === 'ZATWIERDZONE_PREZES').length,
      all: reports.length,
    };
  }, [reports, activeOperator.id]);

  const selectedReport = useMemo(() => {
    return (
      filteredReports.find((r) => r.id === selectedReportId) ??
      reports.find((r) => r.id === selectedReportId) ??
      filteredReports[0] ??
      null
    );
  }, [filteredReports, reports, selectedReportId]);

  useEffect(() => {
    setDraftEdits(selectedReport?.korektyDyrektora ?? {});
    setDirty(false);
    setRowSearch('');
    setRowFilter('ALL');
  }, [selectedReport?.id, selectedReport?.korektyDyrektora]);

  const linkedAiReports = useMemo(() => {
    if (!selectedReport) return [];
    return aiReports.filter((ar) => ar.reportIds?.includes(selectedReport.id));
  }, [aiReports, selectedReport]);

  const updateLineEdit = (lineId: string, patch: Partial<DirectorLineOverride>) => {
    setDraftEdits((prev) => ({
      ...prev,
      [lineId]: {
        ...(prev[lineId] ?? {}),
        ...patch,
      },
    }));
    setDirty(true);
    setNotice(null);
  };

  const handleSaveEdits = async () => {
    if (!selectedReport) return;
    setSavingEdits(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SAVE_DIRECTOR_EDITS',
          reportId: selectedReport.id,
          operatorName: activeOperator.name,
          directorEdits: draftEdits,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: SettlementReportRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        setError(json.error || 'Nie udało się zapisać zmian w arkuszu.');
      } else {
        setReports((prev) => prev.map((r) => (r.id === json.report!.id ? json.report! : r)));
        setDirty(false);
        setNotice('✅ Zapisano zmiany Dyrektora w arkuszu rozliczenia.');
      }
    } catch {
      setError('Błąd połączenia podczas zapisu arkusza.');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleGenerateAiReport = async () => {
    if (!selectedReport) return;
    setGeneratingAi(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/report-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportIds: [selectedReport.id],
          monthKey: selectedReport.meta?.monthKey,
          saveToHistory: true,
          adHocPrompt: `Raport dla Dyrekcji (budowa: ${selectedReport.meta.siteName}, dostawca: ${selectedReport.meta.supplierName}). Podsumuj spięcie FV↔WZ, podpisane dokumenty, reguły budowy i kluczowe wnioski.`,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: GeneratedExecutiveReport;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        setError(json.error || 'Nie udało się wygenerować raportu AI.');
      } else {
        setAiReports((prev) => [json.report!, ...prev]);
        setActiveTab('report');
        setNotice('✅ Wygenerowano raport AI dla tego rozliczenia.');
      }
    } catch {
      setError('Błąd połączenia z Agentem Raportowcem.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleStamp = async (decision: 'ZAAKCEPTOWANO' | 'UWAGI') => {
    if (!selectedReport) return;
    setStamping(true);
    setError(null);
    setNotice(null);
    try {
      if (dirty) {
        await handleSaveEdits();
      }
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'STAMP_APPROVAL',
          reportId: selectedReport.id,
          stampRole: 'DYREKTOR',
          operatorName: activeOperator.name,
          decision,
          comment: directorComment.trim(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: SettlementReportRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        setError(json.error || 'Nie udało się zapisać decyzji Dyrektora.');
      } else {
        setReports((prev) => prev.map((r) => (r.id === json.report!.id ? json.report! : r)));
        setDirectorComment('');
        setNotice(
          decision === 'ZAAKCEPTOWANO'
            ? '✅ Podpisano jako Dyrektor i przekazano do Pulpitu Szefa.'
            : '↩️ Zgłoszono uwagi i zwrócono rozliczenie do Biura.'
        );
      }
    } catch {
      setError('Błąd połączenia podczas zatwierdzania.');
    } finally {
      setStamping(false);
    }
  };

  const sheetRows = useMemo(() => {
    if (!selectedReport) return [];
    const base = selectedReport.powiazaniaPozycji ?? [];
    const q = rowSearch.trim().toLowerCase();

    const mapped = base.map((m) => {
      const ov = draftEdits[m.id] ?? {};
      const fvNet = m.invoiceNetValue ?? 0;
      const wzNet = m.wzTotalNetMatched ?? 0;
      const diff = Math.round((fvNet - wzNet) * 100) / 100;
      const category = ov.category ?? '';
      const site = ov.reassignedSiteName || selectedReport.meta.siteName;
      const note = ov.directorNote ?? '';
      const isEdited = Boolean(
        ov.category?.trim() ||
          (ov.reassignedSiteName && ov.reassignedSiteName !== selectedReport.meta.siteName) ||
          ov.directorNote?.trim()
      );
      return { m, ov, fvNet, wzNet, diff, category, site, note, isEdited };
    });

    const filtered = mapped.filter((row) => {
      if (rowFilter === 'DIFFS' && Math.abs(row.diff) <= 0.005) return false;
      if (rowFilter === 'DISCOUNT' && row.m.status !== 'MATCHED_WITH_DISCOUNT') return false;
      if (rowFilter === 'EDITED' && !row.isEdited) return false;
      if (q) {
        const hay = `${row.m.invoiceProductName} ${row.m.invoiceNumber} ${row.m.wzSources
          .map((s) => s.wzNumber)
          .join(' ')} ${row.category} ${row.site} ${row.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'product':
          return a.m.invoiceProductName.localeCompare(b.m.invoiceProductName, 'pl') * mul;
        case 'wz':
          return (
            (a.m.wzSources[0]?.wzNumber ?? '').localeCompare(b.m.wzSources[0]?.wzNumber ?? '', 'pl') *
            mul
          );
        case 'fvNet':
          return (a.fvNet - b.fvNet) * mul;
        case 'wzNet':
          return (a.wzNet - b.wzNet) * mul;
        case 'diff':
          return (a.diff - b.diff) * mul;
        case 'category':
          return a.category.localeCompare(b.category, 'pl') * mul;
        default:
          return (a.m.invoiceLineLp - b.m.invoiceLineLp) * mul;
      }
    });

    return filtered;
  }, [selectedReport, draftEdits, rowSearch, rowFilter, sortKey, sortDir]);

  const sheetTotals = useMemo(() => {
    const fvNet = sheetRows.reduce((s, r) => s + r.fvNet, 0);
    const wzNet = sheetRows.reduce((s, r) => s + r.wzNet, 0);
    const diff = Math.round((fvNet - wzNet) * 100) / 100;
    const editedCount = sheetRows.filter((r) => r.isEdited).length;
    return { fvNet, wzNet, diff, editedCount };
  }, [sheetRows]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExportExcel = () => {
    if (!selectedReport) return;
    const rows = (selectedReport.powiazaniaPozycji ?? []).map((m) => {
      const ov = draftEdits[m.id] ?? {};
      const fvNet = m.invoiceNetValue ?? 0;
      const wzNet = m.wzTotalNetMatched ?? 0;
      return {
        Lp: m.invoiceLineLp,
        Faktura: m.invoiceNumber,
        Pozycja: m.invoiceProductName,
        'Ilość FV': m.invoiceQuantity,
        'J.m.': m.invoiceUnit,
        'Podpięte WZ': m.wzSources
          .map((s) => `${s.wzNumber} (Lp ${s.wzLineLp}: ${s.wzQuantityAllocated} ${s.wzUnit})`)
          .join(' + '),
        'FV netto (zł)': fvNet,
        'WZ netto (zł)': wzNet,
        'Różnica (zł)': Math.round((fvNet - wzNet) * 100) / 100,
        Status: m.status,
        'Kategoria (Dyrektor)': ov.category ?? '',
        'Budowa (Dyrektor)': ov.reassignedSiteName || selectedReport.meta.siteName,
        'Notatka Dyrektora': ov.directorNote ?? '',
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Arkusz Dyrekcji');
    const safeNum = selectedReport.meta.invoiceNumbers[0]?.replace(/[^a-zA-Z0-9_-]/g, '_') || selectedReport.id;
    XLSX.writeFile(wb, `DYREKCJA_${safeNum}.xlsx`);
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Top header */}
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Pulpit Dyrekcji (DYREKCJA) — Arkusz rozliczeń i Raport AI
            </h2>
            <p className="text-[11px] text-slate-500">
              Przeglądaj spięte pakiety FV ↔ WZ, przypisuj kategorie i budowy w arkuszu a&apos;la Excel, sprawdź raport AI i przekaż do Szefa.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Odśwież
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-emerald-900 font-semibold">
          {notice}
        </div>
      )}

      {/* Queue filter chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'TO_DIRECTOR', label: `Do podpisu Dyrektora (${counts.toDirector})` },
            { id: 'ROUTED_TO_ME', label: `Wysłane do mnie (${counts.routedToMe})` },
            { id: 'TO_BOSS', label: `Do podpisu Prezesa (${counts.toBoss})` },
            { id: 'APPROVED', label: `Zatwierdzone (${counts.approved})` },
            { id: 'ALL', label: `Wszystkie (${counts.all})` },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setQueueFilter(c.id)}
            className={`px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer transition ${
              queueFilter === c.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}

        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="ml-auto rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800"
        >
          <option value="ALL">Wszystkie budowy</option>
          {allSiteOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800"
        >
          <option value="ALL">Wszystkie miesiące</option>
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Main layout: compact settlement list + wide Excel/AI desk */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* Left queue */}
        <aside className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 font-extrabold text-slate-800">
            Rozliczenia ({filteredReports.length})
          </div>
          {loading ? (
            <div className="p-6 text-center text-slate-500">Ładuję rozliczenia…</div>
          ) : filteredReports.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              Brak rozliczeń w wybranym filtrze.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[70vh] overflow-y-auto">
              {filteredReports.map((r) => {
                const active = selectedReport?.id === r.id;
                const badge = stageBadge(r.obiegAkceptacji?.etap);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedReportId(r.id)}
                    className={`w-full text-left px-3.5 py-3 space-y-1 transition cursor-pointer ${
                      active ? 'bg-indigo-50/80 border-l-4 border-l-indigo-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono font-extrabold text-slate-900 truncate">
                        {r.meta.invoiceNumbers.join(', ') || r.id}
                      </span>
                      <span className="font-mono font-bold text-slate-800 shrink-0">
                        {fmtPln(r.bilans?.sumaFakturNetto)}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700 truncate flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                      {r.meta.siteName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{r.meta.supplierName}</div>
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className={`px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {r.meta.wzIdsMatched.length} WZ · {r.meta.monthKey}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right workspace */}
        <section className="xl:col-span-9 space-y-3">
          {!selectedReport ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
              Wybierz rozliczenie z listy po lewej stronie, aby otworzyć arkusz Dyrekcji.
            </div>
          ) : (
            <>
              {/* Settlement header card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-bold text-[11px]">
                        {selectedReport.meta.siteName}
                      </span>
                      <span className="font-black text-sm text-slate-900">
                        {selectedReport.meta.supplierName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          stageBadge(selectedReport.obiegAkceptacji?.etap).cls
                        }`}
                      >
                        {stageBadge(selectedReport.obiegAkceptacji?.etap).label}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-600">
                      FV: <strong className="text-slate-900">{selectedReport.meta.invoiceNumbers.join(', ')}</strong> · WZ ({selectedReport.meta.wzNumbersMatched.length}):{' '}
                      {selectedReport.meta.wzNumbersMatched.join(', ') || 'brak'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 font-mono">
                    <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-2.5 py-1.5 text-right">
                      <div className="text-[9px] font-sans font-bold uppercase text-blue-700">FV netto</div>
                      <div className="font-black text-slate-900">{fmtPln(selectedReport.bilans?.sumaFakturNetto)}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right">
                      <div className="text-[9px] font-sans font-bold uppercase text-slate-600">WZ netto</div>
                      <div className="font-black text-slate-900">{fmtPln(selectedReport.bilans?.sumaSparowanychWzNetto)}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-right">
                      <div className="text-[9px] font-sans font-bold uppercase text-emerald-700">Rabat</div>
                      <div className="font-black text-emerald-900">{fmtPln(selectedReport.bilans?.zaoszczedzonyRabatNetto)}</div>
                    </div>
                  </div>
                </div>

                {/* Audit explanations attached by Biuro */}
                {selectedReport.wyjasnieniaAudytuAi && selectedReport.wyjasnieniaAudytuAi.length > 0 && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-2 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-900 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Wyjaśnienia audytu AI dołączone przez Biuro ({selectedReport.wyjasnieniaAudytuAi.length})
                    </div>
                    {selectedReport.wyjasnieniaAudytuAi.map((e) => (
                      <div key={e.id} className="text-[11px] text-purple-950">
                        {e.productName ? <strong>{e.productName}: </strong> : null}
                        {e.explanationPl}
                      </div>
                    ))}
                  </div>
                )}

                {/* Sub-tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveTab('sheet')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                        activeTab === 'sheet' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      Arkusz rozliczenia (Excel · {selectedReport.powiazaniaPozycji?.length ?? 0} poz.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('report')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                        activeTab === 'report' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5 text-purple-700" />
                      Raport AI &amp; Ślad ({linkedAiReports.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Excel (.xlsx)
                    </button>
                    {activeTab === 'sheet' && (
                      <button
                        type="button"
                        disabled={savingEdits || !dirty}
                        onClick={() => void handleSaveEdits()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-bold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingEdits ? 'Zapisuję…' : dirty ? 'Zapisz zmiany w arkuszu *' : 'Zapisano'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {activeTab === 'sheet' ? (
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                  {/* Excel toolbar */}
                  <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={rowSearch}
                        onChange={(e) => setRowSearch(e.target.value)}
                        placeholder="Szukaj pozycji, numeru WZ, kategorii, budowy…"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'ALL', label: 'Wszystkie' },
                          { id: 'DIFFS', label: 'Różnice' },
                          { id: 'DISCOUNT', label: 'Z rabatem' },
                          { id: 'EDITED', label: `Zmienione (${sheetTotals.editedCount})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setRowFilter(f.id)}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            rowFilter === f.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Spreadsheet datalist for category suggestions */}
                  <datalist id="director-category-suggestions">
                    {SUGGESTED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>

                  <div className="overflow-x-auto max-h-[58vh] overflow-y-auto">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600 border-b border-slate-300">
                        <tr>
                          <th className="p-2 cursor-pointer select-none" onClick={() => toggleSort('lp')}>
                            Lp <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 cursor-pointer select-none min-w-[200px]" onClick={() => toggleSort('product')}>
                            Pozycja na FV <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 cursor-pointer select-none min-w-[140px]" onClick={() => toggleSort('wz')}>
                            Podpięte WZ <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 text-right">Ilość</th>
                          <th className="p-2 text-right cursor-pointer select-none" onClick={() => toggleSort('fvNet')}>
                            FV netto <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 text-right cursor-pointer select-none" onClick={() => toggleSort('wzNet')}>
                            WZ netto <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 text-right cursor-pointer select-none" onClick={() => toggleSort('diff')}>
                            Różnica <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 min-w-[160px] cursor-pointer select-none" onClick={() => toggleSort('category')}>
                            Kategoria (Dyrektor) <ArrowUpDown className="w-2.5 h-2.5 inline" />
                          </th>
                          <th className="p-2 min-w-[170px]">Budowa (przepisz)</th>
                          <th className="p-2 min-w-[190px]">Notatka Dyrektora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sheetRows.map((row) => (
                          <tr
                            key={row.m.id}
                            className={`${
                              row.isEdited
                                ? 'bg-indigo-50/40'
                                : Math.abs(row.diff) > 0.005
                                  ? 'bg-amber-50/40'
                                  : 'bg-white'
                            } hover:bg-slate-50`}
                          >
                            <td className="p-2 font-mono text-slate-500">{row.m.invoiceLineLp}</td>
                            <td className="p-2">
                              <div className="font-bold text-slate-900">{row.m.invoiceProductName}</div>
                              <div className="text-[10px] font-mono text-slate-500">{row.m.invoiceNumber}</div>
                            </td>
                            <td className="p-2 font-mono text-[10px] text-blue-900">
                              {row.m.wzSources.length === 0
                                ? '—'
                                : row.m.wzSources
                                    .map((s) => `${s.wzNumber} (${s.wzQuantityAllocated} ${s.wzUnit})`)
                                    .join(', ')}
                            </td>
                            <td className="p-2 text-right font-mono whitespace-nowrap">
                              {row.m.invoiceQuantity} {row.m.invoiceUnit}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              {fmtPln(row.fvNet)}
                            </td>
                            <td className="p-2 text-right font-mono text-slate-700 whitespace-nowrap">
                              {fmtPln(row.wzNet)}
                            </td>
                            <td
                              className={`p-2 text-right font-mono font-bold whitespace-nowrap ${
                                Math.abs(row.diff) <= 0.005
                                  ? 'text-emerald-700'
                                  : row.diff < 0
                                    ? 'text-teal-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {row.diff > 0 ? '+' : ''}
                              {fmtPln(row.diff)}
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                list="director-category-suggestions"
                                value={row.category}
                                onChange={(e) =>
                                  updateLineEdit(row.m.id, { category: e.target.value })
                                }
                                placeholder="Wybierz / wpisz…"
                                className="w-full rounded border border-slate-200 focus:border-indigo-500 bg-white px-2 py-1 text-[11px] focus:outline-none"
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                value={row.site}
                                onChange={(e) =>
                                  updateLineEdit(row.m.id, { reassignedSiteName: e.target.value })
                                }
                                className="w-full rounded border border-slate-200 focus:border-indigo-500 bg-white px-1.5 py-1 text-[11px] focus:outline-none"
                              >
                                {allSiteOptions.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.note}
                                onChange={(e) =>
                                  updateLineEdit(row.m.id, { directorNote: e.target.value })
                                }
                                placeholder="Notatka…"
                                className="w-full rounded border border-slate-200 focus:border-indigo-500 bg-white px-2 py-1 text-[11px] focus:outline-none"
                              />
                            </td>
                          </tr>
                        ))}
                        {sheetRows.length === 0 && (
                          <tr>
                            <td colSpan={10} className="p-8 text-center text-slate-500">
                              Brak pozycji spełniających wybrany filtr.
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot className="sticky bottom-0 bg-slate-100 border-t-2 border-slate-300 font-mono font-extrabold text-slate-900">
                        <tr>
                          <td colSpan={4} className="p-2 font-sans text-right">
                            Suma widocznych ({sheetRows.length} poz.):
                          </td>
                          <td className="p-2 text-right whitespace-nowrap">{fmtPln(sheetTotals.fvNet)}</td>
                          <td className="p-2 text-right whitespace-nowrap">{fmtPln(sheetTotals.wzNet)}</td>
                          <td className="p-2 text-right whitespace-nowrap">
                            {sheetTotals.diff > 0 ? '+' : ''}
                            {fmtPln(sheetTotals.diff)}
                          </td>
                          <td colSpan={3} className="p-2 font-sans text-[10px] font-semibold text-slate-600">
                            Zmienione wiersze: {sheetTotals.editedCount}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-purple-700" />
                      Raporty AI powiązane z tym rozliczeniem ({linkedAiReports.length})
                    </div>
                    <button
                      type="button"
                      disabled={generatingAi}
                      onClick={() => void handleGenerateAiReport()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold cursor-pointer"
                    >
                      {generatingAi ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {generatingAi ? 'Mózg analizuje dane…' : 'Generuj / Odśwież raport AI'}
                    </button>
                  </div>

                  {linkedAiReports.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
                      Brak wygenerowanego raportu AI dla tego rozliczenia. Kliknij{' '}
                      <strong>„Generuj / Odśwież raport AI”</strong>, aby Agent Raportowiec przygotował raport ze śladem narzędzi.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {linkedAiReports.map((ar) => (
                        <ExecutiveReportRenderer key={ar.id} report={ar} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Bottom decision bar: Director -> Boss */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={directorComment}
                  onChange={(e) => setDirectorComment(e.target.value)}
                  placeholder="Krótki komentarz Dyrektora dla Szefa (lub powód zwrotu do Biura)…"
                  className="flex-1 min-w-[220px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                <button
                  type="button"
                  disabled={stamping}
                  onClick={() => void handleStamp('UWAGI')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 font-bold cursor-pointer disabled:opacity-50"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Zgłoś uwagi (Biuro)
                </button>
                <button
                  type="button"
                  disabled={stamping}
                  onClick={() => void handleStamp('ZAAKCEPTOWANO')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold shadow-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {stamping ? 'Zapisuję…' : 'Podpisz jako Dyrektor i przekaż do Szefa'}
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
