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
exports.default = SettingsPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var navigation_1 = require("next/navigation");
function SettingsPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)({
        orderEmailRecipients: [],
        clsDirectorEmail: "",
        clsBossEmail: "",
        closeoutEmailRecipients: [],
        closeoutDirectorEmail: "",
        closeoutBossEmail: "",
        closeoutAdditionalEmails: [],
        notifyDirectorOnInitiate: false,
        isCloseoutSandboxMode: true, // Domyślnie włączony dla bezpieczeństwa testów
        residualAlertRecipients: [],
        capacityAlertRecipients: [],
        noProtocolEmailRecipients: [],
        noProtocolBypassCode: "jebacto"
    }), settings = _a[0], setSettings = _a[1];
    var _b = (0, react_1.useState)(""), newEmail = _b[0], setNewEmail = _b[1];
    var _c = (0, react_1.useState)(""), newCloseoutEmail = _c[0], setNewCloseoutEmail = _c[1];
    var _d = (0, react_1.useState)(""), newCloseoutAdditionalEmail = _d[0], setNewCloseoutAdditionalEmail = _d[1];
    var _e = (0, react_1.useState)(""), newResidualAlertEmail = _e[0], setNewResidualAlertEmail = _e[1];
    var _f = (0, react_1.useState)(""), newCapacityAlertEmail = _f[0], setNewCapacityAlertEmail = _f[1];
    var _g = (0, react_1.useState)(""), newNoProtocolEmail = _g[0], setNewNoProtocolEmail = _g[1];
    var _h = (0, react_1.useState)(true), loading = _h[0], setLoading = _h[1];
    var _j = (0, react_1.useState)(false), saving = _j[0], setSaving = _j[1];
    var canManageSettings = user ? (0, permissions_1.hasPermission)("manageSettings", user.rolePermissions, user.permissionOverrides) : false;
    (0, react_1.useEffect)(function () {
        if (user && !canManageSettings) {
            alert("Brak uprawnień do edycji ustawień systemu.");
            router.push("/dashboard");
        }
    }, [user, canManageSettings, router]);
    (0, react_1.useEffect)(function () {
        var fetchSettings = function () { return __awaiter(_this, void 0, void 0, function () {
            var docSnap, data, e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setLoading(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, 4, 5]);
                        return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "system"))];
                    case 2:
                        docSnap = _a.sent();
                        if (docSnap.exists()) {
                            data = docSnap.data();
                            setSettings({
                                orderEmailRecipients: data.orderEmailRecipients || [],
                                clsDirectorEmail: data.clsDirectorEmail || "",
                                clsBossEmail: data.clsBossEmail || "",
                                closeoutEmailRecipients: data.closeoutEmailRecipients || [],
                                closeoutDirectorEmail: data.closeoutDirectorEmail || "",
                                closeoutBossEmail: data.closeoutBossEmail || "",
                                closeoutAdditionalEmails: data.closeoutAdditionalEmails || [],
                                notifyDirectorOnInitiate: data.notifyDirectorOnInitiate || false,
                                isCloseoutSandboxMode: data.isCloseoutSandboxMode !== undefined ? data.isCloseoutSandboxMode : true,
                                residualAlertRecipients: data.residualAlertRecipients || [],
                                capacityAlertRecipients: data.capacityAlertRecipients || [],
                                noProtocolEmailRecipients: data.noProtocolEmailRecipients || [],
                                noProtocolBypassCode: data.noProtocolBypassCode || "jebacto"
                            });
                        }
                        return [3 /*break*/, 5];
                    case 3:
                        e_1 = _a.sent();
                        console.error("Błąd pobierania ustawień:", e_1);
                        return [3 /*break*/, 5];
                    case 4:
                        setLoading(false);
                        return [7 /*endfinally*/];
                    case 5: return [2 /*return*/];
                }
            });
        }); };
        if (user && canManageSettings)
            fetchSettings();
    }, [user, canManageSettings]);
    var handleAddEmail = function (e) {
        e.preventDefault();
        var email = newEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if (settings.orderEmailRecipients.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { orderEmailRecipients: __spreadArray(__spreadArray([], prev.orderEmailRecipients, true), [email], false) })); });
        setNewEmail("");
    };
    var handleAddCloseoutEmail = function (e) {
        e.preventDefault();
        var email = newCloseoutEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if (settings.closeoutEmailRecipients.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { closeoutEmailRecipients: __spreadArray(__spreadArray([], prev.closeoutEmailRecipients, true), [email], false) })); });
        setNewCloseoutEmail("");
    };
    var handleRemoveEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { orderEmailRecipients: prev.orderEmailRecipients.filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleRemoveCloseoutEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { closeoutEmailRecipients: prev.closeoutEmailRecipients.filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleAddCloseoutAdditionalEmail = function (e) {
        var _a;
        e.preventDefault();
        var email = newCloseoutAdditionalEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if ((_a = settings.closeoutAdditionalEmails) === null || _a === void 0 ? void 0 : _a.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { closeoutAdditionalEmails: __spreadArray(__spreadArray([], (prev.closeoutAdditionalEmails || []), true), [email], false) })); });
        setNewCloseoutAdditionalEmail("");
    };
    var handleRemoveCloseoutAdditionalEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { closeoutAdditionalEmails: (prev.closeoutAdditionalEmails || []).filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleAddResidualAlertEmail = function (e) {
        var _a;
        e.preventDefault();
        var email = newResidualAlertEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if ((_a = settings.residualAlertRecipients) === null || _a === void 0 ? void 0 : _a.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { residualAlertRecipients: __spreadArray(__spreadArray([], (prev.residualAlertRecipients || []), true), [email], false) })); });
        setNewResidualAlertEmail("");
    };
    var handleRemoveResidualAlertEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { residualAlertRecipients: (prev.residualAlertRecipients || []).filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleAddCapacityAlertEmail = function (e) {
        var _a;
        e.preventDefault();
        var email = newCapacityAlertEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if ((_a = settings.capacityAlertRecipients) === null || _a === void 0 ? void 0 : _a.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { capacityAlertRecipients: __spreadArray(__spreadArray([], (prev.capacityAlertRecipients || []), true), [email], false) })); });
        setNewCapacityAlertEmail("");
    };
    var handleRemoveCapacityAlertEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { capacityAlertRecipients: (prev.capacityAlertRecipients || []).filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleAddNoProtocolEmail = function (e) {
        var _a;
        e.preventDefault();
        var email = newNoProtocolEmail.trim().toLowerCase();
        if (!email)
            return;
        var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email))
            return alert("Wprowadź poprawny adres e-mail!");
        if ((_a = settings.noProtocolEmailRecipients) === null || _a === void 0 ? void 0 : _a.includes(email))
            return alert("Ten e-mail jest już na liście!");
        setSettings(function (prev) { return (__assign(__assign({}, prev), { noProtocolEmailRecipients: __spreadArray(__spreadArray([], (prev.noProtocolEmailRecipients || []), true), [email], false) })); });
        setNewNoProtocolEmail("");
    };
    var handleRemoveNoProtocolEmail = function (emailToRemove) {
        setSettings(function (prev) { return (__assign(__assign({}, prev), { noProtocolEmailRecipients: (prev.noProtocolEmailRecipients || []).filter(function (email) { return email !== emailToRemove; }) })); });
    };
    var handleSaveSettings = function () { return __awaiter(_this, void 0, void 0, function () {
        var e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setSaving(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "system"), settings)];
                case 2:
                    _a.sent();
                    alert("✅ Ustawienia systemu zostały pomyślnie zapisane w bazie!");
                    return [3 /*break*/, 5];
                case 3:
                    e_2 = _a.sent();
                    alert("Błąd zapisu: " + e_2.message);
                    return [3 /*break*/, 5];
                case 4:
                    setSaving(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    if (!canManageSettings)
        return null;
    if (loading)
        return <div className="p-10 text-center animate-pulse text-slate-500 italic">Wczytywanie konfiguracji systemu...</div>;
    return (<div className="p-6 md:p-10 max-w-3xl mx-auto space-y-8 animate-fade-in">
            <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="p-6 bg-slate-900 text-white flex items-center gap-4">
                    <span className="text-3xl">⚙️</span>
                    <div>
                        <h1 className="text-2xl font-black tracking-tight uppercase italic">Ustawienia Globalne Systemu PESAM</h1>
                        <p className="text-xs text-slate-400 mt-1">Konfiguracja skrzynek e-mail dla zamówień sklepowych oraz powiadomień sądowych CLS.</p>
                    </div>
                </div>

                <div className="p-8 space-y-8">
                    {/* SEKCJA 1: SKLEP */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider border-b pb-2">🛒 Lista adresatów zamówień ze Sklepu (WZ)</h3>
                        <form onSubmit={handleAddEmail} className="flex gap-3">
                            <input type="text" placeholder="np. ksiegowa@pesam.pl" value={newEmail} onChange={function (e) { return setNewEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-blue-500 font-bold bg-slate-50"/>
                            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs px-6 rounded-xl shadow-md transition">+ Dodaj do listy</button>
                        </form>
                        <div className="flex flex-wrap gap-2 pt-2">
                            {settings.orderEmailRecipients.map(function (email) { return (<span key={email} className="bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                    {email}
                                    <button type="button" onClick={function () { return handleRemoveEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black">&times;</button>
                                </span>); })}
                        </div>
                    </div>

                    {/* SEKCJA ROZLICZEŃ BUDÓW */}
                    <div className="space-y-6 pt-6 border-t">
                        <div className="border-b pb-2 flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                <span>🏁</span> Raporty Zamknięcia i Rozliczenia Budów
                            </h3>
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">
                                Obieg Zarządu i Dyrekcji
                            </span>
                        </div>

                        {/* OSOBY UPRAWNIONE DO ZAMKNIĘCIA: DYREKTOR I PREZES */}
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wide flex items-center gap-2">
                                <span>👤</span> Uprawnieni do zamykania budów (Dyrektor / Prezes)
                            </h4>
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                                Na te adresy system prześle raport ubytków oraz <b>wezwanie z prośbą o zalogowanie się na swoje konto PESAM</b> w celu ostatecznej autoryzacji i zamknięcia budowy w zakładce <i>Zatwierdzanie Zamknięć</i>.
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                                        Adres E-mail Dyrektora (ds. Realizacji)
                                    </label>
                                    <input type="email" placeholder="np. dyrektor@pesam.pl" value={settings.closeoutDirectorEmail || ""} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { closeoutDirectorEmail: e.target.value })); }} className="w-full p-3 border-2 rounded-xl text-sm font-bold bg-white outline-none focus:border-blue-500 shadow-sm"/>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                                        Adres E-mail Prezesa Zarządu / Szefa
                                    </label>
                                    <input type="email" placeholder="np. prezes@pesam.pl" value={settings.closeoutBossEmail || ""} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { closeoutBossEmail: e.target.value })); }} className="w-full p-3 border-2 rounded-xl text-sm font-bold bg-white outline-none focus:border-blue-500 shadow-sm"/>
                                </div>
                            </div>

                            <label className="flex items-center gap-3 cursor-pointer pt-2">
                                <input type="checkbox" checked={settings.notifyDirectorOnInitiate || false} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { notifyDirectorOnInitiate: e.target.checked })); }} className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"/>
                                <span className="text-xs font-bold text-slate-700">
                                    Wyślij e-mail informacyjny do Dyrekcji/Prezesa już przy <b>zainicjowaniu audytu</b> przez magazyniera (zanim kierownik podpisze)
                                </span>
                            </label>
                        </div>

                        {/* DODATKOWI ODBIORCY RAPORTU KOŃCOWEGO (NP. CONTROLLING / KSIĘGOWOŚĆ) */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wide">
                                📋 Dodatkowi odbiorcy raportu rozliczenia (np. Controlling / Księgowość)
                            </h4>
                            <p className="text-[11px] text-slate-500">
                                Osoby z tej listy otrzymają kopię oficjalnego raportu finansowego po zamknięciu budowy.
                            </p>
                            <form onSubmit={handleAddCloseoutAdditionalEmail} className="flex gap-3">
                                <input type="text" placeholder="np. ksiegowosc@pesam.pl lub controlling@pesam.pl" value={newCloseoutAdditionalEmail} onChange={function (e) { return setNewCloseoutAdditionalEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-blue-500 font-bold bg-slate-50"/>
                                <button type="submit" className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs px-6 rounded-xl shadow-md transition">
                                    + Dodaj do raportów
                                </button>
                            </form>
                            <div className="flex flex-wrap gap-2 pt-1">
                                {(settings.closeoutAdditionalEmails || []).map(function (email) { return (<span key={email} className="bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                        {email}
                                        <button type="button" onClick={function () { return handleRemoveCloseoutAdditionalEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black">&times;</button>
                                    </span>); })}
                                {(!settings.closeoutAdditionalEmails || settings.closeoutAdditionalEmails.length === 0) && (<p className="text-xs text-slate-400 italic">Brak dodatkowych odbiorców raportu.</p>)}
                            </div>
                        </div>

                        {/* PRZEŁĄCZNIK TRYBU TESTOWEGO (SANDBOX) */}
                        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 space-y-3 shadow-sm">
                            <label className="flex items-center gap-3 cursor-pointer">
                                <input type="checkbox" checked={settings.isCloseoutSandboxMode} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { isCloseoutSandboxMode: e.target.checked })); }} className="w-5 h-5 text-orange-600 rounded border-orange-300 focus:ring-orange-500 cursor-pointer"/>
                                <span className="text-xs font-black text-orange-950 uppercase tracking-wide">
                                    🧪 Włącz Tryb Testowy (Sandbox) dla Rozliczeń Budów
                                </span>
                            </label>
                            <p className="text-[11px] text-orange-800 leading-relaxed">
                                <b>Aktywny tryb testowy:</b> Wszystkie maile i powiadomienia kierowane do Kierowników, Dyrekcji i Prezesa będą bezpiecznie przekierowywane na poniższą listę e-maili testowych. Wyłącz przed oddaniem na produkcję.
                            </p>
                        </div>

                        <p className="text-xs text-slate-500 pt-1">Adresy e-mail do testów (Sandbox):</p>
                        <form onSubmit={handleAddCloseoutEmail} className="flex gap-3">
                            <input type="text" placeholder="np. moj-testowy-email@pesam.pl" value={newCloseoutEmail} onChange={function (e) { return setNewCloseoutEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-blue-500 font-bold bg-slate-50"/>
                            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs px-6 rounded-xl shadow-md transition">+ Dodaj do listy testowej</button>
                        </form>
                        <div className="flex flex-wrap gap-2 pt-1">
                            {settings.closeoutEmailRecipients.map(function (email) { return (<span key={email} className="bg-orange-50 text-orange-900 border border-orange-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                    {email}
                                    <button type="button" onClick={function () { return handleRemoveCloseoutEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black">&times;</button>
                                </span>); })}
                        </div>
                    </div>

                    {/* NOWOŚĆ: SEKCJA POWIADOMIEŃ O NARUSZENIACH REGUŁ ZWROTÓW (AI RESZTKI) */}
                    <div className="space-y-4 pt-6 border-t">
                        <div className="border-b pb-2 flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                <span>🚨</span> Powiadomienia o naruszeniach reguł zwrotu (AI Resztki)
                            </h3>
                            <span className="text-[10px] bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded-full">
                                Alert e-mail
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Adresy e-mail, na które system wyśle natychmiastowe powiadomienie, gdy kierowca w nagraniu lub zwrocie przekaże pozycje <b>łamiące reguły Szefa/Dyrekcji lub Magazynu</b> (np. otwarte worki powyżej 30 dni, odrzucone odpady, brak etykiet).
                        </p>
                        <form onSubmit={handleAddResidualAlertEmail} className="flex gap-3">
                            <input type="text" placeholder="np. szef@pesam.pl lub magazyn@pesam.pl" value={newResidualAlertEmail} onChange={function (e) { return setNewResidualAlertEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-red-500 font-bold bg-slate-50"/>
                            <button type="submit" className="bg-red-600 hover:bg-red-700 text-white font-black text-xs px-6 rounded-xl shadow-md transition">
                                + Dodaj do listy
                            </button>
                        </form>
                        <div className="flex flex-wrap gap-2 pt-2">
                            {(settings.residualAlertRecipients || []).map(function (email) { return (<span key={email} className="bg-red-50 text-red-800 border border-red-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                    {email}
                                    <button type="button" onClick={function () { return handleRemoveResidualAlertEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black">
                                        &times;
                                    </button>
                                </span>); })}
                            {(!settings.residualAlertRecipients || settings.residualAlertRecipients.length === 0) && (<p className="text-xs text-slate-400 italic">Brak zdefiniowanych odbiorców alertów o naruszeniach reguł.</p>)}
                        </div>
                    </div>

                    {/* NOWOŚĆ: SEKCJA POWIADOMIEŃ O ZAPEŁNIENIU STREF MAGAZYNOWYCH (JPP / PLAC / HALE) */}
                    <div className="space-y-4 pt-6 border-t">
                        <div className="border-b pb-2 flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                <span>📍</span> Powiadomienia o zapełnieniu stref magazynowych (JPP / Plac / Hale)
                            </h3>
                            <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                                Alert e-mail
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Adresy e-mail, na które system wyśle natychmiastowe ostrzeżenie, gdy którekolwiek <b>miejsce składowania (np. Plac Zewnętrzny, Magazyn Farb i Chemii)</b> osiągnie próg ostrzegawczy (np. 70%) lub próg krytyczny (np. 85%).
                        </p>
                        <form onSubmit={handleAddCapacityAlertEmail} className="flex gap-3">
                            <input type="text" placeholder="np. magazyn@pesam.pl lub kierownik@pesam.pl" value={newCapacityAlertEmail} onChange={function (e) { return setNewCapacityAlertEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-amber-500 font-bold bg-slate-50"/>
                            <button type="submit" className="bg-amber-600 hover:bg-amber-700 text-white font-black text-xs px-6 rounded-xl shadow-md transition">
                                + Dodaj do listy
                            </button>
                        </form>
                        <div className="flex flex-wrap gap-2 pt-2">
                            {(settings.capacityAlertRecipients || []).map(function (email) { return (<span key={email} className="bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                    {email}
                                    <button type="button" onClick={function () { return handleRemoveCapacityAlertEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black">
                                        &times;
                                    </button>
                                </span>); })}
                            {(!settings.capacityAlertRecipients || settings.capacityAlertRecipients.length === 0) && (<p className="text-xs text-slate-400 italic">Brak zdefiniowanych odbiorców alertów o zapełnieniu stref magazynowych.</p>)}
                        </div>
                    </div>

                    {/* NOWOŚĆ: SEKCJA POWIADOMIEŃ O ZWROTACH BEZ PROTOKOŁU I PRZERZUTACH SPRZĘTU (AI PLAC) */}
                    <div className="space-y-4 pt-6 border-t">
                        <div className="border-b pb-2 flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                <span>🎙️</span> Powiadomienia o Zwrotach Bez Protokołu i Przerzutach Sprzętu (AI Plac)
                            </h3>
                            <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-full">
                                Alert e-mail
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Adresy e-mail, na które system wyśle natychmiastowe szczegółowe powiadomienie, gdy na placu zostanie przyjęty zwrot <b>bez fizycznego protokołu z budowy</b>, z niepospinanymi materiałami lub w razie <b>wykrycia podejrzenia nieoficjalnego przerzutu sprzętu</b> między budowami.
                        </p>
                        <form onSubmit={handleAddNoProtocolEmail} className="flex gap-3">
                            <input type="text" placeholder="np. dyrektor@pesam.pl lub szef@pesam.pl" value={newNoProtocolEmail} onChange={function (e) { return setNewNoProtocolEmail(e.target.value); }} className="flex-1 p-3 border-2 rounded-xl text-sm outline-none focus:border-indigo-500 font-bold bg-slate-50"/>
                            <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs px-6 rounded-xl shadow-md transition cursor-pointer">
                                + Dodaj do listy
                            </button>
                        </form>
                        <div className="flex flex-wrap gap-2 pt-2">
                            {(settings.noProtocolEmailRecipients || []).map(function (email) { return (<span key={email} className="bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                                    {email}
                                    <button type="button" onClick={function () { return handleRemoveNoProtocolEmail(email); }} className="text-red-500 hover:text-red-700 text-sm font-black cursor-pointer">
                                        &times;
                                    </button>
                                </span>); })}
                            {(!settings.noProtocolEmailRecipients || settings.noProtocolEmailRecipients.length === 0) && (<p className="text-xs text-slate-400 italic">Brak zdefiniowanych odbiorców alertów o zwrotach bez protokołu.</p>)}
                        </div>

                        {/* KOD ZABEZPIECZAJĄCY (BYPASS) */}
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 mt-3">
                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                🔑 Kod zabezpieczający pomijający wysyłkę e-mail (Bypass Code)
                            </label>
                            <input type="text" value={settings.noProtocolBypassCode || "jebacto"} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { noProtocolBypassCode: e.target.value })); }} placeholder="np. jebacto" className="w-full sm:w-1/2 p-2.5 border-2 rounded-xl text-sm font-mono font-bold bg-white outline-none focus:border-indigo-500 text-indigo-900"/>
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                                Wpisanie tego hasła (np. <code>{settings.noProtocolBypassCode || "jebacto"}</code>) podczas rejestracji lub zatwierdzania zwrotu wstrzyma automatyczne wysłanie alertu e-mail na powyższe adresy (przydatne przy testach lub uzasadnionych wyjątkach).
                            </p>
                        </div>
                    </div>

                    {/* SEKCJA SĄD */}
                    <div className="space-y-4 pt-6 border-t">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider border-b pb-2">⚖️ Powiadomienia Sądowe CLS</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Adres e-mail Dyrektora (I Instancja)</label>
                                <input type="email" required placeholder="np. dyrektor@pesam.pl" value={settings.clsDirectorEmail} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { clsDirectorEmail: e.target.value })); }} className="w-full p-3 border-2 rounded-xl text-sm font-bold bg-slate-50 outline-none focus:border-purple-500"/>
                            </div>
                            <div>
                                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Adres e-mail Szefa (Ostateczny wyrok)</label>
                                <input type="email" required placeholder="np. szef@pesam.pl" value={settings.clsBossEmail} onChange={function (e) { return setSettings(__assign(__assign({}, settings), { clsBossEmail: e.target.value })); }} className="w-full p-3 border-2 rounded-xl text-sm font-bold bg-slate-50 outline-none focus:border-purple-500"/>
                            </div>
                        </div>
                    </div>

                    <div className="pt-6 border-t flex justify-end">
                        <button onClick={handleSaveSettings} disabled={saving} className="w-1/2 py-4 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl shadow-xl transition disabled:opacity-50 uppercase tracking-widest text-xs">
                            {saving ? "Zapisywanie..." : "Zapisz Ustawienia Systemu"}
                        </button>
                    </div>
                </div>
            </div>
        </div>);
}
