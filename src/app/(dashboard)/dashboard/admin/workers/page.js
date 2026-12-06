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
exports.default = WorkersPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var INITIAL_WORKER_STATE = { firstName: "", lastName: "", phone: "", notes: "" };
function IssueToWorkerModal(_a) {
    var _this = this;
    var _b, _c;
    var worker = _a.worker, inventory = _a.inventory, sites = _a.sites, user = _a.user, canIssueWarehouse = _a.canIssueWarehouse, canIssueSite = _a.canIssueSite, onClose = _a.onClose, onSave = _a.onSave;
    var _d = (0, react_1.useState)(""), itemId = _d[0], setItemId = _d[1];
    var _e = (0, react_1.useState)(1), qty = _e[0], setQty = _e[1];
    var _f = (0, react_1.useState)(""), notes = _f[0], setNotes = _f[1];
    var _g = (0, react_1.useState)(new Date().toISOString().split("T")[0]), issueDate = _g[0], setIssueDate = _g[1];
    var _h = (0, react_1.useState)(false), saving = _h[0], setSaving = _h[1];
    var _j = (0, react_1.useState)("ALL"), activeTab = _j[0], setActiveTab = _j[1];
    var _k = (0, react_1.useState)(""), searchTerm = _k[0], setSearchTerm = _k[1];
    var _l = (0, react_1.useState)(canIssueWarehouse ? "MAGAZYN" : "BUDOWA"), issueSource = _l[0], setIssueSource = _l[1];
    // Określamy budowy, do których user ma dostęp
    var userSites = ((_b = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _b === void 0 ? void 0 : _b.includes("ALL"))
        ? sites.filter(function (s) { return s.location !== "Wpis ręczny" && s.status !== "ZAKOŃCZONA"; })
        : sites.filter(function (s) { var _a; return (_a = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _a === void 0 ? void 0 : _a.includes(s.id); });
    // Stan do wyboru konkretnej budowy (domyślnie pierwsza z dostępnych)
    var _m = (0, react_1.useState)(userSites.length > 0 ? userSites[0].id : ""), selectedSiteId = _m[0], setSelectedSiteId = _m[1];
    var selectedItem = inventory.find(function (i) { return i.id === itemId; });
    // Dostępna ilość zależy od wybranego źródła i ewentualnie wybranej budowy
    var availableQty = selectedItem
        ? issueSource === "MAGAZYN"
            ? selectedItem.availableQuantity
            : (((_c = selectedItem.allocations) === null || _c === void 0 ? void 0 : _c[selectedSiteId]) || 0)
        : 0;
    var filteredInventory = inventory.filter(function (i) {
        var _a;
        var dostepne = issueSource === "MAGAZYN" ? i.availableQuantity : (((_a = i.allocations) === null || _a === void 0 ? void 0 : _a[selectedSiteId]) || 0);
        if (dostepne <= 0)
            return false;
        if (activeTab === "UNIQUE" && i.type !== "UNIQUE")
            return false;
        if (activeTab === "BULK" && i.type !== "BULK")
            return false;
        if (activeTab === "BHP") {
            var isBhp = i.requiresInspection || (i.category || "").toUpperCase().includes("OCHRONA OSOBISTA") || (i.category || "").toUpperCase().includes("BHP");
            if (!isBhp)
                return false;
        }
        if (i.subType === "MAIN_CAT")
            return false;
        var term = searchTerm.toLowerCase();
        var matchName = i.name.toLowerCase().includes(term);
        var matchInv = (i.inventoryNumber || "").toLowerCase().includes(term);
        var matchCat = (i.category || "").toLowerCase().includes(term);
        return matchName || matchInv || matchCat;
    });
    var handleSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!itemId || qty <= 0)
                        return [2 /*return*/, alert("Wybierz przedmiot i podaj ilość!")];
                    if (qty > availableQty)
                        return [2 /*return*/, alert("Niewystarczający stan!")];
                    if (issueSource === "BUDOWA" && !selectedSiteId)
                        return [2 /*return*/, alert("Wybierz budowę źródłową!")];
                    setSaving(true);
                    // Przekazujemy selectedSiteId oraz issueDate, żeby główna funkcja wiedziała skąd zdjąć i z jaką datą
                    return [4 /*yield*/, onSave(itemId, qty, notes, issueSource, selectedSiteId, issueDate)];
                case 1:
                    // Przekazujemy selectedSiteId oraz issueDate, żeby główna funkcja wiedziała skąd zdjąć i z jaką datą
                    _a.sent();
                    setSaving(false);
                    return [2 /*return*/];
            }
        });
    }); };
    return (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl p-6 flex flex-col max-h-[90vh] animate-fade-in">
                <div className="flex justify-between items-center mb-6 border-b pb-4">
                    <div>
                        <h2 className="text-xl font-bold text-green-700">➕ Wydaj sprzęt pracownikowi</h2>
                        <p className="text-sm text-slate-500">
                            Wydajesz dla: <span className="font-bold text-slate-700">{worker.firstName} {worker.lastName}</span>
                        </p>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-3xl leading-none">&times;</button>
                </div>

                {/* PRZEŁĄCZNIK ŹRÓDŁA WYDANIA */}
                <div className="mb-4 flex flex-col md:flex-row gap-4 items-end">
                    <div className="flex-1">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Skąd zdejmujemy sprzęt?</label>
                        <div className="flex gap-2 bg-slate-100 p-1 rounded-xl w-fit border">
                            {canIssueWarehouse && (<button type="button" onClick={function () { setIssueSource("MAGAZYN"); setItemId(""); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-2 ".concat(issueSource === 'MAGAZYN' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
                                    📦 GŁÓWNY MAGAZYN
                                </button>)}
                            {canIssueSite && (<button type="button" onClick={function () { setIssueSource("BUDOWA"); setItemId(""); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-2 ".concat(issueSource === 'BUDOWA' ? 'bg-white text-green-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
                                    🏗️ STAN BUDOWY
                                </button>)}
                        </div>
                    </div>

                    {/* WYBÓR KONKRETNEJ BUDOWY (jeśli wybrano BUDOWĘ) */}
                    {issueSource === "BUDOWA" && (<div className="w-full md:w-1/2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Z której budowy?</label>
                            <select value={selectedSiteId} onChange={function (e) { setSelectedSiteId(e.target.value); setItemId(""); }} className="w-full p-2.5 border-2 rounded-xl bg-green-50 outline-none focus:border-green-500 font-bold text-green-900 text-sm">
                                {userSites.length === 0 && <option value="" disabled>Brak przypisanych budów</option>}
                                {userSites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                            </select>
                        </div>)}
                </div>

                <div className="flex-1 flex flex-col md:flex-row gap-6 overflow-hidden mt-2">
                    <div className="w-full md:w-1/2 flex flex-col border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                        <div className="p-3 bg-white border-b">
                            <div className="flex flex-wrap gap-1.5 mb-3 bg-slate-100 p-1 rounded-lg">
                                <button type="button" onClick={function () { setActiveTab("ALL"); setItemId(""); }} className={"px-2.5 py-1 rounded-md text-[11px] font-black transition-all ".concat(activeTab === 'ALL' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>WSZYSTKIE</button>
                                <button type="button" onClick={function () { setActiveTab("BHP"); setItemId(""); }} className={"px-2.5 py-1 rounded-md text-[11px] font-black transition-all ".concat(activeTab === 'BHP' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>🦺 BHP / OCHRONA</button>
                                <button type="button" onClick={function () { setActiveTab("UNIQUE"); setItemId(""); }} className={"px-2.5 py-1 rounded-md text-[11px] font-black transition-all ".concat(activeTab === 'UNIQUE' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>NARZĘDZIA</button>
                                <button type="button" onClick={function () { setActiveTab("BULK"); setItemId(""); }} className={"px-2.5 py-1 rounded-md text-[11px] font-black transition-all ".concat(activeTab === 'BULK' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>INNE</button>
                            </div>
                            <input type="text" placeholder="Szukaj nazwy lub nr/kodu..." value={searchTerm} onChange={function (e) { return setSearchTerm(e.target.value); }} className="w-full p-2 border rounded-lg text-sm outline-none focus:border-green-500 bg-white"/>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {filteredInventory.length === 0 ? (<p className="text-xs text-center p-4 text-slate-400">
                                    {issueSource === "MAGAZYN"
                ? "Brak przedmiotów w magazynie."
                : "Brak sprzętu na wybranej budowie. Upewnij się, że dostałeś go z magazynu (WZ)."}
                                </p>) : (filteredInventory.map(function (i) {
            var _a;
            var dostepne = issueSource === "MAGAZYN" ? i.availableQuantity : (((_a = i.allocations) === null || _a === void 0 ? void 0 : _a[selectedSiteId]) || 0);
            var isSelected = itemId === i.id;
            return (<div key={i.id} onClick={function () { setItemId(i.id); setQty(1); }} className={"p-2.5 rounded-lg cursor-pointer border transition-all text-sm ".concat(isSelected ? 'bg-green-100 border-green-400 shadow-sm' : 'bg-white border-transparent hover:border-slate-300')}>
                                            <div className="flex justify-between items-start gap-2">
                                                <p className="font-bold text-slate-800 leading-tight">{i.name}</p>
                                                {i.inventoryNumber && (<span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 shrink-0">
                                                        Kod: {i.inventoryNumber}
                                                    </span>)}
                                            </div>
                                            <div className="flex justify-between items-center mt-1.5">
                                                <span className="text-[10px] text-slate-400 font-bold uppercase">
                                                    {i.category || (i.type === "UNIQUE" ? "Narzędzie" : "Sprzęt")}
                                                </span>
                                                <span className="text-[10px] font-bold text-green-600">Dostępne: {dostepne} {i.unit || "szt."}</span>
                                            </div>
                                        </div>);
        }))}
                        </div>
                    </div>

                    <div className="w-full md:w-1/2 flex flex-col">
                        <form onSubmit={handleSubmit} className="flex flex-col h-full space-y-4">
                            <div className="flex-1">
                                {!selectedItem ? (<div className="h-full flex items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-slate-400 text-sm font-bold bg-slate-50">
                                        Wybierz przedmiot z listy obok, aby kontynuować.
                                    </div>) : (<div className="bg-green-50 border border-green-200 rounded-xl p-4 animate-fade-in flex flex-col h-full overflow-y-auto space-y-4">
                                        <div>
                                            <p className="text-[10px] font-black text-green-800 uppercase mb-1">Wybrano do wydania:</p>
                                            <p className="font-bold text-slate-800 text-base mb-1">{selectedItem.name}</p>
                                            <div className="inline-flex items-center gap-1.5 bg-blue-100/90 border border-blue-300 text-blue-900 px-2.5 py-1 rounded-lg text-xs font-bold font-mono my-1">
                                                🏷️ Kod / Nr Mag: {selectedItem.inventoryNumber || "BRAK"}
                                            </div>
                                            {selectedItem.nextInspectionDate && (<div className="mt-2 bg-purple-100 border border-purple-300 p-2 rounded-lg text-xs font-bold text-purple-900 flex items-center gap-2">
                                                    <span>🦺 Data przeglądu BHP:</span>
                                                    <span className="font-mono">{selectedItem.nextInspectionDate}</span>
                                                </div>)}
                                        </div>

                                        <div>
                                            <label className="text-xs font-bold text-slate-600 block mb-1">Data wydania fizycznego / papierowego</label>
                                            <input type="date" value={issueDate} onChange={function (e) { return setIssueDate(e.target.value); }} className="w-full p-2.5 border-2 rounded-xl text-sm font-bold bg-white outline-none focus:border-green-500"/>
                                        </div>

                                        <div>
                                            <label className="text-xs font-bold text-slate-600 block mb-1">Ilość do wydania</label>
                                            <div className="flex items-center gap-3">
                                                <input required type="number" min={1} max={availableQty || 9999} value={qty} onChange={function (e) { return setQty(Number(e.target.value)); }} className="w-24 p-3 border-2 rounded-xl text-center font-bold text-lg outline-none focus:border-green-500 bg-white"/>
                                                <span className="text-xs font-bold text-slate-500">z {availableQty} dostępnych</span>
                                            </div>
                                            {qty > availableQty && (<p className="text-red-500 text-xs mt-2 font-bold">⚠️ Przekracza dostępną ilość!</p>)}
                                        </div>

                                        <div className="mt-auto">
                                            <label className="text-xs font-bold text-slate-600 block mb-1">Notatki (opcjonalnie)</label>
                                            <textarea value={notes} onChange={function (e) { return setNotes(e.target.value); }} className="w-full p-3 border-2 rounded-xl text-sm h-16 resize-none outline-none focus:border-green-500 bg-white" placeholder="np. wymiana za zużyty, nowa osoba..."/>
                                        </div>
                                    </div>)}
                            </div>

                            <div className="flex gap-3 pt-4 border-t">
                                <button type="button" onClick={onClose} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                                <button type="submit" disabled={saving || !selectedItem || qty > availableQty || (issueSource === "BUDOWA" && !selectedSiteId)} className="flex-1 py-3 bg-green-600 text-white font-black rounded-xl hover:bg-green-700 shadow-md transition disabled:opacity-50 disabled:bg-slate-400">
                                    {saving ? "Zapisywanie..." : "ZATWIERDŹ WYDANIE"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>);
}
// ---------------------------------------------------------------------------
// KOMPONENT GŁÓWNY
// ---------------------------------------------------------------------------
function WorkersPage() {
    var _this = this;
    var _a = (0, react_1.useState)([]), workers = _a[0], setWorkers = _a[1];
    var _b = (0, react_1.useState)(true), workersLoading = _b[0], setWorkersLoading = _b[1];
    var _c = (0, react_1.useState)(true), inventoryLoading = _c[0], setInventoryLoading = _c[1];
    var _d = (0, react_1.useState)(false), isFormOpen = _d[0], setIsFormOpen = _d[1];
    var _e = (0, react_1.useState)(null), editingWorker = _e[0], setEditingWorker = _e[1];
    var _f = (0, react_1.useState)(INITIAL_WORKER_STATE), formData = _f[0], setFormData = _f[1];
    var _g = (0, react_1.useState)(null), selectedWorker = _g[0], setSelectedWorker = _g[1];
    var _h = (0, react_1.useState)([]), workerHistory = _h[0], setWorkerHistory = _h[1];
    var _j = (0, react_1.useState)(false), historyLoading = _j[0], setHistoryLoading = _j[1];
    var _k = (0, react_1.useState)("ACTIVE"), activeDrawerTab = _k[0], setActiveDrawerTab = _k[1];
    var _l = (0, react_1.useState)(false), isIssueToWorkerOpen = _l[0], setIsIssueToWorkerOpen = _l[1];
    var _m = (0, react_1.useState)([]), inventory = _m[0], setInventory = _m[1];
    var _o = (0, react_1.useState)([]), sites = _o[0], setSites = _o[1];
    // --- PRAWDZIWA AUTORYZACJA ---
    var user = (0, AuthContext_1.useAuth)().user;
    var canManageWorkers = user ? (0, permissions_1.hasPermission)("workersManage", user.rolePermissions, user.permissionOverrides) : false;
    var canIssueWarehouse = user ? (0, permissions_1.hasPermission)("workersIssueWarehouse", user.rolePermissions, user.permissionOverrides) : false;
    var canIssueSite = user ? (0, permissions_1.hasPermission)("workersIssueSite", user.rolePermissions, user.permissionOverrides) : false;
    var canIssueAny = canIssueWarehouse || canIssueSite;
    var fetchWorkersList = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setWorkersLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "workers"), (0, firestore_1.orderBy)("lastName", "asc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    setWorkers(snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [3 /*break*/, 4];
                case 3:
                    e_1 = _a.sent();
                    console.error(e_1);
                    return [3 /*break*/, 4];
                case 4:
                    setWorkersLoading(false);
                    return [2 /*return*/];
            }
        });
    }); }, []);
    var fetchDependencies = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var invSnap, sitesSnap, e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setInventoryLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory"))];
                case 2:
                    invSnap = _a.sent();
                    setInventory(invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                case 3:
                    sitesSnap = _a.sent();
                    setSites(sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [3 /*break*/, 5];
                case 4:
                    e_2 = _a.sent();
                    console.error(e_2);
                    return [3 /*break*/, 5];
                case 5:
                    setInventoryLoading(false);
                    return [2 /*return*/];
            }
        });
    }); }, []);
    (0, react_1.useEffect)(function () {
        fetchWorkersList();
        fetchDependencies();
    }, [fetchWorkersList, fetchDependencies]);
    var openWorkerCard = function (worker) { return __awaiter(_this, void 0, void 0, function () {
        var issuesSnap, e_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setSelectedWorker(worker);
                    setActiveDrawerTab("ACTIVE");
                    setHistoryLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "workers/".concat(worker.id, "/issues")), (0, firestore_1.orderBy)("date", "desc")))];
                case 2:
                    issuesSnap = _a.sent();
                    setWorkerHistory(issuesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [3 /*break*/, 4];
                case 3:
                    e_3 = _a.sent();
                    console.error(e_3);
                    setWorkerHistory([]);
                    return [3 /*break*/, 4];
                case 4:
                    setHistoryLoading(false);
                    return [2 /*return*/];
            }
        });
    }); };
    var handleSave = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!canManageWorkers)
                        return [2 /*return*/, alert("Brak uprawnień do edycji kartoteki!")];
                    if (!formData.firstName || !formData.lastName)
                        return [2 /*return*/, alert("Imię i nazwisko są wymagane!")];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 6, , 7]);
                    if (!editingWorker) return [3 /*break*/, 3];
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "workers", editingWorker.id), __assign({}, formData))];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 5];
                case 3: return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "workers"), __assign(__assign({}, formData), { createdAt: new Date().toISOString() }))];
                case 4:
                    _a.sent();
                    _a.label = 5;
                case 5:
                    setIsFormOpen(false);
                    setEditingWorker(null);
                    setFormData(INITIAL_WORKER_STATE);
                    fetchWorkersList();
                    return [3 /*break*/, 7];
                case 6:
                    error_1 = _a.sent();
                    alert("Błąd zapisu: " + error_1.message);
                    return [3 /*break*/, 7];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handleDelete = function (worker) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!canManageWorkers)
                        return [2 /*return*/, alert("Brak uprawnień do usuwania pracowników!")];
                    if (!confirm("Czy na pewno chcesz usun\u0105\u0107 pracownika \"".concat(worker.firstName, " ").concat(worker.lastName, "\" z bazy?"))) return [3 /*break*/, 2];
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "workers", worker.id))];
                case 1:
                    _a.sent();
                    fetchWorkersList();
                    _a.label = 2;
                case 2: return [2 /*return*/];
            }
        });
    }); };
    // -----------------------------------------------------------------------
    // FUNKCJA: WYDANIE PRACOWNIKOWI
    // -----------------------------------------------------------------------
    var handleIssueToWorker = function (itemId, qty, notes, source, sourceSiteId, issueDate) { return __awaiter(_this, void 0, void 0, function () {
        var e_4;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedWorker)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, itemDoc, itemData, workerFullName, updateObj, siteQty, updateObj, siteName, recordDate, issueRef, globalTxRef;
                            var _a;
                            var _b, _c;
                            return __generator(this, function (_d) {
                                switch (_d.label) {
                                    case 0:
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", itemId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 1:
                                        itemDoc = _d.sent();
                                        if (!itemDoc.exists())
                                            throw new Error("Przedmiot nie istnieje!");
                                        itemData = itemDoc.data();
                                        workerFullName = "".concat(selectedWorker.firstName, " ").concat(selectedWorker.lastName);
                                        if (source === "MAGAZYN") {
                                            if (itemData.availableQuantity < qty)
                                                throw new Error("Brak wystarczającej ilości w magazynie!");
                                            updateObj = { availableQuantity: itemData.availableQuantity - qty };
                                            if (itemData.type === "UNIQUE" || itemData.requiresInspection) {
                                                updateObj.assignedWorkerId = selectedWorker.id;
                                                updateObj.assignedWorkerName = workerFullName;
                                                updateObj.currentLocation = "Wydano: ".concat(workerFullName);
                                            }
                                            transaction.update(itemRef, updateObj);
                                        }
                                        else {
                                            siteQty = ((_b = itemData.allocations) === null || _b === void 0 ? void 0 : _b[sourceSiteId]) || 0;
                                            if (siteQty < qty)
                                                throw new Error("Nie masz wystarczającej ilości na wybranej budowie!");
                                            updateObj = (_a = {}, _a["allocations.".concat(sourceSiteId)] = siteQty - qty, _a);
                                            if (itemData.type === "UNIQUE" || itemData.requiresInspection) {
                                                updateObj.assignedWorkerId = selectedWorker.id;
                                                updateObj.assignedWorkerName = workerFullName;
                                                updateObj.currentLocation = "Wydano: ".concat(workerFullName);
                                            }
                                            transaction.update(itemRef, updateObj);
                                        }
                                        siteName = source === "BUDOWA" ? (((_c = sites.find(function (s) { return s.id === sourceSiteId; })) === null || _c === void 0 ? void 0 : _c.name) || "Budowa") : "Magazyn";
                                        recordDate = issueDate ? new Date(issueDate).toISOString() : new Date().toISOString();
                                        issueRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "workers/".concat(selectedWorker.id, "/issues")));
                                        transaction.set(issueRef, {
                                            itemId: itemId,
                                            itemName: itemData.name,
                                            itemInventoryNumber: itemData.inventoryNumber || "",
                                            qty: qty,
                                            date: recordDate,
                                            issuedBy: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            notes: notes,
                                            source: source,
                                            sourceSiteId: source === "BUDOWA" ? sourceSiteId : null,
                                            sourceSiteName: source === "BUDOWA" ? siteName : null,
                                            type: "ISSUE"
                                        });
                                        globalTxRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "transactions"));
                                        transaction.set(globalTxRef, {
                                            type: "ISSUE",
                                            workerId: selectedWorker.id,
                                            workerName: "".concat(selectedWorker.firstName, " ").concat(selectedWorker.lastName),
                                            itemId: itemId,
                                            itemName: itemData.name,
                                            itemInventoryNumber: itemData.inventoryNumber || "",
                                            qty: qty,
                                            date: new Date().toISOString(),
                                            userId: (user === null || user === void 0 ? void 0 : user.uid) || "unknown",
                                            siteId: source === "MAGAZYN" ? "MAGAZYN" : sourceSiteId,
                                            notes: notes
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Wydano sprzęt pracownikowi!");
                    setIsIssueToWorkerOpen(false);
                    openWorkerCard(selectedWorker);
                    fetchDependencies();
                    return [3 /*break*/, 4];
                case 3:
                    e_4 = _a.sent();
                    alert("Błąd: " + e_4.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // -----------------------------------------------------------------------
    // FUNKCJA: ZWROT SPRZĘTU OD PRACOWNIKA
    // -----------------------------------------------------------------------
    var handleReturnItem = function (historyItem) { return __awaiter(_this, void 0, void 0, function () {
        var returnedToSource, itemInvNum, codePromptText, returnInput, returnQty, e_5;
        var _this = this;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!selectedWorker)
                        return [2 /*return*/];
                    returnedToSource = historyItem.source;
                    if (returnedToSource === "MAGAZYN" && !canIssueWarehouse)
                        return [2 /*return*/, alert("Ten sprzęt został pobrany z Magazynu. Tylko magazynier może go zwrócić na stan Magazynu.")];
                    if (returnedToSource === "BUDOWA" && !canIssueSite)
                        return [2 /*return*/, alert("Ten sprzęt został pobrany z Budowy. Tylko kierownik może go zwrócić na stan Budowy.")];
                    itemInvNum = historyItem.itemInventoryNumber || ((_a = inventory.find(function (i) { return i.id === historyItem.itemId; })) === null || _a === void 0 ? void 0 : _a.inventoryNumber) || "";
                    codePromptText = itemInvNum ? " (Kod: ".concat(itemInvNum, ")") : "";
                    returnInput = prompt("Ile sztuk \"".concat(historyItem.itemName).concat(codePromptText, "\" pracownik zwraca na stan?"), historyItem.qty.toString());
                    if (returnInput === null)
                        return [2 /*return*/];
                    returnQty = parseInt(returnInput);
                    if (isNaN(returnQty) || returnQty <= 0 || returnQty > historyItem.qty) {
                        return [2 /*return*/, alert("Wprowadzono nieprawidłową ilość do zwrotu!")];
                    }
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, itemDoc, targetSiteId, itemData, siteQty, returnLogRef, globalTxRef;
                            var _a;
                            var _b, _c, _d;
                            return __generator(this, function (_e) {
                                switch (_e.label) {
                                    case 0:
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", historyItem.itemId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 1:
                                        itemDoc = _e.sent();
                                        targetSiteId = historyItem.sourceSiteId || (((_b = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _b === void 0 ? void 0 : _b.find(function (id) { return id !== "ALL"; })) || ((_c = user === null || user === void 0 ? void 0 : user.assignedSites) === null || _c === void 0 ? void 0 : _c[0]));
                                        if (itemDoc.exists()) {
                                            itemData = itemDoc.data();
                                            if (returnedToSource === "MAGAZYN") {
                                                transaction.update(itemRef, { availableQuantity: itemData.availableQuantity + returnQty });
                                            }
                                            else {
                                                siteQty = ((_d = itemData.allocations) === null || _d === void 0 ? void 0 : _d[targetSiteId]) || 0;
                                                transaction.update(itemRef, (_a = {}, _a["allocations.".concat(targetSiteId)] = siteQty + returnQty, _a));
                                            }
                                        }
                                        returnLogRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "workers/".concat(selectedWorker.id, "/issues")));
                                        transaction.set(returnLogRef, {
                                            itemId: historyItem.itemId,
                                            itemName: historyItem.itemName,
                                            itemInventoryNumber: itemInvNum,
                                            qty: returnQty,
                                            date: new Date().toISOString(),
                                            issuedBy: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            notes: "Zwrot sprzętu",
                                            source: returnedToSource,
                                            sourceSiteId: returnedToSource === "BUDOWA" ? targetSiteId : null,
                                            sourceSiteName: historyItem.sourceSiteName || null,
                                            type: "RETURN"
                                        });
                                        globalTxRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "transactions"));
                                        transaction.set(globalTxRef, {
                                            type: "RETURN",
                                            workerId: selectedWorker.id,
                                            workerName: "".concat(selectedWorker.firstName, " ").concat(selectedWorker.lastName),
                                            itemId: historyItem.itemId,
                                            itemName: historyItem.itemName,
                                            itemInventoryNumber: itemInvNum,
                                            qty: returnQty,
                                            date: new Date().toISOString(),
                                            userId: (user === null || user === void 0 ? void 0 : user.uid) || "unknown",
                                            siteId: returnedToSource === "MAGAZYN" ? "MAGAZYN" : targetSiteId,
                                            notes: "Zwrot sprzętu"
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _b.sent();
                    alert("✅ Zwrócono sprzęt na stan!");
                    openWorkerCard(selectedWorker);
                    fetchDependencies();
                    return [3 /*break*/, 4];
                case 3:
                    e_5 = _b.sent();
                    alert("Błąd zwrotu: " + e_5.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    if (!user)
        return <div className="p-10 text-center animate-pulse">Ładowanie profilu użytkownika...</div>;
    return (<div className="p-6 md:p-10 max-w-5xl mx-auto animate-fade-in">
            {/* NAGŁÓWEK */}
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 tracking-tighter">Pracownicy Fizyczni</h1>
                    <p className="text-slate-500 text-sm">Zarządzanie kadrą i narzędziami osobistymi</p>
                </div>
                <div className="flex gap-3">
                    {canManageWorkers && (<button onClick={function () { setEditingWorker(null); setFormData(INITIAL_WORKER_STATE); setIsFormOpen(true); }} className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold shadow-lg transition hover:bg-blue-700">
                            + Dodaj Pracownika
                        </button>)}
                </div>
            </div>

            {/* LISTA PRACOWNIKÓW */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden h-[75vh] flex flex-col">
                <div className="p-5 border-b bg-slate-50"><h2 className="font-bold text-slate-700 uppercase tracking-widest text-xs">Katalog Pracowników</h2></div>
                <div className="flex-1 overflow-y-auto">
                    {workersLoading ? (<div className="p-10 text-center text-sm text-slate-400 animate-pulse">Ładowanie pracowników...</div>) : (<table className="w-full text-left">
                            <thead className="bg-white border-b text-[10px] uppercase font-black text-slate-400 sticky top-0 shadow-sm">
                                <tr>
                                    <th className="p-4 pl-6">Imię i Nazwisko</th>
                                    <th className="p-4">Nr telefonu</th>
                                    <th className="p-4">Ostatnie notatki</th>
                                    <th className="p-4 text-right pr-6">Akcje</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm">
                                {workers.map(function (worker) { return (<tr key={worker.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition group">
                                        <td className="p-4 pl-6 cursor-pointer" onClick={function () { return openWorkerCard(worker); }}>
                                            <p className="font-bold text-slate-800 text-base group-hover:text-blue-600 transition">{worker.lastName} {worker.firstName}</p>
                                        </td>
                                        <td className="p-4 text-slate-500 font-mono text-xs">{worker.phone || "-"}</td>
                                        <td className="p-4 text-slate-400 text-xs truncate max-w-[200px]">{worker.notes || "-"}</td>
                                        <td className="p-4 text-right pr-6 space-x-3">
                                            {canManageWorkers ? (<>
                                                    <button onClick={function () { setEditingWorker(worker); setFormData(worker); setIsFormOpen(true); }} className="text-blue-600 hover:text-blue-800 font-bold text-xs bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition">
                                                        Edytuj
                                                    </button>
                                                    <button onClick={function () { return handleDelete(worker); }} className="text-red-500 hover:text-red-700 font-bold text-xs bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition">
                                                        Usuń
                                                    </button>
                                                </>) : (<span className="text-xs text-slate-300">Brak uprawnień edycji</span>)}
                                        </td>
                                    </tr>); })}
                            </tbody>
                        </table>)}
                </div>
            </div>

            {/* KARTA PRACOWNIKA (panel boczny) */}
            {selectedWorker && (<div className="fixed inset-0 bg-black/60 z-40 flex justify-end" onClick={function () { return setSelectedWorker(null); }}>
                    <div className="bg-white w-full max-w-2xl h-full p-8 shadow-2xl overflow-y-auto animate-slide-in" onClick={function (e) { return e.stopPropagation(); }}>
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <h2 className="text-3xl font-black text-slate-800">
                                    {selectedWorker.firstName} {selectedWorker.lastName}
                                </h2>
                                <p className="text-sm text-slate-500 font-mono mt-1">{selectedWorker.phone}</p>
                            </div>
                            <button onClick={function () { return setSelectedWorker(null); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <p className="text-xs text-slate-500 mt-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                            <span className="font-bold uppercase block mb-1">Notatki z profilu:</span>
                            {selectedWorker.notes || "Brak notatek w profilu."}
                        </p>

                        {/* PASKI ZAKŁADEK DLA KARTY PRACOWNIKA */}
                        {(function () {
                var _a;
                // Obliczenie aktualnie posiadanego sprzętu (netto na stanie)
                var activeMap = {};
                var _loop_1 = function (h) {
                    var key = "".concat(h.itemId, "_").concat(h.source, "_").concat(h.sourceSiteId || 'NONE');
                    var invNum = h.itemInventoryNumber || ((_a = inventory.find(function (i) { return i.id === h.itemId; })) === null || _a === void 0 ? void 0 : _a.inventoryNumber) || "";
                    if (!activeMap[key]) {
                        activeMap[key] = {
                            itemId: h.itemId,
                            itemName: h.itemName,
                            itemInventoryNumber: invNum,
                            qtyHeld: 0,
                            source: h.source,
                            sourceSiteId: h.sourceSiteId,
                            sourceSiteName: h.sourceSiteName,
                            latestHistoryItem: h
                        };
                    }
                    if (h.type === "ISSUE") {
                        activeMap[key].qtyHeld += h.qty;
                        activeMap[key].latestHistoryItem = h;
                    }
                    else if (h.type === "RETURN") {
                        activeMap[key].qtyHeld -= h.qty;
                    }
                };
                for (var _i = 0, workerHistory_1 = workerHistory; _i < workerHistory_1.length; _i++) {
                    var h = workerHistory_1[_i];
                    _loop_1(h);
                }
                var activeWorkerItems = Object.values(activeMap).filter(function (i) { return i.qtyHeld > 0; });
                return (<>
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mt-8 mb-4 border-b pb-4">
                                        <div className="flex bg-slate-100 p-1 rounded-xl border">
                                            <button type="button" onClick={function () { return setActiveDrawerTab("ACTIVE"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition flex items-center gap-2 ".concat(activeDrawerTab === "ACTIVE" ? "bg-white text-green-700 shadow-sm" : "text-slate-500 hover:text-slate-700")}>
                                                <span>🎒 AKTUALNIE NA STANIE</span>
                                                <span className={"text-[10px] px-2 py-0.5 rounded-full font-bold ".concat(activeDrawerTab === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-600")}>
                                                    {activeWorkerItems.length}
                                                </span>
                                            </button>
                                            <button type="button" onClick={function () { return setActiveDrawerTab("HISTORY"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition flex items-center gap-2 ".concat(activeDrawerTab === "HISTORY" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-700")}>
                                                <span>📜 PEŁNA HISTORIA</span>
                                                <span className={"text-[10px] px-2 py-0.5 rounded-full font-bold ".concat(activeDrawerTab === "HISTORY" ? "bg-blue-100 text-blue-800" : "bg-slate-200 text-slate-600")}>
                                                    {workerHistory.length}
                                                </span>
                                            </button>
                                        </div>

                                        {canIssueAny && (<button onClick={function () { return setIsIssueToWorkerOpen(true); }} disabled={inventoryLoading} className="bg-green-600 text-white px-5 py-2 rounded-xl font-black text-xs shadow-md hover:bg-green-700 transition disabled:opacity-50">
                                                ➕ Wydaj sprzęt
                                            </button>)}
                                    </div>

                                    {historyLoading ? (<div className="animate-pulse text-xs text-slate-400 text-center py-10">Pobieranie historii z bazy...</div>) : activeDrawerTab === "ACTIVE" ? (
                    /* ZAKŁADKA 1: AKTUALNIE NA STANIE */
                    activeWorkerItems.length === 0 ? (<div className="text-center text-slate-400 p-10 text-sm border-2 border-dashed rounded-2xl bg-slate-50">
                                                <span className="text-3xl block mb-2">🎉</span>
                                                Pracownik nie posiada obecnie żadnego pobranego sprzętu. Wszystkie wydane przedmioty zostały zwrócone.
                                            </div>) : (<table className="w-full text-sm">
                                                <thead className="text-[10px] text-slate-400 bg-slate-50 uppercase tracking-widest font-black">
                                                    <tr className="border-b">
                                                        <th className="p-3 text-left">Sprzęt / Narzędzie</th>
                                                        <th className="p-3 text-center">Na stanie</th>
                                                        <th className="p-3 text-left">Źródło pobrania</th>
                                                        <th className="p-3 text-right">Akcje</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {activeWorkerItems.map(function (item) {
                            var returnTarget = __assign(__assign({}, item.latestHistoryItem), { qty: item.qtyHeld });
                            var canReturnThis = item.source === "MAGAZYN" ? canIssueWarehouse : canIssueSite;
                            return (<tr key={"".concat(item.itemId, "_").concat(item.source, "_").concat(item.sourceSiteId)} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition">
                                                                <td className="p-3">
                                                                    <div className="font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                                                                        <span>{item.itemName}</span>
                                                                        {item.itemInventoryNumber && (<span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                                                                Kod: {item.itemInventoryNumber}
                                                                            </span>)}
                                                                    </div>
                                                                    {item.latestHistoryItem.notes && (<p className="text-[10px] text-slate-400 font-normal mt-0.5">{item.latestHistoryItem.notes}</p>)}
                                                                </td>
                                                                <td className="p-3 text-center">
                                                                    <span className="bg-green-100 text-green-800 font-black text-xs px-2.5 py-1 rounded-md">
                                                                        {item.qtyHeld} szt.
                                                                    </span>
                                                                </td>
                                                                <td className="p-3">
                                                                    <span className={"px-2 py-1 rounded-md text-[9px] font-black uppercase ".concat(item.source === "MAGAZYN" ? "bg-blue-100 text-blue-800 border border-blue-200" : "bg-green-100 text-green-800 border border-green-200")}>
                                                                        {item.source === "MAGAZYN" ? "MAGAZYN" : "BUDOWA: ".concat(item.sourceSiteName || "Nieznana")}
                                                                    </span>
                                                                </td>
                                                                <td className="p-3 text-right">
                                                                    {canReturnThis && (<button onClick={function () { return handleReturnItem(returnTarget); }} className="text-orange-600 hover:text-white hover:bg-orange-500 px-3.5 py-1.5 rounded-lg border border-orange-200 text-[10px] uppercase font-black tracking-wider transition-colors shadow-sm">
                                                                            Zwróć
                                                                        </button>)}
                                                                </td>
                                                            </tr>);
                        })}
                                                </tbody>
                                            </table>)) : (
                    /* ZAKŁADKA 2: PEŁNA HISTORIA OPERACJI */
                    workerHistory.length === 0 ? (<div className="text-center text-slate-400 p-10 text-sm border-2 border-dashed rounded-xl bg-slate-50">Brak historii pobrań na koncie tego pracownika.</div>) : (<table className="w-full text-sm">
                                                <thead className="text-[10px] text-slate-400 bg-slate-50 uppercase tracking-widest font-black">
                                                    <tr className="border-b">
                                                        <th className="p-3 text-left">Przedmiot</th>
                                                        <th className="p-3 text-center">Ilość</th>
                                                        <th className="p-3 text-left">Źródło</th>
                                                        <th className="p-3 text-left">Data</th>
                                                        <th className="p-3 text-right">Typ operacji</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {workerHistory.map(function (h) {
                            var _a;
                            var invNum = h.itemInventoryNumber || ((_a = inventory.find(function (i) { return i.id === h.itemId; })) === null || _a === void 0 ? void 0 : _a.inventoryNumber) || "";
                            return (<tr key={h.id} className={"border-b border-slate-100 last:border-0 hover:bg-slate-50 transition ".concat(h.type === "RETURN" ? "bg-slate-50/50 opacity-70" : "")}>
                                                                <td className={"p-3 font-bold text-slate-800 ".concat(h.type === "RETURN" ? "line-through text-slate-500" : "")}>
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <span>{h.itemName}</span>
                                                                        {invNum && (<span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 no-underline">
                                                                                Kod: {invNum}
                                                                            </span>)}
                                                                    </div>
                                                                    {h.notes && <p className="text-[10px] text-slate-400 font-normal no-underline mt-0.5">{h.notes}</p>}
                                                                </td>
                                                                <td className={"p-3 text-center font-black ".concat(h.type === "RETURN" ? "text-orange-600" : "text-green-600")}>
                                                                    {h.type === "RETURN" ? "+".concat(h.qty, " (zwrot)") : "".concat(h.qty, " szt.")}
                                                                </td>
                                                                <td className="p-3">
                                                                    <span className={"px-2 py-1 rounded-md text-[9px] font-black uppercase ".concat(h.source === "MAGAZYN" ? "bg-blue-100 text-blue-800 border border-blue-200" : "bg-green-100 text-green-800 border border-green-200")}>
                                                                        {h.source === "MAGAZYN" ? "MAGAZYN" : "BUDOWA: ".concat(h.sourceSiteName || "Nieznana")}
                                                                    </span>
                                                                </td>
                                                                <td className="p-3 text-xs text-slate-500 font-mono">
                                                                    {new Date(h.date).toLocaleDateString("pl-PL")}
                                                                </td>
                                                                <td className="p-3 text-right">
                                                                    {h.type === "RETURN" ? (<span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-orange-100 text-orange-800 border border-orange-200">
                                                                            ↩️ Zwrot
                                                                        </span>) : (<span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-green-100 text-green-800 border border-green-200">
                                                                            📤 Wydanie
                                                                        </span>)}
                                                                </td>
                                                            </tr>);
                        })}
                                                </tbody>
                                            </table>))}
                                </>);
            })()}
                    </div>
                </div>)}

            {/* MODAL: FORMULARZ PRACOWNIKA */}
            {isFormOpen && canManageWorkers && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md p-8 animate-fade-in">
                        <h2 className="text-2xl font-black mb-6 text-slate-800">{editingWorker ? "Edytuj pracownika" : "Nowy pracownik"}</h2>
                        <form onSubmit={handleSave} className="space-y-4">
                            <div>
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest block mb-1">Imię</label>
                                <input required value={formData.firstName} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { firstName: e.target.value })); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold text-slate-800"/>
                            </div>
                            <div>
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest block mb-1">Nazwisko</label>
                                <input required value={formData.lastName} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { lastName: e.target.value })); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold text-slate-800"/>
                            </div>
                            <div>
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest block mb-1">Nr telefonu</label>
                                <input value={formData.phone} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { phone: e.target.value })); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold text-slate-800"/>
                            </div>
                            <div>
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest block mb-1">Notatki / Przypisanie</label>
                                <textarea value={formData.notes} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { notes: e.target.value })); }} className="w-full p-3 border-2 rounded-xl h-24 resize-none outline-none focus:border-blue-500 text-sm"/>
                            </div>
                            <div className="flex gap-3 pt-6 border-t mt-4">
                                <button type="button" onClick={function () { return setIsFormOpen(false); }} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 font-bold rounded-xl transition">Anuluj</button>
                                <button type="submit" className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md transition">ZAPISZ</button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL: WYDAWANIE */}
            {isIssueToWorkerOpen && selectedWorker && (<IssueToWorkerModal worker={selectedWorker} inventory={inventory} sites={sites} user={user} canIssueWarehouse={canIssueWarehouse} canIssueSite={canIssueSite} onClose={function () { return setIsIssueToWorkerOpen(false); }} onSave={handleIssueToWorker}/>)}
        </div>);
}
