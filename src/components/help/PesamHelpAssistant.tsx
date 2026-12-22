'use client';
import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckSquare,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  Square,
  X,
} from 'lucide-react';
import {
  HELP_QUICK_TOPICS,
  type HelpAssistantResponse,
  type HelpNavigationAction,
  type HelpStep,
} from '@/lib/help/pesamHelpManual';
import { HelpGuideVisual } from './HelpGuideVisual';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  structured?: HelpAssistantResponse;
}

interface ActiveGuideState {
  title: string;
  steps: HelpStep[];
  completedIdx: number[];
}

export function PesamHelpAssistant() {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeGuide, setActiveGuide] = useState<ActiveGuideState | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, isOpen]);

  if (pathname === '/login') {
    return null;
  }

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || isLoading) return;
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
    };
    const nextHistory = [...messages, userMsg].map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);
    try {
      const res = await fetch('/api/pesam-help', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          currentPath: pathname,
          history: nextHistory,
        }),
      });
      const data = (await res.json()) as HelpAssistantResponse;
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          structured: data,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_err_${Date.now()}`,
          role: 'assistant',
          text: 'Nie udało się połączyć z asystentem pomocy. Spróbuj ponownie za chwilę.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateAction = (
    action: HelpNavigationAction,
    guideSteps?: HelpStep[]
  ) => {
    if (action.biuroAction) {
      try {
        sessionStorage.setItem(
          'pesam_pending_help_nav',
          JSON.stringify(action.biuroAction)
        );
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent('pesam:help-navigate', { detail: action.biuroAction })
      );
    }
    if (pathname !== action.route) {
      router.push(action.route);
    }
    if (guideSteps && guideSteps.length > 0) {
      setActiveGuide({
        title: action.label,
        steps: guideSteps,
        completedIdx: [],
      });
    }
    setIsOpen(false);
  };

  const toggleGuideStep = (idx: number) => {
    setActiveGuide((prev) => {
      if (!prev) return null;
      const exists = prev.completedIdx.includes(idx);
      return {
        ...prev,
        completedIdx: exists
          ? prev.completedIdx.filter((i) => i !== idx)
          : [...prev.completedIdx, idx],
      };
    });
  };

  return (
    <>
      {/* Always-accessible floating Help button (also visible over full-screen modals) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Otwórz Asystenta Pomocy PESAM"
          className="fixed bottom-4 right-4 z-[9999] inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-slate-900 to-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-xl ring-2 ring-white/80 hover:from-slate-800 hover:to-blue-600 transition-transform active:scale-95 cursor-pointer"
        >
          <HelpCircle className="h-5 w-5" />
          <span>Pomoc</span>
        </button>
      )}

      {/* Persistent floating step-by-step guide after user clicks "Przenieś mnie tam" */}
      {activeGuide && !isOpen && (
        <div
          role="region"
          aria-label="Przewodnik krok po kroku"
          className="fixed bottom-4 left-4 z-[9999] w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-blue-200 bg-white shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 bg-slate-900 px-3.5 py-2 text-white">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">
                Przewodnik krok po kroku
              </div>
              <div className="truncate text-xs font-bold">{activeGuide.title}</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveGuide(null)}
              aria-label="Zamknij przewodnik"
              className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto p-3 space-y-2">
            {activeGuide.steps.map((step, idx) => {
              const done = activeGuide.completedIdx.includes(idx);
              return (
                <button
                  key={`${step.title}_${idx}`}
                  type="button"
                  onClick={() => toggleGuideStep(idx)}
                  className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                    done
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 line-through opacity-80'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-blue-50/60'
                  }`}
                >
                  {done ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {idx + 1}. {step.title}
                    </div>
                    <div className="text-[11px] text-slate-600 no-underline">
                      {step.detail}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2">
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Wróć do czatu pomocy
            </button>
            <button
              type="button"
              onClick={() => setActiveGuide(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Gotowe
            </button>
          </div>
        </div>
      )}

      {/* Main Help Assistant Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Asystent Pomocy PESAM"
          className="fixed bottom-4 right-4 z-[9999] flex h-[min(640px,calc(100vh-2rem))] w-[min(430px,calc(100vw-1.5rem))] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-slate-900 to-blue-800 px-4 py-3 text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 shrink-0">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight">Asystent Pomocy PESAM</div>
                <div className="text-[11px] text-blue-200 truncate">
                  Instrukcje, zrzuty ekranów i prowadzenie po systemie
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Wyczyść rozmowę"
                  className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Zamknij pomoc"
                className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-slate-800 leading-relaxed">
                  <strong>Cześć!</strong> Jestem dedykowanym przewodnikiem po całym systemie PESAM i QDŁATY OS.
                  Napisz co chcesz zrobić, a pokażę Ci instrukcję z ilustrowanym ekranem i przyciskiem, który przeniesie Cię w odpowiednie miejsce.
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-0.5">
                    Najczęstsze pytania
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {HELP_QUICK_TOPICS.map((topic) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => void sendQuestion(topic.question)}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <span>{topic.label}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === 'user' ? 'flex justify-end' : 'space-y-2'}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs">
                    {msg.text}
                  </div>
                ) : (
                  <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white p-3 space-y-2.5 shadow-xs">
                    <p className="text-xs text-slate-800 leading-relaxed">{msg.text}</p>

                    {msg.structured?.visualId && (
                      <HelpGuideVisual visualId={msg.structured.visualId} />
                    )}

                    {msg.structured?.steps && msg.structured.steps.length > 0 && (
                      <ol className="space-y-1.5">
                        {msg.structured.steps.map((step, idx) => (
                          <li
                            key={`${msg.id}_s_${idx}`}
                            className="flex items-start gap-2 text-xs"
                          >
                            <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900">{step.title}: </span>
                              <span className="text-slate-600">{step.detail}</span>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}

                    {msg.structured?.actions && msg.structured.actions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.structured.actions.map((action, idx) => (
                          <button
                            key={`${msg.id}_a_${idx}`}
                            type="button"
                            onClick={() =>
                              handleNavigateAction(action, msg.structured?.steps)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
                          >
                            <span>{action.label}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                Szukam instrukcji i podglądu ekranu...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Zapytaj jak coś zrobić w PESAM..."
              disabled={isLoading}
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Wyślij pytanie do pomocy"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
