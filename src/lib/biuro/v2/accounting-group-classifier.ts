// src/lib/biuro/v2/accounting-group-classifier.ts
//
// Deterministyczny Autoklasyfikator Grupy Księgowej V2 (0 zł):
// Rozpoznaje grupę księgową na podstawie twardych sygnałów płatniczo-księgowych z kartki
// ("Do zapłaty", przelew, nr konta IBAN, tabela VAT, KSeF vs podpisy wydania "Wydał/Odebrał")
// połączonych z kontekstem bazy (otwarte WZ/Rezerwacje i Umowy u tego kontrahenta).
// Pyta Monikę (EITHER_OR_ASK_MONIKA) WYŁĄCZNIE wtedy, gdy naprawdę może być "tak albo tak"
// (np. faktura przelewowa bez nr WZ i bez otwartych WZ w bazie).

import type { DocumentPaymentSignals } from '@/types/biuro/canonicalDocument';
import type {
  AccountingClassificationVerdict,
  AccountingGroupV2,
} from '@/types/biuro/knowledgeGraph.types';
import type { VendorBillingMode } from '@/types/biuro/vendorRule.types';

export interface ClassifyAccountingGroupInput {
  rawDocType: string | null | undefined;
  rawDocTitle: string | null | undefined;
  documentNumber?: string | null;
  sourceOrigin: 'DRIVER_APP' | 'BIURO_UPLOAD' | 'KSEF_STREAM';
  hasKsefId: boolean;
  referencedWzNumbers: string[];
  paymentSignals?: DocumentPaymentSignals | null;
  hasContractTerms: boolean;
  openVendorDeliveriesCount: number;
  openVendorContractsCount: number;
  vendorRuleMode?: VendorBillingMode | null;
}

export function classifyAccountingGroupV2(
  params: ClassifyAccountingGroupInput
): AccountingClassificationVerdict {
  const title = String(params.rawDocTitle || '').trim();
  const titleLower = title.toLowerCase();
  const docNoUpper = String(params.documentNumber || '').trim().toUpperCase();
  const rawType = String(params.rawDocType || '').toUpperCase();
  const ps = params.paymentSignals || {};
  const isPaperFromField = params.sourceOrigin === 'DRIVER_APP' && !params.hasKsefId;

  // 1. Paragon fiskalny
  if (ps.has_fiscal_receipt_header || /\bparagon\b/i.test(titleLower)) {
    return {
      group: 'FISCAL_RECEIPT',
      is_paper_from_field: isPaperFromField,
      certainty: 'CERTAIN',
      evidence_summary_pl: 'Wykryto nagłówek paragonu fiskalnego — zaklasyfikowano automatycznie jako Paragon.',
    };
  }

  // 2. Umowa / Zlecenie wykonania robót (np. "Firma Ryszard - zbrojenie")
  const looksLikeInvoiceTitle = /\bfaktur[ay]\b|\binvoice\b/i.test(titleLower) && !/proform/i.test(titleLower);
  const looksLikeContractTitle =
    rawType === 'UMOWA_ZLECENIE' ||
    (/(?:^|\b)(?:umowa|zlecenie\s+wykonania|kontrakt|porozumienie)(?:\b|$)/i.test(titleLower) &&
      !looksLikeInvoiceTitle);

  if (params.hasContractTerms || looksLikeContractTitle) {
    return {
      group: 'CONTRACT_AGREEMENT',
      is_paper_from_field: isPaperFromField,
      certainty: 'CERTAIN',
      evidence_summary_pl: `Wykryto dokument umowny („${title || 'Umowa / Zlecenie'}”) — wpięto jako bazę rozliczeniową w Grafie kontrahenta.`,
    };
  }

  // 2B. Twardy kwit wydania / WYDANIE - PRZELEW (np. "WYDANIE - PRZELEW nr: WZP/1631/2026/D" z "Wart. w cenach sprzed. brutto"):
  // Brak słowa "Faktura", brak KSeF ID i brak rachunku IBAN -> NIE wolno mylić dopisku "PRZELEW" z fakturą!
  const looksLikeExplicitWzDocument =
    !params.hasKsefId &&
    !looksLikeInvoiceTitle &&
    !ps.has_bank_account_iban &&
    (/\bwydani[ea]\b|\bkwit\s+wydania\b|\bpotwierdzenie\s+(?:wydania|odbioru)\b|\blist\s+przewozowy\b|\bcmr\b/i.test(
      titleLower
    ) ||
      /^(?:WZ|WZP|WZG|WZK|CMR|RO[\s/\-]?WZ)[/\-\s]/i.test(docNoUpper));

  // 3. Czy dokument jest twardo Fakturą?
  const hasStrongInvoiceSignals =
    !looksLikeExplicitWzDocument &&
    (rawType === 'FAKTURA' ||
      rawType === 'FAKTURA_KORYGUJACA' ||
      looksLikeInvoiceTitle ||
      params.hasKsefId ||
      Boolean(ps.has_amount_due_label) ||
      Boolean(ps.has_bank_account_iban) ||
      (Boolean(ps.has_vat_rate_breakdown) && ps.payment_method !== undefined && ps.payment_method !== 'UNKNOWN'));

  // 4. Jeśli NIE jest fakturą -> Rezerwacja/Przed-dokument albo WZ
  if (!hasStrongInvoiceSignals) {
    const isReservationOrOrder =
      /rezerwacj|zam[oó]wien|specyfikacj|proform|ofert|ro[\s/\-]?wz/i.test(titleLower);

    if (isReservationOrOrder) {
      return {
        group: 'RESERVATION_PRE_DOC',
        is_paper_from_field: isPaperFromField,
        certainty: 'CERTAIN',
        evidence_summary_pl: `Tytuł „${title || 'Rezerwacja/Zamówienie'}” bez sekcji płatności faktury — wpięto jako przed-dokument (Rezerwacja) czekający na fakturę końcową.`,
      };
    }

    return {
      group: 'WZ_DELIVERY',
      is_paper_from_field: isPaperFromField,
      certainty: 'CERTAIN',
      evidence_summary_pl: ps.has_release_signatures
        ? 'Wykryto cechy kwitu wydania (podpisy Wydał/Odebrał, brak sekcji Do zapłaty i tabeli VAT) — zaklasyfikowano jako WZ.'
        : 'Dokument wydania towaru bez cech faktury VAT — zaklasyfikowano jako WZ.',
    };
  }

  // 5. Dokument JEST Fakturą — rozstrzygamy czy rozlicza WZ, czy jest Bez WZ / Papierowa, czy Szara Strefa
  const signalBits: string[] = [];
  if (ps.has_amount_due_label) {
    signalBits.push(
      ps.amount_due_gross ? `„Do zapłaty” (${ps.amount_due_gross.toFixed(2)} zł)` : 'sekcja „Do zapłaty”'
    );
  }
  if (ps.payment_method === 'TRANSFER') {
    signalBits.push(ps.payment_due_text ? `przelew (${ps.payment_due_text})` : 'przelew');
  } else if (ps.payment_method === 'CARD') {
    signalBits.push('zapłacono kartą');
  } else if (ps.payment_method === 'CASH') {
    signalBits.push('zapłacono gotówką');
  } else if (ps.payment_method === 'PAID') {
    signalBits.push('opłacono od ręki');
  }
  if (ps.has_bank_account_iban) signalBits.push('nr konta IBAN');
  if (ps.has_vat_rate_breakdown) signalBits.push('tabela VAT');
  const signalText = signalBits.length > 0 ? signalBits.join(', ') : 'nagłówek Faktura VAT';

  // 5A. Pewna Faktura Końcowa rozliczająca WZ
  if (
    params.referencedWzNumbers.length > 0 ||
    params.openVendorDeliveriesCount > 0 ||
    params.vendorRuleMode === 'REQUIRE_WZ_REF' ||
    params.vendorRuleMode === 'AGGREGATE_WZ_NO_REF'
  ) {
    const wzReason =
      params.referencedWzNumbers.length > 0
        ? `w treści widnieją numery WZ (${params.referencedWzNumbers.slice(0, 3).join(', ')})`
        : params.openVendorDeliveriesCount > 0
        ? `w bazie leży ${params.openVendorDeliveriesCount} otwartych WZ/Rezerwacji tego dostawcy`
        : 'reguła kontrahenta wymaga rozliczenia z WZ';

    return {
      group: 'FINAL_INVOICE_FOR_WZ',
      is_paper_from_field: isPaperFromField,
      certainty: 'CERTAIN',
      evidence_summary_pl: `Wykryto Fakturę${isPaperFromField ? ' papierową z placu' : ''} (${signalText}) oraz ${wzReason} — zaklasyfikowano jako Faktura końcowa do WZ.`,
    };
  }

  // 5B. Pewna Faktura Bez WZ / Usługa z Umowy / Zakup opłacony kartą lub gotówką od ręki
  if (
    ps.payment_method === 'CARD' ||
    ps.payment_method === 'CASH' ||
    ps.payment_method === 'PAID' ||
    params.openVendorContractsCount > 0 ||
    params.vendorRuleMode === 'DIRECT_NO_WZ' ||
    params.vendorRuleMode === 'SUBCONTRACTOR_SERVICE'
  ) {
    const group: AccountingGroupV2 = isPaperFromField
      ? 'PAPER_INVOICE_FROM_FIELD'
      : 'DIRECT_INVOICE_NO_WZ';
    const why =
      params.openVendorContractsCount > 0
        ? `w Grafie znaleziono ${params.openVendorContractsCount} umowę/zlecenie tego kontrahenta`
        : params.vendorRuleMode === 'DIRECT_NO_WZ' || params.vendorRuleMode === 'SUBCONTRACTOR_SERVICE'
        ? 'reguła dostawcy wskazuje na fakturę bez WZ'
        : 'płatność od ręki (gotówka/karta) bez otwartych WZ';

    return {
      group,
      is_paper_from_field: isPaperFromField,
      certainty: 'CERTAIN',
      evidence_summary_pl: `Wykryto Fakturę${isPaperFromField ? ' papierową z placu' : ''} (${signalText}); ${why} — zaklasyfikowano bez szukania WZ.`,
    };
  }

  // 5C. Szara strefa ("tak albo tak"): faktura przelewowa bez nr WZ na kartce i bez otwartych WZ w bazie
  return {
    group: isPaperFromField ? 'PAPER_INVOICE_FROM_FIELD' : 'DIRECT_INVOICE_NO_WZ',
    is_paper_from_field: isPaperFromField,
    certainty: 'EITHER_OR_ASK_MONIKA',
    either_or_choices: [
      {
        group: isPaperFromField ? 'PAPER_INVOICE_FROM_FIELD' : 'DIRECT_INVOICE_NO_WZ',
        button_label_pl: isPaperFromField
          ? 'Faktura papierowa bez WZ (zakup bezpośredni)'
          : 'Faktura bez WZ (zakup bezpośredni / usługa)',
      },
      {
        group: 'FINAL_INVOICE_FOR_WZ',
        button_label_pl: 'Faktura końcowa — czekamy aż kierownik dośle WZ',
      },
    ],
    evidence_summary_pl: `Na dokumencie wykryto Fakturę (${signalText}), ale brak numerów WZ na kartce i brak jeszcze otwartych WZ tego dostawcy w bazie — wybierz jedną z 2 opcji.`,
  };
}
