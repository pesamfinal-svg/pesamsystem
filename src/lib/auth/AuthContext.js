// src/lib/auth/AuthContext.tsx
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
exports.AuthProvider = AuthProvider;
exports.useAuth = useAuth;
var react_1 = require("react");
var auth_1 = require("firebase/auth");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext = (0, react_1.createContext)(null);
function AuthProvider(_a) {
    var _this = this;
    var children = _a.children;
    var _b = (0, react_1.useState)(null), user = _b[0], setUser = _b[1];
    var _c = (0, react_1.useState)(null), firebaseUser = _c[0], setFirebaseUser = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    (0, react_1.useEffect)(function () {
        var unsubscribe = (0, auth_1.onAuthStateChanged)(config_1.auth, function (fbUser) { return __awaiter(_this, void 0, void 0, function () {
            var userDoc, userData, fetchedRoleName, fetchedRolePermissions, roleDoc, rawPerms, error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        setLoading(true);
                        if (!fbUser) return [3 /*break*/, 9];
                        setFirebaseUser(fbUser);
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 7, , 8]);
                        return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "users", fbUser.uid))];
                    case 2:
                        userDoc = _a.sent();
                        if (!userDoc.exists()) return [3 /*break*/, 5];
                        userData = userDoc.data();
                        fetchedRoleName = "Brak roli";
                        fetchedRolePermissions = {};
                        if (!userData.roleId) return [3 /*break*/, 4];
                        return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "roles", userData.roleId))];
                    case 3:
                        roleDoc = _a.sent();
                        if (roleDoc.exists()) {
                            fetchedRoleName = roleDoc.data().name || "Bez nazwy";
                            rawPerms = roleDoc.data().permissions || {};
                            // Auto-migracja kluczy WZ dla ról posiadających stare uprawnienia
                            if (rawPerms.workersAddToSite && rawPerms.wzCreateDelivery === undefined) {
                                rawPerms.wzCreateDelivery = true;
                            }
                            if ((rawPerms.workersAddToSite || rawPerms.acceptReturns) && rawPerms.wzApproveDelivery === undefined) {
                                rawPerms.wzApproveDelivery = true;
                            }
                            if ((rawPerms.manageRoles || fetchedRoleName.toLowerCase().includes('admin') || userData.roleId === 'admin') && rawPerms.useChatAI === undefined) {
                                rawPerms.useChatAI = true;
                            }
                            fetchedRolePermissions = rawPerms;
                        }
                        _a.label = 4;
                    case 4:
                        // 3. Złóż to w jeden obiekt użytkownika PESAM
                        setUser(__assign({ uid: fbUser.uid, email: fbUser.email, roleName: fetchedRoleName, rolePermissions: fetchedRolePermissions, permissionOverrides: userData.permissionOverrides || {} }, userData));
                        return [3 /*break*/, 6];
                    case 5:
                        setUser(null);
                        _a.label = 6;
                    case 6: return [3 /*break*/, 8];
                    case 7:
                        error_1 = _a.sent();
                        console.error("Błąd pobierania profilu:", error_1);
                        setUser(null);
                        return [3 /*break*/, 8];
                    case 8: return [3 /*break*/, 10];
                    case 9:
                        setFirebaseUser(null);
                        setUser(null);
                        _a.label = 10;
                    case 10:
                        setLoading(false);
                        return [2 /*return*/];
                }
            });
        }); });
        return unsubscribe;
    }, []);
    var signIn = function (email, pass) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, auth_1.signInWithEmailAndPassword)(config_1.auth, email, pass)];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    var signOut = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, auth_1.signOut)(config_1.auth)];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    return (<AuthContext.Provider value={{ user: user, firebaseUser: firebaseUser, loading: loading, signIn: signIn, signOut: signOut }}>
            {children}
        </AuthContext.Provider>);
}
function useAuth() {
    var context = (0, react_1.useContext)(AuthContext);
    if (!context)
        throw new Error("useAuth must be used within an AuthProvider");
    return context;
}
