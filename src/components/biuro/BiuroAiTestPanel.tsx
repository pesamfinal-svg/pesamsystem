// src/components/biuro/BiuroAiTestPanel.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
    AiTestCaseStatus,
    AiTestRunRecord,
    AiTestRunSummary,
} from '@/types/biuro/aiTestRunner.types';
import type { E2eSeedRunSummary } from '@/lib/biuro/e2e-db-seeder';

interface BiuroAiTestPanelProps {
    onRefreshParent?: () => void | Promise<void>;
    onJumpToSitesMap?: () => void;
    onJumpToInvoices?: () => void;
    onJumpToDecisionMessenger?: () => void;
    onJumpToDriverNotes?: () => void;
}

type CaseFilter = 'ALL' | 'FAILED' | 'PASSED' | 'PENDING';

const STATUS_LABELS: Record<AiTestCaseStatus, string> = {
    PENDING: 'Oczekuje',
    RUNNING: 'W trakcie',
    PASSED: 'Zaliczony',
    FAILED: 'Błąd',
    SKIPPED: 'Pominięty',
};

export default function BiuroAiTestPanel({
    onRefreshParent,
    onJumpToSitesMap,
    onJumpToInvoices,
    onJumpToDecisionMessenger,
    onJumpToDriverNotes,
}: BiuroAiTestPanelProps = {}) {
    const [e2eMonth, setE2eMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
    const [e2eCustomPrompt, setE2eCustomPrompt] = useState<string>('');
    const [seedingE2eMode, setSeedingE2eMode] = useState<'DETERMINISTIC' | 'AI_GEMINI' | null>(null);
    const [clearingE2e, setClearingE2e] = useState<boolean>(false);
    const [e2eSummary, setE2eSummary] = useState<E2eSeedRunSummary | null>(null);
    const [e2eClearMessage, setE2eClearMessage] = useState<string | null>(null);
    const seedingE2e = seedingE2eMode !== null;

    const [planFilename, setPlanFilename] = useState<string | null>(null);
    const [planText, setPlanText] = useState<string>('');
    const [customInstruction, setCustomInstruction] = useState<string>('');
    const [maxCases, setMaxCases] = useState<number>(12);

    const [runsHistory, setRunsHistory] = useState<AiTestRunSummary[]>([]);
    const [activeRun, setActiveRun] = useState<AiTestRunRecord | null>(null);
    const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
    const [caseFilter, setCaseFilter] = useState<CaseFilter>('ALL');

    const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
    const [planning, setPlanning] = useState<boolean>(false);
    const [isExecuting, setIsExecuting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [statusNotice, setStatusNotice] = useState<string | null>(null);

    // Podwójne potwierdzenie przed startem lub wznowieniem testów
    const [confirmDialog, setConfirmDialog] = useState<{
        mode: 'NEW_AND_RUN' | 'RESUME_EXISTING';
        pendingCount: number;
        doneCount: number;
    } | null>(null);

    const stopRequestedRef = useRef<boolean>(false);

    const fetchHistoryAndLatest = async (selectRunId?: string | null) => {
        setLoadingHistory(true);
        try {
            const res = await fetch('/api/biuro/ai-test-runner');
            const json = (await res.json()) as {
                success?: boolean;
                runs?: AiTestRunSummary[];
                error?: string;
            };
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Nie udało się pobrać historii testów.');
            }
            const list = Array.isArray(json.runs) ? json.runs : [];
            setRunsHistory(list);

            const targetId = selectRunId || list[0]?.run_id || null;
            if (targetId) {
                const detailRes = await fetch(
                    `/api/biuro/ai-test-runner?runId=${encodeURIComponent(targetId)}`
                );
                const detailJson = (await detailRes.json()) as {
                    success?: boolean;
                    run?: AiTestRunRecord;
                };
                if (detailRes.ok && detailJson.success && detailJson.run) {
                    setActiveRun(detailJson.run);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd ładowania historii testów.');
        } finally {
            setLoadingHistory(false);
        }
    };

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const res = await fetch('/api/biuro/ai-test-runner');
                const json = (await res.json()) as {
                    success?: boolean;
                    runs?: AiTestRunSummary[];
                    error?: string;
                };
                if (!active) return;
                if (!res.ok || !json.success) {
                    throw new Error(json.error || 'Nie udało się pobrać historii testów.');
                }
                const list = Array.isArray(json.runs) ? json.runs : [];
                setRunsHistory(list);
                if (list[0]?.run_id) {
                    const detailRes = await fetch(
                        `/api/biuro/ai-test-runner?runId=${encodeURIComponent(list[0].run_id)}`
                    );
                    const detailJson = (await detailRes.json()) as {
                        success?: boolean;
                        run?: AiTestRunRecord;
                    };
                    if (active && detailRes.ok && detailJson.success && detailJson.run) {
                        setActiveRun(detailJson.run);
                    }
                }
            } catch (err) {
                if (active) {
                    setError(err instanceof Error ? err.message : 'Błąd ładowania testów.');
                }
            } finally {
                if (active) {
                    setLoadingHistory(false);
                }
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setError(null);
        try {
            const text = await file.text();
            setPlanFilename(file.name);
            setPlanText(text);
            setStatusNotice(`Wczytano plan testów z pliku ${file.name} (${text.length} znaków).`);
        } catch {
            setError('Nie udało się odczytać wybranego pliku.');
        }
    };

    const handleLoadPresetPlan = async () => {
        setError(null);
        setStatusNotice(null);
        try {
            const res = await fetch('/api/biuro/ai-test-runner?preset=antigravity_testy');
            const json = (await res.json()) as {
                success?: boolean;
                filename?: string;
                content?: string;
                error?: string;
            };
            if (!res.ok || !json.success || !json.content) {
                throw new Error(json.error || 'Nie udało się wczytać planu A-G.');
            }
            setPlanFilename(json.filename || 'antigravity_testy.md');
            setPlanText(json.content);
            setStatusNotice(`Wczytano wbudowany plan ${json.filename} (${json.content.length} znaków).`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd wczytywania planu.');
        }
    };

    const createPlanOnly = async (): Promise<AiTestRunRecord | null> => {
        setPlanning(true);
        setError(null);
        setStatusNotice(null);
        try {
            const res = await fetch('/api/biuro/ai-test-runner', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'plan',
                    plan_text: planText,
                    plan_filename: planFilename,
                    custom_instruction: customInstruction,
                    audio_mode: 'TEXT_ONLY',
                    max_cases: maxCases,
                }),
            });
            const json = (await res.json()) as {
                success?: boolean;
                run?: AiTestRunRecord;
                error?: string;
            };
            if (!res.ok || !json.success || !json.run) {
                throw new Error(json.error || 'Nie udało się zaplanować testów.');
            }
            setActiveRun(json.run);
            await fetchHistoryAndLatest(json.run.run_id);
            setStatusNotice(
                `Zaplanowano ${json.run.total_cases} scenariuszy (${json.run.run_id}). Sprawdź listę poniżej lub uruchom testy.`
            );
            return json.run;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd planowania testów.');
            return null;
        } finally {
            setPlanning(false);
        }
    };

    const executeRunLoop = async (initialRun: AiTestRunRecord) => {
        stopRequestedRef.current = false;
        setIsExecuting(true);
        setError(null);
        let current = initialRun;

        try {
            let hasMore = current.cases.some(c => c.status === 'PENDING');
            while (hasMore && !stopRequestedRef.current) {
                const res = await fetch('/api/biuro/ai-test-runner', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'run_chunk',
                        run_id: current.run_id,
                    }),
                });
                const json = (await res.json()) as {
                    success?: boolean;
                    run?: AiTestRunRecord;
                    processed_in_chunk?: number;
                    has_more?: boolean;
                    error?: string;
                };

                if (!res.ok || !json.success || !json.run) {
                    throw new Error(json.error || 'Przerwano paczkę testów po stronie serwera.');
                }

                current = json.run;
                setActiveRun(current);
                hasMore = Boolean(json.has_more);

                if (stopRequestedRef.current && hasMore) {
                    await fetch('/api/biuro/ai-test-runner', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'pause', run_id: current.run_id }),
                    }).catch(() => { });
                    setStatusNotice(
                        `Wstrzymano bezpiecznie po checkpoincie (${current.passed_count + current.failed_count}/${current.total_cases}). Możesz wznowić bez powtarzania wykonanych testów.`
                    );
                    break;
                }
            }

            if (!hasMore) {
                setStatusNotice(
                    `Zakończono wszystkie testy (${current.passed_count} zaliczonych, ${current.failed_count} błędów).`
                );
            }

            await fetchHistoryAndLatest(current.run_id);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Błąd wykonywania paczki testów.';
            setError(
                `${msg} Dotychczasowy postęp został zapisany — możesz użyć przycisku „Wznów bez powtarzania”.`
            );
            await fetchHistoryAndLatest(current.run_id);
        } finally {
            setIsExecuting(false);
        }
    };

    const handleOpenStartConfirmation = () => {
        if (!planText.trim() && !customInstruction.trim()) {
            setError('Wczytaj plik planu lub wpisz zlecenie w języku naturalnym przed uruchomieniem.');
            return;
        }
        setError(null);
        setConfirmDialog({
            mode: 'NEW_AND_RUN',
            pendingCount: maxCases,
            doneCount: 0,
        });
    };

    const handleOpenResumeConfirmation = () => {
        if (!activeRun) return;
        const pendingCount = activeRun.cases.filter(c => c.status === 'PENDING').length;
        const doneCount = activeRun.total_cases - pendingCount;
        setConfirmDialog({
            mode: 'RESUME_EXISTING',
            pendingCount,
            doneCount,
        });
    };

    const handleConfirmExecution = async () => {
        if (!confirmDialog) return;
        const mode = confirmDialog.mode;
        setConfirmDialog(null);

        if (mode === 'NEW_AND_RUN') {
            const created = await createPlanOnly();
            if (created) {
                await executeRunLoop(created);
            }
            return;
        }

        if (mode === 'RESUME_EXISTING' && activeRun) {
            await executeRunLoop(activeRun);
        }
    };

    const handleSelectRun = async (runId: string) => {
        setError(null);
        try {
            const res = await fetch(`/api/biuro/ai-test-runner?runId=${encodeURIComponent(runId)}`);
            const json = (await res.json()) as {
                success?: boolean;
                run?: AiTestRunRecord;
                error?: string;
            };
            if (!res.ok || !json.success || !json.run) {
                throw new Error(json.error || 'Nie udało się załadować sesji.');
            }
            setActiveRun(json.run);
            setExpandedCaseId(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd odczytu sesji.');
        }
    };

    const handleRunE2eSeed = async (mode: 'DETERMINISTIC' | 'AI_GEMINI') => {
        setSeedingE2eMode(mode);
        setError(null);
        setE2eClearMessage(null);
        try {
            const res = await fetch('/api/biuro/e2e-seed', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    monthKey: e2eMonth,
                    mode,
                    customPrompt: mode === 'AI_GEMINI' ? e2eCustomPrompt : undefined,
                }),
            });
            const json = (await res.json()) as {
                success?: boolean;
                summary?: E2eSeedRunSummary;
                error?: string;
            };
            if (!res.ok || !json.success || !json.summary) {
                throw new Error(json.error || 'Nie udało się wygenerować pakietu E2E.');
            }
            setE2eSummary(json.summary);
            if (onRefreshParent) await onRefreshParent();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd generowania danych E2E.');
        } finally {
            setSeedingE2eMode(null);
        }
    };

    const handleClearE2eSeed = async () => {
        setClearingE2e(true);
        setError(null);
        try {
            const res = await fetch('/api/biuro/e2e-seed', { method: 'DELETE' });
            const json = (await res.json()) as {
                success?: boolean;
                deletedCounts?: Record<string, number>;
                error?: string;
            };
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Nie udało się usunąć danych testowych E2E.');
            }
            const totalDeleted = Object.values(json.deletedCounts || {}).reduce((a, b) => a + b, 0);
            setE2eSummary(null);
            setE2eClearMessage(`Usunięto ${totalDeleted} rekordów testowych E2E (dane produkcyjne pozostały nienaruszone).`);
            if (onRefreshParent) await onRefreshParent();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Błąd czyszczenia danych E2E.');
        } finally {
            setClearingE2e(false);
        }
    };

    const handleDeleteRun = async (runId: string) => {
        try {
            const res = await fetch(`/api/biuro/ai-test-runner?runId=${encodeURIComponent(runId)}`, {
                method: 'DELETE',
            });
            if (!res.ok) return;
            if (activeRun?.run_id === runId) {
                setActiveRun(null);
            }
            await fetchHistoryAndLatest(null);
        } catch {
            // ignore
        }
    };

    const pendingInActive = activeRun
        ? activeRun.cases.filter(c => c.status === 'PENDING').length
        : 0;
    const doneInActive = activeRun ? activeRun.total_cases - pendingInActive : 0;
    const progressPct =
        activeRun && activeRun.total_cases > 0
            ? Math.round((doneInActive / activeRun.total_cases) * 100)
            : 0;

    const filteredCases = (activeRun?.cases || []).filter(c => {
        if (caseFilter === 'ALL') return true;
        return c.status === caseFilter;
    });

    return (
        <div className="space-y-5">
            {/* Szybki Generator Pakietu Testowego E2E do bazy Firestore (bez czekania na OCR) */}
            <div className="bg-gradient-to-br from-emerald-50/70 via-white to-sky-50/60 border-2 border-emerald-200 rounded-2xl p-6 space-y-4 shadow-xs">
                <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-black text-slate-900">
                                ⚡ Szybki Generator Dokumentów E2E do Bazy (0 zł · ~1 sek. · bez OCR)
                            </h2>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                14 scenariuszy z ustaloną Wyrocznią
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                            Tworzy 2 osobne budowy testowe (<code>[TEST] Alfa Szpital Dębica</code> i <code>[TEST] Beta Dom Kultury Tuchów</code>), wgrywa WZ, meldunki kierowców (w tym zakup <strong>DIRECT_KSEF „jak na paragon, bez WZ” +22 dni przed FV</strong>), kazus <strong>„Ogrodnika” (-10% + 2 ceny pacy 15/17 zł bez EAN)</strong>, blokadę <strong>+0,01 zł</strong>, anomalię <strong>-75%</strong> oraz <strong>interaktywną fakturę KSeF bez budowy dla Moniki (S14)</strong> — przepuszcza je przez prawdziwe silniki i pozwala od razu klikać jak Monika!
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5">
                            <span className="text-[11px] font-bold text-slate-600">Miesiąc:</span>
                            <input
                                type="month"
                                value={e2eMonth}
                                onChange={e => setE2eMonth(e.target.value)}
                                className="text-xs font-mono font-bold text-slate-900 outline-none"
                            />
                        </div>

                        <button
                            type="button"
                            disabled={seedingE2e || clearingE2e}
                            onClick={() => void handleRunE2eSeed('DETERMINISTIC')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-xs cursor-pointer transition"
                        >
                            {seedingE2eMode === 'DETERMINISTIC' ? '⏳ Generuję...' : '🚀 Pakiet bazowy (0 zł)'}
                        </button>

                        <button
                            type="button"
                            disabled={seedingE2e || clearingE2e}
                            onClick={() => void handleRunE2eSeed('AI_GEMINI')}
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-xs cursor-pointer transition"
                            title="Gemini 3.5 Flash generuje świeże, realistyczne polskie materiały, synonimy ERP i meldunki kierowców + uruchamia Arbitra AI"
                        >
                            {seedingE2eMode === 'AI_GEMINI'
                                ? '⏳ Gemini 3.5 Flash generuje...'
                                : '🤖 Generuj przez Gemini 3.5 Flash'}
                        </button>

                        {onJumpToSitesMap && e2eSummary && (
                            <button
                                type="button"
                                onClick={onJumpToSitesMap}
                                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                            >
                                🕸️ Otwórz na Mapie Powiązań →
                            </button>
                        )}

                        <button
                            type="button"
                            disabled={seedingE2e || clearingE2e}
                            onClick={() => void handleClearE2eSeed()}
                            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-bold cursor-pointer transition"
                            title="Usuwa wyłącznie rekordy wygenerowane przez ten generator (is_e2e_test_seed = true)"
                        >
                            {clearingE2e ? 'Czyszczenie...' : '🧹 Usuń dane testowe E2E'}
                        </button>
                    </div>
                </div>

                <input
                    type="text"
                    value={e2eCustomPrompt}
                    onChange={e => setE2eCustomPrompt(e.target.value)}
                    placeholder="Opcjonalne wytyczne dla Gemini 3.5 Flash (np. 'zrób zestaw pod dach i elewację, trudne skróty ERP na fakturach, potoczne meldunki z błędami')..."
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                />

                {e2eClearMessage && (
                    <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                        ✓ {e2eClearMessage}
                    </div>
                )}

                {e2eSummary && (
                    <div className="bg-white border border-emerald-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="font-bold text-slate-900">
                                Wynik Wyroczni dla pakietu <span className="font-mono">{e2eSummary.monthKey}</span>{' '}
                                ({e2eSummary.mode === 'AI_GEMINI' ? '🤖 Gemini 3.5 Flash' : '⚡ Bazowy'}):{' '}
                                <span className={e2eSummary.failedCount === 0 ? 'text-emerald-700 font-black' : 'text-rose-700 font-black'}>
                                    {e2eSummary.passedCount}/{e2eSummary.assertions.length} ZALICZONE
                                </span>
                                {e2eSummary.aiThemeSummary && (
                                    <span className="ml-2 font-normal text-slate-600">· {e2eSummary.aiThemeSummary}</span>
                                )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                                Wgrano do Firestore: {e2eSummary.createdCounts.sites} budowy · {e2eSummary.createdCounts.deliveries} WZ · {e2eSummary.createdCounts.invoices} FV · {e2eSummary.createdCounts.driverNotes} meld. · {e2eSummary.createdCounts.expenses} parag./napr. · {e2eSummary.createdCounts.orders} zam.
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/70 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                                        <th className="p-2.5">ID</th>
                                        <th className="p-2.5">Scenariusz</th>
                                        <th className="p-2.5">Oczekiwany wynik (Wyrocznia)</th>
                                        <th className="p-2.5">Rzeczywisty wynik w bazie</th>
                                        <th className="p-2.5 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {e2eSummary.assertions.map(a => (
                                        <tr key={a.id} className={a.passed ? 'hover:bg-slate-50/60' : 'bg-rose-50/60'}>
                                            <td className="p-2.5 font-mono font-black text-slate-800">{a.id}</td>
                                            <td className="p-2.5">
                                                <div className="font-bold text-slate-900">{a.title}</div>
                                                <div className="text-[10px] text-slate-500">{a.scenarioCategory}</div>
                                            </td>
                                            <td className="p-2.5 font-mono text-[11px] text-slate-700">{a.expected}</td>
                                            <td className="p-2.5 font-mono text-[11px] text-slate-900">{a.actual}</td>
                                            <td className="p-2.5 text-right whitespace-nowrap">
                                                {a.passed ? (
                                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                                        ✅ ZALICZONE
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                                                        ❌ BŁĄD
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="p-4 bg-indigo-50/70 border-t border-indigo-100 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-xs font-black text-indigo-950">
                                    👩 Przeklikaj teraz wgrany pakiet dokładnie tak jak Monika:
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {onJumpToInvoices && (
                                        <button
                                            type="button"
                                            onClick={onJumpToInvoices}
                                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition"
                                        >
                                            📄 1. Otwórz Faktury (S11, S14) →
                                        </button>
                                    )}
                                    {onJumpToDecisionMessenger && (
                                        <button
                                            type="button"
                                            onClick={onJumpToDecisionMessenger}
                                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition"
                                        >
                                            💬 2. Otwórz Messenger Decyzji (S7, S12, S13, S14) →
                                        </button>
                                    )}
                                    {onJumpToDriverNotes && (
                                        <button
                                            type="button"
                                            onClick={onJumpToDriverNotes}
                                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-indigo-200 text-indigo-900 text-[11px] font-bold cursor-pointer transition"
                                        >
                                            🎙️ 3. Meldunki Kierowców →
                                        </button>
                                    )}
                                    {onJumpToSitesMap && (
                                        <button
                                            type="button"
                                            onClick={onJumpToSitesMap}
                                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition"
                                        >
                                            🕸️ 4. Mapa Powiązań i Koszty (8568,00 zł) →
                                        </button>
                                    )}
                                </div>
                            </div>
                            <ol className="list-decimal list-inside text-[11px] text-slate-700 space-y-1">
                                <li>
                                    <strong>Test przypisania budowy KSeF (S14):</strong> Wejdź w <strong>Faktury</strong> lub <strong>💬 Messenger Decyzji</strong>, znajdź <code>FV/E2E/{e2eSummary.monthKey}/14-MONIKA-KSEF</code> (ma żółty znaczek <code>⚠️ Brak w opisie — wybierz budowę</code> i podpowiedź Arbitra o <code>WZ/E2E/1401</code>) → wybierz z listy <code>[TEST] Beta Dom Kultury Tuchów</code> → faktura <strong>natychmiast sama zepnie się na zielono (575,00 zł)</strong> ze znaczkiem <code>👩 Przypisała Monika</code>!
                                </li>
                                <li>
                                    <strong>Test „Ani grosza drożej” (S12) i anomalii -75% (S13):</strong> W zakładce <strong>💬 Messenger Decyzji</strong> kliknij <code>FV/E2E/{e2eSummary.monthKey}/12-GROSZ</code> (+0,01 zł/szt) oraz <code>13-ANOMALIA</code> (-75% na wkrętach) i przetestuj przyciski 1-kliknięcia (akceptacja różnicy lub wstrzymanie).
                                </li>
                                <li>
                                    <strong>Test kazusu „Ogrodnika” (S11) i zakupu bez WZ (S4):</strong> W zakładce <strong>Faktury</strong> kliknij <code>11-OGRODNIK</code> (zobaczysz automatycznie spięte obie pace 15/17 zł → 13,50/15,30 zł przy rabacie -10%) oraz <code>04-DIRECT</code> (zobaczysz spięty meldunek głosowy Marka Nowaka +22 dni bez WZ).
                                </li>
                            </ol>
                        </div>
                    </div>
                )}
            </div>

            {/* Nagłówek i konfiguracja testów */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">
                            Testy AI w izolowanym sandboxie
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">
                            Generuje syntetyczne dane (WZ, FV końcowe/bezpośrednie, paragony, opcjonalne notatki głosowe do zdjęć oraz walidację NIP/duplikatów) bez zapisu do produkcyjnych ksiąg. Wykonuje się w paczkach z zapisem postępu.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleLoadPresetPlan}
                            disabled={planning || isExecuting}
                            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
                        >
                            Wczytaj plan A–G
                        </button>
                        <label className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                            <span>Wczytaj plik (.md / .txt)</span>
                            <input
                                type="file"
                                accept=".md,.txt,text/markdown,text/plain"
                                onChange={handleFileUpload}
                                disabled={planning || isExecuting}
                                className="hidden"
                            />
                        </label>
                    </div>
                </div>

                {/* Wczytany plan i zlecenie w języku naturalnym */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">
                                Dodatkowe zlecenie w języku naturalnym
                            </span>
                            {planFilename && (
                                <span className="text-slate-500 font-mono">
                                    Plik: {planFilename} · {planText.length} zn.
                                </span>
                            )}
                        </div>
                        <textarea
                            rows={3}
                            value={customInstruction}
                            onChange={e => setCustomInstruction(e.target.value)}
                            disabled={planning || isExecuting}
                            placeholder="Np. Sprawdź przypadek: kierowca wysyła zdjęcie WZ z literówką w NIP nowego dostawcy i dopiskiem głosowym o naprawie koparki, a następnego dnia przychodzi duplikat tej WZ albo faktura z rabatem zbiorczym -8% na dole dokumentu..."
                            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                    </div>

                    <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <div className="text-xs space-y-1">
                            <div className="font-semibold text-slate-700">Zakres symulacji sandboxa</div>
                            <p className="text-slate-500">
                                Dokumenty photo-first, opcjonalne komentarze głosowe do zdjęć, walidacja NIP/WZ, 2. agent i kolejka Biura (Vertex AI).
                            </p>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Limit scenariuszy w kolejce
                            </label>
                            <select
                                value={maxCases}
                                onChange={e => setMaxCases(Number(e.target.value))}
                                disabled={planning || isExecuting}
                                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white font-mono tabular-nums"
                            >
                                <option value={5}>5 scenariuszy (szybki)</option>
                                <option value={12}>12 scenariuszy (standard)</option>
                                <option value={25}>25 scenariuszy (szeroki)</option>
                                <option value={45}>45 scenariuszy (pełny)</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Podgląd treści wczytanego planu jeśli załadowany */}
                {planText && (
                    <details className="border border-slate-200 rounded-xl px-4 py-2.5 bg-slate-50/70">
                        <summary className="text-xs font-semibold text-slate-700 cursor-pointer select-none">
                            Podgląd wczytanego planu testów ({planFilename || 'tekst'} · {planText.split('\n').length} linii)
                        </summary>
                        <pre className="mt-2 max-h-48 overflow-y-auto text-[11px] font-mono text-slate-600 whitespace-pre-wrap">
                            {planText.slice(0, 6000)}
                            {planText.length > 6000 ? '\n... (ucięto podgląd)' : ''}
                        </pre>
                    </details>
                )}

                {/* Przyciski akcji */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="text-xs text-slate-500">
                        Każdy test najpierw definiuje Wyrocznię (oczekiwany wynik), potem uruchamia prawdziwe silniki PESAM w pamięci.
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={createPlanOnly}
                            disabled={planning || isExecuting || (!planText.trim() && !customInstruction.trim())}
                            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-800 whitespace-nowrap"
                        >
                            {planning ? 'Planuję scenariusze...' : 'Przygotuj plan testów'}
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenStartConfirmation}
                            disabled={planning || isExecuting || (!planText.trim() && !customInstruction.trim())}
                            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                        >
                            Uruchom nowe testy
                        </button>
                    </div>
                </div>
            </div>

            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold">
                    {error}
                </div>
            )}

            {statusNotice && (
                <div className="bg-slate-50 border border-slate-200 text-slate-800 rounded-xl px-4 py-3 text-xs font-medium">
                    {statusNotice}
                </div>
            )}

            {/* Aktywna sesja testowa i wznawianie */}
            {activeRun && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-mono font-semibold text-slate-900">{activeRun.run_id}</span>
                                <span aria-hidden="true">·</span>
                                <span>Tekstowe nagrania i JSON</span>
                                <span aria-hidden="true">·</span>
                                <span>Status: {activeRun.status}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{activeRun.updated_at_warsaw}</span>
                            </div>
                            {activeRun.summary_note && (
                                <p className="text-xs text-slate-600">{activeRun.summary_note}</p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isExecuting ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        stopRequestedRef.current = true;
                                    }}
                                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap"
                                >
                                    Wstrzymaj po bieżącej paczce
                                </button>
                            ) : (
                                pendingInActive > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleOpenResumeConfirmation}
                                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
                                    >
                                        Wznów bez powtarzania ({pendingInActive} pozostało)
                                    </button>
                                )
                            )}
                        </div>
                    </div>

                    {/* Pasek postępu i statystyki */}
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                            <div className="flex flex-wrap items-center gap-4 text-slate-600">
                                <span>
                                    Wykonano: <strong className="text-slate-900">{doneInActive}/{activeRun.total_cases}</strong> ({progressPct}%)
                                </span>
                                <span>
                                    Zaliczone: <strong className="text-emerald-700">{activeRun.passed_count}</strong>
                                </span>
                                <span>
                                    Błędy: <strong className="text-rose-700">{activeRun.failed_count}</strong>
                                </span>
                                <span>
                                    Oczekujące: <strong className="text-slate-700">{pendingInActive}</strong>
                                </span>
                            </div>
                            {isExecuting && (
                                <span className="text-slate-700 font-semibold">
                                    Trwa wykonywanie paczki testów...
                                </span>
                            )}
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-slate-900 transition-all duration-300"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>

                    {/* Filtry wyników */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            {(
                                [
                                    { id: 'ALL', label: `Wszystkie (${activeRun.total_cases})` },
                                    { id: 'FAILED', label: `Błędy (${activeRun.failed_count})` },
                                    { id: 'PASSED', label: `Zaliczone (${activeRun.passed_count})` },
                                    { id: 'PENDING', label: `Oczekujące (${pendingInActive})` },
                                ] as const
                            ).map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setCaseFilter(tab.id)}
                                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${caseFilter === tab.id
                                            ? 'bg-white text-slate-900 shadow-sm'
                                            : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Lista przypadków testowych */}
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                        {filteredCases.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-slate-500">
                                Brak testów pasujących do wybranego filtra.
                            </div>
                        ) : (
                            filteredCases.map(tc => {
                                const isExpanded = expandedCaseId === tc.id;
                                const statusColor =
                                    tc.status === 'PASSED'
                                        ? 'text-emerald-700'
                                        : tc.status === 'FAILED'
                                            ? 'text-rose-700'
                                            : 'text-slate-500';
                                return (
                                    <div key={tc.id} className="bg-white">
                                        <button
                                            type="button"
                                            onClick={() => setExpandedCaseId(isExpanded ? null : tc.id)}
                                            className="w-full px-4 py-3 text-left hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <span className="font-mono font-bold text-slate-900">{tc.id}</span>
                                                    {tc.source_ref && (
                                                        <>
                                                            <span aria-hidden="true" className="text-slate-300">·</span>
                                                            <span className="font-mono text-slate-500">{tc.source_ref}</span>
                                                        </>
                                                    )}
                                                    <span aria-hidden="true" className="text-slate-300">·</span>
                                                    <span className="text-slate-500">{tc.category}</span>
                                                </div>
                                                <div className="text-xs font-semibold text-slate-900 truncate">
                                                    {tc.title}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3 shrink-0 text-xs font-mono tabular-nums">
                                                {typeof tc.duration_ms === 'number' && (
                                                    <span className="text-slate-400">{tc.duration_ms} ms</span>
                                                )}
                                                <span className={`font-bold ${statusColor}`}>
                                                    {STATUS_LABELS[tc.status]}
                                                </span>
                                                <span className="text-slate-400">{isExpanded ? '▲' : '▼'}</span>
                                            </div>
                                        </button>

                                        {isExpanded && (
                                            <div className="px-4 pb-4 pt-2 bg-slate-50/70 border-t border-slate-100 space-y-3 text-xs">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                    <div>
                                                        <div className="font-semibold text-slate-700 mb-1">Reguła biznesowa</div>
                                                        <p className="text-slate-600">{tc.business_rule}</p>
                                                    </div>
                                                    <div>
                                                        <div className="font-semibold text-slate-700 mb-1">Oczekiwany rezultat (Wyrocznia)</div>
                                                        <p className="text-slate-600">{tc.expected_outcome}</p>
                                                    </div>
                                                </div>

                                                {tc.audio_transcript && (
                                                    <div>
                                                        <div className="font-semibold text-slate-700 mb-1">
                                                            Wygenerowane tekstowe nagranie kierowcy
                                                        </div>
                                                        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                                                            &ldquo;{tc.audio_transcript}&rdquo;
                                                        </div>
                                                    </div>
                                                )}

                                                {tc.ai_verdict && (
                                                    <div>
                                                        <div className="font-semibold text-slate-700 mb-1">Werdykt Sędziego AI</div>
                                                        <div
                                                            className={`border rounded-lg px-3 py-2 ${tc.ai_verdict.passed
                                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                                                    : 'bg-rose-50 border-rose-200 text-rose-900'
                                                                }`}
                                                        >
                                                            {tc.ai_verdict.reason}
                                                        </div>
                                                    </div>
                                                )}

                                                {tc.invariant_checks && tc.invariant_checks.length > 0 && (
                                                    <div>
                                                        <div className="font-semibold text-slate-700 mb-1">
                                                            Twarde sprawdzenia w kodzie ({tc.invariant_checks.length})
                                                        </div>
                                                        <div className="space-y-1">
                                                            {tc.invariant_checks.map((inv, idx) => (
                                                                <div
                                                                    key={`${inv.name}-${idx}`}
                                                                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 font-mono text-[11px]"
                                                                >
                                                                    <span className={inv.passed ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                                                                        {inv.passed ? 'OK' : 'FAIL'} · {inv.name}
                                                                    </span>
                                                                    <span className="text-slate-600">{inv.detail}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {(tc.generated_input_summary || tc.engine_output_summary) && (
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                        {tc.generated_input_summary && (
                                                            <div>
                                                                <div className="font-semibold text-slate-700 mb-1">Wejście sandboxa (JSON)</div>
                                                                <pre className="bg-white border border-slate-200 rounded-lg p-2.5 text-[11px] font-mono text-slate-600 overflow-x-auto max-h-56">
                                                                    {JSON.stringify(tc.generated_input_summary, null, 2)}
                                                                </pre>
                                                            </div>
                                                        )}
                                                        {tc.engine_output_summary && (
                                                            <div>
                                                                <div className="font-semibold text-slate-700 mb-1">Surowy wynik silnika PESAM</div>
                                                                <pre className="bg-white border border-slate-200 rounded-lg p-2.5 text-[11px] font-mono text-slate-600 overflow-x-auto max-h-56">
                                                                    {JSON.stringify(tc.engine_output_summary, null, 2)}
                                                                </pre>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {tc.error && (
                                                    <div className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-rose-800 font-mono text-[11px]">
                                                        {tc.error}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            {/* Historia sesji testowych */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                        Historia sesji testowych ({runsHistory.length})
                    </h3>
                    {loadingHistory && <span className="text-xs text-slate-400">Ładowanie...</span>}
                </div>

                {runsHistory.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                        Brak zapisanych sesji testowych. Wczytaj plan lub wpisz zlecenie powyżej, aby utworzyć pierwszą sesję.
                    </div>
                ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                        {runsHistory.map(r => {
                            const isSelected = activeRun?.run_id === r.run_id;
                            return (
                                <div
                                    key={r.run_id}
                                    className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${isSelected ? 'bg-slate-50' : 'bg-white'
                                        }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleSelectRun(r.run_id)}
                                        className="text-left flex-1 min-w-0"
                                    >
                                        <div className="flex flex-wrap items-center gap-2 text-slate-600">
                                            <span className="font-mono font-bold text-slate-900">{r.run_id}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>{r.plan_filename || 'Zlecenie własne'}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-mono tabular-nums">
                                                {r.passed_count} OK / {r.failed_count} FAIL / {r.total_cases} razem
                                            </span>
                                            <span aria-hidden="true">·</span>
                                            <span className="text-slate-400 font-mono">{r.updated_at_warsaw}</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteRun(r.run_id)}
                                        disabled={isExecuting}
                                        className="px-2.5 py-1 rounded text-xs font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-40 whitespace-nowrap"
                                    >
                                        Usuń
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal podwójnego potwierdzenia uruchomienia testów */}
            {confirmDialog && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
                    <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
                        <h3 className="text-base font-bold text-slate-900">
                            Czy na pewno uruchomić testy AI?
                        </h3>
                        <div className="space-y-2 text-xs text-slate-600">
                            {confirmDialog.mode === 'NEW_AND_RUN' ? (
                                <p>
                                    Model zaplanuje do <strong className="text-slate-900">{confirmDialog.pendingCount}</strong> scenariuszy i uruchomi je w paczkach z zapisem postępu po każdym teście.
                                </p>
                            ) : (
                                <p>
                                    Zostanie wznowione <strong className="text-slate-900">{confirmDialog.pendingCount}</strong> pozostałych testów. Już wykonane ({confirmDialog.doneCount}) zostaną pominięte bez powtarzania.
                                </p>
                            )}
                            <p>
                                Wszystkie operacje wykonują się w izolowanym sandboxie w pamięci — prawdziwe faktury, WZ i Czarna Skrzynka nie zostaną zmodyfikowane.
                            </p>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setConfirmDialog(null)}
                                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
                            >
                                Anuluj
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmExecution}
                                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
                            >
                                Tak, uruchom testy
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
