// src/app/(dashboard)/layout.tsx
"use client";

import { useAuth } from "@/lib/auth/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { hasPermission, PermissionKey } from "@/lib/auth/permissions";
import { WarehouseChatWidget } from "@/components/ai/WarehouseChatWidget";

// ZMIANA: requiredPermission może teraz być pojedynczym kluczem lub tablicą kluczy
type MenuItem = {
    name: string;
    path: string;
    icon: string;
    requiredPermission?: PermissionKey | PermissionKey[];
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { user, firebaseUser, loading, signOut } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [acceptanceBadgeCount, setAcceptanceBadgeCount] = useState<number>(0);
    const [isRefreshingHeader, setIsRefreshingHeader] = useState(false);

    useEffect(() => {
        if (!loading && !user) router.push("/login");
    }, [user, loading, router]);

    const fetchAcceptanceCount = async () => {
        if (!firebaseUser) return;
        try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch("/api/biuro/acceptances?countOnly=1", {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });
            if (!res.ok) return;
            const json = (await res.json()) as { success?: boolean; badgeCount?: number };
            if (json.success && typeof json.badgeCount === "number") {
                setAcceptanceBadgeCount(json.badgeCount);
            }
        } catch {
            // cichy fallback licznika
        }
    };

    useEffect(() => {
        if (!firebaseUser) return;
        void fetchAcceptanceCount();
        const handleRefresh = () => {
            void fetchAcceptanceCount();
        };
        window.addEventListener("pesam-acceptances-updated", handleRefresh);
        return () => {
            window.removeEventListener("pesam-acceptances-updated", handleRefresh);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [firebaseUser, pathname]);

    const handleManualRefresh = async () => {
        setIsRefreshingHeader(true);
        try {
            await fetchAcceptanceCount();
            router.refresh();
        } finally {
            setIsRefreshingHeader(false);
        }
    };

    if (loading || !user) return <div className="p-10 text-center">Ładowanie systemu...</div>;

    const handleLogout = async () => {
        await signOut();
        router.push("/login");
    };

    // Definiujemy menu i przypisujemy Klucze Uprawnień do odpowiednich modułów
    const menuItems: MenuItem[] = [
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
    const canViewMenuItem = (item: MenuItem) => {
        if (!item.requiredPermission) return true; // Zawsze widoczne (np. Pulpit)

        // Jeśli to tablica, sprawdzamy czy użytkownik ma PRZYNAJMNIEJ JEDNO z wymienionych uprawnień
        if (Array.isArray(item.requiredPermission)) {
            return item.requiredPermission.some(permission =>
                hasPermission(permission, user.rolePermissions, user.permissionOverrides)
            );
        }

        // Jeśli to pojedynczy string (stare zachowanie)
        return hasPermission(item.requiredPermission, user.rolePermissions, user.permissionOverrides);
    };

    // Generujemy wyselekcjonowaną listę
    const visibleMenuItems = menuItems.filter(canViewMenuItem);

    // Sprawdzamy czy dany element menu powinien być podświetlony
    const isActive = (itemPath: string) => {
        if (pathname === itemPath) return true;
        if (itemPath !== "/dashboard" && pathname.startsWith(itemPath)) {
            // Jeśli istnieje inny widoczny element z bardziej precyzyjną ścieżką, nie podświetlamy tego
            return !visibleMenuItems.some(
                (other) =>
                    other.path !== itemPath &&
                    other.path.startsWith(itemPath) &&
                    pathname.startsWith(other.path)
            );
        }
        return false;
    };

    return (
        <div className="flex h-screen bg-slate-100">
            <aside className="w-64 bg-slate-900 text-white flex flex-col shadow-xl">
                <div className="p-6 border-b border-slate-800">
                    <h1 className="text-2xl font-extrabold text-blue-500 tracking-widest">PESAM</h1>
                </div>
                <nav className="flex-1 py-4 px-3 space-y-2 overflow-y-auto">
                    {visibleMenuItems.map((item) => (
                        <Link key={item.path} href={item.path}>
                            <div className={`flex items-center gap-3 px-4 py-3 rounded-lg transition cursor-pointer ${isActive(item.path)
                                ? "bg-blue-600 text-white"
                                : "text-slate-300 hover:bg-slate-800 hover:text-white"
                                }`}>
                                <span>{item.icon}</span>
                                <span className="font-medium text-sm">{item.name}</span>
                            </div>
                        </Link>
                    ))}
                </nav>

                {/* Dolna sekcja menu bocznego z przyciskiem PWA */}
                <div className="p-4 border-t border-slate-800 bg-slate-950/40 space-y-2 flex-shrink-0">
                    <button
                        onClick={() => {
                            alert("DEDYKOWANE APLIKACJE MOBILNE NA TELEFON:\n\n1. 🏗️ Plac & Resztki (Dla magazynierów / kierowców):\n👉 Wejdź na: /plac\n\n2. 🎙️ Dyktafon Budowy (Dla kierowników):\n👉 Wejdź na: /voice-order\n\n📱 JAK DODAĆ DO EKRANU GŁÓWNEGO:\n• Android (Chrome): Menu (trzy kropki) -> 'Dodaj do ekranu głównego'\n• iOS (Safari): Przycisk Udostępnij -> 'Do ekranu początkowego'\n\nUzyskasz szybkie, pełnoekranowe aplikacje z natychmiastowym aparatem!");
                        }}
                        className="w-full py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-lg text-[10px] font-black transition uppercase tracking-wider"
                    >
                        📲 Zainstaluj na telefonie
                    </button>
                </div>
            </aside>

            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 gap-4">
                    <div className="flex items-center gap-4">
                        <h2 className="font-semibold text-slate-700 whitespace-nowrap">System Magazynowy</h2>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Link
                            href="/dashboard/akceptacje"
                            className={`relative inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-sm font-extrabold tracking-tight transition-all shadow-md border-2 whitespace-nowrap ${
                                acceptanceBadgeCount > 0
                                    ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-500 ring-4 ring-rose-500/25 animate-pulse"
                                    : pathname === "/dashboard/akceptacje"
                                    ? "bg-blue-600 text-white border-blue-600"
                                    : "bg-blue-50 hover:bg-blue-100 text-blue-900 border-blue-200"
                            }`}
                        >
                            {acceptanceBadgeCount > 0 && (
                                <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-90" />
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-400" />
                                </span>
                            )}
                            <span className="text-base leading-none" aria-hidden="true">📬</span>
                            <span>Centrum Akceptacji</span>
                            {acceptanceBadgeCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-full bg-white text-rose-700 text-xs font-black leading-none shadow-xs">
                                    {acceptanceBadgeCount}
                                </span>
                            )}
                        </Link>

                        <button
                            type="button"
                            onClick={() => void handleManualRefresh()}
                            disabled={isRefreshingHeader}
                            title="Awaryjnie odśwież licznik i widok"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 border-2 border-slate-200 text-sm font-extrabold transition shadow-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                            <span className={isRefreshingHeader ? "inline-block animate-spin" : ""} aria-hidden="true">🔄</span>
                            <span>{isRefreshingHeader ? "Odświeżanie..." : "Odśwież"}</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        {hasPermission('useChatAI' as PermissionKey, user.rolePermissions, user.permissionOverrides) && (
                            <button
                                onClick={() => setIsChatOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
                            >
                                🤖 Chat z AI
                            </button>
                        )}
                        <span className="text-sm text-slate-600">Zalogowany: <b>{user.firstName} {user.lastName}</b></span>
                        <button onClick={handleLogout} className="px-4 py-2 bg-red-50 text-red-600 rounded-md hover:bg-red-100 text-sm font-bold transition">
                            Wyloguj
                        </button>
                    </div>
                </header>
                <main className="flex-1 overflow-auto">
                    {children}
                </main>
                <WarehouseChatWidget isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
            </div>
        </div>
    );
}