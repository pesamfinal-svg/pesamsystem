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
exports.default = WzApprovalsPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var navigation_1 = require("next/navigation");
function WzApprovalsPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), sites = _a[0], setSites = _a[1];
    var _b = (0, react_1.useState)([]), pendingWzItems = _b[0], setPendingWzItems = _b[1];
    var _c = (0, react_1.useState)([]), inventory = _c[0], setInventory = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    var _e = (0, react_1.useState)("PENDING"), activeTab = _e[0], setActiveTab = _e[1];
    var _f = (0, react_1.useState)("ALL"), selectedSiteFilter = _f[0], setSelectedSiteFilter = _f[1];
    // Stan modala przypisywania
    var _g = (0, react_1.useState)(null), activeItem = _g[0], setActiveItem = _g[1];
    var _h = (0, react_1.useState)(""), searchTerm = _h[0], setSearchTerm = _h[1];
    var _j = (0, react_1.useState)(null), matchedInventoryItem = _j[0], setMatchedInventoryItem = _j[1];
    var _k = (0, react_1.useState)(""), customNewName = _k[0], setCustomNewName = _k[1];
    var _l = (0, react_1.useState)(false), isSubmitting = _l[0], setIsSubmitting = _l[1];
    var canApproveWz = user ? (0, permissions_1.hasPermission)("wzApproveDelivery", user.rolePermissions, user.permissionOverrides) : false;
    (0, react_1.useEffect)(function () {
        if (user && !canApproveWz) {
            alert("Brak uprawnień do przypisywania pozycji z WZ do budowy.");
            router.push("/dashboard");
        }
    }, [user, canApproveWz, router]);
    var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
        var sitesSnap, wzSnap, invSnap, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                case 2:
                    sitesSnap = _a.sent();
                    setSites(sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "pending_wz_items"), (0, firestore_1.orderBy)("createdAt", "desc")))];
                case 3:
                    wzSnap = _a.sent();
                    setPendingWzItems(wzSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name", "asc")))];
                case 4:
                    invSnap = _a.sent();
                    setInventory(invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [3 /*break*/, 7];
                case 5:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania danych WZ:", error_1);
                    return [3 /*break*/, 7];
                case 6:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        if (user && canApproveWz)
            fetchData();
    }, [user, canApproveWz]);
    // Funkcja do oczyszczania i porównywania nazw (wyszukiwanie rozmyte)
    var normalizeString = function (str) {
        return str
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9\s]/g, "");
    };
    // Otwarcie modala dopasowania dla danej pozycji z WZ
    var handleOpenAssignModal = function (item) {
        setActiveItem(item);
        setSearchTerm(item.rawItemName);
        setCustomNewName(item.rawItemName);
        setMatchedInventoryItem(null);
    };
    // Filtrowanie sugestii przedmiotów z katalogu dla wybranej budowy
    var filteredSuggestions = function () {
        if (!activeItem || !searchTerm.trim())
            return [];
        var cleanQuery = normalizeString(searchTerm);
        var queryWords = cleanQuery.split(/\s+/).filter(function (w) { return w.length > 0; });
        var matches = inventory.filter(function (inv) {
            if (inv.type !== activeItem.type)
                return false;
            var cleanInvName = normalizeString(inv.name);
            return queryWords.every(function (word) { return cleanInvName.includes(word); });
        });
        // Sortujemy: najpierw te, które już istnieją na danej budowie
        return matches.sort(function (a, b) {
            var _a, _b;
            var aQty = ((_a = a.allocations) === null || _a === void 0 ? void 0 : _a[activeItem.siteId]) || 0;
            var bQty = ((_b = b.allocations) === null || _b === void 0 ? void 0 : _b[activeItem.siteId]) || 0;
            return bQty - aQty;
        }).slice(0, 6);
    };
    // POTWIERDZENIE PRZYPISANIA POZYCJI Z WZ NA STAN BUDOWY
    var handleConfirmAssignment = function (mode) { return __awaiter(_this, void 0, void 0, function () {
        var error_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!activeItem)
                        return [2 /*return*/];
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var siteName, now, finalTargetItemId, finalTargetItemName, itemRef, itemDoc, itemData, currentAlloc, historyRef, finalName, newDocRef, codePrefix_1, count, generatedCode, historyRef, finalName, tempInvNumber, i, newDocRef, historyRef, wzRef, protocolRef, protocolId;
                            var _a, _b, _c;
                            var _d;
                            return __generator(this, function (_e) {
                                switch (_e.label) {
                                    case 0:
                                        siteName = activeItem.siteName;
                                        now = new Date().toISOString();
                                        finalTargetItemId = "";
                                        finalTargetItemName = "";
                                        if (!(mode === "EXISTING_BULK")) return [3 /*break*/, 2];
                                        if (!matchedInventoryItem)
                                            throw new Error("Nie wybrano istniejącego przedmiotu do powiązania!");
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", matchedInventoryItem.id);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 1:
                                        itemDoc = _e.sent();
                                        if (!itemDoc.exists())
                                            throw new Error("Wybrany przedmiot nie istnieje w bazie!");
                                        itemData = itemDoc.data();
                                        currentAlloc = ((_d = itemData.allocations) === null || _d === void 0 ? void 0 : _d[activeItem.siteId]) || 0;
                                        transaction.update(itemRef, (_a = {
                                                totalQuantity: (itemData.totalQuantity || 0) + activeItem.quantity
                                            },
                                            _a["allocations.".concat(activeItem.siteId)] = currentAlloc + activeItem.quantity,
                                            _a));
                                        finalTargetItemId = matchedInventoryItem.id;
                                        finalTargetItemName = itemData.name;
                                        historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(matchedInventoryItem.id, "/history")));
                                        transaction.set(historyRef, {
                                            date: now,
                                            documentDate: activeItem.purchaseDate || now.split("T")[0],
                                            type: "DOSTAWA_BEZP_WZ",
                                            description: "Przypisanie z WZ (Wpis z biura: \"".concat(activeItem.rawItemName, "\"). Dok: ").concat(activeItem.invoiceNumber, ". Ilo\u015B\u0107: +").concat(activeItem.quantity, " ").concat(activeItem.unit, ". Budowa: ").concat(siteName, "."),
                                            status: "sprawne",
                                            user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                        });
                                        return [3 /*break*/, 3];
                                    case 2:
                                        if (mode === "NEW_BULK") {
                                            finalName = customNewName.trim() || activeItem.rawItemName;
                                            newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                            codePrefix_1 = "ZAKUP-B";
                                            count = inventory.filter(function (i) { var _a; return i.type === "BULK" && ((_a = i.inventoryNumber) === null || _a === void 0 ? void 0 : _a.startsWith(codePrefix_1)); }).length;
                                            generatedCode = "".concat(codePrefix_1, "-").concat(String(count + 1).padStart(4, '0'));
                                            transaction.set(newDocRef, {
                                                name: finalName,
                                                type: "BULK",
                                                subType: "SUB_ITEM",
                                                inventoryNumber: generatedCode,
                                                category: "Dostawy WZ",
                                                subcategory: "Drobnica",
                                                unit: activeItem.unit || "szt.",
                                                totalQuantity: activeItem.quantity,
                                                availableQuantity: 0, // idzie bezpośrednio na budowę
                                                allocations: (_b = {}, _b[activeItem.siteId] = activeItem.quantity, _b),
                                                currentLocation: siteName,
                                                purchasePrice: activeItem.purchasePrice || 0,
                                                invoiceNumber: activeItem.invoiceNumber,
                                                purchaseDate: activeItem.purchaseDate,
                                                additionalInfo: activeItem.notes ? "".concat(activeItem.notes, " | Zakup z WZ.") : "Zakup bezpośredni z WZ.",
                                                createdAt: now
                                            });
                                            finalTargetItemId = newDocRef.id;
                                            finalTargetItemName = finalName;
                                            historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(newDocRef.id, "/history")));
                                            transaction.set(historyRef, {
                                                date: now,
                                                documentDate: activeItem.purchaseDate || now.split("T")[0],
                                                type: "DOSTAWA_BEZP_WZ",
                                                description: "Utworzono nowy przedmiot BULK z WZ. Dok: ".concat(activeItem.invoiceNumber, ". Ilo\u015B\u0107: ").concat(activeItem.quantity, " ").concat(activeItem.unit, ". Budowa: ").concat(siteName, "."),
                                                status: "sprawne",
                                                user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                            });
                                        }
                                        else if (mode === "UNIQUE") {
                                            finalName = customNewName.trim() || activeItem.rawItemName;
                                            tempInvNumber = "DO_NADANIA-".concat(activeItem.invoiceNumber || Date.now());
                                            for (i = 0; i < activeItem.quantity; i++) {
                                                newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                transaction.set(newDocRef, {
                                                    name: finalName,
                                                    type: "UNIQUE",
                                                    inventoryNumber: tempInvNumber,
                                                    status: "do nadania numeru",
                                                    category: "Dostawy WZ (Unique)",
                                                    subcategory: "Narzędzia",
                                                    unit: "szt.",
                                                    totalQuantity: 1,
                                                    availableQuantity: 0,
                                                    allocations: (_c = {}, _c[activeItem.siteId] = 1, _c),
                                                    currentLocation: siteName,
                                                    purchasePrice: activeItem.purchasePrice || 0,
                                                    invoiceNumber: activeItem.invoiceNumber,
                                                    purchaseDate: activeItem.purchaseDate,
                                                    additionalInfo: "".concat(activeItem.notes ? activeItem.notes + ' | ' : '', "Zakup bezpo\u015Bredni z WZ. Wymaga nadania numeru przy zwrocie."),
                                                    createdAt: now
                                                });
                                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(newDocRef.id, "/history")));
                                                transaction.set(historyRef, {
                                                    date: now,
                                                    documentDate: activeItem.purchaseDate || now.split("T")[0],
                                                    type: "ZAKUP_WZ",
                                                    description: "Zakup z WZ dla budowy: ".concat(siteName, ". Dok: ").concat(activeItem.invoiceNumber, ". Status: Oczekuje na nadanie numeru magazynowego."),
                                                    status: "do nadania numeru",
                                                    user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                });
                                                if (i === 0)
                                                    finalTargetItemId = newDocRef.id;
                                            }
                                            finalTargetItemName = finalName;
                                        }
                                        _e.label = 3;
                                    case 3:
                                        wzRef = (0, firestore_1.doc)(config_1.db, "pending_wz_items", activeItem.id);
                                        transaction.update(wzRef, {
                                            status: "ZATWIERDZONY",
                                            assignedToItemId: finalTargetItemId,
                                            assignedToItemName: finalTargetItemName,
                                            acceptedBy: (user === null || user === void 0 ? void 0 : user.uid) || "nieznany",
                                            acceptedByName: "".concat((user === null || user === void 0 ? void 0 : user.firstName) || '', " ").concat((user === null || user === void 0 ? void 0 : user.lastName) || '').trim(),
                                            acceptedAt: now
                                        });
                                        protocolRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        protocolId = "WZ-".concat(now.slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                                        transaction.set(protocolRef, {
                                            protocolId: protocolId,
                                            type: "DOSTAWA_BEZP_WZ",
                                            destinationId: activeItem.siteId,
                                            destinationName: siteName,
                                            createdBy: user === null || user === void 0 ? void 0 : user.uid,
                                            createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            status: "ZAAKCEPTOWANY",
                                            createdAt: now,
                                            documentDate: activeItem.purchaseDate || now.split("T")[0],
                                            invoiceNumber: activeItem.invoiceNumber,
                                            items: [{
                                                    name: finalTargetItemName,
                                                    originalWzName: activeItem.rawItemName,
                                                    quantity: activeItem.quantity,
                                                    unit: activeItem.unit,
                                                    price: activeItem.purchasePrice || 0
                                                }]
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("\u2705 Pomy\u015Blnie przypisano pozycj\u0119 z WZ na stan budowy: ".concat(activeItem.siteName, "!"));
                    setActiveItem(null);
                    fetchData();
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd zatwierdzania WZ:", error_2);
                    alert("Nie udało się zatwierdzić pozycji z WZ: " + error_2.message);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteWzItem = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var isApproved, message, error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    isApproved = item.status === "ZATWIERDZONY";
                    message = isApproved
                        ? "Czy na pewno chcesz usun\u0105\u0107 ten wpis z WZ (\u201E".concat(item.rawItemName, "\u201D) z historii?")
                        : "Czy na pewno chcesz anulowa\u0107 i ca\u0142kowicie usun\u0105\u0107 ten wpis z WZ (\u201E".concat(item.rawItemName, "\u201D) z kolejki?");
                    if (!window.confirm(message))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "pending_wz_items", item.id))];
                case 2:
                    _a.sent();
                    alert("✅ Pomyślnie usunięto wpis z WZ!");
                    fetchData();
                    return [3 /*break*/, 4];
                case 3:
                    error_3 = _a.sent();
                    console.error("Błąd podczas usuwania wpisu z WZ:", error_3);
                    alert("Nie udało się usunąć wpisu: " + error_3.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    if (!canApproveWz)
        return null;
    if (loading)
        return <div className="p-10 text-center animate-pulse">Ładowanie kolejki WZ i budów...</div>;
    var filteredPendingItems = pendingWzItems
        .filter(function (item) { return activeTab === "PENDING" ? item.status === "OCZEKUJE_NA_PRZYPISANIE" : item.status === "ZATWIERDZONY"; })
        .filter(function (item) { return selectedSiteFilter === "ALL" || item.siteId === selectedSiteFilter; });
    var pendingCount = pendingWzItems.filter(function (i) { return i.status === "OCZEKUJE_NA_PRZYPISANIE"; }).length;
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto space-y-6">
            {/* NAGŁÓWEK */}
            <div className="bg-white rounded-3xl p-6 border shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-black text-slate-900 uppercase italic tracking-tight">Dodaj do stanu budowy z WZ</h1>
                    <p className="text-xs text-slate-500 mt-1">
                        Przeglądaj i przypisuj surowe pozycje z WZ wpisane przez biuro do istniejących lub nowych zasobów na budowach.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-500">Filtruj wg budowy:</span>
                    <select value={selectedSiteFilter} onChange={function (e) { return setSelectedSiteFilter(e.target.value); }} className="p-3 bg-slate-50 border rounded-xl font-bold text-xs outline-none focus:border-blue-500 cursor-pointer">
                        <option value="ALL">-- Wszystkie budowy --</option>
                        {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                    </select>
                </div>
            </div>

            {/* ZAKŁADKI: OCZEKUJĄCE vs HISTORIA */}
            <div className="flex border-b border-slate-200 gap-4">
                <button onClick={function () { return setActiveTab("PENDING"); }} className={"pb-3 font-black text-xs uppercase tracking-wider transition relative ".concat(activeTab === 'PENDING' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600')}>
                    📥 Oczekujące na przypisanie
                    {pendingCount > 0 && (<span className="ml-2 bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-full">
                            {pendingCount}
                        </span>)}
                </button>
                <button onClick={function () { return setActiveTab("HISTORY"); }} className={"pb-3 font-black text-xs uppercase tracking-wider transition relative ".concat(activeTab === 'HISTORY' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600')}>
                    📜 Historia zatwierdzonych WZ
                </button>
            </div>

            {/* LISTA POZYCJI WZ */}
            {filteredPendingItems.length === 0 ? (<div className="bg-white border rounded-3xl p-12 text-center text-slate-400 font-bold">
                    {activeTab === "PENDING"
                ? "Brak oczekujących pozycji z WZ do przypisania na stan budowy. 👍"
                : "Brak historii zatwierdzonych pozycji WZ."}
                </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredPendingItems.map(function (item) { return (<div key={item.id} className="bg-white border-2 border-slate-200 rounded-3xl p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-4">
                            <div>
                                <div className="flex justify-between items-start mb-3">
                                    <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-3 py-1 rounded-lg uppercase tracking-wider border border-slate-200">
                                        🏢 {item.siteName}
                                    </span>
                                    <span className={"text-[10px] font-black px-2.5 py-1 rounded-md uppercase ".concat(item.type === 'BULK' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900')}>
                                        {item.type === 'BULK' ? '⚖️ BULK' : '⚡ UNIQUE'}
                                    </span>
                                </div>

                                <h3 className="text-lg font-black text-slate-900 leading-snug">
                                    {item.rawItemName}
                                </h3>

                                <div className="mt-3 bg-slate-50 p-3 rounded-2xl space-y-1.5 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-bold">Ilość z WZ:</span>
                                        <span className="font-black text-slate-900">{item.quantity} {item.unit}</span>
                                    </div>
                                    {item.purchasePrice > 0 && (<div className="flex justify-between">
                                            <span className="text-slate-400 font-bold">Cena netto:</span>
                                            <span className="font-mono font-bold text-slate-800">{item.purchasePrice} zł / szt.</span>
                                        </div>)}
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-bold">Dokument / FV:</span>
                                        <span className="font-mono font-bold text-blue-700">{item.invoiceNumber || 'Brak'}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-bold">Wprowadził(a):</span>
                                        <span className="font-bold text-slate-700">{item.createdByName}</span>
                                    </div>
                                    {item.managerNames && (<div className="flex justify-between border-t border-slate-200/60 pt-1.5 mt-1.5">
                                            <span className="text-slate-400 font-bold">Kierownicy:</span>
                                            <span className="font-bold text-blue-900 text-right">{item.managerNames}</span>
                                        </div>)}
                                </div>

                                {item.notes && (<p className="text-[11px] text-slate-500 italic mt-3 bg-amber-50/60 p-2.5 rounded-xl border border-amber-100">
                                        💬 {item.notes}
                                    </p>)}
                            </div>

                            {activeTab === "PENDING" ? (<div className="flex gap-2">
                                    <button onClick={function () { return handleOpenAssignModal(item); }} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow transition">
                                        ⚡ Przypisz do stanu budowy ➡️
                                    </button>
                                    <button onClick={function () { return handleDeleteWzItem(item); }} title="Anuluj / Usuń wpis z WZ" className="px-3.5 py-3 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 font-bold text-xs rounded-xl transition flex items-center justify-center shadow-sm">
                                        🗑️
                                    </button>
                                </div>) : (<div className="pt-2 border-t text-[11px] text-slate-500 flex justify-between items-center gap-2">
                                    <div className="space-y-0.5">
                                        <div>✓ Przypisano do: <b className="text-slate-800">{item.assignedToItemName}</b></div>
                                        <div>Zatwierdził: <b>{item.acceptedByName}</b> ({new Date(item.acceptedAt || '').toLocaleDateString('pl-PL')})</div>
                                    </div>
                                    <button onClick={function () { return handleDeleteWzItem(item); }} title="Usuń z historii WZ" className="p-2 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 rounded-lg text-xs transition shrink-0">
                                        🗑️
                                    </button>
                                </div>)}
                        </div>); })}
                </div>)}

            {/* MODAL PRZYPISYWANIA I DOPASOWYWANIA NAZWY */}
            {activeItem && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6 animate-fade-in">
                        <div className="flex justify-between items-start border-b pb-4">
                            <div>
                                <span className="bg-blue-100 text-blue-800 text-[10px] font-black px-2.5 py-1 rounded-md uppercase">
                                    Przypisywanie pozycji z WZ
                                </span>
                                <h2 className="text-xl font-black text-slate-900 mt-1">
                                    Wpis z WZ: „{activeItem.rawItemName}”
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Budowa: <b>{activeItem.siteName}</b> | Ilość: <b>{activeItem.quantity} {activeItem.unit}</b>
                                </p>
                            </div>
                            <button onClick={function () { return setActiveItem(null); }} className="text-slate-400 hover:text-slate-600 text-2xl font-bold">
                                ✕
                            </button>
                        </div>

                        {/* WIZUALNY WARUNEK DLA TYPU BULK vs UNIQUE */}
                        {activeItem.type === "BULK" ? (<div className="space-y-6">
                                {/* WYSZUKIWARKA ISTNIEJĄCYCH POZYCJI */}
                                <div>
                                    <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">
                                        1. Szukaj w istniejących pozycjach na budowie i w katalogu:
                                    </label>
                                    <input type="text" value={searchTerm} onChange={function (e) { return setSearchTerm(e.target.value); }} placeholder="Wpisz nazwę... (np. Nożyce do blachy)" className="w-full p-3.5 border-2 rounded-xl font-bold outline-none focus:border-blue-500"/>
                                </div>

                                {/* LISTA SUGESTII */}
                                <div className="space-y-2">
                                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        Wybierz pasującą pozycję (lub utwórz nową poniżej):
                                    </label>

                                    {filteredSuggestions().length === 0 ? (<div className="p-4 bg-slate-50 border rounded-2xl text-xs text-slate-500 text-center">
                                            Nie znaleziono bezpośrednich dopasowań dla "{searchTerm}". Możesz utworzyć nową pozycję poniżej.
                                        </div>) : (<div className="space-y-2">
                                            {filteredSuggestions().map(function (inv) {
                        var _a;
                        var siteAlloc = ((_a = inv.allocations) === null || _a === void 0 ? void 0 : _a[activeItem.siteId]) || 0;
                        var isSelected = (matchedInventoryItem === null || matchedInventoryItem === void 0 ? void 0 : matchedInventoryItem.id) === inv.id;
                        return (<div key={inv.id} onClick={function () { return setMatchedInventoryItem(inv); }} className={"p-4 border-2 rounded-2xl cursor-pointer transition flex justify-between items-center ".concat(isSelected ? 'bg-green-50 border-green-500 shadow-sm' : 'bg-white border-slate-200 hover:border-blue-300')}>
                                                        <div>
                                                            <div className="font-bold text-sm text-slate-800">{inv.name}</div>
                                                            <div className="text-[10px] text-slate-400 font-mono">Kod: {inv.inventoryNumber}</div>
                                                        </div>

                                                        <div className="flex items-center gap-2">
                                                            {siteAlloc > 0 ? (<span className="bg-green-100 text-green-800 text-[10px] px-3 py-1 rounded-full font-black uppercase">
                                                                    ✓ Obecny na budowie ({siteAlloc} {inv.unit || 'szt.'})
                                                                </span>) : (<span className="bg-blue-50 text-blue-700 text-[10px] px-3 py-1 rounded-full font-black uppercase border border-blue-200">
                                                                    + Z katalogu (Baza)
                                                                </span>)}
                                                            {isSelected && <span className="text-green-600 font-black text-lg">✓</span>}
                                                        </div>
                                                    </div>);
                    })}
                                        </div>)}
                                </div>

                                {/* AKCJA 1: DOPISZ DO ISTNIEJĄCEGO */}
                                {matchedInventoryItem && (<div className="p-4 bg-green-50 border-2 border-green-300 rounded-2xl space-y-3">
                                        <div className="text-xs font-bold text-green-950">
                                            Wybrano powiązanie: <b>{matchedInventoryItem.name}</b>
                                        </div>
                                        <p className="text-[11px] text-green-800 leading-relaxed">
                                            Dopiszesz <b>+{activeItem.quantity} {activeItem.unit}</b> do stanu tej pozycji na budowie <b>{activeItem.siteName}</b>.
                                        </p>
                                        <button disabled={isSubmitting} onClick={function () { return handleConfirmAssignment("EXISTING_BULK"); }} className="w-full py-3.5 bg-green-600 hover:bg-green-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow transition">
                                            {isSubmitting ? "ZAPISYWANIE..." : "\u26A1 DOPISZ +".concat(activeItem.quantity, " DO POZYCJI: ").concat(matchedInventoryItem.name)}
                                        </button>
                                    </div>)}

                                {/* AKCJA 2: UTWÓRZ JAKO NOWY BULK */}
                                <div className="pt-4 border-t space-y-3">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest">
                                        Lub stwórz jako NOWĄ pozycję w stanie budowy:
                                    </label>
                                    <input type="text" value={customNewName} onChange={function (e) { return setCustomNewName(e.target.value); }} placeholder="Oficjalna nazwa przedmiotu w systemie..." className="w-full p-3 border-2 rounded-xl font-bold text-sm outline-none focus:border-blue-500"/>
                                    <button disabled={isSubmitting} onClick={function () { return handleConfirmAssignment("NEW_BULK"); }} className="w-full py-3.5 bg-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow transition">
                                        {isSubmitting ? "ZAPISYWANIE..." : "\u2795 STW\u00D3RZ NOW\u0104 POZYCJ\u0118 BULK (\u201E".concat(customNewName || activeItem.rawItemName, "\u201D)")}
                                    </button>
                                </div>
                            </div>) : (
            /* WIDOK DLA TYPU UNIQUE */
            <div className="space-y-6">
                                <div className="p-4 bg-amber-50 border-2 border-amber-200 rounded-2xl space-y-2">
                                    <h4 className="text-xs font-bold text-amber-950">⚡ Urządzenia / Narzędzia Indywidualne (UNIQUE)</h4>
                                    <p className="text-[11px] text-amber-800 leading-relaxed">
                                        Zostaną utworzone <b>{activeItem.quantity} szt.</b> osobnych kartotek sprzętu przypisanych do budowy <b>{activeItem.siteName}</b>. Sprzęt otrzyma status <span className="font-bold underline">"do nadania numeru"</span> i tymczasowy kod, co umożliwi nadanie docelowego numeru magazynowego przy późniejszym zwrocie na magazyn główny.
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">
                                        Oficjalna nazwa urządzenia w katalogu:
                                    </label>
                                    <input type="text" value={customNewName} onChange={function (e) { return setCustomNewName(e.target.value); }} className="w-full p-3.5 border-2 rounded-xl font-bold outline-none focus:border-blue-500"/>
                                </div>

                                <button disabled={isSubmitting} onClick={function () { return handleConfirmAssignment("UNIQUE"); }} className="w-full py-4 bg-amber-600 hover:bg-amber-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition">
                                    {isSubmitting ? "TWORZENIE SPRZĘTU..." : "\u26A1 ZATWIERD\u0179 SPRZ\u0118T UNIQUE NA STAN BUDOWY (".concat(activeItem.quantity, " SZT.)")}
                                </button>
                            </div>)}

                        <div className="pt-4 border-t flex justify-end">
                            <button onClick={function () { return setActiveItem(null); }} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition">
                                Zamknij
                            </button>
                        </div>
                    </div>
                </div>)}
        </div>);
}
