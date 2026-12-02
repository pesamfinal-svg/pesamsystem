// src/types/biuro/vendorRule.types.ts
// Reguły rozliczeń dostawców definiowane w języku naturalnym (np. CMB vs Ogrodnik vs Podwykonawca)

export type VendorBillingMode =
  | 'REQUIRE_WZ_REF'        // Wystawia WZ i wypisuje numery WZ na fakturze (np. CMB)
  | 'AGGREGATE_WZ_NO_REF'   // Wystawia WZ, ale fakturę zbiorczą robi bez numerów WZ (np. Ogrodnik)
  | 'DIRECT_NO_WZ'          // Zakup bezpośredni bez WZ (np. stacja paliw, market)
  | 'SUBCONTRACTOR_SERVICE'; // Usługa podwykonawcy — nie wymaga WZ

export interface VendorNaturalRule {
  id?: string;
  vendor_name_pattern: string;
  vendor_nip?: string | null;
  rule_text_pl: string;
  wz_mode: VendorBillingMode;
  split_by_site: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}
