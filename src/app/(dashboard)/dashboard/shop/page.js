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
exports.default = ShopPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var storage_1 = require("firebase/storage");
var permissions_1 = require("@/lib/auth/permissions");
var residualCategories_1 = require("@/lib/constants/residualCategories");
var DEFAULT_STORAGE_LOCATIONS = [
    { id: "loc_plac", name: "Plac Zewnętrzny", description: "Utwardzony plac zewnętrzny", categories: ["pustaki", "kable-elektryka", "szalunki", "stal-ogrodzenia", "kanalizacja-odwodnienia"] },
    { id: "loc_chemia", name: "Magazyn Farb i Chemii", description: "Wydzielona strefa ogrzewana", categories: ["farby-chemia", "pianki-silikony"] },
    { id: "loc_hala_sucha", name: "Hala Główna - Regały Suche", description: "Regały paletowe pod dachem", categories: ["kleje", "plyty-gk", "gipsy-gladzie", "izolacje-folie"] }
];
// ─── KOMPONENT: Edytor pozycji ręcznych ──────────────────────────────────────
function ManualEntryModal(_a) {
    var initialText = _a.initialText, onSave = _a.onSave, onCancel = _a.onCancel;
    var _b = (0, react_1.useState)(function () {
        var parsed = initialText.split("\n").filter(function (l) { return l.trim() !== ""; });
        return parsed.length > 0 ? parsed : [""];
    }), entries = _b[0], setEntries = _b[1];
    // Tablica ref-ów dla textarea-ów
    var textareaRefs = (0, react_1.useRef)([]);
    var updateEntry = function (i, val) {
        setEntries(function (prev) {
            var next = __spreadArray([], prev, true);
            next[i] = val;
            return next;
        });
    };
    var handleKeyDown = function (i, e) {
        if (e.key === "Enter") {
            e.preventDefault();
            setEntries(function (prev) {
                var next = __spreadArray([], prev, true);
                next.splice(i + 1, 0, "");
                return next;
            });
            setTimeout(function () { var _a; return (_a = textareaRefs.current[i + 1]) === null || _a === void 0 ? void 0 : _a.focus(); }, 30);
        }
        if (e.key === "Backspace" && entries[i] === "" && entries.length > 1) {
            e.preventDefault();
            setEntries(function (prev) {
                var next = __spreadArray([], prev, true);
                next.splice(i, 1);
                return next;
            });
            setTimeout(function () { var _a; return (_a = textareaRefs.current[Math.max(0, i - 1)]) === null || _a === void 0 ? void 0 : _a.focus(); }, 30);
        }
    };
    var nonEmpty = entries.filter(function (e) { return e.trim() !== ""; }).length;
    var handleSave = function () {
        var joined = entries.filter(function (e) { return e.trim() !== ""; }).join("\n");
        onSave(joined);
    };
    return (<div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm" style={{ zIndex: 9999999 }}>
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border-t-4 border-orange-500 flex flex-col" style={{ height: "80vh" }}>

                {/* Nagłówek */}
                <div className="p-5 bg-orange-50 border-b border-orange-100 flex justify-between items-center flex-shrink-0">
                    <div>
                        <h3 className="font-black text-orange-800 uppercase tracking-tight text-xl">📝 Wpis ręczny</h3>
                        <p className="text-xs text-orange-600 mt-0.5">
                            <b>Enter</b> = nowa pozycja · Każda pozycja może zajmować wiele wierszy
                        </p>
                    </div>
                    <button onClick={onCancel} className="text-3xl text-slate-400 hover:text-red-500 w-10 h-10 flex items-center justify-center rounded-full hover:bg-red-50 transition leading-none">&times;</button>
                </div>

                {/* Licznik */}
                <div className="px-5 py-2 bg-slate-800 flex items-center gap-3 flex-shrink-0">
                    <span className="text-[11px] text-slate-400 uppercase tracking-widest font-mono">Pozycje:</span>
                    <div className="flex gap-1.5 flex-wrap flex-1">
                        {entries.map(function (e, i) { return e.trim() !== "" && (<span key={i} className="bg-orange-500/20 text-orange-300 text-[10px] font-bold px-2 py-0.5 rounded border border-orange-500/30">
                                {i + 1}. {e.length > 20 ? e.slice(0, 20) + "…" : e}
                            </span>); })}
                        {nonEmpty === 0 && <span className="text-slate-500 text-[11px] italic">Zacznij pisać poniżej...</span>}
                    </div>
                    <span className="text-orange-400 font-black text-sm flex-shrink-0">{nonEmpty} poz.</span>
                </div>

                {/* Lista pozycji */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                    {entries.map(function (entry, i) { return (<div key={i} className="flex gap-3 items-start group">
                            <div className={"flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black mt-1 transition-colors ".concat(entry.trim() !== "" ? "bg-orange-500 text-white shadow-sm" : "bg-slate-200 text-slate-400")}>
                                {i + 1}
                            </div>
                            <textarea ref={function (el) { textareaRefs.current[i] = el; }} value={entry} onChange={function (e) { return updateEntry(i, e.target.value); }} onKeyDown={function (e) { return handleKeyDown(i, e); }} rows={1} autoFocus={i === entries.length - 1 && i > 0} placeholder={i === 0 ? "np. 10 par rękawic roboczych, rozmiar L..." : "Pozycja ".concat(i + 1, "...")} className="flex-1 p-2.5 border-2 border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-400/20 resize-none leading-relaxed transition-all placeholder-slate-300" style={{ minHeight: "40px", height: "auto", overflow: "hidden" }} onInput={function (e) {
                var t = e.currentTarget;
                t.style.height = "auto";
                t.style.height = t.scrollHeight + "px";
            }}/>
                            {entries.length > 1 && (<button onClick={function () { return setEntries(function (prev) { return prev.filter(function (_, j) { return j !== i; }); }); }} className="flex-shrink-0 w-8 h-8 mt-1 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center text-lg font-bold transition opacity-0 group-hover:opacity-100">&times;</button>)}
                        </div>); })}
                    <button onClick={function () { return setEntries(function (prev) { return __spreadArray(__spreadArray([], prev, true), [""], false); }); }} className="w-full py-3 border-2 border-dashed border-slate-200 rounded-xl text-[11px] font-black text-slate-400 hover:border-orange-400 hover:text-orange-500 transition uppercase tracking-widest mt-2">
                        + Dodaj kolejną pozycję
                    </button>
                </div>

                {/* Stopka */}
                <div className="p-4 border-t border-slate-200 bg-white flex items-center gap-3 flex-shrink-0">
                    <p className="text-[10px] text-slate-400 flex-1">
                        💡 <b>Backspace</b> na pustej pozycji usuwa ją · <b>Enter</b> tworzy nową
                    </p>
                    <button onClick={onCancel} className="px-6 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm">Anuluj</button>
                    <button onClick={handleSave} disabled={nonEmpty === 0} className="px-8 py-3 bg-orange-600 text-white font-black rounded-xl shadow-lg hover:bg-orange-700 transition active:scale-95 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                        ZAPISZ DO KOSZYKA ({nonEmpty} poz.)
                    </button>
                </div>
            </div>
        </div>);
}
// ─── KOMPONENT: Modal wpisu pracownika dla BHP ──────────────────────────────
function BhpWorkerModal(_a) {
    var item = _a.item, onConfirm = _a.onConfirm, onCancel = _a.onCancel;
    var _b = (0, react_1.useState)(""), name = _b[0], setName = _b[1];
    return (<div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm" style={{ zIndex: 9999999 }}>
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border-t-4 border-purple-600 animate-slide-in">
                <div className="p-5 bg-purple-50 border-b border-purple-100 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <span className="text-3xl">🦺</span>
                        <div>
                            <h3 className="text-lg font-black text-purple-900 uppercase tracking-tight">Sprzęt BHP / Ochrona Osobista</h3>
                            <p className="text-xs text-purple-600 font-medium">Wymagane imię i nazwisko pracownika</p>
                        </div>
                    </div>
                    <button onClick={onCancel} className="text-2xl text-slate-400 hover:text-slate-700 leading-none">&times;</button>
                </div>

                <form onSubmit={function (e) { e.preventDefault(); if (name.trim())
        onConfirm(name.trim()); }} className="p-6 space-y-4">
                    <div className="bg-slate-50 border rounded-2xl p-3.5 flex items-center gap-3">
                        {item.imageUrl ? (<img src={item.imageUrl} className="w-12 h-12 rounded-xl object-contain border bg-white flex-shrink-0" alt=""/>) : (<div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center text-xl font-bold flex-shrink-0">🦺</div>)}
                        <div className="min-w-0">
                            <p className="font-black text-xs text-slate-800 uppercase truncate">{item.name}</p>
                            <p className="text-[10px] font-mono font-bold text-purple-700 mt-0.5">KOD: {item.inventoryNumber || "BHP"}</p>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                            👤 Imię i nazwisko pracownika (Wymagane):
                        </label>
                        <input type="text" required autoFocus placeholder="np. Jan Kowalski" value={name} onChange={function (e) { return setName(e.target.value); }} className="w-full p-3.5 border-2 border-purple-300 rounded-xl text-sm font-bold outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100 bg-white"/>
                        <p className="text-[10px] text-slate-500 leading-tight">
                            Środki ochrony indywidualnej (szelki, liny, amortyzatory) muszą być imiennie przypisane do osoby wykonującej pracę na budowie.
                        </p>
                    </div>

                    <div className="flex gap-3 pt-3 border-t">
                        <button type="button" onClick={onCancel} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 font-bold rounded-xl text-xs transition">
                            ANULUJ
                        </button>
                        <button type="submit" disabled={!name.trim()} className="flex-1 py-3 bg-purple-700 hover:bg-purple-800 text-white font-black rounded-xl text-xs shadow-lg disabled:opacity-50 transition">
                            DODAJ DO KOSZYKA ➡️
                        </button>
                    </div>
                </form>
            </div>
        </div>);
}
// ─── STRONA GŁÓWNA: SKLEP ─────────────────────────────────────────────────────
function ShopPage() {
    var _this = this;
    var _a;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _b = (0, react_1.useState)([]), items = _b[0], setItems = _b[1];
    var _c = (0, react_1.useState)([]), sites = _c[0], setSites = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    // Stany dla zamówień głosowych i Kreatora AI (Wizard)
    var _e = (0, react_1.useState)([]), voiceOrders = _e[0], setVoiceOrders = _e[1];
    var _f = (0, react_1.useState)(false), isVoiceModalOpen = _f[0], setIsVoiceModalOpen = _f[1];
    var _g = (0, react_1.useState)(null), isParsingVoice = _g[0], setIsParsingVoice = _g[1];
    // Dane aktywnego kreatora dla materiałów zakupowych (PURCHASE)
    var _h = (0, react_1.useState)([]), wizardItems = _h[0], setWizardItems = _h[1];
    var _j = (0, react_1.useState)(-1), wizardStep = _j[0], setWizardStep = _j[1]; // -1 = zamknięty kreator
    var _k = (0, react_1.useState)({}), wizardSelections = _k[0], setWizardSelections = _k[1];
    // Masowa synchronizacja - przechowujemy ID notatek do automatycznego usunięcia po sukcesie
    var _l = (0, react_1.useState)([]), activeVoiceOrderIds = _l[0], setActiveVoiceOrderIds = _l[1];
    // Obiekt do śledzenia, które notatki są zaznaczone checkboxem w modalu
    var _m = (0, react_1.useState)({}), selectedVoiceOrderIds = _m[0], setSelectedVoiceOrderIds = _m[1];
    // Notatki referencyjne o sprzęcie z magazynu (WAREHOUSE)
    var _o = (0, react_1.useState)([]), warehouseNotes = _o[0], setWarehouseNotes = _o[1];
    // Filtrowanie katalogu
    var _p = (0, react_1.useState)(""), searchTerm = _p[0], setSearchTerm = _p[1];
    var _q = (0, react_1.useState)("UNIQUE"), activeTab = _q[0], setActiveTab = _q[1];
    var _r = (0, react_1.useState)(null), selectedSystemId = _r[0], setSelectedSystemId = _r[1];
    var _s = (0, react_1.useState)("ALL"), selectedCategory = _s[0], setSelectedCategory = _s[1];
    // Dynamiczne kategorie i strefy dla materiałów z placu (Resztki)
    var _t = (0, react_1.useState)(residualCategories_1.RESIDUAL_MAIN_CATEGORIES), categoriesList = _t[0], setCategoriesList = _t[1];
    var _u = (0, react_1.useState)(DEFAULT_STORAGE_LOCATIONS), storageLocations = _u[0], setStorageLocations = _u[1];
    var _v = (0, react_1.useState)("ALL"), selectedResidualCategory = _v[0], setSelectedResidualCategory = _v[1];
    var _w = (0, react_1.useState)("ALL"), selectedResidualSubcategory = _w[0], setSelectedResidualSubcategory = _w[1];
    var _x = (0, react_1.useState)("ALL"), selectedZoneFilter = _x[0], setSelectedZoneFilter = _x[1];
    var _y = (0, react_1.useState)("ALL"), drobnicaFilter = _y[0], setDrobnicaFilter = _y[1];
    // Koszyk i zamówienie
    var _z = (0, react_1.useState)([]), cart = _z[0], setCart = _z[1];
    var _0 = (0, react_1.useState)(false), isCartOpen = _0[0], setIsCartOpen = _0[1];
    var _1 = (0, react_1.useState)(""), selectedSiteId = _1[0], setSelectedSiteId = _1[1];
    var _2 = (0, react_1.useState)(""), orderNotes = _2[0], setOrderNotes = _2[1];
    var _3 = (0, react_1.useState)(false), isSubmitting = _3[0], setIsSubmitting = _3[1];
    var _4 = (0, react_1.useState)(false), draftSaving = _4[0], setDraftSaving = _4[1];
    // UI
    var _5 = (0, react_1.useState)(null), enlargedImage = _5[0], setEnlargedImage = _5[1];
    var _6 = (0, react_1.useState)(false), isManualModalOpen = _6[0], setIsManualModalOpen = _6[1];
    var _7 = (0, react_1.useState)(""), manualText = _7[0], setManualText = _7[1];
    var _8 = (0, react_1.useState)(null), bulkPickModal = _8[0], setBulkPickModal = _8[1];
    var _9 = (0, react_1.useState)(null), bhpWorkerModal = _9[0], setBhpWorkerModal = _9[1];
    // 🤖 AI States (Weryfikacja koszyka)
    var _10 = (0, react_1.useState)(false), isVerifyingCart = _10[0], setIsVerifyingCart = _10[1];
    var _11 = (0, react_1.useState)(null), cartSuggestions = _11[0], setCartSuggestions = _11[1];
    var _12 = (0, react_1.useState)({}), suggestionQtys = _12[0], setSuggestionQtys = _12[1];
    var _13 = (0, react_1.useState)({}), suggestionNames = _13[0], setSuggestionNames = _13[1]; // Przechowuje zedytowane przez usera nazwy
    // 💬 AI States (Czat Kosztorysant)
    var canUseAiText = (0, permissions_1.hasPermission)("useAiOrderText", user === null || user === void 0 ? void 0 : user.rolePermissions, user === null || user === void 0 ? void 0 : user.permissionOverrides);
    var canUseAiVoice = (0, permissions_1.hasPermission)("useAiOrderVoice", user === null || user === void 0 ? void 0 : user.rolePermissions, user === null || user === void 0 ? void 0 : user.permissionOverrides);
    var _14 = (0, react_1.useState)(false), isChatOpen = _14[0], setIsChatOpen = _14[1];
    var _15 = (0, react_1.useState)([]), chatHistory = _15[0], setChatHistory = _15[1];
    // Stan do przechowywania zaznaczonych opcji w czacie
    var _16 = (0, react_1.useState)({}), chatSelections = _16[0], setChatSelections = _16[1];
    var _17 = (0, react_1.useState)(""), chatInputText = _17[0], setChatInputText = _17[1];
    var _18 = (0, react_1.useState)(false), isChatLoading = _18[0], setIsChatLoading = _18[1];
    var _19 = (0, react_1.useState)(false), isChatRecording = _19[0], setIsChatRecording = _19[1];
    var chatMediaRecorder = (0, react_1.useRef)(null);
    var chatAudioChunks = (0, react_1.useRef)([]);
    var chatEndRef = (0, react_1.useRef)(null);
    // Scroll czatu na dół przy nowej wiadomości
    (0, react_1.useEffect)(function () {
        if (chatEndRef.current)
            chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }, [chatHistory, isChatLoading]);
    // Debounce ref dla zapisu draftu
    var draftTimerRef = (0, react_1.useRef)(null);
    // ── Pobieranie danych + wczytanie draftu ──────────────────────────────────
    (0, react_1.useEffect)(function () {
        if (!user)
            return;
        var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
            var invSnap, sitesSnap, allSites, userAssigned_1, filteredSites, _a, catSnap, capacitySnap, catErr_1, draftRef, draftSnap, draft_1, stillAssigned, error_1;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        setLoading(true);
                        _b.label = 1;
                    case 1:
                        _b.trys.push([1, 9, 10, 11]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name", "asc")))];
                    case 2:
                        invSnap = _b.sent();
                        setItems(invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                    case 3:
                        sitesSnap = _b.sent();
                        allSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        userAssigned_1 = (user === null || user === void 0 ? void 0 : user.assignedSites) || [];
                        filteredSites = allSites.filter(function (s) {
                            return (userAssigned_1.includes("ALL") || userAssigned_1.includes(s.id)) &&
                                s.location !== "Wpis ręczny" &&
                                s.status !== "ZAKOŃCZONA";
                        });
                        setSites(filteredSites);
                        _b.label = 4;
                    case 4:
                        _b.trys.push([4, 6, , 7]);
                        return [4 /*yield*/, Promise.all([
                                (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories")),
                                (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"))
                            ])];
                    case 5:
                        _a = _b.sent(), catSnap = _a[0], capacitySnap = _a[1];
                        if (catSnap.exists() && Array.isArray(catSnap.data().categories) && catSnap.data().categories.length > 0) {
                            setCategoriesList(catSnap.data().categories);
                        }
                        if (capacitySnap.exists() && Array.isArray(capacitySnap.data().locations) && capacitySnap.data().locations.length > 0) {
                            setStorageLocations(capacitySnap.data().locations);
                        }
                        return [3 /*break*/, 7];
                    case 6:
                        catErr_1 = _b.sent();
                        console.warn("Błąd pobierania konfiguracji kategorii/stref placu:", catErr_1);
                        return [3 /*break*/, 7];
                    case 7:
                        draftRef = (0, firestore_1.doc)(config_1.db, "cartDrafts", user.uid);
                        return [4 /*yield*/, (0, firestore_1.getDoc)(draftRef)];
                    case 8:
                        draftSnap = _b.sent();
                        if (draftSnap.exists()) {
                            draft_1 = draftSnap.data();
                            setCart(draft_1.cart || []);
                            setOrderNotes(draft_1.orderNotes || "");
                            // Przywróć zapisaną budowę tylko jeśli nadal jest dostępna
                            if (draft_1.selectedSiteId) {
                                stillAssigned = filteredSites.some(function (s) { return s.id === draft_1.selectedSiteId; });
                                if (stillAssigned)
                                    setSelectedSiteId(draft_1.selectedSiteId);
                            }
                        }
                        // Jeśli kierownik ma tylko 1 budowę — wybierz ją automatycznie
                        if (filteredSites.length === 1) {
                            setSelectedSiteId(filteredSites[0].id);
                        }
                        return [3 /*break*/, 11];
                    case 9:
                        error_1 = _b.sent();
                        console.error("Błąd pobierania danych sklepu:", error_1);
                        return [3 /*break*/, 11];
                    case 10:
                        setLoading(false);
                        return [7 /*endfinally*/];
                    case 11: return [2 /*return*/];
                }
            });
        }); };
        fetchData();
    }, [user]);
    // ── Zapis draftu do Firestore (debounced 1.2s) ────────────────────────────
    var saveDraft = (0, react_1.useCallback)(function (cartData, siteId, notes) {
        if (!user)
            return;
        if (draftTimerRef.current)
            clearTimeout(draftTimerRef.current);
        setDraftSaving(true);
        draftTimerRef.current = setTimeout(function () { return __awaiter(_this, void 0, void 0, function () {
            var draft, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, 3, 4]);
                        draft = {
                            cart: cartData,
                            selectedSiteId: siteId,
                            orderNotes: notes,
                            updatedAt: new Date().toISOString(),
                        };
                        return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "cartDrafts", user.uid), draft)];
                    case 1:
                        _a.sent();
                        return [3 /*break*/, 4];
                    case 2:
                        err_1 = _a.sent();
                        console.error("Błąd zapisu draftu:", err_1);
                        return [3 /*break*/, 4];
                    case 3:
                        setDraftSaving(false);
                        return [7 /*endfinally*/];
                    case 4: return [2 /*return*/];
                }
            });
        }); }, 1200);
    }, [user]);
    // ── Rozpoznawanie kategorii sprzętu (BHP vs Drobnica vs Resztki) ──────────
    var isBhpItem = function (i) {
        // Priorytet: jeśli kategoria jest explicite ustawiona na coś innego niż BHP → NIE jest BHP
        var cat = (i.category || "").toUpperCase();
        // Kategoria wprost wskazuje na BHP
        if (cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP"))
            return true;
        // Flaga requiresInspection = BHP TYLKO gdy kategoria też to wskazuje lub nie jest ustawiona inaczej
        // (uniknięcie błędu gdy zmieniono kategorię ale zostawiono starą flagę)
        var hasNonBhpCategory = cat.length > 0 &&
            !cat.includes("OCHRONA OSOBISTA") &&
            !cat.includes("BHP") &&
            !cat.includes("RESZTKI") &&
            !cat.includes("POZOSTA");
        if (i.requiresInspection && !hasNonBhpCategory)
            return true;
        return false;
    };
    var getItemLocationName = function (item) {
        if (item.currentLocation && item.currentLocation.trim())
            return item.currentLocation;
        var matchedZone = storageLocations.find(function (l) {
            return (l.categories || []).includes(item.category) ||
                (l.categories || []).some(function (catId) { var _a; return ((_a = categoriesList.find(function (c) { return c.id === catId || c.name === catId; })) === null || _a === void 0 ? void 0 : _a.name) === item.category; });
        });
        return matchedZone ? matchedZone.name : "";
    };
    var isResidualItem = function (i) {
        if (i.isResidual || i.inventoryNumber === "RESZTKI" || i.category === "Pozostałości budowlane")
            return true;
        if (categoriesList.some(function (c) { return c.name === i.category || c.id === i.category; }))
            return true;
        return false;
    };
    var doesItemMatchResidualCategory = function (item, cat) {
        // 1. Bezpośrednie dopasowanie po nazwie lub ID kategorii
        if (item.category === cat.name || item.category === cat.id)
            return true;
        // 2. Dopasowanie po podkategorii
        if (item.subcategory && cat.subcategories.some(function (sub) { var _a; return sub.toLowerCase().trim() === ((_a = item.subcategory) === null || _a === void 0 ? void 0 : _a.toLowerCase().trim()); })) {
            return true;
        }
        // 3. Dopasowanie po słowach kluczowych w nazwie (inteligentny fallback dla importowanych materiałów)
        var nameLower = (item.name || "").toLowerCase();
        if (cat.id === "pustaki" && (nameLower.includes("bloczek") || nameLower.includes("pustak") || nameLower.includes("cegł") || nameLower.includes("cegl") || nameLower.includes("silikat") || nameLower.includes("termobet") || nameLower.includes("porotherm")))
            return true;
        if (cat.id === "kable-elektryka" && (nameLower.includes("bednarka") || nameLower.includes("kabel") || nameLower.includes("przewód") || nameLower.includes("przewod") || nameLower.includes("peszel") || nameLower.includes("wago")))
            return true;
        if (cat.id === "kleje" && (nameLower.includes("klej") || nameLower.includes("zaprawa") || nameLower.includes("wylewka") || nameLower.includes("sopro") || nameLower.includes("atlas")))
            return true;
        if (cat.id === "plyty-gk" && (nameLower.includes("płyt") || nameLower.includes("plyt") || nameLower.includes("profil") || nameLower.includes("cd60") || nameLower.includes("ud27") || nameLower.includes("knauf")))
            return true;
        if (cat.id === "farby-chemia" && (nameLower.includes("farb") || nameLower.includes("grunt") || nameLower.includes("hydroizolac") || nameLower.includes("impregnat")))
            return true;
        if (cat.id === "pianki-silikony" && (nameLower.includes("pian") || nameLower.includes("silikon") || nameLower.includes("akryl") || nameLower.includes("mamut")))
            return true;
        if (cat.id === "izolacje-folie" && (nameLower.includes("folia") || nameLower.includes("styropian") || nameLower.includes("wełna") || nameLower.includes("welna") || nameLower.includes("kubełkow") || nameLower.includes("kubelkow")))
            return true;
        if (cat.id === "szalunki" && (nameLower.includes("szalunk") || nameLower.includes("dystans") || nameLower.includes("konus") || nameLower.includes("korek beton") || nameLower.includes("gwiazdka")))
            return true;
        if (cat.id === "stal-ogrodzenia" && (nameLower.includes("stal") || nameLower.includes("zbrojen") || nameLower.includes("drut") || nameLower.includes("siatka zbroj") || nameLower.includes("ogrodzeniow")))
            return true;
        if (cat.id === "rury-kanalizacja" && (nameLower.includes("rur") || nameLower.includes("kanalizac") || nameLower.includes("dren") || nameLower.includes("odwodnien") || nameLower.includes("kształtk") || nameLower.includes("pex")))
            return true;
        if (cat.id === "drewno-odpady" && (nameLower.includes("drewn") || nameLower.includes("palet") || nameLower.includes("big-bag") || nameLower.includes("plandek") || nameLower.includes("kantówk")))
            return true;
        if (cat.id === "gipsy-gladzie" && (nameLower.includes("gips") || nameLower.includes("gładź") || nameLower.includes("gladź") || nameLower.includes("gladzie") || nameLower.includes("gładzie") || nameLower.includes("tynk") || nameLower.includes("szpachlow")))
            return true;
        return false;
    };
    var isDrobnicaItem = function (i) {
        if (isBhpItem(i))
            return false;
        // Ścisłe wykluczenie zaległego osprzętu i pozycji tymczasowych
        if (i.category === "Zaległości osprzętu")
            return false;
        var name = (i.name || "").toLowerCase();
        if (name.startsWith("[zaległy osprzęt]") || name.includes("zaległy osprzęt") || name.includes("zalegly osprzet"))
            return false;
        if (i.isTemporary)
            return false;
        return i.subType === "MANUAL" ||
            i.category === "Drobnica i materiały" ||
            i.category === "Materiały i osprzęt" ||
            i.category === "Drobnica" ||
            i.inventoryNumber === "OSPRZĘT" ||
            isResidualItem(i);
    };
    // ── Helpery koszyka (każda zmiana → zapis draftu) ─────────────────────────
    var addToCart = function (item) {
        if (item.availableQuantity <= 0)
            return alert("Brak na magazynie głównym.");
        if (cart.find(function (i) { return i.dbId === item.id; }))
            return;
        // Jeśli to sprzęt BHP, nakazujemy podanie pracownika
        if (isBhpItem(item)) {
            setBhpWorkerModal({ item: item, workerName: "" });
            return;
        }
        // Jeśli to sprzęt ilościowy (BULK), pokaż modal z pytaniem o ilość
        if (item.type === "BULK") {
            setBulkPickModal({ item: item, qty: 1 });
            return;
        }
        var isDrobnica = isDrobnicaItem(item);
        var isResidual = isResidualItem(item);
        var newCart = __spreadArray(__spreadArray([], cart, true), [{
                cartId: Date.now().toString(),
                isManual: false,
                dbId: item.id,
                name: item.name,
                type: item.type,
                inventoryNumber: item.inventoryNumber,
                quantity: 1,
                unit: item.unit || "szt.",
                imageUrl: item.imageUrl,
                maxQty: item.availableQuantity,
                isBhp: false,
                isDrobnica: isDrobnica,
                isResidual: isResidual,
                category: item.category,
                subcategory: item.subcategory,
                currentLocation: getItemLocationName(item) || item.currentLocation,
            }], false);
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
    };
    var confirmBhpAdd = function () {
        if (!bhpWorkerModal)
            return;
        var item = bhpWorkerModal.item, workerName = bhpWorkerModal.workerName;
        if (!workerName.trim()) {
            return alert("Wpisz imię i nazwisko pracownika, dla którego zamawiasz sprzęt BHP!");
        }
        var newCart = __spreadArray(__spreadArray([], cart, true), [{
                cartId: Date.now().toString(),
                isManual: false,
                dbId: item.id,
                name: item.name,
                type: item.type,
                inventoryNumber: item.inventoryNumber,
                quantity: 1,
                unit: item.unit || "szt.",
                imageUrl: item.imageUrl,
                maxQty: item.availableQuantity,
                isBhp: true,
                isDrobnica: false,
                isResidual: false,
                assignedWorkerName: workerName.trim(),
            }], false);
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        setBhpWorkerModal(null);
    };
    var confirmBulkAdd = function () {
        if (!bulkPickModal)
            return;
        var item = bulkPickModal.item, qty = bulkPickModal.qty;
        if (qty <= 0 || qty > item.availableQuantity) {
            return alert("Podaj ilo\u015B\u0107 od 0.1 do ".concat(item.availableQuantity, " ").concat(item.unit || "szt."));
        }
        var isDrobnica = isDrobnicaItem(item);
        var isResidual = isResidualItem(item);
        var newCart = __spreadArray(__spreadArray([], cart, true), [{
                cartId: Date.now().toString(),
                isManual: false,
                dbId: item.id,
                name: item.name,
                type: item.type,
                inventoryNumber: item.inventoryNumber,
                quantity: qty,
                unit: item.unit || "szt.",
                imageUrl: item.imageUrl,
                maxQty: item.availableQuantity,
                isBhp: false,
                isDrobnica: isDrobnica,
                isResidual: isResidual,
                category: item.category,
                subcategory: item.subcategory,
                currentLocation: getItemLocationName(item) || item.currentLocation,
            }], false);
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        setBulkPickModal(null); // Zamknij modal
    };
    var removeFromCart = function (cartId) {
        var newCart = cart.filter(function (i) { return i.cartId !== cartId; });
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
    };
    var updateQty = function (cartId, qty) {
        var safeQty = Math.max(0.01, qty);
        var newCart = cart.map(function (i) { return i.cartId === cartId ? __assign(__assign({}, i), { quantity: safeQty }) : i; });
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
    };
    var updateWorkerName = function (cartId, name) {
        var newCart = cart.map(function (i) { return i.cartId === cartId ? __assign(__assign({}, i), { assignedWorkerName: name }) : i; });
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
    };
    var handleSiteChange = function (siteId) {
        setSelectedSiteId(siteId);
        saveDraft(cart, siteId, orderNotes);
    };
    var handleNotesChange = function (notes) {
        setOrderNotes(notes);
        saveDraft(cart, selectedSiteId, notes);
    };
    // ── Wpis ręczny ───────────────────────────────────────────────────────────
    var openManualModal = function () {
        var existing = cart.find(function (item) { return item.isManual; });
        setManualText(existing ? existing.name : "");
        setIsManualModalOpen(true);
    };
    var saveManualEntry = function (text) {
        if (!text.trim()) {
            setIsManualModalOpen(false);
            return;
        }
        var existingManual = cart.find(function (item) { return item.isManual; });
        var newCart;
        if (existingManual) {
            newCart = cart.map(function (item) {
                return item.cartId === existingManual.cartId ? __assign(__assign({}, item), { name: text }) : item;
            });
        }
        else {
            newCart = __spreadArray(__spreadArray([], cart, true), [{
                    cartId: crypto.randomUUID(),
                    isManual: true,
                    name: text,
                    quantity: 1,
                }], false);
        }
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        setIsManualModalOpen(false);
    };
    // 🤖 Weryfikacja koszyka przez AI
    var verifyCartWithAI = function () { return __awaiter(_this, void 0, void 0, function () {
        var itemsToAnalyze, res, data, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (cart.length === 0)
                        return [2 /*return*/, alert("Twój koszyk jest pusty!")];
                    setIsVerifyingCart(true);
                    setCartSuggestions(null);
                    setSuggestionQtys({});
                    setSuggestionNames({});
                    itemsToAnalyze = cart.flatMap(function (item) {
                        if (item.isManual) {
                            return item.name.split("\n").filter(function (l) { return l.trim() !== ""; });
                        }
                        return ["".concat(item.quantity, "x ").concat(item.name)];
                    });
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/verify-cart", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ items: itemsToAnalyze })
                        })];
                case 2:
                    res = _a.sent();
                    if (!res.ok)
                        throw new Error("Błąd sieci");
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    setCartSuggestions(data);
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _a.sent();
                    alert("Błąd połączenia z AI. Spróbuj ponownie.");
                    return [3 /*break*/, 6];
                case 5:
                    setIsVerifyingCart(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Dodanie sugestii AI do wpisu ręcznego (z ilością, j.m. i edytowalną nazwą)
    var addSuggestionToCart = function (originalName, unit, idx) {
        var qty = suggestionQtys[idx] || 1;
        var finalName = suggestionNames[idx] !== undefined ? suggestionNames[idx] : originalName;
        var textToAdd = "".concat(qty, "x ").concat(finalName, " (j.m. ").concat(unit, ")");
        var existingManual = cart.find(function (item) { return item.isManual; });
        var newCart;
        if (existingManual) {
            var mergedText_1 = [existingManual.name, textToAdd].filter(Boolean).join("\n");
            newCart = cart.map(function (item) {
                return item.cartId === existingManual.cartId ? __assign(__assign({}, item), { name: mergedText_1 }) : item;
            });
        }
        else {
            newCart = __spreadArray(__spreadArray([], cart, true), [{
                    cartId: crypto.randomUUID(),
                    isManual: true,
                    name: textToAdd,
                    quantity: 1
                }], false);
        }
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        // Usuwamy dodaną sugestię z widoku
        if (cartSuggestions) {
            setCartSuggestions(__assign(__assign({}, cartSuggestions), { suggestedItems: cartSuggestions.suggestedItems.filter(function (s) { return s.name !== originalName; }) }));
        }
        // Czyścimy stan ilości dla tego indexu
        setSuggestionQtys(function (prev) {
            var next = __assign({}, prev);
            delete next[idx];
            return next;
        });
    };
    // Podmiana potocznej nazwy z koszyka na profesjonalną zasugerowaną przez AI
    var applyNormalization = function (original, professional) {
        var newCart = cart.map(function (c) {
            if (c.isManual && c.name.includes(original)) {
                // Podmiana stringa wewnątrz wieloliniowego tekstu wpisu ręcznego
                return __assign(__assign({}, c), { name: c.name.replace(original, professional) });
            }
            return c;
        });
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        // Ukryj wykorzystaną sugestię
        if (cartSuggestions) {
            setCartSuggestions(__assign(__assign({}, cartSuggestions), { normalizedItems: cartSuggestions.normalizedItems.filter(function (n) { return n.original !== original; }) }));
        }
    };
    // 💬 Funkcje Czatu Kosztorysanta
    var sendChatMessage = function (text_1) {
        var args_1 = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args_1[_i - 1] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([text_1], args_1, true), void 0, function (text, audioBase64) {
            var userDisplay, newHistory, intent, routerRes, routerData, routerErr_1, res, data_1, res, data_2, res, data_3, err_3;
            if (audioBase64 === void 0) { audioBase64 = null; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!text && !audioBase64)
                            return [2 /*return*/];
                        userDisplay = text ? text : "🎤 [Wiadomość głosowa]";
                        newHistory = __spreadArray(__spreadArray([], chatHistory, true), [{ role: 'user', content: userDisplay }], false);
                        setChatHistory(newHistory);
                        setChatInputText("");
                        setIsChatLoading(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 17, 18, 19]);
                        intent = "MATERIALY_ZAKUPY";
                        if (!text) return [3 /*break*/, 7];
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 6, , 7]);
                        return [4 /*yield*/, fetch("/api/ai-router", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ currentText: text })
                            })];
                    case 3:
                        routerRes = _a.sent();
                        if (!routerRes.ok) return [3 /*break*/, 5];
                        return [4 /*yield*/, routerRes.json()];
                    case 4:
                        routerData = _a.sent();
                        intent = routerData.intent || "MATERIALY_ZAKUPY";
                        console.log("🤖 Dyspozytor wykrył intencję:", intent);
                        _a.label = 5;
                    case 5: return [3 /*break*/, 7];
                    case 6:
                        routerErr_1 = _a.sent();
                        console.error("Błąd dyspozytora, wymuszam fallback do zakupów:", routerErr_1);
                        return [3 /*break*/, 7];
                    case 7:
                        if (!(intent === "MATERIALY_ZAKUPY" || audioBase64)) return [3 /*break*/, 10];
                        return [4 /*yield*/, fetch("/api/ai-chat-order", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                    history: chatHistory.filter(function (h) { return !h.generatedItems; }),
                                    currentText: text,
                                    currentAudioBase64: audioBase64
                                })
                            })];
                    case 8:
                        res = _a.sent();
                        if (!res.ok)
                            throw new Error("Błąd AI");
                        return [4 /*yield*/, res.json()];
                    case 9:
                        data_1 = _a.sent();
                        setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                                role: 'ai',
                                content: data_1.reply,
                                generatedItems: data_1.generatedItems && data_1.generatedItems.length > 0 ? data_1.generatedItems : undefined,
                                materialOptions: data_1.materialOptions,
                                originalRequest: data_1.originalRequest
                            }], false); });
                        return [3 /*break*/, 16];
                    case 10:
                        if (!(intent === "SPRZET_CZAS")) return [3 /*break*/, 13];
                        return [4 /*yield*/, fetch("/api/ai-equipment", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ request: text })
                            })];
                    case 11:
                        res = _a.sent();
                        if (!res.ok)
                            throw new Error("Błąd AI");
                        return [4 /*yield*/, res.json()];
                    case 12:
                        data_2 = _a.sent();
                        setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                                role: 'ai',
                                content: data_2.reply,
                                generatedItems: data_2.generatedItems,
                                reasoning: data_2.reasoning,
                                asciiDrawing: data_2.asciiDrawing,
                                isEquipment: true // <--- DODANY ZNACZNIK (ZABLOKUJE KOSZYK DLA MASZYN)
                            }], false); });
                        return [3 /*break*/, 16];
                    case 13: return [4 /*yield*/, fetch("/api/ai-knowledge", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ request: text })
                        })];
                    case 14:
                        res = _a.sent();
                        if (!res.ok)
                            throw new Error("Błąd AI");
                        return [4 /*yield*/, res.json()];
                    case 15:
                        data_3 = _a.sent();
                        setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                                role: 'ai',
                                content: data_3.reply
                            }], false); });
                        _a.label = 16;
                    case 16: return [3 /*break*/, 19];
                    case 17:
                        err_3 = _a.sent();
                        alert("Błąd połączenia z Kosztorysantem.");
                        return [3 /*break*/, 19];
                    case 18:
                        setIsChatLoading(false);
                        return [7 /*endfinally*/];
                    case 19: return [2 /*return*/];
                }
            });
        });
    };
    // Funkcja wywołująca AI nr 2 (Kalkulator)
    var sendToCalculator = function (msgIndex, originalRequest) { return __awaiter(_this, void 0, void 0, function () {
        var selections, selectionText, promptForCalculator, res, data_4, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    selections = chatSelections[msgIndex];
                    if (!selections)
                        return [2 /*return*/, alert("Wybierz najpierw parametry materiałów!")];
                    selectionText = Object.entries(selections).map(function (_a) {
                        var cat = _a[0], opt = _a[1];
                        return "".concat(cat, ": ").concat(opt);
                    }).join(", ");
                    promptForCalculator = "Wymiary/Zadanie: ".concat(originalRequest, "\nWybrane materia\u0142y: ").concat(selectionText);
                    // Dodajemy info do czatu
                    setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{ role: 'user', content: "Oblicz dla: ".concat(selectionText) }], false); });
                    setIsChatLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/ai-calculator", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ request: promptForCalculator })
                        })];
                case 2:
                    res = _a.sent();
                    if (!res.ok)
                        throw new Error("Błąd Kalkulatora AI");
                    return [4 /*yield*/, res.json()];
                case 3:
                    data_4 = _a.sent();
                    setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                            role: 'ai',
                            content: data_4.reply,
                            generatedItems: data_4.generatedItems,
                            reasoning: data_4.reasoning, // <--- ZAPIS TOKU OBLICZEŃ
                            asciiDrawing: data_4.asciiDrawing // <--- ZAPIS RYSUNKU ASCII
                        }], false); });
                    return [3 /*break*/, 6];
                case 4:
                    err_4 = _a.sent();
                    alert("Błąd połączenia z Kalkulatorem.");
                    return [3 /*break*/, 6];
                case 5:
                    setIsChatLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var startChatRecording = function () { return __awaiter(_this, void 0, void 0, function () {
        var stream_1, recorder, err_5;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, navigator.mediaDevices.getUserMedia({ audio: true })];
                case 1:
                    stream_1 = _a.sent();
                    recorder = new MediaRecorder(stream_1);
                    chatAudioChunks.current = [];
                    recorder.ondataavailable = function (e) { if (e.data.size > 0)
                        chatAudioChunks.current.push(e.data); };
                    recorder.onstop = function () { return __awaiter(_this, void 0, void 0, function () {
                        var blob, reader;
                        return __generator(this, function (_a) {
                            blob = new Blob(chatAudioChunks.current, { type: 'audio/mp3' });
                            stream_1.getTracks().forEach(function (t) { return t.stop(); });
                            reader = new FileReader();
                            reader.readAsDataURL(blob);
                            reader.onloadend = function () {
                                var base64 = reader.result.split(',')[1];
                                sendChatMessage("", base64); // Wysyłamy tylko audio
                            };
                            return [2 /*return*/];
                        });
                    }); };
                    chatMediaRecorder.current = recorder;
                    recorder.start();
                    setIsChatRecording(true);
                    return [3 /*break*/, 3];
                case 2:
                    err_5 = _a.sent();
                    alert("Brak dostępu do mikrofonu.");
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var stopChatRecording = function () {
        if (chatMediaRecorder.current && isChatRecording) {
            chatMediaRecorder.current.stop();
            setIsChatRecording(false);
        }
    };
    var applyGeneratedItemsToCart = function (items) {
        var textLines = items.map(function (i) { return "".concat(i.quantity, "x ").concat(i.name, " (j.m. ").concat(i.unit, ")"); }).join("\n");
        var existingManual = cart.find(function (item) { return item.isManual; });
        var newCart;
        if (existingManual) {
            newCart = cart.map(function (item) {
                return item.cartId === existingManual.cartId
                    ? __assign(__assign({}, item), { name: [existingManual.name, textLines].filter(Boolean).join("\n") }) : item;
            });
        }
        else {
            newCart = __spreadArray(__spreadArray([], cart, true), [{ cartId: crypto.randomUUID(), isManual: true, name: textLines, quantity: 1 }], false);
        }
        setCart(newCart);
        saveDraft(newCart, selectedSiteId, orderNotes);
        setIsChatOpen(false); // Zamykamy czat po dodaniu
    };
    // --- Funkcje do edycji wyliczonych materiałów w czacie ---
    var updateGeneratedItemQty = function (msgIndex, itemIndex, newQty) {
        setChatHistory(function (prev) {
            var next = __spreadArray([], prev, true);
            var msg = __assign({}, next[msgIndex]);
            if (msg.generatedItems) {
                var items_1 = __spreadArray([], msg.generatedItems, true);
                items_1[itemIndex] = __assign(__assign({}, items_1[itemIndex]), { quantity: Math.max(1, newQty) });
                msg.generatedItems = items_1;
            }
            next[msgIndex] = msg;
            return next;
        });
    };
    var removeGeneratedItem = function (msgIndex, itemIndex) {
        setChatHistory(function (prev) {
            var next = __spreadArray([], prev, true);
            var msg = __assign({}, next[msgIndex]);
            if (msg.generatedItems) {
                var items_2 = __spreadArray([], msg.generatedItems, true);
                items_2.splice(itemIndex, 1);
                msg.generatedItems = items_2;
            }
            next[msgIndex] = msg;
            return next;
        });
    };
    // Pobieranie oczekujących notatek głosowych i automatyczne zaznaczenie ich do procesu
    var openVoiceModal = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, docs, initialSelected_1, err_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSiteId)
                        return [2 /*return*/, alert("Najpierw wybierz budowę, aby pobrać przypisane do niej notatki!")];
                    setIsVoiceModalOpen(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "voiceOrders"), (0, firestore_1.where)("siteId", "==", selectedSiteId), (0, firestore_1.where)("status", "==", "PENDING"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    docs = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setVoiceOrders(docs);
                    initialSelected_1 = {};
                    docs.forEach(function (vo) { initialSelected_1[vo.id] = true; });
                    setSelectedVoiceOrderIds(initialSelected_1);
                    return [3 /*break*/, 4];
                case 3:
                    err_6 = _a.sent();
                    console.error("Błąd pobierania notatek głosowych:", err_6);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Ręczne usuwanie notatki głosowej z bazy Firestore i chmury Storage
    var handleDeleteVoiceOrder = function (orderId) { return __awaiter(_this, void 0, void 0, function () {
        var storage, audioRef, storageErr_1, err_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("⚠️ Czy na pewno chcesz trwale usunąć to nagranie z bazy danych? Tej operacji nie można cofnąć."))
                        return [2 /*return*/];
                    storage = (0, storage_1.getStorage)();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, , 8]);
                    if (!user) return [3 /*break*/, 5];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    audioRef = (0, storage_1.ref)(storage, "voice_orders/".concat(user.uid, "/").concat(orderId, ".mp3"));
                    return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 5];
                case 4:
                    storageErr_1 = _a.sent();
                    console.warn("Plik audio nie istniał w Storage lub błąd uprawnień:", storageErr_1);
                    return [3 /*break*/, 5];
                case 5: 
                // 2. Usuń dokument z Firestore
                return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "voiceOrders", orderId))];
                case 6:
                    // 2. Usuń dokument z Firestore
                    _a.sent();
                    setVoiceOrders(function (prev) { return prev.filter(function (vo) { return vo.id !== orderId; }); });
                    alert("Nagranie zostało pomyślnie skasowane.");
                    return [3 /*break*/, 8];
                case 7:
                    err_7 = _a.sent();
                    alert("Błąd usuwania nagrania: " + err_7);
                    return [3 /*break*/, 8];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    // Masowe przetwarzanie zaznaczonych notatek przez AI
    var handleProcessSelectedVoiceOrders = function () { return __awaiter(_this, void 0, void 0, function () {
        var targetOrders, combinedWarehouse_1, combinedWizardItems_1, processedIds_1, results, err_8;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    targetOrders = voiceOrders.filter(function (vo) { return selectedVoiceOrderIds[vo.id]; });
                    if (targetOrders.length === 0)
                        return [2 /*return*/, alert("Wybierz przynajmniej jedno nagranie do przetworzenia!")];
                    setIsParsingVoice("BULK"); // Włącza ekran ładowania
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 8, 9, 10]);
                    combinedWarehouse_1 = [];
                    combinedWizardItems_1 = [];
                    processedIds_1 = [];
                    return [4 /*yield*/, Promise.all(targetOrders.map(function (vo) { return __awaiter(_this, void 0, void 0, function () {
                            var res, data, err_9;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        _a.trys.push([0, 3, , 4]);
                                        return [4 /*yield*/, fetch("/api/parse-audio", {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({ audioUrl: vo.audioUrl })
                                            })];
                                    case 1:
                                        res = _a.sent();
                                        if (!res.ok)
                                            throw new Error("Błąd sieci");
                                        return [4 /*yield*/, res.json()];
                                    case 2:
                                        data = _a.sent();
                                        return [2 /*return*/, { vo: vo, data: data }];
                                    case 3:
                                        err_9 = _a.sent();
                                        console.error("B\u0142\u0105d nagrania ".concat(vo.id, ":"), err_9);
                                        return [2 /*return*/, { vo: vo, data: null }];
                                    case 4: return [2 /*return*/];
                                }
                            });
                        }); }))];
                case 2:
                    results = _a.sent();
                    results.forEach(function (_a) {
                        var vo = _a.vo, data = _a.data;
                        if (data && data.items) {
                            processedIds_1.push(vo.id);
                            // 1. Zbiór narzędzi z magazynu
                            var wh = data.items
                                .filter(function (i) { return i.type === "WAREHOUSE"; })
                                .map(function (i) { return "".concat(i.quantity, "x ").concat(i.roughName); });
                            combinedWarehouse_1 = __spreadArray(__spreadArray([], combinedWarehouse_1, true), wh, true);
                            // 2. Zbiór materiałów budowlanych (Zapisujemy audioUrl pod pozycję!)
                            var pur = data.items
                                .filter(function (i) { return i.type === "PURCHASE"; })
                                .map(function (i) { return (__assign(__assign({}, i), { audioUrl: vo.audioUrl })); });
                            combinedWizardItems_1 = __spreadArray(__spreadArray([], combinedWizardItems_1, true), pur, true);
                        }
                    });
                    if (!(combinedWarehouse_1.length > 0 || combinedWizardItems_1.length > 0)) return [3 /*break*/, 6];
                    setWarehouseNotes(function (prev) { return __spreadArray(__spreadArray([], prev, true), combinedWarehouse_1, true); });
                    setWizardItems(combinedWizardItems_1);
                    setWizardSelections({});
                    setActiveVoiceOrderIds(processedIds_1);
                    setIsVoiceModalOpen(false); // Zamykamy listę, przechodzimy do kreatora
                    if (!(combinedWizardItems_1.length > 0)) return [3 /*break*/, 3];
                    setWizardStep(0); // Otwieramy krok 1 kreatora dla materiałów
                    return [3 /*break*/, 5];
                case 3: 
                // Jeśli były tylko narzędzia, od razu usuwamy przetworzone notatki z bazy!
                return [4 /*yield*/, Promise.all(processedIds_1.map(function (id) { return (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "voiceOrders", id)); }))];
                case 4:
                    // Jeśli były tylko narzędzia, od razu usuwamy przetworzone notatki z bazy!
                    _a.sent();
                    alert("\uD83D\uDCCB Zaimportowano zapotrzebowanie na sprz\u0119t z magazynu: ".concat(combinedWarehouse_1.join(", "), ".\nNagrania zosta\u0142y pomy\u015Blnie oczyszczone z bazy."));
                    _a.label = 5;
                case 5: return [3 /*break*/, 7];
                case 6:
                    alert("AI nie wykryło żadnych konkretnych pozycji w zaznaczonych nagraniach.");
                    _a.label = 7;
                case 7: return [3 /*break*/, 10];
                case 8:
                    err_8 = _a.sent();
                    alert("Błąd masowego przetwarzania AI: " + err_8.message);
                    return [3 /*break*/, 10];
                case 9:
                    setIsParsingVoice(null);
                    return [7 /*endfinally*/];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    // Zapisanie dookreślonych w kreatorze materiałów do koszyka + automatyczne czyszczenie bazy
    var handleFinishWizard = function () { return __awaiter(_this, void 0, void 0, function () {
        var materialsToAppend, i, item, selection, formattedLines, existingManual_1, newCart, mergedText_2, storage_2, err_10;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    materialsToAppend = [];
                    for (i = 0; i < wizardItems.length; i++) {
                        item = wizardItems[i];
                        selection = wizardSelections[i];
                        if (selection) {
                            materialsToAppend.push("".concat(item.quantity, "x ").concat(selection, " (j.m. ").concat(item.unit, ")"));
                        }
                    }
                    if (materialsToAppend.length > 0) {
                        formattedLines = materialsToAppend.join("\n");
                        existingManual_1 = cart.find(function (item) { return item.isManual; });
                        newCart = void 0;
                        if (existingManual_1) {
                            mergedText_2 = [existingManual_1.name, formattedLines].filter(Boolean).join("\n");
                            newCart = cart.map(function (item) {
                                return item.cartId === existingManual_1.cartId ? __assign(__assign({}, item), { name: mergedText_2 }) : item;
                            });
                        }
                        else {
                            newCart = __spreadArray(__spreadArray([], cart, true), [{
                                    cartId: crypto.randomUUID(),
                                    isManual: true,
                                    name: formattedLines,
                                    quantity: 1
                                }], false);
                        }
                        setCart(newCart);
                        saveDraft(newCart, selectedSiteId, orderNotes);
                    }
                    if (!(activeVoiceOrderIds.length > 0 && user)) return [3 /*break*/, 4];
                    storage_2 = (0, storage_1.getStorage)();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, Promise.all(activeVoiceOrderIds.map(function (id) { return __awaiter(_this, void 0, void 0, function () {
                            var audioRef, storageErr_2;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        _a.trys.push([0, 2, , 3]);
                                        audioRef = (0, storage_1.ref)(storage_2, "voice_orders/".concat(user.uid, "/").concat(id, ".mp3"));
                                        return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                                    case 1:
                                        _a.sent();
                                        return [3 /*break*/, 3];
                                    case 2:
                                        storageErr_2 = _a.sent();
                                        console.error("B\u0142\u0105d usuwania pliku audio ".concat(id, " z Storage:"), storageErr_2);
                                        return [3 /*break*/, 3];
                                    case 3: 
                                    // 2. Usuń dokument tekstowy z Firestore
                                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "voiceOrders", id))];
                                    case 4:
                                        // 2. Usuń dokument tekstowy z Firestore
                                        _a.sent();
                                        return [2 /*return*/];
                                }
                            });
                        }); }))];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    err_10 = _a.sent();
                    console.error("Błąd czyszczenia przetworzonych notatek z bazy:", err_10);
                    return [3 /*break*/, 4];
                case 4:
                    alert("🎉 Wszystkie materiały zostały doprecyzowane i zapisane w Twoim koszyku. Zużyte nagrania usunięto z chmury.");
                    setWizardStep(-1);
                    setWizardItems([]);
                    setActiveVoiceOrderIds([]);
                    return [2 /*return*/];
            }
        });
    }); };
    // ── Wysyłka zamówienia ────────────────────────────────────────────────────
    var handleSubmitOrder = function () { return __awaiter(_this, void 0, void 0, function () {
        var emptyManuals, missingBhp, orderId, narzedzia, bhpItems, rusztowania, drobnica, materialyDodatkowe, processedCart, res, errData, error_2;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!selectedSiteId)
                        return [2 /*return*/, alert("Wybierz budowę!")];
                    if (cart.length === 0)
                        return [2 /*return*/, alert("Koszyk jest pusty!")];
                    emptyManuals = cart.filter(function (i) { return i.isManual && !i.name.trim(); });
                    if (emptyManuals.length > 0)
                        return [2 /*return*/, alert("Uzupełnij wpisy ręczne lub je usuń z koszyka!")];
                    missingBhp = cart.filter(function (i) { var _a; return i.isBhp && !((_a = i.assignedWorkerName) === null || _a === void 0 ? void 0 : _a.trim()); });
                    if (missingBhp.length > 0) {
                        setIsCartOpen(true);
                        return [2 /*return*/, alert("\u26A0\uFE0F Sprz\u0119t Ochrony Osobistej (BHP) wymaga wskazania pracownika!\n\n" +
                                "Podaj imi\u0119 i nazwisko dla:\n" +
                                missingBhp.map(function (i) { return "\u2022 ".concat(i.name); }).join("\n") +
                                "\n\nUzupe\u0142nij dane w koszyku przed wys\u0142aniem zam\u00F3wienia.")];
                    }
                    setIsSubmitting(true);
                    orderId = "ZAM-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(1000 + Math.random() * 9000));
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 6, 7, 8]);
                    narzedzia = cart
                        .filter(function (i) { return !i.isManual && i.type === "UNIQUE" && !i.isBhp && !i.isDrobnica; })
                        .map(function (i) { return ({ name: i.name, inventoryNumber: i.inventoryNumber, quantity: 1, section: "NARZĘDZIA" }); });
                    bhpItems = cart
                        .filter(function (i) { return !i.isManual && i.isBhp; })
                        .map(function (i) {
                        var _a;
                        return ({
                            name: "".concat(i.name, " [Dla: ").concat((_a = i.assignedWorkerName) === null || _a === void 0 ? void 0 : _a.trim(), "]"),
                            inventoryNumber: i.inventoryNumber,
                            quantity: i.quantity || 1,
                            section: "NARZĘDZIA",
                        });
                    });
                    rusztowania = cart
                        .filter(function (i) { return !i.isManual && i.type === "BULK" && !i.isDrobnica && !i.isBhp; })
                        .map(function (i) { return ({ name: i.name, inventoryNumber: i.inventoryNumber, quantity: i.quantity, section: "RUSZTOWANIA" }); });
                    drobnica = cart
                        .filter(function (i) { return !i.isManual && (i.isDrobnica || i.isResidual); })
                        .map(function (i) {
                        var locInfo = i.currentLocation ? " [Sektor: ".concat(i.currentLocation, "]") : "";
                        var codeInfo = i.inventoryNumber && i.inventoryNumber !== "OSPRZĘT" ? " (Kod: ".concat(i.inventoryNumber, ")") : "";
                        var unitInfo = i.unit && i.unit !== "szt." ? " [".concat(i.unit, "]") : "";
                        return {
                            name: "".concat(i.name).concat(codeInfo).concat(unitInfo).concat(locInfo),
                            inventoryNumber: i.inventoryNumber,
                            quantity: i.quantity,
                            section: "MATERIAŁY DODATKOWE"
                        };
                    });
                    materialyDodatkowe = __spreadArray(__spreadArray([], drobnica, true), cart
                        .filter(function (i) { return i.isManual; })
                        .flatMap(function (i) {
                        return i.name.split("\n")
                            .filter(function (l) { return l.trim() !== ""; })
                            .map(function (l) { return ({ name: l.trim(), quantity: 1, section: "MATERIAŁY DODATKOWE" }); });
                    }), true);
                    processedCart = __spreadArray(__spreadArray(__spreadArray(__spreadArray([], narzedzia, true), bhpItems, true), rusztowania, true), materialyDodatkowe, true);
                    return [4 /*yield*/, fetch("/api/orders", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                orderId: orderId,
                                siteId: selectedSiteId,
                                siteName: (_a = sites.find(function (s) { return s.id === selectedSiteId; })) === null || _a === void 0 ? void 0 : _a.name,
                                // Dane zamawiającego — z kontekstu sesji, nie z formularza
                                user: {
                                    uid: user === null || user === void 0 ? void 0 : user.uid,
                                    firstName: user === null || user === void 0 ? void 0 : user.firstName,
                                    lastName: user === null || user === void 0 ? void 0 : user.lastName,
                                    email: user === null || user === void 0 ? void 0 : user.email,
                                },
                                cart: processedCart,
                                sections: { narzedzia: __spreadArray(__spreadArray([], narzedzia, true), bhpItems, true), rusztowania: rusztowania, materialyDodatkowe: materialyDodatkowe },
                                notes: orderNotes,
                            }),
                        })];
                case 2:
                    res = _b.sent();
                    if (!res.ok) return [3 /*break*/, 3];
                    // Wyczyść lokalny stan (draft usuwa serwer)
                    setCart([]);
                    setOrderNotes("");
                    setIsCartOpen(false);
                    alert("\u2705 Zam\u00F3wienie ".concat(orderId, " zosta\u0142o z\u0142o\u017Cone!\nPDF wys\u0142ano na e-mail."));
                    return [3 /*break*/, 5];
                case 3: return [4 /*yield*/, res.json()];
                case 4:
                    errData = _b.sent();
                    alert("Błąd wysyłki: " + (errData.error || "Nieznany błąd"));
                    _b.label = 5;
                case 5: return [3 /*break*/, 8];
                case 6:
                    error_2 = _b.sent();
                    console.error(error_2);
                    alert("Błąd wysyłki zamówienia.");
                    return [3 /*break*/, 8];
                case 7:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    // ── Filtrowanie katalogu ───────────────────────────────────────────────────
    var uniqueCategories = Array.from(new Set(items.filter(function (i) { return i.type === "UNIQUE" && !isBhpItem(i) && !isDrobnicaItem(i); }).map(function (i) { return i.category; }).filter(Boolean))).sort();
    var getResidualCategoryCount = function (cat) {
        return items.filter(function (i) {
            return i.status === "sprawne" &&
                i.availableQuantity > 0 &&
                isResidualItem(i) &&
                doesItemMatchResidualCategory(i, cat);
        }).length;
    };
    var totalResidualsCount = items.filter(function (i) {
        return i.status === "sprawne" &&
            i.availableQuantity > 0 &&
            isResidualItem(i);
    }).length;
    var uncategorizedResidualsCount = items.filter(function (i) {
        return i.status === "sprawne" &&
            i.availableQuantity > 0 &&
            isResidualItem(i) &&
            !categoriesList.some(function (cat) { return doesItemMatchResidualCategory(i, cat); });
    }).length;
    var getVisibleItems = function () {
        var filtered = items.filter(function (i) {
            return i.status === "sprawne" &&
                i.name.toLowerCase().includes(searchTerm.toLowerCase());
        });
        if (activeTab === "UNIQUE") {
            var uniqueItems = filtered.filter(function (i) { return i.type === "UNIQUE" && i.availableQuantity > 0 && !isBhpItem(i) && !isDrobnicaItem(i); });
            if (selectedCategory !== "ALL") {
                uniqueItems = uniqueItems.filter(function (i) { return i.category === selectedCategory; });
            }
            return uniqueItems;
        }
        else if (activeTab === "BULK") {
            var bulkItems = filtered.filter(function (i) { return i.type === "BULK" && !isDrobnicaItem(i) && !isBhpItem(i) && i.category !== "Zaległości osprzętu"; });
            if (selectedSystemId) {
                return bulkItems.filter(function (i) { return i.subType === "SUB_ITEM" && i.mainCategoryId === selectedSystemId; });
            }
            return bulkItems.filter(function (i) { return i.subType === "MAIN_CAT"; });
        }
        else if (activeTab === "OTHER") {
            // Zakładka Drobnica / Osprzęt
            var drobnicaItems = filtered.filter(function (i) { return isDrobnicaItem(i) && i.availableQuantity > 0; });
            if (drobnicaFilter === "EQUIPMENT") {
                drobnicaItems = drobnicaItems.filter(function (i) { return !isResidualItem(i); });
            }
            else if (drobnicaFilter === "RESIDUALS") {
                drobnicaItems = drobnicaItems.filter(function (i) { return isResidualItem(i); });
            }
            return drobnicaItems;
        }
        else if (activeTab === "RESIDUALS") {
            // Zakładka Materiały z Placu (Resztki)
            var residualItems = filtered.filter(function (i) { return isResidualItem(i) && i.availableQuantity > 0; });
            // Filtr kategorii głównej
            if (selectedResidualCategory !== "ALL") {
                if (selectedResidualCategory === "UNCATEGORIZED") {
                    residualItems = residualItems.filter(function (i) { return !categoriesList.some(function (cat) { return doesItemMatchResidualCategory(i, cat); }); });
                }
                else {
                    var targetCat_1 = categoriesList.find(function (c) { return c.id === selectedResidualCategory || c.name === selectedResidualCategory; });
                    if (targetCat_1) {
                        residualItems = residualItems.filter(function (i) { return doesItemMatchResidualCategory(i, targetCat_1); });
                    }
                }
            }
            // Filtr podkategorii
            if (selectedResidualSubcategory !== "ALL") {
                residualItems = residualItems.filter(function (i) {
                    return i.subcategory === selectedResidualSubcategory ||
                        (i.name || "").toLowerCase().includes(selectedResidualSubcategory.toLowerCase());
                });
            }
            // Filtr strefy składowania / sektora
            if (selectedZoneFilter !== "ALL") {
                residualItems = residualItems.filter(function (i) {
                    var loc = getItemLocationName(i);
                    return loc && loc.toLowerCase() === selectedZoneFilter.toLowerCase();
                });
            }
            return residualItems;
        }
        else if (activeTab === "BHP") {
            // Zakładka Ochrona Osobista (BHP)
            return filtered.filter(function (i) { return isBhpItem(i) && i.availableQuantity > 0; });
        }
        return [];
    };
    // ─── RENDER ───────────────────────────────────────────────────────────────
    return (<div className="p-4 md:p-6 max-w-[1600px] mx-auto h-[90vh] flex flex-col relative animate-fade-in overflow-hidden">

            {/* ── Nagłówek ── */}
            <div className="flex justify-between items-center mb-4 border-b pb-4">
                <div>
                    <h1 className="text-2xl font-black text-slate-800 tracking-tighter uppercase italic">Sklep PESAM</h1>
                    {/* Informacja o kierowniku */}
                    <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        Zalogowany: <span className="font-bold text-slate-700">{user === null || user === void 0 ? void 0 : user.firstName} {user === null || user === void 0 ? void 0 : user.lastName}</span>
                        {sites.length === 1 && (<> · Budowa: <span className="font-bold text-blue-600">{sites[0].name}</span></>)}
                    </p>
                </div>
                <button onClick={function () { return setIsCartOpen(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold shadow-md flex items-center gap-2 transition-all relative">
                    🛒 KOSZYK
                    <span className="bg-white text-blue-600 px-1.5 rounded-md text-[10px] font-black">{cart.length}</span>
                    {/* Wskaźnik niewyslaneog draftu */}
                    {cart.length > 0 && (<span className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-green-400 rounded-full border-2 border-white" title="Koszyk zapisany"/>)}
                </button>
            </div>

            {/* Pasek informacyjny o niezapisanym koszyku */}
            {cart.length > 0 && (<div className="mb-3 px-4 py-2 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3 text-xs">
                    <span className="text-green-600">💾</span>
                    <span className="text-green-700 font-medium">
                        Twój koszyk ({cart.length} poz.) jest automatycznie zapisywany — możesz go bezpiecznie zamknąć i wrócić później.
                    </span>
                    {draftSaving && <span className="text-green-500 italic">Zapisuję...</span>}
                </div>)}

            {/* ── Filtry ── */}
            <div className="flex flex-col md:flex-row gap-3 mb-6 items-center">
                <input type="text" placeholder="Szukaj (np. szlifierka...)" value={searchTerm} onChange={function (e) { return setSearchTerm(e.target.value); }} className="p-2.5 border rounded-xl flex-1 max-w-sm text-sm outline-none focus:border-blue-500 shadow-sm"/>
                {activeTab === "UNIQUE" && (<select value={selectedCategory} onChange={function (e) { return setSelectedCategory(e.target.value); }} className="p-2.5 border rounded-xl bg-white text-sm text-slate-700 outline-none focus:border-blue-500 shadow-sm cursor-pointer">
                        <option value="ALL">Wszystkie kategorie</option>
                        {uniqueCategories.map(function (cat) { return (<option key={cat} value={cat}>{cat}</option>); })}
                    </select>)}
                {activeTab === "RESIDUALS" && (<select value={selectedZoneFilter} onChange={function (e) { return setSelectedZoneFilter(e.target.value); }} className="p-2.5 border rounded-xl bg-white text-xs font-bold text-slate-700 outline-none focus:border-amber-500 shadow-sm cursor-pointer">
                        <option value="ALL">📍 Wszystkie strefy / sektory</option>
                        {storageLocations.map(function (loc) { return (<option key={loc.id} value={loc.name}>📍 {loc.name}</option>); })}
                    </select>)}
                {activeTab === "OTHER" && (<div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm text-[11px] font-bold">
                        <button onClick={function () { return setDrobnicaFilter("ALL"); }} className={"px-2.5 py-1 rounded-lg transition ".concat(drobnicaFilter === "ALL" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100")}>Wszystko</button>
                        <button onClick={function () { return setDrobnicaFilter("EQUIPMENT"); }} className={"px-2.5 py-1 rounded-lg transition ".concat(drobnicaFilter === "EQUIPMENT" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100")}>📦 Tylko osprzęt</button>
                        <button onClick={function () { setActiveTab("RESIDUALS"); setSelectedResidualCategory("ALL"); }} className="px-2.5 py-1 rounded-lg text-amber-800 hover:bg-amber-50 transition flex items-center gap-1 font-black">🧱 Materiały z placu ({totalResidualsCount}) →</button>
                    </div>)}
                <div className="flex bg-slate-100 p-1 rounded-xl shadow-inner border border-slate-200 flex-wrap gap-1">
                    <button onClick={function () { setActiveTab("UNIQUE"); setSelectedSystemId(null); setSelectedCategory("ALL"); }} className={"px-3.5 py-1.5 rounded-lg text-[11px] font-black transition-all ".concat(activeTab === "UNIQUE" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700")}>NARZĘDZIA</button>
                    <button onClick={function () { setActiveTab("BULK"); setSelectedSystemId(null); }} className={"px-3.5 py-1.5 rounded-lg text-[11px] font-black transition-all ".concat(activeTab === "BULK" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-slate-700")}>RUSZTOWANIA</button>
                    <button onClick={function () { setActiveTab("OTHER"); setSelectedSystemId(null); setDrobnicaFilter("ALL"); }} className={"px-3.5 py-1.5 rounded-lg text-[11px] font-black transition-all ".concat(activeTab === "OTHER" ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500 hover:text-slate-700")}>DROBNICA / OSPRZĘT</button>
                    <button onClick={function () { setActiveTab("RESIDUALS"); setSelectedSystemId(null); setSelectedResidualCategory("ALL"); setSelectedResidualSubcategory("ALL"); setSelectedZoneFilter("ALL"); }} className={"px-3.5 py-1.5 rounded-lg text-[11px] font-black transition-all flex items-center gap-1.5 ".concat(activeTab === "RESIDUALS" ? "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm font-black" : "text-amber-800 hover:text-amber-950 hover:bg-amber-100/50")}>
                        <span>🧱 MATERIAŁY Z PLACU (RESZTKI)</span>
                        <span className={"px-1.5 py-0.2 rounded-full text-[9px] font-black ".concat(activeTab === "RESIDUALS" ? "bg-slate-950 text-amber-300" : "bg-amber-200/80 text-amber-900")}>{totalResidualsCount}</span>
                    </button>
                    <button onClick={function () { setActiveTab("BHP"); setSelectedSystemId(null); }} className={"px-3.5 py-1.5 rounded-lg text-[11px] font-black transition-all ".concat(activeTab === "BHP" ? "bg-white text-purple-700 shadow-sm" : "text-slate-500 hover:text-slate-700")}>🦺 OCHRONA OSOBISTA (BHP)</button>
                </div>
                {selectedSystemId && (<button onClick={function () { return setSelectedSystemId(null); }} className="text-[11px] font-black text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">← WRÓĆ DO SYSTEMÓW</button>)}
            </div>

            {/* ── ROZGAŁĘZIENIE KATEGORII DLA MATERIAŁÓW Z PLACU (RESZTEK) ── */}
            {activeTab === "RESIDUALS" && (<div className="mb-4 space-y-2 animate-fade-in flex-shrink-0">
                    {/* Pozioma lista głównych kategorii */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-amber-300">
                        <button onClick={function () { setSelectedResidualCategory("ALL"); setSelectedResidualSubcategory("ALL"); }} className={"flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-sm ".concat(selectedResidualCategory === "ALL"
                ? "bg-amber-500 text-slate-950 ring-2 ring-amber-400 font-black scale-[1.02]"
                : "bg-white text-slate-700 hover:bg-amber-50 border border-slate-200 hover:border-amber-300")}>
                            <span>📦 Wszystkie materiały</span>
                            <span className={"px-1.5 py-0.2 rounded-full text-[10px] font-black ".concat(selectedResidualCategory === "ALL" ? "bg-slate-950 text-amber-300" : "bg-slate-100 text-slate-600")}>{totalResidualsCount}</span>
                        </button>

                        {categoriesList.map(function (cat) {
                var count = getResidualCategoryCount(cat);
                var isSelected = selectedResidualCategory === cat.id || selectedResidualCategory === cat.name;
                return (<button key={cat.id || cat.name} onClick={function () {
                        setSelectedResidualCategory(cat.id);
                        setSelectedResidualSubcategory("ALL");
                    }} className={"flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm ".concat(isSelected
                        ? "bg-amber-500 text-slate-950 ring-2 ring-amber-400 font-black scale-[1.02]"
                        : count > 0
                            ? "bg-white text-slate-800 hover:bg-amber-50/80 border border-slate-200 hover:border-amber-300"
                            : "bg-slate-50 text-slate-400 border border-slate-200 opacity-60 hover:opacity-100")}>
                                    <span>{cat.icon || "📦"}</span>
                                    <span>{cat.name}</span>
                                    <span className={"px-1.5 py-0.2 rounded-full text-[10px] font-black ".concat(isSelected ? "bg-slate-950 text-amber-300" : count > 0 ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-500")}>{count}</span>
                                </button>);
            })}

                        {uncategorizedResidualsCount > 0 && (<button onClick={function () { setSelectedResidualCategory("UNCATEGORIZED"); setSelectedResidualSubcategory("ALL"); }} className={"flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm ".concat(selectedResidualCategory === "UNCATEGORIZED"
                    ? "bg-amber-500 text-slate-950 ring-2 ring-amber-400 font-black scale-[1.02]"
                    : "bg-white text-amber-800 hover:bg-amber-50 border border-amber-200")}>
                                <span>⚠️ Pozostałe resztki</span>
                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-100 text-amber-900">
                                    {uncategorizedResidualsCount}
                                </span>
                            </button>)}
                    </div>

                    {/* Pasek podkategorii dla wybranej kategorii */}
                    {selectedResidualCategory !== "ALL" && selectedResidualCategory !== "UNCATEGORIZED" && (function () {
                var currentCatDef = categoriesList.find(function (c) { return c.id === selectedResidualCategory || c.name === selectedResidualCategory; });
                var subcategories = (currentCatDef === null || currentCatDef === void 0 ? void 0 : currentCatDef.subcategories) || [];
                if (subcategories.length === 0)
                    return null;
                return (<div className="flex items-center gap-1.5 overflow-x-auto pb-1 pl-1 scrollbar-thin scrollbar-thumb-amber-200 bg-amber-50/70 p-2 rounded-xl border border-amber-200">
                                <span className="text-[10px] font-black text-amber-900 uppercase tracking-wider flex-shrink-0 mr-1">Podkategoria:</span>
                                <button onClick={function () { return setSelectedResidualSubcategory("ALL"); }} className={"flex-shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ".concat(selectedResidualSubcategory === "ALL"
                        ? "bg-amber-600 text-white shadow-sm"
                        : "bg-white text-slate-600 hover:bg-amber-100 border border-amber-200")}>
                                    Wszystkie ({getResidualCategoryCount(currentCatDef)})
                                </button>
                                {subcategories.map(function (sub) {
                        var subCount = items.filter(function (i) {
                            return i.status === "sprawne" &&
                                i.availableQuantity > 0 &&
                                isResidualItem(i) &&
                                doesItemMatchResidualCategory(i, currentCatDef) &&
                                (i.subcategory === sub || (i.name || "").toLowerCase().includes(sub.toLowerCase()));
                        }).length;
                        return (<button key={sub} onClick={function () { return setSelectedResidualSubcategory(sub); }} className={"flex-shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1 ".concat(selectedResidualSubcategory === sub
                                ? "bg-amber-600 text-white font-bold shadow-sm"
                                : subCount > 0
                                    ? "bg-white text-slate-700 hover:bg-amber-100 border border-amber-200"
                                    : "bg-white/60 text-slate-400 border border-slate-200")}>
                                            <span>{sub}</span>
                                            <span className={"text-[9px] px-1 rounded-full font-black ".concat(selectedResidualSubcategory === sub ? "bg-amber-900 text-amber-100" : "bg-slate-100 text-slate-500")}>{subCount}</span>
                                        </button>);
                    })}
                            </div>);
            })()}
                </div>)}

            {/* ── Katalog ── */}
            <div className="flex-1 overflow-y-auto pr-2 pb-10">
                {/* Żółta ramka referencyjna dla narzędzi z nagrania głosowego */}
                {warehouseNotes.length > 0 && (<div className="mb-4 p-4 bg-yellow-50 border-2 border-dashed border-yellow-300 rounded-2xl flex items-start gap-3 shadow-sm animate-fade-in relative">
                        <span className="text-2xl mt-0.5">📋</span>
                        <div className="flex-1 pr-10">
                            <h4 className="font-black text-yellow-800 text-xs uppercase tracking-wider">Kierownik zgłosił zapotrzebowanie na sprzęt z magazynu:</h4>
                            <div className="flex flex-wrap gap-2 mt-2">
                                {warehouseNotes.map(function (note, idx) { return (<span key={idx} className="bg-white border border-yellow-300 text-yellow-900 font-bold px-2.5 py-1 rounded-lg text-xs shadow-sm">
                                        🛠️ {note}
                                    </span>); })}
                            </div>
                            <p className="text-[10px] text-yellow-600 mt-2 font-medium">Wyszukaj powyższy sprzęt w katalogu poniżej i dodaj do koszyka odpowiednie, sprawne egzemplarze.</p>
                        </div>
                        <button onClick={function () { return setWarehouseNotes([]); }} className="absolute right-3 top-3 text-yellow-600 hover:text-red-500 font-bold text-lg leading-none" title="Ukryj notatki">&times;</button>
                    </div>)}

                {loading ? (<div className="text-center p-10 text-slate-400 font-bold uppercase text-xs">Ładowanie asortymentu...</div>) : getVisibleItems().length === 0 ? (<div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                        <p className="text-base font-bold text-slate-600">Brak dostępnych pozycji w tej zakładce.</p>
                        <p className="text-xs text-slate-400 mt-1">Brak przedmiotów na stanie lub pasujących do filtra wyszukiwania.</p>
                    </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                        {getVisibleItems().map(function (item) {
                var isSystem = activeTab === "BULK" && item.subType === "MAIN_CAT";
                var isInCart = cart.some(function (c) { return c.dbId === item.id; });
                if (isSystem) {
                    return (<div key={item.id} onClick={function () { return setSelectedSystemId(item.id); }} className="bg-slate-800 text-white rounded-xl border border-slate-700 flex items-center h-[120px] cursor-pointer hover:bg-slate-700 hover:shadow-xl transition-all relative overflow-hidden group">
                                        <div className="absolute -right-4 -bottom-4 opacity-10 text-8xl transition-transform group-hover:scale-110">📁</div>
                                        <div className="w-28 h-full bg-white/10 flex items-center justify-center p-2 border-r border-white/10 flex-shrink-0">
                                            {item.imageUrl ? <img src={item.imageUrl} className="max-w-full max-h-full object-contain rounded" alt=""/> : <span className="text-3xl">🏗️</span>}
                                        </div>
                                        <div className="p-4 flex-1 flex flex-col justify-center">
                                            <h3 className="font-black text-sm leading-tight uppercase line-clamp-2">{item.name}</h3>
                                            <p className="text-[10px] text-blue-300 font-mono tracking-widest uppercase mt-2">KOD: {item.inventoryNumber}</p>
                                            <p className="text-[10px] font-bold text-orange-400 mt-2 uppercase">Otwórz folder ➡️</p>
                                        </div>
                                    </div>);
                }
                return (<div key={item.id} className={"border rounded-xl flex items-center h-[110px] overflow-hidden transition-all shadow-sm group relative ".concat(isInCart
                        ? "border-green-500 shadow-md"
                        : "bg-white border-slate-200 hover:shadow-lg hover:border-blue-300")} style={isInCart ? {
                        backgroundColor: "#f0fdf4",
                        backgroundImage: "repeating-linear-gradient(45deg, rgba(34,197,94,0.05) 0, rgba(34,197,94,0.05) 10px, rgba(34,197,94,0.1) 10px, rgba(34,197,94,0.1) 20px)",
                    } : {}}>
                                    {/* Miniaturka */}
                                    <div className="w-24 h-full bg-slate-50 flex items-center justify-center border-r border-slate-100 p-2 cursor-zoom-in relative group/img z-10 flex-shrink-0" onClick={function () { return item.imageUrl && setEnlargedImage(item.imageUrl); }}>
                                        <img src={item.imageUrl || "https://via.placeholder.com/100?text=Brak"} alt={item.name} className="max-w-full max-h-full object-contain group-hover/img:scale-110 transition-transform duration-300"/>
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white text-xl font-bold">🔍</div>
                                    </div>

                                    {/* Info */}
                                    <div className="p-3 flex-1 flex flex-col justify-between h-full z-10">
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-[11px] leading-tight line-clamp-2 uppercase" title={item.name}>{item.name}</h3>
                                            {isBhpItem(item) ? (<div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className="text-[9px] font-black text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">🦺 BHP</span>
                                                    {item.inventoryNumber && (<span className="text-[10px] font-mono font-bold text-slate-500">{item.inventoryNumber}</span>)}
                                                </div>) : isResidualItem(item) ? (<div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                                    <span className="text-[9px] font-black text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">🧱 PLAC</span>
                                                    {(function () {
                            var loc = getItemLocationName(item);
                            return loc ? (<span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">📍 {loc}</span>) : null;
                        })()}
                                                    {item.subcategory && (<span className="text-[9px] font-semibold text-slate-500 truncate max-w-[120px]" title={item.subcategory}>{item.subcategory}</span>)}
                                                </div>) : isDrobnicaItem(item) ? (<div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">📦 DROBNICA</span>
                                                    {item.inventoryNumber && (<span className="text-[10px] font-mono font-bold text-slate-500">{item.inventoryNumber}</span>)}
                                                </div>) : item.type === "UNIQUE" ? (<p className="text-[10px] font-black text-blue-600 mt-0.5">NR MAG: {item.inventoryNumber}</p>) : null}
                                        </div>
                                        <div className="flex items-center justify-between mt-auto">
                                            <div className="flex flex-col">
                                                <span className="text-[8px] font-bold text-slate-400 uppercase leading-none mb-0.5">Na stanie</span>
                                                <span className="text-xs font-black text-green-600 leading-none">{item.availableQuantity} {item.unit || "szt."}</span>
                                            </div>
                                            {isInCart ? (<div className="text-[10px] font-black text-green-700 bg-white border border-green-300 px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-sm">
                                                    <span>✓</span> W KOSZYKU
                                                </div>) : (<button onClick={function () { return addToCart(item); }} className="bg-slate-100 hover:bg-green-600 text-slate-600 hover:text-white border border-slate-200 hover:border-green-600 px-3 py-1.5 rounded-lg text-[10px] font-black transition-all active:scale-95 uppercase shadow-sm">
                                                    Do koszyka
                                                </button>)}
                                        </div>
                                    </div>
                                </div>);
            })}
                    </div>)}
            </div>

            {/* ── Modal wyboru ilości (BULK) ── */}
            {bulkPickModal && (<div className="fixed inset-0 bg-black/60 z-[9999999] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6 animate-fade-in border-t-4 border-amber-500">
                        <h3 className="text-xl font-black text-slate-800 mb-1">Podaj ilość do zamówienia</h3>
                        <p className="text-sm text-slate-500 mb-1 line-clamp-2">
                            <span className="font-bold text-slate-700">{bulkPickModal.item.name}</span>
                        </p>
                        {bulkPickModal.item.currentLocation && (<p className="text-xs text-emerald-700 font-bold mb-4 flex items-center gap-1">
                                <span>📍 Sektor składowania:</span>
                                <span className="underline">{bulkPickModal.item.currentLocation}</span>
                            </p>)}
                        <div className="flex items-center gap-3 mb-2 mt-2">
                            <button onClick={function () { return setBulkPickModal(function (p) { return p && p.qty > 1 ? __assign(__assign({}, p), { qty: Number((p.qty - 1).toFixed(2)) }) : p; }); }} className="w-14 h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 text-3xl font-black text-slate-700 transition flex items-center justify-center active:scale-95">−</button>
                            <div className="flex-1 text-center">
                                <input type="number" step="any" min="0.01" max={bulkPickModal.item.availableQuantity} value={bulkPickModal.qty} onChange={function (e) {
                var val = parseFloat(e.target.value);
                setBulkPickModal(function (p) { return p ? __assign(__assign({}, p), { qty: isNaN(val) ? 0 : Math.min(val, p.item.availableQuantity) }) : p; });
            }} className="w-full text-center text-3xl font-black p-2 border-2 rounded-2xl outline-none focus:border-amber-500 bg-slate-50"/>
                                <span className="block text-[11px] font-bold text-slate-400 mt-1 uppercase">
                                    Jednostka: {bulkPickModal.item.unit || "szt."}
                                </span>
                            </div>
                            <button onClick={function () { return setBulkPickModal(function (p) { return p && p.qty < p.item.availableQuantity ? __assign(__assign({}, p), { qty: Number(Math.min(p.item.availableQuantity, p.qty + 1).toFixed(2)) }) : p; }); }} className="w-14 h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 text-3xl font-black text-slate-700 transition flex items-center justify-center active:scale-95">+</button>
                        </div>
                        <p className="text-[11px] text-slate-400 text-center mb-6">
                            Maksymalnie na stanie: <span className="font-bold text-slate-700">{bulkPickModal.item.availableQuantity} {bulkPickModal.item.unit || "szt."}</span>
                        </p>
                        <div className="flex gap-3">
                            <button onClick={function () { return setBulkPickModal(null); }} className="flex-1 py-4 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmBulkAdd} className="flex-1 py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black rounded-xl shadow-md transition">Dodaj do koszyka</button>
                        </div>
                    </div>
                </div>)}

            {/* ── Modal wyboru pracownika (BHP) ── */}
            {bhpWorkerModal && (<BhpWorkerModal item={bhpWorkerModal.item} onConfirm={confirmBhpAdd} onCancel={function () { return setBhpWorkerModal(null); }}/>)}

            {/* ── Modal wpisu ręcznego ── */}
            {isManualModalOpen && (<ManualEntryModal initialText={manualText} onSave={saveManualEntry} onCancel={function () { return setIsManualModalOpen(false); }}/>)}

            {/* ── KOSZYK (Drawer) ── */}
            {isCartOpen && (<div className="fixed inset-0 flex justify-end animate-fade-in" style={{ zIndex: 99999 }}>
                    <div className="absolute inset-0 bg-black/60" style={{ pointerEvents: isManualModalOpen ? "none" : "auto" }} onClick={function () { return !isManualModalOpen && setIsCartOpen(false); }}/>
                    <div className="relative bg-white w-full max-w-md h-full shadow-2xl flex flex-col animate-slide-in" style={{ pointerEvents: "auto" }}>

                        {/* Nagłówek koszyka z przyciskami AI */}
                        <div className="p-3 border-b flex flex-col gap-3 bg-slate-50">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">
                                        Twój koszyk ({cart.length} poz.)
                                        {draftSaving && <span className="ml-2 text-green-500 italic lowercase normal-case">Zapisuję...</span>}
                                        {!draftSaving && cart.length > 0 && <span className="ml-2 text-green-600 lowercase normal-case">💾 Zapisano</span>}
                                    </p>
                                </div>
                                <button onClick={function () { return setIsCartOpen(false); }} className="text-2xl leading-none text-slate-400 hover:text-red-500">&times;</button>
                            </div>
                            
                            <div className="flex gap-2">
                                <button onClick={verifyCartWithAI} disabled={isVerifyingCart || cart.length === 0} className="flex-1 bg-slate-800 text-blue-100 py-2.5 rounded-xl text-[10px] font-black shadow-sm flex items-center justify-center gap-1.5 hover:bg-slate-700 transition-colors disabled:opacity-50 border border-slate-700">
                                    {isVerifyingCart ? <span className="animate-spin">⏳</span> : <span className="text-sm">🤖</span>}
                                    SPRAWDŹ BRAKI
                                </button>
                                <button onClick={function () { return setIsChatOpen(true); }} className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-[10px] font-black shadow-sm flex items-center justify-center gap-1.5 hover:bg-blue-700 transition-colors border border-blue-600">
                                    <span className="text-sm">💬</span> ZAMÓW Z AI
                                </button>
                            </div>
                        </div>

                        {/* Wybór budowy */}
                        <div className="p-4 bg-blue-600 text-white shadow-inner">
                            <label className="text-[10px] font-black uppercase block mb-1">
                                Cel: Budowa
                                {sites.length === 1 && <span className="ml-2 font-normal italic">(automatycznie przypisana)</span>}
                            </label>
                            {sites.length === 0 ? (<div className="bg-red-500/30 text-red-100 p-2 rounded-lg text-xs font-bold">
                                    ⚠️ Nie jesteś przypisany do żadnej budowy. Skontaktuj się z administratorem.
                                </div>) : sites.length === 1 ? (<div className="w-full p-2 rounded-lg bg-white/20 text-white text-sm font-bold">
                                    {sites[0].name}
                                </div>) : (<select value={selectedSiteId} onChange={function (e) { return handleSiteChange(e.target.value); }} className="w-full p-2 rounded-lg bg-white text-slate-800 text-sm font-bold shadow-sm">
                                    <option value="">-- Wybierz budowę --</option>
                                    {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                                </select>)}
                        </div>

                        {/* Lista pozycji */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
                            <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-4">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Twoje przedmioty</span>
                                <div className="flex gap-2">
                                    <button onClick={openVoiceModal} className="text-[10px] font-black text-purple-600 bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-lg hover:bg-purple-200 transition-all shadow-sm">
                                        🎙️ WCZYTAJ GŁOS
                                    </button>
                                    <button onClick={openManualModal} className="text-[10px] font-black text-orange-600 bg-orange-100 border border-orange-200 px-3 py-1.5 rounded-lg hover:bg-orange-200 transition-all shadow-sm">
                                        + WPIS RĘCZNY
                                    </button>
                                </div>
                            </div>

                            {/* 🤖 Wyniki Inspektora AI */}
                            {cartSuggestions && (<div className="bg-[#1e2330] text-white p-4 rounded-xl shadow-md mb-4 animate-fade-in relative border border-slate-700">
                                    <button onClick={function () { return setCartSuggestions(null); }} className="absolute top-2 right-3 text-slate-400 hover:text-white font-bold text-lg">&times;</button>
                                    
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-lg">🤖</span>
                                        <h4 className="font-black text-[11px] uppercase tracking-wider text-blue-400">Analiza Koszyka</h4>
                                    </div>
                                    <p className="text-[11px] leading-relaxed text-slate-300 font-medium mb-3">
                                        {cartSuggestions.analysis}
                                    </p>
                                    
                                    <div className="flex gap-1.5 flex-wrap mb-4">
                                        {(_a = cartSuggestions.systemsIdentified) === null || _a === void 0 ? void 0 : _a.map(function (sys, idx) { return (<span key={idx} className="text-[9px] font-bold bg-slate-700 text-slate-300 px-2 py-0.5 rounded border border-slate-600">
                                                {sys}
                                            </span>); })}
                                    </div>

                                    {/* SEKCJA: Normalizacja wpisów */}
                                    {cartSuggestions.normalizedItems && cartSuggestions.normalizedItems.length > 0 && (<div className="mb-4">
                                            <p className="text-[10px] font-black uppercase text-orange-400 mb-2 flex items-center gap-1">
                                                <span>✨</span> Doprecyzuj wpisy ręczne:
                                            </p>
                                            <div className="space-y-1.5">
                                                {cartSuggestions.normalizedItems.map(function (item, idx) { return (<div key={idx} className="flex flex-col bg-slate-900/50 p-2.5 rounded-lg border border-slate-600/50 gap-2">
                                                        <div className="text-xs text-slate-300">
                                                            Zmień <span className="line-through text-red-400">{item.original}</span> na:
                                                            <br /><span className="font-bold text-green-400">{item.professional}</span>
                                                        </div>
                                                        <button onClick={function () { return applyNormalization(item.original, item.professional); }} className="text-[10px] font-black bg-orange-600 text-white px-3 py-1.5 rounded shadow-sm hover:bg-orange-500 w-full transition-colors">✓ ZASTĄP W KOSZYKU</button>
                                                    </div>); })}
                                            </div>
                                        </div>)}
                                    
                                    {/* SEKCJA: Sugerowane braki (Z ILOŚCIĄ) */}
                                    {cartSuggestions.suggestedItems && cartSuggestions.suggestedItems.length > 0 && (<div>
                                            <p className="text-[10px] font-black uppercase text-blue-300 mb-2 flex items-center gap-1">
                                                <span>🛒</span> Sugerowane domówienia (możesz edytować nazwy):
                                            </p>
                                            <div className="space-y-2">
                                                {cartSuggestions.suggestedItems.map(function (item, idx) { return (<div key={idx} className="flex flex-col gap-2 bg-[#181d29] p-3 rounded-lg border border-blue-500/30 focus-within:border-blue-400 transition-colors">
                                                        <div className="flex items-start gap-1">
                                                            <span className="text-blue-400 font-bold mt-0.5">•</span>
                                                            <input type="text" value={suggestionNames[idx] !== undefined ? suggestionNames[idx] : item.name} onChange={function (e) { return setSuggestionNames(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[idx] = e.target.value, _a)));
                    }); }} className="flex-1 bg-transparent text-xs font-bold text-blue-100 leading-tight outline-none border-b border-dashed border-slate-600 focus:border-blue-400 pb-0.5"/>
                                                        </div>
                                                        <div className="flex items-center gap-2 justify-between mt-1">
                                                            <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1.5 rounded-md border border-slate-700">
                                                                <input type="number" min="1" value={suggestionQtys[idx] || 1} onChange={function (e) { return setSuggestionQtys(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[idx] = Math.max(1, parseInt(e.target.value) || 1), _a)));
                    }); }} className="w-12 bg-transparent text-white text-center text-xs font-bold outline-none"/>
                                                                <span className="text-[10px] text-slate-400 border-l border-slate-700 pl-1.5">{item.unit}</span>
                                                            </div>
                                                            <button onClick={function () { return addSuggestionToCart(item.name, item.unit, idx); }} className="text-[10px] font-black bg-blue-600 text-white px-4 py-2 rounded-lg shadow-sm hover:bg-blue-500 transition-colors">+ DODAJ</button>
                                                        </div>
                                                    </div>); })}
                                            </div>
                                        </div>)}
                                </div>)}

                            {cart.length === 0 ? (<div className="text-center py-20 text-slate-300 font-bold uppercase text-xs italic">Koszyk jest pusty</div>) : (cart.map(function (c) {
                var _a, _b;
                return (<div key={c.cartId} className={"border rounded-xl shadow-sm bg-white overflow-hidden ".concat(c.isManual ? "border-orange-300" : "border-slate-200")}>
                                        {c.isManual ? (<div className="cursor-pointer hover:bg-orange-50 transition-colors" onClick={openManualModal}>
                                                <div className="flex items-center justify-between px-3 pt-3 pb-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-base">📝</span>
                                                        <div>
                                                            <p className="text-[10px] font-black text-orange-600 uppercase tracking-tight">Materiały dodatkowe</p>
                                                            <p className="text-[9px] text-orange-400">
                                                                {c.name.split("\n").filter(function (l) { return l.trim(); }).length} pozycji · kliknij aby edytować
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[10px] text-orange-500 font-bold bg-orange-100 px-2 py-1 rounded-lg">✏️ Edytuj</span>
                                                        <button onClick={function (e) { e.stopPropagation(); removeFromCart(c.cartId); }} className="text-red-400 hover:text-red-600 hover:bg-red-50 w-6 h-6 rounded flex items-center justify-center text-lg font-bold transition">&times;</button>
                                                    </div>
                                                </div>
                                                <div className="px-3 pb-3 space-y-1">
                                                    {c.name.split("\n").filter(function (l) { return l.trim(); }).slice(0, 3).map(function (line, i) { return (<div key={i} className="flex items-start gap-2">
                                                            <span className="text-[9px] font-black text-orange-400 bg-orange-100 rounded px-1 flex-shrink-0 mt-0.5">{i + 1}</span>
                                                            <p className="text-[11px] text-slate-700 leading-snug line-clamp-1">{line}</p>
                                                        </div>); })}
                                                    {c.name.split("\n").filter(function (l) { return l.trim(); }).length > 3 && (<span className="text-[9px] font-black text-orange-300 bg-orange-50 border border-orange-200 border-dashed rounded px-2 py-0.5">
                                                            + {c.name.split("\n").filter(function (l) { return l.trim(); }).length - 3} więcej pozycji — kliknij aby zobaczyć
                                                        </span>)}
                                                </div>
                                            </div>) : (<div className="flex flex-col p-3 gap-2">
                                                <div className="flex items-center gap-3">
                                                    <img src={c.imageUrl || "https://via.placeholder.com/40"} className="w-10 h-10 rounded-lg object-cover border flex-shrink-0" alt=""/>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <p className="font-bold truncate text-xs uppercase leading-tight">{c.name}</p>
                                                            {c.isBhp && (<span className="text-[9px] font-black text-purple-700 bg-purple-100 px-1 rounded">BHP</span>)}
                                                            {c.isResidual ? (<span className="text-[9px] font-black text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">🧱 PLAC</span>) : c.isDrobnica ? (<span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1 rounded">DROBNICA</span>) : null}
                                                        </div>
                                                        {c.currentLocation && (<p className="text-[9px] text-emerald-700 font-bold mt-0.5">📍 Sektor: {c.currentLocation}</p>)}
                                                        <p className="text-[9px] text-blue-500 font-bold mt-0.5">NR: {c.inventoryNumber || "-"}</p>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                                        {c.type === "BULK" && !c.isBhp ? (<div className="flex items-center gap-1">
                                                                <input type="number" step="any" min="0.01" max={c.maxQty || 9999} value={c.quantity} onChange={function (e) { return updateQty(c.cartId, parseFloat(e.target.value) || 0); }} className="w-14 p-1 border rounded text-center text-xs font-bold outline-none focus:border-blue-500"/>
                                                                <span className="text-[10px] text-slate-500 font-bold">{c.unit || "szt."}</span>
                                                            </div>) : (<span className="font-black text-xs bg-slate-100 px-2 py-1.5 rounded-xl border">1 {c.unit || "szt."}</span>)}
                                                        <button onClick={function () { return removeFromCart(c.cartId); }} className="text-red-500 bg-red-50 hover:bg-red-500 hover:text-white transition-colors w-7 h-7 rounded flex items-center justify-center font-bold text-lg leading-none">&times;</button>
                                                    </div>
                                                </div>

                                                {c.isBhp && (<div className="mt-1 pt-2 border-t border-purple-100 bg-purple-50/70 p-2.5 rounded-xl">
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-[10px] font-black text-purple-900 uppercase flex items-center gap-1">
                                                                🦺 Przypisano pracownika (Wymagane):
                                                            </span>
                                                            <span className="text-[9px] font-bold text-purple-600">BHP</span>
                                                        </div>
                                                        <input type="text" required placeholder="Wpisz imię i nazwisko pracownika..." value={c.assignedWorkerName || ""} onChange={function (e) { return updateWorkerName(c.cartId, e.target.value); }} className={"w-full p-2 text-xs font-bold border rounded-lg outline-none bg-white transition ".concat(!((_a = c.assignedWorkerName) === null || _a === void 0 ? void 0 : _a.trim())
                                ? "border-red-400 ring-2 ring-red-200 placeholder:text-red-400"
                                : "border-purple-300 focus:border-purple-600")}/>
                                                        {!((_b = c.assignedWorkerName) === null || _b === void 0 ? void 0 : _b.trim()) && (<p className="text-[9px] text-red-600 font-bold mt-1">
                                                                ⚠️ Podaj imię i nazwisko osoby, dla której zamawiasz ten sprzęt!
                                                            </p>)}
                                                    </div>)}
                                            </div>)}
                                    </div>);
            }))}
                        </div>

                        {/* Stopka koszyka */}
                        <div className="p-4 border-t border-slate-200 bg-white">
                            <textarea value={orderNotes} onChange={function (e) { return handleNotesChange(e.target.value); }} placeholder="Uwagi do zamówienia (pilność, szczegóły dostawy...)..." className="w-full p-3 border border-slate-200 rounded-xl text-xs h-20 outline-none focus:border-blue-500 mb-4 bg-slate-50 resize-none"/>
                            <button onClick={handleSubmitOrder} disabled={isSubmitting || cart.length === 0 || !selectedSiteId} className="w-full py-4 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl shadow-lg disabled:opacity-50 transition-all uppercase tracking-widest text-sm">
                                {isSubmitting ? "Wysyłanie..." : "Wy\u015Blij zam\u00F3wienie (".concat(cart.length, " poz.)")}
                            </button>
                            {!selectedSiteId && cart.length > 0 && (<p className="text-center text-xs text-red-500 mt-2 font-bold">
                                    ⚠️ Wybierz budowę przed wysłaniem
                                </p>)}
                        </div>
                    </div>
                </div>)}

            {/* ── Modal pobierania zamówień głosowych (Zaznaczanie + Ręczne usuwanie) ── */}
            {isVoiceModalOpen && (<div className="fixed inset-0 bg-black/60 z-[9999999] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-fade-in border-t-4 border-purple-600 flex flex-col max-h-[80vh]">

                        <div className="p-5 bg-purple-50 border-b border-purple-100 flex justify-between items-center flex-shrink-0">
                            <div>
                                <h3 className="font-black text-purple-800 uppercase tracking-tight text-lg">🎙️ Notatki głosowe z budowy</h3>
                                <p className="text-xs text-purple-600 mt-0.5">Zaznacz nagrania i prześlij je masowo do przetworzenia.</p>
                            </div>
                            <button onClick={function () { return setIsVoiceModalOpen(false); }} className="text-2xl text-slate-400 hover:text-red-500 w-10 h-10 flex items-center justify-center rounded-full hover:bg-red-50 transition leading-none">&times;</button>
                        </div>

                        {isParsingVoice === "BULK" && (<div className="p-8 flex flex-col items-center justify-center text-center bg-white border-b">
                                <div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mb-3"></div>
                                <span className="text-xs font-black text-purple-800 uppercase tracking-wider animate-pulse">Sztuczna Inteligencja analizuje wszystkie nagrania...</span>
                                <p className="text-[10px] text-slate-400 mt-1">To może zająć kilkanaście sekund. Proszę czekać.</p>
                            </div>)}

                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
                            {voiceOrders.length === 0 ? (<p className="text-center py-12 text-sm text-slate-400 italic">Brak nowych, nieprzetworzonych notatek dla wybranej budowy.</p>) : (voiceOrders.map(function (vo) { return (<div key={vo.id} className="bg-white border-2 p-4 rounded-2xl shadow-sm flex flex-col gap-3 relative overflow-hidden border-slate-100">
                                        <div className="flex items-start gap-3">
                                            {/* Checkbox wyboru */}
                                            <input type="checkbox" checked={!!selectedVoiceOrderIds[vo.id]} onChange={function (e) { return setSelectedVoiceOrderIds(function (prev) {
                var _a;
                return (__assign(__assign({}, prev), (_a = {}, _a[vo.id] = e.target.checked, _a)));
            }); }} className="w-5 h-5 mt-1 rounded text-purple-600 focus:ring-purple-500 border-slate-300 cursor-pointer"/>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <p className="text-xs font-black text-slate-800 uppercase">Nagranie: {vo.id}</p>
                                                        <p className="text-[10px] text-slate-400 mt-0.5">Nagrał: <b>{vo.userName}</b> · {new Date(vo.createdAt).toLocaleString()}</p>
                                                    </div>
                                                    <button onClick={function () { return handleDeleteVoiceOrder(vo.id); }} className="text-red-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 border border-transparent hover:border-red-100" title="Usuń trwale z bazy">
                                                        🗑️ Usuń
                                                    </button>
                                                </div>
                                                <audio src={vo.audioUrl} controls className="w-full h-8 outline-none mt-3"/>
                                            </div>
                                        </div>
                                    </div>); }))}
                        </div>

                        <div className="p-4 border-t border-slate-200 bg-white flex justify-between items-center flex-shrink-0">
                            <p className="text-[10px] text-slate-400">
                                💡 Zaznacz wybrane nagrania i przetwórz je za jednym razem.
                            </p>
                            <div className="flex gap-2">
                                <button onClick={function () { return setIsVoiceModalOpen(false); }} className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-xs transition">
                                    Zamknij
                                </button>
                                {voiceOrders.length > 0 && (<button onClick={handleProcessSelectedVoiceOrders} disabled={isParsingVoice !== null} className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-black rounded-xl text-xs uppercase tracking-widest transition shadow-md disabled:opacity-40">
                                        🤖 Procesuj zaznaczone ({voiceOrders.filter(function (vo) { return selectedVoiceOrderIds[vo.id]; }).length})
                                    </button>)}
                            </div>
                        </div>
                    </div>
                </div>)}
            {/* ── KREATOR AI (WIZARD DLA MATERIAŁÓW ZAKUPOWYCH) ── */}
            {wizardStep >= 0 && wizardItems.length > 0 && (<div className="fixed inset-0 bg-black/70 z-[9999999] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden animate-fade-in border-t-4 border-blue-600 flex flex-col max-h-[85vh]">

                        <div className="bg-slate-50 border-b p-5 flex justify-between items-center">
                            <div>
                                <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-2 py-1 rounded">
                                    Materiał {wizardStep + 1} z {wizardItems.length}
                                </span>
                                <h3 className="font-black text-slate-800 text-lg mt-2 uppercase">Doprecyzowanie zakupu materiałów</h3>
                            </div>
                            <span className="text-sm font-bold text-slate-400">
                                {Math.round(((wizardStep + 1) / wizardItems.length) * 100)}%
                            </span>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/50">
                            {(function () {
                var _a;
                var currentItem = wizardItems[wizardStep];
                return (<div className="space-y-4">

                                        {/* Głos i Odczyt kierownika */}
                                        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                                            <div>
                                                <span className="text-[9px] font-black text-slate-400 uppercase">Kierownik powiedział:</span>
                                                <p className="text-xl font-black text-slate-800 mt-0.5 uppercase">
                                                    👉 "{currentItem.roughName}"
                                                </p>
                                            </div>

                                            {/* Odtwarzacz oryginalnego pliku audio powiązanego z tym konkretnym przedmiotem */}
                                            {currentItem.audioUrl && (<div className="bg-purple-50/40 p-2.5 rounded-xl border border-purple-100 flex flex-col gap-1">
                                                    <span className="text-[9px] font-black text-purple-700 uppercase flex items-center gap-1">
                                                        🔊 Odsłuchaj oryginalne nagranie tej pozycji:
                                                    </span>
                                                    <audio src={currentItem.audioUrl} controls className="w-full h-8 outline-none"/>
                                                </div>)}

                                            {/* Interaktywny korektor ilości plus/minus */}
                                            <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                <span className="text-[10px] font-black text-slate-500 uppercase">Koryguj Ilość:</span>
                                                <div className="flex items-center gap-1.5">
                                                    <button onClick={function () {
                        var val = Math.max(1, currentItem.quantity - 1);
                        setWizardItems(function (prev) { return prev.map(function (item, idx) { return idx === wizardStep ? __assign(__assign({}, item), { quantity: val }) : item; }); });
                    }} className="w-8 h-8 rounded-lg bg-white hover:bg-slate-200 font-bold border flex items-center justify-center shadow-sm transition">−</button>
                                                    <input type="number" min="1" value={currentItem.quantity} onChange={function (e) {
                        var val = Math.max(1, Number(e.target.value));
                        setWizardItems(function (prev) { return prev.map(function (item, idx) { return idx === wizardStep ? __assign(__assign({}, item), { quantity: val }) : item; }); });
                    }} className="w-16 p-1 text-center font-black text-sm border rounded-lg bg-white outline-none focus:border-blue-500"/>
                                                    <button onClick={function () {
                        var val = currentItem.quantity + 1;
                        setWizardItems(function (prev) { return prev.map(function (item, idx) { return idx === wizardStep ? __assign(__assign({}, item), { quantity: val }) : item; }); });
                    }} className="w-8 h-8 rounded-lg bg-white hover:bg-slate-200 font-bold border flex items-center justify-center shadow-sm transition">+</button>
                                                </div>
                                                <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-1 rounded border shadow-sm">
                                                    {currentItem.unit}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">Wybierz dokładną specyfikację rynkową (Sugestia AI)</label>
                                            <div className="space-y-2">
                                                {(_a = currentItem.suggestions) === null || _a === void 0 ? void 0 : _a.map(function (suggestion, idx) { return (<label key={idx} className={"flex items-start gap-3 p-3.5 rounded-xl border bg-white cursor-pointer hover:border-orange-400 transition-all ".concat(wizardSelections[wizardStep] === suggestion ? "border-orange-500 bg-orange-50/30 ring-2 ring-orange-500/10" : "border-slate-200")}>
                                                        <input type="radio" name={"wizard-step-".concat(wizardStep)} value={suggestion} checked={wizardSelections[wizardStep] === suggestion} onChange={function () { return setWizardSelections(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[wizardStep] = suggestion, _a)));
                    }); }} className="text-orange-600 focus:ring-orange-500"/>
                                                        <span className="text-xs font-semibold text-slate-700 leading-snug">{suggestion}</span>
                                                    </label>); })}
                                            </div>
                                            <div className="pt-2">
                                                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Lub wpisz własną nazwę ręcznie:</label>
                                                <input type="text" placeholder="Wpisz niestandardowe parametry..." value={wizardSelections[wizardStep] || ""} onChange={function (e) { return setWizardSelections(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[wizardStep] = e.target.value, _a)));
                }); }} className="w-full p-3 border rounded-xl text-xs bg-white outline-none focus:border-orange-500 font-medium"/>
                                            </div>
                                        </div>
                                    </div>);
            })()}
                        </div>

                        <div className="p-4 border-t bg-white flex justify-between items-center">
                            <button onClick={function () { return setWizardStep(function (prev) { return Math.max(0, prev - 1); }); }} disabled={wizardStep === 0} className="px-5 py-3 bg-slate-100 text-slate-500 font-bold rounded-xl text-xs hover:bg-slate-200 transition disabled:opacity-40">
                                ◀ Wstecz
                            </button>

                            <div className="flex gap-2">
                                <button onClick={function () {
                if (confirm("Czy na pewno chcesz anulować kreatora?")) {
                    setWizardStep(-1);
                    setWizardItems([]);
                }
            }} className="px-5 py-3 bg-red-50 text-red-600 font-bold rounded-xl text-xs hover:bg-red-100 transition">
                                    Anuluj
                                </button>

                                {wizardStep < wizardItems.length - 1 ? (<button onClick={function () { return setWizardStep(function (prev) { return prev + 1; }); }} disabled={!wizardSelections[wizardStep]} className="px-6 py-3 bg-blue-600 text-white font-black rounded-xl text-xs hover:bg-blue-700 shadow-md transition disabled:opacity-40">
                                        Dalej ▶
                                    </button>) : (<button onClick={handleFinishWizard} disabled={!wizardSelections[wizardStep]} className="px-8 py-3 bg-green-600 text-white font-black rounded-xl text-xs hover:bg-green-700 shadow-md transition disabled:opacity-40">
                                        ZAKOŃCZ I IMPORTUJ ({wizardItems.length} poz.)
                                    </button>)}
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* ── CZAT AI KOSZTORYSANT ── */}
            {isChatOpen && (<div className="fixed inset-0 bg-black/70 z-[9999999] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-[#1e2330] rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-fade-in border-t-4 border-blue-500 flex flex-col h-[85vh]">
                        
                        {/* Nagłówek Czatu */}
                        <div className="p-5 bg-slate-900 border-b border-slate-700 flex justify-between items-center flex-shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-xl shadow-lg border border-blue-400">🤖</div>
                                <div>
                                    <h3 className="font-black text-white uppercase tracking-tight text-lg">AI Kosztorysant</h3>
                                    <p className="text-[10px] text-blue-400 font-bold">Wspierany przez Python Code Execution</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                {chatHistory.length > 0 && (<button onClick={function () {
                    if (confirm("Czy chcesz wyczyścić historię czatu i zacząć nowe wyliczenia z czystą kartą?")) {
                        setChatHistory([]);
                        setChatSelections({}); // <--- TA LINIJKA NAPRAWIA BLOKUJĄCE SIĘ PRZYCISKI
                    }
                }} className="text-[10px] font-black uppercase text-red-400 hover:text-red-300 border border-red-500/30 px-3 py-1.5 rounded-lg bg-red-500/10 transition-colors">
                                        🧹 Wyczyść czat
                                    </button>)}
                                <button onClick={function () { return setIsChatOpen(false); }} className="text-2xl leading-none text-slate-400 hover:text-red-500 transition">&times;</button>
                            </div>
                        </div>

                        {/* Obszar Wiadomości */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#141822]">
                            {chatHistory.length === 0 && (<div className="text-center mt-10">
                                    <p className="text-5xl mb-4">👷</p>
                                    <p className="text-slate-400 text-sm font-medium">Cześć! Powiedz mi lub napisz, co chcesz zbudować.<br />Wyliczę dla Ciebie materiały co do sztuki.</p>
                                </div>)}

                            {chatHistory.map(function (msg, idx) { return (<div key={idx} className={"flex flex-col max-w-[85%] ".concat(msg.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start')}>
                                    <div className={"p-3.5 rounded-2xl text-sm ".concat(msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-bl-sm')}>
                                        {msg.content}
                                    </div>

                                    {/* TOK OBLICZEŃ AI */}
                                    {msg.reasoning && msg.reasoning.length > 0 && (<div className="mt-2 w-full bg-slate-800 border border-slate-700 p-4 rounded-xl shadow-lg">
                                            <p className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-wider flex items-center gap-1.5">
                                                <span>🧮</span> Założenia i obliczenia:
                                            </p>
                                            <ul className="space-y-1.5 pl-4 list-decimal text-xs text-slate-300 font-medium leading-relaxed marker:text-slate-500">
                                                {msg.reasoning.map(function (step, i) { return (<li key={i} className="pl-1">{step}</li>); })}
                                            </ul>
                                        </div>)}

                                    {/* RYSUNEK POGLĄDOWY ASCII */}
                                    {msg.asciiDrawing && (<div className="mt-2 w-full bg-[#0d1117] border border-slate-700 p-4 rounded-xl shadow-lg overflow-x-auto">
                                            <p className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-wider flex items-center gap-1.5">
                                                <span>📐</span> Schemat poglądowy:
                                            </p>
                                            <pre className="text-[11px] text-blue-300 font-mono leading-tight whitespace-pre bg-[#0d1117]">
                                                {msg.asciiDrawing}
                                            </pre>
                                        </div>)}

                                    {/* Jeśli AI 1 (Doradca) wygenerowało opcje do wyboru */}
                                    {msg.materialOptions && msg.materialOptions.length > 0 && (<div className="mt-2 w-full bg-slate-800 border border-orange-500/50 p-4 rounded-xl shadow-lg">
                                            <p className="text-[10px] font-black text-orange-400 uppercase mb-3">Doprecyzuj parametry przed obliczeniami:</p>
                                            <div className="space-y-4 mb-4">
                                                {msg.materialOptions.map(function (optionGroup, groupIdx) {
                        var _a;
                        return (<div key={groupIdx} className="bg-slate-900/50 p-3 rounded-lg border border-slate-700">
                                                        <p className="text-xs font-bold text-slate-300 mb-2">{optionGroup.category}:</p>
                                                        <div className="flex flex-wrap gap-2">
                                                            {optionGroup.options.map(function (opt, optIdx) {
                                var _a;
                                var isSelected = ((_a = chatSelections[idx]) === null || _a === void 0 ? void 0 : _a[optionGroup.category]) === opt;
                                return (<button key={optIdx} onClick={function () { return setChatSelections(function (prev) {
                                        var _a, _b;
                                        return (__assign(__assign({}, prev), (_a = {}, _a[idx] = __assign(__assign({}, (prev[idx] || {})), (_b = {}, _b[optionGroup.category] = opt, _b)), _a)));
                                    }); }} className={"px-3 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ".concat(isSelected ? 'bg-orange-600 text-white border-orange-500' : 'bg-slate-800 text-slate-400 border-slate-600 hover:border-orange-500/50 hover:text-slate-200')}>
                                                                        {opt}
                                                                    </button>);
                            })}
                                                        </div>
                                                        
                                                        {/* Własna, niestandardowa wartość */}
                                                        <div className="mt-2.5 pt-2.5 border-t border-slate-700/30 flex items-center gap-2">
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase flex-shrink-0">Własny wybór:</span>
                                                            <input type="text" placeholder="Wpisz niestandardowy parametr..." value={((_a = chatSelections[idx]) === null || _a === void 0 ? void 0 : _a[optionGroup.category]) || ""} onChange={function (e) {
                                var val = e.target.value;
                                setChatSelections(function (prev) {
                                    var _a, _b;
                                    return (__assign(__assign({}, prev), (_a = {}, _a[idx] = __assign(__assign({}, (prev[idx] || {})), (_b = {}, _b[optionGroup.category] = val, _b)), _a)));
                                });
                            }} className="flex-1 bg-slate-900 text-xs text-white px-2.5 py-1.5 rounded-lg border border-slate-700 outline-none focus:border-orange-500 font-medium"/>
                                                        </div>
                                                    </div>);
                    })}
                                            </div>
                                            <button onClick={function () { return sendToCalculator(idx, msg.originalRequest || msg.content); }} disabled={Object.keys(chatSelections[idx] || {}).length !== msg.materialOptions.length} className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-xs font-black shadow-md hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                                                🧮 OBLICZ ILOŚCI MATERIAŁÓW
                                            </button>
                                        </div>)}
                                    
                                    {/* Jeśli AI wygenerowało listę materiałów do dodania */}
                                    {msg.generatedItems && msg.generatedItems.length > 0 && (<div className="mt-2 w-full bg-slate-800 border border-blue-500/50 p-4 rounded-xl shadow-lg">
                                            <p className="text-[10px] font-black text-blue-400 uppercase mb-3">Wyliczone Materiały (możesz edytować):</p>
                                            <ul className="space-y-2 mb-4">
                                                {msg.generatedItems.map(function (item, i) { return (<li key={i} className="text-xs text-white flex flex-col gap-1.5 border-b border-slate-700 pb-2">
                                                        <div className="flex justify-between items-start gap-2">
                                                            <span className="font-medium leading-tight">{item.name}</span>
                                                            <button onClick={function () { return removeGeneratedItem(idx, i); }} className="text-red-400 hover:text-red-300 hover:bg-red-400/10 w-6 h-6 rounded flex items-center justify-center font-bold text-lg leading-none transition-colors flex-shrink-0" title="Usuń pozycję">&times;</button>
                                                        </div>
                                                        <div className="flex justify-end items-center gap-2">
                                                            <div className="flex items-center bg-slate-900 rounded-lg border border-slate-600 overflow-hidden">
                                                                <button onClick={function () { return updateGeneratedItemQty(idx, i, item.quantity - 1); }} className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white font-bold transition-colors">-</button>
                                                                <input type="number" min="1" value={item.quantity} onChange={function (e) { return updateGeneratedItemQty(idx, i, parseInt(e.target.value) || 1); }} className="w-12 bg-transparent text-center text-xs font-bold outline-none"/>
                                                                <button onClick={function () { return updateGeneratedItemQty(idx, i, item.quantity + 1); }} className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white font-bold transition-colors">+</button>
                                                            </div>
                                                            <span className="text-slate-400 text-[10px] w-6">{item.unit}</span>
                                                        </div>
                                                    </li>); })}
                                            </ul>
                                            {!msg.isEquipment ? (<button onClick={function () { return applyGeneratedItemsToCart(msg.generatedItems); }} className="w-full bg-green-600 text-white py-2.5 rounded-lg text-xs font-black shadow-md hover:bg-green-500 transition-colors">
                                                    🛒 DODAJ DO KOSZYKA ({msg.generatedItems.length} poz.)
                                                </button>) : (<div className="text-center text-[10px] text-slate-400 italic bg-slate-900/50 p-2 rounded-lg border border-slate-700/50 mt-2">
                                                    ⚙️ Wyniki czasowe i sprzętowe zostały obliczone na potrzeby harmonogramu.
                                                </div>)}
                                        </div>)}
                                </div>); })}
                            {isChatLoading && (<div className="flex items-center gap-2 text-slate-400 bg-slate-800 p-3 rounded-2xl w-fit rounded-bl-sm">
                                    <span className="animate-spin text-lg">⏳</span> <span className="text-xs font-medium">AI myśli i liczy...</span>
                                </div>)}
                            <div ref={chatEndRef}/>
                        </div>

                        {/* Obszar Wejścia (Input) */}
                        <div className="p-4 bg-slate-900 border-t border-slate-700 flex gap-2 items-end">
                            {canUseAiText && (<textarea value={chatInputText} onChange={function (e) { return setChatInputText(e.target.value); }} placeholder="Napisz wymiary, np. ściana 10m x 2.5m..." className="flex-1 bg-slate-800 text-white border border-slate-700 rounded-xl p-3 text-sm outline-none focus:border-blue-500 resize-none max-h-32" rows={chatInputText.split('\n').length > 1 ? 3 : 1} onKeyDown={function (e) {
                    if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendChatMessage(chatInputText);
                    }
                }}/>)}
                            
                            {canUseAiVoice && (<button onPointerDown={startChatRecording} onPointerUp={stopChatRecording} onPointerLeave={stopChatRecording} className={"flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center text-xl transition-all shadow-lg select-none touch-none ".concat(isChatRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-700 text-white hover:bg-slate-600')}>
                                    {isChatRecording ? '🔴' : '🎙️'}
                                </button>)}

                            {canUseAiText && (<button onClick={function () { return sendChatMessage(chatInputText); }} disabled={!chatInputText.trim() || isChatLoading} className="flex-shrink-0 bg-blue-600 text-white px-5 py-3 rounded-xl font-black text-xs hover:bg-blue-500 disabled:opacity-50 transition-colors h-12 flex items-center">
                                    WYŚLIJ
                                </button>)}
                        </div>
                    </div>
                </div>)}

        </div>);
}
