# Rozbudowa PESAM: Moduł „Bramkarze” (Gatekeepers), Trzy Szuflady Wiedzy i Kompilator Kategorii Serii 4

**Data opracowania planu:** 2026-12-29  
**Zakres:** Wspólny Krok 0 dla silników `Document AI` i `Standard`, zarządzanie kategoriami dokumentów w UI, kontrola pewności klasyfikacji AI, izolacja kosztów od wiedzy budowy oraz zasilenie Rozliczeniowca i Raportowca.

---

## 1. Geneza pomysłu (dlaczego powstała ta architektura)

1. **Eliminacja zbędnej pracy Google Layout Parsera na dokumentach niekosztowych:**
   W trybie `Document AI` każdy plik trafiał najpierw do Google Layout Parsera (~20–30 s + koszt za strony), a dopiero potem model `gemini-3.5-flash` rozpoznawał, że to np. *Umowa o roboty murarskie*, i przekazywał ją do Specjalisty ds. Umów (który i tak czyta oryginalny PDF od zera). W trybie `Standard` szybki model na samym wejściu rozdzielał ruch w ~2 sekundy.
2. **Koniec ze sztywną listą dokumentów zaszytą w kodzie:**
   Na budowie i w biurze pojawiają się dokumenty spoza klasycznego zestawu FV/WZ (kwity wagowe, ugody, protokoły przestoju, korespondencja mailowa z negocjacji cenowych z dostawcami). Użytkownik potrzebuje możliwości dodawania własnych kategorii w UI — ale w taki sposób, aby **nigdy nie zepsuć** silnika matematycznego `big.js` ani deterministycznego parowania `WZ ↔ FV`.
3. **Pełna przejrzystość decyzji AI (Explainable AI):**
   Na liście dokumentów potrzebny jest widoczny stopień pewności modelu (pigułka `%` tuż za szarym znacznikiem serii, np. `[FA]`), który po kliknięciu wyjaśnia na środku ekranu: *co dokładnie było napisane na papierze → do jakiej kategorii system to przypisał → z jaką pewnością i dlaczego*.

---

## 2. Architektura Modeli AI i Zasada „Cel Zamiast Przykładów” dla Serii 4

System rozdziela pracę na dwa zupełnie różne momenty w czasie i dobiera do nich różne generacje modeli:

### A. Podział ról między modelami

1. **Kompilator Nowej Kategorii (uruchamiany JEDNORAZOWO przy dodawaniu kategorii przez człowieka):**
   - **Model:** seria 4 (**`gemini-4-hydrogen` / `gemini-4-argon` / `gemini-4-carbon`**) z włączonym **Google Search Grounding**.
   - **Rola:** głębokie zbadanie natury nowego typu dokumentu w polskich realiach budowlano-księgowych i wypełnienie naszego sztywnego technicznego Frameworku danej szuflady. Ponieważ dodawanie kategorii odbywa się rzadko, model serii 4 może poświęcić pełny budżet rozumowania bez wpływu na szybkość codziennej pracy.
2. **Codzienny Bramkarz Wejściowy — Krok 0 (uruchamiany dla KAŻDEGO nowo wgrywanego dokumentu):**
   - **Model:** **`gemini-3.5-flash`** (`AI_MODELS.VISION_PRIMARY`, bez modeli `-lite` i bez wolnego Google Search w trakcie skanowania).
   - **Rola:** szybka (~1,5–2 s), całościowa i kontekstowa ocena wgrywanego skanu/PDF-a (również z ręcznymi dopiskami długopisem — bez używania `unpdf`) na podstawie zawsze świeżej listy kategorii wstrzykniętej z Firestore. Działa identycznie przed `Document AI` oraz przed `Standard`.

### B. Krytyczna zasada promptowania modeli serii 4: brak kotwiczenia (*anchoring bias*)

- Przy wywoływaniu modeli **serii 4 (`gemini-4-*`)** w Kompilatorze Kategorii **obowiązuje zakaz podawania zawężających przykładów odpowiedzi w nawiasach** (np. *„ustala limit, zmienia stawkę, zleca roboty…”*).
- **Dlaczego:** podanie listy przykładów wywołuje w modelach rozumujących serii 4 efekt zakotwiczenia (*anchoring*) — model zawęża horyzont badawczy do podanych przykładów i próbuje na siłę dopasować do nich dokument o zupełnie innej naturze (np. gwarancję bankową, cesję płatności bezpośredniej czy protokół przestoju pogodowego).
- **Jak formułujemy instrukcje dla serii 4:**
  - Definiujemy **sztywny kształt wyjściowego JSON-a (nasz Framework)**, aby system technicznie nigdy się nie rozjechał.
  - W opisach poszczególnych rubryk Frameworku definiujemy **wyłącznie CEL biznesowy i analityczny danej rubryki** (jaką wiedzę system PESAM, Bramkarz, Rozliczeniowiec i Raportowiec muszą z tej rubryki uzyskać), pozostawiając modelowi serii 4 + Google Search pełną swobodę merytorycznego wypełnienia tego celu.

---

## 3. Zasada Trzech Sztywnych „Szuflad” Systemowych (Ochrona Parowania i Księgowości)

Użytkownik może dodawać i usuwać dowolne własne kategorie, ale każda kategoria musi należeć do **jednej z trzech sztywnych szuflad systemowych**:

1. **Szuflada 1 — `DRAWER_1_SETTLEMENT_COST` (Rozliczenia i Koszty):**
   - Dokumenty wchodzące do obiegu finansowo-magazynowego i parowania.
   - Każda kategoria w tej szufladzie wskazuje jeden bezpieczny **typ bazowy silnika PESAM** (`mappedSystemDocType`: `FAKTURA_VAT` | `FAKTURA_ZALICZKOWA` | `WZ` | `KOREKTA` | `PROFORMA` | `PARAGON` | `RACHUNEK` | `INNY`).
   - Dzięki temu silnik `big.js` oraz `settlementEngine.ts` działają bez zmiany logiki matematycznej i bez ryzyka zepsucia parowania `WZ ↔ FV`.
2. **Szuflada 2 — `DRAWER_2_CONTRACTS_PROTOCOLS` (Umowy, Aneksy, Protokoły i Dokumenty Formalne):**
   - Zawsze posiada twardą blokadę **`ksiegujJakoKoszt: false`**.
   - Trafia do kartoteki kontraktowej (`fintable_context_documents`, `mappedContextDocType`: `UMOWA` | `ANEKS` | `ZLECENIE` | `PROTOKOL_ODBIORU` | `OFERTA_WARUNKI` | `INNY_KONTEKSTOWY`).
   - Nie zmienia sum kosztów faktur, ale zasila Rozliczeniowca i Raportowca warunkami, limitami i alertami.
3. **Szuflada 3 — `DRAWER_3_SITE_KNOWLEDGE` (Teczka Wiedzy Budowy, Korespondencja i Negocjacje):**
   - Zawsze posiada twardą blokadę **`ksiegujJakoKoszt: false`** i **zero udziału w parowaniu księgowym**.
   - Trafia bezpośrednio do **Żywej Teczki JSON Budowy** (`site_dossiers` + rejestr `site_dossier_taxonomy` z `src/lib/fintable/siteDossierEngine.ts` oraz łańcuch wiedzy budowy).
   - Przeznaczona m.in. na wydruki/zrzuty maili z negocjacji cenowych z dostawcami, ustalenia handlowe, notatki z budowy, porównania ofert.

---

## 4. Trzy Sztywne Frameworki Systemowe (Projektowane na Stałe w Kodzie, Nastawione na Cel)

My budujemy na stałe poniższe trzy szablony JSON. Model serii 4 przy dodawaniu nowej kategorii wypełnia je treścią (i tym samym standardem opisujemy od startu wszystkie zamrożone kategorie systemowe):

### Framework Szuflady 1 (`DRAWER_1_SETTLEMENT_COST`)
- **Cel nadrzędny dla modelu serii 4:** Zbadać rzeczywistą funkcję dokumentu w polskim obrocie gospodarczym i księgowym, tak aby Bramkarz bezbłędnie odróżniał go od innych dokumentów, a silnik rozliczeń przypisał mu właściwą rolę w przepływie towarów i pieniędzy.
- **Pola Frameworku:**
  1. `accountingAndOperationalPurposePl` — rzeczywista funkcja dokumentu w obiegu gospodarczo-księgowym oraz moment jego powstawania względem fizycznej dostawy lub wykonania usługi.
  2. `settlementRelationshipPl` — relacja tego dokumentu wobec innych dokumentów rozliczeniowych tego samego kontrahenta (czy poprzedza dokument podatkowy, sam nim jest, czy go koryguje).
  3. `identifyingSignals` — obiektywne cechy treści, struktury i metadanych pozwalające jednoznacznie rozpoznać ten dokument przy całościowym oglądzie.
  4. `boundaryDisambiguators` — twarde granice odróżniające ten dokument od dokumentów pokrewnych wizualnie lub tematycznie.
  5. `recommendedSystemDocType` — wyznaczony na podstawie powyższej analizy typ bazowy PESAM (`FAKTURA_VAT`, `FAKTURA_ZALICZKOWA`, `WZ`, `KOREKTA`, `PROFORMA`, `PARAGON`, `RACHUNEK`, `INNY`).

### Framework Szuflady 2 (`DRAWER_2_CONTRACTS_PROTOCOLS`)
- **Cel nadrzędny dla modelu serii 4:** Określić rzeczywiste konsekwencje prawne, finansowe i organizacyjne dokumentu dla procesu budowlanego, tak aby Rozliczeniowiec i Raportowiec wiedziały, jakich zobowiązań, praw lub ryzyk należy pilnować przy rozliczaniu kontrahenta.
- **Pola Frameworku:**
  1. `contractualConsequencesPl` — rzeczywiste skutki, jakie pojawienie się tego dokumentu wywołuje w relacji między uczestnikami procesu budowlanego.
  2. `verificationAndReportingGoalPl` — co moduł rozliczeń oraz moduł raportowy powinny weryfikować lub sygnalizować, gdy taki dokument znajduje się w teczce budowy.
  3. `identifyingSignals` — obiektywne cechy treści, układu i oświadczeń stron pozwalające rozpoznać dokument.
  4. `boundaryDisambiguators` — granice odróżniające go od dokumentów księgowych (Szuflada 1) oraz od nieformalnej korespondencji roboczej (Szuflada 3).
  5. `recommendedContextDocType` — typ bazowy w kartotece kontraktowej (`UMOWA`, `ANEKS`, `ZLECENIE`, `PROTOKOL_ODBIORU`, `OFERTA_WARUNKI`, `INNY_KONTEKSTOWY`).

### Framework Szuflady 3 (`DRAWER_3_SITE_KNOWLEDGE`)
- **Cel nadrzędny dla modelu serii 4:** Zdefiniować wartość analityczną i decyzyjną dokumentu dla długoterminowej pamięci budowy, tak aby ekstraktor JSON wiedział, które fakty, osoby i liczby wyłuskać na potrzeby późniejszej oceny postępu negocjacji i raportów zarządczych.
- **Pola Frameworku:**
  1. `analyticalGoalForSiteDossierPl` — jaka wiedza biznesowa lub operacyjna płynie z tego typu dokumentów dla kierownictwa i rozliczeń budowy.
  2. `targetJsonFieldsSpec` — lista celowych pól JSON (`key`, `labelPl`, `extractionGoalPl`), które ekstraktor Szuflady 3 ma wyciągać z każdego takiego dokumentu do `site_dossiers` (np. strony ustaleń *od kogo / kto z kim*, przedmiot rozmowy, proponowane wartości liczbowe/warunki, data ustalenia, kluczowy wniosek).
  3. `identifyingSignals` — cechy kontekstowe pozwalające rozpoznać dokument przy oglądzie całościowym.
  4. `boundaryDisambiguators` — granice chroniące przed pomyleniem dokumentu z formalnym dokumentem księgowym lub podpisanym kontraktem.
  5. `recommendedTaxonomyKey` — kanoniczny klucz sekcji w `site_dossier_taxonomy`.

---

## 5. Struktura Kolekcji `gatekeeper_categories` w Firestore

Każda kategoria zapisywana jest w kolekcji `gatekeeper_categories`:

```json
{
  "id": "custom_kwit_wagowy_kruszywa",
  "gatekeeperId": "INGEST_DOCUMENT_GATEKEEPER",
  "origin": "USER",
  "locked": false,
  "label": "Kwit wagowy kruszywa",
  "shortUserPrompt": "Kwit z wagi najazdowej ze żwirowni potwierdzający tonaż dostarczonego kruszywa",
  "drawer": "DRAWER_1_SETTLEMENT_COST",
  "mappedSystemDocType": "WZ",
  "compiledByModel": "gemini-4-hydrogen",
  "usedGoogleSearch": true,
  "frameworkSpec": { ... },
  "createdAtIso": "2026-12-29T23:00:00.000Z",
  "createdBy": { "uid": "...", "name": "..." }
}
```

- Kategorie wbudowane mają `origin: "SYSTEM"` oraz `locked: true` — w UI wyświetlają się informacyjnie z ikoną kłódki 🔒 (można rozwinąć i przeczytać ich Framework, ale nie można ich usunąć ani uszkodzić).
- Użytkownik może dodawać nowe kategorie (`origin: "USER"`) oraz usuwać wyłącznie kategorie `origin: "USER"`.

---

## 6. Przebieg Wspólnego Kroku 0 (`runIngestGatekeeper`) przy Wgrywaniu Dokumentu

Wspólny dla **Biura (`/api/fintable/agent/analyze-stream`)** i **Placu (`/api/plac/ingest`)**, oraz wspólny dla **`Document AI`** i **`Standard`**:

1. **Zawsze świeże dane:** Przed każdym wywołaniem Bramkarza backend pobiera aktualne dokumenty z kolekcji `gatekeeper_categories` z Firestore (bez przestarzałego cache'u) i składa pełny katalog aktywnych kategorii (systemowe + użytkownika).
2. **Ocena kontekstowa (`gemini-3.5-flash`, ~1,5–2 s):**
   Model ocenia cały plik wizualnie i kontekstowo, zwracając:
   - `rawTitleFromDoc`: rzeczywista nazwa/nagłówek z dokumentu,
   - `primaryMatch`: `{ categoryId, categoryLabel, drawer, confidence (0..100), rationalePl }`,
   - `secondaryMatch` *(opcjonalnie — dla dokumentów łączonych/hybrydowych)*: `{ categoryId, categoryLabel, drawer, confidence, rationalePl }` — **twarda reguła bezpieczeństwa w kodzie:** `secondaryMatch.drawer` musi być różny od `primaryMatch.drawer`, a co najwyżej jedno przypisanie może należeć do `DRAWER_1_SETTLEMENT_COST` (gwarancja braku podwójnego księgowania kosztu!),
   - `lowConfidenceProposal` *(gdy `confidence < 80`)*: automatyczna sugestia nazwy nowej kategorii i właściwej szuflady (`proposedLabel`, `proposedDrawer`, `proposedShortPrompt`).

3. **Zachowanie zależne od wyniku i pewności (` próg = 80% `):**

   - **Scenariusz 1 — Wysoka pewność (`>= 80%`), jedna szuflada (95%+ codziennych dokumentów):**
     - **Brak jakichkolwiek wyskakujących modali — zero dodatkowego klikania.**
     - `DRAWER_1_SETTLEMENT_COST` → przekazuje plik do wybranego silnika OCR (`Document AI` lub `Standard`) z ustalonym `mappedSystemDocType` oraz obiektem `klasyfikacjaBramkarza`.
     - `DRAWER_2_CONTRACTS_PROTOCOLS` → zamyka `Moduł 0` na zielono, **omija Google Layout Parsera** i przekazuje plik bezpośrednio do `runContextDocumentAgent`.
     - `DRAWER_3_SITE_KNOWLEDGE` → zamyka `Moduł 0` na zielono, **omija Google Layout Parsera** i uruchamia ekstraktor Szuflady 3 (`runSiteKnowledgeAgent`), zapisując ustrukturyzowaną fiszkę JSON prosto do `site_dossiers` danej budowy.

   - **Scenariusz 2 — Wykryto dokument pasujący do 2 szuflad naraz (np. Faktura VAT + Protokół odbioru na jednym PDF-ie, albo Proforma + wynegocjowane warunki do Teczki Budowy):**
     - W Biurze pojawia się zwięzłe potwierdzenie podwójnego przypisania (`☑ Szuflada 1 + ☑ Szuflada 2/3`). Po akceptacji jeden skan tworzy rekord rozliczeniowy w Szufladzie 1 **oraz** powiązany rekord niekosztowy (`ksiegujJakoKoszt: false`) w drugiej szufladzie.

   - **Scenariusz 3 — Niska pewność (`< 80%`, nieznany lub nietypowy dokument):**
     - **Gdy dokument wgrywa Biuro (przeglądarka):** jeszcze przed uruchomieniem drogiego OCR-a otwiera się **Modal Rozstrzygnięcia Bramkarza**:
       - pokazuje `rawTitleFromDoc`, najbliższą kategorię z `%` pewności oraz sugerowaną przez AI szufladę,
       - pozwala jednym kliknięciem **zaakceptować / wybrać istniejącą kategorię** ALBO kliknąć **„+ Utwórz nową kategorię”** (wtedy wpisujesz/potwierdzasz krótkie zdanie → model serii 4 + Google Search wypełnia Framework wybranej szuflady → zapisuje w `gatekeeper_categories` → od razu przetwarza bieżący dokument).
     - **Gdy dokument wgrywa Plac z telefonu (`/api/plac/ingest`):**
       - Nie blokujemy kierowcy/kierownika na budowie żadnym oknem o kategoriach.
       - Dokument zapisuje się bezpiecznie ze statusem oczekującym na klasyfikację, a system **automatycznie wysyła powiadomienie przez OS Messenger do Biura** z bezpośrednim przyciskiem otwierającym Modal Rozstrzygnięcia Bramkarza.

---

## 7. Zapis w JSON-ie Każdego Dokumentu oraz Dokumenty Historyczne

1. **Blok `meta.klasyfikacjaBramkarza` w każdym nowym dokumencie** (`IncomingDocumentRecord`, `ContextDocumentRecord`, `SiteDossierCustomEntry`):
   ```json
   "klasyfikacjaBramkarza": {
     "gatekeeperId": "INGEST_DOCUMENT_GATEKEEPER",
     "rawTitleFromDoc": "FA/350/11/2026/DE — Faktura VAT",
     "categoryId": "sys_faktura_vat",
     "categoryLabel": "Faktura VAT",
     "drawer": "DRAWER_1_SETTLEMENT_COST",
     "mappedSystemDocType": "FAKTURA_VAT",
     "confidence": 99,
     "rationalePl": "Dokument podatkowy sprzedaży z numerem KSeF, rozbiciem stawek VAT, terminem płatności i rachunkiem bankowym.",
     "decidedBy": "AI_AUTO",
     "secondaryAssignment": null
   }
   ```
2. **Dokumenty już istniejące w bazie:**
   Pole `klasyfikacjaBramkarza` jest opcjonalne (`?`). Dotychczasowe rekordy nie wymagają migracji ani płatnego przeliczania od nowa — działają bez zmian, a pigułka `%` wyświetla się dla nowo wgrywanych (lub ponownie analizowanych) dokumentów.

---

## 8. Jak Korzystają z Tego Rozliczeniowiec i Raportowiec

1. **Rozliczeniowiec (`src/app/api/fintable/os/compile-settlement-schema/route.ts` + `settlementEngine.ts`):**
   - Deterministyczny silnik parowania używa `dokument.typ` (= `mappedSystemDocType` z Szuflady 1, np. `WZ`), więc nowe kategorie użytkownika (jak *Kwit wagowy*) wchodzą w parowanie z fakturami bez ryzyka błędów.
   - Architekt i Ekspert Rozliczeń (`gemini-4-hydrogen`) otrzymuje w kontekście próbek `meta.klasyfikacjaBramkarza` (`categoryLabel`, `rationalePl`) oraz wpisy Szuflady 2 (`fintable_context_documents`) i Szuflady 3 (`site_dossiers` — np. wynegocjowane mailowo stawki jednostkowe), dzięki czemu potrafi ostrzec o niezgodności ceny na fakturze z ustaleniami mailowymi lub kontraktem.
2. **Raportowiec (`src/app/api/fintable/os/report-agent/route.ts` + `siteDossierEngine.ts`):**
   - Wpisy Szuflady 3 zapisane w `site_dossiers` pod swoimi kluczami taksonomii (np. negocjacje z dostawcami: *od kogo, z kim, materiał, proponowana cena, data*) są automatycznie widoczne dla narzędzi Raportowca i Teczki Budowy — umożliwiając raportowanie postępu negocjacji, historii ustaleń i odchyleń cenowych na danej budowie przy zerowym wpływie na sumy księgowe.

---

## 9. Elementy UI i Plan Bezpiecznego Wdrożenia w 4 Etapach

### Miejsca w interfejsie:
1. **Guzik `Bramkarze` w zakładce *Kartoteki i OCR*** (`QdlatyOsWorkspace.tsx` / `osDesktopEngine.ts` → nowy komponent `GatekeepersView.tsx`):
   - lista Bramkarzy (nr 1: *Bramkarz Wejściowy Dokumentów*, gotowa pod kolejnych bramkarzy),
   - podgląd kategorii systemowych z kłódką 🔒 (wraz z ich wypełnionym Frameworkiem),
   - formularz `+ Dodaj własną kategorię` (wybór Szuflady 1/2/3 + krótkie zdanie → kompilacja przez model serii 4 z Google Search → podgląd wygenerowanego Frameworku → zapis do Firestore) oraz usuwanie kategorii `USER`.
2. **Pigułka `%` pewności za szarym znacznikiem serii (np. `[FA]`) na liście dokumentów** (`DocumentExplorerWorkspace.tsx`):
   - dyskretny klikalny badge (np. `99%`, lub bursztynowy `⚠ 68%` dla niższej pewności),
   - po kliknięciu wyśrodkowany modal na ekranie: **`Rzeczywista nazwa z dokumentu` → `Przypisana kategoria (Szuflada)` + `Stopień pewności %` + `Uzasadnienie kontekstowe AI`** (oraz ew. druga przypisana szuflada).

### Kolejność prac wdrożeniowych:
- **Etap 1:** Typy TS, 3 sztywne Frameworki nastawione na cel (bez kotwiczenia przykładami), definicje wszystkich kategorii systemowych, serwis Firestore `gatekeeper_categories` + endpoint kompilatora serii 4 z Google Search Grounding + testy jednostkowe.
- **Etap 2:** Widok i guzik `Bramkarze` w *Kartoteki i OCR* (podgląd systemowych 🔒, dodawanie i usuwanie własnych kategorii).
- **Etap 3:** Wspólny Krok 0 `runIngestGatekeeper` (`gemini-3.5-flash`) przed `Document AI` i `Standard`, ekstraktor Szuflady 3 do `site_dossiers`, obsługa podwójnych szuflad, modal `< 80%` w Biurze oraz powiadomienie OS Messenger dla wgrań z telefonu na placu.
- **Etap 4:** Klikalna pigułka `%` za `[FA]` z modalem wyjaśnienia na środku ekranu + przekazanie metadanych Bramkarza i Szuflady 3 do promptów Rozliczeniowca i Raportowca.
