"use strict";
// src/lib/ai/warehouse-tools.ts
// =============================================================================
// PESAM 2.0 — Deterministyczne Narzędzia Agregujące (TypeScript / Firestore)
// Zastępują zrzut 500 surowych dokumentów do promptu AI.
// Czas wykonania: ~10-50ms. Zero dławienia tokenów, zero wycieków poufnych danych.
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.WAREHOUSE_TOOL_DECLARATIONS = void 0;
exports.executeVehicleRepairsHistory = executeVehicleRepairsHistory;
exports.executeRepairsSummary = executeRepairsSummary;
exports.executeInventorySummary = executeInventorySummary;
exports.executeFleetOverview = executeFleetOverview;
exports.executeSitesOverview = executeSitesOverview;
exports.executeClaimsAndCloseoutsSummary = executeClaimsAndCloseoutsSummary;
exports.dispatchWarehouseTool = dispatchWarehouseTool;
var admin_1 = require("@/lib/firebase/admin");
var genai_1 = require("@google/genai");
// ─── DEKLARACJE NARZĘDZI DLA FUNCTION CALLING (GEMINI) ──────────────────────
exports.WAREHOUSE_TOOL_DECLARATIONS = [
    {
        name: 'getVehicleRepairsHistory',
        description: 'Zwraca szczegółową historię napraw i serwisów dla KONKRETNEGO pojazdu lub numeru rejestracyjnego (np. "RDE 04057", "rde04057", "04057", "Iveco"). Zwraca daty, koszty, kategorie, przebiegi i opisy wykonanych prac.',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                registration: {
                    type: genai_1.Type.STRING,
                    description: 'Numer rejestracyjny pojazdu (np. "RDE 04057", "RDE04057", "04057").'
                },
                brand: {
                    type: genai_1.Type.STRING,
                    description: 'Marka lub model jeśli numer nie jest podany (np. "Iveco Daily").'
                },
                limit: {
                    type: genai_1.Type.NUMBER,
                    description: 'Maksymalna liczba napraw do zwrócenia (domyślnie 50).'
                }
            }
        }
    },
    {
        name: 'getRepairsSummary',
        description: 'Zwraca zagregowane koszty napraw i serwisów pojazdów floty PESAM (sumy, ilości, średnie). Użyj, gdy użytkownik pyta o łączne koszty napraw, wydatki serwisowe, awarie lub porównanie marek pojazdów.',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                registration: {
                    type: genai_1.Type.STRING,
                    description: 'Filtruj po numerze rejestracyjnym (np. "RDE 04057").'
                },
                brand: {
                    type: genai_1.Type.STRING,
                    description: 'Filtruj po marce pojazdu (np. "Iveco", "Ford", "Renault"). Pozostaw puste dla całej floty.'
                },
                year: {
                    type: genai_1.Type.NUMBER,
                    description: 'Rok naprawy (np. 2024, 2025). Pozostaw puste dla wszystkich lat.'
                },
                category: {
                    type: genai_1.Type.STRING,
                    description: 'Kategoria naprawy (np. "Silnik", "Układ hamulcowy", "Zawieszenie", "Opony").'
                },
                groupBy: {
                    type: genai_1.Type.STRING,
                    enum: ['category', 'vehicle', 'month', 'year'],
                    description: 'Po czym pogrupować wyniki: "category" (domyślnie), "vehicle" (wg aut/marek), "month" (trendy miesięczne), "year" (roczne).'
                }
            }
        }
    },
    {
        name: 'getInventorySummary',
        description: 'Zwraca zagregowany stan magazynowy, resztki materiałów oraz stany krytyczne w strefach magazynu PESAM. Użyj przy pytaniach o stany magazynowe, resztki w strefach lub braki towaru.',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                zone: {
                    type: genai_1.Type.STRING,
                    description: 'Strefa magazynowa (np. "A", "B", "C", "Plac"). Pozostaw puste dla całego magazynu.'
                },
                category: {
                    type: genai_1.Type.STRING,
                    description: 'Kategoria materiału (np. "G-K", "Stal", "Beton", "Chemia", "Izolacje").'
                },
                lowStockOnly: {
                    type: genai_1.Type.BOOLEAN,
                    description: 'true = zwróć tylko materiały o niskim stanie (poniżej normy).'
                },
                groupBy: {
                    type: genai_1.Type.STRING,
                    enum: ['zone', 'category'],
                    description: 'Grupowanie: "zone" (wg stref magazynowych), "category" (wg kategorii materiałów).'
                }
            }
        }
    },
    {
        name: 'getFleetOverview',
        description: 'Zwraca zestawienie floty pojazdów PESAM: łączną liczbę aut, podział na marki, modele, numery rejestracyjne oraz pojazdy wymagające pilnego badania technicznego.',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                brand: {
                    type: genai_1.Type.STRING,
                    description: 'Filtruj wg marki (np. "Iveco", "Ford"). Pozostaw puste dla całej floty.'
                },
                registration: {
                    type: genai_1.Type.STRING,
                    description: 'Szukaj konkretnego numeru rejestracyjnego.'
                },
                needsInspectionOnly: {
                    type: genai_1.Type.BOOLEAN,
                    description: 'true = zwróć tylko auta ze zbliżającym się lub przeterminowanym przeglądem.'
                }
            }
        }
    },
    {
        name: 'getSitesOverview',
        description: 'Zwraca listę i podsumowanie aktywnych budów PESAM, ich lokalizacje oraz przypisanych kierowników.',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                activeOnly: {
                    type: genai_1.Type.BOOLEAN,
                    description: 'true = tylko aktywne budowy.'
                }
            }
        }
    },
    {
        name: 'getClaimsAndCloseoutsSummary',
        description: 'Zwraca podsumowanie sporów (CLS) i zamknięć budów (protokoły strat, nierozliczony sprzęt, kary umowne).',
        parameters: {
            type: genai_1.Type.OBJECT,
            properties: {
                status: {
                    type: genai_1.Type.STRING,
                    description: 'Status: "W_TOKU", "ZAMKNIETE", "DO_DECYZJI".'
                }
            }
        }
    }
];
// ─── IMPLEMENTACJE WYKONAWCZE W TYPESCRIPT ───────────────────────────────────
function normalizePlate(val) {
    return (val || '').replace(/[\s\-_]/g, '').toLowerCase();
}
/**
 * Pobiera szczegółową historię napraw dla konkretnego pojazdu po rejestracji lub marce
 */
function executeVehicleRepairsHistory(args) {
    return __awaiter(this, void 0, void 0, function () {
        var cleanReg, limitVal, vehiclesSnap, matchedVehicle, allRegistrations, targetVehicle, repairsSnap, totalCost, repairsList;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    cleanReg = normalizePlate(args.registration);
                    limitVal = args.limit || 50;
                    return [4 /*yield*/, admin_1.adminDb.collection('vehicles').get()];
                case 1:
                    vehiclesSnap = _a.sent();
                    matchedVehicle = null;
                    allRegistrations = [];
                    vehiclesSnap.docs.forEach(function (doc) {
                        var d = doc.data();
                        var reg = d.registration || '';
                        var vBrand = d.brand || '';
                        var vModel = d.model || '';
                        allRegistrations.push(reg);
                        var normalizedDocReg = normalizePlate(reg);
                        if (cleanReg && (normalizedDocReg === cleanReg || normalizedDocReg.includes(cleanReg) || cleanReg.includes(normalizedDocReg))) {
                            matchedVehicle = {
                                id: doc.id,
                                brand: vBrand,
                                model: vModel,
                                reg: reg,
                                initialMileage: Number(d.initialMileage) || 0
                            };
                        }
                        else if (!matchedVehicle && args.brand && "".concat(vBrand, " ").concat(vModel).toLowerCase().includes(args.brand.toLowerCase())) {
                            matchedVehicle = {
                                id: doc.id,
                                brand: vBrand,
                                model: vModel,
                                reg: reg,
                                initialMileage: Number(d.initialMileage) || 0
                            };
                        }
                    });
                    if (!matchedVehicle) {
                        return [2 /*return*/, {
                                found: false,
                                message: "Nie znaleziono pojazdu o rejestracji \"".concat(args.registration || args.brand, "\"."),
                                availableVehiclesSample: allRegistrations.filter(Boolean).slice(0, 10)
                            }];
                    }
                    targetVehicle = matchedVehicle;
                    return [4 /*yield*/, admin_1.adminDb.collection('repairs')
                            .where('vehicleId', '==', targetVehicle.id)
                            .limit(200)
                            .get()];
                case 2:
                    repairsSnap = _a.sent();
                    totalCost = 0;
                    repairsList = repairsSnap.docs.map(function (doc) {
                        var d = doc.data();
                        var cost = Number(d.cost) || 0;
                        totalCost += cost;
                        return {
                            id: doc.id,
                            date: d.date || 'Brak daty',
                            cost: Math.round(cost * 100) / 100,
                            category: d.category || 'Ogólna',
                            mileage: d.mileage ? "".concat(d.mileage, " km") : '—',
                            comments: d.comments || 'Brak opisu',
                            location: d.location || '—',
                            partsList: Array.isArray(d.partsList) ? d.partsList.join(', ') : (d.partsList || '')
                        };
                    });
                    // Sortuj naprawy od najnowszej do najstarszej
                    repairsList.sort(function (a, b) { return b.date.localeCompare(a.date); });
                    return [2 /*return*/, {
                            found: true,
                            vehicle: {
                                brand: targetVehicle.brand,
                                model: targetVehicle.model,
                                registration: targetVehicle.reg,
                                initialMileage: targetVehicle.initialMileage
                            },
                            repairsCount: repairsList.length,
                            totalCostPLN: Math.round(totalCost * 100) / 100,
                            averageCostPLN: repairsList.length > 0 ? Math.round((totalCost / repairsList.length) * 100) / 100 : 0,
                            repairs: repairsList.slice(0, limitVal)
                        }];
            }
        });
    });
}
function executeRepairsSummary(args) {
    return __awaiter(this, void 0, void 0, function () {
        var groupBy, cleanReg, vehiclesSnap, vehicleMap, query, repairsSnap, groups, grandTotal, validRecordsCount, sorted;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    groupBy = args.groupBy || 'category';
                    cleanReg = normalizePlate(args.registration);
                    return [4 /*yield*/, admin_1.adminDb.collection('vehicles').get()];
                case 1:
                    vehiclesSnap = _a.sent();
                    vehicleMap = new Map();
                    vehiclesSnap.docs.forEach(function (d) {
                        var data = d.data();
                        vehicleMap.set(d.id, {
                            brand: data.brand || 'Nieznana',
                            model: data.model || '',
                            reg: data.registration || d.id
                        });
                    });
                    query = admin_1.adminDb.collection('repairs');
                    if (args.category) {
                        query = query.where('category', '==', args.category);
                    }
                    return [4 /*yield*/, query.limit(500).get()];
                case 2:
                    repairsSnap = _a.sent();
                    groups = new Map();
                    grandTotal = 0;
                    validRecordsCount = 0;
                    repairsSnap.docs.forEach(function (doc) {
                        var rep = doc.data();
                        var vInfo = vehicleMap.get(rep.vehicleId) || { brand: 'Inne', model: '', reg: 'Brak' };
                        // Filtr rejestracji
                        if (cleanReg) {
                            var vRegClean = normalizePlate(vInfo.reg);
                            if (!vRegClean.includes(cleanReg) && !cleanReg.includes(vRegClean)) {
                                return;
                            }
                        }
                        // Filtr marki
                        if (args.brand && !vInfo.brand.toLowerCase().includes(args.brand.toLowerCase())) {
                            return;
                        }
                        // Filtr roku
                        var dateStr = String(rep.date || '');
                        if (args.year && !dateStr.startsWith(String(args.year))) {
                            return;
                        }
                        var cost = Number(rep.cost) || 0;
                        grandTotal += cost;
                        validRecordsCount++;
                        var key = 'Inne';
                        if (groupBy === 'category') {
                            key = rep.category || 'Ogólne';
                        }
                        else if (groupBy === 'vehicle') {
                            key = "".concat(vInfo.brand, " ").concat(vInfo.model, " (").concat(vInfo.reg, ")").trim();
                        }
                        else if (groupBy === 'month') {
                            key = dateStr.slice(0, 7) || 'Brak daty'; // YYYY-MM
                        }
                        else if (groupBy === 'year') {
                            key = dateStr.slice(0, 4) || 'Brak roku';
                        }
                        var curr = groups.get(key) || { totalCost: 0, count: 0 };
                        curr.totalCost += cost;
                        curr.count += 1;
                        groups.set(key, curr);
                    });
                    sorted = Array.from(groups.entries())
                        .map(function (_a) {
                        var label = _a[0], val = _a[1];
                        return ({
                            label: label,
                            totalCost: Math.round(val.totalCost * 100) / 100,
                            count: val.count,
                            avgCost: Math.round((val.totalCost / (val.count || 1)) * 100) / 100
                        });
                    })
                        .sort(function (a, b) { return b.totalCost - a.totalCost; })
                        .slice(0, 15);
                    return [2 /*return*/, {
                            filterApplied: {
                                registration: args.registration || 'Wszystkie',
                                brand: args.brand || 'Wszystkie',
                                year: args.year || 'Wszystkie',
                                category: args.category || 'Wszystkie',
                                groupBy: groupBy
                            },
                            recordsAnalyzed: validRecordsCount,
                            grandTotalCost: Math.round(grandTotal * 100) / 100,
                            averagePerRepair: validRecordsCount > 0 ? Math.round((grandTotal / validRecordsCount) * 100) / 100 : 0,
                            breakdown: sorted
                        }];
            }
        });
    });
}
function executeInventorySummary(args) {
    return __awaiter(this, void 0, void 0, function () {
        var groupBy, snap, groups, totalItems, breakdown;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    groupBy = args.groupBy || (args.zone ? 'category' : 'zone');
                    return [4 /*yield*/, admin_1.adminDb.collection('inventory').limit(500).get()];
                case 1:
                    snap = _a.sent();
                    groups = new Map();
                    totalItems = 0;
                    snap.docs.forEach(function (doc) {
                        var item = doc.data();
                        var zone = item.zone || 'Brak strefy';
                        var category = item.category || 'Inne';
                        var qty = Number(item.quantity) || 0;
                        if (args.zone && !zone.toLowerCase().includes(args.zone.toLowerCase())) {
                            return;
                        }
                        if (args.category && !category.toLowerCase().includes(args.category.toLowerCase())) {
                            return;
                        }
                        if (args.lowStockOnly && qty > 5) {
                            return;
                        }
                        totalItems += qty;
                        var key = groupBy === 'zone' ? zone : category;
                        var curr = groups.get(key) || { totalQty: 0, count: 0, items: [] };
                        curr.totalQty += qty;
                        curr.count += 1;
                        if (curr.items.length < 3 && item.name) {
                            curr.items.push(item.name);
                        }
                        groups.set(key, curr);
                    });
                    breakdown = Array.from(groups.entries())
                        .map(function (_a) {
                        var label = _a[0], val = _a[1];
                        return ({
                            label: label,
                            totalQuantity: val.totalQty,
                            itemTypesCount: val.count,
                            examples: val.items
                        });
                    })
                        .sort(function (a, b) { return b.totalQuantity - a.totalQuantity; });
                    return [2 /*return*/, {
                            totalInventoryCount: totalItems,
                            groupBy: groupBy,
                            breakdown: breakdown
                        }];
            }
        });
    });
}
function executeFleetOverview(args) {
    return __awaiter(this, void 0, void 0, function () {
        var snap, today, cleanReg, vehicles, brandCounts;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, admin_1.adminDb.collection('vehicles').get()];
                case 1:
                    snap = _a.sent();
                    today = new Date().toISOString().split('T')[0];
                    cleanReg = normalizePlate(args.registration);
                    vehicles = [];
                    brandCounts = new Map();
                    snap.docs.forEach(function (doc) {
                        var v = doc.data();
                        var brand = v.brand || 'Inne';
                        var reg = v.registration || '';
                        if (args.brand && !brand.toLowerCase().includes(args.brand.toLowerCase())) {
                            return;
                        }
                        if (cleanReg && !normalizePlate(reg).includes(cleanReg)) {
                            return;
                        }
                        var inspectionDate = v.inspectionDate || '';
                        var isUrgent = inspectionDate && inspectionDate <= today;
                        if (args.needsInspectionOnly && !isUrgent) {
                            return;
                        }
                        brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
                        vehicles.push({
                            id: doc.id,
                            brand: v.brand,
                            model: v.model,
                            registration: v.registration,
                            mileage: v.initialMileage || 0,
                            inspectionDate: inspectionDate || 'Brak danych',
                            isUrgentInspection: Boolean(isUrgent)
                        });
                    });
                    return [2 /*return*/, {
                            totalVehicles: vehicles.length,
                            brandsBreakdown: Array.from(brandCounts.entries()).map(function (_a) {
                                var brand = _a[0], count = _a[1];
                                return ({ brand: brand, count: count });
                            }),
                            vehiclesSample: vehicles.slice(0, 15),
                            urgentInspectionsCount: vehicles.filter(function (v) { return v.isUrgentInspection; }).length
                        }];
            }
        });
    });
}
function executeSitesOverview(args) {
    return __awaiter(this, void 0, void 0, function () {
        var snap, sites;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, admin_1.adminDb.collection('sites').limit(100).get()];
                case 1:
                    snap = _a.sent();
                    sites = snap.docs.map(function (doc) {
                        var d = doc.data();
                        return {
                            id: doc.id,
                            name: d.name || 'Bez nazwy',
                            address: d.address || 'Brak adresu',
                            managerId: d.managerId || null
                        };
                    });
                    return [2 /*return*/, {
                            totalSites: sites.length,
                            sitesList: sites
                        }];
            }
        });
    });
}
function executeClaimsAndCloseoutsSummary(args) {
    return __awaiter(this, void 0, void 0, function () {
        var _a, claimsSnap, closeoutsSnap, claims, closeouts, claimsTotal, closeoutsTotal;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4 /*yield*/, Promise.all([
                        admin_1.adminDb.collection('claims').limit(50).get(),
                        admin_1.adminDb.collection('closeouts').limit(50).get()
                    ])];
                case 1:
                    _a = _b.sent(), claimsSnap = _a[0], closeoutsSnap = _a[1];
                    claims = claimsSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    closeouts = closeoutsSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    claimsTotal = claims.reduce(function (acc, c) { return acc + (Number(c.amount) || 0); }, 0);
                    closeoutsTotal = closeouts.reduce(function (acc, c) { return acc + (Number(c.totalCost) || 0); }, 0);
                    return [2 /*return*/, {
                            activeClaimsCount: claims.length,
                            totalClaimsAmountPLN: Math.round(claimsTotal * 100) / 100,
                            pendingCloseoutsCount: closeouts.length,
                            totalCloseoutLossesPLN: Math.round(closeoutsTotal * 100) / 100
                        }];
            }
        });
    });
}
// ─── ROUTER NARZĘDZI ─────────────────────────────────────────────────────────
function dispatchWarehouseTool(toolName, args) {
    return __awaiter(this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _a = toolName;
                    switch (_a) {
                        case 'getVehicleRepairsHistory': return [3 /*break*/, 1];
                        case 'getRepairsSummary': return [3 /*break*/, 3];
                        case 'getInventorySummary': return [3 /*break*/, 5];
                        case 'getFleetOverview': return [3 /*break*/, 7];
                        case 'getSitesOverview': return [3 /*break*/, 9];
                        case 'getClaimsAndCloseoutsSummary': return [3 /*break*/, 11];
                    }
                    return [3 /*break*/, 13];
                case 1: return [4 /*yield*/, executeVehicleRepairsHistory(args || {})];
                case 2: return [2 /*return*/, _b.sent()];
                case 3: return [4 /*yield*/, executeRepairsSummary(args || {})];
                case 4: return [2 /*return*/, _b.sent()];
                case 5: return [4 /*yield*/, executeInventorySummary(args || {})];
                case 6: return [2 /*return*/, _b.sent()];
                case 7: return [4 /*yield*/, executeFleetOverview(args || {})];
                case 8: return [2 /*return*/, _b.sent()];
                case 9: return [4 /*yield*/, executeSitesOverview(args || {})];
                case 10: return [2 /*return*/, _b.sent()];
                case 11: return [4 /*yield*/, executeClaimsAndCloseoutsSummary(args || {})];
                case 12: return [2 /*return*/, _b.sent()];
                case 13: throw new Error("Nieznane narz\u0119dzie analityczne: ".concat(toolName));
            }
        });
    });
}
