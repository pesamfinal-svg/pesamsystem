// src/lib/biuro/second-pass-verifier.ts
//
// Warunkowy 2. Agent Weryfikujący ("Escalation Only — Ślepy Re-OCR HD"):
// - NIE wkleja w prompt błędnych liczb z 1. przejścia (brak efektu kotwiczenia!).
// - Działa na mocniejszym modelu rozumującym (`AI_MODELS.PRO_ARBITER` = gemini-3.1-pro-preview na `global`).
// - Potrafi korygować zarówno nagłówek i sumy, jak i konkretne sporne wiersze tabeli `items[]`.

import { Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
  RecoveryQueueReason,
  RecoverySecondPassReport,
  RecoveryVendorCheck,
} from '@/types/biuro/recoveryQueue.types';
import { GatekeeperAgent, type GatekeeperVerdict } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { checkWzHardSanity, cleanNip, validatePolishNip } from '@/lib/biuro/contractor-memory';

const ai = getVertexAiClient();

export interface SecondPassTriggerInput {
  payload: CanonicalIngestPayload;
  vendorCheck: RecoveryVendorCheck;
  gatekeeperVerdict: GatekeeperVerdict;
  docKindHint?: 'WZ' | 'FAKTURA_BEZ_WZ' | 'FAKTURA_KONCOWA' | 'PARAGON';
  /** Opcjonalna lista numerów Lp podejrzanych wierszy (np. z wykrycia FV > WZ lub anomalii rabatu) */
  suspectRowLps?: number[];
}

export interface SecondPassTriggerEvaluation {
  shouldTrigger: boolean;
  reasons: string[];
  hasGatekeeperDiscrepancy: boolean;
  hasRowMathErrors: boolean;
  suspectRowLps: number[];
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
  const wzSanity = isWz
    ? checkWzHardSanity(docNum)
    : { ok: docNum.length > 0, issues: docNum ? [] : ['Brak numeru dokumentu'] };
  const hasBadDocNumber = !wzSanity.ok;
  if (hasBadDocNumber) {
    reasons.push(`Podejrzany numer dokumentu: ${wzSanity.issues.join('; ')}`);
  }

  const suspectRowLps = Array.from(
    new Set([...(gatekeeperVerdict.invalidRowLps || []), ...(input.suspectRowLps || [])])
  ).sort((a, b) => a - b);
  const hasRowMathErrors = (gatekeeperVerdict.invalidRowLps?.length || 0) > 0;
  if (hasRowMathErrors) {
    reasons.push(
      `Niezgodność matematyki w wierszach Lp: ${gatekeeperVerdict.invalidRowLps!.join(', ')}`
    );
  } else if (suspectRowLps.length > 0) {
    reasons.push(`Wymagany ślepy Re-OCR spornych wierszy Lp: ${suspectRowLps.join(', ')}`);
  }

  const hasGatekeeperDiscrepancy =
    !gatekeeperVerdict.isValid && (Boolean(gatekeeperVerdict.mathModel) || hasRowMathErrors);
  if (!hasRowMathErrors && !gatekeeperVerdict.isValid && Boolean(gatekeeperVerdict.mathModel)) {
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
    hasRowMathErrors,
    suspectRowLps,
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
  suspectRowLps?: number[];
  fileBuffer?: Buffer | null;
  mimeType?: string | null;
  fileName?: string | null;
}): Promise<ConditionalSecondPassResult> {
  const evalResult = evaluateSecondPassTriggers({
    payload: params.payload,
    vendorCheck: params.vendorCheck,
    gatekeeperVerdict: params.gatekeeperVerdict,
    docKindHint: params.docKindHint,
    suspectRowLps: params.suspectRowLps,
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

  const updatedPayload: CanonicalIngestPayload = {
    ...params.payload,
    document: {
      ...params.payload.document,
      seller: { ...params.payload.document.seller },
      buyer: { ...params.payload.document.buyer },
    },
    items: (params.payload.items || []).map(it => ({ ...it })),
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

      // ŚLEPY ODCZYT (ZERO KOTWICZENIA): NIE podajemy w prompcie błędnych liczb z 1. przejścia!
      const focusInstructions: string[] = [];
      if (evalResult.hasInvalidNip || evalResult.hasBadDocNumber || evalResult.hasMissingFields) {
        focusInstructions.push(
          '- Odczytaj na nowo z czystego obrazu: dokładny numer dokumentu (bez mylenia 0/O, 1/I, bez daty/NIP), 10-cyfrowy NIP sprzedawcy, nazwę sprzedawcy oraz datę wystawienia YYYY-MM-DD.'
        );
      }
      if (evalResult.suspectRowLps.length > 0) {
        focusInstructions.push(
          `- Odczytaj CAŁKOWICIE OD ZERA z obrazu tabeli wiersze o numerach Lp: ${evalResult.suspectRowLps.join(', ')} (dokładną nazwę, ilość dokładnie z kolumny ilości BEZ mnożenia opakowań, jednostkę, cenę jednostkową netto, wartość netto oraz stawkę VAT) i zwróć je w tablicy "corrected_items".`
        );
      } else if (evalResult.hasGatekeeperDiscrepancy) {
        focusInstructions.push(
          '- Odczytaj ponownie z obrazu sumę końcową netto/VAT/brutto, sprawdź dół dokumentu (rabat globalny, transport, kaucja) oraz zwróć w "corrected_items" wszystkie wiersze tabeli, jeśli którykolwiek ma inną ilość, cenę netto lub wartość netto niż prosta suma.'
        );
      }
      if (evalResult.hasAmbiguousCategory) {
        focusInstructions.push(
          '- Określ jednoznacznie kategorię: "MATERIAL_PURCHASE" (zakup towarów/materiałów) albo "SUBCONTRACTOR_SERVICE" (usługa/robocizna/wynajem).'
        );
      }

      const prompt = `Jesteś niezależnym 2. Agentem Weryfikującym (Ślepy Re-OCR HD) w systemie budowlanym PESAM.
Celowo NIE dostajesz liczb z pierwszego odczytu, aby nie sugerować się potencjalnym błędem OCR.

ZADANIA DO NIEZALEŻNEGO ODCZYTU Z OBRAZU:
${focusInstructions.join('\n')}

ŻELAZNE REGUŁY:
1. Odczytuj wyłącznie to, co NAPRAWDĘ widzisz na załączonym dokumencie.
2. W "corrected_items" podaj dokładne kolumny z tabeli (quantity * unit_price_net musi równać się total_net). NIE przeliczaj opakowań na sztuki (1 op. = quantity: 1, raw_unit: "op.").
3. Separator dziesiętny to kropka. NIP: dokładnie 10 cyfr bez kresek.`;

      const response = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.PRO_ARBITER,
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
                  description: 'Wykryty na dole dokumentu rabat lub koszt transportu wyjaśniający różnicę sumy',
                  nullable: true,
                },
                corrected_items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      lp: { type: Type.INTEGER },
                      raw_name: { type: Type.STRING, nullable: true },
                      quantity: { type: Type.NUMBER, nullable: true },
                      raw_unit: { type: Type.STRING, nullable: true },
                      unit_price_net: { type: Type.NUMBER, nullable: true },
                      total_net: { type: Type.NUMBER, nullable: true },
                      vat_rate: { type: Type.INTEGER, nullable: true },
                    },
                    required: ['lp'],
                  },
                },
                verification_notes_pl: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['verification_notes_pl', 'confidence'],
            },
          },
        },
        {
          label: `SecondPass:${params.fileName || updatedPayload.document.number || 'doc'}`,
          fallbackModels: [AI_MODELS.PRO_FALLBACK, AI_MODELS.VISION_FALLBACK],
        }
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
        corrected_items?: Array<{
          lp: number;
          raw_name?: string | null;
          quantity?: number | null;
          raw_unit?: string | null;
          unit_price_net?: number | null;
          total_net?: number | null;
          vat_rate?: number | null;
        }>;
        verification_notes_pl?: string;
        confidence?: number;
      };

      secondPassNotes = parsed.verification_notes_pl || null;

      if (
        parsed.document_number &&
        parsed.document_number.trim() &&
        parsed.document_number.trim() !== updatedPayload.document.number
      ) {
        updatedPayload.document.number = parsed.document_number.trim();
        correctedFields.push('document_number');
      }
      if (
        parsed.issue_date &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.issue_date.trim()) &&
        parsed.issue_date.trim() !== updatedPayload.document.issue_date
      ) {
        updatedPayload.document.issue_date = parsed.issue_date.trim();
        correctedFields.push('issue_date');
      }
      if (
        parsed.seller_name &&
        parsed.seller_name.trim() &&
        parsed.seller_name.trim() !== updatedPayload.document.seller?.name
      ) {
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
      if (
        typeof parsed.discount_or_transport_net === 'number' &&
        Number.isFinite(parsed.discount_or_transport_net) &&
        parsed.discount_or_transport_net !== 0
      ) {
        detectedDiscountOrTransport = Math.round(parsed.discount_or_transport_net * 100) / 100;
        correctedFields.push('discount_or_transport_net');
      }

      // Aplikacja korekt pojedynczych wierszy tabeli (items[])
      if (Array.isArray(parsed.corrected_items) && parsed.corrected_items.length > 0) {
        for (const ci of parsed.corrected_items) {
          const targetIdx = updatedPayload.items.findIndex(it => it.lp === ci.lp);
          if (targetIdx === -1) continue;
          const prev = updatedPayload.items[targetIdx];
          let rowChanged = false;
          const next = { ...prev };

          if (ci.raw_name && ci.raw_name.trim() && ci.raw_name.trim() !== prev.raw_name) {
            next.raw_name = ci.raw_name.trim();
            rowChanged = true;
          }
          if (typeof ci.quantity === 'number' && Number.isFinite(ci.quantity) && ci.quantity > 0 && ci.quantity !== prev.quantity) {
            next.quantity = ci.quantity;
            rowChanged = true;
          }
          if (ci.raw_unit && ci.raw_unit.trim() && ci.raw_unit.trim() !== prev.raw_unit) {
            next.raw_unit = ci.raw_unit.trim();
            rowChanged = true;
          }
          if (typeof ci.unit_price_net === 'number' && Number.isFinite(ci.unit_price_net) && ci.unit_price_net !== prev.unit_price_net) {
            next.unit_price_net = ci.unit_price_net;
            rowChanged = true;
          }
          if (typeof ci.total_net === 'number' && Number.isFinite(ci.total_net) && ci.total_net !== prev.total_net) {
            next.total_net = ci.total_net;
            rowChanged = true;
          }
          if (typeof ci.vat_rate === 'number' && Number.isFinite(ci.vat_rate) && ci.vat_rate !== prev.vat_rate) {
            next.vat_rate = ci.vat_rate;
            rowChanged = true;
          }

          if (rowChanged) {
            updatedPayload.items[targetIdx] = next;
            correctedFields.push(`item_lp_${ci.lp}`);
          }
        }
      }
    } catch (err) {
      secondPassNotes = `Nie udało się wykonać 2. weryfikacji Vision (Ślepy Re-OCR): ${
        err instanceof Error ? err.message : String(err)
      }`;
    }
  } else {
    secondPassNotes =
      'Brak obrazu źródłowego do ponownego odczytu przez 2. agenta — przekazano do weryfikacji w Biurze.';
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

  let discountReconcilesMath = false;
  if (
    !recheckGatekeeper.isValid &&
    (!recheckGatekeeper.invalidRowLps || recheckGatekeeper.invalidRowLps.length === 0) &&
    recheckGatekeeper.mathModel &&
    detectedDiscountOrTransport !== null
  ) {
    const adjustedDiff = Math.min(
      Math.abs(
        recheckGatekeeper.mathModel.calculatedNet -
          detectedDiscountOrTransport -
          recheckGatekeeper.mathModel.declaredNet
      ),
      Math.abs(
        recheckGatekeeper.mathModel.calculatedNet +
          detectedDiscountOrTransport -
          recheckGatekeeper.mathModel.declaredNet
      )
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
