'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Fingerprint,
  FileWarning,
  Scale,
  Smartphone,
} from 'lucide-react';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

export type QueueJumpTarget =
  | 'BIURO_REVIEW'
  | 'DRIVER_WAITING_MANAGER'
  | 'SIGNATURE_APPROVALS'
  | 'OPEN_WZ_SETTLEMENTS';

interface AcceptancesCountSnapshot {
  managerPendingCount: number;
  openDisputesCount: number;
  biuroConfirmCount: number;
}

interface OsLiveQueuesBarProps {
  records: IncomingDocumentRecord[];
  pendingPhysicalSignatures: number;
  getAuthToken?: () => Promise<string | null>;
  onSelectQueue: (target: QueueJumpTarget) => void;
}

export function OsLiveQueuesBar({
  records,
  pendingPhysicalSignatures,
  getAuthToken,
  onSelectQueue,
}: OsLiveQueuesBarProps) {
  const [accCounts, setAccCounts] = useState<AcceptancesCountSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadCounts = async () => {
      if (!getAuthToken) return;
      try {
        const token = await getAuthToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/acceptances?countOnly=1', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as Partial<AcceptancesCountSnapshot> & {
          success?: boolean;
        };
        if (json.success && !cancelled) {
          setAccCounts({
            managerPendingCount: Number(json.managerPendingCount ?? 0),
            openDisputesCount: Number(json.openDisputesCount ?? 0),
            biuroConfirmCount: Number(json.biuroConfirmCount ?? 0),
          });
        }
      } catch {
        // cichy fallback — kolejki działają też wyłącznie z lokalnych/synced rekordów
      }
    };
    void loadCounts();
    const handler = () => void loadCounts();
    window.addEventListener('pesam-acceptances-updated', handler);
    return () => {
      cancelled = true;
      window.removeEventListener('pesam-acceptances-updated', handler);
    };
  }, [getAuthToken, records.length]);

  const metrics = useMemo(() => {
    let biuroReview = 0;
    let driverWaiting = 0;
    let autoSignedByManager = 0;
    let openWz = 0;

    for (const rec of records) {
      const origin = getDocumentOriginStatus(rec);
      if (origin.needsBiuro) biuroReview += 1;
      if (origin.kind === 'DRIVER_WAITING_MANAGER') driverWaiting += 1;
      if (origin.kind === 'AUTO_SIGNED_MANAGER') autoSignedByManager += 1;
      if (rec.dokument.typ === 'WZ' && rec.stanRozliczenia?.status !== 'ROZLICZONA') {
        openWz += 1;
      }
    }

    return {
      biuroReview: Math.max(biuroReview, accCounts?.biuroConfirmCount ?? 0),
      driverWaiting: Math.max(driverWaiting, accCounts?.managerPendingCount ?? 0),
      openDisputes: accCounts?.openDisputesCount ?? 0,
      autoSignedByManager,
      openWz,
    };
  }, [records, accCounts]);

  const cards: Array<{
    target: QueueJumpTarget;
    title: string;
    count: number;
    hint: string;
    accent: string;
    iconBg: string;
    icon: React.ReactNode;
    urgent: boolean;
  }> = [
    {
      target: 'BIURO_REVIEW',
      title: 'Do księgowej / Biura',
      count: metrics.biuroReview,
      hint: 'Błędy WZ, korekty i nowe wzorce',
      accent: metrics.biuroReview > 0 ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white',
      iconBg: 'bg-amber-100 text-amber-700',
      icon: <FileWarning className="w-4 h-4" />,
      urgent: metrics.biuroReview > 0,
    },
    {
      target: 'DRIVER_WAITING_MANAGER',
      title: 'Od kierowcy → Kierownik',
      count: metrics.driverWaiting + metrics.openDisputes,
      hint:
        metrics.autoSignedByManager > 0
          ? `Spory: ${metrics.openDisputes} · Auto-podpis: ${metrics.autoSignedByManager}`
          : `Oczekuje: ${metrics.driverWaiting} · Uwagi/spory: ${metrics.openDisputes}`,
      accent:
        metrics.driverWaiting + metrics.openDisputes > 0
          ? 'border-sky-300 bg-sky-50/40'
          : 'border-slate-200 bg-white',
      iconBg: 'bg-sky-100 text-sky-700',
      icon: <Smartphone className="w-4 h-4" />,
      urgent: metrics.openDisputes > 0,
    },
    {
      target: 'SIGNATURE_APPROVALS',
      title: 'Podpisy ze skanów (Tak/Nie)',
      count: pendingPhysicalSignatures,
      hint: 'Wycinki odręczne do decyzji',
      accent:
        pendingPhysicalSignatures > 0
          ? 'border-emerald-300 bg-emerald-50/40'
          : 'border-slate-200 bg-white',
      iconBg: 'bg-emerald-100 text-emerald-700',
      icon: <Fingerprint className="w-4 h-4" />,
      urgent: pendingPhysicalSignatures > 0,
    },
    {
      target: 'OPEN_WZ_SETTLEMENTS',
      title: 'Niesparowane WZ ↔ FV',
      count: metrics.openWz,
      hint: 'Otwarte i częściowo rozliczone WZ',
      accent: metrics.openWz > 0 ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200 bg-white',
      iconBg: 'bg-indigo-100 text-indigo-700',
      icon: <Scale className="w-4 h-4" />,
      urgent: false,
    },
  ];

  return (
    <section
      aria-label="Kolejki dnia na żywo"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
    >
      {cards.map((card) => (
        <button
          key={card.target}
          type="button"
          onClick={() => onSelectQueue(card.target)}
          className={`group rounded-2xl border p-4 text-left transition-all hover:shadow-md hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-2 ${card.accent}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
              {card.icon}
            </div>
            <div className="flex items-center gap-1.5">
              {card.count === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : card.urgent ? (
                <AlertCircle className="w-4 h-4 text-amber-600" />
              ) : null}
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 leading-none">
                {card.count}
              </span>
            </div>
          </div>

          <div className="flex items-end justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-700">
                {card.title}
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{card.hint}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>
      ))}
    </section>
  );
}
