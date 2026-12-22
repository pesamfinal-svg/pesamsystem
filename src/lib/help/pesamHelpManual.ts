export type HelpVisualId =
  | 'ocr-upload-site'
  | 'lupa-template'
  | 'metadane-wzorzec'
  | 'budowy-aliasy'
  | 'obieg-podpisy'
  | 'nawigacja-pesam';

export interface HelpBiuroAction {
  workspace?: 'os' | 'upload' | 'sites';
  fiszka?: 'items' | 'math' | 'parties' | 'magnifier' | 'trace';
  closeModals?: boolean;
}

export interface HelpNavigationAction {
  label: string;
  route: string;
  biuroAction?: HelpBiuroAction;
}

export interface HelpStep {
  title: string;
  detail: string;
}

export interface HelpAssistantResponse {
  answer: string;
  steps: HelpStep[];
  visualId: HelpVisualId | null;
  actions: HelpNavigationAction[];
}

export interface HelpQuickTopic {
  id: string;
  label: string;
  question: string;
}

export const HELP_QUICK_TOPICS: HelpQuickTopic[] = [
  {
    id: 'site-missing',
    label: 'Nie rozpoznało budowy',
    question: 'Nie rozpoznało budowy na WZ (np. Komentarz: TC). Jak to naprawić i zapisać alias?',
  },
  {
    id: 'loupe-template',
    label: 'Jak używać Lupy AI?',
    question: 'Jak działa Lupa AI w modalu i w fiszce? Jak dopisać pole do wzorca?',
  },
  {
    id: 'metadata-json',
    label: 'Gdzie sprawdzić wzorzec?',
    question: 'Gdzie sprawdzić zapisany wzorzec dostawcy i reguły JSON dla flash-lite?',
  },
  {
    id: 'sites-aliases',
    label: 'Słownik budów i aliasy',
    question: 'Jak dodać nową budowę albo alias w słowniku budów?',
  },
  {
    id: 'approvals',
    label: 'Podpisy i obieg WZ',
    question: 'Jak działa podpisywanie dokumentów WZ i Centrum Akceptacji?',
  },
  {
    id: 'navigation',
    label: 'Mapa całego systemu',
    question: 'Jakie moduły ma system PESAM i gdzie co znajdę?',
  },
];

export const PESAM_HELP_SYSTEM_MANUAL = `
INSTRUKCJA OBSŁUGI SYSTEMU PESAM + QDŁATY OS

1. GŁÓWNE MODUŁY I ŚCIEŻKI (NAWIGACJA):
- /dashboard — Pulpit główny systemu magazynowego PESAM.
- /dashboard/biuro — QDŁATY OS i Biuro OCR (wgrywanie WZ/FV, Analizator Fiszek OCR, Lupa AI, Wzorce JSON, Budowy i Aliasy, Obieg i podpisy, Dokumenty i Baza).
- /dashboard/sites — Zarządzanie budowami w głównym panelu PESAM.
- /dashboard/shop — Sklep (Zamówienia materiałów na budowy).
- /voice-order — Zamówienia głosowe (dyktowanie zamówienia).
- /dashboard/estimator — Kosztorysant RMS (przetargi, kalkulacje, dokumenty kosztorysowe).
- /dashboard/protocols — Protokoły odbioru / resztek / rozliczeń.
- /dashboard/inventory — Katalog sprzętu i magazyn narzędzi.
- /dashboard/vehicles — Flota (pojazdy i raporty).
- /dashboard/akceptacje — Centrum Akceptacji (wnioski, WZ, wydatki, zamknięcia).
- /dashboard/closeouts — Rozliczenia projektów / zamknięcia budów.
- /dashboard/co2 — Ślad CO2 odpadów.
- /plac — Mobilna aplikacja dla placu/kierowców (meldunki, resztki, zamówienia, inwentaryzacja, protokoły, skan WZ).

2. ANALIZATOR FISZEK OCR (/dashboard/biuro → APP_UPLOAD):
Górny pasek:
- Tryb analizy: "Ekonomiczna (3.5-flash-lite + 4-hydrogen)" — szybka i tania dla znanych wzorców; "Precyzyjna (4-hydrogen Medium)" — głębsza analiza nowych/trudnych dokumentów.
- Lista rozwijana "Budowa: rozpoznaj auto" — pozwala ręcznie wskazać budowę PRZED wgraniem skanu (nie zmienia się po auto-dopasowaniu).
- Checkbox "Podpis fizyczny na skanie" — jeśli na papierze jest już podpis, nie wysyła prośby o podpis cyfrowy.
- "Wklej zrzut" — wkleja zrzut ekranu prosto ze schowka (Ctrl+V też działa).
- "Analizuj ponownie" — ponawia OCR na wgranym pliku.
- "Wgraj PDF / skan" — wybiera plik z dysku.

Baner dopasowania budowy (pojawia się BEZPOŚREDNIO nad fiszkami):
- Zielony baner = budowa dopasowana automatycznie (dokładna nazwa / zapisany alias / embedding).
- Żółty baner = wykryto trop (np. Komentarz: TC) i system pyta użytkownika. Kliknięcie potwierdzenia przypisuje budowę, zapisuje alias w Firestore ORAZ dopisuje regułę odczytu tego pola do wzorca dostawcy.
- Jeśli banera w ogóle nie ma = dokument nie miał jeszcze reguły pola budowy we wzorcu.

5 kolorowych fiszek dokumentu:
- Niebieska "Pozycje" (items) — edytowalna wirtualna tabela pozycji z przeliczaniem big.js na żywo.
- Zielona "Matematyka" (math) — kontrola spójności netto / VAT / brutto oraz stawek VAT (pieczęć SPÓJNY MATEMATYCZNIE).
- Pomarańczowa "Metadane" (parties) — sprzedawca, nabywca, klasyfikacja księgowa ERP, sekcja "PRZYPISANIE BUDOWY (EMBEDDINGI + ALIASYS)", lista "Dodatkowe pola z Lupy AI (N) — odczyt flash-lite" oraz przycisk "Zapisz wzorzec w Firestore".
- Fioletowa "Lupa AI" (magnifier) — zadawanie pytań do skanu, szybkie przyciski ("Podpis / pieczątka", "Komentarz / płatność"), a pod wynikiem sekcja "Co możesz zrobić z tym wynikiem:" z przyciskiem "+ Dopisz ... do wzorca".
- Szara "Przebieg AI" (trace) — czas i lista kroków wykonanych podczas ostatniej analizy (dla dokumentów otwartych później z archiwum pokazuje "Brak zapisanego przebiegu").

3. PEŁNY MODAL LUPY (Oryginał dokumentu → "Lupa / Modal"):
- Służy do oglądania skanu w powiększeniu (kółko myszy, przeciąganie, pełny ekran).
- Prawy panel ma 2 zakładki: "Lupa" i "Zakładki" (CUT).
- Po wyszukaniu pola (np. "Komentarz : TC") pod wycinkiem jest sekcja "Co możesz zrobić z tym wycinkiem:" z ujednoliconymi akcjami:
  * "+ Dopisz do wzorca (auto)" — zapisuje regułę we wzorcu dostawcy, żeby szybki flash-lite odczytywał to pole na kolejnych dokumentach.
  * "Przypisz budowę / alias" — otwiera wybór budowy, edytowalny alias (np. TC) i jednym kliknięciem przypisuje budowę do dokumentu, zapisuje alias w chmurze ORAZ dopisuje regułę do wzorca.
  * "Zapisz CUT" / "Aktualizuj CUT" — zapisuje wycinek jako darmową zakładkę CUT (0 zł AI).
  * Panel podpisu pracownika — wycinanie i uczenie wzoru podpisu.

4. JAK NAPRAWIĆ BRAK ROZPOZNANIA BUDOWY:
- Opcja A (najszybsza, dla nowego skanu): gdy pojawi się żółty baner nad fiszkami, potwierdź budowę i alias.
- Opcja B (dla istniejącego wzorca z 0 reguł Lupy AI):
  1. Otwórz dokument w Analizatorze Fiszek OCR.
  2. Użyj fiszki "Lupa AI" (lub pełnego modalu Lupy) i wyszukaj pole (np. "Komentarz / płatność").
  3. Kliknij "+ Dopisz do wzorca" albo "Przypisz budowę / alias" i wybierz budowę oraz wpisz alias (np. TC).
  4. Sprawdź w fiszce "Metadane", że liczba "Dodatkowe pola z Lupy AI" wzrosła z (0) na (1).
- Od tego momentu każdy kolejny skan od tego dostawcy na szybkim modelu flash-lite automatycznie odczyta to pole (również jeśli wzorzec ma 0 reguł budowy, system ma lekki fallback szukający dopisku budowy w polu Komentarz/Uwagi/Miejsce dostawy).

5. SŁOWNIK BUDÓW I ALIASÓW (/dashboard/biuro → APP_SITES):
- Pozwala dodawać nowe budowy, edytować nazwy, dodawać i usuwać aliasy (np. "TC", "Tuwima Centrala"), konfigurować reguły zakupowe oraz testować dopasowanie tekstu do budów.
- Zmiany zapisują się i scalają z chmurą Firestore (nie trzeba odświeżać strony między kolejnymi wgraniami).

6. PODPISY I OBIEG DOKUMENTÓW:
- W szufladzie dokumentu (DocumentDeskDrawer) widać status (np. "Oczekuje na podpis"), przycisk "Podpisz odbiór", zakładki "Obieg i decyzje", "Pozycje", "OCR i JSON".
- "Centrum Akceptacji" w górnym pasku PESAM zbiera wszystkie rzeczy oczekujące na decyzję.
- Przepisywanie budowy na dokumencie zapisuje ślad w Księdze Budowy (audit block SHA-256).

7. WAŻNE WSKAZÓWKI:
- Przycisk "Pomoc" (prawy dolny róg) jest dostępny zawsze — również na pełnym ekranie Lupy i w szufladzie dokumentu.
- Przyciski nawigacji z Asystenta Pomocy mogą od razu przenieść użytkownika na właściwą stronę, zamknąć modale i otworzyć konkretną fiszkę lub zakładkę w QDŁATY OS.
`;

export function buildFallbackHelpResponse(question: string): HelpAssistantResponse {
  const q = question.toLowerCase();

  if (/budow|alias|komentarz|\btc\b|nieprzypisan|nie rozpozn/.test(q)) {
    return {
      answer:
        'Aby system rozpoznawał budowę automatycznie (np. „TC” z pola Komentarz), potrzebuje dwóch rzeczy: aliasu w słowniku budów oraz reguły we wzorcu dostawcy, która mówi szybkiemu modelowi flash-lite, gdzie szukać tekstu.',
      steps: [
        {
          title: 'Otwórz dokument w fiszce Lupa AI',
          detail: 'Kliknij przycisk poniżej, aby zamknąć modale i przejść do fioletowej fiszki „Lupa AI”.',
        },
        {
          title: 'Wyszukaj pole z budową',
          detail: 'Kliknij szybki przycisk „Komentarz / płatność” albo wpisz np. „pole Komentarz z budową”.',
        },
        {
          title: 'Kliknij „+ Dopisz do wzorca” lub „Przypisz budowę / alias”',
          detail: 'Zapisze to alias (np. TC) w chmurze Firestore oraz regułę odczytu we wzorcu dostawcy.',
        },
        {
          title: 'Zweryfikuj w Metadanych',
          detail: 'Na pomarańczowej fiszce „Metadane” licznik „Dodatkowe pola z Lupy AI” powinien zmienić się z (0) na (1).',
        },
      ],
      visualId: 'lupa-template',
      actions: [
        {
          label: 'Otwórz fiszkę Lupa AI',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'upload', fiszka: 'magnifier', closeModals: true },
        },
        {
          label: 'Otwórz Słownik Budów',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'sites', closeModals: true },
        },
      ],
    };
  }

  if (/lup|cut|wycin|modal|zakładk/.test(q)) {
    return {
      answer:
        'Lupa AI działa teraz tak samo w pełnym modalu i w fiszce „Lupa AI”: po wyszukaniu fragmentu od razu pokazuje sekcję „Co możesz zrobić z tym wycinkiem/wynikiem”.',
      steps: [
        {
          title: 'Wpisz pytanie lub użyj szybkiego przycisku',
          detail: 'Np. „Komentarz / budowa”, „Fizyczne podpisy” lub „Pieczątka / odbiór”.',
        },
        {
          title: 'Wybierz akcję przy wyniku',
          detail: 'Kliknij „+ Dopisz do wzorca (auto)” dla flash-lite albo „Przypisz budowę / alias” dla przypisania budowy.',
        },
        {
          title: 'Opcjonalnie zapisz zakładkę CUT (0 zł AI)',
          detail: 'W pełnym modalu przycisk „Zapisz CUT” zapamięta współrzędne wycinka dla tego dostawcy.',
        },
      ],
      visualId: 'lupa-template',
      actions: [
        {
          label: 'Przejdź do fiszki Lupa AI',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'upload', fiszka: 'magnifier', closeModals: true },
        },
      ],
    };
  }

  if (/metadan|wzorzec|json|reguł|flash-lite/.test(q)) {
    return {
      answer:
        'Zapisany wzorzec dostawcy, klasyfikację ERP oraz listę reguł z Lupy AI sprawdzisz na pomarańczowej fiszce „Metadane”.',
      steps: [
        {
          title: 'Otwórz Analizator Fiszek OCR',
          detail: 'Upewnij się, że masz otwarty właściwy dokument dostawcy.',
        },
        {
          title: 'Przejdź na fiszkę „Metadane”',
          detail: 'Zobaczysz tam przypisaną budowę, sekcję „Dodatkowe pola z Lupy AI (N)” oraz JSON wzorca.',
        },
        {
          title: 'Zapisz zmiany w Firestore',
          detail: 'W razie ręcznej edycji kliknij „Zapisz wzorzec w Firestore”.',
        },
      ],
      visualId: 'metadane-wzorzec',
      actions: [
        {
          label: 'Otwórz fiszkę Metadane',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'upload', fiszka: 'parties', closeModals: true },
        },
      ],
    };
  }

  if (/słownik|slownik|nowa budow|lista budow/.test(q)) {
    return {
      answer:
        'Budowami i ich aliasami (skrótami z WZ i faktur, np. „TC”) zarządzasz w zakładce „Budowy i Aliasy” wewnątrz QDŁATY OS lub w module Budowy.',
      steps: [
        {
          title: 'Otwórz Słownik Budów',
          detail: 'Kliknij przycisk poniżej, aby przejść do listy budów i aliasów.',
        },
        {
          title: 'Dodaj alias lub nową budowę',
          detail: 'Wpisz dokładny skrót z wydruku (np. TC) — nie trzeba odświeżać strony po zapisie.',
        },
        {
          title: 'Przetestuj dopasowanie',
          detail: 'Możesz wpisać dowolny tekst ze skanu, aby sprawdzić którą budowę rozpozna system.',
        },
      ],
      visualId: 'budowy-aliasy',
      actions: [
        {
          label: 'Otwórz Budowy i Aliasy',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'sites', closeModals: true },
        },
        {
          label: 'Moduł Budowy (PESAM)',
          route: '/dashboard/sites',
        },
      ],
    };
  }

  if (/podpis|akcept|obieg|szuflad|zatwierd/.test(q)) {
    return {
      answer:
        'Podpisywanie odbioru i obieg dokumentów obsługujesz w szufladzie dokumentu oraz w górnym Centrum Akceptacji.',
      steps: [
        {
          title: 'Sprawdź status w szufladzie dokumentu',
          detail: 'Kliknij dokument w pulpicie Dokumenty i Obieg, aby zobaczyć zakładki „Obieg i decyzje”, „Pozycje” i „OCR i JSON”.',
        },
        {
          title: 'Zatwierdź odbiór lub podpis',
          detail: 'Użyj przycisku „Podpisz odbiór” albo zaznacz „Podpis fizyczny na skanie” przy wgrywaniu.',
        },
        {
          title: 'Otwórz Centrum Akceptacji',
          detail: 'Tam zbierają się wszystkie oczekujące akceptacje z całego systemu.',
        },
      ],
      visualId: 'obieg-podpisy',
      actions: [
        {
          label: 'Otwórz Centrum Akceptacji',
          route: '/dashboard/akceptacje',
        },
        {
          label: 'Otwórz pulpit QDŁATY OS',
          route: '/dashboard/biuro',
          biuroAction: { workspace: 'os', closeModals: true },
        },
      ],
    };
  }

  return {
    answer:
      'Jestem Asystentem Pomocy PESAM. Wskaż, czego potrzebujesz, a wytłumaczę krok po kroku i przeniosę Cię od razu we właściwe miejsce w systemie.',
    steps: [
      {
        title: 'Wgrywanie i OCR dokumentów',
        detail: 'W „Biuro / QDŁATY OS” wgrasz WZ lub fakturę, sprawdzisz pozycje i dopasujesz budowę.',
      },
      {
        title: 'Lupa AI i wzorce JSON',
        detail: 'Z Lupy AI (zarówno w fiszce jak i pełnym modalu) dopiszesz dowolne pole do wzorca dostawcy.',
      },
      {
        title: 'Moduły magazynowe PESAM',
        detail: 'Z lewego menu otworzysz Sklep, Kosztorysant RMS, Protokoły, Katalog Sprzętu, Flotę i Centrum Akceptacji.',
      },
    ],
    visualId: 'nawigacja-pesam',
    actions: [
      {
        label: 'Przejdź do QDŁATY OS (Biuro)',
        route: '/dashboard/biuro',
        biuroAction: { workspace: 'os', closeModals: true },
      },
      {
        label: 'Przejdź na Pulpit główny',
        route: '/dashboard',
      },
    ],
  };
}
