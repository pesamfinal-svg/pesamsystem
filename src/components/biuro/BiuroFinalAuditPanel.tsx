// src/components/biuro/BiuroFinalAuditPanel.tsx
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  BlackboxEventRecord,
  DeepAuditPlanGroup,
  DeepPlanStep,
  FinalAuditProposal,
} from '@/types/biuro/blackbox.types';
import type { PhaseADeterministicSummary } from '@/lib/biuro/final-audit.agent';

interface Props {
  defaultMonth?: string;
  onOpenWz?: (wzId: string) => void;
  onOpenInvoice?: (invoiceKey: string) => void;
  onDataChanged?: () => void;
}

function getDefaultYearMonth(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Warsaw',
      year: 'numeric',
      month: '2-digit',
    })
      .format(new Date())
      .slice(0, 7);
  } catch {
    return new Date().toISOString().slice(0, 7);
  }
}

export default function BiuroFinalAuditPanel({
  defaultMonth,
  onOpenWz,
  onOpenInvoice,
  onDataChanged,
}: Props) {
  const [monthKey, setMonthKey] = useState<string>(defaultMonth || getDefaultYearMonth());
  const [loading, setLoading] = useState<boolean>(false);
  const [runningAudit, setRunningAudit] = useState<boolean>(false);
  const [runningDeepSolve, setRunningDeepSolve] = useState<boolean>(false);
  const [hasCompletedStandardAudit, setHasCompletedStandardAudit] = useState<boolean>(false);
  const [hasCompletedDeepSolve, setHasCompletedDeepSolve] = useState<boolean>(false);
  const [phaseA, setPhaseA] = useState<PhaseADeterministicSummary | null>(null);
  const [proposals, setProposals] = useState<FinalAuditProposal[]>([]);
  const [deepGroups, setDeepGroups] = useState<DeepAuditPlanGroup[]>([]);
  const [blackboxEvents, setBlackboxEvents] = useState<BlackboxEventRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBlackbox, setShowBlackbox] = useState<boolean>(false);
  const [showPhaseADetails, setShowPhaseADetails] = useState<boolean>(false);
  const [expandedMathProof, setExpandedMathProof] = useState<Record<string, boolean>>({});
  const [busyStepId, setBusyStepId] = useState<string | null>(null);

  const loadMonthAudit = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const [auditRes, deepRes] = await Promise.all([
        fetch(`/api/biuro/final-audit?month=${encodeURIComponent(targetMonth)}`),
        fetch(`/api/biuro/final-audit/deep-solve?month=${encodeURIComponent(targetMonth)}`),
      ]);
      const auditJson = await auditRes.json();
      if (!auditRes.ok || !auditJson.success) {
        throw new Error(auditJson.error || 'Nie udało się pobrać danych audytu.');
      }
      setPhaseA(auditJson.phaseA || null);
      const loadedProposals = Array.isArray(auditJson.proposals) ? auditJson.proposals : [];
      setProposals(loadedProposals);
      setBlackboxEvents(Array.isArray(auditJson.blackbox_events) ? auditJson.blackbox_events : []);
      if (loadedProposals.length > 0) {
        setHasCompletedStandardAudit(true);
      }

      if (deepRes.ok) {
        const deepJson = await deepRes.json();
        if (deepJson.success && Array.isArray(deepJson.groups)) {
          setDeepGroups(deepJson.groups);
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd ładowania audytu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonthAudit(monthKey);
  }, [monthKey, loadMonthAudit]);

  const handleRunAudit = async () => {
    setRunningAudit(true);
    setError(null);
    try {
      const res = await fetch('/api/biuro/final-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month_key: monthKey }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd uruchamiania audytu.');
      }
      setPhaseA(json.phaseA || null);
      setProposals(Array.isArray(json.proposals) ? json.proposals : []);
      setBlackboxEvents(Array.isArray(json.blackbox_events) ? json.blackbox_events : []);
      setHasCompletedStandardAudit(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd uruchamiania audytu.');
    } finally {
      setRunningAudit(false);
    }
  };

  const handleRunDeepSolve = async () => {
    setRunningDeepSolve(true);
    setError(null);
    try {
      const res = await fetch('/api/biuro/final-audit/deep-solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month_key: monthKey }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd uruchamiania Głębokiej Analizy (Tor 2).');
      }
      setDeepGroups(Array.isArray(json.groups) ? json.groups : []);
      setHasCompletedDeepSolve(true);
      if (Array.isArray(json.blackbox_events)) {
        setBlackboxEvents(json.blackbox_events);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd uruchamiania Toru 2.');
    } finally {
      setRunningDeepSolve(false);
    }
  };

  const handleDecision = async (proposalId: string, decision: 'ACCEPTED' | 'REJECTED') => {
    try {
      const res = await fetch('/api/biuro/final-audit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: monthKey,
          proposal_id: proposalId,
          decision,
          decided_by: 'Biuro',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd zapisu decyzji.');
      }
      setProposals(prev => prev.map(p => (p.id === proposalId ? json.proposal : p)));
      onDataChanged?.();
      void loadMonthAudit(monthKey);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać decyzji.');
    }
  };

  const handleSelectPlanOption = async (groupId: string, planId: string) => {
    setDeepGroups(prev =>
      prev.map(g => (g.id === groupId ? { ...g, selected_plan_id: planId } : g))
    );
    try {
      await fetch('/api/biuro/final-audit/deep-solve', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: monthKey,
          group_id: groupId,
          plan_id: planId,
          select_plan_only: true,
        }),
      });
    } catch {
      // wybór widoku zapisywany optymistycznie
    }
  };

  const handleStepDecision = async (
    groupId: string,
    planId: string,
    step: DeepPlanStep,
    decision: 'ACCEPTED' | 'REJECTED'
  ) => {
    setBusyStepId(step.id);
    setError(null);
    try {
      const res = await fetch('/api/biuro/final-audit/deep-solve', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: monthKey,
          group_id: groupId,
          plan_id: planId,
          step_id: step.id,
          decision,
          decided_by: 'Biuro',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać decyzji kroku.');
      }
      if (json.group) {
        setDeepGroups(prev => prev.map(g => (g.id === groupId ? json.group : g)));
      }
      if (Array.isArray(json.blackbox_events)) {
        setBlackboxEvents(json.blackbox_events);
      }
      if (decision === 'ACCEPTED') {
        onDataChanged?.();
        void loadMonthAudit(monthKey);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd zapisu kroku.');
    } finally {
      setBusyStepId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Ostateczne sprawdzenie miesiąca (Czarna Skrzynka + Gemini 2.5 Pro)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Tor 1 (Faza A + B) zbiera konflikty i podstawowe propozycje. Po jego uruchomieniu możesz włączyć{' '}
            <strong className="text-indigo-700">Tor 2 (Sandbox Python)</strong>, który wylicza wielowariantowe plany dopasowań.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={e => setMonthKey(e.target.value)}
            className="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 bg-white"
          />
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={runningAudit || runningDeepSolve || loading}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
          >
            {runningAudit ? 'Sprawdzam miesiąc...' : 'Uruchom Ostateczne sprawdzenie'}
          </button>
          <button
            type="button"
            onClick={handleRunDeepSolve}
            disabled={!hasCompletedStandardAudit || runningDeepSolve || runningAudit || loading}
            title={
              !hasCompletedStandardAudit
                ? 'Najpierw uruchom standardowe Ostateczne sprawdzenie (Tor 1)'
                : 'Uruchom głęboki solver kombinatoryczny w piaskownicy Python'
            }
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
          >
            <span>{runningDeepSolve ? '⏳ Sandbox Python liczy dopasowania...' : '🧠 Głęboka analiza (Tor 2 · Sandbox)'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {phaseA && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Otwarte WZ</div>
              <div className="text-xl font-black text-slate-900 mt-1">{phaseA.open_deliveries.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Problematyczne FV</div>
              <div className="text-xl font-black text-amber-700 mt-1">{phaseA.problem_invoices.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Niepowiązane meldunki</div>
              <div className="text-xl font-black text-slate-900 mt-1">{phaseA.unmatched_driver_notes.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Paragony z NIP PESAM</div>
              <div className="text-xl font-black text-rose-700 mt-1">{phaseA.receipts_with_buyer_nip.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Blokady HITL (Blackbox)</div>
              <div className="text-xl font-black text-indigo-700 mt-1">{phaseA.blocked_blackbox_events.length}</div>
            </div>
          </div>

          {(phaseA.open_deliveries.length > 0 || phaseA.problem_invoices.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <button
                type="button"
                onClick={() => setShowPhaseADetails(v => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
              >
                <span>
                  Szybki podgląd otwartych WZ ({phaseA.open_deliveries.length}) i problematycznych faktur ({phaseA.problem_invoices.length}) bez opuszczania widoku
                </span>
                <span className="text-slate-400">{showPhaseADetails ? 'Ukryj ▲' : 'Rozwiń ▼'}</span>
              </button>

              {showPhaseADetails && (
                <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black text-slate-500 uppercase">Otwarte / częściowe WZ</div>
                    {phaseA.open_deliveries.slice(0, 15).map(d => (
                      <div key={d.id} className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-200">
                        <div className="truncate">
                          <span className="font-mono font-bold text-slate-900">{d.wz_number}</span>
                          <span className="text-slate-500 ml-2">{d.site_name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold text-slate-700">{d.remaining_net.toFixed(2)} zł</span>
                          {onOpenWz && (
                            <button
                              type="button"
                              onClick={() => onOpenWz(d.id)}
                              className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] cursor-pointer"
                            >
                              📄 Podgląd WZ
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black text-slate-500 uppercase">Problematyczne faktury</div>
                    {phaseA.problem_invoices.slice(0, 15).map(inv => (
                      <div key={inv.id} className="flex items-center justify-between gap-2 text-xs bg-amber-50/50 rounded-lg px-2.5 py-1.5 border border-amber-200/80">
                        <div className="truncate">
                          <span className="font-mono font-bold text-slate-900">{inv.invoice_number}</span>
                          <span className="text-slate-500 ml-2">{inv.site_name || 'Brak budowy'}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold text-amber-800">{inv.total_net.toFixed(2)} zł</span>
                          {onOpenInvoice && (
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(inv.id || inv.invoice_number)}
                              className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer"
                            >
                              🧾 Podgląd FV
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── SEKCJA TOR 2: WIELOWARIANTOWE PLANY NAPRAWCZE (SANDBOX PYTHON) ── */}
      {(deepGroups.length > 0 || runningDeepSolve || hasCompletedDeepSolve) && (
        <div className="bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 border-2 border-indigo-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-indigo-950 flex items-center gap-2">
                <span>🧠 Drugi Tor Rozumowania — Plany Naprawcze (Sandbox Python)</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                  {deepGroups.length} grup
                </span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Porównaj warianty wyliczone przez AI (Plan A / B / C), podglądaj WZ i faktury w modalach, a następnie zatwierdzaj wybrany plan krok po kroku.
              </p>
            </div>
          </div>

          {runningDeepSolve && (
            <div className="bg-white/90 border border-indigo-200 rounded-xl p-4 text-xs text-indigo-800 font-semibold flex items-center gap-3">
              <span className="animate-spin text-base">⚙️</span>
              <span>Gemini 2.5 Pro uruchamia piaskownicę Pythona i analizuje kombinacje między budowami oraz sąsiednimi miesiącami...</span>
            </div>
          )}

          {!runningDeepSolve && hasCompletedDeepSolve && deepGroups.length === 0 && (
            <div className="bg-white/90 border border-indigo-200 rounded-xl p-4 text-xs text-slate-700 font-medium flex items-center gap-2.5">
              <span className="text-emerald-600 font-black">✓</span>
              <span>
                Tor 2 zakończył analizę: brak wielowariantowych grup do rozwiązania w tym miesiącu. Ewentualne pojedyncze sprawy rozstrzygniesz bezpośrednio w propozycjach Toru 1 lub ręcznie na dokumentach.
              </span>
            </div>
          )}

          <div className="space-y-4">
            {deepGroups.map(group => {
              const selectedPlan =
                group.plans.find(p => p.id === group.selected_plan_id) || group.plans[0];
              if (!selectedPlan) return null;
              const isMathExpanded = Boolean(expandedMathProof[selectedPlan.id]);

              return (
                <div key={group.id} className="bg-white border border-indigo-200/80 rounded-2xl p-4 shadow-xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-600">
                        Problem / Klaster dopasowań
                      </div>
                      <h4 className="text-sm font-black text-slate-900 mt-0.5">{group.problem_summary}</h4>
                    </div>

                    {/* Przełącznik wariantów Plan A / Plan B / Plan C */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {group.plans.map(plan => {
                        const isActive = plan.id === selectedPlan.id;
                        const isZeroDev = Math.abs(plan.financial_deviation_net) <= 0.01;
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => handleSelectPlanOption(group.id, plan.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                              isActive
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <span>{plan.label}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : isZeroDev
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {plan.financial_deviation_net >= 0 ? '+' : ''}
                              {plan.financial_deviation_net.toFixed(2)} zł
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Szczegóły wybranego wariantu */}
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
                      <div className="space-y-1">
                        <div className="text-xs font-black text-slate-900">{selectedPlan.title}</div>
                        <p className="text-xs text-slate-600 leading-relaxed">{selectedPlan.rationale}</p>
                        <p className="text-[11px] font-bold text-emerald-700">
                          Efekt: {selectedPlan.expected_outcome}
                        </p>
                      </div>
                      <div className="flex sm:flex-col items-end gap-2 shrink-0 text-right">
                        <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Odchylenie netto</div>
                          <div
                            className={`text-sm font-black font-mono ${
                              Math.abs(selectedPlan.financial_deviation_net) <= 0.01
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {selectedPlan.financial_deviation_net.toFixed(2)} zł
                          </div>
                        </div>
                        <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Wartość dopasowana</div>
                          <div className="text-xs font-black font-mono text-slate-800">
                            {selectedPlan.matched_value_net.toFixed(2)} zł
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Pasek szybkiego podglądu WZ i Faktur bez opuszczania widoku */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">Powiązane dokumenty:</span>
                      {(selectedPlan.involved_wz_ids || []).map((wzId, idx) => (
                        <button
                          key={wzId}
                          type="button"
                          onClick={() => onOpenWz?.(wzId)}
                          disabled={!onOpenWz}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-bold cursor-pointer transition"
                        >
                          📄 Podgląd WZ: {selectedPlan.involved_wz_numbers?.[idx] || wzId}
                        </button>
                      ))}
                      {(selectedPlan.involved_invoice_ids || []).map((invId, idx) => (
                        <button
                          key={invId}
                          type="button"
                          onClick={() => onOpenInvoice?.(invId)}
                          disabled={!onOpenInvoice}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer transition"
                        >
                          🧾 Podgląd FV: {selectedPlan.involved_invoice_numbers?.[idx] || invId}
                        </button>
                      ))}
                      {selectedPlan.math_proof_stdout && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMathProof(prev => ({
                              ...prev,
                              [selectedPlan.id]: !prev[selectedPlan.id],
                            }))
                          }
                          className="ml-auto px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          {isMathExpanded ? 'Ukryj dowód Pythona ▲' : 'Pokaż dowód Pythona ▼'}
                        </button>
                      )}
                    </div>

                    {isMathExpanded && selectedPlan.math_proof_stdout && (
                      <pre className="bg-slate-900 text-emerald-300 text-[11px] font-mono p-3 rounded-xl overflow-x-auto max-h-56">
                        {selectedPlan.math_proof_stdout}
                      </pre>
                    )}

                    {/* Kroki 1..N do zatwierdzania krok po kroku */}
                    <div className="space-y-2 pt-1">
                      <div className="text-[11px] font-black text-slate-500 uppercase tracking-wide">
                        Kroki wykonania planu (zatwierdzaj po kolei):
                      </div>
                      {selectedPlan.steps.map(step => (
                        <div
                          key={step.id}
                          className={`border rounded-xl p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3 ${
                            step.status === 'ACCEPTED'
                              ? 'bg-emerald-50/60 border-emerald-200'
                              : step.status === 'REJECTED'
                              ? 'bg-slate-50 border-slate-200 opacity-70'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-black flex items-center justify-center">
                                {step.order}
                              </span>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                                {step.action_type}
                              </span>
                              <span className="text-xs font-extrabold text-slate-900">{step.title}</span>
                              {step.status !== 'PENDING' && (
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded ${
                                    step.status === 'ACCEPTED'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {step.status === 'ACCEPTED' ? 'ZASTOSOWANO' : 'ODRZUCONO'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600">{step.description}</p>
                            {(step.before_summary || step.after_summary) && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
                                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200/70">
                                  Przed: {step.before_summary || '—'}
                                </span>
                                <span className="text-slate-400 font-bold">→</span>
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/70 font-semibold">
                                  Po: {step.after_summary || '—'}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {step.target_entity_kind === 'WZ' && onOpenWz && (
                              <button
                                type="button"
                                onClick={() => onOpenWz(step.target_entity_id)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
                              >
                                📄 WZ
                              </button>
                            )}
                            {step.target_entity_kind === 'INVOICE' && onOpenInvoice && (
                              <button
                                type="button"
                                onClick={() => onOpenInvoice(step.target_entity_id)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                              >
                                🧾 FV
                              </button>
                            )}
                            {step.status === 'PENDING' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyStepId === step.id}
                                  onClick={() => handleStepDecision(group.id, selectedPlan.id, step, 'ACCEPTED')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                                >
                                  {busyStepId === step.id ? 'Zapisuję...' : 'Zatwierdź krok'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyStepId === step.id}
                                  onClick={() => handleStepDecision(group.id, selectedPlan.id, step, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 disabled:opacity-50 text-slate-800 text-xs font-bold cursor-pointer"
                                >
                                  Odrzuć
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── SEKCJA TOR 1: PODSTAWOWE PROPOZYCJE OSTATECZNEGO SPRAWDZENIA ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900">
            Propozycje Ostatecznego Sprawdzenia — Tor 1 ({proposals.length})
          </h3>
          {loading && <span className="text-xs text-slate-400">Ładowanie...</span>}
        </div>

        {proposals.length === 0 ? (
          <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
            Brak zapisanych propozycji dla miesiąca {monthKey}. Kliknij &ldquo;Uruchom Ostateczne sprawdzenie&rdquo;, aby przeskanować czyste JSON-y.
          </div>
        ) : (
          <div className="space-y-3">
            {proposals.map(prop => (
              <div
                key={prop.id}
                className="border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                        prop.severity === 'HIGH'
                          ? 'bg-rose-100 text-rose-800'
                          : prop.severity === 'MEDIUM'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {prop.category}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900">{prop.title}</span>
                    {prop.status !== 'PENDING' && (
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded ${
                          prop.status === 'ACCEPTED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {prop.status === 'ACCEPTED' ? 'ZATWIERDZONO' : 'ODRZUCONO'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{prop.description}</p>
                  <p className="text-[11px] font-semibold text-indigo-700">Pytanie HITL: {prop.hitl_question}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {prop.recommended_action?.target_entity_kind === 'WZ' && onOpenWz && (
                    <button
                      type="button"
                      onClick={() => onOpenWz(prop.recommended_action.target_entity_id)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
                    >
                      📄 Podgląd WZ
                    </button>
                  )}
                  {prop.recommended_action?.target_entity_kind === 'INVOICE' && onOpenInvoice && (
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(prop.recommended_action.target_entity_id)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                    >
                      🧾 Podgląd FV
                    </button>
                  )}
                  {prop.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDecision(prop.id, 'ACCEPTED')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Zatwierdź
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(prop.id, 'REJECTED')}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        Odrzuć
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowBlackbox(v => !v)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <span className="text-sm font-black text-slate-900">
            Czarna Skrzynka miesiąca {monthKey} ({blackboxEvents.length} zdarzeń append-only)
          </span>
          <span className="text-xs font-bold text-slate-500">{showBlackbox ? 'Ukryj ▲' : 'Rozwiń ▼'}</span>
        </button>

        {showBlackbox && (
          <div className="space-y-1.5 max-h-96 overflow-y-auto pt-2 border-t border-slate-100">
            {blackboxEvents.length === 0 ? (
              <div className="text-xs text-slate-400">Brak wpisów w czarnej skrzynce dla {monthKey}.</div>
            ) : (
              blackboxEvents.map(ev => (
                <div
                  key={ev.id || `${ev.seq}-${ev.event_type}`}
                  className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-500 mr-2">#{ev.seq}</span>
                    <span className="font-black text-slate-800 mr-2">{ev.event_type}</span>
                    <span className="text-slate-600">{ev.reason_code}</span>
                    {ev.entity?.number && (
                      <span className="ml-2 font-mono text-indigo-700">{ev.entity.number}</span>
                    )}
                  </div>
                  <div className="text-slate-400 font-mono">
                    {ev.actor} · {ev.timestamp_warsaw}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
