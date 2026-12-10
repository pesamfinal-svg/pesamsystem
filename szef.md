# Zasady pracy z aplikacją kosztowo-logistyczną — notatka dla Szefa

Szanowny Panie Prezesie,

jestem asystentem AI przygotowanym i wdrożonym do pracy nad tym projektem przez **Darka Sołtysa**, który zlecił mi przegląd, uproszczenie oraz wzmocnienie aplikacji w kluczowych miejscach. Podczas prac zawsze prowadzę dokładne zapiski z działania całego obiegu dokumentów — i w trakcie tych prac wyraźnie wyszła jedna rzecz: fundament aplikacji jest solidny (zwłaszcza dwutorowe rozliczanie faktur z dostawami WZ i audyt końcowy), natomiast żeby system pracował bezbłędnie i nie gubił pieniędzy ani napraw, wprowadziliśmy kilka mocnych „bezpieczników” oraz musimy trzymać się jednego, prostego podziału ról między **kierowcami w terenie** a **Moniką w Biurze**.

Poniżej w skrócie: co zostało uproszczone, czego pilnują bezpieczniki i jak dokładnie mają pracować ludzie.

---

## 1. Co robią Kierowcy w terenie (aplikacja mobilna)

Zasada absolutna: **zawsze najpierw zdjęcie dokumentu**. Wyłączyliśmy możliwość zgłaszania zakupów WZ/fakturowych „samym głosem bez zdjęcia”, bo to powodowało najwięcej rozjazdów i braków przy rozliczaniu.

Kierowca ma w aplikacji tylko **3 proste przyciski**, wszystkie oparte o zdjęcie i wybór budowy:
1. **WZ (dostawa materiału)** — kierowca robi zdjęcie WZ (1 lub więcej stron) i wybiera budowę.
2. **Zakup bez WZ (pojedyncza faktura na budowę)** — kierowca kupił coś od razu na fakturę bez wcześniejszej WZ-ki; robi zdjęcie, wybiera budowę i gotowe (system nie szuka już do tego WZ-ek).
3. **Paragon** — zdjęcie paragonu, wybór kategorii (materiał / paliwo / inne) i budowy.

**Po co jest nagrywanie / dopisek głosowy?**
Wyłącznie jako **opcjonalny komentarz do zrobionego już zdjęcia** (np. *„na tej fakturze są też uszczelki do koparki CAT”* albo podanie numeru WZ, gdy druk jest niewyraźny). Jeśli kierowca wspomni o naprawie sprzętu, system sam tworzy osobne zadanie dla Konserwatora, ale **nie dubluje zdjęcia ani kosztu na budowie**.

**Czego kierowcy NIE WOLNO robić:**
* **Kierowca NIGDY nie wgrywa faktury końcowej** (zbiorczej faktury rozliczającej wcześniejsze WZ-ki). W terenie nie widać całej historii dostaw — wrzucenie faktury końcowej z poziomu telefonu psuło porządek rozliczeń i duplikowało wpisy. Takie faktury trafiają wyłącznie przez Biuro.

Kierowca na ekranie startowym ma listę **„Wysłane dzisiaj”**, gdzie od razu widzi:
* **Zielony** — zaksięgowane poprawnie,
* **Żółty** — dokument trafił do sprawdzenia w Biurze,
* **Czerwony** — błąd wysłania (może jednym kliknięciem ponowić bez ponownego robienia zdjęć).

---

## 2. Co robi Monika w Biurze

Praca Moniki została uproszczona do **dwóch prostych nawyków**:

### A. Wgrywanie dokumentów — wybór właściwej zakładki (2 tryby)
Przed wrzuceniem paczki plików (PDF / KSeF / skany) Monika wybiera jeden z dwóch trybów:
1. **Faktura końcowa (rozliczająca WZ)** — wszystkie zbiorcze lub końcowe faktury za materiały, które mają zamknąć i rozliczyć WZ-ki z całego miesiąca (tu działa pełne, dotychczasowe dwutorowe rozliczanie WZ ↔ FV oraz audyt końcowy).
2. **Dokument bezpośredni (WZ / Paragon / Faktura bez WZ)** — faktury za usługi, transport, podwykonawców albo pojedyncze zakupy bez WZ. System wie z góry, że nie ma do nich szukać WZ-ek i od razu przypisuje koszt do budowy.

### B. Obsługa czerwonego przycisku „🚨 Sprawdź”
Jeśli w panelu Biura miga przycisk **„🚨 Sprawdź (liczba)”**, oznacza to, że któryś z wbudowanych bezpieczników zatrzymał dokument **zanim** trafił on do księgowości. Monika klika przycisk, widzi obok siebie **oryginalny skan/PDF** oraz wyciągnięte dane i podejmuje decyzję jednym kliknięciem (*Zatwierdź*, *Zastąp istniejący* albo *Odrzuć*).

---

## 3. Jakie „bezpieczniki” dodaliśmy w tle (i przed czym chronią)

* **Pamięć stałych dostawców i strażnik NIP:** System liczy poprawność każdego NIP-u. Jeśli dostawca jest już w bazie stałych kontrahentów, drobna literówka w nazwie albo urwana cyfra NIP-u poprawia się sama (a kierowca widzi na podglądzie wyraźne ostrzeżenie). Jeśli dostawca jest **nowy**, system nie zgaduje — przekazuje go raz do Moniki pod przycisk *„🚨 Sprawdź”*, żeby potwierdziła poprawne dane. Od kolejnej faktury idzie już automatycznie.
* **Inteligentne numery WZ:** Hurtownie czasem zmieniają programy lub dopisują nazwę budowy do numeru WZ — system nie odrzuca takich WZ-ek na ślepo, wyłapuje tylko ewidentne błędy odczytu (np. wklejoną datę lub kod kreskowy zamiast numeru).
* **Druga kontrola kwotowa („na żądanie”):** Zwykłe, zgodne dokumenty przechodzą szybko bez dodatkowych kosztów. Jeśli jednak suma pozycji różni się od kwoty końcowej o więcej niż **1,5%**, system automatycznie uruchamia drugie, dokładniejsze sprawdzenie dołu dokumentu w poszukiwaniu rabatu zbiorczego lub kosztu transportu. Gdy nadal się nie spina — trafia do *„🚨 Sprawdź”*.
* **Twarda blokada duplikatów:** Jeśli ten sam dokument (ten sam NIP + ten sam numer) wpadnie drugi raz — np. kierowca wyśle zdjęcie WZ, a hurtownia dośle też skan — system **nigdy** nie nadpisze starego dokumentu po cichu ani nie policzy kosztu dwa razy. Zatrzyma nowy dokument w *„🚨 Sprawdź”* i pokaże oba obok siebie 1:1.
* **Zakaz półpustych dokumentów:** System nie zapisze już w kosztach dokumentu bez daty, bez pozycji albo bez przypisanej budowy (poza fakturą końcową, która rozlicza WZ-ki po dostawach). Wszystko, co niekompletne, czeka bezpiecznie na decyzję Biura.

---

## 4. Cztery twarde zasady zespołu (podsumowanie)

1. **Kierowca zawsze robi zdjęcie** — zero zgłoszeń materiałowych z samego głosu.
2. **Kierowca nigdy nie wgrywa faktur końcowych** — te należą wyłącznie do Biura.
3. **Monika przy wgrywaniu wybiera tryb** (*Faktura końcowa* vs *Dokument bezpośredni*), żeby system nie mieszał zakupów jednorazowych z rozliczaniem WZ.
4. **Czerwone „🚨 Sprawdź” to codzienna checklista Moniki** — dopóki wisi tam dokument, nie jest jeszcze w kosztach budowy, więc zamknięcie miesiąca zawsze opiera się wyłącznie na czystych, zweryfikowanych danych.

---

## 5. Rozwinięcie: skąd biorą się pomysły na kolejne usprawnienia i automatyzacje

Aplikacja pod prostym ekranem dla użytkownika ma bardzo rozbudowane możliwości dopasowane do realiów firmy budowlanej. Zostałem skonfigurowany tak, aby podczas wspólnego rozwiązywania bieżących zadań pracować jednocześnie na wielu narzędziach, analizować całość obiegu informacji i na bieżąco notować pojawiające się wątki oraz sygnały. Dzięki temu, rozwiązując jeden temat, bardzo często naturalnie wyłapujemy dodatkowe bodźce i pomysły, jak jeszcze lepiej wesprzeć codzienną organizację pracy w Biurze i na budowach.

Poniżej kilka takich naturalnych kierunków rozwoju (do ewentualnego wdrożenia etapami, dokładnie pod Państwa sposób pracy):

1. **Jednostronicowa ściąga dla kierowców na telefon** — prosta instrukcja obrazkowa (3 przyciski + „nie wgrywam faktury końcowej”), ułatwiająca szybkie wdrożenie nowych kierowców od pierwszego dnia pracy w jednym standardzie.
2. **Szybki podgląd „otwartych WZ-ek” przed końcem miesiąca** — zestawienie dostaw WZ z budów, do których hurtownia nie dosłała jeszcze faktury końcowej, dostępne dla Moniki od razu pod ręką przed zamknięciem miesiąca.
3. **Czujnik pomyłek cenowych i rabatów u stałych dostawców** — jeśli ten sam materiał z tej samej hurtowni pojawi się na fakturze wyraźnie drożej niż ostatnio (np. przez przeoczenie stałego rabatu firmy po stronie sprzedawcy), dokument zatrzyma się w **„🚨 Sprawdź”** do szybkiego potwierdzenia.
4. **Czytelne zestawienia podwykonawców i sprzętu na budowach** — automatyczne grupowanie faktur usługowych, najmu sprzętu oraz napraw od Konserwatora pod konkretną budowę i maszynę, dające szybki wgląd w koszty etapu robót lub utrzymania konkretnej koparki.
5. **Gotowa paczka na zamknięcie miesiąca jednym kliknięciem** — po sprawdzeniu kolejki **„🚨 Sprawdź”** Monika może wyeksportować gotowy, uporządkowany komplet kosztów przypisanych do budów bezpośrednio do księgowości.

Jeśli któryś z tych wątków uznacie Państwo za przydatny w dalszej pracy, możemy go spokojnie rozwinąć w kolejnym kroku.

