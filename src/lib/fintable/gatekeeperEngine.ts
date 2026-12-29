// src/lib/fintable/gatekeeperEngine.ts
//
// Czysty silnik domenowy Modułu „Bramkarze” (Gatekeepers) — zero importów serwerowych SDK.
// Definiuje:
// - 3 sztywne Szuflady systemowe (ochrona księgowości i parowania WZ ↔ FV),
// - 3 sztywne Frameworki nastawione wyłącznie na CEL (bez kotwiczenia przykładami dla serii 4),
// - zamrożony zestaw kategorii systemowych (origin: 'SYSTEM', locked: true),
// - deterministyczne reguły bezpiecznego łączenia kategorii i podwójnego przypisania.

import type {
  DocumentType,
  GatekeeperCategoryRecord,
  GatekeeperContextDocKind,
  GatekeeperDrawer,
  GatekeeperDrawer1Framework,
  GatekeeperDrawer2Framework,
  GatekeeperDrawer3Framework,
  GatekeeperSecondaryAssignment,
} from './types';

export const GATEKEEPER_COLLECTION = 'gatekeeper_categories';
export const GATEKEEPER_CONFIDENCE_THRESHOLD = 80;
export const GATEKEEPER_SECONDARY_MIN_CONFIDENCE = 65;

export const VALID_SYSTEM_DOC_TYPES: DocumentType[] = [
  'FAKTURA_VAT',
  'FAKTURA_ZALICZKOWA',
  'WZ',
  'KOREKTA',
  'PROFORMA',
  'PARAGON',
  'RACHUNEK',
  'INNY',
];

export const VALID_CONTEXT_DOC_TYPES: GatekeeperContextDocKind[] = [
  'UMOWA',
  'ANEKS',
  'ZLECENIE',
  'PROTOKOL_ODBIORU',
  'OFERTA_WARUNKI',
  'INNY_KONTEKSTOWY',
];

export function drawerLabelPl(drawer: GatekeeperDrawer): string {
  switch (drawer) {
    case 'DRAWER_1_SETTLEMENT_COST':
      return 'Szuflada 1: Rozliczenia i Koszty';
    case 'DRAWER_2_CONTRACTS_PROTOCOLS':
      return 'Szuflada 2: Umowy i Protokoły (niekosztowe)';
    case 'DRAWER_3_SITE_KNOWLEDGE':
      return 'Szuflada 3: Teczka Wiedzy Budowy (niekosztowe)';
  }
}

export function drawerShortBadgePl(drawer: GatekeeperDrawer): string {
  switch (drawer) {
    case 'DRAWER_1_SETTLEMENT_COST':
      return 'Szuflada 1 · Koszty';
    case 'DRAWER_2_CONTRACTS_PROTOCOLS':
      return 'Szuflada 2 · Umowy';
    case 'DRAWER_3_SITE_KNOWLEDGE':
      return 'Szuflada 3 · Wiedza';
  }
}

const SYSTEM_CREATED_AT = '2026-01-01T00:00:00.000Z';

export const SYSTEM_GATEKEEPER_CATEGORIES: GatekeeperCategoryRecord[] = [
  // =========================================================================
  // SZUFLADA 1 — ROZLICZENIA I KOSZTY (bierze udział w kosztach / parowaniu)
  // =========================================================================
  {
    id: 'sys_faktura_vat',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Faktura VAT',
    shortUserPrompt: 'Podstawowy dokument podatkowy sprzedaży towarów lub usług VAT.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'FAKTURA_VAT',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Oficjalny dowód księgowy i podatkowy dokumentujący sprzedaż towarów lub wykonanie usługi oraz powstanie zobowiązania płatniczego i obowiązku podatkowego VAT.',
      settlementRelationshipPl:
        'Stanowi docelowy dokument kosztowy, który zamyka i rozlicza wcześniejsze dokumenty wydań magazynowych, rezerwacji lub zaliczek tego samego dostawcy.',
      identifyingSignals: [
        'Jawny nagłówek dokumentu sprzedaży podatkowej VAT lub prefiksy numeracji sprzedaży',
        'Obecność numeru KSeF, rachunku bankowego, terminu płatności oraz tabeli rozbicia stawek podatku VAT',
        'Dane sprzedawcy i nabywcy z numerami NIP oraz łączną kwotą należności do zapłaty',
      ],
      boundaryDisambiguators: [
        'Różni się od proformy wiążącym skutkiem podatkowym i księgowym',
        'Różni się od faktury korygującej brakiem sekcji przed korektą i po korekcie',
        'Różni się od WZ obecnością elementów rozliczenia finansowego i podatkowego',
      ],
      recommendedSystemDocType: 'FAKTURA_VAT',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_faktura_zaliczkowa',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Faktura zaliczkowa',
    shortUserPrompt: 'Faktura dokumentująca otrzymanie całości lub części zapłaty przed dostawą.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'FAKTURA_ZALICZKOWA',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dokument podatkowy VAT potwierdzający wpłatę zaliczki lub przedpłaty na poczet przyszłej dostawy towarów albo wykonania usługi budowlanej.',
      settlementRelationshipPl:
        'Poprzedza fakturę końcową rozliczającą całość transakcji; musi być powiązana z zamówieniem lub końcowym rozliczeniem, aby nie zdublować kosztu.',
      identifyingSignals: [
        'Oznaczenie dokumentu zaliczkowego w tytule lub serii numeracji',
        'Odniesienie do numeru zamówienia, umowy lub kwoty przedpłaty',
        'Tabela stawek VAT wyliczona od kwoty otrzymanej zaliczki',
      ],
      boundaryDisambiguators: [
        'Różni się od zwykłej faktury VAT tym, że dokumentuje wpłatę przed finalnym wydaniem towaru lub odbiorem usługi',
        'Różni się od proformy tym, że stanowi wiążący dokument podatkowy',
      ],
      recommendedSystemDocType: 'FAKTURA_ZALICZKOWA',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_wz',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'WZ (Wydanie zewnętrzne)',
    shortUserPrompt: 'Dokument magazynowy potwierdzający fizyczne wydanie towaru z magazynu.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'WZ',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dokument magazynowy i logistyczny potwierdzający fizyczne wydanie materiałów z magazynu dostawcy oraz ich odbiór na budowie lub w magazynie nabywcy; nie stanowi samodzielnej faktury podatkowej.',
      settlementRelationshipPl:
        'Poprzedza wystawienie faktury jednostkowej lub zbiorczej VAT i służy jako podstawa ilościowa oraz wartościowa do późniejszego sparowania i zatwierdzenia kosztu.',
      identifyingSignals: [
        'Nagłówki wydania zewnętrznego, wydania magazynowego, dowodu dostawy, listu przewozowego lub kwitu wagowego',
        'Prefiksy numeracji magazynowej oraz sekcje podpisów osoby wydającej i odbierającej towar',
        'Obecność nazwy magazynu, daty wydania lub adnotacji o budowie docelowej',
      ],
      boundaryDisambiguators: [
        'Nie jest fakturą podatkową VAT i nie zawiera numeru KSeF ani wymaganego terminu zapłaty',
        'Różni się od rezerwacji potwierdzeniem faktycznego wydania i odbioru fizycznego towaru',
      ],
      recommendedSystemDocType: 'WZ',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_korekta',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Faktura korygująca',
    shortUserPrompt: 'Dokument zmieniający ilości, ceny lub stawki wcześniejszej faktury.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'KOREKTA',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Wiążący dokument księgowy i podatkowy korygujący wartości, ceny jednostkowe, ilości, rabaty lub stawki VAT względem uprzednio wystawionego dokumentu źródłowego.',
      settlementRelationshipPl:
        'Odwołuje się bezpośrednio do numeru pierwotnej faktury lub wydania i modyfikuje ostateczne saldo rozliczenia dostawcy.',
      identifyingSignals: [
        'Oznaczenie korekty w tytule lub serii numeracji',
        'Wyraźne wskazanie przyczyny korekty oraz numeru dokumentu korygowanego',
        'Zestawienie wartości przed korektą, po korekcie oraz kwoty różnicy',
      ],
      boundaryDisambiguators: [
        'Różni się od faktury pierwotnej obecnością jawnej relacji do korygowanego numeru oraz ujemnymi lub różnicowymi wartościami',
      ],
      recommendedSystemDocType: 'KOREKTA',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_proforma',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Faktura proforma',
    shortUserPrompt: 'Dokument informacyjny stanowiący podstawę do zapłaty przed wystawieniem faktury.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'PROFORMA',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dokument handlowy i informacyjny przedstawiający przewidywaną wartość zamówienia oraz dane do płatności przed finalnym zaksięgowaniem transakcji; nie wywołuje skutku podatkowego VAT.',
      settlementRelationshipPl:
        'Należy do puli dokumentów handlowych oczekujących na potwierdzenie właściwą fakturą VAT lub fakturą zaliczkową.',
      identifyingSignals: [
        'Wyraźne oznaczenie proforma w nagłówku lub serii numeru',
        'Brak numeru KSeF oraz informacja, że dokument nie stanowi faktury w rozumieniu przepisów podatkowych',
      ],
      boundaryDisambiguators: [
        'Różni się od faktury VAT brakiem skutku podatkowego i księgowego',
        'Różni się od umowy paragrafowej tabelaryczną strukturą pozycji i kwot płatności',
      ],
      recommendedSystemDocType: 'PROFORMA',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_paragon',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Paragon fiskalny',
    shortUserPrompt: 'Wydruk z kasy fiskalnej dokumentujący drobny zakup gotówkowy lub kartą.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'PARAGON',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dowód detalicznej sprzedaży z kasy rejestrującej potwierdzający doraźny zakup towaru lub paliwa.',
      settlementRelationshipPl:
        'Rozlicza bieżące zakupy detaliczne i może być parowany z fakturą wystawioną do paragonu.',
      identifyingSignals: [
        'Wąski wydruk termiczny z napisem paragon fiskalny oraz numerem unikatowym kasy',
        'Podsumowanie stawek PTU oraz sposób zapłaty gotówką lub kartą',
      ],
      boundaryDisambiguators: [
        'Różni się od pełnej faktury VAT układem wydruku fiskalnego oraz brakiem pełnej struktury nagłówków faktury A4',
      ],
      recommendedSystemDocType: 'PARAGON',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_rachunek',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Rachunek',
    shortUserPrompt: 'Dokument sprzedaży wystawiany przez podmiot niebędący czynnym podatnikiem VAT.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'RACHUNEK',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dowód księgowy dokumentujący sprzedaż lub wykonanie usługi przez podmiot zwolniony z podatku VAT.',
      settlementRelationshipPl:
        'Pełni funkcję dokumentu końcowego rozliczającego wydatek bez naliczania kwoty podatku VAT.',
      identifyingSignals: [
        'Nagłówek rachunek bez tabeli stawek VAT i kwot podatku',
        'Podstawa zwolnienia z VAT lub jedna kwota należności ogółem',
      ],
      boundaryDisambiguators: [
        'Różni się od faktury VAT brakiem rozliczenia stawek podatku VAT',
      ],
      recommendedSystemDocType: 'RACHUNEK',
    } satisfies GatekeeperDrawer1Framework,
  },
  {
    id: 'sys_rezerwacja_towaru',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Rezerwacja towaru / Potwierdzenie zamówienia',
    shortUserPrompt: 'Dokument handlowy rezerwujący asortyment i ceny przed wydaniem oraz fakturą.',
    drawer: 'DRAWER_1_SETTLEMENT_COST',
    mappedSystemDocType: 'INNY',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      accountingAndOperationalPurposePl:
        'Dokument operacyjno-handlowy zabezpieczający określoną ilość materiałów oraz warunki cenowe w magazynie dostawcy przed fizycznym wydaniem.',
      settlementRelationshipPl:
        'Wchodzi do puli handlowej wspierającej weryfikację późniejszych wydań magazynowych i faktur końcowych.',
      identifyingSignals: [
        'Tytuł rezerwacja towaru, potwierdzenie zamówienia lub specyfikacja rezerwacji',
        'Tabela pozycji towarowych z ilościami i ewentualnymi cenami bez cech dokumentu podatkowego',
      ],
      boundaryDisambiguators: [
        'Nie jest umową prawną o wykonanie robót z paragrafami',
        'Nie jest fakturą VAT ani podpisanym dowodem fizycznego wydania z magazynu',
      ],
      recommendedSystemDocType: 'INNY',
    } satisfies GatekeeperDrawer1Framework,
  },

  // =========================================================================
  // SZUFLADA 2 — UMOWY, ANEKSY I PROTOKOŁY (ksiegujJakoKoszt: false)
  // =========================================================================
  {
    id: 'sys_umowa',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Umowa',
    shortUserPrompt: 'Formalny dokument prawno-kontraktowy regulujący realizację prac lub dostaw.',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'UMOWA',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      contractualConsequencesPl:
        'Ustanawia wiążący stosunek prawny pomiędzy stronami, określając zakres obowiązków, ramy finansowe, odpowiedzialność, terminy oraz zasady rozliczania.',
      verificationAndReportingGoalPl:
        'Zapewnienie kontroli zgodności przyszłych rozliczeń z warunkami kontraktowymi oraz wczesne sygnalizowanie brakujących danych, przekroczeń lub nieuregulowanych zobowiązań.',
      identifyingSignals: [
        'Tytuł umowy oraz oznaczenie stron w rolach zamawiającego i wykonawcy lub dostawcy',
        'Podział treści na paragrafy, artykuły lub numerowane punkty prawne oraz sekcja podpisów stron',
      ],
      boundaryDisambiguators: [
        'Nie jest bieżącą fakturą kosztową ani dokumentem magazynowym wydania towaru',
        'Różni się od luźnej korespondencji mailowej formalną strukturą wiążącego oświadczenia woli',
      ],
      recommendedContextDocType: 'UMOWA',
    } satisfies GatekeeperDrawer2Framework,
  },
  {
    id: 'sys_aneks',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Aneks do umowy',
    shortUserPrompt: 'Formalna zmiana istniejącego kontraktu podpisana przez strony.',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'ANEKS',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      contractualConsequencesPl:
        'Modyfikuje, rozszerza lub uchyla wybrane postanowienia pierwotnej umowy bazowej, aktualizując obowiązujące warunki realizacji lub rozliczeń.',
      verificationAndReportingGoalPl:
        'Powiązanie z umową nadrzędną oraz uwzględnienie zaktualizowanych warunków w dalszym rozliczaniu i raportowaniu realizacji budowy.',
      identifyingSignals: [
        'Wyraźne oznaczenie aneksu wraz z numerem i datą umowy zmienianej',
        'Sformułowania zmieniające treść określonych paragrafów oraz bloki podpisów obu stron',
      ],
      boundaryDisambiguators: [
        'Różni się od nowej samodzielnej umowy ścisłym odwołaniem do modyfikowanego kontraktu bazowego',
      ],
      recommendedContextDocType: 'ANEKS',
    } satisfies GatekeeperDrawer2Framework,
  },
  {
    id: 'sys_zlecenie',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Zlecenie wykonania robót / usług',
    shortUserPrompt: 'Formalne zlecenie realizacji określonego zakresu prac lub usług na budowie.',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'ZLECENIE',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      contractualConsequencesPl:
        'Powołuje zobowiązanie wykonawcy do zrealizowania wskazanego zakresu prac na ustalonych warunkach organizacyjnych i finansowych.',
      verificationAndReportingGoalPl:
        'Porównanie przyszłych faktur podwykonawcy z zakresem i warunkami ujętymi w zleceniu oraz śledzenie stopnia realizacji.',
      identifyingSignals: [
        'Tytuł zlecenie robót lub usług ze wskazaniem obiektu, zakresu i warunków wynagrodzenia',
        'Dane zlecającego i zleceniobiorcy oraz potwierdzenie przyjęcia do realizacji',
      ],
      boundaryDisambiguators: [
        'Różni się od rezerwacji towaru tym, że dotyczy zobowiązania do wykonania określonych robót lub usług',
        'Nie jest fakturą rozliczeniową VAT',
      ],
      recommendedContextDocType: 'ZLECENIE',
    } satisfies GatekeeperDrawer2Framework,
  },
  {
    id: 'sys_protokol_odbioru',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Protokół odbioru / obmiaru',
    shortUserPrompt: 'Formalne potwierdzenie wykonania i odbioru zakresu prac lub etapu na budowie.',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'PROTOKOL_ODBIORU',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      contractualConsequencesPl:
        'Potwierdza stan faktyczny wykonanych prac, ich zakres, jakość oraz ewentualne uwagi, otwierając lub ograniczając podstawę do rozliczenia finansowego.',
      verificationAndReportingGoalPl:
        'Sprawdzenie, czy rozliczane faktury posiadają wymaganą podstawę odbiorową oraz wyłapywanie uwag i zastrzeżeń komisji.',
      identifyingSignals: [
        'Tytuł protokołu odbioru częściowego, końcowego lub obmiaru robót',
        'Data odbioru, oznaczenie obiektu oraz podpisy przedstawicieli stron uczestniczących w odbiorze',
      ],
      boundaryDisambiguators: [
        'Różni się od dokumentu WZ tym, że dokumentuje wykonanie prac lub etapów robót, a nie wyłącznie wydanie towaru z magazynu',
      ],
      recommendedContextDocType: 'PROTOKOL_ODBIORU',
    } satisfies GatekeeperDrawer2Framework,
  },
  {
    id: 'sys_oferta_warunki',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Oferta / Warunki handlowe',
    shortUserPrompt: 'Formalna propozycja cenowa i warunków realizacji przed zawarciem umowy.',
    drawer: 'DRAWER_2_CONTRACTS_PROTOCOLS',
    mappedContextDocType: 'OFERTA_WARUNKI',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      contractualConsequencesPl:
        'Stanowi formalne zestawienie proponowanych cen, zakresu i warunków realizacji przed podpisaniem właściwej umowy lub zlecenia.',
      verificationAndReportingGoalPl:
        'Utrwalenie punktu odniesienia do oceny zgodności późniejszych dokumentów handlowych oraz umów z warunkami ofertowymi.',
      identifyingSignals: [
        'Nagłówek oferta handlowa, oferta cenowa lub ogólne warunki handlowe z terminem ważności',
        'Brak numeru KSeF i cech dokumentu księgowego lub dowodu wydania',
      ],
      boundaryDisambiguators: [
        'Różni się od proformy brakiem charakteru dokumentu płatniczego do zapłaty',
        'Różni się od nieformalnego maila uporządkowaną formą dokumentu ofertowego',
      ],
      recommendedContextDocType: 'OFERTA_WARUNKI',
    } satisfies GatekeeperDrawer2Framework,
  },

  // =========================================================================
  // SZUFLADA 3 — TECZKA WIEDZY BUDOWY / KORESPONDENCJA (ksiegujJakoKoszt: false)
  // =========================================================================
  {
    id: 'sys_negocjacje_korespondencja',
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'SYSTEM',
    locked: true,
    label: 'Korespondencja i negocjacje cenowe',
    shortUserPrompt: 'Maile, zrzuty rozmów i notatki z negocjacji cenowych oraz ustaleń z dostawcami.',
    drawer: 'DRAWER_3_SITE_KNOWLEDGE',
    mappedDossierTaxonomyKey: 'price_negotiations',
    createdAtIso: SYSTEM_CREATED_AT,
    frameworkSpec: {
      analyticalGoalForSiteDossierPl:
        'Zachowanie historii rozmów handlowych, obietnic cenowych i warunków wynegocjowanych dla budowy, aby umożliwić późniejszą ocenę postępu negocjacji oraz wykrywanie rozbieżności względem wystawionych faktur.',
      targetJsonFieldsSpec: [
        {
          key: 'odKogo',
          labelPl: 'Od kogo',
          extractionGoalPl: 'Zidentyfikować nadawcę korespondencji lub osobę składającą propozycję.',
        },
        {
          key: 'doKogo',
          labelPl: 'Kto z kim (odbiorca / uczestnicy)',
          extractionGoalPl: 'Zidentyfikować adresata i pozostałych uczestników ustaleń.',
        },
        {
          key: 'dotyczyMaterialuLubZakresu',
          labelPl: 'Przedmiot negocjacji',
          extractionGoalPl: 'Określić, jakich materiałów, usług lub etapów budowy dotyczą ustalenia.',
        },
        {
          key: 'proponowaneCenyJednostkowe',
          labelPl: 'Proponowane ceny i rabaty',
          extractionGoalPl: 'Wyłuskać wszelkie przytoczone kwoty, stawki jednostkowe oraz rabaty wraz z kontekstem.',
        },
        {
          key: 'warunkiDodatkowe',
          labelPl: 'Warunki dodatkowe',
          extractionGoalPl: 'Utrwalić uzgodnione lub proponowane warunki dostawy, terminy i zastrzeżenia.',
        },
        {
          key: 'dataKorespondencji',
          labelPl: 'Data korespondencji',
          extractionGoalPl: 'Wyznaczyć datę wiadomości lub notatki w celu uporządkowania przebiegu negocjacji w czasie.',
        },
        {
          key: 'wniosekDlaRozliczen',
          labelPl: 'Wniosek dla rozliczeń i raportów',
          extractionGoalPl: 'Sformułować zwięzły wniosek operacyjny wspierający późniejszą weryfikację faktur.',
        },
      ],
      identifyingSignals: [
        'Struktura korespondencji elektronicznej z polami nadawcy, odbiorcy, tematu i daty wiadomości',
        'Potoczny lub negocjacyjny język rozmowy handlowej dotyczący warunków zakupu lub realizacji',
        'Brak formalnej struktury podatkowej faktury VAT, dowodu magazynowego WZ oraz podpisanej umowy paragrafowej',
      ],
      boundaryDisambiguators: [
        'Nie jest fakturą VAT ani proformą księgową',
        'Nie jest formalnie zawartą umową ani podpisanym protokołem odbioru',
      ],
      recommendedTaxonomyKey: 'price_negotiations',
    } satisfies GatekeeperDrawer3Framework,
  },
];

/**
 * Merges immutable system categories with user-defined Firestore categories.
 * Guarantees system categories can never be overwritten, unlocked, or deleted.
 */
export function mergeGatekeeperCategories(
  customDocs: GatekeeperCategoryRecord[]
): GatekeeperCategoryRecord[] {
  const systemIds = new Set(SYSTEM_GATEKEEPER_CATEGORIES.map((c) => c.id));
  const seenIds = new Set<string>(systemIds);
  const userCategories: GatekeeperCategoryRecord[] = [];

  for (const doc of customDocs ?? []) {
    if (!doc || typeof doc !== 'object' || !doc.id) continue;
    if (systemIds.has(doc.id) || doc.id.startsWith('sys_') || doc.origin === 'SYSTEM') continue;
    if (seenIds.has(doc.id)) continue;
    seenIds.add(doc.id);
    userCategories.push({
      ...doc,
      gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
      origin: 'USER',
      locked: false,
    });
  }

  return [...SYSTEM_GATEKEEPER_CATEGORIES, ...userCategories];
}

/**
 * Formats the full active catalog (SYSTEM + fresh USER categories from Firestore)
 * into a structured prompt block for the daily Step 0 `gemini-3.5-flash` Gatekeeper.
 */
export function buildGatekeeperCatalogPrompt(categories: GatekeeperCategoryRecord[]): string {
  const lines: string[] = [];
  for (const cat of categories) {
    const baseRole =
      cat.drawer === 'DRAWER_1_SETTLEMENT_COST'
        ? `Szuflada 1 (typ bazowy: ${cat.mappedSystemDocType || 'INNY'})`
        : cat.drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS'
          ? `Szuflada 2 (typ kontraktowy: ${cat.mappedContextDocType || 'INNY_KONTEKSTOWY'}, ksiegujJakoKoszt=false)`
          : `Szuflada 3 (sekcja teczki budowy: ${cat.mappedDossierTaxonomyKey || 'site_knowledge'}, ksiegujJakoKoszt=false)`;

    const fw = cat.frameworkSpec;
    if ('accountingAndOperationalPurposePl' in fw) {
      lines.push(
        [
          `• ID: "${cat.id}" | Nazwa: "${cat.label}" | ${baseRole} | Pochodzenie: ${cat.origin}`,
          `  Funkcja: ${fw.accountingAndOperationalPurposePl}`,
          `  Relacja rozliczeniowa: ${fw.settlementRelationshipPl}`,
          `  Sygnały rozpoznawcze: ${fw.identifyingSignals.join('; ')}`,
          `  Granice odróżniające: ${fw.boundaryDisambiguators.join('; ')}`,
        ].join('\n')
      );
    } else if ('contractualConsequencesPl' in fw) {
      lines.push(
        [
          `• ID: "${cat.id}" | Nazwa: "${cat.label}" | ${baseRole} | Pochodzenie: ${cat.origin}`,
          `  Skutki kontraktowe: ${fw.contractualConsequencesPl}`,
          `  Cel weryfikacji i raportowania: ${fw.verificationAndReportingGoalPl}`,
          `  Sygnały rozpoznawcze: ${fw.identifyingSignals.join('; ')}`,
          `  Granice odróżniające: ${fw.boundaryDisambiguators.join('; ')}`,
        ].join('\n')
      );
    } else {
      lines.push(
        [
          `• ID: "${cat.id}" | Nazwa: "${cat.label}" | ${baseRole} | Pochodzenie: ${cat.origin}`,
          `  Cel analityczny dla teczki budowy: ${fw.analyticalGoalForSiteDossierPl}`,
          `  Sygnały rozpoznawcze: ${fw.identifyingSignals.join('; ')}`,
          `  Granice odróżniające: ${fw.boundaryDisambiguators.join('; ')}`,
        ].join('\n')
      );
    }
  }
  return lines.join('\n\n');
}

/**
 * Goal-Driven prompt builder for 4th-generation reasoning models (`gemini-4-*`)
 * paired with Google Search Grounding.
 *
 * Strictly avoids parenthetical answer examples to prevent anchoring bias.
 */
export function buildSeries4CategoryCompilerPrompt(params: {
  label: string;
  shortUserPrompt: string;
  drawer: GatekeeperDrawer;
  existingCategories: GatekeeperCategoryRecord[];
}): string {
  const existingSummary = params.existingCategories
    .filter((c) => c.drawer === params.drawer)
    .map((c) => `- ${c.label}`)
    .join('\n');

  const commonHeader = [
    'Jesteś ekspertem do spraw polskiego prawa budowlanego, księgowości oraz obiegu dokumentów w systemie PESAM.',
    `Twoim zadaniem jest przeanalizować nową kategorię dokumentu zdefiniowaną przez użytkownika dla: ${drawerLabelPl(params.drawer)}.`,
    'Wykorzystaj aktualną wiedzę oraz wyszukiwanie w internecie, aby rzetelnie opisać naturę tego dokumentu bez ograniczania się do powierzchownych skojarzeń.',
    '',
    `Nazwa kategorii podana przez użytkownika: ${params.label.trim()}`,
    `Opis słowny użytkownika: ${params.shortUserPrompt.trim()}`,
    '',
    'Istniejące kategorie w tej samej szufladzie (odrębność granic jest kluczowa):',
    existingSummary || '(brak)',
    '',
  ];

  if (params.drawer === 'DRAWER_1_SETTLEMENT_COST') {
    return [
      ...commonHeader,
      'CEL NADRZĘDNY: Zbadać rzeczywistą funkcję tego dokumentu w polskim obrocie gospodarczym i księgowym, tak aby codzienny klasyfikator wejściowy bezbłędnie odróżniał go od pozostałych kategorii, a silnik rozliczeń przypisał mu właściwą rolę w przepływie towarów i pieniędzy.',
      '',
      'Zwróć wyłącznie poprawny obiekt JSON zgodny ze strukturą pól poniżej:',
      '{',
      '  "accountingAndOperationalPurposePl": "Rzeczywista funkcja dokumentu w obiegu gospodarczo-księgowym oraz moment jego powstawania względem fizycznej dostawy lub wykonania usługi.",',
      '  "settlementRelationshipPl": "Relacja tego dokumentu wobec pozostałych dokumentów rozliczeniowych tego samego kontrahenta w kontekście dokumentowania kosztu, zaliczki, dostawy albo korekty.",',
      '  "identifyingSignals": ["Obiektywne cechy treści, struktury i metadanych pozwalające jednoznacznie rozpoznać ten dokument przy całościowym oglądzie."],',
      '  "boundaryDisambiguators": ["Twarde granice odróżniające ten dokument od dokumentów pokrewnych wizualnie lub tematycznie."],',
      `  "recommendedSystemDocType": "Dokładnie jedna wartość ze zbioru: ${VALID_SYSTEM_DOC_TYPES.join(' | ')}"`,
      '}',
    ].join('\n');
  }

  if (params.drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS') {
    return [
      ...commonHeader,
      'CEL NADRZĘDNY: Określić rzeczywiste konsekwencje prawne, finansowe i organizacyjne dokumentu dla procesu budowlanego, tak aby moduł rozliczeń oraz moduł raportowania wiedziały, jakich zobowiązań, praw lub ryzyk należy pilnować przy dalszej obsłudze kontrahenta.',
      '',
      'Zwróć wyłącznie poprawny obiekt JSON zgodny ze strukturą pól poniżej:',
      '{',
      '  "contractualConsequencesPl": "Rzeczywiste skutki, jakie pojawienie się tego dokumentu wywołuje w relacji między uczestnikami procesu budowlanego.",',
      '  "verificationAndReportingGoalPl": "Co moduł rozliczeń oraz moduł raportowy powinny weryfikować lub sygnalizować, gdy taki dokument znajduje się w teczce budowy.",',
      '  "identifyingSignals": ["Obiektywne cechy treści, układu oraz oświadczeń stron pozwalające rozpoznać ten dokument."],',
      '  "boundaryDisambiguators": ["Granice odróżniające ten dokument od dokumentów księgowych Szuflady 1 oraz od nieformalnej korespondencji roboczej Szuflady 3."],',
      `  "recommendedContextDocType": "Dokładnie jedna wartość ze zbioru: ${VALID_CONTEXT_DOC_TYPES.join(' | ')}"`,
      '}',
    ].join('\n');
  }

  return [
    ...commonHeader,
    'CEL NADRZĘDNY: Zdefiniować wartość analityczną i decyzyjną dokumentu dla długoterminowej pamięci budowy, tak aby ekstraktor JSON wiedział, które fakty, osoby i wielkości wyłuskać na potrzeby późniejszej oceny postępu rozmów oraz raportów zarządczych.',
    '',
    'Zwróć wyłącznie poprawny obiekt JSON zgodny ze strukturą pól poniżej:',
    '{',
    '  "analyticalGoalForSiteDossierPl": "Jaka wiedza biznesowa lub operacyjna płynie z tego typu dokumentów dla kierownictwa i rozliczeń budowy.",',
    '  "targetJsonFieldsSpec": [',
    '    {',
    '      "key": "zwiezly_klucz_camelCase_lub_snake_case",',
    '      "labelPl": "Czytelna polska etykieta pola",',
    '      "extractionGoalPl": "Dokładny cel informacyjny, jaki dana wartość wnosi do teczki wiedzy budowy."',
    '    }',
    '  ],',
    '  "identifyingSignals": ["Cechy kontekstowe pozwalające rozpoznać dokument przy oglądzie całościowym."],',
    '  "boundaryDisambiguators": ["Granice chroniące przed pomyleniem dokumentu z formalnym dokumentem księgowym lub podpisanym kontraktem."],',
    '  "recommendedTaxonomyKey": "Zwięzły klucz sekcji snake_case w rejestrze taksonomii teczki budowy."',
    '}',
  ].join('\n');
}

/**
 * Enforces hard safety invariants on dual-drawer assignments:
 * - Never allows two categories from the same drawer.
 * - Never allows two Drawer 1 (cost/settlement) categories on one document.
 * - Only triggers a human decision modal when confidence < threshold OR a valid secondary drawer exists.
 */
export function sanitizeDualDrawerAssignment(params: {
  primary: GatekeeperSecondaryAssignment;
  secondary?: GatekeeperSecondaryAssignment | null;
  threshold?: number;
}): {
  primary: GatekeeperSecondaryAssignment;
  secondary: GatekeeperSecondaryAssignment | null;
  needsHumanDecision: boolean;
  decisionReason: 'LOW_CONFIDENCE' | 'DUAL_DRAWER_PROPOSAL';
} {
  const threshold = params.threshold ?? GATEKEEPER_CONFIDENCE_THRESHOLD;
  let validSecondary: GatekeeperSecondaryAssignment | null = null;

  if (params.secondary) {
    const sameCategory = params.secondary.categoryId === params.primary.categoryId;
    const sameDrawer = params.secondary.drawer === params.primary.drawer;
    const bothCost =
      params.primary.drawer === 'DRAWER_1_SETTLEMENT_COST' &&
      params.secondary.drawer === 'DRAWER_1_SETTLEMENT_COST';
    const sufficientConfidence =
      Number.isFinite(params.secondary.confidence) &&
      params.secondary.confidence >= GATEKEEPER_SECONDARY_MIN_CONFIDENCE;

    if (!sameCategory && !sameDrawer && !bothCost && sufficientConfidence) {
      validSecondary = params.secondary;
    }
  }

  const isLowConfidence = params.primary.confidence < threshold;
  const needsHumanDecision = isLowConfidence || validSecondary !== null;
  const decisionReason: 'LOW_CONFIDENCE' | 'DUAL_DRAWER_PROPOSAL' = isLowConfidence
    ? 'LOW_CONFIDENCE'
    : 'DUAL_DRAWER_PROPOSAL';

  return {
    primary: params.primary,
    secondary: validSecondary,
    needsHumanDecision,
    decisionReason,
  };
}
