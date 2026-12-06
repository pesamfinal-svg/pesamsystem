// src/types/biuro/aiTestRunner.types.ts
//
// Kontrakt dla zakładki "Testy AI" w module Biuro:
// - Izolowane sesje testowe w Firestore (`biuro_test_runs/{runId}`)
// - Wykonywanie w paczkach z checkpointami (brak powtarzania wykonanych testów po przerwaniu)
// - Kontrakt "Wyroczni" (najpierw reguła biznesowa i oczekiwany wynik, potem brudne dane i weryfikacja)

export type AiTestCaseCategory =
    | 'WZ_RECONCILIATION'
    | 'DIRECT_INVOICE'
    | 'RECEIPTS_LEDGER'
    | 'MONTH_CLOSING'
    | 'UNITS_PRICES_OCR'
    | 'DRIVER_AUDIO'
    | 'BLACKBOX_AUDIT'
    | 'CONTRACTOR_AND_GATE'
    | 'CUSTOM';

export type AiTestCaseStatus = 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED' | 'SKIPPED';

export type AiTestRunStatus = 'PLANNED' | 'RUNNING' | 'PAUSED_TIME_LIMIT' | 'COMPLETED' | 'FAILED';

export type AiTestAudioMode = 'TEXT_ONLY' | 'TTS_AUDIO';

export interface AiTestInvariantCheck {
    name: string;
    passed: boolean;
    detail: string;
}

export interface AiTestVerdict {
    passed: boolean;
    reason: string;
}

export interface AiTestPlannedCase {
    id: string;
    title: string;
    category: AiTestCaseCategory;
    source_ref?: string | null;
    business_rule: string;
    expected_outcome: string;
    needs_driver_audio?: boolean;
    status: AiTestCaseStatus;
    duration_ms?: number;
    executed_at_warsaw?: string | null;
    invariant_checks?: AiTestInvariantCheck[];
    ai_verdict?: AiTestVerdict | null;
    generated_input_summary?: Record<string, unknown> | null;
    engine_output_summary?: Record<string, unknown> | null;
    audio_transcript?: string | null;
    audio_bytes_len?: number | null;
    error?: string | null;
}

export interface AiTestRunRecord {
    run_id: string;
    created_at_warsaw: string;
    updated_at_warsaw: string;
    status: AiTestRunStatus;
    audio_mode: AiTestAudioMode;
    plan_filename?: string | null;
    custom_instruction: string;
    total_cases: number;
    passed_count: number;
    failed_count: number;
    skipped_count: number;
    cursor_index: number;
    cases: AiTestPlannedCase[];
    last_chunk_reason?: 'COMPLETED' | 'TIME_BUDGET_REACHED' | 'BATCH_LIMIT_REACHED' | 'ERROR' | null;
    summary_note?: string | null;
}

export interface AiTestRunSummary {
    run_id: string;
    created_at_warsaw: string;
    updated_at_warsaw: string;
    status: AiTestRunStatus;
    audio_mode: AiTestAudioMode;
    plan_filename?: string | null;
    custom_instruction: string;
    total_cases: number;
    passed_count: number;
    failed_count: number;
    skipped_count: number;
}
