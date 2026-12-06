// src/lib/biuro/ingestion-gate.ts
//
// Bramka przedksięgowa spinająca nowy potok dokumentów:
// 1. Pamięć stałych kontrahentów (NIP + embedding nazwy + autokorekta + nowy vs stały)
// 2. Walidacja Gatekeeper + warunkowy 2. agent Vision (tylko przy anomaliach)
// 3. Wykrywanie duplikatu biznesowego (NIP + numer) bez cichego nadpisywania
// 4. Sprawdzenie kompletności kontraktu (zakaz zapisywania półpustych dokumentów)

import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
    BiuroUploadMode,
    DriverSubmissionMode,
    RecoveryDraftContract,
    RecoveryDuplicateConflict,
    RecoveryQueueReason,
    RecoverySecondPassReport,
    RecoveryVendorCheck,
} from '@/types/biuro/recoveryQueue.types';
import { GatekeeperAgent, type GatekeeperVerdict } from '@/lib/biuro/ingestion/gatekeeper.agent';
import {
    registerOrUpdateVerifiedVendor,
    resolveAndAutoCorrectVendor,
} from '@/lib/biuro/contractor-memory';
import { runConditionalSecondPass } from '@/lib/biuro/second-pass-verifier';
import {
    buildDraftContractFromPayload,
    findBusinessDuplicate,
} from '@/lib/biuro/recovery-queue.service';
import { matchSiteFromHint, type SiteAliasRule, type SiteRecord } from '@/lib/biuro/site-matcher';

export interface EvaluateIngestionGateParams {
    payload: CanonicalIngestPayload;
    driverSubmissionMode?: DriverSubmissionMode | null;
    biuroUploadMode?: BiuroUploadMode | null;
    explicitSiteId?: string | null;
    explicitSiteName?: string | null;
    driverNoteComment?: string | null;
    isRepairExpense?: boolean;
    purposeNote?: string | null;
    fileBuffer?: Buffer | null;
    mimeType?: string | null;
    fileName?: string | null;
    sites: SiteRecord[];
    siteAliases: SiteAliasRule[];
    /** Jeśli true (np. previewOnly), nie wywołujemy sprawdzenia duplikatów ani nie modyfikujemy bazy */
    isPreviewOnly?: boolean;
}

export interface IngestionGateOutcome {
    payload: CanonicalIngestPayload;
    docKind: RecoveryDraftContract['doc_kind'];
    vendorCheck: RecoveryVendorCheck;
    gatekeeperVerdict: GatekeeperVerdict;
    secondPassReport: RecoverySecondPassReport;
    duplicateConflict: RecoveryDuplicateConflict | null;
    queueReasons: RecoveryQueueReason[];
    shouldQueueForBiuro: boolean;
    resolvedSiteId: string | null;
    resolvedSiteName: string | null;
    draftContract: RecoveryDraftContract;
}

export function resolveDocKindFromModes(params: {
    payload: CanonicalIngestPayload;
    driverSubmissionMode?: DriverSubmissionMode | null;
    biuroUploadMode?: BiuroUploadMode | null;
}): RecoveryDraftContract['doc_kind'] {
    if (params.driverSubmissionMode === 'PARAGON') return 'PARAGON';
    if (params.driverSubmissionMode === 'DIRECT_NO_WZ') return 'FAKTURA_BEZ_WZ';
    if (params.driverSubmissionMode === 'WZ') return 'WZ';

    const rawType = params.payload.document?.type;
    if (params.biuroUploadMode === 'FINAL_INVOICE_FOR_WZ') {
        return rawType === 'WZ' ? 'WZ' : 'FAKTURA_KONCOWA';
    }
    if (params.biuroUploadMode === 'DIRECT_DOCUMENT') {
        if (rawType === 'WZ') return 'WZ';
        return 'FAKTURA_BEZ_WZ';
    }

    return rawType === 'WZ' ? 'WZ' : 'FAKTURA_KONCOWA';
}

export async function evaluateIngestionGate(
    params: EvaluateIngestionGateParams
): Promise<IngestionGateOutcome> {
    let payload: CanonicalIngestPayload = {
        ...params.payload,
        document: {
            ...params.payload.document,
            seller: { ...params.payload.document.seller },
            buyer: { ...params.payload.document.buyer },
        },
        totals: { ...params.payload.totals },
    };

    let docKind = resolveDocKindFromModes({
        payload,
        driverSubmissionMode: params.driverSubmissionMode,
        biuroUploadMode: params.biuroUploadMode,
    });

    // Wymuszenie spójności typu w payloadzie przy trybach bezpośrednich Kierowcy
    if (docKind === 'WZ') {
        payload.document.type = 'WZ';
    } else if (docKind === 'FAKTURA_BEZ_WZ' || docKind === 'FAKTURA_KONCOWA') {
        if (payload.document.type === 'NIEZNANY' || payload.document.type === 'NOTATKA_KIEROWCY') {
            payload.document.type = 'FAKTURA';
        }
    }

    // 1. Pamięć kontrahentów (NIP + embedding nazwy + autokorekta)
    let vendorRes = await resolveAndAutoCorrectVendor({
        ocrVendorName: payload.document?.seller?.name,
        ocrVendorNip: payload.document?.seller?.nip,
        docNumber: payload.document?.number,
        docType: docKind === 'WZ' ? 'WZ' : 'FAKTURA',
    });

    if (vendorRes.resolvedName) {
        payload.document.seller.name = vendorRes.resolvedName;
    }
    if (vendorRes.resolvedNip) {
        payload.document.seller.nip = vendorRes.resolvedNip;
    }
    if (
        (!payload.document.invoice_category || payload.document.invoice_category === 'UNKNOWN') &&
        vendorRes.matchedProfile?.default_invoice_category
    ) {
        payload.document.invoice_category = vendorRes.matchedProfile.default_invoice_category;
    }

    // 2. Walidacja Gatekeeper + warunkowy 2. agent (Escalation Only)
    const initialGatekeeper = GatekeeperAgent.validate(payload);
    const secondPass = await runConditionalSecondPass({
        payload,
        vendorCheck: vendorRes.vendorCheck,
        gatekeeperVerdict: initialGatekeeper,
        docKindHint: docKind,
        fileBuffer: params.fileBuffer,
        mimeType: params.mimeType,
        fileName: params.fileName,
    });

    payload = secondPass.payload;

    // Jeśli 2. agent poprawił NIP/nazwę lub numer, ponownie dopasuj profil kontrahenta
    if (secondPass.report.triggered && (secondPass.report.corrected_fields?.length || 0) > 0) {
        vendorRes = await resolveAndAutoCorrectVendor({
            ocrVendorName: payload.document?.seller?.name,
            ocrVendorNip: payload.document?.seller?.nip,
            docNumber: payload.document?.number,
            docType: docKind === 'WZ' ? 'WZ' : 'FAKTURA',
        });
        if (vendorRes.resolvedName) payload.document.seller.name = vendorRes.resolvedName;
        if (vendorRes.resolvedNip) payload.document.seller.nip = vendorRes.resolvedNip;
    }

    // 3. Rozpoznanie budowy (jawny wybór kierowcy albo matcher po nazwie z dokumentu)
    let resolvedSiteId = params.explicitSiteId || null;
    let resolvedSiteName = params.explicitSiteName || null;
    if (!resolvedSiteId) {
        const sm = matchSiteFromHint(payload.document?.target_site_hint, params.sites, params.siteAliases);
        if (sm.status === 'MATCHED' && sm.matchedSiteId) {
            resolvedSiteId = sm.matchedSiteId;
            resolvedSiteName = sm.matchedSiteName;
        } else if (sm.rawSiteHint) {
            resolvedSiteName = sm.rawSiteHint;
        }
    }

    const draftContract = buildDraftContractFromPayload({
        payload,
        docKind,
        resolvedVendorName: payload.document?.seller?.name || vendorRes.resolvedName,
        resolvedVendorNip: payload.document?.seller?.nip || vendorRes.resolvedNip,
        targetSiteId: resolvedSiteId,
        targetSiteName: resolvedSiteName,
        driverComment: params.driverNoteComment || null,
        isRepairExpense: params.isRepairExpense,
        purposeNote: params.purposeNote || null,
        discountOrTransportNet: secondPass.report.detected_discount_or_transport_net ?? null,
    });

    if (params.isPreviewOnly) {
        return {
            payload,
            docKind,
            vendorCheck: vendorRes.vendorCheck,
            gatekeeperVerdict: secondPass.gatekeeperVerdict,
            secondPassReport: secondPass.report,
            duplicateConflict: null,
            queueReasons: [],
            shouldQueueForBiuro: false,
            resolvedSiteId,
            resolvedSiteName,
            draftContract,
        };
    }

    // 4. Wykrywanie duplikatów biznesowych (NIP + znormalizowany numer) bez cichego nadpisywania
    const duplicateConflict = await findBusinessDuplicate({
        vendorNip: draftContract.vendor_nip,
        documentNumber: draftContract.document_number,
        docKind,
    });

    // 5. Zbiór powodów do kolejki Biura ("🚨 Sprawdź") — zakaz zapisu niepełnych kontraktów
    const queueReasons: RecoveryQueueReason[] = [...secondPass.blockingReasons];

    if (duplicateConflict) {
        queueReasons.push('DUPLICATE_COLLISION');
    }

    if (vendorRes.vendorCheck.is_new_vendor) {
        queueReasons.push('NEW_VENDOR_CONFIRMATION');
    }

    // Brak docelowej budowy dla dokumentu bezpośredniego (WZ / Zakup bez WZ / Paragon)
    if (docKind !== 'FAKTURA_KONCOWA' && !resolvedSiteId) {
        queueReasons.push('INCOMPLETE_CONTRACT');
    }

    // Dla Paragonu wymagana dodatnia kwota, żeby koszt miał sens bez ręcznej edycji
    if (docKind === 'PARAGON') {
        const total = draftContract.total_gross ?? draftContract.total_net ?? 0;
        if (!Number.isFinite(total) || total <= 0) {
            queueReasons.push('INCOMPLETE_CONTRACT');
        }
    }

    const dedupedReasons = Array.from(new Set(queueReasons));
    const shouldQueueForBiuro = dedupedReasons.length > 0;

    // Jeśli dokument przechodzi automatycznie dla stałego kontrahenta -> zaktualizuj licznik i dopisz ew. nowy szkielet WZ
    if (!shouldQueueForBiuro && !vendorRes.vendorCheck.is_new_vendor && draftContract.vendor_nip) {
        void registerOrUpdateVerifiedVendor({
            nip: draftContract.vendor_nip,
            canonicalName: draftContract.vendor_name,
            aliasName: vendorRes.vendorCheck.original_ocr_name,
            wzNumber: draftContract.document_number,
            docType: docKind === 'WZ' ? 'WZ' : 'FAKTURA',
            approvedByName: 'Auto-Verified',
        }).catch(() => { });
    }

    return {
        payload,
        docKind,
        vendorCheck: vendorRes.vendorCheck,
        gatekeeperVerdict: secondPass.gatekeeperVerdict,
        secondPassReport: secondPass.report,
        duplicateConflict,
        queueReasons: dedupedReasons,
        shouldQueueForBiuro,
        resolvedSiteId,
        resolvedSiteName,
        draftContract,
    };
}
