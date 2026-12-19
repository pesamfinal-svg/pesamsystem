'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Loader2,
  Save,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { GrillSpecDraft } from '@/app/api/fintable/os/grill-interview/route';
import type { OperatorProfile, OsDesktopWidgetConfig } from '@/lib/fintable/types';

interface OsGrillInterviewModalProps {
  widget: OsDesktopWidgetConfig | null;
  activeOperator: OperatorProfile;
  getAuthToken?: () => Promise<string | null>;
  onClose: () => void;
  onSavedRequest?: (title: string) => void;
}

interface Turn {
  role: 'user' | 'ai';
  text: string;
}

export function OsGrillInterviewModal({
  widget,
  activeOperator,
  getAuthToken,
  onClose,
  onSavedRequest,
}: OsGrillInterviewModalProps) {
  const [messages, setMessages] = useState<Turn[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [spec, setSpec] = useState<GrillSpecDraft | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!widget) return;
    setMessages([
      {
        role: 'ai',
        text: `Cześć ${activeOperator.name.split(' ')[0]}! Chcesz dostosować moduł „${widget.title}”. Napisz własnymi słowami, jakich informacji, kolumn, filtrów lub akcji Ci tutaj brakuje — zadam Ci 2–3 szybkie pytania i zapiszę gotowe zadanie dla programisty.`,
      },
    ]);
    setOptions([
      'Brakuje mi dodatkowej kolumny lub informacji na liście',
      'Chcę nowy filtr albo grupowanie danych',
      'Potrzebuję nowego przycisku akcji lub eksportu',
    ]);
    setInput('');
    setSpec(null);
    setSavedOk(false);
    setErrorMsg(null);
  }, [widget, activeOperator.name]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, options, spec]);

  if (!widget) return null;

  const sendTurn = async (userText?: string, finalize = false) => {
    if (busy) return;
    const nextMessages: Turn[] = userText?.trim()
      ? [...messages, { role: 'user', text: userText.trim() }]
      : [...messages];

    if (userText?.trim()) {
      setMessages(nextMessages);
      setInput('');
    }
    setOptions([]);
    setBusy(true);
    setErrorMsg(null);

    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/grill-interview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          widgetKind: widget.kind,
          widgetTitle: widget.title,
          userName: activeOperator.name,
          userRole: activeOperator.role,
          messages: nextMessages,
          finalize,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        status?: 'ASK' | 'READY_TO_SAVE';
        message?: string;
        options?: string[];
        spec?: GrillSpecDraft | null;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Agent wywiadu nie odpowiedział.');
      }

      if (json.message) {
        setMessages((prev) => [...prev, { role: 'ai', text: json.message! }]);
      }
      if (json.status === 'READY_TO_SAVE' && json.spec) {
        setSpec(json.spec);
        setOptions([]);
      } else {
        setOptions(Array.isArray(json.options) ? json.options : []);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd połączenia z Agentem Grill.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSpec = async () => {
    if (!spec || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/feature-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          widgetKind: widget.kind,
          widgetTitle: widget.title,
          requestedByName: activeOperator.name,
          requestedByRole: activeOperator.role,
          transcript: messages,
          spec,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać zadania.');
      }
      setSavedOk(true);
      onSavedRequest?.(spec.title);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu zadania.');
    } finally {
      setSaving(false);
    }
  };

  const userTurnsCount = messages.filter((m) => m.role === 'user').length;

  return (
    <div
      className="fixed inset-0 z-[1080] bg-slate-900/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              <Wand2 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">
                Agent Wywiadu (Grill) — dostosowanie: {widget.title}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                Zna strukturę kodu i bazy danych · zapisze konkretne zadanie do kolejki wdrożeń
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wątek rozmowy */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white rounded-br-sm'
                    : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm shadow-2xs'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              <span>Agent analizuje kod modułu i układa pytanie…</span>
            </div>
          )}

          {/* Klikalne opcje odpowiedzi */}
          {!busy && options.length > 0 && !spec && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Kliknij odpowiedź lub napisz własną poniżej:
              </div>
              {options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void sendTurn(opt, false)}
                  className="w-full text-left px-3.5 py-2 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-xs font-medium text-slate-800 transition cursor-pointer"
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {/* Wygenerowana specyfikacja gotowa do zapisu */}
          {spec && (
            <div className="rounded-2xl border border-emerald-300 bg-white p-4 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    <Sparkles className="w-3 h-3" />
                    Gotowa specyfikacja zadania
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 mt-0.5">{spec.title}</h4>
                </div>
                {spec.requiresDeploy && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 shrink-0">
                    Wymaga deploy
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">{spec.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                    Pliki do modyfikacji:
                  </div>
                  <ul className="font-mono text-[10px] text-slate-600 space-y-0.5">
                    {(spec.targetFiles ?? []).map((f, i) => (
                      <li key={i} className="truncate">{f}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="font-bold text-slate-700 mb-1">Kryteria odbioru:</div>
                  <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                    {(spec.acceptanceCriteria ?? []).slice(0, 4).map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {savedOk ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Zapisano zadanie w kolejce wdrożeń dla Administratora!
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    Zamknij
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSpec(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Dopisz jeszcze coś
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveSpec()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Zapisz zadanie do kolejki wdrożeń
                  </button>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Dolny pasek wpisywania */}
        {!savedOk && (
          <div className="shrink-0 p-3 border-t border-slate-200 bg-white space-y-2">
            {userTurnsCount >= 1 && !spec && !busy && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void sendTurn(undefined, true)}
                  className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  Wystarczy pytań — podsumuj i utwórz zadanie →
                </button>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim()) void sendTurn(input, false);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
                placeholder="Opisz czego brakuje lub dopowiedz szczegół..."
                className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Wyślij
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
