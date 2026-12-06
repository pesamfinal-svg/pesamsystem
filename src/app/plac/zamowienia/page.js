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
exports.getOrderDayType = void 0;
exports.default = PlacZamowieniaPage;
var react_1 = require("react");
var link_1 = require("next/link");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var CACHE_KEY = "pesam_plac_orders_cache";
var CHECKED_CACHE_KEY = "pesam_driver_checked_items";
var WEEKDAYS = [
    "Niedziela",
    "Poniedziałek",
    "Wtorek",
    "Środa",
    "Czwartek",
    "Piątek",
    "Sobota",
];
var pad = function (n) { return n.toString().padStart(2, "0"); };
var parseDate = function (value) {
    if (!value)
        return null;
    if (value instanceof Date)
        return isNaN(value.getTime()) ? null : value;
    if (typeof value === "string") {
        var d = new Date(value);
        return isNaN(d.getTime()) ? null : d;
    }
    if (typeof (value === null || value === void 0 ? void 0 : value.toDate) === "function") {
        try {
            return value.toDate();
        }
        catch (_) {
            return null;
        }
    }
    if (typeof (value === null || value === void 0 ? void 0 : value.seconds) === "number") {
        return new Date(value.seconds * 1000);
    }
    return null;
};
var formatTime = function (value) {
    var d = parseDate(value);
    return d ? "".concat(pad(d.getHours()), ":").concat(pad(d.getMinutes())) : "--:--";
};
var formatDateShort = function (value) {
    var d = parseDate(value);
    if (!d)
        return "";
    return "".concat(pad(d.getDate()), ".").concat(pad(d.getMonth() + 1));
};
/**
 * Sprawdza dzień złożenia zamówienia względem daty dzisiejszej:
 * - "TODAY": Dzień dzisiejszy (np. 22.10)
 * - "YESTERDAY": Dzień poprzedni (np. 21.10)
 * - "OLDER": Starsze niż 2 dni
 */
var getOrderDayType = function (createdAtValue, nowDate) {
    if (nowDate === void 0) { nowDate = new Date(); }
    var d = parseDate(createdAtValue);
    if (!d)
        return "OLDER";
    var orderYear = d.getFullYear();
    var orderMonth = d.getMonth();
    var orderDay = d.getDate();
    var nowYear = nowDate.getFullYear();
    var nowMonth = nowDate.getMonth();
    var nowDay = nowDate.getDate();
    var todayKey = "".concat(nowYear, "-").concat(pad(nowMonth + 1), "-").concat(pad(nowDay));
    var orderDateKey = "".concat(orderYear, "-").concat(pad(orderMonth + 1), "-").concat(pad(orderDay));
    var yesterday = new Date(nowYear, nowMonth, nowDay - 1);
    var yesterdayKey = "".concat(yesterday.getFullYear(), "-").concat(pad(yesterday.getMonth() + 1), "-").concat(pad(yesterday.getDate()));
    if (orderDateKey === todayKey)
        return "TODAY";
    if (orderDateKey === yesterdayKey)
        return "YESTERDAY";
    if (orderDateKey > todayKey)
        return "TODAY"; // margines bezpieczeństwa dla zegara
    return "OLDER";
};
exports.getOrderDayType = getOrderDayType;
var pluralizeItems = function (count) {
    if (count === 1)
        return "1 pozycja";
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        return "".concat(count, " pozycje");
    }
    return "".concat(count, " pozycji");
};
function PlacZamowieniaPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)([]), orders = _a[0], setOrders = _a[1];
    var _b = (0, react_1.useState)(true), isOnline = _b[0], setIsOnline = _b[1];
    var _c = (0, react_1.useState)(false), isLoading = _c[0], setIsLoading = _c[1];
    var _d = (0, react_1.useState)("aktualne"), filter = _d[0], setFilter = _d[1];
    var _e = (0, react_1.useState)(""), search = _e[0], setSearch = _e[1];
    var _f = (0, react_1.useState)(new Set()), expanded = _f[0], setExpanded = _f[1];
    var _g = (0, react_1.useState)({}), checkedMap = _g[0], setCheckedMap = _g[1];
    var _h = (0, react_1.useState)(null), toast = _h[0], setToast = _h[1];
    var _j = (0, react_1.useState)(new Date()), now = _j[0], setNow = _j[1];
    // Toast
    var showToast = function (msg) {
        setToast(msg);
        setTimeout(function () { return setToast(null); }, 3000);
    };
    // Zegar dla aktualności okna 15:00
    (0, react_1.useEffect)(function () {
        var t = setInterval(function () { return setNow(new Date()); }, 60000);
        return function () { return clearInterval(t); };
    }, []);
    // Monitorowanie połączenia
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
    // Wczytanie odznaczonych pozycji z pamięci telefonu
    (0, react_1.useEffect)(function () {
        try {
            var savedChecked = localStorage.getItem(CHECKED_CACHE_KEY);
            if (savedChecked) {
                setCheckedMap(JSON.parse(savedChecked));
            }
        }
        catch (e) {
            console.warn("Błąd odczytu checklisty kierowcy:", e);
        }
    }, []);
    // Zapis checklisty
    var toggleItemCheck = function (orderId, itemIdx, itemName) {
        var key = "".concat(orderId, "_").concat(itemIdx, "_").concat(itemName);
        setCheckedMap(function (prev) {
            var _a;
            var next = __assign(__assign({}, prev), (_a = {}, _a[key] = !prev[key], _a));
            try {
                localStorage.setItem(CHECKED_CACHE_KEY, JSON.stringify(next));
            }
            catch (e) {
                console.warn("Błąd zapisu checklisty:", e);
            }
            return next;
        });
    };
    var isItemChecked = function (orderId, itemIdx, itemName) {
        var key = "".concat(orderId, "_").concat(itemIdx, "_").concat(itemName);
        return !!checkedMap[key];
    };
    // Wczytanie zamówień z cache
    var loadFromCache = function () {
        try {
            var raw = localStorage.getItem(CACHE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    setOrders(parsed);
                    // Domyślnie rozwiń wszystkie zamówienia, żeby kierowca od razu widział listę
                    var ids = new Set(parsed.map(function (o) { return o.id; }));
                    setExpanded(ids);
                }
            }
        }
        catch (err) {
            console.error("Nie udało się odczytać cache zamówień:", err);
        }
    };
    // Pobieranie świeżych zamówień z bazy
    var fetchOrders = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snapshot, fresh, ids, err_1;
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
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "orders"), (0, firestore_1.orderBy)("createdAt", "desc"), (0, firestore_1.limit)(60));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snapshot = _a.sent();
                    fresh = snapshot.docs.map(function (d) {
                        var data = d.data();
                        var createdAtStr = "";
                        var parsedD = parseDate(data.createdAt);
                        if (parsedD) {
                            createdAtStr = parsedD.toISOString();
                        }
                        else if (typeof data.createdAt === "string") {
                            createdAtStr = data.createdAt;
                        }
                        return __assign(__assign({ id: d.id }, data), { createdAt: createdAtStr });
                    });
                    setOrders(fresh);
                    setIsOnline(true);
                    ids = new Set(fresh.map(function (o) { return o.id; }));
                    setExpanded(ids);
                    try {
                        localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
                    }
                    catch (err) {
                        console.error("Nie udało się zapisać cache zamówień:", err);
                    }
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _a.sent();
                    console.error("Błąd pobierania zamówień:", err_1);
                    showToast("⚠️ Nie udało się odświeżyć zamówień z bazy");
                    return [3 /*break*/, 5];
                case 4:
                    setIsLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Start
    (0, react_1.useEffect)(function () {
        loadFromCache();
        if (typeof navigator !== "undefined" && navigator.onLine) {
            fetchOrders();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    var toggleExpanded = function (id) {
        setExpanded(function (prev) {
            var next = new Set(prev);
            if (next.has(id))
                next.delete(id);
            else
                next.add(id);
            return next;
        });
    };
    // Filtrowanie i sortowanie (Dziś na początku, potem Wczoraj)
    var filteredOrders = (0, react_1.useMemo)(function () {
        var q = search.trim().toLowerCase();
        var matchesSearch = function (o) {
            var _a, _b, _c, _d;
            if (!q)
                return true;
            var inSite = (_a = o.siteName) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(q);
            var inOrderer = (_b = o.orderedByName) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(q);
            var inItems = (_c = o.items) === null || _c === void 0 ? void 0 : _c.some(function (i) { var _a; return (_a = i.name) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(q); });
            var inOrderId = (_d = o.orderId) === null || _d === void 0 ? void 0 : _d.toLowerCase().includes(q);
            return Boolean(inSite || inOrderer || inItems || inOrderId);
        };
        if (filter === "aktualne") {
            var active = orders.filter(function (o) {
                var dayType = (0, exports.getOrderDayType)(o.createdAt, now);
                return (dayType === "TODAY" || dayType === "YESTERDAY") && matchesSearch(o);
            });
            // Sortowanie: DZISIEJSZE na początku (od najnowszego), potem WCZORAJSZE (od najnowszego)
            return active.sort(function (a, b) {
                var _a, _b;
                var typeA = (0, exports.getOrderDayType)(a.createdAt, now);
                var typeB = (0, exports.getOrderDayType)(b.createdAt, now);
                if (typeA === "TODAY" && typeB !== "TODAY")
                    return -1;
                if (typeB === "TODAY" && typeA !== "TODAY")
                    return 1;
                var timeA = ((_a = parseDate(a.createdAt)) === null || _a === void 0 ? void 0 : _a.getTime()) || 0;
                var timeB = ((_b = parseDate(b.createdAt)) === null || _b === void 0 ? void 0 : _b.getTime()) || 0;
                return timeB - timeA;
            });
        }
        // Zakładka "wszystkie": sortowanie chronologicznie od najnowszego
        return orders
            .filter(matchesSearch)
            .sort(function (a, b) {
            var _a, _b;
            var timeA = ((_a = parseDate(a.createdAt)) === null || _a === void 0 ? void 0 : _a.getTime()) || 0;
            var timeB = ((_b = parseDate(b.createdAt)) === null || _b === void 0 ? void 0 : _b.getTime()) || 0;
            return timeB - timeA;
        });
    }, [orders, filter, search, now]);
    // Licznik dzisiejszych i wczorajszych
    var currentCounts = (0, react_1.useMemo)(function () {
        var today = 0;
        var yesterday = 0;
        for (var _i = 0, orders_1 = orders; _i < orders_1.length; _i++) {
            var o = orders_1[_i];
            var type = (0, exports.getOrderDayType)(o.createdAt, now);
            if (type === "TODAY")
                today++;
            else if (type === "YESTERDAY")
                yesterday++;
        }
        return { today: today, yesterday: yesterday, total: today + yesterday };
    }, [orders, now]);
    var dateLabel = "".concat(WEEKDAYS[now.getDay()], ", ").concat(pad(now.getDate()), ".").concat(pad(now.getMonth() + 1), ".").concat(now.getFullYear());
    var yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return (<div className="min-h-screen bg-slate-950 text-white font-sans pb-20 select-none">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 shadow-xl">
        <div className="flex items-center justify-between gap-2 px-4 py-3 max-w-xl mx-auto">
          <link_1.default href="/plac" className="shrink-0 flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200 active:scale-95 transition">
            <span>🔙</span>
            <span>Menu</span>
          </link_1.default>

          <div className="flex-1 min-w-0 text-center">
            <h1 className="text-base font-black tracking-wide text-white uppercase truncate">
              📦 Zamówienia Materiałowe
            </h1>
            <p className="text-[11px] font-bold text-amber-400 truncate">{dateLabel}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className={"text-[10px] font-black rounded-full px-2 py-0.5 border uppercase tracking-wider ".concat(isOnline
            ? "border-emerald-700/60 bg-emerald-950/80 text-emerald-400"
            : "border-amber-700/60 bg-amber-950/80 text-amber-400")}>
              {isOnline ? "🟢 Online" : "🟠 Offline"}
            </span>
            <button type="button" onClick={fetchOrders} disabled={isLoading || !isOnline} aria-label="Odśwież" className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 active:scale-95 transition disabled:opacity-40">
              <span className={isLoading ? "inline-block animate-spin text-sm" : "text-sm"}>🔄</span>
            </button>
          </div>
        </div>

        {/* Wyszukiwarka i przełącznik filtrów */}
        <div className="px-4 pb-3 space-y-2.5 max-w-xl mx-auto">
          <div className="relative">
            <input type="search" value={search} onChange={function (e) { return setSearch(e.target.value); }} placeholder="Szukaj: budowa, zamawiający, materiał..." className="w-full rounded-xl border border-slate-700/80 bg-slate-800/90 px-3.5 py-2 pl-9 text-xs text-white placeholder:text-slate-400 focus:border-amber-500 focus:outline-none transition"/>
            <span className="absolute left-3 top-2.5 text-xs text-slate-400">🔍</span>
            {search && (<button onClick={function () { return setSearch(""); }} className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-white">
                ✕
              </button>)}
          </div>

          {/* Przełącznik: Aktualne (Dziś + Wczoraj) vs Wszystkie */}
          <div className="flex gap-1.5 bg-slate-950/60 p-1 rounded-2xl border border-slate-800">
            <button type="button" onClick={function () { return setFilter("aktualne"); }} className={"flex-1 py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ".concat(filter === "aktualne"
            ? "bg-amber-500 text-slate-950 shadow-md"
            : "text-slate-300 hover:text-white")}>
              <span>🚚 Dziś + Wczoraj</span>
              <span className={"text-[10px] px-1.5 py-0.2 rounded-full font-black ".concat(filter === "aktualne"
            ? "bg-slate-950/20 text-slate-950"
            : "bg-slate-800 text-slate-300")}>
                {currentCounts.total}
              </span>
            </button>
            <button type="button" onClick={function () { return setFilter("wszystkie"); }} className={"flex-1 py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ".concat(filter === "wszystkie"
            ? "bg-blue-600 text-white shadow-md"
            : "text-slate-300 hover:text-white")}>
              <span>📁 Archiwalne / Wszystkie</span>
              <span className={"text-[10px] px-1.5 py-0.2 rounded-full font-black ".concat(filter === "wszystkie"
            ? "bg-white/20 text-white"
            : "bg-slate-800 text-slate-300")}>
                {orders.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Alert */}
      {toast && (<div role="status" className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-50 rounded-2xl px-4 py-3 text-xs font-black shadow-2xl border bg-amber-950 border-amber-600 text-amber-300 flex items-center justify-between animate-bounce">
          <span>{toast}</span>
          <button onClick={function () { return setToast(null); }} className="ml-2 font-bold opacity-80 hover:opacity-100">
            ✕
          </button>
        </div>)}

      {/* Lista zamówień */}
      <main className="px-4 pt-3.5 space-y-3.5 max-w-xl mx-auto">
        {filteredOrders.length === 0 ? (<div className="rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center mt-6">
            <p className="text-4xl mb-3">📭</p>
            <h3 className="text-base font-black text-slate-200">
              {filter === "aktualne"
                ? "Brak zamówień z dzisiaj ani z wczoraj"
                : "Brak zamówień w systemie"}
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {filter === "aktualne"
                ? "Brak zleceń z ostatnich 2 dni. Wszystkie wcześniejsze zamówienia znajdziesz w zakładce „Archiwalne / Wszystkie” powyżej."
                : "Nowe zamówienia złożone przez kierowników pojawią się automatycznie."}
            </p>
          </div>) : (filteredOrders.map(function (order, idx) {
            var _a, _b, _c, _d, _e;
            var items = (_a = order.items) !== null && _a !== void 0 ? _a : [];
            var isExpanded = expanded.has(order.id);
            var displayNumber = (_b = order.orderId) !== null && _b !== void 0 ? _b : order.id.slice(0, 8).toUpperCase();
            var dayType = (0, exports.getOrderDayType)(order.createdAt, now);
            // Oblicz ile pozycji jest już odhaczonych przez kierowcę
            var checkedCount = items.filter(function (item, i) {
                return isItemChecked(order.id, i, item.name);
            }).length;
            var isAllChecked = items.length > 0 && checkedCount === items.length;
            // Sprawdzamy czy pokazać nagłówek sekcji
            var prevOrder = idx > 0 ? filteredOrders[idx - 1] : null;
            var prevDayType = prevOrder ? (0, exports.getOrderDayType)(prevOrder.createdAt, now) : null;
            var isFirstToday = idx === 0 && dayType === "TODAY";
            var isFirstYesterday = dayType === "YESTERDAY" && (!prevOrder || prevDayType === "TODAY");
            var isFirstOlder = dayType === "OLDER" && (!prevOrder || prevDayType !== "OLDER");
            return (<react_1.default.Fragment key={order.id}>
                {/* Nagłówek sekcji DZISIAJ */}
                {isFirstToday && (<div className="flex items-center gap-2 pt-1 pb-0.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-3 py-1 rounded-full border border-emerald-800/60 flex items-center gap-1.5 shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      ⚡ Zamówienia z dzisiaj ({formatDateShort(order.createdAt)})
                    </span>
                    <div className="h-[1px] flex-1 bg-slate-800"></div>
                  </div>)}

                {/* Nagłówek sekcji WCZORAJ */}
                {isFirstYesterday && (<div className="flex items-center gap-2 pt-3 pb-0.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-sky-400 bg-sky-950/80 px-3 py-1 rounded-full border border-sky-800/60 flex items-center gap-1.5 shadow-sm">
                      <span>⏮️</span>
                      Zamówienia z wczoraj ({pad(yesterdayDate.getDate())}.{pad(yesterdayDate.getMonth() + 1)})
                    </span>
                    <div className="h-[1px] flex-1 bg-slate-800"></div>
                  </div>)}

                {/* Nagłówek sekcji STARSZE (dla widoku Wszystkie) */}
                {isFirstOlder && filter === "wszystkie" && (<div className="flex items-center gap-2 pt-3 pb-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-900 px-3 py-1 rounded-full border border-slate-800 flex items-center gap-1.5">
                      <span>📁</span>
                      Starsze zamówienia
                    </span>
                    <div className="h-[1px] flex-1 bg-slate-800"></div>
                  </div>)}

                <article className={"rounded-3xl border p-4 shadow-lg flex flex-col justify-between relative overflow-hidden transition ".concat(isAllChecked
                    ? "border-emerald-600/70 bg-gradient-to-br from-emerald-950/25 via-slate-900 to-slate-900"
                    : dayType === "TODAY"
                        ? "border-emerald-500/50 bg-gradient-to-br from-emerald-950/20 via-slate-900 to-slate-900 shadow-emerald-950/30"
                        : dayType === "YESTERDAY"
                            ? "border-sky-500/40 bg-gradient-to-br from-sky-950/20 via-slate-900 to-slate-900"
                            : "border-slate-800/90 bg-slate-900 hover:border-slate-700")}>
                  {/* Górny wiersz z numerem i etykietą dnia */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-amber-400 text-xs">#{displayNumber}</span>
                      {dayType === "TODAY" && (<span className="inline-flex items-center gap-1 font-black text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-500/60 uppercase tracking-wider">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                          ⚡ DZISIAJ
                        </span>)}
                      {dayType === "YESTERDAY" && (<span className="inline-flex items-center gap-1 font-black text-[10px] px-2.5 py-0.5 rounded-full bg-sky-500/25 text-sky-300 border border-sky-500/60 uppercase tracking-wider">
                          ⏮️ WCZORAJ
                        </span>)}
                      {dayType === "OLDER" && (<span className="inline-flex items-center gap-1 font-bold text-[9px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 uppercase tracking-wider">
                          📁 STARSZE
                        </span>)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-300 bg-slate-800/90 px-2 py-0.5 rounded-lg border border-slate-700/60">
                        📅 {formatDateShort(order.createdAt)} 🕒 {formatTime(order.createdAt)}
                      </span>
                    </div>
                  </div>

                {/* Budowa */}
                <h2 className="text-lg font-black text-white leading-snug">
                  🏗️ {(_c = order.siteName) !== null && _c !== void 0 ? _c : "Budowa bez nazwy"}
                </h2>

                {/* Osoba zamawiająca + postęp zakupów */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    👤 <span className="font-semibold text-slate-200">{(_e = (_d = order.orderedByName) !== null && _d !== void 0 ? _d : order.orderedBy) !== null && _e !== void 0 ? _e : "Kierownik"}</span>
                  </p>

                  {items.length > 0 && (<span className={"text-[11px] font-black px-2.5 py-0.5 rounded-full border ".concat(isAllChecked
                        ? "bg-emerald-950 text-emerald-300 border-emerald-500"
                        : checkedCount > 0
                            ? "bg-amber-950 text-amber-300 border-amber-600"
                            : "bg-slate-800 text-slate-300 border-slate-700")}>
                      {isAllChecked
                        ? "✅ Wszystko skompletowane"
                        : "Kupiono: ".concat(checkedCount, " / ").concat(items.length)}
                    </span>)}
                </div>

                {/* Uwagi kierownika wyróżnione w ramce */}
                {order.notes && (<div className="mt-3 rounded-2xl border border-amber-500/60 bg-amber-500/10 p-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      ⚠️ Uwagi kierownika:
                    </p>
                    <p className="mt-0.5 text-xs text-amber-100 font-medium leading-relaxed">
                      {order.notes}
                    </p>
                  </div>)}

                {/* Nagłówek listy pozycji z przyciskiem zwijania */}
                <button type="button" onClick={function () { return toggleExpanded(order.id); }} className="mt-3 w-full flex items-center justify-between rounded-2xl bg-slate-800/80 hover:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-blue-300 active:scale-[0.99] transition border border-slate-700/60" aria-expanded={isExpanded}>
                  <span className="flex items-center gap-1.5">
                    <span>📋 {pluralizeItems(items.length)}</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      (dotknij pozycji aby odhaczyć zakup)
                    </span>
                  </span>
                  <span className="text-slate-400">{isExpanded ? "▲ Zwiń" : "▼ Pokaż"}</span>
                </button>

                {/* Rozwijana lista pozycji z opcją ODHACZANIA dla kierowcy */}
                {isExpanded && (<div className="mt-2.5 space-y-1.5 pt-1">
                    {items.length > 0 ? (<ul className="space-y-1.5">
                        {items.map(function (item, idx) {
                            var _a, _b;
                            var checked = isItemChecked(order.id, idx, item.name);
                            return (<li key={(_a = item.id) !== null && _a !== void 0 ? _a : "".concat(order.id, "-").concat(idx)} onClick={function () { return toggleItemCheck(order.id, idx, item.name); }} className={"flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer active:scale-[0.98] transition ".concat(checked
                                    ? "bg-emerald-950/30 border-emerald-600/50 text-slate-400"
                                    : "bg-slate-950/70 border-slate-800 text-white hover:border-slate-700")}>
                              <div className="flex items-center gap-3 min-w-0">
                                {/* Checkbox dotykowy */}
                                <div className={"w-6 h-6 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 border transition ".concat(checked
                                    ? "bg-emerald-500 border-emerald-400 text-slate-950"
                                    : "bg-slate-900 border-slate-600 text-transparent")}>
                                  ✓
                                </div>
                                <span className={"text-xs font-semibold leading-snug break-words ".concat(checked ? "line-through text-slate-400" : "text-slate-100")}>
                                  {item.name}
                                </span>
                              </div>

                              <span className={"font-black text-xs whitespace-nowrap px-2.5 py-1 rounded-xl border shrink-0 ".concat(checked
                                    ? "bg-emerald-950/60 border-emerald-700/40 text-emerald-300"
                                    : "bg-amber-500/15 border-amber-500/30 text-amber-300")}>
                                {item.quantity} {(_b = item.unit) !== null && _b !== void 0 ? _b : "szt."}
                              </span>
                            </li>);
                        })}
                      </ul>) : (<p className="text-xs text-slate-500 italic px-2 py-1">
                        Brak sprecyzowanych pozycji
                      </p>)}
                  </div>)}
              </article>
            </react_1.default.Fragment>);
        }))}
      </main>
    </div>);
}
