// src/components/biuro/BiuroFinalAuditPanel.tsx
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { BlackboxEventRecord, FinalAuditProposal } from '@/types/biuro/blackbox.types';
import type { PhaseADeterministicSummary } from '@/lib/biuro/final-audit.agent';

interface Props {
  defaultMonth?: string;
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

export default function BiuroFinalAuditPanel({ defaultMonth }: Props) {
  const [monthKey, setMonthKey] = useState<string>(defaultMonth || getDefaultYearMonth());
  const [loading, setLoading] = useState<boolean>(false);
  const [runningAudit, setRunningAudit] = useState<boolean>(false);
  const [phaseA, setPhaseA] = useState<PhaseADeterministicSummary | null>(null);
  const [proposals, setProposals] = useState<FinalAuditProposal[]>([]);
  const [blackboxEvents, setBlackboxEvents] = useState<BlackboxEventRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBlackbox, setShowBlackbox] = useState<boolean>(false);

  const loadMonthAudit = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/biuro/final-audit?month=${encodeURIComponent(targetMonth)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać danych audytu.');
      }
      setPhaseA(json.phaseA || null);
      setProposals(Array.isArray(json.proposals) ? json.proposals : []);
      setBlackboxEvents(Array.isArray(json.blackbox_events) ? json.blackbox_events : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd ładowania audytu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchAudit = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/biuro/final-audit?month=${encodeURIComponent(monthKey)}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Nie udało się pobrać danych audytu.');
        }
        if (!cancelled) {
          setPhaseA(json.phaseA || null);
          setProposals(Array.isArray(json.proposals) ? json.proposals : []);
          setBlackboxEvents(Array.isArray(json.blackbox_events) ? json.blackbox_events : []);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Błąd ładowania audytu.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void fetchAudit();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Błąd uruchamiania audytu.');
    } finally {
      setRunningAudit(false);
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
      void loadMonthAudit(monthKey);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać decyzji.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Ostateczne sprawdzenie miesiąca (Czarna Skrzynka + Gemini 2.5 Pro)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Faza A (0 zł) zbiera otwarte sprawy i konflikty z JSON-ów, a Faza B przygotowuje propozycje HITL do Twojej decyzji.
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
            disabled={runningAudit || loading}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition"
          >
            {runningAudit ? 'Sprawdzam miesiąc...' : 'Uruchom Ostateczne sprawdzenie'}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {phaseA && (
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
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900">
            Propozycje Ostatecznego Sprawdzenia ({proposals.length})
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

                {prop.status === 'PENDING' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDecision(prop.id, 'ACCEPTED')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Zatwierdź
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(prop.id, 'REJECTED')}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold"
                    >
                      Odrzuć
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowBlackbox(v => !v)}
          className="w-full flex items-center justify-between text-left"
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
