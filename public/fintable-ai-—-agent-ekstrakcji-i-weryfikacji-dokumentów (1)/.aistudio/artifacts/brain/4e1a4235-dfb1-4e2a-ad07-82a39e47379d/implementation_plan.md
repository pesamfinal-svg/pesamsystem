# Propozycja Rozbudowy FinTable AI — Architektura 3-Modułowa (Optymalizacja Kosztów, Szybkości i Bezpieczeństwa Produkcyjnego)

Plan opisuje przygotowanie kompletnego dokumentu techniczno-architektonicznego **„Propozycja rozbudowy”** przeznaczonego dla zespołu i kolejnych sesji AI, bez ingerencji w obecny działający kod aplikacji. Docelowa architektura łączy maksymalną optymalizację kosztów i szybkości (deterministyczny routing po NIP + kalibrowany matcher tytułu) z twardymi bezpiecznikami produkcyjnymi oraz jednoznacznym rozdziałem na to, **gdzie pracuje AI**, a gdzie **wyłącznie darmowy, deterministyczny kod JS**.

---

## Przegląd decyzji użytkownika i twarde zasady bezpieczeństwa

> [!IMPORTANT]
> **Kluczowa zasada #1 (Circuit Breaker):** Szybka ścieżka Flasha (`matched: true` w Module 0) jest bezpieczna **wyłącznie dlatego, że istniejący silnik matematyczny (wymóg 100% PASS skilli audytu) wraz z kontrolą odcisku kolumn pełni rolę twardego, bezwzględnego bezpiecznika**. Dopasowanie tytułu nigdy nie zwalnia dokumentu z pełnej weryfikacji matematycznej — każde odchylenie sum lub zmiana układu kolumn automatycznie przerywa szybką ścieżkę i eskaluje dokument do dużego modelu.

> [!NOTE]
> **Kluczowa zasada #2 (ZERO AI w Module 2):** Moduł 2 **nie uruchamia żadnego AI i nie tworzy żadnych nowych wzorów ani funkcji**. Wszystkie wzory (schemat tytułu, mapa kolumn wydruku i wirtualnych, wybrane skille matematyczne oraz ewentualny wzór awaryjny) tworzy **wyłącznie raz Moduł 1 (duży model AI)** przy pierwszym skanie danego dostawcy lub po zmianie jego layoutu. Moduł 2 to **jeden uniwersalny, w 100% deterministyczny składacz JS (koszt = 0 zł, czas < 1 ms)**, który automatycznie korzysta z danych odczytanych przez Flasha, wyników silnika matematycznego oraz wzorca z Modułu 1, aby złożyć ujednolicony JSON konkretnego dokumentu.

- **Decyzja 1 — Zero ingerencji w działający kod (tylko dokument propozycji)**: W tym kroku tworzymy wyłącznie samodzielny dokument referencyjny propozycji rozbudowy — żaden plik aplikacji, obecny odczyt Flash ani silnik matematyczny nie będą modyfikowane.
- **Decyzja 2 — Schemat typu dokumentu per dostawca + wielostopniowy bezpiecznik**: Duży model (`gemini-4-hydrogen`) przy pierwszym skanie tworzy schemat rozpoznawania typu dokumentu dla dostawcy (wzorce stringowe tytułu, prefiksy numerów, flagi logiczne `boolean` oraz **odcisk układu kolumn**). Kolejne skany przechodzą przez deterministyczny router JS, ale przed finalnym zapisem zawsze przechodzą przez bezpiecznik 100% PASS matematyki.
- **Decyzja 3 — Kontrola jakości i wersjonowanie wzorców**: Wzorce przechodzą cykl życia `DRAFT → ACTIVE` (potwierdzenie ręczne albo 2–3 spójne skany z 100% PASS) oraz pełne wersjonowanie (`v1`, `v2`, `ACTIVE / DEPRECATED`), aby jeden nietypowy dokument lub zmiana ERP dostawcy nigdy nie zatruły kolejnych odczytów.
- **Decyzja 4 — Osobna główna zakładka „Spływające Dokumenty” dla Modułu 2**: Gotowe, ustandaryzowane JSON-y spływających dokumentów (powiązane z dokładną wersją wzorca `templateId + schemaVersion`) trafiają docelowo do osobnej głównej zakładki w górnym menu.

---

## 1. Przegląd: gdzie pracuje AI, a gdzie czysty kod JS

| Etap / Moduł | Czy używa AI? | Kto tworzy wzory / reguły? | Koszt przy kolejnym dokumencie |
| :--- | :--- | :--- | :--- |
| **Moduł 0 — Wstępny Router** | Lekki odczyt nagłówka/NIP (`flash-lite`), dopasowanie w **100% czysty JS** | Korzysta z sygnatury z Modułu 1 | Minimalny (OCR nagłówka) + **0 zł** za dopasowanie |
| **Moduł 1 — Wzorzec Dostawcy** | **TAK (`gemini-4-hydrogen`)** — uruchamiany **tylko przy 1. skanie** lub przy zmianie layoutu | **TUTAJ AI tworzy raz wszystkie wzory**: schemat tytułu, mapę kolumn, kolumny wirtualne, skille matematyczne | **0 zł** dla znanych dokumentów (nie uruchamia się!) |
| **Ścieżka szybka Flash** | **TAK (`gemini-3.5-flash-lite`)** — tylko przepisanie fizycznych pól z papieru | Nie tworzy wzorów, nie liczy matematyki | Bardzo niski (tylko szybkie przepisanie tabeli) |
| **Zamrożony Silnik Matematyczny** | **NIE (100% czysty JS)** | Wykonuje automatycznie skille i wzory zapisane w Module 1 | **0 zł** (< 5 ms) |
| **Moduł 2 — Spływające Dokumenty** | **NIE (100% czysty JS)** | **Nie tworzy wzorów** — składa ujednolicony JSON dokumentu z wyników Flasha, silnika JS i referencji do Modułu 1 | **0 zł** (< 1 ms) |

- **Odbiorca dokumentu propozycji**: Właściciel produktu oraz przyszli agenci AI wdrażający kolejne etapy rozbudowy.
- **Główna wartość**: Nie tylko niższy koszt i krótszy czas przetwarzania, ale też pełna przewidywalność — AI generuje reguły **tylko w jednym miejscu (Moduł 1)**, a reszta potoku wykonuje je deterministycznie i zabezpiecza audytem 100% PASS.

---

## 2. Doświadczenie użytkownika (UX) i projekt docelowej zakładki Modułu 2

> [!NOTE]
> Sekcja stanowi specyfikację docelowego UX opisaną w dokumencie propozycji — na tym etapie interfejs aplikacji pozostaje bez zmian.

### Przepływ użytkownika i obsługa stanów bezpieczeństwa
1. **Wgranie dokumentu w Analizatorze**: Użytkownik wgrywa skan (np. `WYDANIE - PRZELEW nr: WZP/1671/2026/D`).
2. **Routing i weryfikacja (Moduł 0 + Bezpiecznik)**:
   - Jeśli dostawca i wersja `ACTIVE` wzorca pasują (NIP + kalibrowany tytuł + zgodność odcisku kolumn) → dokument idzie szybką ścieżką Flasha.
   - Jeśli bezpiecznik matematyczny wykryje jakikolwiek niespełniony skill (lub rozjazd kolumn, np. dostawca dodał kolumnę `Rabat %`) → system automatycznie odrzuca wynik szybkiej ścieżki, eskaluje do dużego modelu w Module 1 i proponuje **nową wersję wzorca (`v2`, status `DRAFT`)** zamiast cicho zapisywać błędne kwoty.
3. **Potwierdzenie wzorca (`DRAFT → ACTIVE`) w Wzorcach Kontrahentów**:
   - Nowy wzorzec po pierwszym skanie widnieje jako **Roboczy (v1)** z przyciskiem **Zatwierdź wzorzec** (lub automatycznie przechodzi w **Aktywny** po 2–3 kolejnych bezbłędnych dokumentach ze 100% PASS).
   - Starsze wersje po zmianie ERP dostawcy pozostają archiwalne jako **Archiwalna (v1)**, a domyślnie używana jest **Aktywna (v2)**.
4. **Osobna główna zakładka „Spływające Dokumenty” (Moduł 2)**:
   - Osobna pozycja w górnej nawigacji obok *Wzorców Kontrahentów*.
   - Lewa kolumna: lista przeprocesowanych dokumentów z filtrami (dostawca/NIP, typ dokumentu, status matematyczny, ścieżka przetwarzania).
   - Prawa kolumna: interaktywne **Drzewo JSON Dokumentu** (z przełącznikiem *Drzewo / Surowy JSON* i przyciskiem kopiowania), pokazujące wersję użytego wzorca (`v1`/`v2`), rozdział danych **Wydruk (Flash)** vs **Wirtualne (JS)** oraz wynik bezpiecznika matematycznego.

### Spójność wizualna
- Spokojna, czytelna estetyka księgowo-techniczna zgodna z obecnymi tokenami aplikacji (`--background`, `--foreground`, `--primary`), cyfry `tabular-nums`, font monospace dla JSON-a i sygnatur, minimalizm bez zbędnego szumu wizualnego.

---

## 3. Kluczowe decyzje techniczne i kompromisy

### Decyzja 1: Jedno miejsce tworzenia wzorów (Moduł 1) vs bez-AI składanie dokumentu (Moduł 2)
- **Wybrane podejście**: Moduł 2 jest całkowicie bezstanowym, deterministycznym mapperem JS wspólnym dla wszystkich dostawców — bierze wynik z Flasha + wyliczone kolumny wirtualne z silnika matematycznego + metadane wersji wzorca z Modułu 1 i emituje gotowy JSON konkretnego dokumentu.
- **Dlaczego**: Gdyby Moduł 2 również wywoływał AI lub generował własne funkcje, dublowałby koszt i odpowiedzialność Modułu 1. Trzymając wszystkie reguły w jednym miejscu (Moduł 1), każdy kolejny dokument kosztuje zero dodatkowych wywołań przy pakowaniu JSON-a i daje w 100% powtarzalny format wyjściowy.

### Decyzja 2: Bezpiecznik szybkiej ścieżki — Audyt 100% PASS + Odcisk kolumn (`headerFingerprint`)
- **Wybrane podejście**: Moduł 0 odpowiada wyłącznie za *hipotezę routingu* (NIP + typ dokumentu). Przed uznaniem wyniku szybkiej ścieżki za poprawny działają dwie twarde bariery: (1) porównanie odcisku nagłówków tabeli ze wzorcem, (2) 100% zaliczonych skilli w zamrożonym silniku matematycznym. Porażka którejkolwiek bariery automatycznie uruchamia eskalację do dużego modelu w Module 1.
- **Dlaczego**: Eliminuje najgroźniejsze ryzyko produkcyjne — ciche wpisanie danych do złych kolumn, gdy dostawca zmieni układ tabeli przy niezmienionym tytule dokumentu.

### Decyzja 3: Cykl życia wzorca (`DRAFT → ACTIVE`) i wersjonowanie (`v1`, `v2`, `DEPRECATED`)
- **Wybrane podejście**: Każdy wzorzec ma jawny `lifecycleStatus` (`DRAFT` / `ACTIVE` / `DEPRECATED`), numer `schemaVersion` oraz licznik `verifiedDocumentCount`. Pierwszy skan tworzy `DRAFT`; pełne zaufanie dla szybkiej ścieżki następuje po kliknięciu „Zatwierdź” albo po 2–3 kolejnych dokumentach ze 100% PASS i identycznym odciskiem kolumn. Zmiana układu dostawcy tworzy wersję `v+1` zamiast nadpisywać `v1`.
- **Dlaczego**: Chroni system przed zatruciem wzorca przez pojedynczy nietypowy pierwszy dokument oraz przed narastaniem sprzecznych sygnatur przy zmianie programu księgowego u dostawcy.

### Decyzja 4: Kalibrowane dopasowanie tytułów zamiast sztywnego „20% Levenshteina” + NIP O(1)
- **Wybrane podejście**:
  - **NIP**: Regex wyciąga wszystkie 10-cyfrowe NIP-y (z pominięciem NIP-u własnego nabywcy), lookup O(1) po kluczu NIP; fallback nazwy (trigram/Levenshtein) wyłącznie przy nieczytelnym NIP-ie; twardy zakaz zapisu pod `NIP: BRAK`.
  - **Krótkie kody i prefiksy (2–4 znaki, np. `WZ`, `FV`, `WZP`)**: normalizacja pomyłek OCR (`0→O`, `1→I`, `2→Z`, `5→S`, `8→B`) + ścisłe dopasowanie na granicy słowa/prefiksu numeru (np. `^WZP[/-]`).
  - **Tytuły frazowe (≥ 5 znaków, np. `WYDANIE - PRZELEW`, `FAKTURA VAT`, `FAKTURA KOREKTA`)**: dystans Levenshteina z twardym sufitem `maxDistance = Math.min(2, Math.floor(len * 0.18))` + **reguła niejednoznaczności** (gdy pasują 2 różne typy lub różnica wyniku jest za mała → `AMBIGUOUS` → eskalacja do Modułu 1).
  - **Walidacja korpusowa**: zestaw par „łatwo mylących się” tytułów do zmierzenia progów przed wdrożeniem produkcyjnym.

---

## 4. Architektura techniczna i strategia danych *(Referencja do dokumentu propozycji)*

### Diagram architektury z bezpiecznikiem, wersjonowaniem i wyraźnym podziałem AI vs czysty JS

```text
                       ┌────────────────────────────────────────┐
                       │       Nowy plik / skan dokumentu       │
                       └───────────────────┬────────────────────┘
                                           │
                                           ▼
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ MODUŁ 0: Wstępny odczyt i deterministyczny Router (Koszty & Szybkość)        │
 │  1. [AI lekki] Flash (flash-lite): NIP-y, nagłówek, lista nagłówków kolumn   │
 │  2. [Czysty JS] extractAndNormalizeNip() (bez NIP własnego) → Lookup O(1)    │
 │  3. [Czysty JS] matchDocTypeCalibrated() (mapa OCR + Levenshtein ≤ 2)        │
 │  4. [Czysty JS] checkHeaderFingerprint() → czy układ kolumn = wersja ACTIVE? │
 └──────────────────────┬─────────────────────────────────┬─────────────────────┘
                        │ MATCH (ACTIVE + zgodne kolumny) │ MISS / DRAFT / AMBIGUOUS / DRIFT
                        ▼                                 ▼
 ┌───────────────────────────────────────┐   ┌──────────────────────────────────────────┐
 │ ŚCIEŻKA SZYBKA [AI lekki: flash-lite] │   │ MODUŁ 1 [AI duży: gemini-4-hydrogen]     │
 │ • Przepisuje wyłącznie fizyczne       │   │ • JEDYNE miejsce, gdzie AI tworzy wzory! │
 │   kolumny z wersji ACTIVE wzorca      │   │ • Tworzy schemat tytułu (string + bool), │
 │ • Nie tworzy wzorów, nie liczy matmy  │   │   mapę kolumn (wydruk + wirtualne),      │
 │                                       │   │   odcisk kolumn i skille matematyczne    │
 └──────────────────┬────────────────────┘   │ • Zapisuje wersję v1 lub v+1 jako DRAFT  │
                    │                        └────────────────────┬─────────────────────┘
                    ▼                                             │
 ┌────────────────────────────────────────────────────────────────┴─────────────┐
 │ ZAMROŻONY RDZEŃ + TWARDY BEZPIECZNIK [100% Czysty JS — 0 zł AI]              │
 │  • Automatycznie wykonuje wzory i kolumny wirtualne zapisane w Module 1      │
 │  • Sprawdza 100% wymaganych skilli audytu                                    │
 │  • CIRCUIT BREAKER: Błąd matematyki na szybkiej ścieżce                      │
 │    ══► odrzuca wynik Flasha ══► AUTO-ESKALACJA do Modułu 1 (nowa wersja v+1) │
 └─────────────────────────────────────────┬────────────────────────────────────┘
                                           │ 100% PASS (lub raport rozbieżności po eskalacji)
                                           ▼
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ MODUŁ 2: Spływające Dokumenty [100% Czysty JS — ZERO AI — Koszt 0 zł]        │
 │  • NIE wywołuje AI i NIE tworzy żadnych nowych funkcji ani wzorów            │
 │  • Pakuje gotowe wyniki w jeden ujednolicony JSON dokumentu (z v1/v2 wzorca) │
 │  • Rozdziela jawnie pola: zWydruku (Flash) vs wirtualneWyliczone (JS)        │
 │  • Aktualizuje licznik verifiedDocumentCount (promocja DRAFT → ACTIVE po N)  │
 │  • Prezentowany w osobnej głównej zakładce "Spływające Dokumenty"            │
 └──────────────────────────────────────────────────────────────────────────────┘
```

### Kluczowe encje opisane w dokumencie propozycji
- **Wersjonowany Wzorzec (Moduł 1 — tworzony przez AI raz na układ)**:
  - `id`, `contractorNip`, `documentType`, `schemaVersion` (`1, 2, ...`),
  - `lifecycleStatus`: `'DRAFT' | 'ACTIVE' | 'DEPRECATED'`,
  - `verifiedDocumentCount`, `approvedByHuman`,
  - `headerFingerprint`: znormalizowany odcisk nagłówków tabeli,
  - `documentSignature`: `{ titlePatterns: string[], numberPrefixes: string[], booleanFeatures: Record<string, boolean> }`,
  - `replacedByVersion?`.
- **Spływający Dokument (Moduł 2 — składany w 100% czystym JS bez AI)**:
  - `meta`: `documentId`, `processedAt`, `templateId`, `templateVersion`, `routingPath` (`FAST_PATH` | `ESCALATED_AFTER_CIRCUIT_BREAKER` | `FIRST_SCAN_HEAVY`), `matcherDiagnostics`,
  - `dostawca` / `nabywca` / `dokument`,
  - `tabelaPozycji`: każda pozycja z sekcją `zWydruku` (Flash) i `wirtualneWyliczone` (JS),
  - `podsumowanie`, `audytMatematyczny`, `polaDodatkowe`.

### Zawartość dokumentu `propozycja_rozbudowy.md` (do utworzenia po zatwierdzeniu)
1. Cel optymalizacji, zasada „Zero zmian w zamrożonym rdzeniu” oraz tabela „Gdzie pracuje AI vs gdzie czysty JS”.
2. Macierz technik: co stosujemy vs czego kategorycznie unikamy (z uzasadnieniem kosztowym i ryzykowym).
3. Świadomy model bezpieczeństwa: **Audyt 100% PASS + `headerFingerprint` jako twardy Circuit Breaker szybkiej ścieżki**.
4. Specyfikacja **Modułu 0** z przykładami kodu TS (ekstrakcja NIP bez NIP-u własnego, lookup O(1), mapa pomyłek OCR dla krótkich kodów, ograniczony Levenshtein `min(2, floor(len * 0.18))` + wykrywanie `AMBIGUOUS`).
5. Specyfikacja **Modułu 1** (jedyne miejsce tworzenia wzorów przez AI; cykl życia `DRAFT → ACTIVE → DEPRECATED`, wersjonowanie przy zmianie ERP dostawcy).
6. Specyfikacja **Modułu 2** (w 100% bez-AI składacz ujednoliconego JSON-a dokumentu + projekt osobnej głównej zakładki „Spływające Dokumenty”).
7. **Korpus walidacyjny i plan bezpiecznego wdrożenia etapowego** (konkretne przypadki testowe do zmierzenia progów na realnych dokumentach przed produkcją).
