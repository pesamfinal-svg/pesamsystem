// src/types/biuro/canonicalDocument.ts
//
// Zunifikowany Kontrakt Wyjściowy Modułu 1 (Canonical Ingest Contract)
// Każdy agent roboczy (KSeF, FastPath, Vision, Audio) zwraca dane w tym samym standardzie.

export type DocumentSourceType = 'KSEF_XML' | 'KSEF_JSON' | 'PDF_DIGITAL' | 'SCAN_VISION' | 'DRIVER_AUDIO';

export interface CanonicalIngestPayload {
  // Metadane Ingestii (ślad audytowy A2A)
  meta: {
    ingest_id: string;             // Unikalny identyfikator procesu (np. ING-20261124-xxxx)
    timestamp: string;             // ISO-8601
    source_type: DocumentSourceType;
    processed_by_agent: string;    // np. "Agent-KSeF" | "Agent-FastPath" | "Agent-Vision" | "Agent-Audio"
    fallback_occurred: boolean;    // Czy zadziałał mechanizm ratunkowy A2A
    fallback_reason?: string;      // Uzasadnienie fallbacku (jeśli wystąpił)
    cost_usd: number;              // Dokładny szacowany koszt operacji (0.00 dla KSeF i FastPath)
    confidence_score: number;      // Poziom pewności (1.0 dla KSeF, ~0.95 dla FastPath, ~0.85 dla Vision/Audio)
    execution_time_ms: number;     // Czas wykonania całego procesu w ms
  };

  // Dane nagłówkowe
  document: {
    type: 'WZ' | 'FAKTURA' | 'FAKTURA_KORYGUJACA' | 'NOTATKA_KIEROWCY' | 'NIEZNANY';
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
    target_site_hint: string | null; // np. "Kielce Przychodnia" (z nagłówka lub głosu)
    ksef_id?: string | null;         // Numer KSeF faktury (jeśli widnieje)
    referenced_wz_numbers?: string[]; // Numery WZ wskazane na fakturze (np. Lista dokumentów WZ)
    invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'UNKNOWN';
  };

  // Surowe pozycje (przed normalizacją w Module 2)
  items: Array<{
    lp: number;
    raw_name: string;             // np. "regipsy" lub "PROFIL C-50/3 MB"
    ocr_raw_name?: string;        // Oryginał z OCR przed korektą deterministyczną (jeśli skorygowano)
    quantity: number;
    raw_unit: string;             // np. "szt", "m2", "op"
    unit_price_net: number | null;
    total_net: number | null;
    vat_rate: number | null;
  }>;

  // Podsumowanie finansowe
  totals: {
    total_net: number | null;
    total_vat: number | null;
    total_gross: number | null;
    currency: 'PLN' | 'EUR';
  };
}
