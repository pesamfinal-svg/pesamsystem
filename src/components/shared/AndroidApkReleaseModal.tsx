'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';

interface AndroidReleaseInfo {
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  fileName: string;
  fileSizeBytes: number;
  updatedAtIso: string;
  uploadedByName: string;
  downloadUrl: string;
}

interface AndroidApkReleaseModalProps {
  open: boolean;
  onClose: () => void;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AndroidApkReleaseModal({
  open,
  onClose,
}: AndroidApkReleaseModalProps) {
  const { firebaseUser } = useAuth();
  const [release, setRelease] = useState<AndroidReleaseInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [apkFile, setApkFile] = useState<File | null>(null);
  const [versionCode, setVersionCode] = useState<string>('3');
  const [versionName, setVersionName] = useState<string>('2.1.0');
  const [releaseNotes, setReleaseNotes] = useState<string>('');

  const fetchRelease = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/android-release', { cache: 'no-store' });
      const json = (await res.json()) as {
        success?: boolean;
        release?: AndroidReleaseInfo | null;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać informacji o wersji APK.');
      }
      setRelease(json.release || null);
      if (json.release?.versionCode) {
        setVersionCode(String(json.release.versionCode + 1));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd pobierania wersji APK.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setSuccessMsg(null);
      setErrorMsg(null);
      void fetchRelease();
    }
  }, [open, fetchRelease]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, uploading, onClose]);

  if (!open) return null;

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setErrorMsg('Wymagane zalogowanie.');
      return;
    }
    if (!apkFile) {
      setErrorMsg('Wybierz plik .apk do wgrania.');
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const token = await firebaseUser.getIdToken();
      const fd = new FormData();
      fd.append('file', apkFile);
      fd.append('versionCode', versionCode.trim());
      fd.append('versionName', versionName.trim());
      fd.append('releaseNotes', releaseNotes.trim());

      const res = await fetch('/api/android-release', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = (await res.json()) as {
        success?: boolean;
        release?: AndroidReleaseInfo;
        error?: string;
      };
      if (!res.ok || !json.success || !json.release) {
        throw new Error(json.error || 'Nie udało się opublikować pliku APK.');
      }

      setRelease(json.release);
      setApkFile(null);
      setReleaseNotes('');
      setVersionCode(String(json.release.versionCode + 1));
      setSuccessMsg(
        `Opublikowano PESAM PLAC v${json.release.versionName} (kod ${json.release.versionCode}). Telefony automatycznie wykryją aktualizację przy kolejnym uruchomieniu!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd wgrywania pliku APK.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !uploading && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="px-5 py-4 bg-emerald-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M17.6 9.48l1.84-3.18a.5.5 0 00-.18-.68.5.5 0 00-.68.18l-1.87 3.24A11.35 11.35 0 0012 8c-1.71 0-3.32.38-4.71 1.04L5.42 5.8a.5.5 0 00-.68-.18.5.5 0 00-.18.68L6.4 9.48A10.17 10.17 0 002 17.5h20a10.17 10.17 0 00-4.4-8.02zM8.5 14.5a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2z"
                  fill="#34d399"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-black leading-tight">
                Aplikacja Android — PESAM PLAC (.apk)
              </h2>
              <p className="text-[11px] text-emerald-200/80 mt-0.5">
                Wgraj nową wersję APK, aby telefony kierowców i kierowników same pobrały aktualizację.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-emerald-900 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Treść */}
        <div className="p-5 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              ❌ {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              ✅ {successMsg}
            </div>
          )}

          {/* Aktualnie opublikowana wersja */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Aktualna wersja na serwerze
              </span>
              {release && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">
                  v{release.versionName} (code {release.versionCode})
                </span>
              )}
            </div>

            {loading ? (
              <div className="text-xs text-slate-500">Sprawdzanie aktualnej wersji...</div>
            ) : release ? (
              <div className="space-y-2">
                <div className="text-xs text-slate-700">
                  Plik: <span className="font-mono font-bold">{release.fileName}</span> ·{' '}
                  <b>{formatMb(release.fileSizeBytes)}</b>
                  {release.updatedAtIso && (
                    <> · Opublikowano: {release.updatedAtIso.slice(0, 16).replace('T', ' ')}</>
                  )}
                </div>
                {release.releaseNotes && (
                  <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-2.5 whitespace-pre-wrap">
                    {release.releaseNotes}
                  </div>
                )}
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <a
                    href={release.downloadUrl}
                    download
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
                  >
                    <span>📥</span>
                    <span>Pobierz aktualny APK</span>
                  </a>
                  <span className="text-[11px] text-slate-500 font-mono">
                    /api/android-release
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Brak jeszcze opublikowanego pliku APK na serwerze. Wgraj pierwszą wersję poniżej.
              </div>
            )}
          </div>

          {/* Formularz wgrywania nowego APK */}
          <form onSubmit={handleUpload} className="space-y-3.5">
            <div className="text-xs font-black uppercase tracking-wider text-slate-700">
              Opublikuj nową wersję APK
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Plik aplikacji (.apk)
              </label>
              <input
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                onChange={(e) => setApkFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100 border border-slate-300 rounded-xl p-1.5 bg-white cursor-pointer"
              />
              {apkFile && (
                <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                  Wybrano: {apkFile.name} ({formatMb(apkFile.size)})
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  versionCode (liczba całkowita)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={versionCode}
                  onChange={(e) => setVersionCode(e.target.value)}
                  placeholder="np. 3"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  versionName (etykieta wersji)
                </label>
                <input
                  type="text"
                  required
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  placeholder="np. 2.1.0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Co nowego w tej wersji (opcjonalnie)
              </label>
              <textarea
                rows={3}
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                placeholder="np. Szybki tryb zdjęć Flash + automatyczny podpis Kierownika Budowy + auto-aktualizacje."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Zamknij
              </button>
              <button
                type="submit"
                disabled={uploading || !apkFile}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                {uploading ? '⏳ Wgrywanie APK...' : '🚀 Opublikuj nową wersję APK'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
