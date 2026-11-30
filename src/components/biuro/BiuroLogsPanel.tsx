// src/components/biuro/BiuroLogsPanel.tsx
'use client';

import React, { useState, useEffect } from 'react';
import type { BiuroLogEntry } from '@/lib/biuro/biuro-logger';

export default function BiuroLogsPanel() {
  const [logs, setLogs] = useState<BiuroLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [filterLevel, setFilterLevel] = useState<'ALL' | 'ERROR' | 'WARN'>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLogs = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/biuro/logs?limit=150');
      const json = await res.json();
      if (res.ok && json.success) {
        setLogs(json.data || []);
      } else {
        setErrorMsg(json.error || 'Nie udało się pobrać logów.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Błąd połączenia z API logów.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearLogs = async () => {
    if (!confirm('Czy na pewno chcesz wyczyścić historię logów Biuro AI?')) return;
    try {
      const res = await fetch('/api/biuro/logs', { method: 'DELETE' });
      if (res.ok) {
        setLogs([]);
      }
    } catch (err) {
      console.error('Błąd czyszczenia logów:', err);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    if (filterLevel === 'ERROR') return log.level === 'ERROR';
    if (filterLevel === 'WARN') return log.level === 'WARN' || log.level === 'ERROR';
    return true;
  });

  const levelBadge = (level: string) => {
    switch (level) {
      case 'ERROR':
        return 'bg-red-500/20 text-red-300 border-red-500/40';
      case 'WARN':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'SUCCESS':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      default:
        return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    }
  };

  return (
    <div className="bg-slate-900 text-slate-100 p-6 rounded-2xl border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">📜</span>
            <h2 className="text-lg font-black text-white tracking-wide">
              Dziennik Zdarzeń & Logi Orkiestracji A2A
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
              Firestore: biuro_logs ({filteredLogs.length})
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Podgląd każdego kroku przetwarzania dokumentów (Router → Worker → Gatekeeper → Moduł 2) wraz z czasem wykonania i ewentualnymi błędami.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-800 rounded-xl p-1 border border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setFilterLevel('ALL')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                filterLevel === 'ALL' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Wszystkie
            </button>
            <button
              type="button"
              onClick={() => setFilterLevel('WARN')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                filterLevel === 'WARN' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Ostrzeżenia & Błędy
            </button>
            <button
              type="button"
              onClick={() => setFilterLevel('ERROR')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                filterLevel === 'ERROR' ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Tylko Błędy
            </button>
          </div>

          <button
            type="button"
            onClick={fetchLogs}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? '⏳ Odświeżanie...' : '↻ Odśwież'}
          </button>

          <button
            type="button"
            onClick={handleClearLogs}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-500/30 transition cursor-pointer"
          >
            🗑️ Wyczyść
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-red-300 text-xs font-mono">
          ❌ {errorMsg}
        </div>
      )}

      {filteredLogs.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs font-mono border border-dashed border-slate-800 rounded-xl">
          {isLoading ? 'Ładowanie logów z Firestore...' : 'Brak zapisanych logów. Prześlij dokument WZ, aby zobaczyć ślad wykonania.'}
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[600px] overflow-y-auto rounded-xl border border-slate-800">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="bg-slate-950 text-slate-400 sticky top-0 z-10 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Czas</th>
                <th className="py-2.5 px-3">Run ID</th>
                <th className="py-2.5 px-3">Plik</th>
                <th className="py-2.5 px-3">Etap</th>
                <th className="py-2.5 px-3">Poziom</th>
                <th className="py-2.5 px-3">Komunikat & Szczegóły</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredLogs.map((log, idx) => (
                <tr key={log.id || idx} className="hover:bg-slate-800/40 align-top">
                  <td className="py-2 px-3 whitespace-nowrap text-slate-400">
                    {new Date(log.timestamp).toLocaleString('pl-PL')}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-slate-300">
                    {log.run_id}
                  </td>
                  <td className="py-2 px-3 max-w-[180px] truncate text-slate-200" title={log.file_name}>
                    {log.file_name}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-bold text-indigo-300">
                    {log.step}
                    {log.duration_ms !== undefined && (
                      <span className="ml-1.5 text-[10px] text-slate-400 font-normal">
                        ({log.duration_ms} ms)
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${levelBadge(log.level)}`}>
                      {log.level}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-200 break-words max-w-md">
                    <div>{log.message}</div>
                    {log.details && (
                      <div className="mt-1 text-[11px] text-slate-400 whitespace-pre-wrap bg-slate-950/70 p-2 rounded border border-slate-800">
                        {log.details}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
