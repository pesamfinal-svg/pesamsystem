// src/types/biuro/canonicalDocument.ts
//
// Zunifikowany Kontrakt Wyjściowy Modułu 1 (Canonical Ingest Contract)
// Każdy agent roboczy (KSeF, Vision, Audio) zwraca dane w tym samym standardzie.

export type DocumentSourceType = 'KSEF_XML' | 'KSEF_JSON' | 'PDF_DIGITAL' | 'SCAN_VISION' | 'DRIVER_AUDIO';

export interface ItemSemanticProfile {
  /** Znormalizowana kategoria/typ wyrobu rozpoznany z kontekstu dokumentu, np. "kolek_rozporowy", "paca", "plyta_osb" */
  category?: string | null;
  /** Marka lub seria katalogowa, jeśli występuje, np. "Fischer SX", "Stalco", "Atlas Plus" */
  brand_or_model?: string | null;
  /** Znormalizowane wymiary fizyczne z sensem w danym przedmiocie, np. "1000x1000 mm", "Ø10x100 mm", "30/30 mm" */
  dimensions_normalized?: string | null;
  /** Liczba sztuk/jednostek w 1 opakowaniu (wyłącznie metadana — nigdy nie nadpisuje quantity w Torze RAW!) */
  pack_qty?: number | null;
  /** Jednostka zawartości opakowania, np. "szt", "m2", "kg", "l" */
  pack_unit?: string | null;
}

export interface DocumentPaymentSignals {
  /** Czy widnieje sekcja "Do zapłaty" / "Pozostaje do zapłaty" */
  has_amount_due_label?: boolean;
  amount_due_gross?: number | null;
  payment_method?: 'TRANSFER' | 'CASH' | 'CARD' | 'PAID' | 'UNKNOWN';
  payment_due_text?: string | null;
  has_bank_account_iban?: boolean;
  has_vat_rate_breakdown?: boolean;
  has_fiscal_receipt_header?: boolean;
  has_release_signatures?: boolean;
}

export interface CanonicalIngestPayload {
  // Metadane Ingestii (ślad audytowy A2A)
  meta: {
    ingest_id: string;             // Unikalny identyfikator procesu (np. ING-20261124-xxxx)
    timestamp: string;             // ISO-8601
    source_type: DocumentSourceType;
    processed_by_agent: string;    // np. "Agent-KSeF" | "Agent-Vision" | "Agent-Audio"
    fallback_occurred: boolean;    // Czy zadziałał mechanizm ratunkowy A2A
    fallback_reason?: string;      // Uzasadnienie fallbacku (jeśli wystąpił)
    cost_usd: number;              // Dokładny szacowany koszt operacji (0.00 dla KSeF)
    confidence_score: number;      // Poziom pewności (1.0 dla KSeF, ~0.90 dla Vision/Audio)
    execution_time_ms: number;     // Czas wykonania całego procesu w ms
  };

  // Dane nagłówkowe
  document: {
    type: 'WZ' | 'FAKTURA' | 'FAKTURA_KORYGUJACA' | 'UMOWA_ZLECENIE' | 'NOTATKA_KIEROWCY' | 'NIEZNANY';
    number: string | null;         // np. "WZT/963/11/2026/DE"
    issue_date: string | null;     // format "YYYY-MM-DD" (P_1 / data wystawienia)
    delivery_date?: string | null; // format "YYYY-MM-DD" (P_6 / data dostawy lub wykonania usługi)
    is_correction?: boolean;
    corrected_invoice_number?: string | null;
    is_continuation?: boolean;     // true jeśli strona jest kontynuacją dokumentu z poprzedniej strony
    seller: {
      name: string | null;
      nip: string | null;
    };
    buyer: {
      name: string | null;
      nip: string | null;
    };
    target_site_hint: string | null; // np. "Kielce Przychodnia" (z nagłówka, opisu KSeF lub głosu)
    /** Surowy napis budowy odczytany z wnętrza dokumentu (nigdy nienadpisywany wyborem z listy!) */
    printed_site_hint?: string | null;
    /** ID oficjalnej budowy wybranej z listy przez kierownika/kierowcę lub Monikę */
    declared_site_id?: string | null;
    /** Oficjalna nazwa wybranej budowy z listy */
    declared_site_name?: string | null;
    site_hint_source?: 'KSEF_DODATKOWY_OPIS' | 'KSEF_PODMIOT3' | 'KSEF_STOPKA' | 'DOCUMENT_TEXT' | 'MANUAL' | null;
    ksef_id?: string | null;         // Numer KSeF faktury (jeśli widnieje)
    referenced_wz_numbers?: string[]; // Numery WZ wskazane na fakturze (np. Fa.WZ lub Lista dokumentów WZ)
    invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'UNKNOWN';
    /** Dokładny tytuł odczytany z wnętrza dokumentu (np. "Rezerwacja Odbiorcy", "Specyfikacja wydania", "WZ") */
    raw_document_title?: string | null;
    /** Semantyczna natura dokumentu wydania oceniona wyłącznie z jego treści (bez patrzenia na nazwę pliku) */
    delivery_nature?: 'STANDARD_RELEASE' | 'PRE_INVOICE_RESERVATION_OR_ORDER';
    /** Sygnały płatności i księgowości z treści dokumentu (dla Autoklasyfikatora V2) */
    payment_signals?: DocumentPaymentSignals;
  };

  // Surowe pozycje (przed normalizacją w Module 2 — Tor RAW odpowiada 1:1 kolumnom na dokumencie)
  items: Array<{
    lp: number;
    raw_name: string;             // np. "regipsy" lub "PROFIL C-50/3 MB"
    ocr_raw_name?: string;        // Oryginał z OCR przed korektą deterministyczną (jeśli skorygowano)
    quantity: number;
    raw_unit: string;             // np. "szt", "m2", "op"
    unit_price_net: number | null;
    total_net: number | null;
    vat_rate: number | null;
    gtin?: string | null;         // Kod EAN/GTIN z tabeli lub KSeF FaWiersz.GTIN
    pkwiu?: string | null;        // Kod PKWiU z tabeli lub KSeF FaWiersz.PKWiU
    discount_pct?: number | null; // Rabat wierszowy % (jeśli wydrukowany)
    semantic_profile?: ItemSemanticProfile;
  }>;

  // Podsumowanie finansowe
  totals: {
    total_net: number | null;
    total_vat: number | null;
    total_gross: number | null;
    currency: 'PLN' | 'EUR';
  };
}
