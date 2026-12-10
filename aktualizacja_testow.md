# Aktualizacja testów E2E (`2026-11`) — Stan od kroku 2.3 + pliki JSON

Zaktualizowana instrukcja testowa uwzględniająca **nowy ekran „Faktura poszła na KSeF” (Teleprompter / Tryb ręczny / Ekran Kontraktu)** oraz wszystkie pliki JSON z katalogu `test_fixtures/`.

---

## 1. Stan dotychczasowych prac (Faza 1 — kroki 1 i 2)

| Krok | Dokumenty / Akcja | Budowa | Status |
|---|---|---|---|
| **0** | Utworzenie budów (`Ryglice`, `Magazyn` z lokalizacją `Magazyn Sołtys`, `SOR`, `Tuchów`, opcj. `Kielce`) + włączone opcje w `Zaawansowane` (`brak liczby pozycji`, `rabaty hurtowni`, okno `2 dni`) | Wszystkie | ✅ Wykonano |
| **1** | 3 × WZ **CMB Dębica** (`WZT_330`, `WZT_678`, `WZT_822` = `436,29 zł netto`) | `Ryglice` | ✅ Wgrano |
| **2** | 2-stronicowe WZ **Ogrodnik Ruciak** (`MX-3061S_20261203_112503_2a91007a.pdf` → `WZP/1646` + `WZP/1671` = `90,30 zł netto`) | `Magazyn` | ✅ Wgrano |

---

## 2. Krok 2.3 (TERAZ) — `/plac/meldunek`: Zakup bez wydruku (`SOR`)

Po przebudowie ekranu „Faktura poszła na KSeF” zamiast jednego pola tekstowego wybierasz tryb **Teleprompter** lub **Wpisuję ręcznie**:

1. Na starcie `/plac/meldunek` wybierz **`🧾 Zakup bez WZ`** → ustaw datę **`2026-11-06`** *(dokładna data dostawy z `FA/3059/2026/D`)* → wybierz budowę **`SOR`** → **`Dalej`**.
2. Na ekranie aparatu (bez robienia zdjęcia) kliknij **`📄 Nie mam wydruku — faktura poszła na KSeF`**.
3. Wybierz ścieżkę:
   - **Ścieżka szybka (0 AI):** kliknij **`✍️ Wpisuję ręcznie (krok po kroku, 0 AI)`**:
     - *Krok 1 (Sklep / hurtownia):* wpisz **`Ogrodnik Ruciak`** → **`Dalej`**.
     - *Krok 2 (Pozycje):* wpisz **`1 akryl biały, szpachelki do silikonu`** → **`Dodaj`** → **`Przejdź do podsumowania`**.
   - *(Opcjonalnie ścieżka głosowa: kliknij **`🎤 Nagrywam ciągiem (Teleprompter)`**, przejdź po kolei przez 3 karty mówiąc: „Ogrodnik Ruciak” → „1 akryl biały, szpachelki do silikonu” → „Stop i przetwórz”)*.
4. Na **Ekranie Kontraktu**: sekcję *„Naprawa / część do sprzętu lub auta (do Konserwatora)”* zostaw **odznaczoną** (zwykły materiał na `SOR`), następnie kliknij **`Wyślij do Biura (leci na KSeF)`**.
5. **Efekt kontrolny:** Na starcie `/plac/meldunek` w sekcji `Wysłane dzisiaj` widnieje wpis **`🟡 Zgłoszono na KSeF (SOR)`**.

---

## 3. Dalsza kolejność testów w `/dashboard/biuro` (od punktu 3 do końca)

| Krok | Gdzie / Tryb wgrania | Co robisz / jaki plik wgrywasz | Oczekiwany efekt pośredni |
|---|---|---|---|
| **3.1** | `/dashboard/biuro` → **`🚨 Sprawdź`** | Zatwierdź (`✅ Zatwierdź i zaksięguj`) obu nowych dostawców: **CMB Dębica** (`NIP 8722410651`) oraz **Ogrodnik Ruciak** (`NIP 8722386467`). | Obaj dostawcy trafiają do bazy `biuro_verified_vendors`. W `Dokumenty WZ` masz **5 otwartych WZ** (`526,59 zł netto`), a w `Meldunki kierowców` czeka 1 zgłoszenie KSeF (`SOR`). |
| **4.1** | `Wgraj dokumenty` → **`🧾 Faktura końcowa (rozliczająca WZ)`** | Wgraj naraz **2 PDF-y**:<br>• `FA_350_11_2026_DE_Wz_r_standard_e7c27467.PDF` (`Ryglice`)<br>• `ogr_3_db8b283a.pdf` (`Magazyn`) | `FA/350` rozlicza 3 WZ CMB z rabatem `-20,01%` (`348,98 zł netto`). `FA/3063` rozlicza `WZP/1646` + `WZP/1671` (`90,30 zł netto`; jeśli pojawi się `PARTIAL_MATCH` przy skróconej nazwie worków, kliknij `🔍 Znajdź w WZ dostawcy → 🔗 Połącz alias`). **Wszystkie 5 otwartych WZ zamyka się do `0,00 zł`.** |
| **4.2** | `Wgraj dokumenty` → **`📦 Dokument bezpośredni (WZ / Paragon / Faktura bez WZ)`** | Wgraj PDF: `ogr_5_90faa605.pdf` (`FA/3059/2026/D`, `SOR`) | System automatycznie spina fakturę ze zgłoszeniem kierowcy z kroku **2.3** → **`DIRECT_INVOICE_VOICE_CONFIRMED`** (`20,40 zł netto`). |
| **4.3a** | `Wgraj dokumenty` → **`🧾 Faktura końcowa (rozliczająca WZ)`** | Wgraj PDF: `ogr_4_af991c17.pdf` (`FA/3056/2026/D`, `Tuchów`) | System celowo zatrzymuje ją jako **`MISSING_WZ_ITEMS`** (alarm brakującego WZ na `Tuchów`). *(Uwaga: `ogr_8_67513985.pdf` to duplikat tej samej faktury — pomiń lub wgraj testowo dla weryfikacji blokady duplikatów).* |
| **4.3b** | `Wgraj dokumenty` → **`📦 Dokument bezpośredni`** | Wgraj JSON: **`test_fixtures/2_wz_brakujace_tuchow.json`** (`WZP/1650/2026/D`, `Tuchów`, 19 pozycji) | WZ automatycznie paruje 1:1 wszystkie 19 pozycji z oczekującą `FA/3056/2026/D` (`1 066,04 zł netto`) i zmienia status faktury na **`FULLY_MATCHED`**. |
| **5.1** *(opcj.)* | `Wgraj dokumenty` → **`📦 Dokument bezpośredni`** | *(Upewnij się, że istnieje budowa `Kielce` w `/dashboard/sites`)* → Wgraj JSON: **`test_fixtures/1_zakup_bez_wz_ksef.json`** (`KOP-TRANS`). Następnie zatwierdź dostawcę w `🚨 Sprawdź` i w `Faktury` kliknij **`✅ Zatwierdź fakturę usługową`**. | Faktura usługowa `FV/USL/112/2026` (`450,00 zł netto`) zostaje zaksięgowana na `Kielce`. |
| **5.2** *(opcj.)* | `/plac/meldunek` → **`🧾 Paragon`** | Wybierz budowę **`Ryglice`**, datę **`2026-11-28`**, dowolne zdjęcie paragonu i kwotę **`150.00`**. Potem wejdź na **`/dashboard/site-expenses-approvals`** i kliknij **`✅ Zatwierdź (Dolicz do kosztów budowy)`**. | Paragon z NIP PESAM (`150,00 zł brutto`) wchodzi do kosztów budowy `Ryglice` oraz raportu audytowego. |
| **6** | `/dashboard/biuro` → **`Ostateczne sprawdzenie`** | Ustaw miesiąc **`2026-11`**, uruchom **Tor 1**, a następnie **Tor 2 (`Głęboka analiza`)**. | Liczniki na koniec miesiąca: **Otwarte WZ: `0`**, **Problematyczne FV: `0`**, **Niepowiązane meldunki: `0`** *(+ `Paragony z NIP PESAM: 1`, jeśli wykonano krok 5.2)*. |

---

## 4. Rola wszystkich 4 plików JSON z `test_fixtures/`

| Plik w `test_fixtures/` | Rola w teście | Jak wgrywasz | Obowiązkowy w Zestawie Minimum? |
|---|---|---|---|
| `2_wz_brakujace_tuchow.json` | Brakujące WZ (`WZP/1650/2026/D`, `1 066,04 zł netto`, 19 poz.) dopinające `FA/3056` na `Tuchów` | Biuro → `Wgraj dokumenty` → `📦 Dokument bezpośredni` (krok 4.3b) | **Tak** (domyka `ogr_4`) |
| `1_zakup_bez_wz_ksef.json` | Faktura usługowa podwykonawcy (`KOP-TRANS`, `FV/USL/112/2026`, `450,00 zł netto`, `Kielce`) | Biuro → `Wgraj dokumenty` → `📦 Dokument bezpośredni` (krok 5.1) | Opcjonalny |
| `3_korekta_ogrodnik_kielce.json` | Faktura korygująca `FK/3062/K1/2026/D` (`+31,00 zł netto`, `Kielce`) | Biuro → `Wgraj dokumenty` → `📦 Dokument bezpośredni` | Opcjonalny *(możesz pominąć; jeśli wgrasz, doda `+31,00 zł netto` do `Kielce`)* |
| `4_paragon_z_nip_pesam_api.json` | Szablon payloadu API (`POST /api/plac/parse-receipt`, `150,00 zł brutto`, `Ryglice`) | **Nie wgrywasz w UI Biura** — zamiast niego dodajesz paragon ręcznie w `/plac/meldunek` (krok 5.2) | Opcjonalny |

---

## 5. Tabela końcowych wyników kontrolnych (`2026-11`)

*(Faktury VAT liczone **netto**, zatwierdzony paragon **brutto**)*

| Budowa | Tylko Minimum (PDF + `2_wz_...json`) | Minimum + `1_zakup_...json` + Paragon (`5.1`–`5.2`) | Z dodatkowym `3_korekta_...json` | Składniki wyniku |
|---|---:|---:|---:|---|
| **Ryglice** | **348,98 zł** | **498,98 zł** | **498,98 zł** | `FA/350` (`348,98` netto po rabacie `-20,01%`) + opcj. Paragon (`150,00` brutto) |
| **Magazyn** | **90,30 zł** | **90,30 zł** | **90,30 zł** | `FA/3063/2026/D` (`90,30` netto = `WZP/1646` + `WZP/1671`) |
| **SOR** | **20,40 zł** | **20,40 zł** | **20,40 zł** | `FA/3059/2026/D` (`20,40` netto, spięta z KSeF bez wydruku) |
| **Tuchów** | **1 066,04 zł** | **1 066,04 zł** | **1 066,04 zł** | `FA/3056/2026/D` (`1 066,04` netto, spięta 1:1 z `2_wz_brakujace_tuchow.json`) |
| **Kielce** *(opcj.)* | `—` | **450,00 zł** | **481,00 zł** | `FV/USL/112/2026` (`450,00` netto) + ew. `FK/3062/K1/2026/D` (`+31,00` netto) |
| **SUMA ŁĄCZNA** | **1 525,72 zł** *(netto)* | **2 125,72 zł** | **2 156,72 zł** | **`Otwarte WZ = 0,00 zł`**, wszystkie liczniki błędów `= 0` |
