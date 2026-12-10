// src/lib/biuro/recovery-queue.service.ts
//
// Serwis kolejki weryfikacji HITL w Biurze (`biuro_recovery_queue` -> "🚨 Sprawdź"):
// - Wykrywanie duplikatów biznesowych po `(NIP + znormalizowany numer dokumentu)` bez cichego nadpisywania,
// - Odkładanie niepełnych kontraktów, nowych kontrahentów i kolizji duplikatów do kolejki Biura,
// - Zasada nieutraconych napraw: gwarantowany wpis w `site_expenses` z linkiem do dokumentu/kolejki,
// - Zatwierdzanie z pełną edycją kontraktu (zapis do `reconciled_deliveries` / `reconciled_invoices` / `site_expenses`
//   oraz rejestracja kontrahenta w `biuro_verified_vendors`) albo odrzucanie duplikatu bez śladu w księgowości.

import { adminDb } from '@/lib/firebase/admin';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import { normalizeAndMatchWzNumber } from '@/lib/biuro/wz-search';
import {
    cleanNip,
    registerOrUpdateVerifiedVendor,
    validatePolishNip,
} from '@/lib/biuro/contractor-memory';
import { createPendingSiteExpense, syncLinkedSiteExpensesAmount } from '@/lib/biuro/site-expense-sync';
import { Module2Orchestrator } from '@/lib/biuro/normalization/module2-orchestrator';
import { KSeFReconciler, type DriverNoteCandidate } from '@/lib/biuro/normalization/ksef-reconciler';
import { runAutonomousReconciliationOrchestrator } from '@/lib/biuro/normalization/reconciliation-orchestrator.agent';
import {
    applyInvoiceAllocationsToDeliveries,
    resolveInvoiceSiteForAllocation,
    rollbackInvoiceAllocationsFromDeliveries,
} from '@/lib/biuro/normalization/delivery-allocations';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import { resolveInvoiceDocRef } from '@/lib/biuro/normalization/invoice-id';
import { enqueueDocumentForV2Enrichment } from '@/lib/biuro/v2/enrichment-queue.service';
import { recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';
import { matchSiteFromHint, type SiteRecord } from '@/lib/biuro/site-matcher';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import type {
    BiuroUploadMode,
    DriverSubmissionMode,
    RecoveryDraftContract,
    RecoveryDuplicateConflict,
    RecoveryQueueItem,
    RecoveryQueueReason,
    RecoveryQueueStatus,
    RecoverySecondPassReport,
    RecoverySourceFile,
    RecoveryVendorCheck,
} from '@/types/biuro/recoveryQueue.types';

const RECOVERY_COLLECTION = 'biuro_recovery_queue';

export function normalizeDocNumberKey(docNumber: string | null | undefined): string {
    return (docNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Sprawdza duplikat biznesowy w księgowości oraz w otwartej kolejce Biura
 * wyłącznie wtedy, gdy mamy 10-cyfrowy NIP oraz niepusty numer dokumentu.
 */
export async function findBusinessDuplicate(params: {
    vendorNip: string | null | undefined;
    documentNumber: string | null | undefined;
    docKind?: RecoveryDraftContract['doc_kind'];
    excludeQueueId?: string;
}): Promise<RecoveryDuplicateConflict | null> {
    const nip = cleanNip(params.vendorNip);
    const rawNum = (params.documentNumber || '').trim();
    const normKey = normalizeDocNumberKey(rawNum);

    if (nip.length !== 10 || !normKey) {
        return null;
    }

    // 1. Sprawdź dokumenty WZ (`reconciled_deliveries`)
    try {
        const delSnap = await adminDb
            .collection('reconciled_deliveries')
            .where('parties.vendor.nip', '==', nip)
            .limit(250)
            .get();

        for (const doc of delSnap.docs) {
            const data = doc.data() as ReconciledDelivery;
            const existingNo = data.metadata?.source_wz_id || '';
            const sameNumber =
                normalizeDocNumberKey(existingNo) === normKey ||
                normalizeAndMatchWzNumber(existingNo, rawNum);
            if (sameNumber) {
                return {
                    collection: 'reconciled_deliveries',
                    existing_doc_id: data.reconciliation_id || doc.id,
                    existing_doc_number: existingNo || rawNum,
                    existing_vendor_name: data.parties?.vendor?.name || null,
                    existing_vendor_nip: data.parties?.vendor?.nip || nip,
                    existing_site_id: data.parties?.target_site_id || null,
                    existing_site_name: data.parties?.target_site || null,
                    existing_total_net: data.financial_summary?.total_net_wz ?? null,
                    existing_created_at: data.metadata?.created_at || null,
                    existing_driver_name: data.driver_audit?.driver_name || null,
                    existing_source_file: data.metadata?.source_file || null,
                };
            }
        }
    } catch {
        // ignore lookup failure
    }

    // 2. Sprawdź faktury (`reconciled_invoices`)
    try {
        const invSnap = await adminDb
            .collection('reconciled_invoices')
            .where('vendor_nip', '==', nip)
            .limit(250)
            .get();

        for (const doc of invSnap.docs) {
            const data = doc.data() as KSeFMatchResult & { updated_at?: string };
            const existingNo = data.invoice_number || '';
            if (normalizeDocNumberKey(existingNo) === normKey) {
                return {
                    collection: 'reconciled_invoices',
                    existing_doc_id: doc.id,
                    existing_doc_number: existingNo || rawNum,
                    existing_vendor_name: data.vendor_name || null,
                    existing_vendor_nip: data.vendor_nip || nip,
                    existing_site_id: data.target_site_id || null,
                    existing_site_name: data.target_site || null,
                    existing_total_net: data.total_net_ksef ?? null,
                    existing_created_at: data.updated_at || data.invoice_date || null,
                    existing_driver_name: data.matched_driver_note?.driver_name || null,
                    existing_source_file: data.source_file || null,
                };
            }
        }
    } catch {
        // ignore lookup failure
    }

    // 3. Sprawdź oczekujące pozycje w samej kolejce `biuro_recovery_queue`
    try {
        const qSnap = await adminDb
            .collection(RECOVERY_COLLECTION)
            .where('status', '==', 'PENDING')
            .limit(150)
            .get();

        for (const doc of qSnap.docs) {
            if (params.excludeQueueId && doc.id === params.excludeQueueId) continue;
            const item = doc.data() as RecoveryQueueItem;
            const qNip = cleanNip(item.draft_contract?.vendor_nip);
            const qNo = item.draft_contract?.document_number || '';
            if (qNip === nip && normalizeDocNumberKey(qNo) === normKey) {
                return {
                    collection: 'biuro_recovery_queue',
                    existing_doc_id: doc.id,
                    existing_doc_number: qNo || rawNum,
                    existing_vendor_name: item.draft_contract?.vendor_name || null,
                    existing_vendor_nip: qNip,
                    existing_site_id: item.draft_contract?.target_site_id || null,
                    existing_site_name: item.draft_contract?.target_site_name || null,
                    existing_total_net: item.draft_contract?.total_net ?? null,
                    existing_created_at: item.created_at || null,
                    existing_driver_name: item.submitted_by_name || null,
                    existing_source_file: item.source_file || null,
                };
            }
        }
    } catch {
        // ignore lookup failure
    }

    return null;
}

export function buildDraftContractFromPayload(params: {
    payload: CanonicalIngestPayload;
    docKind: RecoveryDraftContract['doc_kind'];
    resolvedVendorName?: string;
    resolvedVendorNip?: string;
    targetSiteId?: string | null;
    targetSiteName?: string | null;
    driverComment?: string | null;
    isRepairExpense?: boolean;
    purposeNote?: string | null;
    discountOrTransportNet?: number | null;
}): RecoveryDraftContract {
    const { payload } = params;
    const rawCategory = payload.document?.invoice_category;
    const invoiceCategory: RecoveryDraftContract['invoice_category'] =
        rawCategory === 'SUBCONTRACTOR_SERVICE'
            ? 'SUBCONTRACTOR_SERVICE'
            : rawCategory === 'MATERIAL_PURCHASE'
                ? 'MATERIAL_PURCHASE'
                : 'UNKNOWN';

    return {
        doc_kind: params.docKind,
        document_number: (payload.document?.number || '').trim(),
        issue_date: (payload.document?.issue_date || getTodayWarsaw()).trim(),
        delivery_date: payload.document?.delivery_date || null,
        vendor_name: (params.resolvedVendorName ?? payload.document?.seller?.name ?? '').trim(),
        vendor_nip: cleanNip(params.resolvedVendorNip ?? payload.document?.seller?.nip),
        buyer_name: payload.document?.buyer?.name || null,
        buyer_nip: payload.document?.buyer?.nip ? cleanNip(payload.document.buyer.nip) : null,
        target_site_id: params.targetSiteId ?? null,
        target_site_name: params.targetSiteName ?? payload.document?.target_site_hint ?? null,
        invoice_category: invoiceCategory,
        total_net: payload.totals?.total_net ?? null,
        total_vat: payload.totals?.total_vat ?? null,
        total_gross: payload.totals?.total_gross ?? null,
        discount_or_transport_net: params.discountOrTransportNet ?? null,
        items: (payload.items || []).map((it, idx) => ({
            lp: it.lp || idx + 1,
            raw_name: it.raw_name || `Pozycja ${idx + 1}`,
            quantity: Number.isFinite(it.quantity) ? it.quantity : 0,
            raw_unit: it.raw_unit || 'szt',
            unit_price_net: it.unit_price_net ?? null,
            total_net: it.total_net ?? null,
            vat_rate: it.vat_rate ?? null,
        })),
        driver_comment: params.driverComment ?? null,
        is_repair_expense: Boolean(params.isRepairExpense),
        purpose_note: params.purposeNote ?? null,
    };
}

export function buildHumanSummaryPl(params: {
    reasons: RecoveryQueueReason[];
    vendorCheck?: RecoveryVendorCheck | null;
    duplicateConflict?: RecoveryDuplicateConflict | null;
    secondPassReport?: RecoverySecondPassReport | null;
    draft: RecoveryDraftContract;
}): string {
    const parts: string[] = [];
    if (params.reasons.includes('DUPLICATE_COLLISION') && params.duplicateConflict) {
        parts.push(
            `Podejrzenie duplikatu: dokument ${params.duplicateConflict.existing_doc_number} u tego kontrahenta już istnieje (budowa: ${params.duplicateConflict.existing_site_name || 'nieznana'}).`
        );
    }
    if (params.reasons.includes('NEW_VENDOR_CONFIRMATION')) {
        parts.push(
            `Nowy kontrahent (${params.draft.vendor_name || 'brak nazwy'}, NIP: ${params.draft.vendor_nip || 'brak'}) — pierwsza akceptacja przez Biuro.`
        );
    }
    if (params.reasons.includes('INVALID_NIP_OR_WZ')) {
        const wzIssues = params.vendorCheck?.wz_sanity_issues?.join(', ');
        parts.push(`Wymaga sprawdzenia NIP lub numeru dokumentu${wzIssues ? ` (${wzIssues})` : ''}.`);
    }
    if (params.reasons.includes('GATEKEEPER_DISCREPANCY')) {
        parts.push('Rozbieżność kwotowa > 1.5% między sumą pozycji a podsumowaniem.');
    }
    if (params.reasons.includes('SERVICE_VS_PURCHASE_AMBIGUOUS')) {
        parts.push('Niejednoznaczna klasyfikacja: zakup materiałów czy usługa podwykonawcy.');
    }
    if (params.reasons.includes('INCOMPLETE_CONTRACT')) {
        parts.push('Niepełny kontrakt — brakuje wymaganych pól przed zapisem do księgowości.');
    }
    if (params.reasons.includes('PROCESSING_ERROR')) {
        parts.push('Błąd automatycznego odczytu — dokument odłożony bezpiecznie do ręcznej weryfikacji.');
    }
    if (params.secondPassReport?.notes) {
        parts.push(`2. agent: ${params.secondPassReport.notes}`);
    }
    return parts.join(' ') || 'Dokument wymaga potwierdzenia przez Biuro.';
}

export interface EnqueueRecoveryParams {
    sourceOrigin: 'DRIVER_APP' | 'BIURO_UPLOAD';
    driverSubmissionMode?: DriverSubmissionMode | null;
    biuroUploadMode?: BiuroUploadMode | null;
    submittedByUid?: string | null;
    submittedByName?: string | null;
    reasons: RecoveryQueueReason[];
    sourceFile?: RecoverySourceFile | null;
    driverNoteText?: string | null;
    driverAudioTranscript?: string | null;
    linkedSiteExpenseId?: string | null;
    vendorCheck?: RecoveryVendorCheck | null;
    secondPassReport?: RecoverySecondPassReport | null;
    duplicateConflict?: RecoveryDuplicateConflict | null;
    extractedPayload?: CanonicalIngestPayload | null;
    draftContract: RecoveryDraftContract;
}

export async function enqueueRecoveryItem(params: EnqueueRecoveryParams): Promise<RecoveryQueueItem> {
    const nowIso = new Date().toISOString();
    const uniqueReasons: RecoveryQueueReason[] = Array.from(
        new Set(params.reasons.length > 0 ? params.reasons : ['INCOMPLETE_CONTRACT'])
    );

    const priorityOrder: RecoveryQueueReason[] = [
        'DUPLICATE_COLLISION',
        'PROCESSING_ERROR',
        'INVALID_NIP_OR_WZ',
        'GATEKEEPER_DISCREPANCY',
        'INCOMPLETE_CONTRACT',
        'SERVICE_VS_PURCHASE_AMBIGUOUS',
        'NEW_VENDOR_CONFIRMATION',
    ];
    const primaryReason =
        priorityOrder.find(r => uniqueReasons.includes(r)) || uniqueReasons[0];

    const queueRef = adminDb.collection(RECOVERY_COLLECTION).doc();
    const queueId = queueRef.id;

    // Zasada nieutraconych napraw: jeśli dokument ma zgłoszenie naprawy, a nie powstał jeszcze wpis w site_expenses,
    // tworzymy go od razu ze statusem oczekującym i linkiem do kolejki, żeby koszt nigdy nie zginął.
    let effectiveSiteExpenseId = params.linkedSiteExpenseId || null;
    if (params.draftContract.is_repair_expense && !effectiveSiteExpenseId) {
        try {
            const amount =
                params.draftContract.total_gross ??
                params.draftContract.total_net ??
                0;
            const itemsTitle =
                params.draftContract.items.slice(0, 2).map(i => i.raw_name).filter(Boolean).join(', ') ||
                params.draftContract.purpose_note ||
                `Naprawa (${params.draftContract.document_number || params.draftContract.doc_kind})`;

            effectiveSiteExpenseId = await createPendingSiteExpense({
                siteId: params.draftContract.target_site_id || 'BAZA_NAPRAWY',
                siteName: params.draftContract.target_site_name || 'Baza / Do potwierdzenia w Biurze',
                title: itemsTitle,
                category: 'NAPRAWA',
                amount: amount > 0 ? amount : 0,
                awaitingAmount: !amount || amount <= 0,
                date: params.draftContract.issue_date || getTodayWarsaw(),
                notes:
                    params.draftContract.purpose_note ||
                    params.draftContract.driver_comment ||
                    params.driverNoteText ||
                    'Zgłoszenie z kolejki weryfikacji Biura',
                sourceType:
                    params.draftContract.doc_kind === 'PARAGON'
                        ? 'PARAGON'
                        : params.draftContract.doc_kind === 'WZ'
                            ? 'WZ_REPAIR'
                            : 'FV_REPAIR',
                linkedDocType:
                    params.draftContract.doc_kind === 'PARAGON'
                        ? 'PARAGON'
                        : params.draftContract.doc_kind === 'WZ'
                            ? 'WZ'
                            : 'FAKTURA',
                linkedDocId: queueId,
                linkedDocNo: params.draftContract.document_number || queueId,
                vendorName: params.draftContract.vendor_name || null,
                vendorNip: params.draftContract.vendor_nip || null,
                sourceFile:
                    params.draftContract.doc_kind === 'PARAGON' ? params.sourceFile || null : null,
                itemsPreview: params.draftContract.items.slice(0, 8).map(it => ({
                    name: it.raw_name,
                    quantity: it.quantity,
                    unit: it.raw_unit,
                    total_net: it.total_net,
                })),
                reportedByUid: params.submittedByUid || 'DRIVER_APP',
                reportedByName: params.submittedByName || 'Kierowca',
            });
        } catch (err) {
            console.warn('[RecoveryQueue] Failed to create guaranteed pending site_expense:', err);
        }
    }

    const humanSummary = buildHumanSummaryPl({
        reasons: uniqueReasons,
        vendorCheck: params.vendorCheck,
        duplicateConflict: params.duplicateConflict,
        secondPassReport: params.secondPassReport,
        draft: params.draftContract,
    });

    const item: RecoveryQueueItem = {
        id: queueId,
        created_at: nowIso,
        updated_at: nowIso,
        status: 'PENDING',
        source_origin: params.sourceOrigin,
        driver_submission_mode: params.driverSubmissionMode ?? null,
        biuro_upload_mode: params.biuroUploadMode ?? null,
        submitted_by_uid: params.submittedByUid ?? null,
        submitted_by_name: params.submittedByName ?? null,
        reasons: uniqueReasons,
        primary_reason: primaryReason,
        human_summary_pl: humanSummary,
        source_file: params.sourceFile ?? null,
        driver_note_text: params.driverNoteText ?? null,
        driver_audio_transcript: params.driverAudioTranscript ?? null,
        linked_site_expense_id: effectiveSiteExpenseId,
        vendor_check: params.vendorCheck ?? null,
        second_pass_report: params.secondPassReport ?? null,
        duplicate_conflict: params.duplicateConflict ?? null,
        extracted_payload: params.extractedPayload ?? null,
        draft_contract: params.draftContract,
    };

    await queueRef.set(item);

    void recordBlackboxEvent({
        document_date: params.draftContract.issue_date || getTodayWarsaw(),
        actor: params.sourceOrigin === 'DRIVER_APP' ? 'DRIVER' : 'SYSTEM',
        event_type: 'DOC_INGESTED',
        entity: {
            kind: params.draftContract.doc_kind === 'WZ' ? 'WZ' : 'INVOICE',
            id: queueId,
            number: params.draftContract.document_number || null,
            site_id: params.draftContract.target_site_id || null,
            vendor_nip: params.draftContract.vendor_nip || null,
        },
        reason_code: `RECOVERY_QUEUE:${primaryReason}`,
        evidence: {
            reasons: uniqueReasons,
            linked_site_expense_id: effectiveSiteExpenseId,
        },
    });

    return item;
}

export async function listRecoveryQueue(
    status: RecoveryQueueStatus | 'ALL' = 'PENDING',
    limitCount = 100
): Promise<RecoveryQueueItem[]> {
    try {
        const query =
            status === 'ALL'
                ? adminDb.collection(RECOVERY_COLLECTION).orderBy('created_at', 'desc').limit(limitCount)
                : adminDb
                    .collection(RECOVERY_COLLECTION)
                    .where('status', '==', status)
                    .limit(limitCount);

        const snap = await query.get();
        const rows = snap.docs.map(d => ({ ...(d.data() as RecoveryQueueItem), id: d.id }));
        rows.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

        if (status === 'PENDING' && rows.some(r => r.draft_contract && !r.draft_contract.target_site_id)) {
            try {
                const [sitesSnap, siteAliases] = await Promise.all([
                    adminDb.collection('sites').get(),
                    loadSiteAliases(),
                ]);
                const activeSites: SiteRecord[] = sitesSnap.docs.map(d => ({
                    id: d.id,
                    ...(d.data() as Omit<SiteRecord, 'id'>),
                }));
                for (const row of rows) {
                    if (!row.draft_contract || row.draft_contract.target_site_id) continue;
                    const rawHint = (
                        row.draft_contract.target_site_name ||
                        row.extracted_payload?.document?.target_site_hint ||
                        ''
                    ).trim();
                    if (!rawHint || rawHint.toUpperCase() === 'NIE PRZYPISANO') continue;
                    const matched = matchSiteFromHint(rawHint, activeSites, siteAliases);
                    if (matched.status === 'MATCHED' && matched.matchedSiteId) {
                        row.draft_contract.target_site_id = matched.matchedSiteId;
                        row.draft_contract.target_site_name = matched.matchedSiteName;
                        adminDb
                            .collection(RECOVERY_COLLECTION)
                            .doc(row.id)
                            .update({
                                'draft_contract.target_site_id': matched.matchedSiteId,
                                'draft_contract.target_site_name': matched.matchedSiteName,
                            })
                            .catch(() => {});
                    }
                }
            } catch (aliasErr) {
                console.warn('[RecoveryQueue] auto-match site aliases warning:', aliasErr);
            }
        }

        return rows;
    } catch (err) {
        console.warn('[RecoveryQueue] listRecoveryQueue error:', err);
        return [];
    }
}

export async function getPendingRecoveryCount(): Promise<number> {
    try {
        const snap = await adminDb
            .collection(RECOVERY_COLLECTION)
            .where('status', '==', 'PENDING')
            .select('status')
            .get();
        return snap.size;
    } catch {
        return 0;
    }
}

function draftToCanonicalPayload(
    draft: RecoveryDraftContract,
    originalPayload?: CanonicalIngestPayload | null
): CanonicalIngestPayload {
    const mappedType: CanonicalIngestPayload['document']['type'] =
        draft.doc_kind === 'WZ' ? 'WZ' : 'FAKTURA';

    return {
        meta: {
            ingest_id: originalPayload?.meta?.ingest_id || `ING-HITL-${Date.now()}`,
            timestamp: new Date().toISOString(),
            source_type: originalPayload?.meta?.source_type || 'SCAN_VISION',
            processed_by_agent: 'Biuro-HITL-Editor',
            fallback_occurred: true,
            fallback_reason: 'Zatwierdzone i zweryfikowane w Biurze (Sprawdź)',
            cost_usd: originalPayload?.meta?.cost_usd || 0,
            confidence_score: 1.0,
            execution_time_ms: originalPayload?.meta?.execution_time_ms || 0,
        },
        document: {
            type: mappedType,
            number: draft.document_number.trim(),
            issue_date: draft.issue_date.trim() || getTodayWarsaw(),
            delivery_date: draft.delivery_date || null,
            seller: {
                name: draft.vendor_name.trim(),
                nip: cleanNip(draft.vendor_nip),
            },
            buyer: {
                name: draft.buyer_name || originalPayload?.document?.buyer?.name || 'PESAM',
                nip: draft.buyer_nip || originalPayload?.document?.buyer?.nip || null,
            },
            target_site_hint: draft.target_site_name || originalPayload?.document?.target_site_hint || null,
            ksef_id: originalPayload?.document?.ksef_id || null,
            referenced_wz_numbers: originalPayload?.document?.referenced_wz_numbers || [],
            invoice_category:
                draft.invoice_category === 'UNKNOWN' ? 'MATERIAL_PURCHASE' : draft.invoice_category,
        },
        items: draft.items.map((it, idx) => ({
            lp: it.lp || idx + 1,
            raw_name: it.raw_name.trim() || `Pozycja ${idx + 1}`,
            quantity: Number.isFinite(it.quantity) ? it.quantity : 0,
            raw_unit: it.raw_unit.trim() || 'szt',
            unit_price_net: it.unit_price_net,
            total_net: it.total_net,
            vat_rate: it.vat_rate,
        })),
        totals: {
            total_net: draft.total_net,
            total_vat: draft.total_vat,
            total_gross: draft.total_gross,
            currency: originalPayload?.totals?.currency || 'PLN',
        },
    };
}

export async function approveRecoveryItem(params: {
    queueId: string;
    editedContract: RecoveryDraftContract;
    resolutionAction?: 'APPROVED_NEW' | 'REPLACED_EXISTING';
    approvedByUid?: string | null;
    approvedByName?: string | null;
}): Promise<{
    success: boolean;
    targetCollection: 'reconciled_deliveries' | 'reconciled_invoices' | 'site_expenses';
    targetId: string;
}> {
    const queueRef = adminDb.collection(RECOVERY_COLLECTION).doc(params.queueId);
    const snap = await queueRef.get();
    if (!snap.exists) {
        throw new Error('Nie znaleziono zgłoszenia w kolejce Biura.');
    }
    const item = snap.data() as RecoveryQueueItem;
    const draft = params.editedContract;

    const cleanedNip = cleanNip(draft.vendor_nip);
    const nipCheck = validatePolishNip(cleanedNip);
    if (!nipCheck.valid) {
        throw new Error(`Popraw NIP sprzedawcy przed zapisem (${nipCheck.reason || 'niepoprawny NIP'}).`);
    }
    if (!draft.vendor_name?.trim()) {
        throw new Error('Uzupełnij nazwę sprzedawcy przed zapisem kontraktu.');
    }
    if (!draft.document_number?.trim()) {
        throw new Error('Uzupełnij numer dokumentu przed zapisem kontraktu.');
    }
    if (draft.doc_kind !== 'FAKTURA_KONCOWA' && !draft.target_site_id) {
        throw new Error('Wybierz docelową budowę przed zapisem kontraktu.');
    }

    const normalizedDraft: RecoveryDraftContract = {
        ...draft,
        vendor_nip: nipCheck.cleaned,
        vendor_name: draft.vendor_name.trim(),
        document_number: draft.document_number.trim(),
        issue_date: (draft.issue_date || getTodayWarsaw()).trim(),
        invoice_category:
            draft.invoice_category === 'UNKNOWN' ? 'MATERIAL_PURCHASE' : draft.invoice_category,
    };

    // Rejestracja / aktualizacja stałego kontrahenta oraz dopisanie nowego szkieletu WZ
    await registerOrUpdateVerifiedVendor({
        nip: normalizedDraft.vendor_nip,
        canonicalName: normalizedDraft.vendor_name,
        aliasName: item.vendor_check?.original_ocr_name || null,
        wzNumber: normalizedDraft.document_number,
        docType: normalizedDraft.doc_kind === 'WZ' ? 'WZ' : 'FAKTURA',
        defaultCategory:
            normalizedDraft.invoice_category === 'SUBCONTRACTOR_SERVICE'
                ? 'SUBCONTRACTOR_SERVICE'
                : 'MATERIAL_PURCHASE',
        billingHints: normalizedDraft.vendor_billing_hints ?? null,
        approvedByName: params.approvedByName || 'Biuro',
    });

    const canonical = draftToCanonicalPayload(normalizedDraft, item.extracted_payload);
    let targetCollection: 'reconciled_deliveries' | 'reconciled_invoices' | 'site_expenses';
    let targetId = '';

    const siteAliases = await loadSiteAliases();
    let policy = DEFAULT_BIURO_MATCHING_POLICY;
    try {
        const pSnap = await adminDb.doc('settings/biuro_matching_policy').get();
        if (pSnap.exists) policy = pSnap.data() as BiuroMatchingPolicy;
    } catch {
        // default
    }

    if (normalizedDraft.doc_kind === 'PARAGON') {
        targetCollection = 'site_expenses';
        const amount = normalizedDraft.total_gross ?? normalizedDraft.total_net ?? 0;
        const title =
            normalizedDraft.items.slice(0, 2).map(i => i.raw_name).filter(Boolean).join(', ') ||
            normalizedDraft.purpose_note ||
            `Paragon ${normalizedDraft.document_number}`;

        if (item.linked_site_expense_id) {
            targetId = item.linked_site_expense_id;
            await adminDb.collection('site_expenses').doc(targetId).set(
                {
                    siteId: normalizedDraft.target_site_id || 'BAZA_NAPRAWY',
                    siteName: normalizedDraft.target_site_name || 'Budowa',
                    title,
                    category: normalizedDraft.is_repair_expense ? 'NAPRAWA' : 'ZAKUP',
                    amount: Math.round(amount * 100) / 100,
                    awaiting_amount: amount <= 0,
                    date: normalizedDraft.issue_date,
                    notes: normalizedDraft.purpose_note || normalizedDraft.driver_comment || '',
                    linked_doc_type: 'PARAGON',
                    linked_doc_id: targetId,
                    linked_doc_no: normalizedDraft.document_number,
                    vendor_name: normalizedDraft.vendor_name,
                    vendor_nip: normalizedDraft.vendor_nip,
                    biuro_verified: {
                        is_verified: true,
                        verified_at: new Date().toISOString(),
                        verified_by: params.approvedByName || 'Biuro',
                        verified_by_uid: params.approvedByUid || null,
                    },
                    ...(item.manager_signature?.is_signed ? { manager_signature: item.manager_signature } : {}),
                    ...(item.manager_dispute ? { manager_dispute: item.manager_dispute } : {}),
                    ...(item.source_file
                    ? {
                        source_file: {
                            ...item.source_file,
                            expires_at:
                                item.source_file.expires_at ||
                                new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
                        },
                    }
                    : {}),
                    updatedAt: new Date().toISOString(),
                },
                { merge: true }
            );
        } else {
            targetId = await createPendingSiteExpense({
                siteId: normalizedDraft.target_site_id || 'BAZA_NAPRAWY',
                siteName: normalizedDraft.target_site_name || 'Budowa',
                title,
                category: normalizedDraft.is_repair_expense ? 'NAPRAWA' : 'ZAKUP',
                amount,
                awaitingAmount: amount <= 0,
                date: normalizedDraft.issue_date,
                notes: normalizedDraft.purpose_note || normalizedDraft.driver_comment || '',
                sourceType: 'PARAGON',
                linkedDocType: 'PARAGON',
                linkedDocNo: normalizedDraft.document_number,
                vendorName: normalizedDraft.vendor_name,
                vendorNip: normalizedDraft.vendor_nip,
                sourceFile: item.source_file || null,
                itemsPreview: normalizedDraft.items.map(it => ({
                    name: it.raw_name,
                    quantity: it.quantity,
                    unit: it.raw_unit,
                    total_net: it.total_net,
                })),
                reportedByUid: item.submitted_by_uid || 'DRIVER_APP',
                reportedByName: item.submitted_by_name || 'Kierowca',
            });
            await adminDb.collection('site_expenses').doc(targetId).set(
                {
                    biuro_verified: {
                        is_verified: true,
                        verified_at: new Date().toISOString(),
                        verified_by: params.approvedByName || 'Biuro',
                        verified_by_uid: params.approvedByUid || null,
                    },
                    manager_signature: item.manager_signature?.is_signed
                        ? item.manager_signature
                        : { is_signed: false },
                    ...(item.manager_dispute ? { manager_dispute: item.manager_dispute } : {}),
                },
                { merge: true }
            );
        }
    } else if (normalizedDraft.doc_kind === 'WZ') {
        targetCollection = 'reconciled_deliveries';
        const reconciledDelivery = await Module2Orchestrator.process({
            canonicalPayload: canonical,
            driverAudioNote: normalizedDraft.driver_comment
                ? {
                    text: normalizedDraft.driver_comment,
                    driverName: item.submitted_by_name || 'Kierowca',
                    siteId: normalizedDraft.target_site_id,
                    siteHint: normalizedDraft.target_site_name,
                }
                : undefined,
            explicitSiteId: normalizedDraft.target_site_id,
            explicitSiteName: normalizedDraft.target_site_name,
            driverConfirmedPhoto: item.source_origin === 'DRIVER_APP',
            driverNoteComment: normalizedDraft.driver_comment || null,
            policy,
            persistToFirestore: true,
            siteAliases,
            sourceFile: item.source_file
                ? {
                    ...item.source_file,
                    expires_at:
                        item.source_file.expires_at ||
                        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
                }
                : undefined,
        });

        targetId = reconciledDelivery.reconciliation_id;

        // Przy decyzji "Zastąp istniejący", usuń stary duplikat jeśli miał inne ID dokumentu
        if (
            params.resolutionAction === 'REPLACED_EXISTING' &&
            item.duplicate_conflict?.collection === 'reconciled_deliveries' &&
            item.duplicate_conflict.existing_doc_id &&
            item.duplicate_conflict.existing_doc_id !== targetId
        ) {
            await adminDb
                .collection('reconciled_deliveries')
                .doc(item.duplicate_conflict.existing_doc_id)
                .delete()
                .catch(() => { });
        }

        await adminDb.collection('reconciled_deliveries').doc(targetId).set(
            {
                metadata: {
                    status: 'MANUALLY_APPROVED',
                },
                biuro_verified: {
                    is_verified: true,
                    verified_at: new Date().toISOString(),
                    verified_by: params.approvedByName || 'Biuro',
                    verified_by_uid: params.approvedByUid || null,
                },
                ...(item.manager_signature?.is_signed ? { manager_signature: item.manager_signature } : {}),
                ...(item.manager_dispute ? { manager_dispute: item.manager_dispute } : {}),
            },
            { merge: true }
        );

        // Przelicz oczekujące faktury V1 w tle, aby nie blokować i nie zawieszać przycisku "Zatwierdź" w Biurze.
        if (normalizedDraft.vendor_nip) {
            void reconcilePendingInvoicesForVendor(normalizedDraft.vendor_nip).catch(err => {
                console.warn('[recovery-queue] reconcilePendingInvoicesForVendor warning:', err);
            });
        }
    } else {
        // FAKTURA_BEZ_WZ lub FAKTURA_KONCOWA
        targetCollection = 'reconciled_invoices';
        const resolvedInv = await resolveInvoiceDocRef(
            normalizedDraft.vendor_nip,
            normalizedDraft.document_number
        );
        targetId = resolvedInv.docId;
        const invRef = resolvedInv.ref;

        const netTotal =
            normalizedDraft.total_net ??
            normalizedDraft.items.reduce((s, it) => s + (it.total_net || 0), 0);

        if (normalizedDraft.doc_kind === 'FAKTURA_BEZ_WZ') {
            const isService = normalizedDraft.invoice_category === 'SUBCONTRACTOR_SERVICE';
            const record: KSeFMatchResult = {
                invoice_number: normalizedDraft.document_number,
                invoice_date: normalizedDraft.issue_date,
                delivery_date: normalizedDraft.delivery_date || null,
                vendor_nip: normalizedDraft.vendor_nip,
                vendor_name: normalizedDraft.vendor_name,
                buyer_nip: normalizedDraft.buyer_nip || null,
                invoice_category: normalizedDraft.invoice_category,
                billing_bucket: isService ? 'SUBCONTRACTOR' : 'DIRECT_NO_WZ',
                invoice_discounts_net: normalizedDraft.discount_or_transport_net ?? undefined,
                item_matches: normalizedDraft.items.map(it => ({
                    ksef_item_name: it.raw_name,
                    ksef_quantity: it.quantity,
                    ksef_unit: it.raw_unit,
                    ksef_price_net: it.unit_price_net ?? 0,
                    ksef_total_net: it.total_net ?? 0,
                    matched_quantity_total: it.quantity,
                    missing_quantity: 0,
                    matched_deliveries: [],
                    match_track: 'RAW',
                    wz_price_net: null,
                    variance_pct: null,
                    variance_amount: null,
                    status: 'AUTO_APPROVED',
                })),
                total_net_ksef: Math.round(netTotal * 100) / 100,
                total_net_wz_matched: 0,
                overall_status: isService ? 'SUBCONTRACTOR_SERVICE_APPROVED' : 'DIRECT_INVOICE_APPROVED',
                target_site: normalizedDraft.target_site_name,
                target_site_id: normalizedDraft.target_site_id,
                site_match_status: 'MATCHED',
                site_match_confidence: 100,
                site_match_method: 'MANUAL_HITL_APPROVED',
                ...(item.source_file
                    ? {
                        source_file: {
                            ...item.source_file,
                            expires_at:
                                item.source_file.expires_at ||
                                new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
                        },
                    }
                    : {}),
                biuro_verified: {
                    is_verified: true,
                    verified_at: new Date().toISOString(),
                    verified_by: params.approvedByName || 'Biuro',
                    verified_by_uid: params.approvedByUid || null,
                },
                manager_signature: item.manager_signature?.is_signed
                    ? item.manager_signature
                    : { is_signed: false },
                ...(item.manager_dispute ? { manager_dispute: item.manager_dispute } : {}),
            };

            await invRef.set({ ...record, updated_at: new Date().toISOString() });
        } else {
            // FAKTURA_KONCOWA — rozliczenie z istniejącymi WZ dostawcy
            await rollbackInvoiceAllocationsFromDeliveries(normalizedDraft.document_number);

            const delSnap = await adminDb
                .collection('reconciled_deliveries')
                .where('parties.vendor.nip', '==', normalizedDraft.vendor_nip)
                .limit(300)
                .get();
            const openDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);

            const aliasSnap = await adminDb
                .collection(`vendor_catalogs/${normalizedDraft.vendor_nip}/items`)
                .limit(200)
                .get()
                .catch(() => null);
            const vendorAliases = aliasSnap
                ? aliasSnap.docs.map(d => d.data() as VendorCatalogItem)
                : [];

            const notesSnap = await adminDb
                .collection('driver_wz_notes')
                .limit(150)
                .get()
                .catch(() => null);
            const driverNotes: DriverNoteCandidate[] = notesSnap
                ? notesSnap.docs.map(d => ({
                    id: d.id,
                    ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
                }))
                : [];

            const ksefInput = {
                invoice_number: normalizedDraft.document_number,
                invoice_date: normalizedDraft.issue_date,
                delivery_date: normalizedDraft.delivery_date || null,
                vendor_nip: normalizedDraft.vendor_nip,
                vendor_name: normalizedDraft.vendor_name,
                buyer_nip: normalizedDraft.buyer_nip || null,
                target_site_hint: normalizedDraft.target_site_name,
                site_candidate_ids: normalizedDraft.target_site_id ? [normalizedDraft.target_site_id] : [],
                referenced_wz_numbers: canonical.document.referenced_wz_numbers || [],
                items: normalizedDraft.items.map(it => ({
                    name: it.raw_name,
                    quantity: it.quantity,
                    unit: it.raw_unit,
                    unit_price_net: it.unit_price_net ?? 0,
                    total_net: it.total_net ?? 0,
                    vat_rate: it.vat_rate ?? undefined,
                })),
                total_net: Math.round(netTotal * 100) / 100,
            };

            const rawReconciled = KSeFReconciler.reconcileWithTier2Fallback({
                ksefInvoice: ksefInput,
                deliveries: openDeliveries,
                driverNotes,
                policy,
                vendorAliases,
                hasVendorWzHistory: openDeliveries.length > 0,
            });

            const orchOut = await runAutonomousReconciliationOrchestrator({
                initialResult: rawReconciled,
                ksefInvoiceInput: ksefInput,
                deliveries: openDeliveries,
                driverNotes,
                vendorAliases,
                vendorBillingHints: normalizedDraft.vendor_billing_hints ?? null,
                policy,
                persistAliases: true,
            });
            const reconciled = orchOut.updatedResult;

            if (!reconciled.is_multi_site && normalizedDraft.target_site_id && normalizedDraft.target_site_name) {
                reconciled.target_site_id = normalizedDraft.target_site_id;
                reconciled.target_site = normalizedDraft.target_site_name;
                reconciled.site_match_status = 'MATCHED';
                reconciled.site_match_confidence = 100;
            }
            if (item.source_file) {
                reconciled.source_file = {
                    ...item.source_file,
                    expires_at:
                        item.source_file.expires_at ||
                        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
                };
            }
            reconciled.biuro_verified = {
                is_verified: true,
                verified_at: new Date().toISOString(),
                verified_by: params.approvedByName || 'Biuro',
                verified_by_uid: params.approvedByUid || null,
            };
            reconciled.manager_signature = item.manager_signature?.is_signed
                ? item.manager_signature
                : { is_signed: false };
            if (item.manager_dispute) {
                reconciled.manager_dispute = item.manager_dispute;
            }

            await invRef.set({ ...reconciled, updated_at: new Date().toISOString() });
            const allocSite = resolveInvoiceSiteForAllocation(reconciled);
            await applyInvoiceAllocationsToDeliveries(
                reconciled.invoice_number,
                reconciled.item_matches,
                allocSite ?? undefined
            );
        }

        if (
            params.resolutionAction === 'REPLACED_EXISTING' &&
            item.duplicate_conflict?.collection === 'reconciled_invoices' &&
            item.duplicate_conflict.existing_doc_id &&
            item.duplicate_conflict.existing_doc_id !== targetId
        ) {
            await adminDb
                .collection('reconciled_invoices')
                .doc(item.duplicate_conflict.existing_doc_id)
                .delete()
                .catch(() => { });
        }
    }

    // Aktualizacja lub utworzenie powiązanego wpisu naprawy w `site_expenses` (link do kontraktu, bez dublowania zdjęć WZ)
    if (normalizedDraft.is_repair_expense && normalizedDraft.doc_kind !== 'PARAGON') {
        const repairAmount = normalizedDraft.total_gross ?? normalizedDraft.total_net ?? 0;
        if (item.linked_site_expense_id) {
            await adminDb
                .collection('site_expenses')
                .doc(item.linked_site_expense_id)
                .set(
                    {
                        siteId: normalizedDraft.target_site_id || 'BAZA_NAPRAWY',
                        siteName: normalizedDraft.target_site_name || 'Budowa',
                        linked_doc_id: targetId,
                        linked_doc_no: normalizedDraft.document_number,
                        vendor_name: normalizedDraft.vendor_name,
                        vendor_nip: normalizedDraft.vendor_nip,
                        notes: normalizedDraft.purpose_note || normalizedDraft.driver_comment || '',
                        source_file: null,
                        ...(repairAmount > 0 ? { amount: Math.round(repairAmount * 100) / 100, awaiting_amount: false } : {}),
                        updatedAt: new Date().toISOString(),
                    },
                    { merge: true }
                )
                .catch(() => { });
        } else if (normalizedDraft.target_site_id) {
            await createPendingSiteExpense({
                siteId: normalizedDraft.target_site_id,
                siteName: normalizedDraft.target_site_name || 'Budowa',
                title:
                    normalizedDraft.items.slice(0, 2).map(i => i.raw_name).filter(Boolean).join(', ') ||
                    normalizedDraft.purpose_note ||
                    `Naprawa (${normalizedDraft.document_number})`,
                category: 'NAPRAWA',
                amount: repairAmount,
                awaitingAmount: repairAmount <= 0,
                date: normalizedDraft.issue_date,
                notes: normalizedDraft.purpose_note || normalizedDraft.driver_comment || '',
                sourceType: normalizedDraft.doc_kind === 'WZ' ? 'WZ_REPAIR' : 'FV_REPAIR',
                linkedDocType: normalizedDraft.doc_kind === 'WZ' ? 'WZ' : 'FAKTURA',
                linkedDocId: targetId,
                linkedDocNo: normalizedDraft.document_number,
                vendorName: normalizedDraft.vendor_name,
                vendorNip: normalizedDraft.vendor_nip,
                sourceFile: null,
                itemsPreview: normalizedDraft.items.slice(0, 8).map(it => ({
                    name: it.raw_name,
                    quantity: it.quantity,
                    unit: it.raw_unit,
                    total_net: it.total_net,
                })),
                reportedByUid: item.submitted_by_uid || 'DRIVER_APP',
                reportedByName: item.submitted_by_name || 'Kierowca',
            }).catch(() => { });
        }

        if (repairAmount > 0) {
            await syncLinkedSiteExpensesAmount({
                linkedDocIds: [targetId, params.queueId],
                linkedDocNos: [normalizedDraft.document_number],
                amount: repairAmount,
                invoiceNo: normalizedDraft.doc_kind === 'WZ' ? undefined : normalizedDraft.document_number,
            }).catch(() => { });
        }
    }

    await queueRef.set(
        {
            status: 'APPROVED',
            updated_at: new Date().toISOString(),
            resolved_at: new Date().toISOString(),
            resolved_by_uid: params.approvedByUid || null,
            resolved_by_name: params.approvedByName || 'Biuro',
            resolution_action: params.resolutionAction || 'APPROVED_NEW',
            resolution_target_collection: targetCollection,
            resolution_target_id: targetId,
            draft_contract: normalizedDraft,
        },
        { merge: true }
    );

    // Propaguj przypisaną budowę do innych oczekujących zgłoszeń z tą samą wskazówką (np. "TC")
    const originalHint = (
        item.draft_contract?.target_site_name ||
        item.extracted_payload?.document?.target_site_hint ||
        ''
    ).trim();
    if (
        normalizedDraft.target_site_id &&
        normalizedDraft.target_site_name &&
        originalHint &&
        !item.draft_contract?.target_site_id
    ) {
        const normHint = originalHint.toLowerCase();
        try {
            const pendingSnap = await adminDb
                .collection(RECOVERY_COLLECTION)
                .where('status', '==', 'PENDING')
                .limit(100)
                .get();
            const batch = adminDb.batch();
            let propagated = 0;
            for (const pDoc of pendingSnap.docs) {
                if (pDoc.id === params.queueId) continue;
                const pData = pDoc.data() as RecoveryQueueItem;
                if (pData.draft_contract?.target_site_id) continue;
                const pHint = (
                    pData.draft_contract?.target_site_name ||
                    pData.extracted_payload?.document?.target_site_hint ||
                    ''
                )
                    .trim()
                    .toLowerCase();
                if (pHint && pHint === normHint) {
                    batch.update(pDoc.ref, {
                        'draft_contract.target_site_id': normalizedDraft.target_site_id,
                        'draft_contract.target_site_name': normalizedDraft.target_site_name,
                    });
                    propagated++;
                }
            }
            if (propagated > 0) {
                await batch.commit();
            }
        } catch (propErr) {
            console.warn('[recovery-queue] propagate site hint warning:', propErr);
        }
    }

    if (targetCollection === 'reconciled_deliveries' || targetCollection === 'reconciled_invoices') {
        void enqueueDocumentForV2Enrichment({
            source_collection: targetCollection,
            source_doc_id: targetId,
            document_number: normalizedDraft.document_number || null,
            vendor_nip: normalizedDraft.vendor_nip || null,
            vendor_name: normalizedDraft.vendor_name || null,
            declared_site_id: normalizedDraft.target_site_id || null,
            printed_site_hint: normalizedDraft.target_site_name || null,
            storage_path: item.source_file?.storage_path || null,
            mime_type: item.source_file?.mime_type || null,
            driver_clicked_mode: item.driver_submission_mode || null,
        }).catch(() => { });
    }

    return {
        success: true,
        targetCollection,
        targetId,
    };
}

export async function rejectRecoveryItem(params: {
    queueId: string;
    action: 'REJECTED_DUPLICATE' | 'REJECTED_INVALID';
    reason?: string | null;
    rejectedByUid?: string | null;
    rejectedByName?: string | null;
}): Promise<void> {
    const queueRef = adminDb.collection(RECOVERY_COLLECTION).doc(params.queueId);
    const snap = await queueRef.get();
    if (!snap.exists) {
        throw new Error('Nie znaleziono zgłoszenia w kolejce Biura.');
    }
    const item = snap.data() as RecoveryQueueItem;
    const nowIso = new Date().toISOString();

    // Jeśli zgłoszenie było duplikatem i utworzyło tymczasowy wpis w site_expenses, oznaczamy go jako odrzucony
    if (params.action === 'REJECTED_DUPLICATE' && item.linked_site_expense_id) {
        await adminDb
            .collection('site_expenses')
            .doc(item.linked_site_expense_id)
            .set(
                {
                    approval_status: 'REJECTED',
                    rejectedByUid: params.rejectedByUid || 'BIURO',
                    rejectedByName: params.rejectedByName || 'Biuro',
                    rejectedAt: nowIso,
                    rejectedReason: params.reason || 'Odrzucony duplikat w kolejce Biura',
                },
                { merge: true }
            )
            .catch(() => { });
    }

    await queueRef.set(
        {
            status: 'REJECTED',
            updated_at: nowIso,
            resolved_at: nowIso,
            resolved_by_uid: params.rejectedByUid || null,
            resolved_by_name: params.rejectedByName || 'Biuro',
            resolution_action: params.action,
            rejection_reason: params.reason || (params.action === 'REJECTED_DUPLICATE' ? 'Duplikat dokumentu' : 'Odrzucono przez Biuro'),
        },
        { merge: true }
    );
}
