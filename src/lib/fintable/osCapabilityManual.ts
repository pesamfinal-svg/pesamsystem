import type {
  OsUiBlockSpec,
  OsUiBlockType,
  QdlatyOsJsonPack,
  SignaturePolicyConfig,
  VisualCommandBookmark,
  WorkspaceFunction,
  WorkspaceFunctionKind,
  WorkspaceFunctionSpec,
  WorkspaceSystemActionType,
} from './types';

/**
 * Single Source of Truth — "Instrukcja obsługi QDŁATY OS"
 *
 * Used by BOTH:
 * 1) The Server-Side AI Router / Function Builder (`/api/os/build-function`) so Gemini knows
 *    EXACTLY which tools, JSON fields, UI blocks, and existing bookmarks exist in QDŁATY OS,
 *    never invents broken UI, reuses existing bookmarks first, asks clarifying questions when
 *    presentation format is open, and honestly reports missing capabilities.
 * 2) The Client-Side Generative UI Renderer & "Instrukcja OS" drawer so users can inspect
 *    every available tool & UI block and import/export declarative `.qdlaty.json` packs.
 */

export const DEFAULT_SIGNATURE_POLICY: SignaturePolicyConfig = {
  autoApproveThreshold: 0.9,
  reviewMinThreshold: 0.72,
  autoAddApprovedAsNewVersion: true,
};

export interface OsManualToolEntry {
  kind: WorkspaceFunctionKind;
  title: string;
  description: string;
  jsonFieldsRead: string[];
  supportedFilters: string[];
  defaultUiBlocks: OsUiBlockType[];
  examplePrompts: string[];
}

export interface OsManualUiBlockEntry {
  type: OsUiBlockType;
  title: string;
  description: string;
  bestFor: string[];
  interactiveControls: string[];
}

export interface OsManualActionEntry {
  actionType: WorkspaceSystemActionType;
  title: string;
  description: string;
  payloadFields: string[];
}

export const OS_MANUAL_TOOLS: OsManualToolEntry[] = [
  {
    kind: 'SEARCH_ITEMS',
    title: 'Wyszukiwarka pozycji i materiałów',
    description:
      'Przeszukuje każdy wiersz tabeli pozycji na dokumentach (nazwa, GTIN, kod, kategoria, ilość, cena netto/brutto).',
    jsonFieldsRead: [
      'tabelaPozycji[].zWydruku.*',
      'tabelaPozycji[].wirtualneWyliczone.*',
      'tabelaPozycji[].klasyfikacja.categoryId',
      'dokument.typ',
      'dostawca.nazwa',
      'polaDodatkowe.przypisanaBudowa',
    ],
    supportedFilters: [
      'keywords[]',
      'docTypes[]',
      'siteQuery',
      'supplierQuery',
      'categoryPrefix',
      'minGross',
      'maxGross',
      'limit',
    ],
    defaultUiBlocks: ['KPI_STRIP', 'DATA_TABLE'],
    examplePrompts: [
      'Pokaż dokumenty zawierające worki na śmieci',
      'Wyszukaj w WZ styropian powyżej 100 zł',
      'Gdzie kupiliśmy kołki lub wkręty?',
    ],
  },
  {
    kind: 'SEARCH_DOCUMENTS',
    title: 'Wyszukiwarka i filtr dokumentów',
    description:
      'Filtruje dokumenty WZ, FV, paragony i korekty według dostawcy, budowy, statusu podpisu, korekty księgowej, alertów i kwot.',
    jsonFieldsRead: [
      'dokument.typ / numer / dataWystawienia',
      'dostawca.nazwa / nip',
      'podsumowanie.razemNetto / razemBrutto',
      'obiegPodpisow.status',
      'obiegKorekty.status',
      'stanRozliczenia.status',
      'weryfikacjaPodpisuFizycznego.*',
      'fizycznePodpisy[]',
      'kontrolaZasadBudowy.maNaruszenia',
      'audytMatematyczny.status',
      'polaDodatkowe.przypisanaBudowa',
    ],
    supportedFilters: [
      'keywords[]',
      'docTypes[]',
      'siteQuery',
      'supplierQuery',
      'dateFrom',
      'dateTo',
      'relativeDateRange (TODAY | LAST_7_DAYS | LAST_30_DAYS | THIS_MONTH | LAST_MONTH | THIS_YEAR)',
      'settlementStatus (ALL | OTWARTA | CZESCIOWO_ROZLICZONA | ROZLICZONA)',
      'approvalStatus',
      'physicalSignatureStatus',
      'signerQuery',
      'onlyWithAlerts',
      'onlyMathErrors',
      'minGross',
      'maxGross',
      'customPredicates[]',
      'groupBy (NONE | SITE | SUPPLIER | CATEGORY | MONTH | WEEK | DAY | DOC_TYPE | SETTLEMENT_STATUS | SIGNATURE_STATUS)',
      'sortBy / sortDir',
      'runtimeParams[] (żywe filtry na górze okna)',
      'visionInspectionPrompt (opcjonalne prześwietlenie skanów na kliknięcie)',
      'limit',
    ],
    defaultUiBlocks: ['PARAM_BAR', 'KPI_STRIP', 'DATA_TABLE', 'EXPORT_BAR'],
    examplePrompts: [
      'Pokaż niepodpisane WZ na budowę MAGAZYN',
      'Dokumenty z alertami zasad budowy',
      'Faktury powyżej 1000 zł',
    ],
  },
  {
    kind: 'SEARCH_SIGNATURES',
    title: 'Wyszukiwarka i weryfikacja podpisów fizycznych',
    description:
      'Przeszukuje JSON-y dokumentów po polu fizycznePodpisy[] i weryfikacjaPodpisuFizycznego: imię podpisującego (np. Wacek), zakres pewności (score 0..1), status zatwierdzenia oraz wersja wzorca.',
    jsonFieldsRead: [
      'weryfikacjaPodpisuFizycznego.pracownikNazwa / pracownikId / score / status / wzorzecWersja / overlaySvg',
      'fizycznePodpisy[]',
      'dokument.typ / numer / dataWystawienia',
      'dostawca.nazwa',
    ],
    supportedFilters: [
      'signerQuery',
      'physicalSignatureStatus',
      'minSignatureScore',
      'maxSignatureScore',
      'docTypes[]',
      'siteQuery',
      'supplierQuery',
      'limit',
    ],
    defaultUiBlocks: ['KPI_STRIP', 'DECISION_QUEUE', 'CUTOUT_GALLERY', 'DATA_TABLE'],
    examplePrompts: [
      'Wyszukaj dokumenty z fizycznym podpisem Wacka',
      'Pokaż podpisy z pewnością między 0.72 a 0.90 do zatwierdzenia Tak/Nie',
      'Lista dokumentów z odręcznie potwierdzonym podpisem',
    ],
  },
  {
    kind: 'SITE_SUMMARY',
    title: 'Zestawienie i ranking budów',
    description:
      'Agreguje sumy netto/brutto, liczbę dokumentów, brakujące podpisy i alerty w podziale na każdą budowę.',
    jsonFieldsRead: [
      'polaDodatkowe.przypisanaBudowa',
      'podsumowanie.razemNetto / razemBrutto',
      'obiegPodpisow.status',
      'kontrolaZasadBudowy.naruszenia',
    ],
    supportedFilters: ['docTypes[]', 'siteQuery', 'supplierQuery', 'onlyWithAlerts', 'limit'],
    defaultUiBlocks: ['KPI_STRIP', 'CHART_RANKING', 'DATA_TABLE'],
    examplePrompts: [
      'Ranking wydatków na budowach (wykres)',
      'Ile wydaliśmy na budowę MAGAZYN?',
    ],
  },
  {
    kind: 'SUPPLIER_SUMMARY',
    title: 'Zestawienie i ranking dostawców',
    description:
      'Grupuje wydatki netto/brutto i liczbę dokumentów według dostawców / hurtowni (NIP).',
    jsonFieldsRead: ['dostawca.nazwa / nip', 'podsumowanie.razemNetto / razemBrutto'],
    supportedFilters: ['docTypes[]', 'siteQuery', 'supplierQuery', 'limit'],
    defaultUiBlocks: ['KPI_STRIP', 'CHART_BAR', 'DATA_TABLE'],
    examplePrompts: [
      'Ranking hurtowni według wydatków brutto',
      'Wykres wydatków u dostawców',
    ],
  },
  {
    kind: 'CATEGORY_SUMMARY',
    title: 'Ranking materiałów i kategorii zakupowych',
    description:
      'Grupuje pozycje z dokumentów według kategorii lub nazw materiałów i liczy łączną kwotę netto/brutto oraz liczbę zakupów.',
    jsonFieldsRead: [
      'tabelaPozycji[].klasyfikacja.categoryId',
      'tabelaPozycji[].zWydruku.*',
      'tabelaPozycji[].wirtualneWyliczone.*',
    ],
    supportedFilters: [
      'keywords[]',
      'docTypes[]',
      'siteQuery',
      'supplierQuery',
      'categoryPrefix',
      'limit',
    ],
    defaultUiBlocks: ['KPI_STRIP', 'CHART_RANKING', 'DATA_TABLE'],
    examplePrompts: [
      'Ranking wydatków na materiały (wykres)',
      'Wykres kołowy kategorii zakupów',
      'Ranking wydatków na worki na śmieci',
    ],
  },
  {
    kind: 'SYSTEM_ACTION',
    title: 'Akcja systemowa QDŁATY OS',
    description:
      'Wykonuje akcję bez wychodzenia z QDŁATY OS: wgranie dokumentu, dodanie pracownika, otwarcie skanu/Lupy, zmiana progu podpisów lub eksport paczki JSON.',
    jsonFieldsRead: ['employees[]', 'incomingDocuments[]', 'signaturePolicy'],
    supportedFilters: ['actionType', 'actionPayload'],
    defaultUiBlocks: ['ACTION_BAR'],
    examplePrompts: [
      'Wgraj nowy dokument',
      'Dodaj pracownika Wacek, kierownik, tel 600111222',
      'Ustaw próg automatycznego podpisu na 0.90',
    ],
  },
];

export const OS_MANUAL_UI_BLOCKS: OsManualUiBlockEntry[] = [
  {
    type: 'KPI_STRIP',
    title: 'Pasek wskaźników KPI',
    description: 'Zwięzłe podsumowanie liczbowe (liczba wyników, suma Netto, suma Brutto).',
    bestFor: ['Każdy widok analityczny i raportowy'],
    interactiveControls: [],
  },
  {
    type: 'DATA_TABLE',
    title: 'Interaktywna tabela danych (TanStack Table)',
    description:
      'Sortowalna i przeszukiwalna tabela wierszy (dokumentów, pozycji, podsumowań lub podpisów) z przyciskami Otwórz kartkę i fiszki / Skan.',
    bestFor: ['Szczegółowe listy dokumentów', 'Porównywanie cen pozycji', 'Przeglądanie wyników wyszukiwania'],
    interactiveControls: ['Sortowanie kolumn', 'Filtr tekstowy', 'Otwórz kartkę i fiszki', 'Podgląd skanu / Lupy'],
  },
  {
    type: 'CHART_RANKING',
    title: 'Wykres rankingowy poziomy (Recharts)',
    description: 'Poziomy wykres słupkowy od najwyższej kwoty/liczby w dół.',
    bestFor: ['Rankingi budów', 'Rankingi dostawców', 'Rankingi materiałów i kategorii'],
    interactiveControls: ['Interaktywny tooltip z dokładną kwotą PLN'],
  },
  {
    type: 'CHART_BAR',
    title: 'Wykres kolumnowy (Recharts)',
    description: 'Pionowy wykres słupkowy porównujący wartości Netto i Brutto.',
    bestFor: ['Porównanie netto vs brutto między kategoriami, dostawcami lub dokumentami'],
    interactiveControls: ['Tooltip z rozbiciem Netto / Brutto'],
  },
  {
    type: 'CHART_PIE',
    title: 'Wykres udziałów / kołowy (Recharts)',
    description: 'Pokazuje strukturę procentową kosztów (udział budów, dostawców lub kategorii).',
    bestFor: ['Struktura wydatków procentowo', 'Podział kosztów'],
    interactiveControls: ['Tooltip procentowy i kwotowy'],
  },
  {
    type: 'CHART_LINE',
    title: 'Wykres trendu w czasie (Recharts)',
    description: 'Liniowy wykres wydatków w kolejnych datach lub miesiącach/tygodniach wystawienia dokumentów.',
    bestFor: ['Trend wydatków w czasie', 'Dynamika zakupów'],
    interactiveControls: ['Tooltip daty i kwoty'],
  },
  {
    type: 'CHART_STACKED_BAR',
    title: 'Wykres skumulowany (Recharts)',
    description: 'Pokazuje wydatki w podziale skumulowanym (np. Podpisane vs Niepodpisane lub Rozliczone vs Otwarte).',
    bestFor: ['Porównanie statusów podpisu lub rozliczenia w czasie / per budowa'],
    interactiveControls: ['Tooltip z rozbiciem segmentów'],
  },
  {
    type: 'PIVOT_MATRIX',
    title: 'Tabela krzyżowa / Macierz (0 PLN)',
    description: 'Macierz krzyżowa porównująca wymiary (np. Budowy × Kategorie lub Dostawcy × Miesiące).',
    bestFor: ['Zestawienia wielowymiarowe', 'Koszty budów w podziale na miesiące lub kategorie'],
    interactiveControls: ['Podgląd sum wierszy i kolumn'],
  },
  {
    type: 'PARAM_BAR',
    title: 'Pasek żywych filtrów (0 PLN)',
    description:
      'Interaktywne filtry na górze okna funkcji (Budowa, Dostawca, Typ dok., Okres dat, Kwota od–do, Status podpisu/rozliczenia), przeliczane lokalnie bez AI.',
    bestFor: ['Szybkie wyszukiwarki', 'Zapisane skróty na pulpicie używane codziennie dla różnych budów'],
    interactiveControls: ['Zmiana budowy', 'Zmiana daty', 'Kwota od–do', 'Wyczyść filtry'],
  },
  {
    type: 'AUDIT_CARDS',
    title: 'Karty audytu i prześwietlenia skanów',
    description:
      'Karty dokumentów do kontroli z podglądem statusu podpisu/rozliczenia, przyciskami szybkich akcji oraz opcjonalnym przyciskiem prześwietlenia skanów Vision AI na żądanie użytkownika.',
    bestFor: ['Prześwietlanie WZ bez podpisu', 'Kontrola wyjątków powyżej progu kwotowego'],
    interactiveControls: ['Otwórz skan', 'Otwórz fiszki', 'Podpisz odbiór', 'Do korekty', 'Prześwietl skany (na żądanie)'],
  },
  {
    type: 'EXPORT_BAR',
    title: 'Eksport wyników do CSV / Excel (0 PLN)',
    description: 'Jedno kliknięcie eksportuje aktualnie wyfiltrowaną tabelę do pliku CSV kompatybilnego z polskim Excelem.',
    bestFor: ['Raporty do księgowości', 'Zestawienia dla szefa'],
    interactiveControls: ['Pobierz CSV (Excel)'],
  },
  {
    type: 'DECISION_QUEUE',
    title: 'Karty decyzyjne Tak / Nie',
    description:
      'Kolejka decyzji z przyciskami Tak / Nie (np. zatwierdzanie fizycznych podpisów z nałożeniem wektorowym SVG i dopisywaniem nowej wersji v2/v3, albo zatwierdzanie korekt księgowych).',
    bestFor: ['Zatwierdzanie podpisów w strefie niepewności (np. 0.72–0.90)', 'Obieg korekt księgowych'],
    interactiveControls: ['Guzik TAK (zatwierdź + zapisz wersję)', 'Guzik NIE (odrzuć / wybierz innego pracownika)', 'Wybór pracownika z listy'],
  },
  {
    type: 'CHOICE_PICKER',
    title: 'Pole wyboru i przełącznik widoku',
    description:
      'Pozwala przełączać prezentację danych między tabelą, wykresem, galerią wycinków lub filtrem statusu bez ponownego wywołania AI.',
    bestFor: ['Widoki z wieloma sposobami przeglądania danych'],
    interactiveControls: ['Przyciski wyboru opcji (segmented / radio)'],
  },
  {
    type: 'CUTOUT_GALLERY',
    title: 'Galeria wycinków i wektorów podpisów',
    description:
      'Karty z podglądem wektorowego nałożenia podpisu (czarny + czerwony), pewnością score, numerem wersji wzorca i szybkim skokiem do skanu.',
    bestFor: ['Przegląd fizycznych podpisów pracownika (np. wszystkie podpisy Wacka)'],
    interactiveControls: ['Podgląd wektora SVG', 'Otwórz skan', 'Otwórz kartkę i fiszki'],
  },
  {
    type: 'ACTION_BAR',
    title: 'Pasek akcji systemowych',
    description: 'Przyciski uruchamiające bezpośrednio operacje systemu QDŁATY OS.',
    bestFor: ['Szybkie akcje (wgraj dokument, dodaj pracownika, zmień próg podpisów, eksportuj paczkę JSON)'],
    interactiveControls: ['Przyciski wykonania akcji'],
  },
];

export const OS_MANUAL_ACTIONS: OsManualActionEntry[] = [
  {
    actionType: 'UPLOAD_DOCUMENT',
    title: 'Wgraj nowy dokument',
    description: 'Otwiera okno wyboru PDF / zdjęcia do ekstrakcji AI.',
    payloadFields: [],
  },
  {
    actionType: 'ADD_EMPLOYEE',
    title: 'Dodaj pracownika do kartoteki',
    description: 'Dodaje pracownika/kierownika/osobę z biura bez wychodzenia z QDŁATY OS.',
    payloadFields: ['employeeName', 'employeeRole', 'employeePhone', 'employeeDevice'],
  },
  {
    actionType: 'OPEN_SCAN',
    title: 'Otwórz podgląd skanu i Lupy AI',
    description: 'Otwiera pełnoekranowy podgląd oryginału dla wskazanego dokumentu.',
    payloadFields: ['documentQuery'],
  },
  {
    actionType: 'CONFIGURE_SIGNATURE_POLICY',
    title: 'Zmień progi weryfikacji podpisów',
    description: 'Aktualizuje próg automatycznego dopasowania (np. 0.90) i strefę pytań Tak/Nie.',
    payloadFields: ['autoApproveThreshold', 'reviewMinThreshold'],
  },
  {
    actionType: 'OPEN_EMPLOYEES',
    title: 'Otwórz kartotekę pracowników i podpisów',
    description: 'Przechodzi do listy pracowników oraz wielowersyjnych wzorów podpisów SVG.',
    payloadFields: [],
  },
  {
    actionType: 'OPEN_SITES',
    title: 'Otwórz słownik budów i zasad',
    description: 'Przechodzi do zarządzania budowami i wytycznymi zakupowymi.',
    payloadFields: [],
  },
  {
    actionType: 'OPEN_DATABASE',
    title: 'Otwórz Bazę dokumentów',
    description: 'Przechodzi do pełnego rejestru dokumentów.',
    payloadFields: [],
  },
  {
    actionType: 'EXPORT_JSON_PACK',
    title: 'Eksportuj paczkę funkcji JSON',
    description: 'Zapisuje zestaw funkcji, zakładek i widgetów jako plik .qdlaty.json.',
    payloadFields: [],
  },
];

/**
 * Generates the authoritative Polish system manual injected into Gemini so the AI Router
 * knows every existing saved tool/bookmark, every JSON data field, every UI block,
 * when to ask a clarifying question, and when to honestly report a missing capability.
 */
export function buildOsCapabilityManualPrompt(context: {
  operatorName?: string;
  operatorRole?: string;
  knownSites: string[];
  knownSuppliers: string[];
  knownEmployees: string[];
  existingFunctions: WorkspaceFunction[];
  existingVisualBookmarks: VisualCommandBookmark[];
  signaturePolicy?: SignaturePolicyConfig;
}): string {
  const sigPolicy = context.signaturePolicy ?? DEFAULT_SIGNATURE_POLICY;
  const toolsDoc = OS_MANUAL_TOOLS.map(
    (t, idx) =>
      `${idx + 1}. \`${t.kind}\` (${t.title}): ${t.description}\n` +
      `   Pola JSON: ${t.jsonFieldsRead.join(', ')}\n` +
      `   Filtry: ${t.supportedFilters.join(', ')}\n` +
      `   Domyślne klocki UI: ${t.defaultUiBlocks.join(', ')}`
  ).join('\n');

  const blocksDoc = OS_MANUAL_UI_BLOCKS.map(
    (b) => `- \`${b.type}\` (${b.title}): ${b.description}`
  ).join('\n');

  const actionsDoc = OS_MANUAL_ACTIONS.map(
    (a) =>
      `- \`${a.actionType}\`: ${a.description}${a.payloadFields.length ? ` [pola: ${a.payloadFields.join(', ')}]` : ''}`
  ).join('\n');

  const existingToolsDoc =
    context.existingFunctions.length > 0
      ? context.existingFunctions
          .slice(0, 30)
          .map(
            (f) =>
              `- id="${f.id}" | nazwa="${f.name}" | kind=${f.spec.kind} | triggery=[${f.commandTriggers.join(', ')}] | opis="${f.summary}"`
          )
          .join('\n')
      : '(brak zapisanych funkcji)';

  const visualBookmarksDoc =
    context.existingVisualBookmarks.length > 0
      ? context.existingVisualBookmarks
          .slice(0, 15)
          .map(
            (b) =>
              `- "${b.name}" (${b.documentType ?? 'wszystkie typy'}, wycinków CUT: ${b.defaultRegions?.length ?? 0})`
          )
          .join('\n')
      : '(brak zapisanych zakładek Lupy)';

  return `=== INSTRUKCJA OBSŁUGI QDŁATY OS (JEDYNE ŹRÓDŁO PRAWDY) ===
Jesteś Routerem i Kreatorem Funkcji w QDŁATY OS.
Aktywny użytkownik: ${context.operatorName || 'Operator'} (rola: ${context.operatorRole || 'SZEF'}).
Aktualna polityka podpisów: auto-akceptacja >= ${sigPolicy.autoApproveThreshold.toFixed(2)}, kolejka decyzyjna Tak/Nie >= ${sigPolicy.reviewMinThreshold.toFixed(2)}, auto-wersjonowanie podpisu: ${sigPolicy.autoAddApprovedAsNewVersion ? 'TAK' : 'NIE'}.

ZNANE DANE W BAZIE JSON:
- Budowy: ${context.knownSites.length > 0 ? context.knownSites.slice(0, 25).join(', ') : 'brak jeszcze w bazie'}
- Dostawcy: ${context.knownSuppliers.length > 0 ? context.knownSuppliers.slice(0, 25).join(', ') : 'brak jeszcze w bazie'}
- Pracownicy / wzorce podpisów: ${context.knownEmployees.length > 0 ? context.knownEmployees.slice(0, 25).join(', ') : 'brak jeszcze w bazie'}

ISTNIEJĄCE GOTOWE NARZĘDZIA / ZAKŁADKI W QDŁATY OS (ZAWSZE SPRAWDŹ NAJPIERW!):
${existingToolsDoc}

ZAPISANE ZAKŁADKI LUPY AI (WYCINKI CUT NA DOKUMENTACH):
${visualBookmarksDoc}

DOSTĘPNE SILNIKI ZAPYTAŃ (TYPY FUNKCJI \`kind\`):
${toolsDoc}

DOSTĘPNE KLOCKI INTERFEJSU (\`uiBlocks[].type\` — MOŻESZ ŁĄCZYĆ WIELE KLOCKÓW W JEDNYM WIDOKU):
${blocksDoc}

DOSTĘPNE AKCJE SYSTEMOWE (\`actionType\` dla \`SYSTEM_ACTION\`):
${actionsDoc}

ZASADY ROUTINGU (PRZESTRZEGAJ ŚCIŚLE!):
1. **REUSE_EXISTING**: Jeśli polecenie użytkownika dokładnie odpowiada jednemu z ISTNIEJĄCYCH narzędzi z listy powyżej (bez nowych filtrów/innego wykresu), zwróć \`status: "REUSE_EXISTING"\` oraz \`matchedFunctionId\`. Nie dubluj istniejących zakładek!
2. **NEEDS_CLARIFICATION**: Jeśli użytkownik zadaje otwarte zapytanie o dane/materiały/wydatki/podpisy i NIE określił formy prezentacji (np. "pokaż dokumenty zawierające worki na śmieci", "pokaż wydatki na styropian", "pokaż koszty"), a zarówno widok tabeli jak i wykres/ranking lub galeria mają sens — zwróć \`status: "NEEDS_CLARIFICATION"\` z 1 krótkim pytaniem po polsku i 2–4 gotowymi opcjami (\`clarificationOptions\`, każda z \`label\`, \`refinedPrompt\` i \`preferredView\`).
   - WAŻNE: Jeśli użytkownik JUŻ wskazał format ("tabela", "lista", "wykres", "ranking", "kołowy", "galeria", "tak/nie", "kolejka decyzji") ALBO odpowiedź jest doprecyzowaniem z opcji ALBO chodzi o prostą akcję systemową (\`UPLOAD_DOCUMENT\`, \`ADD_EMPLOYEE\`, \`CONFIGURE_SIGNATURE_POLICY\`), NIE pytaj ponownie — od razu zwróć \`status: "READY"\`!
3. **READY**: Kompilujesz pełną, deterministyczną funkcję JSON z \`kind\`, filtrami oraz \`uiBlocks\` złożonymi WYŁĄCZNIE z klocków z Instrukcji powyżej.
   - Dla pytań o fizyczne podpisy konkretnej osoby (np. "wyszukaj dokumenty z fizycznym podpisem Wacka") użyj \`kind: "SEARCH_SIGNATURES"\`, \`signerQuery: "Wacek"\` oraz \`uiBlocks: ["KPI_STRIP", "CUTOUT_GALLERY", "DATA_TABLE"]\` (lub \`"DECISION_QUEUE"\` jeśli pyta o zatwierdzanie Tak/Nie / zakres pewności).
   - Jeśli użytkownik prosi o **wielokrotnego użytku wyszukiwarkę / skrót z filtrami** (np. "szybkie wyszukiwanie z filtrami", "wyszukiwarka WZ"), ZAWSZE umieść \`PARAM_BAR\` na początku \`uiBlocks\` oraz wypełnij \`runtimeParams\` (np. \`siteQuery\`, \`supplierQuery\`, \`docTypes\`, \`relativeDateRange\`, \`minGross\`, \`keywords\`, \`physicalSignatureStatus\`), a na końcu dodaj \`EXPORT_BAR\`.
   - Jeśli użytkownik prosi o **prześwietlenie skanów** pod kątem czegoś widocznego na papierze (np. "prześwietl dokumenty WZ dla budowy X powyżej 500 zł bez fizycznego podpisu"), ustaw \`kind: "SEARCH_DOCUMENTS"\`, odpowiednie filtry (np. \`docTypes: ["WZ"]\`, \`siteQuery\`, \`minGross: 500\`, \`physicalSignatureStatus: "UNVERIFIED"\`), wpisz konkretne pytanie kontrolne w \`visionInspectionPrompt\` (np. "Sprawdź, czy na skanie znajduje się odręczny fizyczny podpis odbiorcy") i użyj klocków \`["PARAM_BAR", "KPI_STRIP", "AUDIT_CARDS", "DATA_TABLE", "EXPORT_BAR"]\`. Dzięki temu najpierw za 0 PLN zawęzimy listę, a użytkownik sam kliknie prześwietlenie skanów!
   - Dla rankingów / wykresów użyj \`CHART_RANKING\`, \`CHART_BAR\`, \`CHART_PIE\`, \`CHART_LINE\`, \`CHART_STACKED_BAR\` lub \`PIVOT_MATRIX\` + \`CHOICE_PICKER\` (żeby użytkownik mógł potem przełączać tabela/wykres za 0 zł AI!).
4. **UNSUPPORTED_CAPABILITY**: Jeśli użytkownik prosi o coś, czego NIE DA SIĘ uczciwie zbudować z dostępnych danych JSON lub klocków UI w tej Instrukcji (np. "pokaż mapę GPS kierowców na żywo", "wyślij przelew do banku", "zintegruj z kalendarzem Google", "zadzwoń automatycznie do dostawcy"), zwróć \`status: "UNSUPPORTED_CAPABILITY"\`, wypisz po polsku czego konkretnie brakuje w \`unsupportedReason\` oraz \`missingCapabilities[]\`, i jeśli to możliwe zaproponuj najbliższą realną alternatywę w \`closestAlternativeFn\` (w przeciwnym razie pomiń ją). Nigdy nie udawaj, że system potrafi coś, czego nie ma w Instrukcji!
   - UWAGA: Nigdy nie generujesz surowego kodu JS/SQL ani dowolnego HTML — tworzysz wyłącznie deklaratywny przepis JSON uruchamiany przez silnik 0 PLN.`;
}

/**
 * Resolves default UI blocks for any WorkspaceFunction when `spec.uiBlocks` was omitted
 * (backwards compatibility with previously saved functions).
 */
export function resolveUiBlocksForFunction(fn: WorkspaceFunction): OsUiBlockSpec[] {
  const { spec } = fn;
  if (spec.uiBlocks && spec.uiBlocks.length > 0) {
    return spec.uiBlocks;
  }

  if (spec.kind === 'SYSTEM_ACTION') {
    return [{ id: 'blk_action', type: 'ACTION_BAR', title: fn.name, actionType: spec.actionType }];
  }

  if (spec.kind === 'SEARCH_SIGNATURES') {
    if (
      spec.preferredView === 'DECISION_QUEUE' ||
      spec.physicalSignatureStatus === 'PENDING_APPROVAL'
    ) {
      return [
        { id: 'blk_kpi', type: 'KPI_STRIP' },
        {
          id: 'blk_dec',
          type: 'DECISION_QUEUE',
          title: 'Kolejka zatwierdzania podpisów (Tak / Nie)',
          yesLabel: 'Tak, to ten pracownik',
          noLabel: 'Nie / Odrzuć',
        },
        { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Zestawienie dokumentów' },
      ];
    }
    return [
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok wyników' },
      { id: 'blk_gal', type: 'CUTOUT_GALLERY', title: 'Wycinki i wektory podpisów' },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Dokumenty z dopasowanym podpisem' },
    ];
  }

  const pv = spec.preferredView;
  const prefixBlocks: OsUiBlockSpec[] =
    spec.runtimeParams && spec.runtimeParams.length > 0
      ? [{ id: 'blk_params', type: 'PARAM_BAR', title: 'Filtry na żywo (0 zł AI)' }]
      : [];

  if (pv === 'AUDIT_CARDS') {
    return [
      ...prefixBlocks,
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_audit', type: 'AUDIT_CARDS', title: fn.name },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Szczegóły tabeli' },
      { id: 'blk_export', type: 'EXPORT_BAR' },
    ];
  }
  if (pv === 'CUTOUT_GALLERY') {
    return [
      ...prefixBlocks,
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok prezentacji' },
      { id: 'blk_gal', type: 'CUTOUT_GALLERY', title: fn.name },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Tabela szczegółowa' },
    ];
  }
  if (pv === 'DECISION_QUEUE') {
    return [
      ...prefixBlocks,
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok prezentacji' },
      { id: 'blk_dec', type: 'DECISION_QUEUE', title: fn.name },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Tabela szczegółowa' },
    ];
  }
  if (pv === 'PIVOT_MATRIX') {
    return [
      ...prefixBlocks,
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_pivot', type: 'PIVOT_MATRIX', title: fn.name },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Dane źródłowe' },
      { id: 'blk_export', type: 'EXPORT_BAR' },
    ];
  }
  if (
    pv === 'CHART_RANKING' ||
    pv === 'CHART_BAR' ||
    pv === 'CHART_PIE' ||
    pv === 'CHART_LINE' ||
    pv === 'CHART_STACKED_BAR'
  ) {
    return [
      ...prefixBlocks,
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok prezentacji' },
      { id: 'blk_chart', type: pv, title: fn.name, metricField: 'gross' },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Dane źródłowe' },
    ];
  }

  if (
    spec.kind === 'SITE_SUMMARY' ||
    spec.kind === 'SUPPLIER_SUMMARY' ||
    spec.kind === 'CATEGORY_SUMMARY'
  ) {
    return [
      { id: 'blk_kpi', type: 'KPI_STRIP' },
      { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok prezentacji' },
      {
        id: 'blk_chart',
        type: spec.kind === 'SUPPLIER_SUMMARY' ? 'CHART_BAR' : 'CHART_RANKING',
        title: fn.name,
        metricField: 'gross',
      },
      { id: 'blk_tbl', type: 'DATA_TABLE', title: 'Szczegóły tabeli' },
    ];
  }

  return [
    { id: 'blk_kpi', type: 'KPI_STRIP' },
    { id: 'blk_choice', type: 'CHOICE_PICKER', title: 'Widok prezentacji' },
    { id: 'blk_tbl', type: 'DATA_TABLE', title: fn.name },
  ];
}

export interface WorkspaceFunctionExecutionBreakdown {
  engineCode: WorkspaceFunctionKind;
  engineTitle: string;
  filters: string[];
  jsonFields: string[];
  uiBlockCodes: OsUiBlockType[];
  uiBlockTitles: string[];
}

/**
 * Deterministic breakdown of WHICH engine, filters, JSON fields, and UI blocks a WorkspaceFunction uses.
 * Displayed directly in the QDŁATY OS AI chat so the user always sees HOW the system builds every view.
 */
export function describeWorkspaceFunctionExecution(
  fn: WorkspaceFunction
): WorkspaceFunctionExecutionBreakdown {
  const { spec } = fn;
  const toolMeta = OS_MANUAL_TOOLS.find((t) => t.kind === spec.kind);
  const resolvedBlocks = resolveUiBlocksForFunction(fn);
  const blockTitleMap = new Map(OS_MANUAL_UI_BLOCKS.map((b) => [b.type, b.title]));

  const filters: string[] = [];
  if (spec.docTypes && spec.docTypes.length > 0) {
    filters.push(`Typ dokumentu: ${spec.docTypes.join(', ')}`);
  }
  if (spec.signerQuery) {
    filters.push(`Fizyczny podpis: „${spec.signerQuery}”`);
  }
  if (spec.physicalSignatureStatus && spec.physicalSignatureStatus !== 'ALL') {
    const statusMap: Record<string, string> = {
      VERIFIED: 'tylko zweryfikowane',
      UNVERIFIED: 'niezweryfikowane',
      PENDING_APPROVAL: 'oczekujące Tak/Nie',
      REJECTED: 'odrzucone',
    };
    filters.push(`Status podpisu: ${statusMap[spec.physicalSignatureStatus] ?? spec.physicalSignatureStatus}`);
  }
  if (spec.minSignatureScore !== undefined || spec.maxSignatureScore !== undefined) {
    filters.push(
      `Pewność podpisu: ${spec.minSignatureScore ?? 0}–${spec.maxSignatureScore ?? 1}`
    );
  }
  if (spec.keywords && spec.keywords.length > 0) {
    filters.push(`Słowa kluczowe: ${spec.keywords.join(', ')}`);
  }
  if (spec.siteQuery) {
    filters.push(`Budowa: „${spec.siteQuery}”`);
  }
  if (spec.supplierQuery) {
    filters.push(`Dostawca: „${spec.supplierQuery}”`);
  }
  if (spec.categoryPrefix) {
    filters.push(`Kategoria: ${spec.categoryPrefix}`);
  }
  if (spec.approvalStatus && spec.approvalStatus !== 'ALL') {
    filters.push(`Obieg kierownika: ${spec.approvalStatus}`);
  }
  if (spec.onlyWithAlerts) filters.push('Tylko z alertami zasad');
  if (spec.onlyMathErrors) filters.push('Tylko rozbieżności matematyczne');
  if (spec.minGross !== undefined || spec.maxGross !== undefined) {
    filters.push(`Kwota brutto: ${spec.minGross ?? 0}–${spec.maxGross ?? '∞'} PLN`);
  }
  if (spec.relativeDateRange) {
    filters.push(`Okres: ${spec.relativeDateRange}`);
  } else if (spec.dateFrom || spec.dateTo) {
    filters.push(`Daty: ${spec.dateFrom ?? '…'} – ${spec.dateTo ?? '…'}`);
  }
  if (spec.settlementStatus && spec.settlementStatus !== 'ALL') {
    filters.push(`Rozliczenie WZ↔FV: ${spec.settlementStatus}`);
  }
  if (spec.groupBy && spec.groupBy !== 'NONE') {
    filters.push(`Grupowanie: ${spec.groupBy}`);
  }
  if (spec.runtimeParams && spec.runtimeParams.length > 0) {
    filters.push(`Filtry na żywo: ${spec.runtimeParams.map((p) => p.label).join(', ')}`);
  }
  if (spec.visionInspectionPrompt) {
    filters.push('Opcja prześwietlenia skanów Vision (na żądanie)');
  }
  if (spec.kind === 'SYSTEM_ACTION' && spec.actionType) {
    filters.push(`Akcja systemowa: ${spec.actionType}`);
  }
  if (filters.length === 0) {
    filters.push('Wszystkie dokumenty w bazie JSON (bez zawężenia)');
  }

  return {
    engineCode: spec.kind,
    engineTitle: toolMeta?.title ?? spec.kind,
    filters,
    jsonFields: toolMeta?.jsonFieldsRead ?? [],
    uiBlockCodes: resolvedBlocks.map((b) => b.type),
    uiBlockTitles: resolvedBlocks.map((b) => blockTitleMap.get(b.type) ?? b.type),
  };
}

/**
 * Validates an imported `.qdlaty.json` declarative extension pack safely (zero eval / zero executable code).
 */
export function parseQdlatyOsJsonPack(rawJson: string): QdlatyOsJsonPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Plik nie jest poprawnym formatem JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Nieprawidłowa struktura paczki QDŁATY OS.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.packFormat !== 'QDLATY_OS_PACK_V1') {
    throw new Error('Nieobsługiwany format paczki (oczekiwano QDLATY_OS_PACK_V1).');
  }

  const validKinds = new Set<string>(OS_MANUAL_TOOLS.map((t) => t.kind));
  const rawFns = Array.isArray(obj.functions) ? obj.functions : [];
  const validFunctions: WorkspaceFunction[] = [];

  for (const item of rawFns) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Partial<WorkspaceFunction>;
    if (
      typeof f.id === 'string' &&
      typeof f.name === 'string' &&
      f.spec &&
      typeof f.spec === 'object' &&
      validKinds.has(String(f.spec.kind))
    ) {
      validFunctions.push({
        id: f.id,
        name: f.name,
        summary: typeof f.summary === 'string' ? f.summary : f.name,
        sourcePrompt: typeof f.sourcePrompt === 'string' ? f.sourcePrompt : f.name,
        commandTriggers: Array.isArray(f.commandTriggers)
          ? f.commandTriggers.map((t) => String(t)).filter(Boolean)
          : [],
        spec: f.spec as WorkspaceFunctionSpec,
        scope: f.scope === 'PERSONAL' ? 'PERSONAL' : 'SHARED',
        ownerOperatorId: typeof f.ownerOperatorId === 'string' ? f.ownerOperatorId : undefined,
        ownerOperatorName:
          typeof f.ownerOperatorName === 'string' ? f.ownerOperatorName : undefined,
        sharedWithUids: Array.isArray(f.sharedWithUids)
          ? f.sharedWithUids.map((x) => String(x))
          : undefined,
        sharedWithRoles: Array.isArray(f.sharedWithRoles)
          ? (f.sharedWithRoles.map((x) => String(x)) as WorkspaceFunction['sharedWithRoles'])
          : undefined,
        pinnedByOperatorIds: Array.isArray(f.pinnedByOperatorIds)
          ? f.pinnedByOperatorIds.map((x) => String(x))
          : [],
        createdAtIso:
          typeof f.createdAtIso === 'string' ? f.createdAtIso : new Date().toISOString(),
        updatedAtIso:
          typeof f.updatedAtIso === 'string' ? f.updatedAtIso : undefined,
        createdByModel:
          typeof f.createdByModel === 'string' ? f.createdByModel : 'Paczka JSON',
      });
    }
  }

  let signaturePolicy: SignaturePolicyConfig | undefined;
  if (obj.signaturePolicy && typeof obj.signaturePolicy === 'object') {
    const sp = obj.signaturePolicy as Partial<SignaturePolicyConfig>;
    if (
      typeof sp.autoApproveThreshold === 'number' &&
      sp.autoApproveThreshold >= 0.5 &&
      sp.autoApproveThreshold <= 0.99 &&
      typeof sp.reviewMinThreshold === 'number' &&
      sp.reviewMinThreshold >= 0.3 &&
      sp.reviewMinThreshold < sp.autoApproveThreshold
    ) {
      signaturePolicy = {
        autoApproveThreshold: Number(sp.autoApproveThreshold.toFixed(2)),
        reviewMinThreshold: Number(sp.reviewMinThreshold.toFixed(2)),
        autoAddApprovedAsNewVersion: sp.autoAddApprovedAsNewVersion !== false,
      };
    }
  }

  return {
    packFormat: 'QDLATY_OS_PACK_V1',
    packName: typeof obj.packName === 'string' && obj.packName.trim() ? obj.packName.trim() : 'Paczka QDŁATY OS',
    exportedAtIso:
      typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : new Date().toISOString(),
    exportedBy: typeof obj.exportedBy === 'string' ? obj.exportedBy : undefined,
    functions: validFunctions,
    visualBookmarks: Array.isArray(obj.visualBookmarks)
      ? (obj.visualBookmarks as VisualCommandBookmark[])
      : undefined,
    desktopWidgets: Array.isArray(obj.desktopWidgets)
      ? (obj.desktopWidgets as QdlatyOsJsonPack['desktopWidgets'])
      : undefined,
    signaturePolicy,
  };
}
