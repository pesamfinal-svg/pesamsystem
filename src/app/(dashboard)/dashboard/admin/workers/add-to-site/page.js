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
exports.default = AddToSitePage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var navigation_1 = require("next/navigation");
var link_1 = require("next/link");
function AddToSitePage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), sites = _a[0], setSites = _a[1];
    var _b = (0, react_1.useState)([]), managers = _b[0], setManagers = _b[1];
    var _c = (0, react_1.useState)([]), selectedManagerUids = _c[0], setSelectedManagerUids = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    var _e = (0, react_1.useState)(false), isSubmitting = _e[0], setIsSubmitting = _e[1];
    var _f = (0, react_1.useState)(null), successMsg = _f[0], setSuccessMsg = _f[1];
    // Nagłówek Dokumentu WZ / Faktury
    var _g = (0, react_1.useState)(""), selectedSiteId = _g[0], setSelectedSiteId = _g[1];
    var _h = (0, react_1.useState)(""), invoiceNumber = _h[0], setInvoiceNumber = _h[1];
    var _j = (0, react_1.useState)(""), purchaseDate = _j[0], setPurchaseDate = _j[1];
    var _k = (0, react_1.useState)(""), documentNotes = _k[0], setDocumentNotes = _k[1];
    // Lista Pozycji na Dokumencie WZ
    var _l = (0, react_1.useState)([
        { id: "1", type: "BULK", itemName: "", quantity: 1, unit: "szt.", purchasePrice: "", notes: "" }
    ]), lineItems = _l[0], setLineItems = _l[1];
    var canAddToSite = user ? (0, permissions_1.hasPermission)("wzCreateDelivery", user.rolePermissions, user.permissionOverrides) : false;
    (0, react_1.useEffect)(function () {
        if (user && !canAddToSite) {
            alert("Brak uprawnień do wprowadzania pozycji z WZ / Faktur.");
            router.push("/dashboard");
        }
    }, [user, canAddToSite, router]);
    var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
        var sitesSnap, usersSnap, allUsers, managerList, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                case 2:
                    sitesSnap = _a.sent();
                    setSites(sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "users"))];
                case 3:
                    usersSnap = _a.sent();
                    allUsers = usersSnap.docs.map(function (d) { return (__assign({ uid: d.id }, d.data())); });
                    managerList = allUsers.filter(function (u) {
                        return u.roleId === "kierownik" ||
                            u.roleId === "manager" ||
                            u.roleId === "admin" ||
                            (u.assignedSites && u.assignedSites.length > 0);
                    });
                    setManagers(managerList);
                    return [3 /*break*/, 6];
                case 4:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania danych:", error_1);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        if (user && canAddToSite)
            fetchData();
    }, [user, canAddToSite]);
    // Czyszczenie wyboru kierowników przy zmianie budowy (księgowa sama wybierze właściwych)
    (0, react_1.useEffect)(function () {
        setSelectedManagerUids([]);
    }, [selectedSiteId]);
    var toggleManager = function (uid) {
        setSelectedManagerUids(function (prev) {
            return prev.includes(uid) ? prev.filter(function (id) { return id !== uid; }) : __spreadArray(__spreadArray([], prev, true), [uid], false);
        });
    };
    // Obsługa dynamicznych pozycji WZ
    var addLineItem = function () {
        setLineItems(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
            {
                id: Math.random().toString(36).substring(2, 9),
                type: "BULK",
                itemName: "",
                quantity: 1,
                unit: "szt.",
                purchasePrice: "",
                notes: ""
            }
        ], false); });
    };
    var removeLineItem = function (id) {
        if (lineItems.length <= 1)
            return;
        setLineItems(function (prev) { return prev.filter(function (item) { return item.id !== id; }); });
    };
    var updateLineItem = function (id, field, value) {
        setLineItems(function (prev) { return prev.map(function (item) {
            var _a;
            return item.id === id ? __assign(__assign({}, item), (_a = {}, _a[field] = value, _a)) : item;
        }); });
    };
    var handleSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var i, item, confirmNoManager, siteName, selectedManagerObjects, managerNamesStr, createdByName, nowIso, defaultDate, _i, lineItems_1, item, combinedNotes, emailErr_1, error_2;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    e.preventDefault();
                    setSuccessMsg(null);
                    if (!selectedSiteId) {
                        return [2 /*return*/, alert("Wybierz budowę docelową!")];
                    }
                    // Walidacja pozycji WZ
                    for (i = 0; i < lineItems.length; i++) {
                        item = lineItems[i];
                        if (!item.itemName.trim()) {
                            return [2 /*return*/, alert("Uzupe\u0142nij nazw\u0119 pozycji nr ".concat(i + 1, "!"))];
                        }
                        if (item.quantity <= 0) {
                            return [2 /*return*/, alert("Ilo\u015B\u0107 w pozycji nr ".concat(i + 1, " (\"").concat(item.itemName.trim(), "\") musi by\u0107 wi\u0119ksza od zera!"))];
                        }
                    }
                    if (selectedManagerUids.length === 0) {
                        confirmNoManager = window.confirm("Nie wybrano żadnego kierownika budowy. Czy na pewno chcesz opublikować WZ bez powiadomienia kierownika?");
                        if (!confirmNoManager)
                            return [2 /*return*/];
                    }
                    setIsSubmitting(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 9, 10, 11]);
                    siteName = ((_a = sites.find(function (s) { return s.id === selectedSiteId; })) === null || _a === void 0 ? void 0 : _a.name) || "Budowa";
                    selectedManagerObjects = managers.filter(function (m) { return selectedManagerUids.includes(m.uid); });
                    managerNamesStr = selectedManagerObjects.map(function (m) { return "".concat(m.firstName, " ").concat(m.lastName).trim(); }).join(", ");
                    createdByName = "".concat((user === null || user === void 0 ? void 0 : user.firstName) || '', " ").concat((user === null || user === void 0 ? void 0 : user.lastName) || '').trim() || "Księgowość";
                    nowIso = new Date().toISOString();
                    defaultDate = purchaseDate || nowIso.split("T")[0];
                    _i = 0, lineItems_1 = lineItems;
                    _b.label = 2;
                case 2:
                    if (!(_i < lineItems_1.length)) return [3 /*break*/, 5];
                    item = lineItems_1[_i];
                    combinedNotes = [documentNotes.trim(), item.notes.trim()].filter(Boolean).join(" | ");
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "pending_wz_items"), {
                            siteId: selectedSiteId,
                            siteName: siteName,
                            assignedManagers: selectedManagerUids,
                            managerNames: managerNamesStr || "Brak",
                            rawItemName: item.itemName.trim(),
                            type: item.type,
                            quantity: Number(item.quantity),
                            unit: item.unit || "szt.",
                            purchasePrice: item.purchasePrice !== "" ? Number(item.purchasePrice) : 0,
                            invoiceNumber: invoiceNumber.trim() || "Brak",
                            purchaseDate: defaultDate,
                            notes: combinedNotes,
                            status: "OCZEKUJE_NA_PRZYPISANIE",
                            createdBy: (user === null || user === void 0 ? void 0 : user.uid) || "nieznany",
                            createdByName: createdByName,
                            createdAt: nowIso
                        })];
                case 3:
                    _b.sent();
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5:
                    _b.trys.push([5, 7, , 8]);
                    return [4 /*yield*/, fetch("/api/wz-delivery-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                siteName: siteName,
                                invoiceNumber: invoiceNumber.trim() || undefined,
                                purchaseDate: defaultDate,
                                notes: documentNotes.trim() || undefined,
                                createdByName: createdByName,
                                assignedManagerUids: selectedManagerUids,
                                items: lineItems.map(function (item) { return ({
                                    rawItemName: item.itemName.trim(),
                                    type: item.type,
                                    quantity: Number(item.quantity),
                                    unit: item.unit || "szt.",
                                    purchasePrice: item.purchasePrice !== "" ? Number(item.purchasePrice) : undefined,
                                    notes: item.notes.trim() || undefined
                                }); })
                            })
                        })];
                case 6:
                    _b.sent();
                    return [3 /*break*/, 8];
                case 7:
                    emailErr_1 = _b.sent();
                    console.error("Błąd wysyłki zbiorczego e-maila WZ:", emailErr_1);
                    return [3 /*break*/, 8];
                case 8:
                    setSuccessMsg("Pomy\u015Blnie zapisano ".concat(lineItems.length, " poz. z dokumentu WZ (").concat(invoiceNumber.trim() || 'Brak nr', ") dla budowy: ").concat(siteName, ". Powiadomiono kierownik\u00F3w oraz magazyn."));
                    // Reset formularza
                    setLineItems([
                        { id: Math.random().toString(36).substring(2, 9), type: "BULK", itemName: "", quantity: 1, unit: "szt.", purchasePrice: "", notes: "" }
                    ]);
                    setInvoiceNumber("");
                    setPurchaseDate("");
                    setDocumentNotes("");
                    return [3 /*break*/, 11];
                case 9:
                    error_2 = _b.sent();
                    console.error("Błąd zapisu WZ:", error_2);
                    alert("Błąd zapisu do kolejki WZ: " + error_2.message);
                    return [3 /*break*/, 11];
                case 10:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    if (!canAddToSite)
        return null;
    if (loading)
        return <div className="p-10 text-center animate-pulse">Ładowanie formularza WZ...</div>;
    return (<div className="p-6 md:p-10 max-w-4xl mx-auto space-y-6">
            {/* POWIADOMIENIE SUKCESU */}
            {successMsg && (<div className="bg-emerald-50 border-2 border-emerald-300 p-6 rounded-3xl shadow-lg flex flex-col md:flex-row justify-between items-center gap-4 animate-fade-in">
                    <div className="flex items-center gap-4">
                        <span className="text-3xl">✅</span>
                        <div>
                            <h3 className="font-bold text-emerald-950 text-sm">Wprowadzono dokument WZ / Fakturę</h3>
                            <p className="text-xs text-emerald-800 mt-1 leading-relaxed">{successMsg}</p>
                        </div>
                    </div>
                    <link_1.default href="/dashboard/wz-approvals" className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black px-4 py-3 rounded-xl shadow transition whitespace-nowrap">
                        Przejdź do akceptacji WZ ➡️
                    </link_1.default>
                </div>)}

            <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-black tracking-tight uppercase italic">Wprowadź pozycje z dokumentu WZ / Faktury</h1>
                        <p className="text-xs text-slate-400 mt-1">Rejestracja zakupów bezpośrednich na budowę (pojedynczo lub wielu pozycji na raz).</p>
                    </div>
                    <span className="bg-blue-600/30 text-blue-300 text-xs font-black px-3 py-1.5 rounded-xl border border-blue-500/30">
                        Pozycji: {lineItems.length}
                    </span>
                </div>

                <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-8">
                    {/* DANE NAGŁÓWKOWE DOKUMENTU */}
                    <div className="space-y-6 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <h2 className="font-black text-xs uppercase tracking-widest text-slate-500 border-b pb-3">
                            📋 1. Nagłówek Dokumentu WZ & Wybór Budowy
                        </h2>

                        <div>
                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-widest mb-2">
                                Budowa Docelowa *
                            </label>
                            <select required value={selectedSiteId} onChange={function (e) { return setSelectedSiteId(e.target.value); }} className="w-full p-4 border-2 rounded-2xl bg-white font-bold text-sm outline-none focus:border-blue-500 cursor-pointer shadow-sm">
                                <option value="" disabled>-- Wybierz budowę z listy --</option>
                                {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                            </select>
                        </div>

                        {/* SEKCJA WYBORU KIEROWNIKÓW */}
                        {selectedSiteId && (<div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3 shadow-sm animate-fade-in">
                                <div className="flex justify-between items-center">
                                    <label className="block text-[11px] font-black text-slate-600 uppercase tracking-widest">
                                        👤 Wybierz Kierownika / Kierowników Budowy (Powiadomieni e-mailem) *
                                    </label>
                                    <span className="text-xs font-bold text-blue-600 bg-blue-100 px-2.5 py-0.5 rounded-full">
                                        Zaznaczono: {selectedManagerUids.length}
                                    </span>
                                </div>

                                <p className="text-[11px] text-slate-500">
                                    Zaznacz kierownika lub kierowników, do których ma zostać wysłane powiadomienie e-mail o dostawie WZ.
                                </p>

                                <div className="flex flex-wrap gap-2 pt-1">
                                    {managers.length === 0 ? (<p className="text-xs text-slate-400 italic">Brak zdefiniowanych kierowników w systemie.</p>) : (managers.map(function (m) {
                var _a;
                var isSelected = selectedManagerUids.includes(m.uid);
                return (<button type="button" key={m.uid} onClick={function () { return toggleManager(m.uid); }} className={"px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ".concat(isSelected
                        ? 'bg-blue-600 text-white border-blue-700 shadow-md scale-[1.02]'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100')}>
                                                    <span>{isSelected ? '✓' : '+'}</span>
                                                    <span>{m.firstName} {m.lastName}</span>
                                                    {((_a = m.assignedSites) === null || _a === void 0 ? void 0 : _a.includes(selectedSiteId)) && (<span className="text-[9px] opacity-75 bg-black/10 px-1.5 py-0.5 rounded font-mono">Dedykowany</span>)}
                                                </button>);
            }))}
                                </div>
                            </div>)}

                        {/* NUMER WZ / FAKTURY I DATA */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                    Numer Dokumentu WZ / Faktury
                                </label>
                                <input type="text" placeholder="np. WZ/123/2026 lub FV/998" value={invoiceNumber} onChange={function (e) { return setInvoiceNumber(e.target.value); }} className="w-full p-3.5 border-2 rounded-xl text-sm font-bold bg-white outline-none focus:border-blue-500"/>
                            </div>

                            <div>
                                <label className="block text-[11px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                    Data Dokumentu WZ
                                </label>
                                <input type="date" value={purchaseDate} onChange={function (e) { return setPurchaseDate(e.target.value); }} className="w-full p-3.5 border-2 rounded-xl text-sm font-mono font-bold bg-white outline-none focus:border-blue-500"/>
                            </div>

                            <div className="md:col-span-2">
                                <label className="block text-[11px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                                    Uwagi ogólne do dokumentu (opcjonalnie)
                                </label>
                                <input type="text" value={documentNotes} onChange={function (e) { return setDocumentNotes(e.target.value); }} placeholder="np. Dostarczono hurtowo z hurtowni BudMat..." className="w-full p-3.5 border-2 rounded-xl text-sm bg-white outline-none focus:border-blue-500"/>
                            </div>
                        </div>
                    </div>

                    {/* SEKCJA POZYCJI DOKUMENTU WZ */}
                    <div className="space-y-6">
                        <div className="flex justify-between items-center border-b pb-3">
                            <div>
                                <h2 className="font-black text-sm uppercase tracking-wider text-slate-900">
                                    📦 2. Pozycje na Dokumencie WZ ({lineItems.length})
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Wprowadź wszystkie pozycje zawarte na dokumencie WZ dla magazyniera.
                                </p>
                            </div>
                            <button type="button" onClick={addLineItem} className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-2">
                                <span>➕</span> Dodaj kolejną pozycję
                            </button>
                        </div>

                        {/* LISTA KART POZYCJI WZ */}
                        <div className="space-y-6">
                            {lineItems.map(function (item, index) { return (<div key={item.id} className="p-6 bg-white rounded-3xl border-2 border-slate-200 shadow-sm relative space-y-4 hover:border-blue-300 transition">
                                    <div className="flex justify-between items-center border-b pb-3">
                                        <span className="bg-slate-900 text-white text-xs font-black px-3 py-1 rounded-xl">
                                            Pozycja #{index + 1}
                                        </span>

                                        {lineItems.length > 1 && (<button type="button" onClick={function () { return removeLineItem(item.id); }} className="text-xs text-red-600 hover:text-red-800 font-bold bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl border border-red-200 transition">
                                                🗑️ Usuń tę pozycję
                                            </button>)}
                                    </div>

                                    {/* TYP POZYCJI */}
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                            Typ pozycji z WZ *
                                        </label>
                                        <div className="flex bg-slate-100 p-1 rounded-xl">
                                            <button type="button" onClick={function () { return updateLineItem(item.id, "type", "BULK"); }} className={"flex-1 py-2.5 rounded-lg font-bold text-xs transition ".concat(item.type === 'BULK' ? 'bg-white shadow text-blue-600' : 'text-slate-500')}>
                                                ⚖️ MATERIAŁY / DROBNICA (BULK - np. metrówki, tarcze)
                                            </button>
                                            <button type="button" onClick={function () { return updateLineItem(item.id, "type", "UNIQUE"); }} className={"flex-1 py-2.5 rounded-lg font-bold text-xs transition ".concat(item.type === 'UNIQUE' ? 'bg-white shadow text-amber-700' : 'text-slate-500')}>
                                                ⚡ UNIKALNY SPRZĘT (UNIQUE - wiertarki, szlifierki)
                                            </button>
                                        </div>
                                    </div>

                                    {/* NAZWA I ILOŚĆ */}
                                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Nazwa pozycji z WZ / Faktury *
                                            </label>
                                            <input required type="text" placeholder="np. Nożyce dekarskie 250mm, Tarcza 125mm..." value={item.itemName} onChange={function (e) { return updateLineItem(item.id, "itemName", e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold text-sm bg-white"/>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Ilość z WZ *
                                            </label>
                                            <input required type="number" min={1} value={item.quantity} onChange={function (e) { return updateLineItem(item.id, "quantity", Math.max(1, Number(e.target.value))); }} className="w-full p-3 border-2 rounded-xl font-bold text-sm"/>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Jednostka miary
                                            </label>
                                            <select value={item.unit} onChange={function (e) { return updateLineItem(item.id, "unit", e.target.value); }} className="w-full p-3 border-2 rounded-xl bg-white font-bold text-sm outline-none">
                                                <option value="szt.">szt. (sztuka)</option>
                                                <option value="para">para</option>
                                                <option value="opak.">opak. (opakowanie)</option>
                                                <option value="m">m (metr)</option>
                                                <option value="kg">kg (kilogram)</option>
                                            </select>
                                        </div>
                                    </div>

                                    {/* CENA NETTO I UWAGI */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                                        <div>
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Cena netto (szt.) PLN
                                            </label>
                                            <input type="number" step="0.01" placeholder="0.00" value={item.purchasePrice} onChange={function (e) { return updateLineItem(item.id, "purchasePrice", e.target.value === "" ? "" : Number(e.target.value)); }} className="w-full p-3 border-2 rounded-xl font-mono text-sm"/>
                                        </div>

                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Uwagi do pozycji
                                            </label>
                                            <input type="text" placeholder="np. Model z dłuższą gwarancją..." value={item.notes} onChange={function (e) { return updateLineItem(item.id, "notes", e.target.value); }} className="w-full p-3 border-2 rounded-xl text-sm bg-white outline-none focus:border-blue-500"/>
                                        </div>
                                    </div>
                                </div>); })}
                        </div>

                        <div className="flex justify-center pt-2">
                            <button type="button" onClick={addLineItem} className="w-full py-4 bg-slate-100 hover:bg-slate-200 border-2 border-dashed border-slate-300 hover:border-slate-400 text-slate-700 font-bold text-xs rounded-2xl transition flex items-center justify-center gap-2">
                                <span>➕</span> Kliknij, aby dodać kolejną pozycję do tego dokumentu WZ
                            </button>
                        </div>
                    </div>

                    {/* PRZYCISK ZAPISU */}
                    <div className="pt-6 border-t flex gap-4">
                        <button type="button" onClick={function () { return router.push("/dashboard"); }} className="w-1/3 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-2xl transition text-xs uppercase tracking-wider">
                            ANULUJ
                        </button>
                        <button type="submit" disabled={isSubmitting} className="w-2/3 py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl shadow-xl transition disabled:opacity-50 text-xs uppercase tracking-wider">
                            {isSubmitting
            ? "ZAPISYWANIE I WYSYŁANIE E-MAILA..."
            : "ZAPISZ WSZYSTKIE POZYCJE Z WZ (".concat(lineItems.length, ") I POWIADOM KIEROWNIK\u00D3W \uD83D\uDE80")}
                        </button>
                    </div>
                </form>
            </div>
        </div>);
}
