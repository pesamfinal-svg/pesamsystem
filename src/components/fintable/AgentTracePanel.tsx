'use client';
import React from 'react';
import { AlertTriangle, CheckCircle2, Cpu } from 'lucide-react';
import type { AgentTraceStep } from '@/lib/fintable/types';
import { LivePipelineFlowchart, type LivePipelineState } from './LivePipelineFlowchart';

interface AgentTracePanelProps {
  trace: AgentTraceStep[];
  modelStrategy: string;
  totalDurationMs: number;
  pipelineState?: LivePipelineState | null;
  embedded?: boolean;
}

export function AgentTracePanel({
  trace,
  modelStrategy,
  totalDurationMs,
  pipelineState,
  embedded = false,
}: AgentTracePanelProps) {
  if (trace.length === 0) {
    if (!embedded) return null;
    return (
      <div className="p-6 text-center text-xs text-slate-500">
        Brak zapisanego przebiegu kroków dla tego dokumentu.
      </div>
    );
  }

  return (
    <section
      aria-label="Przebieg narzędzi i skilli agenta AI"
      className={
        embedded ? 'bg-white' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      {pipelineState && (
        <div className="border-b border-slate-200">
          <LivePipelineFlowchart pipeline={pipelineState} isLive={false} embedded />
        </div>
      )}

      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-blue-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Wywołania skilli i narzędzi agenta AI
          </h2>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500">
          {modelStrategy} · {totalDurationMs} ms
        </div>
      </div>

      <div className="divide-y divide-slate-200">
        {trace.map((step) => (
          <div key={step.stepNo} className="px-4 py-2.5 flex items-start justify-between gap-4 text-xs">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {step.status === 'warning' || step.status === 'error' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                )}
                <span className="font-semibold text-slate-900">
                  {step.stepNo}. {step.skillName}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-blue-700">{step.toolName}</span>
              </div>
              <p className="text-slate-600 mt-1 ml-5.5">{step.outputSummary}</p>
            </div>
            <div className="text-right font-mono tabular-nums text-slate-500 shrink-0">
              <div>{step.modelUsed}</div>
              <div>{step.durationMs} ms</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
