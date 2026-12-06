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
exports.default = LiquidationModal;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var PrintableLiquidationProtocol_1 = require("./PrintableLiquidationProtocol");
function LiquidationModal(_a) {
    var _this = this;
    var isOpen = _a.isOpen, onClose = _a.onClose, siteId = _a.siteId, siteName = _a.siteName, closeoutId = _a.closeoutId, managerName = _a.managerName, directorName = _a.directorName, initialDebts = _a.initialDebts, onLiquidationComplete = _a.onLiquidationComplete;
    var user = (0, AuthContext_1.useAuth)().user;
    var _b = (0, react_1.useState)([]), inventoryItems = _b[0], setInventoryItems = _b[1];
    var _c = (0, react_1.useState)(false), isLoadingInventory = _c[0], setIsLoadingInventory = _c[1];
    var _d = (0, react_1.useState)([]), items = _d[0], setItems = _d[1];
    var _e = (0, react_1.useState)("Komisja stwierdza fizyczne zużycie / utratę sprzętu i wnioskuje o wyksięgowanie."), committeeNotes = _e[0], setCommitteeNotes = _e[1];
    var _f = (0, react_1.useState)(false), isSubmitting = _f[0], setIsSubmitting = _f[1];
    // Stan wygenerowanego protokołu do druku
    var _g = (0, react_1.useState)(null), createdProtocol = _g[0], setCreatedProtocol = _g[1];
    var _h = (0, react_1.useState)(false), isPrintProtocolOpen = _h[0], setIsPrintProtocolOpen = _h[1];
    // Stan wyszukiwarki do podmiany pozycji
    var _j = (0, react_1.useState)(null), editingItemId = _j[0], setEditingItemId = _j[1];
    var _k = (0, react_1.useState)(""), searchQuery = _k[0], setSearchQuery = _k[1];
    // Wczytanie inwentarza i przygotowanie pozycji do likwidacji
    (0, react_1.useEffect)(function () {
        if (!isOpen)
            return;
        var loadData = function () { return __awaiter(_this, void 0, void 0, function () {
            var snap, allInv_1, candidateDebts, mapped, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setIsLoadingInventory(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, 4, 5]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory"))];
                    case 2:
                        snap = _a.sent();
                        allInv_1 = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        setInventoryItems(allInv_1);
                        candidateDebts = (initialDebts || []).filter(function (d) { return d.resolution === "LOSS" || d.resolution === "SCRAPPED" || !d.resolution; });
                        mapped = candidateDebts.map(function (debt, idx) {
                            // Próba znalezienia pozycji w bazie
                            var matched = allInv_1.find(function (inv) { return inv.id === debt.id || (debt.inventoryNumber && inv.inventoryNumber === debt.inventoryNumber); });
                            var currentStock = matched
                                ? (matched.type === "UNIQUE" ? (matched.status === "sprawne" ? 1 : 0) : (matched.totalQuantity || 0))
                                : 0;
                            var unitCost = debt.estimatedUnitCost || (debt.estimatedTotalCost ? Math.round(debt.estimatedTotalCost / (debt.quantity || 1)) : 0);
                            var qty = debt.quantity || 1;
                            return {
                                id: debt.id || "manual-".concat(idx, "-").concat(Date.now()),
                                inventoryId: (matched === null || matched === void 0 ? void 0 : matched.id) || debt.id,
                                name: (matched === null || matched === void 0 ? void 0 : matched.name) || debt.name,
                                inventoryNumber: (matched === null || matched === void 0 ? void 0 : matched.inventoryNumber) || debt.inventoryNumber || "BRAK",
                                quantity: qty,
                                unit: debt.unit || (matched === null || matched === void 0 ? void 0 : matched.unit) || "szt.",
                                currentStock: currentStock,
                                estimatedCost: debt.estimatedTotalCost || (unitCost * qty),
                                reason: debt.notes || (debt.resolution === "SCRAPPED" ? "Zużycie techniczne nienaprawialne" : "Utrata / brak zwrotu z budowy"),
                                disposalMethod: debt.resolution === "SCRAPPED" ? "Złomowanie stalowe / utylizacja" : "Odpis w koszty (strata)",
                                isExcluded: false
                            };
                        });
                        setItems(mapped);
                        return [3 /*break*/, 5];
                    case 3:
                        err_1 = _a.sent();
                        console.error("Błąd wczytywania inwentarza:", err_1);
                        return [3 /*break*/, 5];
                    case 4:
                        setIsLoadingInventory(false);
                        return [7 /*endfinally*/];
                    case 5: return [2 /*return*/];
                }
            });
        }); };
        loadData();
    }, [isOpen, initialDebts]);
    if (!isOpen)
        return null;
    // Zmiana ilości
    var handleQtyChange = function (id, newQty) {
        setItems(function (prev) { return prev.map(function (item) {
            if (item.id === id) {
                var q = Math.max(1, newQty);
                var unitPrice = item.quantity > 0 ? item.estimatedCost / item.quantity : 0;
                return __assign(__assign({}, item), { quantity: q, estimatedCost: Math.round(unitPrice * q) });
            }
            return item;
        }); });
    };
    // Zmiana przyczyny lub sposobu
    var handleFieldChange = function (id, field, val) {
        setItems(function (prev) { return prev.map(function (item) {
            var _a;
            return item.id === id ? __assign(__assign({}, item), (_a = {}, _a[field] = val, _a)) : item;
        }); });
    };
    // Podmiana pozycji z bazy PESAM
    var handleSelectInventoryReplacement = function (itemId, newInv) {
        setItems(function (prev) { return prev.map(function (item) {
            if (item.id === itemId) {
                var currentStock = newInv.type === "UNIQUE" ? (newInv.status === "sprawne" ? 1 : 0) : (newInv.totalQuantity || 0);
                var price = newInv.purchasePrice || item.estimatedCost;
                return __assign(__assign({}, item), { inventoryId: newInv.id, name: newInv.name, inventoryNumber: newInv.inventoryNumber || "BRAK", unit: newInv.unit || item.unit, currentStock: currentStock, estimatedCost: price * item.quantity });
            }
            return item;
        }); });
        setEditingItemId(null);
        setSearchQuery("");
    };
    // Łączna wartość likwidacji
    var totalLiquidationValue = items.filter(function (i) { return !i.isExcluded; }).reduce(function (sum, i) { return sum + (i.estimatedCost || 0); }, 0);
    // ZATWIERDZENIE LIKWIDACJI I ZDJĘCIE ZE STANÓW
    var handleExecuteLiquidation = function () { return __awaiter(_this, void 0, void 0, function () {
        var active, protocolNumber_1, nowIso_1, protocolData, error_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    active = items.filter(function (i) { return !i.isExcluded; });
                    if (active.length === 0) {
                        alert("Wszystkie pozycje zostały wykluczone. Brak składników do likwidacji.");
                        return [2 /*return*/];
                    }
                    if (!window.confirm("\u26A0\uFE0F POTWIERDZENIE LIKWIDACJI MAJ\u0104TKU\n\nCzy na pewno zatwierdzasz spisanie ".concat(active.length, " pozycji o \u0142\u0105cznej warto\u015Bci ").concat(totalLiquidationValue, " z\u0142?\n\nSystem zaktualizuje stany magazynowe w bazie i wygeneruje Protok\u00F3\u0142 Likwidacji (PL) do podpisu Prezesa."))) {
                        return [2 /*return*/];
                    }
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    protocolNumber_1 = "PL-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                    nowIso_1 = new Date().toISOString();
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var _i, active_1, item, itemRef, itemSnap, data, historyEntry, currentTotal, currentAvail, toDeduct, historyEntry, protocolDocRef;
                            var _a, _b;
                            return __generator(this, function (_c) {
                                switch (_c.label) {
                                    case 0:
                                        _i = 0, active_1 = active;
                                        _c.label = 1;
                                    case 1:
                                        if (!(_i < active_1.length)) return [3 /*break*/, 4];
                                        item = active_1[_i];
                                        if (!item.inventoryId || item.inventoryId.startsWith("manual-"))
                                            return [3 /*break*/, 3];
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.inventoryId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemSnap = _c.sent();
                                        if (!itemSnap.exists())
                                            return [3 /*break*/, 3];
                                        data = itemSnap.data();
                                        if (data.type === "UNIQUE") {
                                            historyEntry = {
                                                date: nowIso_1,
                                                type: "LIKWIDACJA",
                                                description: "Likwidacja sprz\u0119tu wg Protoko\u0142u ".concat(protocolNumber_1, " (Budowa: ").concat(siteName, "). Przyczyna: ").concat(item.reason),
                                                person: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Magazynier"
                                            };
                                            transaction.update(itemRef, (_a = {
                                                    status: item.disposalMethod.toLowerCase().includes("złom") ? "złomowane" : "zagubione",
                                                    currentLocation: "UTYLIZACJA / ZŁOM (Spisano)",
                                                    availableQuantity: 0,
                                                    history: __spreadArray(__spreadArray([], (data.history || []), true), [historyEntry], false)
                                                },
                                                _a["allocations.".concat(siteId)] = 0,
                                                _a));
                                        }
                                        else {
                                            currentTotal = data.totalQuantity || 0;
                                            currentAvail = data.availableQuantity || 0;
                                            toDeduct = item.quantity;
                                            historyEntry = {
                                                date: nowIso_1,
                                                type: "LIKWIDACJA",
                                                description: "Zdj\u0119to ze stanu ".concat(toDeduct, " ").concat(item.unit, " wg Protoko\u0142u ").concat(protocolNumber_1, " (Budowa: ").concat(siteName, ")."),
                                                person: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Magazynier"
                                            };
                                            transaction.update(itemRef, (_b = {
                                                    totalQuantity: Math.max(0, currentTotal - toDeduct),
                                                    availableQuantity: Math.max(0, currentAvail - toDeduct),
                                                    history: __spreadArray(__spreadArray([], (data.history || []), true), [historyEntry], false)
                                                },
                                                _b["allocations.".concat(siteId)] = 0,
                                                _b));
                                        }
                                        _c.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        protocolDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        transaction.set(protocolDocRef, {
                                            protocolId: protocolNumber_1,
                                            type: "LIKWIDACJA",
                                            sourceId: siteId,
                                            sourceName: siteName,
                                            destinationId: "UTYLIZACJA",
                                            destinationName: "Złom / Likwidacja Majątku",
                                            createdAt: nowIso_1,
                                            documentDate: nowIso_1.split("T")[0],
                                            createdBy: user === null || user === void 0 ? void 0 : user.uid,
                                            createdByName: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Magazynier",
                                            status: "ZAAKCEPTOWANY",
                                            closeoutId: closeoutId,
                                            totalValue: totalLiquidationValue,
                                            notes: committeeNotes,
                                            items: active.map(function (i) { return ({
                                                inventoryId: i.inventoryId,
                                                name: i.name,
                                                inventoryNumber: i.inventoryNumber,
                                                quantity: i.quantity,
                                                unit: i.unit,
                                                estimatedCost: i.estimatedCost,
                                                reason: i.reason,
                                                disposalMethod: i.disposalMethod
                                            }); })
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    protocolData = {
                        protocolNumber: protocolNumber_1,
                        documentDate: new Date().toLocaleDateString("pl-PL"),
                        siteName: siteName,
                        siteId: siteId,
                        closeoutId: closeoutId,
                        createdByName: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Magazynier",
                        managerName: managerName,
                        directorName: directorName,
                        items: active,
                        totalValue: totalLiquidationValue,
                        committeeNotes: committeeNotes,
                        isApprovedByDirector: false
                    };
                    setCreatedProtocol(protocolData);
                    setIsPrintProtocolOpen(true);
                    if (onLiquidationComplete) {
                        onLiquidationComplete(protocolData);
                    }
                    alert("\u2705 LIKWIDACJA ZATWIERDZONA!\n\nStany magazynowe zosta\u0142y zaktualizowane, a Protok\u00F3\u0142 Likwidacji nr ".concat(protocolNumber_1, " wygenerowany do podpisu Prezesa."));
                    return [3 /*break*/, 5];
                case 3:
                    error_1 = _a.sent();
                    console.error("Błąd podczas zatwierdzania likwidacji:", error_1);
                    alert("Błąd operacji likwidacji: " + error_1);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    return (<div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 flex justify-center p-3 sm:p-6 animate-fade-in">
            <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl flex flex-col overflow-hidden my-auto max-h-[92vh]">
                
                {/* NAGŁÓWEK OKNA */}
                <div className="bg-gradient-to-r from-red-900 via-slate-900 to-slate-900 text-white p-5 px-6 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <span className="text-3xl">⚖️</span>
                        <div>
                            <h2 className="font-black text-base uppercase tracking-wider">
                                Weryfikacja Likwidacji Magazynowej i Zdjęcie ze Stanu
                            </h2>
                            <p className="text-xs text-red-200 mt-0.5">
                                Inwestycja: <b>{siteName}</b> • Magazynier weryfikuje stany przed fizycznym wykreśleniem majątku
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white text-lg font-bold p-1 px-3 rounded-lg hover:bg-slate-800 transition">
                        ✕
                    </button>
                </div>

                {/* ZAWARTOŚĆ OKNA */}
                <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
                    
                    {/* INSTRUKCJA DLA MAGAZYNIERA */}
                    <div className="bg-amber-50 border-l-4 border-amber-500 p-3.5 rounded-r-xl text-amber-950 flex items-start gap-3">
                        <span className="text-xl">⚠️</span>
                        <div>
                            <p className="font-bold text-xs">Uwaga Magazynierze:</p>
                            <p className="text-[11px] text-amber-900 mt-0.5 leading-relaxed">
                                System przygotował pozycje spisane w audycie jako <b>Strata</b> lub <b>Złomowanie</b>. Sprawdź aktualny stan w bazie, zweryfikuj czy powiązano właściwe urządzenie, skoryguj ilości i wybierz sposób kasacji. Dopiero po Twoim zatwierdzeniu sprzęt zostanie odliczony ze stanu magazynu, a gotowy dokument trafi do podpisu Prezesa Zarządu.
                            </p>
                        </div>
                    </div>

                    {isLoadingInventory ? (<div className="p-8 text-center text-slate-500 animate-pulse font-bold">
                            Ładowanie stanów magazynowych z bazy PESAM...
                        </div>) : items.length === 0 ? (<div className="p-8 text-center text-slate-500 font-bold bg-slate-50 rounded-2xl border">
                            Brak pozycji zakwalifikowanych do likwidacji (brak bezpośrednich strat i złomowania).
                        </div>) : (<div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <h3 className="font-black text-xs uppercase tracking-wider text-slate-700">
                                    Pozycje do likwidacji ({items.filter(function (i) { return !i.isExcluded; }).length} z {items.length}):
                                </h3>
                                <span className="font-mono font-black text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-lg">
                                    Łączna wartość: {totalLiquidationValue} zł
                                </span>
                            </div>

                            {/* LISTA KAFELKÓW POZYCJI DO LIKWIDACJI */}
                            <div className="space-y-3">
                                {items.map(function (item, idx) { return (<div key={item.id} className={"p-4 rounded-2xl border transition ".concat(item.isExcluded
                    ? "bg-slate-100 border-slate-200 opacity-50"
                    : "bg-white border-slate-200 shadow-sm hover:border-slate-300")}>
                                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                            
                                            {/* DANE SPRZĘTU */}
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-900 text-sm">{item.name}</span>
                                                    <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold">
                                                        Nr: {item.inventoryNumber}
                                                    </span>
                                                    <span className="text-[10px] bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded font-bold">
                                                        Stan w bazie: <b>{item.currentStock} {item.unit}</b>
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-2 mt-1">
                                                    <button type="button" onClick={function () {
                    setEditingItemId(item.id);
                    setSearchQuery("");
                }} className="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer">
                                                        🔄 Podmień / powiąż inną pozycję z magazynu
                                                    </button>
                                                </div>
                                            </div>

                                            {/* STEROWANIE ILOŚCIĄ I WARTOŚCIĄ */}
                                            <div className="flex flex-wrap items-center gap-2">
                                                {/* Edycja ilości */}
                                                <div className="flex items-center gap-1 bg-slate-50 border rounded-xl px-2 py-1">
                                                    <span className="text-[10px] font-bold text-slate-400">Do zdjęcia:</span>
                                                    <input type="number" min="1" value={item.quantity} onChange={function (e) { return handleQtyChange(item.id, parseInt(e.target.value) || 1); }} className="w-14 text-center font-black text-red-700 bg-transparent outline-none text-xs"/>
                                                    <span className="text-[10px] text-slate-500">{item.unit}</span>
                                                </div>

                                                {/* Wartość */}
                                                <div className="flex items-center gap-1 bg-slate-50 border rounded-xl px-2 py-1">
                                                    <span className="text-[10px] font-bold text-slate-400">Wartość:</span>
                                                    <input type="number" min="0" value={item.estimatedCost} onChange={function (e) { return handleFieldChange(item.id, "estimatedCost", Math.max(0, parseInt(e.target.value) || 0)); }} className="w-16 text-center font-black text-slate-800 bg-transparent outline-none text-xs"/>
                                                    <span className="text-[10px] text-slate-500">zł</span>
                                                </div>

                                                {/* Wyklucz / Włącz */}
                                                <button type="button" onClick={function () { return handleFieldChange(item.id, "isExcluded", !item.isExcluded); }} className={"px-3 py-1.5 rounded-xl font-bold text-[10px] uppercase transition cursor-pointer ".concat(item.isExcluded
                    ? "bg-slate-300 text-slate-700 hover:bg-slate-400"
                    : "bg-red-50 text-red-700 hover:bg-red-100 border border-red-200")}>
                                                    {item.isExcluded ? "➕ Przywróć" : "✕ Pomiń"}
                                                </button>
                                            </div>
                                        </div>

                                        {/* POWÓD I SPOSÓB KASACJI */}
                                        {!item.isExcluded && (<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100">
                                                <div>
                                                    <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                                                        Przyczyna likwidacji (uzasadnienie):
                                                    </label>
                                                    <input type="text" value={item.reason} onChange={function (e) { return handleFieldChange(item.id, "reason", e.target.value); }} placeholder="np. Spalony silnik, brak możliwości regeneracji..." className="w-full p-2 border rounded-xl text-xs bg-slate-50 focus:bg-white outline-none focus:border-red-400"/>
                                                </div>
                                                <div>
                                                    <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                                                        Sposób fizycznej kasacji:
                                                    </label>
                                                    <select value={item.disposalMethod} onChange={function (e) { return handleFieldChange(item.id, "disposalMethod", e.target.value); }} className="w-full p-2 border rounded-xl text-xs bg-slate-50 focus:bg-white outline-none focus:border-red-400 font-bold text-slate-800 cursor-pointer">
                                                        <option value="Złomowanie stalowe / kontener złomu">Złomowanie stalowe / kontener złomu</option>
                                                        <option value="Utylizacja odpadów / elektrośmieci">Utylizacja odpadów / elektrośmieci</option>
                                                        <option value="Odpis w koszty (utrata na budowie)">Odpis w koszty (utrata na budowie)</option>
                                                        <option value="Demontaż na części zamienne do innych maszyn">Demontaż na części zamienne</option>
                                                    </select>
                                                </div>
                                            </div>)}

                                        {/* WYSZUKIWARKA PODMIANY POZYCJI W BAZIE */}
                                        {editingItemId === item.id && (<div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-2xl space-y-2">
                                                <div className="flex justify-between items-center">
                                                    <span className="font-bold text-blue-900 text-xs">Wybierz właściwy sprzęt z kartoteki PESAM:</span>
                                                    <button type="button" onClick={function () { return setEditingItemId(null); }} className="text-blue-600 hover:text-blue-800 font-bold text-[10px]">
                                                        Anuluj podmianę ✕
                                                    </button>
                                                </div>
                                                <input type="text" placeholder="Wpisz nazwę lub numer magazynowy..." value={searchQuery} onChange={function (e) { return setSearchQuery(e.target.value); }} className="w-full p-2 border rounded-xl bg-white text-xs outline-none focus:border-blue-500 font-bold" autoFocus/>
                                                <div className="max-h-40 overflow-y-auto space-y-1 bg-white border rounded-xl p-1">
                                                    {inventoryItems
                        .filter(function (inv) {
                        var _a, _b;
                        var q = searchQuery.toLowerCase().trim();
                        if (!q)
                            return true;
                        return ((_a = inv.name) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(q)) || ((_b = inv.inventoryNumber) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(q));
                    })
                        .slice(0, 10)
                        .map(function (inv) { return (<div key={inv.id} onClick={function () { return handleSelectInventoryReplacement(item.id, inv); }} className="p-2 hover:bg-blue-100 rounded-lg cursor-pointer flex justify-between items-center text-xs transition">
                                                                <div>
                                                                    <p className="font-bold text-slate-800">{inv.name}</p>
                                                                    <p className="text-[10px] text-slate-500 font-mono">Nr: {inv.inventoryNumber || "-"}</p>
                                                                </div>
                                                                <span className="font-bold text-blue-800 text-[10px]">
                                                                    Stan: {inv.type === "UNIQUE" ? (inv.status === "sprawne" ? "1 szt." : "0 szt.") : "".concat(inv.totalQuantity || 0, " ").concat(inv.unit || "szt.")}
                                                                </span>
                                                            </div>); })}
                                                </div>
                                            </div>)}
                                    </div>); })}
                            </div>

                            {/* WNIOSKI KOMISJI LIKWIDACYJNEJ */}
                            <div className="pt-2">
                                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                                    Wnioski i uwagi Komisji Likwidacyjnej:
                                </label>
                                <textarea rows={2} value={committeeNotes} onChange={function (e) { return setCommitteeNotes(e.target.value); }} className="w-full p-3 border rounded-2xl bg-slate-50 focus:bg-white text-xs outline-none focus:border-red-400 font-medium"/>
                            </div>
                        </div>)}
                </div>

                {/* STOPKA OKNA */}
                <div className="p-4 px-6 border-t bg-slate-100 flex flex-col sm:flex-row justify-between items-center gap-3">
                    <p className="text-[11px] text-slate-500">
                        Zalogowany: <b>{user === null || user === void 0 ? void 0 : user.firstName} {user === null || user === void 0 ? void 0 : user.lastName}</b> (Magazynier)
                    </p>
                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-xs uppercase">
                            Zamknij
                        </button>
                        <button type="button" onClick={handleExecuteLiquidation} disabled={isSubmitting || items.filter(function (i) { return !i.isExcluded; }).length === 0} className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl text-xs uppercase shadow-lg shadow-red-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer">
                            {isSubmitting ? "Zdejmowanie ze stanu..." : "💾 Zatwierdź Likwidację i Zdejmij ze Stanu"}
                        </button>
                    </div>
                </div>

            </div>

            {/* DEDYKOWANY PROTOKÓŁ LIKWIDACJI DO DRUKU */}
            {createdProtocol && (<PrintableLiquidationProtocol_1.default protocol={createdProtocol} isOpen={isPrintProtocolOpen} onClose={function () { return setIsPrintProtocolOpen(false); }}/>)}
        </div>);
}
