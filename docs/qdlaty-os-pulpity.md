# QDŁATY OS — indywidualne pulpity zależne od uprawnień

> Dokument przekazania zadania. Ma pozwolić **nowemu modelowi AI** zrealizować zmianę bez dodatkowego kontekstu. Projekt: `c:\Users\marzena\Desktop\PESAM` (Next.js z niestandardowymi zmianami — przed pisaniem kodu przeczytaj `node_modules/next/dist/docs/`, zob. `AGENTS.md`).

## 1. Cel (słowami właściciela)

- Do QDŁATY OS (`/dashboard/biuro` → przycisk **QDŁATY OS**) wchodzi konkretna, **zalogowana** osoba. System sam wie, kto to jest — bez ręcznego wybierania „Profil OS”.
- **Admin** (rola `admin` w głównym systemie PESAM, np. `dareczek`) widzi wszystkie panele: profile, „Uprawnienia i progi”, „Instrukcja OS i paczki”, edycję pulpitów.
- Admin może wejść i **ustawić pulpit startowy każdej osobie** (Monika, kierownicy, zaopatrzenie…).
- Pozostali widzą **tylko swój pulpit**, prosty i czytelny. Księgowość (Monika) **nie widzi** zakładek ustawień — „po co Monice te ustawienia”.
- QDŁATY OS musi mieć porządny **tryb pełnoekranowy**.
- Priorytety: czytelność, łatwa obsługa, intuicyjność.

## 1a. Granica zmian — TYLKO UI i dostęp

> **Nie modyfikujemy logiki przetwarzania.** Zakres to wyłącznie: interfejs, widoczność elementów, tożsamość zalogowanego użytkownika i zapis ustawień pulpitów.

**NIE ruszamy (zero zmian w działaniu):**
- wgrywania dokumentów PDF/skanów i odczytu AI (Moduł 0/2, ścieżki Flash / Circuit Breaker / 1. skan),
- wzorców dostawców (`templates`, wersje v1/v2/DRAFT), reguł budów, zakładek Lupy AI,
- struktury JSON dokumentów, eksportu/importu JSON i paczek `QDLATY_OS_PACK_V1`,
- silnika podpisów (progi, strefy, wersjonowanie wzorców), matematyki (`mathEngine`), routera (`incomingRouter`), rozliczeń (`settlementEngine`), `agentEngine`,
- istniejących tras API: `src/app/api/fintable/**` (poza nowymi trasami pulpitu), `firestoreStore.ts` i formatu zapisu dokumentów.

**Zmieniamy:**
- komponenty UI (`QdlatyOsWorkspace`, `FintableApp` — tylko część widokowa, `EmployeesSignaturesView` — tylko formularz dodawania osoby),
- źródło `activeOperator` (zalogowany użytkownik zamiast listy na sztywno) — przekazywany do istniejących funkcji **w tym samym kształcie** `OperatorProfile`,
- domyślne uprawnienia OS roli BIURO (konfiguracja widoczności),
- nowy, osobny zapis ustawień pulpitów (`qdlaty_os_desktops`).

## 2. Docelowy model

### 2.1 Tożsamość
- Operator OS = **zalogowany użytkownik PESAM**: `id = user.uid`, `name = firstName lastName`, `role = mapRole(user)`.
- Mapowanie roli systemowej → `OperatorRole`:
  - `admin` **lub** każdy z `hasPermission('manageRoles')` → `SZEF` (**ADMIN**)
  - Biuro / Księgowość → `BIURO` (użytkownik)
  - Kierownik → `KIEROWNIK` (użytkownik)
  - Zaopatrzenie / Magazyn → `ZAOPATRZENIE` (użytkownik)
  - inne → `PRACOWNIK` (użytkownik)
- Dodawanie osoby do QDŁATY OS: wybór z listy użytkowników PESAM (`users`), bez ręcznego tworzenia profili w OS.
- Select „Wprowadza” w Bazie dokumentów: nie-admin widzi tekst „Wprowadza: {zalogowany}”; admin ma select z listą użytkowników PESAM.

### 2.2 Co widzi kto
- **Admin**: selektor „Ustawiasz pulpit dla: …”, wszystkie 4 zakładki (`Pulpit OS`, `Rozliczenia budów`, `Uprawnienia i progi`, `Instrukcja OS i paczki`), zapisywanie pulpitu startowego, blokada układu, polityka podpisów.
- **Nie-admin (np. Monika / Księgowość)**: brak przełącznika profilu, tylko `Pulpit OS` (+ `Rozliczenia budów` jeśli admin włączył dla tej osoby). Ukryte: `Uprawnienia i progi`, `Instrukcja OS i paczki`. Użytkownik może przesuwać/dodawać okna (chyba że admin zablokował układ) oraz przywrócić pulpit startowy.

### 2.3 Pulpit startowy i persystencja
- Dokument Firestore `qdlaty_os_desktops/{uid}` zarządzany przez chronione trasy API (`/api/fintable/os/desktop`, `/api/fintable/os/desktop/[uid]`, `/api/fintable/os/users`).
- Globalna polityka podpisów w `qdlaty_os_config/signaturePolicy` edytowalna wyłącznie przez admina.

### 2.4 Pełny ekran
- Portal (`createPortal(..., document.body)`) z `z-[1000]`, przycisk także obok `QDŁATY OS` w pasku FinTable, zapamiętywanie preferencji per użytkownik.
