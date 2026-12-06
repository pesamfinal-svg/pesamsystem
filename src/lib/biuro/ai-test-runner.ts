// src/lib/biuro/ai-test-runner.ts
//
// Izolowany silnik testów wspomaganych przez AI dla modułu Biuro (Vertex AI):
// - Planer zamienia wgrany plan (.md/.txt) i/lub polecenie w języku naturalnym na kolejkę testów z Wyrocznią.
// - Wykonawca działa w paczkach ograniczonych budżetem czasu (checkpoint w Firestore, bez powtarzania wykonanych testów).
// - Generuje brudne dane wejściowe (WZ, FV KSeF, paragony oraz tekstowe nagrania/meldunki kierowców),
//   uruchamia PRAWDZIWE funkcje produkcyjne z `src/lib/biuro/` w izolowanym sandboxie w pamięci,
//   sprawdza twarde niezmienniki księgowe i porównuje wynik z kontraktem Wyroczni.

import { GoogleGenAI, Type } from '@google/genai';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import {
    businessDaysDiff,
    getNowWarsawTimestamp,
    getTodayWarsaw,
    getYearMonth,
    resolveInvoiceBillingMonth,
    resolveRelativePolishDate,
} from '@/lib/biuro/date-utils';
import {
    KSeFReconciler,
    type DriverNoteCandidate,
    type KSeFInvoiceInput,
} from '@/lib/biuro/normalization/ksef-reconciler';
import {
    classifyDriverNoteAging,
    findBestDriverNoteForWz,
    isCalendarDateInWindow,
} from '@/lib/biuro/normalization/driver-note-matcher';
import { DualUnitEngine } from '@/lib/biuro/normalization/dual-unit.engine';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { matchSiteFromHint, type SiteRecord } from '@/lib/biuro/site-matcher';
import {
    buildSiteCostExportRows,
    calculateSiteBiuroCostLedger,
    getDeliveryRemainingNet,
    parsePolishCurrencyAmount,
    summarizeSiteExpenses,
} from '@/lib/biuro/site-cost-ledger';
import { buildMonthCloseChecklist, evaluatePostCloseImpact } from '@/lib/biuro/month-closing';
import { buildBlackboxEventRecord, filterBlackboxEvents } from '@/lib/biuro/blackbox-ledger';
import { runDeterministicFinalAuditPhaseA } from '@/lib/biuro/final-audit.agent';
import {
    checkWzHardSanity,
    cleanNip,
    doesWzMatchKnownSkeletons,
    extractWzSkeleton,
    normalizeVendorNameForCompare,
    validatePolishNip,
} from '@/lib/biuro/contractor-memory';
import { evaluateSecondPassTriggers } from '@/lib/biuro/second-pass-verifier';
import { resolveDocKindFromModes } from '@/lib/biuro/ingestion-gate';
import { GatekeeperAgent } from '@/lib/biuro/ingestion/gatekeeper.agent';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
    BiuroUploadMode,
    DriverSubmissionMode,
    RecoveryQueueReason,
    RecoveryVendorCheck,
} from '@/types/biuro/recoveryQueue.types';
import { DEFAULT_BIURO_MATCHING_POLICY, type BiuroMatchingPolicy } from '@/types/biuro/matchingPolicy.types';
import type { ReconciledDelivery, ReconciledItem } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { BlackboxEventRecord } from '@/types/biuro/blackbox.types';
import type {
    AiTestAudioMode,
    AiTestCaseCategory,
    AiTestInvariantCheck,
    AiTestPlannedCase,
    AiTestRunRecord,
    AiTestVerdict,
} from '@/types/biuro/aiTestRunner.types';

const ai = new GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});

const PLANNER_MODEL = 'gemini-2.5-flash';
const JUDGE_MODEL = 'gemini-2.5-flash';

const VALID_CATEGORIES = new Set<AiTestCaseCategory>([
    'WZ_RECONCILIATION',
    'DIRECT_INVOICE',
    'RECEIPTS_LEDGER',
    'MONTH_CLOSING',
    'UNITS_PRICES_OCR',
    'DRIVER_AUDIO',
    'BLACKBOX_AUDIT',
    'CONTRACTOR_AND_GATE',
    'CUSTOM',
]);

function sanitizeCategory(raw: unknown): AiTestCaseCategory {
    const val = String(raw || 'CUSTOM').toUpperCase() as AiTestCaseCategory;
    return VALID_CATEGORIES.has(val) ? val : 'CUSTOM';
}

interface SyntheticDeliverySeed {
    id: string;
    wz_number: string;
    document_date: string;
    created_at?: string;
    vendor_nip: string;
    vendor_name: string;
    site_id?: string | null;
    site_name?: string;
    raw_site_hint?: string | null;
    site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
    billing_status?: 'OPEN' | 'PARTIALLY_BILLED' | 'FULLY_BILLED';
    ksef_matched_invoice_no?: string | null;
    ksef_matched_invoice_nos?: string[];
    driver_site_conflict?: boolean;
    items: Array<{
        name: string;
        quantity: number;
        unit: string;
        unit_price_net: number;
        vat_rate?: number;
        billed_raw_qty?: number;
    }>;
}

interface SyntheticInvoiceSeed {
    invoice_number: string;
    invoice_date: string;
    delivery_date?: string | null;
    vendor_nip: string;
    vendor_name: string;
    buyer_nip?: string | null;
    target_site_hint?: string | null;
    site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
    site_candidate_ids?: string[];
    referenced_wz_numbers?: string[];
    is_correction?: boolean;
    corrected_invoice_number?: string | null;
    items: Array<{
        name: string;
        quantity: number;
        unit: string;
        unit_price_net: number;
        vat_rate?: number;
    }>;
}

interface SyntheticDriverNoteSeed {
    id: string;
    event_date?: string;
    created_at_iso?: string;
    driver_name?: string;
    vendor_hint?: string | null;
    vendor_nip_hint?: string | null;
    site_hint?: string | null;
    site_id?: string | null;
    purchase_mode?: 'DIRECT_KSEF' | 'WZ_DELIVERY';
    wz_ref?: string;
    declared_line_count?: number | null;
    raw_text: string;
    matched_document_no?: string | null;
    items?: Array<{ name: string; quantity?: number | null; unit?: string | null }>;
}

interface SyntheticExpenseSeed {
    id: string;
    siteId: string;
    siteName: string;
    title: string;
    amount: number;
    amount_raw_text?: string | null;
    date: string;
    approval_status?: 'PENDING_CONSERVATOR' | 'APPROVED' | 'REJECTED';
    source_type?: 'PARAGON' | 'WZ_REPAIR' | 'FV_REPAIR' | 'KSEF_VOICE_REPAIR' | 'MANUAL';
    linked_doc_no?: string | null;
    vendor_name?: string | null;
}

interface SyntheticGateTestSeed {
    driver_submission_mode?: DriverSubmissionMode | null;
    biuro_upload_mode?: BiuroUploadMode | null;
    doc_type?: 'WZ' | 'FAKTURA' | 'FAKTURA_KORYGUJACA' | 'NOTATKA_KIEROWCY' | 'NIEZNANY';
    doc_number?: string | null;
    issue_date?: string | null;
    seller_name?: string | null;
    seller_nip?: string | null;
    target_site_hint?: string | null;
    resolved_site_id?: string | null;
    invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'UNKNOWN';
    declared_total_net?: number | null;
    items?: Array<{
        name: string;
        quantity: number;
        unit: string;
        unit_price_net?: number | null;
        total_net?: number | null;
    }>;
    verified_vendors?: Array<{
        nip: string;
        canonical_name: string;
        aliases?: string[];
        wz_skeletons?: string[];
    }>;
    existing_docs?: Array<{
        vendor_nip: string;
        document_number: string;
        doc_kind: 'WZ' | 'FAKTURA_BEZ_WZ' | 'FAKTURA_KONCOWA' | 'PARAGON';
    }>;
}

interface SyntheticScenarioPayload {
    harness:
    | 'RECONCILE_INVOICE'
    | 'SITE_COST_LEDGER'
    | 'MONTH_CLOSING'
    | 'UNITS_MATH'
    | 'BLACKBOX_AUDIT'
    | 'DRIVER_NOTE_WZ_MATCH'
    | 'CONTRACTOR_AND_GATE';
    sites: Array<{ id: string; name: string; location?: string }>;
    deliveries: SyntheticDeliverySeed[];
    invoice?: SyntheticInvoiceSeed | null;
    driver_notes: SyntheticDriverNoteSeed[];
    site_expenses: SyntheticExpenseSeed[];
    closed_months: string[];
    target_month_key?: string;
    target_site_id?: string;
    driver_utterance?: string | null;
    utterance_base_date?: string | null;
    policy_overrides?: {
        max_price_variance_pct?: number;
        auto_approve_discounts?: boolean;
        expected_buyer_nip?: string;
        driver_note_date_window_days?: number;
    };
    unit_conversion_test?: {
        raw_name: string;
        quantity: number;
        raw_unit: string;
        unit_price_net: number;
        multiplier?: number;
    };
    gate_test?: SyntheticGateTestSeed | null;
    oracle_assertions: {
        expected_overall_status?: string | null;
        expected_alert_codes?: string[];
        forbidden_alert_codes?: string[];
        expected_requires_hitl?: boolean | null;
        expected_billing_month?: string | null;
        expected_matched_wz_count?: number | null;
        expected_ready_to_close?: boolean | null;
        expected_post_close_adjustment?: boolean | null;
        expected_driver_note_matched?: boolean | null;
        expected_site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED' | null;
        expected_nip_valid?: boolean | null;
        expected_wz_sanity_ok?: boolean | null;
        expected_wz_skeleton_matches?: boolean | null;
        expected_second_pass_triggered?: boolean | null;
        expected_duplicate_detected?: boolean | null;
        expected_new_vendor?: boolean | null;
        expected_resolved_doc_kind?: string | null;
        expected_should_queue?: boolean | null;
    };
}

function buildReconciledDelivery(seed: SyntheticDeliverySeed): ReconciledDelivery {
    const items: ReconciledItem[] = (seed.items || []).map((it, idx) => {
        const qty = Number(it.quantity || 0);
        const price = Number(it.unit_price_net || 0);
        const total = DeterministicMathEngine.roundCurrency(qty * price);
        const billed = typeof it.billed_raw_qty === 'number' ? Math.max(0, it.billed_raw_qty) : 0;
        const remaining = Math.max(0, DeterministicMathEngine.roundUnits(qty - billed));
        return {
            lp: idx + 1,
            canonical_id: `MAT-TEST-${idx + 1}`,
            raw: {
                name: it.name,
                quantity: qty,
                unit: it.unit || 'szt',
                unit_price_net: price,
                total_net: total,
                vat_rate: it.vat_rate ?? 23,
            },
            normalized: {
                standard_name: it.name,
                quantity: qty,
                unit: 'szt',
                unit_price_net: price,
                total_net: total,
            },
            conversion: {
                multiplier: 1,
                formula: '1:1',
                source: 'DEFAULT_1TO1',
                confidence: 1,
            },
            billed_quantity: billed,
            remaining_quantity: remaining,
            billed_raw_qty: billed,
            billed_norm_qty: 0,
            invoice_allocations:
                billed > 0 && seed.ksef_matched_invoice_no
                    ? [
                        {
                            invoice_number: seed.ksef_matched_invoice_no,
                            quantity: billed,
                            match_track: 'RAW',
                            allocated_at: `${seed.document_date}T12:00:00Z`,
                        },
                    ]
                    : [],
        };
    });

    const totalNet = DeterministicMathEngine.roundCurrency(
        items.reduce((sum, it) => sum + it.raw.total_net, 0)
    );
    const totalVat = DeterministicMathEngine.roundCurrency(totalNet * 0.23);
    const billingStatus = seed.billing_status || 'OPEN';

    return {
        reconciliation_id: seed.id || `REC-TEST-${seed.wz_number.replace(/[^A-Z0-9]/gi, '')}`,
        metadata: {
            created_at: seed.created_at || `${seed.document_date}T10:00:00Z`,
            status: seed.driver_site_conflict ? 'PENDING_HITL_VOICE' : 'AUTO_RECONCILED',
            confidence_score: 0.95,
            source_wz_id: seed.wz_number,
            source_type: 'TEST_SANDBOX',
            document_category: 'MATERIAL_PURCHASE',
            document_date: seed.document_date,
        },
        parties: {
            vendor: {
                nip: (seed.vendor_nip || '').replace(/\D/g, ''),
                name: seed.vendor_name || 'Dostawca Testowy',
            },
            buyer: {
                nip: '8720004013',
                name: 'PESAM SP. Z O.O.',
            },
            target_site: seed.site_name || (seed.site_id ? seed.site_id : 'NIE PRZYPISANO'),
            target_site_id: seed.site_id ?? null,
            raw_site_hint: seed.raw_site_hint ?? seed.site_name ?? null,
            site_match_status: seed.site_match_status || (seed.site_id ? 'MATCHED' : 'UNMATCHED'),
            ...(seed.driver_site_conflict
                ? {
                    site_conflict: {
                        driver_site_id: seed.site_id || 'SITE_B',
                        driver_site_name: seed.site_name || 'Budowa B',
                        doc_site_id: 'SITE_CONFLICT_DOC',
                        doc_site_name: seed.raw_site_hint || 'Budowa A',
                        doc_raw_hint: seed.raw_site_hint || 'Budowa A',
                    },
                }
                : {}),
        },
        driver_audit: {
            verification_method: 'NONE',
            is_physically_confirmed: true,
        },
        items,
        financial_summary: {
            total_net_wz: totalNet,
            total_vat_wz: totalVat,
            total_gross_wz: DeterministicMathEngine.roundCurrency(totalNet + totalVat),
            ksef_matched_invoice_no: seed.ksef_matched_invoice_no ?? null,
            ksef_matched_invoice_nos:
                seed.ksef_matched_invoice_nos ||
                (seed.ksef_matched_invoice_no ? [seed.ksef_matched_invoice_no] : []),
            billing_status: billingStatus,
            budget_status: 'PENDING_MATCH',
        },
    };
}

function buildInvoiceInput(seed: SyntheticInvoiceSeed): KSeFInvoiceInput {
    const items = (seed.items || []).map(it => {
        const qty = Number(it.quantity || 0);
        const price = Number(it.unit_price_net || 0);
        const total = DeterministicMathEngine.roundCurrency(qty * price);
        return {
            name: it.name,
            quantity: qty,
            unit: it.unit || 'szt',
            unit_price_net: price,
            total_net: total,
            vat_rate: it.vat_rate ?? 23,
        };
    });
    const totalNet = DeterministicMathEngine.roundCurrency(
        items.reduce((sum, it) => sum + it.total_net, 0)
    );
    return {
        invoice_number: seed.invoice_number,
        invoice_date: seed.invoice_date,
        delivery_date: seed.delivery_date ?? null,
        vendor_nip: (seed.vendor_nip || '').replace(/\D/g, ''),
        vendor_name: seed.vendor_name,
        buyer_nip: seed.buyer_nip ?? '8720004013',
        target_site_hint: seed.target_site_hint ?? null,
        site_match_status: seed.site_match_status,
        site_candidate_ids: seed.site_candidate_ids,
        referenced_wz_numbers: seed.referenced_wz_numbers,
        is_correction: seed.is_correction,
        corrected_invoice_number: seed.corrected_invoice_number ?? null,
        items,
        total_net: totalNet,
    };
}

/**
 * Planuje zestaw testów na podstawie wgranego pliku planu i/lub polecenia w języku naturalnym.
 */
export async function planAiTestRun(params: {
    planText?: string;
    planFilename?: string | null;
    customInstruction: string;
    audioMode?: AiTestAudioMode;
    maxCases?: number;
}): Promise<AiTestRunRecord> {
    const nowWarsaw = getNowWarsawTimestamp();
    const runId = `TRUN-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

    const planSnippet = (params.planText || '').trim().slice(0, 24000);
    const customInstruction = (params.customInstruction || '').trim();
    const cap = Math.min(60, Math.max(1, params.maxCases || (planSnippet ? 30 : 12)));

    if (!planSnippet && !customInstruction) {
        throw new Error('Wczytaj plan testów (.md/.txt) lub wpisz zlecenie w języku naturalnym.');
    }

    const prompt = `Jesteś Głównym Architektem QA systemu księgowo-logistycznego PESAM 3.0.
Zamień poniższy plan testów i/lub polecenie użytkownika na listę konkretnych, niezależnych przypadków testowych (maksymalnie ${cap} pozycji).

ARCHITEKTURA OBOWIĄZUJĄCA (PHOTO-FIRST + BRAMKA BIURA):
- Aplikacja Kierowcy jest ściśle PHOTO-FIRST (tryby: WZ, Zakup bez WZ, Paragon). Kierowca NIE tworzy dokumentów WZ/KSeF samym głosem bez zdjęcia i nie wgrywa faktur końcowych.
- Nagranie głosowe kierowcy (\`needs_driver_audio: true\`) jest WYŁĄCZNIE opcjonalną notatką/dopiskiem do zdjęcia dokumentu (np. naprawa maszyny, numer dokumentu lub data relatywna "wczoraj").
- Pamięć kontrahentów sprawdza sumę kontrolną NIP + aliasy nazwy; zmienny numer WZ ma tylko filtry OCR i wielowzorcowe szkielety (tolerancja zmiany programu hurtowni / końcówki budowy).
- Anomalie (błędny NIP, zły numer WZ, brak pól, rozbieżność >1.5%, nowy kontrahent, duplikat NIP+numer, niejasna usługa/materiał) trafiają do kolejki Biura bez nadpisywania ksiąg.
- Biuro używa jawnego przełącznika: Faktura końcowa (rozliczająca WZ) vs Dokument bezpośredni (WZ / Paragon / Faktura bez WZ).

PLIK PLANU: ${params.planFilename || '(brak pliku — tylko polecenie użytkownika)'}

POLECENIE UŻYTKOWNIKA:
${customInstruction || '(brak dodatkowych uwag — trzymaj się wgranego planu)'}

TREŚĆ PLANU TESTÓW:
${planSnippet || '(brak pliku planu — wygeneruj komplet scenariuszy pokrywających polecenie użytkownika)'}

ZASADY PLANOWANIA (ZASADA WYROCZNI):
1. Dla KAŻDEGO testu najpierw zdefiniuj twardą regułę biznesową (\`business_rule\`) i konkretny oczekiwany rezultat (\`expected_outcome\`), np. status faktury, wymagane alerty, brak dopasowania obcego NIP, trafienie do kolejki Biura przy duplikacie/nowym NIP, poprawną sumę kosztów lub datę.
2. Kategorie (\`category\`): WZ_RECONCILIATION | DIRECT_INVOICE | RECEIPTS_LEDGER | MONTH_CLOSING | UNITS_PRICES_OCR | DRIVER_AUDIO | BLACKBOX_AUDIT | CONTRACTOR_AND_GATE | CUSTOM.
3. Jeśli test dotyczy opcjonalnego dopisku głosowego do zdjęcia, dat względnych ("wczoraj brałem z WZ...") lub zgłoszenia naprawy przy WZ/FV, ustaw \`needs_driver_audio: true\`. Nigdy nie planuj zakupu wyłącznie głosowego bez zdjęcia dokumentu.
4. Jeśli w planie było dużo scenariuszy, wybierz najbardziej krytyczne i reprezentatywne (do ${cap} sztuk), zachowując oryginalne ID w \`source_ref\` (np. "A5", "B3", "C10", "G2").`;

    const response = await generateContentWithRetry(
        ai,
        {
            model: PLANNER_MODEL,
            contents: prompt,
            config: {
                temperature: 0.1,
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        summary_note: { type: Type.STRING },
                        cases: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    source_ref: { type: Type.STRING },
                                    title: { type: Type.STRING },
                                    category: { type: Type.STRING },
                                    business_rule: { type: Type.STRING },
                                    expected_outcome: { type: Type.STRING },
                                    needs_driver_audio: { type: Type.BOOLEAN },
                                },
                                required: ['title', 'category', 'business_rule', 'expected_outcome'],
                            },
                        },
                    },
                    required: ['cases'],
                },
            },
        },
        { maxRetries: 3, label: 'ai-test-planner' }
    );

    const parsed = JSON.parse(response.text || '{}') as {
        summary_note?: string;
        cases?: Array<{
            source_ref?: string;
            title: string;
            category: string;
            business_rule: string;
            expected_outcome: string;
            needs_driver_audio?: boolean;
        }>;
    };

    const rawCases = Array.isArray(parsed.cases) ? parsed.cases.slice(0, cap) : [];
    if (rawCases.length === 0) {
        throw new Error('Model AI nie wygenerował żadnego scenariusza testowego.');
    }

    const cases: AiTestPlannedCase[] = rawCases.map((c, idx) => ({
        id: `T-${String(idx + 1).padStart(3, '0')}`,
        title: String(c.title || `Scenariusz ${idx + 1}`),
        category: sanitizeCategory(c.category),
        source_ref: c.source_ref ? String(c.source_ref).trim() : null,
        business_rule: String(c.business_rule || ''),
        expected_outcome: String(c.expected_outcome || ''),
        needs_driver_audio: Boolean(c.needs_driver_audio),
        status: 'PENDING',
    }));

    return {
        run_id: runId,
        created_at_warsaw: nowWarsaw,
        updated_at_warsaw: nowWarsaw,
        status: 'PLANNED',
        audio_mode: 'TEXT_ONLY',
        plan_filename: params.planFilename || null,
        custom_instruction: customInstruction,
        total_cases: cases.length,
        passed_count: 0,
        failed_count: 0,
        skipped_count: 0,
        cursor_index: 0,
        cases,
        last_chunk_reason: null,
        summary_note: parsed.summary_note || null,
    };
}

async function synthesizeScenarioPayload(
    testCase: AiTestPlannedCase
): Promise<SyntheticScenarioPayload> {
    const prompt = `Wygeneruj kompletne, spójne dane testowe JSON (w języku polskim dla realiów hurtowni budowlanych) pod poniższy kontrakt Wyroczni PESAM 3.0.

TEST: ${testCase.id} (${testCase.source_ref || testCase.category}) — ${testCase.title}
REGUŁA BIZNESOWA: ${testCase.business_rule}
OCZEKIWANY WYNIK: ${testCase.expected_outcome}
TEKSTOWE NAGRANIE KIEROWCY WYMAGANE: ${Boolean(testCase.needs_driver_audio)}

DOSTĘPNE SILNIKI (\`harness\`):
1. "RECONCILE_INVOICE" — uruchamia KSeFReconciler.reconcileInvoice (parowanie WZ <-> FV, warianty numerów WZ, izolacja NIP i budów, granice miesiąca, faktury bezpośrednie + powiązane notatki do zdjęć, rabaty, korekty, progi cenowe, duble).
2. "SITE_COST_LEDGER" — uruchamia summarizeSiteExpenses, calculateSiteBiuroCostLedger, buildSiteCostExportRows, parsePolishCurrencyAmount (paragony vs WZ_REPAIR/FV_REPAIR bez duplikacji zdjęcia, brak podwójnego liczenia, zwroty ujemne, statusy Konserwatora).
3. "MONTH_CLOSING" — uruchamia buildMonthCloseChecklist i evaluatePostCloseImpact (blokady zamknięcia miesiąca, paragony vs naprawy powiązane, dokumenty wpadające po zamknięciu miesiąca).
4. "UNITS_MATH" — uruchamia DualUnitEngine.processItem i DeterministicMathEngine (przeliczniki jednostek, zaokrąglenia, odchyłka ceny).
5. "BLACKBOX_AUDIT" — uruchamia runDeterministicFinalAuditPhaseA, buildBlackboxEventRecord, filterBlackboxEvents, resolveInvoiceBillingMonth.
6. "DRIVER_NOTE_WZ_MATCH" — uruchamia findBestDriverNoteForWz, isCalendarDateInWindow, businessDaysDiff, classifyDriverNoteAging, resolveRelativePolishDate.
7. "CONTRACTOR_AND_GATE" — testuje w pamięci nowy potok bramki przedksięgowej (\`gate_test\`): validatePolishNip (poprawne NIP np. "8720004013", "5260250995" vs celowo błędna suma kontrolna np. "8720004014"), rozpoznawanie stałego vs nowego kontrahenta z \`verified_vendors\`, twarde filtry OCR numeru WZ (\`checkWzHardSanity\`), elastyczne szkielety WZ (\`extractWzSkeleton\` / \`doesWzMatchKnownSkeletons\`), wyzwalacze 2. agenta (\`evaluateSecondPassTriggers\`, w tym Gatekeeper >1.5% przy rabacie/transporcie na dole), rozróżnienie trybów (\`resolveDocKindFromModes\`), kolizję duplikatu (NIP + numer) w \`existing_docs\` oraz blokadę półpustego kontraktu w kolejce Biura.

WAŻNE ZASADY GENEROWANIA DANYCH:
- Używaj poprawnych matematycznie 10-cyfrowych NIP (np. "8720004013" — PESAM, "5260250995", "7822300370", "6762140154"), chyba że test celowo sprawdza błędny NIP (wtedy zmień ostatnią cyfrę, np. "5260250996" albo wpisz za krótki NIP).
- Daty podawaj w ISO YYYY-MM-DD (np. "2026-11-27" piątek, "2026-11-30" poniedziałek). Dla testów przejścia UTC użyj timestampu typu "2026-11-30T23:30:00Z".
- W \`oracle_assertions\` podaj WYŁĄCZNIE twarde oczekiwania wynikające bezpośrednio z \`OCZEKIWANY WYNIK\` (nie wpisuj tam pól, których test nie dotyczy — ustaw je na null).
- Jeśli scenariusz dotyczy wypowiedzi kierowcy (\`needs_driver_audio === true\` lub \`DRIVER_AUDIO\`), wygeneruj realistyczny opcjonalny komentarz głosowy DOŁĄCZONY DO ZDJĘCIA w \`driver_utterance\` (np. "Do tej WZ-ki dopisek: wczoraj brałem uszczelki do naprawy koparki CAT na Tuchów") oraz \`utterance_base_date\` (YYYY-MM-DD) — system przepuści ją przez parser dat relatywnych i rejestr powiązanych notatek.

Zwróć wyłącznie czysty obiekt JSON zgodny z kontraktem SyntheticScenarioPayload.`;

    const response = await generateContentWithRetry(
        ai,
        {
            model: PLANNER_MODEL,
            contents: prompt,
            config: {
                temperature: 0.1,
                responseMimeType: 'application/json',
            },
        },
        { maxRetries: 2, label: `ai-test-synth:${testCase.id}` }
    );

    const raw = JSON.parse(response.text || '{}') as Partial<SyntheticScenarioPayload>;
    return {
        harness: raw.harness || 'RECONCILE_INVOICE',
        sites:
            Array.isArray(raw.sites) && raw.sites.length > 0
                ? raw.sites
                : [{ id: 'SITE-TUCHOW', name: 'CZP TUCHÓW', location: 'Tuchów' }],
        deliveries: Array.isArray(raw.deliveries) ? raw.deliveries : [],
        invoice: raw.invoice ?? null,
        driver_notes: Array.isArray(raw.driver_notes) ? raw.driver_notes : [],
        site_expenses: Array.isArray(raw.site_expenses) ? raw.site_expenses : [],
        closed_months: Array.isArray(raw.closed_months) ? raw.closed_months : [],
        target_month_key: raw.target_month_key,
        target_site_id: raw.target_site_id,
        driver_utterance: raw.driver_utterance ?? null,
        utterance_base_date: raw.utterance_base_date ?? null,
        policy_overrides: raw.policy_overrides,
        unit_conversion_test: raw.unit_conversion_test,
        gate_test: raw.gate_test ?? null,
        oracle_assertions: raw.oracle_assertions || {},
    };
}

async function runSingleTestCase(
    testCase: AiTestPlannedCase
): Promise<AiTestPlannedCase> {
    const startedAt = performance.now();
    const executedAtWarsaw = getNowWarsawTimestamp();

    try {
        const scenario = await synthesizeScenarioPayload(testCase);
        const deliveries: ReconciledDelivery[] = scenario.deliveries.map(buildReconciledDelivery);
        const sites: SiteRecord[] = scenario.sites.map(s => ({
            id: s.id,
            name: s.name,
            location: s.location,
            status: 'ACTIVE',
        }));

        const driverNotes: DriverNoteCandidate[] = scenario.driver_notes.map((n, idx) => ({
            id: n.id || `NOTE-TEST-${idx + 1}`,
            event_date: n.event_date,
            created_at_iso: n.created_at_iso || (n.event_date ? `${n.event_date}T12:00:00Z` : undefined),
            driver_name: n.driver_name || 'Kierowca Testowy',
            vendor_hint: n.vendor_hint ?? null,
            vendor_nip_hint: n.vendor_nip_hint ?? null,
            site_hint: n.site_hint ?? null,
            site_id: n.site_id ?? null,
            purchase_mode: n.purchase_mode,
            wz_ref: n.wz_ref,
            declared_line_count: n.declared_line_count ?? null,
            raw_text: n.raw_text || '',
            matched_document_no: n.matched_document_no ?? null,
            items: n.items,
        }));

        // Tekstowe nagranie kierowcy: wyliczenie daty relatywnej prawdziwym parserem i podpięcie do meldunku
        let textTranscript: string | null = scenario.driver_utterance
            ? scenario.driver_utterance.trim()
            : driverNotes[0]?.raw_text?.trim() || null;

        if (scenario.driver_utterance) {
            const baseDate = scenario.utterance_base_date || getTodayWarsaw();
            const resolvedDate =
                resolveRelativePolishDate(scenario.driver_utterance, baseDate) || baseDate;
            textTranscript = scenario.driver_utterance.trim();

            if (driverNotes.length === 0) {
                driverNotes.push({
                    id: `NOTE-TXT-${testCase.id}`,
                    event_date: resolvedDate,
                    created_at_iso: `${baseDate}T12:00:00Z`,
                    driver_name: 'Kierowca (tekstowe nagranie)',
                    raw_text: textTranscript,
                });
            } else {
                if (!driverNotes[0].raw_text) {
                    driverNotes[0].raw_text = textTranscript;
                }
                if (!driverNotes[0].event_date) {
                    driverNotes[0].event_date = resolvedDate;
                }
            }
        }

        const policy: BiuroMatchingPolicy = {
            ...DEFAULT_BIURO_MATCHING_POLICY,
            voice_rules: {
                ...DEFAULT_BIURO_MATCHING_POLICY.voice_rules,
                ...(typeof scenario.policy_overrides?.driver_note_date_window_days === 'number'
                    ? { driver_note_date_window_days: scenario.policy_overrides.driver_note_date_window_days }
                    : {}),
            },
            ksef_reconciliation_rules: {
                ...DEFAULT_BIURO_MATCHING_POLICY.ksef_reconciliation_rules,
                ...(typeof scenario.policy_overrides?.max_price_variance_pct === 'number'
                    ? { max_price_variance_pct: scenario.policy_overrides.max_price_variance_pct }
                    : {}),
                ...(typeof scenario.policy_overrides?.auto_approve_discounts === 'boolean'
                    ? { auto_approve_discounts: scenario.policy_overrides.auto_approve_discounts }
                    : {}),
                ...(scenario.policy_overrides?.expected_buyer_nip
                    ? { expected_buyer_nip: scenario.policy_overrides.expected_buyer_nip }
                    : {}),
            },
        };

        const invariants: AiTestInvariantCheck[] = [];
        let engineOutputSummary: Record<string, unknown> = {};

        if (scenario.harness === 'RECONCILE_INVOICE' && scenario.invoice) {
            const ksefInvoice = buildInvoiceInput(scenario.invoice);
            if (!ksefInvoice.site_match_status && ksefInvoice.target_site_hint) {
                const siteMatch = matchSiteFromHint(ksefInvoice.target_site_hint, sites, []);
                ksefInvoice.site_match_status = siteMatch.status;
                ksefInvoice.site_candidate_ids = siteMatch.candidates.map(c => c.id);
            }

            const result = KSeFReconciler.reconcileInvoice({
                ksefInvoice,
                deliveries,
                driverNotes,
                policy,
            });

            const billingMonth = resolveInvoiceBillingMonth({
                issueDate: ksefInvoice.invoice_date,
                deliveryDate: ksefInvoice.delivery_date,
                rawHint: ksefInvoice.target_site_hint,
                hasCurrentMonthWz: deliveries.some(
                    d =>
                        getYearMonth(d.metadata.document_date || d.metadata.created_at) ===
                        getYearMonth(ksefInvoice.invoice_date)
                ),
                hasPreviousMonthWz: deliveries.length > 0,
            });

            const alertCodes = (result.alerts || []).map(a => a.code);
            const matchedDeliveryIds = Array.from(
                new Set(
                    result.item_matches.flatMap(m => (m.matched_deliveries || []).map(md => md.reconciliation_id))
                )
            );

            invariants.push({
                name: 'math_finite_totals',
                passed:
                    Number.isFinite(result.total_net_ksef) &&
                    Number.isFinite(result.total_net_wz_matched),
                detail: `ksef=${result.total_net_ksef}, wz_matched=${result.total_net_wz_matched}`,
            });

            const hasWzMatched = matchedDeliveryIds.length > 0;
            const isDirectStatus = result.overall_status.startsWith('DIRECT_INVOICE_');
            invariants.push({
                name: 'track_exclusivity_wz_vs_direct',
                passed: !(hasWzMatched && isDirectStatus),
                detail: `matchedWzCount=${matchedDeliveryIds.length}, status=${result.overall_status}`,
            });

            const invNip = (ksefInvoice.vendor_nip || '').replace(/\D/g, '');
            const foreignNipMatched = matchedDeliveryIds.some(id => {
                const d = deliveries.find(del => del.reconciliation_id === id);
                const dNip = (d?.parties.vendor.nip || '').replace(/\D/g, '');
                return Boolean(invNip && dNip && dNip !== invNip);
            });
            invariants.push({
                name: 'vendor_nip_isolation',
                passed: !foreignNipMatched,
                detail: foreignNipMatched ? 'Dopasowano WZ obcego NIP!' : 'Brak obcych NIP w dopasowaniu',
            });

            const oa = scenario.oracle_assertions;
            if (oa.expected_overall_status) {
                invariants.push({
                    name: 'expected_overall_status',
                    passed: result.overall_status === oa.expected_overall_status,
                    detail: `oczekiwano=${oa.expected_overall_status}, otrzymano=${result.overall_status}`,
                });
            }
            if (Array.isArray(oa.expected_alert_codes) && oa.expected_alert_codes.length > 0) {
                for (const code of oa.expected_alert_codes) {
                    invariants.push({
                        name: `expected_alert:${code}`,
                        passed: alertCodes.includes(code),
                        detail: `alerty=[${alertCodes.join(', ')}]`,
                    });
                }
            }
            if (Array.isArray(oa.forbidden_alert_codes) && oa.forbidden_alert_codes.length > 0) {
                for (const code of oa.forbidden_alert_codes) {
                    invariants.push({
                        name: `forbidden_alert:${code}`,
                        passed: !alertCodes.includes(code),
                        detail: `alerty=[${alertCodes.join(', ')}]`,
                    });
                }
            }
            if (typeof oa.expected_requires_hitl === 'boolean') {
                invariants.push({
                    name: 'expected_requires_hitl',
                    passed: Boolean(result.requires_hitl_review) === oa.expected_requires_hitl,
                    detail: `oczekiwano=${oa.expected_requires_hitl}, otrzymano=${Boolean(result.requires_hitl_review)}`,
                });
            }
            if (typeof oa.expected_matched_wz_count === 'number') {
                invariants.push({
                    name: 'expected_matched_wz_count',
                    passed: matchedDeliveryIds.length === oa.expected_matched_wz_count,
                    detail: `oczekiwano=${oa.expected_matched_wz_count}, otrzymano=${matchedDeliveryIds.length}`,
                });
            }
            if (oa.expected_billing_month) {
                invariants.push({
                    name: 'expected_billing_month',
                    passed: billingMonth === oa.expected_billing_month,
                    detail: `oczekiwano=${oa.expected_billing_month}, otrzymano=${billingMonth}`,
                });
            }

            engineOutputSummary = {
                overall_status: result.overall_status,
                total_net_ksef: result.total_net_ksef,
                total_net_wz_matched: result.total_net_wz_matched,
                billing_month: billingMonth,
                requires_hitl_review: Boolean(result.requires_hitl_review),
                matched_wz_ids: matchedDeliveryIds,
                found_wz_numbers: result.found_wz_numbers || [],
                missing_wz_numbers: result.missing_wz_numbers || [],
                alerts: alertCodes,
                site_conflict: result.site_conflict || null,
                item_matches_count: result.item_matches.length,
            };
        } else if (scenario.harness === 'SITE_COST_LEDGER') {
            const siteId = scenario.target_site_id || sites[0]?.id || 'SITE-TUCHOW';
            const expenses: SiteExpenseRecord[] = scenario.site_expenses.map((e, idx) => ({
                id: e.id || `EXP-TEST-${idx + 1}`,
                siteId: e.siteId || siteId,
                siteName: e.siteName || 'Budowa Testowa',
                title: e.title || 'Wydatek testowy',
                category: 'MATERIALY',
                amount:
                    e.amount_raw_text !== undefined && e.amount_raw_text !== null
                        ? parsePolishCurrencyAmount(e.amount_raw_text)
                        : Number(e.amount || 0),
                date: e.date || '2026-11-15',
                approval_status: e.approval_status || 'APPROVED',
                source_type: e.source_type || 'PARAGON',
                linked_doc_no: e.linked_doc_no ?? null,
                vendor_name: e.vendor_name ?? null,
            }));
            const invoices = scenario.invoice
                ? [
                    KSeFReconciler.reconcileInvoice({
                        ksefInvoice: buildInvoiceInput(scenario.invoice),
                        deliveries,
                        driverNotes,
                        policy,
                    }),
                ]
                : [];
            const ledger = calculateSiteBiuroCostLedger({
                siteId,
                deliveries,
                invoices,
                siteExpenses: expenses,
                closedMonths: scenario.closed_months,
            });
            const summary = summarizeSiteExpenses(expenses);
            const exportRows = buildSiteCostExportRows({
                siteId,
                deliveries,
                invoices,
                siteExpenses: expenses,
            });

            const expectedGrand =
                Math.round(
                    (ledger.invoicedWithWzNet +
                        ledger.directAndSubcontractorsNet +
                        ledger.needsClassificationNet +
                        ledger.openWzRemainingNet +
                        ledger.approvedStandaloneReceiptsTotal) *
                    100
                ) / 100;

            invariants.push({
                name: 'zero_double_counting_repair_docs',
                passed: Math.abs(ledger.grandTotalCost - expectedGrand) < 0.01,
                detail: `grandTotalCost=${ledger.grandTotalCost}, repairLinked=${ledger.approvedRepairLinkedToDocsTotal}`,
            });

            const exportSum =
                Math.round(
                    exportRows
                        .filter(r => r.includedInGrandTotal)
                        .reduce((s, r) => s + r.netAmount, 0) * 100
                ) / 100;
            invariants.push({
                name: 'csv_export_consistency',
                passed: Math.abs(exportSum - ledger.grandTotalCost) < 0.01,
                detail: `exportIncludedSum=${exportSum}, grandTotalCost=${ledger.grandTotalCost}`,
            });

            engineOutputSummary = {
                ledger,
                expenses_summary: summary,
                export_rows_count: exportRows.length,
                open_wz_remaining_samples: deliveries.map(d => ({
                    wz: d.metadata.source_wz_id,
                    rem: getDeliveryRemainingNet(d),
                })),
            };
        } else if (scenario.harness === 'MONTH_CLOSING') {
            const monthKey =
                scenario.target_month_key ||
                (scenario.invoice ? getYearMonth(scenario.invoice.invoice_date) : '2026-11');
            const invoices = scenario.invoice
                ? [
                    KSeFReconciler.reconcileInvoice({
                        ksefInvoice: buildInvoiceInput(scenario.invoice),
                        deliveries,
                        driverNotes,
                        policy,
                    }),
                ]
                : [];
            const expenses: SiteExpenseRecord[] = scenario.site_expenses.map((e, idx) => ({
                id: e.id || `EXP-CLOSE-${idx + 1}`,
                siteId: e.siteId || sites[0]?.id || 'SITE-TUCHOW',
                siteName: e.siteName || 'Budowa Testowa',
                title: e.title || 'Wydatek',
                category: 'MATERIALY',
                amount: Number(e.amount || 0),
                date: e.date || `${monthKey}-15`,
                approval_status: e.approval_status || 'APPROVED',
                source_type: e.source_type || 'PARAGON',
            }));
            const checklist = buildMonthCloseChecklist({
                monthKey,
                deliveries,
                invoices,
                driverNotes: driverNotes.map(n => ({
                    id: n.id,
                    event_date: n.event_date,
                    created_at: n.created_at_iso,
                    driver_name: n.driver_name,
                    vendor_hint: n.vendor_hint,
                    matched_document_no: n.matched_document_no,
                })),
                siteExpenses: expenses,
            });

            const docDateForPostClose =
                scenario.invoice?.invoice_date ||
                deliveries[0]?.metadata.document_date ||
                expenses[0]?.date;
            const postClose = evaluatePostCloseImpact({
                documentDate: docDateForPostClose,
                closedMonths: scenario.closed_months,
            });

            if (typeof scenario.oracle_assertions.expected_ready_to_close === 'boolean') {
                invariants.push({
                    name: 'expected_ready_to_close',
                    passed: checklist.is_ready_to_close === scenario.oracle_assertions.expected_ready_to_close,
                    detail: `oczekiwano=${scenario.oracle_assertions.expected_ready_to_close}, otrzymano=${checklist.is_ready_to_close}, blocking=${checklist.blocking_count}`,
                });
            }
            if (typeof scenario.oracle_assertions.expected_post_close_adjustment === 'boolean') {
                invariants.push({
                    name: 'expected_post_close_adjustment',
                    passed:
                        postClose.post_close_adjustment ===
                        scenario.oracle_assertions.expected_post_close_adjustment,
                    detail: `oczekiwano=${scenario.oracle_assertions.expected_post_close_adjustment}, otrzymano=${postClose.post_close_adjustment}`,
                });
            }

            engineOutputSummary = { checklist, postClose };
        } else if (scenario.harness === 'UNITS_MATH') {
            const uc = scenario.unit_conversion_test || {
                raw_name: 'Płyta G-K 1250x2500',
                quantity: 4,
                raw_unit: 'szt',
                unit_price_net: 40,
                multiplier: 3.125,
            };
            const mult = uc.multiplier && uc.multiplier > 0 ? uc.multiplier : 1;
            const mathRes = DeterministicMathEngine.convertDualUnit({
                rawQuantity: uc.quantity,
                rawUnitPriceNet: uc.unit_price_net,
                multiplier: mult,
            });
            const processed = DualUnitEngine.processItem({
                raw: {
                    lp: 1,
                    raw_name: uc.raw_name,
                    quantity: uc.quantity,
                    raw_unit: uc.raw_unit,
                    unit_price_net: uc.unit_price_net,
                },
            });
            invariants.push({
                name: 'dual_unit_net_conservation',
                passed: Math.abs(mathRes.rawTotalNet - mathRes.normalizedTotalNet) < 0.01,
                detail: `rawTotal=${mathRes.rawTotalNet}, normTotal=${mathRes.normalizedTotalNet}`,
            });
            engineOutputSummary = { mathRes, processed };
        } else if (scenario.harness === 'DRIVER_NOTE_WZ_MATCH') {
            const del = deliveries[0];
            const docDate = del?.metadata.document_date || scenario.utterance_base_date || getTodayWarsaw();
            const noteDate = driverNotes[0]?.event_date || docDate;
            const inWindow = isCalendarDateInWindow(noteDate, docDate, 2, { allowWeekendBridge: true });
            const bizDays = businessDaysDiff(noteDate, docDate);
            const aging = driverNotes[0] ? classifyDriverNoteAging(driverNotes[0], docDate) : null;
            const matched = del
                ? findBestDriverNoteForWz({
                    wzNumber: del.metadata.source_wz_id,
                    documentDate: docDate,
                    createdAt: del.metadata.created_at,
                    vendorName: del.parties.vendor.name,
                    vendorNip: del.parties.vendor.nip,
                    targetSiteId: del.parties.target_site_id,
                    targetSiteName: del.parties.target_site,
                    siteMatchStatus: del.parties.site_match_status,
                    items: del.items.map(it => ({
                        lp: it.lp,
                        name: it.raw.name,
                        quantity: it.raw.quantity,
                        unit: it.raw.unit,
                        total_net: it.raw.total_net,
                    })),
                    driverNotes,
                    policy,
                    activeSites: sites,
                })
                : null;

            if (typeof scenario.oracle_assertions.expected_driver_note_matched === 'boolean') {
                invariants.push({
                    name: 'expected_driver_note_matched',
                    passed: Boolean(matched) === scenario.oracle_assertions.expected_driver_note_matched,
                    detail: `oczekiwano=${scenario.oracle_assertions.expected_driver_note_matched}, otrzymano=${Boolean(matched)}`,
                });
            }

            engineOutputSummary = {
                in_window_with_weekend_bridge: inWindow,
                business_days_diff: bizDays,
                aging,
                matched_note_id: matched?.note.id || null,
                matched_score: matched?.score || 0,
                verification: matched?.verification || null,
            };
        } else if (scenario.harness === 'CONTRACTOR_AND_GATE') {
            const gt = scenario.gate_test || {};
            const items = (gt.items || []).map((it, idx) => {
                const qty = Number(it.quantity || 0);
                const price = it.unit_price_net ?? null;
                const total =
                    it.total_net !== undefined && it.total_net !== null
                        ? Number(it.total_net)
                        : price !== null
                            ? DeterministicMathEngine.roundCurrency(qty * price)
                            : null;
                return {
                    lp: idx + 1,
                    raw_name: it.name,
                    quantity: qty,
                    raw_unit: it.unit || 'szt',
                    unit_price_net: price,
                    total_net: total,
                    vat_rate: 23,
                };
            });

            const computedNet = items.reduce((s, it) => s + (it.total_net || 0), 0);
            const payload: CanonicalIngestPayload = {
                meta: {
                    ingest_id: `ING-TEST-${testCase.id}`,
                    timestamp: `${gt.issue_date || '2026-11-20'}T10:00:00Z`,
                    source_type: 'SCAN_VISION',
                    processed_by_agent: 'Agent-Vision-Sandbox',
                    fallback_occurred: false,
                    cost_usd: 0,
                    confidence_score: 0.92,
                    execution_time_ms: 15,
                },
                document: {
                    type: gt.doc_type || 'WZ',
                    number: gt.doc_number ?? null,
                    issue_date: gt.issue_date ?? null,
                    delivery_date: null,
                    seller: {
                        name: gt.seller_name ?? null,
                        nip: gt.seller_nip ?? null,
                    },
                    buyer: {
                        name: 'PESAM SP. Z O.O.',
                        nip: '8720004013',
                    },
                    target_site_hint: gt.target_site_hint ?? null,
                    invoice_category: gt.invoice_category,
                },
                items,
                totals: {
                    total_net:
                        gt.declared_total_net !== undefined
                            ? gt.declared_total_net
                            : items.length > 0
                                ? DeterministicMathEngine.roundCurrency(computedNet)
                                : null,
                    total_vat: null,
                    total_gross: null,
                    currency: 'PLN',
                },
            };

            const docKind = resolveDocKindFromModes({
                payload,
                driverSubmissionMode: gt.driver_submission_mode ?? null,
                biuroUploadMode: gt.biuro_upload_mode ?? null,
            });

            const nipCheck = validatePolishNip(gt.seller_nip);
            const rawName = (gt.seller_name || '').trim();
            const normInputName = normalizeVendorNameForCompare(rawName);
            const vendors = gt.verified_vendors || [];

            let matchedVendor = nipCheck.valid
                ? vendors.find(v => cleanNip(v.nip) === nipCheck.cleaned) || null
                : null;
            let matchMethod: 'EXACT_NIP' | 'EMBEDDING_NAME' | 'UNRECOGNIZED' = matchedVendor
                ? 'EXACT_NIP'
                : 'UNRECOGNIZED';

            if (!matchedVendor && normInputName.length >= 3) {
                const aliasHit = vendors.find(v => {
                    if (normalizeVendorNameForCompare(v.canonical_name) === normInputName) return true;
                    return (v.aliases || []).some(a => normalizeVendorNameForCompare(a) === normInputName);
                });
                if (aliasHit && (!nipCheck.valid || cleanNip(aliasHit.nip) === nipCheck.cleaned)) {
                    matchedVendor = aliasHit;
                    matchMethod = 'EMBEDDING_NAME';
                }
            }

            const isWz = payload.document.type === 'WZ' || docKind === 'WZ';
            const wzSanity = isWz
                ? checkWzHardSanity(gt.doc_number)
                : { ok: Boolean((gt.doc_number || '').trim()), issues: (gt.doc_number || '').trim() ? [] : ['Brak numeru dokumentu'] };
            const observedSkeleton = extractWzSkeleton(gt.doc_number);
            const skeletonCheck = doesWzMatchKnownSkeletons(gt.doc_number, matchedVendor?.wz_skeletons);

            const resolvedNip = matchedVendor ? cleanNip(matchedVendor.nip) : nipCheck.cleaned;
            const resolvedName = matchedVendor ? matchedVendor.canonical_name : rawName;
            const effectiveNipValid = Boolean(matchedVendor) || nipCheck.valid;

            const vendorCheck: RecoveryVendorCheck = {
                is_new_vendor: !matchedVendor,
                nip_valid: effectiveNipValid,
                vendor_auto_corrected: Boolean(
                    matchedVendor &&
                    ((!nipCheck.valid && resolvedNip.length === 10) ||
                        (rawName.length > 0 && normalizeVendorNameForCompare(rawName) !== normalizeVendorNameForCompare(matchedVendor.canonical_name)))
                ),
                original_ocr_name: rawName || null,
                original_ocr_nip: gt.seller_nip || null,
                matched_profile_nip: matchedVendor ? resolvedNip : null,
                matched_profile_name: matchedVendor ? resolvedName : null,
                match_method: matchMethod,
                wz_skeleton_observed: observedSkeleton,
                wz_skeleton_known: skeletonCheck.matchesKnown,
                wz_sanity_ok: wzSanity.ok,
                wz_sanity_issues: wzSanity.issues,
            };

            const effectivePayload: CanonicalIngestPayload = {
                ...payload,
                document: {
                    ...payload.document,
                    seller: {
                        name: resolvedName || payload.document.seller.name,
                        nip: resolvedNip || payload.document.seller.nip,
                    },
                },
            };

            const gatekeeperVerdict = GatekeeperAgent.validate(effectivePayload);
            const secondPassEval = evaluateSecondPassTriggers({
                payload: effectivePayload,
                vendorCheck,
                gatekeeperVerdict,
                docKindHint: docKind,
            });

            const normDocNumber = (gt.doc_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            const existingDocs = gt.existing_docs || [];
            const duplicateDoc =
                effectiveNipValid && normDocNumber
                    ? existingDocs.find(d => {
                        const dNip = cleanNip(d.vendor_nip);
                        const dNum = (d.document_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                        const sameBucket =
                            (docKind === 'WZ' && d.doc_kind === 'WZ') ||
                            (docKind !== 'WZ' && d.doc_kind !== 'WZ');
                        return dNip === resolvedNip && dNum === normDocNumber && sameBucket;
                    }) || null
                    : null;

            const queueReasons: RecoveryQueueReason[] = [];
            if (!effectiveNipValid || !wzSanity.ok) queueReasons.push('INVALID_NIP_OR_WZ');
            if (secondPassEval.hasGatekeeperDiscrepancy) queueReasons.push('GATEKEEPER_DISCREPANCY');
            if (secondPassEval.hasMissingFields || (docKind !== 'FAKTURA_KONCOWA' && !gt.resolved_site_id && !gt.target_site_hint)) {
                queueReasons.push('INCOMPLETE_CONTRACT');
            }
            if (secondPassEval.hasAmbiguousCategory) queueReasons.push('SERVICE_VS_PURCHASE_AMBIGUOUS');
            if (duplicateDoc) queueReasons.push('DUPLICATE_COLLISION');
            if (vendorCheck.is_new_vendor) queueReasons.push('NEW_VENDOR_CONFIRMATION');

            const shouldQueue = queueReasons.length > 0;
            const oa = scenario.oracle_assertions;

            // Twarde niezmienniki bramki przedksięgowej
            if (!effectiveNipValid || duplicateDoc || secondPassEval.hasMissingFields) {
                invariants.push({
                    name: 'gate_blocks_silent_booking',
                    passed: shouldQueue,
                    detail: `shouldQueue=${shouldQueue}, reasons=[${queueReasons.join(', ')}]`,
                });
            }
            if (typeof oa.expected_nip_valid === 'boolean') {
                invariants.push({
                    name: 'expected_nip_valid',
                    passed: effectiveNipValid === oa.expected_nip_valid,
                    detail: `oczekiwano=${oa.expected_nip_valid}, otrzymano=${effectiveNipValid}`,
                });
            }
            if (typeof oa.expected_wz_sanity_ok === 'boolean') {
                invariants.push({
                    name: 'expected_wz_sanity_ok',
                    passed: wzSanity.ok === oa.expected_wz_sanity_ok,
                    detail: `oczekiwano=${oa.expected_wz_sanity_ok}, otrzymano=${wzSanity.ok}, issues=[${wzSanity.issues.join('; ')}]`,
                });
            }
            if (typeof oa.expected_wz_skeleton_matches === 'boolean') {
                invariants.push({
                    name: 'expected_wz_skeleton_matches',
                    passed: skeletonCheck.matchesKnown === oa.expected_wz_skeleton_matches,
                    detail: `observed=${observedSkeleton}, matchesKnown=${skeletonCheck.matchesKnown}`,
                });
            }
            if (typeof oa.expected_second_pass_triggered === 'boolean') {
                invariants.push({
                    name: 'expected_second_pass_triggered',
                    passed: secondPassEval.shouldTrigger === oa.expected_second_pass_triggered,
                    detail: `oczekiwano=${oa.expected_second_pass_triggered}, triggered=${secondPassEval.shouldTrigger}, reasons=[${secondPassEval.reasons.join('; ')}]`,
                });
            }
            if (typeof oa.expected_duplicate_detected === 'boolean') {
                invariants.push({
                    name: 'expected_duplicate_detected',
                    passed: Boolean(duplicateDoc) === oa.expected_duplicate_detected,
                    detail: `oczekiwano=${oa.expected_duplicate_detected}, duplicate=${Boolean(duplicateDoc)}`,
                });
            }
            if (typeof oa.expected_new_vendor === 'boolean') {
                invariants.push({
                    name: 'expected_new_vendor',
                    passed: vendorCheck.is_new_vendor === oa.expected_new_vendor,
                    detail: `oczekiwano=${oa.expected_new_vendor}, is_new_vendor=${vendorCheck.is_new_vendor}`,
                });
            }
            if (oa.expected_resolved_doc_kind) {
                invariants.push({
                    name: 'expected_resolved_doc_kind',
                    passed: docKind === oa.expected_resolved_doc_kind,
                    detail: `oczekiwano=${oa.expected_resolved_doc_kind}, otrzymano=${docKind}`,
                });
            }
            if (typeof oa.expected_should_queue === 'boolean') {
                invariants.push({
                    name: 'expected_should_queue',
                    passed: shouldQueue === oa.expected_should_queue,
                    detail: `oczekiwano=${oa.expected_should_queue}, shouldQueue=${shouldQueue}, reasons=[${queueReasons.join(', ')}]`,
                });
            }

            engineOutputSummary = {
                doc_kind: docKind,
                nip_check: nipCheck,
                vendor_check: vendorCheck,
                wz_sanity: wzSanity,
                observed_wz_skeleton: observedSkeleton,
                wz_skeleton_known: skeletonCheck.matchesKnown,
                gatekeeper_verdict: gatekeeperVerdict,
                second_pass_triggers: secondPassEval,
                duplicate_detected: Boolean(duplicateDoc),
                duplicate_doc: duplicateDoc,
                should_queue_for_biuro: shouldQueue,
                queue_reasons: queueReasons,
            };
        } else {
            const monthKey = scenario.target_month_key || '2026-11';
            const events: BlackboxEventRecord[] = [
                buildBlackboxEventRecord({
                    seq: 1,
                    month_key: monthKey,
                    actor: 'SYSTEM',
                    event_type: 'AUTO_MATCH_BLOCKED_AMBIGUOUS',
                    entity: { kind: 'INVOICE', id: scenario.invoice?.invoice_number || 'FV-TEST' },
                    reason_code: 'TEST_SANDBOX_CHECK',
                    summary: testCase.title,
                }),
            ];
            const filtered = filterBlackboxEvents(events, {
                event_type: 'AUTO_MATCH_BLOCKED_AMBIGUOUS',
            });
            const phaseA = runDeterministicFinalAuditPhaseA({
                monthKey,
                deliveries,
                invoices: [],
                driverNotes,
                siteExpenses: [],
                blackboxEvents: events,
            });
            invariants.push({
                name: 'blackbox_filter_and_phaseA',
                passed: filtered.length === 1 && phaseA.blocked_blackbox_events.length === 1,
                detail: `filtered=${filtered.length}, phaseA_blocked=${phaseA.blocked_blackbox_events.length}`,
            });
            engineOutputSummary = { phaseA, blackbox_events_count: events.length };
        }

        if (scenario.oracle_assertions.expected_site_match_status && scenario.invoice?.target_site_hint) {
            const siteMatch = matchSiteFromHint(scenario.invoice.target_site_hint, sites, []);
            invariants.push({
                name: 'expected_site_match_status',
                passed: siteMatch.status === scenario.oracle_assertions.expected_site_match_status,
                detail: `oczekiwano=${scenario.oracle_assertions.expected_site_match_status}, otrzymano=${siteMatch.status}`,
            });
        }

        const judgePrompt = `Jesteś niezależnym Sędzią QA systemu PESAM 3.0. Oceń wyłącznie na podstawie faktów poniżej, czy prawdziwy silnik PESAM zachował się zgodnie z kontraktem.

TEST: ${testCase.id} — ${testCase.title}
REGUŁA BIZNESOWA: ${testCase.business_rule}
OCZEKIWANY WYNIK: ${testCase.expected_outcome}

DANE WEJŚCIOWE SANDBOXA:
${JSON.stringify(
            {
                sites: scenario.sites,
                deliveries: scenario.deliveries,
                invoice: scenario.invoice,
                driver_notes: scenario.driver_notes,
                site_expenses: scenario.site_expenses,
                closed_months: scenario.closed_months,
                gate_test: scenario.gate_test || null,
                driver_text_transcript: textTranscript,
            },
            null,
            2
        )}

SUROWY WYNIK SILNIKA PESAM:
${JSON.stringify(engineOutputSummary, null, 2)}

TWARDE ASERCJE KODU:
${JSON.stringify(invariants, null, 2)}

Zwróć JSON: { passed: boolean, reason: string (1-2 zwięzłe zdania po polsku z konkretnymi faktami z wyniku) }.`;

        const judgeResponse = await generateContentWithRetry(
            ai,
            {
                model: JUDGE_MODEL,
                contents: judgePrompt,
                config: {
                    temperature: 0.1,
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            passed: { type: Type.BOOLEAN },
                            reason: { type: Type.STRING },
                        },
                        required: ['passed', 'reason'],
                    },
                },
            },
            { maxRetries: 2, label: `ai-test-judge:${testCase.id}` }
        );

        const aiVerdict = JSON.parse(
            judgeResponse.text || '{"passed":false,"reason":"Brak odpowiedzi sędziego."}'
        ) as AiTestVerdict;
        const allInvariantsOk = invariants.every(inv => inv.passed);
        const finalPassed = allInvariantsOk && Boolean(aiVerdict.passed);

        const inputSummary: Record<string, unknown> = {
            harness: scenario.harness,
            deliveries_count: deliveries.length,
            has_invoice: Boolean(scenario.invoice),
            has_gate_test: Boolean(scenario.gate_test),
            driver_notes_count: driverNotes.length,
            site_expenses_count: scenario.site_expenses.length,
            closed_months: scenario.closed_months,
            sample_wz_numbers: deliveries.map(d => d.metadata.source_wz_id),
            invoice_number: scenario.invoice?.invoice_number || scenario.gate_test?.doc_number || null,
        };

        return {
            ...testCase,
            status: finalPassed ? 'PASSED' : 'FAILED',
            duration_ms: Math.round(performance.now() - startedAt),
            executed_at_warsaw: executedAtWarsaw,
            invariant_checks: invariants,
            ai_verdict: aiVerdict,
            generated_input_summary: inputSummary,
            engine_output_summary: engineOutputSummary,
            audio_transcript: textTranscript,
            audio_bytes_len: null,
            error: !finalPassed
                ? invariants
                    .filter(i => !i.passed)
                    .map(i => `${i.name}: ${i.detail}`)
                    .join('; ') || aiVerdict.reason
                : null,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
            ...testCase,
            status: 'FAILED',
            duration_ms: Math.round(performance.now() - startedAt),
            executed_at_warsaw: executedAtWarsaw,
            invariant_checks: [],
            ai_verdict: { passed: false, reason: message },
            error: message,
        };
    }
}

function recalculateRunCounters(
    cases: AiTestPlannedCase[],
    lastChunkReason: AiTestRunRecord['last_chunk_reason']
): Pick<
    AiTestRunRecord,
    'passed_count' | 'failed_count' | 'skipped_count' | 'cursor_index' | 'status' | 'last_chunk_reason'
> {
    const passedCount = cases.filter(c => c.status === 'PASSED').length;
    const failedCount = cases.filter(c => c.status === 'FAILED').length;
    const skippedCount = cases.filter(c => c.status === 'SKIPPED').length;
    const nextPendingIdx = cases.findIndex(c => c.status === 'PENDING');
    const hasMore = nextPendingIdx !== -1;

    return {
        passed_count: passedCount,
        failed_count: failedCount,
        skipped_count: skippedCount,
        cursor_index: hasMore ? nextPendingIdx : cases.length,
        status: hasMore ? 'PAUSED_TIME_LIMIT' : 'COMPLETED',
        last_chunk_reason: hasMore ? lastChunkReason : 'COMPLETED',
    };
}

/**
 * Wykonuje jedną paczkę testów ograniczoną budżetem czasu (`timeBudgetMs`) i limitem (`maxBatchSize`).
 * Nigdy nie powtarza testów ze statusem innym niż PENDING (PASSED / FAILED / SKIPPED są pomijane).
 */
export async function executeAiTestChunk(params: {
    run: AiTestRunRecord;
    timeBudgetMs?: number;
    maxBatchSize?: number;
}): Promise<{
    updatedRun: AiTestRunRecord;
    processedInChunk: number;
    hasMore: boolean;
}> {
    const { run } = params;
    const timeBudgetMs = Math.min(48_000, Math.max(10_000, params.timeBudgetMs ?? 35_000));
    const maxBatchSize = Math.min(8, Math.max(1, params.maxBatchSize ?? 3));

    const chunkStart = Date.now();
    const cases = run.cases.map(c => ({ ...c }));

    let processedInChunk = 0;
    let chunkReason: AiTestRunRecord['last_chunk_reason'] = 'COMPLETED';

    for (let i = 0; i < cases.length; i++) {
        // Twarda blokada powtarzania: wykonujemy WYŁĄCZNIE status === 'PENDING'
        if (cases[i].status !== 'PENDING') {
            continue;
        }

        if (processedInChunk >= maxBatchSize) {
            chunkReason = 'BATCH_LIMIT_REACHED';
            break;
        }

        const elapsedMs = Date.now() - chunkStart;
        if (processedInChunk > 0 && elapsedMs >= timeBudgetMs) {
            chunkReason = 'TIME_BUDGET_REACHED';
            break;
        }

        cases[i] = await runSingleTestCase(cases[i]);
        processedInChunk += 1;
    }

    const counters = recalculateRunCounters(cases, chunkReason);
    const hasMore = cases.some(c => c.status === 'PENDING');

    const updatedRun: AiTestRunRecord = {
        ...run,
        updated_at_warsaw: getNowWarsawTimestamp(),
        cases,
        ...counters,
    };

    return {
        updatedRun,
        processedInChunk,
        hasMore,
    };
}