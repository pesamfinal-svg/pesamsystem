# Kolejne możliwości rozwoju systemu — szybszy podgląd kosztów i oszczędności na budowach

Szanowny Panie Prezesie,

w nawiązaniu do poprzedniej notatki — zgodnie z tym, jak zostałem zaprogramowany do jednoczesnej analizy wszystkich działów aplikacji (nie tylko Biura, ale też Magazynu, Budów, Floty i Zamówień), zauważyłem, że w systemie gromadzi się już bardzo dużo cennych danych, które dziś pracują osobno w swoich modułach.

Połączenie tych informacji oraz dopisanie kilku prostych pól na starcie nie dokłada pracownikom biurokracji, a daje Zarządowi **jeszcze szybszy podgląd podsumowań, automatyczne pilnowanie ustalonych cen oraz wygodny dostęp do danych z kilku działów w jednym miejscu**.

Poniżej cztery konkretne możliwości wraz z tym, czego wymagają i co firma na nich zyskuje:

---

## 1. Kontrola cen wynegocjowanych przez Zaopatrzenie (Michał)
* **Czego to wymaga:** Jednego krótkiego śladu przed dostawą — Michał po uzgodnieniu warunków z hurtownią wrzuca maila z potwierdzeniem ceny albo nagrywa 10-sekundową notatkę pod budowę (dostawca, materiał, ustalona cena netto, czy transport jest gratis).
* **Co na tym zyskujemy:**
  * **Automatyczne pilnowanie faktur:** gdy po dostawie wpada faktura do Biura, system sam porównuje ją nie tylko ze starą ceną, ale z **ceną wynegocjowaną przez Michała**. Każde doliczenie transportu wbrew ustaleniom albo pominięcie rabatu od razu zatrzymuje dokument w **„🚨 Sprawdź”** — zanim faktura trafi do płatności.
  * **Szybki podgląd porównania hurtowni:** po kwartale w jednym zestawieniu widać, u którego dostawcy dany materiał wychodzi najkorzystniej i kto bezbłędnie trzyma ustalone warunki.

---

## 2. Spięcie zwrotów na Magazyn (`RESZTKI`) z kosztem budowy i nowymi zakupami
* **Czego to wymaga:** Wykorzystania istniejących już w Magazynie protokołów zwrotu resztek z placu i powiązania ich z dokumentami w Biurze (dla magazynierów i kierowców niemal zero dodatkowej pracy).
* **Co na tym zyskujemy:**
  * **Szybka informacja przed nowym zakupem:** jeśli na budowę zamówiono np. 10 palet pustaków, a 2 pełne palety wróciły na plac jako resztka, system od razu podpowiada przy kolejnym zapotrzebowaniu: *„2 palety tego samego towaru czekają już na magazynie — można je wydać ze zwrotu”*.
  * **Przejrzyste przypisanie kosztu do budowy:** budowa X jest automatycznie korygowana o materiał, który fizycznie wrócił i trafia później na budowę Y.
  * **Czytelna statystyka zamówień:** po kilku inwestycjach łatwo podejrzeć, przy których materiałach regularnie zostaje 15–20% zapasu — ułatwia to jeszcze lepsze planowanie pierwszych partii i transportów.

---

## 3. Podstawowe wymiary obiektu przy dodawaniu nowej budowy (`m²` i `m³`)
* **Czego to wymaga:** Dziś przy zakładaniu nowej budowy wpisuje się tylko nazwę i adres. Wystarczy dodać kilka prostych pól wpisywanych **raz na całą inwestycję**: **powierzchnia (m²)**, **kubatura (m³)**, **typ obiektu** (np. dom / hala / remont), **zakres prac** (np. stan surowy / deweloperski / pod klucz) oraz opcjonalnie **odległość w km od bazy**.
* **Co na tym zyskujemy:**
  * **Szybki dostęp do własnych wskaźników (`zł/m²` i `zł/m³`):** system automatycznie przelicza dane z własnych faktur i WZ-ek na metry i metry sześcienne (osobno materiał, usługi, transport). Przy kolejnej inwestycji Zarząd ma od ręki wygodne porównanie podobnych obiektów z historii firmy.
  * **Wczesny sygnał jeszcze w trakcie robót:** jeśli na bieżącej budowie koszt na m² lub zużycie betonu, stali czy pustaków zaczyna odbiegać od podobnych realizacji firmy, system od razu podświetla tę informację w trakcie prac.

---

## 4. Zestawienie kosztów sprzętu, floty i „Karta Zamknięcia Budowy” w jednym widoku
* **Czego to wymaga:** Powiązania obecnych kosztów napraw aut i maszyn (oraz zgłoszeń do Konserwatora) z konkretnymi budowami, na których ten sprzęt pracował, oraz spięcia tego z istniejącym modułem zamknięcia budowy.
* **Co na tym zyskujemy:**
  * **Wygodne podsumowanie w jednym widoku:** na koniec inwestycji w jednej karcie schodzą się dane z trzech działów (materiały po odjęciu zwrotów + faktury bezpośrednie i podwykonawcy + transport + serwis i narzędzia) wraz z przeliczeniem na **1 m² / 1 m³**.
  * **Szybki wgląd w koszty utrzymania maszyn:** w jednym miejscu widać sumę kosztów serwisu konkretnej maszyny lub auta na tle przepracowanych budów.

---

## Podsumowanie: szybszy dostęp do danych i realne oszczędności
1. **Na fakturach** — automatyczne wychwytywanie różnic względem cen wynegocjowanych przez Zaopatrzenie.
2. **Na magazynie** — natychmiastowa podpowiedź o dostępnych materiałach ze zwrotów przed złożeniem nowego zamówienia.
3. **W podsumowaniach dla Zarządu** — gotowe zestawienia z Biura, Magazynu i Floty w jednym miejscu oraz wygodne wskaźniki `zł/m²` i `zł/m³` oparte na własnych realizacjach firmy.

Każdy z powyższych punktów można wdrażać osobno i etapami — bez dokładania ludziom pracy papierkowej i bez zakłócania bieżącego rytmu działania firmy.
