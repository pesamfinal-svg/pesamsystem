# Propozycja Rozbudowy FinTable AI — Architektura 3-Modułowa (Optymalizacja Szybkości, Kosztów i Bezpieczeństwa Produkcyjnego)

> **Status dokumentu:** Specyfikacja architektoniczna dla zespołu oraz kolejnych sesji AI (dokument referencyjny — **bez zmian w działającym kodzie aplikacji**).  
> **Zasada nadrzędna:** Obecny odczyt Flash oraz deterministyczny silnik matematyczny (15 skilli audytu, wymóg 100% PASS) działają poprawnie i stanowią **zamrożony rdzeń**. Celem rozbudowy jest wyłącznie optymalizacja czasu, kosztów oraz odporności produkcyjnej poprzez dobudowanie 3 odseparowanych modułów „obok” istniejącego rdzenia.

---

## 1. Gdzie pracuje AI, a gdzie wyłącznie czysty kod JS (Koszt = 0 zł)

Jedną z najważniejszych decyzji tej architektury jest **jednoznaczne rozdzielenie ról**: modele AI tworzą wzory **wyłącznie w jednym miejscu (Moduł 1)** i **tylko raz dla danego układu dokumentu**. Cała reszta potoku — routing dostawcy, dopasowanie typu dokumentu, kontrola układu kolumn, liczenie kolumn wirtualnych, audyt matematyczny oraz składanie wynikowego JSON-a w Module 2 — działa w **100% deterministycznym kodzie TypeScript/JS**.

| Moduł / Etap | Czy wywołuje AI? | Kto tworzy wzory i reguły? | Koszt przy kolejnym dokumencie |
| :--- | :--- | :--- | :--- |
| **Moduł 0 — Wstępny Router** | Lekki odczyt nagłówka (`gemini-3.5-flash-lite`: NIP-y, tytuł, nagłówki kolumn); **samo dopasowanie to 100% czysty JS** | Korzysta z sygnatury zapisanej w Module 1 | Minimalny (tylko OCR nagłówka) + **0 zł** za dopasowanie |
| **Moduł 1 — Wzorzec Dostawcy** | **TAK (`gemini-4-hydrogen`)** — uruchamiany **tylko przy 1. skanie** lub po wykryciu zmiany layoutu (drift) | **JEDYNE miejsce, gdzie AI tworzy wzory**: schemat tytułu, prefiksy numerów, flagi `boolean`, mapę kolumn, wzory kolumn wirtualnych i listę skilli matematycznych | **0 zł** dla znanych, poprawnych dokumentów (nie uruchamia się) |
| **Ścieżka szybka Flash** | **TAK (`gemini-3.5-flash-lite`)** — wyłącznie przepisanie wartości fizycznych z wydruku | Nie tworzy wzorów, nie liczy matematyki, nie zgaduje kolumn wirtualnych | Bardzo niski (tylko wypełnienie schematu tabeli) |
| **Zamrożony Silnik Matematyczny** | **NIE (100% czysty JS)** | Wykonuje automatycznie skille i wzory z Modułu 1; pełni rolę **twardego bezpiecznika (Circuit Breaker)** | **0 zł** (< 5 ms) |
| **Moduł 2 — Spływające Dokumenty** | **NIE (100% czysty JS — ZERO AI)** | **Nie tworzy żadnych wzorów ani funkcji** — jeden uniwersalny składacz dla wszystkich dostawców pakuje gotowy JSON dokumentu | **0 zł** (< 1 ms) |

---

## 2. Diagram architektury docelowej (3 moduły + twardy bezpiecznik)

```text
                       ┌────────────────────────────────────────┐
                       │       Nowy plik / skan dokumentu       │
                       └───────────────────┬────────────────────┘
                                           │
                                           ▼
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ MODUŁ 0: Wstępny odczyt i deterministyczny Router (Koszty & Szybkość)        │
 │  1. [AI lekki] Flash (flash-lite): NIP-y, surowy tytuł, lista nagłówków kol. │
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

---

## 3. Macierz technik: co stosować, a czego kategorycznie unikać

| Problem | Technika ZALECANA | Technika ODRADZANA | Dlaczego to wygrywa w produkcji |
| :--- | :--- | :--- | :--- |
| **Identyfikacja dostawcy** | **Regex NIP → normalizacja do 10 cyfr → lookup O(1)** (klucz dokumentu = NIP), z wykluczeniem NIP-u własnego nabywcy | Embeddingi wektorowe nazwy firmy (`gemini-embedding-2`), klasyfikacja LLM-em na każdym skanie | NIP jest unikalnym identyfikatorem o stałej strukturze. Koszt AI = 0 zł, czas < 1 ms, brak fałszywych trafień typu `"Ogrodnik Ruciak"` vs `"Ogrodnik Kowalski"`. |
| **Fallback przy nieczytelnym NIP-ie** | Proste podobieństwo tekstu (**trigram / Levenshtein > 0.85**) wyłącznie jako ścieżka awaryjna + **zakaz auto-zapisu pod `NIP: BRAK`** | Traktowanie `"BRAK"` jako poprawnego klucza NIP lub embeddingi wszystkich dostawców | Zapobiega zaśmiecaniu bazy wzorców wpisami typu `MAGAZYN SOŁTYS (NIP: BRAK)` i krzyżowemu dopasowywaniu różnych firm bez NIP-u. |
| **Rozpoznanie typu dokumentu (`WZ`, `FV`, `KOREKTA`...)** | **Słownik wzorców per dostawca + mapa pomyłek OCR + ograniczony Levenshtein (`≤ 2`) + wykrywanie `AMBIGUOUS`** | Embeddingi na tytule dokumentu; wielopoziomowe drzewa `if / else if`; LLM-owy klasyfikator na każdym skanie | Zbiór typów dokumentów jest mały i zamknięty. Embedding rozmywa 1-znakową literówkę OCR w setkach wymiarów i ma niestabilne progi; Levenshtein + mapa OCR jest w 100% przewidywalny i darmowy. |
| **Wykrycie zmiany układu kolumn (layout drift)** | **Porównanie odcisku nagłówków (`headerFingerprint`)** przed tabelą + **Circuit Breaker 100% PASS matematyki** po odczycie | Zaufanie samemu `matched: true` po tytule dokumentu | Sam tytuł (np. `FAKTURA VAT`) nie gwarantuje, że dostawca nie dodał kolumny `Rabat %`. Odcisk kolumn + 100% PASS eliminują ciche przesunięcia wartości między kolumnami. |
| **Wyliczanie kolumn wirtualnych i sum** | **Deterministyczny silnik JS** wykonujący wzory zapisane raz przez Moduł 1 | Zmuszanie Flasha do liczenia VAT / netto / brutto w locie | Modele `flash-lite` mylą się w arytmetyce zaokrągleń; deterministyczny kod (`big.js`) jest bezbłędny i darmowy. |
| **Formatowanie wynikowego JSON-a dokumentu (Moduł 2)** | **Jeden uniwersalny, deterministyczny mapper JS** (ZERO AI) | Kolejne wywołanie AI per dokument lub generowanie kodu przez AI w Module 2 | Gwarantuje jednolity kontrakt wyjściowy (ERP-ready) dla wszystkich dostawców bez dublowania kosztów AI. |

---

## 4. Świadomy model bezpieczeństwa produkcyjnego (4 krytyczne bezpieczniki)

Optymalizacja kosztów przez szybką ścieżkę jest bezpieczna **wyłącznie przy spełnieniu 4 jawnych reguł inżynieryjnych**:

### Bezpiecznik 1 — Audyt 100% PASS + `headerFingerprint` jako twardy Circuit Breaker
> **Zasada krytyczna:** Szybka ścieżka Flasha jest bezpieczna **bo i tylko dlatego**, że istniejący silnik matematyczny (wymóg **100% PASS** wymaganych skilli) jest bezwzględnym bezpiecznikiem, wspartym kontrolą odcisku kolumn.

- **Bramka przed pełnym odczytem (`headerFingerprint`)**: Jeżeli dostawca zmienił układ tabeli (np. dodał kolumnę `Rabat %` albo przestawił kolejność kolumn przy niezmienionym tytule `WYDANIE - PRZELEW`), odcisk nagłówków nie pasuje do wersji `ACTIVE` → Moduł 0 natychmiast odrzuca szybką ścieżkę i eskaluje do Modułu 1.
- **Bramka po odczycie Flasha (Circuit Breaker 100% PASS)**: Nawet jeśli subtelna zmiana przemknie do Flasha, **każdy** wynik z szybkiej ścieżki trafia do zamrożonego silnika matematycznego. Jakikolwiek błąd (np. nie zgadza się iloczyn `ilość × cena` albo suma kolumn) natychmiast **odrzuca odczyt Flasha**, uruchamia **auto-eskalację do Modułu 1 (`gemini-4-hydrogen`)** i generuje propozycję nowej wersji wzorca `v+1` — nigdy nie zapisuje po cichu błędnych danych.

### Bezpiecznik 2 — Cykl życia wzorca `DRAFT → ACTIVE` (ochrona przed „jednym nietypowym skanem”)
Jeśli pierwszy dokument od nowego dostawcy jest nietypowy (np. korekta, błąd na fakturze, ucięty skan), nie może od razu stać się nieomylnym wzorcem produkcyjnym:
- Pierwszy skan tworzy wzorzec wyłącznie w stanie **`DRAFT` (Roboczy)**.
- Przejście do **`ACTIVE` (Zatwierdzony)** następuje dopiero po:
  1. **Jawnym kliknięciu człowieka („Zatwierdź wzorzec”)** po weryfikacji pierwszego skanu, **LUB**
  2. **Automatycznej promocji po `N = 2–3` kolejnych spójnych dokumentach** spełniających jednocześnie: 100% PASS matematyki + identyczny `headerFingerprint` + brak ręcznych poprawek.
- Dokument, który nie przeszedł 100% PASS lub wymagał naprawy awaryjnej, **nigdy** nie może nadpisać ani promować wzorca do `ACTIVE`.

### Bezpiecznik 3 — Wersjonowanie wzorców (`schemaVersion: 1, 2, ...` + `DEPRECATED`)
Dostawcy zmieniają oprogramowanie ERP i szablony wydruków. Zamiast doklejać sprzeczne reguły do jednego obiektu dla danego `(NIP, documentType)`:
- Każdy wzorzec ma numer `schemaVersion` oraz `lifecycleStatus: 'DRAFT' | 'ACTIVE' | 'DEPRECATED'`.
- Gdy dostawca zmieni układ kolumn, Moduł 1 tworzy **nową wersję `v2` (`DRAFT`)**, nie niszcząc `v1`.
- Po zatwierdzeniu `v2` staje się `ACTIVE`, a `v1` przechodzi w `DEPRECATED` (`replacedByVersion: 2`).
- Historyczne dokumenty w Module 2 zachowują niezmienną referencję `templateId + templateVersion`, dzięki czemu archiwum pozostaje w 100% audytowalne (a ewentualne stare faktury z archiwum mogą nadal dopasować się do `v1` przez `headerFingerprint`).

### Bezpiecznik 4 — Kalibrowane progi dopasowania tytułów (koniec ze sztywnym „20% dla wszystkiego”)
Sztywne `Math.floor(len * 0.2)` ma dwie znane wady:
1. Dla krótkich kodów (np. `"WZ"` — 2 znaki, `"WZP"` — 3 znaki) daje `0`, czyli **zero tolerancji na literówkę OCR** (`W2P`, `W7`).
2. Dla długich tytułów (np. 25 znaków) daje próg `5`, co może **fałszywie dopasować dwa różne typy dokumentów** (np. `"FAKTURA VAT ZALICZKOWA"` vs `"FAKTURA VAT KORYGUJACA"`).

Dlatego stosujemy **regułę dwupoziomową + wykrywanie niejednoznaczności (`AMBIGUOUS`)**:
- **Krótkie kody i prefiksy (2–4 znaki)**: najpierw normalizacja najczęstszych pomyłek OCR (`0→O`, `1→I`, `2→Z`, `5→S`, `8→B`), następnie ścisłe dopasowanie na granicy tokena lub prefiksu numeru dokumentu (np. `/\bWZP[\/\-]/`), bez przypadkowych trafień w środku słów.
- **Tytuły frazowe (≥ 5 znaków)**: dystans Levenshteina ograniczony z góry absolutnym sufitem **`maxDistance = Math.min(2, Math.floor(len * 0.18))`** (nigdy więcej niż 2 znaki różnicy).
- **Zasada marginesu rozróżnialności (`AMBIGUOUS`)**: jeśli dwa różne typy dokumentów mieszczą się w progu (np. wynik 1 i wynik 2 różnią się o mniej niż 2 znaki), funkcja **nie zgaduje** — zwraca `status: 'AMBIGUOUS'` i bezpiecznie eskaluje do Modułu 1.

---

## 5. Specyfikacja techniczna Modułu 0 (Deterministyczny Router wejściowy)

Poniższe funkcje są w 100% deterministyczne, bez drzew `if / else if`, bez wywołań modeli embeddingowych i gotowe do wydzielenia jako niezależny moduł (np. `src/lib/incomingRouter.ts`).

### 5.1. Ekstrakcja i normalizacja NIP (z wykluczeniem NIP-u własnego nabywcy)

```ts
export interface SupplierLookupResult {
  matched: boolean;
  contractorNip: string | null;
  source: 'NIP_EXACT' | 'NAME_FALLBACK' | 'UNMATCHED';
  isNewSupplier: boolean;
}

const INVALID_NIP_TOKENS = /^(BRAK|BRAKNIP|NONE|NULL|ND)$/i;

/** Zwraca dokładnie 10 cyfr albo pusty string — nigdy nie przepuszcza "BRAK". */
export function normalizeNip10(raw: string | null | undefined): string {
  if (!raw || INVALID_NIP_TOKENS.test(raw.trim())) return '';
  const digits = raw.replace(/\D/g, '');
  // Obsługa prefiksu PL8722386467 lub czystych 10 cyfr
  return digits.length === 10 ? digits : '';
}

/**
 * Wyciąga wszystkie poprawne 10-cyfrowe NIP-y z nagłówka/stopki dokumentu
 * i odrzuca NIP własnej firmy (nabywcy), żeby nie pomylić sprzedawcy z odbiorcą.
 */
export function extractSellerNipCandidates(
  rawText: string,
  ownBuyerNips: ReadonlySet<string>
): string[] {
  const regex = /(?:NIP|VAT\s*ID|PL)?[\s:.-]*(\d[\d\s-]{8,14}\d)/gi;
  const found = new Set<string>();
  let m: RegExpExecArray | null;

  while ((m = regex.exec(rawText)) !== null) {
    const nip = normalizeNip10(m[1]);
    if (nip && !ownBuyerNips.has(nip)) {
      found.add(nip);
    }
  }
  return Array.from(found);
}

/** Lookup O(1) po mapie NIP → aktywne wzorce (w Firestore: doc(nip)). */
export function lookupSupplierByNip<T>(
  candidates: string[],
  templatesByNip: ReadonlyMap<string, T[]>
): { nip: string; templates: T[] } | null {
  for (const nip of candidates) {
    const list = templatesByNip.get(nip);
    if (list && list.length > 0) {
      return { nip, templates: list };
    }
  }
  return null;
}
```

### 5.2. Kalibrowany matcher typu dokumentu (Mapa pomyłek OCR + ograniczony Levenshtein + `AMBIGUOUS`)

```ts
export type StandardDocType =
  | 'WZ'
  | 'FAKTURA_VAT'
  | 'FAKTURA_ZALICZKOWA'
  | 'KOREKTA'
  | 'PROFORMA'
  | 'PARAGON'
  | 'RACHUNEK'
  | 'INNY';

export interface DocumentTypeSignature {
  documentType: StandardDocType;
  titlePatterns: string[];      // np. ["WYDANIE - PRZELEW", "WYDANIE ZEWNETRZNE"]
  numberPrefixes: string[];     // np. ["WZP", "WZ"]
  booleanFeatures: {
    hasVatRateColumn: boolean;
    hasGrossColumns: boolean;
    hasVatSummaryTable: boolean;
  };
}

export interface DocTypeMatchDecision {
  status: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  documentType: StandardDocType | null;
  matchedPattern?: string;
  editDistance?: number;
  matchedVia?: 'PREFIX_OCR' | 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
}

const GLOBAL_DOC_TYPE_PATTERNS: Record<Exclude<StandardDocType, 'INNY'>, string[]> = {
  WZ: ['WYDANIE PRZELEW', 'WYDANIE ZEWNETRZNE', 'WYDANIE MAGAZYNOWE', 'DOWOD WYDANIA'],
  FAKTURA_VAT: ['FAKTURA VAT', 'FAKTURA SPRZEDAZY', 'FAKTURA'],
  FAKTURA_ZALICZKOWA: ['FAKTURA ZALICZKOWA', 'FAKTURA VAT ZALICZKOWA'],
  KOREKTA: ['FAKTURA KORYGUJACA', 'FAKTURA KOREKTA', 'KOREKTA FAKTURY', 'KOREKTA WZ'],
  PROFORMA: ['FAKTURA PRO FORMA', 'FAKTURA PROFORMA', 'PRO FORMA', 'PROFORMA'],
  PARAGON: ['PARAGON FISKALNY', 'PARAGON'],
  RACHUNEK: ['RACHUNEK UPROSZCZONY', 'RACHUNEK'],
};

/** Normalizacja tekstu nagłówka: bez polskich znaków, wielkie litery, pojedyncze spacje. */
export function normalizeHeaderText(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mapa typowych pomyłek OCR dla krótkich prefiksów numerów (2–4 znaki, np. W2P -> WZP, FV -> FV).
 * Stosowana wyłącznie do krótkich kodów na granicy słowa/prefiksu numeru.
 */
export function normalizeOcrConfusables(code: string): string {
  return code
    .toUpperCase()
    .replace(/0/g, 'O')
    .replace(/[1|L]/g, 'I')
    .replace(/2/g, 'Z')
    .replace(/5/g, 'S')
    .replace(/8/g, 'B')
    .replace(/[^A-Z]/g, '');
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j - 1], dp[i][j - 1], dp[i - 1][j]);
    }
  }
  return dp[a.length][b.length];
}

/**
 * Dopasowuje tytuł/numer dokumentu bez if-else-if spaghetti:
 * 1) Najpierw sprawdza prefiksy numerów dostawcy (z mapą pomyłek OCR),
 * 2) Następnie wzorce tytułów dostawcy z sufitem Levenshteina max 2 znaki,
 * 3) Wykrywa kolizje (AMBIGUOUS) zamiast zgadywać.
 */
export function matchDocTypeCalibrated(
  rawHeaderLine: string,
  rawDocumentNumber: string,
  supplierSignatures: DocumentTypeSignature[]
): DocTypeMatchDecision {
  // Krok 1: Krótkie prefiksy numeru dokumentu (np. "WZP/1671/2026/D" -> token "WZP")
  const rawPrefix = (rawDocumentNumber.split(/[\/\-\s]/)[0] ?? '').trim();
  const ocrPrefix = normalizeOcrConfusables(rawPrefix);

  if (ocrPrefix.length >= 2 && ocrPrefix.length <= 5) {
    const prefixHits = supplierSignatures.filter((sig) =>
      sig.numberPrefixes.some((p) => normalizeOcrConfusables(p) === ocrPrefix)
    );
    if (prefixHits.length === 1) {
      return {
        status: 'MATCHED',
        documentType: prefixHits[0].documentType,
        matchedPattern: rawPrefix,
        editDistance: 0,
        matchedVia: 'PREFIX_OCR',
      };
    }
    if (prefixHits.length > 1) {
      return { status: 'AMBIGUOUS', documentType: null };
    }
  }

  // Krok 2: Porównanie frazy nagłówka (wzorce dostawcy mają priorytet nad słownikiem ogólnym)
  const normHeader = normalizeHeaderText(rawHeaderLine);
  const candidates: Array<{
    documentType: StandardDocType;
    pattern: string;
    distance: number;
    via: 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
  }> = [];

  const evaluatePatternList = (
    docType: StandardDocType,
    patterns: string[],
    via: 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY'
  ) => {
    for (const rawPat of patterns) {
      const pat = normalizeHeaderText(rawPat);
      if (pat.length < 4) continue;
      // Sufit max 2 znaków eliminuje zbyt luźne dopasowania na długich tytułach
      const maxDist = Math.min(2, Math.floor(pat.length * 0.18));
      const slice = normHeader.slice(0, pat.length);
      const dist = levenshtein(slice, pat);
      if (dist <= maxDist) {
        candidates.push({ documentType: docType, pattern: rawPat, distance: dist, via });
      }
    }
  };

  for (const sig of supplierSignatures) {
    evaluatePatternList(sig.documentType, sig.titlePatterns, 'SUPPLIER_SIGNATURE');
  }
  if (candidates.length === 0) {
    for (const [docType, patterns] of Object.entries(GLOBAL_DOC_TYPE_PATTERNS)) {
      evaluatePatternList(docType as StandardDocType, patterns, 'GLOBAL_DICTIONARY');
    }
  }

  if (candidates.length === 0) {
    return { status: 'UNMATCHED', documentType: null };
  }

  // Sortowanie: mniejszy dystans wygrywa, przy remisie dłuższy (bardziej konkretny) wzorzec
  candidates.sort((a, b) => a.distance - b.distance || b.pattern.length - a.pattern.length);
  const best = candidates[0];
  const conflicting = candidates.find(
    (c) => c.documentType !== best.documentType && c.distance <= best.distance + 1
  );

  // Jeśli dwa różne typy są równie blisko (np. FAKTURA VAT vs FAKTURA KOREKTA) → eskaluj
  if (conflicting) {
    return { status: 'AMBIGUOUS', documentType: null };
  }

  return {
    status: 'MATCHED',
    documentType: best.documentType,
    matchedPattern: best.pattern,
    editDistance: best.distance,
    matchedVia: best.via,
  };
}
```

### 5.3. Odcisk kolumn (`headerFingerprint`) — natychmiastowe wykrywanie driftu układu

```ts
/** Tworzy znormalizowany odcisk kolumn wydruku (np. "lp|kod|nazwa towaru|ilosc|jm|..."). */
export function computeHeaderFingerprint(rawHeaders: string[]): string {
  return rawHeaders
    .map((h) => normalizeHeaderText(h))
    .filter(Boolean)
    .join('|');
}

/**
 * Sprawdza, czy układ kolumn nowego dokumentu zgadza się z wersją ACTIVE wzorca.
 * Różna liczba kolumn lub rozjazd nazw oznacza drift layoutu → eskalacja do Modułu 1.
 */
export function checkHeaderFingerprint(
  incomingHeaders: string[],
  templateHeaders: string[]
): { matches: boolean; reason?: string } {
  const inc = incomingHeaders.map(normalizeHeaderText).filter(Boolean);
  const tpl = templateHeaders.map(normalizeHeaderText).filter(Boolean);

  if (inc.length !== tpl.length) {
    return {
      matches: false,
      reason: `Zmiana liczby kolumn (${inc.length} zamiast ${tpl.length})`,
    };
  }

  for (let i = 0; i < inc.length; i++) {
    const maxDist = Math.min(2, Math.floor(Math.max(inc[i].length, tpl[i].length) * 0.2));
    if (levenshtein(inc[i], tpl[i]) > maxDist) {
      return {
        matches: false,
        reason: `Rozjazd kolumny #${i + 1}: "${inc[i]}" vs "${tpl[i]}"`,
      };
    }
  }
  return { matches: true };
}
```

---

## 6. Specyfikacja rozszerzenia Modułu 1 (Wersjonowany Wzorzec — jedyne miejsce AI)

Moduł 1 rozszerza obecne Drzewo Wzorca (6 gałęzi: `dostawca`, `dokument`, `tabela`, `podsumowanie`, `matematyka`, `polaDodatkoweLupaAi`) o **3 pola zarządzania cyklem życia i sygnaturą**:

```ts
export type TemplateLifecycleStatus = 'DRAFT' | 'ACTIVE' | 'DEPRECATED';

export interface VersionedTemplateMetadata {
  schemaVersion: number;                  // 1, 2, 3...
  lifecycleStatus: TemplateLifecycleStatus;
  approvedByHuman: boolean;               // true po kliknięciu "Zatwierdź wzorzec"
  verifiedDocumentCount: number;          // auto-promocja do ACTIVE przy >= 2 (100% PASS)
  headerFingerprint: string;              // odcisk kolumn z wydruku do detekcji driftu
  documentSignature: DocumentTypeSignature;
  createdAtIso: string;
  replacedByVersion?: number;             // ustawiane gdy nowsza wersja przechodzi na ACTIVE
}
```

**Reguły przejść stanu (bez ryzyka zatrucia wzorca):**
1. Pierwszy skan nowego `(NIP, documentType)` → tworzy `v1` ze statusem `DRAFT` (wymaga `100% PASS` matematyki + prawdziwego 10-cyfrowego NIP-u).
2. Dokument z błędem matematycznym lub `NIP: BRAK` → **nigdy** nie tworzy ani nie modyfikuje wzorca.
3. Kolejny dokument na wersji `DRAFT` z `100% PASS` i zgodnym `headerFingerprint` → podbija `verifiedDocumentCount`; po osiągnięciu `2` (albo po ręcznym kliknięciu użytkownika) wersja przechodzi na `ACTIVE`.
4. Wykryty drift kolumn lub uruchomienie Circuit Breakera na `ACTIVE (v1)` → Moduł 1 tworzy `v2 (DRAFT)`. Po zatwierdzeniu `v2` staje się `ACTIVE`, a `v1` przechodzi na `DEPRECATED` (`replacedByVersion: 2`).

---

## 7. Specyfikacja Modułu 2 (Spływające Dokumenty — 100% Czysty JS, ZERO AI)

Moduł 2 **nie wywołuje żadnego modelu AI** i **nie tworzy żadnych nowych wzorów**. Jest pojedynczą, czystą funkcją deterministyczną wspólną dla wszystkich dostawców, która łączy gotowy odczyt Flasha + wyliczenia z zamrożonego silnika matematycznego + referencję do użytej wersji wzorca z Modułu 1.

### 7.1. Kontrakt danych i funkcja składająca (`buildIncomingDocumentRecord`)

```ts
export interface IncomingDocumentRecord {
  meta: {
    documentId: string;
    processedAtIso: string;
    templateId: string;
    templateVersion: number;
    routingPath: 'FAST_PATH' | 'ESCALATED_AFTER_CIRCUIT_BREAKER' | 'FIRST_SCAN_HEAVY';
    matcherDiagnostics: {
      nipMatched: boolean;
      docTypeMatchedVia?: 'PREFIX_OCR' | 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
      titleEditDistance?: number;
      headerFingerprintMatched: boolean;
    };
  };
  dostawca: { nazwa: string; nip: string; adres?: string };
  nabywca: { nazwa: string; nip: string; adres?: string };
  dokument: {
    typ: StandardDocType;
    numer: string;
    dataWystawienia: string;
    waluta: string;
  };
  tabelaPozycji: Array<{
    lp: number;
    /** Pola przepisane z papieru przez Flasha (zgodnie z kolumnyWydruku wzorca) */
    zWydruku: Record<string, string | number | null>;
    /** Pola doliczone deterministycznie w JS (zgodnie z kolumnyWirtualne wzorca) */
    wirtualneWyliczone: Record<string, string | number | null>;
  }>;
  podsumowanie: {
    razemNetto: number | null;
    razemVat: number | null;
    razemBrutto: number | null;
    koszykiVat: Array<{ stawka: string; netto: number; vat: number; brutto: number }>;
  };
  audytMatematyczny: {
    status: 'SPÓJNY_MATEMATYCZNIE' | 'BŁĄD_DO_WERYFIKACJI';
    zdaneTesty: number;
    wszystkieTesty: number;
    uzyteSkille: string[];
  };
  polaDodatkowe: Record<string, string | number | boolean | null>;
}
```

### 7.2. Przykład ujednoliconego JSON-a z Modułu 2 (dla `WZP/1671/2026/D`)

```json
{
  "meta": {
    "documentId": "doc_20261212_wzp_1671_2026_d",
    "processedAtIso": "2026-12-12T15:30:00Z",
    "templateId": "tpl_8722386467_WZ",
    "templateVersion": 1,
    "routingPath": "FAST_PATH",
    "matcherDiagnostics": {
      "nipMatched": true,
      "docTypeMatchedVia": "PREFIX_OCR",
      "titleEditDistance": 0,
      "headerFingerprintMatched": true
    }
  },
  "dostawca": {
    "nazwa": "OGRODNIK Ruciak i Wspólnicy Sp. J.",
    "nip": "8722386467"
  },
  "nabywca": {
    "nazwa": "PESAM SP. Z O.O. SP. KOMANDYTOWA",
    "nip": "8720004013"
  },
  "dokument": {
    "typ": "WZ",
    "numer": "WZP/1671/2026/D",
    "dataWystawienia": "27.11.2026",
    "waluta": "PLN"
  },
  "tabelaPozycji": [
    {
      "lp": 1,
      "zWydruku": {
        "Kod": "88669",
        "Nazwa towaru": "KOŁEK DO STYROPIANU 50MM",
        "Ilość": 10,
        "jm.": "szt.",
        "Cena sprzed. netto": 0.54,
        "Wartość w cenach sprzed. netto": 5.4,
        "Cena sprzed. brutto": 0.67,
        "Wartość w cenach sprzed. brutto": 6.7,
        "Odchyl. na VAT": 1.3
      },
      "wirtualneWyliczone": {
        "Stawka VAT (wirtualna)": "23%"
      }
    }
  ],
  "podsumowanie": {
    "razemNetto": 7.8,
    "razemVat": 1.8,
    "razemBrutto": 9.6,
    "koszykiVat": []
  },
  "audytMatematyczny": {
    "status": "SPÓJNY_MATEMATYCZNIE",
    "zdaneTesty": 13,
    "wszystkieTesty": 13,
    "uzyteSkille": [
      "LINE_NET_QTY_X_PRICE",
      "LINE_GROSS_QTY_X_PRICE",
      "LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS",
      "LINE_VAT_ROUNDED_UNIT_GROSS_PAIR",
      "DOC_SUM_NET_EQ_TOTAL_NET",
      "DOC_SUM_VAT_EQ_TOTAL_VAT",
      "DOC_SUM_GROSS_EQ_TOTAL_GROSS",
      "DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS"
    ]
  },
  "polaDodatkowe": {
    "komentarzMagazyn": "MAGAZYN SOŁTYS"
  }
}
```

### 7.3. Docelowa osobna główna zakładka „Spływające Dokumenty”
- Nowa pozycja w górnym pasku nawigacji obok *Analizatora Dokumentu*, *Wzorców Kontrahentów*, *Budów i Aliasów* i *Matematyki i Skilli*.
- **Lewy panel**: filtrowalna lista dokumentów (`szukaj po numerze / NIP / dostawcy`, filtry `Typ dokumentu`, `Ścieżka: FAST_PATH / ESCALATED / FIRST_SCAN`, `Status matematyczny`).
- **Prawy panel**: interaktywne **Drzewo JSON Dokumentu** z przełącznikiem `Drzewo / Surowy JSON`, przyciskiem `Kopiuj JSON` / `Eksportuj JSON`, badge'em wersji użytego wzorca (`v1` / `v2`) i jawnym podziałem wierszy tabeli na wartości **Wydruk (Flash)** oraz **Wirtualne (JS)**.

---

## 8. Korpus walidacyjny (obowiązkowy przed wdrożeniem progów na produkcję)

Progi dopasowania tytułów i prefiksów **nie mogą opierać się wyłącznie na teorii**. Przed włączeniem Modułu 0 w trybie produkcyjnym należy uruchomić automatyczny test jednostkowy na poniższym korpusie przypadków brzegowych (docelowo rozszerzanym o realne skany od dostawców):

| Kategoria testu | Przykładowe wejście z OCR | Oczekiwany wynik Modułu 0 | Co weryfikuje |
| :--- | :--- | :--- | :--- |
| **Poprawny prefiks + tytuł** | `WYDANIE - PRZELEW nr: WZP/1671/2026/D` | `MATCHED → WZ` (`PREFIX_OCR`, dist `0`) | Ścieżka podstawowa Ogrodnik Ruciak |
| **Literówka OCR w prefiksie** | `W2P/1671/2026/D` lub `WZP-1671` | `MATCHED → WZ` (`PREFIX_OCR`) | Mapa pomyłek OCR `2→Z` dla krótkich kodów |
| **Literówka OCR w tytule** | `WYDAN1E - PRZELEW nr: 1671` | `MATCHED → WZ` (dist `1 ≤ 2`) | Odporność Levenshteina na pojedynczy błąd OCR |
| **Podobne, ale różne typy** | `FAKTURA VAT KORYGUJACA` vs `FAKTURA VAT ZALICZKOWA` | Rozróżnione lub `AMBIGUOUS` (nigdy błędny typ!) | Górny limit `≤ 2` + reguła marginesu rozróżnialności |
| **Fałszywy krótki token** | `WZORZEC UMOWY` (zawiera `WZ` w środku słowa) | `UNMATCHED` (eskalacja) | Granica tokena / prefiksu numeru |
| **NIP własny vs dostawcy** | Na dokumencie oba NIP-y (`8720004013` PESAM i `8722386467` Ruciak) | Wybiera wyłącznie `8722386467` | Filtr NIP-u własnego nabywcy |
| **Brak NIP / komentarz** | `NIP: BRAK`, `Komentarz: MAGAZYN SOŁTYS` | `UNMATCHED` + **blokada zapisu wzorca** | Ochrona biblioteki wzorców |
| **Drift układu kolumn** | Ten sam NIP i tytuł `WYDANIE - PRZELEW`, ale dodano kolumnę `Rabat %` | `headerFingerprintMatched: false` → eskalacja do Modułu 1 (`v2 DRAFT`) | Bezpiecznik przed cichym przesunięciem kolumn |
| **Circuit Breaker matematyki** | Szybka ścieżka przeszła, ale suma netto nie zgadza się z `Razem` | Odrzucenie wyniku Flasha → auto-eskalacja do Modułu 1 | Twarda gwarancja braku cichych błędów kwotowych |

---

## 9. Bezpieczny plan wdrożenia etapowego (kolejne kroki po akceptacji)

Każdy etap można wdrożyć i przetestować niezależnie, **bez dotykania działającego silnika matematycznego**:

1. **Etap A — Izolacja Modułu 0 + korpus testowy (tryb Shadow / tylko logowanie)**:
   - Utworzenie czystego modułu `incomingRouter` i testów jednostkowych dla całego korpusu z sekcji 8.
   - Uruchomienie go w trybie „cienia” (porównuje swoje decyzje z obecnym wyborem wzorca bez zmieniania działania aplikacji) — zbieramy realne pomiary precyzji na dokumentach.
2. **Etap B — Wersjonowanie i cykl `DRAFT → ACTIVE` w Module 1**:
   - Dodanie pól `schemaVersion`, `lifecycleStatus`, `verifiedDocumentCount`, `headerFingerprint` i `documentSignature` z pełną kompatybilnością wsteczną dla dotychczasowych wzorców (stare wzorce automatycznie traktowane jako `v1 ACTIVE`).
3. **Etap C — Aktywacja routingu Modułu 0 z Circuit Breakerem 100% PASS**:
   - Przełączenie szybkiej ścieżki na Moduł 0 z twardą regułą: każdy fail matematyki na szybkiej ścieżce automatycznie eskaluje do Modułu 1 i proponuje wersję `v+1 (DRAFT)`.
4. **Etap D — Moduł 2 + osobna główna zakładka „Spływające Dokumenty”**:
   - Dodanie bez-AI składacza `buildIncomingDocumentRecord()` oraz nowej głównej zakładki w górnym menu z drzewem JSON dokumentu, filtrami i eksportem.
