# Plan naprawy: Rozliczanie brakujących pozycji FV z WZ, szybka edycja z poziomu faktury oraz wyszukiwarka WZ

## 1. Analiza błędu ze zrzutów ekranu (Co dokładnie się stało?)

Na podstawie zrzutów ekranu dla faktury **`FA/3058/2026/D`** oraz dokumentu **`WZP/1623/2026/D`**:

1. **Błąd kierowcy / walidacji meldunku na WZ (`WZP/1623/2026/D`):**
   - Dokument `WZP/1623/2026/D` (Ogrodnik Ruciak i Wspólnicy Sp.J., data `2026-11-18`, kwota `27.00 zł` netto) zawiera 1 pozycję: `KOŁEK ROZP. DO WBIJ. 8L120` (`50 SZT × 0.54 zł = 27.00 zł`), znormalizowaną w Torze 2 jako `Kołek szybkiego montażu 8x120`.
   - Kierowca podczas meldunku/akceptacji przypisał tę WZ do błędnej budowy: **`SIM RYGLICE`** (`100% Przypisano z nagrania kierowcy`), mimo że system wyświetlił ostrzeżenie: `UWAGA HITL: Przekroczono tolerancję wierszy (kierowca: 4, WZ: 1, różnica: 3, maks: 1)`.
   - W efekcie WZ trafiła do puli budowy `SIM RYGLICE` ze statusem `Oczekuje na fakturę KSeF`.

2. **Dlaczego na fakturze `FA/3058/2026/D` pozycja świeci się na czerwono (`Brak powiązań`)?**
   - Faktura `FA/3058/2026/D` (`899.56 zł` netto) została dopasowana do budowy **`TC DĘBICA H400 ŚCIANA`** (pozostałe 19 pozycji na kwotę `872.56 zł` pochodzi z WZ przypisanych do tej budowy).
   - Brakujące `27.00 zł` (`899.56 - 872.56`) to dokładnie `50 SZT` z `WZP/1623/2026/D`.
   - Mechanizm parowania faktur z WZ (`ksef-reconcile`) filtruje/ogranicza kandydatów WZ do **budowy przypisanej do faktury** (lub wyklucza WZ przypisane do innej budowy). Ponieważ `WZP/1623/2026/D` ma przypisaną budowę `SIM RYGLICE`, nie została w ogóle wzięta pod uwagę przy rozliczaniu faktury dla `TC DĘBICA H400 ŚCIANA` — stąd komunikat:
     > *"Brak pasujących pozycji w zbuforowanych dokumentach WZ tego dostawcy."*

3. **Dlaczego wyszukiwarka na liście `Dokumenty WZ` nie znalazła `WZP/1623/2026/D` dla frazy `"kołek mont"`?**
   - Wpisanie `kołek mont` w zakładce `Dokumenty WZ` zwróciło *„Brak dokumentów WZ spełniających kryteria”*, mimo że `WZP/1623/2026/D` ma w Torze 2 nazwę `Kołek szybkiego montażu 8x120`.
   - Przyczyny są trzy:
     1. **Wyszukiwarka na liście WZ nie przeszukuje pozycji towarowych** (albo przeszukuje wyłącznie pola nagłówkowe: numer WZ, dostawcę, budowę), nie używając w ogóle wyszukiwania semantycznego (embeddingów).
     2. **Brak tokenizacji i dopasowania wielowyrazowego:** nawet przy prostym wyszukiwaniu po pozycjach, `includes("kołek mont")` nie zadziała na `"Kołek szybkiego montażu 8x120"`, bo między słowem `"kołek"` a `"montażu"` znajduje się słowo `"szybkiego"`.
     3. **Brak wyszukiwania hybrydowego (tekst + wektory/embeddingi):** bez indeksowania wektorowego lub rozbicia na tokeny, zapytania typu `"kołek rozporowy"` vs `"kołek szybkiego montażu"` nie łączą się ze sobą.

---

## 2. Plan naprawy (Krok po kroku)

### Krok 1: Szybka akcja z poziomu nierozliczonej pozycji na fakturze (UX dla księgowej przy 300+ WZ)
Zamiast zmuszać księgową do zamykania faktury i ręcznego przekopywania listy 300 dokumentów WZ:
- **Klikalna nierozliczona pozycja na fakturze** (wiersz z komunikatem `Brak powiązań` / `0 SZT (0%)`):
  - Po kliknięciu otwiera się szybki panel/modal **„Znajdź w WZ tego dostawcy”** (bez opuszczania modala faktury).
  - System automatycznie wykonuje szybkie zapytanie filtrujące WZ **tego samego dostawcy (NIP)**, które mają **nierozliczoną ilość (`remaining > 0`)** pasującą do pozycji z faktury:
    1. **Priorytet 1 (ta sama budowa):** WZ przypisane do budowy faktury (`TC DĘBICA H400 ŚCIANA`).
    2. **Priorytet 2 (inna budowa — wykrycie pomyłki kierowcy!):** WZ tego samego dostawcy przypisane do *innych* budów (np. `SIM RYGLICE`), dopasowane po:
       - identycznej lub zbliżonej nazwie RAW / znormalizowanej (tokeny + embedding),
       - identycznej cenie jednostkowej (`0.54 zł`) i/lub pasującej ilości (`50 SZT`),
       - dacie wystawienia przed lub w dniu faktury.
  - Księgowa od razu widzi na górze listy podpowiedź:
    > **`WZP/1623/2026/D`** • Dostępne: `50 szt. × 0.54 zł` • ⚠️ **Przypisana do innej budowy: `SIM RYGLICE`** *(z adnotacją: „Przypisano z nagrania kierowcy / UWAGA HITL”)*
  - **Akcje jednym kliknięciem z tego miejsca:**
    - **„Otwórz WZ do edycji”** (otwiera modal `WZP/1623/2026/D`, gdzie można zmienić budowę i wrócić prosto do faktury), lub
    - **„Przepnij WZ na budowę faktury i przelicz”** — jednym kliknięciem zmienia budowę na `WZP/1623/2026/D` na budowę faktury (`TC DĘBICA H400 ŚCIANA`) i automatycznie uruchamia ponowne przeliczenie (`Przelicz z WZ`) dla tej faktury.

### Krok 2: Ulepszenie automatycznego wykrywania konfliktów budowy w `ksef-reconcile`
- Podczas automatycznego parowania faktury z WZ, jeśli pozycja z faktury nie znajdzie dopasowania na WZ z przypisanej budowy, silnik powinien wykonać **lekki fallback diagnostyczny** na WZ tego samego dostawcy z *innych* budów (tylko z `remaining > 0`).
- Jeśli znajdzie 100% zgodności (ta sama nazwa/embedding + cena + ilość) na WZ z innej budowy, zamiast mylącego komunikatu *„Brak pasujących pozycji w zbuforowanych dokumentach WZ tego dostawcy”*, powinien zapisać czytelną wskazówkę:
  > *„Znaleziono pasującą pozycję na WZ `WZP/1623/2026/D` (budowa: `SIM RYGLICE`). Kliknij, aby zweryfikować lub przepiąć.”*

### Krok 3: Naprawa wyszukiwarki w zakładce `Dokumenty WZ` (szybkie wyszukiwanie przy 300+ WZ)
Aby księgowa (oraz wyszukiwarka w Biurze) błyskawicznie znajdowała WZ po dowolnym fragmencie nazwy pozycji:
1. **Przeszukiwanie głębokie po pozycjach WZ (`items`):**
   - Wyszukiwarka na liście `Dokumenty WZ` musi przeszukiwać nie tylko nagłówek (numer WZ, dostawcę, budowę), ale również wszystkie pozycje z **Toru 1 (`raw_name`)** oraz **Toru 2 (`normalized_name`)**.
2. **Tokenizacja + normalizacja polskich znaków (natychmiastowe dopasowanie lokalne, 0 ms opóźnienia):**
   - Rozbicie frazy wyszukiwania na osobne słowa (tokeny) oraz usunięcie polskich znaków (`ł -> l`, `ó -> o`, `ą -> a`, itd.).
   - Warunek dopasowania: dokument pasuje, jeśli **każdy** wpisany token występuje w którymś z pól dokumentu lub pozycji (np. `"kołek mont"` -> tokeny `["kolek", "mont"]` -> dopasuje `"Kołek szybkiego montażu 8x120"` w `WZP/1623/2026/D`!).
   - Taka filtracja po 300–1000 WZ w pamięci przeglądarki wykonuje się w ułamku milisekundy.
3. **Opcjonalne wsparcie semantyczne (synonimy / embeddingi):**
   - Gdy zwykłe dopasowanie po tokenach zwróci `0` wyników (np. użytkownik wpisze `"kołek rozporowy"` a na WZ jest tylko `"kotwa wbijana"` bez słowa `"kołek"`), wyszukiwarka może uruchomić zapytanie semantyczne po zapisanych embeddingach pozycji (lub mapie synonimów budowlanych: `rozp / rozporowy <-> szybkiego montażu <-> wbijany <-> kotwa`), aby podpowiedzieć pasujące WZ.

### Krok 4: Zabezpieczenie na przyszłość (ograniczenie błędów kierowcy przy `UWAGA HITL`)
- Gdy przy odbiorze/meldunku WZ system wykryje `UWAGA HITL` (np. `kierowca: 4, WZ: 1, różnica: 3`) i przypisze budowę z nagrania głosowego:
  - Wyraźniejsze oznaczenie takiej WZ na liście (badge ostrzegawczy przy budowie: np. `SIM RYGLICE ⚠️ HITL`), aby od razu było widać, że budowa pochodzi z niepewnego dopasowania głosowego i może wymagać korekty.

---

## 3. Kolejność wdrożenia
1. **Naprawa wyszukiwarki w `Dokumenty WZ`** (tokenizacja + przeszukiwanie Toru 1 i Toru 2 + obsługa polskich znaków + fallback semantyczny) — natychmiastowy zysk wydajności i wygody.
2. **Klikalna nierozliczona pozycja na fakturze -> szybki podgląd/wyszukiwanie pasujących WZ tego dostawcy (ze wszystkich budów)** + przycisk szybkiego przepięcia budowy / otwarcia edycji WZ i przeliczenia.
3. **Lepszy komunikat diagnostyczny w `ksef-reconcile`** (wskazanie WZ z innej budowy zamiast komunikatu o braku pozycji).
