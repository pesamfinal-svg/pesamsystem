// src/app/(dashboard)/layout.tsx
"use client";

import { useAuth } from "@/lib/auth/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Smartphone, Download, Shield, Trash2 } from "lucide-react";
import { hasPermission, PermissionKey } from "@/lib/auth/permissions";
import { isOsAdmin } from "@/lib/fintable/osAccess";
import { AdminDataResetModal } from "@/components/fintable/AdminDataResetModal";
import { WarehouseChatWidget } from "@/components/ai/WarehouseChatWidget";
import AndroidApkReleaseModal from "@/components/shared/AndroidApkReleaseModal";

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
    const [acceptanceCounts, setAcceptanceCounts] = useState<{
        badgeCount: number;
        managerPendingCount: number;
        openDisputesCount: number;
        biuroConfirmCount: number;
        staleTasksCount: number;
        settlementPendingCount: number;
    }>({
        badgeCount: 0,
        managerPendingCount: 0,
        openDisputesCount: 0,
        biuroConfirmCount: 0,
        staleTasksCount: 0,
        settlementPendingCount: 0,
    });
    const acceptanceBadgeCount = acceptanceCounts.badgeCount;
    const [acceptanceMenuOpen, setAcceptanceMenuOpen] = useState(false);
    const acceptanceMenuRef = useRef<HTMLDivElement | null>(null);
    const [isRefreshingHeader, setIsRefreshingHeader] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [showApkModal, setShowApkModal] = useState(false);
    const [showPwaInfo, setShowPwaInfo] = useState(false);
    const [showAdminResetModal, setShowAdminResetModal] = useState(false);
    const userMenuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!acceptanceMenuOpen) return;
        const onClickOutside = (e: MouseEvent) => {
            if (acceptanceMenuRef.current && !acceptanceMenuRef.current.contains(e.target as Node)) {
                setAcceptanceMenuOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setAcceptanceMenuOpen(false);
        };
        document.addEventListener("mousedown", onClickOutside);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onClickOutside);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [acceptanceMenuOpen]);

    useEffect(() => {
        if (!userMenuOpen) return;
        const onClickOutside = (e: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
                setUserMenuOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setUserMenuOpen(false);
        };
        document.addEventListener("mousedown", onClickOutside);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onClickOutside);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [userMenuOpen]);

    useEffect(() => {
        if (!loading && !user) router.push("/login");
    }, [user, loading, router]);

    const fetchAcceptanceCount = async () => {
        if (!firebaseUser) return;
        try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch("/api/acceptances?countOnly=1", {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });
            if (!res.ok) return;
            const json = (await res.json()) as {
                success?: boolean;
                badgeCount?: number;
                managerPendingCount?: number;
                openDisputesCount?: number;
                biuroConfirmCount?: number;
                staleTasksCount?: number;
                settlementPendingCount?: number;
            };
            if (json.success && typeof json.badgeCount === "number") {
                setAcceptanceCounts({
                    badgeCount: json.badgeCount,
                    managerPendingCount: json.managerPendingCount ?? 0,
                    openDisputesCount: json.openDisputesCount ?? 0,
                    biuroConfirmCount: json.biuroConfirmCount ?? 0,
                    staleTasksCount: json.staleTasksCount ?? 0,
                    settlementPendingCount: json.settlementPendingCount ?? 0,
                });
            }
        } catch {
            // cichy fallback licznika
        }
    };

    useEffect(() => {
        if (!firebaseUser) return;
        const timer = setTimeout(() => {
            void fetchAcceptanceCount();
        }, 0);
        const handleRefresh = () => {
            void fetchAcceptanceCount();
        };
        window.addEventListener("pesam-acceptances-updated", handleRefresh);
        return () => {
            clearTimeout(timer);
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

    const isAdminUser = isOsAdmin(user);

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
                        <div className="relative" ref={acceptanceMenuRef}>
                            <button
                                type="button"
                                onClick={() => setAcceptanceMenuOpen((o) => !o)}
                                title={
                                    acceptanceBadgeCount > 0
                                        ? `Centrum Akceptacji (${acceptanceBadgeCount}): kliknij, aby zobaczyć rozbicie`
                                        : "Centrum Akceptacji — brak zaległych zadań"
                                }
                                className={`relative inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-sm font-extrabold tracking-tight transition-all shadow-md border-2 whitespace-nowrap cursor-pointer ${
                                    acceptanceBadgeCount > 0
                                        ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-500 ring-2 ring-rose-500/20"
                                        : pathname === "/dashboard/akceptacje"
                                        ? "bg-blue-600 text-white border-blue-600"
                                        : "bg-blue-50 hover:bg-blue-100 text-blue-900 border-blue-200"
                                }`}
                            >
                                {acceptanceBadgeCount > 0 && (
                                    <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-85" />
                                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                                    </span>
                                )}
                                <span className="text-base leading-none" aria-hidden="true">📬</span>
                                <span>Centrum Akceptacji</span>
                                {acceptanceBadgeCount > 0 && (
                                    <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-full bg-white text-rose-700 text-xs font-black leading-none shadow-xs">
                                        {acceptanceBadgeCount}
                                    </span>
                                )}
                                <ChevronDown className="w-4 h-4 opacity-80" />
                            </button>

                            {acceptanceMenuOpen && (
                                <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-slate-200 bg-white shadow-2xl z-50 overflow-hidden text-xs">
                                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                        <span className="font-black text-slate-900">
                                            Co składa się na licznik ({acceptanceBadgeCount})
                                        </span>
                                    </div>
                                    <div className="divide-y divide-slate-100">
                                        <Link
                                            href="/dashboard/akceptacje"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition"
                                        >
                                            <span className="font-semibold text-slate-800">Dokumenty do podpisu (kierownik)</span>
                                            <span className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${acceptanceCounts.managerPendingCount > 0 ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-500"}`}>
                                                {acceptanceCounts.managerPendingCount}
                                            </span>
                                        </Link>
                                        <Link
                                            href="/dashboard/biuro"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition"
                                        >
                                            <span className="font-semibold text-slate-800">Rozliczenia budów (Dyrekcja / Szef)</span>
                                            <span className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${acceptanceCounts.settlementPendingCount > 0 ? "bg-indigo-100 text-indigo-800" : "bg-slate-100 text-slate-500"}`}>
                                                {acceptanceCounts.settlementPendingCount}
                                            </span>
                                        </Link>
                                        <Link
                                            href="/dashboard/akceptacje"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition"
                                        >
                                            <span className="font-semibold text-slate-800">Do potwierdzenia przez Biuro</span>
                                            <span className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${acceptanceCounts.biuroConfirmCount > 0 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-500"}`}>
                                                {acceptanceCounts.biuroConfirmCount}
                                            </span>
                                        </Link>
                                        <Link
                                            href="/dashboard/akceptacje"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition"
                                        >
                                            <span className="font-semibold text-slate-800">Otwarte spory / uwagi</span>
                                            <span className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${acceptanceCounts.openDisputesCount > 0 ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-500"}`}>
                                                {acceptanceCounts.openDisputesCount}
                                            </span>
                                        </Link>
                                        <Link
                                            href="/dashboard/biuro"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition"
                                        >
                                            <span className="font-semibold text-slate-800">Zaległe wgrania (Android)</span>
                                            <span className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${acceptanceCounts.staleTasksCount > 0 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-500"}`}>
                                                {acceptanceCounts.staleTasksCount}
                                            </span>
                                        </Link>
                                    </div>
                                    <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                                        <Link
                                            href="/dashboard/biuro?tab=messenger"
                                            onClick={() => {
                                                setAcceptanceMenuOpen(false);
                                                if (typeof window !== "undefined") {
                                                    window.dispatchEvent(new CustomEvent("pesam-open-messenger"));
                                                }
                                            }}
                                            className="flex-1 text-center px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold"
                                        >
                                            Otwórz Messenger
                                        </Link>
                                        <Link
                                            href="/dashboard/akceptacje"
                                            onClick={() => setAcceptanceMenuOpen(false)}
                                            className="flex-1 text-center px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold"
                                        >
                                            Kolejka akceptacji
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </div>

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

                        <div className="relative" ref={userMenuRef}>
                            <button
                                type="button"
                                onClick={() => setUserMenuOpen((v) => !v)}
                                aria-expanded={userMenuOpen}
                                aria-haspopup="menu"
                                className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 transition cursor-pointer"
                            >
                                <span className="w-8 h-8 rounded-lg bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                                    {(user.firstName?.[0] || "")}{(user.lastName?.[0] || "") || "U"}
                                </span>
                                <span className="hidden sm:flex flex-col items-start leading-tight text-left">
                                    <span className="text-xs font-bold text-slate-900 whitespace-nowrap">
                                        {user.firstName} {user.lastName}
                                    </span>
                                    <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
                                        {user.roleName || user.roleId}
                                    </span>
                                </span>
                                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${userMenuOpen ? "rotate-180" : ""}`} />
                            </button>

                            {userMenuOpen && (
                                <div
                                    role="menu"
                                    className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden py-1"
                                >
                                    <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70">
                                        <div className="text-xs font-bold text-slate-900 truncate">
                                            {user.firstName} {user.lastName}
                                        </div>
                                        <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                                        <div className="mt-1 inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                            <Shield className="w-3 h-3" />
                                            {user.roleName || user.roleId}
                                        </div>
                                    </div>

                                    <div className="py-1">
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                setShowApkModal(true);
                                            }}
                                            className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 flex items-center gap-2.5 transition cursor-pointer"
                                        >
                                            <Download className="w-4 h-4 text-emerald-600 shrink-0" />
                                            <span>Aplikacja Android (APK)</span>
                                        </button>

                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                setShowPwaInfo(true);
                                            }}
                                            className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-900 flex items-center gap-2.5 transition cursor-pointer"
                                        >
                                            <Smartphone className="w-4 h-4 text-amber-600 shrink-0" />
                                            <span>Instalacja na telefonie (PWA)</span>
                                        </button>
                                    </div>

                                    <div className="border-t border-slate-100 pt-1">
                                        {isAdminUser && (
                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                    setUserMenuOpen(false);
                                                    setShowAdminResetModal(true);
                                                }}
                                                className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition cursor-pointer"
                                            >
                                                <Trash2 className="w-4 h-4 shrink-0" />
                                                <span>Wyczyść dane (Admin)</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                void handleLogout();
                                            }}
                                            className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition cursor-pointer"
                                        >
                                            <LogOut className="w-4 h-4 shrink-0" />
                                            <span>Wyloguj się</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>
                <main className="flex-1 overflow-auto min-h-0">
                    {children}
                </main>
                <WarehouseChatWidget isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
                <AndroidApkReleaseModal open={showApkModal} onClose={() => setShowApkModal(false)} />
                {isAdminUser && showAdminResetModal && (
                    <AdminDataResetModal
                        getAuthToken={async () => (firebaseUser ? await firebaseUser.getIdToken() : null)}
                        onResetComplete={() => {
                            router.refresh();
                        }}
                        onClose={() => setShowAdminResetModal(false)}
                    />
                )}

                {showPwaInfo && (
                    <div
                        className="fixed inset-0 z-[1100] bg-slate-900/60 flex items-center justify-center p-4"
                        onClick={() => setShowPwaInfo(false)}
                    >
                        <div
                            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 shadow-2xl space-y-3"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                                    <Smartphone className="w-4 h-4 text-amber-600" />
                                    Aplikacje mobilne PESAM (PWA)
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setShowPwaInfo(false)}
                                    className="text-slate-400 hover:text-slate-700 text-lg leading-none cursor-pointer"
                                >
                                    ×
                                </button>
                            </div>
                            <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                    <div className="font-bold text-slate-900">1. Plac & Resztki (magazynierzy / kierowcy)</div>
                                    <div className="font-mono text-[11px] text-blue-700">/plac</div>
                                </div>
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                    <div className="font-bold text-slate-900">2. Dyktafon Budowy (kierownicy)</div>
                                    <div className="font-mono text-[11px] text-blue-700">/voice-order</div>
                                </div>
                                <p className="text-[11px] text-slate-600">
                                    <strong>Android (Chrome):</strong> Menu (⋮) → „Dodaj do ekranu głównego”.<br />
                                    <strong>iOS (Safari):</strong> Udostępnij → „Do ekranu początkowego”.
                                </p>
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowPwaInfo(false);
                                        setShowApkModal(true);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                                >
                                    Pobierz APK (Android)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowPwaInfo(false)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                    Zamknij
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}