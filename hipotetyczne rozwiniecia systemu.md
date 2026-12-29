# Hipotetyczne rozwinięcia systemu PESAM

---

## 1. Cross-Engine Circuit Breaker: automatyczna współpraca `Document AI → Standard`

**Data zapisania pomysłu:** 2026-12-29

### Skąd wziął się ten pomysł? (Kontekst incydentu)

Pomysł narodził się podczas diagnozy przypadku faktury **`FA_350_11_2026_DE_Wzór_standard.PDF`** (CMB Dębica, wydruk z Comarch ERP Optima, 2 strony, 5 tabel):

1. Silnik **Google Document AI (Layout Parser)** poprawnie odczytał całą strukturę faktury (sprzedawcę, numer `FA/350/11/2026/DE`, KSeF, tabelę pozycji z papą podkładową, tabelę VAT na `429,25 PLN` oraz listę 3 dokumentów WZ).
2. Mimo to kolejny krok — mapper JSON działający na `gemini-3.1-pro-preview` (bez pól `required` w schemacie) — zwrócił w pierwszym skanie i w Circuit Breakerze pustą wydmuszkę (`0` pozycji, `Netto: 0,00`, `Brutto: 0,00`, a zamiast numeru faktury wstawił nazwę pliku PDF).
3. Ten sam plik puszczony równolegle w trybie **Standard** (`runFinancialDocumentAgent`, oparty o bezpośredni Vision na `gemini-3.5-flash` / `gemini-4-hydrogen` + wieloetapowy szkielet + strażnik kompletności) zadziałał bezbłędnie od pierwszego razu.

Po naprawieniu samego potoku Document AI pojawiło się naturalne pytanie architektoniczne:

> *„A gdyby w przyszłości Document AI jednak się na jakimś nietypowym dokumencie wyłożył (krzywe zdjęcie z placu, sklejone kolumny bez linii, błąd API) — czy nie mógłby automatycznie wezwać na pomoc silnika Standard, ustalić z nim poprawnego wyniku i zapisać na tej podstawie dobrego wzorca dla przyszłych skanów w Document AI?”*

---

### Koncepcja działania (3-stopniowa drabina eskalacji)

Oba silniki w PESAM — **Document AI** (`src/lib/fintable/server/doclingAgent.ts`) oraz **Standard** (`src/lib/fintable/server/agentEngine.ts`) — zwracają **identyczny kontrakt `AgentAnalysisResult`** (ten sam `ExtractedFinancialDocument`, ten sam raport matematyczny `big.js`, ten sam `ContractorTemplate` oraz ten sam `incomingDocumentRecord`).

Dzięki temu nie trzeba organizować kosztownej, wieloturowej „rozmowy” dwóch agentów AI — wystarczy **bezstronny, deterministyczny sędzia `big.js` (0 zł AI)**:

1. **Poziom 1 — Codzienna praca (Document AI Layout Parser):**
   - Znany aktywny wzorzec → `FAST_PATH` (`gemini-3.5-flash` wyłącznie na lekkim tekście Markdown z Layout Parsera, bez wysyłania obrazu PDF).
   - Nowy kontrahent / `DRAFT` / layout drift → `FIRST_SCAN` (`gemini-4-hydrogen` multimodalnie: bloki Layout Parsera + oryginalny skan).
2. **Poziom 2 — Lokalny Circuit Breaker (w ramach Document AI):**
   - Gdy `big.js` zwróci `BŁĄD_DO_WERYFIKACJI`, Document AI robi 1 korektę multimodalną z oryginalnym skanem i raportem błędnych sprawdzeń.
3. **Poziom 3 — Cross-Engine Fallback (`Document AI → Standard`):**
   - Jeśli po Poziomie 2 wynik **nadal** ma `BŁĄD_DO_WERYFIKACJI` (albo wystąpił błąd techniczny / `0` pozycji / braki w kolumnach), orkiestrator w `src/app/api/fintable/agent/analyze-stream/route.ts` **automatycznie wywołuje `runFinancialDocumentAgent` (Standard)** na tym samym pliku.
4. **Werdykt sędziego (`big.js`):**
   - Jeśli Standard uzyska **`isVerified === true` (`100% PASS`)** (albo wyraźnie wyższy `confidenceScore` / pełniejszą tabelę pozycji niż Document AI) → **system przyjmuje wynik Standarda** jako oficjalny rekord.
   - Do zwycięskiego rekordu można zachować w tle `doclingMarkdown` z pierwszego przebiegu (do wglądu operatora w Fiszce OCR) oraz dopisać w śladzie `agentTrace` informację o eskalacji `CROSS_ENGINE_FALLBACK_STANDARD`.

---

### Jak wzorzec zbudowany przez Standard pomaga potem Document AI?

- Oba silniki zapisują wzorce w **tej samej kolekcji `contractorTemplates` w Firestore**.
- Gdy Standard poprawnie odczyta trudną fakturę i wygeneruje czysty wzorzec `ContractorTemplate` (np. 8 kolumn z wydruku), to po awansie wzorca na `ACTIVE`:
  - Router `routeIncomingDocument` + `checkHeaderFingerprint` (`src/lib/fintable/incomingRouter.ts`) posiada tryb `OCR_TOLERANT`, który potrafi dopasować sklejone nagłówki z Layout Parsera (np. 6 kolumn: `"Lp. Nazwa towaru/usługi"`, `"Ilość j.m."`) do 8-kolumnowego wzorca zbudowanego przez Standard.
  - Kolejna faktura tego samego dostawcy w trybie Document AI rozpozna więc wzorzec i poleci już **szybką ścieżką `FAST_PATH` (`gemini-3.5-flash`)** bez ponownego wzywania Standarda.

---

### Warunki brzegowe i na co uważać przy ewentualnym wdrożeniu

1. **Kiedy warto odpalać Poziom 3 (Standard), a kiedy nie:**
   - **TAK (wysoka szansa sukcesu):** błąd API Layout Parsera, `0` wyekstrahowanych pozycji, wyzerowane sumy podsumowania, albo krzywe zdjęcie bez wyraźnych linii tabeli, gdzie Layout Parser rozbił kolumny.
   - **OSTROŻNIE (ryzyko zbędnego kosztu):** gdy Document AI odczytał pełną tabelę i sumy, ale sam dostawca popełnił prawdziwy błąd rachunkowy na wydruku (np. `500 × 12,50 = 6000` zamiast `6250`). Wtedy Standard odczyta te same liczby i również słusznie zwróci `BŁĄD_DO_WERYFIKACJI` — jedynym zyskiem jest wtedy 100% pewność („druga opinia”), że błąd leży po stronie wystawcy faktury, a nie OCR-a.
2. **Czas wykonania (latency):**
   - Eskalacja przez oba silniki wydłuży czas analizy problematycznego dokumentu o ok. 20–35 s (łączny czas ~60–90 s), co bezpiecznie mieści się w limicie `maxDuration = 600` w `analyze-stream/route.ts`, i dotyczyłoby wyłącznie niewielkiego ułamka skanów, na których Document AI zawiódł.
3. **Prostota wdrożenia:**
   - Nie wymaga zmian w bazie danych ani w formacie rekordów — logikę przełączenia i porównania wyników przez `big.js` można zamknąć w kilkunastu–kilkudziesięciu liniach w `src/app/api/fintable/agent/analyze-stream/route.ts` (oraz opcjonalnie w `/api/plac/ingest/route.ts`).
