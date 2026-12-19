'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  ClipboardList,
  Code2,
  Copy,
  Loader2,
  MessageSquare,
  X,
} from 'lucide-react';
import type {
  FeatureRequestStatus,
  StoredOsFeatureRequest,
} from '@/app/api/fintable/os/feature-requests/route';

interface OsFeatureRequestsModalProps {
  open: boolean;
  getAuthToken?: () => Promise<string | null>;
  onClose: () => void;
  onCountChange?: (openCount: number) => void;
}

const STATUS_META: Record<FeatureRequestStatus, { label: string; cls: string }> = {
  NOWE: { label: 'Nowe', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  W_TRAKCIE: { label: 'W trakcie', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  WDROZONE: { label: 'Wdrożone', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  ODRZUCONE: { label: 'Odrzucone', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export function OsFeatureRequestsModal({
  open,
  getAuthToken,
  onClose,
  onCountChange,
}: OsFeatureRequestsModalProps) {
  const [items, setItems] = useState<StoredOsFeatureRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FeatureRequestStatus | 'ALL'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedTranscriptId, setExpandedTranscriptId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        if (!token || cancelled) return;
        const res = await fetch('/api/fintable/os/feature-requests', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = (await res.json()) as {
          success?: boolean;
          items?: StoredOsFeatureRequest[];
          openCount?: number;
        };
        if (json.success && !cancelled) {
          setItems(json.items ?? []);
          onCountChange?.(json.openCount ?? 0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, getAuthToken, onCountChange]);

  if (!open) return null;

  const updateStatus = async (id: string, nextStatus: FeatureRequestStatus) => {
    const token = getAuthToken ? await getAuthToken() : null;
    if (!token) return;
    const nextList = items.map((it) => (it.id === id ? { ...it, status: nextStatus } : it));
    setItems(nextList);
    onCountChange?.(
      nextList.filter((i) => i.status === 'NOWE' || i.status === 'W_TRAKCIE').length
    );
    await fetch('/api/fintable/os/feature-requests', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, status: nextStatus }),
    }).catch(() => {});
  };

  const copyPrompt = async (item: StoredOsFeatureRequest) => {
    const fullPrompt = [
      `ZADANIE Z WYWIADU GRILL (zgłosił: ${item.requestedByName}, rola: ${item.requestedByRole}, moduł: ${item.widgetTitle})`,
      `Tytuł: ${item.spec.title}`,
      `Problem użytkownika: ${item.spec.userProblem}`,
      `Proponowane rozwiązanie: ${item.spec.proposedSolution}`,
      `Pliki docelowe: ${(item.spec.targetFiles ?? []).join(', ')}`,
      `Pola danych: ${(item.spec.dataFieldsUsed ?? []).join(', ')}`,
      `Kryteria odbioru:\n${(item.spec.acceptanceCriteria ?? []).map((c) => `- ${c}`).join('\n')}`,
      `\nINSTRUKCJA WDROŻENIOWA:\n${item.spec.developerPrompt}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(fullPrompt);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const visible =
    filterStatus === 'ALL' ? items : items.filter((i) => i.status === filterStatus);

  return (
    <div
      className="fixed inset-0 z-[1080] bg-slate-900/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Kolejka zadań i wywiadów Grill ({items.length})
              </h3>
              <p className="text-xs text-slate-500">
                Zebrane potrzeby użytkowników — skopiuj gotowy prompt do Antigravity i wdróż przy kolejnym deployu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center gap-1.5 text-xs">
          {(['ALL', 'NOWE', 'W_TRAKCIE', 'WDROZONE', 'ODRZUCONE'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                filterStatus === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'ALL' ? `Wszystkie (${items.length})` : STATUS_META[st].label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Ładowanie zapisanych wywiadów…
            </div>
          ) : visible.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Brak zadań w tej kategorii. Gdy pracownik kliknie „✨ Dostosuj” na dowolnej karcie, jego wywiad pojawi się tutaj.
            </div>
          ) : (
            visible.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_META[item.status].cls}`}
                      >
                        {STATUS_META[item.status].label}
                      </span>
                      <span className="text-[11px] font-semibold text-indigo-700">
                        {item.widgetTitle}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · {item.requestedByName} ({item.requestedByRole}) ·{' '}
                        {item.createdAtIso.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                      {item.spec.title}
                    </h4>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Status zadania"
                      value={item.status}
                      onChange={(e) =>
                        void updateStatus(item.id, e.target.value as FeatureRequestStatus)
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <option value="NOWE">Nowe</option>
                      <option value="W_TRAKCIE">W trakcie</option>
                      <option value="WDROZONE">Wdrożone</option>
                      <option value="ODRZUCONE">Odrzucone</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void copyPrompt(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Skopiowano!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Kopiuj prompt AI
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{item.spec.summary}</p>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                    <Code2 className="w-3 h-3" />
                    {(item.spec.targetFiles ?? []).join(' · ') || 'do ustalenia'}
                  </span>
                  {item.spec.requiresDeploy && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                      Wymaga firebase deploy
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTranscriptId(expandedTranscriptId === item.id ? null : item.id)
                    }
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline font-semibold cursor-pointer ml-auto"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {expandedTranscriptId === item.id
                      ? 'Ukryj wywiad'
                      : `Pokaż wywiad (${item.transcript?.length ?? 0})`}
                  </button>
                </div>

                {expandedTranscriptId === item.id && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-[11px]">
                    {(item.transcript ?? []).map((t, idx) => (
                      <div key={idx}>
                        <strong className={t.role === 'user' ? 'text-slate-900' : 'text-indigo-700'}>
                          {t.role === 'user' ? item.requestedByName : 'Agent Grill'}:
                        </strong>{' '}
                        <span className="text-slate-700">{t.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
