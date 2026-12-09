// src/lib/agents/registry.ts
// Rejestr współpracowników AI zgodny ze standardem Google Agent-to-Agent (A2A)

export interface A2ASkill {
    id: string;
    name: string;
    description: string;
    parameters?: Record<string, any>;
}

export interface A2AAgentCard {
    id: string;
    name: string;
    description: string;
    version: string;
    endpoint: string; // URL do endpointu A2A JSON-RPC
    cardUrl: string; // URL do well-known agent card
    capabilities: {
        streaming: boolean;
        pushNotifications?: boolean;
    };
    skills: A2ASkill[];
    // Słowa kluczowe i przykłady dla Mózgu (Orchestratora) do szybkiego routingu intencji
    intentKeywords: string[];
    examplePrompts: string[];
}

export const PESAM_A2A_REGISTRY: A2AAgentCard[] = [
    {
        id: "expense",
        name: "PESAM Expense Agent",
        description: "Wyspecjalizowany agent do rejestracji i analizy wydatków, zakupów, paragonów, kosztów paliwa oraz napraw przypisanych do budów.",
        version: "1.0.0",
        endpoint: "/api/plac/agents/expense/a2a",
        cardUrl: "/api/plac/agents/expense/agent-card",
        capabilities: {
            streaming: false,
            pushNotifications: false
        },
        skills: [
            {
                id: "add_site_expense",
                name: "Dopisz wydatek do budowy",
                description: "Rejestruje nowy koszt w kolekcji site_expenses. Wymaga podania budowy, kwoty w PLN oraz tytułu/opisu zakupu.",
                parameters: {
                    siteNameOrId: { type: "string", required: true, description: "Nazwa lub identyfikator budowy" },
                    amount: { type: "number", required: true, description: "Kwota wydatku w PLN" },
                    title: { type: "string", required: true, description: "Tytuł lub przeznaczenie zakupu" },
                    category: { type: "string", required: false, description: "Kategoria: NAPRAWA, MATERIAL, TRANSPORT, NARZĘDZIA, PALIWO, INNE" }
                }
            },
            {
                id: "query_site_expenses",
                name: "Sprawdź wydatki budowy",
                description: "Podsumowuje ostatnie koszty zarejestrowane dla danej budowy.",
                parameters: {
                    siteNameOrId: { type: "string", required: true }
                }
            }
        ],
        intentKeywords: ["koszt", "wydatki", "wydatek", "dopisz", "zakup", "paragon", "paliwo", "faktura", "zł", "złotych", "zapłaciłem", "kupiłem"],
        examplePrompts: [
            "Dopisz do kosztów budowy Tuchów 20 zł",
            "Kupiłem paliwo do zagęszczarki za 50 zł na Wielickiej",
            "Zapisz wydatek 35 zł na śruby dla budowy CZP"
        ]
    },
    {
        id: "equipment",
        name: "PESAM Equipment & Warehouse Agent",
        description: "Agent odpowiedzialny za zarządzanie stanami magazynowymi, lokalizację narzędzi i maszyn, weryfikację numerów magazynowych oraz alokację sprzętu między budowami a magazynem.",
        version: "1.0.0",
        endpoint: "/api/plac/agents/equipment/a2a",
        cardUrl: "/api/plac/agents/equipment/agent-card",
        capabilities: {
            streaming: false,
            pushNotifications: false
        },
        skills: [
            {
                id: "query_equipment_location",
                name: "Zlokalizuj sprzęt",
                description: "Sprawdza na której budowie lub na magazynie znajduje się dany sprzęt po nazwie lub numerze magazynowym.",
                parameters: {
                    searchTerm: { type: "string", required: true, description: "Nazwa narzędzia lub numer magazynowy" },
                    location: { type: "string", required: false, description: "Opcjonalna lokalizacja do zawężenia: MAGAZYN lub nazwa budowy" }
                }
            },
            {
                id: "check_equipment_availability",
                name: "Sprawdź dostępność na magazynie",
                description: "Sprawdza ile sprawnych sztuk danego asortymentu jest obecnie wolnych na magazynie głównym.",
                parameters: {
                    categoryOrName: { type: "string", required: true }
                }
            }
        ],
        intentKeywords: ["sprzęt", "narzędzia", "wiertarka", "młotowiertarka", "agregat", "zagęszczarka", "szlifierka", "magazyn", "gdzie jest", "mamy wolne", "stan sprzętu", "nr mag"],
        examplePrompts: [
            "Gdzie jest młotowiertarka nr 61?",
            "Jakie wiertarki mamy na budowie Tuchów?",
            "Czy na magazynie jest wolna zagęszczarka?"
        ]
    },
    {
        id: "orders",
        name: "PESAM Orders & Dispatch Agent",
        description: "Agent sprawdzający dzisiejsze zlecenia, zapotrzebowania budów i materiały przygotowane do transportu przez kierowców.",
        version: "1.0.0",
        endpoint: "/api/plac/agents/orders/a2a",
        cardUrl: "/api/plac/agents/orders/agent-card",
        capabilities: {
            streaming: false,
            pushNotifications: false
        },
        skills: [
            {
                id: "get_today_orders",
                name: "Dzisiejsze zamówienia",
                description: "Pobiera listę zamówień i kompletacji na dzisiejszy dzień z możliwością filtracji po budowie.",
                parameters: {
                    siteNameOrId: { type: "string", required: false }
                }
            }
        ],
        intentKeywords: ["zamówienia", "zamówienie", "co jedzie", "wyjazd", "transport", "kierowca", "dzisiejsze zlecenia", "załadunek"],
        examplePrompts: [
            "Co dzisiaj jedzie na Tuchów?",
            "Jakie mamy zamówienia na dziś?",
            "Czy zamówienie na Wielicką jest gotowe?"
        ]
    }
];

export const BIURO_V2_A2A_AGENTS: A2AAgentCard[] = [
    {
        id: "biuro-pre-reconciler",
        name: "PESAM Biuro Pre-Reconciler (0 zł)",
        description: "Pierwszy Matematyk orkiestratora (0 zł): spina deterministycznie pewne pozycje po nr WZ/rezerwacji, kodach GTIN, znanych mostkach embeddingów i regułach Moniki z twardą blokadą FV <= WZ/Umowa.",
        version: "2.0.0",
        endpoint: "/api/biuro/v2/agents/biuro-pre-reconciler/a2a",
        cardUrl: "/api/biuro/v2/agents/biuro-pre-reconciler/a2a",
        capabilities: { streaming: false, pushNotifications: false },
        skills: [
            {
                id: "pre_reconcile_invoice_deterministic",
                name: "Deterministyczne rozliczenie 0 zł i bilans salda",
                description: "Spina pewne pary i wystawia twardy raport otwartych luk oraz dostępnych dokumentów u kontrahenta.",
                parameters: {
                    invoiceNodeId: { type: "string", required: true }
                }
            }
        ],
        intentKeywords: ["pre-reconciler", "gtin", "mostek", "reguła moniki", "saldo", "matematyk"],
        examplePrompts: ["Sprawdź deterministyczne dopasowania 0 zł i otwarte saldo faktury"]
    },
    {
        id: "biuro-data-scout",
        name: "PESAM Biuro Data Scout (Firestore 2 Pierścienie)",
        description: "Zwiadowca na Firestore (Flash): pobiera lekki wycinek otwartych WZ, Rezerwacji i Umów z Pierścienia Budowy oraz Pierścienia Kontrahenta (po kategorii, wymiarach i wektorach 256d), bez ładowania całej bazy do promptu Mózgu.",
        version: "2.0.0",
        endpoint: "/api/biuro/v2/agents/biuro-data-scout/a2a",
        cardUrl: "/api/biuro/v2/agents/biuro-data-scout/a2a",
        capabilities: { streaming: false, pushNotifications: false },
        skills: [
            {
                id: "scout_two_rings_candidates",
                name: "Pobierz podgraf z Pierścienia Budowy i Pierścienia Kontrahenta",
                description: "Zwraca otwarte WZ, Rezerwacje i Umowy przypisane do budowy lub wystawione przez kontrahentów faktury (nawet bez wpisanego kodu budowy).",
                parameters: {
                    siteId: { type: "string", required: false },
                    vendorNips: { type: "array", required: true },
                    categoryFilter: { type: "string", required: false },
                    textOrDimQuery: { type: "string", required: false }
                }
            }
        ],
        intentKeywords: ["zwiadowca", "scout", "wz", "rezerwacje", "umowy", "wektory", "kategorie"],
        examplePrompts: ["Pobierz otwarte WZ i Umowy firmy Ogrodnik oraz firmy Ryszard dla budowy Dębica"]
    },
    {
        id: "biuro-graph-inspector",
        name: "PESAM Biuro Graph Inspector",
        description: "Inspektor Grafu (Flash): bada nietypowe węzły — Rezerwacje (RO-WZ), Umowy/Zlecenia (limity i zakres prac), meldunki kierowców, zapisy spoza tabeli (transport w stopce, kaucje za palety) oraz konflikty budów.",
        version: "2.0.0",
        endpoint: "/api/biuro/v2/agents/biuro-graph-inspector/a2a",
        cardUrl: "/api/biuro/v2/agents/biuro-graph-inspector/a2a",
        capabilities: { streaming: false, pushNotifications: false },
        skills: [
            {
                id: "inspect_contracts_reservations_and_notes",
                name: "Inspekcja Umów, Rezerwacji i obserwacji spoza tabeli",
                description: "Sprawdza warunki umów, dopiski o transporcie/paletach i meldunki kierowców powiązane z dostawcą lub budową.",
                parameters: {
                    invoiceNodeId: { type: "string", required: true },
                    vendorNip: { type: "string", required: false },
                    siteId: { type: "string", required: false }
                }
            }
        ],
        intentKeywords: ["umowa", "zlecenie", "rezerwacja", "transport", "paleta", "konflikt budowy", "meldunek"],
        examplePrompts: ["Sprawdź otwarte umowy i dopiski spoza tabeli dla kontrahenta Ryszard"]
    },
    {
        id: "biuro-web-verifier",
        name: "PESAM Biuro Web Verifier (Google Search)",
        description: "Weryfikator WWW (Flash + Google Search): rozszyfrowuje nieznane nazwy handlowe (np. 'Diva 10x100') zawsze z pełnym kontekstem Wiersza 0 i sąsiednich pozycji z tej samej faktury.",
        version: "2.0.0",
        endpoint: "/api/biuro/v2/agents/biuro-web-verifier/a2a",
        cardUrl: "/api/biuro/v2/agents/biuro-web-verifier/a2a",
        capabilities: { streaming: false, pushNotifications: false },
        skills: [
            {
                id: "verify_unknown_product_name_web",
                name: "Rozszyfruj nazwę handlową w Google Search",
                description: "Ustala rzeczywisty typ produktu budowlanego i wymiary dla nieznanej nazwy handlowej z faktury.",
                parameters: {
                    productName: { type: "string", required: true },
                    row0Headers: { type: "array", required: false },
                    neighborItems: { type: "array", required: false }
                }
            }
        ],
        intentKeywords: ["google", "search", "nazwa handlowa", "diva", "rozszyfruj", "marka"],
        examplePrompts: ["Sprawdź w Google czym jest nieznana pozycja z faktury w kontekście sąsiednich wierszy"]
    },
    {
        id: "biuro-doc-investigator",
        name: "PESAM Biuro Document Investigator (Subagent Śledczy)",
        description: "Subagent Śledczy Dokumentu (Flash Vision + Pełne Drzewo): przyjmuje otwarte zlecenie w języku naturalnym od Mózgu, otwiera zmetadanowane sekcje oraz oryginalny plik PDF/zdjęcie wskazanego dokumentu i odpowiada na konkretne pytanie śledcze.",
        version: "2.0.0",
        endpoint: "/api/biuro/v2/agents/biuro-doc-investigator/a2a",
        cardUrl: "/api/biuro/v2/agents/biuro-doc-investigator/a2a",
        capabilities: { streaming: false, pushNotifications: false },
        skills: [
            {
                id: "investigate_document_with_custom_question",
                name: "Zbadaj dokument pod kątem otwartego pytania Mózgu",
                description: "Analizuje wszystkie zmetadanowane sekcje oraz oryginalny skan/PDF dokumentu, aby odpowiedzieć na szczegółowe zadanie zlecone przez Mózg.",
                parameters: {
                    targetNodeId: { type: "string", required: true },
                    taskInstructionFromBrain: { type: "string", required: true }
                }
            }
        ],
        intentKeywords: ["zbadaj dokument", "otwórz skan", "sprawdź na oryginale", "śledczy", "szczegóły dokumentu"],
        examplePrompts: ["Otwórz dokument CMR i sprawdź dokładnie treść adnotacji o odbiorze oraz liczbę jednostek"]
    }
];

export const ALL_PESAM_A2A_AGENTS: A2AAgentCard[] = [
    ...PESAM_A2A_REGISTRY,
    ...BIURO_V2_A2A_AGENTS,
];

// Pomocnik do formatowania listy współpracowników dla Mózgu (System Prompt)
export function getAgentsDescriptionForOrchestrator(): string {
    return PESAM_A2A_REGISTRY.map(agent => `
- AGENT ID: "${agent.id}" (${agent.name})
  OPIS: ${agent.description}
  ENDPOINT A2A: ${agent.endpoint}
  UMIEJĘTNOŚCI:
${agent.skills.map(s => `    * ${s.id}: ${s.description}`).join("\n")}
  SŁOWA KLUCZOWE: ${agent.intentKeywords.join(", ")}
  PRZYKŁADY: ${agent.examplePrompts.map(p => `"${p}"`).join(", ")}
`).join("\n");
}

export function getBiuroAgentsDescriptionForBrain(): string {
    return BIURO_V2_A2A_AGENTS.map(agent => `
- AGENT ID: "${agent.id}" (${agent.name})
  OPIS: ${agent.description}
  ENDPOINT A2A: ${agent.endpoint}
  UMIEJĘTNOŚCI:
${agent.skills.map(s => `    * ${s.id}: ${s.description}`).join("\n")}
`).join("\n");
}
