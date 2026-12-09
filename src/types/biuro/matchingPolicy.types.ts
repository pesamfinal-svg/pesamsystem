// src/types/biuro/matchingPolicy.types.ts
//
// Konfiguracja Polityki Zgodności w Firestore (settings/biuro_matching_policy)
// Asymetryczna polityka cenowa PESAM:
// - W górę (FV > WZ): domyślnie 0.0% (ani grosza drożej bez weryfikacji / Re-OCR / decyzji człowieka).
// - W dół (FV <= WZ): auto-akceptacja spójnych rabatów w kontekście całej faktury,
//   ale blokada pojedynczych skrajnych anomalii (np. -70% przy reszcie faktury 0%) jako podejrzenie błędu opakowania/produktu.

export interface BiuroMatchingPolicy {
  voice_rules: {
    require_driver_note_for_auto_approve: boolean;
    require_checksum_match: boolean;
    max_row_count_discrepancy: number;
    allow_missing_row_count_declaration: boolean;
    require_anchor_match: boolean;
    anchor_quantity_tolerance_pct: number;
    auto_approve_without_driver_note_below_pln: number;
    allow_partial_item_coverage: boolean;
    low_value_item_threshold_pln: number;
    driver_note_date_window_days: number;
  };

  ksef_reconciliation_rules: {
    /** Maksymalna tolerancja podwyżki ceny FV > WZ (domyślnie 0.0% = blokada już od +0.01 zł) */
    max_price_variance_pct: number;
    /** Czy akceptować automatycznie rabaty (FV <= WZ) zgodne z kontekstem całej faktury */
    auto_approve_discounts: boolean;
    /** Maksymalny rabat na pojedynczej linii bez pokrycia w medianie rabatu faktury (domyślnie 25%) */
    max_standalone_discount_pct?: number;
    /** Próg rabatu (%), powyżej którego gotowe parowanie trafia do alertów Sprawdź Moniki na kliknięcie OK (domyślnie 20%) */
    confirm_discount_above_pct?: number;
    /** Maksymalne odchylenie rabatu linii od mediany rabatu faktury (w punktach procentowych, domyślnie 18 p.p.) */
    discount_outlier_deviation_pp?: number;
    /** Okno dat (dni) między WZ a fakturą zbiorczą */
    date_window_tolerance_days: number;
    /** NIP nabywcy PESAM do walidacji faktur KSeF (D9) */
    expected_buyer_nip?: string;
  };

  approvals: {
    require_director_above_pln: number;
  };

  auto_learning: {
    confidence_threshold: number;
  };
}

export const DEFAULT_BIURO_MATCHING_POLICY: BiuroMatchingPolicy = {
  voice_rules: {
    require_driver_note_for_auto_approve: true,
    require_checksum_match: true,
    max_row_count_discrepancy: 1,
    allow_missing_row_count_declaration: true,
    require_anchor_match: true,
    anchor_quantity_tolerance_pct: 5.0,
    auto_approve_without_driver_note_below_pln: 300.0,
    allow_partial_item_coverage: true,
    low_value_item_threshold_pln: 40.0,
    driver_note_date_window_days: 2,
  },
  ksef_reconciliation_rules: {
    max_price_variance_pct: 0.0,
    auto_approve_discounts: true,
    max_standalone_discount_pct: 25.0,
    confirm_discount_above_pct: 20.0,
    discount_outlier_deviation_pp: 18.0,
    date_window_tolerance_days: 45,
  },
  approvals: {
    require_director_above_pln: 5000.0,
  },
  auto_learning: {
    confidence_threshold: 0.95,
  },
};
