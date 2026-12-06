// src/app/(dashboard)/layout.tsx
"use client";
"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = DashboardLayout;
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var react_1 = require("react");
var link_1 = require("next/link");
var permissions_1 = require("@/lib/auth/permissions");
var WarehouseChatWidget_1 = require("@/components/ai/WarehouseChatWidget");
function DashboardLayout(_a) {
    var _this = this;
    var children = _a.children;
    var _b = (0, AuthContext_1.useAuth)(), user = _b.user, loading = _b.loading, signOut = _b.signOut;
    var router = (0, navigation_1.useRouter)();
    var pathname = (0, navigation_1.usePathname)();
    var _c = (0, react_1.useState)(false), isChatOpen = _c[0], setIsChatOpen = _c[1];
    (0, react_1.useEffect)(function () {
        if (!loading && !user)
            router.push("/login");
    }, [user, loading, router]);
    if (loading || !user)
        return <div className="p-10 text-center">Ładowanie systemu...</div>;
    var handleLogout = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, signOut()];
                case 1:
                    _a.sent();
                    router.push("/login");
                    return [2 /*return*/];
            }
        });
    }); };
    // Definiujemy menu i przypisujemy Klucze Uprawnień do odpowiednich modułów
    var menuItems = [
        { name: "Pulpit", path: "/dashboard", icon: "📊" },
        { name: "Sklep (Zamówienia)", path: "/dashboard/shop", icon: "🛒", requiredPermission: "createOrder" },
        { name: "Zamówienia Głosowe", path: "/voice-order", icon: "🎙️", requiredPermission: "voiceOrdering" },
        // PROFESJONALNY PANEL KOSZTORYSOWANIA
        { name: "Kosztorysant RMS", path: "/dashboard/estimator", icon: "🧮", requiredPermission: "useEstimatingPanel" },
        // ZMIANA: Widoczne, jeśli ma JAKIEKOLWIEK uprawnienie do protokołów
        {
            name: "Protokoły",
            path: "/dashboard/protocols",
            icon: "📝",
            requiredPermission: ["protocolsIssue", "protocolsReturnApp", "protocolsReturnPaper", "acceptReturns"]
        },
        { name: "Ślad CO2 Odpadów", path: "/dashboard/co2", icon: "🌱" },
        { name: "Katalog Sprzętu", path: "/dashboard/inventory", icon: "📦", requiredPermission: "viewInventory" },
        { name: "Plac (Resztki Mobilna)", path: "/plac", icon: "🏗️", requiredPermission: "viewInventory" },
        { name: "Flota (Pojazdy)", path: "/dashboard/vehicles", icon: "🚚", requiredPermission: ["viewVehicles", "manageVehicles"] },
        { name: "Budowy", path: "/dashboard/sites", icon: "🏗️", requiredPermission: "manageSites" },
        { name: "Rozliczenia Projektów", path: "/dashboard/closeouts", icon: "🏁", requiredPermission: "manageProjectCloseouts" },
        { name: "Zatwierdzanie Zamknięć", path: "/dashboard/closeout-approvals", icon: "✍️", requiredPermission: "approveProjectCloseouts" },
        { name: "Twoja Budowa", path: "/dashboard/my-site", icon: "🏢", requiredPermission: "viewSiteState" },
        { name: "Zarządzanie Pracownikami", path: "/dashboard/admin/users", icon: "👥", requiredPermission: "manageUsers" },
        { name: "Import Sprzętu", path: "/dashboard/admin/import", icon: "📊", requiredPermission: "manageImport" },
        // ZMIANA: Widoczne, jeśli ma JAKIEKOLWIEK uprawnienie do modułu pracowników fizycznych
        {
            name: "Pracownicy Fizyczni",
            path: "/dashboard/admin/workers",
            icon: "👷",
            requiredPermission: ["workersManage", "workersIssueWarehouse", "workersIssueSite"]
        },
        {
            name: "Wprowadź WZ / Fakturę (Biuro)",
            path: "/dashboard/admin/workers/add-to-site",
            icon: "📝",
            requiredPermission: "wzCreateDelivery"
        },
        {
            name: "Dodaj do stanu budowy z WZ",
            path: "/dashboard/wz-approvals",
            icon: "📥",
            requiredPermission: "wzApproveDelivery"
        },
        {
            name: "Paragony i Naprawy (Akceptacja)",
            path: "/dashboard/site-expenses-approvals",
            icon: "🧾",
            requiredPermission: ["manageSiteExpenses", "wzApproveDelivery", "manageProjectCloseouts"]
        },
        { name: "Ustawienia Systemu", path: "/dashboard/admin/settings", icon: "⚙️", requiredPermission: "manageSettings" },
        { name: "Role i Uprawnienia", path: "/dashboard/admin/roles", icon: "🔑", requiredPermission: "manageRoles" },
        { name: "Centrum Spraw Budowy", path: "/dashboard/claims", icon: "⚖️", requiredPermission: ["viewClaims", "approveProjectCloseouts"] },
        { name: "🗂️ Archiwum Tarnów", path: "/dashboard/tarnow-archive", icon: "🗂️", requiredPermission: "tarnowArchive" },
        { name: "🏢 Biuro", path: "/dashboard/biuro", icon: "🏢" },
    ];
    // Funkcja filtrująca menu - CZYSTA LOGIKA UPRAWNIEŃ (obsługuje tablice)
    var canViewMenuItem = function (item) {
        if (!item.requiredPermission)
            return true; // Zawsze widoczne (np. Pulpit)
        // Jeśli to tablica, sprawdzamy czy użytkownik ma PRZYNAJMNIEJ JEDNO z wymienionych uprawnień
        if (Array.isArray(item.requiredPermission)) {
            return item.requiredPermission.some(function (permission) {
                return (0, permissions_1.hasPermission)(permission, user.rolePermissions, user.permissionOverrides);
            });
        }
        // Jeśli to pojedynczy string (stare zachowanie)
        return (0, permissions_1.hasPermission)(item.requiredPermission, user.rolePermissions, user.permissionOverrides);
    };
    // Generujemy wyselekcjonowaną listę
    var visibleMenuItems = menuItems.filter(canViewMenuItem);
    // Sprawdzamy czy dany element menu powinien być podświetlony
    var isActive = function (itemPath) {
        if (pathname === itemPath)
            return true;
        if (itemPath !== "/dashboard" && pathname.startsWith(itemPath)) {
            // Jeśli istnieje inny widoczny element z bardziej precyzyjną ścieżką, nie podświetlamy tego
            return !visibleMenuItems.some(function (other) {
                return other.path !== itemPath &&
                    other.path.startsWith(itemPath) &&
                    pathname.startsWith(other.path);
            });
        }
        return false;
    };
    return (<div className="flex h-screen bg-slate-100">
            <aside className="w-64 bg-slate-900 text-white flex flex-col shadow-xl">
                <div className="p-6 border-b border-slate-800">
                    <h1 className="text-2xl font-extrabold text-blue-500 tracking-widest">PESAM</h1>
                </div>
                <nav className="flex-1 py-4 px-3 space-y-2 overflow-y-auto">
                    {visibleMenuItems.map(function (item) { return (<link_1.default key={item.path} href={item.path}>
                            <div className={"flex items-center gap-3 px-4 py-3 rounded-lg transition cursor-pointer ".concat(isActive(item.path)
                ? "bg-blue-600 text-white"
                : "text-slate-300 hover:bg-slate-800 hover:text-white")}>
                                <span>{item.icon}</span>
                                <span className="font-medium text-sm">{item.name}</span>
                            </div>
                        </link_1.default>); })}
                </nav>

                {/* Dolna sekcja menu bocznego z przyciskiem PWA */}
                <div className="p-4 border-t border-slate-800 bg-slate-950/40 space-y-2 flex-shrink-0">
                    <button onClick={function () {
            alert("DEDYKOWANE APLIKACJE MOBILNE NA TELEFON:\n\n1. 🏗️ Plac & Resztki (Dla magazynierów / kierowców):\n👉 Wejdź na: /plac\n\n2. 🎙️ Dyktafon Budowy (Dla kierowników):\n👉 Wejdź na: /voice-order\n\n📱 JAK DODAĆ DO EKRANU GŁÓWNEGO:\n• Android (Chrome): Menu (trzy kropki) -> 'Dodaj do ekranu głównego'\n• iOS (Safari): Przycisk Udostępnij -> 'Do ekranu początkowego'\n\nUzyskasz szybkie, pełnoekranowe aplikacje z natychmiastowym aparatem!");
        }} className="w-full py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-lg text-[10px] font-black transition uppercase tracking-wider">
                        📲 Zainstaluj na telefonie
                    </button>
                </div>
            </aside>

            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6">
                    <h2 className="font-semibold text-slate-700">System Magazynowy</h2>
                    <div className="flex items-center gap-4">
                        {(0, permissions_1.hasPermission)('useChatAI', user.rolePermissions, user.permissionOverrides) && (<button onClick={function () { return setIsChatOpen(true); }} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold transition shadow-sm">
                                🤖 Chat z AI
                            </button>)}
                        <span className="text-sm text-slate-600">Zalogowany: <b>{user.firstName} {user.lastName}</b></span>
                        <button onClick={handleLogout} className="px-4 py-2 bg-red-50 text-red-600 rounded-md hover:bg-red-100 text-sm font-bold transition">
                            Wyloguj
                        </button>
                    </div>
                </header>
                <main className="flex-1 overflow-auto">
                    {children}
                </main>
                <WarehouseChatWidget_1.WarehouseChatWidget isOpen={isChatOpen} onClose={function () { return setIsChatOpen(false); }}/>
            </div>
        </div>);
}
