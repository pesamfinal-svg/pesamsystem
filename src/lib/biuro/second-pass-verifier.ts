// src/lib/biuro/second-pass-verifier.ts
//
// Warunkowy 2. Agent Weryfikujący ("Escalation Only"):
// - NIE uruchamia się przy zwykłych, poprawnych dokumentach (oszczędność czasu i kosztów).
// - Odpala się WYŁĄCZNIE przy wykryciu anomalii:
//   1. Błędny / brakujący NIP sprzedawcy (po sprawdzeniu pamięci kontrahentów),
//   2. Podejrzany numer dokumentu (twarde reguły błędów OCR na numerze WZ / brak numeru),
//   3. Rozbieżność matematyczna > 1.5% (szukanie rabatu zbiorczego, transportu lub korekty na dole faktury/paragonu),
//   4. Braki kluczowych pól (data, sprzedawca, brak pozycji),
//   5. Niejednoznaczna kategoria: zakup materiałów vs usługa podwykonawcy.

import { GoogleGenAI, Type } from '@google/genai';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
    RecoveryQueueReason,
    RecoverySecondPassReport,
    RecoveryVendorCheck,
} from '@/types/biuro/recoveryQueue.types';
import { GatekeeperAgent, type GatekeeperVerdict } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { checkWzHardSanity, cleanNip, validatePolishNip } from '@/lib/biuro/contractor-memory';

const ai = new GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});

export interface SecondPassTriggerInput {
    payload: CanonicalIngestPayload;
    vendorCheck: RecoveryVendorCheck;
    gatekeeperVerdict: GatekeeperVerdict;
    docKindHint?: 'WZ' | 'FAKTURA_BEZ_WZ' | 'FAKTURA_KONCOWA' | 'PARAGON';
}

export interface SecondPassTriggerEvaluation {
    shouldTrigger: boolean;
    reasons: string[];
    hasGatekeeperDiscrepancy: boolean;
    hasInvalidNip: boolean;
    hasBadDocNumber: boolean;
    hasMissingFields: boolean;
    hasAmbiguousCategory: boolean;
}

export function evaluateSecondPassTriggers(input: SecondPassTriggerInput): SecondPassTriggerEvaluation {
    const { payload, vendorCheck, gatekeeperVerdict } = input;
    const reasons: string[] = [];

    const effectiveNip = cleanNip(payload.document?.seller?.nip);
    const nipCheck = validatePolishNip(effectiveNip);
    const hasInvalidNip = !vendorCheck.nip_valid && !nipCheck.valid;
    if (hasInvalidNip) {
        reasons.push(`Niepoprawny lub brakujący NIP sprzedawcy (${nipCheck.reason || 'brak'})`);
    }

    const docNum = (payload.document?.number || '').trim();
    const isWz = payload.document?.type === 'WZ' || input.docKindHint === 'WZ';
    const wzSanity = isWz ? checkWzHardSanity(docNum) : { ok: docNum.length > 0, issues: docNum ? [] : ['Brak numeru dokumentu'] };
    const hasBadDocNumber = !wzSanity.ok;
    if (hasBadDocNumber) {
        reasons.push(`Podejrzany numer dokumentu: ${wzSanity.issues.join('; ')}`);
    }

    const hasGatekeeperDiscrepancy = !gatekeeperVerdict.isValid && Boolean(gatekeeperVerdict.mathModel);
    if (hasGatekeeperDiscrepancy) {
        reasons.push(
            gatekeeperVerdict.reason ||
            `Rozbieżność sumy pozycji z nagłówkiem (${gatekeeperVerdict.mathDiscrepancyPct ?? '?'}%)`
        );
    }

    const missingList: string[] = [];
    if (!payload.document?.seller?.name?.trim()) missingList.push('nazwa sprzedawcy');
    if (!payload.document?.issue_date?.trim()) missingList.push('data wystawienia');
    if (!payload.items || payload.items.length === 0) missingList.push('pozycje dokumentu');
    const hasMissingFields = missingList.length > 0;
    if (hasMissingFields) {
        reasons.push(`Brakujące pola: ${missingList.join(', ')}`);
    }

    const cat = payload.document?.invoice_category;
    const hasAmbiguousCategory = !cat || cat === 'UNKNOWN';
    if (hasAmbiguousCategory) {
        reasons.push('Niejednoznaczny typ kosztu (zakup materiałów vs usługa podwykonawcy)');
    }

    return {
        shouldTrigger: reasons.length > 0,
        reasons,
        hasGatekeeperDiscrepancy,
        hasInvalidNip,
        hasBadDocNumber,
        hasMissingFields,
        hasAmbiguousCategory,
    };
}

export interface ConditionalSecondPassResult {
    payload: CanonicalIngestPayload;
    report: RecoverySecondPassReport;
    gatekeeperVerdict: GatekeeperVerdict;
    blockingReasons: RecoveryQueueReason[];
}

export async function runConditionalSecondPass(params: {
    payload: CanonicalIngestPayload;
    vendorCheck: RecoveryVendorCheck;
    gatekeeperVerdict: GatekeeperVerdict;
    docKindHint?: 'WZ' | 'FAKTURA_BEZ_WZ' | 'FAKTURA_KONCOWA' | 'PARAGON';
    fileBuffer?: Buffer | null;
    mimeType?: string | null;
    fileName?: string | null;
}): Promise<ConditionalSecondPassResult> {
    const evalResult = evaluateSecondPassTriggers({
        payload: params.payload,
        vendorCheck: params.vendorCheck,
        gatekeeperVerdict: params.gatekeeperVerdict,
        docKindHint: params.docKindHint,
    });

    if (!evalResult.shouldTrigger) {
        return {
            payload: params.payload,
            gatekeeperVerdict: params.gatekeeperVerdict,
            blockingReasons: [],
            report: {
                triggered: false,
                trigger_reasons: [],
                resolved_by_second_pass: false,
            },
        };
    }

    let updatedPayload: CanonicalIngestPayload = {
        ...params.payload,
        document: {
            ...params.payload.document,
            seller: { ...params.payload.document.seller },
            buyer: { ...params.payload.document.buyer },
        },
        totals: { ...params.payload.totals },
    };
    let secondPassNotes: string | null = null;
    let detectedDiscountOrTransport: number | null = null;
    const correctedFields: string[] = [];

    if (params.fileBuffer && params.fileBuffer.length > 0) {
        try {
            const effectiveMime =
                params.mimeType === 'application/pdf' || params.mimeType?.startsWith('image/')
                    ? params.mimeType
                    : params.fileName?.toLowerCase().endsWith('.pdf')
                        ? 'application/pdf'
                        : 'image/jpeg';

            const prompt = `Jesteś 2. Agentem Weryfikującym (audyt krzyżowy OCR) w systemie budowlanym PESAM.
Pierwszy odczyt wykrył następujące wątpliwości:
${evalResult.reasons.map(r => `- ${r}`).join('\n')}

Aktualnie odczytane dane z pierwszego przejścia:
- Typ dokumentu: ${updatedPayload.document.type}
- Numer dokumentu: ${updatedPayload.document.number || 'BRAK'}
- Data wystawienia: ${updatedPayload.document.issue_date || 'BRAK'}
- Sprzedawca: ${updatedPayload.document.seller?.name || 'BRAK'} (NIP: ${updatedPayload.document.seller?.nip || 'BRAK'})
- Kategoria: ${updatedPayload.document.invoice_category || 'UNKNOWN'}
- Suma netto z nagłówka: ${updatedPayload.totals?.total_net ?? 'BRAK'}
- Suma wyliczona z pozycji: ${params.gatekeeperVerdict.mathModel?.calculatedNet ?? 'BRAK'}

ZADANIE:
Spójrz bardzo dokładnie na załączony dokument (nagłówek, tabelę i dół dokumentu):
1. Zweryfikuj dokładnie numer dokumentu (bez pomyłek O/0, I/1, bez wklejania daty ani NIP-u), NIP sprzedawcy (10 cyfr) oraz nazwę sprzedawcy i datę wystawienia YYYY-MM-DD.
2. Określ jednoznacznie kategorię: "MATERIAL_PURCHASE" (zakup towarów/materiałów) albo "SUBCONTRACTOR_SERVICE" (usługa/robocizna/wynajem sprzętu/serwis).
3. ${evalResult.hasGatekeeperDiscrepancy
                    ? 'UWAGA NA ROZBIEŻNOŚĆ KWOTOWĄ: sprawdź dokładnie dół dokumentu (podsumowanie, rabat globalny, upust, skonto, koszt transportu/dostawy, kaucję lub zaokrąglenia) albo błędnie odczytaną kwotę netto pozycji lub kwoty Razem netto.'
                    : 'Zweryfikuj kwoty netto/VAT/brutto z podsumowania dokumentu.'
                }
Zwróć wyłącznie pola, co do których masz pewność z obrazu dokumentu.`;

            const response = await generateContentWithRetry(
                ai,
                {
                    model: 'gemini-2.5-flash',
                    contents: [
                        {
                            role: 'user',
                            parts: [
                                { text: prompt },
                                {
                                    inlineData: {
                                        mimeType: effectiveMime,
                                        data: params.fileBuffer.toString('base64'),
                                    },
                                },
                            ],
                        },
                    ],
                    config: {
                        temperature: 0.05,
                        responseMimeType: 'application/json',
                        responseSchema: {
                            type: Type.OBJECT,
                            properties: {
                                document_number: { type: Type.STRING, nullable: true },
                                issue_date: { type: Type.STRING, nullable: true },
                                seller_name: { type: Type.STRING, nullable: true },
                                seller_nip: { type: Type.STRING, nullable: true },
                                invoice_category: {
                                    type: Type.STRING,
                                    description: 'MATERIAL_PURCHASE lub SUBCONTRACTOR_SERVICE',
                                    nullable: true,
                                },
                                corrected_total_net: { type: Type.NUMBER, nullable: true },
                                corrected_total_vat: { type: Type.NUMBER, nullable: true },
                                corrected_total_gross: { type: Type.NUMBER, nullable: true },
                                discount_or_transport_net: {
                                    type: Type.NUMBER,
                                    description: 'Wykryty na dole dokumentu rabat (ujemny lub dodatni) albo koszt transportu wyjaśniający różnicę sumy',
                                    nullable: true,
                                },
                                verification_notes_pl: { type: Type.STRING },
                                confidence: { type: Type.NUMBER },
                            },
                            required: ['verification_notes_pl', 'confidence'],
                        },
                    },
                },
                { label: `SecondPass:${params.fileName || updatedPayload.document.number || 'doc'}` }
            );

            const parsed = JSON.parse(response.text || '{}') as {
                document_number?: string | null;
                issue_date?: string | null;
                seller_name?: string | null;
                seller_nip?: string | null;
                invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | null;
                corrected_total_net?: number | null;
                corrected_total_vat?: number | null;
                corrected_total_gross?: number | null;
                discount_or_transport_net?: number | null;
                verification_notes_pl?: string;
                confidence?: number;
            };

            secondPassNotes = parsed.verification_notes_pl || null;

            if (parsed.document_number && parsed.document_number.trim() && parsed.document_number.trim() !== updatedPayload.document.number) {
                updatedPayload.document.number = parsed.document_number.trim();
                correctedFields.push('document_number');
            }
            if (parsed.issue_date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.issue_date.trim()) && parsed.issue_date.trim() !== updatedPayload.document.issue_date) {
                updatedPayload.document.issue_date = parsed.issue_date.trim();
                correctedFields.push('issue_date');
            }
            if (parsed.seller_name && parsed.seller_name.trim() && parsed.seller_name.trim() !== updatedPayload.document.seller?.name) {
                updatedPayload.document.seller.name = parsed.seller_name.trim();
                correctedFields.push('seller_name');
            }
            if (parsed.seller_nip) {
                const cleaned2 = cleanNip(parsed.seller_nip);
                if (validatePolishNip(cleaned2).valid && cleaned2 !== cleanNip(updatedPayload.document.seller?.nip)) {
                    updatedPayload.document.seller.nip = cleaned2;
                    correctedFields.push('seller_nip');
                }
            }
            if (parsed.invoice_category === 'MATERIAL_PURCHASE' || parsed.invoice_category === 'SUBCONTRACTOR_SERVICE') {
                if (updatedPayload.document.invoice_category !== parsed.invoice_category) {
                    updatedPayload.document.invoice_category = parsed.invoice_category;
                    correctedFields.push('invoice_category');
                }
            }
            if (typeof parsed.corrected_total_net === 'number' && Number.isFinite(parsed.corrected_total_net)) {
                if (updatedPayload.totals.total_net !== parsed.corrected_total_net) {
                    updatedPayload.totals.total_net = parsed.corrected_total_net;
                    correctedFields.push('total_net');
                }
            }
            if (typeof parsed.corrected_total_vat === 'number' && Number.isFinite(parsed.corrected_total_vat)) {
                updatedPayload.totals.total_vat = parsed.corrected_total_vat;
            }
            if (typeof parsed.corrected_total_gross === 'number' && Number.isFinite(parsed.corrected_total_gross)) {
                updatedPayload.totals.total_gross = parsed.corrected_total_gross;
            }
            if (typeof parsed.discount_or_transport_net === 'number' && Number.isFinite(parsed.discount_or_transport_net) && parsed.discount_or_transport_net !== 0) {
                detectedDiscountOrTransport = Math.round(parsed.discount_or_transport_net * 100) / 100;
                correctedFields.push('discount_or_transport_net');
            }
        } catch (err) {
            secondPassNotes = `Nie udało się wykonać 2. weryfikacji Vision: ${err instanceof Error ? err.message : String(err)}`;
        }
    } else {
        secondPassNotes = 'Brak obrazu źródłowego do ponownego odczytu przez 2. agenta — przekazano do weryfikacji w Biurze.';
    }

    // Ponowna ocena po 2. przejściu
    const recheckGatekeeper = GatekeeperAgent.validate(updatedPayload);
    const effectiveNipValid =
        params.vendorCheck.nip_valid || validatePolishNip(updatedPayload.document?.seller?.nip).valid;
    const isWz = updatedPayload.document?.type === 'WZ' || params.docKindHint === 'WZ';
    const recheckWz = isWz
        ? checkWzHardSanity(updatedPayload.document?.number)
        : { ok: Boolean((updatedPayload.document?.number || '').trim()), issues: [] as string[] };

    const blockingReasons: RecoveryQueueReason[] = [];

    if (!effectiveNipValid || !recheckWz.ok) {
        blockingReasons.push('INVALID_NIP_OR_WZ');
    }

    // Jeśli Gatekeeper nadal ma >1.5%, sprawdzamy czy wykryty rabat/transport matematycznie domyka różnicę
    let discountReconcilesMath = false;
    if (!recheckGatekeeper.isValid && recheckGatekeeper.mathModel && detectedDiscountOrTransport !== null) {
        const adjustedDiff = Math.min(
            Math.abs(recheckGatekeeper.mathModel.calculatedNet - detectedDiscountOrTransport - recheckGatekeeper.mathModel.declaredNet),
            Math.abs(recheckGatekeeper.mathModel.calculatedNet + detectedDiscountOrTransport - recheckGatekeeper.mathModel.declaredNet)
        );
        const pctAfterAdjustment =
            recheckGatekeeper.mathModel.declaredNet > 0
                ? (adjustedDiff / recheckGatekeeper.mathModel.declaredNet) * 100
                : 0;
        discountReconcilesMath = pctAfterAdjustment <= 1.5;
    }

    if (!recheckGatekeeper.isValid && !discountReconcilesMath) {
        blockingReasons.push('GATEKEEPER_DISCREPANCY');
    }

    if (
        !updatedPayload.document?.seller?.name?.trim() ||
        !updatedPayload.document?.issue_date?.trim() ||
        !updatedPayload.items ||
        updatedPayload.items.length === 0
    ) {
        blockingReasons.push('INCOMPLETE_CONTRACT');
    }

    if (!updatedPayload.document?.invoice_category || updatedPayload.document.invoice_category === 'UNKNOWN') {
        blockingReasons.push('SERVICE_VS_PURCHASE_AMBIGUOUS');
    }

    const resolvedBySecondPass = blockingReasons.length === 0 && correctedFields.length > 0;

    return {
        payload: updatedPayload,
        gatekeeperVerdict: recheckGatekeeper,
        blockingReasons,
        report: {
            triggered: true,
            trigger_reasons: evalResult.reasons,
            resolved_by_second_pass: resolvedBySecondPass,
            notes: secondPassNotes,
            corrected_fields: correctedFields,
            detected_discount_or_transport_net: detectedDiscountOrTransport,
        },
    };
}
