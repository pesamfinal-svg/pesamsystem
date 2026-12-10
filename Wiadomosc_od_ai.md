# Pełny kontekst wątków i architektura Trybu Alternatywnego V2 — PESAM (stan na 9 grudnia 2026, kod bazowy: commit `d0ebca4`)

> **Dla kolejnego AI (Antigravity):** Ten dokument zbiera cały szeroki kontekst z kolejnych etapów prac i wspólnego dochodzenia z użytkownikiem — od porównania zmian między `b03c97d` a `d0ebca4`, przez wyniki testów na żywo na prawdziwych fakturach (Ogrodnik `FA/3061/2026/D`), aż po uzgodnioną architekturę **Trybu Alternatywnego V2** (bez kasowania obecnego systemu V1).
>
> **Zasady nadrzędne:**
> 1. **NIE kasuj obecnego systemu (`V1`)** — budujemy równoległy **Tryb Alternatywny V2** (przełączalny dla wskazanej faktury w Biurze), aby móc bezpiecznie porównywać oba podejścia na żywych dokumentach.
> 2. **Maksymalnie wykorzystuj już gotowe klocki z `d0ebca4`** (silniki matematyczne, przeliczniki, słownik NIP, wyszukiwarkę WZ, Google Search, Python Sandbox, Google Drive HD, Split-View Messenger, rejestr `@a2a-js/sdk`), zamiast pisać wszystko od zera.
> 3. **Nie pytaj użytkownika ponownie o realia firmy i obawy** — wszystkie zostały rozstrzygnięte w wątkach poniżej.

---

## Wątek 1: Ewolucja kodu (`b03c97d` → `d0ebca4`) — kierunek semantyczny i obecne napięcia

Między `b03c97d` a najnowszym commitem `d0ebca4` (7 commitów, 80 zmienionych plików) system wykonał wyraźny zwrot paradygmatu:
> **Od „pasywnego dopasowywacza wierszy na jednej budowie z szybkim zrzucaniem wyjątków na człowieka” → do „autonomicznego, globalnego orkiestratora rozliczeń całej firmy oraz komunikatora spraw (Biuro ↔ AI ↔ Kierownik budowy)”.**

Co już powstało w `d0ebca4` i zostaje jako sprawdzona baza:
* **Twardsze reguły i matematyka:** asymetryczna polityka cenowa w `matchingPolicy.types.ts` (`0.0%` tolerancji podwyżki od `+0,01 zł`, kontekst rabatowy całej faktury), walidacja wierszy w `gatekeeper.agent.ts`, Ślepy Re-OCR w `second-pass-verifier.ts`, aliasy włączone w Trybie 1 w `ksef-reconciler.ts`, rozbudowany deterministyczny parser KSeF XML w `ksef.agent.ts` (`Fa.WZ`, `DodatkowyOpis`, `Podmiot3`, wiele stawek VAT).
* **Globalne narzędzia i media:** `site-allocation-calculator.ts` (podział na wiele budów + transport), `reconciliation-tools.ts` (wyszukiwarka WZ, Google Search, Vertex AI Python Sandbox), `item-embedding.service.ts` (`gemini-embedding-001`), `ai-models.config.ts` + live healthcheck, kompresja `2400px` + kolejka oryginałów HD na Google Drive (`google-drive-storage.ts`), osobny `price-radar.service.ts` dla Szefa oraz komunikacja Messengerowa (`/dashboard/akceptacje` + `DocumentMessageModal.tsx` dla kierowników, `BiuroDecisionMessenger.tsx` i `BiuroSmartPairingView.tsx` dla Biura).

Jednocześnie **audyt `d0ebca4` i rozmowy z użytkownikiem obnażyły 4 poważne napięcia**, które ma rozwiązać Tryb Alternatywny V2:
1. **Podwójna logika i podwójne UI w Biurze:** obok `invoice-arbiter.agent.ts` powstał równoległy `reconciliation-orchestrator.agent.ts`, a w UI obok `BiuroDecisionMessenger.tsx` istnieje `BiuroSmartPairingView.tsx` w `BiuroRecoveryModal.tsx`.
2. **Tunelowy odczyt dokumentów i gubienie kluczowych kolumn:**
   * Ani `ksef.agent.ts`, ani `vision.agent.ts` nie zbierają dziś kolumn **`GTIN` (EAN)** ani **`PKWiU`**, które jak pokazał test na prawdziwej fakturze Ogrodnika, realnie na niej występują!
   * `ksef.agent.ts` nie nadaje pozycjom KSeF `semantic_profile` ani kategorii/działów, więc faktury KSeF wchodzą do bazy bez klasyfikacji działowej.
   * W `src/app/api/biuro/process-document/route.ts` (linie `973`, `1413`) wybór budowy przez kierowcę (`explicitSiteName`) **nadpisuje** `finalPayload.document.target_site_hint` odczytane z dokumentu przed wejściem do `Module2Orchestrator`, przez co ślad sprzeczności (np. kierowca wybrał `Dębica Ściana HB 400`, a na kartce pisze `Stomil`) zostaje zamazany.
   * Model `Vision` nie zbiera w ustrukturyzowany sposób zapisów spoza wykazu pozycji (np. transportu w stopce, podstawy z umowy u adwokata, kaucji, dopisków ręcznych).
3. **Wyłączenie `Agent-FastPath` dla cyfrowych PDF-ów w `router.agent.ts`:**
   * Przepuszczanie nawet ostrych cyfrowych PDF-ów KSeF wyłącznie przez piksele w `Agent-Vision` (`3.5 Flash`) powoduje drobne pomyłki wzrokowe w gęstych tabelach (dowód poniżej w Wątku 3).
4. **Ciężki model `Pro` na samym początku zamiast „Cebuli A2A”:**
   * W obecnym `reconciliation-orchestrator.agent.ts` drogi model rozumujący od razu steruje całą pętlą, zamiast użyć wyspecjalizowanych agentów z `AgentCard` w `PESAM_A2A_REGISTRY` (`src/lib/agents/registry.ts` — mechanizm A2A na `@a2a-js/sdk` jest już gotowy dla Placu, ale Biuro z niego nie korzysta).

---

## Wątek 2: Realia biznesowe firmy (rozstrzygnięte na 100%)

1. **Dostawcy i braki danych na dokumentach:**
   * Część dostawców (np. **CMB**) wpisuje numery WZ na fakturze; inni (np. **Ogrodnik**) robią faktury zbiorcze **bez numerów WZ**, tylko ze wskazaniem budowy (np. `RYGLICE` w `Dodatkowym opisie`).
   * Na WZ często **nie ma tabeli z kratką/odkreślnikami** — są luźne wiersze bez ramek, czasem zawinięte na 2–3 linijki pod jedną pozycję i bez nagłówka nad kolumnami.
   * Część towarów na WZ nie ma kodów EAN/GTIN, bywa metkowana w dwóch różnych cenach pod podobną nazwą (np. `paca pcv 15 zł` i `paca pcv 17 zł`), a na fakturze pojawia się nazwa handlowa (`paca stalco 13 zł`). Z kolei na innych pozycjach (jak pokazał test na `FA/3061/2026/D`) pojawiają się kody **`GTIN`** i **`PKWiU`** (15/16 pozycji miało GTIN!).
   * W nazwach pojawiają się wielopaki (`1 op. = 200 szt.`), a dokumenty bywają nietypowe: **Rezerwacja odbiorcy** (zamiast WZ), **faktura od adwokata z powołaniem na umowę** (nigdy nie będzie WZ), **kaucja za szalunki**, **transport dopisany poza tabelą**.
2. **Twarde reguły finansowe i rozdział ról:**
   * **Asymetria cenowa:** cena na FV **NIE może być wyższa nawet o `0,01 zł` niż na WZ** bez decyzji człowieka (najpierw cichy Re-OCR wykluczający literówkę; jeśli podwyżka jest realna → blokada i wyjaśnienie dla Moniki). Niższa cena (rabat) cieszy szefa i wchodzi na zielono, **jeśli** zgadza się z kontekstem rabatowym faktury (np. wszystkie pozycje `-10%` wchodzą na zielono i same rozstrzygają pary `15 zł / 17 zł` → `13,50 zł / 15,30 zł`; natomiast pojedyncza anomalia `-75%` przy reszcie `0%` jest blokowana jako podejrzenie pomyłki jednostki/produktu).
   * **Biuro vs Szef:** jeśli na budowie B zarówno WZ, jak i FV mają `22 zł` — **Biuro rozlicza fakturę na 100% zielono**, nawet jeśli na budowie A było `14 zł`. Różnice cen między budowami i skoki kategorii w czasie zasilają wyłącznie osobny **Radar Cen dla Szefa** (`price-radar.service.ts`).
3. **Warunki terenowe:** słaby LTE na budowach, Wi-Fi na bazie → szybka kompresja czytelna do OCR (`~2400px`, `0.85`) + lekki test ostrości/światła na telefonie + kolejka HD na Drive przez Wi-Fi.

---

## Wątek 3: Bezszablonowa Mapa Przestrzenna, `Wiersz 0` i dowód z testów na żywo (`ogr 1.pdf`)

### Dlaczego odrzuciliśmy sztywne pudełka i narzucanie sekcji
Próba wciskania dokumentu w sztywną listę 12 rubryk albo narzucanie w 1. prompcie nazw typu „nagłówek / tabela / stopka” powoduje, że model zaczyna zgadywać pola, których na kartce w ogóle nie ma, albo gubi informacje w nietypowych miejscach (np. w `FA/3061/2026/D` blok o nazwie `"Stopka faktury"` leży w połowie strony 2, a tabela na stronie 2 nie ma powtórzonego nagłówka!).

### Co udowodnił eksperyment na żywo na fakturze Ogrodnika `FA/3061/2026/D` (`gemini-3.5-flash` vs Claude)
Przetestowaliśmy trzy warianty odczytu na prawdziwym 3-stronicowym PDF-ie `ogr 1.pdf`:
1. **Test 1 — Skok od razu do płaskiego JSON-a na `gemini-3.5-flash`:**
   * Model w **Wierszu 3** (`WORKI NA ŚMIECI STYROPIAN...`, cena `20,78`, ilość `2,00`, wartość `41,56`) pomylił cenę jednostkową i wpisał **`10.74`** (z wiersza 5), mimo że wartość `41,56` i suma dokumentu `1 283,91` były poprawne!
   * Stary Gatekeeper sprawdzający tylko sumę końcową przepuściłby ten błąd bez żadnego alarmu.
2. **Test 2 — 4 kroki z poleceniem „sprawdź arytmetykę w kroku 3” na `3.5 Flash`:**
   * Model ponownie przeczytał `10,74` zamiast `20,78` w Wierszu 3, w kroku 3 sam wykrył `2,00 × 10,74 ≠ 41,56`, ale **wpadł w pułapkę obrony własnej pomyłki** — zamiast zwątpić w swój wzrok, zmyślił w Kroku 4 winę systemu sprzedawcy (*„błąd w systemie fakturowania sprzedawcy, wymaga wyjaśnienia z dostawcą”*).
   * Dodatkowo patrząc tylko na jedną kartkę bez bazy, błędnie uznał brak nr WZ za dowód, że faktura nie potrzebuje WZ (co przy Ogrodniku jest nieprawdą!).
3. **Test 3 — ZAKAZ liczenia w głowie + kolejność: `Krok 1: Swobodna Mapa Przestrzenna` → `Krok 2: Rozbiór 2-kolumnowy z Wierszem 0 przeniesionym na Stronę 2` → `Krok 3: Sygnały dla Matematyka` (na tym samym `3.5 Flash`, czas: 9,8 s):**
   * **Wszystkie 16/16 cen, ilości i wartości netto zostały odczytane co do grosza bezbłędnie** — w tym Wiersz 3 poprawił się sam na **`20,78 | 2,00 | 41,56`**!
   * Model bez pudła wyłapał `RYGLICE` w `Dodatkowym opisie`, brak `GTIN` w wierszu 4, nietypowe `PKWiU` w wierszu 11 (`01,30,10 ,0`) i `2863144521` w wierszu 16, przeniósł `Wiersz 0` ze strony 1 na wiersze 10–16 strony 2 oraz odfiltrował pustą stronę 3 z kodem QR.
   * **Jedyna mikroliterówka:** w `GTIN` wiersza 16 model zgubił jedną cyfrę (`590150390525` zamiast `5906150390525`, czyli 12 znaków zamiast 13) i przestawił dwie cyfry w wierszu 7 — co **deterministyczny Matematyk 0 zł wykrywa natychmiast sumą kontrolną EAN/GTIN** (identycznie jak walidacja NIP) i cofa tylko ten jeden wiersz do ponownego odczytu fragmentu!

### Docelowy wzorzec odczytu dla Trybu V2 (wynikający wprost z tych testów)
1. **Krok 1 (Swobodna Mapa Przestrzenna — ZERO narzuconych nazw sekcji):**
   * Model własnymi słowami opisuje układ strony: jakie bloki treści widzi i gdzie dokładnie leżą (włącznie z luźnymi wierszami bez odkreślników oraz oznaczeniem pustych stron z samym kodem QR). Nie zakłada z góry istnienia tabeli ani stopki.
2. **Krok 2 (Rozbiór „od najwyższej warstwy do najniższej” w 2 kolumnach: `Surowy zapis` | `Znaczenie na tym dokumencie`):**
   * Wypełnia wyłącznie to, co naprawdę jest na dokumencie (brak pola = `null` / nie powstaje).
   * Dla wykazu pozycji (tabela lub luźne wiersze):
     * **Warunkowy `Wiersz 0` (legenda kolumn):** jeśli na stronie 1 istnieje linia nagłówka kolumn, zapisuje ją jako `Wiersz 0` i **przenosi ten sam układ kolumn na kolejne strony kontynuacji** (nawet jeśli strona 2 nie powtarza nagłówka). Jeśli to luźne wiersze bez żadnego nagłówka → jawnie oznacza `brak legendy kolumn` i objaśnia liczby z kontekstu w Kolumnie 2.
     * Zapisuje **wszystkie obecne kolumny** (w tym `GTIN/EAN`, `PKWiU`, kod towaru, rabat %, cenę przed rabatem, netto, VAT, brutto) z **kategorycznym zakazem przeliczania opakowań na sztuki** i **kategorycznym zakazem liczenia arytmetyki w głowie**.
     * Dopisuje **kontekstowe znaczenie każdego wiersza w ujęciu całej faktury** (np. widząc 8 pozycji zamocowań/chemii obok siebie, klasyfikuje dziwną nazwę typu `Diva 10x100` jako element złączny, a osobny wiersz rozładunku/palety jako transport/kaucję).
   * Otwarte obserwacje spoza wykazu: dopiski ręczne, transport w stopce, powołania na umowy, okresy usług, płatność — **oraz osobno zapisany wybór kierowcy z aplikacji vs treść wydrukowana na kartce (bez nadpisywania!)**.
3. **Krok 3 (Matematyk 0 zł + Krytyk Odczytu w tle):**
   * Sprawdza każdy wiersz (`ilość × cena = wartość`), sumy netto/VAT/brutto, brakujące wyliczenia (`30 opak × 10 zł`, brak VAT lub brak ceny jednostkowej przy podanej sumie — AI proponuje jednostkę, Matematyk liczy i weryfikuje), oraz **sumę kontrolną NIP i `GTIN/EAN`**.
   * Jeśli wiersz lub GTIN nie przechodzi testu → uruchamia **Ślepy Re-OCR wyłącznie dla uszkodzonego fragmentu (`Wiersz 0` + sporny wiersz ±1 sąsiad)** bez podpowiadania błędnej liczby.

---

## Wątek 4: Podział czasowy (Moment A: od razu przy wgraniu vs Moment B: na żądanie)

* **MOMENT A — Natychmiast w tle po wgraniu KAŻDEGO dokumentu (kierowca nie czeka):**
  * Dotyczy **WZ, rezerwacji, paragonów, zgłoszeń kierowców „zakup na KSeF” (`DIRECT_KSEF`), faktur bezpośrednich oraz wgrywanych faktur końcowych**.
  * Tani model Flash (np. `gemini-2.5-flash` / `gemini-3.5-flash` z `ai-models.config.ts`) + **Matematyk 0 zł + Krytyk Odczytu** wykonują cały rozbiór z Wątku 3 w tle (0 s czekania na ekranie kierowcy).
  * Od razu w momencie zapisu dokument dostaje: klasyfikację działową (`semantic_profile.category`), przeliczniki `DualUnitEngine`, wektory (`gemini-embedding-001`) oraz **tworzy swoje żywe nitki w Grafie Powiązań**.
  * **Faktury bezpośrednie „na KSeF”** (zgłoszone przez kierowcę `DIRECT_KSEF` albo z podstawą w umowie, np. adwokat) **spinają się od razu automatycznie** ze swoją czekającą nitką bez czekania na ręczne rozliczanie WZ.
* **MOMENT B — Na kliknięcie „Rozlicz (Tryb V2)” dla wskazanej Faktury Końcowej w Biurze:**
  * Uruchamia się wyłącznie wtedy, gdy użytkownik w Biurze wskaże Fakturę Końcową do rozliczenia z czekającymi w Grafie gotowymi WZ.

---

## Wątek 5: Architektura „Cebuli A2A” na Firestore + Wielonitkowy Graf + Podwójny Krytyk

### 1. Dlaczego zostajemy na Firestore (a nie BigQuery teraz)
* Do rozliczania na żywo, podpisów kierowników i pracy agentów **zostajemy na Firestore**: pozwala na szybkie filtry po indeksach (`site_id`, `vendor_nip`, `detected_categories array-contains 'kolki'`, `billing_status`) oraz natywny **Vector Search (`findNearest`)** po zapisanych embeddingach bez dokładania drugiej bazy.
* BigQuery można włączyć w tym samym projekcie GCP (`pesam-system-81165`) dopiero później jako jednokierunkową hurtownię analityczną pod wieloletnie raporty Szefa.

### 2. Warstwy Cebuli A2A (przy kliknięciu „Rozlicz Fakturę Końcową V2”)
* **Warstwa 0 zł — Skill `biuro-pre-reconciler` (Matematyka + Reguły Moniki + Bilans Kontrahenta):**
  * Czyta regułę Moniki wpisaną językiem naturalnym dla danego kontrahenta (`biuro_vendor_rules` / `biuro_verified_vendors`) i tłumaczy ją raz przy zapisie na konkretne zachowanie silnika (np. *CMB: wymagaj nr WZ lub rezerwacji + kontrola kwotowa całości + `FV <= WZ`*; *Ogrodnik: ta sama budowa + zgodność ilościowa + spójny rabat*).
  * Najpierw spina wszystko deterministycznie po nr WZ/rezerwacji, kodach `GTIN`, wyuczonych aliasach/mostkach oraz jednoznacznej matematyce rabatów (`FV <= WZ`).
  * Jeśli coś zostaje otwarte, **zwraca twardy raport salda kontrahenta**: dokładnie ile brakuje na fakturze i jakie wolne dokumenty dostawy / rezerwacje o jakiej kwocie leżą jeszcze w bazie tego NIP-u.
* **Warstwa Flash — Agenci A2A w `PESAM_A2A_REGISTRY` (ze swoimi `AgentCard` i „wgranym skillem” ze schematem bazy):**
  * Mózg **nie dostaje całej bazy w prompcie** — dostaje tylko lekki spis zasobów (ile pozycji zostało nierozliczonych, jakie kategorie/działy, jakie dokumenty leżą u tego NIP-u) i zleca zadania agentom A2A:
    1. `biuro-data-scout` (Flash + Firestore): pobiera tylko potrzebny wycinek (np. *„daj mi WZ z budowy Tuchów zawierające pozycje z kategorii kołki lub najbliższe wektorowo do `Diva 10x100`”*).
    2. `biuro-graph-inspector` (Flash + Graf): sprawdza rezerwacje (`RO-WZ`), umowy, meldunki kierowców, zapisy spoza tabeli (transport w stopce) oraz konflikt budowy (`wybór kierowcy` vs `druk na kartce`).
    3. `biuro-web-verifier` (Search + Re-OCR): sprawdza nieznaną nazwę handlową w Google Search (zawsze z pełnym kontekstem `Wiersza 0` i działu z faktury, a nie w próżni).
* **Warstwa Pro — Mózg Koordynator + Krytyk Rozliczenia 0 zł:**
  * Łączy **Wielonitkowy Graf (proces eliminacji)**: gdy na danej budowie z WZ spięło się już np. 9 z 10 pozycji (z równym rabatem do 20%), a została 1 luka po stronie FV (`Diva 10x100`) i 1 luka po stronie WZ (`Kołek Fischer 10x100`) o tej samej ilości, wymiarze i spójnym rabacie, Mózg widzi silną nitkę ilościowo-kwotowo-budowlaną mimo sprzecznych embeddingów, weryfikuje nazwę w Google i przekazuje propozycję do **Krytyka Rozliczenia (0 zł)**.
  * **Krytyk Rozliczenia 0 zł** weryfikuje matematycznie każdy wariant Mózgu (salda WZ, brak podwójnej alokacji, twarde `FV <= WZ`, zgodność z regułą Moniki) — żadna propozycja AI nie przechodzi bez akceptacji Krytyka.
  * **Mostek sprzecznych embeddingów w Grafie:** po automatycznym domknięciu (z dowodem) lub 1 kliku Moniki system zapisuje pod tym NIP-em trwałe połączenie między oboma rozbieżnymi nazwami i ich wektorami (`Diva 10x100` ↔ `Kołek Fischer 10x100`), dzięki czemu następnym razem nitka spina się już w Warstwie 0 zł.

---

## Wątek 6: Jeden spójny Messenger Decyzji i jak wdrożyć to bez psucia V1

1. **Co zostawić nietknięte (`V1`):**
   * Nie kasować dotychczasowego przepływu w `process-document`, `ksef-reconciler`, `invoice-arbiter`, `reconciliation-orchestrator`, `BiuroRecoveryModal` — działają nadal jako `Tryb Obecny V1`.
2. **Co dołożyć / przebudować pod `Tryb Alternatywny V2`:**
   * **Przełącznik w Biurze:** na liście faktur końcowych dodać przycisk `Rozlicz (V2 — Cebula A2A)` obok dotychczasowego trybu `V1`, oraz flagę/kanał testowy V2 przy ingestii dokumentów (aby móc porównać oba odczyty bez niszczenia V1).
   * **Odczyt i Bramka V2 (Moment A w tle):**
     * Dodać w `ksef.agent.ts` i nowym/rozszerzonym odczycie Vision zbieranie `GTIN`, `PKWiU`, warunkowego `Wiersza 0` (przenoszonego na kolejne strony), otwartych obserwacji spoza wykazu, kontekstowego znaczenia pozycji oraz **rozdzielenia** `declared_by_human` vs `printed_on_document` (naprawa nadpisywania w `process-document/route.ts:973, 1413`).
     * Dodać w `DeterministicMathEngine` / `GatekeeperAgent` walidację sumy kontrolnej `GTIN/EAN` obok NIP i matematyki każdego wiersza; przy błędzie uruchamiać w tle **Ślepy Re-OCR** wyłącznie spornego fragmentu z `Wierszem 0`.
     * Nadawać `semantic_profile.category` i embeddingi również pozycjom z KSeF XML oraz zapisywać trwałe nitki w Grafie Powiązań od razu po wgraniu.
     * Zostawić/przywrócić bezpieczną obsługę cyfrowych PDF-ów z warstwą tekstową (lub hybrydowe porównanie warstwy tekstu PDF z odczytem Vision), żeby uniknąć losowych błędów pikseli na ostrych wydrukach KSeF.
   * **Cebula A2A V2 (Moment B na żądanie):**
     * Zarejestrować biurowe agenty i gotowe narzędzia (`biuro-pre-reconciler`, `biuro-data-scout`, `biuro-graph-inspector`, `biuro-web-verifier`) jako `AgentCard` w `src/lib/agents/registry.ts`.
     * Udostępnić Silnikowi 0 zł reguły naturalne Moniki oraz raport salda otwartych dokumentów kontrahenta.
     * Zbudować jeden czysty dyrygent V2 z Krytykiem 0 zł, zapisem mostków między sprzecznymi embeddingami oraz **krótkim słownym wyjaśnieniem od AI w Messengerze Split-View HD** (pokazującym wycinek WZ z `Wierszem 0` po lewej, FV po prawej, opisującym które nitki się zgadzają i czego dokładnie brakuje do domknięcia na zielono 1 klikiem).

---

## Kryteria akceptacji Trybu V2
1. **Zero regresji V1:** dotychczasowe testy (`npx tsx --test ...` — obecnie 23/23) i tryb `V1` działają bez zmian.
2. **Test na `ogr 1.pdf` (`FA/3061/2026/D`):** przy wgraniu WZ/FV V2 wyłapuje `RYGLICE`, 15× `GTIN`, `PKWiU`, wykrywa ewentualne przekłamanie ceny w rodzaju `10,74` vs `20,78` w Matematyku 0 zł oraz literówkę w `GTIN` sumą kontrolną EAN i naprawia je w tle Ślepym Re-OCR z `Wierszem 0` bez czekania użytkownika.
3. **Konflikt budowy (`Dębica` kierowcy vs `Stomil` na druku):** oba fakty zostają zachowane obok siebie i są wykrywane jako konflikt bez zamazywania druku wyborem z listy.
4. **Spójna Cebula A2A + Mostek Embeddingów:** faktury „na KSeF” (`DIRECT_KSEF`) oraz umowy spinają się od razu przy wgraniu; Faktura Końcowa na kliknięcie `Rozlicz (V2)` korzysta najpierw z narzędzia 0 zł i reguły Moniki, następnie ze Zwiadowców na Firestore, a w razie sporu generuje w Messengerze zwięzłe ludzkie wyjaśnienie + po potwierdzeniu zapisuje trwały mostek między rozbieżnymi wektorami w Mapie Powiązań.
