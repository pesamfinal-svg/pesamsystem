# QDŁATY OS: Agent GET, Pełny Skaner Podpisów (0 zł AI) i Szyfrowany Kanał Android

Ten plan naprawia rozbieżność oceny podpisu (`0.44` vs `1.00`), wprowadza ścisłego **Agenta GET** pilnującego uprawnień i kontraktów JSON, uruchamia **pełnodokumentowy skaner podpisów 0 zł AI** przeszukujący cały skan bez otwierania Lupy, oraz buduje **szyfrowany most REST API z generatorem kluczy urządzeń** wraz z gotowym dokumentem wytycznych pod nowy czat dla aplikacji Android.

---

## Przegląd i Potwierdzone Decyzje

> [!IMPORTANT]
> Poniższe kierunki zostały potwierdzone w odpowiedziach na pytania wstępne i stanowią wiążącą specyfikację tej realizacji.

- **Pełny skaner dokumentu (0 zł AI)**: Zamiast polegać wyłącznie na ręcznie zaznaczonym wycinku z Lupy, silnik porównujący podpisy (SVG + ICP) będzie skanował **cały dokument** (wykrywając skupiska pisma ręcznego i automatycznie odcinając nadruki typu „Towar odebrał:” oraz kropkowane linie), a zapisany wycinek z zakładki posłuży jedynie jako priorytetowa podpowiedź.
- **Agent GET oparty o kontrakty JSON i uprawnienia**: Wyniki i skanowanie obejmują wyłącznie dokumenty, do których zalogowany operator ma dostęp i które spełniają dokładny kontrakt zlecenia (np. wyłącznie `WZ` od dostawcy `Ogrodnik` powyżej `300 PLN`), automatycznie wykluczając faktury elektroniczne KSeF z fizycznego skanowania podpisów.
- **Szyfrowany REST API dla Androida (z odpornością offline i dwoma torami OCR)**:
  - Telefon łączy się z serwerem przez szyfrowane połączenie z indywidualnie wygenerowanym kluczem parowania urządzenia (`AES-256-GCM` + podpis uwierzytelniający) oraz identyfikatorem idempotencji chroniącym przed utratą zasięgu i duplikatami.
  - **Tor szybki (znany wzór → lekki model Flash)**: serwer odczytuje dokument synchronicznie, a kierownik / kierowca czeka kilka sekund na ekranie telefonu i od razu potwierdza kluczowe dane (budowa, kwota, odbiór).
  - **Tor ciężki (nowy kontrahent / nieznany układ)**: zdjęcie jest bezpiecznie przyjęte i przetwarzane w tle, telefon dostaje natychmiastowe potwierdzenie odbioru (kierowca nie musi czekać), a nowy szablon i dokument trafiają w aplikacji webowej do kolejki akceptacji **Biura / Księgowości**.
- **Gotowy pakiet wytycznych do nowego czatu Android**: W QDŁATY OS pojawi się przycisk kopiowania i pobierania kompletnej, samowystarczalnej specyfikacji integracyjnej (oraz plik referencyjny w projekcie), aby AI w nowym czacie dokładnie wiedziało jak połączyć aplikację Android z tym serwerem i bazą.

---

## 1. Koncepcja i Wartość Biznesowa

- **Co dokładnie robimy**:
  1. **Spójność wyniku podpisu (`1.00` zamiast `0.44`)**: Eliminujemy błąd wyboru najstarszego wpisu z tablicy historii podpisów. Zarówno galeria kart, tabela wyników, jak i Lupa AI korzystają z jednego wspólnego selektora wybierającego **najnowszy / najwyżej zweryfikowany podpis** (uwzględniający oczyszczenie z nadruku „Towar odebrał:”).
  2. **Agent GET (bramka dostępu i filtrów JSON)**: Każde zapytanie w QDŁATY OS najpierw przechodzi przez deterministycznego Agenta GET, który odrzuca dokumenty poza zakresem uprawnień roli, wyklucza e-faktury KSeF z operacji na fizycznych podpisach oraz ściśle filtruje rekordy po kontrakcie JSON (typ, dostawca, progi kwotowe, budowa, status).
  3. **Skaner Podpisów Całego Dokumentu (0 zł AI)**: Gdy Agent GET wytypuje np. 5 dokumentów `WZ od Ogrodnika > 300 zł`, a 3 z nich nie mają jeszcze wpisu o podpisie fizycznym w JSON, QDŁATY OS (automatycznie w tle lub jednym kliknięciem na pasku wyników) przelatuje po ich oryginalnych skanach lokalnym kodem SVG/ICP, wykrywa strefy podpisu na całej stronie, porównuje je ze wszystkimi wzorcami pracowników (np. Wacka) i zapisuje wyniki prosto do JSON dokumentów.
  4. **Centrum Parowania Android i Szyfrowany Kanał Intake**: W QDŁATY OS Szef/Administrator generuje klucz parowania dla telefonu konkretnego kierowcy lub kierownika (z rolą i przypisanym pracownikiem), testuje połączenie, odbiera dokumenty z telefonu w czasie rzeczywistym i jednym kliknięciem kopiuje kompletne wytyczne dla nowego czatu budującego aplikację Android.

- **Dla kogo**:
  - **Szef i Zaopatrzenie** — błyskawiczne zapytania w QDŁATY OS bez szumu z niepasujących dokumentów i bez ręcznego otwierania każdego skanu.
  - **Kierownicy budów i Kierowcy (Android)** — szybkie fotografowanie WZ/FV na budowie mimo słabego zasięgu, z natychmiastowym potwierdzeniem przy znanych dostawcach.
  - **Biuro / Księgowość** — automatyczna kolejka nowych wzorów dokumentów przysłanych z terenu do weryfikacji i zatwierdzenia.

---

## 2. Doświadczenie Użytkownika i Projekt Wizualny

### Kluczowe Przepływy Użytkownika

1. **Zapytanie z Agentem GET i automatycznym skanowaniem podpisów**:
   - Użytkownik wpisuje w czacie QDŁATY OS: *„Sprawdź WZ od Ogrodnika powyżej 300 zł z podpisem Wacka w galerii”*.
   - Agent GET filtruje rejestr JSON (np. odrzuca `FAKTURA_VAT` KSeF i WZ poniżej 300 zł), a w sekcji **Jak to wykonuję** wyraźnie raportuje ile dokumentów dopuścił, ile odrzucił przez brak uprawnień/filtr i ile wymaga przeskanowania lokalnym skanerem 0 zł AI.
   - Jeśli wśród dopuszczonych WZ są skany bez zapisanej analizy podpisu, wyświetla się kompaktowy pasek postępu **Skaner podpisów 0 zł AI (przeskanowano 2/3 WZ…)** z możliwością natychmiastowego uruchomienia pełnego skanu i natychmiastowego odświeżenia galerii kart — z poprawnym wektorem i wynikiem `1.00`.
2. **Parowanie telefonu Android i wytyczne dla nowego czatu**:
   - W górnym pasku QDŁATY OS pojawia się nowa zakładka robocza **Aplikacja Android** (obok *Pulpit OS*, *Uprawnienia i progi* oraz *Instrukcja OS i paczki*).
   - Panel dzieli się na dwie przejrzyste strefy:
     - **Parowanie urządzeń i klucze szyfrowania**: wybór pracownika (kierowca/kierownik), przycisk *Generuj klucz parowania*, jednorazowy podgląd tokenu konfiguracyjnego + klucza `AES-256-GCM` (z przyciskiem kopiowania i możliwością unieważnienia urządzenia) oraz lista sparowanych urządzeń i ostatnich przesyłek z telefonu.
     - **Wytyczne dla nowego czatu AI (Android Handoff)**: czytelny podgląd struktury integracji z przyciskami **Kopiuj prompt i specyfikację do nowego czatu** oraz **Pobierz plik .md**, zawierający bieżący adres serwera, strukturę szyfrowania, kontrakty JSON obu torów OCR oraz opis kolekcji bazy.

### Spójność Wizualna (Zasady SaaS Dashboard)

- **Estetyka**: Utrzymujemy obecny, płaski, wysokokontrastowy styl operacyjnego kokpitu FinTable AI / QDŁATY OS — białe powierzchnie z pojedynczą linią obramowania (`1px solid`), bez zagnieżdżonych kart w kartach i bez ozdobnych gradientów.
- **Paleta i statusy**: Neutralne tło robocze (`slate-50` / `white`), akcent funkcyjny (`indigo-600` / `slate-900`) wyłącznie na akcjach głównych; statusy semantyczne zawsze z wyraźną etykietą tekstową (zieleń `#16A34A` dla zweryfikowanego podpisu / toru Flash, bursztyn `#D97706` dla kolejki akceptacji księgowości / Tak-Nie, czerwień `#DC2626` dla odrzuconego lub unieważnionego klucza).
- **Typografia i liczby**: Wszystkie wyniki dopasowania (`1.00`), kwoty (`300,00 PLN`), czasy skanowania (`ms`) i identyfikatory urządzeń wyświetlane w zapisie tabularnym (`font-mono tabular-nums`). Zero statycznych pigułek na metadanych — wyłącznie czysty tekst z separatorami `·`.
- **Kompletność stanów**: Każda lista (galeria po filtrze Agenta GET, kolejka skanera, lista sparowanych telefonów, napływające zrzuty z Androida) posiada stan ładowania z paskiem postępu, stan pusty z jasnym powodem (np. *„Wszystkie 2 dokumenty WZ spełniające filtr zostały już przeskanowane — brak podpisu Wacka”*) oraz czytelną obsługę błędów.

---

## 3. Kluczowe Decyzje Produktowe i Kompromisy

### 1. Naprawa `0.44` vs `1.00` (Jeden kanoniczny wynik podpisu)
- **Wybrane podejście**: Wprowadzenie jednej funkcji selekcji najlepszego/najnowszego wyniku podpisu z dokumentu (`resolvePrimaryPhysicalSignature`) oraz zastępowanie wcześniejszego, nieoczyszczonego wpisu dla tej samej strefy w `fizycznePodpisy[]` podczas ponownej weryfikacji w Lupie lub skanerze.
- **Dlaczego**: Wcześniej pierwsza próba (przed odcięciem napisu „Towar odebrał:”) zajmowała indeks `0`, więc galeria zawsze wyświetlała `0.44`, mimo że `weryfikacjaPodpisuFizycznego` miała już zapisane `1.00`.
- **Alternatywa odrzucona**: Wyświetlanie wszystkich historycznych prób na karcie — wprowadzałoby chaos i dublowało karty tego samego dokumentu.

### 2. Pełnodokumentowy skaner podpisów 0 zł AI (dwuetapowy: detektor stref + ICP)
- **Wybrane podejście**: Silnik analizuje cały przeskalowany obraz dokumentu na Canvasie w przeglądarce (0 zł AI):
  1. Jeśli istnieje zapisana zakładka CUT dla tego kontrahenta/typu dokumentu, sprawdza ją jako pierwszy kandydat (w tym automatycznie testuje wariant z odcięciem górnego napisu typu „Towar odebrał:”).
  2. Równolegle (lub gdy brak zakładki / niski wynik) dzieli cały skan na nakładające się pasy i wykrywa kandydackie skupiska tuszu odręcznego (odfiltrowując długie linie tabel, drobny druk tekstowy i ramki), wycina topowe regiony kandydujące i uruchamia na każdym lokalny ekstraktor wektorów + algorytm ICP przeciwko wszystkim wzorcom pracowników.
  3. Zapisuje najlepszy wynik (oraz jego dokładne współrzędne `bbox` i SVG nakładki) prosto do JSON dokumentu i od razu klasyfikuje go wg progów (`≥ 0.90` auto, `0.72–0.89` kolejka Tak/Nie).
- **Dlaczego**: Działa całkowicie za `0 zł` w kodzie TypeScript, obsługuje nietypowe układy WZ, gdzie podpis raz jest na dole po prawej, a raz na środku strony, i eliminuje konieczność ręcznego otwierania każdego skanu.
- **Kompromis**: Przeskanowanie pełnej strony z wieloma kandydatami zajmuje ok. `150–400 ms` na dokument w przeglądarce — dlatego najpierw zawężamy zbiór przez Agenta GET (np. tylko WZ od Ogrodnika > 300 zł), żeby nie skanować zbędnych dokumentów.

### 3. Szyfrowany protokół REST dla Androida + Dual-Track OCR
- **Wybrane podejście**: Zamiast przesyłać goły JSON z telefonu, serwer wystawia moduł parowania urządzeń i szyfrowaną kopertę aplikacyjną `AES-256-GCM` (dodatkowa warstwa szyfrowania kluczem urządzenia ponad HTTPS) + nagłówek `X-Device-Id` i `X-Idempotency-Key` (unikalne UUID generowane na telefonie przy zrobieniu zdjęcia).
- **Dlaczego**: Gwarantuje, że tylko autoryzowane, nieskompromitowane telefony kierowców i kierowników mogą wrzucać dokumenty, klucze można w każdej chwili unieważnić per telefon, a ponowienie wysyłki po odzyskaniu zasięgu GSM na budowie nigdy nie zdubluje dokumentu w bazie.
- **Rozdzielenie torów**:
  - Gdy serwer dopasuje istniejący szablon kontrahenta (`Flash`), wykonuje odczyt od razu i zwraca skrót pozycji + kwoty + wykrytą budowę, żeby kierownik mógł kliknąć **Potwierdź** (lub poprawić budowę/uwagę) na telefonie.
  - Gdy układ jest nowy (`Heavy`), serwer natychmiast zwraca status kolejkowania (`PENDING_ACCOUNTING_TEMPLATE_APPROVAL`), kończy pełną analizę w tle i wrzuca gotowy dokument + propozycję nowego wzoru do kolejki akceptacji **Księgowości** w aplikacji webowej.

---

## 4. Architektura Techniczna i Strategia Danych

### Diagram Architektury Systemu

```
┌────────────────────────────────────────────────────────────────────────────┐
│                           QDŁATY OS (Web Cockpit)                          │
│                                                                            │
│  ┌──────────────────────┐    ┌──────────────────────────┐                  │
│  │  Czat AI + Router    │───▶│        Agent GET         │                  │
│  │  (kontekst sesji)    │    │  • Bramka uprawnień roli │                  │
│  └──────────────────────┘    │  • Ścisłe filtry JSON    │                  │
│                              │  • Blokada KSeF w skanie │                  │
│                              └────────────┬─────────────┘                  │
│                                           │ dopuszczone dokumenty          │
│                                           ▼                                │
│  ┌──────────────────────┐    ┌──────────────────────────┐                  │
│  │  Galeria Kart /      │◀───│ Pełny Skaner Podpisów    │                  │
│  │  Tabela / Tak-Nie    │    │ (0 zł AI · cały skan)    │                  │
│  │  (canonical score)   │    │  • Detekcja stref pisma  │                  │
│  └──────────────────────┘    │  • Auto-odcięcie nadruku │                  │
│                              │  • ICP vs wzorce (Wacek) │                  │
│                              └────────────┬─────────────┘                  │
│                                           ▼                                │
│                              ┌──────────────────────────┐                  │
│                              │  Rejestr Dokumentów JSON │                  │
│                              │  + IndexedDB (oryginały) │                  │
│                              │  + Firestore Sync        │                  │
│                              └────────────▲─────────────┘                  │
└───────────────────────────────────────────┼────────────────────────────────┘
                                            │
         ┌──────────────────────────────────┴───────────────────────────────┐
         │      Szyfrowany Most Mobilny (/api/mobile/*) + Panel Android     │
         │                                                                  │
         │  1. Generator Klucza Parowania (AES-256-GCM + Device ID)         │
         │  2. Weryfikacja Idempotencji (odporność na utratę zasięgu)       │
         │  3. Rozdział torów OCR:                                          │
         │     ├── Znany szablon (Flash) ──▶ Sync JSON ──▶ Potwierdź (Tel.) │
         │     └── Nowy układ (Heavy)   ──▶ Async Job ──▶ Księgowość (Web)  │
         │  4. Generator Paczki Wytycznych (Handoff MD dla nowego czatu)    │
         └──────────────────────────────────▲───────────────────────────────┘
                                            │ HTTPS + koperta AES-256-GCM
                                            │ + X-Idempotency-Key (WorkManager)
                                ┌───────────┴───────────┐
                                │   Aplikacja Android   │
                                │  (Kierowcy/Kierownicy)│
                                │  [Budowana w nowym    │
                                │   czacie z wytycznych]│
                                └───────────────────────┘
```

### Model Danych i Stanu

- **Kontrakt Agenta GET (`GetAgentQueryResult`)**: Zwraca nie tylko przefiltrowane dokumenty, ale także raport transparentności: liczbę dokumentów sprawdzonych, liczbę odrzuconych przez uprawnienia, liczbę wykluczonych jako e-faktury KSeF, listę aktywnych filtrów JSON oraz listę dokumentów spełniających kontrakt, które jeszcze nie mają przeskanowanego podpisu (gotowych do uruchomienia skanera 0 zł AI).
- **Kanon podpisu na dokumencie**: Jednoznaczna funkcja wyboru aktualnego podpisu (preferująca najnowszy wpis zweryfikowany / ręcznie zatwierdzony i deduplikująca wpisy dla tej samej strefy), dzięki czemu `1.00` z Lupy jest zawsze tożsame z wynikiem w galerii i tabeli.
- **Sparowane urządzenia mobilne (`MobileDevicePairing`)**: Identyfikator urządzenia, przypisany pracownik i rola (`KIEROWNIK` / `PRACOWNIK` / `ZAOPATRZENIE`), hash klucza transportowego po stronie serwera, status (`ACTIVE` / `REVOKED`), data utworzenia i ostatniego użycia.
- **Zadanie z aplikacji mobilnej (`MobileIntakeJob`)**: Klucz idempotencji (`clientUploadId`), identyfikator urządzenia, tryb routingu (`FAST_FLASH_CONFIRM` vs `HEAVY_ASYNC_ACCOUNTING`), status (`RECEIVED`, `WAITING_MANAGER_CONFIRMATION`, `CONFIRMED`, `PENDING_ACCOUNTING_TEMPLATE`, `COMPLETED`, `FAILED`), wynik odczytu i znaczniki czasowe — zsynchronizowane z kolejką w aplikacji webowej.

### Mapowanie Interakcji i Przepływów Stanu

- **Zapytanie w czacie QDŁATY OS** → Router AI buduje kontrakt zapytania → **Agent GET** filtruje rekordy z uwzględnieniem roli operatora i wykluczenia KSeF → jeśli zapytanie dotyczy podpisów i część pasujących dokumentów nie ma jeszcze wpisu podpisu, użytkownik widzi jasny przycisk (oraz opcję auto-skanowania) **Przeskanuj dopasowane dokumenty (0 zł AI)**, który sekwencyjnie wczytuje oryginały z magazynu obrazów, uruchamia pełny skaner strony, zapisuje dopasowania w JSON dokumentów i natychmiast odświeża widok galerii.
- **Widok „Aplikacja Android” w QDŁATY OS**:
  - Kliknięcie **Generuj klucz parowania** wywołuje endpoint serwera, tworzy losowy 256-bitowy klucz kryptograficzny, wyświetla go jednorazowo w bezpiecznym bloku (do zeskanowania/wklejenia w Androidzie) i dopisuje urządzenie do listy aktywnych.
  - Kliknięcie **Unieważnij klucz** natychmiast blokuje dalsze żądania z utraconego lub starego telefonu.
  - Kliknięcie **Przetestuj szyfrowany przesył (symulacja telefonu)** pozwala od razu zweryfikować pełny cykl: szyfrowanie AES-256-GCM → odbiór na serwerze → odpowiedź toru Flash / Heavy i pojawienie się rekordu w kolejce.
  - Kliknięcie **Kopiuj wytyczne dla nowego czatu Android** / **Pobierz ANDROID_INTEGRATION_SPEC.md** udostępnia gotowy, kompletny brief techniczny (adresy API, schemat koperty szyfrowanej, strukturę JSON, mechanizm offline WorkManager, obsługę dwóch torów OCR i kontekst bazy Firestore).

### Kluczowe Zabezpieczenia Kanału Mobilnego i Dostępu

- **Szyfrowanie i izolacja kluczy urządzeń**: Każde sparowane urządzenie otrzymuje unikalny losowy klucz 256-bitowy (`AES-256-GCM` z losowym 12-bajtowym nonce na każde żądanie); klucze są weryfikowane wyłącznie po stronie serwera, nigdy nie są zaszyte na stałe w kodzie i mogą być natychmiast unieważnione.
- **Ochrona przed powtórzeniami i utratą sieci**: Każde żądanie z telefonu wymaga znacznika czasu (okno ważności przeciw atakom replay) oraz klucza idempotencji (`clientUploadId`), dzięki czemu ponowienie wysyłki po powrocie zasięgu bezpiecznie zwraca status istniejącego zadania zamiast dublować fakturę.
- **Bramka uprawnień Agenta GET i walidacja wejścia**: Zarówno serwerowe endpointy mobilne (sprawdzające rolę urządzenia, limity rozmiaru i dozwolone typy MIME), jak i lokalny Agent GET wymuszają reguły dostępu przed ujawnieniem lub skanowaniem dokumentów.
