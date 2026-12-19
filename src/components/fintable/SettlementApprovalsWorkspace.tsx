'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  OperatorProfile,
  SettlementApprovalStage,
  SettlementReportRecord,
  SettlementVirtualStamp,
} from '@/lib/fintable/types';

interface SettlementApprovalsWorkspaceProps {
  activeOperator: OperatorProfile;
  getAuthToken: () => Promise<string | null>;
}

interface BossAiReportResponse {
  generatedAtIso: string;
  modelUsed: string;
  totals: {
    reportCount: number;
    totalInvoiceNet: number;
    totalWzMatchedNet: number;
    totalDiscountSavedNet: number;
    totalAlerts: number;
  };
  narrative: {
    tytul: string;
    podsumowanieZarzad: string;
    kluczoweWnioski: string[];
    ryzykaIAlerty: string[];
    rekomendacjaDecyzyjna: string;
  };
}

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function fmtDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pl-PL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function stageBadge(stage: SettlementApprovalStage): { label: string; cls: string } {
  switch (stage) {
    case 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA':
      return {
        label: '⏳ Do podpisu Dyrektora',
        cls: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      };
    case 'PODPISANE_DYREKTOR_DO_PREZESA':
      return {
        label: '⏳ Do podpisu Prezesa',
        cls: 'bg-purple-100 text-purple-900 border-purple-300',
      };
    case 'ZATWIERDZONE_PREZES':
      return {
        label: '🏆 Zatwierdzone (Prezes)',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      };
    default:
      return {
        label: '↩️ Do weryfikacji Biura',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
      };
  }
}

function VirtualStampCard({
  roleTitle,
  stamp,
  accent,
}: {
  roleTitle: string;
  stamp: SettlementVirtualStamp | undefined;
  accent: 'emerald' | 'indigo' | 'purple';
}) {
  const palette =
    accent === 'emerald'
      ? 'border-emerald-500/80 bg-emerald-50/70 text-emerald-950'
      : accent === 'indigo'
        ? 'border-indigo-500/80 bg-indigo-50/70 text-indigo-950'
        : 'border-purple-500/80 bg-purple-50/70 text-purple-950';

  if (!stamp) {
    return (
      <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-3 text-[11px] text-slate-400">
        <div className="font-mono font-black uppercase tracking-wider text-[10px]">
          {roleTitle}
        </div>
        <div className="mt-1 italic">Oczekuje na wirtualną pieczątkę...</div>
      </div>
    );
  }

  const isReturned = stamp.decyzja === 'UWAGI';
  return (
    <div
      className={`rounded-xl border-2 border-dashed p-3 text-[11px] font-mono ${
        isReturned ? 'border-rose-400 bg-rose-50/70 text-rose-950' : palette
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-black uppercase tracking-wider text-[10px]">
          {isReturned ? '⚠️ UWAGI' : '✓'} {roleTitle}
        </span>
        <span className="text-[9px] opacity-75">{fmtDateTime(stamp.czasIso)}</span>
      </div>
      <div className="font-sans font-bold text-xs mt-1">{stamp.osoba}</div>
      {stamp.komentarz && (
        <div className="font-sans text-[11px] mt-1 opacity-90 italic">„{stamp.komentarz}”</div>
      )}
    </div>
  );
}

export const SettlementApprovalsWorkspace: React.FC<SettlementApprovalsWorkspaceProps> = ({
  activeOperator,
  getAuthToken,
}) => {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<
    'ALL' | 'DYREKTOR' | 'PREZES' | 'APPROVED' | 'BIURO'
  >('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [commentByReportId, setCommentByReportId] = useState<Record<string, string>>({});
  const [stampingId, setStampingId] = useState<string | null>(null);
  const [jsonModalReport, setJsonModalReport] = useState<SettlementReportRecord | null>(null);

  const [bossReport, setBossReport] = useState<BossAiReportResponse | null>(null);
  const [generatingBossReport, setGeneratingBossReport] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = (await res.json()) as {
        success?: boolean;
        reports?: SettlementReportRecord[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać listy rozliczeń.');
      }
      setReports(Array.isArray(json.reports) ? json.reports : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania rozliczeń.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const counts = useMemo(() => {
    let forDirector = 0;
    let forPresident = 0;
    let approved = 0;
    let returned = 0;
    let totalInvoiceNet = 0;
    let totalDiscountNet = 0;
    for (const r of reports) {
      totalInvoiceNet += Number(r.bilans?.sumaFakturNetto ?? 0);
      totalDiscountNet += Number(r.bilans?.zaoszczedzonyRabatNetto ?? 0);
      const st = r.obiegAkceptacji?.etap;
      if (st === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA') forDirector++;
      else if (st === 'PODPISANE_DYREKTOR_DO_PREZESA') forPresident++;
      else if (st === 'ZATWIERDZONE_PREZES') approved++;
      else returned++;
    }
    return { forDirector, forPresident, approved, returned, totalInvoiceNet, totalDiscountNet };
  }, [reports]);

  const visibleReports = useMemo(() => {
    return reports.filter((r) => {
      const st = r.obiegAkceptacji?.etap;
      if (stageFilter === 'DYREKTOR') return st === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA';
      if (stageFilter === 'PREZES') return st === 'PODPISANE_DYREKTOR_DO_PREZESA';
      if (stageFilter === 'APPROVED') return st === 'ZATWIERDZONE_PREZES';
      if (stageFilter === 'BIURO') return st === 'DO_AKCEPTACJI_BIURA';
      return true;
    });
  }, [reports, stageFilter]);

  const handleStamp = async (
    reportId: string,
    stampRole: 'DYREKTOR' | 'PREZES',
    decision: 'ZAAKCEPTOWANO' | 'UWAGI'
  ) => {
    setStampingId(reportId);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'STAMP_APPROVAL',
          reportId,
          stampRole,
          operatorName: activeOperator.name,
          decision,
          comment: (commentByReportId[reportId] || '').trim(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: SettlementReportRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        throw new Error(json.error || 'Nie udało się zapisać pieczątki.');
      }
      setReports((prev) => prev.map((r) => (r.id === reportId ? json.report! : r)));
      setCommentByReportId((prev) => ({ ...prev, [reportId]: '' }));
      setNoticeMsg(
        decision === 'UWAGI'
          ? `Cofnięto rozliczenie do Biura z uwagami (${activeOperator.name}).`
          : stampRole === 'DYREKTOR'
            ? `Podpisano pieczątką Dyrektora (${activeOperator.name}) i przekazano do Prezesa.`
            : `Zatwierdzono ostatecznie pieczątką Prezesa (${activeOperator.name}).`
      );
      setTimeout(() => setNoticeMsg(null), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu podpisu.');
    } finally {
      setStampingId(null);
    }
  };

  const handleGenerateBossAiReport = async () => {
    setGeneratingBossReport(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'GENERATE_BOSS_AI_REPORT',
          reportIds: visibleReports.map((r) => r.id),
        }),
      });
      const json = (await res.json()) as BossAiReportResponse & {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wygenerować AI Raportu dla Szefa.');
      }
      setBossReport(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd generowania AI Raportu.');
    } finally {
      setGeneratingBossReport(false);
    }
  };

  const downloadJson = (rep: SettlementReportRecord) => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rep.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Nagłówek pulpitu Akceptacji Rozliczeń */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <span>Akceptacja Rozliczeń (Biuro → Dyrektor → Prezes) &amp; AI Raport dla Szefa</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Przegląd zaakceptowanych przez Biuro rozliczeń WZ ↔ FV z wirtualnymi pieczątkami, oceną AI oraz generatorem raportu zarządczego.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReports()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Odśwież</span>
          </button>
          <button
            type="button"
            disabled={generatingBossReport || visibleReports.length === 0}
            onClick={() => void handleGenerateBossAiReport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 hover:from-indigo-800 hover:to-purple-800 px-4 py-2 text-xs font-black text-white shadow-xs cursor-pointer disabled:opacity-40"
          >
            {generatingBossReport ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {generatingBossReport
                ? 'Generuję AI Raport dla Szefa...'
                : '✨ Generuj AI Raport dla Szefa'}
            </span>
          </button>
        </div>
      </div>

      {noticeMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span>✅ {noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2">
          <span>❌ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Karta AI Raportu dla Szefa */}
      {bossReport && (
        <div className="rounded-2xl border-2 border-indigo-300 bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950 text-white p-5 space-y-4 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/30 border border-purple-400/40 text-[10px] font-bold uppercase tracking-wider text-purple-100">
                <Bot className="h-3 w-3" /> AI Raport dla Zarządu · {bossReport.modelUsed}
              </div>
              <h3 className="text-base font-black mt-1.5">{bossReport.narrative.tytul}</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Wygenerowano: {fmtDateTime(bossReport.generatedAtIso)} · Rozliczeń w raporcie: {bossReport.totals.reportCount}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Drukuj / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setBossReport(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-[10px] uppercase text-slate-300 font-bold">Suma Faktur netto</div>
              <div className="text-sm font-black font-mono mt-0.5">
                {fmtPln(bossReport.totals.totalInvoiceNet)}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-[10px] uppercase text-slate-300 font-bold">Sparowane WZ netto</div>
              <div className="text-sm font-black font-mono mt-0.5">
                {fmtPln(bossReport.totals.totalWzMatchedNet)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/30 p-3">
              <div className="text-[10px] uppercase text-emerald-200 font-bold">Zaoszczędzone rabaty</div>
              <div className="text-sm font-black font-mono text-emerald-100 mt-0.5">
                {fmtPln(bossReport.totals.totalDiscountSavedNet)}
              </div>
            </div>
            <div className="rounded-xl bg-rose-500/20 border border-rose-400/30 p-3">
              <div className="text-[10px] uppercase text-rose-200 font-bold">Alerty / Braki</div>
              <div className="text-sm font-black font-mono text-rose-100 mt-0.5">
                {bossReport.totals.totalAlerts}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-100 leading-relaxed bg-white/10 rounded-xl p-3.5 border border-white/15">
            {bossReport.narrative.podsumowanieZarzad}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1.5">
              <div className="font-black text-emerald-300">Kluczowe wnioski</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-200">
                {bossReport.narrative.kluczoweWnioski.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1.5">
              <div className="font-black text-amber-300">Ryzyka i rekomendacja</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-200">
                {bossReport.narrative.ryzykaIAlerty.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              <div className="pt-1 font-bold text-purple-200">
                → {bossReport.narrative.rekomendacjaDecyzyjna}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pasek KPI + Filtry etapów */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Łącznie FV netto</div>
          <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
            {fmtPln(counts.totalInvoiceNet)}
          </div>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3">
          <div className="text-[10px] font-bold uppercase text-teal-800 flex items-center gap-1">
            <Tag className="h-3 w-3" /> Zaoszczędzony rabat
          </div>
          <div className="text-sm font-black font-mono text-teal-900 mt-0.5">
            {fmtPln(counts.totalDiscountNet)}
          </div>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
          <div className="text-[10px] font-bold uppercase text-indigo-800">Do Dyrektora</div>
          <div className="text-sm font-black font-mono text-indigo-950 mt-0.5">
            {counts.forDirector}
          </div>
        </div>
        <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3">
          <div className="text-[10px] font-bold uppercase text-purple-800">Do Prezesa</div>
          <div className="text-sm font-black font-mono text-purple-950 mt-0.5">
            {counts.forPresident}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
          <div className="text-[10px] font-bold uppercase text-emerald-800">Zatwierdzone</div>
          <div className="text-sm font-black font-mono text-emerald-950 mt-0.5">
            {counts.approved}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'ALL', label: `Wszystkie (${reports.length})` },
            { id: 'DYREKTOR', label: `⏳ Do podpisu Dyrektora (${counts.forDirector})` },
            { id: 'PREZES', label: `⏳ Do podpisu Prezesa (${counts.forPresident})` },
            { id: 'APPROVED', label: `🏆 Zatwierdzone (${counts.approved})` },
            { id: 'BIURO', label: `↩️ Uwagi Biura (${counts.returned})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStageFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              stageFilter === tab.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista raportów rozliczeń */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Ładowanie raportów rozliczeń z Firestore...</span>
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-1.5">
          <Award className="h-8 w-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-700">Brak rozliczeń w tym widoku</div>
          <div className="text-xs text-slate-500">
            Gdy Monika zaakceptuje rozliczenie w module „Rozliczenia budów (WZ ↔ FV)”, pojawi się ono tutaj z pieczątką Biura do podpisu Dyrektora i Prezesa.
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleReports.map((rep) => {
            const stBadge = stageBadge(rep.obiegAkceptacji.etap);
            const stamps = rep.obiegAkceptacji?.pieczatki || [];
            const biuroStamp = [...stamps].reverse().find((s) => s.rola === 'BIURO');
            const directorStamp = [...stamps].reverse().find((s) => s.rola === 'DYREKTOR');
            const presidentStamp = [...stamps].reverse().find((s) => s.rola === 'PREZES');
            const isExpanded = Boolean(expandedIds[rep.id]);
            const isBusy = stampingId === rep.id;

            return (
              <div
                key={rep.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-2xs"
              >
                {/* Górny wiersz karty */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-black">
                        <Building2 className="h-3.5 w-3.5" />
                        {rep.meta.siteName}
                      </span>
                      <span className="text-sm font-black text-slate-900">
                        {rep.meta.supplierName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        NIP {rep.meta.supplierNip}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${stBadge.cls}`}
                      >
                        {stBadge.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        Faktury:{' '}
                        <strong className="font-mono text-indigo-900">
                          {rep.meta.invoiceNumbers.join(', ')}
                        </strong>
                      </span>
                      <span>
                        Sparowane WZ:{' '}
                        <strong className="font-mono text-emerald-900">
                          {rep.meta.wzNumbersMatched.join(', ') || 'brak'}
                        </strong>
                      </span>
                      {rep.meta.wzNumbersUnmatched.length > 0 && (
                        <span className="text-amber-800">
                          Niepołączone WZ:{' '}
                          <strong className="font-mono">
                            {rep.meta.wzNumbersUnmatched.join(', ')}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right space-y-1">
                    <div className="font-mono text-sm font-black text-slate-900">
                      FV: {fmtPln(rep.bilans.sumaFakturNetto)} netto
                    </div>
                    <div className="font-mono text-[11px] font-bold text-teal-700">
                      Rabat: {fmtPln(rep.bilans.zaoszczedzonyRabatNetto)}
                      {rep.bilans.sredniRabatProcent !== null
                        ? ` (${rep.bilans.sredniRabatProcent.toFixed(1)}%)`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Ocena AI */}
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                    rep.ocenaAi.czyCzegosBrakuje
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  {rep.ocenaAi.czyCzegosBrakuje ? (
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <Bot className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <strong>Ocena AI:</strong> {rep.ocenaAi.podsumowaniePl}
                  </div>
                </div>

                {/* 3 Wirtualne Pieczątki: Biuro → Dyrektor → Prezes */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <VirtualStampCard
                    roleTitle="Pieczątka Biura"
                    stamp={biuroStamp}
                    accent="emerald"
                  />
                  <VirtualStampCard
                    roleTitle="Pieczątka Dyrektora"
                    stamp={directorStamp}
                    accent="indigo"
                  />
                  <VirtualStampCard
                    roleTitle="Pieczątka Prezesa"
                    stamp={presidentStamp}
                    accent="purple"
                  />
                </div>

                {/* Pasek akcji podpisu + szczegóły */}
                <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({ ...prev, [rep.id]: !prev[rep.id] }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>Pozycje ({rep.powiazaniaPozycji.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJsonModalReport(rep)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-900 cursor-pointer"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Podgląd JSON</span>
                    </button>
                  </div>

                  {rep.obiegAkceptacji.etap !== 'ZATWIERDZONE_PREZES' && (
                    <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                      <input
                        type="text"
                        value={commentByReportId[rep.id] || ''}
                        onChange={(e) =>
                          setCommentByReportId((prev) => ({
                            ...prev,
                            [rep.id]: e.target.value,
                          }))
                        }
                        placeholder="Opcjonalna uwaga do pieczątki..."
                        className="flex-1 min-w-[200px] max-w-xs rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      {rep.obiegAkceptacji.etap === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStamp(rep.id, 'DYREKTOR', 'ZAAKCEPTOWANO')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Podpisz jako Dyrektor → do Prezesa</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStamp(rep.id, 'PREZES', 'ZAAKCEPTOWANO')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
                      >
                        <Award className="h-3.5 w-3.5" />
                        <span>Zatwierdź jako Prezes</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleStamp(
                            rep.id,
                            rep.obiegAkceptacji.etap === 'PODPISANE_DYREKTOR_DO_PREZESA'
                              ? 'PREZES'
                              : 'DYREKTOR',
                            'UWAGI'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800 cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Cofnij do Biura</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Rozwijana tabela pozycji */}
                {isExpanded && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="p-2">Pozycja FV</th>
                          <th className="p-2">Powiązane WZ</th>
                          <th className="p-2 text-right">WZ → FV netto</th>
                          <th className="p-2">Wyjaśnienie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rep.powiazaniaPozycji.map((m) => (
                          <tr key={m.id}>
                            <td className="p-2 font-semibold text-slate-900">
                              {m.invoiceProductName}{' '}
                              <span className="font-mono text-[10px] text-slate-500">
                                ({m.invoiceQuantity} {m.invoiceUnit})
                              </span>
                            </td>
                            <td className="p-2 font-mono text-[11px] text-blue-900">
                              {m.wzSources.length > 0
                                ? m.wzSources.map((s) => s.wzNumber).join(', ')
                                : '—'}
                            </td>
                            <td className="p-2 text-right font-mono whitespace-nowrap">
                              {fmtPln(m.wzTotalNetMatched)} → <strong>{fmtPln(m.invoiceNetValue)}</strong>
                            </td>
                            <td className="p-2 text-[11px] text-slate-600">{m.explanationPl}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal JSON */}
      {jsonModalReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setJsonModalReport(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[86vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="text-sm font-black flex items-center gap-2">
                <Code2 className="h-4 w-4 text-indigo-300" />
                <span>JSON Rozliczenia ({jsonModalReport.id})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadJson(jsonModalReport)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Pobierz JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => setJsonModalReport(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-950">
              <pre className="text-[11px] font-mono text-slate-100 leading-relaxed whitespace-pre-wrap">
                {JSON.stringify(jsonModalReport, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
