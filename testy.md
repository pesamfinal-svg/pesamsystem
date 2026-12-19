# Checklista testów ręcznych po wdrożeniu (PESAM Web + Android APK)

> **Zanim zaczniesz:**
> - **Web (Firebase App Hosting):** wypchnij zmiany / wykonaj swój build i poczekaj na wdrożenie nowej wersji aplikacji webowej.
> - **Telefon (`pesamplac`):** zbuduj i zainstaluj nowe APK na telefonie testowym (potrzebne do testów `taskId`, zdalnego Pusha FCM oraz telemetrii marki/modelu telefonu i sieci).

---

## 1. Nowe 5 pulpitów i konfiguracja kafelków (Biuro Web)

**Gdzie:** `/dashboard/biuro`

- [ ] **5 logicznych pulpitów:** sprawdź górny pasek zakładek — dla Szefa/Biura widoczne są pulpity:
  1. `Wgrywanie i Potok`
  2. `Dokumenty i Obieg`
  3. `Budowy i Zasady`
  4. `Koszty i Raporty`
  5. `Kartoteki i OCR`
- [ ] **Ustawienia kafelka:** kliknij ikonę koła zębatego na wybranym kafelku (np. *Licznik wgrań* lub *Monitor zadań*), zmień domyślny zakres dat lub filtr budowy, zapisz i odśwież stronę (`F5`) — ustawienia powinny zostać zapamiętane.
- [ ] **Dodawanie kafelków:** w trybie edycji kliknij **`+ Dodaj klocek na ten pulpit`** i dodaj drugą instancję konfigurowalnego kafelka (np. osobny licznik tylko dla jednej budowy).

---

## 2. Wgrywanie z Biura Web + klikalny kafelek „Kanał Android / Web” (Biuro Web)

**Gdzie:** `/dashboard/biuro` → Pulpit **`Wgrywanie i Potok`**

- [ ] **Upload z Biura:** przeciągnij 1–2 pliki (PDF lub JPG WZ/Faktury) na strefę Dropzone.
- [ ] **Monitor zadań na żywo:** sprawdź, że zadanie pojawiło się w **Monitorze zadań** z własnym `taskId`. Rozwiń strzałką historię prób (`REGISTER` → `OCR_PIPELINE` → `DB_PERSIST`).
- [ ] **Klikalny kafelek „Kanał Android / Web”:** kliknij kafelek KPI **„Kanał Android / Web”**.
  - [ ] Otwiera się modal **„Skuteczność wgrywania: Osoby i Urządzenia”**.
  - [ ] Zakładka **Wg osób** pokazuje Twoje konto, liczbę wgrań i % skuteczności za 1. razem.
  - [ ] Zakładka **Wg telefonów i urządzeń** pokazuje pozycję Web (platforma + przeglądarka).
  - [ ] Przełącznik okresu (*Dziś / 7 dni / Ten miesiąc / Wszystkie*) poprawnie filtruje statystyki.

---

## 3. Wgrywanie z telefonu (Android APK) + telemetria modelu telefonu (Telefon + Biuro Web)

**Gdzie:** aplikacja **`pesamplac`** na telefonie → weryfikacja na `/dashboard/biuro`

- [ ] **Zaloguj się** na swoje konto w nowo zainstalowanym APK `pesamplac`.
- [ ] **Wyślij WZ lub Fakturę** (zrób zdjęcie przy normalnym zasięgu Wi-Fi lub LTE/5G).
- [ ] **Sprawdź Monitor zadań (Biuro Web):**
  - [ ] Zadanie pojawia się od razu po rejestracji `taskId` (zanim jeszcze skończy się OCR), a po chwili przechodzi w status **`Zakończone`** (lub **`Do sprawdzenia w Biurze`**).
  - [ ] W wierszu zadania widać **markę i model telefonu** oraz **typ sieci**, np. `Motorola moto g84 (CELLULAR)` lub `Samsung SM-... (WIFI)`.
- [ ] **Sprawdź modal „Kanał Android / Web” (Biuro Web):**
  - [ ] W zakładce **Wg osób** widać kierowcę/kierownika i jego główne urządzenie.
  - [ ] W zakładce **Wg telefonów i urządzeń** widać markę, model, wersję Androida i skuteczność za 1. razem.

---

## 4. Symulacja utkniętej przesyłki, Messengera Biura i zdalnego Pusha (Telefon + Biuro Web)

**Gdzie:** telefon (`pesamplac`) + Biuro Web (`/dashboard/biuro` i `/dashboard/akceptacje`)

- [ ] **Wywołaj błąd sieciowy:** zrób zdjęcie WZ na telefonie przy bardzo słabym sygnale lub włącz tryb samolotowy w trakcie wysyłki (po rejestracji `taskId`, gdy plik nie zdąży dotrzeć do chmury — albo bez zasięgu w ogóle, aby sprawdzić kolejkę offline).
- [ ] **Cisza przez pierwsze 15 min / < 3 błędów:** sprawdź, że zadanie wisi w **Monitorze zadań** jako `Ponawia w tle` / `Zarejestrowane`, ale **nie spamuje** jeszcze alarmem w Messengerze.
- [ ] **Eskalacja do Messengera Biura:** po 3 nieudanych próbach (lub po 15 minutach bez zakończenia) otwórz **`/dashboard/akceptacje`** → zakładka **`📲 Utknięte przesyłki`**.
  - [ ] Zadanie jest widoczne wraz z historią prób i informacją, czy plik jest **w chmurze** czy **tylko na telefonie**.
- [ ] **Zdalne ponowienie:**
  - [ ] Jeśli plik jest **tylko na telefonie**: kliknij **`Pobierz dane`** → po odzyskaniu zasięgu telefon dostaje cichy Push FCM (albo powiadomienie z akcją ponowienia) i wysyła zaległy dokument.
  - [ ] Jeśli plik zdążył trafić do Storage (**Plik w chmurze**): kliknij **`Ponów z chmury`** → serwer ponawia OCR bez angażowania kierowcy.
- [ ] **Brak duplikatów (idempotencja):** sprawdź, że po udanej powtórce w Centrum Dokumentów powstał **dokładnie jeden** dokument (nie ma duplikatu dla tego samego `taskId`).

---

## 5. Kreator budowy, stałe zasady i Pobieracz Danych + Skille JSON (Biuro Web)

**Gdzie:** `/dashboard/biuro` → Pulpit **`Budowy i Zasady`**

- [ ] **Klikalny kafelek `Zasady` na karcie budowy:** kliknij bezpośrednio w boks **`Zasady`** na dowolnej budowie (np. `MAGAZYN`) — otwiera się modal kreatora od razu na zakładce **Zasady i Audyt**.
- [ ] **Stała zasada zakupowa (0 zł przy skanowaniu):**
  - [ ] Wpisz np. *„Nie można kupować materiałów budowlanych”* i kliknij **Dodaj zasadę**.
  - [ ] Sprawdź podgląd przed zapisem: nazwy działów/kategorii wyświetlają się czytelnie (bez powtarzania `Inne / usługi › Nieprzypisane`).
  - [ ] Kliknij **Zatwierdź i zapisz** — zasada pojawia się na liście, można ją usunąć, a licznik `Zasady` na karcie budowy rośnie.
- [ ] **Pobieracz Danych + wielokrotny Skill JSON (na żądanie):**
  - [ ] W dolnej sekcji wpisz trudniejszą regułę audytu, zaznacz **„Zapisz jako wielokrotny skill JSON”** i kliknij **Sprawdź zasady**.
  - [ ] Zweryfikuj wynik audytu i pojawienie się zapisanego skilla na liście.
  - [ ] Kliknij **Uruchom** przy zapisanym skillu — audyt powinien wykonać się natychmiast (deterministycznie, bez ponownego budowania skilla przez AI), a na karcie budowy badge `Zasady` powinien odzwierciedlać łączną liczbę zasad + status ostatniego audytu.
- [ ] **Pozostałe zakładki kreatora:** sprawdź przypisanie kierownika w zakładce **Kierownik i Dane** oraz dodanie/akceptację aliasu w **Aliasy OCR**.

---

## 6. Lupa AI na skanie i zapisywane funkcje bez AI (Biuro Web)

**Gdzie:** `/dashboard/biuro` → Pulpit **`Dokumenty i Obieg`**

- [ ] **Uruchomienie Lupy AI:** otwórz podgląd oryginału dowolnej WZ/Faktury z podpisem lub pieczątką i kliknij **`Lupa AI`**.
- [ ] **Brak błędu 404:** użyj skrótu (np. *Fizyczne podpisy* lub *Pieczątka / odbiór*) albo wpisz własne polecenie i kliknij **Wykonaj**.
  - [ ] Nie pojawia się błąd `404 models/gemini-decision-1` (model pracuje na `gemini-3.5-flash` z fallbackiem `gemini-2.5-flash`).
- [ ] **Skala i margines wycięcia:** sprawdź, czy wycięty fragment podpisu/pieczątki ma zapas marginesu (nie jest przycięty po krawędziach nawet na zdjęciu zrobionym z bliska lub z daleka).
- [ ] **Zapisana funkcja / zakładka w Firestore:** zapisz wynik/zakładkę z Lupy, odśwież stronę (`F5`) i otwórz dokument ponownie — zakładki i zapisane funkcje powinny zostać wczytane z chmury i pozwalać na ponowne uruchomienie bez użycia AI.
