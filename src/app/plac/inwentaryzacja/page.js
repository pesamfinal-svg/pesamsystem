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
exports.default = PlacInwentaryzacjaPage;
var react_1 = require("react");
var link_1 = require("next/link");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var CACHE_KEY = "pesam_plac_inventory_cache";
function PlacInwentaryzacjaPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)([]), items = _a[0], setItems = _a[1];
    var _b = (0, react_1.useState)("UNIQUE"), activeTab = _b[0], setActiveTab = _b[1];
    var _c = (0, react_1.useState)(true), isOnline = _c[0], setIsOnline = _c[1];
    var _d = (0, react_1.useState)(false), isLoading = _d[0], setIsLoading = _d[1];
    var _e = (0, react_1.useState)(""), search = _e[0], setSearch = _e[1];
    var _f = (0, react_1.useState)("ALL"), statusFilter = _f[0], setStatusFilter = _f[1];
    var _g = (0, react_1.useState)(null), toast = _g[0], setToast = _g[1];
    // Modal Wpisu Serwisowego (UNIQUE)
    var _h = (0, react_1.useState)(null), serviceItem = _h[0], setServiceItem = _h[1];
    var _j = (0, react_1.useState)({
        date: new Date().toISOString().split("T")[0],
        newStatus: "sprawne",
        description: "",
        cost: "",
    }), serviceForm = _j[0], setServiceForm = _j[1];
    var _k = (0, react_1.useState)(false), isServiceSubmitting = _k[0], setIsServiceSubmitting = _k[1];
    // Modal Korekty Stanu (BULK)
    var _l = (0, react_1.useState)(null), adjustItem = _l[0], setAdjustItem = _l[1];
    var _m = (0, react_1.useState)("PATH_A"), adjustType = _m[0], setAdjustType = _m[1];
    var _o = (0, react_1.useState)("ADD"), pathAAction = _o[0], setPathAAction = _o[1];
    var _p = (0, react_1.useState)(""), adjustQty = _p[0], setAdjustQty = _p[1];
    var _q = (0, react_1.useState)(false), isAdjustSubmitting = _q[0], setIsAdjustSubmitting = _q[1];
    // Lightbox dla powiększenia zdjęcia
    var _r = (0, react_1.useState)(null), lightboxUrl = _r[0], setLightboxUrl = _r[1];
    var showToast = function (text, type) {
        if (type === void 0) { type = "ok"; }
        setToast({ text: text, type: type });
        setTimeout(function () { return setToast(null); }, 3500);
    };
    // Monitorowanie sieci
    (0, react_1.useEffect)(function () {
        if (typeof window === "undefined")
            return;
        setIsOnline(navigator.onLine);
        var handleOnline = function () { return setIsOnline(true); };
        var handleOffline = function () { return setIsOnline(false); };
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        return function () {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);
    // Wczytanie z pamięci telefonu
    var loadFromCache = function () {
        try {
            var raw = localStorage.getItem(CACHE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (Array.isArray(parsed))
                    setItems(parsed);
            }
        }
        catch (e) {
            console.warn("Błąd odczytu pamięci inwentaryzacji:", e);
        }
    };
    // Pobieranie świeżych danych
    var fetchItems = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, list, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (typeof navigator !== "undefined" && !navigator.onLine) {
                        setIsOnline(false);
                        return [2 /*return*/];
                    }
                    setIsLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name", "asc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    list = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setItems(list);
                    setIsOnline(true);
                    try {
                        localStorage.setItem(CACHE_KEY, JSON.stringify(list));
                    }
                    catch (e) {
                        console.warn("Błąd zapisu cache inwentaryzacji:", e);
                    }
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _a.sent();
                    console.error("Błąd pobierania inwentaryzacji:", err_1);
                    showToast("Nie udało się pobrać danych z bazy", "error");
                    return [3 /*break*/, 5];
                case 4:
                    setIsLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        loadFromCache();
        if (typeof navigator !== "undefined" && navigator.onLine) {
            fetchItems();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // --- OBSŁUGA SERWISU (UNIQUE) ---
    var openServiceModal = function (item) {
        var _a;
        setServiceItem(item);
        setServiceForm({
            date: new Date().toISOString().split("T")[0],
            newStatus: ((_a = item.status) === null || _a === void 0 ? void 0 : _a.toLowerCase()) || "sprawne",
            description: "",
            cost: "",
        });
    };
    var handleServiceSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var updatedList, err_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!serviceItem)
                        return [2 /*return*/];
                    if (!isOnline) {
                        showToast("Brak połączenia z internetem – zmiana wymaga sieci", "warn");
                        return [2 /*return*/];
                    }
                    setIsServiceSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, historyRef, desc, entryDateIso;
                            return __generator(this, function (_a) {
                                itemRef = (0, firestore_1.doc)(config_1.db, "inventory", serviceItem.id);
                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(serviceItem.id, "/history")));
                                transaction.update(itemRef, { status: serviceForm.newStatus.toLowerCase() });
                                desc = serviceForm.description.trim() || "Zmiana statusu / Wpis serwisowy (mobilnie)";
                                if (serviceForm.cost.trim()) {
                                    desc += " | Koszt: ".concat(serviceForm.cost, " PLN");
                                }
                                entryDateIso = serviceForm.date
                                    ? new Date("".concat(serviceForm.date, "T12:00:00")).toISOString()
                                    : new Date().toISOString();
                                transaction.set(historyRef, {
                                    date: entryDateIso,
                                    documentDate: serviceForm.date || entryDateIso.split("T")[0],
                                    type: "SERWIS",
                                    description: desc,
                                    status: serviceForm.newStatus.toLowerCase(),
                                    user: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Pracownik placu (mobilnie)",
                                });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    updatedList = items.map(function (i) {
                        return i.id === serviceItem.id
                            ? __assign(__assign({}, i), { status: serviceForm.newStatus.toLowerCase() }) : i;
                    });
                    setItems(updatedList);
                    try {
                        localStorage.setItem(CACHE_KEY, JSON.stringify(updatedList));
                    }
                    catch (err) {
                        console.warn(err);
                    }
                    showToast("\u2705 Status zaktualizowany na: ".concat(serviceForm.newStatus.toUpperCase()), "ok");
                    setServiceItem(null);
                    return [3 /*break*/, 5];
                case 3:
                    err_2 = _a.sent();
                    console.error(err_2);
                    showToast("Błąd zapisu wpisu serwisowego: " + (err_2.message || err_2), "error");
                    return [3 /*break*/, 5];
                case 4:
                    setIsServiceSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // --- OBSŁUGA KOREKTY STANU (BULK) ---
    var openAdjustModal = function (item) {
        setAdjustItem(item);
        setAdjustType("PATH_A");
        setPathAAction("ADD");
        setAdjustQty("");
    };
    var handleAdjustSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var qtyNum, finalAvailable_1, finalTotal_1, updatedList, err_3;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!adjustItem || !adjustQty || Number(adjustQty) <= 0) {
                        showToast("Podaj poprawną liczbę większą od zera", "warn");
                        return [2 /*return*/];
                    }
                    if (!isOnline) {
                        showToast("Brak sieci – korekta stanu wymaga połączenia z bazą", "warn");
                        return [2 /*return*/];
                    }
                    setIsAdjustSubmitting(true);
                    qtyNum = Number(adjustQty);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    finalAvailable_1 = 0;
                    finalTotal_1 = 0;
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, itemDoc, data, newAvailable, newTotal, allocations, sumAllocations, historyRef, desc;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", adjustItem.id);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 1:
                                        itemDoc = _a.sent();
                                        if (!itemDoc.exists())
                                            throw new Error("Przedmiot nie istnieje w bazie!");
                                        data = itemDoc.data();
                                        newAvailable = Number(data.availableQuantity || 0);
                                        newTotal = Number(data.totalQuantity || 0);
                                        if (adjustType === "PATH_A") {
                                            if (pathAAction === "ADD") {
                                                newAvailable += qtyNum;
                                                newTotal += qtyNum;
                                            }
                                            else {
                                                newAvailable -= qtyNum;
                                                newTotal -= qtyNum;
                                                if (newAvailable < 0) {
                                                    throw new Error("Nie mo\u017Cesz odj\u0105\u0107 ".concat(qtyNum, " szt., poniewa\u017C na magazynie dost\u0119pnych jest tylko ").concat(data.availableQuantity, " szt.!"));
                                                }
                                                if (newTotal < 0)
                                                    newTotal = 0;
                                            }
                                        }
                                        else {
                                            allocations = data.allocations || {};
                                            sumAllocations = Object.values(allocations).reduce(function (sum, val) { return sum + (val || 0); }, 0);
                                            newAvailable = qtyNum;
                                            newTotal = qtyNum + sumAllocations;
                                        }
                                        finalAvailable_1 = newAvailable;
                                        finalTotal_1 = newTotal;
                                        transaction.update(itemRef, {
                                            availableQuantity: newAvailable,
                                            totalQuantity: newTotal,
                                        });
                                        historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(adjustItem.id, "/history")));
                                        desc = adjustType === "PATH_A"
                                            ? "".concat(pathAAction === "ADD" ? "Dostawa / Dopisanie" : "Likwidacja / Odpisanie", " ilo\u015Bci o: ").concat(qtyNum, " szt. Stan po korekcie: ").concat(newAvailable, " (Dost\u0119pne) / ").concat(newTotal, " (Suma)")
                                            : "Spis z natury na placu. Ustawiono fizyczny stan placu na: ".concat(qtyNum, " szt. Stan po korekcie: ").concat(newAvailable, " (Dost\u0119pne) / ").concat(newTotal, " (Suma)");
                                        transaction.set(historyRef, {
                                            date: new Date().toISOString(),
                                            type: "KOREKTA",
                                            description: desc,
                                            status: data.status || "sprawne",
                                            user: user ? "".concat(user.firstName, " ").concat(user.lastName) : "Pracownik placu (mobilnie)",
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    updatedList = items.map(function (i) {
                        return i.id === adjustItem.id
                            ? __assign(__assign({}, i), { availableQuantity: finalAvailable_1, totalQuantity: finalTotal_1 }) : i;
                    });
                    setItems(updatedList);
                    try {
                        localStorage.setItem(CACHE_KEY, JSON.stringify(updatedList));
                    }
                    catch (err) {
                        console.warn(err);
                    }
                    showToast("✅ Stan magazynowy został pomyślnie zaktualizowany!", "ok");
                    setAdjustItem(null);
                    setAdjustQty("");
                    return [3 /*break*/, 5];
                case 3:
                    err_3 = _a.sent();
                    console.error(err_3);
                    showToast(err_3.message || "Błąd podczas korekty stanu", "error");
                    return [3 /*break*/, 5];
                case 4:
                    setIsAdjustSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Filtrowanie listy
    var filteredItems = (0, react_1.useMemo)(function () {
        var q = search.trim().toLowerCase();
        return items.filter(function (item) {
            var _a, _b, _c, _d, _e;
            // Filtr typu
            if (item.type !== activeTab)
                return false;
            // Filtr statusu dla UNIQUE
            if (activeTab === "UNIQUE" && statusFilter !== "ALL") {
                var itemSt = (item.status || "sprawne").toLowerCase();
                if (itemSt !== statusFilter.toLowerCase())
                    return false;
            }
            if (!q)
                return true;
            var inName = (_a = item.name) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(q);
            var inInv = (_b = item.inventoryNumber) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(q);
            var inCat = (_c = item.category) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes(q);
            var inSub = (_d = item.subcategory) === null || _d === void 0 ? void 0 : _d.toLowerCase().includes(q);
            var inLoc = (_e = item.currentLocation) === null || _e === void 0 ? void 0 : _e.toLowerCase().includes(q);
            return Boolean(inName || inInv || inCat || inSub || inLoc);
        });
    }, [items, activeTab, statusFilter, search]);
    var uniqueCount = (0, react_1.useMemo)(function () { return items.filter(function (i) { return i.type === "UNIQUE"; }).length; }, [items]);
    var bulkCount = (0, react_1.useMemo)(function () { return items.filter(function (i) { return i.type === "BULK"; }).length; }, [items]);
    return (<div className="min-h-screen bg-slate-950 text-white font-sans pb-24 select-none">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 shadow-xl">
        <div className="flex items-center justify-between gap-2 px-4 py-3 max-w-xl mx-auto">
          <link_1.default href="/plac" className="shrink-0 flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200 active:scale-95 transition">
            <span>🔙</span>
            <span>Menu</span>
          </link_1.default>

          <div className="flex-1 min-w-0 text-center">
            <h1 className="text-base font-black tracking-wide text-white uppercase truncate">
              📊 Inwentaryzacja & Narzędzia
            </h1>
            <p className="text-[11px] font-bold text-emerald-400 truncate">
              Katalog sprzętu & korekty stanów
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className={"text-[10px] font-black rounded-full px-2 py-0.5 border uppercase tracking-wider ".concat(isOnline
            ? "border-emerald-700/60 bg-emerald-950/80 text-emerald-400"
            : "border-amber-700/60 bg-amber-950/80 text-amber-400")}>
              {isOnline ? "🟢 Online" : "🟠 Offline"}
            </span>
            <button type="button" onClick={fetchItems} disabled={isLoading || !isOnline} aria-label="Odśwież" className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 transition disabled:opacity-40">
              <span className={isLoading ? "inline-block animate-spin text-sm" : "text-sm"}>
                🔄
              </span>
            </button>
          </div>
        </div>

        {/* Zakładki: Narzędzia (UNIQUE) vs Elementy / Rusztowania (BULK) */}
        <div className="px-4 pb-2.5 max-w-xl mx-auto">
          <div className="flex gap-1.5 bg-slate-950/70 p-1 rounded-2xl border border-slate-800">
            <button type="button" onClick={function () { return setActiveTab("UNIQUE"); }} className={"flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ".concat(activeTab === "UNIQUE"
            ? "bg-amber-500 text-slate-950 shadow-md"
            : "text-slate-300 hover:text-white")}>
              <span>🔧 Narzędzia (Unikalne)</span>
              <span className={"text-[10px] px-1.5 py-0.2 rounded-full ".concat(activeTab === "UNIQUE"
            ? "bg-slate-950/20 text-slate-950 font-black"
            : "bg-slate-800 text-slate-300")}>
                {uniqueCount}
              </span>
            </button>
            <button type="button" onClick={function () { return setActiveTab("BULK"); }} className={"flex-1 py-2 px-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ".concat(activeTab === "BULK"
            ? "bg-emerald-600 text-white shadow-md"
            : "text-slate-300 hover:text-white")}>
              <span>🧱 Rusztowania / BULK</span>
              <span className={"text-[10px] px-1.5 py-0.2 rounded-full ".concat(activeTab === "BULK"
            ? "bg-white/20 text-white font-black"
            : "bg-slate-800 text-slate-300")}>
                {bulkCount}
              </span>
            </button>
          </div>

          {/* Wyszukiwarka */}
          <div className="mt-2.5 relative">
            <input type="search" value={search} onChange={function (e) { return setSearch(e.target.value); }} placeholder={activeTab === "UNIQUE"
            ? "Szukaj narzędzia, nr mag np. 235, marki..."
            : "Szukaj elementu, ramki, rusztowania..."} className="w-full rounded-xl border border-slate-700/80 bg-slate-800/90 px-3.5 py-2 pl-9 text-xs text-white placeholder:text-slate-400 focus:border-amber-500 focus:outline-none transition"/>
            <span className="absolute left-3 top-2.5 text-xs text-slate-400">🔍</span>
            {search && (<button onClick={function () { return setSearch(""); }} className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-white">
                ✕
              </button>)}
          </div>

          {/* Szybkie filtry statusu dla UNIQUE */}
          {activeTab === "UNIQUE" && (<div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {[
                { key: "ALL", label: "Wszystkie" },
                { key: "sprawne", label: "✅ Sprawne" },
                { key: "uszkodzone", label: "❌ Uszkodzone" },
                { key: "do przeglądu", label: "⚠️ Do przeglądu" },
            ].map(function (f) { return (<button key={f.key} onClick={function () { return setStatusFilter(f.key); }} className={"shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ".concat(statusFilter === f.key
                    ? "bg-amber-500 border-amber-400 text-slate-950 font-black shadow"
                    : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700")}>
                  {f.label}
                </button>); })}
            </div>)}
        </div>
      </header>

      {/* Toast Alert */}
      {toast && (<div role="status" className={"fixed bottom-4 left-4 right-4 max-w-md mx-auto z-50 rounded-2xl px-4 py-3 text-xs font-black shadow-2xl border flex items-center justify-between animate-bounce ".concat(toast.type === "ok"
                ? "bg-emerald-950 border-emerald-600 text-emerald-300"
                : toast.type === "warn"
                    ? "bg-amber-950 border-amber-600 text-amber-300"
                    : "bg-red-950 border-red-600 text-red-300")}>
          <span>{toast.text}</span>
          <button onClick={function () { return setToast(null); }} className="ml-2 font-bold opacity-80 hover:opacity-100">
            ✕
          </button>
        </div>)}

      {/* Główna lista urządzeń / elementów */}
      <main className="px-4 pt-3.5 space-y-3 max-w-xl mx-auto">
        {filteredItems.length === 0 ? (<div className="rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center mt-6">
            <p className="text-4xl mb-3">🔍</p>
            <h3 className="text-base font-black text-slate-200">Brak pozycji spełniających kryteria</h3>
            <p className="text-xs text-slate-400 mt-1">
              Zmień wyszukiwaną frazę lub status w filtrach powyżej.
            </p>
          </div>) : (filteredItems.map(function (item) {
            var isUnique = item.type === "UNIQUE";
            var statusLower = (item.status || "sprawne").toLowerCase();
            return (<div key={item.id} className="rounded-3xl border border-slate-800/90 bg-slate-900 p-4 shadow-lg flex flex-col justify-between relative overflow-hidden transition hover:border-slate-700">
                <div className="flex gap-3">
                  {/* Miniatura zdjęcia */}
                  <div onClick={function () { return item.imageUrl && setLightboxUrl(item.imageUrl); }} className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 shrink-0 overflow-hidden flex items-center justify-center cursor-pointer relative">
                    {item.imageUrl ? (<img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover"/>) : (<span className="text-2xl">{isUnique ? "🔧" : "🧱"}</span>)}
                  </div>

                  {/* Informacje o sprzęcie */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      {isUnique && (<span className="font-mono text-[11px] font-black text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-lg border border-amber-500/30">
                          NR: {item.inventoryNumber || "BRAK"}
                        </span>)}
                      {!isUnique && (<span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          {item.subcategory || item.category || "ELEMENT BULK"}
                        </span>)}

                      {/* Status dla UNIQUE */}
                      {isUnique && (<span className={"text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider border ".concat(statusLower === "sprawne"
                        ? "bg-emerald-950 text-emerald-400 border-emerald-700/60"
                        : statusLower === "uszkodzone"
                            ? "bg-red-950 text-red-400 border-red-700/60"
                            : "bg-amber-950 text-amber-400 border-amber-700/60")}>
                          {statusLower}
                        </span>)}
                    </div>

                    <h2 className="text-sm font-black text-white leading-snug line-clamp-2">
                      {item.name}
                    </h2>

                    <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                      <span className="truncate">
                        📍 {item.currentLocation || "MAGAZYN PESAM"}
                      </span>
                      {!isUnique && (<span className="font-black text-emerald-400 whitespace-nowrap bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-700/50">
                          {item.availableQuantity} / {item.totalQuantity} {item.unit || "szt."}
                        </span>)}
                    </div>
                  </div>
                </div>

                {/* Duży przycisk akcji dotykowej */}
                <div className="mt-3.5 pt-2.5 border-t border-slate-800">
                  {isUnique ? (<button type="button" onClick={function () { return openServiceModal(item); }} className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition">
                      <span>🛠️ Zmień status / Wpis serwisowy</span>
                    </button>) : (<button type="button" onClick={function () { return openAdjustModal(item); }} className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition">
                      <span>⚙️ Korekta Stanu Magazynu</span>
                    </button>)}
                </div>
              </div>);
        }))}
      </main>

      {/* MODAL 1: Wpis Serwisowy (UNIQUE) */}
      {serviceItem && (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fade-in" onClick={function () { return !isServiceSubmitting && setServiceItem(null); }} role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl" onClick={function (e) { return e.stopPropagation(); }}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🛠️</span>
                <div>
                  <h3 className="text-sm font-black text-white uppercase">Wpis Serwisowy</h3>
                  <p className="text-[10px] text-amber-400 font-mono">
                    Nr: {serviceItem.inventoryNumber || "BRAK"}
                  </p>
                </div>
              </div>
              <button onClick={function () { return setServiceItem(null); }} className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 font-bold flex items-center justify-center text-xs">
                ✕
              </button>
            </div>

            <p className="text-xs font-bold text-slate-200 mb-3 bg-slate-800/80 p-2.5 rounded-xl border border-slate-700">
              {serviceItem.name}
            </p>

            <form onSubmit={handleServiceSubmit} className="space-y-3">
              {/* Data wykonania */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Data wykonania / wpisu:
                </label>
                <input type="date" value={serviceForm.date} onChange={function (e) { return setServiceForm(__assign(__assign({}, serviceForm), { date: e.target.value })); }} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"/>
              </div>

              {/* Nowy status */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Nowy status urządzenia:
                </label>
                <select value={serviceForm.newStatus} onChange={function (e) { return setServiceForm(__assign(__assign({}, serviceForm), { newStatus: e.target.value })); }} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white font-bold focus:border-amber-500 focus:outline-none">
                  <option value="sprawne">✅ Sprawne</option>
                  <option value="uszkodzone">❌ Uszkodzone</option>
                  <option value="do przeglądu">⚠️ Do przeglądu</option>
                </select>
              </div>

              {/* Opis / co zrobiono */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Opis operacji / naprawy (opcjonalnie):
                </label>
                <textarea rows={2} value={serviceForm.description} onChange={function (e) {
                return setServiceForm(__assign(__assign({}, serviceForm), { description: e.target.value }));
            }} placeholder="np. Wymieniono szczotki, naprawiono kabel, czyszczenie..." className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none resize-none"/>
              </div>

              {/* Koszt */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Koszt naprawy w PLN (opcjonalnie):
                </label>
                <input type="text" value={serviceForm.cost} onChange={function (e) { return setServiceForm(__assign(__assign({}, serviceForm), { cost: e.target.value })); }} placeholder="np. 45.50" className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"/>
              </div>

              <div className="pt-2 flex gap-2">
                <button type="button" onClick={function () { return setServiceItem(null); }} className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300">
                  Anuluj
                </button>
                <button type="submit" disabled={isServiceSubmitting} className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-black uppercase text-slate-950 shadow disabled:opacity-50">
                  {isServiceSubmitting ? "Zapisywanie..." : "Zapisz wpis"}
                </button>
              </div>
            </form>
          </div>
        </div>)}

      {/* MODAL 2: Korekta Stanu Magazynu (BULK) */}
      {adjustItem && (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fade-in" onClick={function () { return !isAdjustSubmitting && setAdjustItem(null); }} role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl" onClick={function (e) { return e.stopPropagation(); }}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">⚙️</span>
                <div>
                  <h3 className="text-sm font-black text-white uppercase">Korekta Stanu</h3>
                  <p className="text-[10px] text-emerald-400 font-bold">
                    Dostępne: {adjustItem.availableQuantity} / Suma: {adjustItem.totalQuantity}{" "}
                    {adjustItem.unit || "szt."}
                  </p>
                </div>
              </div>
              <button onClick={function () { return setAdjustItem(null); }} className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 font-bold flex items-center justify-center text-xs">
                ✕
              </button>
            </div>

            <p className="text-xs font-bold text-slate-200 mb-3 bg-slate-800/80 p-2.5 rounded-xl border border-slate-700">
              {adjustItem.name}
            </p>

            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              {/* Wybór ścieżki */}
              <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button type="button" onClick={function () { return setAdjustType("PATH_A"); }} className={"flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ".concat(adjustType === "PATH_A"
                ? "bg-amber-500 text-slate-950 font-black shadow"
                : "text-slate-300")}>
                  📦 Dostawa / Odpis
                </button>
                <button type="button" onClick={function () { return setAdjustType("PATH_B"); }} className={"flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ".concat(adjustType === "PATH_B"
                ? "bg-emerald-600 text-white font-black shadow"
                : "text-slate-300")}>
                  📋 Z Natury (Plac)
                </button>
              </div>

              {adjustType === "PATH_A" ? (<>
                  <div className="flex gap-2">
                    <button type="button" onClick={function () { return setPathAAction("ADD"); }} className={"flex-1 py-2 rounded-xl text-xs font-black border transition ".concat(pathAAction === "ADD"
                    ? "bg-emerald-600 border-emerald-500 text-white"
                    : "bg-slate-800 border-slate-700 text-slate-400")}>
                      ➕ Dodaj (Dostawa)
                    </button>
                    <button type="button" onClick={function () { return setPathAAction("SUBTRACT"); }} className={"flex-1 py-2 rounded-xl text-xs font-black border transition ".concat(pathAAction === "SUBTRACT"
                    ? "bg-red-600 border-red-500 text-white"
                    : "bg-slate-800 border-slate-700 text-slate-400")}>
                      ➖ Odejmij (Strata)
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                      Ilość do {pathAAction === "ADD" ? "dopisania" : "odpisania"}:
                    </label>
                    <input type="number" min="1" step="any" value={adjustQty} onChange={function (e) { return setAdjustQty(e.target.value); }} placeholder="np. 20" className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-bold text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"/>
                  </div>
                </>) : (<div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                    Fizyczna ilość policzona na placu:
                  </label>
                  <input type="number" min="0" step="any" value={adjustQty} onChange={function (e) { return setAdjustQty(e.target.value); }} placeholder="np. 45" className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-bold text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"/>
                  <p className="mt-1 text-[10px] text-slate-400 leading-tight">
                    Ta liczba zostanie ustawiona jako aktualny fizyczny stan na magazynie.
                  </p>
                </div>)}

              <div className="pt-2 flex gap-2">
                <button type="button" onClick={function () { return setAdjustItem(null); }} className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300">
                  Anuluj
                </button>
                <button type="submit" disabled={isAdjustSubmitting} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black uppercase text-white shadow disabled:opacity-50">
                  {isAdjustSubmitting ? "Zapisywanie..." : "Zatwierdź korektę"}
                </button>
              </div>
            </form>
          </div>
        </div>)}

      {/* Lightbox do powiększania zdjęć */}
      {lightboxUrl && (<div onClick={function () { return setLightboxUrl(null); }} className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 cursor-pointer animate-fade-in">
          <button onClick={function () { return setLightboxUrl(null); }} className="absolute top-4 right-4 text-white font-bold bg-slate-800 px-4 py-2 rounded-full text-xs">
            ✕ Zamknij
          </button>
          <img src={lightboxUrl} alt="Powiększenie" className="max-w-full max-h-[85vh] object-contain rounded-2xl border border-slate-800 shadow-2xl"/>
        </div>)}
    </div>);
}
