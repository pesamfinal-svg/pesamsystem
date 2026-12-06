"use client";
"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
exports.default = DirectorDashboardView;
var react_1 = require("react");
var link_1 = require("next/link");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
function DirectorDashboardView(_a) {
    var _this = this;
    var inventoryItems = _a.inventoryItems, sites = _a.sites, onSwitchToOperational = _a.onSwitchToOperational;
    var user = (0, AuthContext_1.useAuth)().user;
    var _b = (0, react_1.useState)([]), closeoutsPendingDirector = _b[0], setCloseoutsPendingDirector = _b[1];
    var _c = (0, react_1.useState)([]), closeoutsPendingManager = _c[0], setCloseoutsPendingManager = _c[1];
    var _d = (0, react_1.useState)([]), recentClosedCloseouts = _d[0], setRecentClosedCloseouts = _d[1];
    var _e = (0, react_1.useState)([]), pendingClaims = _e[0], setPendingClaims = _e[1];
    var _f = (0, react_1.useState)([]), liquidationProtocols = _f[0], setLiquidationProtocols = _f[1];
    var _g = (0, react_1.useState)([]), siteExpensesThisMonth = _g[0], setSiteExpensesThisMonth = _g[1];
    var _h = (0, react_1.useState)(true), isLoading = _h[0], setIsLoading = _h[1];
    (0, react_1.useEffect)(function () {
        var fetchExecutiveData = function () { return __awaiter(_this, void 0, void 0, function () {
            var closeoutsSnap, allCloseouts, claimsSnap, allClaims, err_1, protoQ, protoSnap, err_2, expSnap, err_3, error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setIsLoading(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 13, 14, 15]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "closeouts"))];
                    case 2:
                        closeoutsSnap = _a.sent();
                        allCloseouts = closeoutsSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setCloseoutsPendingDirector(allCloseouts.filter(function (c) { return c.status === "OCZEKUJE_NA_DYREKCJE"; }));
                        setCloseoutsPendingManager(allCloseouts.filter(function (c) { return c.status === "OCZEKUJE_NA_KIEROWNIKA"; }));
                        setRecentClosedCloseouts(allCloseouts
                            .filter(function (c) { return c.status === "ROZLICZONA"; })
                            .slice(0, 5));
                        _a.label = 3;
                    case 3:
                        _a.trys.push([3, 5, , 6]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "claims"))];
                    case 4:
                        claimsSnap = _a.sent();
                        allClaims = claimsSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setPendingClaims(allClaims.filter(function (c) { return c.status !== "ZAKOŃCZONA" && c.status !== "ARCHIWUM"; }));
                        return [3 /*break*/, 6];
                    case 5:
                        err_1 = _a.sent();
                        console.warn("Błąd pobierania claims:", err_1);
                        return [3 /*break*/, 6];
                    case 6:
                        _a.trys.push([6, 8, , 9]);
                        protoQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("type", "==", "LIKWIDACJA"));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(protoQ)];
                    case 7:
                        protoSnap = _a.sent();
                        setLiquidationProtocols(protoSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                        return [3 /*break*/, 9];
                    case 8:
                        err_2 = _a.sent();
                        console.warn("Błąd pobierania protokołów likwidacji:", err_2);
                        return [3 /*break*/, 9];
                    case 9:
                        _a.trys.push([9, 11, , 12]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "site_expenses"))];
                    case 10:
                        expSnap = _a.sent();
                        setSiteExpensesThisMonth(expSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                        return [3 /*break*/, 12];
                    case 11:
                        err_3 = _a.sent();
                        console.warn("Błąd pobierania site_expenses:", err_3);
                        return [3 /*break*/, 12];
                    case 12: return [3 /*break*/, 15];
                    case 13:
                        error_1 = _a.sent();
                        console.error("Błąd ładowania danych kokpitu dyrekcji:", error_1);
                        return [3 /*break*/, 15];
                    case 14:
                        setIsLoading(false);
                        return [7 /*endfinally*/];
                    case 15: return [2 /*return*/];
                }
            });
        }); };
        fetchExecutiveData();
    }, []);
    // --- KALKULACJE MAJĄTKOWE ---
    var totalAssetsValue = inventoryItems.reduce(function (sum, item) {
        var qty = item.type === "UNIQUE" ? 1 : (item.totalQuantity || 0);
        return sum + ((item.purchasePrice || 0) * qty);
    }, 0);
    var activeSitesList = sites.filter(function (s) { return s.status !== "ZAKOŃCZONA"; });
    var activeSiteIds = new Set(activeSitesList.map(function (s) { return s.id; }));
    // Wartość sprzętu w terenie na budowach
    var assetsInField = 0;
    inventoryItems.forEach(function (item) {
        if (item.allocations) {
            Object.entries(item.allocations).forEach(function (_a) {
                var sId = _a[0], qty = _a[1];
                if (activeSiteIds.has(sId) && typeof qty === "number" && qty > 0) {
                    assetsInField += (item.purchasePrice || 0) * qty;
                }
            });
        }
    });
    // Sprzęt wolny na bazie
    var assetsInWarehouse = Math.max(0, totalAssetsValue - assetsInField);
    // Suma zablokowana u inwestorów ze spraw oczekujących
    var totalDisputedAtInvestors = closeoutsPendingDirector.reduce(function (sum, c) {
        var _a;
        return sum + (((_a = c.financialSummary) === null || _a === void 0 ? void 0 : _a.totalDisputedCost) || 0);
    }, 0);
    // Suma strat z oczekujących zamknięć
    var totalPendingLosses = closeoutsPendingDirector.reduce(function (sum, c) {
        var _a;
        return sum + (((_a = c.financialSummary) === null || _a === void 0 ? void 0 : _a.totalLossCost) || 0);
    }, 0);
    return (<div className="space-y-8 animate-fade-in font-sans">
            
            {/* GÓRNY BANER POWITALNY ZARZĄDU */}
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                                KOKPIT ZARZĄDU PESAM
                            </span>
                            <span className="text-slate-400 text-xs">
                                • {new Date().toLocaleDateString("pl-PL", { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                            </span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1.5">
                            Dzień dobry, {user === null || user === void 0 ? void 0 : user.firstName} {user === null || user === void 0 ? void 0 : user.lastName}
                        </h1>
                        <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
                            Panel decyzyjny Dyrekcji i Prezesa Zarządu. Sprawdź oczekujące zamknięcia budów, orzeczenia strat oraz stan majątku spółki.
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 w-full md:w-auto justify-end">
                        {onSwitchToOperational && (<button onClick={onSwitchToOperational} className="bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm">
                                <span>📦</span> Widok Magazynu
                            </button>)}
                        <link_1.default href="/dashboard/closeout-approvals" className="bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider px-5 py-2.5 rounded-xl shadow-lg shadow-blue-500/30 transition flex items-center gap-2">
                            <span>✍️</span> Autoryzacje ({closeoutsPendingDirector.length})
                        </link_1.default>
                    </div>
                </div>

                {/* TŁO DEKORACYJNE */}
                <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"/>
            </div>

            {/* SEKCJA 1: SKRZYNKA DECYZJI ZARZĄDU (CO WYMAGA MOJEJ AKCJI) */}
            <div className="space-y-4">
                <div className="flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-black text-slate-800 tracking-tight flex items-center gap-2">
                            <span>🚨</span> Skrzynka Decyzji Zarządu
                        </h2>
                        <p className="text-xs text-slate-500">Sprawy wymagające Twojego podpisu, orzeczenia lub akceptacji</p>
                    </div>
                    {isLoading && <span className="text-xs text-slate-400 animate-pulse font-medium">Odświeżanie danych...</span>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    
                    {/* KAFELEK 1: ZAMKNIĘCIA BUDÓW */}
                    <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between">
                        <div>
                            <div className="flex justify-between items-start">
                                <span className="p-3 bg-red-50 text-red-700 rounded-2xl text-xl font-bold">🔒</span>
                                <span className={"font-mono font-black text-xs px-2.5 py-1 rounded-full ".concat(closeoutsPendingDirector.length > 0 ? "bg-red-100 text-red-800 animate-pulse" : "bg-slate-100 text-slate-600")}>
                                    {closeoutsPendingDirector.length} do decyzji
                                </span>
                            </div>
                            <h3 className="font-black text-slate-900 text-base mt-3">Zamknięcia Budów</h3>
                            <p className="text-slate-500 text-xs mt-1">
                                Sprawy rozliczone przez magazyn i podpisane przez kierowników, czekające na ostateczną autoryzację Zarządu.
                            </p>

                            {/* SZYBKA LISTA SPRAW */}
                            <div className="mt-3 space-y-1.5 border-t pt-2.5">
                                {closeoutsPendingDirector.length === 0 ? (<p className="text-slate-400 text-[11px] italic">Brak spraw oczekujących na Zarząd.</p>) : (closeoutsPendingDirector.slice(0, 2).map(function (c) {
            var _a;
            return (<div key={c.id} className="p-2 bg-slate-50 rounded-xl text-[11px] flex justify-between items-center">
                                            <span className="font-bold text-slate-800 truncate max-w-[140px]">{c.siteName}</span>
                                            <span className="text-red-700 font-bold">{((_a = c.financialSummary) === null || _a === void 0 ? void 0 : _a.totalLossCost) || 0} zł strat</span>
                                        </div>);
        }))}
                            </div>
                        </div>

                        <div className="pt-4 border-t mt-4">
                            <link_1.default href="/dashboard/closeout-approvals" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5">
                                <span>Otwórz Centrum Zatwierdzeń</span> &rarr;
                            </link_1.default>
                        </div>
                    </div>

                    {/* KAFELEK 2: SĄD PESAM / SPRAWY CLS */}
                    <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between">
                        <div>
                            <div className="flex justify-between items-start">
                                <span className="p-3 bg-amber-50 text-amber-700 rounded-2xl text-xl font-bold">⚖️</span>
                                <span className={"font-mono font-black text-xs px-2.5 py-1 rounded-full ".concat(pendingClaims.length > 0 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600")}>
                                    {pendingClaims.length} w toku
                                </span>
                            </div>
                            <h3 className="font-black text-slate-900 text-base mt-3">Sąd Sprzętowy (CLS)</h3>
                            <p className="text-slate-500 text-xs mt-1">
                                Spory dotyczące uszkodzeń sprzętu na budowach. AI przesłuchało kierowników i przygotowało raporty do wyroku.
                            </p>

                            <div className="mt-3 space-y-1.5 border-t pt-2.5">
                                {pendingClaims.length === 0 ? (<p className="text-slate-400 text-[11px] italic">Brak otwartych postępowań szkodowych.</p>) : (pendingClaims.slice(0, 2).map(function (cl) { return (<div key={cl.id} className="p-2 bg-amber-50/50 rounded-xl text-[11px] flex justify-between items-center">
                                            <span className="font-bold text-slate-800 truncate max-w-[140px]">{cl.inventoryName || "Sprzęt"}</span>
                                            <span className="text-amber-800 font-bold uppercase text-[9px]">{cl.status || "W toku"}</span>
                                        </div>); }))}
                            </div>
                        </div>

                        <div className="pt-4 border-t mt-4">
                            <link_1.default href="/dashboard/claims" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5">
                                <span>Przejdź do Wokandy CLS</span> &rarr;
                            </link_1.default>
                        </div>
                    </div>

                    {/* KAFELEK 3: PROTOKOŁY LIKWIDACJI MAJĄTKU (PL) */}
                    <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between">
                        <div>
                            <div className="flex justify-between items-start">
                                <span className="p-3 bg-blue-50 text-blue-700 rounded-2xl text-xl font-bold">📋</span>
                                <span className="font-mono font-black text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                                    {liquidationProtocols.length} w rejestrze
                                </span>
                            </div>
                            <h3 className="font-black text-slate-900 text-base mt-3">Likwidacja Majątku (PL)</h3>
                            <p className="text-slate-500 text-xs mt-1">
                                Protokoły fizycznego wykreślenia zniszczonego i zużytego sprzętu z ewidencji księgowej spółki.
                            </p>

                            <div className="mt-3 space-y-1.5 border-t pt-2.5 text-[11px] text-slate-600">
                                <p>Wnioski likwidacyjne komisji magazynowej generują się bezpośrednio z zatwierdzeń budów do podpisu Prezesa.</p>
                            </div>
                        </div>

                        <div className="pt-4 border-t mt-4">
                            <link_1.default href="/dashboard/closeout-approvals" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5">
                                <span>Podgląd i Druk Protokołów</span> &rarr;
                            </link_1.default>
                        </div>
                    </div>

                </div>
            </div>

            {/* SEKCJA 2: RADAR MAJĄTKU I FINANSÓW (KPI NA ŻYWO) */}
            <div className="space-y-4">
                <div>
                    <h2 className="text-lg font-black text-slate-800 tracking-tight flex items-center gap-2">
                        <span>📊</span> Radar Majątku i Ryzyk Finansowych
                    </h2>
                    <p className="text-xs text-slate-500">Kluczowe wskaźniki wartości i alokacji sprzętu PESAM</p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    
                    <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Majątek na Budowach</p>
                        <p className="text-xl sm:text-2xl font-black text-blue-900 mt-1">
                            {assetsInField.toLocaleString("pl-PL")} zł
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">Pracuje na {activeSitesList.length} budowach</p>
                    </div>

                    <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Majątek Wolny (Baza)</p>
                        <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                            {assetsInWarehouse.toLocaleString("pl-PL")} zł
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">Dostępny w magazynie centralnym</p>
                    </div>

                    <div className="bg-white p-5 rounded-3xl border border-amber-300 bg-amber-50/40 shadow-sm">
                        <p className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Spór / U Inwestora</p>
                        <p className="text-xl sm:text-2xl font-black text-amber-900 mt-1">
                            {totalDisputedAtInvestors.toLocaleString("pl-PL")} zł
                        </p>
                        <p className="text-[10px] text-amber-700 mt-1">Do refakturowania lub odbioru</p>
                    </div>

                    <div className="bg-white p-5 rounded-3xl border border-red-200 bg-red-50/40 shadow-sm">
                        <p className="text-[10px] font-black uppercase text-red-800 tracking-wider">Straty do Autoryzacji</p>
                        <p className="text-xl sm:text-2xl font-black text-red-900 mt-1">
                            {totalPendingLosses.toLocaleString("pl-PL")} zł
                        </p>
                        <p className="text-[10px] text-red-700 mt-1">Wnioski o odpis w koszty</p>
                    </div>

                </div>
            </div>

            {/* SEKCJA 3: AKTYWNE INWESTYCJE I SZYBKIE PRZEJŚCIE */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex justify-between items-center">
                    <div>
                        <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">
                            Status Inwestycji ({activeSitesList.length} aktywnych budów)
                        </h2>
                        <p className="text-xs text-slate-500">Szybki podgląd prowadzonych kontraktów i ich kierowników</p>
                    </div>
                    <link_1.default href="/dashboard/sites" className="text-xs font-bold text-blue-600 hover:text-blue-800 underline">
                        Zarządzaj budowami &rarr;
                    </link_1.default>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeSitesList.slice(0, 6).map(function (site) { return (<div key={site.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 hover:border-blue-300 transition flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-slate-900 text-sm">{site.name}</h4>
                                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">
                                        Aktywna
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">📍 {site.location || "Polska"}</p>
                            </div>
                            <div className="mt-3 pt-2 border-t border-slate-200 flex justify-between items-center text-[10px]">
                                <span className="text-slate-400">Rozliczenie:</span>
                                <link_1.default href="/dashboard/closeouts" className="font-bold text-blue-600 hover:underline">
                                    Audyt majątku &rarr;
                                </link_1.default>
                            </div>
                        </div>); })}
                </div>
            </div>

            {/* SEKCJA 4: SZYBKIE SKRÓTY DYREKCJI */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <link_1.default href="/dashboard/closeout-approvals" className="p-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs flex items-center gap-2 transition shadow-sm">
                    <span className="text-lg">✍️</span>
                    <span>Zatwierdzanie Zamknięć</span>
                </link_1.default>
                <link_1.default href="/dashboard/claims" className="p-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs flex items-center gap-2 transition shadow-sm">
                    <span className="text-lg">⚖️</span>
                    <span>Centrum Spraw (CLS)</span>
                </link_1.default>
                <link_1.default href="/dashboard/inventory" className="p-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs flex items-center gap-2 transition shadow-sm">
                    <span className="text-lg">📦</span>
                    <span>Katalog Majątku i Wyceny</span>
                </link_1.default>
                <link_1.default href="/dashboard/admin/settings" className="p-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs flex items-center gap-2 transition shadow-sm">
                    <span className="text-lg">⚙️</span>
                    <span>Ustawienia Systemu</span>
                </link_1.default>
            </div>

        </div>);
}
