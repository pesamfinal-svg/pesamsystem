// src/app/(dashboard)/my-site/page.tsx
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
exports.default = MySitePage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var navigation_1 = require("next/navigation");
// Podkomponent MySiteHubContent
function MySiteHubContent() {
    var _this = this;
    var _a, _b, _c, _d;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var searchParams = (0, navigation_1.useSearchParams)();
    var _e = (0, react_1.useState)([]), mySites = _e[0], setMySites = _e[1];
    var _f = (0, react_1.useState)(""), selectedSiteId = _f[0], setSelectedSiteId = _f[1];
    var _g = (0, react_1.useState)(true), loading = _g[0], setLoading = _g[1];
    var _h = (0, react_1.useState)("HUB"), activeView = _h[0], setActiveView = _h[1];
    var _j = (0, react_1.useState)([]), itemsOnSite = _j[0], setItemsOnSite = _j[1];
    var _k = (0, react_1.useState)([]), siteProtocols = _k[0], setSiteProtocols = _k[1];
    var _l = (0, react_1.useState)([]), damages = _l[0], setDamages = _l[1];
    var _m = (0, react_1.useState)([]), reportedSiteDamages = _m[0], setReportedSiteDamages = _m[1];
    // Drobne wydatki i naprawy na budowie (site_expenses)
    var _o = (0, react_1.useState)([]), siteExpenses = _o[0], setSiteExpenses = _o[1];
    var _p = (0, react_1.useState)(false), isExpenseModalOpen = _p[0], setIsExpenseModalOpen = _p[1];
    var _q = (0, react_1.useState)(""), expenseTitle = _q[0], setExpenseTitle = _q[1];
    var _r = (0, react_1.useState)("NAPRAWA"), expenseCategory = _r[0], setExpenseCategory = _r[1];
    var _s = (0, react_1.useState)(""), expenseAmount = _s[0], setExpenseAmount = _s[1];
    var _t = (0, react_1.useState)(new Date().toISOString().split("T")[0]), expenseDate = _t[0], setExpenseDate = _t[1];
    var _u = (0, react_1.useState)(""), expenseNotes = _u[0], setExpenseNotes = _u[1];
    var _v = (0, react_1.useState)(false), isSubmittingExpense = _v[0], setIsSubmittingExpense = _v[1];
    // Stan modala zgłaszania uszkodzenia
    var _w = (0, react_1.useState)(false), isDamageModalOpen = _w[0], setIsDamageModalOpen = _w[1];
    var _x = (0, react_1.useState)(""), damageSelectedInvId = _x[0], setDamageSelectedInvId = _x[1];
    var _y = (0, react_1.useState)(""), damageManualName = _y[0], setDamageManualName = _y[1];
    var _z = (0, react_1.useState)(1), damageQty = _z[0], setDamageQty = _z[1];
    var _0 = (0, react_1.useState)(""), damageDesc = _0[0], setDamageDesc = _0[1];
    var _1 = (0, react_1.useState)(false), isSubmittingDamage = _1[0], setIsSubmittingDamage = _1[1];
    var _2 = (0, react_1.useState)("ALL"), inventoryActiveTab = _2[0], setInventoryActiveTab = _2[1];
    var _3 = (0, react_1.useState)(""), inventorySearchQuery = _3[0], setInventorySearchQuery = _3[1];
    var _4 = (0, react_1.useState)(null), expandedProtocolId = _4[0], setExpandedProtocolId = _4[1];
    // Stan selektywnego wyboru urządzeń do druku PDF
    var _5 = (0, react_1.useState)([]), selectedPrintIds = _5[0], setSelectedPrintIds = _5[1];
    var canViewSiteState = user ? (0, permissions_1.hasPermission)("viewSiteState", user.rolePermissions, user.permissionOverrides) : false;
    var canManageExpenses = user ? ((0, permissions_1.hasPermission)("manageSiteExpenses", user.rolePermissions, user.permissionOverrides) || (0, permissions_1.hasPermission)("manageSites", user.rolePermissions, user.permissionOverrides)) : false;
    // Odczytywanie parametru ?view= z adresu URL
    (0, react_1.useEffect)(function () {
        if (searchParams) {
            var viewParam = searchParams.get("view");
            if (viewParam) {
                var upperView = viewParam.toUpperCase();
                if (["HUB", "INVENTORY", "HISTORY", "DAMAGES", "EXPENSES", "CLAIMS"].includes(upperView)) {
                    setActiveView(upperView);
                }
            }
        }
    }, [searchParams]);
    (0, react_1.useEffect)(function () {
        if (user && !canViewSiteState) {
            alert("Brak uprawnień do przeglądania stanów na budowach.");
            router.push("/dashboard");
        }
    }, [user, canViewSiteState, router]);
    (0, react_1.useEffect)(function () {
        var fetchInitialData = function () { return __awaiter(_this, void 0, void 0, function () {
            var sitesSnap, allSites, userAssigned_1, filteredSites, error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setLoading(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, 4, 5]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                    case 2:
                        sitesSnap = _a.sent();
                        allSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        userAssigned_1 = (user === null || user === void 0 ? void 0 : user.assignedSites) || [];
                        filteredSites = allSites.filter(function (s) {
                            return (userAssigned_1.includes("ALL") || userAssigned_1.includes(s.id)) &&
                                s.location !== "Wpis ręczny" &&
                                s.status !== "ZAKOŃCZONA";
                        });
                        setMySites(filteredSites);
                        if (filteredSites.length > 0)
                            setSelectedSiteId(filteredSites[0].id);
                        return [3 /*break*/, 5];
                    case 3:
                        error_1 = _a.sent();
                        console.error(error_1);
                        return [3 /*break*/, 5];
                    case 4:
                        setLoading(false);
                        return [7 /*endfinally*/];
                    case 5: return [2 /*return*/];
                }
            });
        }); };
        if (user && canViewSiteState)
            fetchInitialData();
    }, [user, canViewSiteState]);
    (0, react_1.useEffect)(function () {
        var fetchDataForSite = function () { return __awaiter(_this, void 0, void 0, function () {
            var invSnap, allItems, protoSnap, protoSourceSnap, combinedProtos, damagesList, siteDamagesQ, sdSnap, sdList, sdErr_1, expQ, expSnap, expList, expErr_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!selectedSiteId || !canViewSiteState)
                            return [2 /*return*/];
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory"))];
                    case 1:
                        invSnap = _a.sent();
                        allItems = invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setItemsOnSite(allItems.filter(function (item) { return item.allocations && item.allocations[selectedSiteId] > 0; }));
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", selectedSiteId)))];
                    case 2:
                        protoSnap = _a.sent();
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("sourceId", "==", selectedSiteId)))];
                    case 3:
                        protoSourceSnap = _a.sent();
                        combinedProtos = __spreadArray(__spreadArray([], protoSnap.docs.map(function (d) { return d.data(); }), true), protoSourceSnap.docs.map(function (d) { return d.data(); }), true).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
                        setSiteProtocols(combinedProtos);
                        damagesList = [];
                        combinedProtos.forEach(function (p) {
                            if (p.type === "ZWROT" && p.sourceId === selectedSiteId) {
                                p.items.forEach(function (item) {
                                    if (item.finalStatus === "uszkodzone" || item.declaredStatus === "uszkodzone") {
                                        damagesList.push(__assign({ protocolId: p.protocolId, date: p.createdAt, status: p.status }, item));
                                    }
                                });
                            }
                        });
                        setDamages(damagesList);
                        _a.label = 4;
                    case 4:
                        _a.trys.push([4, 6, , 7]);
                        siteDamagesQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_damages"), (0, firestore_1.where)("siteId", "==", selectedSiteId));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(siteDamagesQ)];
                    case 5:
                        sdSnap = _a.sent();
                        sdList = sdSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        sdList.sort(function (a, b) { return (b.reportedAt || "").localeCompare(a.reportedAt || ""); });
                        setReportedSiteDamages(sdList);
                        return [3 /*break*/, 7];
                    case 6:
                        sdErr_1 = _a.sent();
                        console.error("Błąd pobierania site_damages:", sdErr_1);
                        return [3 /*break*/, 7];
                    case 7:
                        _a.trys.push([7, 9, , 10]);
                        expQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_expenses"), (0, firestore_1.where)("siteId", "==", selectedSiteId));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(expQ)];
                    case 8:
                        expSnap = _a.sent();
                        expList = expSnap.docs
                            .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                            .filter(function (e) { return e.approval_status !== "REJECTED"; });
                        expList.sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
                        setSiteExpenses(expList);
                        return [3 /*break*/, 10];
                    case 9:
                        expErr_1 = _a.sent();
                        console.error("Błąd pobierania site_expenses:", expErr_1);
                        return [3 /*break*/, 10];
                    case 10: return [2 /*return*/];
                }
            });
        }); };
        fetchDataForSite();
    }, [selectedSiteId, canViewSiteState]);
    var handleSaveExpense = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var currentSite, expQ, expSnap, expList, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedSiteId || !user)
                        return [2 /*return*/];
                    if (!canManageExpenses)
                        return [2 /*return*/, alert("Brak uprawnień do rejestracji wydatków i napraw na budowie!")];
                    if (!expenseTitle.trim())
                        return [2 /*return*/, alert("Podaj nazwę wydatku / naprawy!")];
                    if (!expenseAmount || Number(expenseAmount) <= 0)
                        return [2 /*return*/, alert("Podaj prawidłową kwotę w PLN!")];
                    setIsSubmittingExpense(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    currentSite = mySites.find(function (s) { return s.id === selectedSiteId; });
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "site_expenses"), {
                            siteId: selectedSiteId,
                            siteName: (currentSite === null || currentSite === void 0 ? void 0 : currentSite.name) || "Budowa",
                            title: expenseTitle.trim(),
                            category: expenseCategory,
                            amount: Number(expenseAmount),
                            date: expenseDate || new Date().toISOString().split("T")[0],
                            notes: expenseNotes.trim(),
                            reportedByUid: user.uid,
                            reportedByName: "".concat(user.firstName, " ").concat(user.lastName),
                            createdAt: new Date().toISOString()
                        })];
                case 2:
                    _a.sent();
                    alert("✅ Wydatek / naprawa budowy została pomyślnie zapisana!");
                    setIsExpenseModalOpen(false);
                    setExpenseTitle("");
                    setExpenseAmount("");
                    setExpenseNotes("");
                    expQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_expenses"), (0, firestore_1.where)("siteId", "==", selectedSiteId));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(expQ)];
                case 3:
                    expSnap = _a.sent();
                    expList = expSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    expList.sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
                    setSiteExpenses(expList);
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    console.error("Błąd zapisu wydatku:", err_1);
                    alert("Błąd: " + err_1.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsSubmittingExpense(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteExpense = function (expenseId) { return __awaiter(_this, void 0, void 0, function () {
        var err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!window.confirm("Czy na pewno chcesz usunąć ten wpis wydatku?"))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "site_expenses", expenseId))];
                case 2:
                    _a.sent();
                    setSiteExpenses(function (prev) { return prev.filter(function (e) { return e.id !== expenseId; }); });
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    alert("Błąd usuwania: " + err_2.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handleSaveDamageReport = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var itemName, invNumber, unit, found, currentSite, siteDamagesQ, sdSnap, sdList, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedSiteId || !user)
                        return [2 /*return*/];
                    if (!damageDesc.trim())
                        return [2 /*return*/, alert("Podaj dokładny opis uszkodzenia/usterki!")];
                    itemName = damageManualName.trim();
                    invNumber = "-";
                    unit = "szt.";
                    if (damageSelectedInvId && damageSelectedInvId !== "MANUAL") {
                        found = itemsOnSite.find(function (i) { return i.id === damageSelectedInvId; });
                        if (found) {
                            itemName = found.name;
                            invNumber = found.inventoryNumber || "-";
                            unit = found.unit || "szt.";
                        }
                    }
                    if (!itemName)
                        return [2 /*return*/, alert("Wybierz sprzęt lub wpisz jego nazwę!")];
                    setIsSubmittingDamage(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    currentSite = mySites.find(function (s) { return s.id === selectedSiteId; });
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "site_damages"), {
                            siteId: selectedSiteId,
                            siteName: (currentSite === null || currentSite === void 0 ? void 0 : currentSite.name) || "Budowa",
                            inventoryId: damageSelectedInvId === "MANUAL" ? null : damageSelectedInvId,
                            inventoryName: itemName,
                            inventoryNumber: invNumber,
                            quantity: Number(damageQty) || 1,
                            unit: unit,
                            description: damageDesc.trim(),
                            reportedByUid: user.uid,
                            reportedByName: "".concat(user.firstName, " ").concat(user.lastName),
                            reportedAt: new Date().toISOString(),
                            status: "ZGŁOSZONE"
                        })];
                case 2:
                    _a.sent();
                    alert("✅ Uszkodzenie zostało pomyślnie zgłoszone! Będzie widoczne na budowie oraz w końcowym raporcie rozliczenia.");
                    setIsDamageModalOpen(false);
                    setDamageSelectedInvId("");
                    setDamageManualName("");
                    setDamageQty(1);
                    setDamageDesc("");
                    siteDamagesQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_damages"), (0, firestore_1.where)("siteId", "==", selectedSiteId));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(siteDamagesQ)];
                case 3:
                    sdSnap = _a.sent();
                    sdList = sdSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    sdList.sort(function (a, b) { return (b.reportedAt || "").localeCompare(a.reportedAt || ""); });
                    setReportedSiteDamages(sdList);
                    return [3 /*break*/, 6];
                case 4:
                    err_3 = _a.sent();
                    console.error("Błąd zapisu uszkodzenia:", err_3);
                    alert("Błąd podczas zapisywania: " + err_3.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsSubmittingDamage(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var checkDiscrepancies = function (protocol) {
        if (protocol.type !== "ZWROT" || protocol.status === "OCZEKUJACY")
            return false;
        if (protocol.documentSource === "PAPER" && protocol.paperDocumentSource === "BRAK_PROTOKOLU")
            return true;
        return protocol.items.some(function (item) {
            var decQty = item.declaredQty !== undefined ? item.declaredQty : (item.quantity !== undefined ? item.quantity : 1);
            var recQty = item.receivedQty !== undefined ? item.receivedQty : decQty;
            var decStatus = item.declaredStatus || "sprawne";
            var finStatus = item.finalStatus || decStatus;
            var hasNotes = !!item.warehouseNotes;
            return (decQty !== recQty ||
                decStatus !== finStatus ||
                finStatus === "uszkodzone" ||
                hasNotes ||
                item.isNewManual);
        });
    };
    var toggleExpandProtocol = function (protocolId) {
        setExpandedProtocolId(function (prev) { return prev === protocolId ? null : protocolId; });
    };
    // Dynamiczne pobieranie osprzętu z ostatniego wydania dla danego przedmiotu na tej budowie
    var getAccessoriesForItem = function (itemId) {
        var _a;
        var lastIssueProto = siteProtocols.find(function (p) {
            return p.type === "WYDANIE" &&
                p.destinationId === selectedSiteId &&
                p.items.some(function (i) { return i.inventoryId === itemId; });
        });
        if (!lastIssueProto)
            return [];
        var foundItem = lastIssueProto.items.find(function (i) { return i.inventoryId === itemId; });
        return ((_a = foundItem === null || foundItem === void 0 ? void 0 : foundItem.accessories) === null || _a === void 0 ? void 0 : _a.filter(function (acc) { return acc.mustReturn; })) || [];
    };
    var getFilteredInventory = function () {
        return itemsOnSite.filter(function (item) {
            if (inventoryActiveTab === "UNIQUE" && item.type !== "UNIQUE")
                return false;
            if (inventoryActiveTab === "BULK" && (item.type !== "BULK" || item.subType === "MANUAL" || item.category === "Wpis ręczny"))
                return false;
            if (inventoryActiveTab === "MANUAL" && item.subType !== "MANUAL" && item.category !== "Wpis ręczny")
                return false;
            if (inventorySearchQuery) {
                var queryStr = inventorySearchQuery.toLowerCase();
                var matchesName = item.name.toLowerCase().includes(queryStr);
                var matchesNum = item.inventoryNumber ? item.inventoryNumber.toLowerCase().includes(queryStr) : false;
                if (!matchesName && !matchesNum)
                    return false;
            }
            return true;
        });
    };
    var filteredInventoryList = getFilteredInventory();
    // Logika wybiórczego zaznaczania wierszy do wydruku
    var handleTogglePrintSelect = function (itemId) {
        setSelectedPrintIds(function (prev) {
            return prev.includes(itemId) ? prev.filter(function (id) { return id !== itemId; }) : __spreadArray(__spreadArray([], prev, true), [itemId], false);
        });
    };
    var handleSelectAllVisiblePrint = function () {
        var visibleIds = filteredInventoryList.map(function (item) { return item.id; });
        setSelectedPrintIds(visibleIds);
    };
    var handleClearPrintSelect = function () {
        setSelectedPrintIds([]);
    };
    // Budowanie ostatecznej listy przedmiotów, która ukaże się na wydruku PDF
    var itemsToPrint = selectedPrintIds.length > 0
        ? itemsOnSite.filter(function (item) { return selectedPrintIds.includes(item.id); })
        : filteredInventoryList;
    if (!canViewSiteState)
        return null;
    if (loading && mySites.length === 0)
        return <div className="p-10 text-center text-slate-500 animate-pulse">Analizowanie przypisanych budów...</div>;
    var renderContent = function () {
        switch (activeView) {
            case "HISTORY":
                return (<div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in">
                        <div className="bg-slate-800 text-white p-6 flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-xl">Historia Operacji</h3>
                                <p className="text-slate-400 text-xs mt-1">Wszystkie wydania i zwroty powiązane z tą budową. Kliknij protokół, aby zobaczyć szczegóły.</p>
                            </div>
                            <button onClick={function () { return setActiveView("HUB"); }} className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-lg font-bold transition">Powrót</button>
                        </div>
                        <div className="p-6 space-y-4 bg-slate-50">
                            {siteProtocols.length === 0 ? (<div className="text-center p-10 text-slate-400">Brak historii dla tej budowy.</div>) : (siteProtocols.map(function (p, idx) {
                        var isPending = p.status === "OCZEKUJACY";
                        var isIssue = p.type === "WYDANIE";
                        var isPaper = p.documentSource === "PAPER";
                        var hasAlert = checkDiscrepancies(p);
                        var isExpanded = expandedProtocolId === p.protocolId;
                        return (<div key={idx} className={"border rounded-2xl transition shadow-sm overflow-hidden ".concat(isPending ? 'bg-yellow-50 border-yellow-200' : hasAlert ? 'bg-red-50/30 border-red-300' : 'bg-white hover:border-slate-300')}>
                                            <div onClick={function () { return toggleExpandProtocol(p.protocolId); }} className="p-4 cursor-pointer flex justify-between items-center select-none">
                                                <div className="flex items-center gap-4">
                                                    <div className={"w-12 h-12 rounded-full flex items-center justify-center text-2xl ".concat(isIssue ? 'bg-green-100' : 'bg-blue-100')}>
                                                        {isIssue ? '📥' : '📤'}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="font-black text-slate-800 text-lg">{p.protocolId}</p>
                                                            {hasAlert && (<span className="bg-red-100 text-red-700 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider animate-pulse">
                                                                    {p.paperDocumentSource === "BRAK_PROTOKOLU" ? '⚠️ BRAK PROTOKOŁU' : '⚠️ NIEZGODNOŚĆ'}
                                                                </span>)}
                                                            {isPaper && p.paperDocumentSource !== "BRAK_PROTOKOLU" && !hasAlert && (<span className="bg-slate-100 text-slate-500 text-[9px] px-2 py-0.5 rounded uppercase border border-slate-200">
                                                                    Papier ({p.paperDocumentSource})
                                                                </span>)}
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5">{new Date(p.createdAt).toLocaleString()} • Wystawił: {p.createdByName}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    <span className={"px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider ".concat(isPending ? 'bg-yellow-200 text-yellow-800' : 'bg-green-100 text-green-700')}>
                                                        {isPending ? '⏳ Oczekuje' : '✅ Zrealizowany'}
                                                    </span>
                                                    <span className="text-slate-400 text-xl font-bold w-6 text-center">{isExpanded ? '−' : '+'}</span>
                                                </div>
                                            </div>

                                            {isExpanded && (<div className="bg-slate-50 border-t border-slate-100 p-4 animate-fade-in">
                                                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 pl-2">Pozycje w protokole:</h4>
                                                    <div className="space-y-2">
                                                        {p.items.map(function (item, itemIdx) {
                                    var decQty = item.declaredQty !== undefined ? item.declaredQty : (item.quantity !== undefined ? item.quantity : (item.receivedQty || 1));
                                    var recQty = item.receivedQty !== undefined ? item.receivedQty : decQty;
                                    var isQtyDiff = !isIssue && !isPending && decQty !== recQty;
                                    var isStatusDiff = !isIssue && !isPending && item.declaredStatus && item.finalStatus && item.declaredStatus !== item.finalStatus;
                                    var hasNotes = !!item.warehouseNotes;
                                    var hasItemAlert = isQtyDiff || isStatusDiff || hasNotes || item.isNewManual || item.finalStatus === "uszkodzone";
                                    return (<div key={itemIdx} className={"p-3 rounded-xl border ".concat(hasItemAlert ? 'bg-orange-50 border-orange-200' : 'bg-white border-slate-200')}>
                                                                    <div className="flex justify-between items-start">
                                                                        <div>
                                                                            <p className="font-bold text-slate-800 text-sm">
                                                                                {item.name}
                                                                                {item.isNewManual && <span className="ml-2 text-[9px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-black uppercase">Wpis ręczny</span>}
                                                                            </p>
                                                                            <p className="text-[10px] font-mono text-slate-500">Nr Mag: {item.inventoryNumber || "BRAK"}</p>
                                                                        </div>
                                                                        <div className="text-right">
                                                                            {isIssue || isPending ? (<div className="flex flex-col items-end gap-1">
                                                                                    <p className="font-black text-slate-700 bg-slate-100 px-2 py-1 rounded">Ilość: {decQty} {item.unit || "szt."}</p>
                                                                                </div>) : (<div className="flex flex-col items-end text-xs">
                                                                                    {isQtyDiff ? (<div className="bg-orange-100 text-orange-800 px-2 py-1 rounded border border-orange-200 shadow-sm">
                                                                                            {isPaper ? 'Kwit' : 'Zgłoszono'}: <b>{decQty}</b> ➔ Fizycznie: <b className="text-red-600">{recQty}</b> {item.unit || "szt."}
                                                                                        </div>) : (<p className="font-black text-slate-700 bg-slate-100 px-2 py-1 rounded">Ilość: {recQty} {item.unit || "szt."}</p>)}
                                                                                    {isStatusDiff && <p className="mt-1 text-[10px] text-red-600 font-bold">Zgłoszono: {item.declaredStatus} ➔ Przyjęto: {item.finalStatus}</p>}
                                                                                    {(!isStatusDiff && item.finalStatus && item.finalStatus !== "sprawne") && (<p className="mt-1 text-[10px] text-red-600 font-bold uppercase bg-red-100 px-2 py-0.5 rounded">{item.finalStatus}</p>)}
                                                                                </div>)}
                                                                        </div>
                                                                    </div>
                                                                    {hasNotes && (<div className="mt-2 text-xs bg-red-50 text-red-800 p-2 rounded border border-red-100 shadow-sm"><span className="font-bold">Notatka magazynu:</span> {item.warehouseNotes}</div>)}
                                                                </div>);
                                })}
                                                    </div>
                                                </div>)}
                                        </div>);
                    }))}
                        </div>
                    </div>);
            case "INVENTORY":
                return (<div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in flex flex-col h-[800px] max-h-[85vh]">
                        {/* NAGŁÓWEK */}
                        <div className="bg-slate-800 text-white p-6 flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="font-bold text-xl">Wykaz sprzętu na budowie</h3>
                                <p className="text-slate-400 text-xs mt-1 font-medium">To wszystko masz fizycznie u siebie na placu.</p>
                            </div>
                            <div className="flex gap-2.5">
                                {/* PRZYCISK DRUKOWANIA PDF */}
                                <button onClick={function () { return window.print(); }} className="bg-blue-600 hover:bg-blue-700 text-white font-black px-4 py-2.5 rounded-xl transition shadow-md text-xs sm:text-sm flex items-center gap-1.5">
                                    🖨️ {selectedPrintIds.length > 0 ? "Drukuj wybrane (".concat(selectedPrintIds.length, ")") : "Drukuj wykaz (PDF)"}
                                </button>
                                <button onClick={function () { setActiveView("HUB"); setInventorySearchQuery(""); setInventoryActiveTab("ALL"); setSelectedPrintIds([]); }} className="bg-slate-700 hover:bg-slate-600 text-white font-bold px-4 py-2.5 rounded-xl transition text-xs sm:text-sm">Powrót</button>
                            </div>
                        </div>

                        {/* PASEK Z FILTRAMI (ZAKŁADKI + WYSZUKIWARKA) */}
                        <div className="bg-slate-50 border-b border-slate-200 p-4 flex flex-col sm:flex-row justify-between items-center gap-4 shrink-0">
                            <div className="flex gap-2 bg-white p-1 rounded-xl shadow-sm border border-slate-200 w-full sm:w-auto overflow-x-auto">
                                <button onClick={function () { setInventoryActiveTab("ALL"); setSelectedPrintIds([]); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ".concat(inventoryActiveTab === 'ALL' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100')}>WSZYSTKO</button>
                                <button onClick={function () { setInventoryActiveTab("UNIQUE"); setSelectedPrintIds([]); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ".concat(inventoryActiveTab === 'UNIQUE' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100')}>NARZĘDZIA</button>
                                <button onClick={function () { setInventoryActiveTab("BULK"); setSelectedPrintIds([]); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ".concat(inventoryActiveTab === 'BULK' ? 'bg-orange-600 text-white' : 'text-slate-500 hover:bg-slate-100')}>RUSZTOWANIA</button>
                                <button onClick={function () { setInventoryActiveTab("MANUAL"); setSelectedPrintIds([]); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ".concat(inventoryActiveTab === 'MANUAL' ? 'bg-slate-600 text-white' : 'text-slate-500 hover:bg-slate-100')}>INNE (RĘCZNE)</button>
                            </div>

                            <div className="relative w-full sm:w-72">
                                <span className="absolute inset-y-0 left-3 flex items-center text-slate-400">🔍</span>
                                <input type="text" placeholder="Szukaj (nazwa lub nr mag.)..." value={inventorySearchQuery} onChange={function (e) { setInventorySearchQuery(e.target.value); setSelectedPrintIds([]); }} className="w-full pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-sm font-medium shadow-sm transition"/>
                                {inventorySearchQuery && (<button onClick={function () { setInventorySearchQuery(""); setSelectedPrintIds([]); }} className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-red-500 font-bold">&times;</button>)}
                            </div>
                        </div>

                        {/* TABELA Z WYKAZEM */}
                        <div className="flex-1 overflow-auto bg-white relative">
                            <table className="w-full text-left border-collapse relative">
                                <thead className="bg-slate-50 text-xs uppercase font-black text-slate-400 tracking-wider sticky top-0 z-10 shadow-sm border-b">
                                    <tr>
                                        <th className="p-4 pl-6 w-12 text-center">
                                            <input type="checkbox" checked={filteredInventoryList.length > 0 && filteredInventoryList.every(function (item) { return selectedPrintIds.includes(item.id); })} onChange={function (e) {
                        if (e.target.checked) {
                            handleSelectAllVisiblePrint();
                        }
                        else {
                            handleClearPrintSelect();
                        }
                    }} className="w-4 h-4 cursor-pointer rounded text-blue-600 focus:ring-blue-500 border-slate-300" title="Zaznacz / odznacz wszystkie widoczne"/>
                                        </th>
                                        <th className="p-4 w-24">Zdjęcie</th>
                                        <th className="p-4">Przedmiot</th>
                                        <th className="p-4 text-center">Nr Mag.</th>
                                        <th className="p-4 text-right pr-6">Ilość na budowie</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {filteredInventoryList.length === 0 ? (<tr>
                                            <td colSpan={5} className="p-16 text-center">
                                                <div className="text-4xl mb-3 opacity-30">📦</div>
                                                <p className="text-slate-500 font-medium">Brak wyników w tej kategorii lub dla tego wyszukiwania.</p>
                                            </td>
                                        </tr>) : (filteredInventoryList.map(function (item) {
                        var isSelectedForPrint = selectedPrintIds.includes(item.id);
                        return (<tr key={item.id} className={"border-b border-slate-100 last:border-0 hover:bg-slate-50 transition ".concat(isSelectedForPrint ? 'bg-blue-50/40' : '')}>
                                                    <td className="p-4 pl-6 text-center">
                                                        <input type="checkbox" checked={isSelectedForPrint} onChange={function () { return handleTogglePrintSelect(item.id); }} className="w-4 h-4 cursor-pointer rounded text-blue-600 focus:ring-blue-500 border-slate-300"/>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
                                                            {item.imageUrl ? (<img src={item.imageUrl} alt="" className="w-full h-full object-cover"/>) : (<span className="text-xl opacity-30">📷</span>)}
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <p className="font-bold text-slate-800">{item.name}</p>
                                                        {item.subType === "MANUAL" && <span className="inline-block mt-1 text-[9px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-black uppercase tracking-wider">Wpis ręczny</span>}

                                                        {/* Wyświetlanie osprzętu na ekranie */}
                                                        {getAccessoriesForItem(item.id).length > 0 && (<div className="mt-1.5 pl-3 border-l-2 border-orange-300 text-[10px] text-orange-800 font-semibold space-y-0.5">
                                                                <span className="uppercase text-[9px] text-slate-400 block tracking-wider font-bold">Osprzęt do zwrotu:</span>
                                                                {getAccessoriesForItem(item.id).map(function (acc, accIdx) { return (<p key={accIdx}>• {acc.name} ({acc.quantity || 1} szt.)</p>); })}
                                                            </div>)}
                                                    </td>
                                                    <td className="p-4 text-center font-mono text-slate-500 text-sm">
                                                        {item.inventoryNumber || <span className="opacity-50">-</span>}
                                                    </td>
                                                    <td className="p-4 pr-6 text-right">
                                                        <span className={"font-black text-2xl ".concat(item.subType === 'MANUAL' ? 'text-slate-700' : 'text-blue-600')}>
                                                            {item.allocations[selectedSiteId]}
                                                        </span>
                                                        <span className="text-xs font-bold text-slate-400 ml-1">{item.unit || "szt."}</span>
                                                    </td>
                                                </tr>);
                    }))}
                                </tbody>
                            </table>
                        </div>
                    </div>);
            case "DAMAGES":
                return (<div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in">
                        <div className="bg-red-600 text-white p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div>
                                <h3 className="font-bold text-xl">Szkody i Uszkodzenia Budowy</h3>
                                <p className="text-red-100 text-xs mt-1">Bieżące zgłoszenia usterek z placu oraz sprzęt uszkodzony w zwrotach.</p>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={function () { return setIsDamageModalOpen(true); }} className="bg-white text-red-700 hover:bg-red-50 font-black px-4 py-2 rounded-xl text-xs sm:text-sm shadow-md transition flex items-center gap-1.5">
                                    ➕ Zgłoś uszkodzenie sprzętu
                                </button>
                                <button onClick={function () { return setActiveView("HUB"); }} className="bg-red-800 hover:bg-red-900 px-4 py-2 rounded-xl font-bold transition text-xs sm:text-sm">Powrót</button>
                            </div>
                        </div>

                        <div className="p-6 space-y-6">
                            {/* SEKCJA 1: USZKODZENIA ZGŁOSZONE NA BUDOWIE W TRAKCIE PRAC */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-center border-b pb-2">
                                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                        <span>🛠️</span> Awarie i usterki zgłoszone na placu ({reportedSiteDamages.length})
                                    </h4>
                                    <span className="text-[10px] text-slate-400 font-semibold">Trafią automatycznie do raportu zamknięcia budowy</span>
                                </div>

                                {reportedSiteDamages.length === 0 ? (<p className="text-xs text-slate-400 italic p-4 bg-slate-50 rounded-xl text-center">Brak bieżących zgłoszeń usterek z placu budowy.</p>) : (<div className="space-y-3">
                                        {reportedSiteDamages.map(function (dmg) { return (<div key={dmg.id} className="p-4 border border-orange-200 bg-orange-50/70 rounded-2xl shadow-sm space-y-2">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <p className="font-bold text-slate-900 text-base">{dmg.inventoryName}</p>
                                                        <p className="text-xs text-slate-500 font-mono">Nr Mag: {dmg.inventoryNumber || "-"} • Zgłosił: <b>{dmg.reportedByName}</b> ({dmg.reportedAt ? new Date(dmg.reportedAt).toLocaleDateString("pl-PL") : "-"})</p>
                                                    </div>
                                                    <span className="bg-orange-600 text-white px-2.5 py-1 rounded-lg text-xs font-black uppercase">
                                                        {dmg.quantity} {dmg.unit || "szt."}
                                                    </span>
                                                </div>
                                                <div className="p-3 bg-white border border-orange-200 rounded-xl text-xs text-slate-700 leading-relaxed shadow-inner">
                                                    <b>Opis usterki / okoliczności:</b> {dmg.description}
                                                </div>
                                            </div>); })}
                                    </div>)}
                            </div>

                            {/* SEKCJA 2: USZKODZENIA ZE ZWROTÓW PROTOKOŁOWYCH */}
                            <div className="space-y-3 pt-4 border-t">
                                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <span>📦</span> Sprzęt zwrócony do magazynu jako uszkodzony ({damages.length})
                                </h4>
                                {damages.length === 0 ? (<p className="text-xs text-slate-400 italic p-4 bg-slate-50 rounded-xl text-center">Brak sprzętu zwróconego ze statusem uszkodzone.</p>) : (<div className="space-y-3">
                                        {damages.map(function (dmg, idx) { return (<div key={idx} className="flex justify-between items-center p-4 border border-red-200 bg-red-50 rounded-2xl">
                                                <div>
                                                    <p className="font-bold text-red-900 text-base">{dmg.name}</p>
                                                    <p className="text-xs text-red-700 font-mono mt-0.5">Nr Mag: {dmg.inventoryNumber || "Brak"} • Protokół: {dmg.protocolId}</p>
                                                    {dmg.warehouseNotes && <p className="text-xs text-red-600 mt-1 bg-red-100 p-2 rounded"><b>Uwagi magazynu:</b> {dmg.warehouseNotes}</p>}
                                                </div>
                                                <div className="text-right">
                                                    <span className="bg-red-600 text-white px-3 py-1 rounded-lg text-xs font-bold uppercase">{dmg.finalStatus || dmg.declaredStatus}</span>
                                                </div>
                                            </div>); })}
                                    </div>)}
                            </div>
                        </div>
                    </div>);
            case "EXPENSES":
                var totalExpensesAmount = siteExpenses
                    .filter(function (e) { return !e.approval_status || e.approval_status === "APPROVED"; })
                    .reduce(function (sum, e) { return sum + (Number(e.amount) || 0); }, 0);
                return (<div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in space-y-6">
                        <div className="bg-slate-900 text-white p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div>
                                <h3 className="font-bold text-xl">Drobne Wydatki i Naprawy na Budowie</h3>
                                <p className="text-slate-400 text-xs mt-1">Rejestr bieżących drobnych kosztów, zakupów i napraw na placu (np. wtyczki, tarcze, paliwo).</p>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={function () { return setIsExpenseModalOpen(true); }} className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-4 py-2 rounded-xl text-xs sm:text-sm shadow-md transition flex items-center gap-1.5">
                                    ➕ Dodaj wydatek / naprawę
                                </button>
                                <button onClick={function () { return setActiveView("HUB"); }} className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded-xl font-bold transition text-xs sm:text-sm">Powrót</button>
                            </div>
                        </div>

                        {/* SUMARYCZNY BANER FINANSOWY */}
                        <div className="px-6">
                            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex justify-between items-center">
                                <div>
                                    <p className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Suma bieżących drobnych wydatków tej budowy:</p>
                                    <p className="text-2xl font-black text-emerald-950 mt-0.5">{totalExpensesAmount} zł</p>
                                </div>
                                <span className="text-3xl">💰</span>
                            </div>
                        </div>

                        <div className="p-6 pt-0">
                            {siteExpenses.length === 0 ? (<div className="text-center p-12 text-slate-400 border-2 border-dashed rounded-2xl">
                                    <div className="text-4xl mb-2">🧾</div>
                                    Brak zarejestrowanych drobnych wydatków dla tej budowy.
                                    <p className="text-xs text-slate-400 mt-1">Kliknij przycisk powyżej, aby dodać np. wymianę wtyczki, bezpiecznika czy zakup drobnych materiałów.</p>
                                </div>) : (<div className="space-y-3">
                                    {siteExpenses.map(function (exp) {
                            var expStatus = exp.approval_status || "APPROVED";
                            var isApproved = expStatus === "APPROVED";
                            return (<div key={exp.id} className={"p-4 border rounded-2xl bg-white hover:bg-slate-50 transition shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ".concat(expStatus === "REJECTED" ? "opacity-60 border-rose-200" : expStatus === "PENDING_CONSERVATOR" ? "border-amber-300" : "")}>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="font-bold text-slate-800 text-base">{exp.title}</p>
                                                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                        {exp.category || "OGÓLNE"}
                                                    </span>
                                                    {expStatus === "PENDING_CONSERVATOR" && (<span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                                                            ⏳ Oczekuje na weryfikację konserwatora
                                                        </span>)}
                                                    {expStatus === "REJECTED" && (<span className="text-[10px] font-black px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                                                            ❌ Odrzucone przez konserwatora
                                                        </span>)}
                                                </div>
                                                <p className="text-xs text-slate-500 mt-1">
                                                    📅 Data: <b>{exp.date || "-"}</b> • Dodał: <b>{exp.reportedByName || "Pracownik"}</b>
                                                </p>
                                                {exp.notes && <p className="text-xs text-slate-600 italic mt-1 bg-slate-50 p-2 rounded-lg border">💬 {exp.notes}</p>}
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <span className={"text-xl font-black px-3 py-1 rounded-xl border ".concat(isApproved ? "text-emerald-600 bg-emerald-50 border-emerald-100" : "text-slate-400 bg-slate-100 border-slate-200 line-through")}>
                                                    {exp.awaiting_amount || !exp.amount ? "Oczekuje" : "".concat(exp.amount, " z\u0142")}
                                                </span>
                                                {canManageExpenses && (<button onClick={function () { return handleDeleteExpense(exp.id); }} className="text-red-500 hover:text-red-700 text-sm font-bold p-1" title="Usuń wydatek">
                                                        🗑️
                                                    </button>)}
                                            </div>
                                        </div>);
                        })}
                                </div>)}
                        </div>
                    </div>);
            case "CLAIMS":
                return (<div className="animate-fade-in flex flex-col items-center justify-center p-10 bg-gradient-to-br from-purple-50 to-white rounded-3xl border border-purple-100 shadow-inner">
                        <div className="text-6xl mb-6 shadow-lg bg-white w-24 h-24 flex items-center justify-center rounded-full">⚖️</div>
                        <h3 className="text-2xl font-black text-purple-900 mb-2">Wewnętrzny Sąd PESAM</h3>
                        <p className="text-purple-700 text-center max-w-lg mb-8">
                            Centrum Likwidacji Szkód. W tym miejscu kierownicy budów, dyrekcja i prezes będą rozstrzygać, co zrobić ze sprzętem zniszczonym z winy pracowników.
                        </p>
                        <button onClick={function () { return setActiveView("HUB"); }} className="bg-purple-900 hover:bg-purple-800 text-white font-bold px-8 py-3 rounded-xl transition shadow-lg">
                            Wróć do Panelu Budowy
                        </button>
                    </div>);
            default:
                return (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 animate-fade-in">
                        <div onClick={function () { return setActiveView("INVENTORY"); }} className="bg-white hover:bg-green-50 border border-slate-200 p-8 rounded-3xl cursor-pointer transition shadow-sm hover:shadow-md group">
                            <div className="text-4xl mb-4 group-hover:scale-110 transition">🏗️</div>
                            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Wykaz sprzętu</h3>
                            <p className="text-slate-400 text-[11px] mt-1 font-medium">Co aktualnie masz na budowie ({itemsOnSite.length} poz.)</p>
                        </div>
                        <div onClick={function () { return setActiveView("HISTORY"); }} className="bg-white hover:bg-blue-50 border border-slate-200 p-8 rounded-3xl cursor-pointer transition shadow-sm hover:shadow-md group">
                            <div className="text-4xl mb-4 group-hover:scale-110 transition">📜</div>
                            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Historia protokołów</h3>
                            <p className="text-slate-400 text-[11px] mt-1 font-medium">Wydania, zwroty, oczekujące</p>
                        </div>
                        <div onClick={function () { return setActiveView("DAMAGES"); }} className="bg-white hover:bg-red-50 border border-slate-200 p-8 rounded-3xl cursor-pointer transition shadow-sm hover:shadow-md group relative">
                            {(damages.length + reportedSiteDamages.length) > 0 && (<div className="absolute top-4 right-4 bg-red-500 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold animate-pulse">{damages.length + reportedSiteDamages.length}</div>)}
                            <div className="text-4xl mb-4 group-hover:scale-110 transition">💥</div>
                            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Szkody / Straty</h3>
                            <p className="text-slate-400 text-[11px] mt-1 font-medium">Sprzęt uszkodzony i utracony</p>
                        </div>
                        <div onClick={function () { return setActiveView("EXPENSES"); }} className="bg-white hover:bg-emerald-50 border border-slate-200 p-8 rounded-3xl cursor-pointer transition shadow-sm hover:shadow-md group relative">
                            {siteExpenses.length > 0 && (<div className="absolute top-4 right-4 bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center justify-center text-[10px] font-black shadow-sm">
                                    {siteExpenses
                            .filter(function (e) { return !e.approval_status || e.approval_status === "APPROVED"; })
                            .reduce(function (sum, e) { return sum + (Number(e.amount) || 0); }, 0)} zł
                                </div>)}
                            <div className="text-4xl mb-4 group-hover:scale-110 transition">💰</div>
                            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Wydatki & Naprawy</h3>
                            <p className="text-slate-400 text-[11px] mt-1 font-medium">Bieżące koszty na budowie ({siteExpenses.length} wpisów)</p>
                        </div>
                        <div onClick={function () { return setActiveView("CLAIMS"); }} className="bg-white hover:bg-purple-50 border border-slate-200 p-8 rounded-3xl cursor-pointer transition shadow-sm hover:shadow-md group relative">
                            <div className="absolute top-4 right-4 bg-purple-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shadow-md">0</div>
                            <div className="text-4xl mb-4 group-hover:scale-110 transition">⚖️</div>
                            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Likwidacja szkód</h3>
                            <p className="text-slate-400 text-[11px] mt-1 font-medium">Kontakt z Dyrekcją i Szefem</p>
                        </div>
                    </div>);
        }
    };
    return (<div className="relative">
            {/* --- FORCE LAYOUT RESET DLA WYDRUKU (WYCINA SIDEBAR I HEADER PROJEKTU) --- */}
            <style dangerouslySetInnerHTML={{
            __html: "\n                @media print {\n                    /* Bezwzgl\u0119dne ukrycie menu bocznego, nag\u0142\u00F3wk\u00F3w i pask\u00F3w nawigacji */\n                    aside, nav, header, \n                    [id*=\"sidebar\"], [class*=\"sidebar\"], [class*=\"Sidebar\"], \n                    [class*=\"menu\"], [class*=\"navbar\"], [class*=\"Header\"],\n                    button, .print\\:hidden {\n                        display: none !important;\n                        width: 0 !important;\n                        height: 0 !important;\n                        overflow: hidden !important;\n                        opacity: 0 !important;\n                    }\n                    /* Rozci\u0105gni\u0119cie kontenera g\u0142\u00F3wnego na pe\u0142n\u0105 szeroko\u015B\u0107 kartki A4 */\n                    body, html, main, \n                    div[class*=\"content\"], \n                    div[class*=\"wrapper\"], \n                    div[class*=\"container\"],\n                    div[class*=\"layout\"] {\n                        margin: 0 !important;\n                        padding: 0 !important;\n                        width: 100% !important;\n                        max-width: 100% !important;\n                        min-width: 100% !important;\n                        left: 0 !important;\n                        right: 0 !important;\n                        position: relative !important;\n                        display: block !important;\n                    }\n                }\n            "
        }}/>

            {/* --- WIDOK EKRANOWY (UKRYTY NA WYDRUKU) --- */}
            <div className="p-6 md:p-10 max-w-7xl mx-auto min-h-screen print:hidden">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-black text-slate-800 tracking-tighter">Twoja Budowa</h1>
                        <p className="text-slate-500 text-sm">Centrum operacyjne dla kierownika budowy</p>
                    </div>

                    {mySites.length > 0 && (<select value={selectedSiteId} onChange={function (e) { setSelectedSiteId(e.target.value); setActiveView("HUB"); setSelectedPrintIds([]); }} className="p-3 bg-white border border-slate-300 rounded-xl font-bold text-blue-700 shadow-sm outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition hover:bg-slate-50">
                            {mySites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                        </select>)}
                </div>

                {!selectedSiteId ? (<div className="bg-white border border-dashed border-slate-300 h-64 flex flex-col items-center justify-center rounded-3xl text-slate-500 shadow-sm">
                        <div className="text-4xl mb-3 opacity-50">🏗️</div>
                        <span className="font-bold">Nie przypisano Cię do żadnej budowy.</span>
                        <span className="text-sm mt-1">Skontaktuj się z administratorem.</span>
                    </div>) : (<>
                        <div className="bg-slate-900 text-white p-8 rounded-3xl mb-8 relative overflow-hidden shadow-xl transition-all">
                            <div className="relative z-10 flex justify-between items-end">
                                <div>
                                    <p className="text-blue-400 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Panel Zarządzania</p>
                                    <h2 className="text-4xl font-black mb-1">{(_a = mySites.find(function (s) { return s.id === selectedSiteId; })) === null || _a === void 0 ? void 0 : _a.name}</h2>
                                    <p className="text-slate-400 text-sm font-medium">📍 {((_b = mySites.find(function (s) { return s.id === selectedSiteId; })) === null || _b === void 0 ? void 0 : _b.location) || "Lokalizacja nieznana"}</p>
                                </div>
                                <div className="text-right hidden md:block">
                                    <p className="text-slate-400 text-xs font-bold uppercase mb-1">Status Budowy</p>
                                    <div className="bg-green-500/20 text-green-400 border border-green-500/30 px-3 py-1 rounded-lg text-sm font-black flex items-center gap-2">
                                        <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
                                        AKTYWNA
                                    </div>
                                </div>
                            </div>
                            <div className="absolute right-[-5%] top-[-30%] text-[12rem] opacity-5 select-none pointer-events-none transform -rotate-12">🏗️</div>
                        </div>

                        {renderContent()}
                    </>)}
            </div>

            {/* --- DEDYKOWANY ARKUSZ WYDRUKU (WIDOCZNY TYLKO NA PODGLĄDZIE DRUKU / PDF) --- */}
            {selectedSiteId && (<div className="hidden print:block p-8 bg-white text-black font-sans leading-tight">
                    {/* Nagłówek raportu */}
                    <div className="border-b-4 border-slate-900 pb-4 mb-6 flex justify-between items-end">
                        <div>
                            <h1 className="text-2xl font-black uppercase tracking-wider text-slate-900">Arkusz Inwentaryzacyjny Sprzętu</h1>
                            <p className="text-md font-extrabold text-slate-800 mt-1">Budowa: {(_c = mySites.find(function (s) { return s.id === selectedSiteId; })) === null || _c === void 0 ? void 0 : _c.name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">📍 {((_d = mySites.find(function (s) { return s.id === selectedSiteId; })) === null || _d === void 0 ? void 0 : _d.location) || "Adres nieznany"}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-sm font-bold text-slate-900">Data spisu: {new Date().toLocaleDateString("pl-PL")}</p>
                            <p className="text-xs text-slate-400">System Zarządzania Magazynem PESAM</p>
                        </div>
                    </div>

                    {/* Tabela do fizycznej inwentaryzacji */}
                    <table className="w-full text-left border-collapse border-2 border-slate-800">
                        <thead>
                            <tr className="bg-slate-100 text-slate-900 text-xs font-black uppercase border-b-2 border-slate-800">
                                <th className="p-3 border border-slate-400 w-16 text-center">Zdj.</th>
                                <th className="p-3 border border-slate-400">Przedmiot / Nazwa sprzętu</th>
                                <th className="p-3 border border-slate-400 text-center w-36">Nr Magazynowy</th>
                                <th className="p-3 border border-slate-400 text-center w-28">Ilość systemowa</th>
                                <th className="p-3 border border-slate-400 text-center w-32">[ ✓ ] Stan fizyczny</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-300 text-sm">
                            {itemsToPrint.map(function (item, idx) { return (<tr key={item.id} className="border-b border-slate-300">
                                    <td className="p-2 border border-slate-300 text-center">
                                        <div className="w-10 h-10 mx-auto rounded border border-slate-300 flex items-center justify-center overflow-hidden bg-slate-50">
                                            {item.imageUrl ? (<img src={item.imageUrl} alt="" className="object-cover w-full h-full"/>) : (<span className="text-slate-300 text-[9px] uppercase font-bold">brak</span>)}
                                        </div>
                                    </td>
                                    <td className="p-3 border border-slate-300 font-bold text-slate-900">
                                        {item.name}
                                        {item.subType === "MANUAL" && <span className="ml-2 text-[9px] border border-slate-300 px-1.5 py-0.5 rounded text-slate-500 uppercase font-black bg-slate-100">Ręczny</span>}

                                        {/* Wyświetlanie osprzętu na wydruku PDF */}
                                        {getAccessoriesForItem(item.id).length > 0 && (<div className="mt-1 pl-3 border-l-2 border-orange-400 text-[10px] text-orange-900 font-bold leading-normal">
                                                <span className="uppercase text-[8px] text-slate-400 block font-black">Osprzęt:</span>
                                                {getAccessoriesForItem(item.id).map(function (acc, accIdx) { return (<p key={accIdx} className="font-medium">• {acc.name} ({acc.quantity || 1} szt.)</p>); })}
                                            </div>)}
                                    </td>
                                    <td className="p-3 border border-slate-300 text-center font-mono text-xs text-slate-700">
                                        {item.inventoryNumber || "-"}
                                    </td>
                                    <td className="p-3 border border-slate-300 text-center font-black text-slate-900 text-base">
                                        {item.allocations[selectedSiteId]} <span className="text-xs font-normal text-slate-500">{item.unit || "szt."}</span>
                                    </td>
                                    <td className="p-3 border border-slate-300 text-center">
                                        {/* Puste pole (checkbox) do fizycznego odhaczenia ołówkiem */}
                                        <div className="w-5 h-5 border-2 border-slate-500 rounded mx-auto"></div>
                                    </td>
                                </tr>); })}
                        </tbody>
                    </table>

                    {/* Sekcja podpisów na dole arkusza */}
                    <div className="mt-16 pt-8 border-t border-dashed border-slate-400 grid grid-cols-2 gap-16 text-xs text-slate-500">
                        <div>
                            <p className="border-b border-slate-400 pb-10"></p>
                            <p className="mt-2 text-center font-bold text-slate-700">Podpis osoby kontrolującej stan placu</p>
                        </div>
                        <div>
                            <p className="border-b border-slate-400 pb-10"></p>
                            <p className="mt-2 text-center font-bold text-slate-700">Podpis Kierownika Budowy</p>
                        </div>
                    </div>
                </div>)}

            {/* MODAL ZGŁASZANIA USZKODZENIA NA BUDOWIE */}
            {isDamageModalOpen && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-fade-in space-y-6">
                        <div className="flex justify-between items-center border-b pb-4">
                            <div>
                                <h3 className="text-xl font-black text-slate-800">🛠️ Zgłoś uszkodzenie sprzętu</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Zgłoszenie trafi do raportu budowy i audytu zamknięcia</p>
                            </div>
                            <button onClick={function () { return setIsDamageModalOpen(false); }} className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center font-bold">
                                &times;
                            </button>
                        </div>

                        <form onSubmit={handleSaveDamageReport} className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Wybierz sprzęt z budowy:
                                </label>
                                <select value={damageSelectedInvId} onChange={function (e) { return setDamageSelectedInvId(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-red-500 cursor-pointer">
                                    <option value="">-- Wybierz sprzęt z listy --</option>
                                    {itemsOnSite.map(function (i) { return (<option key={i.id} value={i.id}>
                                            {i.name} (Nr: {i.inventoryNumber || "-"} | Na stanie: {i.allocations[selectedSiteId]} {i.unit || "szt."})
                                        </option>); })}
                                    <option value="MANUAL">✍️ Inny sprzęt / Wpis ręczny</option>
                                </select>
                            </div>

                            {damageSelectedInvId === "MANUAL" && (<div>
                                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                        Nazwa sprzętu:
                                    </label>
                                    <input type="text" placeholder="np. Młot udarowy Bosch / Przewód siłowy" value={damageManualName} onChange={function (e) { return setDamageManualName(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-red-500" required/>
                                </div>)}

                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Ilość uszkodzonych sztuk:
                                </label>
                                <input type="number" min="1" value={damageQty} onChange={function (e) { return setDamageQty(Math.max(1, parseInt(e.target.value) || 1)); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-red-500" required/>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Opis uszkodzenia / okoliczności zdarzenia:
                                </label>
                                <textarea rows={3} placeholder="np. Spalony silnik przy wierceniu w betonie, upadek z wysokości, zalanie, wygięta obudowa..." value={damageDesc} onChange={function (e) { return setDamageDesc(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-red-500" required/>
                            </div>

                            <div className="pt-2 flex gap-3">
                                <button type="button" onClick={function () { return setIsDamageModalOpen(false); }} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs uppercase">
                                    Anuluj
                                </button>
                                <button type="submit" disabled={isSubmittingDamage} className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl text-xs uppercase tracking-wide shadow-lg transition disabled:bg-slate-400">
                                    {isSubmittingDamage ? "Zapisywanie..." : "Zapisz Zgłoszenie 💾"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL DODAWANIA DROBNEGO WYDATKU / NAPRAWY */}
            {isExpenseModalOpen && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-fade-in space-y-6">
                        <div className="flex justify-between items-center border-b pb-4">
                            <div>
                                <h3 className="text-xl font-black text-slate-800">💰 Dodaj wydatek / drobną naprawę</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Wpis trafi do kosztów bieżących tej budowy i raportu końcowego</p>
                            </div>
                            <button onClick={function () { return setIsExpenseModalOpen(false); }} className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center font-bold">
                                &times;
                            </button>
                        </div>

                        <form onSubmit={handleSaveExpense} className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Czego dotyczy wydatek / naprawa:
                                </label>
                                <input type="text" placeholder="np. Wymiana wtyczki w przedłużaczu, zakup tarcz 125mm, wymiana bezpiecznika..." value={expenseTitle} onChange={function (e) { return setExpenseTitle(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500" required/>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                        Kwota (PLN):
                                    </label>
                                    <input type="number" min="0" step="0.01" placeholder="np. 35.00" value={expenseAmount} onChange={function (e) { return setExpenseAmount(e.target.value === "" ? "" : parseFloat(e.target.value)); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500" required/>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                        Kategoria:
                                    </label>
                                    <select value={expenseCategory} onChange={function (e) { return setExpenseCategory(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer">
                                        <option value="NAPRAWA">🛠️ Naprawa na placu</option>
                                        <option value="MATERIAŁY">📦 Drobne materiały</option>
                                        <option value="PALIWO">⛽ Paliwo / Agregat</option>
                                        <option value="BHP">🦺 Sprzęt BHP</option>
                                        <option value="INNE">📌 Inne wydatki</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Data wydatku:
                                </label>
                                <input type="date" value={expenseDate} onChange={function (e) { return setExpenseDate(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500" required/>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                                    Notatka / Numer paragonu / Sklep (opcjonalnie):
                                </label>
                                <textarea rows={2} placeholder="np. Kupiono w Castoramie, paragon nr 1234, wymienił elektryk Jan Kowalski..." value={expenseNotes} onChange={function (e) { return setExpenseNotes(e.target.value); }} className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500"/>
                            </div>

                            <div className="pt-2 flex gap-3">
                                <button type="button" onClick={function () { return setIsExpenseModalOpen(false); }} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs uppercase">
                                    Anuluj
                                </button>
                                <button type="submit" disabled={isSubmittingExpense} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs uppercase tracking-wide shadow-lg transition disabled:bg-slate-400">
                                    {isSubmittingExpense ? "Zapisywanie..." : "Zapisz Wydatek 💾"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}
        </div>);
}
function MySitePage() {
    return (<react_1.Suspense fallback={<div className="p-10 text-center animate-pulse text-slate-500">Wczytywanie budowy...</div>}>
            <MySiteHubContent />
        </react_1.Suspense>);
}
