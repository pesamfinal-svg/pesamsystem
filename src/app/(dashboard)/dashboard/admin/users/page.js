// src/app/(dashboard)/dashboard/admin/users/page.tsx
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
exports.default = UsersManagementPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var app_1 = require("firebase/app");
var auth_1 = require("firebase/auth");
var config_1 = require("@/lib/firebase/config");
var permissions_1 = require("@/lib/auth/permissions"); // Dodano hasPermission
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
function UsersManagementPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), users = _a[0], setUsers = _a[1];
    var _b = (0, react_1.useState)([]), roles = _b[0], setRoles = _b[1];
    var _c = (0, react_1.useState)([]), sites = _c[0], setSites = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    // Stan formularza modala
    var _e = (0, react_1.useState)(false), isModalOpen = _e[0], setIsModalOpen = _e[1];
    var _f = (0, react_1.useState)(null), editingUser = _f[0], setEditingUser = _f[1];
    var _g = (0, react_1.useState)(false), isSubmitting = _g[0], setIsSubmitting = _g[1];
    // Wyszukiwarka budów do przypisania
    var _h = (0, react_1.useState)(""), siteSearch = _h[0], setSiteSearch = _h[1];
    var _j = (0, react_1.useState)({
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        roleId: "",
        assignedSites: [],
        permissionOverrides: {}
    }), formData = _j[0], setFormData = _j[1];
    // =========================================================================
    // ZABEZPIECZENIE TRASY: DYNAMICZNE (Zamiast sztywnego słowa "admin")
    // =========================================================================
    (0, react_1.useEffect)(function () {
        if (user && !(0, permissions_1.hasPermission)("manageUsers", user.rolePermissions, user.permissionOverrides)) {
            alert("Brak uprawnień do widoku zarządzania pracownikami.");
            router.push("/dashboard");
        }
    }, [user, router]);
    // Pobieranie danych
    var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
        var rolesSnap, rolesData, sitesSnap, sitesData, usersSnap, usersData, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "roles"))];
                case 2:
                    rolesSnap = _a.sent();
                    rolesData = rolesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setRoles(rolesData);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                case 3:
                    sitesSnap = _a.sent();
                    sitesData = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    setSites(sitesData);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "users"))];
                case 4:
                    usersSnap = _a.sent();
                    usersData = usersSnap.docs.map(function (d) { return (__assign({ uid: d.id }, d.data())); });
                    setUsers(usersData);
                    return [3 /*break*/, 7];
                case 5:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania danych:", error_1);
                    alert("Nie udało się pobrać danych.");
                    return [3 /*break*/, 7];
                case 6:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        fetchData();
    }, []);
    // Otwieranie formularza
    var openModal = function (u) {
        setSiteSearch("");
        if (u) {
            setEditingUser(u);
            setFormData({
                firstName: u.firstName,
                lastName: u.lastName,
                email: u.email,
                password: "",
                roleId: u.roleId || "",
                assignedSites: u.assignedSites || [],
                permissionOverrides: u.permissionOverrides || {}
            });
        }
        else {
            setEditingUser(null);
            setFormData({
                firstName: "", lastName: "", email: "", password: "", roleId: "", assignedSites: [], permissionOverrides: {}
            });
        }
        setIsModalOpen(true);
    };
    // Zarządzanie wyjątkami uprawnień
    var selectedRole = roles.find(function (r) { return r.id === formData.roleId; });
    var getRoleDefault = function (permKey) {
        if (!selectedRole)
            return false;
        if (selectedRole.permissions[permKey] !== undefined)
            return !!selectedRole.permissions[permKey];
        // Wsparcie dla starych ról i kluczy
        if (permKey === "wzCreateDelivery")
            return !!selectedRole.permissions.workersAddToSite;
        if (permKey === "wzApproveDelivery")
            return !!(selectedRole.permissions.acceptReturns || selectedRole.permissions.workersAddToSite);
        return false;
    };
    var handlePermissionToggle = function (permKey) {
        if (!selectedRole) {
            alert("Najpierw wybierz rolę użytkownika!");
            return;
        }
        var roleDefault = getRoleDefault(permKey);
        var currentVal = formData.permissionOverrides[permKey] !== undefined
            ? formData.permissionOverrides[permKey]
            : roleDefault;
        var newVal = !currentVal;
        setFormData(function (prev) {
            var newOverrides = __assign({}, prev.permissionOverrides);
            if (newVal === roleDefault) {
                delete newOverrides[permKey];
            }
            else {
                newOverrides[permKey] = newVal;
            }
            return __assign(__assign({}, prev), { permissionOverrides: newOverrides });
        });
    };
    // Logika Pills (Tagów) budów
    var handleSiteToggle = function (siteId) {
        setFormData(function (prev) {
            var newSites = __spreadArray([], prev.assignedSites, true);
            if (siteId === "ALL") {
                if (newSites.includes("ALL")) {
                    newSites = [];
                }
                else {
                    newSites = ["ALL"];
                }
            }
            else {
                newSites = newSites.filter(function (id) { return id !== "ALL"; });
                if (newSites.includes(siteId)) {
                    newSites = newSites.filter(function (id) { return id !== siteId; });
                }
                else {
                    newSites.push(siteId);
                }
            }
            return __assign(__assign({}, prev), { assignedSites: newSites });
        });
    };
    // Usunięcie użytkownika z bazy danych
    var handleDeleteUser = function (uid, fullName) { return __awaiter(_this, void 0, void 0, function () {
        var confirmDelete, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    confirmDelete = window.confirm("\u26A0\uFE0F USUWANIE PRACOWNIKA!\n\n" +
                        "Czy na pewno chcesz bezpowrotnie usun\u0105\u0107 pracownika \"".concat(fullName, "\" z systemu?\n") +
                        "Ta operacja zablokuje jego dost\u0119p do systemu i usunie profil z bazy danych.");
                    if (!confirmDelete)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "users", uid))];
                case 2:
                    _a.sent();
                    alert("Pracownik został pomyślnie usunięty z bazy danych!");
                    fetchData(); // Odświeżenie listy
                    return [3 /*break*/, 4];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd usuwania użytkownika:", error_2);
                    alert("Błąd: " + error_2.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Zapis użytkownika
    var handleSaveUser = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var firebaseConfig, secondaryApp, secondaryAuth, userCredential, newUid, error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!formData.roleId)
                        return [2 /*return*/, alert("Wybierz rolę!")];
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 8, 9, 10]);
                    if (!editingUser) return [3 /*break*/, 3];
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "users", editingUser.uid), {
                            firstName: formData.firstName,
                            lastName: formData.lastName,
                            roleId: formData.roleId,
                            assignedSites: formData.assignedSites,
                            permissionOverrides: formData.permissionOverrides
                        })];
                case 2:
                    _a.sent();
                    alert("Zaktualizowano profil!");
                    return [3 /*break*/, 7];
                case 3:
                    if (!formData.password || formData.password.length < 6) {
                        setIsSubmitting(false);
                        return [2 /*return*/, alert("Hasło musi mieć min. 6 znaków.")];
                    }
                    firebaseConfig = (0, auth_1.getAuth)().app.options;
                    secondaryApp = (0, app_1.initializeApp)(firebaseConfig, "SecondaryApp");
                    secondaryAuth = (0, auth_1.getAuth)(secondaryApp);
                    return [4 /*yield*/, (0, auth_1.createUserWithEmailAndPassword)(secondaryAuth, formData.email, formData.password)];
                case 4:
                    userCredential = _a.sent();
                    newUid = userCredential.user.uid;
                    return [4 /*yield*/, (0, auth_1.signOut)(secondaryAuth)];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "users", newUid), {
                            firstName: formData.firstName,
                            lastName: formData.lastName,
                            email: formData.email,
                            roleId: formData.roleId,
                            assignedSites: formData.assignedSites,
                            permissionOverrides: formData.permissionOverrides,
                            isActive: true,
                            requiresPasswordChange: true, // <-- DODANA FLAGA
                            createdAt: new Date().toISOString()
                        })];
                case 6:
                    _a.sent();
                    alert("Pracownik został pomyślnie utworzony!");
                    _a.label = 7;
                case 7:
                    setIsModalOpen(false);
                    fetchData();
                    return [3 /*break*/, 10];
                case 8:
                    error_3 = _a.sent();
                    console.error("Błąd zapisu usera:", error_3);
                    alert("Błąd: " + error_3.message);
                    return [3 /*break*/, 10];
                case 9:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    var isAllSitesSelected = formData.assignedSites.includes("ALL");
    var availableSitesToSelect = sites.filter(function (s) {
        return !formData.assignedSites.includes(s.id) &&
            (s.name.toLowerCase().includes(siteSearch.toLowerCase()) || s.id.toLowerCase().includes(siteSearch.toLowerCase()));
    });
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Pracownicy i Uprawnienia</h1>
                    <p className="text-slate-500 text-sm mt-1">Zarządzaj dostępem pracowników do systemu</p>
                </div>
                <button onClick={function () { return openModal(); }} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition">
                    + Dodaj Pracownika
                </button>
            </div>

            {loading ? (<div className="p-10 text-center">Ładowanie pracowników...</div>) : (<div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="p-4 font-semibold text-slate-700">Imię i Nazwisko</th>
                                <th className="p-4 font-semibold text-slate-700">Email</th>
                                <th className="p-4 font-semibold text-slate-700">Rola</th>
                                <th className="p-4 font-semibold text-slate-700">Dostęp do Budów</th>
                                <th className="p-4 font-semibold text-slate-700 text-center">Wyjątki</th>
                                <th className="p-4 font-semibold text-slate-700 text-right">Akcje</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map(function (u) {
                var _a, _b, _c;
                var roleName = ((_a = roles.find(function (r) { return r.id === u.roleId; })) === null || _a === void 0 ? void 0 : _a.name) || u.roleId;
                var exceptionsCount = Object.keys(u.permissionOverrides || {}).length;
                var sitesListText = ((_b = u.assignedSites) === null || _b === void 0 ? void 0 : _b.includes("ALL"))
                    ? <span className="font-bold text-blue-600">Wszystkie budowy</span>
                    : ((_c = u.assignedSites) === null || _c === void 0 ? void 0 : _c.length) > 0
                        ? u.assignedSites.map(function (id) { var _a; return ((_a = sites.find(function (s) { return s.id === id; })) === null || _a === void 0 ? void 0 : _a.name) || id; }).join(", ")
                        : <span className="text-slate-400">Brak</span>;
                return (<tr key={u.uid} className="border-b border-slate-100 hover:bg-slate-50 transition">
                                        <td className="p-4 font-medium text-slate-800">{u.firstName} {u.lastName}</td>
                                        <td className="p-4 text-slate-500">{u.email}</td>
                                        <td className="p-4 text-blue-700 font-medium">{roleName}</td>
                                        <td className="p-4 text-slate-700 text-sm max-w-xs truncate" title={typeof sitesListText === 'string' ? sitesListText : ""}>
                                            {sitesListText}
                                        </td>
                                        <td className="p-4 text-center">
                                            {exceptionsCount > 0 ? (<span className="bg-orange-100 text-orange-700 px-2 py-1 rounded text-xs font-bold" title="Użytkownik posiada specjalne nadpisania uprawnień">
                                                    {exceptionsCount} wyjątków
                                                </span>) : (<span className="text-slate-400 text-xs">Brak</span>)}
                                        </td>
                                        <td className="p-4 text-right space-x-2.5">
                                            <button onClick={function () { return openModal(u); }} className="text-blue-600 hover:underline text-sm font-medium">Edytuj</button>
                                            <span className="text-slate-300">|</span>
                                            <button onClick={function () { return handleDeleteUser(u.uid, "".concat(u.firstName, " ").concat(u.lastName)); }} className="text-red-600 hover:underline text-sm font-medium">Usuń</button>
                                        </td>
                                    </tr>);
            })}
                        </tbody>
                    </table>
                </div>)}

            {/* Modal */}
            {isModalOpen && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h2 className="text-xl font-bold text-slate-800">
                                {editingUser ? "Edycja: ".concat(editingUser.firstName) : "Nowy Pracownik"}
                            </h2>
                            <button onClick={function () { return setIsModalOpen(false); }} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
                        </div>

                        <form onSubmit={handleSaveUser} className="p-6 overflow-y-auto flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                                {/* Lewa kolumna: Dane podstawowe i Budowy */}
                                <div className="space-y-5">
                                    <h3 className="font-semibold text-slate-800 border-b pb-2">Dane konta</h3>
                                    <div className="flex gap-4">
                                        <div className="flex-1">
                                            <label className="block text-sm font-medium text-slate-700 mb-1">Imię</label>
                                            <input type="text" required value={formData.firstName} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { firstName: e.target.value })); }} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"/>
                                        </div>
                                        <div className="flex-1">
                                            <label className="block text-sm font-medium text-slate-700 mb-1">Nazwisko</label>
                                            <input type="text" required value={formData.lastName} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { lastName: e.target.value })); }} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"/>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
                                        <input type="email" required disabled={!!editingUser} value={formData.email} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { email: e.target.value })); }} className="w-full p-2 border rounded-lg outline-none disabled:bg-slate-100 focus:ring-2 focus:ring-blue-500"/>
                                    </div>
                                    {!editingUser && (<div>
                                            <label className="block text-sm font-medium text-slate-700 mb-1">Hasło startowe</label>
                                            <input type="password" required value={formData.password} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { password: e.target.value })); }} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"/>
                                        </div>)}
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Przypisana Rola w Systemie</label>
                                        <select required value={formData.roleId} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { roleId: e.target.value, permissionOverrides: {} })); }} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                                            <option value="" disabled>-- Wybierz rolę --</option>
                                            {roles.map(function (r) { return (<option key={r.id} value={r.id}>{r.name}</option>); })}
                                        </select>
                                    </div>

                                    {/* SEKCJA: Dostęp do Budów (NOWOCZESNA Z PILLS) */}
                                    <div className="mt-6">
                                        <label className="block text-sm font-semibold text-slate-800 mb-2 border-b pb-1">Dostęp do Budów</label>

                                        <label className={"flex items-center cursor-pointer p-3 border rounded-lg transition mb-4 ".concat(isAllSitesSelected ? 'bg-blue-50 border-blue-300' : 'bg-slate-50 border-slate-200 hover:bg-slate-100')}>
                                            <input type="checkbox" checked={isAllSitesSelected} onChange={function () { return handleSiteToggle("ALL"); }} className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500"/>
                                            <span className={"ml-3 text-sm ".concat(isAllSitesSelected ? 'font-bold text-blue-900' : 'font-medium text-slate-700')}>
                                                Pełny dostęp do wszystkich budów
                                            </span>
                                        </label>

                                        {!isAllSitesSelected && (<div className="bg-slate-50 border border-slate-200 p-4 rounded-lg space-y-3">
                                                <div className="flex flex-wrap gap-2">
                                                    {formData.assignedSites.length === 0 ? (<span className="text-sm text-slate-500 italic">Nie przypisano jeszcze żadnej budowy.</span>) : (formData.assignedSites.map(function (siteId) {
                    var s = sites.find(function (x) { return x.id === siteId; });
                    return (<span key={siteId} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                                                                    {s ? s.name : siteId}
                                                                    <button type="button" onClick={function () { return handleSiteToggle(siteId); }} className="text-blue-500 hover:text-red-500 focus:outline-none">
                                                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                                                    </button>
                                                                </span>);
                }))}
                                                </div>

                                                <div className="pt-2">
                                                    <input type="text" placeholder="Wyszukaj i dodaj budowę..." value={siteSearch} onChange={function (e) { return setSiteSearch(e.target.value); }} className="w-full text-sm p-2.5 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none mb-2"/>
                                                    <div className="max-h-[140px] overflow-y-auto border border-slate-200 rounded-md bg-white shadow-inner">
                                                        {availableSitesToSelect.length === 0 ? (<div className="p-3 text-xs text-slate-500 text-center">Brak wyników.</div>) : (availableSitesToSelect.map(function (site) { return (<div key={site.id} onClick={function () { handleSiteToggle(site.id); setSiteSearch(""); }} className="p-2.5 text-sm text-slate-700 hover:bg-blue-50 cursor-pointer border-b border-slate-50 last:border-0 flex justify-between items-center transition">
                                                                    <span className="font-medium">{site.name}</span>
                                                                    <span className="text-blue-600 font-bold bg-blue-100 px-2 rounded hover:bg-blue-200">+ Dodaj</span>
                                                                </div>); }))}
                                                    </div>
                                                </div>
                                            </div>)}
                                    </div>
                                </div>

                                {/* Prawa kolumna: Uprawnienia i Wyjątki */}
                                <div className="space-y-5">
                                    <h3 className="font-semibold text-slate-800 border-b pb-2">Modyfikacja Uprawnień (Wyjątki)</h3>
                                    {!selectedRole ? (<div className="bg-slate-50 p-4 rounded-lg text-sm text-slate-500 text-center">
                                            Wybierz rolę pracownika po lewej stronie, aby wyświetlić siatkę uprawnień.
                                        </div>) : (<div className="space-y-2 max-h-[550px] overflow-y-auto pr-2">
                                            {Object.entries(permissions_1.ALL_PERMISSIONS).map(function (_a) {
                    var key = _a[0], label = _a[1];
                    var isDefault = getRoleDefault(key);
                    var hasOverride = formData.permissionOverrides[key] !== undefined;
                    var currentActive = hasOverride ? formData.permissionOverrides[key] : isDefault;
                    return (<label key={key} className={"flex items-start p-3 border rounded-lg cursor-pointer transition ".concat(currentActive ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-75', " ").concat(hasOverride ? '!border-orange-300 !bg-orange-50' : '')}>
                                                        <input type="checkbox" checked={currentActive} onChange={function () { return handlePermissionToggle(key); }} className="w-5 h-5 mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"/>
                                                        <div className="ml-3 flex-1">
                                                            <div className={"text-sm font-medium ".concat(currentActive ? 'text-slate-800' : 'text-slate-500 line-through')}>{label}</div>
                                                            <div className="text-xs mt-1">
                                                                {hasOverride ? (<span className="text-orange-600 font-bold px-1.5 py-0.5 bg-orange-100 rounded">
                                                                        Wyjątek wprowadzony ręcznie
                                                                    </span>) : (<span className="text-slate-400">
                                                                        Zgodnie z rolą: {isDefault ? 'TAK' : 'NIE'}
                                                                    </span>)}
                                                            </div>
                                                        </div>
                                                    </label>);
                })}
                                        </div>)}
                                </div>
                            </div>

                            <div className="border-t border-slate-100 pt-4 flex justify-end gap-3">
                                <button type="button" onClick={function () { return setIsModalOpen(false); }} className="px-5 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg">Anuluj</button>
                                <button type="submit" disabled={isSubmitting} className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-2">
                                    {isSubmitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                                    {isSubmitting ? "Zapisywanie..." : "Zapisz pracownika"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}
        </div>);
}
