# Plan Wdrożenia: Silnik Google Cloud Document AI (Layout Parser) + Schematy PESAM + Podniesienie Jakości Skanów Android

Dokument stanowi kompletny, bezambiguacyjny plan wykonawczy zaprojektowany pod **Orchestrator (Gemini Neon High)**. Określa niezmienniki architektoniczne, dokładne sygnatury modułów, macierz własności plików dla równoległych subagentów oraz kryteria weryfikacji.

> [!IMPORTANT]
> **Twarde niezmienniki systemu (Hard Invariants — NIE WOLNO NARUSZYĆ):**
> 1. **Silnik `Standard` pozostaje w 100% nietknięty:** Nie modyfikujemy logiki ekstrakcji w `src/lib/fintable/server/agentEngine.ts` ani domyślnego przepływu w `src/app/api/plac/ingest/route.ts`.
> 2. **100% zgodności kontraktów JSON i Firestore:** Zarówno zapisywany dokument (`IncomingDocumentRecord` z `src/lib/fintable/incomingDocumentBuilder.ts`), jak i wzorzec kontrahenta (`ContractorTemplate` z `src/lib/fintable/templateSynthesizer.ts`, kolekcja `contractorTemplates`) zachowują **identyczny schemat JSON**. Szablony stworzone przez `Standard` muszą działać w `Document AI` (`FAST_PATH`) i odwrotnie.
> 3. **Zachowanie nazw zmiennych produkcyjnych:** W `apphosting.yaml` skonfigurowane są już: `GCP_PROJECT_ID="pesam-system-81165"`, `GCP_LOCATION="eu"`, `GCP_PROCESSOR_ID="3bba09ca9fb4b7e3"` (Document OCR) oraz `GCP_LAYOUT_PROCESSOR_ID="4bbe9ca052279bad"` (Layout Parser), a autoryzacja korzysta z `FIREBASE_ADMIN_CLIENT_EMAIL` i `FIREBASE_ADMIN_PRIVATE_KEY`. **Nie zmieniać nazwy `GCP_PROCESSOR_ID` na inną** i nie tworzyć plików kluczy `.json` w repozytorium.
> 4. **Android pozostaje na `RESULT_FORMAT_JPEG`:** W aplikacji `pesamplac` skaner ML Kit (`CameraCaptureDialog.kt`) jest już wdrożony i musi nadal zwracać `JPEG`, aby nie złamać dekodowania `BitmapFactory`, lokalnej oceny ostrości/jasności `assessQuality` oraz podglądu miniaturek stron na budowie. Konwersja `JPG/PNG -> 1-stronicowy PDF` odbywa się wyłącznie w pamięci RAM po stronie serwera.

---

## 1. Architektura Docelowego Przepływu (`Document AI`)

```mermaid
flowchart TD
    In["Wejście w Biurze: PDF / DOCX / XLSX / JPG / PNG / WEBP"] --> MimeCheck{"Format pliku?"}
    MimeCheck -->|"PDF / DOCX / XLSX / PPTX / HTML"| LayoutCall["Google Document AI: pesam-layout (fieldMask: documentLayout)"]
    MimeCheck -->|"JPG / JPEG / PNG"| PdfWrap["pdf-lib w RAM (~10 ms): embedJpg / embedPng -> 1-stronicowy PDF"]
    PdfWrap --> LayoutCall
    MimeCheck -->|"WEBP / TIFF / BMP / GIF"| OcrFallback["Fallback: pesam-ocr (fieldMask: text, pages.tables)"]
    LayoutCall -->|"Błąd API lub puste bloki"| OcrFallback

    LayoutCall --> BlockParser["Deterministyczny parser bloków (layoutBlocksExtractor.ts)"]
    BlockParser --> Router["routeIncomingDocument (incomingRouter.ts: NIP + WZ/WZT/WZP + headerFingerprint)"]

    Router -->|"allowFastPath == true (ACTIVE + zgodny fingerprint)"| FastPath["FAST_PATH: gemini-3.5-flash + zapisany ContractorTemplate + bloki JSON"]
    Router -->|"Nowy dostawca / DRAFT / Layout Drift v2"| HeavyPath["FIRST_SCAN_HEAVY: Model Pro/Hydrogen + oryginalny obraz/PDF + bloki JSON"]

    HeavyPath -->|"isContractOrProtocol == true"| ContractHandoff["ContextSpecialistHandoffSignal -> Specjalista ds. Umów"]
    FastPath -->|"isContractOrProtocol == true"| ContractHandoff

    FastPath --> VirtualCols["materializeVirtualLineFields + verifyDocumentMath (big.js)"]
    HeavyPath --> VirtualCols

    VirtualCols --> MathOk{"big.js isVerified?"}
    MathOk -->|"NIE (i nie próbowano naprawy multimodalnej)"| CircuitBreaker["Multimodalny Circuit Breaker: Model Pro/Hydrogen + bloki JSON + ORYGINALNY OBRAZ + raport big.js"]
    CircuitBreaker --> Synth["synthesizeContractorTemplate + buildIncomingDocumentRecord"]
    MathOk -->|"TAK"| Synth
```

---

## 2. Zasady Środowiska dla Orkiestratora i Subagentów

- **Next.js `16.2.6`:** Zgodnie z `AGENTS.md`, przy ewentualnych zmianach API Next.js weryfikować dokumentację w `node_modules/next/dist/docs/`.
- **Środowisko powłoki:** Windows PowerShell 5.1 (nie używać `&&`, `head`, `tail`, `grep`; stosować `;` oraz sprawdzenie `$LASTEXITCODE`).
- **Zależności NPM:** Pakiety `@google-cloud/documentai` (`^10.4.1`) oraz `pdf-lib` (`^1.17.1`) są **już zainstalowane** w `package.json` — nie instalować nowych bibliotek zewnętrznych.
- **Zasady delegowania kodu:** Przestrzegać reguł globalnych środowiska użytkownika.

---

## 3. Szczegółowa Specyfikacja Modułów do Wdrożenia

### Moduł 1: Uodpornienie Routera na Prefiksy `WZT / WZP / WZM` i Separatory `_`
**Pliki:**
- `src/lib/fintable/incomingRouter.ts` (linie 343–454)
- `src/lib/fintable/incomingRouter.test.ts`

**Dokładne zmiany:**
1. **`extractDocumentNumberPrefix(rawDocumentNumber: string)` (`src/lib/fintable/incomingRouter.ts`, linie 343–347):**
   - Obecny regex `/^([A-Z0-9]{2,5})\s*[\/\-]/i` rozpoznaje wyłącznie `/` oraz `-`, przez co nazwy/numery z podkreślnikiem (np. `WZT_822_11_2026_DE`) zwracają pusty prefiks `""`.
   - Rozszerzyć regex o podkreślnik `_`: `/^([A-Z0-9]{2,5})\s*[\/\-_]/i` (przy zachowaniu wykluczenia zwykłych słów bez separatora, takich jak `"WZORZEC"`).
2. **Globalny fallback prefiksów numerów w `matchDocTypeCalibrated` (`src/lib/fintable/incomingRouter.ts`, linie 355–454):**
   - Obecnie Krok 1 sprawdza `ocrPrefix` **wyłącznie** przeciwko `supplierSignatures` (czyli nie działa dla nowego dostawcy ani dla dostawcy mającego w bazie tylko szablon `FAKTURA_VAT`, gdy po raz pierwszy przysyła `WZT/...`).
   - Zachować absolutny priorytet `supplierSignatures` w Kroku 1 i dopasowania tytułu `normHeader` w Kroku 2.
   - Dodać **Krok 3 (Globalny słownik jednoznacznych prefiksów numerów dokumentów)** uruchamiany wtedy, gdy Krok 2 zwrócił `UNMATCHED` (np. OCR przekręcił tytuł *„Wydanie zewnętrzne”* na *„Wydanie zewznze”* o dystans > 2 lub nagłówek był pusty):
     - `ocrPrefix` należący do `['WZ', 'WZT', 'WZP', 'WZM', 'WZW', 'WZD']` -> `documentType: 'WZ'` (`matchedVia: 'PREFIX_OCR'`),
     - `ocrPrefix` należący do `['FK', 'FVK', 'KOR', 'KOREK']` -> `documentType: 'KOREKTA'`,
     - `ocrPrefix` należący do `['FPF', 'PROFO']` -> `documentType: 'PROFORMA'`,
     - `ocrPrefix` należący do `['FV', 'FS', 'FA', 'FVS']` -> `documentType: 'FAKTURA_VAT'`.
   - Dodać w `GLOBAL_DOC_TYPE_PATTERNS.WZ` wzorzec `'DOKUMENT WZT'` oraz `'WYDANIE ZEWNETRZNE WZT'`.
3. **Testy jednostkowe w `incomingRouter.test.ts`:**
   - Przypadek `WZT/330/11/2026/DE` z nagłówkiem `"Wydanie zewnętrzne"` -> `MATCHED` (`WZ`).
   - Przypadek `WZT_822_11_2026_DE` ze zniekształconym przez OCR nagłówkiem `"Wydanie zewznze"` dla kontrahenta, który ma w bazie **tylko** aktywny szablon `FAKTURA_VAT` -> router musi rozpoznać `resolvedDocType: 'WZ'` i **NIE WOLNO** mu podstawić szablonu `FAKTURA_VAT` (`matchedTemplate: null`, `allowFastPath: false`).
   - Przypadek druku WZ zawierającego w dalszej treści dokumentu dopisek `"Dokument nie stanowi faktury VAT"` — przekazanie wyłącznie tytułu `rawHeaderLine` gwarantuje klasyfikację `WZ`.

---

### Moduł 2: Pakowanie Obrazów w PDF (`pdf-lib`) + Ekstraktor Drzewa Bloków `documentLayout`
**Pliki (nowe):**
- `src/lib/fintable/layoutBlocksExtractor.ts` (czysty moduł bez zależności od SDK Google Cloud, w pełni testowalny offline)
- `src/lib/fintable/layoutBlocksExtractor.test.ts`
- Dopisanie `'src/lib/fintable/layoutBlocksExtractor.test.ts'` do listy `testEntries` w `scripts/run-tests.mjs` (linie 13–40).

**Dokładna specyfikacja funkcji w `layoutBlocksExtractor.ts`:**

1. **`canWrapImageInPdfForLayoutParser(fileName: string, mimeType?: string, rawBytes?: Uint8Array): 'jpeg' | 'png' | null`**
   - Zwraca `'jpeg'` dla `image/jpeg`, `image/jpg`, `.jpg`, `.jpeg` (weryfikując magic bytes bufora `0xFF 0xD8`, jeśli przekazano `rawBytes`).
   - Zwraca `'png'` dla `image/png`, `.png` (weryfikując magic bytes PNG `0x89 0x50 0x4E 0x47`, jeśli przekazano `rawBytes`).
   - Zwraca `null` dla `webp`, `tiff`, `bmp`, `gif` (ponieważ `pdf-lib` obsługuje wyłącznie `embedJpg` i `embedPng` — inne formaty obrazów przechodzą bezpiecznie do fallbacku `pesam-ocr`).

2. **`wrapImageInSinglePagePdf(base64Data: string, kind: 'jpeg' | 'png'): Promise<string>`**
   - Dekoduje `base64Data` do `Uint8Array`.
   - Tworzy `const pdfDoc = await PDFDocument.create()` z pakietu `pdf-lib`.
   - Osadza obraz bez rekompresji pikseli (`pdfDoc.embedJpg(bytes)` lub `pdfDoc.embedPng(bytes)`).
   - Dodaje 1 stronę o dokładnych wymiarach obrazu `[embedded.width, embedded.height]` i rysuje obraz na całej stronie `(x: 0, y: 0, width, height)`.
   - Zwraca `Buffer.from(await pdfDoc.save()).toString('base64')`.

3. **`parseDocumentLayoutBlocks(blocks: LayoutBlockLike[] | null | undefined, options?: { fallbackFileName?: string; ownBuyerNips?: string[] }): ParsedLayoutDocument`**
   - **Kluczowa obserwacja z prawdziwego JSON-a Google Layout Parsera (`Skan_20261229-1127.pdf`):**
     Layout Parser **zagnieżdża** bloki hierarchicznie (`heading-1 -> heading-2 -> heading-3 ("Nabywca:") -> blocks -> tableBlock`).
   - Funkcja musi rekurencyjnie przejść drzewo `blocks` w kolejności czytania (pre-order) i wyodrębnić:
     - **`rawTitleHeader: string`** — pierwszy blok typu `heading-1` (lub główny tytuł dokumentu, np. `"Wydanie zewnętrzne"`).
     - **`documentNumberCandidate: string`** — wyciągnięty deterministycznie z bloków nagłówkowych po frazach `(?:Numer\s+dokumentu|Nr\s+dokumentu|\bnr\b)[:\s]+([A-Z0-9][A-Z0-9\/\-_.\s]{2,40})` (np. `"WZT/330/11/2026/DE"`), a w razie braku — z `fallbackFileName` (z pominięciem generycznych nazw `OCR_...`, `SCAN_...`, `IMG_...`, `Skan_...`).
     - **`sellerSectionText: string` oraz `buyerSectionText: string`** — tekst z bloków pod `Sprzedawca`/`Wystawca` osobno od bloków pod `Nabywca`/`Odbiorca`.
     - **`sellerNip: string` oraz `buyerNip: string`** — wyekstrahowane 10-cyfrowe NIP-y z odpowiednich sekcji (z domyślnym wpisaniem NIP-u PESAM `'8720004013'` na listę `ownBuyerNips`, aby NIP PESAM nigdy nie został uznany za `sellerNip`).
     - **`itemsTables: ExtractedLayoutTable[]` oraz `vatSummaryTables: ExtractedLayoutTable[]`:**
       - **Pusta komórka (`cell` bez `blocks`) MUSI pozostać pustym stringiem `""` na swoim indeksie**, aby zachować idealne wyrównanie kolumn (np. puste `PKWiU` na indeksie `2` w `WZT/330/11/2026/DE`).
       - Rozróżnienie tabeli pozycji od tabeli podsumowania VAT: tabela trafia do `vatSummaryTables`, jeśli jej pierwszy wiersz danych zaczyna się od `"W tym"`, `"Suma"`, `"Razem"` albo jej nagłówki zawierają wyłącznie pola stawek/kwot VAT bez kolumn asortymentowych (`Nazwa`, `Towar`, `Usługa`, `Ilość`, `j.m.`).
       - Scalenie wielostronicowych tabel pozycji o zgodnym układzie nagłówków w `primaryItemsTable`.
     - **`primaryRawHeaders: string[]`** — tablica nagłówków z `primaryItemsTable.headers`.
     - **`structuredPromptContext: string`** — czytelna reprezentacja dla modeli Gemini podzielona na sekcje: `[1. NAGŁÓWEK I STRONY TRANSAKCJI]`, `[2. GŁÓWNA TABELA POZYCJI (KOLUMNY ZINDEKSOWANE 0..N-1)]`, `[3. TABELA PODSUMOWANIA VAT]`, `[4. STOPKA, UWAGI I PODPISY]`, oraz `markdown` dla `doclingMarkdown` i `extractSiteCluesFromMarkdown`.

4. **Testy jednostkowe w `layoutBlocksExtractor.test.ts`:**
   - Test na rzeczywistym payloadzie JSON `WZT/330/11/2026/DE` (CMB Dębica `8722410651`, Nabywca PESAM `8720004013`, `Opis: Ryglice`, 8 kolumn z pustym `PKWiU` na indeksie `2`, odseparowana tabela VAT `145,43 / 33,45 / 178,88`, podpis `Olga Stempniak`).
   - Test `wrapImageInSinglePagePdf` potwierdzający wygenerowanie poprawnego bufora `%PDF-`.

---

### Moduł 3: Przebudowa `doclingAgent.ts` (Layout Parser First + `fieldMask` + Pełne Schematy + Multimodalny Circuit Breaker)
**Plik:**
- `src/lib/fintable/server/doclingAgent.ts`

**Dokładne zmiany krok po kroku:**

1. **Optymalizacja `callGoogleDocumentAi` (`fieldMask` + zwrot `ParsedLayoutDocument`):**
   - W `client.processDocument` dodać `fieldMask`:
     - dla `mode === 'layout'`: `fieldMask: { paths: ['documentLayout', 'pages.pageNumber'] }` (odcina wielomegabajtowy `pages[].image.content`),
     - dla `mode === 'ocr'`: `fieldMask: { paths: ['text', 'pages.pageNumber', 'pages.tables'] }`.
2. **Ujednolicenie wyboru procesora (`pesam-layout` jako główny silnik również dla zdjęć JPG/PNG):**
   - Dokumenty (`PDF/DOCX/XLSX/PPTX/HTML`) -> `mode: 'layout'` bezpośrednio.
   - Obrazy `JPG/JPEG/PNG` (zweryfikowane przez `canWrapImageInPdfForLayoutParser`) -> pakowanie w 1-stronicowy PDF przez `wrapImageInSinglePagePdf` -> `mode: 'layout'`.
   - Automatyczny `try / catch` fallback na `mode: 'ocr'` (`GCP_PROCESSOR_ID`) z oryginalnymi bajtami obrazu w razie błędu Layout Parsera lub formatu `webp/tiff/bmp/gif`.
3. **Zastąpienie `findMatchingTemplateFromMarkdown` oficjalnym routerem `routeIncomingDocument` z `incomingRouter.ts`:**
   - Przekazać `sellerNip`, `buyerNip`, `rawHeaderLine: parsedLayout.rawTitleHeader`, `documentNumber: parsedLayout.documentNumberCandidate`, `rawHeaders: parsedLayout.primaryRawHeaders`, `knownTemplates`.
   - Przekazać pełne `diagnostics` z routera do `AgentAnalysisResult.routerDiagnostics`.
4. **Dwubiegowe Mapowanie i Budowa Schematu Kontrahenta:**
   - **`FAST_PATH` (`allowFastPath === true && matchedTemplate && strategy === 'economical'`):**
     - Model: `[AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK]` (`gemini-3.5-flash` -> `gemini-2.5-flash`).
     - Prompt otrzymuje `parsedLayout.structuredPromptContext` + pełne wytyczne `matchedTemplate` (indeksy kolumn `PRINTED`, `mathMode`, `vatAggregationMode`, `unitMultipliers`, `customMetadataRules`).
   - **`FIRST_SCAN_HEAVY` (nowy kontrahent, wersja `DRAFT`, tryb `precise`, lub *layout drift* `driftedFromTemplate !== null`):**
     - Model: `[AI_MODELS.PRO_ARBITER, AI_MODELS.VISION_PRIMARY]` (z centralnego `src/lib/ai/ai-models.config.ts`).
     - Model dostaje **zarówno `parsedLayout.structuredPromptContext`, jak i oryginalny plik jako `inlineData`**.
     - Rozszerzyć schemat odpowiedzi dla `FIRST_SCAN_HEAVY` o `proposedColumns`, `proposedMathProfile` oraz `documentClassification`, przypisać je do `normalizedDoc` i przekazać do `synthesizeContractorTemplate(normalizedDoc, matchedTemplate ?? driftedFromTemplate, finalMathReport, { isNewVersionFromDrift: Boolean(driftedFromTemplate && !matchedTemplate), rawTitleHeader: parsedLayout.rawTitleHeader })`.
5. **Multimodalny Circuit Breaker:**
   - Gdy `!finalMathReport.isVerified`, wywołanie naprawcze do `[AI_MODELS.PRO_ARBITER, AI_MODELS.VISION_PRIMARY]` przekazuje **oryginalny skan/PDF jako `inlineData`** + `parsedLayout.structuredPromptContext` + `buildMathFeedbackPrompt(finalMathReport)`.
6. **Czytelne metadane i ślad (`trace` / `emitProgress`):**
   - Zaktualizować komunikaty postępu i `customMetadata.ocrEngine` na `'google-document-ai-layout'` / `'google-document-ai-ocr'`.

---

### Moduł 4: Aktualizacja Etykiet UI w Biurze (`Docling (test)` -> `Document AI`)
**Pliki:**
- `src/components/fintable/OsDropzoneHero.tsx` (linie 236–260)
- `src/components/fintable/FintableApp.tsx` (linie 4430–4453 oraz 5414–5436)
- `src/app/api/fintable/agent/analyze-stream/route.ts` (linie 153–190)

**Dokładne zmiany:**
- Zmienić widoczne napisy na przyciskach z `Docling (test)` na **`Document AI`** oraz podpowiedź `title` na `"Google Cloud Document AI (Layout Parser + schematy PESAM)"`.
- Zachować kompatybilność wartości stanu `'docling'` (oraz akceptować alias `'document_ai'` w `analyze-stream/route.ts`).

---

### Moduł 5: Bezpieczne Podniesienie Jakości Skanów Dokumentów A4 w Androidzie (`pesamplac`)
**Plik:**
- `pesamplac/app/src/main/java/pl/pesam/plac/data/media/ImageProcessor.kt`

**Dokładne zmiany:**
- Rozdzielić docelowy budżet kompresji względem `CompressionPreset`:
  - Dla `CompressionPreset.DOCUMENT`: `defaultMaxEdgePx = 2400`, `defaultJpegQuality = 88`; w `processBitmapInternal` podnieść klamrę `min(cameraConfig.documentMaxEdgePx, 2400)` i `min(cameraConfig.documentJpegQuality, 88)`; w `compressBitmapToTargetBytes` ustawić `targetMaxBytes = 1050 * 1024` (~1.05 MB), `hardCapBytes = 1250 * 1024` (~1.25 MB), fallback krawędzi `1900 px` i minimalną jakość JPEG `72`.
  - Dla `CompressionPreset.RECEIPT`: zachować dotychczasowe lżejsze parametry (`750 * 1024` / `850 * 1024`, `1600 px`).
- Nie zmieniać `RESULT_FORMAT_JPEG` w `CameraCaptureDialog.kt`.

---

## 4. Plan Egzekucji dla Orkiestratora (Podział na Fale i Subagentów)

| Fala | Subagent / Rola | Przypisane pliki (wyłączna własność) | Zależności |
| :--- | :--- | :--- | :--- |
| **Fala 1 (Równoległa)** | **Worker A — Router & Layout Parser Core** | `src/lib/fintable/incomingRouter.ts`, `src/lib/fintable/incomingRouter.test.ts`, `src/lib/fintable/layoutBlocksExtractor.ts`, `src/lib/fintable/layoutBlocksExtractor.test.ts`, `scripts/run-tests.mjs` | Brak |
| **Fala 1 (Równoległa)** | **Worker B — Biuro UI Labels** | `src/components/fintable/OsDropzoneHero.tsx`, `src/components/fintable/FintableApp.tsx`, `src/app/api/fintable/agent/analyze-stream/route.ts` | Brak |
| **Fala 1 (Równoległa)** | **Worker C — Android Image Quality** | `pesamplac/app/src/main/java/pl/pesam/plac/data/media/ImageProcessor.kt`, `pesamplac/app/src/test/java/pl/pesam/plac/ImageProcessorTest.kt` | Brak |
| **Fala 2 (Po Workerze A)** | **Worker D — Document AI Agent Integration** | `src/lib/fintable/server/doclingAgent.ts` | Wymaga ukończenia **Workera A** |
| **Fala 3 (Końcowa)** | **Verifier / Koordynator** | Uruchomienie pełnej baterii testów TS, kompilacji Next.js/TSC oraz testów Robolectric w `pesamplac` | Wymaga ukończenia Fal 1 i 2 |

---

## 5. Kryteria Akceptacji i Komendy Weryfikacyjne (Definition of Done)

1. `npm test` (`node scripts/run-tests.mjs`) — 100% testów zielonych (w tym nowe testy `WZT` i pełnego drzewa JSON `documentLayout` z `Skan_20261229-1127.pdf`).
2. `.\node_modules\.bin\tsc.cmd --noEmit` — zero błędów TypeScript.
3. W katalogu `pesamplac`: `.\gradlew.bat testDebugUnitTest` — zielony `ImageProcessorTest`.
