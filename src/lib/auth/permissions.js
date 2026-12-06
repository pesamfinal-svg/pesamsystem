"use strict";
// src/lib/auth/permissions.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_PERMISSIONS = void 0;
exports.hasPermission = hasPermission;
// Słownik wszystkich uprawnień w systemie PESAM
exports.ALL_PERMISSIONS = {
    viewMySite: "Widok: Twoja budowa (stan Twoich budów)",
    manageSiteExpenses: "Budowy: Rejestracja drobnych wydatków i napraw na budowie",
    manageUsers: "Zarządzanie pracownikami (Dodawanie/Edycja)",
    manageRoles: "Zarządzanie rolami i uprawnieniami",
    manageSites: "Zarządzanie budowami",
    viewInventory: "Katalog: Przeglądanie sprzętu",
    manageInventory: "Katalog: Dodawanie i edycja sprzętu",
    createOrder: "Sklep: Składanie zamówień na budowę",
    voiceOrdering: "Sklep: Zamawianie głosowe (Dyktafon offline)",
    manageOrders: "Magazyn: Realizacja zamówień",
    protocolsIssue: "Protokoły: Wydania z magazynu",
    protocolsReturnApp: "Protokoły: Zwrot elektroniczny",
    protocolsReturnPaper: "Protokoły: Zwrot z papieru",
    acceptReturns: "Protokoły: Akceptacja zwrotów",
    viewProtocolHistory: "Protokoły: Historia i zaawansowana wyszukiwarka",
    viewSiteState: "Podgląd: Stany na budowach",
    manageProjectCloseouts: "Zarządzanie: Rozliczanie i zamykanie budów",
    approveProjectCloseouts: "Podpisywanie i akceptacja zamknięć budów (Kierownik / Dyrekcja)",
    viewClaims: "Sąd: Dostęp do panelu (Widzi tylko swoje sprawy)",
    viewAllClaims: "Sąd: Widok wszystkich spraw w firmie",
    manageClaims: "Sąd: Wydawanie wyroków i przypisywanie winnych (Dyrektor / Szef)",
    manageClaimsFinal: "Sąd: Ostateczna akceptacja i zmiana wyroków (Szef)",
    manageSettings: "Zarządzanie: Globalne ustawienia systemu (Sklep, Sąd CLS)",
    manageImport: "System: Import danych z arkusza",
    viewVehicles: "Flota: Podgląd bazy pojazdów i historii napraw",
    manageVehicles: "Flota: Zarządzanie (dodawanie/edycja pojazdów i napraw)",
    // --- UPRAWNIENIA PRACOWNIKÓW FIZYCZNYCH I DOSTAW WZ ---
    workersManage: "Pracownicy fizyczni: Zarządzanie kartoteką (Dodaj/Edytuj)",
    workersIssueWarehouse: "Pracownicy fizyczni: Wydawanie z Magazynu Głównego",
    workersIssueSite: "Pracownicy fizyczni: Wydawanie ze swoich budów",
    wzCreateDelivery: "Biuro / Księgowość: Wprowadzanie pozycji z WZ / Faktur do kolejki",
    wzApproveDelivery: "Magazynier: Dodaj do stanu budowy z WZ (Dopasowanie i Akceptacja)",
    // --- NOWE UPRAWNIENIA AI W SKLEPIE ---
    useAiCartInspector: "Sklep AI: Inspektor (Weryfikacja koszyka i podpowiedzi)",
    useAiOrderText: "Sklep AI: Kosztorysant - pisanie tekstu (Generowanie list i wyliczeń)",
    useAiOrderVoice: "Sklep AI: Kosztorysant - dyktowanie głosem (Rozpoznawanie mowy do wyliczeń)",
    // --- PROFESJONALNY PANEL KOSZTORYSOWANIA ---
    useEstimatingPanel: "Kalkulator AI: Dostęp do profesjonalnego panelu kosztorysowania (RMS)",
    // --- REGUŁY AI DLA RESZTEK BUDOWLANYCH I ZWROTÓW ---
    manageRulesBoss: "Reguły AI: Zarządzanie wytycznymi Szefa / Dyrekcji (Zwroty resztek)",
    manageRulesWarehouse: "Reguły AI: Zarządzanie wytycznymi Magazynu (Przyjmowanie resztek)",
    // --- WIDŻETY DASHBOARDU I MIEJSCA SKŁADOWANIA (PLAC / HALE) ---
    widgetStorageLocations: "Dashboard: Widżet Miejsca Składowania & Plac (Zapełnienie JPP)",
    viewDirectorDashboard: "Dashboard: Dostęp do Kokpitu Zarządczego (Prezes / Dyrekcja)",
    // --- CHAT AI AGENT ---
    useChatAI: "Chat z AI: Dostęp do Asystenta Magazynowego (Analiza danych głosem/tekstem)",
    // --- ARCHIWUM TARNÓW ---
    tarnowArchive: "Tarnów: Archiwum dokumentów (Nagrywanie + generowanie DOCX)",
    tarnowDokumenty: "Tarnów: Dokumenty archiwalne (przeglądanie i zarządzanie)",
};
function hasPermission(permissionKey, rolePermissions, permissionOverrides) {
    if (rolePermissions === void 0) { rolePermissions = {}; }
    if (permissionOverrides === void 0) { permissionOverrides = {}; }
    if (permissionKey in permissionOverrides) {
        return permissionOverrides[permissionKey];
    }
    if (permissionKey in rolePermissions) {
        return rolePermissions[permissionKey];
    }
    return false;
}
