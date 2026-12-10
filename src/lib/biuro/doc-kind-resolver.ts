// src/lib/biuro/doc-kind-resolver.ts
//
// Czyste funkcje (0 zależności od Firebase/sieci) rozstrzygające rodzaj dokumentu:
// twarde sygnały faktury lub umowy z treści dokumentu ZAWSZE wygrywają z pomyłkowym kafelkiem kierownika.

import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type {
  BiuroUploadMode,
  DriverSubmissionMode,
  RecoveryDraftContract,
} from '@/types/biuro/recoveryQueue.types';

/**
 * Wykrywa twarde cechy faktury lub umowy w treści odczytanego dokumentu,
 * aby pomyłkowe kliknięcie kafelka "WZ" przez kierownika w aplikacji nigdy nie
 * nadpisało prawdziwej faktury przelewowej/papierowej ani umowy.
 */
export function hasStrongInvoiceOrContractContentSignals(payload: CanonicalIngestPayload): {
  overrideType: 'FAKTURA' | 'UMOWA_ZLECENIE' | null;
  reason?: string;
} {
  const doc = payload.document;
  const title = (doc?.raw_document_title || '').toLowerCase();
  const num = (doc?.number || '').toUpperCase();
  const ps = doc?.payment_signals;

  if (
    doc?.type === 'UMOWA_ZLECENIE' ||
    (/(?:^|\b)(?:umowa|zlecenie\s+wykonania|kontrakt|porozumienie)(?:\b|$)/i.test(title) &&
      !/faktur/i.test(title))
  ) {
    return {
      overrideType: 'UMOWA_ZLECENIE',
      reason: `Treść dokumentu wskazuje jednoznacznie na Umowę/Zlecenie ("${doc?.raw_document_title || doc?.type}").`,
    };
  }

  const hasInvoiceTitle = /\bfaktur[ay]\b|\binvoice\b/i.test(title) && !/proform/i.test(title);
  const looksLikeExplicitWzDocument =
    !doc?.ksef_id &&
    !hasInvoiceTitle &&
    !ps?.has_bank_account_iban &&
    (/\bwydani[ea]\b|\bkwit\s+wydania\b|\bpotwierdzenie\s+(?:wydania|odbioru)\b|\blist\s+przewozowy\b|\bcmr\b/i.test(
      title
    ) ||
      /^(?:WZ|WZP|WZG|WZK|CMR|RO[\s/\-]?WZ)[/\-\s]/i.test(num));

  if (looksLikeExplicitWzDocument) {
    return { overrideType: null };
  }

  const hasInvoiceNumberPrefix = /^(?:FV|FA|FVS|FVK|FS)[/\-\s]/i.test(num);
  const hasStrongPaymentSignals = Boolean(
    ps &&
      (ps.has_amount_due_label ||
        ps.has_bank_account_iban ||
        (ps.has_vat_rate_breakdown && ps.payment_method && ps.payment_method !== 'UNKNOWN'))
  );
  const isExplicitInvoiceType =
    doc?.type === 'FAKTURA' || doc?.type === 'FAKTURA_KORYGUJACA';

  if (
    (isExplicitInvoiceType &&
      (hasInvoiceTitle || hasInvoiceNumberPrefix || hasStrongPaymentSignals || Boolean(doc?.ksef_id))) ||
    (hasInvoiceTitle && hasStrongPaymentSignals)
  ) {
    return {
      overrideType: 'FAKTURA',
      reason: 'W treści wykryto twarde cechy faktury (nagłówek/Do zapłaty/przelew/IBAN/VAT) — nie zamieniam na WZ.',
    };
  }

  return { overrideType: null };
}

export function resolveDocKindFromModes(params: {
  payload: CanonicalIngestPayload;
  driverSubmissionMode?: DriverSubmissionMode | null;
  biuroUploadMode?: BiuroUploadMode | null;
}): RecoveryDraftContract['doc_kind'] {
  if (params.driverSubmissionMode === 'PARAGON') return 'PARAGON';

  const strongContent = hasStrongInvoiceOrContractContentSignals(params.payload);

  if (params.driverSubmissionMode === 'DIRECT_NO_WZ') return 'FAKTURA_BEZ_WZ';
  if (params.driverSubmissionMode === 'WZ') {
    if (strongContent.overrideType === 'FAKTURA') {
      return (params.payload.document?.referenced_wz_numbers?.length || 0) > 0
        ? 'FAKTURA_KONCOWA'
        : 'FAKTURA_BEZ_WZ';
    }
    return 'WZ';
  }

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
