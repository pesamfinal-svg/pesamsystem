// src/app/(dashboard)/dashboard/page.tsx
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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = DashboardPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var permissions_1 = require("@/lib/auth/permissions");
var link_1 = require("next/link");
var DirectorDashboardView_1 = require("@/components/dashboard/DirectorDashboardView");
function DashboardPage() {
    var _this = this;
    var _a, _b, _c, _d, _e, _f, _g;
    var _h = (0, AuthContext_1.useAuth)(), user = _h.user, firebaseUser = _h.firebaseUser, authLoading = _h.loading;
    var router = (0, navigation_1.useRouter)();
    var _j = (0, react_1.useState)([]), items = _j[0], setItems = _j[1];
    var _k = (0, react_1.useState)([]), sites = _k[0], setSites = _k[1];
    var _l = (0, react_1.useState)(0), pendingProtocolsCount = _l[0], setPendingProtocolsCount = _l[1];
    var _m = (0, react_1.useState)(0), pendingWzCount = _m[0], setPendingWzCount = _m[1];
    var _o = (0, react_1.useState)(0), pendingSiteExpensesCount = _o[0], setPendingSiteExpensesCount = _o[1];
    var _p = (0, react_1.useState)(true), loading = _p[0], setLoading = _p[1];
    // Stan widoku Pulpitu: Kokpit Dyrekcji vs Widok Operacyjny Magazynu
    var _q = (0, react_1.useState)("DIRECTOR"), dashboardView = _q[0], setDashboardView = _q[1];
    // NOWE STANY DLA WIDŻETU MIEJSC SKŁADOWANIA (PLAC / HALE)
    var _r = (0, react_1.useState)([]), storageLocations = _r[0], setStorageLocations = _r[1];
    var _s = (0, react_1.useState)(true), isStorageWidgetVisible = _s[0], setIsStorageWidgetVisible = _s[1];
    var _t = (0, react_1.useState)(null), activeLocationModal = _t[0], setActiveLocationModal = _t[1];
    var _u = (0, react_1.useState)(""), modalSearchTerm = _u[0], setModalSearchTerm = _u[1];
    var _v = (0, react_1.useState)("ALL"), modalCategoryFilter = _v[0], setModalCategoryFilter = _v[1];
    var _w = (0, react_1.useState)(null), sendingAlertLocationId = _w[0], setSendingAlertLocationId = _w[1];
    // Wysyłanie alertu e-mail o zapełnieniu (dla wybranej strefy lub dla wszystkich przepełnionych)
    var handleSendCapacityAlert = function (targetLoc) { return __awaiter(_this, void 0, void 0, function () {
        var updater, targetId, locsToSend, confirmText, res, data, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    updater = user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() || user.email || 'Dyspozytor' : 'Dyspozytor';
                    targetId = targetLoc ? targetLoc.id : "ALL";
                    locsToSend = targetLoc
                        ? [targetLoc]
                        : storageLocations.filter(function (l) {
                            var fill = l.totalCapacity > 0 ? (l.currentOccupied / l.totalCapacity) * 100 : 0;
                            return fill >= (l.alertThreshold || 70);
                        });
                    if (locsToSend.length === 0) {
                        alert("Żadna ze stref nie przekracza progu ostrzegawczego (>= 70%). Możesz jednak wysłać alert bezpośrednio z poziomu konkretnej strefy.");
                        return [2 /*return*/];
                    }
                    confirmText = targetLoc
                        ? "Czy na pewno chcesz wys\u0142a\u0107 powiadomienie e-mail o stanie strefy: \"".concat(targetLoc.name, "\"?")
                        : "Czy na pewno chcesz wys\u0142a\u0107 powiadomienie e-mail o zape\u0142nieniu stref (".concat(locsToSend.length, " stref)?");
                    if (!window.confirm(confirmText))
                        return [2 /*return*/];
                    setSendingAlertLocationId(targetId);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/warehouse-capacity-alert", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                locations: locsToSend.map(function (l) { return ({
                                    name: l.name,
                                    totalCapacity: l.totalCapacity,
                                    currentOccupied: l.currentOccupied,
                                    fillPercentage: l.totalCapacity > 0 ? Math.round((l.currentOccupied / l.totalCapacity) * 100) : 0,
                                    alertThreshold: l.alertThreshold || 70,
                                    criticalThreshold: l.criticalThreshold || 85,
                                    categories: l.categories,
                                    thresholdType: (l.totalCapacity > 0 && (l.currentOccupied / l.totalCapacity) * 100 >= (l.criticalThreshold || 85)) ? "CRITICAL" : "ALERT"
                                }); }),
                                updaterName: updater
                            })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    if (data.success) {
                        alert("\u2705 Alert e-mail zosta\u0142 pomy\u015Blnie wys\u0142any!\n".concat(data.message || ''));
                    }
                    else {
                        alert("\u26A0\uFE0F Komunikat: ".concat(data.message || data.error || 'Nie udało się wysłać powiadomienia.'));
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    console.error("Błąd wysyłania alertu:", err_1);
                    alert("Wystąpił błąd podczas próby wysłania powiadomienia e-mail.");
                    return [3 /*break*/, 6];
                case 5:
                    setSendingAlertLocationId(null);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // NOWE STANY SPECJALNE DLA KIEROWNIKA BUDOWY (OBSŁUGA WIELU BUDÓW)
    var _x = (0, react_1.useState)(""), activeManagerSiteId = _x[0], setActiveManagerSiteId = _x[1];
    var _y = (0, react_1.useState)([]), managerProtocols = _y[0], setManagerProtocols = _y[1];
    var _z = (0, react_1.useState)(0), managerActiveClaimsCount = _z[0], setManagerActiveClaimsCount = _z[1];
    var _0 = (0, react_1.useState)(false), statsLoading = _0[0], setStatsLoading = _0[1];
    // Zabezpieczenie przed brakiem sesji
    (0, react_1.useEffect)(function () {
        if (!authLoading && !firebaseUser) {
            router.push("/login");
        }
    }, [firebaseUser, authLoading, router]);
    // 1. POBIERANIE DANYCH GLOBALNYCH (Katalog, Budowy, Ogólne Alerty)
    (0, react_1.useEffect)(function () {
        var fetchGlobalData = function () { return __awaiter(_this, void 0, void 0, function () {
            var invSnap, allItems, sitesSnap, allSites, q, protoSnap, wzQ, wzSnap, expPendingQ, expPendingSnap, _a, claimsQ, claimsSnap, activeClaims, mSites, capSnap, capData, savedWidgetPref, error_1;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (!user)
                            return [2 /*return*/];
                        setLoading(true);
                        _b.label = 1;
                    case 1:
                        _b.trys.push([1, 12, 13, 14]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory"))];
                    case 2:
                        invSnap = _b.sent();
                        allItems = invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setItems(allItems);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                    case 3:
                        sitesSnap = _b.sent();
                        allSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setSites(allSites);
                        q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("status", "==", "OCZEKUJACY"), (0, firestore_1.where)("type", "==", "ZWROT"));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                    case 4:
                        protoSnap = _b.sent();
                        setPendingProtocolsCount(protoSnap.size);
                        wzQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "pending_wz_items"), (0, firestore_1.where)("status", "==", "OCZEKUJACY_NA_PRZYPISANIE"));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(wzQ)];
                    case 5:
                        wzSnap = _b.sent();
                        setPendingWzCount(wzSnap.size);
                        _b.label = 6;
                    case 6:
                        _b.trys.push([6, 8, , 9]);
                        expPendingQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_expenses"), (0, firestore_1.where)("approval_status", "==", "PENDING_CONSERVATOR"));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(expPendingQ)];
                    case 7:
                        expPendingSnap = _b.sent();
                        setPendingSiteExpensesCount(expPendingSnap.size);
                        return [3 /*break*/, 9];
                    case 8:
                        _a = _b.sent();
                        setPendingSiteExpensesCount(0);
                        return [3 /*break*/, 9];
                    case 9:
                        claimsQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "claims"), (0, firestore_1.where)("assignedManagers", "array-contains", user.uid));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(claimsQ)];
                    case 10:
                        claimsSnap = _b.sent();
                        activeClaims = claimsSnap.docs.map(function (d) { return d.data(); }).filter(function (c) { return c.status !== "ZAMKNIETA"; });
                        setManagerActiveClaimsCount(activeClaims.length);
                        mSites = allSites.filter(function (s) { var _a, _b; return ((_a = user.assignedSites) === null || _a === void 0 ? void 0 : _a.includes("ALL")) || ((_b = user.assignedSites) === null || _b === void 0 ? void 0 : _b.includes(s.id)); });
                        if (mSites.length > 0 && !activeManagerSiteId) {
                            setActiveManagerSiteId(mSites[0].id);
                        }
                        return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"))];
                    case 11:
                        capSnap = _b.sent();
                        if (capSnap.exists()) {
                            capData = capSnap.data() || {};
                            if (Array.isArray(capData.locations) && capData.locations.length > 0) {
                                setStorageLocations(capData.locations);
                            }
                        }
                        savedWidgetPref = localStorage.getItem("pesam_widget_storage_locations");
                        if (savedWidgetPref !== null) {
                            setIsStorageWidgetVisible(savedWidgetPref === "true");
                        }
                        return [3 /*break*/, 14];
                    case 12:
                        error_1 = _b.sent();
                        console.error("Błąd pobierania danych globalnych:", error_1);
                        return [3 /*break*/, 14];
                    case 13:
                        setLoading(false);
                        return [7 /*endfinally*/];
                    case 14: return [2 /*return*/];
                }
            });
        }); };
        if (user)
            fetchGlobalData();
    }, [user]);
    // --- DETEKCJA UPRAWNIEŃ ---
    var isWarehouse = user ? (0, permissions_1.hasPermission)("acceptReturns", user.rolePermissions, user.permissionOverrides) : false;
    var isAccountant = user ? (0, permissions_1.hasPermission)("workersAddToSite", user.rolePermissions, user.permissionOverrides) : false;
    var isManager = user ? (0, permissions_1.hasPermission)("viewSiteState", user.rolePermissions, user.permissionOverrides) : false;
    var canManageCloseouts = user ? (0, permissions_1.hasPermission)("manageProjectCloseouts", user.rolePermissions, user.permissionOverrides) : false;
    var canApproveWz = user ? (0, permissions_1.hasPermission)("wzApproveDelivery", user.rolePermissions, user.permissionOverrides) : false;
    var canManageSiteExpenses = user ? (0, permissions_1.hasPermission)("manageSiteExpenses", user.rolePermissions, user.permissionOverrides) : false;
    var canApproveExpenses = canApproveWz || canManageSiteExpenses || canManageCloseouts;
    var canCreateWz = user ? (0, permissions_1.hasPermission)("wzCreateDelivery", user.rolePermissions, user.permissionOverrides) : false;
    // Sprawdzamy czy użytkownik ma dostęp do przeglądania katalogu sprzętu
    var canViewCatalog = user ? (0, permissions_1.hasPermission)("viewInventory", user.rolePermissions, user.permissionOverrides) : false;
    // Sprawdzamy czy użytkownik jest administratorem
    var isUserAdmin = Boolean(user && (((_a = user.roleName) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === "admin" ||
        ((_b = user.roleName) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes("administrator")) ||
        ((_c = user.email) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes("admin"))));
    // Dostęp do dedykowanego widżetu zapełnienia stref magazynowych (Plac / JPP)
    var canViewStorageWidget = Boolean(user && (isUserAdmin ||
        (0, permissions_1.hasPermission)("widgetStorageLocations", user.rolePermissions, user.permissionOverrides)));
    var toggleStorageWidget = function () {
        setIsStorageWidgetVisible(function (prev) {
            var next = !prev;
            try {
                localStorage.setItem("pesam_widget_storage_locations", String(next));
            }
            catch (e) { }
            return next;
        });
    };
    // Sprawdzamy, czy użytkownik posiada JAKIEKOLWIEK uprawnienie do wyświetlenia sekcji operacyjnych (Magazyn, Biuro, Zarządzanie budową)
    var hasAnyOperationalPermission = isWarehouse || isAccountant || isManager || canManageCloseouts || canViewStorageWidget;
    // 2. DYNAMICZNE POBIERANIE DANYCH DLA WYBRANEJ BUDOWY KIEROWNIKA
    (0, react_1.useEffect)(function () {
        var fetchSiteSpecificData = function () { return __awaiter(_this, void 0, void 0, function () {
            var protoInSnap, protoOutSnap, combined, e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!activeManagerSiteId || !isManager)
                            return [2 /*return*/];
                        setStatsLoading(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 4, 5, 6]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", activeManagerSiteId)))];
                    case 2:
                        protoInSnap = _a.sent();
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("sourceId", "==", activeManagerSiteId)))];
                    case 3:
                        protoOutSnap = _a.sent();
                        combined = __spreadArray(__spreadArray([], protoInSnap.docs.map(function (d) { return d.data(); }), true), protoOutSnap.docs.map(function (d) { return d.data(); }), true);
                        setManagerProtocols(combined);
                        return [3 /*break*/, 6];
                    case 4:
                        e_1 = _a.sent();
                        console.error("Błąd pobierania protokołów budowy:", e_1);
                        return [3 /*break*/, 6];
                    case 5:
                        setStatsLoading(false);
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        }); };
        fetchSiteSpecificData();
    }, [activeManagerSiteId, isManager]);
    // Jeśli się ładuje, pokaż cokolwiek, żeby nie było białego ekranu
    if (authLoading || (user && loading)) {
        return <div className="p-10 text-center text-slate-500 animate-pulse">Ładowanie panelu głównego...</div>;
    }
    if (!firebaseUser)
        return null;
    // --- OBLICZENIA STATYSTYK ---
    var activeSites = sites.filter(function (s) { return s.status !== "ZAKOŃCZONA" && s.location !== "Wpis ręczny"; });
    var itemsInRepair = items.filter(function (i) { return i.status === "uszkodzone" || i.status === "do przeglądu"; });
    // Alerty niskiego stanu drobnicy BHP dla Magazyniera
    var lowStockAlerts = items.filter(function (i) {
        var _a, _b, _c;
        return i.type === "BULK" &&
            i.availableQuantity < 5 &&
            (((_a = i.category) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes("bhp")) || ((_b = i.category) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes("osobiste")) || ((_c = i.category) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes("ręczne")));
    });
    // Wartość aktywnego sprzętu unikalnego na budowach (Księgowość)
    var equipmentInField = items.filter(function (i) { return i.type === "UNIQUE" && i.currentLocation !== "MAGAZYN PESAM"; });
    var totalFieldAssetsValue = equipmentInField.reduce(function (sum, item) { return sum + (item.purchasePrice || 0); }, 0);
    // --- FILTROWANIE DLA KIEROWNIKA (DLA WYBRANEJ BUDOWY) ---
    var managerSite = sites.find(function (s) { return s.id === activeManagerSiteId; });
    // Lista wszystkich przypisanych kierownikowi budów (do dropdowna)
    var managerSites = sites.filter(function (s) { var _a, _b; return ((_a = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _a === void 0 ? void 0 : _a.includes("ALL")) || ((_b = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _b === void 0 ? void 0 : _b.includes(s.id)); });
    var itemsOnManagerSite = items.filter(function (i) { return i.allocations && i.allocations[activeManagerSiteId] > 0; });
    // Data sprzed 7 dni do porównania chronologicznego
    var sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    var sevenDaysAgoISO = sevenDaysAgo.toISOString();
    // 1. Wydania z magazynu na AKTUALNĄ budowę (7 dni)
    var managerRecentIssues = managerProtocols.filter(function (p) {
        return p.type === "WYDANIE" &&
            p.destinationId === activeManagerSiteId &&
            p.createdAt >= sevenDaysAgoISO;
    });
    // 2. Zwroty z AKTUALNEJ budowy oczekujące na akceptację
    var managerPendingReturns = managerProtocols.filter(function (p) {
        return p.type === "ZWROT" &&
            p.sourceId === activeManagerSiteId &&
            p.status === "OCZEKUJACY";
    });
    // 3. Zakupy bezpośrednie na AKTUALNĄ budowę (7 dni)
    var managerRecentDirectPurchases = managerProtocols.filter(function (p) {
        return p.type === "DOSTAWA_BEZP" &&
            p.destinationId === activeManagerSiteId &&
            p.createdAt >= sevenDaysAgoISO;
    });
    // Obliczanie zaległych i nadchodzących przeglądów BHP
    var todayStr = new Date().toISOString().split("T")[0];
    var todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    var overdueBhpItems = items.filter(function (i) {
        if (!i.requiresInspection || !i.nextInspectionDate)
            return false;
        return i.nextInspectionDate < todayStr;
    });
    var upcomingBhpItems = items.filter(function (i) {
        if (!i.requiresInspection || !i.nextInspectionDate)
            return false;
        var parts = i.nextInspectionDate.split('-');
        var nextDate = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date(i.nextInspectionDate);
        nextDate.setHours(0, 0, 0, 0);
        var diffDays = Math.ceil((nextDate.getTime() - todayDate.getTime()) / (1000 * 3600 * 24));
        return diffDays >= 0 && diffDays <= 30;
    });
    var isExecutive = Boolean(user && ((0, permissions_1.hasPermission)("viewDirectorDashboard", user.rolePermissions, user.permissionOverrides) ||
        (0, permissions_1.hasPermission)("manageProjectCloseouts", user.rolePermissions, user.permissionOverrides) ||
        ((_d = user.roleId) === null || _d === void 0 ? void 0 : _d.toLowerCase().includes("szef")) ||
        ((_e = user.roleName) === null || _e === void 0 ? void 0 : _e.toLowerCase().includes("szef")) ||
        ((_f = user.roleId) === null || _f === void 0 ? void 0 : _f.toLowerCase().includes("dyrektor")) ||
        ((_g = user.roleName) === null || _g === void 0 ? void 0 : _g.toLowerCase().includes("dyrektor")) ||
        user.email === "d.mytnik@pesam.pl" ||
        user.email === "m.zaborniak@pesam.pl"));
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8 animate-fade-in">
            {/* Witaj pracowniku / Dyrektorze (Zawsze widoczne na górze) */}
            <div className="bg-white rounded-3xl p-6 border shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">Witaj, {(user === null || user === void 0 ? void 0 : user.firstName) || firebaseUser.email}! 👋</h1>
                    {user && (<p className="text-sm text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                            <span>Twoja rola w systemie:</span>
                            <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded text-xs uppercase tracking-wider">{user.roleName || user.roleId}</span>
                            {isExecutive && (<span className="bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded text-xs uppercase tracking-wider">Konto Zarządcze</span>)}
                        </p>)}
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto justify-end">
                    {/* PRZEŁĄCZNIK WIDOKU DLA ZARZĄDU / DYREKCJI */}
                    {isExecutive && (<div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-bold w-full sm:w-auto justify-center">
                            <button type="button" onClick={function () { return setDashboardView("DIRECTOR"); }} className={"px-3 py-1.5 rounded-xl transition cursor-pointer ".concat(dashboardView === "DIRECTOR"
                ? "bg-slate-900 text-white shadow-sm font-black"
                : "text-slate-600 hover:text-slate-900")}>
                                👔 Kokpit Dyrekcji
                            </button>
                            <button type="button" onClick={function () { return setDashboardView("OPERATIONAL"); }} className={"px-3 py-1.5 rounded-xl transition cursor-pointer ".concat(dashboardView === "OPERATIONAL"
                ? "bg-slate-900 text-white shadow-sm font-black"
                : "text-slate-600 hover:text-slate-900")}>
                                📦 Widok Magazynu
                            </button>
                        </div>)}
                    <div className="text-slate-400 font-mono text-xs text-right hidden sm:block">PESAM System v1.5 • {new Date().toLocaleDateString("pl-PL")}</div>
                </div>
            </div>

            {/* Ostrzeżenie o braku profilu w bazie Firestore */}
            {!user && (<div className="bg-yellow-50 border border-yellow-200 p-6 rounded-3xl shadow-sm">
                    <h3 className="font-bold text-yellow-800 text-lg">Brak profilu w bazie!</h3>
                    <p className="text-yellow-700 mt-2 text-sm leading-relaxed">
                        Jesteś poprawnie zalogowany do systemu, ale Twoje konto nie posiada jeszcze profilu w bazie <b>Firestore (kolekcja 'users')</b>.
                        System nie wie, jakie masz uprawnienia, dlatego na razie widzisz tylko ten ekran. Poproś administratora o nadanie uprawnień.
                    </p>
                </div>)}

            {/* ========================================================================= */}
            {/* WARIANT 1: KOKPIT DYREKCJI I PREZESA ZARZĄDU                              */}
            {/* ========================================================================= */}
            {user && isExecutive && dashboardView === "DIRECTOR" ? (<DirectorDashboardView_1.default inventoryItems={items} sites={sites} onSwitchToOperational={function () { return setDashboardView("OPERATIONAL"); }}/>) : user && hasAnyOperationalPermission ? (
        /* ========================================================================= */
        /* WARIANT 2: WIDOK OPERACYJNY MAGAZYNU I BUDÓW                              */
        /* ========================================================================= */
        <div className="space-y-8">
                    {/* BANER ALERTO-NOTYFIKACJA O PRZEGLĄDACH TECHNICZNYCH & BHP */}
                    {(overdueBhpItems.length > 0 || upcomingBhpItems.length > 0) && (<div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-xl flex flex-col md:flex-row justify-between items-center gap-6 animate-fade-in border-2 border-purple-400">
                            <div className="flex items-start gap-4 flex-1">
                                <div className="bg-purple-800/80 p-3.5 rounded-2xl text-3xl border border-purple-400 shrink-0">🔧</div>
                                <div className="space-y-2">
                                    <h4 className="font-extrabold text-base uppercase tracking-wider flex items-center gap-2 flex-wrap">
                                        <span>Alerty Przeglądów Technicznych, Serwisowych & BHP</span>
                                        {overdueBhpItems.length > 0 && (<span className="bg-red-600 text-white text-xs px-3 py-0.5 rounded-full font-black animate-pulse">
                                                🔴 Przeterminowane: {overdueBhpItems.length}
                                            </span>)}
                                        {upcomingBhpItems.length > 0 && (<span className="bg-amber-400 text-amber-950 text-xs px-3 py-0.5 rounded-full font-black">
                                                ⚠️ W ciągu 30 dni: {upcomingBhpItems.length}
                                            </span>)}
                                    </h4>
                                    <p className="text-xs text-purple-200 leading-relaxed">
                                        Wykryto sprzęt (zagęszczarki, maszyny, elektronarzędzia, szelki/liny BHP), którego termin okresowego serwisu, gwarancji lub atestu minął albo upływa w ciągu najbliższych 30 dni.
                                    </p>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {__spreadArray(__spreadArray([], overdueBhpItems, true), upcomingBhpItems, true).slice(0, 5).map(function (item) {
                    var isOverdue = item.nextInspectionDate && item.nextInspectionDate < todayStr;
                    return (<span key={item.id} className={"text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ".concat(isOverdue
                            ? "bg-red-900/60 border-red-500 text-red-200"
                            : "bg-amber-900/50 border-amber-500/70 text-amber-200")}>
                                                    <span>{isOverdue ? "🔴" : "⚠️"}</span>
                                                    <span>{item.name}</span>
                                                    <span className="font-mono opacity-80">({item.inventoryNumber})</span>
                                                    <span className="text-[10px] opacity-75">{item.nextInspectionDate}</span>
                                                </span>);
                })}
                                        {overdueBhpItems.length + upcomingBhpItems.length > 5 && (<span className="text-[11px] font-bold px-2 py-1 text-purple-300">
                                                +{overdueBhpItems.length + upcomingBhpItems.length - 5} więcej...
                                            </span>)}
                                    </div>
                                </div>
                            </div>
                            <link_1.default href="/dashboard/inventory?tab=BHP" className="bg-purple-400 hover:bg-purple-300 text-purple-950 px-6 py-3.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition whitespace-nowrap shrink-0 hover:scale-105">
                                Sprawdź w Katalogu ➡️
                            </link_1.default>
                        </div>)}

                    {/* BANER ALERTO-NOTYFIKACJA DLA MAGAZYNIERA O OCZEKUJĄCYCH WZ */}
                    {pendingWzCount > 0 && canApproveWz && (<div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-6 rounded-3xl shadow-lg flex flex-col md:flex-row justify-between items-center gap-4 animate-fade-in">
                            <div className="flex items-center gap-4">
                                <div className="bg-white/20 p-3.5 rounded-2xl text-3xl">📦</div>
                                <div>
                                    <h4 className="font-extrabold text-base uppercase tracking-wider flex items-center gap-2">
                                        <span>Nowe pozycje z WZ do zatwierdzenia</span>
                                        <span className="bg-white text-blue-700 text-xs px-2.5 py-0.5 rounded-full font-black animate-pulse">{pendingWzCount}</span>
                                    </h4>
                                    <p className="text-xs text-blue-100 mt-1 leading-relaxed">
                                        Księgowość wprowadziła nowe zakupy z dokumentów WZ/Faktur na budowę. Wymagają one Twojej weryfikacji i dopasowania do kartotek budowlanych.
                                    </p>
                                </div>
                            </div>
                            <link_1.default href="/dashboard/wz-approvals" className="bg-white text-blue-700 hover:bg-blue-50 px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition whitespace-nowrap">
                                Zatwierdź pozycje WZ ➡️
                            </link_1.default>
                        </div>)}

                    {/* BANER ALERTO-NOTYFIKACJA DLA KONSERWATORA / MAGAZYNIERA O PARAGONACH I NAPRAWACH */}
                    {pendingSiteExpensesCount > 0 && canApproveExpenses && (<div className="bg-gradient-to-r from-amber-600 to-orange-700 text-white p-6 rounded-3xl shadow-lg flex flex-col md:flex-row justify-between items-center gap-4 animate-fade-in">
                            <div className="flex items-center gap-4">
                                <div className="bg-white/20 p-3.5 rounded-2xl text-3xl">🧾</div>
                                <div>
                                    <h4 className="font-extrabold text-base uppercase tracking-wider flex items-center gap-2">
                                        <span>Paragony i koszty napraw do akceptacji</span>
                                        <span className="bg-white text-amber-800 text-xs px-2.5 py-0.5 rounded-full font-black animate-pulse">{pendingSiteExpensesCount}</span>
                                    </h4>
                                    <p className="text-xs text-amber-100 mt-1 leading-relaxed">
                                        Kierowcy zgłosili nowe paragony lub zakupy naprawcze ze zdjęciem dokumentu. Zweryfikuj je z podglądem oryginału przed doliczeniem do kosztów budowy.
                                    </p>
                                </div>
                            </div>
                            <link_1.default href="/dashboard/site-expenses-approvals" className="bg-white text-amber-800 hover:bg-amber-50 px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition whitespace-nowrap">
                                Przejdź do akceptacji ➡️
                            </link_1.default>
                        </div>)}

                    {/* WIDŻET: MIEJSCA SKŁADOWANIA & PLAC (ZAPEŁNIENIE MAGAZYNU JPP) */}
                    {canViewStorageWidget && (<div className="bg-white border rounded-3xl p-6 shadow-sm space-y-6">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4">
                                <div>
                                    <div className="flex items-center gap-2.5">
                                        <span className="text-2xl">📍</span>
                                        <h3 className="text-lg font-black text-slate-800 tracking-tight">
                                            Miejsca Składowania & Plac (Zapełnienie JPP)
                                        </h3>
                                        <span className="bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                                            Widżet
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Monitorowanie wolnych miejsc paletowych (JPP) na placu, halach oraz magazynie chemii.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button type="button" onClick={function () { return handleSendCapacityAlert(); }} disabled={sendingAlertLocationId === "ALL"} className="text-xs font-black text-white bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-700 hover:to-amber-700 disabled:opacity-50 px-3.5 py-1.5 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer" title="Wyślij powiadomienie e-mail o przepełnionych strefach">
                                        <span>{sendingAlertLocationId === "ALL" ? "⏳ Wysyłanie..." : "🚨 Wyślij Alert E-mail"}</span>
                                    </button>
                                    <button type="button" onClick={toggleStorageWidget} className="text-xs font-bold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition" title={isStorageWidgetVisible ? "Zwiń widżet" : "Rozwiń widżet"}>
                                        {isStorageWidgetVisible ? "👁️ Zwiń" : "👁️ Rozwiń widżet"}
                                    </button>
                                    <link_1.default href="/dashboard/inventory" className="text-xs font-black text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition flex items-center gap-1">
                                        ⚙️ Konfiguruj strefy ➡️
                                    </link_1.default>
                                </div>
                            </div>

                            {isStorageWidgetVisible && (<div className="space-y-6">
                                    {storageLocations.length === 0 ? (<div className="p-8 text-center text-slate-400 text-xs italic bg-slate-50 rounded-2xl border border-dashed">
                                            Brak skonfigurowanych miejsc składowania. Skonfiguruj strefy w module reguł magazynu w Katalogu Sprzętu.
                                        </div>) : (<div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                            {storageLocations.map(function (loc) {
                            var totalCap = Number((loc.totalCapacity || 0).toFixed(2));
                            var occupied = Number((loc.currentOccupied || 0).toFixed(2));
                            var fillPct = totalCap > 0 ? Math.min(100, Math.round((occupied / totalCap) * 100)) : 0;
                            var rawFreeSlots = Math.max(0, totalCap - occupied);
                            // Precyzyjne zaokrąglenie do maksymalnie 2 miejsc po przecinku (np. 0.3 zamiast 0.30000000000000004)
                            var freeSlots = Math.round(rawFreeSlots * 100) / 100;
                            var isCritical = fillPct >= (loc.criticalThreshold || 85);
                            var isAlert = !isCritical && fillPct >= (loc.alertThreshold || 70);
                            var barColor = "bg-emerald-500";
                            var badgeColor = "bg-emerald-100 text-emerald-800 border-emerald-200";
                            var badgeText = "Optymalnie";
                            if (isCritical) {
                                barColor = "bg-red-600";
                                badgeColor = "bg-red-100 text-red-800 border-red-200";
                                badgeText = "Krytyczne zapełnienie!";
                            }
                            else if (isAlert) {
                                barColor = "bg-amber-500";
                                badgeColor = "bg-amber-100 text-amber-800 border-amber-200";
                                badgeText = "Próg ostrzegawczy";
                            }
                            // Przypisane resztki z inwentarza pasujące do kategorii tej strefy
                            var assignedItems = items.filter(function (it) {
                                var isResidual = it.category === "Pozostałości budowlane" || it.inventoryNumber === "RESZTKI" || it.subType === "SUB_ITEM";
                                if (!isResidual)
                                    return false;
                                return loc.categories.some(function (catId) {
                                    var catIdLower = catId.toLowerCase();
                                    return (it.category && it.category.toLowerCase().includes(catIdLower)) ||
                                        (it.subcategory && it.subcategory.toLowerCase().includes(catIdLower)) ||
                                        (it.name && it.name.toLowerCase().includes(catIdLower));
                                });
                            });
                            return (<div key={loc.id} className={"p-5 rounded-2xl border transition-all ".concat(isCritical
                                    ? "bg-red-50/40 border-red-200 shadow-sm"
                                    : isAlert
                                        ? "bg-amber-50/40 border-amber-200 shadow-sm"
                                        : "bg-slate-50/60 border-slate-200 hover:border-slate-300 shadow-sm")}>
                                                        <div className="flex justify-between items-start gap-2">
                                                            <div>
                                                                <h4 className="font-black text-slate-800 text-sm">{loc.name}</h4>
                                                                {loc.description && (<p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{loc.description}</p>)}
                                                            </div>
                                                            <span className={"text-[10px] font-black px-2 py-0.5 rounded-full border ".concat(badgeColor, " whitespace-nowrap")}>
                                                                {badgeText}
                                                            </span>
                                                        </div>

                                                        {/* Pasek postępu zapełnienia */}
                                                        <div className="mt-4">
                                                            <div className="flex justify-between items-baseline mb-1">
                                                                <span className="text-[11px] font-bold text-slate-500">Zapełnienie strefy:</span>
                                                                <span className="text-xs font-black font-mono text-slate-800">{fillPct}%</span>
                                                            </div>
                                                            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                                                                <div className={"h-full transition-all duration-500 ".concat(barColor)} style={{ width: "".concat(fillPct, "%") }}/>
                                                            </div>
                                                        </div>

                                                        {/* Liczniki JPP */}
                                                        <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-200/80 text-center">
                                                            <div className="bg-white p-2 rounded-xl border border-slate-100 shadow-xs">
                                                                <span className="text-[10px] text-slate-400 font-bold block uppercase">Zajęte</span>
                                                                <span className="text-base font-black text-slate-800 font-mono">
                                                                    {occupied} <span className="text-[10px] font-medium text-slate-400">JPP</span>
                                                                </span>
                                                            </div>
                                                            <div className="bg-white p-2 rounded-xl border border-slate-100 shadow-xs">
                                                                <span className="text-[10px] text-slate-400 font-bold block uppercase">Wolne</span>
                                                                <span className={"text-base font-black font-mono ".concat(freeSlots <= 2 ? "text-red-600" : "text-emerald-700")}>
                                                                    {freeSlots} <span className="text-[10px] font-medium text-slate-400">JPP</span>
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Kategorie powiązane */}
                                                        <div className="mt-3 flex flex-wrap gap-1">
                                                            {loc.categories.map(function (c) { return (<span key={c} className="text-[10px] font-bold bg-white text-slate-600 px-2 py-0.5 rounded-md border border-slate-200">
                                                                    {c}
                                                                </span>); })}
                                                        </div>

                                                        {/* Przyciski akcji dla strefy */}
                                                        <div className="mt-4 flex gap-2">
                                                            <button type="button" onClick={function () {
                                    setActiveLocationModal(loc);
                                    setModalSearchTerm("");
                                    setModalCategoryFilter("ALL");
                                }} className="flex-1 text-xs font-black py-2.5 px-3 rounded-xl border transition flex items-center justify-center gap-1.5 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200 hover:border-blue-300 shadow-xs group">
                                                                <span>📦 Asortyment ({assignedItems.length})</span>
                                                                <span className="text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-transform">➡️</span>
                                                            </button>

                                                            {(isAlert || isCritical) && (<button type="button" onClick={function () { return handleSendCapacityAlert(loc); }} disabled={sendingAlertLocationId === loc.id} className="px-3 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-black transition flex items-center gap-1 shadow-xs disabled:opacity-50" title="Wyślij natychmiastowe powiadomienie e-mail dla tej strefy">
                                                                    <span>{sendingAlertLocationId === loc.id ? "⏳" : "🚨"}</span>
                                                                    <span className="hidden sm:inline">Alert</span>
                                                                </button>)}
                                                        </div>
                                                    </div>);
                        })}
                                        </div>)}
                                </div>)}
                        </div>)}

                    {/* 1. PANEL MAGAZYNU GŁÓWNEGO */}
                    {isWarehouse && (<div className="space-y-4">
                            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest pl-2">📦 Panel Magazynu Głównego</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                <link_1.default href="/dashboard/protocols" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                    <div>
                                        <p className="text-slate-400 text-xs font-bold uppercase">Oczekujące Zwroty (App)</p>
                                        <p className="text-4xl font-black text-purple-600 mt-2">{pendingProtocolsCount}</p>
                                        <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Weryfikacja i przyjęcie</p>
                                    </div>
                                    <span className="text-2xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                </link_1.default>

                                <link_1.default href="/dashboard/inventory" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                    <div>
                                        <p className="text-slate-400 text-xs font-bold uppercase">Sprzęt w naprawie / serwisie</p>
                                        <p className="text-4xl font-black text-yellow-600 mt-2">{itemsInRepair.length}</p>
                                        <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Wymaga uwagi</p>
                                    </div>
                                    <span className="text-2xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                </link_1.default>

                                <div className="bg-white border p-6 rounded-2xl shadow-sm">
                                    <p className="text-slate-400 text-xs font-bold uppercase">Aktywne projekty budowlane</p>
                                    <p className="text-4xl font-black text-slate-800 mt-2">{activeSites.length}</p>
                                    <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Trwające budowy</p>
                                </div>

                                <link_1.default href="/dashboard/wz-approvals" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                    <div>
                                        <p className="text-slate-400 text-xs font-bold uppercase">Pozycje z WZ do przypisania</p>
                                        <p className="text-4xl font-black text-blue-600 mt-2">{pendingWzCount}</p>
                                        <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Weryfikacja i stan budowy</p>
                                    </div>
                                    <span className="text-2xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                </link_1.default>

                                {canManageCloseouts && (<link_1.default href="/dashboard/closeouts" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                        <div>
                                            <p className="text-slate-400 text-xs font-bold uppercase">Rozliczanie Budów</p>
                                            <p className="text-4xl font-black text-slate-700 mt-2">🏁</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Audyt i zamknięcie</p>
                                        </div>
                                        <span className="text-2xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                    </link_1.default>)}
                            </div>

                            {/* ALERTY NISKIEGO STANU BHP/DROBNICY */}
                            {lowStockAlerts.length > 0 && (<div className="bg-red-50 border border-red-200 rounded-2xl p-5 shadow-sm">
                                    <h4 className="text-xs font-black text-red-800 uppercase tracking-wider mb-3">🚨 ALERTY MAGAZYNU: Kończy się drobny sprzęt!</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {lowStockAlerts.map(function (i) { return (<div key={i.id} className="bg-white border border-red-100 p-3 rounded-xl flex justify-between items-center shadow-sm">
                                                <span className="font-bold text-slate-800 text-sm">{i.name}</span>
                                                <span className="bg-red-100 text-red-700 text-xs font-black px-2.5 py-1 rounded-lg">Pozostało tylko: {i.availableQuantity} szt.</span>
                                            </div>); })}
                                    </div>
                                </div>)}
                        </div>)}

                    {/* 2. PANEL FINANSOWO-ZAKUPOWY */}
                    {isAccountant && (<div className="space-y-4">
                            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest pl-2">💼 Panel Finansowo-Zakupowy (Biuro)</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-slate-950 text-white p-6 rounded-3xl shadow-lg relative overflow-hidden border border-slate-800">
                                    <div className="relative z-10">
                                        <p className="text-blue-400 text-[10px] font-black uppercase tracking-wider">Wartość sprzętu pracującego w terenie</p>
                                        <p className="text-4xl font-black mt-2 font-mono">{totalFieldAssetsValue.toLocaleString("pl-PL")} zł</p>
                                        <p className="text-slate-400 text-xs mt-3">Sumaryczna wartość netto unikalnych narzędzi przypisanych aktualnie do budów.</p>
                                    </div>
                                    <div className="absolute right-[-5%] top-[-20%] text-[8rem] opacity-5 select-none pointer-events-none">📈</div>
                                </div>

                                <link_1.default href="/dashboard/admin/workers/add-to-site" className="bg-blue-50 hover:bg-blue-100 border border-blue-200 p-6 rounded-3xl shadow-sm transition-all flex flex-col justify-center relative group">
                                    <p className="text-blue-800 font-black text-lg mb-1">🚚 Wprowadź zakup bezpośredni na budowę (WZ)</p>
                                    <p className="text-blue-600 text-xs">Zasil stan budowy omijając magazyn centralny bezpośrednio na podstawie faktury.</p>
                                    <span className="absolute right-6 text-2xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                </link_1.default>
                            </div>
                        </div>)}

                    {/* 3. DYNAMICZNY PANEL OPERACYJNY KIEROWNIKA BUDOWY */}
                    {isManager && activeManagerSiteId && (<div className="space-y-4">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pl-2">
                                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
                                    🏢 AKTYWNY PROJEKT: {managerSite === null || managerSite === void 0 ? void 0 : managerSite.name} {(managerSite === null || managerSite === void 0 ? void 0 : managerSite.location) ? "\u2014 ".concat(managerSite.location) : ""}
                                </h3>

                                {managerSites.length > 1 && (<div className="flex items-center gap-2">
                                        <span className="text-xs text-slate-500 font-bold">Zmień budowę:</span>
                                        <select value={activeManagerSiteId} onChange={function (e) { return setActiveManagerSiteId(e.target.value); }} className="p-2.5 bg-white border border-slate-300 rounded-xl font-bold text-blue-700 text-xs shadow-sm outline-none cursor-pointer transition hover:bg-slate-50">
                                            {managerSites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                                        </select>
                                    </div>)}
                            </div>

                            {statsLoading ? (<div className="p-10 text-center text-xs text-slate-400 animate-pulse">Przeliczanie statystyk dla wybranej budowy...</div>) : (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                    <link_1.default href="/dashboard/my-site?view=INVENTORY" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                        <div>
                                            <p className="text-slate-400 text-[10px] font-black uppercase">Magazyn Podręczny</p>
                                            <p className="text-4xl font-black text-blue-600 mt-2">{itemsOnManagerSite.length}</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Liczba pozycji na placu</p>
                                        </div>
                                        <span className="text-xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                    </link_1.default>

                                    <link_1.default href="/dashboard/my-site?view=HISTORY" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                        <div>
                                            <p className="text-slate-400 text-[10px] font-black uppercase">Wydania z Magazynu (7 dni)</p>
                                            <p className="text-4xl font-black text-slate-800 mt-2">{managerRecentIssues.length}</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Nowe protokoły wejściowe</p>
                                        </div>
                                        <span className="text-xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                    </link_1.default>

                                    <link_1.default href="/dashboard/my-site?view=HISTORY" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                        <div>
                                            <p className="text-slate-400 text-[10px] font-black uppercase">Zakupy bezpośrednie (7 dni)</p>
                                            <p className="text-4xl font-black text-orange-600 mt-2">{managerRecentDirectPurchases.length}</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Faktury / WZ od księgowej</p>
                                        </div>
                                        <span className="text-xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                    </link_1.default>

                                    <link_1.default href="/dashboard/my-site?view=HISTORY" className="bg-white hover:bg-slate-50 border p-6 rounded-2xl shadow-sm transition-all flex items-center justify-between group">
                                        <div>
                                            <p className="text-slate-400 text-[10px] font-black uppercase">Wysłane Zwroty (Oczekujące)</p>
                                            <p className="text-4xl font-black text-purple-600 mt-2">{managerPendingReturns.length}</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase">Czeka na akceptację bazy</p>
                                        </div>
                                        <span className="text-xl opacity-50 group-hover:translate-x-2 transition-transform">➡️</span>
                                    </link_1.default>
                                </div>)}

                            {/* RAPORT SĄDOWY KIEROWNIKA */}
                            <div className="pt-2">
                                {managerActiveClaimsCount > 0 ? (<link_1.default href="/dashboard/claims" className="bg-red-50 hover:bg-red-100 border-2 border-red-200 rounded-3xl p-5 shadow-md flex items-center justify-between animate-pulse transition-all group">
                                        <div className="flex items-center gap-4">
                                            <span className="text-3xl">⚖️</span>
                                            <div>
                                                <h4 className="text-sm font-black text-red-800 uppercase tracking-wider">Uwaga: Twoje aktywne postępowania szkodowe!</h4>
                                                <p className="text-xs text-red-700 mt-0.5">Wewnętrzny Sąd PESAM prowadzi obecnie <b>{managerActiveClaimsCount} Twoich aktywnych spraw</b> dotyczących zniszczonego sprzętu.</p>
                                            </div>
                                        </div>
                                        <span className="bg-red-600 text-white text-[10px] font-black px-4 py-2 rounded-xl shadow-md uppercase tracking-wider group-hover:scale-105 transition-transform">
                                            Otwórz Sąd ➡️
                                        </span>
                                    </link_1.default>) : (<div className="bg-green-50 border border-green-200 rounded-3xl p-4 flex items-center gap-3 shadow-sm text-xs text-green-800 font-bold">
                                        <span className="text-lg">🛡️</span>
                                        <span>Brak aktywnych postępowań szkodowych na Twoim koncie. Dbasz o sprzęt – gratulacje!</span>
                                    </div>)}
                            </div>
                        </div>)}
                </div>) : (
        /* ========================================================================= */
        /* OPCJA B: UŻYTKOWNIK BEZ UPRAWNIEŃ OPERACYJNYCH (STAN POWITALNY / PROSTY) */
        /* ========================================================================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
                    {/* Przyjazna karta informacyjna */}
                    <div className="bg-white border rounded-3xl p-8 shadow-sm flex flex-col justify-between">
                        <div>
                            <span className="text-4xl">🛡️</span>
                            <h3 className="text-lg font-black text-slate-800 uppercase tracking-wide mt-4">Twój profil jest aktywny</h3>
                            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                                Posiadasz podstawowe uprawnienia do systemu magazynowego PESAM. Możesz bezpiecznie przeglądać zasoby narzędziowe oraz asortyment firmy w interaktywnym Katalogu Sprzętu.
                            </p>
                        </div>
                        {canViewCatalog && (<link_1.default href="/dashboard/inventory" className="mt-8 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider py-4 px-6 rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-between group">
                                <span>📦 Przejdź do Katalogu Sprzętu</span>
                                <span className="group-hover:translate-x-1.5 transition-transform">➡️</span>
                            </link_1.default>)}
                    </div>

                    {/* Karta wsparcia administratora */}
                    <div className="bg-slate-50 border border-dashed border-slate-300 rounded-3xl p-8 flex flex-col justify-between">
                        <div>
                            <span className="text-4xl">⚙️</span>
                            <h3 className="text-lg font-black text-slate-700 uppercase tracking-wide mt-4">Potrzebujesz więcej opcji?</h3>
                            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                                Jeśli Twoje codzienne obowiązki wymagają wystawiania protokołów WZ, zgłaszania zwrotów maszyn, rozliczania zakupów lub zarządzania pracownikami fizycznymi – skontaktuj się z administratorem systemu w celu nadania odpowiednich ról i uprawnień.
                            </p>
                        </div>
                        <div className="mt-8 pt-4 border-t border-slate-200/60 text-[11px] text-slate-400 font-semibold">
                            System Zarządzania Magazynem PESAM
                        </div>
                    </div>
                </div>)}

            {/* ========================================================================= */}
            {/* MODAL: PRZEGLĄDANIE ASORTYMENTU STREFY SKŁADOWANIA (PLAC / HALE)        */}
            {/* ========================================================================= */}
            {activeLocationModal && (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
                    <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-up">
                        {/* Nagłówek modala */}
                        <div className="p-6 bg-slate-900 text-white flex justify-between items-start gap-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-2xl">📍</span>
                                    <h3 className="text-xl font-black tracking-tight">{activeLocationModal.name}</h3>
                                    <span className="bg-blue-600/80 text-white text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                        Asortyment Strefy
                                    </span>
                                </div>
                                {activeLocationModal.description && (<p className="text-xs text-slate-300 mt-1 max-w-2xl">{activeLocationModal.description}</p>)}
                            </div>
                            <button type="button" onClick={function () { return setActiveLocationModal(null); }} className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 w-9 h-9 rounded-full flex items-center justify-center font-bold text-lg transition" title="Zamknij">
                                ✕
                            </button>
                        </div>

                        {/* Pasek podsumowania strefy */}
                        <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-4 text-xs">
                                <div>
                                    <span className="text-slate-500 font-bold block text-[10px] uppercase">Zajętość:</span>
                                    <span className="font-mono font-black text-slate-800 text-sm">
                                        {Number((activeLocationModal.currentOccupied || 0).toFixed(2))} / {Number((activeLocationModal.totalCapacity || 0).toFixed(2))} JPP
                                    </span>
                                </div>
                                <div className="border-l pl-4 border-slate-300">
                                    <span className="text-slate-500 font-bold block text-[10px] uppercase">Wolne sloty:</span>
                                    <span className="font-mono font-black text-emerald-700 text-sm">
                                        {Math.round(Math.max(0, (activeLocationModal.totalCapacity || 0) - (activeLocationModal.currentOccupied || 0)) * 100) / 100} JPP
                                    </span>
                                </div>
                                <div className="border-l pl-4 border-slate-300">
                                    <span className="text-slate-500 font-bold block text-[10px] uppercase">Kategorie strefy:</span>
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                        {activeLocationModal.categories.map(function (c) { return (<span key={c} className="bg-white border text-[10px] font-bold text-slate-700 px-2 py-0.5 rounded-md">
                                                {c}
                                            </span>); })}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <button type="button" onClick={function () { return handleSendCapacityAlert(activeLocationModal); }} disabled={sendingAlertLocationId === activeLocationModal.id} className="text-xs font-black text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 shadow-xs disabled:opacity-50" title="Wyślij powiadomienie e-mail o stanie tej strefy">
                                    <span>{sendingAlertLocationId === activeLocationModal.id ? "⏳ Wysyłanie..." : "🚨 Wyślij Alert E-mail"}</span>
                                </button>
                                <link_1.default href="/dashboard/inventory" className="text-xs font-black text-blue-600 hover:text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl transition">
                                    📦 Katalog Sprzętu ➡️
                                </link_1.default>
                            </div>
                        </div>

                        {/* Filtry wyszukiwania */}
                        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 bg-white">
                            <div className="relative flex-1">
                                <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
                                <input type="text" value={modalSearchTerm} onChange={function (e) { return setModalSearchTerm(e.target.value); }} placeholder="Szukaj po nazwie materiału, numerze katalogowym..." className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:border-blue-500 outline-none"/>
                            </div>
                            <div className="sm:w-56">
                                <select value={modalCategoryFilter} onChange={function (e) { return setModalCategoryFilter(e.target.value); }} className="w-full py-2 px-3 text-xs border border-slate-300 rounded-xl focus:border-blue-500 outline-none font-bold text-slate-700 cursor-pointer">
                                    <option value="ALL">Wszystkie kategorie strefy</option>
                                    {activeLocationModal.categories.map(function (cat) { return (<option key={cat} value={cat}>{cat}</option>); })}
                                </select>
                            </div>
                        </div>

                        {/* Spis asortymentu */}
                        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                            {(function () {
                // Filtrujemy przedmioty pasujące do strefy
                var allZoneItems = items.filter(function (it) {
                    var isResidual = it.category === "Pozostałości budowlane" || it.inventoryNumber === "RESZTKI" || it.subType === "SUB_ITEM";
                    if (!isResidual)
                        return false;
                    return activeLocationModal.categories.some(function (catId) {
                        var catIdLower = catId.toLowerCase();
                        return (it.category && it.category.toLowerCase().includes(catIdLower)) ||
                            (it.subcategory && it.subcategory.toLowerCase().includes(catIdLower)) ||
                            (it.name && it.name.toLowerCase().includes(catIdLower));
                    });
                });
                var filteredItems = allZoneItems.filter(function (it) {
                    var _a, _b, _c;
                    if (modalCategoryFilter !== "ALL") {
                        var catLower = modalCategoryFilter.toLowerCase();
                        var match = (it.category && it.category.toLowerCase().includes(catLower)) ||
                            (it.subcategory && it.subcategory.toLowerCase().includes(catLower)) ||
                            (it.name && it.name.toLowerCase().includes(catLower));
                        if (!match)
                            return false;
                    }
                    if (modalSearchTerm.trim()) {
                        var q = modalSearchTerm.toLowerCase();
                        return (((_a = it.name) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(q)) ||
                            ((_b = it.inventoryNumber) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(q)) ||
                            ((_c = it.subcategory) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes(q)));
                    }
                    return true;
                });
                if (filteredItems.length === 0) {
                    return (<div className="text-center py-16">
                                            <span className="text-4xl block mb-2">📦</span>
                                            <p className="text-sm font-bold text-slate-700">
                                                {allZoneItems.length === 0
                            ? "Brak zarejestrowanego asortymentu w tej strefie magazynu."
                            : "Brak pozycji spełniających kryteria wyszukiwania."}
                                            </p>
                                            <p className="text-xs text-slate-400 mt-1">
                                                Towary i resztki budowlane pojawią się tutaj po przyjęciu zwrotu lub wprowadzeniu pozycji w Katalogu Sprzętu.
                                            </p>
                                        </div>);
                }
                return (<div className="space-y-3">
                                        <div className="flex justify-between items-center text-xs text-slate-500 font-bold px-1">
                                            <span>Pozycje na stanie ({filteredItems.length}):</span>
                                            <span>Stan dostępny / Jednostka</span>
                                        </div>
                                        <div className="grid grid-cols-1 gap-2.5">
                                            {filteredItems.map(function (item) {
                        var _a, _b;
                        return (<div key={item.id} className="bg-white border border-slate-200 hover:border-blue-300 p-3.5 rounded-2xl shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3">
                                                        {item.imageUrl ? (<img src={item.imageUrl} alt={item.name} className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"/>) : (<div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xl shrink-0">
                                                                📦
                                                            </div>)}
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <h5 className="font-black text-slate-800 text-sm">{item.name}</h5>
                                                                {item.inventoryNumber && (<span className="bg-slate-100 text-slate-600 font-mono text-[10px] px-2 py-0.5 rounded font-bold">
                                                                        #{item.inventoryNumber}
                                                                    </span>)}
                                                            </div>
                                                            <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                                                <span>{item.category}</span>
                                                                {item.subcategory && (<>
                                                                        <span>•</span>
                                                                        <span className="text-blue-700 font-semibold">{item.subcategory}</span>
                                                                    </>)}
                                                                <span>•</span>
                                                                <span className="text-slate-400">{item.currentLocation || "MAGAZYN PESAM"}</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-2 sm:pt-0">
                                                        <div className="text-right">
                                                            <span className="text-[10px] text-slate-400 uppercase font-bold block">Dostępne:</span>
                                                            <span className="font-mono font-black text-slate-900 text-sm">
                                                                {(_b = (_a = item.availableQuantity) !== null && _a !== void 0 ? _a : item.totalQuantity) !== null && _b !== void 0 ? _b : 0} {item.unit || "szt."}
                                                            </span>
                                                        </div>
                                                        <link_1.default href="/dashboard/inventory" className="text-xs font-bold text-slate-400 hover:text-blue-600 p-2 hover:bg-slate-100 rounded-xl transition" title="Otwórz w katalogu">
                                                            🔍
                                                        </link_1.default>
                                                    </div>
                                                </div>);
                    })}
                                        </div>
                                    </div>);
            })()}
                        </div>

                        {/* Stopka modala */}
                        <div className="p-4 bg-white border-t border-slate-200 flex justify-end">
                            <button type="button" onClick={function () { return setActiveLocationModal(null); }} className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs px-6 py-2.5 rounded-xl shadow-sm transition uppercase tracking-wider">
                                Zamknij okno
                            </button>
                        </div>
                    </div>
                </div>)}
        </div>);
}
