// src/app/(dashboard)/dashboard/admin/roles/page.tsx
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
exports.default = RolesManagementPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var permissions_1 = require("@/lib/auth/permissions");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
function RolesManagementPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), roles = _a[0], setRoles = _a[1];
    var _b = (0, react_1.useState)(true), loading = _b[0], setLoading = _b[1];
    // Stan modala formularza
    var _c = (0, react_1.useState)(false), isModalOpen = _c[0], setIsModalOpen = _c[1];
    var _d = (0, react_1.useState)(null), editingRole = _d[0], setEditingRole = _d[1];
    // Pola formularza
    var _e = (0, react_1.useState)({
        name: "",
        description: "",
        permissions: {}
    }), formData = _e[0], setFormData = _e[1];
    // Zabezpieczenie trasy: Wpuszcza tylko tych, co mają uprawnienie 'manageRoles'
    // Znika na stałe sztywne sprawdzanie słowa "admin"!
    (0, react_1.useEffect)(function () {
        if (user && !(0, permissions_1.hasPermission)("manageRoles", user.rolePermissions, user.permissionOverrides)) {
            alert("Brak uprawnień. Tylko osoby z uprawnieniem 'Zarządzanie rolami' mogą przeglądać tę stronę.");
            router.push("/dashboard");
        }
    }, [user, router]);
    // Pobieranie ról z Firestore
    var fetchRoles = function () { return __awaiter(_this, void 0, void 0, function () {
        var querySnapshot, rolesData, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "roles"))];
                case 2:
                    querySnapshot = _a.sent();
                    rolesData = querySnapshot.docs.map(function (doc) { return (__assign({ id: doc.id }, doc.data())); });
                    setRoles(rolesData);
                    return [3 /*break*/, 5];
                case 3:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania ról:", error_1);
                    alert("Nie udało się pobrać ról.");
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        fetchRoles();
    }, []);
    // Otwieranie modala (dodawanie lub edycja)
    var openModal = function (role) {
        if (role) {
            setEditingRole(role);
            setFormData({
                name: role.name,
                description: role.description,
                permissions: role.permissions || {}
            });
        }
        else {
            setEditingRole(null);
            setFormData({ name: "", description: "", permissions: {} });
        }
        setIsModalOpen(true);
    };
    // Zaznaczanie/odznaczanie uprawnień w formularzu
    var togglePermission = function (permId) {
        setFormData(function (prev) {
            var _a;
            return (__assign(__assign({}, prev), { permissions: __assign(__assign({}, prev.permissions), (_a = {}, _a[permId] = !prev.permissions[permId], _a)) }));
        });
    };
    // Zapisywanie roli do bazy Firestore
    var handleSaveRole = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var roleRef, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    roleRef = editingRole ? (0, firestore_1.doc)(config_1.db, "roles", editingRole.id) : (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "roles"));
                    return [4 /*yield*/, (0, firestore_1.setDoc)(roleRef, {
                            name: formData.name,
                            description: formData.description,
                            permissions: formData.permissions
                        })];
                case 2:
                    _a.sent();
                    setIsModalOpen(false);
                    fetchRoles(); // Odświeżenie listy po zapisie
                    return [3 /*break*/, 4];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd zapisu:", error_2);
                    alert("Nie udało się zapisać roli.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Usuwanie roli z potwierdzeniem
    var handleDeleteRole = function (roleId) { return __awaiter(_this, void 0, void 0, function () {
        var error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("Czy na pewno chcesz usunąć tę rolę? Pamiętaj, by upewnić się, czy jacyś pracownicy jej nie używają.")) return [3 /*break*/, 4];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "roles", roleId))];
                case 2:
                    _a.sent();
                    fetchRoles();
                    return [3 /*break*/, 4];
                case 3:
                    error_3 = _a.sent();
                    console.error("Błąd usuwania:", error_3);
                    alert("Nie udało się usunąć roli.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Zarządzanie Rolami</h1>
                    <p className="text-slate-500 text-sm mt-1">Twórz profile dostępu i decyduj, kto co widzi</p>
                </div>
                <button onClick={function () { return openModal(); }} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition shadow-sm">
                    + Dodaj nową rolę
                </button>
            </div>

            {/* Tabela ról */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? (<div className="p-10 text-center text-slate-500 flex flex-col items-center justify-center">
                        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-2"></div>
                        Ładowanie ról z bazy...
                    </div>) : (<table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="p-4 font-semibold text-slate-700">Nazwa Roli</th>
                                <th className="p-4 font-semibold text-slate-700">Opis (dla Ciebie)</th>
                                <th className="p-4 font-semibold text-slate-700 text-center">Aktywne uprawnienia</th>
                                <th className="p-4 font-semibold text-slate-700 text-right">Akcje</th>
                            </tr>
                        </thead>
                        <tbody>
                            {roles.length === 0 ? (<tr>
                                    <td colSpan={4} className="p-8 text-center text-slate-500">Brak zdefiniowanych ról. Utwórz np. rolę "Kierownik Budowy".</td>
                                </tr>) : (roles.map(function (role) {
                var activePermsCount = Object.values(role.permissions || {}).filter(Boolean).length;
                return (<tr key={role.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
                                            <td className="p-4 font-medium text-slate-800">{role.name}</td>
                                            <td className="p-4 text-slate-500">{role.description}</td>
                                            <td className="p-4 text-center">
                                                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-bold">
                                                    {activePermsCount}
                                                </span>
                                            </td>
                                            <td className="p-4 text-right space-x-2">
                                                <button onClick={function () { return openModal(role); }} className="text-blue-600 hover:text-blue-800 font-medium text-sm px-2">
                                                    Edytuj
                                                </button>
                                                <button onClick={function () { return handleDeleteRole(role.id); }} className="text-red-500 hover:text-red-700 font-medium text-sm px-2">
                                                    Usuń
                                                </button>
                                            </td>
                                        </tr>);
            }))}
                        </tbody>
                    </table>)}
            </div>

            {/* Modal - Dodawanie / Edycja Roli */}
            {isModalOpen && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h2 className="text-xl font-bold text-slate-800">
                                {editingRole ? "Edytuj rolę" : "Tworzenie nowej roli"}
                            </h2>
                            <button onClick={function () { return setIsModalOpen(false); }} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
                        </div>

                        <form onSubmit={handleSaveRole} className="p-6 overflow-y-auto flex-1">
                            <div className="space-y-4 mb-8">
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Nazwa roli (np. Magazynier)</label>
                                    <input type="text" required value={formData.name} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { name: e.target.value })); }} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 outline-none"/>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Krótki opis</label>
                                    <input type="text" value={formData.description} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { description: e.target.value })); }} placeholder="np. Zarządza całym magazynem, ale nie budowami" className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 outline-none"/>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-lg font-bold text-slate-800 mb-4 border-b pb-2">Uprawnienia dla tej roli</h3>
                                <p className="text-xs text-slate-500 mb-4">Zaznacz, do czego pracownicy przypisani do tej roli będą mieli dostęp.</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {Object.entries(permissions_1.ALL_PERMISSIONS).map(function (_a) {
                var key = _a[0], label = _a[1];
                return (<label key={key} className={"flex items-center p-3 border rounded-lg cursor-pointer transition ".concat(formData.permissions[key] ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200 hover:bg-slate-50')}>
                                            <input type="checkbox" className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 mr-3" checked={!!formData.permissions[key]} onChange={function () { return togglePermission(key); }}/>
                                            <span className={"text-sm ".concat(formData.permissions[key] ? 'font-semibold text-blue-900' : 'text-slate-700')}>
                                                {label}
                                            </span>
                                        </label>);
            })}
                                </div>
                            </div>

                            <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={function () { return setIsModalOpen(false); }} className="px-5 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition">Anuluj</button>
                                <button type="submit" className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition shadow-sm">Zapisz rolę</button>
                            </div>
                        </form>
                    </div>
                </div>)}
        </div>);
}
