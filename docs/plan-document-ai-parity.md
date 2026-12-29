# Plan Wdrożenia (Etap 2): Pełna Zgodność Danych (1:1 ze `Standard`), Kontekstowy Routing AI i Integracja z Księgą Budowy / Kontraktami

Plan zamyka wszystkie **6 luk wykrytych podczas audytu end-to-end**, tak aby ścieżka **`Document AI`** zasilała Księgę Budowy (`site_dossiers` + łańcuch SHA-256), Kontrakty (`fintable_context_documents`), 16+2 Działy Budowlane, Rozliczenia WZ↔FV (`settlementEngine.ts`), detekcję braków magazynowych (`Brak`) oraz wersjonowanie wzorców (`v1 -> v2`) **w 100% identycznie jak silnik `Standard`**.

> [!IMPORTANT]
> **Niezmienniki tego etapu:**
> 1. **Przełącznik w Biurze pozostaje ręczny (`Standard` / `Document AI`):** Nie zmieniamy jeszcze domyślnej wartości `useState('standard')` w `src/components/fintable/FintableApp.tsx` ani przepływu w `src/app/api/plac/ingest/route.ts` — użytkownik sam przełącza tryb podczas testów.
> 2. **Zero modyfikacji w `src/lib/fintable/server/agentEngine.ts`:** Funkcje `classifyLineItemsThreeLayer`, `matchTextToSitesWithEmbeddings` oraz `resolveEffectiveDriftFromVerifiedHeaders` są już wyeksportowane z `agentEngine.ts` — `doclingAgent.ts` importuje je bez duplikowania logiki i bez ruszania starego silnika.
> 3. **100% kompatybilności kontraktów Firestore:** `IncomingDocumentRecord`, `ContractorTemplate`, `ContextDocumentRecord` oraz `SiteDossierRecord` pozostają w nienaruszonym formacie.

---

## 1. Architektura Docelowa: Kontekstowy Routing AI + Pełne Wzbogacenie Danych

```mermaid
flowchart TD
    Blocks["ParsedLayoutDocument z pesam-layout (bloki nagłówka, tabele, stopka)"] --> QuickRoute["Krok 0: Szybki check deterministyczny (routeIncomingDocument)"]
    QuickRoute --> IsClear{"Czy tytuł/prefiks i NIP są 100% jednoznaczne i bez słów umowy?"}

    IsClear -->|"NIE (np. literówka WT/330, ucięty tytuł, nieznany skrót, § Umowa)"| ContextTriage["Kontekstowy Mini-Triage AI (Flash-Lite / Flash ~0.4s na całym kontekście bloków)"]
    ContextTriage -->|"isContractOrProtocol == true"| ContractAgent["ContextSpecialistHandoffSignal -> Specjalista ds. Umów + refreshSiteDossierInFirestore"]
    ContextTriage -->|"Rozpoznano z kontekstu typ (np. WZ) + NIP"| ReRoute["Ponowne routeIncomingDocument z kontekstowym typem AI"]

    IsClear -->|"TAK"| DecidePath{"allowFastPath == true?"}
    ReRoute --> DecidePath

    DecidePath -->|"TAK"| FastMapper["FAST_PATH (gemini-3.5-flash): schemat bez knebla WYMUSZONY + extraFields (Brak, GTIN)"]
    DecidePath -->|"NIE"| HeavyMapper["FIRST_SCAN_HEAVY (Pro + obraz): budowa schematu + extraFields + reguły metadanych"]

    FastMapper --> PostEnrich["Wspólny Potok Końcowy (1:1 ze Standard)"]
    HeavyMapper --> PostEnrich

    PostEnrich --> StepCat["1. classifyLineItemsThreeLayer (16+2 działy: Pamięć -> Embeddingi -> Flash-Lite)"]
    StepCat --> StepSite["2. matchTextToSitesWithEmbeddings (Embeddingi budów + nauka reguły + strażnik NEEDS_CONFIRMATION)"]
    StepSite --> StepMath["3. verifyDocumentMath (big.js) + Multimodalny Circuit Breaker + isNewVersionFromDrift"]
    StepMath --> StepRecord["4. buildIncomingDocumentRecord -> Firestore + Księga Budowy (site_dossiers + SHA-256)"]
```

---

## 2. Szczegółowa Specyfikacja 6 Modułów Wyrównawczych

### Moduł 1: Czysty Moduł Normalizacji, Kolumn Dodatkowych (`extraFields`) i Braku Knebla Typu Dokumentu
**Plik (nowy, testowalny offline w `node --test`):**
- `src/lib/fintable/doclingNormalization.ts`

**Dokładny zakres:**
1. Wydzielić z `src/lib/fintable/server/doclingAgent.ts` czyste typy i funkcje transformacji (`MappedDoclingPayload`, `buildTemplateGuidancePrompt`, `normalizeDoclingDocument`) do `src/lib/fintable/doclingNormalization.ts`.
2. **Usunięcie knebla `(WYMUSZONY)` w `buildTemplateGuidancePrompt`:**
   - Zastąpić linię `Typ dokumentu (WYMUSZONY): ${template.documentType}` instrukcją:
     `Oczekiwany typ dokumentu wg schematu: ${template.documentType} (ZWERYFIKUJ Z KONTEKSTU CAŁEGO DOKUMENTU — jeśli z treści, nagłówków, kolumn lub podpisów jednoznacznie wynika inny typ dokumentu, np. KOREKTA, PROFORMA, FAKTURA_ZALICZKOWA, WZ lub dokument umowny, zwróć faktyczny typ wynikający z kontekstu!).`
3. **Obsługa kolumn dodatkowych (`extraFields` -> `FinancialLineItem.customFields`) oraz dodatkowych metadanych (`extraMetadata` -> `ExtractedFinancialDocument.customMetadata`):**
   - Rozszerzyć `MappedDoclingPayload.lineItems[]` o `extraFields?: Array<{ header?: string; value?: string | number | null }>`.
   - Rozszerzyć `MappedDoclingPayload` o `extraMetadata?: Array<{ fieldKey?: string; value?: string | number | boolean | null }>` oraz `siteHintLabel?: string`.
   - W `normalizeDoclingDocument`:
     - Zmapować `item.extraFields` do `FinancialLineItem.customFields` (zachowując kody `GTIN`/`EAN` i wartości z wiodącym zerem jako `string`, a liczby w kolumnach typu `Brak` jako `number`), aby `buildIncomingDocumentRecord` przepisał je do `zWydruku`.
     - Zmapować `raw.extraMetadata` do `customMetadata`.
     - Nadać `raw.documentType` (gdy prawidłowy i różny od `'INNY'`) pierwszeństwo przed `matchedTemplate?.documentType` i nie kopiować `matchedPrintedHeaders` z szablonu, jeśli AI z kontekstu dokumentu zmieniło typ dokumentu.

---

### Moduł 2: Kontekstowy Mini-Triage AI przed Doborem Schematu (`runContextualLayoutTriage`)
**Plik:**
- `src/lib/fintable/server/doclingAgent.ts`

**Dokładny zakres:**
1. Dodać pole `allowContextSpecialistHandoff?: boolean` (domyślnie `true`) do `DoclingAgentInput`.
2. Uruchamiać `runContextualLayoutTriage` (`[AI_MODELS.LITE_CLASSIFIER, AI_MODELS.VISION_PRIMARY]`, `temperature: 0`), gdy:
   - `routingDecision.diagnostics.docTypeStatus !== 'MATCHED'` (np. literówka `WT/330`, ucięty tytuł, nieznany skrót ERP), LUB
   - `!parsedLayout?.sellerNip`, LUB
   - w tekście dokumentu występują frazy umowne/odbiorowe (`Umowa`, `Aneks`, `Protokół odbioru`, `Zlecenie robót`, `§`).
3. Jeśli `triage.isContractOrProtocol === true && input.allowContextSpecialistHandoff !== false` -> natychmiastowy `ContextSpecialistHandoffSignal`.
4. W przeciwnym razie ponownie wywołać `routeIncomingDocument` z kontekstowym `detectedDocType`, `sellerNip` i `sellerName`, odblokowując `FAST_PATH` nawet przy literówkach w numerze lub uciętym tytule.

---

### Moduł 3: Pełna 3-Warstwowa Klasyfikacja 16+2 Działów Budowlanych (`classifyLineItemsThreeLayer`)
**Plik:**
- `src/lib/fintable/server/doclingAgent.ts`

**Dokładny zakres:**
- Zaimportować `classifyLineItemsThreeLayer` z `@/lib/fintable/server/agentEngine` i zastąpić lokalny 1-warstwowy słownik pełną 3-warstwową kategoryzacją (Pamięć + Słownik -> Embeddingi -> `Flash-Lite` AI) z wpisem w `trace` i bezpiecznym fallbackiem `try/catch`.

---

### Moduł 4: Semantyczne Dopasowanie Budowy (`matchTextToSitesWithEmbeddings`) + Strażnik `NEEDS_CONFIRMATION`
**Plik:**
- `src/lib/fintable/server/doclingAgent.ts`

**Dokładny zakres:**
- Zaimportować `matchTextToSitesWithEmbeddings` z `@/lib/fintable/server/agentEngine` oraz `isSiteRuleKey` z `@/lib/fintable/siteMatcher`.
- Dopasowywać wskazówki budowy przez `matchTextToSitesWithEmbeddings` (z pełną listą `candidateSites` oraz automatycznym zapisem `suggestedRule` do `proposedCustomMetadataRules` przy `AUTO_MATCHED`).
- Przekazywać `matchedSiteObj` do `buildIncomingDocumentRecord` **wyłącznie wtedy**, gdy `siteMatch.status === 'AUTO_MATCHED' || siteMatch.status === 'CONFIRMED'` (dla `NEEDS_CONFIRMATION` przekazywać `null`).

---

### Moduł 5: Wersjonowanie Wzorców przy Zmianie Układu Kolumn (`isNewVersionFromDrift`)
**Plik:**
- `src/lib/fintable/server/doclingAgent.ts`

**Dokładny zakres:**
- Zaimportować `resolveEffectiveDriftFromVerifiedHeaders` z `@/lib/fintable/server/agentEngine`, wyliczyć `isNewVersionFromDrift` i zwrócić je w obiekcie końcowym `AgentAnalysisResult`.

---

### Moduł 6: Kontrakty / Protokoły -> Natychmiastowa Aktualizacja Księgi Budowy + Właściwy Powrót Silnika
**Plik:**
- `src/app/api/fintable/agent/analyze-stream/route.ts`

**Dokładny zakres:**
1. W gałęzi `if (ctxRes.rerouteToFinancialAgent)` kierować z powrotem do `runDoclingFinancialDocumentAgent({ ..., allowContextSpecialistHandoff: false })`, gdy wybrano `ocrEngine === 'docling' || body.ocrEngine === 'document_ai'`.
2. Po zapisie kontraktu/protokołu do `CONTEXT_DOCUMENTS_COLLECTION`, jeśli `cleanRecord.budowa?.przypisanaBudowa` jest przypisana, wywołać `await refreshSiteDossierInFirestore(contractSite).catch(() => {})`.

---

### Moduł 7: Testy Regresyjne Zgodności Kontraktów (`doclingParity.test.ts`)
**Pliki:**
- `src/lib/fintable/doclingParity.test.ts` *(nowy)*
- `scripts/run-tests.mjs`

---

## 3. Podział Prac na Fale dla Orkiestratora (Zero Konfliktów Plików)

| Fala | Subagent / Rola | Przypisane pliki (wyłączna własność) | Zależności |
| :--- | :--- | :--- | :--- |
| **Fala 1 (Równoległa)** | **Worker A — Normalization, ExtraFields & Parity Tests** | `src/lib/fintable/doclingNormalization.ts`, `src/lib/fintable/doclingParity.test.ts`, `scripts/run-tests.mjs` | Brak |
| **Fala 1 (Równoległa)** | **Worker B — Contracts -> Księga Budowy & Stream Reroute** | `src/app/api/fintable/agent/analyze-stream/route.ts` | Brak |
| **Fala 2 (Po Workerze A)** | **Worker C — Document AI Contextual Triage, 16+2 Categories & Site Embeddings** | `src/lib/fintable/server/doclingAgent.ts` | Wymaga ukończenia **Workera A** |
| **Fala 3 (Końcowa)** | **Verifier / Koordynator** | `npm test` + `.\node_modules\.bin\tsc.cmd --noEmit` + kontrola `git status` | Wymaga ukończenia Fal 1 i 2 |

---

## 4. Kryteria Akceptacji (Definition of Done)

1. `npm test` kończy się kodem `0` (wszystkie testy + `doclingParity.test.ts` na zielono).
2. `.\node_modules\.bin\tsc.cmd --noEmit` kończy się kodem `0`.
3. `git status --short` potwierdza brak zmian w `agentEngine.ts`, `ingest/route.ts` oraz pozostawienie ręcznego przełącznika w `FintableApp.tsx`.
