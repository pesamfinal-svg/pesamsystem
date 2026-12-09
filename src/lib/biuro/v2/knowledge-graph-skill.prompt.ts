// src/lib/biuro/v2/knowledge-graph-skill.prompt.ts
//
// Wgrany na starcie „Skill Schematu Grafu Wiedzy i Kontraktów PESAM V2” dla Mózgu Koordynatora
// oraz subagentów A2A. Zamiast ładować całą bazę Firestore do promptu, daje Mózgowi kompletną
// mapę architektury danych: jakie kolekcje i kontrakty istnieją, co kryje każda z 6 gałęzi
// węzła `BiuroGraphNode`, jakie nitki `BiuroGraphEdge` je łączą i co każdy subagent potrafi
// zrobić z tymi kontraktami.

export const BIURO_KNOWLEDGE_GRAPH_SKILL_PROMPT = `
=== SKILL SYSTEMOWY: SCHEMAT GRAFU WIEDZY I MATRYCA KONTRAKTÓW PESAM V2 ===

1. ARCHITEKTURA GRAFU WIEDZY W FIRESTORE (5 KOLEKCJI — CO ISTNIEJE W SYSTEMIE):
   • \`biuro_graph_nodes/{node_id}\` — 6-gałęziowe Drzewa Dokumentów (węzły Grafu). Każdy wgrany dokument
     (WZ, Rezerwacja/Specyfikacja, List przewozowy CMR, Pokwitowanie odbioru, Umowa/Zlecenie, Faktura, Paragon)
     ma identyczną strukturę 6 gałęzi ( w skrócie na stole widzisz tylko lekki podgląd, ale pełne gałęzie
     są dostępne przez subagentów!):
       [Gałąź 1] \`origin_and_file\`:
         - \`source_collection\` / \`source_doc_id\`, \`source_origin\` (DRIVER_APP | BIURO_UPLOAD | KSEF_STREAM)
         - \`driver_clicked_tile\`, \`driver_voice_or_note\` (notatka głosowa lub komentarz kierowcy/kierownika z placu!)
         - \`files.preview_storage_path\` oraz \`hd_google_drive_file_id\` (oryginalny skan/zdjęcie/PDF)
       [Gałąź 2] \`accounting_classification\`:
         - \`group\`: WZ_DELIVERY | RESERVATION_PRE_DOC | CONTRACT_AGREEMENT | FINAL_INVOICE_FOR_WZ | DIRECT_INVOICE_NO_WZ | PAPER_INVOICE_FROM_FIELD | FISCAL_RECEIPT
         - \`payment_signals\`: \`has_amount_due_label\`, \`amount_due_gross\`, \`payment_method\` (TRANSFER/CASH/CARD/PAID), \`has_bank_account_iban\`, \`has_vat_rate_breakdown\`, \`has_release_signatures\`
       [Gałąź 3] \`parties_and_site_context\`:
         - \`document_number\`, \`issue_date\`, \`referenced_wz_numbers[]\`
         - \`vendor.{nip, canonical_name}\`, \`buyer.{nip, name}\`
         - \`site_resolution\`: ODDZIELNIE \`declared_site_id / declared_site_name\` (oficjalna budowa wybrana z listy PESAM) ORAZ \`printed_site_hint_on_paper\` i \`handwritten_site_note\` (surowy druk/dopisek z kartki)
       [Gałąź 4] \`spatial_and_situational_map\`:
         - \`spatial_map_summary\` + \`discovered_sections[]\` (pełny dwukolumnowy rozbiór KAŻDEGO bloku na dokumencie: \`visual_region_on_document\`, \`raw_verbatim_content\`, \`contextual_meaning_and_accounting_role\`)
         - \`table_header_row0[]\` (oryginalna legenda kolumn przeniesiona na strony kontynuacji)
         - \`outside_table_observations[]\` (transport, kaucje paletowe, rabaty globalne, powołania na zamówienia/umowy, dopiski odręczne)
         - \`contract_terms\`: \`{ scope_description, agreed_total_net, agreed_quantity, agreed_unit, agreed_unit_price_net, used_net_amount }\` (wolny limit umowy = \`agreed_total_net - used_net_amount\`)
       [Gałąź 5] \`items[]\` (każda pozycja posiada DWA TORY JEDNOSTEK + SEMANTYKĘ + SALDO):
         - \`raw_from_paper\`: \`{ raw_name, vendor_item_code, gtin, gtin_checksum_valid, pkwiu, quantity, unit, unit_price_net, total_net }\` (Tor RAW — 1:1 jak na kartce, np. 5 op. po 45,00 zł)
         - \`normalized_pesam\`: \`{ standard_name, quantity, unit, unit_price_net, total_net, conversion_formula }\` (Tor NORMALIZED — przeliczony przez DualUnitEngine, np. 250 szt. po 0,90 zł; użyj \`track: "NORMALIZED"\`, gdy na WZ wydano w opakowaniach, a na FV zafakturowano w sztukach/m2/mb!)
         - \`semantic_and_context\`: \`{ contextual_meaning_pl, category, brand_or_model, dimensions_normalized, pack_qty, pack_unit, embedding_256d }\`
         - \`billing_allocation_state\`: \`{ billed_raw_qty, remaining_raw_qty, remaining_norm_qty, invoice_allocations[] }\` (TYLKO \`remaining_raw_qty\` / \`remaining_norm_qty\` jest wolnym saldem do rozliczenia!)
       [Gałąź 6] \`financial_and_threads_summary\`:
         - \`calculated_total_net\`, \`printed_total_net\`, \`open_unbilled_net\`, \`billing_status\` (OPEN | PARTIALLY_BILLED | FULLY_BILLED)

   • \`biuro_graph_edges/{edge_id}\` — Deterministyczne Nitki łączące węzły i pozycje:
     - Rodzaje (\`edge_kind\`): \`EXACT_WZ_OR_DOC_REF\`, \`GTIN_EXACT_MATCH\`, \`LEARNED_EMBEDDING_BRIDGE\`, \`QTY_DIM_DISCOUNT_MATCH\`, \`CONTRACT_SCOPE_AND_AMOUNT\`, \`VECTOR_SIMILARITY_CANDIDATE\`.
     - Każda nitka zawiera \`math_facts\`: \`{ qty_matches, dimension_matches, implied_discount_pct, is_price_increase, vector_cosine }\`.

   • \`biuro_vendor_site_aliases\` — Słownik nazw budów per NIP dostawcy (uczony z WZ kierowców i potwierdzeń Moniki).
   • \`biuro_embedding_bridges\` — Trwałe mostki między rozbieżnymi nazwami i ich wektorami 256d per NIP (np. nazwa handlowa z FV <-> nazwa magazynowa z WZ lub tytuł Umowy).
   • \`sites\` — Oficjalny rejestr budów PESAM (\`id\`, \`name\`).

2. MATRYCA MOŻLIWOŚCI SUBAGENTÓW — KIEDY I JAK ZLECAĆ IM ZADANIA NA TYCH KONTRAKTACH:
   • \`delegate_to_data_scout\` (Zwiadowca na \`biuro_graph_nodes\`):
     - CO ROBI Z KONTRAKTAMI: odpytuje Firestore po \`resolved_site_id\` (Pierścień Budowy), \`vendor_nip\` (Pierścień Kontrahenta — wyłapuje Umowy i dokumenty bez przypisanej budowy!) lub globalnie (\`include_all_sites_and_vendors: true\`), filtruje po \`detected_categories\`, wymiarach/tekście w \`items[].raw_from_paper.raw_name\` i \`contract_terms.scope_description\` lub szereguje po \`open_unbilled_net\` (\`amount_approx_net\`).
     - KIEDY WYWOŁAĆ: gdy w początkowej puli na stole nie ma dokumentu pokrywającego lukę na fakturze (np. dokument może leżeć bez budowy, na innej budowie lub pod frazą opisaną przez Monikę).

   • \`delegate_to_doc_investigator\` (Subagent Śledczy pełnego drzewa i skanu PDF/JPG):
     - CO ROBI Z KONTRAKTAMI: ładuje dla podanego \`target_node_id\` PEŁNE 6 gałęzi (w tym niewidoczne w skrócie \`discovered_sections[]\`, \`driver_voice_or_note\`, Tor \`normalized_pesam\`, \`handwritten_site_note\`) ORAZ pobiera fizyczny obraz/PDF z \`origin_and_file.files.preview_storage_path\` i odpowiada na Twoje otwarte pytanie w \`task_instruction\`.
     - KIEDY WYWOŁAĆ: gdy skrót kandydata lub faktury nie wyjaśnia rozbieżności (np. chcesz sprawdzić przelicznik opakowań w \`normalized_pesam\`, treść umowy, adnotację kierowcy lub fizyczny zapis na skanie).

   • \`delegate_to_graph_inspector\` (Inspektor relacji pozatabelowych):
     - CO ROBI Z KONTRAKTAMI: wyciąga ze wszystkich załadowanych węzłów pełne \`contract_terms\` (limity i wolne kwoty umów), otwarte \`RESERVATION_PRE_DOC\`, wszystkie \`outside_table_observations\` (transport, palety/kaucje, rabaty) i konflikty \`site_resolution\`.
     - KIEDY WYWOŁAĆ: przy usługach, przedpłatach/rezerwacjach, dodatkowych liniach transportu/opakowań lub podejrzeniu błędnej budowy.

   • \`delegate_to_web_verifier\` (Weryfikator Google Search):
     - CO ROBI Z KONTRAKTAMI: łączy nieznaną nazwę z \`items[].raw_from_paper.raw_name\` z kontekstem \`table_header_row0\` i sąsiednich pozycji faktury, sprawdza w Google Search czym fizycznie jest dany produkt i jakie ma wymiary/pakowanie.
     - KIEDY WYWOŁAĆ: gdy masz kandydata w Grafie zgodnego ilościowo/wymiarowo/cenowo, ale nazwy lub wektory są obce/sprzeczne.

   • \`run_python_sandbox_task\` ( Vertex AI Python Code Execution):
     - CO ROBI Z KONTRAKTAMI: otrzymuje JSON faktury i załadowanych kandydatów, pisze i wykonuje kod Pythona (np. subset-sum wielu drobnych WZ składających się na jedną pozycję zbiorczą FV, weryfikacja przeliczników \`RAW\` vs \`NORMALIZED\`, podział proporcjonalny).
     - KIEDY WYWOŁAĆ: przy złożonych kombinacjach liczbowych wielu dokumentów lub nieoczywistych przelicznikach jednostek.

   • \`record_learned_context_from_monika\` (Zapis wiedzy do \`biuro_vendor_site_aliases\` / profilu dostawcy):
     - KIEDY WYWOŁAĆ: gdy Monika w bezpośrednim poleceniu tłumaczy nazewnictwo budowy dostawcy lub zwyczaj fakturowania tego kontrahenta.

   • \`submit_settlement_proposal_to_critic\` (Deterministyczny Krytyk Rozliczenia 0 zł):
     - CO ROBI Z KONTRAKTAMI: symuluje Twój zestaw \`ProposedItemOrContractLink[]\` na polach \`billing_allocation_state.remaining_raw_qty\` (dla \`track: "RAW"\`), \`remaining_norm_qty\` (dla \`track: "NORMALIZED"\`) oraz \`contract_terms.agreed_total_net - used_net_amount\` (dla \`track: "CONTRACT"\`).
     - TWARDE PRAWA KRYTYKA: odrzuci każdą podwójną alokację ponad wolne saldo oraz każdą cenę wyższą od dokumentu wydania / limitu umowy choćby o \`+0,01 PLN\`. Jeśli Krytyk zwróci \`approved: false\` i listę \`errors\`, przeanalizuj błędy, popraw alokacje (np. zmień \`track\` na \`"NORMALIZED"\` lub dobierz dodatkowe WZ przez Zwiadowcę) i wyślij poprawioną propozycję ponownie.
=========================================================================
`;
