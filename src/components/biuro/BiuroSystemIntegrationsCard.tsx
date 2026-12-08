// src/components/biuro/BiuroSystemIntegrationsCard.tsx
// Karta diagnostyki modeli Vertex AI na żywo + podpięcia zwykłego Google Drive HD w Ustawieniach Biura.
'use client';

import React, { useEffect, useState } from 'react';

interface ModelProbeRow {
  id: string;
  kind: 'generate' | 'embed';
  role: string;
  recommendedFor: string;
  status: 'OK' | 'RATE_LIMITED' | 'NOT_FOUND' | 'ERROR';
  httpCode?: number | string;
  latencyMs: number;
  error?: string;
}

export default function BiuroSystemIntegrationsCard() {
  const [probing, setProbing] = useState(false);
  const [probeResults, setProbeResults] = useState<ModelProbeRow[]>([]);
  const [probeMeta, setProbeMeta] = useState<{ project?: string; location?: string; tested_at?: string } | null>(null);

  const [driveStatus, setDriveStatus] = useState<{
    oauth_configured?: boolean;
    connected?: boolean;
    account_email?: string | null;
    root_folder_id?: string | null;
    connect_url?: string;
  } | null>(null);
  const [folderInput, setFolderInput] = useState('');
  const [driveMsg, setDriveMsg] = useState<string | null>(null);
  const [savingDrive, setSavingDrive] = useState(false);

  const loadDriveStatus = async () => {
    try {
      const res = await fetch('/api/biuro/google-drive/auth', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setDriveStatus(json);
        if (json.root_folder_id) setFolderInput(json.root_folder_id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDriveStatus();
  }, []);

  const handleRunLiveModelProbe = async () => {
    setProbing(true);
    try {
      const res = await fetch('/api/biuro/ai-models-health?probe=1', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setProbeResults(json.results || []);
        setProbeMeta({ project: json.project, location: json.location, tested_at: json.tested_at });
      }
    } finally {
      setProbing(false);
    }
  };

  const handleSaveDriveFolder = async () => {
    if (!folderInput.trim()) return;
    setSavingDrive(true);
    setDriveMsg(null);
    try {
      const res = await fetch('/api/biuro/google-drive/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root_folder_url_or_id: folderInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDriveMsg(`❌ ${json.error || 'Nieprawidłowy link lub ID folderu.'}`);
      } else {
        setDriveMsg(`✅ Zapisano folder docelowy Google Drive (ID: ${json.root_folder_id}).`);
        await loadDriveStatus();
      }
    } finally {
      setSavingDrive(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      {/* 1. Tester modeli Vertex AI na żywo */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              🔍 Diagnostyka Modeli Vertex AI (na żywo)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Sprawdza jednym kliknięciem z serwera PESAM, które modele Gemini i embeddingi odpowiadają w `location: global` (przez IAM, bez klucza API).
            </p>
          </div>
          <button
            type="button"
            disabled={probing}
            onClick={handleRunLiveModelProbe}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            {probing ? 'Testuję...' : 'Testuj modele GCP'}
          </button>
        </div>

        {probeMeta && (
          <div className="text-[11px] font-mono text-slate-500">
            Projekt: <b>{probeMeta.project}</b> · Region: <b>{probeMeta.location}</b>
          </div>
        )}

        {probeResults.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
            {probeResults.map(r => (
              <div key={r.id} className="p-2.5 flex items-center justify-between gap-2 bg-white">
                <div className="min-w-0">
                  <div className="font-mono font-bold text-slate-900">{r.id}</div>
                  <div className="text-[10px] text-slate-500 truncate">{r.role} — {r.recommendedFor}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[10px] text-slate-500">{r.latencyMs} ms</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.status === 'OK'
                        ? 'bg-emerald-100 text-emerald-800'
                        : r.status === 'RATE_LIMITED'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {r.status === 'OK' ? 'DZIAŁA' : r.httpCode || r.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Archiwum Oryginałów HD — Zwykły Google Drive */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              📁 Archiwum Oryginałów HD (Zwykły Google Drive)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Wszystkie WZ z telefonów kierowców (kolejka retry Dexie) oraz dokumenty z komputera trafiają w 100% oryginale do folderów na Waszym Google Drive.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
              driveStatus?.connected
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {driveStatus?.connected ? '✅ Połączony' : '⚠️ Niepodpięty'}
          </span>
        </div>

        {driveStatus?.account_email && (
          <div className="text-xs text-slate-700">
            Podpięte konto: <b className="font-mono">{driveStatus.account_email}</b>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={folderInput}
            onChange={e => setFolderInput(e.target.value)}
            placeholder="Wklej link do folderu Google Drive lub jego ID..."
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            disabled={savingDrive}
            onClick={handleSaveDriveFolder}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {savingDrive ? 'Zapisuję...' : 'Zapisz folder'}
          </button>
          {driveStatus?.connect_url && (
            <a
              href={driveStatus.connect_url}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              {driveStatus.connected ? 'Zmień konto Google' : 'Połącz nasz Google Drive'}
            </a>
          )}
        </div>

        {driveMsg && <div className="text-xs font-semibold text-slate-700">{driveMsg}</div>}
      </div>
    </div>
  );
}
