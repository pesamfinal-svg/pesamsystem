'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  FileCheck2,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  buildDeterministicDocumentSummary,
  getContractorRoleKey,
  getDocumentOriginStatus,
  inferContractorBusinessRole,
} from '@/lib/fintable/documentEnrichmentJs';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import { evaluatePostCloseImpact } from '@/lib/shared/month-closing';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  hasValidDocumentDate,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import type {
  ConstructionSite,
  ContractorBusinessRole,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  MonthlyExecutiveReportSnapshot,
  MonthlyReportAdjustment,
  OperatorProfile,
} from '@/lib/fintable/types';
import { ExecutiveReportModal } from './ExecutiveReportModal';
import type { ReportAssistantContext } from './OsSlideOutAssistant';

interface MonthlyExecutiveReportWorkspaceProps {
  records: IncomingDocumentRecord[];
  constructionSites: ConstructionSite[];
  activeOperator: OperatorProfile;
  isAdmin: boolean;
  getAuthToken?: () => Promise<string | null>;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onAskAiAboutReport: (ctx: ReportAssistantContext) => void;
}

const CONTRACTOR_ROLE_STORAGE_KEY = 'pesam_contractor_roles_v1';

function loadContractorRoleOverrides(): Record<string, ContractorBusinessRole> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CONTRACTOR_ROLE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ContractorBusinessRole>) : {};
  } catch {
    return {};
  }
}

export function MonthlyExecutiveReportWorkspace({
  records,
  constructionSites,
  activeOperator,
  isAdmin,
  getAuthToken,
  onOpenOriginalModal,
  onAskAiAboutReport,
}: MonthlyExecutiveReportWorkspaceProps) {
  const defaultMonth = useMemo(() => {
    const months = records
      .map((r) => resolveDocumentMonthKey(r.dokument.dataWystawienia))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort((a, b) => b.localeCompare(a));
    return months[0] || new Date().toISOString().slice(0, 7);
  }, [records]);

  const [monthKey, setMonthKey] = useState(defaultMonth);
  const [siteName, setSiteName] = useState('ALL');
  const [contractorRoleFilter, setContractorRoleFilter] = useState<ContractorBusinessRole | 'ALL'>('ALL');
  const [contractorFilter, setContractorFilter] = useState('ALL');

  const [roleOverrides, setRoleOverrides] = useState<Record<string, ContractorBusinessRole>>(
    loadContractorRoleOverrides
  );

  // Powiązane raporty AI (generowane przez Biuro/księgową oraz Dyrekcję)
  const [linkedAiReports, setLinkedAiReports] = useState<GeneratedExecutiveReport[]>([]);
  const [viewingAiModalOpen, setViewingAiModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const res = await fetch('/api/fintable/os/report-agent', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          success?: boolean;
          reports?: GeneratedExecutiveReport[];
        };
        if (active && json.success && Array.isArray(json.reports)) {
          setLinkedAiReports(json.reports);
        }
      } catch {
        // fail-soft
      }
    })();
    return () => {
      active = false;
    };
  }, [getAuthToken]);

  const matchingAiReports = useMemo(() => {
    const siteLow = siteName === 'ALL' ? '' : siteName.trim().toLowerCase();
    return linkedAiReports.filter((rep) => {
      if (siteLow) {
        const repSites = (rep.siteNames ?? []).map((s) => s.trim().toLowerCase());
        if (repSites.length > 0 && !repSites.includes(siteLow)) return false;
      }
      const repMonth = String(rep.monthKey ?? '').trim();
      if (monthKey && repMonth && repMonth !== monthKey) return false;
      return true;
    });
  }, [linkedAiReports, siteName, monthKey]);

  // Stan edycji Szefa
  const [executiveNotes, setExecutiveNotes] = useState('');
  const [excludedDocs, setExcludedDocs] = useState<Record<string, string>>({});
  const [adjustments, setAdjustments] = useState<MonthlyReportAdjustment[]>([]);
  const [newAdjLabel, setNewAdjLabel] = useState('');
  const [newAdjAmount, setNewAdjAmount] = useState('');

  // Stan zapisu / snapshotów z Firestore
  const [savedReports, setSavedReports] = useState<MonthlyExecutiveReportSnapshot[]>([]);
  const [closedMonths, setClosedMonths] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadReports = async () => {
      if (!getAuthToken) return;
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/monthly-reports', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          success?: boolean;
          reports?: MonthlyExecutiveReportSnapshot[];
          closedMonths?: string[];
        };
        if (json.success && !cancelled) {
          setSavedReports(json.reports ?? []);
          setClosedMonths(json.closedMonths ?? []);
        }
      } catch {
        // fallback lokalny
      }
    };
    void loadReports();
    return () => {
      cancelled = true;
    };
  }, [getAuthToken]);

  // Lista dostępnych miesięcy i budów
  const availableMonths = useMemo(() => {
    const set = new Set<string>([defaultMonth]);
    for (const r of records) {
      const m = resolveDocumentMonthKey(r.dokument.dataWystawienia);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records, defaultMonth]);

  const availableSites = useMemo(() => {
    const set = new Set<string>();
    for (const s of constructionSites) set.add(s.name);
    for (const r of records) set.add(extractSiteLabel(r));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [constructionSites, records]);

  // Grupowanie ról kontrahentów
  const contractorInfo = useMemo(() => {
    const map = new Map<string, { key: string; name: string; recs: IncomingDocumentRecord[] }>();
    for (const r of records) {
      const key = getContractorRoleKey(r);
      const cur = map.get(key) ?? { key, name: r.dostawca.nazwa || r.dostawca.nip, recs: [] };
      cur.recs.push(r);
      map.set(key, cur);
    }
    const list = Array.from(map.values()).map((c) => ({
      ...c,
      role: inferContractorBusinessRole(c.recs, roleOverrides),
    }));
    const byKey = new Map(list.map((c) => [c.key, c]));
    return { list, byKey };
  }, [records, roleOverrides]);

  // Załaduj istniejący snapshot jeśli pasuje do wybranego filtra
  const matchingSnapshot = useMemo(
    () =>
      savedReports.find(
        (r) =>
          r.monthKey === monthKey &&
          r.siteName === siteName &&
          (r.contractorFilter || 'ALL') === contractorFilter
      ) ?? null,
    [savedReports, monthKey, siteName, contractorFilter]
  );

  useEffect(() => {
    if (matchingSnapshot) {
      setExecutiveNotes(matchingSnapshot.executiveNotes || '');
      setExcludedDocs(matchingSnapshot.excludedDocumentIds || {});
      setAdjustments(matchingSnapshot.manualAdjustments || []);
    } else {
      setExecutiveNotes('');
      setExcludedDocs({});
      setAdjustments([]);
    }
  }, [matchingSnapshot?.id]);

  // Przefiltrowane dokumenty dla raportu
  const periodDocs = useMemo(() => {
    return records.filter((rec) => {
      const docMonth = resolveDocumentMonthKey(rec.dokument.dataWystawienia);
      if (docMonth !== monthKey) return false;
      if (siteName !== 'ALL' && extractSiteLabel(rec) !== siteName) return false;
      const cKey = getContractorRoleKey(rec);
      const cRole = contractorInfo.byKey.get(cKey)?.role ?? 'DOSTAWCA_MATERIALOW';
      if (contractorRoleFilter !== 'ALL' && cRole !== contractorRoleFilter) return false;
      if (contractorFilter !== 'ALL' && cKey !== contractorFilter) return false;
      return true;
    });
  }, [records, monthKey, siteName, contractorRoleFilter, contractorFilter, contractorInfo.byKey]);

  const unreadableDateDocs = useMemo(() => {
    return records.filter((rec) => {
      if (hasValidDocumentDate(rec.dokument.dataWystawienia)) return false;
      if (siteName !== 'ALL' && extractSiteLabel(rec) !== siteName) return false;
      const cKey = getContractorRoleKey(rec);
      const cRole = contractorInfo.byKey.get(cKey)?.role ?? 'DOSTAWCA_MATERIALOW';
      if (contractorRoleFilter !== 'ALL' && cRole !== contractorRoleFilter) return false;
      if (contractorFilter !== 'ALL' && cKey !== contractorFilter) return false;
      return true;
    });
  }, [records, siteName, contractorRoleFilter, contractorFilter, contractorInfo.byKey]);

  const includedDocs = useMemo(
    () => periodDocs.filter((d) => !(d.meta.documentId in excludedDocs)),
    [periodDocs, excludedDocs]
  );

  // Detekcja spóźnionych dokumentów z zamkniętego miesiąca (ochrona z month-closing.ts)
  const lateClosedDocs = useMemo(() => {
    if (!closedMonths.includes(monthKey) || !matchingSnapshot?.signedAtIso) return [];
    return periodDocs.filter((d) => {
      const impact = evaluatePostCloseImpact({
        documentDate:
          resolveDocumentDateKey(d.dokument.dataWystawienia) || d.dokument.dataWystawienia,
        closedMonths,
      });
      return impact.is_closed_month && d.meta.processedAtIso > matchingSnapshot.signedAtIso!;
    });
  }, [closedMonths, monthKey, matchingSnapshot?.signedAtIso, periodDocs]);

  // Obliczenia finansowe raportu (0 zł JS)
  const totals = useMemo(() => {
    let invoicedNet = 0;
    let invoicedGross = 0;
    let openWzNet = 0;
    let openWzGross = 0;
    let receiptsGross = 0;
    let discountSavedNet = 0;
    let unsignedCount = 0;
    let alertsCount = 0;
    let materialsGross = 0;
    let subcontractorsGross = 0;
    let mixedGross = 0;

    for (const rec of includedDocs) {
      const net = rec.podsumowanie.razemNetto ?? 0;
      const gross = rec.podsumowanie.razemBrutto ?? 0;
      const origin = getDocumentOriginStatus(rec);
      if (!origin.isSigned) unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia || origin.needsBiuro) alertsCount += 1;
      if (typeof rec.stanRozliczenia?.sumaRabatuNetto === 'number') {
        discountSavedNet += rec.stanRozliczenia.sumaRabatuNetto;
      }

      if (rec.dokument.typ === 'WZ') {
        if (rec.stanRozliczenia?.status !== 'ROZLICZONA') {
          openWzNet += net;
          openWzGross += gross;
        }
      } else if (rec.dokument.typ === 'PARAGON') {
        receiptsGross += gross;
      } else {
        invoicedNet += net;
        invoicedGross += gross;
      }

      const isSettledWz =
        rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status === 'ROZLICZONA';
      if (!isSettledWz) {
        const role = contractorInfo.byKey.get(getContractorRoleKey(rec))?.role ?? 'DOSTAWCA_MATERIALOW';
        if (role === 'PODWYKONAWCA_USLUG') subcontractorsGross += gross;
        else if (role === 'MIESZANY') mixedGross += gross;
        else materialsGross += gross;
      }
    }

    const manualAdjustmentsNet = adjustments.reduce((acc, a) => acc + (Number(a.amountNet) || 0), 0);
    const finalTotalNet = invoicedNet + openWzNet + receiptsGross + manualAdjustmentsNet;

    return {
      invoicedNet,
      invoicedGross,
      openWzNet,
      openWzGross,
      receiptsGross,
      discountSavedNet,
      manualAdjustmentsNet,
      finalTotalNet,
      docCount: includedDocs.length,
      unsignedCount,
      alertsCount,
      materialsGross,
      subcontractorsGross,
      mixedGross,
    };
  }, [includedDocs, adjustments, contractorInfo.byKey]);

  const isSignedSnapshot = matchingSnapshot?.status === 'SIGNED_DIGITAL';
  const canSign = isAdmin || activeOperator.role === 'SZEF';

  const persistSnapshot = async (targetStatus: 'DRAFT' | 'SIGNED_DIGITAL') => {
    setIsSaving(true);
    setStatusBanner(null);
    const nowIso = new Date().toISOString();
    const payload: MonthlyExecutiveReportSnapshot = {
      id:
        matchingSnapshot?.id ||
        `rep_${monthKey}_${siteName}_${contractorFilter}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      monthKey,
      siteName,
      contractorFilter,
      contractorRoleFilter,
      status: targetStatus,
      executiveNotes,
      excludedDocumentIds: excludedDocs,
      manualAdjustments: adjustments,
      totals: {
        invoicedNet: totals.invoicedNet,
        invoicedGross: totals.invoicedGross,
        openWzNet: totals.openWzNet,
        openWzGross: totals.openWzGross,
        receiptsGross: totals.receiptsGross,
        discountSavedNet: totals.discountSavedNet,
        manualAdjustmentsNet: totals.manualAdjustmentsNet,
        finalTotalNet: totals.finalTotalNet,
        docCount: totals.docCount,
        unsignedCount: totals.unsignedCount,
        alertsCount: totals.alertsCount,
      },
      ...(targetStatus === 'SIGNED_DIGITAL'
        ? {
            signedByName: activeOperator.name,
            signedByUid: activeOperator.id,
            signedAtIso: nowIso,
          }
        : {}),
      updatedAtIso: nowIso,
    };

    try {
      const token = getAuthToken ? await getAuthToken() : null;
      if (token) {
        const res = await fetch('/api/fintable/os/monthly-reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ report: payload }),
        });
        const json = (await res.json()) as {
          success?: boolean;
          report?: MonthlyExecutiveReportSnapshot;
          error?: string;
        };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Błąd zapisu raportu.');
        }
        const saved = json.report ?? payload;
        setSavedReports((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        if (targetStatus === 'SIGNED_DIGITAL' && !closedMonths.includes(monthKey)) {
          setClosedMonths((prev) => [...prev, monthKey]);
        }
      } else {
        setSavedReports((prev) => [payload, ...prev.filter((r) => r.id !== payload.id)]);
      }

      setStatusBanner(
        targetStatus === 'SIGNED_DIGITAL'
          ? `Raport za ${monthKey} został zatwierdzony i podpisany cyfrowo przez ${activeOperator.name}.`
          : `Zapisano wersję roboczą raportu za ${monthKey}.`
      );
      setTimeout(() => setStatusBanner(null), 5000);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Nie udało się zapisać raportu.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAskAi = () => {
    const context: ReportAssistantContext = {
      title: `Raport miesięczny ${monthKey} (${siteName === 'ALL' ? 'Wszystkie budowy' : siteName})`,
      monthKey,
      siteName: siteName === 'ALL' ? 'Wszystkie budowy' : siteName,
      contractorFilter: contractorFilter === 'ALL' ? undefined : contractorInfo.byKey.get(contractorFilter)?.name,
      summaryJson: totals,
      documentsJson: includedDocs.map((d) => ({
        documentId: d.meta.documentId,
        numer: d.dokument.numer,
        typ: d.dokument.typ,
        data: d.dokument.dataWystawienia,
        kontrahent: d.dostawca.nazwa,
        nip: d.dostawca.nip,
        rolaKontrahenta: contractorInfo.byKey.get(getContractorRoleKey(d))?.role,
        budowa: extractSiteLabel(d),
        netto: d.podsumowanie.razemNetto,
        brutto: d.podsumowanie.razemBrutto,
        podpisStatus: getDocumentOriginStatus(d).label,
        rozliczenieStatus: d.stanRozliczenia?.status ?? 'OTWARTA',
        opis: buildDeterministicDocumentSummary(d),
        pozycjeCount: d.tabelaPozycji.length,
      })),
    };
    onAskAiAboutReport(context);
  };

  const handleAddAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(newAdjAmount.replace(',', '.'));
    if (!newAdjLabel.trim() || !Number.isFinite(amount)) return;
    setAdjustments((prev) => [
      ...prev,
      { id: `adj_${Date.now()}`, label: newAdjLabel.trim(), amountNet: amount },
    ]);
    setNewAdjLabel('');
    setNewAdjAmount('');
  };

  const toggleContractorRole = (key: string, current: ContractorBusinessRole) => {
    const next: ContractorBusinessRole =
      current === 'DOSTAWCA_MATERIALOW' ? 'PODWYKONAWCA_USLUG' : 'DOSTAWCA_MATERIALOW';
    const updated = { ...roleOverrides, [key]: next };
    setRoleOverrides(updated);
    try {
      localStorage.setItem(CONTRACTOR_ROLE_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4 max-w-[1400px] mx-auto print:max-w-none print:space-y-3">
      {/* Pasek filtrów i akcji — ukryty w druku A4 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Miesiąc raportu"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Miesiąc: {m} {closedMonths.includes(m) ? '🔒' : ''}
              </option>
            ))}
          </select>

          <select
            aria-label="Budowa"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">Wszystkie budowy</option>
            {availableSites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Typ kontrahenta"
            value={contractorRoleFilter}
            onChange={(e) => setContractorRoleFilter(e.target.value as ContractorBusinessRole | 'ALL')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">Dostawcy i podwykonawcy</option>
            <option value="DOSTAWCA_MATERIALOW">Tylko dostawcy materiałów</option>
            <option value="PODWYKONAWCA_USLUG">Tylko podwykonawcy (usługi)</option>
            <option value="MIESZANY">Mieszani</option>
          </select>

          <select
            aria-label="Konkretny kontrahent"
            value={contractorFilter}
            onChange={(e) => setContractorFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 max-w-[220px]"
          >
            <option value="ALL">Wszyscy kontrahenci</option>
            {contractorInfo.list.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name} ({c.role === 'PODWYKONAWCA_USLUG' ? 'Podw.' : 'Dost.'})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAskAi}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            Zapytaj AI o ten raport
          </button>

          <button
            type="button"
            onClick={() => void persistSnapshot('DRAFT')}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Zapisz roboczą
          </button>

          {canSign && (
            <button
              type="button"
              onClick={() => void persistSnapshot('SIGNED_DIGITAL')}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <PenLine className="w-3.5 h-3.5" />
              {isSignedSnapshot ? 'Aktualizuj podpis cyfrowy' : 'Podpisz cyfrowo'}
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Drukuj / PDF A4
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          {statusBanner}
        </div>
      )}

      {unreadableDateDocs.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>{UNREADABLE_DOCUMENT_DATE_LABEL}:</strong> {unreadableDateDocs.length}{' '}
            dokument(ów) ma nieczytelną lub pustą datę wystawienia (
            {unreadableDateDocs
              .slice(0, 5)
              .map((d) => d.dokument.numer)
              .join(', ')}
            {unreadableDateDocs.length > 5 ? ', …' : ''}) i nie zostało po cichu przypisane do
            żadnego miesiąca.
          </div>
        </div>
      )}

      {lateClosedDocs.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>Ochrona zamkniętego miesiąca ({monthKey}):</strong> po podpisaniu raportu
            pojawiło się {lateClosedDocs.length} spóźnionych dokumentów. Nie zmieniają one
            zatwierdzonego snapshotu wstecz — rozlicz je jako korektę w kolejnym otwartym miesiącu.
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ARKUSZ RAPORTU (edytowalny na ekranie + czysty wydruk A4)          */}
      {/* ================================================================= */}
      <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 print:border-0 print:rounded-none print:p-0">
        {/* Nagłówek raportu + Pieczęć cyfrowa SVG */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-widest text-slate-500">
              PESAM · QDŁATY OS · Miesięczne Zestawienie Rozliczeniowe
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Raport Miesięczny — {monthKey}
            </h1>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
              <span>
                Budowa: <strong>{siteName === 'ALL' ? 'Wszystkie budowy' : siteName}</strong>
              </span>
              <span>·</span>
              <span>
                Zakres:{' '}
                <strong>
                  {contractorFilter !== 'ALL'
                    ? contractorInfo.byKey.get(contractorFilter)?.name
                    : contractorRoleFilter === 'PODWYKONAWCA_USLUG'
                      ? 'Podwykonawcy (usługi)'
                      : contractorRoleFilter === 'DOSTAWCA_MATERIALOW'
                        ? 'Dostawcy materiałów'
                        : 'Wszyscy kontrahenci'}
                </strong>
              </span>
              <span>·</span>
              <span>Dokumentów: {totals.docCount}</span>
            </div>
          </div>

          {/* Pieczęć cyfrowa SVG */}
          {isSignedSnapshot && matchingSnapshot ? (
            <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50/80 px-4 py-2.5 text-emerald-900 font-mono text-[11px] -rotate-1 shadow-xs">
              <div className="text-[9px] tracking-widest uppercase font-bold text-emerald-700">
                ZATWIERDZONO CYFROWO · PESAM
              </div>
              <div className="text-sm font-extrabold text-emerald-800 mt-0.5">
                {matchingSnapshot.signedByName || 'Zarząd'}
              </div>
              <div className="text-[10px]">
                {(matchingSnapshot.signedAtIso || '').slice(0, 16).replace('T', ' ')} ·{' '}
                {fmtMoney(matchingSnapshot.totals.finalTotalNet)} PLN
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-2.5 text-slate-500 text-xs font-semibold flex items-center gap-2">
              <FileCheck2 className="w-4 h-4" />
              Wersja robocza (czeka na podpis Szefa)
            </div>
          )}
        </div>

        {/* Bilans finansowy KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiCard label="Zafakturowane (Netto)" value={`${fmtMoney(totals.invoicedNet)} zł`} />
          <KpiCard
            label="Otwarte WZ (bez FV)"
            value={`${fmtMoney(totals.openWzNet)} zł`}
            accent="text-indigo-700"
          />
          <KpiCard label="Paragony gotówkowe" value={`${fmtMoney(totals.receiptsGross)} zł`} />
          <KpiCard
            label="Rabaty / Korekty ręczne"
            value={`${fmtMoney(totals.manualAdjustmentsNet - totals.discountSavedNet)} zł`}
          />
          <KpiCard
            label="Suma okresu (do rozliczenia)"
            value={`${fmtMoney(totals.finalTotalNet)} zł`}
            accent="text-blue-700"
            highlight
          />
        </div>

        {/* Struktura: Materiały vs Podwykonawcy + Checklista bezpieczeństwa */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Podział: Materiały vs Podwykonawcy (brutto)
            </h3>
            <div className="space-y-1.5 text-xs">
              <RowStat label="Dostawcy materiałów (hurtownie)" value={`${fmtMoney(totals.materialsGross)} zł`} />
              <RowStat label="Podwykonawcy (usługi / robocizna)" value={`${fmtMoney(totals.subcontractorsGross)} zł`} />
              <RowStat label="Kontrahenci mieszani" value={`${fmtMoney(totals.mixedGross)} zł`} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Audyt kompletności i podpisów
            </h3>
            <div className="space-y-1.5 text-xs">
              <RowStat
                label="Dokumenty bez podpisu kierownika"
                value={String(totals.unsignedCount)}
                warn={totals.unsignedCount > 0}
              />
              <RowStat
                label="Błędy / korekty księgowe / alerty zasad"
                value={String(totals.alertsCount)}
                warn={totals.alertsCount > 0}
              />
              <RowStat
                label="Wykluczone ręcznie z tego raportu"
                value={String(Object.keys(excludedDocs).length)}
              />
            </div>
          </div>
        </div>

        {/* Interaktywne korekty / potrącenia i uwagi Szefa */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Korekty ręczne / potrącenia / kaucje (netto)
            </h3>
            {adjustments.length === 0 ? (
              <p className="text-xs text-slate-400">Brak dodatkowych pozycji korekcyjnych.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {adjustments.map((adj) => (
                  <div key={adj.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{adj.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {fmtMoney(adj.amountNet)} zł
                      </span>
                      <button
                        type="button"
                        onClick={() => setAdjustments((p) => p.filter((x) => x.id !== adj.id))}
                        className="text-slate-400 hover:text-red-600 print:hidden cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAddAdjustment} className="flex items-center gap-1.5 pt-1 print:hidden">
              <input
                type="text"
                value={newAdjLabel}
                onChange={(e) => setNewAdjLabel(e.target.value)}
                placeholder="Opis (np. Kaucja gwarancyjna -5%)"
                className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newAdjAmount}
                onChange={(e) => setNewAdjAmount(e.target.value)}
                placeholder="-500"
                className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
              <button
                type="submit"
                className="p-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                title="Dodaj pozycję"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Uwagi i decyzje Zarządu
            </h3>
            <textarea
              value={executiveNotes}
              onChange={(e) => setExecutiveNotes(e.target.value)}
              rows={4}
              placeholder="Wpisz komentarz zarządczy, decyzję o wypłacie dla podwykonawcy lub uwagi do księgowości..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 print:border-0 print:p-0 print:resize-none"
            />
          </div>
        </div>

        {/* Tabela dokumentów okresu */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Zestawienie dokumentów ({periodDocs.length})
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Dokument / Data</th>
                  <th className="px-3 py-2 font-semibold">Kontrahent i typ</th>
                  <th className="px-3 py-2 font-semibold">Budowa</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold text-right">Brutto</th>
                  <th className="px-3 py-2 font-semibold text-right print:hidden">Akcje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Brak dokumentów dla wybranego miesiąca i filtrów.
                    </td>
                  </tr>
                ) : (
                  periodDocs.map((rec) => {
                    const isExcluded = rec.meta.documentId in excludedDocs;
                    const origin = getDocumentOriginStatus(rec);
                    const cKey = getContractorRoleKey(rec);
                    const cRole = contractorInfo.byKey.get(cKey)?.role ?? 'DOSTAWCA_MATERIALOW';
                    return (
                      <tr
                        key={rec.meta.documentId}
                        className={isExcluded ? 'bg-slate-50 text-slate-400 line-through' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">{rec.dokument.numer}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.dokument.typ} · {rec.dokument.dataWystawienia}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="text-slate-800 font-medium">{rec.dostawca.nazwa}</div>
                          <button
                            type="button"
                            onClick={() => toggleContractorRole(cKey, cRole)}
                            className="text-[10px] font-semibold text-indigo-700 hover:underline print:no-underline cursor-pointer"
                          >
                            {cRole === 'PODWYKONAWCA_USLUG' ? 'Podwykonawca' : 'Dostawca materiałów'}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{extractSiteLabel(rec)}</td>
                        <td className="px-3 py-2">
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${origin.badgeClass}`}>
                            {origin.shortLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          {fmtMoney(rec.podsumowanie.razemBrutto ?? 0)} zł
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap space-x-1 print:hidden">
                          <button
                            type="button"
                            onClick={() => onOpenOriginalModal(rec)}
                            className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Podgląd skanu"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isExcluded) {
                                setExcludedDocs((prev) => {
                                  const next = { ...prev };
                                  delete next[rec.meta.documentId];
                                  return next;
                                });
                              } else {
                                setExcludedDocs((prev) => ({
                                  ...prev,
                                  [rec.meta.documentId]: 'Przesunięty przez Zarząd',
                                }));
                              }
                            }}
                            className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title={isExcluded ? 'Przywróć do raportu' : 'Wyklucz z tego raportu'}
                          >
                            {isExcluded ? (
                              <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Powiązane raporty AI (Księgowa / Biuro / Dyrekcja) */}
        {matchingAiReports.length > 0 && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-indigo-700 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-indigo-950">
                  Powiązane raporty AI (Biuro / Dyrekcja): {matchingAiReports.length}
                </div>
                <div className="text-[11px] text-indigo-800/80 truncate">
                  {matchingAiReports
                    .slice(0, 2)
                    .map((r) => `${r.title || 'Raport AI'} (${(r.generatedAtIso || '').slice(0, 10)})`)
                    .join(' · ')}
                  {matchingAiReports.length > 2 ? '…' : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewingAiModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
              Otwórz raporty ({matchingAiReports.length})
            </button>
          </div>
        )}

        {/* Bloki na podpisy fizyczne (widoczne na wydruku A4 i na dole dokumentu) */}
        <div className="pt-8 grid grid-cols-2 lg:grid-cols-4 gap-6 text-[11px] text-slate-600">
          <SignatureSlot title="Sporządził (Biuro / Księgowość)" />
          <SignatureSlot title="Potwierdził (Kierownik Budowy)" />
          <SignatureSlot title="Zatwierdził (Zarząd / Szef)" />
          <SignatureSlot
            title={
              contractorRoleFilter === 'PODWYKONAWCA_USLUG' || contractorFilter !== 'ALL'
                ? 'Podwykonawca / Kontrahent'
                : 'Uwagi / Pieczątka firmowa'
            }
          />
        </div>
      </article>

      <ExecutiveReportModal
        open={viewingAiModalOpen}
        title="Powiązane raporty AI (Biuro / Dyrekcja)"
        subtitle={`${siteName === 'ALL' ? 'Wszystkie budowy' : siteName} · ${monthKey}`}
        reports={matchingAiReports}
        generating={false}
        onGenerate={() => {}}
        onClose={() => setViewingAiModalOpen(false)}
        getAuthToken={getAuthToken ?? (async () => null)}
      />
    </div>
  );
}

function KpiCard({
  label,
  value,
  accent = 'text-slate-900',
  highlight = false,
}: {
  label: string;
  value: string;
  accent?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        highlight ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-slate-50/50'
      }`}
    >
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`text-base sm:text-lg font-extrabold font-mono tabular-nums mt-1 ${accent}`}>
        {value}
      </div>
    </div>
  );
}

function RowStat({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <span className="text-slate-600">{label}</span>
      <span className={`font-mono font-bold tabular-nums ${warn ? 'text-amber-700' : 'text-slate-900'}`}>
        {value}
      </span>
    </div>
  );
}

function SignatureSlot({ title }: { title: string }) {
  return (
    <div className="pt-8 border-t border-dotted border-slate-400 text-center">
      <div className="font-semibold text-slate-700">{title}</div>
      <div className="text-[10px] text-slate-400">data i czytelny podpis</div>
    </div>
  );
}
