'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  FileSpreadsheet,
  FileWarning,
  Globe,
  RefreshCw,
  Send,
  Smartphone,
  Upload,
} from 'lucide-react';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import type {
  IncomingDocumentRecord,
  OsWidgetInstanceSettings,
} from '@/lib/fintable/types';
import type {
  IngestTaskRecord,
  IngestTasksStatsSummary,
} from '@/types/shared/ingestTask.types';

function matchesDatePreset(
  iso: string | undefined,
  preset: OsWidgetInstanceSettings['datePreset']
): boolean {
  if (!preset || preset === 'ALL') return true;
  if (!iso) return false;
  const day = iso.slice(0, 10);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  if (preset === 'TODAY') return day === todayStr;
  if (preset === 'THIS_MONTH') return day.slice(0, 7) === todayStr.slice(0, 7);
  if (preset === 'LAST_7_DAYS') {
    const cutoff = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
    return day >= cutoff;
  }
  return true;
}

function matchesSiteFilter(rec: IncomingDocumentRecord, siteFilter?: string): boolean {
  if (!siteFilter || siteFilter === 'ALL') return true;
  const lbl = extractSiteLabel(rec);
  if (siteFilter === 'UNASSIGNED') return !lbl || lbl === 'Nieprzypisana';
  return lbl.toLowerCase() === siteFilter.toLowerCase();
}

function matchesSourceFilter(
  rec: IncomingDocumentRecord,
  sourceFilter?: OsWidgetInstanceSettings['sourceFilter']
): boolean {
  if (!sourceFilter || sourceFilter === 'ALL') return true;
  const isAndroid = rec.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP';
  return sourceFilter === 'ANDROID' ? isAndroid : !isAndroid;
}

interface IngestCounterKpiWidgetProps {
  records: IncomingDocumentRecord[];
  settings?: OsWidgetInstanceSettings;
  getAuthToken?: () => Promise<string | null>;
}

export function IngestCounterKpiWidget({
  records,
  settings,
  getAuthToken,
}: IngestCounterKpiWidgetProps) {
  const [preset, setPreset] = useState<NonNullable<OsWidgetInstanceSettings['datePreset']>>(
    settings?.datePreset ?? 'THIS_MONTH'
  );
  const [taskStats, setTaskStats] = useState<IngestTasksStatsSummary | null>(null);

  useEffect(() => {
    if (settings?.datePreset) setPreset(settings.datePreset);
  }, [settings?.datePreset]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!getAuthToken) return;
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/plac/ingest-tasks?limit=150', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = (await res.json()) as { success?: boolean; stats?: IngestTasksStatsSummary };
        if (json.success && json.stats && !cancelled) {
          setTaskStats(json.stats);
        }
      } catch {
        // cichy fallback na same rekordy
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAuthToken, records.length]);

  const metrics = useMemo(() => {
    const filtered = records.filter(
      (r) =>
        matchesDatePreset(r.meta.processedAtIso || r.dokument.dataWystawienia, preset) &&
        matchesSiteFilter(r, settings?.siteFilter) &&
        matchesSourceFilter(r, settings?.sourceFilter)
    );
    let fromAndroid = 0;
    let fromWeb = 0;
    let wzCount = 0;
    let fvCount = 0;
    let otherCount = 0;
    let needsReview = 0;
    let okAuto = 0;

    for (const r of filtered) {
      if (r.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP') fromAndroid += 1;
      else fromWeb += 1;
      if (r.dokument.typ === 'WZ') wzCount += 1;
      else if (r.dokument.typ === 'FAKTURA_VAT' || r.dokument.typ === 'FAKTURA_ZALICZKOWA') fvCount += 1;
      else otherCount += 1;
      if (getDocumentOriginStatus(r).needsBiuro) needsReview += 1;
      else okAuto += 1;
    }

    return {
      total: filtered.length,
      fromAndroid,
      fromWeb,
      wzCount,
      fvCount,
      otherCount,
      needsReview,
      okAuto,
    };
  }, [records, preset, settings?.siteFilter, settings?.sourceFilter]);

  const presetLabels: Array<{ id: NonNullable<OsWidgetInstanceSettings['datePreset']>; label: string }> = [
    { id: 'TODAY', label: 'Dziś' },
    { id: 'LAST_7_DAYS', label: '7 dni' },
    { id: 'THIS_MONTH', label: 'Ten miesiąc' },
    { id: 'ALL', label: 'Wszystkie' },
  ];

  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
          {presetLabels.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                preset === p.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {settings?.siteFilter && settings.siteFilter !== 'ALL' && (
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            Budowa: {settings.siteFilter === 'UNASSIGNED' ? 'Nieprzypisane' : settings.siteFilter}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Wgrane dokumenty</span>
            <Upload className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">
            {metrics.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            WZ: {metrics.wzCount} · FV: {metrics.fvCount}
            {metrics.otherCount > 0 ? ` · Inne: ${metrics.otherCount}` : ''}
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-sky-800">
            <span>Kanał Android / Web</span>
            <div className="flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5" />
              <Globe className="w-3.5 h-3.5 text-slate-500" />
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">
            {metrics.fromAndroid} <span className="text-base text-slate-400 font-semibold">/ {metrics.fromWeb}</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Telefon kierowcy / Biuro Web
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
            <span>Odczytane bez błędów</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-900 mt-1">
            {metrics.okAuto}
          </div>
          <div className="text-[11px] text-emerald-800/80 mt-0.5">
            Gotowe w Centrum Dokumentów
          </div>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            metrics.needsReview > 0 || (taskStats?.escalatedCount ?? 0) > 0
              ? 'border-amber-300 bg-amber-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-900">
            <span>Wyjątki / Utknięte</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">
            {metrics.needsReview}
            {(taskStats?.escalatedCount ?? 0) > 0 && (
              <span className="text-sm font-bold text-rose-700 ml-1.5">
                (+{taskStats?.escalatedCount} utkn.)
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Do sprawdzenia w Fiszkach / Messengerze
          </div>
        </div>
      </div>
    </div>
  );
}

interface MobileTaskMonitorWidgetProps {
  settings?: OsWidgetInstanceSettings;
  getAuthToken?: () => Promise<string | null>;
  onOpenDocumentInWorkspace?: (documentId: string) => void;
}

export function MobileTaskMonitorWidget({
  settings,
  getAuthToken,
  onOpenDocumentInWorkspace,
}: MobileTaskMonitorWidgetProps) {
  const [tasks, setTasks] = useState<IngestTaskRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ESCALATED' | 'DONE'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const staleMinutes = settings?.staleThresholdMinutes ?? 15;

  const loadTasks = useCallback(async () => {
    if (!getAuthToken) return;
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/plac/ingest-tasks?limit=120&staleMinutes=${encodeURIComponent(String(staleMinutes))}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      );
      const json = (await res.json()) as { success?: boolean; tasks?: IngestTaskRecord[] };
      if (json.success && Array.isArray(json.tasks)) {
        setTasks(json.tasks);
      }
    } catch {
      // cichy fallback
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, staleMinutes]);

  useEffect(() => {
    void loadTasks();
    const timer = window.setInterval(() => void loadTasks(), 20_000);
    return () => window.clearInterval(timer);
  }, [loadTasks]);

  const handleRequestRetry = async (taskId: string) => {
    if (!getAuthToken) return;
    setBusyTaskId(taskId);
    setNotice(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/plac/ingest-tasks/request-retry', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ taskId }),
      });
      const json = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się ponowić pobrania.');
      }
      setNotice({ kind: 'ok', text: json.message || 'Wysłano żądanie pobrania danych.' });
      await loadTasks();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Błąd ponawiania zadania.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (settings?.sourceFilter === 'ANDROID' && t.source === 'BIURO_WEB') return false;
      if (settings?.sourceFilter === 'WEB' && t.source !== 'BIURO_WEB') return false;
      if (settings?.siteFilter && settings.siteFilter !== 'ALL') {
        const sName = t.siteName || '';
        if (settings.siteFilter === 'UNASSIGNED') {
          if (sName && sName !== 'Nieprzypisana') return false;
        } else if (sName.toLowerCase() !== settings.siteFilter.toLowerCase()) {
          return false;
        }
      }
      if (statusFilter === 'ACTIVE') {
        return t.status === 'REGISTERED' || t.status === 'UPLOADING' || t.status === 'PROCESSING' || t.status === 'RETRYING';
      }
      if (statusFilter === 'ESCALATED') {
        return Boolean(t.escalated || t.status === 'FAILED');
      }
      if (statusFilter === 'DONE') {
        return t.status === 'COMPLETED' || t.status === 'NEEDS_BIURO_REVIEW';
      }
      return true;
    });
  }, [tasks, statusFilter, settings?.sourceFilter, settings?.siteFilter]);

  const statusBadge = (t: IngestTaskRecord) => {
    if (t.status === 'COMPLETED') {
      return { label: 'Zakończone', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    if (t.status === 'NEEDS_BIURO_REVIEW') {
      return { label: 'Do sprawdzenia w Biurze', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (t.status === 'CANCELLED') {
      return { label: 'Anulowane', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
    if (t.escalated || t.status === 'FAILED') {
      return { label: 'Utknięte / Błąd', cls: 'bg-rose-50 text-rose-800 border-rose-200' };
    }
    if (t.status === 'PROCESSING') {
      return { label: 'Przetwarzanie', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
    }
    if (t.status === 'RETRYING') {
      return { label: 'Ponawia w tle', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    return { label: 'Zarejestrowane', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px]">
          {(
            [
              { id: 'ALL', label: `Wszystkie (${tasks.length})` },
              { id: 'ACTIVE', label: 'W trakcie' },
              {
                id: 'ESCALATED',
                label: `Utknięte / Błędy (${tasks.filter((t) => t.escalated || t.status === 'FAILED').length})`,
              },
              { id: 'DONE', label: 'Zakończone' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadTasks()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Odśwież
        </button>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {filteredTasks.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
          Brak zadań spełniających filtr. Każde nowe zdjęcie z aplikacji Android lub wgranie Web pojawi się tutaj z własnym identyfikatorem taskId i historią prób.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {filteredTasks.slice(0, 25).map((task) => {
            const badge = statusBadge(task);
            const isExpanded = expandedId === task.taskId;
            const hasCloud = Boolean(task.hasCloudFiles || (task.stagedFiles?.length ?? 0) > 0);
            const isFinal =
              task.status === 'COMPLETED' ||
              task.status === 'NEEDS_BIURO_REVIEW' ||
              task.status === 'CANCELLED';

            return (
              <div key={task.taskId} className="p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : task.taskId)}
                        className="text-slate-400 hover:text-slate-800 cursor-pointer"
                        title="Pokaż historię prób"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {task.extractedDocNumber || `${task.mode} · ${task.taskId.slice(0, 10)}`}
                      </span>
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        {task.source === 'BIURO_WEB' ? (
                          <Globe className="w-3 h-3" />
                        ) : (
                          <Smartphone className="w-3 h-3 text-sky-600" />
                        )}
                        {task.submittedByName}
                      </span>
                      <span className="text-[11px] font-medium text-slate-700">
                        · {task.siteName || 'Nieprzypisana'}
                      </span>
                    </div>

                    <div className="pl-5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {String(task.registeredAtIso || '').slice(11, 16)}
                      </span>
                      <span>
                        Prób: <strong>{task.attempts}</strong>
                        {task.failedAttempts > 0 ? ` (błędów: ${task.failedAttempts})` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {hasCloud ? (
                          <>
                            <Cloud className="w-3 h-3 text-emerald-600" />
                            Plik w chmurze
                          </>
                        ) : (
                          <>
                            <Smartphone className="w-3 h-3 text-amber-600" />
                            Na telefonie
                          </>
                        )}
                      </span>
                      {task.lastError && (
                        <span className="text-rose-700 font-medium truncate max-w-xs">
                          {task.lastError}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isFinal && (
                      <button
                        type="button"
                        disabled={busyTaskId === task.taskId}
                        onClick={() => void handleRequestRetry(task.taskId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        {busyTaskId === task.taskId
                          ? 'Wysyłanie…'
                          : hasCloud
                            ? 'Ponów z chmury'
                            : 'Pobierz dane'}
                      </button>
                    )}
                    {task.resultDocumentId && onOpenDocumentInWorkspace && (
                      <button
                        type="button"
                        onClick={() => onOpenDocumentInWorkspace(task.resultDocumentId!)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        Otwórz
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="ml-5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Historia prób zadania ({task.attemptHistory?.length || 0})
                    </div>
                    {(task.attemptHistory || []).length === 0 ? (
                      <div className="text-[11px] text-slate-500">Brak wpisów w historii.</div>
                    ) : (
                      [...(task.attemptHistory || [])].reverse().map((att, idx) => (
                        <div
                          key={`${att.attemptNo}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-slate-200 pb-1 last:pb-0"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-slate-700">
                              #{att.attemptNo}
                            </span>
                            <span className="font-mono text-slate-500">
                              {String(att.atIso || '').slice(0, 19).replace('T', ' ')}
                            </span>
                            <span className="font-semibold text-slate-800">{att.stage}</span>
                            <span className="text-slate-500">({att.trigger})</span>
                            <span
                              className={`font-bold ${
                                att.outcome === 'SUCCESS'
                                  ? 'text-emerald-700'
                                  : att.outcome === 'ERROR'
                                    ? 'text-rose-700'
                                    : 'text-blue-700'
                              }`}
                            >
                              {att.outcome}
                            </span>
                          </div>
                          {att.errorMessage && (
                            <span className="text-rose-700 break-all">{att.errorMessage}</span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface OcrExceptionsQueueWidgetProps {
  records: IncomingDocumentRecord[];
  settings?: OsWidgetInstanceSettings;
  onOpenDocumentInWorkspace: (documentId: string) => void;
}

export function OcrExceptionsQueueWidget({
  records,
  settings,
  onOpenDocumentInWorkspace,
}: OcrExceptionsQueueWidgetProps) {
  const exceptions = useMemo(() => {
    return records
      .filter((r) => {
        if (!matchesSiteFilter(r, settings?.siteFilter)) return false;
        if (!matchesSourceFilter(r, settings?.sourceFilter)) return false;
        const origin = getDocumentOriginStatus(r);
        const siteLabel = extractSiteLabel(r);
        return (
          origin.needsBiuro ||
          !siteLabel ||
          siteLabel === 'Nieprzypisana'
        );
      })
      .slice(0, 15);
  }, [records, settings?.siteFilter, settings?.sourceFilter]);

  return (
    <div className="p-4 space-y-2">
      {exceptions.length === 0 ? (
        <div className="py-6 text-center text-xs text-emerald-700 bg-emerald-50/50 border border-emerald-200 rounded-xl">
          Brak wyjątków odczytu — wszystkie dokumenty mają przypisaną budowę i poprawną matematykę.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-amber-200 rounded-xl overflow-hidden bg-white">
          {exceptions.map((rec) => {
            const origin = getDocumentOriginStatus(rec);
            const siteLabel = extractSiteLabel(rec);
            const reasons: string[] = [];
            if (rec.polaDodatkowe?.needsSchemaBuilding) reasons.push('Nowy wzorzec dostawcy');
            if (rec.audytMatematyczny?.status === 'BŁĄD_DO_WERYFIKACJI') reasons.push('Błąd kwot / VAT');
            if (rec.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ') reasons.push('Do korekty księgowej');
            if (!siteLabel || siteLabel === 'Nieprzypisana') reasons.push('Brak przypisanej budowy');

            return (
              <div
                key={rec.meta.documentId}
                className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-amber-50/40 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                    <FileWarning className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="font-mono">{rec.dokument.numer}</span>
                    <span className="font-normal text-slate-500">· {rec.dostawca.nazwa}</span>
                  </div>
                  <div className="text-[11px] text-amber-900 truncate">
                    {reasons.join(' · ') || origin.label}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDocumentInWorkspace(rec.meta.documentId)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  Otwórz fiszki
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
