"use strict";
// src/types/biuro/matchingPolicy.types.ts
//
// Konfiguracja Polityki Zgodności w Firestore (settings/biuro_matching_policy)
// Zgodny ze specyfikacją biuro-ai.md oraz zaawansowanymi tolerancjami PESAM 3.0
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BIURO_MATCHING_POLICY = void 0;
exports.DEFAULT_BIURO_MATCHING_POLICY = {
    voice_rules: {
        require_driver_note_for_auto_approve: true,
        require_checksum_match: true,
        max_row_count_discrepancy: 1, // Domyślnie dopuszczamy +/- 1 pozycję drobnicy
        allow_missing_row_count_declaration: true, // Jeśli kierowca podał tylko kotwicę (np. 6 płyt OSB), nie blokujemy
        require_anchor_match: true,
        anchor_quantity_tolerance_pct: 5.0, // Tolerancja +/- 5% na ilości kotwicy
        auto_approve_without_driver_note_below_pln: 300.0, // WZ do 300 zł netto przechodzi z automatu bez głosu
        allow_partial_item_coverage: true,
        low_value_item_threshold_pln: 40.0,
        driver_note_date_window_days: 2,
    },
    ksef_reconciliation_rules: {
        max_price_variance_pct: 5.0,
        auto_approve_discounts: true,
        date_window_tolerance_days: 45,
    },
    approvals: {
        require_director_above_pln: 5000.0,
    },
    auto_learning: {
        confidence_threshold: 0.95,
    },
};
