'use client';
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import type {
  PipelineNodeId,
  PipelineNodeStatus,
  PipelineProgressEvent,
} from '@/lib/fintable/types';

export interface PipelineNodeState {
  status: PipelineNodeStatus;
  detail: string;
  engine?: string;
  durationMs?: number;
}

export interface LivePipelineState {
  fileName: string | null;
  startedAtMs: number;
  finishedAtMs: number | null;
  branchTaken: 'fast_path' | 'module1_heavy' | null;
  circuitBreakerEscalated: boolean;
  nodes: Record<PipelineNodeId, PipelineNodeState>;
  events: PipelineProgressEvent[];
}

export function createInitialPipelineState(fileName: string | null): LivePipelineState {
  return {
    fileName,
    startedAtMs: Date.now(),
    finishedAtMs: null,
    branchTaken: null,
    circuitBreakerEscalated: false,
    nodes: {
      incoming_doc: {
        status: 'active',
        detail: fileName ? `Wysyłanie pliku ${fileName}...` : 'Przygotowanie dokumentu...',
      },
      module0_router: {
        status: 'idle',
        detail: 'NIP + Levenshtein → dopasowanie',
      },
      fast_path_flash: {
        status: 'idle',
        detail: 'Flash przepisuje kolumny',
      },
      module1_heavy: {
        status: 'idle',
        detail: 'Wzorzec + potwierdzenie po 2 dok.',
      },
      frozen_audit: {
        status: 'idle',
        detail: 'Jedyny bezpiecznik przy złym wzorcu (100% PASS)',
      },
      module2_json: {
        status: 'idle',
        detail: 'Zapis do zakładki Spływające',
      },
    },
    events: [],
  };
}

export function applyPipelineEvent(
  prev: LivePipelineState,
  event: PipelineProgressEvent
): LivePipelineState {
  const nextNodes: Record<PipelineNodeId, PipelineNodeState> = {
    ...prev.nodes,
    [event.nodeId]: {
      status: event.status,
      detail: event.detail,
      engine: event.engine ?? prev.nodes[event.nodeId]?.engine,
      durationMs: event.durationMs ?? prev.nodes[event.nodeId]?.durationMs,
    },
  };

  return {
    ...prev,
    branchTaken: event.branchTaken ?? prev.branchTaken,
    circuitBreakerEscalated:
      prev.circuitBreakerEscalated || Boolean(event.circuitBreakerEscalated),
    nodes: nextNodes,
    events: [...prev.events, event],
  };
}

interface NodeToneClasses {
  activeCard: string;
  doneCard: string;
  titleColor: string;
  subtitleColor: string;
  accentIcon: string;
}

const NODE_TONES: Record<PipelineNodeId, NodeToneClasses> = {
  incoming_doc: {
    activeCard:
      'bg-slate-100 border-slate-500 text-slate-900 ring-4 ring-slate-200/80 shadow-sm',
    doneCard: 'bg-slate-100/90 border-slate-400 text-slate-900',
    titleColor: 'text-slate-900',
    subtitleColor: 'text-slate-600',
    accentIcon: 'text-slate-700',
  },
  module0_router: {
    activeCard:
      'bg-sky-50 border-sky-500 text-sky-950 ring-4 ring-sky-200/80 shadow-sm',
    doneCard: 'bg-sky-50/90 border-sky-400 text-sky-950',
    titleColor: 'text-sky-950',
    subtitleColor: 'text-sky-700',
    accentIcon: 'text-sky-600',
  },
  fast_path_flash: {
    activeCard:
      'bg-emerald-50 border-emerald-500 text-emerald-950 ring-4 ring-emerald-200/80 shadow-sm',
    doneCard: 'bg-emerald-50/90 border-emerald-400 text-emerald-950',
    titleColor: 'text-emerald-950',
    subtitleColor: 'text-emerald-700',
    accentIcon: 'text-emerald-600',
  },
  module1_heavy: {
    activeCard:
      'bg-orange-50 border-orange-500 text-orange-950 ring-4 ring-orange-200/80 shadow-sm',
    doneCard: 'bg-orange-50/90 border-orange-400 text-orange-950',
    titleColor: 'text-orange-950',
    subtitleColor: 'text-orange-800',
    accentIcon: 'text-orange-600',
  },
  frozen_audit: {
    activeCard:
      'bg-slate-100 border-slate-600 text-slate-950 ring-4 ring-slate-200/90 shadow-sm',
    doneCard: 'bg-slate-100 border-slate-400 text-slate-900',
    titleColor: 'text-slate-900',
    subtitleColor: 'text-slate-600',
    accentIcon: 'text-slate-700',
  },
  module2_json: {
    activeCard:
      'bg-violet-50 border-violet-500 text-violet-950 ring-4 ring-violet-200/80 shadow-sm',
    doneCard: 'bg-violet-50/90 border-violet-400 text-violet-950',
    titleColor: 'text-violet-950',
    subtitleColor: 'text-violet-700',
    accentIcon: 'text-violet-600',
  },
};

function formatDuration(ms?: number): string | null {
  if (ms === undefined || !Number.isFinite(ms)) return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

interface FlowNodeCardProps {
  nodeId: PipelineNodeId;
  title: string;
  defaultSubtitle: string;
  state: PipelineNodeState;
  compact?: boolean;
}

function FlowNodeCard({
  nodeId,
  title,
  defaultSubtitle,
  state,
  compact = false,
}: FlowNodeCardProps) {
  const tone = NODE_TONES[nodeId];
  const isIdle = state.status === 'idle';
  const isActive = state.status === 'active';
  const isDone = state.status === 'done';
  const isWarning = state.status === 'warning' || state.status === 'error';
  const isSkipped = state.status === 'skipped';

  const cardSurface = isActive
    ? tone.activeCard
    : isWarning
      ? 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-200/70'
      : isDone
        ? tone.doneCard
        : isSkipped
          ? 'bg-slate-50/50 border-slate-200 border-dashed text-slate-400 opacity-40'
          : 'bg-slate-50/80 border-slate-200 text-slate-500 opacity-70';

  const durationText = formatDuration(state.durationMs);

  return (
    <div
      data-node-id={nodeId}
      data-status={state.status}
      className={`rounded-xl border transition-all duration-200 ${
        compact ? 'px-4 py-2.5' : 'px-4 py-3'
      } ${cardSurface}`}
    >
      <div className="flex items-center justify-center gap-2 text-center">
        {isActive && (
          <Loader2
            className={`w-4 h-4 animate-spin shrink-0 ${tone.accentIcon}`}
            aria-hidden="true"
          />
        )}
        {isDone && (
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${tone.accentIcon}`}
            aria-hidden="true"
          />
        )}
        {isWarning && (
          <AlertTriangle
            className="w-4 h-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
        )}
        <span
          className={`text-sm font-semibold tracking-tight ${
            isIdle || isSkipped ? 'text-slate-600' : isWarning ? 'text-amber-950' : tone.titleColor
          }`}
        >
          {title}
        </span>
      </div>

      <p
        className={`mt-1 text-xs text-center leading-snug ${
          isIdle || isSkipped
            ? 'text-slate-500'
            : isWarning
              ? 'text-amber-900'
              : tone.subtitleColor
        }`}
      >
        {state.detail || defaultSubtitle}
      </p>

      {(state.engine || durationText) && !isIdle && !isSkipped && (
        <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          {state.engine && <span>{state.engine}</span>}
          {state.engine && durationText && <span aria-hidden="true">·</span>}
          {durationText && <span>{durationText}</span>}
        </div>
      )}
    </div>
  );
}

interface LivePipelineFlowchartProps {
  pipeline: LivePipelineState;
  isLive: boolean;
  embedded?: boolean;
}

export function LivePipelineFlowchart({
  pipeline,
  isLive,
  embedded = false,
}: LivePipelineFlowchartProps) {
  const [elapsedMs, setElapsedMs] = useState<number>(() =>
    pipeline.finishedAtMs
      ? Math.max(0, pipeline.finishedAtMs - pipeline.startedAtMs)
      : Math.max(0, Date.now() - pipeline.startedAtMs)
  );

  useEffect(() => {
    if (!isLive) {
      if (pipeline.finishedAtMs) {
        setElapsedMs(Math.max(0, pipeline.finishedAtMs - pipeline.startedAtMs));
      }
      return;
    }
    setElapsedMs(Math.max(0, Date.now() - pipeline.startedAtMs));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - pipeline.startedAtMs));
    }, 100);
    return () => window.clearInterval(timer);
  }, [isLive, pipeline.startedAtMs, pipeline.finishedAtMs]);

  const { nodes, branchTaken, circuitBreakerEscalated } = pipeline;

  const isTopEdgeLit = nodes.incoming_doc.status === 'done';
  const isFastBranchLit = branchTaken === 'fast_path';
  const isHeavyBranchLit = branchTaken === 'module1_heavy' || circuitBreakerEscalated;
  const isFastToAuditLit =
    nodes.fast_path_flash.status === 'done' &&
    nodes.frozen_audit.status !== 'idle';
  const isHeavyToAuditLit =
    (nodes.module1_heavy.status === 'done' || nodes.module1_heavy.status === 'warning') &&
    nodes.frozen_audit.status !== 'idle';
  const isAuditToMod2Lit = nodes.module2_json.status !== 'idle';

  const activeStepName = (() => {
    const order: { id: PipelineNodeId; label: string }[] = [
      { id: 'module2_json', label: 'Moduł 2: JSON + wersjonowanie' },
      { id: 'frozen_audit', label: 'Zamrożony rdzeń: audyt 100% PASS' },
      { id: 'fast_path_flash', label: 'Ścieżka szybka (Flash)' },
      { id: 'module1_heavy', label: 'Moduł 1: duży model' },
      { id: 'module0_router', label: 'Moduł 0: router wejściowy' },
      { id: 'incoming_doc', label: 'Nowy dokument' },
    ];
    const active = order.find((item) => nodes[item.id].status === 'active');
    if (active) return `Aktywny etap: ${active.label}`;
    if (nodes.module2_json.status === 'done') return 'Przetwarzanie zakończone';
    if (nodes.module2_json.status === 'warning') return 'Zakończono z uwagami do weryfikacji';
    return 'Przebieg przetwarzania dokumentu';
  })();

  const recentEvents = pipeline.events.slice(-6);

  return (
    <section
      aria-label="Schemat przetwarzania dokumentu na żywo"
      className={
        embedded
          ? 'bg-white'
          : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      {/* Clean single-line header */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {isLive ? (
              <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            )}
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              {activeStepName}
            </h2>
          </div>
          {pipeline.fileName && (
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Plik: <span className="font-mono text-slate-700">{pipeline.fileName}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 shrink-0">
          <span>{(elapsedMs / 1000).toFixed(1)} s</span>
          {circuitBreakerEscalated && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-sans font-medium">
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                Circuit Breaker → Moduł 1
              </span>
            </>
          )}
        </div>
      </div>

      {/* Flowchart canvas matching the 3-module architecture */}
      <div className="px-4 sm:px-6 py-6 bg-slate-50/40">
        <div className="max-w-[660px] mx-auto">
          {/* Row 1: Nowy dokument */}
          <div className="max-w-[260px] mx-auto">
            <FlowNodeCard
              nodeId="incoming_doc"
              title="Nowy dokument"
              defaultSubtitle={pipeline.fileName ?? 'Wgrany skan / PDF'}
              state={nodes.incoming_doc}
              compact
            />
          </div>

          {/* Connector 1 -> 2 */}
          <div className="flex justify-center" aria-hidden="true">
            <svg width="40" height="28" viewBox="0 0 40 28" className="overflow-visible">
              <line
                x1="20"
                y1="0"
                x2="20"
                y2="22"
                stroke={isTopEdgeLit ? '#0284c7' : '#cbd5e1'}
                strokeWidth={isTopEdgeLit ? 2.2 : 1.5}
              />
              <polyline
                points="15,17 20,23 25,17"
                fill="none"
                stroke={isTopEdgeLit ? '#0284c7' : '#cbd5e1'}
                strokeWidth={isTopEdgeLit ? 2.2 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Row 2: Moduł 0: router wejściowy */}
          <div className="max-w-[420px] mx-auto">
            <FlowNodeCard
              nodeId="module0_router"
              title="Moduł 0: router wejściowy"
              defaultSubtitle="NIP + Levenshtein → dopasowanie"
              state={nodes.module0_router}
            />
          </div>

          {/* Connector 2 -> 3 (Split: dopasowano vs brak dopasowania) */}
          <div className="relative" aria-hidden="true">
            <svg
              viewBox="0 0 600 54"
              className="w-full h-[52px] block overflow-visible"
            >
              {/* Left branch: dopasowano -> Ścieżka szybka */}
              <line
                x1="270"
                y1="2"
                x2="150"
                y2="47"
                stroke={
                  isFastBranchLit
                    ? '#059669'
                    : branchTaken === 'module1_heavy'
                      ? '#cbd5e1'
                      : '#94a3b8'
                }
                strokeWidth={isFastBranchLit ? 2.5 : 1.5}
                strokeDasharray={branchTaken === 'module1_heavy' ? '4 4' : undefined}
                opacity={branchTaken === 'module1_heavy' ? 0.45 : 1}
              />
              <polyline
                points="150,39 149,48 158,45"
                fill="none"
                stroke={
                  isFastBranchLit
                    ? '#059669'
                    : branchTaken === 'module1_heavy'
                      ? '#cbd5e1'
                      : '#94a3b8'
                }
                strokeWidth={isFastBranchLit ? 2.5 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={branchTaken === 'module1_heavy' ? 0.45 : 1}
              />
              <text
                x="182"
                y="26"
                textAnchor="end"
                className="text-[12px] font-medium"
                fill={
                  isFastBranchLit
                    ? '#047857'
                    : branchTaken === 'module1_heavy'
                      ? '#94a3b8'
                      : '#475569'
                }
              >
                dopasowano
              </text>

              {/* Right branch: brak dopasowania -> Moduł 1 */}
              <line
                x1="330"
                y1="2"
                x2="450"
                y2="47"
                stroke={
                  branchTaken === 'module1_heavy'
                    ? '#ea580c'
                    : branchTaken === 'fast_path'
                      ? '#cbd5e1'
                      : '#94a3b8'
                }
                strokeWidth={branchTaken === 'module1_heavy' ? 2.5 : 1.5}
                strokeDasharray={branchTaken === 'fast_path' ? '4 4' : undefined}
                opacity={branchTaken === 'fast_path' ? 0.45 : 1}
              />
              <polyline
                points="442,45 451,48 450,39"
                fill="none"
                stroke={
                  branchTaken === 'module1_heavy'
                    ? '#ea580c'
                    : branchTaken === 'fast_path'
                      ? '#cbd5e1'
                      : '#94a3b8'
                }
                strokeWidth={branchTaken === 'module1_heavy' ? 2.5 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={branchTaken === 'fast_path' ? 0.45 : 1}
              />
              <text
                x="418"
                y="26"
                textAnchor="start"
                className="text-[12px] font-medium"
                fill={
                  branchTaken === 'module1_heavy'
                    ? '#c2410c'
                    : branchTaken === 'fast_path'
                      ? '#94a3b8'
                      : '#475569'
                }
              >
                brak dopasowania
              </text>
            </svg>
          </div>

          {/* Row 3: Branching nodes (Ścieżka szybka | Moduł 1: duży model) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
            <FlowNodeCard
              nodeId="fast_path_flash"
              title="Ścieżka szybka"
              defaultSubtitle="Flash przepisuje kolumny"
              state={nodes.fast_path_flash}
            />
            <FlowNodeCard
              nodeId="module1_heavy"
              title="Moduł 1: duży model"
              defaultSubtitle="Wzorzec + potwierdzenie po 2 dok."
              state={nodes.module1_heavy}
            />
          </div>

          {/* Connector 3 -> 4 (Converge into Zamrożony rdzeń: audyt + optional Circuit Breaker return arrow) */}
          <div className="relative" aria-hidden="true">
            <svg
              viewBox="0 0 600 58"
              className="w-full h-[54px] block overflow-visible"
            >
              {/* Left converge: Ścieżka szybka -> Audyt */}
              <line
                x1="150"
                y1="2"
                x2="270"
                y2="51"
                stroke={isFastToAuditLit ? '#059669' : '#cbd5e1'}
                strokeWidth={isFastToAuditLit ? 2.4 : 1.5}
                strokeDasharray={branchTaken === 'module1_heavy' ? '4 4' : undefined}
                opacity={branchTaken === 'module1_heavy' ? 0.4 : 1}
              />
              <polyline
                points="262,49 271,52 269,43"
                fill="none"
                stroke={isFastToAuditLit ? '#059669' : '#cbd5e1'}
                strokeWidth={isFastToAuditLit ? 2.4 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={branchTaken === 'module1_heavy' ? 0.4 : 1}
              />

              {/* Right converge: Moduł 1 -> Audyt */}
              <line
                x1="450"
                y1="2"
                x2="330"
                y2="51"
                stroke={isHeavyToAuditLit ? '#ea580c' : '#cbd5e1'}
                strokeWidth={isHeavyToAuditLit ? 2.4 : 1.5}
                strokeDasharray={
                  branchTaken === 'fast_path' && !circuitBreakerEscalated ? '4 4' : undefined
                }
                opacity={branchTaken === 'fast_path' && !circuitBreakerEscalated ? 0.4 : 1}
              />
              <polyline
                points="331,43 329,52 338,49"
                fill="none"
                stroke={isHeavyToAuditLit ? '#ea580c' : '#cbd5e1'}
                strokeWidth={isHeavyToAuditLit ? 2.4 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={branchTaken === 'fast_path' && !circuitBreakerEscalated ? 0.4 : 1}
              />

              {/* Circuit Breaker escalation arrow back up from Audyt -> Moduł 1 */}
              {circuitBreakerEscalated && (
                <g>
                  <path
                    d="M 358 50 Q 458 46 476 6"
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="2.4"
                    strokeDasharray="5 3"
                  />
                  <polyline
                    points="469,11 477,4 480,14"
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text
                    x="486"
                    y="38"
                    textAnchor="start"
                    className="text-[11px] font-semibold"
                    fill="#b45309"
                  >
                    Circuit Breaker
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Row 4: Zamrożony rdzeń: audyt */}
          <div className="max-w-[440px] mx-auto">
            <FlowNodeCard
              nodeId="frozen_audit"
              title="Zamrożony rdzeń: audyt"
              defaultSubtitle="Jedyny bezpiecznik przy złym wzorcu (100% PASS)"
              state={nodes.frozen_audit}
            />
          </div>

          {/* Connector 4 -> 5 */}
          <div className="flex justify-center" aria-hidden="true">
            <svg width="40" height="30" viewBox="0 0 40 30" className="overflow-visible">
              <line
                x1="20"
                y1="0"
                x2="20"
                y2="24"
                stroke={isAuditToMod2Lit ? '#7c3aed' : '#cbd5e1'}
                strokeWidth={isAuditToMod2Lit ? 2.4 : 1.5}
              />
              <polyline
                points="15,19 20,25 25,19"
                fill="none"
                stroke={isAuditToMod2Lit ? '#7c3aed' : '#cbd5e1'}
                strokeWidth={isAuditToMod2Lit ? 2.4 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Row 5: Moduł 2: JSON + wersjonowanie */}
          <div className="max-w-[440px] mx-auto">
            <FlowNodeCard
              nodeId="module2_json"
              title="Moduł 2: JSON + wersjonowanie"
              defaultSubtitle="Zapis do zakładki Spływające"
              state={nodes.module2_json}
            />
          </div>
        </div>
      </div>

      {/* Real streamed step log (only actual events emitted by the backend) */}
      {recentEvents.length > 0 && (
        <div className="px-5 py-3 border-t border-slate-200 bg-white">
          <div className="text-[11px] font-medium text-slate-500 mb-1.5">
            Zdarzenia wykonania (na żywo z backendu)
          </div>
          <ol className="space-y-1 text-xs">
            {recentEvents.map((evt, idx) => (
              <li
                key={`${evt.nodeId}-${evt.timestampMs}-${idx}`}
                className="flex items-baseline justify-between gap-3 text-slate-700"
              >
                <span className="truncate">
                  <span className="font-mono tabular-nums text-slate-400 mr-2">
                    {(evt.timestampMs / 1000).toFixed(1)}s
                  </span>
                  <span>{evt.detail}</span>
                </span>
                {evt.engine && (
                  <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {evt.engine}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
