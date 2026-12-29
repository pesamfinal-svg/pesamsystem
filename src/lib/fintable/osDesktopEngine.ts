import {
  evaluateSitePurchaseRules,
  tryDeterministicConstructionCategory,
} from './categoryCatalog';
import {
  normalizeNip,
  parsePolishNumber,
  parseVatRate,
  verifyDocumentMath,
} from './mathEngine';
import { compareDocumentDates } from '../shared/date-utils';
import type {
  CanonicalColumnField,
  ConstructionSite,
  ContractorTemplate,
  DocumentCorrectionHistoryEntry,
  DocumentCorrectionWorkflow,
  EmployeeProfile,
  EmployeeSignatureReference,
  ExtractedFinancialDocument,
  FinancialLineItem,
  IncomingDocumentLineRow,
  IncomingDocumentRecord,
  MathVerificationReport,
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsDesktopDomainCategory,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsFunctionalRole,
  OsVisibleTabs,
  OsWidgetGridRect,
  OsWidgetInstanceSettings,
  OsWidgetSortField,
  PhysicalSignatureVerification,
  SignaturePolicyConfig,
  UserOsSettings,
  VirtualColumnMapping,
} from './types';
import { DEFAULT_SIGNATURE_POLICY } from './osCapabilityManual';

export interface PermissionMeta {
  key: keyof OperatorPermissions;
  label: string;
  description: string;
}

export const PERMISSION_DESCRIPTORS: PermissionMeta[] = [
  {
    key: 'canUploadDocuments',
    label: 'Wgrywanie dokumentów',
    description: 'Dodawanie skanów PDF/JPG i uruchamianie odczytu AI.',
  },
  {
    key: 'canSignDocuments',
    label: 'Podpisywanie / odbiór WZ',
    description: 'Zatwierdzanie odbioru towaru i akceptacja dokumentu w obiegu.',
  },
  {
    key: 'canApproveSignatures',
    label: 'Zatwierdzanie fizycznych podpisów',
    description:
      'Decyzje Tak/Nie dla odręcznych podpisów ze strefy niepewności oraz dopisywanie nowych wersji wzorca pracownika.',
  },
  {
    key: 'canSendToAccountingReview',
    label: 'Wysyłanie do korekty księgowej',
    description: 'Kierowanie dokumentu z uwagami do Księgowości do poprawy i zatwierdzenia.',
  },
  {
    key: 'canEditAmounts',
    label: 'Edycja kwot i pozycji',
    description: 'Ręczna zmiana cen, ilości, VAT i podsumowań na odczytanych dokumentach.',
  },
  {
    key: 'canApproveCorrections',
    label: 'Zatwierdzanie korekt księgowych',
    description: 'Zapis poprawionych kwot w bazie i zamykanie zgłoszeń korekty.',
  },
  {
    key: 'canManageTemplates',
    label: 'Zarządzanie wzorcami i regułami',
    description: 'Zapisywanie wzorców dostawców, zasad budowy i zakładek Lupy AI.',
  },
  {
    key: 'canDeleteDocuments',
    label: 'Usuwanie dokumentów z bazy',
    description: 'Trwałe usuwanie wpisów oraz ich skanów z rejestru.',
  },
  {
    key: 'canManagePermissions',
    label: 'Zmiana uprawnień użytkowników',
    description: 'Konfiguracja ról i dostępów dla pozostałych pracowników w QDŁATY OS.',
  },
  {
    key: 'canDecideManagerSignature',
    label: 'Decyzja o podpisie kierownika',
    description:
      'Wybór przy wgrywaniu i weryfikacji: wyślij do podpisu kierownika, podpis na papierze lub nie wymaga podpisu (z zapisem reguły w szablonie).',
  },
];

export function isSystemAppKind(kind: OsDesktopWidgetKind): boolean {
  return kind.startsWith('APP_');
}

export type WidgetTier = 'HERO' | 'PRIMARY_APP' | 'SECONDARY_APP' | 'WIDGET';
export type WidgetRequiredPermission =
  | keyof OperatorPermissions
  | 'ADMIN_ONLY'
  | 'SETTLEMENTS_TAB'
  | 'MONTHLY_REPORTS_TAB';

export const OS_DESKTOP_LAYOUT_VERSION = 2;

export const OS_DOMAIN_META: Record<
  OsDesktopDomainCategory,
  { label: string; shortLabel: string; description: string }
> = {
  INGEST: {
    label: 'Wgrywanie i Potok',
    shortLabel: 'Wgrywanie',
    description: 'Dodawanie dokumentów, licznik wgrań, kolejka zadań z Androida i wyjątki odczytu.',
  },
  DOCUMENTS: {
    label: 'Dokumenty i Obieg',
    shortLabel: 'Dokumenty',
    description: 'Wyszukiwanie, segregacja po budowach/typach/kontrahentach, podpisy i korekty.',
  },
  SITES: {
    label: 'Budowy i Zasady',
    shortLabel: 'Budowy',
    description: 'Przegląd inwestycji, kierownicy, aliasy, zasady zakupowe (rules) i rozliczenia WZ ↔ FV.',
  },
  ANALYTICS: {
    label: 'Koszty i Raporty',
    shortLabel: 'Raporty',
    description: 'Raport miesięczny szefa, wykresy wydatków oraz zapisane raporty AI.',
  },
  SYSTEM_CONFIG: {
    label: 'Kartoteki i OCR',
    shortLabel: 'Kartoteki',
    description: 'Wzorce dostawców, pracownicy i wzory podpisów, analizator fiszek oraz reguły audytu.',
  },
  MESSENGER: {
    label: 'Messenger',
    shortLabel: 'Messenger',
    description: 'Komunikator z kierownikami (powiadomienia Push na aplikację, notatki głosowe → tekst, dopisywanie do JSON WZ i Łańcucha Wiedzy).',
  },
  STAFF_AND_SETTINGS: {
    label: 'Pracownicy i Ustawienia',
    shortLabel: 'Pracownicy',
    description: 'Zarządzanie rolami OS, widocznością pulpitów, budowami kierowników, urządzeniami i wzorami podpisów SVG.',
  },
};

export interface BuiltinWidgetCatalogEntry {
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>;
  category: 'APP' | 'WIDGET';
  domain: OsDesktopDomainCategory;
  tier?: WidgetTier;
  requiredPermission?: WidgetRequiredPermission;
  defaultTileMode: 'ICON' | 'EXPANDED';
  defaultTitle: string;
  description: string;
  purposeLabel: string;
  dataControlledLabel: string;
  allowMultipleInstances?: boolean;
  configurableFields?: Array<'datePreset' | 'siteFilter' | 'sourceFilter' | 'docTypes' | 'groupBy' | 'staleThresholdMinutes'>;
  defaultColSpan: 1 | 2;
  defaultSortBy: OsWidgetSortField;
}

export const BUILTIN_WIDGET_CATALOG: BuiltinWidgetCatalogEntry[] = [
  // ── 1. WGRYWANIE I POTOK ──
  {
    kind: 'HERO_UPLOAD_DROPZONE',
    category: 'WIDGET',
    domain: 'INGEST',
    tier: 'HERO',
    requiredPermission: 'canUploadDocuments',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Strefa wgrywania dokumentów',
    description: 'Przeciągnij jeden lub wiele plików PDF/JPG z opcjonalnym przypisaniem budowy.',
    purposeLabel: 'Szybkie wprowadzenie WZ/FV z dysku do obiegu z rejestracją zadania.',
    dataControlledLabel: 'Pliki wsadowe, opcjonalna budowa docelowa',
    configurableFields: ['siteFilter'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'INGEST_COUNTER_KPI',
    category: 'WIDGET',
    domain: 'INGEST',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Licznik i bilans wgrań',
    description: 'Ile dokumentów wgrano dziś / w 7 dni / w miesiącu z podziałem na Android vs Web i typ.',
    purposeLabel: 'Szybki obraz ruchu dokumentów i tego, ile wymaga uwagi Biura.',
    dataControlledLabel: 'Okres czasu, kanał (Android / Web), typ dokumentu',
    allowMultipleInstances: true,
    configurableFields: ['datePreset', 'sourceFilter', 'siteFilter'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'MOBILE_TASK_MONITOR',
    category: 'WIDGET',
    domain: 'INGEST',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Monitor zadań (Android / Web)',
    description: 'Rejestr taskId ze statusem, historią wszystkich prób i przyciskiem „Pobierz dane”.',
    purposeLabel: 'Kontrola czy dokumenty wysłane z telefonów kierowców dotarły do końca.',
    dataControlledLabel: 'Status zadania, historia prób, próg alarmu, źródło',
    allowMultipleInstances: true,
    configurableFields: ['sourceFilter', 'siteFilter', 'staleThresholdMinutes'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'OCR_EXCEPTIONS_QUEUE',
    category: 'WIDGET',
    domain: 'INGEST',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wyjątki odczytu (do Fiszek)',
    description: 'Nowe wzorce dostawców, błędy kwot i niepewne przypisania budowy po wgraniu.',
    purposeLabel: 'Wyłapanie tylko tych świeżych dokumentów, które wymagają ręcznego sprawdzenia.',
    dataControlledLabel: 'Budowa, źródło (Android / Web)',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter', 'sourceFilter'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },

  // ── 2. DOKUMENTY I OBIEG ──
  {
    kind: 'LIVE_QUEUES_BAR',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'HERO',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Kolejki decyzyjne dnia',
    description: '4 klikalne liczniki: do księgowej, od kierowcy, podpisy Tak/Nie i otwarte WZ ↔ FV.',
    purposeLabel: 'Natychmiastowe przefiltrowanie dokumentów czekających na decyzję człowieka.',
    dataControlledLabel: 'Status obiegu, spory, otwarte WZ',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_DOCUMENT_EXPLORER',
    category: 'APP',
    domain: 'DOCUMENTS',
    tier: 'PRIMARY_APP',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Centrum Dokumentów i Obieg',
    description: 'Segregacja po budowach, typach, kontrahentach i miesiącach, podgląd skanu i wyszukiwarka pozycji.',
    purposeLabel: 'Jedno miejsce do szukania, filtrowania, podpisywania i dyskusji o dokumentach.',
    dataControlledLabel: 'Budowa, typ, kontrahent, miesiąc, źródło, rozliczenie, towary',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter', 'sourceFilter', 'groupBy', 'datePreset'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'ITEM_CATALOG',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wyszukiwarka materiałów i cen',
    description: 'Szukaj konkretnych towarów, kodów GTIN i cen jednostkowych ze wszystkich WZ/FV.',
    purposeLabel: 'Szybka odpowiedź: kiedy, na jakiej fakturze i po ile kupiliśmy dany materiał.',
    dataControlledLabel: 'Nazwa towaru, GTIN, kategoria, budowa',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter', 'datePreset'],
    defaultColSpan: 2,
    defaultSortBy: 'gross',
  },
  {
    kind: 'SIGNATURE_APPROVALS',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'WIDGET',
    requiredPermission: 'canApproveSignatures',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Podpisy ze skanów (Tak / Nie)',
    description: 'Odręczne podpisy ze strefy niepewności do szybkiej decyzji i nauki wzorca.',
    purposeLabel: 'Potwierdzenie kto fizycznie odebrał towar na budowie.',
    dataControlledLabel: 'Wycinki podpisów oczekujące na decyzję',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APPROVAL_CORRECTIONS',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Korekty księgowe i odbiory',
    description: 'Lista dokumentów wysłanych do poprawy księgowej lub czekających na podpis.',
    purposeLabel: 'Domknięcie poprawek kwot i akceptacji bez szukania po całym rejestrze.',
    dataControlledLabel: 'Budowa, status korekty/podpisu',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'INCOMING_FEED',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Szybka lista dokumentów',
    description: 'Kompaktowa lista WZ i faktur z filtrem typu, sortowaniem i otwieraniem skanu.',
    purposeLabel: 'Lekki podgląd ostatnich pozycji na dowolnym pulpicie.',
    dataControlledLabel: 'Budowa, typ, okres, źródło',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter', 'datePreset', 'sourceFilter', 'docTypes'],
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_DATABASE',
    category: 'APP',
    domain: 'DOCUMENTS',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Widok tabelaryczny (Archiwum)',
    description: 'Klasyczne tabele rejestru, kosztów oraz eksport zbiorczy CSV.',
    purposeLabel: 'Zestawienia tabelaryczne i eksport danych do Excela.',
    dataControlledLabel: 'Pełne tabele dokumentów i pozycji',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },

  // ── 3. BUDOWY I ZASADY ──
  {
    kind: 'SITES_OVERVIEW_GRID',
    category: 'WIDGET',
    domain: 'SITES',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Przegląd budów (karty)',
    description: 'Wszystkie inwestycje: kierownik, suma kosztów, otwarte WZ, liczba zasad i alertów.',
    purposeLabel: 'Wybór i szybka ocena stanu każdej budowy z jednego widoku.',
    dataControlledLabel: 'Budowy, kierownicy, koszty, statusy WZ',
    defaultColSpan: 2,
    defaultSortBy: 'name',
  },
  {
    kind: 'SITE_SETTINGS_AND_RULES',
    category: 'WIDGET',
    domain: 'SITES',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Ustawienia budowy i zasady (Rules)',
    description: 'Kierownik budowy, aliasy rozpoznawania oraz zasady zakupowe szefa po polsku.',
    purposeLabel: 'Zarządzanie regułami zakupowymi i parametrami wybranej inwestycji.',
    dataControlledLabel: 'Kierownik, aliasy OCR, zasady zakupowe',
    defaultColSpan: 2,
    defaultSortBy: 'name',
  },
  {
    kind: 'RULE_ALERTS',
    category: 'WIDGET',
    domain: 'SITES',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Alerty naruszeń zasad budowy',
    description: 'Pozycje zakupowe naruszające wytyczne (rules) przypisane do danej budowy.',
    purposeLabel: 'Natychmiastowe wyłapanie niedozwolonych zakupów na budowach.',
    dataControlledLabel: 'Budowa, ostrzeżenia i blokady zasad',
    allowMultipleInstances: true,
    configurableFields: ['siteFilter'],
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'SITE_SETTLEMENT_STATUS',
    category: 'WIDGET',
    domain: 'SITES',
    tier: 'WIDGET',
    requiredPermission: 'SETTLEMENTS_TAB',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Stan rozliczeń WZ ↔ FV',
    description: 'Podsumowanie otwartych dostaw WZ i wypracowanych rabatów dla wybranej budowy.',
    purposeLabel: 'Sprawdzenie ile WZ czeka jeszcze na fakturę i uruchomienie parowania.',
    dataControlledLabel: 'Budowa, otwarte WZ, rabaty netto',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_SETTLEMENTS',
    category: 'APP',
    domain: 'SITES',
    tier: 'PRIMARY_APP',
    requiredPermission: 'SETTLEMENTS_TAB',
    defaultTileMode: 'ICON',
    defaultTitle: 'Silnik rozliczeń (WZ ↔ FV)',
    description: 'Pełny ekran parowania dokumentów WZ z fakturami VAT i rabatami dostawców.',
    purposeLabel: 'Szczegółowe rozliczanie dostaw z fakturami dla danej budowy.',
    dataControlledLabel: 'Pozycje WZ, faktury VAT, schematy dostawców',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_DIRECTOR_DESK',
    category: 'APP',
    domain: 'SITES',
    tier: 'PRIMARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Pulpit Dyrekcji (DYREKCJA)',
    description:
      'Arkusz a\'la Excel dla Dyrektora: spięte rozliczenia FV ↔ WZ, przypisany raport AI, kategorie, przepisywanie budów, notatki i podpis do Szefa.',
    purposeLabel: 'Praca Dyrekcji na spiętych rozliczeniach i przekazywanie dalej do Prezesa.',
    dataControlledLabel: 'Raporty rozliczeń, kategorie pozycji, budowy, notatki Dyrektora, raport AI',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_SITES',
    category: 'APP',
    domain: 'SITES',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Pełna lista budów (edycja)',
    description: 'Oddzielny widok do dodawania nowych budów i testowania dopasowania aliasów.',
    purposeLabel: 'Administracja słownikiem wszystkich inwestycji.',
    dataControlledLabel: 'Nazwy budów, aliasy, reguły',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },

  // ── 4. KOSZTY I RAPORTY ──
  {
    kind: 'APP_MONTHLY_REPORT',
    category: 'APP',
    domain: 'ANALYTICS',
    tier: 'PRIMARY_APP',
    requiredPermission: 'MONTHLY_REPORTS_TAB',
    defaultTileMode: 'ICON',
    defaultTitle: 'Raport Miesięczny Szefa',
    description: 'Interaktywne zamknięcie miesiąca (budowa / podwykonawca), podpis cyfrowy i PDF A4.',
    purposeLabel: 'Gotowe rozliczenie finansowe miesiąca do zatwierdzenia i druku.',
    dataControlledLabel: 'Miesiąc, budowa, kontrahent, korekty ręczne',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'SITE_COSTS',
    category: 'WIDGET',
    domain: 'ANALYTICS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Koszty według budów',
    description: 'Ranking inwestycji netto/brutto, wykres porównawczy i przejście do rozliczenia.',
    purposeLabel: 'Porównanie wydatków między inwestycjami w wybranym okresie.',
    dataControlledLabel: 'Okres, typ dokumentu, budowa',
    allowMultipleInstances: true,
    configurableFields: ['datePreset', 'docTypes'],
    defaultColSpan: 1,
    defaultSortBy: 'gross',
  },
  {
    kind: 'SUPPLIER_COSTS',
    category: 'WIDGET',
    domain: 'ANALYTICS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wydatki u dostawców i podwykonawców',
    description: 'Zestawienie zakupów w hurtowniach i u podwykonawców z wykresem porównawczym.',
    purposeLabel: 'Kontrola u kogo firma wydaje najwięcej pieniędzy.',
    dataControlledLabel: 'Okres, budowa, typ dokumentu',
    allowMultipleInstances: true,
    configurableFields: ['datePreset', 'siteFilter', 'docTypes'],
    defaultColSpan: 1,
    defaultSortBy: 'gross',
  },

  // ── 5. KARTOTEKI I OCR ──
  {
    kind: 'APP_TEMPLATES',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canManageTemplates',
    defaultTileMode: 'ICON',
    defaultTitle: 'Wzorce Kontrahentów (OCR)',
    description: 'Szablony odczytu dostawców, reguły i mapowanie kolumn z faktur/WZ.',
    purposeLabel: 'Zarządzanie nauczonymi szablonami hurtowni.',
    dataControlledLabel: 'Szablony dostawców, wersje schematów',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_EMPLOYEES',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Pracownicy i Wzory Podpisów',
    description: 'Kartoteka osób i wzorce podpisów odręcznych (v1, v2…) do automatycznego rozpoznawania.',
    purposeLabel: 'Utrzymanie bazy wzorów podpisów odbiorców.',
    dataControlledLabel: 'Profile pracowników, warianty podpisów',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_UPLOAD',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canUploadDocuments',
    defaultTileMode: 'ICON',
    defaultTitle: 'Analizator Fiszek OCR',
    description: 'Pełny podgląd pojedynczego skanu z fiszkami odczytu i szczegółowym audytem pól.',
    purposeLabel: 'Diagnostyka i ręczna korekta odczytu problematycznych skanów.',
    dataControlledLabel: 'Pojedynczy dokument i jego pola',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_MATH_SKILLS',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canManageTemplates',
    defaultTileMode: 'ICON',
    defaultTitle: 'Reguły Audytu Matematycznego',
    description: 'Podgląd zamrożonych reguł weryfikacji cen, rabatów i stawek VAT.',
    purposeLabel: 'Transparentny podgląd zasad pilnujących poprawności rachunków.',
    dataControlledLabel: 'Lista reguł audytu VAT i kwot',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_GATEKEEPERS',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canManageTemplates',
    defaultTileMode: 'ICON',
    defaultTitle: 'Bramkarze',
    description: 'Zarządzanie Bramkarzem Wejściowym (Krok 0), 3 szufladami dokumentów i kompilacją nowych kategorii modelem serii 4.',
    purposeLabel: 'Klasyfikacja kontekstowa dokumentów przed OCR i izolacja kosztów od wiedzy budowy.',
    dataControlledLabel: 'Kategorie systemowe i własne Bramkarzy (gatekeeper_categories)',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_ANDROID_APK',
    category: 'APP',
    domain: 'SYSTEM_CONFIG',
    tier: 'SECONDARY_APP',
    requiredPermission: 'ADMIN_ONLY',
    defaultTileMode: 'ICON',
    defaultTitle: 'Aplikacja Android (APK)',
    description: 'Pobierz aktualną wersję PESAM PLAC (.apk) lub wgraj nowe wydanie.',
    purposeLabel: 'Dystrybucja aplikacji mobilnej dla kierowców.',
    dataControlledLabel: 'Wydanie APK',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'OS_MESSENGER',
    category: 'WIDGET',
    domain: 'MESSENGER',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Messenger PESAM',
    description: 'Komunikator z kierownikami i biurem: powiadomienia Push FCM, notatki głosowe na tekst oraz dopisywanie ustaleń do JSON WZ i Łańcucha Wiedzy.',
    purposeLabel: 'Szybkie ponaglenia o podpisy WZ i pytania do kierowników z aplikacją mobilną.',
    dataControlledLabel: 'Wiadomości, Push FCM, kontekst budowy i WZ/FV',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'OS_STAFF_AND_SETTINGS',
    category: 'WIDGET',
    domain: 'STAFF_AND_SETTINGS',
    tier: 'WIDGET',
    requiredPermission: 'canManagePermissions',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Pracownicy, Pulpity i Podpisy',
    description: 'Jednoekranowy panel zarządzania rolami OS, widocznością pulpitów, budowami kierowników, urządzeniami i wzorami podpisów SVG.',
    purposeLabel: 'Konfiguracja dostępów i kartoteki podpisów wszystkich użytkowników PESAM w jednym miejscu.',
    dataControlledLabel: 'Role OS, pulpity, klocki, budowy kierowników, telefony, urządzenia, podpisy SVG',
    defaultColSpan: 2,
    defaultSortBy: 'name',
  },
  {
    kind: 'OPEN_DOCS_AGING_KPI',
    category: 'WIDGET',
    domain: 'DOCUMENTS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wiek otwartych dokumentów (Aging)',
    description: 'Grupuje nierozliczone WZ i FV wg wieku (0–7, 8–14, 15–30, 30+ dni) i wskazuje zaległości.',
    purposeLabel: 'Wczesne wykrywanie dokumentów zalegających bez faktury lub rozliczenia.',
    dataControlledLabel: 'Otwarte WZ i FV, daty wystawienia',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'SETTLEMENT_AI_QUALITY_KPI',
    category: 'WIDGET',
    domain: 'SITES',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Skuteczność AI i Poprawki (Match Rate)',
    description: 'Pokazuje % automatycznych dopasowań AI, poprawki ręczne (Human Override Rate), wyjątki i zgodność podpisów.',
    purposeLabel: 'Ocena jakości schematów dostawców oraz skali ręcznych interwencji Biura.',
    dataControlledLabel: 'Raporty rozliczeń WZ↔FV, korekty, podpisy',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'COMPLIANCE_AND_SOD_KPI',
    category: 'WIDGET',
    domain: 'ANALYTICS',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Zgodność i Audyt (Podpisy, Reguły, Role)',
    description: 'Zbiorczy wskaźnik podpisów, naruszeń reguł zakupowych budowy (Rules) oraz rozdziału ról (SoD).',
    purposeLabel: 'Kontrola zgodności procesu obiegu dokumentów dla Dyrekcji i Szefa.',
    dataControlledLabel: 'Podpisy, naruszenia Rules, rozdział ról wgrania/akceptacji',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
];

export function isWidgetAllowedForOperator(
  kind: OsDesktopWidgetKind,
  permissions: OperatorPermissions,
  isAdmin: boolean,
  visibleTabs?: OsVisibleTabs
): boolean {
  if (kind === 'CUSTOM_FUNCTION') return true;
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  if (!meta) return true;
  if (!meta.requiredPermission) return true;
  if (isAdmin) return true;

  switch (meta.requiredPermission) {
    case 'ADMIN_ONLY':
      return false;
    case 'SETTLEMENTS_TAB':
      return Boolean(visibleTabs?.settlements);
    case 'MONTHLY_REPORTS_TAB':
      return Boolean(visibleTabs?.monthlyReports || visibleTabs?.settlements);
    default:
      return Boolean(permissions[meta.requiredPermission]);
  }
}

export function getDefaultPermissionsForRole(role: OperatorRole): OperatorPermissions {
  switch (role) {
    case 'BIURO':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: true,
        canApproveCorrections: true,
        canSendToAccountingReview: true,
        canManageTemplates: true,
        canDeleteDocuments: true,
        canManagePermissions: false,
        canDecideManagerSignature: true,
      };
    case 'SZEF':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: true,
        canDeleteDocuments: true,
        canManagePermissions: true,
        canDecideManagerSignature: false,
      };
    case 'KIEROWNIK':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: false,
        canDeleteDocuments: false,
        canManagePermissions: false,
        canDecideManagerSignature: false,
      };
    case 'ZAOPATRZENIE':
      return {
        canUploadDocuments: true,
        canSignDocuments: false,
        canApproveSignatures: false,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: false,
        canDeleteDocuments: false,
        canManagePermissions: false,
        canDecideManagerSignature: true,
      };
    default:
      return {
        canUploadDocuments: true,
        canSignDocuments: false,
        canApproveSignatures: false,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: false,
        canDeleteDocuments: false,
        canManagePermissions: false,
        canDecideManagerSignature: false,
      };
  }
}

function makeAppShortcutWidget(
  id: string,
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>
): OsDesktopWidgetConfig {
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  return {
    id,
    kind,
    title: meta?.defaultTitle ?? kind,
    colSpan: 1,
    sortBy: meta?.defaultSortBy ?? 'date',
    sortDir: 'desc',
    tileMode: 'ICON',
  };
}

export function getDefaultOsWidgetsForRole(role: OperatorRole): OsDesktopWidgetConfig[] {
  switch (role) {
    case 'SZEF':
      return [
        makeAppShortcutWidget('app_szef_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_szef_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_szef_settlements', 'APP_SETTLEMENTS'),
        makeAppShortcutWidget('app_szef_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_szef_sites', 'APP_SITES'),
        makeAppShortcutWidget('app_szef_templates', 'APP_TEMPLATES'),
        makeAppShortcutWidget('app_szef_math', 'APP_MATH_SKILLS'),
        makeAppShortcutWidget('app_szef_gatekeepers', 'APP_GATEKEEPERS'),
        makeAppShortcutWidget('app_szef_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_szef_sites',
          kind: 'SITE_COSTS',
          title: 'Koszty według budów',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
        {
          id: 'w_szef_approvals',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'Obieg podpisów i korekt księgowych',
          colSpan: 1,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'BIURO':
      return [
        makeAppShortcutWidget('app_biuro_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_biuro_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_biuro_settlements', 'APP_SETTLEMENTS'),
        makeAppShortcutWidget('app_biuro_templates', 'APP_TEMPLATES'),
        makeAppShortcutWidget('app_biuro_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_biuro_sites', 'APP_SITES'),
        {
          id: 'w_biuro_corrections',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'Kolejka korekt księgowych i podpisów',
          colSpan: 1,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
        {
          id: 'w_biuro_suppliers',
          kind: 'SUPPLIER_COSTS',
          title: 'Wydatki u dostawców',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'KIEROWNIK':
      return [
        makeAppShortcutWidget('app_kier_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_kier_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_kier_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_kier_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_kier_approvals',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'WZ do podpisu i korekty',
          colSpan: 2,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'ZAOPATRZENIE':
    default:
      return [
        makeAppShortcutWidget('app_zaop_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_zaop_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_zaop_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_zaop_suppliers',
          kind: 'SUPPLIER_COSTS',
          title: 'Wydatki u dostawców',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];
  }
}

const ANALYTICS_FORBIDDEN_DUPLICATE_KINDS = new Set<OsDesktopWidgetKind>([
  'APPROVAL_CORRECTIONS',
  'SIGNATURE_APPROVALS',
  'RULE_ALERTS',
]);

function makeExpandedWidget(
  id: string,
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
  colSpan: 1 | 2
): OsDesktopWidgetConfig {
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  return {
    id,
    kind,
    title: meta?.defaultTitle ?? kind,
    colSpan,
    sortBy: meta?.defaultSortBy ?? 'date',
    sortDir: 'desc',
    tileMode: 'EXPANDED',
  };
}

/**
 * Predefiniowane szablony pulpitów domenowych przy kliknięciu „+ Nowy pulpit”.
 */
export const DESKTOP_PAGE_TEMPLATES: {
  id: string;
  name: string;
  description: string;
  domain: OsDesktopDomainCategory;
  buildWidgets: (role: OperatorRole) => OsDesktopWidgetConfig[];
}[] = [
  {
    id: 'tpl_ingest',
    name: 'Wgrywanie i Potok',
    description: 'Strefa wrzucania plików, licznik wgrań, monitor zadań Android/Web i wyjątki odczytu.',
    domain: 'INGEST',
    buildWidgets: () => [
      makeExpandedWidget('w_ing_dropzone', 'HERO_UPLOAD_DROPZONE', 2),
      makeExpandedWidget('w_ing_counter', 'INGEST_COUNTER_KPI', 2),
      makeExpandedWidget('w_ing_tasks', 'MOBILE_TASK_MONITOR', 1),
      makeExpandedWidget('w_ing_exc', 'OCR_EXCEPTIONS_QUEUE', 1),
    ],
  },
  {
    id: 'tpl_documents',
    name: 'Dokumenty i Obieg',
    description: 'Centrum Dokumentów z folderami obiegu, filtrami, podpisami i zmianą budowy na jednym ekranie.',
    domain: 'DOCUMENTS',
    buildWidgets: (role) => [
      makeExpandedWidget('w_doc_explorer', 'APP_DOCUMENT_EXPLORER', 2),
      makeAppShortcutWidget('w_doc_catalog', 'ITEM_CATALOG'),
      ...(role === 'SZEF' || role === 'BIURO' || role === 'KIEROWNIK'
        ? [makeAppShortcutWidget('w_doc_sig', 'SIGNATURE_APPROVALS')]
        : []),
    ],
  },
  {
    id: 'tpl_sites',
    name: 'Budowy i Zasady',
    description: 'Zunifikowany pulpit inwestycji: karty budów, kierownicy, zasady zakupowe i alerty naruszeń.',
    domain: 'SITES',
    buildWidgets: () => [
      makeExpandedWidget('w_site_overview', 'SITES_OVERVIEW_GRID', 2),
    ],
  },
  {
    id: 'tpl_settlements',
    name: 'Rozliczenia',
    description: 'Tablica informacyjna budów (strzałki ←/→, dokumenty, statusy) i przejście do rozliczania WZ ↔ FV.',
    domain: 'SITES',
    buildWidgets: () => [
      makeExpandedWidget('w_settlement_status', 'SITE_SETTLEMENT_STATUS', 2),
    ],
  },
  {
    id: 'tpl_analytics',
    name: 'Koszty i Raporty',
    description: 'Raport miesięczny szefa oraz wykresy wydatków według budów i dostawców.',
    domain: 'ANALYTICS',
    buildWidgets: (role) => [
      ...(role === 'SZEF' || role === 'BIURO'
        ? [makeAppShortcutWidget('app_monthly_report', 'APP_MONTHLY_REPORT')]
        : []),
      makeExpandedWidget('w_an_sites', 'SITE_COSTS', 1),
      makeExpandedWidget('w_an_suppliers', 'SUPPLIER_COSTS', 1),
    ],
  },
  {
    id: 'tpl_registry',
    name: 'Kartoteki i OCR',
    description: 'Wzorce dostawców, analizator fiszek, reguły audytu oraz aplikacja Android (APK).',
    domain: 'SYSTEM_CONFIG',
    buildWidgets: (role) => [
      ...(role === 'SZEF' || role === 'BIURO'
        ? [makeAppShortcutWidget('app_templates', 'APP_TEMPLATES')]
        : []),
      makeAppShortcutWidget('app_upload', 'APP_UPLOAD'),
      ...(role === 'SZEF' || role === 'BIURO'
        ? [
            makeAppShortcutWidget('app_math_skills', 'APP_MATH_SKILLS'),
            makeAppShortcutWidget('app_gatekeepers', 'APP_GATEKEEPERS'),
          ]
        : []),
      ...(role === 'SZEF' ? [makeAppShortcutWidget('app_android_apk', 'APP_ANDROID_APK')] : []),
    ],
  },
  {
    id: 'tpl_staff_settings',
    name: 'Pracownicy i Ustawienia',
    description: 'Zarządzanie rolami OS, widocznością pulpitów, budowami kierowników, urządzeniami i podpisami SVG.',
    domain: 'STAFF_AND_SETTINGS',
    buildWidgets: () => [
      makeExpandedWidget('w_staff_settings_main', 'OS_STAFF_AND_SETTINGS', 2),
    ],
  },
];

/**
 * Zwraca komplet kanonicznych 7 pulpitów QDŁATY OS z flagą `enabled` wyznaczoną jako
 * suma logiczna (OR) wszystkich ról przypisanych pracownikowi (np. ADMIN + MAGAZYNIER + KIEROWCA).
 */
export function buildDefaultPagesForOsRoles(roles: OsFunctionalRole[]): OsDesktopPage[] {
  const roleSet = new Set<OsFunctionalRole>(roles.length > 0 ? roles : ['KIEROWCA']);
  const isAdminRole = roleSet.has('ADMIN');
  const isExecutive = isAdminRole || roleSet.has('SZEF') || roleSet.has('DYREKTOR');
  const isOffice = isExecutive || roleSet.has('BIURO');
  const isManager = isOffice || roleSet.has('KIEROWNIK');

  const ingestEnabled = true;
  const documentsEnabled = isManager;
  const sitesEnabled = isManager;
  const analyticsEnabled = isOffice;
  const registryEnabled = isOffice;
  const messengerEnabled = true;
  const staffEnabled = isAdminRole;

  return [
    {
      id: 'page_ingest',
      name: 'Wgrywanie i Potok',
      enabled: ingestEnabled,
      widgets: [
        makeExpandedWidget('w_ing_dropzone', 'HERO_UPLOAD_DROPZONE', 2),
        makeExpandedWidget('w_ing_counter', 'INGEST_COUNTER_KPI', 2),
        makeExpandedWidget('w_ing_tasks', 'MOBILE_TASK_MONITOR', 1),
        makeExpandedWidget('w_ing_exc', 'OCR_EXCEPTIONS_QUEUE', 1),
      ],
    },
    {
      id: 'page_documents',
      name: 'Dokumenty i Obieg',
      enabled: documentsEnabled,
      widgets: [
        makeExpandedWidget('w_doc_explorer', 'APP_DOCUMENT_EXPLORER', 2),
        makeAppShortcutWidget('w_doc_catalog', 'ITEM_CATALOG'),
        ...(isManager
          ? [makeAppShortcutWidget('w_doc_sig', 'SIGNATURE_APPROVALS')]
          : []),
      ],
    },
    {
      id: 'page_sites',
      name: 'Budowy i Zasady',
      enabled: sitesEnabled,
      widgets: [
        makeExpandedWidget('w_site_overview', 'SITES_OVERVIEW_GRID', 2),
      ],
    },
    {
      id: 'page_settlements',
      name: 'Rozliczenia',
      enabled: isOffice,
      widgets: [
        makeExpandedWidget('w_settlement_status', 'SITE_SETTLEMENT_STATUS', 2),
        makeExpandedWidget('w_settlement_ai_quality', 'SETTLEMENT_AI_QUALITY_KPI', 2),
      ],
    },
    {
      id: 'page_director',
      name: 'Dyrekcja',
      enabled: isOffice,
      widgets: [
        makeExpandedWidget('w_director_desk_main', 'APP_DIRECTOR_DESK', 2),
      ],
    },
    {
      id: 'page_analytics',
      name: 'Koszty i Raporty',
      enabled: analyticsEnabled,
      widgets: [
        ...(isOffice
          ? [makeAppShortcutWidget('app_monthly_report', 'APP_MONTHLY_REPORT')]
          : []),
        makeExpandedWidget('w_an_sites', 'SITE_COSTS', 1),
        makeExpandedWidget('w_an_suppliers', 'SUPPLIER_COSTS', 1),
      ],
    },
    {
      id: 'page_registry',
      name: 'Kartoteki i OCR',
      enabled: registryEnabled,
      widgets: [
        makeAppShortcutWidget('app_templates', 'APP_TEMPLATES'),
        makeAppShortcutWidget('app_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_math_skills', 'APP_MATH_SKILLS'),
        makeAppShortcutWidget('app_gatekeepers', 'APP_GATEKEEPERS'),
        ...(isAdminRole ? [makeAppShortcutWidget('app_android_apk', 'APP_ANDROID_APK')] : []),
      ],
    },
    {
      id: 'page_messenger',
      name: 'Messenger',
      enabled: messengerEnabled,
      widgets: [makeExpandedWidget('w_messenger_main', 'OS_MESSENGER', 2)],
    },
    {
      id: 'page_staff_settings',
      name: 'Pracownicy i Ustawienia',
      enabled: staffEnabled,
      widgets: [makeExpandedWidget('w_staff_settings_main', 'OS_STAFF_AND_SETTINGS', 2)],
    },
  ];
}

/**
 * Domyślne widoczne pulpity domenowe dla pojedynczej roli OperatorRole:
 * - SZEF (Admin): wszystkie 7 pulpitów (łącznie z Pracownicy i Ustawienia)
 * - BIURO: 6 pulpitów (bez Pracownicy i Ustawienia)
 * - KIEROWNIK: Wgrywanie i Potok, Dokumenty i Obieg, Budowy i Zasady, Messenger
 * - ZAOPATRZENIE / PRACOWNIK: Wgrywanie i Potok, Messenger
 */
export function getDefaultOsPagesForRole(role: OperatorRole): OsDesktopPage[] {
  let roles: OsFunctionalRole[];
  switch (role) {
    case 'SZEF':
      roles = ['ADMIN'];
      break;
    case 'BIURO':
      roles = ['BIURO'];
      break;
    case 'KIEROWNIK':
      roles = ['KIEROWNIK'];
      break;
    case 'ZAOPATRZENIE':
      roles = ['MAGAZYNIER', 'KIEROWCA'];
      break;
    case 'PRACOWNIK':
    default:
      roles = ['KIEROWCA'];
      break;
  }
  return buildDefaultPagesForOsRoles(roles).filter((p) => p.enabled !== false);
}

/**
 * Filtruje pulpity i ich klocki dla konkretnego użytkownika —
 * wyłączone pulpity (`enabled === false`) oraz pulpity bez dozwolonych klocków
 * całkowicie znikają z górnego paska pracownika.
 */
export function filterVisiblePagesForViewer(
  pages: OsDesktopPage[],
  permissions: OperatorPermissions,
  isAdmin: boolean,
  visibleTabs?: OsVisibleTabs,
  includeDisabledForEditor = false
): OsDesktopPage[] {
  if (includeDisabledForEditor) {
    return pages;
  }
  const result: OsDesktopPage[] = [];
  for (const p of pages) {
    if (p.enabled === false) continue;
    const allowedWidgets = (p.widgets ?? []).filter((w) =>
      isWidgetAllowedForOperator(w.kind, permissions, isAdmin, visibleTabs)
    );
    if (allowedWidgets.length === 0) continue;
    result.push({
      ...p,
      widgets: allowedWidgets,
    });
  }
  return result;
}

/**
 * Zwraca aktywne nazwane pulpity użytkownika.
 * Automatycznie migruje starsze konta (`layoutVersion !== 2`) na czysty układ domenowy,
 * zachowując 100% zapisanych własnych funkcji AI (`CUSTOM_FUNCTION`) na pulpicie „Koszty i Raporty”.
 */
export function resolveOsDesktopPages(
  settings: UserOsSettings,
  role: OperatorRole
): OsDesktopPage[] {
  const canManageStaff = role === 'SZEF' || Boolean(settings.permissions?.canManagePermissions);

  if (
    settings.layoutVersion === OS_DESKTOP_LAYOUT_VERSION &&
    Array.isArray(settings.pages) &&
    settings.pages.length > 0
  ) {
    const resolved: OsDesktopPage[] = settings.pages.map((p, idx) => ({
      id: p.id || `page_${idx + 1}`,
      name: (p.name || `Pulpit ${idx + 1}`).trim(),
      enabled: p.enabled !== false,
      widgets: Array.isArray(p.widgets) ? p.widgets : [],
    }));
    const canOpenSettlements =
      role === 'SZEF' ||
      role === 'BIURO' ||
      Boolean(settings.visibleTabs?.settlements);
    if (canOpenSettlements && !resolved.some((p) => p.id === 'page_settlements')) {
      const sitesIdx = resolved.findIndex((p) => p.id === 'page_sites');
      const settlementPage: OsDesktopPage = {
        id: 'page_settlements',
        name: 'Rozliczenia',
        enabled: true,
        widgets: [makeExpandedWidget('w_settlement_status', 'SITE_SETTLEMENT_STATUS', 2)],
      };
      if (sitesIdx >= 0) {
        resolved.splice(sitesIdx + 1, 0, settlementPage);
      } else {
        resolved.push(settlementPage);
      }
    }
    if (canOpenSettlements && !resolved.some((p) => p.id === 'page_director')) {
      const settlementsIdx = resolved.findIndex((p) => p.id === 'page_settlements');
      const directorPage: OsDesktopPage = {
        id: 'page_director',
        name: 'Dyrekcja',
        enabled: true,
        widgets: [makeExpandedWidget('w_director_desk_main', 'APP_DIRECTOR_DESK', 2)],
      };
      if (settlementsIdx >= 0) {
        resolved.splice(settlementsIdx + 1, 0, directorPage);
      } else {
        resolved.push(directorPage);
      }
    }
    if (!resolved.some((p) => p.id === 'page_messenger')) {
      resolved.push({
        id: 'page_messenger',
        name: 'Messenger',
        enabled: true,
        widgets: [makeExpandedWidget('w_messenger_main', 'OS_MESSENGER', 2)],
      });
    }
    if (canManageStaff && !resolved.some((p) => p.id === 'page_staff_settings')) {
      resolved.push({
        id: 'page_staff_settings',
        name: 'Pracownicy i Ustawienia',
        enabled: true,
        widgets: [makeExpandedWidget('w_staff_settings_main', 'OS_STAFF_AND_SETTINGS', 2)],
      });
    }
    const hasStaffPage = resolved.some((p) => p.id === 'page_staff_settings');
    return resolved.map((p) => {
      if (p.id === 'page_registry' && hasStaffPage) {
        return { ...p, widgets: p.widgets.filter((w) => w.kind !== 'APP_EMPLOYEES') };
      }
      if (p.id === 'page_documents') {
        const hasExplorer = p.widgets.some((w) => w.kind === 'APP_DOCUMENT_EXPLORER');
        return {
          ...p,
          widgets: hasExplorer
            ? p.widgets.filter((w) => w.kind !== 'LIVE_QUEUES_BAR')
            : p.widgets,
        };
      }
      if (p.id === 'page_analytics') {
        return {
          ...p,
          widgets: p.widgets.filter((w) => !ANALYTICS_FORBIDDEN_DUPLICATE_KINDS.has(w.kind)),
        };
      }
      if (p.id === 'page_settlements') {
        const hasStatus = p.widgets.some((w) => w.kind === 'SITE_SETTLEMENT_STATUS');
        if (!hasStatus && p.widgets.some((w) => w.kind === 'APP_SETTLEMENTS')) {
          return {
            ...p,
            widgets: [makeExpandedWidget('w_settlement_status', 'SITE_SETTLEMENT_STATUS', 2)],
          };
        }
        return {
          ...p,
          widgets: p.widgets.map((w) =>
            w.kind === 'SITE_SETTLEMENT_STATUS' ? { ...w, colSpan: 2, tileMode: 'EXPANDED' } : w
          ),
        };
      }
      return p;
    });
  }

  const defaults =
    Array.isArray(settings.osRoles) && settings.osRoles.length > 0
      ? buildDefaultPagesForOsRoles(settings.osRoles).filter((p) => p.enabled !== false)
      : getDefaultOsPagesForRole(role);
  const collectedCustomMap = new Map<string, OsDesktopWidgetConfig>();

  if (Array.isArray(settings.pages)) {
    for (const p of settings.pages) {
      for (const w of p.widgets ?? []) {
        if (w.kind === 'CUSTOM_FUNCTION') {
          collectedCustomMap.set(w.customFunctionId || w.id, w);
        }
      }
    }
  }
  for (const w of settings.widgets ?? []) {
    if (w.kind === 'CUSTOM_FUNCTION') {
      collectedCustomMap.set(w.customFunctionId || w.id, w);
    }
  }

  const legacyCustom = Array.from(collectedCustomMap.values());
  if (legacyCustom.length > 0) {
    let targetIdx = defaults.findIndex((p) => p.id === 'page_analytics');
    if (targetIdx < 0) {
      targetIdx = defaults.findIndex((p) => p.id === 'page_documents');
    }
    if (targetIdx < 0 && defaults.length > 0) {
      targetIdx = 0;
    }
    if (targetIdx >= 0) {
      defaults[targetIdx] = {
        ...defaults[targetIdx],
        widgets: [...defaults[targetIdx].widgets, ...legacyCustom],
      };
    }
  }

  return defaults;
}

/**
 * Dodaje nową skonfigurowaną instancję widżetu na pulpit (pozwala na wielokrotne dodawanie
 * widżetów z `allowMultipleInstances: true`, np. dwóch kart kosztów dla różnych budów).
 */
export function addWidgetInstanceToDesktop(
  widgets: OsDesktopWidgetConfig[],
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
  settings?: OsWidgetInstanceSettings,
  customTitle?: string
): OsDesktopWidgetConfig[] {
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  const allowMulti = Boolean(meta?.allowMultipleInstances);
  if (!allowMulti && widgets.some((w) => w.kind === kind)) {
    return widgets;
  }
  const nextWidget: OsDesktopWidgetConfig = {
    id: `w_${kind.toLowerCase()}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    kind,
    title: customTitle?.trim() || meta?.defaultTitle || kind,
    colSpan: meta?.defaultColSpan ?? 1,
    sortBy: meta?.defaultSortBy ?? 'date',
    sortDir: 'desc',
    tileMode: meta?.defaultTileMode ?? (isSystemAppKind(kind) ? 'ICON' : 'EXPANDED'),
    ...(settings ? { settings } : {}),
  };
  const nextList = isSystemAppKind(kind) && nextWidget.tileMode === 'ICON'
    ? [nextWidget, ...widgets]
    : [...widgets, nextWidget];
  return ensureWidgetGridRects(
    nextList.map((w) => {
      const { gridRect: _drop, ...rest } = w;
      return rest;
    })
  );
}

export function resolveUserOsSettings(
  operator: OperatorProfile,
  storedMap: Record<string, UserOsSettings>,
  options?: { isAdmin?: boolean }
): UserOsSettings {
  const existing = storedMap[operator.id];
  const isAdminAccount = Boolean(
    options?.isAdmin || existing?.osRoles?.includes('ADMIN')
  );
  const defaultPerms = getDefaultPermissionsForRole(operator.role);
  const adminFallbackPerms: OperatorPermissions = isAdminAccount
    ? {
        ...defaultPerms,
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: true,
        canApproveCorrections: true,
        canSendToAccountingReview: true,
        canManageTemplates: true,
        canDeleteDocuments: true,
        canManagePermissions: true,
        canDecideManagerSignature: true,
      }
    : defaultPerms;
  const defaultVisibleTabs = { settlements: operator.role === 'SZEF' || isAdminAccount };
  if (!existing) {
    return {
      operatorId: operator.id,
      widgets: getDefaultOsWidgetsForRole(operator.role),
      permissions: adminFallbackPerms,
      visibleTabs: defaultVisibleTabs,
      locked: false,
      updatedAtIso: new Date().toISOString(),
    };
  }
  const mergedPermissions: OperatorPermissions = {
    ...adminFallbackPerms,
    ...(existing.permissions ?? {}),
    ...(isAdminAccount
      ? {
          canManageTemplates: true,
          canDecideManagerSignature: true,
          canManagePermissions: true,
        }
      : {}),
  };
  return {
    ...existing,
    operatorId: operator.id,
    permissions: mergedPermissions,
    visibleTabs: existing.visibleTabs ?? defaultVisibleTabs,
    locked: Boolean(existing.locked),
    widgets:
      Array.isArray(existing.widgets) && existing.widgets.length > 0
        ? existing.widgets
        : getDefaultOsWidgetsForRole(operator.role),
  };
}

export function reorderWidgets(
  widgets: OsDesktopWidgetConfig[],
  fromId: string,
  toId: string
): OsDesktopWidgetConfig[] {
  if (!fromId || !toId || fromId === toId) return widgets;
  const fromIdx = widgets.findIndex((w) => w.id === fromId);
  const toIdx = widgets.findIndex((w) => w.id === toId);
  if (fromIdx < 0 || toIdx < 0) return widgets;
  const next = [...widgets];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function moveWidgetByOffset(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string,
  delta: -1 | 1
): OsDesktopWidgetConfig[] {
  const idx = widgets.findIndex((w) => w.id === widgetId);
  if (idx < 0) return widgets;
  const target = idx + delta;
  if (target < 0 || target >= widgets.length) return widgets;
  const next = [...widgets];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function toggleWidgetColSpan(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string
): OsDesktopWidgetConfig[] {
  return widgets.map((w) =>
    w.id === widgetId ? { ...w, colSpan: w.colSpan === 2 ? 1 : 2 } : w
  );
}

export function toggleWidgetTileMode(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string
): OsDesktopWidgetConfig[] {
  return widgets.map((w) => {
    if (w.id !== widgetId) return w;
    const currentMode: 'ICON' | 'EXPANDED' =
      w.tileMode ?? (isSystemAppKind(w.kind) ? 'ICON' : 'EXPANDED');
    const nextMode: 'ICON' | 'EXPANDED' = currentMode === 'ICON' ? 'EXPANDED' : 'ICON';
    const nextRect: OsWidgetGridRect | undefined = w.gridRect
      ? {
          ...w.gridRect,
          w: nextMode === 'ICON' ? 3 : 6,
          h: nextMode === 'ICON' ? 3 : 6,
        }
      : undefined;
    return {
      ...w,
      tileMode: nextMode,
      colSpan: nextMode === 'ICON' ? 1 : w.colSpan,
      ...(nextRect ? { gridRect: nextRect } : {}),
    };
  });
}

export function setWidgetPresenceOnDesktop(
  widgets: OsDesktopWidgetConfig[],
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
  enabled: boolean
): OsDesktopWidgetConfig[] {
  const exists = widgets.some((w) => w.kind === kind);
  if (enabled) {
    if (exists) return widgets;
    const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
    const nextWidget: OsDesktopWidgetConfig = {
      id: `w_${kind.toLowerCase()}_${Date.now().toString(36)}`,
      kind,
      title: meta?.defaultTitle ?? kind,
      colSpan: meta?.defaultColSpan ?? 1,
      sortBy: meta?.defaultSortBy ?? 'date',
      sortDir: 'desc',
      tileMode: meta?.defaultTileMode ?? (isSystemAppKind(kind) ? 'ICON' : 'EXPANDED'),
    };
    const nextList = isSystemAppKind(kind) ? [nextWidget, ...widgets] : [...widgets, nextWidget];
    return ensureWidgetGridRects(
      nextList.map((w) => {
        const { gridRect: _drop, ...rest } = w;
        return rest;
      })
    );
  }
  if (!exists) return widgets;
  return widgets.filter((w) => w.kind !== kind);
}

export function sortIncomingRecords(
  records: IncomingDocumentRecord[],
  sortBy: OsWidgetSortField,
  sortDir: 'asc' | 'desc'
): IncomingDocumentRecord[] {
  const factor = sortDir === 'asc' ? 1 : -1;
  return [...records].sort((a, b) => {
    switch (sortBy) {
      case 'gross':
        return ((a.podsumowanie.razemBrutto ?? 0) - (b.podsumowanie.razemBrutto ?? 0)) * factor;
      case 'net':
        return ((a.podsumowanie.razemNetto ?? 0) - (b.podsumowanie.razemNetto ?? 0)) * factor;
      case 'supplier':
        return a.dostawca.nazwa.localeCompare(b.dostawca.nazwa, 'pl') * factor;
      case 'docNo':
      case 'name':
        return a.dokument.numer.localeCompare(b.dokument.numer, 'pl') * factor;
      case 'date':
      default: {
        const cmp = compareDocumentDates(a.dokument.dataWystawienia, b.dokument.dataWystawienia);
        if (cmp !== 0) return cmp * factor;
        return a.meta.processedAtIso.localeCompare(b.meta.processedAtIso) * factor;
      }
    }
  });
}

function guessCanonicalFieldFromHeader(header: string): CanonicalColumnField {
  const low = header
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim();

  if (/^(lp|l\.p\.?|poz\.?|nr)$/.test(low)) return 'lineNo';
  if (low.includes('nazwa') || low.includes('towar') || low.includes('uslug') || low.includes('opis')) {
    return 'productName';
  }
  if (low.includes('gtin') || /\bean\b/.test(low)) return 'custom';
  if (low.includes('pkwiu') || low.includes('indeks') || low.includes('symbol') || /\bkod\b/.test(low)) {
    return 'codePkwiu';
  }
  if (low.includes('ilosc') || low.includes('il.')) return 'quantity';
  if (low === 'jm' || low === 'j.m.' || low === 'j.m' || low.includes('jedn')) return 'unit';
  if (low.includes('rabat') || low.includes('upust')) return 'discountPercent';
  if (low.includes('stawka') || low === 'vat' || low === 'vat %' || low === 'ptu') return 'vatRate';
  if (low.includes('cena') && low.includes('brutto')) return 'unitGrossPrice';
  if (low.includes('cena')) return 'unitNetPrice';
  if (low.includes('wart') && low.includes('brutto')) return 'grossValue';
  if (low.includes('wart') && low.includes('netto')) return 'netValue';
  if ((low.includes('kwota') || low.includes('wart')) && low.includes('vat')) return 'vatValue';
  if (low.includes('brutto')) return 'grossValue';
  if (low.includes('netto')) return 'netValue';
  return 'custom';
}

function synthesizeFallbackTemplate(record: IncomingDocumentRecord): ContractorTemplate {
  const printedKeys = new Set<string>();
  const virtualKeys = new Set<string>();
  for (const row of record.tabelaPozycji) {
    for (const k of Object.keys(row.zWydruku ?? {})) printedKeys.add(k);
    for (const k of Object.keys(row.wirtualneWyliczone ?? {})) virtualKeys.add(k);
  }

  const columns: VirtualColumnMapping[] = [
    {
      sourceHeader: 'Lp.',
      canonicalField: 'lineNo',
      columnSource: 'PRINTED',
      dataType: 'integer',
      required: true,
      verbalRule: 'Numer porządkowy pozycji.',
    },
  ];
  for (const key of printedKeys) {
    const field = guessCanonicalFieldFromHeader(key);
    columns.push({
      sourceHeader: key,
      canonicalField: field,
      columnSource: 'PRINTED',
      dataType:
        field === 'productName' || field === 'unit' || field === 'codePkwiu' || field === 'custom'
          ? 'string'
          : field === 'vatRate' || field === 'discountPercent'
            ? 'percent'
            : field === 'quantity'
              ? 'decimal'
              : 'currency',
      required: field === 'productName' || field === 'quantity',
      verbalRule: `Kolumna z wydruku: ${key}`,
    });
  }
  for (const key of virtualKeys) {
    const field = guessCanonicalFieldFromHeader(key);
    columns.push({
      sourceHeader: key,
      canonicalField: field,
      columnSource: 'VIRTUAL',
      dataType: 'currency',
      required: false,
      verbalRule: `Kolumna wyliczona wirtualnie: ${key}`,
    });
  }

  const hasMoney =
    record.podsumowanie.razemBrutto !== null || record.podsumowanie.razemNetto !== null;

  return {
    id: record.meta.templateId || `tpl_rehydrated_${record.meta.documentId}`,
    ownerId: 'local-demo',
    contractorNip: record.dostawca.nip,
    contractorName: record.dostawca.nazwa,
    templateName: record.meta.templateName || `${record.dostawca.nazwa} (${record.dokument.typ})`,
    verbalDescription: 'Wzorzec odtworzony z zapisanego dokumentu.',
    documentType: record.dokument.typ,
    mathMode: hasMoney ? 'NETTO_DRIVEN' : 'QUANTITY_ONLY',
    vatAggregationMode: 'PER_BUCKET',
    columns,
    extractionRules: {
      headerKeywords: columns.map((c) => c.sourceHeader),
      unitMultipliers: {},
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'LINE_PERCENT',
      currencyDefault: record.dokument.waluta || 'PLN',
      summaryKeywords: ['Razem', 'Suma'],
    },
    sampleCount: 1,
    createdAt: record.meta.processedAtIso,
    updatedAt: record.meta.processedAtIso,
  };
}

function toFiniteNumber(val: string | number | null | undefined): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  const parsed = parsePolishNumber(val);
  return parsed !== null && Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Rehydrates any saved IncomingDocumentRecord back into the exact full
 * ExtractedFinancialDocument + ContractorTemplate + MathVerificationReport
 * used by the split-view Kartka dokumentu + Fiszki workspace.
 */
export function rehydrateDocumentForWorkspace(
  record: IncomingDocumentRecord,
  existingTemplate: ContractorTemplate | null,
  constructionSites: ConstructionSite[] = []
): {
  document: ExtractedFinancialDocument;
  template: ContractorTemplate;
  mathReport: MathVerificationReport;
} {
  const template = existingTemplate ?? synthesizeFallbackTemplate(record);
  const headerToField = new Map<string, CanonicalColumnField>();
  for (const col of template.columns) {
    headerToField.set(col.sourceHeader.trim().toLowerCase(), col.canonicalField);
  }

  const rawHeaders: string[] = [];
  const headerSeen = new Set<string>();
  for (const col of template.columns) {
    if (col.columnSource !== 'VIRTUAL' && !headerSeen.has(col.sourceHeader)) {
      headerSeen.add(col.sourceHeader);
      rawHeaders.push(col.sourceHeader);
    }
  }
  for (const row of record.tabelaPozycji) {
    for (const key of Object.keys(row.zWydruku ?? {})) {
      if (!headerSeen.has(key)) {
        headerSeen.add(key);
        rawHeaders.push(key);
      }
    }
  }

  const lineItems: FinancialLineItem[] = record.tabelaPozycji.map((row, idx) => {
    const item: FinancialLineItem = {
      lineNo: row.lp || idx + 1,
      productName: '',
      quantity: 0,
      unit: 'szt.',
      vatRateLabel: '23%',
      vatRateDecimal: 0.23,
      ...(row.bbox ? { bbox: row.bbox } : {}),
      ...(row.klasyfikacja ? { categoryAssignment: row.klasyfikacja } : {}),
    };

    const customFields: Record<string, string | number> = {};
    const virtualValues: Partial<Record<CanonicalColumnField, number>> = {};

    const applyEntry = (
      header: string,
      value: string | number | null,
      isVirtual: boolean
    ) => {
      const mapped =
        headerToField.get(header.trim().toLowerCase()) ?? guessCanonicalFieldFromHeader(header);

      if (isVirtual) {
        const num = toFiniteNumber(value);
        if (num !== undefined) {
          virtualValues[mapped] = num;
        }
        return;
      }

      switch (mapped) {
        case 'lineNo': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.lineNo = Math.round(n);
          break;
        }
        case 'productName':
          item.productName = value !== null && value !== undefined ? String(value) : '';
          break;
        case 'codePkwiu':
          if (value !== null && value !== undefined && String(value).trim() !== '') {
            item.codePkwiu = String(value);
          }
          break;
        case 'quantity': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.quantity = n;
          break;
        }
        case 'unit':
          if (value !== null && value !== undefined && String(value).trim() !== '') {
            item.unit = String(value);
          }
          break;
        case 'vatRate': {
          const label = value !== null && value !== undefined ? String(value) : '';
          item.vatRateLabel = label || '23%';
          item.vatRateDecimal = parseVatRate(label || '23%').decimal;
          break;
        }
        case 'unitNetPrice': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.unitNetPrice = n;
          break;
        }
        case 'unitGrossPrice': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.unitGrossPrice = n;
          break;
        }
        case 'discountPercent': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.discountPercent = n;
          break;
        }
        case 'netValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.netValue = n;
          break;
        }
        case 'vatValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.vatValue = n;
          break;
        }
        case 'grossValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.grossValue = n;
          break;
        }
        case 'custom':
        default:
          if (value !== null && value !== undefined) {
            customFields[header] = value;
          }
          break;
      }
    };

    for (const [k, v] of Object.entries(row.zWydruku ?? {})) {
      applyEntry(k, v, false);
    }
    for (const [k, v] of Object.entries(row.wirtualneWyliczone ?? {})) {
      applyEntry(k, v, true);
    }

    if (Object.keys(customFields).length > 0) {
      item.customFields = customFields;
    }
    if (Object.keys(virtualValues).length > 0) {
      item.virtualValues = virtualValues;
    }

    return item;
  });

  // Restore site match if present in polaDodatkowe
  const extra = record.polaDodatkowe ?? {};
  const matchedSiteName =
    typeof extra.przypisanaBudowa === 'string' ? extra.przypisanaBudowa : undefined;
  const matchedSiteId = typeof extra.budowaId === 'string' ? extra.budowaId : undefined;
  const rawSiteText =
    typeof extra.budowaZDokumentu === 'string'
      ? extra.budowaZDokumentu
      : typeof extra.wykrytaLokalizacja === 'string'
        ? extra.wykrytaLokalizacja
        : matchedSiteName;

  const resolvedSite =
    (matchedSiteId ? constructionSites.find((s) => s.id === matchedSiteId) : undefined) ??
    (matchedSiteName
      ? constructionSites.find(
          (s) => s.name.toLowerCase() === matchedSiteName.toLowerCase()
        )
      : undefined);

  const siteMatch =
    matchedSiteName || rawSiteText
      ? {
          status: (matchedSiteName ? 'CONFIRMED' : 'NEEDS_CONFIRMATION') as
            | 'CONFIRMED'
            | 'NEEDS_CONFIRMATION',
          rawText: rawSiteText || matchedSiteName || '',
          ruleKey: 'przypisanaBudowa',
          sourceLabel: 'Przypisanie w rejestrze',
          matchedSiteId: resolvedSite?.id ?? matchedSiteId,
          matchedSiteName: resolvedSite?.name ?? matchedSiteName,
          matchedVia: (matchedSiteName ? 'EXACT_NAME' : 'UNMATCHED') as
            | 'EXACT_NAME'
            | 'UNMATCHED',
        }
      : undefined;

  const customMetadata: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (
      k === 'przypisanaBudowa' ||
      k === 'budowaId' ||
      k === 'budowaDopasowanie' ||
      k === 'budowaZDokumentu'
    ) {
      continue;
    }
    customMetadata[k] = v;
  }

  const mathMode = template.mathMode ?? 'NETTO_DRIVEN';
  const vatAggregationMode = template.vatAggregationMode ?? 'PER_BUCKET';

  const document: ExtractedFinancialDocument = {
    documentType: record.dokument.typ,
    documentNumber: record.dokument.numer,
    issueDate: record.dokument.dataWystawienia,
    ...(record.dokument.dataDostawy ? { deliveryDate: record.dokument.dataDostawy } : {}),
    currency: record.dokument.waluta || 'PLN',
    seller: {
      name: record.dostawca.nazwa,
      nip: record.dostawca.nip,
      address: record.dostawca.adres || '',
    },
    buyer: {
      name: record.nabywca.nazwa,
      nip: record.nabywca.nip,
      address: record.nabywca.adres || '',
    },
    mathMode,
    vatAggregationMode,
    rawHeaders,
    lineItems,
    summary: {
      ...(record.podsumowanie.razemNetto !== null ? { totalNet: record.podsumowanie.razemNetto } : {}),
      ...(record.podsumowanie.razemVat !== null ? { totalVat: record.podsumowanie.razemVat } : {}),
      ...(record.podsumowanie.razemBrutto !== null ? { totalGross: record.podsumowanie.razemBrutto } : {}),
      vatBuckets: (record.podsumowanie.koszykiVat ?? []).map((b) => ({
        vatRateLabel: b.stawka,
        vatRateDecimal: parseVatRate(b.stawka).decimal,
        netTotal: b.netto,
        vatTotal: b.vat,
        grossTotal: b.brutto,
      })),
    },
    ...(template.extractionRules?.layoutBlueprint?.tableRegionHint
      ? { tableBbox: template.extractionRules.layoutBlueprint.tableRegionHint }
      : {}),
    ...(template.extractionRules?.layoutBlueprint?.summaryRegionHint
      ? { summaryBbox: template.extractionRules.layoutBlueprint.summaryRegionHint }
      : {}),
    ...(template.extractionRules?.classificationProfile
      ? { classification: template.extractionRules.classificationProfile }
      : {}),
    ...(Object.keys(customMetadata).length > 0 ? { customMetadata } : {}),
    ...(siteMatch ? { siteMatch } : {}),
  };

  const mathReport = verifyDocumentMath(document, template);
  return { document, template, mathReport };
}

/**
 * Sends a document to Accounting for review/correction (e.g. triggered by Boss or Site Manager).
 */
export function requestAccountingCorrection(
  record: IncomingDocumentRecord,
  actor: OperatorProfile,
  reason: string
): IncomingDocumentRecord {
  const now = new Date().toISOString();
  const cleanReason = reason.trim() || 'Prośba o weryfikację i korektę kwot w Księgowości.';
  const prevHistory = record.obiegKorekty?.history ?? [];
  const entry: DocumentCorrectionHistoryEntry = {
    atIso: now,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'WYSLANO_DO_KOREKTY',
    note: cleanReason,
    previousGross: record.podsumowanie.razemBrutto,
  };

  const workflow: DocumentCorrectionWorkflow = {
    ...(record.obiegKorekty ?? {}),
    status: 'DO_WERYFIKACJI_KSIEGOWEJ',
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAtIso: now,
    requestReason: cleanReason,
    history: [...prevHistory, entry],
  };

  return {
    ...record,
    obiegKorekty: workflow,
  };
}

function readCanonicalForSync(
  item: FinancialLineItem,
  field: CanonicalColumnField,
  sourceHeader: string
): string | number | null {
  switch (field) {
    case 'lineNo':
      return item.lineNo ?? null;
    case 'productName':
      return item.productName ?? null;
    case 'codePkwiu':
      return item.codePkwiu ?? item.customFields?.[sourceHeader] ?? null;
    case 'quantity':
      return item.quantity ?? null;
    case 'unit':
      return item.unit ?? null;
    case 'vatRate':
      return item.vatRateLabel || null;
    case 'unitNetPrice':
      return item.unitNetPrice ?? null;
    case 'unitGrossPrice':
      return item.unitGrossPrice ?? null;
    case 'discountPercent':
      return item.discountPercent ?? null;
    case 'netValue':
      return item.netValue ?? null;
    case 'vatValue':
      return item.vatValue ?? null;
    case 'grossValue':
      return item.grossValue ?? null;
    case 'custom':
    default:
      return item.customFields?.[sourceHeader] ?? null;
  }
}

/**
 * Applies edited document amounts/items back onto a saved IncomingDocumentRecord
 * and marks the correction workflow as approved by Accounting.
 */
export function applyCorrectionToIncomingRecord(input: {
  record: IncomingDocumentRecord;
  updatedDocument: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  template: ContractorTemplate;
  actor: OperatorProfile;
  note?: string;
  assignedSite?: ConstructionSite | null;
}): IncomingDocumentRecord {
  const { record, updatedDocument, mathReport, template, actor, note, assignedSite } = input;
  const now = new Date().toISOString();

  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const virtualCols = template.columns.filter((c) => c.columnSource === 'VIRTUAL');

  const rawRows: IncomingDocumentLineRow[] = updatedDocument.lineItems.map((item, idx) => {
    const zWydruku: Record<string, string | number | null> = {};
    const wirtualneWyliczone: Record<string, string | number | null> = {};

    for (const col of printedCols) {
      if (col.canonicalField === 'lineNo') continue;
      zWydruku[col.sourceHeader] = readCanonicalForSync(
        item,
        col.canonicalField,
        col.sourceHeader
      );
    }
    for (const [extraKey, extraVal] of Object.entries(item.customFields ?? {})) {
      if (!(extraKey in zWydruku)) {
        zWydruku[extraKey] = extraVal;
      }
    }
    for (const vCol of virtualCols) {
      const mat = item.virtualValues?.[vCol.canonicalField];
      wirtualneWyliczone[vCol.sourceHeader] =
        mat !== undefined
          ? mat
          : readCanonicalForSync(item, vCol.canonicalField, vCol.sourceHeader);
    }

    const klasyfikacja =
      item.categoryAssignment ??
      tryDeterministicConstructionCategory(item.productName) ??
      undefined;

    return {
      lp: item.lineNo || idx + 1,
      zWydruku,
      wirtualneWyliczone,
      ...(item.bbox ? { bbox: item.bbox } : {}),
      ...(klasyfikacja ? { klasyfikacja } : {}),
    };
  });

  const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(
    rawRows,
    assignedSite ?? null
  );

  const newNet = updatedDocument.summary.totalNet ?? mathReport.computedTotalNet ?? null;
  const newVat = updatedDocument.summary.totalVat ?? mathReport.computedTotalVat ?? null;
  const newGross = updatedDocument.summary.totalGross ?? mathReport.computedTotalGross ?? null;
  const passedCount = mathReport.checks.filter((c) => c.passed && c.severity !== 'ERROR').length;

  const prevHistory = record.obiegKorekty?.history ?? [];
  const entry: DocumentCorrectionHistoryEntry = {
    atIso: now,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'ZATWIERDZONO_KOREKTE',
    note: note?.trim() || 'Zweryfikowano i zatwierdzono dane dokumentu.',
    previousGross: record.podsumowanie.razemBrutto,
    newGross,
  };

  return {
    ...record,
    dostawca: {
      nazwa: updatedDocument.seller.name,
      nip: normalizeNip(updatedDocument.seller.nip) || updatedDocument.seller.nip || record.dostawca.nip,
      ...(updatedDocument.seller.address ? { adres: updatedDocument.seller.address } : {}),
    },
    nabywca: {
      nazwa: updatedDocument.buyer.name,
      nip: normalizeNip(updatedDocument.buyer.nip) || updatedDocument.buyer.nip || record.nabywca.nip,
      ...(updatedDocument.buyer.address ? { adres: updatedDocument.buyer.address } : {}),
    },
    dokument: {
      ...record.dokument,
      typ: updatedDocument.documentType,
      numer: updatedDocument.documentNumber,
      dataWystawienia: updatedDocument.issueDate,
      waluta: updatedDocument.currency || 'PLN',
    },
    tabelaPozycji: rowsWithAlerts,
    podsumowanie: {
      razemNetto: newNet,
      razemVat: newVat,
      razemBrutto: newGross,
      koszykiVat: (updatedDocument.summary.vatBuckets ?? []).map((b) => ({
        stawka: b.vatRateLabel,
        netto: b.netTotal,
        vat: b.vatTotal,
        brutto: b.grossTotal,
      })),
    },
    audytMatematyczny: {
      status: mathReport.documentStatus,
      zdaneTesty: passedCount,
      wszystkieTesty: mathReport.checks.length,
      uzyteSkille: mathReport.activeAuditSkills ?? record.audytMatematyczny.uzyteSkille,
      podsumowanie: mathReport.summaryMessage,
    },
    kontrolaZasadBudowy: auditSummary,
    obiegKorekty: {
      ...(record.obiegKorekty ?? {}),
      status: 'ZATWIERDZONY_PO_KOREKCIE',
      approvedByName: actor.name,
      approvedByRole: actor.role,
      approvedAtIso: now,
      correctionNote: note?.trim() || 'Zatwierdzono korektę księgową.',
      history: [...prevHistory, entry],
    },
  };
}

// ============================================================================
// 3-Zone Physical Signature Verification & Multi-Version Evolution
// ============================================================================

export type SignatureZoneDecision = 'AUTO_MATCHED' | 'NEEDS_APPROVAL' | 'LOW_MATCH';

export function classifySignatureScore(
  score: number,
  policy: SignaturePolicyConfig = DEFAULT_SIGNATURE_POLICY
): {
  zone: SignatureZoneDecision;
  label: string;
  suggestedStatus: PhysicalSignatureVerification['status'];
} {
  const autoMin = Math.max(0.5, Math.min(0.99, policy.autoApproveThreshold));
  const reviewMin = Math.max(0.3, Math.min(autoMin - 0.02, policy.reviewMinThreshold));

  if (score >= autoMin) {
    return {
      zone: 'AUTO_MATCHED',
      label: `Auto-dopasowanie (≥ ${autoMin.toFixed(2)})`,
      suggestedStatus: 'DOPASOWANO_DO_PRACOWNIKA',
    };
  }
  if (score >= reviewMin) {
    return {
      zone: 'NEEDS_APPROVAL',
      label: `Do zatwierdzenia Tak/Nie (${reviewMin.toFixed(2)}–${autoMin.toFixed(2)})`,
      suggestedStatus: 'OCZEKUJE_NA_ZATWIERDZENIE',
    };
  }
  return {
    zone: 'LOW_MATCH',
    label: `Niska zgodność (< ${reviewMin.toFixed(2)})`,
    suggestedStatus: 'NIEZNANY_PODPIS',
  };
}

/**
 * Computes the next sequential signature version (v1 Oryginał, v2, v3...) for an employee
 * WITHOUT overwriting existing versions.
 */
export function buildNextEmployeeSignatureVersion(input: {
  employee: EmployeeProfile;
  width: number;
  height: number;
  svgPath: string;
  points: [number, number][];
  documentNumber: string;
  label?: string;
  approvedByName?: string;
  matchedFromScore?: number;
}): EmployeeSignatureReference {
  const existing = input.employee.signatureReferences ?? [];
  const maxVersion = existing.reduce((max, ref, idx) => {
    const v = typeof ref.versionNumber === 'number' ? ref.versionNumber : idx + 1;
    return Math.max(max, v);
  }, 0);
  const nextVersion = maxVersion + 1;
  const isOriginal = nextVersion === 1;
  const now = new Date().toISOString();

  return {
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label:
      input.label?.trim() ||
      (isOriginal
        ? `v1 Oryginał (${input.documentNumber})`
        : `v${nextVersion} Zatwierdzony (${input.documentNumber})`),
    width: input.width,
    height: input.height,
    svgPath: input.svgPath,
    points: input.points,
    sourceDocumentNumber: input.documentNumber,
    versionNumber: nextVersion,
    isOriginal,
    ...(input.approvedByName ? { approvedByName: input.approvedByName, approvedAtIso: now } : {}),
    ...(typeof input.matchedFromScore === 'number'
      ? { matchedFromScore: Number(input.matchedFromScore.toFixed(4)) }
      : {}),
    createdAtIso: now,
  };
}

/**
 * Writes/updates a physical signature verification inside BOTH `weryfikacjaPodpisuFizycznego`
 * and `fizycznePodpisy[]` on the document JSON so every query/bookmark finds it at 0 PLN AI.
 */
export function upsertPhysicalSignatureOnRecord(
  record: IncomingDocumentRecord,
  verification: PhysicalSignatureVerification
): IncomingDocumentRecord {
  const prevList = Array.isArray(record.fizycznePodpisy)
    ? [...record.fizycznePodpisy]
    : record.weryfikacjaPodpisuFizycznego
      ? [record.weryfikacjaPodpisuFizycznego]
      : [];

  const idx = prevList.findIndex(
    (s) =>
      s.wycinekEtykieta === verification.wycinekEtykieta &&
      (s.zweryfikowanoIso === verification.zweryfikowanoIso ||
        (s.pracownikId && s.pracownikId === verification.pracownikId))
  );

  const nextList =
    idx >= 0
      ? prevList.map((item, i) => (i === idx ? verification : item))
      : [verification, ...prevList];

  return {
    ...record,
    weryfikacjaPodpisuFizycznego: verification,
    fizycznePodpisy: nextList,
  };
}

/**
 * Resolves 12-column react-grid-layout positions for all widgets on an operator's QDŁATY OS desktop,
 * filling in clean non-overlapping defaults when `gridRect` is not yet stored.
 */
export function ensureWidgetGridRects(
  widgets: OsDesktopWidgetConfig[]
): (OsDesktopWidgetConfig & { gridRect: OsWidgetGridRect })[] {
  let cursorX = 0;
  let cursorY = 0;
  let rowMaxH = 0;

  return widgets.map((w) => {
    if (w.gridRect) {
      return { ...w, gridRect: w.gridRect };
    }
    const isIcon = w.tileMode === 'ICON' || (isSystemAppKind(w.kind) && w.tileMode !== 'EXPANDED');
    const widthCols = isIcon ? 3 : w.colSpan === 2 ? 12 : 6;
    const heightRows = isIcon
      ? 3
      : w.kind === 'INCOMING_FEED' || w.kind === 'ITEM_CATALOG'
        ? 8
        : w.kind === 'CUSTOM_FUNCTION'
          ? 7
          : 6;

    if (cursorX + widthCols > 12) {
      cursorX = 0;
      cursorY += rowMaxH || heightRows;
      rowMaxH = 0;
    }

    const rect: OsWidgetGridRect = {
      x: cursorX,
      y: cursorY,
      w: widthCols,
      h: heightRows,
    };

    cursorX += widthCols;
    rowMaxH = Math.max(rowMaxH, heightRows);
    if (cursorX >= 12) {
      cursorX = 0;
      cursorY += rowMaxH;
      rowMaxH = 0;
    }

    return {
      ...w,
      gridRect: rect,
    };
  });
}

