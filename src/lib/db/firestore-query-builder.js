"use strict";
// src/lib/db/firestore-query-builder.ts
// =============================================================================
// PESAM — Strateg Danych (Agent 0)
// Poprawka: filtry where() MUSZĄ być przed orderBy() w Firestore Admin SDK
// =============================================================================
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
exports.executeQueryPlan = executeQueryPlan;
var firestore_1 = require("firebase-admin/firestore");
var app_1 = require("firebase-admin/app");
// ─────────────────────────────────────────────────────────────────────────────
// Inicjalizacja Firebase Admin
// ─────────────────────────────────────────────────────────────────────────────
function getAdminDb() {
    var _a;
    if (!(0, app_1.getApps)().length) {
        (0, app_1.initializeApp)({
            credential: (0, app_1.cert)({
                projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
                clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
                privateKey: (_a = process.env.FIREBASE_ADMIN_PRIVATE_KEY) === null || _a === void 0 ? void 0 : _a.replace(/\\n/g, '\n'),
            }),
        });
    }
    return (0, firestore_1.getFirestore)();
}
// ─────────────────────────────────────────────────────────────────────────────
// HELPER — buduje zapytanie o naprawy z zachowaniem kolejności Firestore:
//   where() → where() → orderBy() → limit()
//
// ZASADA FIRESTORE:
//   1. Jeśli filtrujesz po polu X i sortujesz po polu Y (różne pola)
//      → potrzebujesz composite index w Firestore Console
//   2. Jeśli filtrujesz po polu X i sortujesz po tym samym polu X
//      → działa bez dodatkowego indexu
//   3. where() zawsze PRZED orderBy()
//
// DLATEGO: przy filtrze dateFrom/dateTo sortujemy po 'date' (to samo pole)
//          przy filtrze category + daty potrzebny composite index:
//          repairs: category ASC, date DESC
// ─────────────────────────────────────────────────────────────────────────────
function buildRepairQuery(db, vehicleIds, repairFilters, repairsLimit) {
    var CHUNK_SIZE = 30;
    var queries = [];
    var buildSingle = function (ids) {
        var q = db.collection('repairs');
        // 1. Filtry where() — ZAWSZE pierwsze
        if (ids && ids.length > 0) {
            q = q.where('vehicleId', 'in', ids);
        }
        if (repairFilters.category) {
            q = q.where('category', '==', repairFilters.category);
        }
        if (repairFilters.dateFrom) {
            q = q.where('date', '>=', repairFilters.dateFrom);
        }
        if (repairFilters.dateTo) {
            q = q.where('date', '<=', repairFilters.dateTo);
        }
        // 2. orderBy() — po filtrach
        // Jeśli filtrujemy po dacie, sortujemy po dacie (ten sam field — OK bez indexu)
        // Jeśli filtrujemy po category + dacie, potrzebny composite index w Firestore
        q = q.orderBy('date', 'desc');
        // 3. limit() — na końcu
        q = q.limit(repairsLimit);
        return q;
    };
    if (vehicleIds && vehicleIds.length > 0) {
        // Dzielimy na chunki po 30 (limit operatora 'in' w Firestore)
        for (var i = 0; i < vehicleIds.length; i += CHUNK_SIZE) {
            queries.push(buildSingle(vehicleIds.slice(i, i + CHUNK_SIZE)));
        }
    }
    else {
        queries.push(buildSingle(null));
    }
    return queries;
}
// ─────────────────────────────────────────────────────────────────────────────
// GŁÓWNA FUNKCJA
// ─────────────────────────────────────────────────────────────────────────────
function executeQueryPlan(plan) {
    return __awaiter(this, void 0, void 0, function () {
        var db, vehicles, repairs, summaryParts, fetchVehicles, vehicles1, vehicles2, _a, seen, _i, _b, v, targetIds, queries, snapshots, seen_1;
        var _this = this;
        var _c, _d, _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    db = getAdminDb();
                    vehicles = [];
                    repairs = [];
                    summaryParts = [];
                    if (!plan.needsVehicles) return [3 /*break*/, 5];
                    fetchVehicles = function (filters) { return __awaiter(_this, void 0, void 0, function () {
                        var vehicleQuery, snap, all;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    vehicleQuery = db.collection('vehicles');
                                    if (filters.registration) {
                                        vehicleQuery = vehicleQuery.where('registration', '==', filters.registration);
                                    }
                                    return [4 /*yield*/, vehicleQuery.get()];
                                case 1:
                                    snap = _a.sent();
                                    all = snap.docs.map(function (d) { return ({
                                        id: d.id,
                                        brand: d.data().brand || '',
                                        model: d.data().model || '',
                                        registration: d.data().registration || '',
                                        initialMileage: d.data().initialMileage || 0,
                                    }); });
                                    return [2 /*return*/, all.filter(function (v) {
                                            var brandOk = !filters.brand ||
                                                v.brand.toLowerCase().includes(filters.brand.toLowerCase());
                                            var modelOk = !filters.model ||
                                                v.model.toLowerCase().includes(filters.model.toLowerCase());
                                            return brandOk && modelOk;
                                        })];
                            }
                        });
                    }); };
                    return [4 /*yield*/, fetchVehicles(plan.vehicleFilters)];
                case 1:
                    vehicles1 = _g.sent();
                    if (!(((_c = plan.vehicleFilters2) === null || _c === void 0 ? void 0 : _c.brand) || ((_d = plan.vehicleFilters2) === null || _d === void 0 ? void 0 : _d.model) || ((_e = plan.vehicleFilters2) === null || _e === void 0 ? void 0 : _e.registration))) return [3 /*break*/, 3];
                    return [4 /*yield*/, fetchVehicles(plan.vehicleFilters2)];
                case 2:
                    _a = _g.sent();
                    return [3 /*break*/, 4];
                case 3:
                    _a = [];
                    _g.label = 4;
                case 4:
                    vehicles2 = _a;
                    seen = new Set();
                    for (_i = 0, _b = __spreadArray(__spreadArray([], vehicles1, true), vehicles2, true); _i < _b.length; _i++) {
                        v = _b[_i];
                        if (!seen.has(v.id)) {
                            seen.add(v.id);
                            vehicles.push(v);
                        }
                    }
                    summaryParts.push("pojazdy: ".concat(vehicles.length, " (v1: ").concat(vehicles1.length, ", v2: ").concat(vehicles2.length, ")"));
                    _g.label = 5;
                case 5:
                    if (!plan.needsRepairs) return [3 /*break*/, 7];
                    targetIds = ((_f = plan.repairFilters.vehicleIds) === null || _f === void 0 ? void 0 : _f.length)
                        ? plan.repairFilters.vehicleIds
                        : vehicles.length > 0
                            ? vehicles.map(function (v) { return v.id; })
                            : null;
                    queries = buildRepairQuery(db, targetIds, plan.repairFilters, plan.repairsLimit);
                    return [4 /*yield*/, Promise.all(queries.map(function (q) { return q.get(); }))];
                case 6:
                    snapshots = _g.sent();
                    seen_1 = new Set();
                    snapshots.forEach(function (snap) {
                        snap.docs.forEach(function (d) {
                            if (seen_1.has(d.id))
                                return;
                            seen_1.add(d.id);
                            var data = d.data();
                            repairs.push(__assign(__assign(__assign(__assign({ vehicleId: data.vehicleId || '', cost: Number(data.cost) || 0, date: data.date || '', category: data.category || '' }, (plan.repairFields.needsMileage && { mileage: data.mileage })), (plan.repairFields.needsComments && { comments: data.comments })), (plan.repairFields.needsLocation && { location: data.location })), (plan.repairFields.needsPartsList && { partsList: data.partsList })));
                        });
                    });
                    summaryParts.push("naprawy: ".concat(repairs.length, " (limit/chunk: ").concat(plan.repairsLimit, ")"));
                    _g.label = 7;
                case 7: return [2 /*return*/, {
                        vehicles: vehicles,
                        repairs: repairs,
                        fetchSummary: summaryParts.join(' | '),
                    }];
            }
        });
    });
}
