// src/lib/fintable/osModuleCodeMap.ts
//
// Mapa architektury i źródeł danych dla Agenta Wywiadu "Grill" w QDŁATY OS.
// Dzięki temu agent zna realne pliki, kolekcje Firestore i pola JSON danego modułu
// i zadaje użytkownikom (np. Monice z Biura) trafne pytania o potrzebne przeróbki.

import type { OsDesktopWidgetKind } from './types';

export interface ModuleCodeBlueprint {
  kind: OsDesktopWidgetKind;
  moduleName: string;
  files: string[];
  firestoreCollections: string[];
  availableDataFields: string[];
  currentCapabilities: string;
}

export const SYSTEM_SHARED_DATA_MODEL = `
WSPÓLNY MODEL DANYCH DOKUMENTU (IncomingDocumentRecord w Firestore 'fintable_documents'):
- meta: documentId, processedAtIso, templateId, templateName, routingPath (FAST_PATH / FIRST_SCAN_HEAVY), originalFileName, originalMimeType
- dostawca: nazwa, nip, adres
- nabywca: nazwa, nip, adres
- dokument: typ (WZ, FAKTURA_VAT, FAKTURA_ZALICZKOWA, PARAGON, KOREKTA, RACHUNEK, PROFORMA), numer, dataWystawienia, dataDostawy, waluta
- tabelaPozycji[]: lp, zWydruku (surowe kolumny z wydruku np. Kod, Nazwa towaru, Ilość, jm., Cena netto, Wartość netto, Brak), wirtualneWyliczone, bbox, klasyfikacja (categoryId, departmentId 01..16/90/99, itemType: TOWAR|USLUGA|TRANSPORT), alertyZasad[]
- podsumowanie: razemNetto, razemVat, razemBrutto, koszykiVat[]
- audytMatematyczny: status (SPÓJNY_MATEMATYCZNIE | BŁĄD_DO_WERYFIKACJI), podsumowanie
- obiegPodpisow: status (PODPISANY_AUTOMATYCZNIE | PODPISANY_RECZNIE | OCZEKUJE_NA_PODPIS | ZAKWESTIONOWANY), wprowadzil (osoba, rola, czasIso), podpisal, podpisanoIso
- obiegKorekty: status (BRAK | DO_WERYFIKACJI_KSIEGOWEJ | ZATWIERDZONY_PO_KOREKCIE), requestReason, history[]
- weryfikacjaPodpisuFizycznego / fizycznePodpisy[]: status, pracownikNazwa, score, wzorzecWersja
- stanRozliczenia: status (OTWARTA | CZESCIOWO_ROZLICZONA | ROZLICZONA), powiazaneDokumenty[], sumaRabatuNetto, pozostalaIloscWgLp
- kontrolaZasadBudowy: maNaruszenia, naruszenia[]
- polaDodatkowe: przypisanaBudowa, budowaId, zrodloTerenowe (DRIVER_APP / RECONCILED_DELIVERY), kierowca, storagePath, driverNoteComment, needsSchemaBuilding, biuroNeedsConfirmation, seriaDokumentu (np. WZP), czyWystapilBrak, brakIlosc, trybParowania, opisSkrótowyJs
`;

const MODULE_BLUEPRINTS: Partial<Record<OsDesktopWidgetKind, ModuleCodeBlueprint>> = {
  APP_DOCUMENT_EXPLORER: {
    kind: 'APP_DOCUMENT_EXPLORER',
    moduleName: 'Przeglądarka i Obieg Dokumentów (3-kolumnowa)',
    files: [
      'src/components/fintable/DocumentExplorerWorkspace.tsx',
      'src/lib/fintable/documentEnrichmentJs.ts',
      'src/app/api/acceptances/route.ts',
    ],
    firestoreCollections: ['fintable_documents', 'documentAudits', 'reconciled_deliveries', 'sites'],
    availableDataFields: ['dokument.*', 'dostawca.*', 'podsumowanie.*', 'obiegPodpisow.*', 'obiegKorekty.*', 'stanRozliczenia.*', 'polaDodatkowe.*'],
    currentCapabilities: '3 kolumny: lewa zwijana (Kolejki obiegu, Budowy, Kontrahenci Dostawca/Podwykonawca), środek (lista z wyszukiwarką, miesiącem, typem, 1-zdaniowym opisem JS, badge Brak/Spór), prawa połowa (podgląd oryginału z zoomem + wątek obiegu/akcje + zakładka Drzewko JSON).',
  },
  APP_DATABASE: {
    kind: 'APP_DATABASE',
    moduleName: 'Baza dokumentów (tabele, rejestr, koszty i katalog)',
    files: [
      'src/components/fintable/DocumentsDatabaseWorkspace.tsx',
      'src/components/fintable/IncomingDocumentsView.tsx',
      'src/lib/fintable/documentsDatabaseAnalytics.ts',
    ],
    firestoreCollections: ['fintable_documents', 'documentAudits', 'reconciled_deliveries'],
    availableDataFields: ['tabelaPozycji[]', 'podsumowanie.*', 'audytMatematyczny.*', 'obiegPodpisow.*', 'kontrolaZasadBudowy.*', 'polaDodatkowe.przypisanaBudowa'],
    currentCapabilities: '4 zakładki: Spływające Dokumenty, Rejestr i Rozliczenia (z eksportem CSV), Koszty i Kontrahenci (Karta Budowy z drzewkiem 16+2 działów), Katalog Pozycji i Cen (agregacja cen min/avg/max i rozrzut).',
  },
  APP_SETTLEMENTS: {
    kind: 'APP_SETTLEMENTS',
    moduleName: 'Rozliczenia budów (parowanie WZ ↔ Faktura VAT)',
    files: [
      'src/components/fintable/SiteSettlementWorkspace.tsx',
      'src/lib/fintable/settlementEngine.ts',
      'src/app/api/fintable/os/execute-settlement/route.ts',
      'src/app/api/fintable/os/compile-settlement-schema/route.ts',
    ],
    firestoreCollections: ['fintable_documents', 'settlement_schemas', 'mobile_photo_purge_signals'],
    availableDataFields: ['stanRozliczenia.*', 'tabelaPozycji[].zWydruku (kod, nazwa, ilość, cena netto)', 'dostawca.nip', 'polaDodatkowe.przypisanaBudowa'],
    currentCapabilities: 'Parowanie WZ z fakturami wg schematów dostawcy (kod, alias, nazwa, przelicznik jednostek, kontrola rabatu WZ>=FV, alert droższej FV, otwarte resztki WZ, podgląd skanów obok siebie, zatwierdzenie i sygnał czyszczenia HD na telefonach).',
  },
  APP_DIRECTOR_DESK: {
    kind: 'APP_DIRECTOR_DESK',
    moduleName: 'Pulpit Dyrekcji (DYREKCJA — arkusz rozliczeń i raport AI)',
    files: [
      'src/components/fintable/DirectorDeskWorkspace.tsx',
      'src/app/api/fintable/os/settlement-reports/route.ts',
      'src/app/api/fintable/os/report-agent/route.ts',
    ],
    firestoreCollections: ['settlement_reports', 'executive_ai_reports'],
    availableDataFields: ['powiazaniaPozycji[]', 'korektyDyrektora.*', 'wyjasnieniaAudytuAi[]', 'obiegAkceptacji.*'],
    currentCapabilities: 'Dedykowany pulpit dla Dyrekcji: arkusz a\'la Excel z edycją inline (kategoria, przepisanie budowy, notatka Dyrektora), eksport Excel, podgląd i generowanie raportu AI oraz podpis i przekazanie do Szefa.',
  },
  APP_MONTHLY_REPORT: {
    kind: 'APP_MONTHLY_REPORT',
    moduleName: 'Raport Miesięczny dla Szefa (Budowa / Podwykonawca)',
    files: [
      'src/components/fintable/MonthlyExecutiveReportWorkspace.tsx',
      'src/app/api/fintable/os/monthly-reports/route.ts',
      'src/app/api/fintable/os/report-qa/route.ts',
      'src/lib/shared/month-closing.ts',
    ],
    firestoreCollections: ['fintable_monthly_reports', 'closed_months', 'fintable_documents'],
    availableDataFields: ['podsumowanie.*', 'stanRozliczenia.*', 'obiegPodpisow.*', 'kontrolaZasadBudowy.*', 'contractorRole (Dostawca/Podwykonawca)'],
    currentCapabilities: 'Wybór Miesiąca, Budowy, Typu kontrahenta i Kontrahenta; bilans (FV, otwarte WZ, paragony, rabaty, korekty ręczne Szefa), uwagi Zarządu, wykluczanie dokumentów, podpis cyfrowy SVG, ochrona zamkniętego miesiąca, druk PDF A4, czat AI po JSON-ach raportu.',
  },
  APP_UPLOAD: {
    kind: 'APP_UPLOAD',
    moduleName: 'Analizator OCR i Fiszki',
    files: [
      'src/components/fintable/FintableApp.tsx',
      'src/components/fintable/FiszkaWorkspace.tsx',
      'src/components/fintable/DocumentViewer.tsx',
      'src/app/api/fintable/agent/analyze-stream/route.ts',
    ],
    firestoreCollections: ['fintable_documents', 'contractorTemplates'],
    availableDataFields: ['ExtractedFinancialDocument', 'MathVerificationReport', 'ContractorTemplate'],
    currentCapabilities: 'Wgrywanie PDF/skanu, odczyt AI (FAST_PATH z bazy lub budowa nowego wzorca), weryfikacja matematyki big.js, edycja pozycji w kolorowych fiszkach, zapis wzorca i dokumentu.',
  },
  APP_SITES: {
    kind: 'APP_SITES',
    moduleName: 'Budowy i Zasady Zakupowe',
    files: ['src/components/fintable/ConstructionSitesView.tsx', 'src/app/api/fintable/sites/compile-rule/route.ts'],
    firestoreCollections: ['sites'],
    availableDataFields: ['name', 'aliases[]', 'managerName', 'purchaseRules[]'],
    currentCapabilities: 'Zarządzanie listą budów, aliasami rozpoznawania z wydruków i regułami zakupowymi Szefa (ostrzeżenia/blokady na kategorie i słowa kluczowe).',
  },
  APP_EMPLOYEES: {
    kind: 'APP_EMPLOYEES',
    moduleName: 'Pracownicy i Wzory Podpisów SVG',
    files: ['src/components/fintable/EmployeesSignaturesView.tsx', 'src/lib/fintable/signatureEngine.ts'],
    firestoreCollections: ['users', 'qdlaty_os_config'],
    availableDataFields: ['EmployeeProfile', 'signatureReferences[] (v1, v2...)'],
    currentCapabilities: 'Kartoteka pracowników powiązana z kontami PESAM oraz wersjonowane wzorce podpisów odręcznych SVG do automatycznego rozpoznawania na WZ.',
  },
  APP_TEMPLATES: {
    kind: 'APP_TEMPLATES',
    moduleName: 'Wzorce Kontrahentów OCR',
    files: ['src/components/fintable/TemplatesLibraryView.tsx', 'src/lib/fintable/firestoreStore.ts'],
    firestoreCollections: ['contractorTemplates'],
    availableDataFields: ['ContractorTemplate', 'columns[]', 'mathProfile', 'extractionRules'],
    currentCapabilities: 'Podgląd, edycja i zarządzanie zapisanymi w Firestore schematami odczytu kontrahentów (używanymi przez stronę i aplikację Android).',
  },
  HERO_UPLOAD_DROPZONE: {
    kind: 'HERO_UPLOAD_DROPZONE',
    moduleName: 'Dropzone — Wgraj dokument',
    files: ['src/components/fintable/OsDropzoneHero.tsx'],
    firestoreCollections: ['fintable_documents'],
    availableDataFields: ['ostatnio wgrane dokumenty'],
    currentCapabilities: 'Strefa przeciągnij-i-upuść dla PDF/JPG/PNG otwierająca Analizator OCR + szybki podgląd ostatniego dokumentu.',
  },
  LIVE_QUEUES_BAR: {
    kind: 'LIVE_QUEUES_BAR',
    moduleName: 'Kolejki dnia na żywo',
    files: ['src/components/fintable/OsLiveQueuesBar.tsx', 'src/app/api/acceptances/route.ts'],
    firestoreCollections: ['fintable_documents', 'reconciled_deliveries', 'biuro_recovery_queue', 'site_expenses'],
    availableDataFields: ['biuroReview', 'driverWaiting', 'openDisputes', 'pendingPhysicalSignatures', 'openWz'],
    currentCapabilities: '4 karty z licznikami na żywo (Do księgowej, Od kierowcy → Kierownik, Podpisy Tak/Nie, Niesparowane WZ ↔ FV) przenoszące do przefiltrowanych widoków.',
  },
  SITE_COSTS: {
    kind: 'SITE_COSTS',
    moduleName: 'Widżet: Koszty według budów',
    files: ['src/components/fintable/QdlatyOsWorkspace.tsx'],
    firestoreCollections: ['fintable_documents', 'sites'],
    availableDataFields: ['polaDodatkowe.przypisanaBudowa', 'podsumowanie.razemNetto/razemBrutto', 'kontrolaZasadBudowy'],
    currentCapabilities: 'Wykres słupkowy TOP budów + pełna lista inwestycji z sumami netto/brutto i przyciskiem Rozlicz.',
  },
  SUPPLIER_COSTS: {
    kind: 'SUPPLIER_COSTS',
    moduleName: 'Widżet: Wydatki u dostawców i podwykonawców',
    files: ['src/components/fintable/QdlatyOsWorkspace.tsx'],
    firestoreCollections: ['fintable_documents'],
    availableDataFields: ['dostawca.nazwa', 'dostawca.nip', 'podsumowanie.razemBrutto'],
    currentCapabilities: 'Wykres i zestawienie wydatków zgrupowanych po dostawcach / NIP.',
  },
  APPROVAL_CORRECTIONS: {
    kind: 'APPROVAL_CORRECTIONS',
    moduleName: 'Widżet: Obieg podpisów i korekt księgowych',
    files: ['src/components/fintable/QdlatyOsWorkspace.tsx'],
    firestoreCollections: ['fintable_documents'],
    availableDataFields: ['obiegPodpisow.*', 'obiegKorekty.*'],
    currentCapabilities: 'Lista dokumentów czekających na podpis odbioru lub zatwierdzenie korekty księgowej z szybkimi przyciskami decyzji.',
  },
};

export function getModuleCodeBlueprint(
  kind: OsDesktopWidgetKind,
  fallbackTitle: string
): ModuleCodeBlueprint {
  return (
    MODULE_BLUEPRINTS[kind] ?? {
      kind,
      moduleName: fallbackTitle,
      files: ['src/components/fintable/QdlatyOsWorkspace.tsx', 'src/components/fintable/OsUiBlockRenderer.tsx'],
      firestoreCollections: ['fintable_documents'],
      availableDataFields: ['IncomingDocumentRecord'],
      currentCapabilities: `Klocek pulpitu QDŁATY OS: ${fallbackTitle}.`,
    }
  );
}
