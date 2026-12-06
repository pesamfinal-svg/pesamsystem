"use client";
"use strict";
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
exports.default = LoginPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var auth_1 = require("firebase/auth");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
function LoginPage() {
    var authContext = (0, AuthContext_1.useAuth)();
    var router = (0, navigation_1.useRouter)();
    // Stany dla kroku logowania
    var _a = (0, react_1.useState)("LOGIN"), step = _a[0], setStep = _a[1];
    // Dane pierwszego kroku
    var _b = (0, react_1.useState)(""), email = _b[0], setEmail = _b[1];
    var _c = (0, react_1.useState)(""), password = _c[0], setPassword = _c[1];
    // Dane drugiego kroku (zmiana hasła)
    var _d = (0, react_1.useState)(""), newPassword = _d[0], setNewPassword = _d[1];
    var _e = (0, react_1.useState)(""), confirmPassword = _e[0], setConfirmPassword = _e[1];
    var _f = (0, react_1.useState)(false), isSubmitting = _f[0], setIsSubmitting = _f[1];
    if (!authContext)
        return null;
    var signIn = authContext.signIn;
    // KROK 1: Standardowe logowanie
    function handleLoginSubmit(e) {
        return __awaiter(this, void 0, void 0, function () {
            var auth, userDocRef, userSnap, userData, params, redirectParam, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        e.preventDefault();
                        setIsSubmitting(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 5, , 6]);
                        return [4 /*yield*/, signIn(email, password)];
                    case 2:
                        _a.sent();
                        auth = (0, auth_1.getAuth)();
                        if (!auth.currentUser) return [3 /*break*/, 4];
                        userDocRef = (0, firestore_1.doc)(config_1.db, "users", auth.currentUser.uid);
                        return [4 /*yield*/, (0, firestore_1.getDoc)(userDocRef)];
                    case 3:
                        userSnap = _a.sent();
                        if (userSnap.exists()) {
                            userData = userSnap.data();
                            // Jeśli użytkownik ma wymuszoną zmianę hasła - przechodzimy do kroku 2
                            if (userData.requiresPasswordChange) {
                                setStep("CHANGE_PASSWORD");
                                setIsSubmitting(false);
                                return [2 /*return*/]; // Przerywamy funkcję, nie puszczamy na dashboard
                            }
                        }
                        _a.label = 4;
                    case 4:
                        params = new URLSearchParams(window.location.search);
                        redirectParam = params.get("redirect");
                        window.location.href = redirectParam || "/dashboard"; // TWARDY REDIRECT DLA TRYBU OFFLINE
                        return [3 /*break*/, 6];
                    case 5:
                        err_1 = _a.sent();
                        console.error("Błąd podczas logowania:", err_1);
                        alert("Błąd logowania: " + (err_1.message || "Nieznany błąd"));
                        setIsSubmitting(false);
                        return [3 /*break*/, 6];
                    case 6: return [2 /*return*/];
                }
            });
        });
    }
    // KROK 2: Wymuszona zmiana hasła
    function handleChangePasswordSubmit(e) {
        return __awaiter(this, void 0, void 0, function () {
            var auth, userDocRef, params, redirectParam, err_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        e.preventDefault();
                        if (newPassword.length < 6) {
                            return [2 /*return*/, alert("Nowe hasło musi mieć co najmniej 6 znaków.")];
                        }
                        if (newPassword !== confirmPassword) {
                            return [2 /*return*/, alert("Hasła nie są identyczne.")];
                        }
                        setIsSubmitting(true);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 5, 6, 7]);
                        auth = (0, auth_1.getAuth)();
                        if (!auth.currentUser) return [3 /*break*/, 4];
                        // 1. Zmiana hasła w Firebase Auth
                        return [4 /*yield*/, (0, auth_1.updatePassword)(auth.currentUser, newPassword)];
                    case 2:
                        // 1. Zmiana hasła w Firebase Auth
                        _a.sent();
                        userDocRef = (0, firestore_1.doc)(config_1.db, "users", auth.currentUser.uid);
                        return [4 /*yield*/, (0, firestore_1.updateDoc)(userDocRef, {
                                requiresPasswordChange: false
                            })];
                    case 3:
                        _a.sent();
                        alert("Hasło zostało zmienione poprawnie!");
                        params = new URLSearchParams(window.location.search);
                        redirectParam = params.get("redirect");
                        window.location.href = redirectParam || "/dashboard"; // TWARDY REDIRECT DLA TRYBU OFFLINE
                        _a.label = 4;
                    case 4: return [3 /*break*/, 7];
                    case 5:
                        err_2 = _a.sent();
                        console.error("Błąd podczas zmiany hasła:", err_2);
                        alert("Błąd zmiany hasła: " + (err_2.message || "Nieznany błąd"));
                        return [3 /*break*/, 7];
                    case 6:
                        setIsSubmitting(false);
                        return [7 /*endfinally*/];
                    case 7: return [2 /*return*/];
                }
            });
        });
    }
    return (<div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
            {step === "LOGIN" ? (<form onSubmit={handleLoginSubmit} className="bg-white p-8 rounded-lg shadow-md w-full max-w-sm animate-fade-in">
                    <h2 className="text-2xl font-bold mb-6 text-center text-slate-800">Logowanie PESAM</h2>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-1 text-slate-700">Email</label>
                        <input type="email" className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none" value={email} onChange={function (e) { return setEmail(e.target.value); }} required/>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium mb-1 text-slate-700">Hasło</label>
                        <input type="password" className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none" value={password} onChange={function (e) { return setPassword(e.target.value); }} required/>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700 transition disabled:opacity-50 flex justify-center" disabled={isSubmitting}>
                        {isSubmitting ? "Logowanie..." : "Zaloguj się"}
                    </button>
                </form>) : (<form onSubmit={handleChangePasswordSubmit} className="bg-white p-8 rounded-lg shadow-md w-full max-w-sm animate-fade-in border-t-4 border-orange-500">
                    <h2 className="text-xl font-bold mb-2 text-center text-slate-800">Pierwsze logowanie</h2>
                    <p className="text-sm text-slate-500 text-center mb-6">
                        Dla bezpieczeństwa Twojego konta prosimy o ustawienie własnego hasła.
                    </p>

                    <div className="mb-4">
                        <label className="block text-sm font-medium mb-1 text-slate-700">Nowe hasło</label>
                        <input type="password" className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-orange-500 outline-none" value={newPassword} onChange={function (e) { return setNewPassword(e.target.value); }} minLength={6} required/>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium mb-1 text-slate-700">Powtórz nowe hasło</label>
                        <input type="password" className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-orange-500 outline-none" value={confirmPassword} onChange={function (e) { return setConfirmPassword(e.target.value); }} minLength={6} required/>
                    </div>

                    <button type="submit" className="w-full bg-orange-600 text-white p-2 rounded hover:bg-orange-700 transition disabled:opacity-50 flex justify-center" disabled={isSubmitting}>
                        {isSubmitting ? "Zapisywanie..." : "Zapisz i kontynuuj"}
                    </button>
                </form>)}
        </div>);
}
