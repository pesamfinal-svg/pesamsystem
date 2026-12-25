'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { UnpairedMatchCandidate } from '@/app/api/fintable/os/unpaired-doc-matcher/route';

interface UnpairedDocMatcherModalProps {
  open: boolean;
  invoiceDocumentId: string | null;
  invoiceNumber: string;
  invoiceSiteName: string;
  invoiceSupplierName: string;
  getAuthToken: () => Promise<string | null>;
  onLinked: () => void;
  onClose: () => void;
}

function fmtPln(v: number | null): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function UnpairedDocMatcherModal({
  open,
  invoiceDocumentId,
  invoiceNumber,
  invoiceSiteName,
  invoiceSupplierName,
  getAuthToken,
  onLinked,
  onClose,
}: UnpairedDocMatcherModalProps) {
  const [candidates, setCandidates] = useState<UnpairedMatchCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [usedAi, setUsedAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [reassignMap, setReassignMap] = useState<Record<string, boolean>>({});

  const fetchCandidates = useCallback(
    async (query?: string) => {
      if (!invoiceDocumentId) return;
      setLoading(true);
      setError(null);
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/fintable/os/unpaired-doc-matcher', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            invoiceDocumentId,
            ...(query?.trim() ? { searchQuery: query.trim() } : {}),
          }),
        });
        const json = (await res.json()) as {
          success?: boolean;
          candidates?: UnpairedMatchCandidate[];
          usedAi?: boolean;
          error?: string;
        };
        if (!res.ok || !json.success) {
          setError(json.error || 'Nie udało się pobrać propozycji.');
          setCandidates([]);
        } else {
          const list = json.candidates ?? [];
          setCandidates(list);
          setUsedAi(Boolean(json.usedAi));
          const defaults: Record<string, boolean> = {};
          for (const c of list) {
            if (!c.sameSite) defaults[c.documentId] = true;
          }
          setReassignMap((prev) => ({ ...defaults, ...prev }));
        }
      } catch {
        setError('Błąd połączenia z asystentem dopasowania.');
      } finally {
        setLoading(false);
      }
    },
    [invoiceDocumentId, getAuthToken]
  );

  useEffect(() => {
    if (!open || !invoiceDocumentId) return;
    const t = setTimeout(() => {
      setSearchQuery('');
      void fetchCandidates('');
    }, 0);
    return () => clearTimeout(t);
  }, [open, invoiceDocumentId, fetchCandidates]);

  if (!open || !invoiceDocumentId) return null;

  const handleLink = async (cand: UnpairedMatchCandidate) => {
    setLinkingId(cand.documentId);
    setError(null);
    try {
      const token = await getAuthToken();
      const shouldReassign = !cand.sameSite && Boolean(reassignMap[cand.documentId]);
      const res = await fetch('/api/fintable/os/signature-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'LINK_SUPPORTING_DOCUMENT',
          invoiceDocumentId,
          supportingDocumentId: cand.documentId,
          note: cand.reasonPl.slice(0, 200),
          ...(shouldReassign ? { reassignSiteTo: { siteName: invoiceSiteName } } : {}),
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setError(json.error || 'Nie udało się podpiąć dokumentu.');
      } else {
        onLinked();
        onClose();
      }
    } catch {
      setError('Błąd połączenia przy podpinaniu dokumentu.');
    } finally {
      setLinkingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden">
        <header className="shrink-0 px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-purple-600" />
              Dopasuj dokument wspierający (Etap 2 · wszystkie budowy)
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              Faktura: <strong className="font-mono text-slate-800">{invoiceNumber}</strong> ·{' '}
              {invoiceSupplierName} · Budowa: <strong>{invoiceSiteName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void fetchCandidates(searchQuery);
              }}
              placeholder="Szukaj ręcznie po numerze, dostawcy, budowie…"
              className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchCandidates(searchQuery)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Szukaj
          </button>
          {usedAi && (
            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-[10px] font-bold">
              ✨ Podpowiedzi AI
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/40">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
              Przeszukuję dokumenty z tej i pozostałych budów…
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Brak automatycznych kandydatów. Wpisz fragment numeru lub nazwy dostawcy powyżej.
            </div>
          ) : (
            candidates.map((cand) => {
              const busy = linkingId === cand.documentId;
              return (
                <div
                  key={cand.documentId}
                  className={`rounded-xl border p-3 bg-white space-y-2 shadow-2xs ${
                    cand.aiRecommended ? 'border-purple-300 ring-1 ring-purple-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold text-xs text-slate-900 break-all">
                          {cand.documentNumber}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                          {cand.docType}
                        </span>
                        {cand.aiRecommended && (
                          <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-bold">
                            ✨ AI poleca
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded-full border text-[10px] font-bold ${
                            cand.signed
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {cand.signed ? `✓ Podpisany${cand.signedBy ? ` (${cand.signedBy})` : ''}` : '✗ Bez podpisu'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700 font-semibold truncate">
                        {cand.supplierName} · {cand.issueDate || 'brak daty'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Netto: <strong className="font-mono text-slate-800">{fmtPln(cand.totalNet)}</strong> ·
                        Brutto: <strong className="font-mono text-slate-800">{fmtPln(cand.totalGross)}</strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLink(cand)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                      Podepnij do faktury
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                    {cand.reasonPl}
                  </p>

                  {!cand.sameSite && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Inna budowa: {cand.siteName}
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={Boolean(reassignMap[cand.documentId])}
                          onChange={(e) =>
                            setReassignMap((prev) => ({
                              ...prev,
                              [cand.documentId]: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 rounded border-amber-400 text-amber-700"
                        />
                        Przepisz budowę na „{invoiceSiteName}”
                      </label>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <footer className="shrink-0 px-4 py-2.5 border-t border-slate-200 bg-white flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Decyzję podejmuje człowiek — nic nie jest spinane automatycznie.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer hover:bg-slate-50"
          >
            Zamknij
          </button>
        </footer>
      </div>
    </div>
  );
}
