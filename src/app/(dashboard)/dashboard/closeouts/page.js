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
exports.default = ProjectCloseoutsPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var PrintableCloseoutReport_1 = require("@/components/closeouts/PrintableCloseoutReport");
function ProjectCloseoutsPage() {
    var _this = this;
    var _a;
    var user = (0, AuthContext_1.useAuth)().user;
    var _b = (0, react_1.useState)("ACTIVE_AUDITS"), viewMode = _b[0], setViewMode = _b[1];
    var _c = (0, react_1.useState)([]), sites = _c[0], setSites = _c[1];
    var _d = (0, react_1.useState)([]), users = _d[0], setUsers = _d[1];
    var _e = (0, react_1.useState)(true), loading = _e[0], setLoading = _e[1];
    var _f = (0, react_1.useState)(null), selectedSite = _f[0], setSelectedSite = _f[1];
    var _g = (0, react_1.useState)(""), selectedManagerUid = _g[0], setSelectedManagerUid = _g[1];
    var _h = (0, react_1.useState)("TOOLS"), activeTab = _h[0], setActiveTab = _h[1];
    var _j = (0, react_1.useState)(false), auditLoading = _j[0], setAuditLoading = _j[1];
    // Dane audytowe
    var _k = (0, react_1.useState)([]), toolsItems = _k[0], setToolsItems = _k[1];
    var _l = (0, react_1.useState)([]), scaffoldingItems = _l[0], setScaffoldingItems = _l[1];
    var _m = (0, react_1.useState)([]), otherItems = _m[0], setOtherItems = _m[1];
    var _o = (0, react_1.useState)([]), siteDamages = _o[0], setSiteDamages = _o[1];
    var _p = (0, react_1.useState)([]), siteClaims = _p[0], setSiteClaims = _p[1];
    var _q = (0, react_1.useState)([]), suspiciousItems = _q[0], setSuspiciousItems = _q[1];
    var _r = (0, react_1.useState)([]), siteExpenses = _r[0], setSiteExpenses = _r[1];
    var _s = (0, react_1.useState)({}), repairCostOverrides = _s[0], setRepairCostOverrides = _s[1];
    var _t = (0, react_1.useState)([]), siteProtocols = _t[0], setSiteProtocols = _t[1];
    // Decyzje dyspozycji (LOSS, CONSUMED, DISPUTED_INVESTOR, SCRAPPED, EXCLUDED)
    var _u = (0, react_1.useState)({}), resolutions = _u[0], setResolutions = _u[1];
    // Notatki do poszczególnych pozycji
    var _v = (0, react_1.useState)({}), itemNotes = _v[0], setItemNotes = _v[1];
    // Ilości (możliwość zmiany z domyślnej alokacji)
    var _w = (0, react_1.useState)({}), itemQuantities = _w[0], setItemQuantities = _w[1];
    // Wyceny w PLN (z AI lub edycji ręcznej)
    var _x = (0, react_1.useState)({}), itemCosts = _x[0], setItemCosts = _x[1];
    var _y = (0, react_1.useState)(false), isEstimatingCosts = _y[0], setIsEstimatingCosts = _y[1];
    // Pozycje dopisywane "z głowy" / ręcznie
    var _z = (0, react_1.useState)([]), manualItems = _z[0], setManualItems = _z[1];
    var _0 = (0, react_1.useState)(false), isAddManualOpen = _0[0], setIsAddManualOpen = _0[1];
    var _1 = (0, react_1.useState)(""), newManualName = _1[0], setNewManualName = _1[1];
    var _2 = (0, react_1.useState)(1), newManualQty = _2[0], setNewManualQty = _2[1];
    var _3 = (0, react_1.useState)("szt."), newManualUnit = _3[0], setNewManualUnit = _3[1];
    var _4 = (0, react_1.useState)("LOSS"), newManualRes = _4[0], setNewManualRes = _4[1];
    var _5 = (0, react_1.useState)(""), newManualNotes = _5[0], setNewManualNotes = _5[1];
    var _6 = (0, react_1.useState)(0), newManualCost = _6[0], setNewManualCost = _6[1];
    // Drobne wydatki z ręki ("z głowy") w trakcie audytu
    var _7 = (0, react_1.useState)(false), isAddExpenseModalOpen = _7[0], setIsAddExpenseModalOpen = _7[1];
    var _8 = (0, react_1.useState)(""), newExpenseTitle = _8[0], setNewExpenseTitle = _8[1];
    var _9 = (0, react_1.useState)("Naprawa bieżąca"), newExpenseCategory = _9[0], setNewExpenseCategory = _9[1];
    var _10 = (0, react_1.useState)(0), newExpenseAmount = _10[0], setNewExpenseAmount = _10[1];
    var _11 = (0, react_1.useState)(""), newExpenseNotes = _11[0], setNewExpenseNotes = _11[1];
    // Uszkodzenia budowy z ręki ("z głowy") w trakcie audytu
    var _12 = (0, react_1.useState)(false), isAddDamageModalOpen = _12[0], setIsAddDamageModalOpen = _12[1];
    var _13 = (0, react_1.useState)(""), newDamageName = _13[0], setNewDamageName = _13[1];
    var _14 = (0, react_1.useState)(""), newDamageInvNumber = _14[0], setNewDamageInvNumber = _14[1];
    var _15 = (0, react_1.useState)(1), newDamageQty = _15[0], setNewDamageQty = _15[1];
    var _16 = (0, react_1.useState)("szt."), newDamageUnit = _16[0], setNewDamageUnit = _16[1];
    var _17 = (0, react_1.useState)(""), newDamageDesc = _17[0], setNewDamageDesc = _17[1];
    var _18 = (0, react_1.useState)(0), newDamageCost = _18[0], setNewDamageCost = _18[1];
    // Ogólne uwagi audytora
    var _19 = (0, react_1.useState)(""), generalNotes = _19[0], setGeneralNotes = _19[1];
    var _20 = (0, react_1.useState)(false), isProcessing = _20[0], setIsProcessing = _20[1];
    // Stan wersji roboczej (Szkic rozliczenia bez akceptacji)
    var _21 = (0, react_1.useState)(null), draftInfo = _21[0], setDraftInfo = _21[1];
    var _22 = (0, react_1.useState)(false), isSavingDraft = _22[0], setIsSavingDraft = _22[1];
    // Archiwum
    var _23 = (0, react_1.useState)([]), archivedCloseouts = _23[0], setArchivedCloseouts = _23[1];
    var _24 = (0, react_1.useState)(null), selectedArchived = _24[0], setSelectedArchived = _24[1];
    var _25 = (0, react_1.useState)(""), archiveSearch = _25[0], setArchiveSearch = _25[1];
    var _26 = (0, react_1.useState)(false), archiveLoading = _26[0], setArchiveLoading = _26[1];
    var _27 = (0, react_1.useState)(false), isArchivePrintOpen = _27[0], setIsArchivePrintOpen = _27[1];
    // Modal doprecyzowania AI: przed wywołaniem wyceny, pokaż pozycje bez cen
    // i pozwól użytkownikowi wpisać markę/model lub zapamiętaną cenę
    var _28 = (0, react_1.useState)(false), isAIHintModalOpen = _28[0], setIsAIHintModalOpen = _28[1];
    // itemsWithoutPrice: id -> { name, brandHint, userPriceHint }
    var _29 = (0, react_1.useState)({}), aiHints = _29[0], setAiHints = _29[1];
    (0, react_1.useEffect)(function () {
        fetchSitesAndUsers();
    }, []);
    var fetchSitesAndUsers = function () { return __awaiter(_this, void 0, void 0, function () {
        var sitesSnap, allSites, usersSnap, allUsers, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                case 2:
                    sitesSnap = _a.sent();
                    allSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setSites(allSites.filter(function (s) { return s.status !== "ZAKOŃCZONA" && s.status !== "W_TRAKCIE_ROZLICZENIA" && s.location !== "Wpis ręczny"; }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "users"))];
                case 3:
                    usersSnap = _a.sent();
                    allUsers = usersSnap.docs.map(function (d) { return (__assign({ uid: d.id }, d.data())); });
                    setUsers(allUsers);
                    return [3 /*break*/, 6];
                case 4:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania budów/kierowników:", error_1);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var fetchArchive = function () { return __awaiter(_this, void 0, void 0, function () {
        var snap, all, finalized, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setArchiveLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "closeouts"))];
                case 2:
                    snap = _a.sent();
                    all = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    finalized = all.filter(function (c) { return c.status === "ROZLICZONA"; });
                    finalized.sort(function (a, b) { return (b.directorSignedAt || b.initiatedAt || "").localeCompare(a.directorSignedAt || a.initiatedAt || ""); });
                    setArchivedCloseouts(finalized);
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd pobierania archiwum:", error_2);
                    return [3 /*break*/, 5];
                case 4:
                    setArchiveLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var runAudit = function (site) { return __awaiter(_this, void 0, void 0, function () {
        var assignedManager, invSnap, allInventory, activeOnSite, defaultQty_1, defaultRes_1, damagesQ, damagesSnap, err_1, expensesQ, expensesSnap, expList, err_2, claimsQ, claimsSnap, protoQ, protoSnap, returnedItemsMap_1, detectedItems, initialRepairCosts, _loop_1, _i, _a, _b, invId, returnInfo, qIn, qOut, _c, snapIn, snapOut, combined, draftSnap, draftData_1, draftErr_1, error_3;
        var _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    setSelectedSite(site);
                    setAuditLoading(true);
                    setActiveTab("TOOLS");
                    setToolsItems([]);
                    setScaffoldingItems([]);
                    setOtherItems([]);
                    setSiteDamages([]);
                    setSiteClaims([]);
                    setSuspiciousItems([]);
                    setSiteProtocols([]);
                    setResolutions({});
                    setItemNotes({});
                    setItemQuantities({});
                    setItemCosts({});
                    setManualItems([]);
                    setGeneralNotes("");
                    assignedManager = users.find(function (u) { var _a, _b; return ((_a = u.assignedSites) === null || _a === void 0 ? void 0 : _a.includes(site.id)) || ((_b = u.assignedSites) === null || _b === void 0 ? void 0 : _b.includes("ALL")); });
                    setSelectedManagerUid(assignedManager ? assignedManager.uid : "");
                    _f.label = 1;
                case 1:
                    _f.trys.push([1, 21, 22, 23]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory"))];
                case 2:
                    invSnap = _f.sent();
                    allInventory = invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    activeOnSite = allInventory.filter(function (item) { return item.allocations && item.allocations[site.id] > 0; });
                    setToolsItems(activeOnSite.filter(function (item) { return item.type === "UNIQUE"; }));
                    setScaffoldingItems(activeOnSite.filter(function (item) { return item.type === "BULK" && item.subType !== "MANUAL" && item.category !== "Zaległości osprzętu"; }));
                    setOtherItems(activeOnSite.filter(function (item) { return item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT"; }));
                    defaultQty_1 = {};
                    defaultRes_1 = {};
                    activeOnSite.forEach(function (i) {
                        defaultQty_1[i.id] = i.allocations[site.id] || 1;
                        defaultRes_1[i.id] = "LOSS";
                    });
                    setItemQuantities(defaultQty_1);
                    setResolutions(defaultRes_1);
                    _f.label = 3;
                case 3:
                    _f.trys.push([3, 5, , 6]);
                    damagesQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_damages"), (0, firestore_1.where)("siteId", "==", site.id));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(damagesQ)];
                case 4:
                    damagesSnap = _f.sent();
                    setSiteDamages(damagesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [3 /*break*/, 6];
                case 5:
                    err_1 = _f.sent();
                    console.warn("Błąd pobierania site_damages:", err_1);
                    return [3 /*break*/, 6];
                case 6:
                    _f.trys.push([6, 8, , 9]);
                    expensesQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "site_expenses"), (0, firestore_1.where)("siteId", "==", site.id));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(expensesQ)];
                case 7:
                    expensesSnap = _f.sent();
                    expList = expensesSnap.docs
                        .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                        .filter(function (e) { return e.approval_status !== "REJECTED"; });
                    expList.sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
                    setSiteExpenses(expList);
                    return [3 /*break*/, 9];
                case 8:
                    err_2 = _f.sent();
                    console.warn("Błąd pobierania site_expenses:", err_2);
                    return [3 /*break*/, 9];
                case 9:
                    claimsQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "claims"), (0, firestore_1.where)("siteId", "==", site.id));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(claimsQ)];
                case 10:
                    claimsSnap = _f.sent();
                    setSiteClaims(claimsSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    protoQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("sourceId", "==", site.id), (0, firestore_1.where)("type", "==", "ZWROT"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(protoQ)];
                case 11:
                    protoSnap = _f.sent();
                    returnedItemsMap_1 = new Map();
                    protoSnap.docs.forEach(function (doc) {
                        var _a;
                        var data = doc.data();
                        (_a = data.items) === null || _a === void 0 ? void 0 : _a.forEach(function (item) {
                            if (item.inventoryId) {
                                returnedItemsMap_1.set(item.inventoryId, {
                                    protocolDate: data.createdAt || "",
                                    protocolId: data.protocolId || doc.id,
                                    declaredStatus: item.declaredStatus,
                                    finalStatus: item.finalStatus,
                                    warehouseNotes: item.warehouseNotes
                                });
                            }
                        });
                    });
                    detectedItems = [];
                    initialRepairCosts = {};
                    _loop_1 = function (invId, returnInfo) {
                        var invItem, historyDocs, hSnap, hErr_1, serviceEvents, returnFromThisSite, returnedAsDamaged, isReturnedDamaged, isCurrentlyDamaged, hasRealRepairService, failureText, parsedCost, serviceEventDesc, latestService, allText, costMatch, isRepaired;
                        return __generator(this, function (_g) {
                            switch (_g.label) {
                                case 0:
                                    invItem = allInventory.find(function (i) { return i.id === invId; });
                                    if (!invItem)
                                        return [2 /*return*/, "continue"];
                                    historyDocs = [];
                                    _g.label = 1;
                                case 1:
                                    _g.trys.push([1, 3, , 4]);
                                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory", invId, "history"))];
                                case 2:
                                    hSnap = _g.sent();
                                    if (!hSnap.empty) {
                                        historyDocs = hSnap.docs.map(function (d) { return d.data(); });
                                    }
                                    return [3 /*break*/, 4];
                                case 3:
                                    hErr_1 = _g.sent();
                                    console.warn("B\u0142\u0105d historii dla ".concat(invId, ":"), hErr_1);
                                    return [3 /*break*/, 4];
                                case 4:
                                    serviceEvents = historyDocs.filter(function (h) {
                                        if (h.type !== "SERWIS" && h.type !== "NAPRAWA")
                                            return false;
                                        var desc = (h.description || "").toLowerCase();
                                        // Musi zawierać słowo naprawy lub koszt — samo "wpis serwisowy" / "przegląd" nie wystarczy
                                        var isRealRepair = /(naprawa|programator|uszkodz|usterk|wymian|awari|usterka|koszt)/.test(desc);
                                        var hasCost = /\d+\s*(?:pln|zł)/.test(desc);
                                        return isRealRepair || hasCost;
                                    });
                                    returnFromThisSite = historyDocs.find(function (h) {
                                        var _a, _b;
                                        return h.type === "ZWROT" &&
                                            (((_a = h.description) === null || _a === void 0 ? void 0 : _a.includes(site.name)) || ((_b = h.description) === null || _b === void 0 ? void 0 : _b.includes(site.id)));
                                    });
                                    returnedAsDamaged = !!returnFromThisSite && (((_d = returnFromThisSite.description) === null || _d === void 0 ? void 0 : _d.includes("uszkodzone")) ||
                                        ((_e = returnFromThisSite.description) === null || _e === void 0 ? void 0 : _e.includes("do przeglądu")));
                                    isReturnedDamaged = returnInfo.declaredStatus === "uszkodzone" ||
                                        returnInfo.finalStatus === "uszkodzone" ||
                                        returnInfo.declaredStatus === "do przeglądu" ||
                                        returnInfo.finalStatus === "do przeglądu" ||
                                        returnedAsDamaged;
                                    isCurrentlyDamaged = invItem.status === "uszkodzone" || invItem.status === "do przeglądu";
                                    hasRealRepairService = serviceEvents.length > 0;
                                    // Wchodzimy do Detektywa TYLKO gdy: wrócił uszkodzony, ALBO nadal uszkodzony, ALBO przeszedł realną naprawę
                                    if (isReturnedDamaged || isCurrentlyDamaged || hasRealRepairService) {
                                        failureText = returnInfo.warehouseNotes || "";
                                        parsedCost = 0;
                                        serviceEventDesc = "";
                                        latestService = serviceEvents.find(function (h) { return h.type === "SERWIS" || h.type === "NAPRAWA"; }) || serviceEvents[0];
                                        if (latestService) {
                                            serviceEventDesc = latestService.description || "";
                                        }
                                        allText = "".concat(serviceEventDesc, " ").concat(failureText, " ").concat(returnInfo.warehouseNotes || "");
                                        costMatch = allText.match(/(?:koszt(?:\s*naprawy)?[:\s]*)?(\d+(?:[.,]\d+)?)\s*(?:pln|zł)/i)
                                            || allText.match(/(\d+(?:[.,]\d+)?)\s*(?:pln|zł)/i);
                                        if (costMatch) {
                                            parsedCost = parseFloat(costMatch[1].replace(",", "."));
                                        }
                                        if (serviceEventDesc) {
                                            failureText = failureText ? "".concat(serviceEventDesc, " (Notatka ze zwrotu: ").concat(failureText, ")") : serviceEventDesc;
                                        }
                                        else if (!failureText) {
                                            // Użyj tekstu z wpisu ZWROT z tej budowy
                                            failureText = (returnFromThisSite === null || returnFromThisSite === void 0 ? void 0 : returnFromThisSite.description) || "Zwr\u00F3cono z budowy ".concat(site.name, " ze statusem: ").concat(returnInfo.finalStatus || returnInfo.declaredStatus || invItem.status);
                                        }
                                        isRepaired = invItem.status === "sprawne" || (latestService && latestService.status === "sprawne");
                                        initialRepairCosts[invItem.id] = parsedCost;
                                        detectedItems.push(__assign(__assign({}, invItem), { failureDescription: failureText, repairCost: parsedCost, isRepaired: isRepaired, returnProtocolId: returnInfo.protocolId, returnProtocolDate: returnInfo.protocolDate }));
                                    }
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, _a = returnedItemsMap_1.entries();
                    _f.label = 12;
                case 12:
                    if (!(_i < _a.length)) return [3 /*break*/, 15];
                    _b = _a[_i], invId = _b[0], returnInfo = _b[1];
                    return [5 /*yield**/, _loop_1(invId, returnInfo)];
                case 13:
                    _f.sent();
                    _f.label = 14;
                case 14:
                    _i++;
                    return [3 /*break*/, 12];
                case 15:
                    setSuspiciousItems(detectedItems);
                    setRepairCostOverrides(initialRepairCosts);
                    qIn = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", site.id));
                    qOut = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("sourceId", "==", site.id));
                    return [4 /*yield*/, Promise.all([(0, firestore_1.getDocs)(qIn), (0, firestore_1.getDocs)(qOut)])];
                case 16:
                    _c = _f.sent(), snapIn = _c[0], snapOut = _c[1];
                    combined = __spreadArray(__spreadArray([], snapIn.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }), true), snapOut.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }), true);
                    combined.sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                    setSiteProtocols(combined);
                    _f.label = 17;
                case 17:
                    _f.trys.push([17, 19, , 20]);
                    return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "closeouts", site.id))];
                case 18:
                    draftSnap = _f.sent();
                    if (draftSnap.exists()) {
                        draftData_1 = draftSnap.data();
                        if (draftData_1.status === "SZKIC_ROBOCZY" || draftData_1.isDraft) {
                            if (draftData_1.resolutions) {
                                setResolutions(function (prev) { return (__assign(__assign({}, prev), draftData_1.resolutions)); });
                            }
                            if (draftData_1.itemQuantities) {
                                setItemQuantities(function (prev) { return (__assign(__assign({}, prev), draftData_1.itemQuantities)); });
                            }
                            if (draftData_1.itemCosts) {
                                setItemCosts(draftData_1.itemCosts);
                            }
                            if (draftData_1.itemNotes) {
                                setItemNotes(draftData_1.itemNotes);
                            }
                            if (draftData_1.manualItems && Array.isArray(draftData_1.manualItems)) {
                                setManualItems(draftData_1.manualItems);
                            }
                            if (draftData_1.siteExpenses && Array.isArray(draftData_1.siteExpenses)) {
                                setSiteExpenses(draftData_1.siteExpenses.filter(function (e) { return e.approval_status !== "REJECTED"; }));
                            }
                            if (draftData_1.siteDamages && Array.isArray(draftData_1.siteDamages)) {
                                setSiteDamages(draftData_1.siteDamages);
                            }
                            if (draftData_1.repairCostOverrides) {
                                setRepairCostOverrides(function (prev) { return (__assign(__assign({}, prev), draftData_1.repairCostOverrides)); });
                            }
                            if (draftData_1.generalNotes) {
                                setGeneralNotes(draftData_1.generalNotes);
                            }
                            if (draftData_1.managerUid) {
                                setSelectedManagerUid(draftData_1.managerUid);
                            }
                            setDraftInfo({
                                savedAt: draftData_1.draftSavedAt || draftData_1.initiatedAt || "",
                                savedByName: draftData_1.draftSavedByName || draftData_1.initiatedByName || "Audytor"
                            });
                        }
                        else {
                            setDraftInfo(null);
                        }
                    }
                    else {
                        setDraftInfo(null);
                    }
                    return [3 /*break*/, 20];
                case 19:
                    draftErr_1 = _f.sent();
                    console.warn("Błąd podczas sprawdzania zapisanego szkicu roboczego:", draftErr_1);
                    return [3 /*break*/, 20];
                case 20: return [3 /*break*/, 23];
                case 21:
                    error_3 = _f.sent();
                    console.error("Błąd audytu:", error_3);
                    return [3 /*break*/, 23];
                case 22:
                    setAuditLoading(false);
                    return [7 /*endfinally*/];
                case 23: return [2 /*return*/];
            }
        });
    }); };
    // Krok 1: Otwórz modal podpowiedzi AI dla pozycji bez ceny zakupu w bazie
    var handleOpenAIEstimateModal = function () {
        if (!selectedSite)
            return;
        var allItems = __spreadArray(__spreadArray(__spreadArray([], toolsItems, true), scaffoldingItems, true), otherItems, true);
        var withoutPrice = allItems.filter(function (i) {
            return (resolutions[i.id] || "LOSS") !== "EXCLUDED" &&
                (!i.purchasePrice || i.purchasePrice === 0) &&
                (!itemCosts[i.id] || itemCosts[i.id] === 0);
        });
        // Dodaj manuale bez ceny
        manualItems.filter(function (m) { return m.resolution !== "EXCLUDED" && m.estimatedUnitCost === 0; })
            .forEach(function (m) { return withoutPrice.push({ id: m.id, name: m.name }); });
        if (withoutPrice.length === 0) {
            // Wszystkie pozycje mają już ceny – uruchom od razu bez modalu
            handleEstimateCostsAI({});
            return;
        }
        var hints = {};
        withoutPrice.forEach(function (item) {
            hints[item.id] = { name: item.name, brandHint: "", userPriceHint: "" };
        });
        setAiHints(hints);
        setIsAIHintModalOpen(true);
    };
    // Krok 2: Rzeczywiste wywołanie API wyceny (wywołane po zamknięciu modalu podpowiedzi lub bezpośrednio)
    var handleEstimateCostsAI = function (hints) { return __awaiter(_this, void 0, void 0, function () {
        var allItems, activeItemsToPrice, res, data_1, newCosts, _i, _a, _b, id, est, fromDB, fromAI, aiMsg, e_1;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    if (!selectedSite)
                        return [2 /*return*/];
                    setIsEstimatingCosts(true);
                    allItems = __spreadArray(__spreadArray(__spreadArray([], toolsItems, true), scaffoldingItems, true), otherItems, true);
                    activeItemsToPrice = allItems
                        .filter(function (i) { return (resolutions[i.id] || "LOSS") !== "EXCLUDED"; })
                        .map(function (i) {
                        var _a, _b;
                        return ({
                            id: i.id,
                            name: i.name,
                            quantity: itemQuantities[i.id] !== undefined ? itemQuantities[i.id] : (i.allocations[selectedSite.id] || 1),
                            unit: i.unit || "szt.",
                            // Priorytet 1: realna cena zakupu z bazy PESAM
                            purchasePrice: i.purchasePrice && i.purchasePrice > 0 ? i.purchasePrice : undefined,
                            // Priorytet 2: podpowiedź użytkownika z modalu (marka / zapamiętana cena)
                            brandHint: ((_a = hints[i.id]) === null || _a === void 0 ? void 0 : _a.brandHint) || undefined,
                            userPriceHint: ((_b = hints[i.id]) === null || _b === void 0 ? void 0 : _b.userPriceHint) ? parseFloat(hints[i.id].userPriceHint) || undefined : undefined,
                        });
                    });
                    manualItems.forEach(function (m) {
                        var _a, _b;
                        if (m.resolution !== "EXCLUDED") {
                            activeItemsToPrice.push({
                                id: m.id,
                                name: m.name,
                                quantity: m.quantity,
                                unit: m.unit,
                                purchasePrice: m.estimatedUnitCost > 0 ? m.estimatedUnitCost : undefined,
                                brandHint: ((_a = hints[m.id]) === null || _a === void 0 ? void 0 : _a.brandHint) || undefined,
                                userPriceHint: ((_b = hints[m.id]) === null || _b === void 0 ? void 0 : _b.userPriceHint) ? parseFloat(hints[m.id].userPriceHint) || undefined : undefined,
                            });
                        }
                    });
                    // Dołączamy uszkodzenia budowy do oszacowania kosztu naprawy przez AI
                    // (dla napraw nie ma ceny zakupu – AI musi oszacować koszt usługi naprawczej)
                    siteDamages.forEach(function (dmg) {
                        activeItemsToPrice.push({
                            id: dmg.id,
                            name: "Naprawa usterki: ".concat(dmg.inventoryName, " (").concat(dmg.description, ")"),
                            quantity: dmg.quantity || 1,
                            unit: dmg.unit || "szt.",
                            purchasePrice: dmg.estimatedRepairCost && dmg.estimatedRepairCost > 0 ? dmg.estimatedRepairCost : undefined,
                            brandHint: undefined,
                            userPriceHint: undefined,
                        });
                    });
                    // Dołączamy drobne wydatki budowy bez kwoty (wyłącznie zaakceptowane / historyczne)
                    siteExpenses.forEach(function (exp) {
                        var isApproved = !exp.approval_status || exp.approval_status === "APPROVED";
                        if (isApproved && (!exp.amount || exp.amount === 0)) {
                            activeItemsToPrice.push({
                                id: exp.id,
                                name: "Wydatek / naprawa budowy: ".concat(exp.title, " (").concat(exp.category || "ogólne", ")"),
                                quantity: 1,
                                unit: "usł.",
                                purchasePrice: undefined,
                                brandHint: undefined,
                                userPriceHint: undefined,
                            });
                        }
                    });
                    if (activeItemsToPrice.length === 0) {
                        alert("Brak aktywnych pozycji do wyceny (wszystkie wykluczone lub brak sprzętu).");
                        setIsEstimatingCosts(false);
                        return [2 /*return*/];
                    }
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/closeout-pricing", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ items: activeItemsToPrice })
                        })];
                case 2:
                    res = _c.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data_1 = _c.sent();
                    if (data_1.success && data_1.estimates) {
                        newCosts = __assign({}, itemCosts);
                        for (_i = 0, _a = Object.entries(data_1.estimates); _i < _a.length; _i++) {
                            _b = _a[_i], id = _b[0], est = _b[1];
                            newCosts[id] = est.estimatedUnitCost;
                        }
                        setItemCosts(newCosts);
                        // Aktualizacja cen dla pozycji ręcznych
                        setManualItems(function (prev) { return prev.map(function (m) {
                            if (data_1.estimates[m.id]) {
                                return __assign(__assign({}, m), { estimatedUnitCost: data_1.estimates[m.id].estimatedUnitCost });
                            }
                            return m;
                        }); });
                        // Aktualizacja szacunkowych kosztów naprawy uszkodzeń z budowy
                        setSiteDamages(function (prev) { return prev.map(function (dmg) {
                            if (data_1.estimates[dmg.id] && (!dmg.estimatedRepairCost || dmg.estimatedRepairCost === 0)) {
                                return __assign(__assign({}, dmg), { estimatedRepairCost: data_1.estimates[dmg.id].estimatedUnitCost });
                            }
                            return dmg;
                        }); });
                        // Aktualizacja kwot drobnych wydatków (jeśli były puste)
                        setSiteExpenses(function (prev) { return prev.map(function (exp) {
                            if (data_1.estimates[exp.id] && (!exp.amount || exp.amount === 0)) {
                                return __assign(__assign({}, exp), { amount: data_1.estimates[exp.id].estimatedUnitCost });
                            }
                            return exp;
                        }); });
                        fromDB = Object.values(data_1.estimates)
                            .filter(function (e) { return e.reasoning.startsWith("Cena zakupu z bazy"); }).length;
                        fromAI = Object.keys(data_1.estimates).length - fromDB;
                        aiMsg = fromAI > 0 ? "\n\u26A0\uFE0F ".concat(fromAI, " pozycji wyceniono szacunkowo przez AI (brak ceny w bazie) \u2013 sprawd\u017A i popraw r\u0119cznie!") : "";
                        alert("\u2705 Wycena zako\u0144czona!\n\n\uD83D\uDCCB ".concat(fromDB, " pozycji: cena z bazy PESAM (dok\u0142adna)").concat(aiMsg));
                    }
                    else {
                        throw new Error(data_1.error || "Błąd pobierania wyceny");
                    }
                    return [3 /*break*/, 6];
                case 4:
                    e_1 = _c.sent();
                    console.error("Błąd wyceny AI:", e_1);
                    alert("Nie udało się pobrać wyceny AI: " + e_1.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsEstimatingCosts(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Inteligentne otwieranie okna dopisywania z ręki w zależności od aktywnej zakładki
    var handleOpenSmartManualModal = function () {
        if (activeTab === "EXPENSES") {
            setIsAddExpenseModalOpen(true);
        }
        else if (activeTab === "DAMAGES") {
            setIsAddDamageModalOpen(true);
        }
        else {
            setIsAddManualOpen(true);
        }
    };
    // Dodanie pozycji sprzętowej "z głowy" / z ręki
    var handleAddManualItem = function (e) {
        e.preventDefault();
        if (!newManualName.trim())
            return alert("Wpisz nazwę przedmiotu!");
        var newItem = {
            id: "manual_".concat(Date.now(), "_").concat(Math.random().toString(36).substr(2, 4)),
            name: newManualName.trim(),
            quantity: Number(newManualQty) || 1,
            unit: newManualUnit || "szt.",
            inventoryNumber: "WPIS RĘCZNY",
            resolution: newManualRes,
            notes: newManualNotes.trim(),
            estimatedUnitCost: Number(newManualCost) || 0
        };
        setManualItems(function (prev) { return __spreadArray(__spreadArray([], prev, true), [newItem], false); });
        setNewManualName("");
        setNewManualQty(1);
        setNewManualNotes("");
        setNewManualCost(0);
        setIsAddManualOpen(false);
    };
    var handleRemoveManualItem = function (id) {
        setManualItems(function (prev) { return prev.filter(function (m) { return m.id !== id; }); });
    };
    // Dodanie drobnego wydatku z ręki ("z głowy") w trakcie audytu
    var handleAddExpenseItem = function (e) {
        e.preventDefault();
        if (!newExpenseTitle.trim())
            return alert("Wpisz tytuł wydatku lub naprawy!");
        var newExp = {
            id: "exp_manual_".concat(Date.now(), "_").concat(Math.random().toString(36).substr(2, 4)),
            title: newExpenseTitle.trim(),
            category: newExpenseCategory,
            amount: Number(newExpenseAmount) || 0,
            notes: newExpenseNotes.trim(),
            date: new Date().toISOString().split('T')[0],
            reportedByName: user ? "".concat(user.firstName, " ").concat(user.lastName, " (Magazyn)") : "Audytor Magazynu",
            isManual: true
        };
        setSiteExpenses(function (prev) { return __spreadArray([newExp], prev, true); });
        setNewExpenseTitle("");
        setNewExpenseAmount(0);
        setNewExpenseNotes("");
        setIsAddExpenseModalOpen(false);
    };
    var handleRemoveExpenseItem = function (id) {
        setSiteExpenses(function (prev) { return prev.filter(function (e) { return e.id !== id; }); });
    };
    // Dodanie zgłoszenia uszkodzenia sprzętu z ręki ("z głowy") w trakcie audytu
    var handleAddDamageItem = function (e) {
        e.preventDefault();
        if (!newDamageName.trim())
            return alert("Wpisz nazwę uszkodzonego sprzętu!");
        var newDmg = {
            id: "dmg_manual_".concat(Date.now(), "_").concat(Math.random().toString(36).substr(2, 4)),
            siteId: (selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.id) || "",
            inventoryName: newDamageName.trim(),
            inventoryNumber: newDamageInvNumber.trim() || "-",
            quantity: Number(newDamageQty) || 1,
            unit: newDamageUnit || "szt.",
            description: newDamageDesc.trim() || "Zgłoszono usterkę podczas audytu",
            estimatedRepairCost: Number(newDamageCost) || 0,
            reportedByName: user ? "".concat(user.firstName, " ").concat(user.lastName, " (Magazyn)") : "Audytor Magazynu",
            reportedAt: new Date().toISOString(),
            isManual: true
        };
        setSiteDamages(function (prev) { return __spreadArray([newDmg], prev, true); });
        setNewDamageName("");
        setNewDamageInvNumber("");
        setNewDamageQty(1);
        setNewDamageDesc("");
        setNewDamageCost(0);
        setIsAddDamageModalOpen(false);
    };
    var handleRemoveDamageItem = function (id) {
        setSiteDamages(function (prev) { return prev.filter(function (d) { return d.id !== id; }); });
    };
    // Podsumowanie finansowe na żywo
    var calculateFinancials = function () {
        var totalLoss = 0;
        var totalDisputed = 0;
        var totalScrapped = 0;
        var totalRepairs = 0;
        var totalExpenses = 0;
        if (!selectedSite)
            return { totalLoss: totalLoss, totalDisputed: totalDisputed, totalScrapped: totalScrapped, totalRepairs: totalRepairs, totalExpenses: totalExpenses };
        var allItems = __spreadArray(__spreadArray(__spreadArray([], toolsItems, true), scaffoldingItems, true), otherItems, true);
        allItems.forEach(function (i) {
            var res = resolutions[i.id] || "LOSS";
            if (res === "EXCLUDED" || res === "CONSUMED")
                return;
            var qty = itemQuantities[i.id] !== undefined ? itemQuantities[i.id] : (i.allocations[selectedSite.id] || 0);
            var unitPrice = itemCosts[i.id] || 0;
            var itemTotal = qty * unitPrice;
            if (res === "LOSS")
                totalLoss += itemTotal;
            else if (res === "DISPUTED_INVESTOR")
                totalDisputed += itemTotal;
            else if (res === "SCRAPPED")
                totalScrapped += itemTotal;
        });
        manualItems.forEach(function (m) {
            if (m.resolution === "EXCLUDED" || m.resolution === "CONSUMED")
                return;
            var itemTotal = m.quantity * (m.estimatedUnitCost || 0);
            if (m.resolution === "LOSS")
                totalLoss += itemTotal;
            else if (m.resolution === "DISPUTED_INVESTOR")
                totalDisputed += itemTotal;
            else if (m.resolution === "SCRAPPED")
                totalScrapped += itemTotal;
        });
        // Suma kosztów napraw sprzętu z Detektywa
        suspiciousItems.forEach(function (item) {
            var cost = repairCostOverrides[item.id] !== undefined ? repairCostOverrides[item.id] : (item.repairCost || 0);
            totalRepairs += (Number(cost) || 0);
        });
        // Suma szacunkowych kosztów naprawy uszkodzeń z placu budowy
        siteDamages.forEach(function (dmg) {
            if (dmg.estimatedRepairCost) {
                totalRepairs += (Number(dmg.estimatedRepairCost) || 0);
            }
        });
        // Suma drobnych bieżących wydatków i napraw na budowie (wyłącznie zaakceptowane lub historyczne)
        siteExpenses.forEach(function (exp) {
            if (!exp.approval_status || exp.approval_status === "APPROVED") {
                totalExpenses += (Number(exp.amount) || 0);
            }
        });
        return { totalLoss: totalLoss, totalDisputed: totalDisputed, totalScrapped: totalScrapped, totalRepairs: totalRepairs, totalExpenses: totalExpenses };
    };
    // Zapisywanie częściowego rozliczenia bez akceptacji (SZKIC ROBOCZY / DRAFT)
    var handleSaveDraft = function () { return __awaiter(_this, void 0, void 0, function () {
        var closeoutRef, chosenManager, financials_1, error_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSite || !user)
                        return [2 /*return*/];
                    setIsSavingDraft(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", selectedSite.id);
                    chosenManager = users.find(function (u) { return u.uid === selectedManagerUid; });
                    financials_1 = calculateFinancials();
                    return [4 /*yield*/, (0, firestore_1.setDoc)(closeoutRef, {
                            siteId: selectedSite.id,
                            siteName: selectedSite.name,
                            status: "SZKIC_ROBOCZY",
                            isDraft: true,
                            draftSavedAt: new Date().toISOString(),
                            draftSavedBy: user.uid,
                            draftSavedByName: "".concat(user.firstName, " ").concat(user.lastName),
                            managerUid: (chosenManager === null || chosenManager === void 0 ? void 0 : chosenManager.uid) || selectedManagerUid || "",
                            managerName: chosenManager ? "".concat(chosenManager.firstName, " ").concat(chosenManager.lastName) : "",
                            managerEmail: (chosenManager === null || chosenManager === void 0 ? void 0 : chosenManager.email) || "",
                            generalNotes: generalNotes.trim(),
                            resolutions: resolutions,
                            itemQuantities: itemQuantities,
                            itemCosts: itemCosts,
                            itemNotes: itemNotes,
                            manualItems: manualItems,
                            siteExpenses: siteExpenses,
                            siteDamages: siteDamages,
                            repairCostOverrides: repairCostOverrides,
                            financialSummary: {
                                totalLossCost: financials_1.totalLoss,
                                totalDisputedCost: financials_1.totalDisputed,
                                totalScrappedCost: financials_1.totalScrapped,
                                totalRepairsCost: financials_1.totalRepairs,
                                totalExpensesCost: financials_1.totalExpenses
                            }
                        }, { merge: true })];
                case 2:
                    _a.sent();
                    setDraftInfo({
                        savedAt: new Date().toISOString(),
                        savedByName: "".concat(user.firstName, " ").concat(user.lastName)
                    });
                    alert("💾 Szkic roboczy rozliczenia został pomyślnie zapisany!\n\nTwoje decyzje, notatki, zmienione ilości oraz wyceny zostały zachowane. Możesz bezpiecznie wyjść lub kontynuować później.");
                    return [3 /*break*/, 5];
                case 3:
                    error_4 = _a.sent();
                    console.error("Błąd zapisu szkicu roboczego:", error_4);
                    alert("Błąd podczas zapisywania szkicu: " + error_4);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSavingDraft(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleInitiateCloseout = function () { return __awaiter(_this, void 0, void 0, function () {
        var closeoutRef, chosenManager, allItems, debtsList_1, excludedItems_1, financials_2, detectivePayload, response, result, e_2, error_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSite || !user)
                        return [2 /*return*/];
                    if (!selectedManagerUid)
                        return [2 /*return*/, alert("Wybierz kierownika budowy odpowiedzialnego za rozliczenie!")];
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 9, 10, 11]);
                    closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", selectedSite.id);
                    chosenManager = users.find(function (u) { return u.uid === selectedManagerUid; });
                    allItems = __spreadArray(__spreadArray(__spreadArray([], toolsItems, true), scaffoldingItems, true), otherItems, true);
                    debtsList_1 = [];
                    excludedItems_1 = [];
                    allItems.forEach(function (i) {
                        var res = resolutions[i.id] || "LOSS";
                        var qty = itemQuantities[i.id] !== undefined ? itemQuantities[i.id] : (i.allocations[selectedSite.id] || 0);
                        var unitPrice = itemCosts[i.id] || 0;
                        var note = itemNotes[i.id] || "";
                        if (res === "EXCLUDED") {
                            excludedItems_1.push({
                                id: i.id,
                                name: i.name,
                                inventoryNumber: i.inventoryNumber || "-",
                                quantity: qty,
                                unit: i.unit || "szt.",
                                reason: note || "Wykluczone z raportu przez audytora"
                            });
                        }
                        else {
                            debtsList_1.push({
                                id: i.id,
                                name: i.name,
                                type: i.type,
                                inventoryNumber: i.inventoryNumber || "-",
                                quantity: qty,
                                unit: i.unit || "szt.",
                                resolution: res,
                                notes: note,
                                estimatedUnitCost: unitPrice,
                                estimatedTotalCost: qty * unitPrice,
                                isManualEntry: false
                            });
                        }
                    });
                    // Dołączenie pozycji ręcznych ("z głowy")
                    manualItems.forEach(function (m) {
                        if (m.resolution === "EXCLUDED") {
                            excludedItems_1.push({
                                id: m.id,
                                name: m.name,
                                inventoryNumber: m.inventoryNumber,
                                quantity: m.quantity,
                                unit: m.unit,
                                reason: m.notes || "Wykluczone"
                            });
                        }
                        else {
                            debtsList_1.push({
                                id: m.id,
                                name: m.name,
                                type: "MANUAL",
                                inventoryNumber: m.inventoryNumber,
                                quantity: m.quantity,
                                unit: m.unit,
                                resolution: m.resolution,
                                notes: m.notes,
                                estimatedUnitCost: m.estimatedUnitCost || 0,
                                estimatedTotalCost: m.quantity * (m.estimatedUnitCost || 0),
                                isManualEntry: true
                            });
                        }
                    });
                    financials_2 = calculateFinancials();
                    detectivePayload = suspiciousItems.map(function (i) { return ({
                        id: i.id,
                        name: i.name,
                        inventoryNumber: i.inventoryNumber || "-",
                        failureDescription: i.failureDescription,
                        repairCost: repairCostOverrides[i.id] !== undefined ? repairCostOverrides[i.id] : (i.repairCost || 0),
                        isRepaired: i.isRepaired || i.status === "sprawne",
                        status: i.status
                    }); });
                    // Utwórz formalne rozliczenie oczekujące na kierownika
                    return [4 /*yield*/, (0, firestore_1.setDoc)(closeoutRef, {
                            siteId: selectedSite.id,
                            siteName: selectedSite.name,
                            status: "OCZEKUJE_NA_KIEROWNIKA",
                            isDraft: false,
                            initiatedBy: user.uid,
                            initiatedByName: "".concat(user.firstName, " ").concat(user.lastName),
                            initiatedAt: new Date().toISOString(),
                            managerUid: (chosenManager === null || chosenManager === void 0 ? void 0 : chosenManager.uid) || "",
                            managerName: chosenManager ? "".concat(chosenManager.firstName, " ").concat(chosenManager.lastName) : "Brak",
                            managerEmail: (chosenManager === null || chosenManager === void 0 ? void 0 : chosenManager.email) || "",
                            generalNotes: generalNotes.trim(),
                            financialSummary: {
                                totalLossCost: financials_2.totalLoss,
                                totalDisputedCost: financials_2.totalDisputed,
                                totalScrappedCost: financials_2.totalScrapped,
                                totalRepairsCost: financials_2.totalRepairs,
                                totalExpensesCost: financials_2.totalExpenses
                            },
                            debtsList: debtsList_1,
                            excludedItems: excludedItems_1,
                            siteDamagesList: siteDamages,
                            siteExpensesList: siteExpenses.filter(function (e) { return e.approval_status !== "REJECTED"; }),
                            claimsList: siteClaims,
                            detectiveList: detectivePayload,
                            managerSignedAt: null,
                            directorSignedAt: null
                        })];
                case 2:
                    // Utwórz formalne rozliczenie oczekujące na kierownika
                    _a.sent();
                    // Blokuj budowę
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "sites", selectedSite.id), { status: "W_TRAKCIE_ROZLICZENIA" })];
                case 3:
                    // Blokuj budowę
                    _a.sent();
                    _a.label = 4;
                case 4:
                    _a.trys.push([4, 7, , 8]);
                    return [4 /*yield*/, fetch("/api/closeout-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "CLOSEOUT_INITIATED",
                                siteName: selectedSite.name,
                                managerName: chosenManager ? "".concat(chosenManager.firstName, " ").concat(chosenManager.lastName) : "Brak",
                                managerEmail: (chosenManager === null || chosenManager === void 0 ? void 0 : chosenManager.email) || "",
                                warehousemanName: "".concat(user.firstName, " ").concat(user.lastName),
                                debtsList: debtsList_1,
                                detectiveList: detectivePayload,
                                siteDamagesList: siteDamages,
                                siteExpensesList: siteExpenses,
                                generalNotes: generalNotes.trim(),
                                financialSummary: {
                                    totalLossCost: financials_2.totalLoss,
                                    totalDisputedCost: financials_2.totalDisputed,
                                    totalScrappedCost: financials_2.totalScrapped,
                                    totalRepairsCost: financials_2.totalRepairs,
                                    totalExpensesCost: financials_2.totalExpenses
                                }
                            })
                        })];
                case 5:
                    response = _a.sent();
                    return [4 /*yield*/, response.json()];
                case 6:
                    result = _a.sent();
                    if (!response.ok || !result.success) {
                        console.error("Błąd API mailera:", result);
                        alert("\u26A0\uFE0F ROZLICZENIE ZAPISANE, ALE B\u0141\u0104D WYSY\u0141KI E-MAILA!\n\nPow\u00F3d b\u0142\u0119du serwera: ".concat(result.error || "Nieznany błąd poczty"));
                    }
                    else {
                        alert("✅ Audyt utworzony pomyślnie! E-mail ze szczegółowym raportem i wyceną wysłany do Kierownika i Dyrekcji.");
                    }
                    return [3 /*break*/, 8];
                case 7:
                    e_2 = _a.sent();
                    console.error("Krytyczny błąd mailera:", e_2);
                    alert("⚠️ Rozliczenie zostało zapisane w bazie, ale wystąpił błąd komunikacji z serwerem poczty.");
                    return [3 /*break*/, 8];
                case 8:
                    setSelectedSite(null);
                    fetchSitesAndUsers();
                    return [3 /*break*/, 11];
                case 9:
                    error_5 = _a.sent();
                    alert("Błąd inicjowania: " + error_5);
                    return [3 /*break*/, 11];
                case 10:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    if (loading)
        return <div className="p-10 text-center animate-pulse">Ładowanie modułu audytów...</div>;
    var financials = calculateFinancials();
    // Pomocniczy komponent wiersza pozycji audytu
    var renderItemRow = function (item) {
        var currentRes = resolutions[item.id] || "LOSS";
        var currentQty = itemQuantities[item.id] !== undefined ? itemQuantities[item.id] : (selectedSite ? item.allocations[selectedSite.id] || 0 : 0);
        var currentNote = itemNotes[item.id] || "";
        var currentCost = itemCosts[item.id] || 0;
        var isExcluded = currentRes === "EXCLUDED";
        return (<div key={item.id} className={"p-4 border rounded-2xl shadow-sm transition space-y-3 ".concat(isExcluded ? 'bg-slate-100/60 border-slate-200 opacity-60' : 'bg-white border-slate-200 hover:border-slate-300')}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                        <p className={"font-bold text-sm ".concat(isExcluded ? 'line-through text-slate-500' : 'text-slate-800')}>
                            {item.name}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        {/* WYBÓR DECYZJI / STATUSU DYSPOZYCJI */}
                        <select value={currentRes} onChange={function (e) {
            var _a;
            return setResolutions(__assign(__assign({}, resolutions), (_a = {}, _a[item.id] = e.target.value, _a)));
        }} className={"p-1.5 text-xs font-bold border rounded-xl outline-none cursor-pointer ".concat(currentRes === "LOSS" ? "bg-red-50 text-red-700 border-red-200" :
                currentRes === "DISPUTED_INVESTOR" ? "bg-amber-50 text-amber-800 border-amber-300 font-extrabold" :
                    currentRes === "SCRAPPED" ? "bg-slate-200 text-slate-800 border-slate-300" :
                        currentRes === "CONSUMED" ? "bg-blue-50 text-blue-700 border-blue-200" :
                            "bg-slate-200 text-slate-600 border-slate-300")}>
                            <option value="LOSS">❌ Strata / Dług</option>
                            <option value="DISPUTED_INVESTOR">🚧 Pozostawiono u Inwestora / Spór</option>
                            <option value="SCRAPPED">♻️ Złomowanie / Do wyrzucenia</option>
                            <option value="CONSUMED">🧼 Zużycie normalne</option>
                            <option value="EXCLUDED">🗑️ Wyklucz z raportu</option>
                        </select>

                        {/* EDYCJA ILOŚCI */}
                        <div className="flex items-center gap-1 bg-slate-50 border rounded-lg px-2 py-1">
                            <span className="text-[10px] font-bold text-slate-400">Ilość:</span>
                            <input type="number" min="0" value={currentQty} onChange={function (e) {
            var _a;
            return setItemQuantities(__assign(__assign({}, itemQuantities), (_a = {}, _a[item.id] = Math.max(0, parseInt(e.target.value) || 0), _a)));
        }} className="w-12 text-xs font-bold text-slate-800 text-center outline-none bg-transparent"/>
                            <span className="text-[10px] text-slate-400">{item.unit || "szt."}</span>
                        </div>

                        {/* SZACUNKOWY KOSZT JEDNOSTKOWY PLN */}
                        <div className="flex items-center gap-1 bg-slate-50 border rounded-lg px-2 py-1">
                            <span className="text-[10px] font-bold text-slate-400">Cena:</span>
                            <input type="number" min="0" placeholder="0" value={currentCost || ""} onChange={function (e) {
            var _a;
            return setItemCosts(__assign(__assign({}, itemCosts), (_a = {}, _a[item.id] = Math.max(0, parseInt(e.target.value) || 0), _a)));
        }} className="w-14 text-xs font-bold text-slate-800 text-center outline-none bg-transparent"/>
                            <span className="text-[10px] text-slate-400">zł</span>
                        </div>

                        {currentCost > 0 && currentQty > 0 && (<span className="text-xs font-black text-slate-600 whitespace-nowrap pl-1">
                                = {currentCost * currentQty} zł
                            </span>)}
                    </div>
                </div>

                {/* NOTATKA AUDYTORA DO POZYCJI (np. powód utylizacji, spór z inwestorem) */}
                <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <span className="text-xs text-slate-400">💬</span>
                    <input type="text" placeholder={currentRes === "DISPUTED_INVESTOR" ? "Opisz sytuację: np. Ogrodzenie zablokowane na budowie, toczą się rozmowy z inwestorem..." :
                currentRes === "SCRAPPED" ? "Powód złomowania: np. Brak części do naprawy, łata wygięta, niezdatna do użytku..." :
                    currentRes === "EXCLUDED" ? "Powód wykluczenia: np. Sprzęt odnaleziony na magazynie centralnym..." :
                        "Notatka / uwagi audytora do tej pozycji..."} value={currentNote} onChange={function (e) {
            var _a;
            return setItemNotes(__assign(__assign({}, itemNotes), (_a = {}, _a[item.id] = e.target.value, _a)));
        }} className="w-full text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2 outline-none focus:bg-white focus:border-blue-400 transition"/>
                </div>
            </div>);
    };
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in font-sans space-y-6">
            {/* PRZEŁĄCZNIK TRYBU: AUDYT / ARCHIWUM */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">Rozliczenia Projektów</h1>
                    <p className="text-slate-500 text-sm mt-0.5">Audyty końcowe budów, obsługa braków, wycena strat i archiwum.</p>
                </div>
                <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-sm">
                    <button onClick={function () { return setViewMode("ACTIVE_AUDITS"); }} className={"px-5 py-2.5 rounded-xl font-bold text-xs uppercase transition ".concat(viewMode === "ACTIVE_AUDITS" ? "bg-slate-900 text-white shadow" : "text-slate-600 hover:text-slate-900")}>
                        🔨 Aktywne Audyty Budów
                    </button>
                    <button onClick={function () { setViewMode("ARCHIVE"); fetchArchive(); }} className={"px-5 py-2.5 rounded-xl font-bold text-xs uppercase transition ".concat(viewMode === "ARCHIVE" ? "bg-blue-600 text-white shadow" : "text-slate-600 hover:text-slate-900")}>
                        📜 Historia i Archiwum Zamknięć
                    </button>
                </div>
            </div>

            {/* WIDOK ARCHIWUM I HISTORII ZAMKNIĘĆ */}
            {viewMode === "ARCHIVE" ? (<div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6 space-y-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <h2 className="text-xl font-black text-slate-800">Archiwum Rozliczonych Budów</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Wszystkie formalnie zamknięte i podpisane projekty w systemie PESAM.</p>
                        </div>
                        <div className="relative w-full sm:w-72">
                            <span className="absolute inset-y-0 left-3 flex items-center text-slate-400">🔍</span>
                            <input type="text" placeholder="Szukaj budowy lub kierownika..." value={archiveSearch} onChange={function (e) { return setArchiveSearch(e.target.value); }} className="w-full pl-9 pr-4 py-2 border rounded-xl text-xs font-bold outline-none focus:border-blue-500"/>
                        </div>
                    </div>

                    {archiveLoading ? (<div className="p-12 text-center text-slate-400 animate-pulse">Wczytywanie archiwum zamknięć...</div>) : archivedCloseouts.length === 0 ? (<div className="p-16 text-center text-slate-400 border-2 border-dashed rounded-2xl">
                            <span className="text-4xl mb-2 block">📁</span>
                            Brak zarchiwizowanych rozliczeń budów.
                        </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {archivedCloseouts
                    .filter(function (c) { var _a, _b; return !archiveSearch || ((_a = c.siteName) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(archiveSearch.toLowerCase())) || ((_b = c.managerName) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(archiveSearch.toLowerCase())); })
                    .map(function (c) {
                    var _a, _b;
                    return (<div key={c.id} onClick={function () { return setSelectedArchived(c); }} className="p-5 border border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/20 rounded-2xl cursor-pointer transition shadow-sm space-y-3">
                                        <div className="flex justify-between items-start">
                                            <h3 className="font-black text-slate-800 text-base">{c.siteName}</h3>
                                            <span className="bg-green-100 text-green-800 text-[10px] font-black px-2 py-0.5 rounded-md uppercase">ROZLICZONA</span>
                                        </div>
                                        <div className="text-xs text-slate-500 space-y-1">
                                            <p>👤 Kierownik: <b>{c.managerName || "Brak"}</b></p>
                                            <p>✍️ Zamknął Dyrektor: <b>{c.directorName || "Dyrekcja"}</b></p>
                                            <p>📅 Data: {c.directorSignedAt ? new Date(c.directorSignedAt).toLocaleDateString("pl-PL") : "-"}</p>
                                        </div>
                                        <div className="pt-2 border-t flex justify-between text-xs font-bold text-slate-700">
                                            <span>Pozycje ubytków: {((_a = c.debtsList) === null || _a === void 0 ? void 0 : _a.length) || 0}</span>
                                            {((_b = c.financialSummary) === null || _b === void 0 ? void 0 : _b.totalLossCost) ? (<span className="text-red-600 font-black">Straty: {c.financialSummary.totalLossCost} zł</span>) : null}
                                        </div>
                                    </div>);
                })}
                        </div>)}

                    {/* MODAL PODGLĄDU SZCZEGÓŁÓW ZARCHIWIZOWANEJ BUDOWY */}
                    {selectedArchived && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                            <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-fade-in max-h-[90vh] overflow-y-auto space-y-6">
                                <div className="flex justify-between items-center border-b pb-4">
                                    <div>
                                        <span className="bg-green-100 text-green-800 text-[10px] font-black px-2.5 py-0.5 rounded uppercase">Archiwum Raportu</span>
                                        <h2 className="text-2xl font-black text-slate-900 mt-1">{selectedArchived.siteName}</h2>
                                    </div>
                                    <button onClick={function () { return setSelectedArchived(null); }} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-500">&times;</button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border text-xs">
                                    <div><p className="text-slate-400 font-bold uppercase text-[9px]">Kierownik:</p><p className="font-bold text-slate-800">{selectedArchived.managerName}</p></div>
                                    <div><p className="text-slate-400 font-bold uppercase text-[9px]">Zainicjował:</p><p className="font-bold text-slate-800">{selectedArchived.initiatedByName}</p></div>
                                    <div><p className="text-slate-400 font-bold uppercase text-[9px]">Autoryzował:</p><p className="font-bold text-slate-800">{selectedArchived.directorName || "Dyrektor"}</p></div>
                                    <div><p className="text-slate-400 font-bold uppercase text-[9px]">Data Zamknięcia:</p><p className="font-bold text-slate-800">{selectedArchived.directorSignedAt ? new Date(selectedArchived.directorSignedAt).toLocaleDateString("pl-PL") : "-"}</p></div>
                                </div>

                                {selectedArchived.generalNotes && (<div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-900">
                                        <b>Uwagi audytora (magazyn):</b> {selectedArchived.generalNotes}
                                    </div>)}

                                {selectedArchived.managerNotes && (<div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900">
                                        <b>✍️ Oświadczenie / Uwagi Kierownika Budowy ({selectedArchived.managerName}):</b> {selectedArchived.managerNotes}
                                    </div>)}

                                {selectedArchived.financialSummary && (<div className="p-4 bg-slate-100 border border-slate-200 rounded-2xl flex flex-wrap justify-between gap-3 text-xs">
                                        <div><span className="text-slate-500 font-bold uppercase text-[9px] block">Straty:</span><b className="text-red-600">{selectedArchived.financialSummary.totalLossCost || 0} zł</b></div>
                                        <div><span className="text-slate-500 font-bold uppercase text-[9px] block">U Inwestora:</span><b className="text-amber-700">{selectedArchived.financialSummary.totalDisputedCost || 0} zł</b></div>
                                        <div><span className="text-slate-500 font-bold uppercase text-[9px] block">Złomowane:</span><b className="text-slate-700">{selectedArchived.financialSummary.totalScrappedCost || 0} zł</b></div>
                                        {selectedArchived.financialSummary.totalRepairsCost ? (<div><span className="text-slate-500 font-bold uppercase text-[9px] block">Naprawy sprzętu:</span><b className="text-blue-700">{selectedArchived.financialSummary.totalRepairsCost} zł</b></div>) : null}
                                        {selectedArchived.financialSummary.totalExpensesCost ? (<div><span className="text-slate-500 font-bold uppercase text-[9px] block">Drobne wydatki:</span><b className="text-emerald-700">{selectedArchived.financialSummary.totalExpensesCost} zł</b></div>) : null}
                                    </div>)}

                                {selectedArchived.siteExpensesList && selectedArchived.siteExpensesList.length > 0 && (<div className="space-y-2">
                                        <h4 className="font-black text-xs uppercase tracking-wider text-emerald-800">Drobne wydatki budowy ({selectedArchived.siteExpensesList.length}):</h4>
                                        <div className="space-y-1.5">
                                            {selectedArchived.siteExpensesList.map(function (exp, idx) { return (<div key={idx} className="p-2.5 bg-emerald-50/50 border border-emerald-200 rounded-xl flex justify-between items-center text-xs">
                                                    <div>
                                                        <b>{exp.title}</b> <span className="text-[9px] text-slate-500">({exp.date || "-"})</span>
                                                        {exp.notes && <p className="text-[10px] text-slate-500 italic">💬 {exp.notes}</p>}
                                                    </div>
                                                    <b className="text-emerald-700">{exp.amount} zł</b>
                                                </div>); })}
                                        </div>
                                    </div>)}

                                {selectedArchived.detectiveList && selectedArchived.detectiveList.length > 0 && (<div className="space-y-2">
                                        <h4 className="font-black text-xs uppercase tracking-wider text-orange-800">Ujawnione usterki i naprawy po zwrocie ({selectedArchived.detectiveList.length}):</h4>
                                        <div className="space-y-1.5">
                                            {selectedArchived.detectiveList.map(function (det, idx) { return (<div key={idx} className="p-2.5 bg-orange-50/50 border border-orange-200 rounded-xl text-xs space-y-1">
                                                    <div className="flex justify-between items-center">
                                                        <b>{det.name}</b>
                                                        <span className={"text-[9px] font-black uppercase px-2 py-0.5 rounded ".concat(det.isRepaired || det.status === 'sprawne' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800')}>
                                                            {det.isRepaired || det.status === 'sprawne' ? 'Naprawione' : 'Uszkodzone'}
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-slate-600">{det.failureDescription}</p>
                                                    {det.repairCost ? <p className="text-[11px] font-bold text-blue-700">Koszt naprawy: {det.repairCost} zł</p> : null}
                                                </div>); })}
                                        </div>
                                    </div>)}

                                <div className="space-y-3">
                                    <h4 className="font-black text-xs uppercase tracking-wider text-slate-600">Rozliczone pozycje ({((_a = selectedArchived.debtsList) === null || _a === void 0 ? void 0 : _a.length) || 0}):</h4>
                                    <div className="space-y-2">
                                        {(selectedArchived.debtsList || []).map(function (item, idx) { return (<div key={idx} className="p-3 bg-slate-50 border rounded-xl flex justify-between items-center text-xs">
                                                <div>
                                                    <p className="font-bold text-slate-800">{item.name}</p>
                                                    <p className="text-[10px] text-slate-400 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                                                    {item.notes && <p className="text-[11px] text-amber-700 italic mt-0.5">💬 {item.notes}</p>}
                                                </div>
                                                <div className="text-right">
                                                    <span className={"px-2 py-0.5 rounded font-black text-[10px] uppercase ".concat(item.resolution === "DISPUTED_INVESTOR" ? "bg-amber-100 text-amber-800" :
                        item.resolution === "SCRAPPED" ? "bg-slate-200 text-slate-700" :
                            item.resolution === "CONSUMED" ? "bg-blue-100 text-blue-800" :
                                "bg-red-100 text-red-700")}>
                                                        {item.resolution === "DISPUTED_INVESTOR" ? "U Inwestora" : item.resolution === "SCRAPPED" ? "Złomowane" : item.resolution === "CONSUMED" ? "Zużycie" : "Strata"}
                                                    </span>
                                                    <p className="font-bold text-slate-800 mt-1">{item.quantity} {item.unit || "szt."}</p>
                                                </div>
                                            </div>); })}
                                    </div>
                                </div>

                                <div className="pt-4 border-t flex justify-end">
                                    <button onClick={function () { return setIsArchivePrintOpen(true); }} className="bg-indigo-600 hover:bg-indigo-500 text-white font-black px-6 py-2.5 rounded-xl text-xs uppercase shadow transition flex items-center gap-2 cursor-pointer">
                                        <span>👁️</span> Podgląd / Drukuj Raport (PDF)
                                    </button>
                                </div>
                            </div>
                        </div>)}
                </div>) : (
        /* WIDOK AKTYWNYCH AUDYTÓW */
        <div className="flex flex-col md:flex-row gap-6">
                    {/* LEWA KOLUMNA: LISTA AKTYWNYCH BUDÓW */}
                    <div className="w-full md:w-1/3 space-y-3">
                        <div className="bg-slate-900 text-white p-4 rounded-xl shadow-md">
                            <h3 className="font-black text-xs uppercase tracking-wider">Rozpocznij nowy audyt</h3>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl p-3 h-[60vh] overflow-y-auto space-y-2 shadow-sm">
                            {sites.length === 0 ? <p className="text-slate-400 text-xs p-4 text-center">Brak aktywnych budów.</p> : sites.map(function (site) { return (<button key={site.id} onClick={function () { return runAudit(site); }} className={"w-full text-left p-4 rounded-lg border transition ".concat((selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.id) === site.id ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-white border-slate-100 hover:border-blue-200 hover:bg-slate-50')}>
                                    <p className={"font-bold text-sm ".concat((selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.id) === site.id ? 'text-white' : 'text-slate-800')}>{site.name}</p>
                                    <p className={"text-[10px] uppercase mt-1 font-semibold ".concat((selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.id) === site.id ? 'text-blue-200' : 'text-slate-500')}>📍 {site.location || "Brak lokalizacji"}</p>
                                </button>); })}
                        </div>
                    </div>

                    {/* PRAWA KOLUMNA: PANEL AUDYTORA DLA WYBRANEJ BUDOWY */}
                    <div className="w-full md:w-2/3">
                        {!selectedSite ? (<div className="h-full flex flex-col items-center justify-center bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-12 text-slate-400">
                                <span className="text-5xl mb-4">📊</span>
                                <p className="font-black text-slate-700 text-center">Wybierz budowę z listy po lewej stronie, aby otworzyć system audytora.</p>
                            </div>) : auditLoading ? (<div className="h-full flex flex-col items-center justify-center bg-white border border-slate-200 rounded-2xl p-12 animate-pulse text-slate-500">
                                <span className="text-3xl animate-spin mb-3">⚙️</span>
                                Pobieranie i szczegółowa analiza ubytków projektu...
                            </div>) : (<div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col max-h-[88vh]">

                                {/* NAGŁÓWEK SZKICU */}
                                <div className="p-6 bg-slate-900 border-b border-slate-800 flex justify-between items-center text-white">
                                    <div>
                                        <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Generowanie szkicu rozliczenia</p>
                                        <h2 className="text-xl font-black">{selectedSite.name}</h2>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={handleSaveDraft} disabled={isSavingDraft} className="bg-blue-600 hover:bg-blue-700 text-white font-black px-3.5 py-1.5 rounded-lg text-xs uppercase shadow transition flex items-center gap-1.5 disabled:opacity-50" title="Zapisz aktualny stan i notatki w bazie bez wysyłania do kierownika">
                                            {isSavingDraft ? "Zapisuję..." : "💾 Zapisz szkic roboczy"}
                                        </button>
                                        <button onClick={handleOpenSmartManualModal} className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-3.5 py-1.5 rounded-lg text-xs uppercase shadow transition flex items-center gap-1.5" title="Dodaj wpis z głowy dla bieżącej zakładki">
                                            <span>➕</span>
                                            {activeTab === "EXPENSES" ? "Dopisz wydatek z ręki" : activeTab === "DAMAGES" ? "Dopisz uszkodzenie z ręki" : "Dopisz z ręki"}
                                        </button>
                                        <button onClick={handleOpenAIEstimateModal} disabled={isEstimatingCosts} className="bg-indigo-600 hover:bg-indigo-700 text-white font-black px-3.5 py-1.5 rounded-lg text-xs uppercase shadow transition flex items-center gap-1.5 disabled:opacity-50">
                                            {isEstimatingCosts ? "⏳ Wyceniam AI..." : "✨ Wycena Kosztów AI"}
                                        </button>
                                    </div>
                                </div>

                                {/* BANER ZAPISANEGO SZKICU */}
                                {draftInfo && (<div className="bg-emerald-900 text-emerald-100 px-6 py-2 border-b border-emerald-800 flex justify-between items-center text-xs">
                                        <span className="flex items-center gap-2">
                                            <span>💾</span>
                                            <span>Wczytano zapisany szkic roboczy (ostatni zapis: <b>{new Date(draftInfo.savedAt).toLocaleString("pl-PL")}</b> przez <b>{draftInfo.savedByName}</b>)</span>
                                        </span>
                                        <span className="bg-emerald-800 text-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded uppercase">
                                            SZKIC AKTYWNY
                                        </span>
                                    </div>)}

                                {/* PASEK BILANSU FINANSOWEGO NA ŻYWO DLA SZEFA */}
                                <div className="bg-slate-800 text-white px-6 py-2.5 flex flex-wrap justify-between items-center text-xs border-b border-slate-700 gap-2">
                                    <span className="font-black text-slate-300 uppercase tracking-wide">Podsumowanie finansowe:</span>
                                    <div className="flex flex-wrap gap-4 font-bold">
                                        <span className="text-red-400">❌ Straty: <b>{financials.totalLoss} zł</b></span>
                                        <span className="text-amber-400">🚧 U Inwestora: <b>{financials.totalDisputed} zł</b></span>
                                        <span className="text-slate-400">♻️ Do Złomowania: <b>{financials.totalScrapped} zł</b></span>
                                        <span className="text-blue-400">🔧 Naprawy sprzętu: <b>{financials.totalRepairs} zł</b></span>
                                        <span className="text-emerald-400">💰 Drobne wydatki: <b>{financials.totalExpenses} zł</b></span>
                                    </div>
                                </div>

                                {/* ZAKŁADKI KATEGORII */}
                                <div className="bg-slate-100 p-2.5 border-b border-slate-200 flex flex-wrap gap-2">
                                    <button onClick={function () { return setActiveTab("TOOLS"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "TOOLS" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        🛠️ Narzędzia <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "TOOLS" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{toolsItems.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("SCAFFOLDING"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "SCAFFOLDING" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        🏗️ Rusztowania <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "SCAFFOLDING" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{scaffoldingItems.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("OTHER"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "OTHER" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        ⚙️ Osprzęt i Inne <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "OTHER" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{otherItems.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("DAMAGES"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "DAMAGES" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        💥 Uszkodzenia Budowy <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "DAMAGES" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{siteDamages.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("EXPENSES"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "EXPENSES" ? "bg-emerald-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        💰 Drobne Wydatki <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "EXPENSES" ? "bg-white text-emerald-700" : "bg-emerald-100 text-emerald-800")}>{siteExpenses.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("MANUAL"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "MANUAL" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        ✍️ Wpisy Ręczne <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "MANUAL" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{manualItems.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("CLAIMS"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "CLAIMS" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        ⚖️ Sąd PESAM <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "CLAIMS" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{siteClaims.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("DETECTIVE"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "DETECTIVE" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        🕵️ Detektyw & Naprawy <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "DETECTIVE" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{suspiciousItems.length}</span>
                                    </button>
                                    <button onClick={function () { return setActiveTab("HISTORY"); }} className={"px-3.5 py-2 text-xs font-black rounded-lg transition-all flex items-center gap-2 ".concat(activeTab === "HISTORY" ? "bg-blue-600 text-white shadow" : "bg-white hover:bg-slate-50 text-slate-700 border")}>
                                        📋 Protokoły <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(activeTab === "HISTORY" ? "bg-white text-blue-600" : "bg-slate-100 text-slate-600")}>{siteProtocols.length}</span>
                                    </button>
                                </div>

                                {/* ZAWARTOŚĆ ZAKŁADEK */}
                                <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-4">
                                    {activeTab === "TOOLS" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2 flex justify-between items-center">
                                                <h4 className="font-black text-sm text-slate-800">Narzędzia unikalne (UNIQUE) aktualnie na budowie:</h4>
                                                <span className="text-xs text-slate-400">Możesz zmienić decyzję, edytować ilość, cenę lub dodać notatkę</span>
                                            </div>
                                            {toolsItems.length === 0 ? (<div className="p-6 bg-green-50 text-green-800 border border-green-200 rounded-xl font-bold flex items-center gap-2 text-sm"><span>✅</span> Brak zalegających narzędzi na placu budowy.</div>) : (<div className="space-y-2.5">
                                                    {toolsItems.map(function (item) { return renderItemRow(item); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "SCAFFOLDING" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2 flex justify-between items-center">
                                                <h4 className="font-black text-sm text-slate-800">Elementy masowe (BULK) rusztowań / szalunków / ogrodzeń:</h4>
                                                <span className="text-xs text-slate-400">Wybierz np. &quot;Pozostawiono u Inwestora&quot; dla ogrodzenia</span>
                                            </div>
                                            {scaffoldingItems.length === 0 ? (<div className="p-6 bg-green-50 text-green-800 border border-green-200 rounded-xl font-bold flex items-center gap-2 text-sm"><span>✅</span> Brak zalegających rusztowań/szalunków.</div>) : (<div className="space-y-2.5">
                                                    {scaffoldingItems.map(function (item) { return renderItemRow(item); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "OTHER" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2 flex justify-between items-center">
                                                <h4 className="font-black text-sm text-slate-800">Zaległe brakujące elementy, osprzęt oraz wpisy z palca:</h4>
                                                <span className="text-xs text-slate-400">np. Łata do niwelatora &rarr; Złomowanie / Do wyrzucenia z notatką</span>
                                            </div>
                                            {otherItems.length === 0 ? (<div className="p-6 bg-green-50 text-green-800 border border-green-200 rounded-xl font-bold flex items-center gap-2 text-sm"><span>✅</span> Brak zaległego osprzętu czy ubytków.</div>) : (<div className="space-y-2.5">
                                                    {otherItems.map(function (item) { return renderItemRow(item); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "DAMAGES" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                                <div>
                                                    <h4 className="font-black text-sm text-slate-800">Uszkodzenia zarejestrowane na budowie w trakcie prac:</h4>
                                                    <span className="text-xs text-slate-500">Zgłoszenia z budowy oraz uszkodzenia dopisane przez audytora z ręki</span>
                                                </div>
                                                <button onClick={function () { return setIsAddDamageModalOpen(true); }} className="bg-orange-600 hover:bg-orange-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs uppercase shadow transition flex items-center gap-1">
                                                    ➕ Zgłoś uszkodzenie z ręki
                                                </button>
                                            </div>
                                            {siteDamages.length === 0 ? (<div className="p-8 text-center bg-white border border-dashed rounded-xl text-slate-400 text-sm">
                                                    Brak zarejestrowanych uszkodzeń dla tej budowy. Kliknij przycisk powyżej, aby dopisać uszkodzenie z głowy.
                                                </div>) : (<div className="space-y-2.5">
                                                    {siteDamages.map(function (dmg, idx) { return (<div key={dmg.id || idx} className="p-4 bg-orange-50/80 border border-orange-200 rounded-2xl shadow-sm space-y-2">
                                                            <div className="flex justify-between items-start">
                                                                <div>
                                                                    <div className="flex items-center gap-2">
                                                                        <p className="font-bold text-slate-900 text-sm">{dmg.inventoryName}</p>
                                                                        {dmg.isManual && (<span className="text-[9px] bg-orange-200 text-orange-950 px-2 py-0.5 rounded font-black uppercase">
                                                                                Wpis ręczny
                                                                            </span>)}
                                                                    </div>
                                                                    <p className="text-[10px] text-slate-500 font-mono">Nr Mag: {dmg.inventoryNumber || "-"} • Zgłosił: <b>{dmg.reportedByName || "Kierownik"}</b></p>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="bg-orange-600 text-white font-black text-xs px-2.5 py-1 rounded-lg">
                                                                        {dmg.quantity} {dmg.unit || "szt."}
                                                                    </span>
                                                                    {dmg.isManual && (<button onClick={function () { return handleRemoveDamageItem(dmg.id); }} className="text-red-500 hover:text-red-700 text-xs font-bold p-1" title="Usuń wpis ręczny">
                                                                            🗑️
                                                                        </button>)}
                                                                </div>
                                                            </div>
                                                            <div className="p-3 bg-white border border-orange-200 rounded-xl text-xs text-slate-700 leading-relaxed shadow-inner">
                                                                <b>Opis usterki / awarii:</b> {dmg.description}
                                                            </div>
                                                            <div className="flex items-center justify-between pt-1 border-t border-orange-200/60 text-xs">
                                                                <span className="font-bold text-slate-600">Szacunkowy koszt naprawy / szkody:</span>
                                                                <div className="flex items-center gap-1.5 bg-white border border-orange-300 rounded-lg px-2.5 py-1">
                                                                    <input type="number" min="0" placeholder="0" value={dmg.estimatedRepairCost || ""} onChange={function (e) {
                                var val = Math.max(0, parseInt(e.target.value) || 0);
                                setSiteDamages(function (prev) { return prev.map(function (d) { return d.id === dmg.id ? __assign(__assign({}, d), { estimatedRepairCost: val }) : d; }); });
                            }} className="w-16 text-xs font-black text-slate-800 text-center outline-none bg-transparent"/>
                                                                    <span className="text-[10px] text-slate-400 font-bold">zł</span>
                                                                </div>
                                                            </div>
                                                        </div>); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "EXPENSES" && (<div className="space-y-4">
                                            <div className="border-b pb-2 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                                <div>
                                                    <h4 className="font-black text-sm text-slate-800">Drobne wydatki i naprawy bieżące z placu budowy:</h4>
                                                    <p className="text-xs text-slate-500">Zarejestrowane przez kierowników z budowy oraz dopisane przez audytora z ręki</p>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <div className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-right">
                                                        <span className="text-[10px] uppercase font-bold text-emerald-800 block">Suma wydatków:</span>
                                                        <span className="text-sm font-black text-emerald-900">{financials.totalExpenses} zł</span>
                                                    </div>
                                                    <button onClick={function () { return setIsAddExpenseModalOpen(true); }} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs uppercase shadow transition flex items-center gap-1">
                                                        ➕ Dopisz wydatek z ręki
                                                    </button>
                                                </div>
                                            </div>

                                            {siteExpenses.length === 0 ? (<div className="p-8 text-center bg-white border border-dashed rounded-xl text-slate-400 text-sm">
                                                    Brak zarejestrowanych drobnych wydatków dla tej budowy. Kliknij przycisk powyżej, aby dopisać wydatek z głowy.
                                                </div>) : (<div className="space-y-2.5">
                                                    {siteExpenses.map(function (exp) {
                            var expStatus = exp.approval_status || "APPROVED";
                            var isApproved = expStatus === "APPROVED";
                            return (<div key={exp.id} className={"p-4 bg-white border rounded-2xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ".concat(expStatus === "REJECTED" ? "opacity-60 border-rose-200 bg-rose-50/30" : expStatus === "PENDING_CONSERVATOR" ? "border-amber-300 bg-amber-50/20" : "")}>
                                                            <div className="flex-1">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <p className="font-bold text-slate-800 text-sm">{exp.title}</p>
                                                                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                                        {exp.category || "OGÓLNE"}
                                                                    </span>
                                                                    {expStatus === "PENDING_CONSERVATOR" && (<span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-black">
                                                                            ⏳ Oczekuje na weryfikację konserwatora (nie wliczone jeszcze do sumy)
                                                                        </span>)}
                                                                    {expStatus === "REJECTED" && (<span className="text-[10px] bg-rose-100 text-rose-800 px-2 py-0.5 rounded font-black">
                                                                            ❌ Odrzucone przez konserwatora (nie obciąża kosztu budowy)
                                                                        </span>)}
                                                                    {exp.approval_status === "APPROVED" && (<span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-black">
                                                                            ✅ Zaakceptowane
                                                                        </span>)}
                                                                     {exp.linked_doc_type && (<span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-bold font-mono">
                                                                            {exp.linked_doc_type === 'WZ'
                                        ? "\uD83D\uDD27 Z WZ".concat(exp.linked_doc_no ? ": ".concat(exp.linked_doc_no) : '')
                                        : exp.linked_doc_type === 'FAKTURA'
                                            ? "\uD83E\uDDFE Z Faktury".concat(exp.linked_doc_no ? ": ".concat(exp.linked_doc_no) : '')
                                            : "\uD83E\uDDFE ".concat(exp.linked_doc_type)}
                                                                        </span>)}
                                                                    {exp.isManual && (<span className="text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-black uppercase">
                                                                            Wpis ręczny
                                                                        </span>)}
                                                                </div>
                                                                <p className="text-xs text-slate-500 mt-1">
                                                                    📅 Data: <b>{exp.date || "-"}</b> • Wprowadził: <b>{exp.reportedByName || "Pracownik"}</b>
                                                                </p>
                                                                {exp.notes && <p className="text-xs text-slate-600 italic mt-1 bg-slate-50 p-2 rounded-lg border">💬 {exp.notes}</p>}
                                                            </div>
                                                            <div className="flex items-center gap-3">
                                                                <div className={"flex items-center gap-1.5 border rounded-xl px-3 py-1.5 ".concat(isApproved ? "bg-emerald-50 border-emerald-200" : "bg-slate-100 border-slate-200")}>
                                                                    <span className={"text-[10px] font-bold ".concat(isApproved ? "text-emerald-800" : "text-slate-500")}>Kwota:</span>
                                                                    <input type="number" min="0" value={exp.amount !== undefined ? exp.amount : ""} onChange={function (e) {
                                    var val = Math.max(0, parseInt(e.target.value) || 0);
                                    setSiteExpenses(function (prev) { return prev.map(function (item) { return item.id === exp.id ? __assign(__assign({}, item), { amount: val }) : item; }); });
                                }} className={"w-16 text-xs font-black text-center outline-none bg-transparent ".concat(isApproved ? "text-emerald-900" : "text-slate-500 line-through")}/>
                                                                    <span className={"text-[10px] font-bold ".concat(isApproved ? "text-emerald-700" : "text-slate-500")}>zł</span>
                                                                </div>
                                                                {expStatus === "PENDING_CONSERVATOR" && !exp.isManual && (<div className="flex items-center gap-1.5">
                                                                        <button type="button" onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                                        var nowIso, approverName, numericAmt, e_3;
                                        return __generator(this, function (_a) {
                                            switch (_a.label) {
                                                case 0:
                                                    nowIso = new Date().toISOString();
                                                    approverName = [user === null || user === void 0 ? void 0 : user.firstName, user === null || user === void 0 ? void 0 : user.lastName].filter(Boolean).join(" ") || (user === null || user === void 0 ? void 0 : user.email) || "Audytor";
                                                    numericAmt = Math.max(0, Number(exp.amount) || 0);
                                                    setSiteExpenses(function (prev) {
                                                        return prev.map(function (item) {
                                                            return item.id === exp.id
                                                                ? __assign(__assign({}, item), { approval_status: "APPROVED", amount: numericAmt }) : item;
                                                        });
                                                    });
                                                    _a.label = 1;
                                                case 1:
                                                    _a.trys.push([1, 3, , 4]);
                                                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "site_expenses", exp.id), {
                                                            approval_status: "APPROVED",
                                                            amount: numericAmt,
                                                            approvedAt: nowIso,
                                                            approvedByUid: (user === null || user === void 0 ? void 0 : user.uid) || null,
                                                            approvedByName: approverName,
                                                        })];
                                                case 2:
                                                    _a.sent();
                                                    return [3 /*break*/, 4];
                                                case 3:
                                                    e_3 = _a.sent();
                                                    console.warn("Błąd akceptacji site_expense:", e_3);
                                                    return [3 /*break*/, 4];
                                                case 4: return [2 /*return*/];
                                            }
                                        });
                                    }); }} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-black transition cursor-pointer">
                                                                            ✅ Akceptuj i dopisz
                                                                        </button>
                                                                        <button type="button" onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                                        var nowIso, rejectorName, e_4;
                                        return __generator(this, function (_a) {
                                            switch (_a.label) {
                                                case 0:
                                                    nowIso = new Date().toISOString();
                                                    rejectorName = [user === null || user === void 0 ? void 0 : user.firstName, user === null || user === void 0 ? void 0 : user.lastName].filter(Boolean).join(" ") || (user === null || user === void 0 ? void 0 : user.email) || "Audytor";
                                                    setSiteExpenses(function (prev) {
                                                        return prev.map(function (item) {
                                                            return item.id === exp.id
                                                                ? __assign(__assign({}, item), { approval_status: "REJECTED" }) : item;
                                                        });
                                                    });
                                                    _a.label = 1;
                                                case 1:
                                                    _a.trys.push([1, 3, , 4]);
                                                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "site_expenses", exp.id), {
                                                            approval_status: "REJECTED",
                                                            rejectedAt: nowIso,
                                                            rejectedByUid: (user === null || user === void 0 ? void 0 : user.uid) || null,
                                                            rejectedByName: rejectorName,
                                                        })];
                                                case 2:
                                                    _a.sent();
                                                    return [3 /*break*/, 4];
                                                case 3:
                                                    e_4 = _a.sent();
                                                    console.warn("Błąd odrzucenia site_expense:", e_4);
                                                    return [3 /*break*/, 4];
                                                case 4: return [2 /*return*/];
                                            }
                                        });
                                    }); }} className="rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1.5 text-[11px] font-black transition cursor-pointer">
                                                                            ❌ Odrzuć
                                                                        </button>
                                                                    </div>)}
                                                                {exp.isManual && (<button onClick={function () { return handleRemoveExpenseItem(exp.id); }} className="text-red-500 hover:text-red-700 text-xs font-bold p-1" title="Usuń wydatek">
                                                                        🗑️
                                                                    </button>)}
                                                            </div>
                                                        </div>);
                        })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "MANUAL" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2 flex justify-between items-center">
                                                <h4 className="font-black text-sm text-slate-800">Pozycje dopisane z ręki (&quot;z głowy&quot;):</h4>
                                                <button onClick={function () { return setIsAddManualOpen(true); }} className="bg-emerald-600 text-white font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-emerald-700">
                                                    + Dodaj kolejną pozycję
                                                </button>
                                            </div>
                                            {manualItems.length === 0 ? (<div className="p-8 text-center bg-white border border-dashed rounded-xl text-slate-400 text-sm">
                                                    Nie dopisano jeszcze żadnych pozycji ręcznych. Kliknij przycisk powyżej, aby dopisać rzecz z głowy.
                                                </div>) : (<div className="space-y-2.5">
                                                    {manualItems.map(function (m) { return (<div key={m.id} className="p-4 bg-white border rounded-2xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-bold text-slate-900 text-sm">{m.name}</p>
                                                                    <span className="bg-emerald-100 text-emerald-800 font-black text-[9px] px-2 py-0.5 rounded uppercase">Wpis ręczny</span>
                                                                </div>
                                                                {m.notes && <p className="text-xs text-slate-500 mt-1 italic">💬 {m.notes}</p>}
                                                            </div>
                                                            <div className="flex items-center gap-3">
                                                                <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                                                                    {m.quantity} {m.unit}
                                                                </span>
                                                                <span className="text-xs font-black text-slate-800">
                                                                    {m.estimatedUnitCost * m.quantity} zł
                                                                </span>
                                                                <button onClick={function () { return handleRemoveManualItem(m.id); }} className="text-red-500 hover:text-red-700 font-bold text-sm px-2 py-1">
                                                                    &times;
                                                                </button>
                                                            </div>
                                                        </div>); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "CLAIMS" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2"><h4 className="font-black text-sm text-slate-800">Sprawy prowadzone przez Sąd PESAM (CLS):</h4></div>
                                            {siteClaims.length === 0 ? (<p className="text-sm text-slate-500 italic p-4 text-center">Brak spraw szkodowych przypisanych do tego projektu.</p>) : (<div className="space-y-2">
                                                    {siteClaims.map(function (claim) { return (<div key={claim.id} className="flex justify-between items-center p-3 bg-white border rounded-xl shadow-sm text-sm">
                                                            <span className="font-semibold text-slate-800">{claim.inventoryName}</span>
                                                            <span className={"text-[10px] font-black px-2.5 py-1 rounded uppercase ".concat(claim.status === "ZAMKNIETA" ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-800')}>
                                                                {claim.status} {claim.penaltyAmount ? "\u2014 Kara: ".concat(claim.penaltyAmount, " z\u0142") : ""}
                                                            </span>
                                                        </div>); })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "DETECTIVE" && (<div className="space-y-4">
                                            <div className="border-b pb-2 flex justify-between items-center">
                                                <div>
                                                    <h4 className="font-black text-sm text-slate-800">Ujawnione uszkodzenia i naprawy serwisowe po zwrocie:</h4>
                                                    <p className="text-xs text-slate-500">Sprzęt zwrócony jako uszkodzony, wymagający serwisu lub już naprawiony na koszt firmy</p>
                                                </div>
                                                <div className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-right">
                                                    <span className="text-[10px] uppercase font-bold text-blue-800 block">Suma napraw:</span>
                                                    <span className="text-sm font-black text-blue-900">{financials.totalRepairs} zł</span>
                                                </div>
                                            </div>

                                            {suspiciousItems.length === 0 ? (<div className="p-8 text-center bg-white border border-dashed rounded-xl text-slate-400 text-sm">
                                                    Brak urządzeń ze zgłoszonymi awariami lub naprawami powiązanymi z tą budową.
                                                </div>) : (<div className="space-y-3">
                                                    {suspiciousItems.map(function (item) {
                            var currentRepairCost = repairCostOverrides[item.id] !== undefined ? repairCostOverrides[item.id] : (item.repairCost || 0);
                            var isRepaired = item.isRepaired || item.status === "sprawne";
                            return (<div key={item.id} className="p-4 bg-orange-50/70 border border-orange-200 rounded-2xl shadow-sm text-sm space-y-3">
                                                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                                                    <div>
                                                                        <div className="flex items-center gap-2">
                                                                            <p className="font-bold text-slate-900 text-base">{item.name}</p>
                                                                            <span className={"text-[10px] font-black px-2.5 py-0.5 rounded-lg uppercase ".concat(isRepaired
                                    ? "bg-green-100 text-green-800 border border-green-200"
                                    : "bg-red-100 text-red-800 border border-red-200")}>
                                                                                {isRepaired ? "✅ Naprawione w serwisie" : "\u26A0\uFE0F W bazie: ".concat(item.status)}
                                                                            </span>
                                                                        </div>
                                                                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                                                            Nr Mag: <b>{item.inventoryNumber || "-"}</b>
                                                                            {item.returnProtocolId ? " \u2022 Protok\u00F3\u0142 zwrotu: ".concat(item.returnProtocolId) : ""}
                                                                        </p>
                                                                    </div>

                                                                    {/* KOSZT NAPRAWY (EDYTOWALNY Z WYKRYTEJ WARTOŚCI) */}
                                                                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-orange-200 shadow-sm">
                                                                        <span className="text-xs font-bold text-slate-600">Koszt naprawy:</span>
                                                                        <input type="number" min="0" value={currentRepairCost || ""} placeholder="0" onChange={function (e) {
                                var _a;
                                return setRepairCostOverrides(__assign(__assign({}, repairCostOverrides), (_a = {}, _a[item.id] = Math.max(0, parseInt(e.target.value) || 0), _a)));
                            }} className="w-16 text-center font-black text-blue-700 outline-none border-b border-slate-300 focus:border-blue-500"/>
                                                                        <span className="text-xs font-bold text-slate-500">zł</span>
                                                                    </div>
                                                                </div>

                                                                <div className="p-3 bg-white border border-orange-100 rounded-xl text-xs leading-relaxed text-slate-700 shadow-inner">
                                                                    <b>Zapis z kartoteki / usterka:</b> {item.failureDescription}
                                                                </div>
                                                            </div>);
                        })}
                                                </div>)}
                                        </div>)}

                                    {activeTab === "HISTORY" && (<div className="space-y-3">
                                            <div className="border-b pb-2 mb-2"><h4 className="font-black text-sm text-slate-800">Historia wydań, zwrotów i dostaw powiązanych z budową:</h4></div>
                                            {siteProtocols.length === 0 ? (<p className="text-sm text-slate-500 italic p-4 text-center">Brak zarejestrowanych protokołów.</p>) : (<div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                                                    {siteProtocols.map(function (proto) { return (<div key={proto.id} className="p-3 bg-white border rounded-xl shadow-sm text-xs flex justify-between items-center hover:border-blue-400 transition">
                                                            <div>
                                                                <p className="font-black text-slate-800">{proto.protocolId}</p>
                                                                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">{proto.type} — {proto.createdAt.split('T')[0]}</p>
                                                            </div>
                                                            <span className="text-slate-500 font-medium">{proto.createdByName || "System"}</span>
                                                        </div>); })}
                                                </div>)}
                                        </div>)}
                                </div>

                                {/* SEKCJA UWAG OGÓLNYCH AUDYTORA DO RAPORTU KOŃCOWEGO */}
                                <div className="p-4 bg-slate-50 border-t border-slate-200">
                                    <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wide mb-1">
                                        📝 Ogólne uwagi audytora do zamknięcia budowy (widoczne dla Kierownika, Dyrekcji i Prezesa):
                                    </label>
                                    <textarea rows={2} placeholder="np. Budowa zakończona w terminie. Ogrodzenie zablokowane na wniosek inwestora – sprawa w toku. Łata niwelatora złomowana ze względu na brak części..." value={generalNotes} onChange={function (e) { return setGeneralNotes(e.target.value); }} className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"/>
                                </div>

                                {/* STOPKA: WYBÓR KIEROWNIKA I INICJOWANIE */}
                                <div className="p-5 border-t bg-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        <span className="text-xs font-black text-slate-600 uppercase whitespace-nowrap">Odp. Kierownik:</span>
                                        <select value={selectedManagerUid} onChange={function (e) { return setSelectedManagerUid(e.target.value); }} className="p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer w-full sm:w-64 shadow-sm">
                                            <option value="">-- Wybierz Kierownika Budowy --</option>
                                            {users.filter(function (u) { return u.uid; }).map(function (u) { return (<option key={u.uid} value={u.uid}>{u.firstName} {u.lastName} ({u.email})</option>); })}
                                        </select>
                                    </div>
                                    <button onClick={handleInitiateCloseout} disabled={isProcessing || !selectedManagerUid} className="bg-red-600 hover:bg-red-700 text-white font-black px-6 py-3.5 rounded-xl shadow-lg transition disabled:bg-slate-400 flex items-center gap-2 text-sm uppercase tracking-wide w-full sm:w-auto justify-center">
                                        {isProcessing ? "Inicjowanie..." : "Zatwierdź Audyt i wyślij do podpisu ✍️"}
                                    </button>
                                </div>
                            </div>)}
                    </div>
                </div>)}

            {/* MODAL DOPISYWANIA POZYCJI "Z GŁOWY" / RĘCZNEJ */}
            {isAddManualOpen && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-fade-in space-y-4">
                        <div className="flex justify-between items-center border-b pb-3">
                            <h3 className="font-black text-slate-800 text-lg">➕ Dopisz pozycję z ręki (&quot;z głowy&quot;)</h3>
                            <button onClick={function () { return setIsAddManualOpen(false); }} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-500">&times;</button>
                        </div>
                        <form onSubmit={handleAddManualItem} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Nazwa przedmiotu:</label>
                                <input type="text" placeholder="np. Przewód siłowy 50m / Zaginiony klucz do rusztowań" value={newManualName} onChange={function (e) { return setNewManualName(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-blue-500" required/>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Ilość:</label>
                                    <input type="number" min="1" value={newManualQty} onChange={function (e) { return setNewManualQty(Math.max(1, parseInt(e.target.value) || 1)); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-blue-500"/>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Jednostka:</label>
                                    <input type="text" value={newManualUnit} onChange={function (e) { return setNewManualUnit(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-blue-500"/>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Status / Decyzja:</label>
                                    <select value={newManualRes} onChange={function (e) { return setNewManualRes(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-blue-500 cursor-pointer">
                                        <option value="LOSS">❌ Strata / Dług</option>
                                        <option value="DISPUTED_INVESTOR">🚧 U Inwestora</option>
                                        <option value="SCRAPPED">♻️ Złomowanie</option>
                                        <option value="CONSUMED">🧼 Zużycie</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Orientacyjna cena (zł):</label>
                                    <input type="number" min="0" placeholder="np. 150" value={newManualCost || ""} onChange={function (e) { return setNewManualCost(Math.max(0, parseInt(e.target.value) || 0)); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-blue-500"/>
                                </div>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Notatka / Uzasadnienie:</label>
                                <textarea rows={2} placeholder="np. Zabrane przez podwykonawców, nie było w kwicie..." value={newManualNotes} onChange={function (e) { return setNewManualNotes(e.target.value); }} className="w-full p-2.5 border rounded-xl font-medium bg-slate-50 outline-none focus:bg-white focus:border-blue-500"/>
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button type="button" onClick={function () { return setIsAddManualOpen(false); }} className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl uppercase text-[10px]">
                                    Anuluj
                                </button>
                                <button type="submit" className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl uppercase text-[10px] shadow-md">
                                    Dodaj do audytu
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL DODAWANIA DROBNEGO WYDATKU Z RĘKI */}
            {isAddExpenseModalOpen && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex justify-between items-center border-b pb-3">
                            <h3 className="font-black text-slate-800 text-lg">💰 Dopisz drobny wydatek z ręki</h3>
                            <button onClick={function () { return setIsAddExpenseModalOpen(false); }} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-500">&times;</button>
                        </div>
                        <form onSubmit={handleAddExpenseItem} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Tytuł wydatku / naprawy:</label>
                                <input type="text" placeholder="np. Wymiana wtyczki w przedłużaczu, zakup kołków i taśmy" value={newExpenseTitle} onChange={function (e) { return setNewExpenseTitle(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-emerald-500"/>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Kategoria:</label>
                                    <select value={newExpenseCategory} onChange={function (e) { return setNewExpenseCategory(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-emerald-500 cursor-pointer">
                                        <option value="Naprawa bieżąca">🔧 Naprawa bieżąca</option>
                                        <option value="Narzędzia i osprzęt">🛠️ Narzędzia i osprzęt</option>
                                        <option value="Materiały drobne">📦 Materiały drobne</option>
                                        <option value="Paliwo / Transport">⛽ Paliwo / Transport</option>
                                        <option value="BHP">🦺 BHP i ochrona</option>
                                        <option value="Inne">📝 Inne wydatki</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Kwota (zł):</label>
                                    <input type="number" min="0" placeholder="0" value={newExpenseAmount || ""} onChange={function (e) { return setNewExpenseAmount(Math.max(0, parseInt(e.target.value) || 0)); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-emerald-500 text-center"/>
                                </div>
                            </div>
                            <p className="text-[10px] text-slate-400 italic">Jeśli zostawisz kwotę 0 zł, model AI może oszacować koszt po kliknięciu „Wycena Kosztów AI”.</p>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Notatka / Szczegóły:</label>
                                <textarea rows={2} placeholder="np. Zakup w lokalnym markecie budowlanym, faktura u kierownika..." value={newExpenseNotes} onChange={function (e) { return setNewExpenseNotes(e.target.value); }} className="w-full p-2.5 border rounded-xl font-medium bg-slate-50 outline-none focus:bg-white focus:border-emerald-500"/>
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button type="button" onClick={function () { return setIsAddExpenseModalOpen(false); }} className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl uppercase text-[10px]">
                                    Anuluj
                                </button>
                                <button type="submit" className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl uppercase text-[10px] shadow-md">
                                    ➕ Dodaj do wydatków
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL ZGŁASZANIA USZKODZENIA BUDOWY Z RĘKI */}
            {isAddDamageModalOpen && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex justify-between items-center border-b pb-3">
                            <h3 className="font-black text-slate-800 text-lg">💥 Zgłoś uszkodzenie sprzętu</h3>
                            <button onClick={function () { return setIsAddDamageModalOpen(false); }} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-500">&times;</button>
                        </div>
                        <form onSubmit={handleAddDamageItem} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Nazwa uszkodzonego sprzętu:</label>
                                <input type="text" placeholder="np. Młot wyburzeniowy Hilti, Rusztowanie warszawskie rama" value={newDamageName} onChange={function (e) { return setNewDamageName(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-orange-500"/>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Nr Mag:</label>
                                    <input type="text" placeholder="np. 210" value={newDamageInvNumber} onChange={function (e) { return setNewDamageInvNumber(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-orange-500 text-center"/>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Ilość:</label>
                                    <input type="number" min="1" value={newDamageQty} onChange={function (e) { return setNewDamageQty(Math.max(1, parseInt(e.target.value) || 1)); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-orange-500 text-center"/>
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Jedn.:</label>
                                    <input type="text" value={newDamageUnit} onChange={function (e) { return setNewDamageUnit(e.target.value); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-orange-500 text-center"/>
                                </div>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Opis uszkodzenia / usterki:</label>
                                <textarea rows={2} placeholder="np. Spalony silnik, urwany kabel, wygięty profil..." value={newDamageDesc} onChange={function (e) { return setNewDamageDesc(e.target.value); }} className="w-full p-2.5 border rounded-xl font-medium bg-slate-50 outline-none focus:bg-white focus:border-orange-500"/>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1 uppercase text-[10px]">Szacunkowy koszt naprawy / szkody (zł):</label>
                                <input type="number" min="0" placeholder="np. 450 (lub 0 - oszacuje AI)" value={newDamageCost || ""} onChange={function (e) { return setNewDamageCost(Math.max(0, parseInt(e.target.value) || 0)); }} className="w-full p-2.5 border rounded-xl font-bold bg-slate-50 outline-none focus:bg-white focus:border-orange-500"/>
                                <p className="text-[10px] text-slate-400 italic mt-1">Możesz wpisać koszt naprawy ręcznie lub pobrać szacunek przyciskiem „Wycena Kosztów AI”.</p>
                            </div>

                            <div className="pt-2 flex gap-2">
                                <button type="button" onClick={function () { return setIsAddDamageModalOpen(false); }} className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl uppercase text-[10px]">
                                    Anuluj
                                </button>
                                <button type="submit" className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-black rounded-xl uppercase text-[10px] shadow-md">
                                    ➕ Zgłoś uszkodzenie
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            {/* MODAL: PODPOWIEDZI DO WYCENY AI (marka / zapamiętana cena)              */}
            {/* Wyświetla tylko pozycje bez ceny zakupu w bazie PESAM                    */}
            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            {isAIHintModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={function () { return setIsAIHintModalOpen(false); }}>
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden" onClick={function (e) { return e.stopPropagation(); }}>
                        {/* Nagłówek */}
                        <div className="p-5 border-b bg-indigo-50 rounded-t-3xl">
                            <div className="flex items-center gap-3">
                                <span className="text-3xl">✨</span>
                                <div>
                                    <h3 className="font-black text-indigo-900 text-base">Wycena Kosztów AI</h3>
                                    <p className="text-xs text-indigo-600 mt-0.5">
                                        Poniższe pozycje nie mają ceny zakupu w bazie PESAM. Podaj markę lub zapamiętaną cenę – AI przeszuka internet i wyliczy wartość dokładniej.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Lista pozycji bez ceny */}
                        <div className="overflow-y-auto flex-1 p-4 space-y-3">
                            {Object.entries(aiHints).map(function (_a) {
                var id = _a[0], hint = _a[1];
                return (<div key={id} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                                    <p className="font-bold text-slate-800 text-sm">{hint.name}</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Marka / Model (opcjonalnie)</label>
                                            <input type="text" placeholder="np. Stabila, Hilti, Leica..." value={hint.brandHint} onChange={function (e) { return setAiHints(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[id] = __assign(__assign({}, prev[id]), { brandHint: e.target.value }), _a)));
                }); }} className="w-full p-2 border rounded-xl text-xs outline-none focus:border-indigo-400 bg-white"/>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Zapamiętana cena (zł)</label>
                                            <input type="number" min="0" placeholder="np. 150" value={hint.userPriceHint} onChange={function (e) { return setAiHints(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[id] = __assign(__assign({}, prev[id]), { userPriceHint: e.target.value }), _a)));
                }); }} className="w-full p-2 border rounded-xl text-xs font-bold outline-none focus:border-indigo-400 bg-white"/>
                                        </div>
                                    </div>
                                </div>);
            })}
                        </div>

                        {/* Stopka */}
                        <div className="p-4 border-t flex gap-3">
                            <button onClick={function () { return setIsAIHintModalOpen(false); }} className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs uppercase">
                                Anuluj
                            </button>
                            <button onClick={function () {
                setIsAIHintModalOpen(false);
                handleEstimateCostsAI(aiHints);
            }} disabled={isEstimatingCosts} className="flex-2 flex-grow py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs uppercase shadow-md disabled:opacity-50">
                                {isEstimatingCosts ? "⏳ Wyceniam..." : "✨ Uruchom wycenę AI z Google"}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* DEDYKOWANY PODGLĄD I WYDRUK RAPORTU Z ARCHIWUM */}
            {selectedArchived && (<PrintableCloseoutReport_1.default closeout={selectedArchived} isOpen={isArchivePrintOpen} onClose={function () { return setIsArchivePrintOpen(false); }}/>)}
        </div>);
}
