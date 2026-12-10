# Instrukcja testowa E2E (Wersja Minimum) — Listopad 2026 (`2026-11`)

Zoptymalizowany scenariusz testowy, który przy **minimalnej liczbie dokumentów (5 WZ + 4 faktury PDF + 1 duplikat + opcjonalnie 1 paragon i 1 faktura JSON)** sprawdza **wszystkie mechanizmy systemu**:
- aplikację kierowcy (`/plac/meldunek`: zdjęcie WZ, wielostronicowe WZ, tryb **„Faktura poszła na KSeF bez wydruku”**, paragon),
- obsługę nowych kontrahentów w **`🚨 Sprawdź`**,
- parowanie wielu WZ pod jedną fakturą z **rabatem `-20,01%`** (`CMB`),
- dopasowanie budowy z pola lokalizacji (`Magazyn` / `Magazyn Sołtys`) oraz aliasowanie skróconych nazw towarów (`Ogrodnik`),
- blokadę twardego **duplikatu** (`ogr_8` vs `ogr_4`) i test brakującego WZ (`Wariant B`),
- ścieżkę akceptacji Konserwatora (`/dashboard/site-expenses-approvals`) oraz **Ostateczne sprawdzenie miesiąca (`2026-11`)**.

---

## 1. Krok 0 — Przygotowanie środowiska i ustawień

1. **Utwórz 4 budowy w `/dashboard/sites`** *(plus `Kielce` jeśli testujesz też opcjonalny JSON usługowy)*:
   - `Ryglice`
   - `Magazyn` — **WAŻNE:** w polu **Lokalizacja** wpisz **`Magazyn Sołtys`** *(żeby WZP/1671 z opisem `MAGAZYN SOŁTYS` trafiło na tę samą budowę bez `AMBIGUOUS`)*
   - `SOR`
   - `Tuchów`
   - *(Opcjonalnie do kroku 5.1)* `Kielce`
2. **Sprawdź ustawienia w `/dashboard/biuro` → zakładka `Zaawansowane` (oba zielone ptaszki MAJĄ BYĆ WŁĄCZONE):**
   - ✅ **Zezwalaj na brak podania liczby pozycji w nagraniu** — wymagane przy zgłoszeniach `Faktura na KSeF`, gdy kierowca wymieni np. 1–2 towary z faktury, która ma 3 pozycje.
   - ✅ **Automatycznie zatwierdzaj ceny niższe niż na WZ (rabaty hurtowni)** — wymagane, aby faktura CMB (`-20,01%` rabatu względem kwitów WZ) przeszła automatycznie bez ręcznej blokady.
   - **Okno czasowe dopasowania nagrań kierowców:** zostaw **`2 dni`** *(dlatego w krokach kierowcy ustawiasz dokładną datę dostawy z dokumentu)*.

---

## 2. Faza 1 — Zgłoszenia kierowcy w `/plac/meldunek` (zdjęcia WZ + KSeF bez wydruku)

Wejdź na **`/plac/meldunek`** jak kierowca w terenie:

1. **CMB Dębica — 3 WZ dla budowy `Ryglice`** *(możesz wszystkie 3 sfotografować w apce, albo tylko 1 przez apkę a pozostałe 2 wrzucić od razu w Biurze — ważne, by w bazie znalazły się wszystkie 3 przed wgraniem faktury `FA/350`)*:
   - Wybierz **`📦 WZ`** → budowa **`Ryglice`**:
     - Data **`2026-11-06`**: `WZT_330_11_2026_DE_Wz_r_standard_7b021fb5.PDF` (`145,43 zł netto`)
     - Data **`2026-11-13`**: `WZT_678_11_2026_DE_Wz_r_standard_cd2b72eb.PDF` (`145,43 zł netto`)
     - Data **`2026-11-16`**: `WZT_822_11_2026_DE_Wz_r_standard_51d0379e.PDF` (`145,43 zł netto`)
   - Przy pierwszej wysyłce z CMB zobaczysz na telefonie status `🟡 Wysłano do Biura` (nowy kontrahent).
2. **Ogrodnik Ruciak — 2-stronicowe WZ dla budowy `Magazyn`:**
   - Wybierz **`📦 WZ`** → ustaw datę **`2026-11-27`** → wybierz budowę **`Magazyn`**.
   - Zrób zdjęcie/wgraj obie strony z pliku **`MX-3061S_20261203_112503_2a91007a.pdf`** (`WZP/1646` `82,50` + `WZP/1671` `7,80` = `90,30 zł netto`) jako jedno wielostronicowe zgłoszenie i wyślij.
3. **Zakup bez wydruku — „Faktura poszła na KSeF” (`SOR`):**
   - Wybierz **`🧾 Zakup bez WZ`** → ustaw datę **`2026-11-06`** *(dokładna data dostawy z `FA/3059/2026/D`)* → wybierz budowę **`SOR`** → **`Dalej`**.
   - Na ekranie aparatu (bez zdjęcia) kliknij **`📄 Nie mam wydruku — faktura poszła na KSeF`**.
   - Sklep: **`Ogrodnik Ruciak`**.
   - W polu *Co kupiłeś?* wpisz **`1 akryl biały, szpachelki do silikonu`** → **`Dodaj`** → **`Wyślij do Biura (leci na KSeF)`**.
   - **Efekt pośredni:** Na starcie `/plac/meldunek` w `Wysłane dzisiaj` widnieje wpis `🟡 Zgłoszono na KSeF` (`SOR`).

---

## 3. Faza 2 — Zatwierdzenie nowych kontrahentów w Biurze (`/dashboard/biuro`)

1. Otwórz **`/dashboard/biuro`** i kliknij w prawym górnym rogu **`🚨 Sprawdź`**.
2. Zatwierdź (`✅ Zatwierdź i zaksięguj`) pierwsze pojawienie się:
   - **CMB Dębica** (`NIP 8722410651`)
   - **Ogrodnik Ruciak** (`NIP 8722386467`)
3. **Efekt pośredni:** Obaj dostawcy trafiają do stałej bazy `biuro_verified_vendors`. W zakładce `Dokumenty WZ` masz **5 otwartych WZ** na kwotę **`526,59 zł netto`** (`436,29` CMB + `90,30` Ogrodnik).

---

## 4. Faza 3 — Rozliczenie tylko 4 faktur w Biurze + test duplikatu

1. **Faktury końcowe rozliczające WZ (`Wgraj dokumenty` → tryb `🧾 Faktura końcowa (rozliczająca WZ)`):**
   - Wgraj naraz **2 faktury**:
     - **`FA_350_11_2026_DE_Wz_r_standard_e7c27467.PDF`** (`FA/350/11/2026/DE`, `Ryglice` — CMB podaje numery WZ na fakturze)
     - **`ogr_3_db8b283a.pdf`** (`FA/3063/2026/D`, `Magazyn` — Ogrodnik **nie podaje** numerów WZ; system sam szuka WZ i paruje 1:1)
   - **Co sprawdzić:**
     - `FA/350` rozlicza wszystkie 3 WZ CMB z rabatem `-20,01%` na **`348,98 zł netto`** (`FULLY_MATCHED`).
     - `FA/3063` rozlicza 2 WZ Ogrodnika (`WZP/1646` + `WZP/1671`) na **`90,30 zł netto`**. Jeśli skrócona nazwa na WZ (`WORKI NA ŚMIECI STYROPIAN B`) pokaże `PARTIAL_MATCH`, kliknij **`🔍 Znajdź w WZ dostawcy` → `🔗 Połącz alias`**.
     - Wszystkie **5 WZ** zamykają się do **`0,00 zł` otwartych**.
2. **Faktura do zgłoszenia KSeF bez wydruku (`SOR`):**
   - Przełącz tryb na **`📦 Dokument bezpośredni (WZ / Paragon / Faktura bez WZ)`** i wgraj **`ogr_5_90faa605.pdf`** (`FA/3059/2026/D`, `SOR`, **`20,40 zł netto`**).
   - **Efekt:** System automatycznie łączy fakturę ze zgłoszeniem kierowcy z Fazy 1 (`DIRECT_INVOICE_VOICE_CONFIRMED` — *Spięto z KSeF*).
3. **Faktura do WZ bez dostarczonego jeszcze WZ (`ogr_4` dla `Tuchów`, `1 066,04 zł netto`):**
   - Wgraj **`ogr_4_af991c17.pdf`** (`FA/3056/2026/D`) w trybie **`🧾 Faktura końcowa (rozliczająca WZ)`**.
   - **Efekt pośredni:** System szuka WZ Ogrodnika dla `Tuchów` i zatrzymuje fakturę ze statusem **`MISSING_WZ_ITEMS`** (sygnał dla Biura: „brakuje WZ na budowę Tuchów”).
   - Następnie przełącz tryb na **`📦 Dokument bezpośredni`** i wgraj brakujące WZ **`test_fixtures/2_wz_brakujace_tuchow.json`** (`WZP/1650/2026/D`, 19 pozycji) — albo wrzuć dowolne zdjęcie/PDF tego WZ przez `/plac/meldunek`.
   - **Efekt:** System automatycznie paruje 1:1 wszystkie 19 pozycji z oczekującą `FA/3056/2026/D` i zmienia jej status na **`FULLY_MATCHED`**.
   - *(Uwaga o `ogr_8_67513985.pdf`: plik `ogr_8` w Twojej paczce to dokładnie ta sama faktura `FA/3056/2026/D` o tym samym numerze KSeF `8722386467-20261130-62EE13000057-87` — możesz go pominąć, a jeśli wrzucisz go na próbę, system zablokuje go jako ponowny zapis tej samej faktury).*

---

## 5. Faza 4 (Opcjonalna) — Usługa JSON + Paragon z NIP PESAM i Konserwator

Jeśli chcesz przetestować również obieg **usługi podwykonawcy** oraz **paragonu przez Konserwatora**:

1. **Usługa bez WZ (`test_fixtures/1_zakup_bez_wz_ksef.json`, `Kielce`, `450,00 zł netto`):**
   - W trybie **`📦 Dokument bezpośredni`** wgraj z dysku `test_fixtures/1_zakup_bez_wz_ksef.json` (`KOP-TRANS`).
   - Zatwierdź nowego kontrahenta w `🚨 Sprawdź`, a potem w zakładce `Faktury` kliknij **`✅ Zatwierdź fakturę usługową`**.
2. **Paragon z NIP PESAM (`Ryglice`, `150,00 zł brutto`):**
   - W **`/plac/meldunek`** wybierz **`🧾 Paragon`**, ustaw datę **`2026-11-28`**, budowę **`Ryglice`**, dodaj zdjęcie paragonu i kwotę **`150.00`** *(lub wyślij `test_fixtures/4_paragon_z_nip_pesam_api.json` przez API)*.
   - Wejdź na **`/dashboard/site-expenses-approvals`** i kliknij **`✅ Zatwierdź (Dolicz do kosztów budowy)`**.

---

## 6. Faza 5 — Ostateczne sprawdzenie miesiąca (`2026-11`)

1. W `/dashboard/biuro` → zakładka **`Ostateczne sprawdzenie`** zmień miesiąc na **`2026-11`**.
2. Uruchom **Tor 1**, a następnie **Tor 2 (`Głęboka analiza`)**.
3. **Oczekiwane liczniki:** `Otwarte WZ: 0`, `Problematyczne FV: 0`, `Niepowiązane meldunki: 0` *(oraz `Paragony z NIP PESAM: 1`, jeśli wykonałeś opcjonalny test paragonu)*.

---

## 7. Oczekiwane rozliczenie końcowe (Zestaw Minimum)

*(Faktury VAT liczone są **netto**, zatwierdzone paragony **brutto**)*

| Budowa | Podstawowy Zestaw Minimum (4 FV PDF) | + Paragon (`150 zł`) i Usługa JSON (`450 zł`) | Składniki |
|---|---:|---:|---|
| **Ryglice** | **348,98 zł** | **498,98 zł** | `FA/350` (`348,98` netto po rabacie) + ew. Paragon (`150,00` brutto) |
| **Magazyn** | **90,30 zł** | **90,30 zł** | `FA/3063/2026/D` (`90,30` netto, 2 WZ) |
| **SOR** | **20,40 zł** | **20,40 zł** | `FA/3059/2026/D` (`20,40` netto, spięte z meldunkiem KSeF bez wydruku) |
| **Tuchów** | **1 066,04 zł** | **1 066,04 zł** | `FA/3056/2026/D` (`1 066,04` netto, spięte 1:1 z `2_wz_brakujace_tuchow.json`) |
| **Kielce** *(opcj.)* | `—` | **450,00 zł** | `FV/USL/112/2026` (`450,00` netto) |
| **SUMA ŁĄCZNA** | **1 525,72 zł** *(netto)* | **2 125,72 zł** | **`1 975,72 zł netto` z faktur + `150,00 zł brutto` z paragonu** (`Otwarte WZ = 0,00 zł`) |

---

> *(Uwaga: pozostałe pliki PDF z paczki — `MX-3061S_...2355` + `ogr_2` dla `TC Stomil Sołtys`, `MX-3061S_...d96b` + `ogr_1` dla `Ryglice`, `MX-3061S_...d2fa` + `ogr_6` + `3_korekta` dla `Kielce` oraz `ogr_7` dla `Siedliska` — możesz pominąć w teście funkcjonalnym; służą tylko do pełnego testu masowego wolumenu).*
