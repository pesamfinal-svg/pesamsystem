# Raport diagnostyczny systemu rozliczania (WZ / Faktury / Paragony)

Data uruchomienia: 2026-12-06T01:24:16.292Z
Wynik aktualnego systemu: **19 / 19 OK** (0 wykrytych problemów)

| ID | Obszar | Scenariusz | Status | Oczekiwane | Rzeczywiste | Diagnoza |
|---|---|---|---|---|---|---|
| S01 | WZ_FV | 1-do-1: WZ i Faktura na tej samej budowie | ✅ PASS | FULLY_MATCHED (27.00 zł) | FULLY_MATCHED (27.00 zł) | OK — wynik zgodny ze wzorcem. |
| S02 | WZ_FV | Cykl miesięczny (01.11 -> 10.12, 39 dni): agregacja N-do-1 | ✅ PASS | FULLY_MATCHED (5 kg z 2 WZ) | FULLY_MATCHED (5 kg z 2 WZ) | OK — wynik zgodny ze wzorcem. |
| S03 | WZ_FV | CMB z jawnym numerem WZT/330/2026 (>45 dni) | ✅ PASS | FULLY_MATCHED (1700.00 zł) | FULLY_MATCHED (1700.00 zł) | OK — wynik zgodny ze wzorcem. |
| S04 | NAZEWNICTWO_JEDNOSTKI | Skrót i inny zapis wymiaru: "TAŚMA TYNKARSKA 48MM/50MM" vs "TAŚMA TYNK. 48X50" | ✅ PASS | FULLY_MATCHED | FULLY_MATCHED (AUTO_APPROVED) | OK — wynik zgodny ze wzorcem. |
| S05 | NAZEWNICTWO_JEDNOSTKI | Różne jednostki bez reguły przeliczenia: WZ "1 op. (27 zł)" vs FV "50 szt. (0.54 zł)" | ✅ PASS | UNIT_MISMATCH + podpowiedź przelicznika 50 | MISSING_WZ_ITEMS / wiersz: UNIT_MISMATCH (Niezgodność jednostek: WZ ma "opak", a faktura "szt" (sugerowany przelicznik z cen: 1 opak = 50 szt).) | OK — wynik zgodny ze wzorcem. |
| S06 | WZ_FV | Izolacja budów: ta sama pozycja na 2 budowach | ✅ PASS | FULLY_MATCHED z DIAG-WZ-B (CZP TUCHÓW) | FULLY_MATCHED z DIAG-WZ-B | OK — wynik zgodny ze wzorcem. |
| S07 | NAZEWNICTWO_JEDNOSTKI | Ochrona wymiarowa: 4,8x35 nie łączy się z 4,8x55 | ✅ PASS | MISSING_WZ_ITEMS / UNMATCHED | MISSING_WZ_ITEMS / UNMATCHED | OK — wynik zgodny ze wzorcem. |
| S08 | WZ_FV | Zakup bezpośredni KSeF bez WZ (potwierdzony meldunkiem kierowcy) | ✅ PASS | DIRECT_INVOICE_VOICE_CONFIRMED (site-kielce) | DIRECT_INVOICE_VOICE_CONFIRMED (site-kielce) | OK — wynik zgodny ze wzorcem. |
| S09 | WYSZUKIWARKA | Wyszukiwarka WZ po Torze 1 i Torze 2 + synonimy | ✅ PASS | Wszystkie 4 frazy znajdują WZ | 4/4 znalezione | OK — wynik zgodny ze wzorcem. |
| S10 | PARAGONY | Paragony na budowie: odrzucone nie wchodzą na listę ani do sumy kosztów | ✅ PASS | 2 widoczne, suma = 38.50 zł | 2 widoczne, suma = 38.50 zł | OK — wynik zgodny ze wzorcem. |
| S11 | BUDOWY | SiteMatcher: rozpoznawanie budów ze skrótów i odmiany polskiej | ✅ PASS | Dębica H400 -> site-debica, Ryglice -> site-ryglice | Dębica -> site-debica, Ryglice -> site-ryglice | OK — wynik zgodny ze wzorcem. |
| S12 | MATEMATYKA | DualUnitEngine: niezmienność sumy netto przy konwersji op -> m2 | ✅ PASS | raw=493.80 zł, norm=493.80 zł (12 m2) | raw=493.80 zł, norm=493.80 zł (12 m2) | OK — wynik zgodny ze wzorcem. |
| S13 | WZ_FV | Ten sam towar w 2 cenach (18 zł i 22 zł): dobór WZ po cenie jednostkowej | ✅ PASS | FULLY_MATCHED (18zł -> WZP/701, 22zł -> WZP/715) | FULLY_MATCHED (18zł -> WZP/701/2026, 22zł -> WZP/715/2026) | OK — wynik zgodny ze wzorcem. |
| S14 | WZ_FV | WZ bez przypisanej budowy (NIE PRZYPISANO) jako fallback dla faktury | ✅ PASS | FULLY_MATCHED (23.22 zł) | FULLY_MATCHED (23.22 zł) | OK — wynik zgodny ze wzorcem. |
| S15 | NAZEWNICTWO_JEDNOSTKI | Równoważne jednostki: "OP." na WZ vs "opak." na FV | ✅ PASS | FULLY_MATCHED | FULLY_MATCHED | OK — wynik zgodny ze wzorcem. |
| S16 | MATEMATYKA | Sumowanie ułamkowej wagi (4.235 kg + 0.765 kg -> 5 kg) | ✅ PASS | FULLY_MATCHED (5 kg) | FULLY_MATCHED (5 kg) | OK — wynik zgodny ze wzorcem. |
| S17 | WZ_FV | 2 linie tego samego towaru na jednej WZ (2 + 8 szt.) -> 1 linia na FV (10 szt.) | ✅ PASS | FULLY_MATCHED (10 szt.) | FULLY_MATCHED (10 szt.) | OK — wynik zgodny ze wzorcem. |
| S18 | NAZEWNICTWO_JEDNOSTKI | Polskie znaki na FV vs brak polskich znaków na WZ (ŻÓŁTA <-> ZOLTA) | ✅ PASS | FULLY_MATCHED | FULLY_MATCHED | OK — wynik zgodny ze wzorcem. |
| S19 | MATEMATYKA | Tolerancja groszowa (10.00 zł na WZ vs 10.01 zł na FV) | ✅ PASS | FULLY_MATCHED | FULLY_MATCHED | OK — wynik zgodny ze wzorcem. |

## Wirtualna symulacja po naprawie wykrytych błędów

| ID | Symulacja | Status | Oczekiwane | Rzeczywiste | Wniosek |
|---|---|---|---|---|---|
| V04 | [SYMULACJA] Naprawa S04: normalizacja 48MM/50MM -> 48X50 | ✅ PASS | FULLY_MATCHED | FULLY_MATCHED | Po dodaniu tej reguły do ksef-reconciler.ts błąd S04 znika w 100%. |
| V05A | [SYMULACJA] Naprawa S05a: wybór Toru 2 (50 szt.) gdy raw.unit (op) != fv.unit (szt) | ✅ PASS | FULLY_MATCHED (50 szt = 27.00 zł) | FULLY_MATCHED (50 szt = 27.00 zł) | Po poprawce wyboru toru przy różnicy jednostek w ksef-reconciler.ts pozycja spina się w 100%. |
| V05B | [SYMULACJA] Naprawa S05b: zachowanie "op" w DualUnitEngine + wykrycie UNIT_MISMATCH | ✅ PASS | UNIT_MISMATCH (WZ: op, FV: szt) + sugestia 27.00/0.54 = 50 | UNIT_MISMATCH (sugestia: 1 op = 50 szt) | Zachowanie "op" przy 1:1 zapobiega fałszywemu zaliczeniu "1 op." jako "1 szt.". |