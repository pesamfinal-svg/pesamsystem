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
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
  Tag,
  X,
} from 'lucide-react';
import {
  buildUnifiedDirectorRows,
  type DirectorSheetRow,
} from '@/lib/fintable/directorMacroEngine';
import { DirectorMacroBar } from './DirectorMacroBar';
import { DirectorRowQuestionModal } from './DirectorRowQuestionModal';
import { DirectorSpreadsheetGrid } from './DirectorSpreadsheetGrid';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import { PesamUserPicker } from './PesamUserPicker';
import { ReportSchemaCreatorModal } from './ReportSchemaCreatorModal';
import type {
  DirectorCustomColumnDef,
  DirectorMacroRecord,
  DirectorSheetUserPreferences,
  ExecutiveReportSchema,
  GeneratedExecutiveReport,
  OperatorProfile,
  OsMessengerMessage,
  PesamOsUserSummary,
  SettlementApprovalStage,
  SettlementReportRecord,
  SettlementVirtualStamp,
} from '@/lib/fintable/types';

interface SettlementApprovalsWorkspaceProps {
  activeOperator: OperatorProfile;
  getAuthToken: () => Promise<string | null>;
  knownSites?: string[];
  initialFocusReportId?: string | null;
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
  knownSites = [],
  initialFocusReportId = null,
}) => {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);
  const [currentUserUid, setCurrentUserUid] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<
    'ALL' | 'MINE' | 'DYREKTOR' | 'PREZES' | 'APPROVED' | 'BIURO'
  >('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [commentByReportId, setCommentByReportId] = useState<Record<string, string>>({});
  const [stampingId, setStampingId] = useState<string | null>(null);
  const [jsonModalReport, setJsonModalReport] = useState<SettlementReportRecord | null>(null);

  // Schematy raportów i Agent Raportowiec
  const [schemas, setSchemas] = useState<ExecutiveReportSchema[]>([]);
  const [selectedSchemaId, setSelectedSchemaId] = useState<string>('default_executive_schema');
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [editingSchema, setEditingSchema] = useState<ExecutiveReportSchema | null>(null);
  const [adHocPrompt, setAdHocPrompt] = useState('');
  const [executiveReport, setExecutiveReport] = useState<GeneratedExecutiveReport | null>(null);
  const [generatingBossReport, setGeneratingBossReport] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reportHistory, setReportHistory] = useState<GeneratedExecutiveReport[]>([]);

  // Wspólny Arkusz Dyrekcji & Makra dla Szefa
  const [bossViewMode, setBossViewMode] = useState<'list' | 'sheet'>('list');
  const [bossMacros, setBossMacros] = useState<DirectorMacroRecord[]>([]);
  const [bossCustomCols, setBossCustomCols] = useState<DirectorCustomColumnDef[]>([]);
  const [bossActiveMacroId, setBossActiveMacroId] = useState<string | null>(null);
  const [bossSheetPrefs, setBossSheetPrefs] = useState<DirectorSheetUserPreferences>({});
  const [bossRowMessages, setBossRowMessages] = useState<OsMessengerMessage[]>([]);
  const [bossQuestionRow, setBossQuestionRow] = useState<DirectorSheetRow | null>(null);

  // Modal „Wyślij / Przekaż do...”
  const [routeModalReport, setRouteModalReport] = useState<SettlementReportRecord | null>(null);
  const [recipientUsers, setRecipientUsers] = useState<PesamOsUserSummary[]>([]);
  const [selectedRecipient, setSelectedRecipient] = useState<PesamOsUserSummary | null>(null);
  const [routeNote, setRouteNote] = useState('');
  const [routeSendEmail, setRouteSendEmail] = useState(false);
  const [routingBusy, setRoutingBusy] = useState(false);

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
        currentUserUid?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać listy rozliczeń.');
      }
      const list = Array.isArray(json.reports) ? json.reports : [];
      setReports(list);
      if (json.currentUserUid) setCurrentUserUid(json.currentUserUid);
      if (initialFocusReportId && list.some((r) => r.id === initialFocusReportId)) {
        setExpandedIds((prev) => ({ ...prev, [initialFocusReportId]: true }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania rozliczeń.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, initialFocusReportId]);

  const loadSchemas = useCallback(async () => {
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/report-schemas', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = (await res.json()) as { success?: boolean; schemas?: ExecutiveReportSchema[] };
      if (res.ok && json.success && Array.isArray(json.schemas) && json.schemas.length > 0) {
        setSchemas(json.schemas);
        setSelectedSchemaId((prev) =>
          json.schemas!.some((s) => s.id === prev) ? prev : json.schemas![0].id
        );
      }
    } catch {
      // fallback to default
    }
  }, [getAuthToken]);

  const loadReportHistory = useCallback(async () => {
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/report-agent', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = (await res.json()) as {
        success?: boolean;
        reports?: GeneratedExecutiveReport[];
      };
      if (res.ok && json.success && Array.isArray(json.reports)) {
        setReportHistory(json.reports);
      }
    } catch {
      // ignore
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadReports();
    void loadSchemas();
  }, [loadReports, loadSchemas]);

  const availableMonths = useMemo(() => {
    return Array.from(
      new Set(
        reports
          .map((r) => r.meta?.monthKey || String(r.createdAtIso || '').slice(0, 7))
          .filter((m) => /^\d{4}-\d{2}$/.test(m))
      )
    ).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const availableSites = useMemo(() => {
    const s = new Set<string>(knownSites);
    for (const r of reports) {
      if (r.meta?.siteName) s.add(r.meta.siteName);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [knownSites, reports]);

  const counts = useMemo(() => {
    let mine = 0;
    let forDirector = 0;
    let forPresident = 0;
    let approved = 0;
    let returned = 0;
    let totalInvoiceNet = 0;
    let totalDiscountNet = 0;
    for (const r of reports) {
      totalInvoiceNet += Number(r.bilans?.sumaFakturNetto ?? 0);
      totalDiscountNet += Number(r.bilans?.zaoszczedzonyRabatNetto ?? 0);
      if (currentUserUid && r.obiegAkceptacji?.routing?.assignedToUid === currentUserUid) {
        mine++;
      }
      const st = r.obiegAkceptacji?.etap;
      if (st === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA') forDirector++;
      else if (st === 'PODPISANE_DYREKTOR_DO_PREZESA') forPresident++;
      else if (st === 'ZATWIERDZONE_PREZES') approved++;
      else returned++;
    }
    return { mine, forDirector, forPresident, approved, returned, totalInvoiceNet, totalDiscountNet };
  }, [reports, currentUserUid]);

  const visibleReports = useMemo(() => {
    return reports.filter((r) => {
      const st = r.obiegAkceptacji?.etap;
      const mKey = r.meta?.monthKey || String(r.createdAtIso || '').slice(0, 7);
      if (monthFilter !== 'ALL' && mKey !== monthFilter) return false;
      if (siteFilter !== 'ALL' && r.meta?.siteName !== siteFilter) return false;
      if (stageFilter === 'MINE') {
        return Boolean(currentUserUid && r.obiegAkceptacji?.routing?.assignedToUid === currentUserUid);
      }
      if (stageFilter === 'DYREKTOR') return st === 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA';
      if (stageFilter === 'PREZES') return st === 'PODPISANE_DYREKTOR_DO_PREZESA';
      if (stageFilter === 'APPROVED') return st === 'ZATWIERDZONE_PREZES';
      if (stageFilter === 'BIURO') return st === 'DO_AKCEPTACJI_BIURA';
      return true;
    });
  }, [reports, stageFilter, monthFilter, siteFilter, currentUserUid]);

  const loadBossSheetMeta = useCallback(async () => {
    try {
      const token = await getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
      const [mRes, msgRes, uRes] = await Promise.all([
        fetch('/api/fintable/os/director-macros', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/messenger', { headers, cache: 'no-store' }),
        fetch('/api/fintable/os/users', { headers, cache: 'no-store' }),
      ]);
      if (mRes.ok) {
        const mj = (await mRes.json()) as {
          success?: boolean;
          macros?: DirectorMacroRecord[];
          customColumns?: DirectorCustomColumnDef[];
        };
        if (mj.success) {
          setBossMacros(mj.macros ?? []);
          setBossCustomCols(mj.customColumns ?? []);
        }
      }
      if (msgRes.ok) {
        const msj = (await msgRes.json()) as {
          success?: boolean;
          messages?: OsMessengerMessage[];
        };
        if (msj.success) setBossRowMessages(msj.messages ?? []);
      }
      if (uRes.ok) {
        const uj = (await uRes.json()) as {
          success?: boolean;
          users?: PesamOsUserSummary[];
        };
        if (uj.success) setRecipientUsers(uj.users ?? []);
      }
    } catch {
      // fail-soft
    }
  }, [getAuthToken]);

  useEffect(() => {
    if (bossViewMode === 'sheet') {
      void loadBossSheetMeta();
    }
  }, [bossViewMode, loadBossSheetMeta]);

  const bossSheetRows = useMemo(
    () => buildUnifiedDirectorRows({ reports: visibleReports }),
    [visibleReports]
  );

  const bossActiveMacroSteps = useMemo(
    () => bossMacros.find((m) => m.id === bossActiveMacroId)?.steps ?? [],
    [bossMacros, bossActiveMacroId]
  );

  const bossRowMsgCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of bossRowMessages) {
      const lid = m.context?.settlementLineId;
      if (lid) map[lid] = (map[lid] ?? 0) + 1;
    }
    return map;
  }, [bossRowMessages]);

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

  const openRouteModal = async (rep: SettlementReportRecord) => {
    setRouteModalReport(rep);
    setSelectedRecipient(null);
    setRouteNote('');
    setRouteSendEmail(false);
    if (recipientUsers.length === 0) {
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/fintable/os/users?mode=recipients', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        const json = (await res.json()) as { success?: boolean; users?: PesamOsUserSummary[] };
        if (res.ok && json.success && Array.isArray(json.users)) {
          setRecipientUsers(json.users);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleConfirmRoute = async () => {
    if (!routeModalReport || !selectedRecipient) return;
    setRoutingBusy(true);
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
          action: 'ROUTE_TO_RECIPIENT',
          reportId: routeModalReport.id,
          assignedToUid: selectedRecipient.uid,
          assignedToName: selectedRecipient.displayName,
          assignedToRole: selectedRecipient.roleName || selectedRecipient.operatorRole || 'DYREKTOR',
          assignedToEmail: selectedRecipient.email,
          operatorName: activeOperator.name,
          note: routeNote.trim(),
          sendEmail: routeSendEmail,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        reports?: SettlementReportRecord[];
        emailSent?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się przekazać rozliczenia.');
      }
      if (json.reports && json.reports.length > 0) {
        const updatedMap = new Map(json.reports.map((r) => [r.id, r]));
        setReports((prev) => prev.map((r) => updatedMap.get(r.id) || r));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('pesam-acceptances-updated'));
      }
      setNoticeMsg(
        `Wysłano rozliczenie do: ${selectedRecipient.displayName} (widoczne w Messengerze i u Szefa/Prezesa)${
          routeSendEmail
            ? json.emailSent
              ? ' + wysłano e-mail.'
              : ' (e-mail pominięty — brak konfiguracji SMTP).'
            : '.'
        }`
      );
      setRouteModalReport(null);
      setTimeout(() => setNoticeMsg(null), 6000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd przekazywania rozliczenia.');
    } finally {
      setRoutingBusy(false);
    }
  };

  const handleGenerateBossAiReport = async () => {
    setGeneratingBossReport(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const activeSchema = schemas.find((s) => s.id === selectedSchemaId) || null;
      const res = await fetch('/api/fintable/os/report-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportIds: visibleReports.map((r) => r.id),
          schemaId: activeSchema?.id || null,
          inlineSchema: activeSchema || null,
          adHocPrompt: adHocPrompt.trim(),
          saveToHistory: true,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        report?: GeneratedExecutiveReport;
        error?: string;
      };
      if (!res.ok || !json.success || !json.report) {
        throw new Error(json.error || 'Agent Raportowiec nie wygenerował raportu.');
      }
      setExecutiveReport(json.report);
      setReportHistory((prev) => [json.report!, ...prev.filter((r) => r.id !== json.report!.id)].slice(0, 25));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd generowania raportu AI.');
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

      {/* Pasek sterowania Agenta Raportowca i Schematów */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-purple-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-purple-600" />
              Agent Raportowiec (Schematy AI + Pobieracz + Wykresy i Tabele)
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Wybierz własny schemat wymagań lub utwórz go w kreatorze AI — możesz też dopisać jednorazowe pytanie (np. o regipsy).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingSchema(null);
                setSchemaModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-600" />
              <span>Kreator schematu AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHistoryOpen((v) => !v);
                if (!historyOpen) void loadReportHistory();
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>Historia ({reportHistory.length})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
          <select
            value={selectedSchemaId}
            onChange={(e) => setSelectedSchemaId(e.target.value)}
            className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 lg:w-72"
          >
            {schemas.length === 0 ? (
              <option value="default_executive_schema">Standardowy Raport Zarządczy</option>
            ) : (
              schemas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.isDefault ? '★ ' : ''}
                  {s.name} ({s.scope === 'ALL_SITES' ? 'Wszystkie' : s.siteNames.join(', ')})
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            value={adHocPrompt}
            onChange={(e) => setAdHocPrompt(e.target.value)}
            placeholder="Opcjonalne polecenie ad-hoc (np. „Sprawdź czy budowa zamawiała regipsy i pokaż w tabeli”)..."
            className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-purple-500"
          />

          <button
            type="button"
            disabled={generatingBossReport || visibleReports.length === 0}
            onClick={() => void handleGenerateBossAiReport()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 hover:from-indigo-800 hover:to-purple-800 px-4 py-2 text-xs font-black text-white shadow-xs cursor-pointer disabled:opacity-40 shrink-0"
          >
            {generatingBossReport ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bot className="h-3.5 w-3.5" />
            )}
            <span>{generatingBossReport ? 'Raportowiec pracuje...' : 'Generuj Raport AI'}</span>
          </button>
        </div>

        {historyOpen && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 max-h-48 overflow-y-auto">
            {reportHistory.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-2">
                Brak zapisanych raportów w historii.
              </div>
            ) : (
              reportHistory.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setExecutiveReport(h);
                    setHistoryOpen(false);
                  }}
                  className="w-full text-left rounded-lg px-3 py-2 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-slate-900">{h.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {fmtDateTime(h.generatedAtIso)} · {h.modelUsed}
                      {h.adHocPrompt ? ` · „${h.adHocPrompt}”` : ''}
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-indigo-700 shrink-0">Otwórz →</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Wyrenderowany raport Agenta Raportowca */}
      {executiveReport && (
        <ExecutiveReportRenderer
          report={executiveReport}
          getAuthToken={getAuthToken}
          onClose={() => setExecutiveReport(null)}
        />
      )}

      {schemaModalOpen && (
        <ReportSchemaCreatorModal
          knownSites={availableSites}
          initialSchema={editingSchema}
          getAuthToken={getAuthToken}
          onSaved={(saved) => {
            setSchemas((prev) => {
              const filtered = prev.filter((s) => s.id !== saved.id);
              const next = saved.isDefault
                ? [saved, ...filtered.map((s) => ({ ...s, isDefault: false }))]
                : [...filtered, saved];
              return next;
            });
            setSelectedSchemaId(saved.id);
            setNoticeMsg(`Zapisano schemat raportu: „${saved.name}”.`);
          }}
          onClose={() => setSchemaModalOpen(false)}
        />
      )}

      {routeModalReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-900 text-white">
              <div className="text-sm font-black">
                Wyślij / Przekaż rozliczenie: {routeModalReport.meta.siteName}
              </div>
              <button
                type="button"
                onClick={() => setRouteModalReport(null)}
                className="p-1 rounded hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="text-[11px] font-semibold text-indigo-900 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5">
                Rozliczenie trafi do osobistego Messengera wybranej osoby i pozostanie widoczne w podglądzie Szefa/Prezesa.
              </div>
              <PesamUserPicker
                users={recipientUsers}
                selectedUid={selectedRecipient?.uid ?? null}
                onSelectUser={(u) => setSelectedRecipient(u)}
                title="Wybierz odbiorcę"
                actionLabel="Wybierz"
              />
              <input
                type="text"
                value={routeNote}
                onChange={(e) => setRouteNote(e.target.value)}
                placeholder="Opcjonalna wiadomość dla odbiorcy..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={routeSendEmail}
                  onChange={(e) => setRouteSendEmail(e.target.checked)}
                />
                Wyślij też powiadomienie e-mail (opcjonalnie)
              </label>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setRouteModalReport(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={!selectedRecipient || routingBusy}
                onClick={() => void handleConfirmRoute()}
                className="rounded-xl bg-indigo-700 hover:bg-indigo-800 px-4 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-40"
              >
                {routingBusy ? 'Wysyłanie...' : 'Wyślij'}
              </button>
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `Wszystkie / Szef (${reports.length})` },
              { id: 'MINE', label: `📩 Wysłane do mnie (${counts.mine})` },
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setBossViewMode('list')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                bossViewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Lista pakietów
            </button>
            <button
              type="button"
              onClick={() => setBossViewMode('sheet')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                bossViewMode === 'sheet' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Arkusz Dyrekcji &amp; Makra
            </button>
          </div>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="ALL">Wszystkie miesiące</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Miesiąc: {m}
              </option>
            ))}
          </select>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="ALL">Wszystkie budowy</option>
            {availableSites.map((s) => (
              <option key={s} value={s}>
                Budowa: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Wspólny Arkusz Dyrekcji & Makra (podgląd dla Prezesa) */}
      {bossViewMode === 'sheet' && !loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
          <DirectorMacroBar
            macros={bossMacros}
            activeMacroId={bossActiveMacroId}
            onSelectMacro={(id) => setBossActiveMacroId(id)}
            onOpenNewAssistant={() => setBossViewMode('list')}
            onEditMacro={() => setBossViewMode('list')}
          />
          <DirectorSpreadsheetGrid
            rows={bossSheetRows}
            siteOptions={availableSites}
            customColumns={bossCustomCols}
            activeMacroSteps={bossActiveMacroSteps}
            activeMacroName={bossMacros.find((m) => m.id === bossActiveMacroId)?.name}
            prefs={bossSheetPrefs}
            onPrefsChange={(patch) => setBossSheetPrefs((prev) => ({ ...prev, ...patch }))}
            onUpdateRow={() => {}}
            onOpenRowQuestion={(r) => setBossQuestionRow(r)}
            onOpenVirtualSplit={() => {}}
            rowMessageCounts={bossRowMsgCounts}
            readOnly
          />
          <DirectorRowQuestionModal
            row={bossQuestionRow}
            currentUserUid={currentUserUid}
            messages={bossRowMessages}
            users={recipientUsers}
            getAuthToken={getAuthToken}
            onMessageSent={(msg) => setBossRowMessages((prev) => [...prev, msg])}
            onClose={() => setBossQuestionRow(null)}
          />
        </div>
      ) : loading ? (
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
                      {rep.meta.monthKey && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                          {rep.meta.monthKey}
                        </span>
                      )}
                      {rep.obiegAkceptacji?.routing?.assignedToName && (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-900">
                          Wysłano do: {rep.obiegAkceptacji.routing.assignedToName} · Widoczne dla Szefa
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void openRouteModal(rep)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-300 hover:border-indigo-400 text-[10px] font-bold text-slate-700 hover:text-indigo-800 cursor-pointer"
                      >
                        <Send className="h-3 w-3" />
                        {rep.obiegAkceptacji?.routing?.assignedToName ? 'Przekaż dalej' : 'Wyślij do...'}
                      </button>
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
