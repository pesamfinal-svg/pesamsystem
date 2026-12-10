# Zlecenie: Mapa Powiązań 3D/SVG — 3-poziomowy widok rozliczeń (`Budowa → Faktura → WZ`)

> **Kontekst**: Wersja prototypowa została zbudowana, przetestowana jednostkowo (`4/4` testy) i zweryfikowana wizualnie w Chromium (`3D Przestrzeń` / `2D Płaski`, zero kolizji etykiet, 3 poziomy zagłębienia). Traktuj poniższą architekturę oraz reguły księgowo-wizualne jako bazę do wdrożenia i ewentualnego dalszego dopieszczenia UI na żywych danych Firestore w `/dashboard/biuro`.

---

## 1. Cel i koncepcja wizualna (3 poziomy zagłębienia)

Zamiast płaskich tabelek, w zakładkach **`Budowy i dopasowania`** (`BiuroSitesTreePanel.tsx`) oraz **`Faktury`** (`BiuroInvoicesPanel.tsx`) dokładamy interaktywną **Mapę Powiązań** z zachowaniem przełącznika trybów:
- `🕸️ Mapa powiązań` vs `📋 Lista drzewa` / `📋 Lista`
- na mapie przełącznik rzutu: **`3D Przestrzeń`** (`perspective(1250px) rotateX(9deg)`) vs **`2D Płaski`**
- na Poziomie 1 przełącznik zakresu WZ: **`FV + Luźne WZ`** (domyślny) vs **`+ Częściowe WZ`**

### Zasada interakcji (zero chaosu przy przeglądaniu)
- **1× klik na dowolny węzeł** (centrum albo satelitę) → po prawej w panelu szczegółów pokazuje pozycje, kwoty netto, powiązania i przyciski akcji.
- **2× klik na węzeł FV lub WZ** (albo przycisk **`Rozwiń powiązania →`** w prawym panelu) → wchodzi **poziom głębiej**, stawiając kliknięty dokument w centrum mapy.
- **Ścieżka powrotu (`Breadcrumbs` + `← Wróć`)** na górze płótna: `🏗️ Budowa › 🧾 FV/... › 📦 WZ/...` pozwala cofnąć się jednym kliknięciem na dowolny poziom.

---

## 2. Kluczowe reguły biznesowe (kierownik budowy & księgowość PESAM)

### Poziom 1 — `Budowa` w centrum (`buildSiteConstellationModel`)
Po lewej lista budów z wyszukiwarką i kropką alertu (gdy budowa ma rozbieżności lub oczekujące dokumenty Direct KSeF). Wokół wybranej budowy promieniście układają się wyłącznie realne strumienie kosztów:

1. **🧾 Faktury KSeF (`INVOICE`)**:
   - **Faktury z WZ (`WITH_WZ`)** — widoczne bezpośrednio przy budowie. Na kafelku wyświetlamy skrót: np. `2 WZ · brak WZ/119/26` (jeśli brakuje WZ — migająca czerwona ramka alarmowa) lub `1 WZ`. Klikając głębiej widzimy odchodzące od niej WZ.
   - **Faktury bezpośrednie (`DIRECT_NO_WZ` / `SUBCONTRACTOR`)** — na kafelku od razu widać czy ma spięty meldunek kierowcy (`🎙️ Meldunek ✓`) oraz czy zawiera pozycję naprawczą (`🔧 zawiera naprawę`).
2. **📦 Luźne WZ bez faktury vs WZ rozliczone (`WZ`)**:
   - **Reguła nadrzędna**: dopóki WZ **nie ma jeszcze żadnej faktury rozliczeniowej** (`linkedInvoiceCount === 0`), pokazuje się od razu przy budowie jako **Luźna WZ (brak FV)** (kolor bursztynowy).
   - Gdy pojawi się faktura rozliczająca daną WZ (`ksef_matched_invoice_no` / `matched_deliveries`), ta WZ **chowa się w głąb pod fakturę** (w domyślnym trybie `FV + Luźne WZ`), żeby nie dublować dokumentów na orbicie budowy.
   - Jeśli taka WZ ma jeszcze nierozliczoną resztę (`PARTIALLY_BILLED`), jej pozostała kwota nadal wchodzi do sumy budowy w prawym panelu (`w tym X zł z częśc. WZ`) i można ją podejrzeć w głąb przez fakturę albo przełączając na `+ Częściowe WZ`.
   - **WAŻNE — meldunek widoczny już na WZ**: na każdym kafelku WZ (zarówno na Poziomie 1, jak i na Poziomie 2!) od razu wyświetlamy `metaHint`: **`🎙️ Meld. Imię Nazwisko`** (z `driverNotes` lub `driver_audit`) albo **`⚠️ Brak meldunku`**.
3. **📄 Paragony (`RECEIPT`) vs Naprawy z faktur/WZ (`REPAIR_EXPENSE`) — NIE mylić kosztów!**
   - Naprawy powiązane z dokumentami (`source_type` ∈ `['FV_REPAIR', 'KSEF_VOICE_REPAIR', 'WZ_REPAIR']` lub `linked_doc_type` ∈ `['FAKTURA', 'WZ']`) **nie tworzą osobnego kafelka „Czeka na Konserwatora” na Poziomie 1**, bo ich kwota **już jest w fakturze/WZ** i takie oznaczenie wprowadzało w błąd co do tego, czy wydatek wszedł w koszt budowy.
   - Samodzielne paragony gotówkowe (`PARAGON`, `MANUAL` bez przypiętej FV/WZ) pokazujemy na Poziomie 1 jako osobny węzeł **`📄 Paragon`** z jednoznacznym statusem finansowym:
     - `APPROVED` → **`✅ Doliczono do kosztu budowy`** (zielony),
     - `PENDING_CONSERVATOR` → **`⏳ Jeszcze nie wliczono w sumę (akceptacja)`** (bursztynowy, migający),
     - `REJECTED` → **`❌ Odrzucono (nie wliczono w sumę)`** (czerwony).
4. **🎙️ Oczekujące meldunki kierowców (`DRIVER_NOTE`)**:
   - Na Poziomie 1 wiszą **tylko** meldunki jeszcze niespięte z żadną fakturą ani WZ (`!matched_document_no`). Jak tylko wpadnie pasująca faktura KSeF (np. Direct KSeF), meldunek znika z „oczekujących” na budowie i przenosi się **do wnętrza tej faktury** (Poziom 2).

### Poziom 2 — `Faktura` w centrum (`buildInvoiceConstellationModel`)
Po kliknięciu faktury KSeF w centrum widać daną fakturę (pokrycie pozycji w `%`, kwotę netto, status), a wokół niej:
- **📦 Podpięte dokumenty WZ** — na każdym kafelku WZ widać od razu **`🎙️ Meld. ...`** oraz adnotację `też na +1 FV`, jeśli WZ dzieli się między kilka faktur. 2× klik na WZ schodzi do Poziomu 3.
- **🚨 Brakujące WZ / pozycje bez pokrycia** — pulsująca czerwona obwódka (`span.animate-pulse`, **bez przezroczystości na tle karty!**) oraz kwota bez pokrycia.
- **⚠️ Różnica ceny / j.m.** — alert cenowy/jednostkowy.
- **🎙️ Meldunek kierowcy** — dla zakupów bezpośrednich (Direct KSeF) pokazuje kto i co kupił + treść z nagrania/aplikacji placowej.
- **🔧 Naprawa ujęta w tej FV** — dla pozycji naprawczych z `site_expenses` podpiętych pod tę FV pokazujemy węzeł informacyjny bez straszącego migania: tytuł `W koszcie FV: <Sprzęt>`, podtytuł `Wliczone w FV/... (kwota zł) · Karta sprzętu: u Konserwatora / zatwierdził` oraz `metaHint: Nie dubluje sumy budowy (wliczone w FV)`.

### Poziom 3 — `WZ` w centrum (`buildWzConstellationModel`)
Po wejściu na WZ (z poziomu budowy lub faktury) widzimy w centrum tę WZ, a wokół niej:
- **🧾 Wszystkie faktury KSeF** rozliczające pozycje z tej WZ (obsługa sytuacji, gdy 1 WZ rozbita jest na 2+ faktur; 2× klik przechodzi do danej FV),
- **🎙️ Meldunek kierowcy / `driver_audit`** (co kierowca potwierdził/powiedział na placu),
- **🔧 Naprawy w koszcie WZ** (jeśli z tej WZ wydzielono część do Konserwatora — wyraźnie zaznaczone, że nie dubluje sumy),
- **📦/🚨 Część bez faktury** — pozycje z `remaining_quantity > 0` czekające jeszcze na fakturę KSeF.

---

## 3. Rozwiązanie techniczne SVG + CSS 3D (przetestowane, zero nakładania kart)

Zastosowaliśmy warstwowy układ **HTML (karty) + SVG (linie Beziera i siatka orbity)** wewnątrz sceny CSS 3D — bez ciężkich zależności typu Three.js i z ostrym renderowaniem polskich znaków:

1. **Warstwy Z w CSS 3D (`transformStyle: 'preserve-3d'`)**:
   - Warstwa `<svg>` z okręgami orbit, gradientowym glow pod centrum i krzywymi Beziera `Q` ma **`translateZ(-18px)` i `z-0`** — dzięki temu linie i kropki końcowe **zawsze** znajdują się za kartami.
   - Centrum ma **`translateZ(42px)` i `z-30`**.
   - Karty satelitarne mają **wyłącznie dodatnie `depthOffsetZ`** (`12px..34px`) oraz `z-20`, więc żadna górna karta nie wpada za płaszczyznę SVG przy `rotateX(9deg)`.
   - Wszystkie karty mają **w 100% kryjące ciemne tła hex** (`#0b1322`, `#0d1726`, `#230912`, `#161412`, `#0d192b`), a animację `animate-pulse` nakładamy **wyłącznie na wewnętrzny `<span>` z obwódką (`pointer-events-none -inset-1`)**, nigdy na sam `<button>`, żeby tło nigdy nie robiło się półprzezroczyste.

2. **Algorytm rozkładu bez kolizji (`computeConstellationGeometry`)**:
   - Dla `<= 8` satelitów: **1 pierścień**, płótno bazowe `960 × 700` (minWidth sceny `700px`), `rx = width * 0.365`, `ry = height * 0.365`, `angleOffset = -Math.PI * 0.62`. Przy karcie centrum `244px` i satelitach `168px` gwarantuje to duży odstęp w pionie i poziomie nawet w widoku 3D.
   - Dla `> 8` satelitów: automatyczne przejście na **2 koncentryczne pierścienie**, płótno `1140 × 840` (minWidth `840px`), karty kompaktowe (`220px` centrum, `148px` satelity):
     - pierścień 1: maks. 5 węzłów (`rx = width * 0.25`, `ry = height * 0.26`),
     - pierścień 2: reszta węzłów z przesunięciem kątowym o pół kroku (`rx = width * 0.42`, `ry = height * 0.415`).
   - Układ kontenera eksploratora na desktopie: `lg:grid-cols-[228px_minmax(0,1fr)]` (lewy panel budów `228px`, prawa część: scena `xl:col-span-8` + panel szczegółów `xl:col-span-4`). Na mobile (`overflow-x-auto`) automatyczne centrowanie `scrollLeft` po zmianie poziomu.

---

## 4. Struktura plików do wdrożenia / zintegrowania z Firestore

1. **`src/lib/biuro/invoice-constellation.ts`**
   - Czyste budowniczowie modeli (`buildSiteConstellationModel`, `buildInvoiceConstellationModel`, `buildWzConstellationModel`) + `computeConstellationGeometry`.
   - Rozpoznawanie napraw powiązanych z dokumentami (`REPAIR_LINKED_SOURCE_TYPES = {'WZ_REPAIR', 'FV_REPAIR', 'KSEF_VOICE_REPAIR'}` lub `linked_doc_type` / `linked_doc_no` / `linked_note_id`) w pełnej zgodności z `src/lib/biuro/site-cost-ledger.ts`.
   - Wykrywanie meldunków kierowców na WZ (`getWzDriverNoteSummary`).
2. **`src/components/biuro/InvoiceConstellationGraph.tsx`**
   - Uniwersalna scena SVG/3D/2D dla Poziomów 1–3, obsługująca `breadcrumbs`, `onDrillDown`, `onBack`, przełącznik `FV + Luźne WZ | + Częściowe WZ`, przełącznik `3D Przestrzeń | 2D Płaski`, `metaHint` na kafelkach i panel szczegółów po prawej.
3. **`src/components/biuro/BiuroConstellationExplorer.tsx`**
   - Zarządza stosem zagłębień (`drillStack`: `SITE` → `INVOICE` → `WZ`), lewym panelem wyboru budowy z wyszukiwarką i kropkami alertów oraz stanem `siteMode`.
4. **`src/components/biuro/BiuroSitesTreePanel.tsx` & `src/app/(dashboard)/dashboard/biuro/page.tsx`**
   - Przekazać `driverNotes`, `siteExpenses`, `deliveries`, `invoices` oraz callbacki `onOpenInvoice` / `onOpenWz` do `BiuroSitesTreePanel` i `BiuroInvoicesPanel`.
   - Domyślnie udostępnić przełącznik `🕸️ Mapa powiązań | 📋 Lista drzewa` w `BiuroSitesTreePanel` oraz `🕸️ Mapa powiązań | 📋 Lista` w `BiuroInvoicesPanel`.
   - Dopilnować, aby na realnych danych z Firestore w `BiuroInvoicesPanel` przekazać też `driverNotes` (np. dla faktur Direct KSeF, które mają meldunek w `driver_wz_notes` powiązany przez `matched_document_no`, nie tylko w `matched_driver_note`).
5. **`src/lib/biuro/invoice-constellation.test.ts`**
   - Testy jednostkowe (`node:test`) weryfikujące reguły `SMART_FLOW`, `INCLUDE_PARTIAL_WZ`, meldunek na kafelku WZ, rozdzielenie `RECEIPT` vs `REPAIR_EXPENSE` w koszcie FV, podział jednej WZ na 2 faktury oraz brak kolizji geometrii przy 13 węzłach.

> **Wskazówka dla Antigravity**: Powyższe moduły mogą już istnieć lub być wzorowane na działającym prototypie z `/mapa-faktur` (w repozytorium lub dostarczonych plikach/screenshotach). Zachowaj pełną spójność sum z `calculateSiteBiuroCostLedger` w `src/lib/biuro/site-cost-ledger.ts`, dopilnuj płynnego otwierania pełnych modali Biura po kliknięciu `Otwórz pełną FV / WZ →` oraz dopasuj detale wizualne jak najlepiej pod istniejący styl `/dashboard/biuro`.
