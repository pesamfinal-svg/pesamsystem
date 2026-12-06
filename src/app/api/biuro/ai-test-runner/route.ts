// src/app/api/biuro/ai-test-runner/route.ts
//
// Endpoint zakładki "Testy" (Biuro):
// - GET ?preset=antigravity_testy -> wczytuje gotowy plan testów A-G z dysku
// - GET ?runId=... -> pobiera pełny stan sesji testowej
// - GET -> lista ostatnich sesji testowych z `biuro_test_runs`
// - POST { action: 'plan', ... } -> tworzy kolejkę testów z Wyrocznią i zapisuje w `biuro_test_runs`
// - POST { action: 'run_chunk', run_id } -> wykonuje paczkę PENDING testów w budżecie czasu (bez powtórek)
// - POST { action: 'pause', run_id } -> oznacza sesję jako wstrzymaną na checkpoincie
// - DELETE ?runId=... -> usuwa historię sesji testowej z `biuro_test_runs`

import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import { adminDb } from '@/lib/firebase/admin';
import { getNowWarsawTimestamp } from '@/lib/biuro/date-utils';
import { executeAiTestChunk, planAiTestRun } from '@/lib/biuro/ai-test-runner';
import type {
    AiTestAudioMode,
    AiTestRunRecord,
    AiTestRunSummary,
} from '@/types/biuro/aiTestRunner.types';

export const runtime = 'nodejs';
export const maxDuration = 60;

const COLLECTION = 'biuro_test_runs';

function toSummary(run: AiTestRunRecord): AiTestRunSummary {
    return {
        run_id: run.run_id,
        created_at_warsaw: run.created_at_warsaw,
        updated_at_warsaw: run.updated_at_warsaw,
        status: run.status,
        audio_mode: run.audio_mode,
        plan_filename: run.plan_filename ?? null,
        custom_instruction: run.custom_instruction,
        total_cases: run.total_cases,
        passed_count: run.passed_count,
        failed_count: run.failed_count,
        skipped_count: run.skipped_count,
    };
}

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const preset = searchParams.get('preset');
        if (preset === 'antigravity_testy') {
            const filePath = path.join(process.cwd(), 'antigravity_testy.md');
            try {
                const content = await fs.readFile(filePath, 'utf8');
                return NextResponse.json({
                    success: true,
                    filename: 'antigravity_testy.md',
                    content,
                });
            } catch {
                return NextResponse.json(
                    { success: false, error: 'Nie znaleziono pliku antigravity_testy.md w katalogu projektu.' },
                    { status: 404 }
                );
            }
        }

        const runId = searchParams.get('runId')?.trim();
        if (runId) {
            const snap = await adminDb.collection(COLLECTION).doc(runId).get();
            if (!snap.exists) {
                return NextResponse.json(
                    { success: false, error: `Nie znaleziono sesji testowej ${runId}.` },
                    { status: 404 }
                );
            }
            return NextResponse.json({
                success: true,
                run: snap.data() as AiTestRunRecord,
            });
        }

        const listSnap = await adminDb
            .collection(COLLECTION)
            .orderBy('updated_at_warsaw', 'desc')
            .limit(20)
            .get();

        const runs: AiTestRunSummary[] = listSnap.docs.map(doc =>
            toSummary(doc.data() as AiTestRunRecord)
        );

        return NextResponse.json({
            success: true,
            runs,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Błąd odczytu testów AI.';
        return NextResponse.json({ success: false, error: message }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const action = String(body.action || '').trim();

        if (action === 'plan') {
            const planText = typeof body.plan_text === 'string' ? body.plan_text : '';
            const planFilename =
                typeof body.plan_filename === 'string' && body.plan_filename.trim()
                    ? body.plan_filename.trim()
                    : null;
            const customInstruction =
                typeof body.custom_instruction === 'string' ? body.custom_instruction : '';
            const audioMode: AiTestAudioMode = 'TEXT_ONLY';
            const maxCases =
                typeof body.max_cases === 'number' && Number.isFinite(body.max_cases)
                    ? body.max_cases
                    : undefined;

            const run = await planAiTestRun({
                planText,
                planFilename,
                customInstruction,
                audioMode,
                maxCases,
            });

            await adminDb.collection(COLLECTION).doc(run.run_id).set(run);

            return NextResponse.json({
                success: true,
                run,
            });
        }

        if (action === 'run_chunk') {
            const runId = String(body.run_id || '').trim();
            if (!runId) {
                return NextResponse.json(
                    { success: false, error: 'Wymagany parametr run_id.' },
                    { status: 400 }
                );
            }

            const ref = adminDb.collection(COLLECTION).doc(runId);
            const snap = await ref.get();
            if (!snap.exists) {
                return NextResponse.json(
                    { success: false, error: `Nie znaleziono sesji testowej ${runId}.` },
                    { status: 404 }
                );
            }

            const currentRun = snap.data() as AiTestRunRecord;
            const pendingLeft = currentRun.cases.filter(c => c.status === 'PENDING').length;

            if (pendingLeft === 0) {
                const completedRun: AiTestRunRecord = {
                    ...currentRun,
                    status: 'COMPLETED',
                    last_chunk_reason: 'COMPLETED',
                };
                if (currentRun.status !== 'COMPLETED') {
                    await ref.set(completedRun);
                }
                return NextResponse.json({
                    success: true,
                    run: completedRun,
                    processed_in_chunk: 0,
                    has_more: false,
                });
            }

            await ref.update({
                status: 'RUNNING',
                updated_at_warsaw: getNowWarsawTimestamp(),
            });

            const timeBudgetMs =
                typeof body.time_budget_ms === 'number' ? body.time_budget_ms : undefined;
            const maxBatchSize =
                typeof body.max_batch_size === 'number' ? body.max_batch_size : undefined;

            const { updatedRun, processedInChunk, hasMore } = await executeAiTestChunk({
                run: currentRun,
                timeBudgetMs,
                maxBatchSize,
            });

            await ref.set(updatedRun);

            return NextResponse.json({
                success: true,
                run: updatedRun,
                processed_in_chunk: processedInChunk,
                has_more: hasMore,
            });
        }

        if (action === 'pause') {
            const runId = String(body.run_id || '').trim();
            if (!runId) {
                return NextResponse.json(
                    { success: false, error: 'Wymagany parametr run_id.' },
                    { status: 400 }
                );
            }
            const ref = adminDb.collection(COLLECTION).doc(runId);
            const snap = await ref.get();
            if (!snap.exists) {
                return NextResponse.json(
                    { success: false, error: `Nie znaleziono sesji ${runId}.` },
                    { status: 404 }
                );
            }
            const run = snap.data() as AiTestRunRecord;
            const hasPending = run.cases.some(c => c.status === 'PENDING');
            const updated: AiTestRunRecord = {
                ...run,
                status: hasPending ? 'PAUSED_TIME_LIMIT' : 'COMPLETED',
                updated_at_warsaw: getNowWarsawTimestamp(),
            };
            await ref.set(updated);
            return NextResponse.json({ success: true, run: updated });
        }

        return NextResponse.json(
            { success: false, error: `Nieznana akcja: ${action}` },
            { status: 400 }
        );
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Błąd wykonania testu AI.';
        return NextResponse.json({ success: false, error: message }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const runId = searchParams.get('runId')?.trim();
        if (!runId) {
            return NextResponse.json(
                { success: false, error: 'Wymagany parametr runId.' },
                { status: 400 }
            );
        }
        await adminDb.collection(COLLECTION).doc(runId).delete();
        return NextResponse.json({ success: true, deleted_run_id: runId });
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Błąd usuwania sesji testowej.';
        return NextResponse.json({ success: false, error: message }, { status: 500 });
    }
}
