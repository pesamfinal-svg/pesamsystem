// src/app/(dashboard)/sites/page.tsx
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
exports.default = SitesManagementPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions"); // <-- DODANO IMPORT UPRAWNIEŃ
var navigation_1 = require("next/navigation");
function SitesManagementPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), sites = _a[0], setSites = _a[1];
    var _b = (0, react_1.useState)(true), loading = _b[0], setLoading = _b[1];
    // Stan modala
    var _c = (0, react_1.useState)(false), isModalOpen = _c[0], setIsModalOpen = _c[1];
    var _d = (0, react_1.useState)(null), editingSite = _d[0], setEditingSite = _d[1];
    var _e = (0, react_1.useState)(false), isSubmitting = _e[0], setIsSubmitting = _e[1];
    var _f = (0, react_1.useState)({
        name: "",
        location: "",
        status: "active"
    }), formData = _f[0], setFormData = _f[1];
    // Weryfikacja, czy użytkownik ma prawo zarządzać budowami (manageSites)
    var canManageSites = user ? (0, permissions_1.hasPermission)("manageSites", user.rolePermissions, user.permissionOverrides) : false;
    // ZABEZPIECZENIE STRONY: Wywala z niej każdego bez odpowiedniego uprawnienia
    (0, react_1.useEffect)(function () {
        if (user && !canManageSites) {
            alert("Brak uprawnień do zarządzania słownikiem budów.");
            router.push("/dashboard");
        }
    }, [user, canManageSites, router]);
    var fetchSites = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var q, querySnapshot, sitesData, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    querySnapshot = _a.sent();
                    sitesData = querySnapshot.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setSites(sitesData);
                    return [3 /*break*/, 5];
                case 3:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania budów:", error_1);
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); }, []);
    (0, react_1.useEffect)(function () {
        if (canManageSites) {
            fetchSites();
        }
    }, [canManageSites, fetchSites]);
    var openModal = function (s) {
        if (s) {
            setEditingSite(s);
            setFormData({ name: s.name, location: s.location, status: s.status });
        }
        else {
            setEditingSite(null);
            setFormData({ name: "", location: "", status: "active" });
        }
        setIsModalOpen(true);
    };
    var handleSaveSite = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var newSiteRef, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!canManageSites)
                        return [2 /*return*/]; // Podwójne zabezpieczenie
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 6, 7, 8]);
                    if (!editingSite) return [3 /*break*/, 3];
                    // Edycja
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "sites", editingSite.id), {
                            name: formData.name,
                            location: formData.location,
                            status: formData.status
                        })];
                case 2:
                    // Edycja
                    _a.sent();
                    return [3 /*break*/, 5];
                case 3:
                    newSiteRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "sites"));
                    return [4 /*yield*/, (0, firestore_1.setDoc)(newSiteRef, {
                            name: formData.name,
                            location: formData.location,
                            status: formData.status,
                            createdAt: new Date().toISOString()
                        })];
                case 4:
                    _a.sent();
                    _a.label = 5;
                case 5:
                    setIsModalOpen(false);
                    fetchSites();
                    return [3 /*break*/, 8];
                case 6:
                    error_2 = _a.sent();
                    alert("Wystąpił błąd podczas zapisu.");
                    return [3 /*break*/, 8];
                case 7:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteSite = function (id, name) { return __awaiter(_this, void 0, void 0, function () {
        var error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!canManageSites)
                        return [2 /*return*/];
                    if (!confirm("\u26A0\uFE0F Czy na pewno chcesz TRWALE USUN\u0104\u0106 budow\u0119: ".concat(name, "?\n\nTej operacji nie da si\u0119 cofn\u0105\u0107."))) return [3 /*break*/, 4];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "sites", id))];
                case 2:
                    _a.sent();
                    fetchSites();
                    return [3 /*break*/, 4];
                case 3:
                    error_3 = _a.sent();
                    alert("Nie udało się usunąć budowy.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Jeśli user nie ma uprawnień i jest w trakcie przekierowywania - nie renderuj UI
    if (!canManageSites)
        return null;
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Słownik Budów</h1>
                    <p className="text-slate-500 text-sm mt-1">Dodawaj aktywne projekty, do których przypisany będzie sprzęt</p>
                </div>
                {/* Przycisk schowany za uprawnieniem (w tym pliku i tak sprawdzamy dostęp do całej strony, ale to dobra praktyka) */}
                {canManageSites && (<button onClick={function () { return openModal(); }} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition">
                        + Dodaj Nową Budowę
                    </button>)}
            </div>

            {loading ? (<div className="p-10 text-center text-slate-400 italic">Ładowanie listy budów...</div>) : (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {sites.length === 0 ? (<div className="col-span-full bg-slate-50 border-2 border-dashed border-slate-200 p-10 text-center rounded-2xl text-slate-400">
                            Brak budów w systemie. Dodaj pierwszą, aby móc przypisać do niej pracowników i sprzęt.
                        </div>) : (sites.map(function (site) { return (<div key={site.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col hover:shadow-md transition">
                                <div className="flex justify-between items-start mb-2">
                                    <h3 className="font-bold text-lg text-slate-800">{site.name}</h3>
                                    <span className={"text-[10px] font-bold px-2 py-1 rounded-full uppercase ".concat(site.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500')}>
                                        {site.status === 'active' ? 'Aktywna' : 'Zakończona'}
                                    </span>
                                </div>
                                <p className="text-sm text-slate-500 flex-grow mb-6">📍 {site.location}</p>

                                <div className="flex justify-between items-center pt-4 border-t border-slate-50">
                                    {canManageSites && (<>
                                            <button onClick={function () { return openModal(site); }} className="text-blue-600 hover:text-blue-800 text-sm font-bold">
                                                Edytuj
                                            </button>
                                            <button onClick={function () { return handleDeleteSite(site.id, site.name); }} className="text-red-400 hover:text-red-600 text-xs">
                                                Usuń trwale
                                            </button>
                                        </>)}
                                </div>
                            </div>); }))}
                </div>)}

            {/* Modal Formularza */}
            {isModalOpen && canManageSites && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in">
                        <div className="p-6 border-b bg-slate-50 flex justify-between items-center">
                            <h2 className="text-xl font-bold text-slate-800">
                                {editingSite ? "Edycja Budowy" : "Nowa Budowa"}
                            </h2>
                            <button onClick={function () { return setIsModalOpen(false); }} className="text-slate-400 hover:text-slate-600 text-2xl">&times;</button>
                        </div>

                        <form onSubmit={handleSaveSite} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Nazwa inwestycji</label>
                                <input type="text" required value={formData.name} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { name: e.target.value })); }} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-600" placeholder="np. SIM Wierzchosławice"/>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Lokalizacja (Adres)</label>
                                <input type="text" required value={formData.location} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { location: e.target.value })); }} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-600" placeholder="np. ul. Długa 12, Tarnów"/>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Status projektu</label>
                                <select value={formData.status} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { status: e.target.value })); }} className="w-full p-2 border rounded-lg bg-white outline-none">
                                    <option value="active">Aktywna (Sprzęt pracuje)</option>
                                    <option value="completed">Zakończona (Archiwalna)</option>
                                </select>
                            </div>

                            <div className="pt-6 flex justify-end gap-3">
                                <button type="button" onClick={function () { return setIsModalOpen(false); }} className="px-4 py-2 text-slate-500">Anuluj</button>
                                <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-md disabled:bg-blue-300">
                                    {isSubmitting ? "Zapisywanie..." : "Zapisz Budowę"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}
        </div>);
}
