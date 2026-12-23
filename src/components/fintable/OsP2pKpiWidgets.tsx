'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { resolveDocumentDateKey } from '@/lib/shared/date-utils';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  SettlementReportRecord,
} from '@/lib/fintable/types';

function computeAgeDays(doc: IncomingDocumentRecord): number | null {
  const dateKey = resolveDocumentDateKey(doc.dokument.dataWystawienia);
  const fallbackIso = doc.meta.originalSavedAtIso || doc.meta.processedAtIso || '';
  const ms = dateKey ? Date.parse(`${dateKey}T08:00:00.000Z`) : Date.parse(fallbackIso);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24)));
}

// ============================================================================
// 1. PULPIT: DOKUMENTY I OBIEG — Wiek otwartych dokumentów (Aging buckets)
// ============================================================================
export function OpenDocsAgingKpiWidget({
  records,
  onOpenDocumentInWorkspace,
}: {
  records: IncomingDocumentRecord[];
  onOpenDocumentInWorkspace?: (documentId: string) => void;
}) {
  const [selectedBucket, setSelectedBucket] = useState<'ALL' | '0_7' | '8_14' | '15_30' | '30_PLUS'>(
    '30_PLUS'
  );

  const aging = useMemo(() => {
    const open = records.filter((r) => r.stanRozliczenia?.status !== 'ROZLICZONA');
    const items: Array<{
      doc: IncomingDocumentRecord;
      ageDays: number;
      bucket: '0_7' | '8_14' | '15_30' | '30_PLUS';
    }> = [];

    for (const doc of open) {
      const age = computeAgeDays(doc);
      if (age === null) continue;
      const bucket =
        age <= 7 ? '0_7' : age <= 14 ? '8_14' : age <= 30 ? '15_30' : '30_PLUS';
      items.push({ doc, ageDays: age, bucket });
    }
    items.sort((a, b) => b.ageDays - a.ageDays);

    return {
      total: items.length,
      b0_7: items.filter((i) => i.bucket === '0_7'),
      b8_14: items.filter((i) => i.bucket === '8_14'),
      b15_30: items.filter((i) => i.bucket === '15_30'),
      b30Plus: items.filter((i) => i.bucket === '30_PLUS'),
      all: items,
    };
  }, [records]);

  const visibleItems = useMemo(() => {
    if (selectedBucket === '0_7') return aging.b0_7;
    if (selectedBucket === '8_14') return aging.b8_14;
    if (selectedBucket === '15_30') return aging.b15_30;
    if (selectedBucket === '30_PLUS') return aging.b30Plus;
    return aging.all;
  }, [aging, selectedBucket]);

  return (
    <div className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-slate-900">
          <Clock className="w-4 h-4 text-amber-600" />
          <span>Wiek otwartych dokumentów (WZ / FV)</span>
        </div>
        <span className="text-[11px] text-slate-500 font-semibold">
          Nierozliczone razem: <strong className="text-slate-900">{aging.total}</strong>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          {
            key: '0_7' as const,
            label: '0–7 dni',
            count: aging.b0_7.length,
            cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
          },
          {
            key: '8_14' as const,
            label: '8–14 dni',
            count: aging.b8_14.length,
            cls: 'border-sky-200 bg-sky-50/70 text-sky-900',
          },
          {
            key: '15_30' as const,
            label: '15–30 dni',
            count: aging.b15_30.length,
            cls: 'border-amber-200 bg-amber-50/70 text-amber-900',
          },
          {
            key: '30_PLUS' as const,
            label: '30+ dni (zaległe)',
            count: aging.b30Plus.length,
            cls:
              aging.b30Plus.length > 0
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-slate-200 bg-slate-50 text-slate-600',
          },
        ].map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === b.key ? 'ALL' : b.key)}
            className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${b.cls} ${
              selectedBucket === b.key ? 'ring-2 ring-slate-900/20 shadow-xs' : 'opacity-85 hover:opacity-100'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
              {b.label}
            </div>
            <div className="text-lg font-black font-mono mt-0.5">{b.count}</div>
          </button>
        ))}
      </div>

      {visibleItems.length > 0 ? (
        <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-52 overflow-y-auto">
          {visibleItems.slice(0, 12).map(({ doc, ageDays }) => (
            <div
              key={doc.meta.documentId}
              className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="font-mono font-bold text-slate-900 truncate">
                  {doc.dokument.typ} {doc.dokument.numer}{' '}
                  <span className="font-sans font-normal text-slate-500">
                    · {doc.dostawca.nazwa}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  Budowa: {String(doc.polaDodatkowe?.przypisanaBudowa || 'Nieprzypisana')} · Data:{' '}
                  {doc.dokument.dataWystawienia || '—'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-extrabold ${
                    ageDays > 30
                      ? 'bg-rose-100 text-rose-800'
                      : ageDays > 14
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {ageDays} dni
                </span>
                {onOpenDocumentInWorkspace && (
                  <button
                    type="button"
                    onClick={() => onOpenDocumentInWorkspace(doc.meta.documentId)}
                    className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                    title="Otwórz dokument"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
          Brak nierozliczonych dokumentów w wybranym przedziale.
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. PULPIT: ROZLICZENIA — Skuteczność AI i Poprawki (Match Rate + Override)
// ============================================================================
export function SettlementAiQualityKpiWidget({
  records,
  getAuthToken,
}: {
  records: IncomingDocumentRecord[];
  getAuthToken?: () => Promise<string | null>;
}) {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!getAuthToken) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/fintable/os/settlement-reports', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (res.ok && active) {
          const data = (await res.json()) as { reports?: SettlementReportRecord[] };
          if (Array.isArray(data.reports)) setReports(data.reports);
        }
      } catch {
        // fail-soft
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const onUpdate = () => void load();
    window.addEventListener('pesam-acceptances-updated', onUpdate);
    return () => {
      active = false;
      window.removeEventListener('pesam-acceptances-updated', onUpdate);
    };
  }, [getAuthToken]);

  const stats = useMemo(() => {
    let totalLines = 0;
    let autoMatched = 0;
    let manualOverrides = 0;
    let exceptions = 0;
    let directorOverrides = 0;

    for (const r of reports) {
      directorOverrides += Object.keys(r.korektyDyrektora ?? {}).length;
      for (const m of r.powiazaniaPozycji ?? []) {
        totalLines += 1;
        if (m.matchMethod === 'MANUAL_OVERRIDE') manualOverrides += 1;
        else if ((m.wzSources?.length ?? 0) > 0) autoMatched += 1;
        if (
          m.status === 'EXTRA_ON_INVOICE_NO_WZ' ||
          m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' ||
          m.status === 'QTY_MISMATCH'
        ) {
          exceptions += 1;
        }
      }
    }

    const signedDocs = records.filter((r) =>
      Boolean(r.obiegPodpisow?.podpisanoIso || r.obiegPodpisow?.podpisal)
    ).length;
    const sigPct = records.length > 0 ? Math.round((signedDocs / records.length) * 100) : 100;

    return {
      reportCount: reports.length,
      totalLines,
      autoMatched,
      manualOverrides,
      directorOverrides,
      exceptions,
      matchRatePct: totalLines > 0 ? Math.round((autoMatched / totalLines) * 100) : 100,
      overrideRatePct: totalLines > 0 ? Math.round((manualOverrides / totalLines) * 100) : 0,
      exceptionRatePct: totalLines > 0 ? Math.round((exceptions / totalLines) * 100) : 0,
      sigPct,
      signedDocs,
      totalDocs: records.length,
    };
  }, [reports, records]);

  return (
    <div className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-slate-900">
          <Cpu className="w-4 h-4 text-indigo-600" />
          <span>Skuteczność AI i Poprawki (Match Rate)</span>
        </div>
        <span className="text-[11px] text-slate-500 font-semibold">
          {loading ? 'Ładowanie…' : `Rozliczeń: ${stats.reportCount} · Pozycji: ${stats.totalLines}`}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
          <div className="text-[10px] font-bold uppercase text-emerald-800">
            Match Rate (AI Auto)
          </div>
          <div className="text-lg font-black font-mono text-emerald-900 mt-0.5">
            {stats.matchRatePct}%
          </div>
          <div className="text-[10px] text-emerald-800/80">
            {stats.autoMatched}/{stats.totalLines} poz. bez ręcznej zmiany
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
          <div className="text-[10px] font-bold uppercase text-amber-800">
            Human Override Rate
          </div>
          <div className="text-lg font-black font-mono text-amber-900 mt-0.5">
            {stats.overrideRatePct}%
          </div>
          <div className="text-[10px] text-amber-800/80">
            {stats.manualOverrides} ręcznych · {stats.directorOverrides} kor. Dyr.
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
          <div className="text-[10px] font-bold uppercase text-rose-800">
            Exception Rate
          </div>
          <div className="text-lg font-black font-mono text-rose-900 mt-0.5">
            {stats.exceptionRatePct}%
          </div>
          <div className="text-[10px] text-rose-800/80">
            {stats.exceptions} rozbieżności / braków WZ
          </div>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5">
          <div className="text-[10px] font-bold uppercase text-indigo-800">
            Zgodność podpisów
          </div>
          <div className="text-lg font-black font-mono text-indigo-900 mt-0.5">
            {stats.sigPct}%
          </div>
          <div className="text-[10px] text-indigo-800/80">
            {stats.signedDocs}/{stats.totalDocs} dok. podpisanych
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. PULPIT: KOSZTY I RAPORTY — Zgodność i Audyt (Podpisy, Reguły, Role / SoD)
// ============================================================================
export function ComplianceAndSodKpiWidget({
  records,
  sites,
  getAuthToken,
}: {
  records: IncomingDocumentRecord[];
  sites: ConstructionSite[];
  getAuthToken?: () => Promise<string | null>;
}) {
  const [reports, setReports] = useState<SettlementReportRecord[]>([]);

  useEffect(() => {
    if (!getAuthToken) return;
    let active = true;
    const load = async () => {
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/fintable/os/settlement-reports', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (res.ok && active) {
          const data = (await res.json()) as { reports?: SettlementReportRecord[] };
          if (Array.isArray(data.reports)) setReports(data.reports);
        }
      } catch {
        // fail-soft
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [getAuthToken]);

  const audit = useMemo(() => {
    const totalDocs = records.length;
    const signedDocs = records.filter((r) =>
      Boolean(r.obiegPodpisow?.podpisanoIso || r.obiegPodpisow?.podpisal)
    ).length;
    const signaturePct = totalDocs > 0 ? Math.round((signedDocs / totalDocs) * 100) : 100;

    let ruleViolations = 0;
    let ruleBlocks = 0;
    for (const r of records) {
      if (r.kontrolaZasadBudowy?.maNaruszenia) {
        ruleViolations += r.kontrolaZasadBudowy.naruszenia?.length ?? 0;
        ruleBlocks += r.kontrolaZasadBudowy.liczbaBlokad ?? 0;
      }
    }

    const approvers = new Set<string>();
    for (const rep of reports) {
      for (const st of rep.obiegAkceptacji?.pieczatki ?? []) {
        if (st.osoba) approvers.add(st.osoba.trim().toLowerCase());
      }
    }
    const samePersonDocs = records.filter((doc) => {
      const up = String(
        doc.obiegPodpisow?.wprowadzil?.osoba || doc.polaDodatkowe?.wprowadzil || ''
      )
        .trim()
        .toLowerCase();
      return up && approvers.has(up);
    });

    const activeRulesCount = sites.reduce(
      (sum, s) => sum + (s.purchaseRules ?? []).filter((pr) => pr.active).length,
      0
    );

    return {
      totalDocs,
      signedDocs,
      signaturePct,
      ruleViolations,
      ruleBlocks,
      activeRulesCount,
      samePersonCount: samePersonDocs.length,
    };
  }, [records, sites, reports]);

  return (
    <div className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-slate-900">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Zgodność i Audyt (Podpisy, Reguły, Rozdział ról)</span>
        </div>
        <span className="text-[11px] text-slate-500">
          Aktywne reguły budów: <strong>{audit.activeRulesCount}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Signature Compliance
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
              {audit.signaturePct}%
            </div>
            <div className="text-[11px] text-slate-600">
              {audit.signedDocs} z {audit.totalDocs} podpisanych
            </div>
          </div>
          {audit.signaturePct === 100 ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Naruszenia Reguł (Rules)
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
              {audit.ruleViolations}
            </div>
            <div className="text-[11px] text-slate-600">
              Blokad krytycznych: {audit.ruleBlocks}
            </div>
          </div>
          {audit.ruleViolations === 0 ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Rozdział ról (SoD)
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
              {audit.samePersonCount}
            </div>
            <div className="text-[11px] text-slate-600">
              dok. wgranych i zatw. przez tę samą osobę
            </div>
          </div>
          <UserCheck className="w-5 h-5 text-indigo-600 shrink-0" />
        </div>
      </div>
    </div>
  );
}
