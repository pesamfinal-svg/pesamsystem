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
exports.default = CloseoutApprovalsPage;
var react_1 = require("react");
var link_1 = require("next/link");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var PrintableCloseoutReport_1 = require("@/components/closeouts/PrintableCloseoutReport");
var LiquidationModal_1 = require("@/components/closeouts/LiquidationModal");
function CloseoutApprovalsPage() {
    var _this = this;
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r;
    var user = (0, AuthContext_1.useAuth)().user;
    var _s = (0, react_1.useState)([]), closeouts = _s[0], setCloseouts = _s[1];
    var _t = (0, react_1.useState)(null), selectedCloseout = _t[0], setSelectedCloseout = _t[1];
    var _u = (0, react_1.useState)(true), loading = _u[0], setLoading = _u[1];
    var _v = (0, react_1.useState)(false), isProcessing = _v[0], setIsProcessing = _v[1];
    var _w = (0, react_1.useState)(""), managerNotes = _w[0], setManagerNotes = _w[1];
    var _x = (0, react_1.useState)(false), isSavingNotes = _x[0], setIsSavingNotes = _x[1];
    var _y = (0, react_1.useState)("DEBTS"), activeTab = _y[0], setActiveTab = _y[1];
    var _z = (0, react_1.useState)(true), isSandboxActive = _z[0], setIsSandboxActive = _z[1];
    // Stany Modali Podpisu Cyfrowego
    var _0 = (0, react_1.useState)(false), isManagerSignModalOpen = _0[0], setIsManagerSignModalOpen = _0[1];
    var _1 = (0, react_1.useState)(false), managerDeclarationChecked = _1[0], setManagerDeclarationChecked = _1[1];
    var _2 = (0, react_1.useState)(false), isDirectorSignModalOpen = _2[0], setIsDirectorSignModalOpen = _2[1];
    var _3 = (0, react_1.useState)(false), directorDeclarationChecked = _3[0], setDirectorDeclarationChecked = _3[1];
    var _4 = (0, react_1.useState)(false), isPrintModalOpen = _4[0], setIsPrintModalOpen = _4[1];
    var _5 = (0, react_1.useState)(false), isLiquidationModalOpen = _5[0], setIsLiquidationModalOpen = _5[1];
    (0, react_1.useEffect)(function () {
        fetchCloseouts();
    }, [user]);
    var fetchCloseouts = function () { return __awaiter(_this, void 0, void 0, function () {
        var settingsSnap, sData, snap, allCloseouts, canManageGlobally_1, canApprove, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!user)
                        return [2 /*return*/];
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "system"))];
                case 2:
                    settingsSnap = _a.sent();
                    if (settingsSnap.exists()) {
                        sData = settingsSnap.data();
                        setIsSandboxActive(sData.isCloseoutSandboxMode !== undefined ? sData.isCloseoutSandboxMode : true);
                    }
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "closeouts"))];
                case 3:
                    snap = _a.sent();
                    allCloseouts = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    canManageGlobally_1 = (0, permissions_1.hasPermission)("manageProjectCloseouts", user.rolePermissions, user.permissionOverrides);
                    canApprove = (0, permissions_1.hasPermission)("approveProjectCloseouts", user.rolePermissions, user.permissionOverrides);
                    if (canManageGlobally_1) {
                        setCloseouts(allCloseouts.filter(function (c) { return c.status !== "ROZLICZONA"; }));
                    }
                    else if (canApprove) {
                        setCloseouts(allCloseouts.filter(function (c) { return c.managerUid === user.uid && c.status === "OCZEKUJE_NA_KIEROWNIKA"; }));
                    }
                    else {
                        setCloseouts([]);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    error_1 = _a.sent();
                    console.error("Błąd pobierania obiegów rozliczeniowych:", error_1);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleCancelCloseout = function (closeout) { return __awaiter(_this, void 0, void 0, function () {
        var error_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!window.confirm("⚠️ UWAGA!\n\nCzy na pewno chcesz anulować ten obieg rozliczeniowy? Rozliczenie zostanie skasowane, a budowa wróci do statusu AKTYWNA, co pozwoli zainicjować audyt na nowo z innym kierownikiem."))
                        return [2 /*return*/];
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var closeoutRef, siteRef;
                            return __generator(this, function (_a) {
                                closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", closeout.id);
                                transaction.delete(closeoutRef);
                                siteRef = (0, firestore_1.doc)(config_1.db, "sites", closeout.siteId);
                                transaction.update(siteRef, { status: "aktywna" });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("🗑️ Rozliczenie zostało pomyślnie anulowane. Budowa jest z powrotem aktywna.");
                    setSelectedCloseout(null);
                    fetchCloseouts();
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd anulowania rozliczenia:", error_2);
                    alert("Wystąpił błąd podczas anulowania: " + error_2);
                    return [3 /*break*/, 5];
                case 4:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Cofnięcie rozliczenia do stanu szkicu roboczego (np. gdy za parę dni ma zjechać zaległy sprzęt)
    var handleRevertToDraft = function (closeout) { return __awaiter(_this, void 0, void 0, function () {
        var error_3;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!window.confirm("↩️ COFNIĘCIE ROZLICZENIA DO EDYCJI\n\nCzy chcesz wycofać to rozliczenie z kolejki Zatwierdzeń do stanu szkicu roboczego?\n\nPozwoli to magazynierowi na przyjęcie zjeżdżającego sprzętu (np. ogrodzenia) i zaktualizowanie ilości w audycie bez utraty dotychczasowych notatek i wycen."))
                        return [2 /*return*/];
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var closeoutRef, siteRef;
                            return __generator(this, function (_a) {
                                closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", closeout.id);
                                transaction.update(closeoutRef, {
                                    status: "SZKIC_ROBOCZY",
                                    isDraft: true,
                                    draftSavedAt: new Date().toISOString(),
                                    draftSavedByName: (user === null || user === void 0 ? void 0 : user.firstName) ? "".concat(user.firstName, " ").concat(user.lastName, " (Cofni\u0119to z kolejki Zatwierdze\u0144)") : "Audytor"
                                });
                                siteRef = (0, firestore_1.doc)(config_1.db, "sites", closeout.siteId);
                                transaction.update(siteRef, { status: "aktywna" });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("↩️ Rozliczenie zostało pomyślnie cofnięte do edycji (Szkic roboczy)!\n\nBudowa pojawi się ponownie jako aktywna w module 'Rozliczenia Projektów'. Po przyjęciu sprzętu magazynier może zaktualizować audyt i wysłać czyste rozliczenie.");
                    setSelectedCloseout(null);
                    fetchCloseouts();
                    return [3 /*break*/, 5];
                case 3:
                    error_3 = _a.sent();
                    console.error("Błąd cofania rozliczenia:", error_3);
                    alert("Wystąpił błąd podczas cofania: " + error_3);
                    return [3 /*break*/, 5];
                case 4:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Zapisywanie samych uwag kierownika bez konieczności natychmiastowego podpisu
    var handleSaveManagerNotes = function () { return __awaiter(_this, void 0, void 0, function () {
        var closeoutRef, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedCloseout)
                        return [2 /*return*/];
                    setIsSavingNotes(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", selectedCloseout.id);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)(closeoutRef, {
                            managerNotes: managerNotes.trim()
                        })];
                case 2:
                    _a.sent();
                    setSelectedCloseout(__assign(__assign({}, selectedCloseout), { managerNotes: managerNotes.trim() }));
                    alert("💾 Twoje uwagi / oświadczenie kierownika budowy zostało zapisane!");
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _a.sent();
                    console.error("Błąd zapisu uwag kierownika:", err_1);
                    alert("Błąd zapisu uwag: " + err_1);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSavingNotes(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleSignAsManager = function () { return __awaiter(_this, void 0, void 0, function () {
        var closeoutRef, mailError_1, error_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedCloseout || !user)
                        return [2 /*return*/];
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, 8, 9]);
                    closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", selectedCloseout.id);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)(closeoutRef, {
                            status: "OCZEKUJE_NA_DYREKCJE",
                            managerSignedAt: new Date().toISOString(),
                            managerName: "".concat(user.firstName, " ").concat(user.lastName),
                            managerNotes: managerNotes.trim()
                        })];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 5, , 6]);
                    return [4 /*yield*/, fetch("/api/closeout-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "CLOSEOUT_SIGNED_BY_MANAGER",
                                siteName: selectedCloseout.siteName,
                                managerName: "".concat(user.firstName, " ").concat(user.lastName),
                                managerEmail: user.email,
                                warehousemanName: selectedCloseout.initiatedByName,
                                debtsList: selectedCloseout.debtsList,
                                detectiveList: selectedCloseout.detectiveList,
                                siteDamagesList: selectedCloseout.siteDamagesList,
                                siteExpensesList: selectedCloseout.siteExpensesList,
                                generalNotes: selectedCloseout.generalNotes,
                                managerNotes: managerNotes.trim(),
                                financialSummary: selectedCloseout.financialSummary
                            })
                        })];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 5:
                    mailError_1 = _a.sent();
                    console.error("Błąd wysyłki powiadomienia do dyrekcji:", mailError_1);
                    return [3 /*break*/, 6];
                case 6:
                    setIsManagerSignModalOpen(false);
                    alert("\u270D\uFE0F Tw\u00F3j podpis cyfrowy zosta\u0142 z\u0142o\u017Cony pomy\u015Blnie!\n\nSprawa zosta\u0142a przekazana do ostatecznego zatwierdzenia przez Dyrekcj\u0119 i Prezesa.");
                    setSelectedCloseout(null);
                    fetchCloseouts();
                    return [3 /*break*/, 9];
                case 7:
                    error_4 = _a.sent();
                    console.error("Błąd składania podpisu:", error_4);
                    alert("Błąd składania podpisu: " + error_4);
                    return [3 /*break*/, 9];
                case 8:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    var handleSignAsDirector = function () { return __awaiter(_this, void 0, void 0, function () {
        var mailError_2, error_5;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedCloseout || !user)
                        return [2 /*return*/];
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, 8, 9]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var closeoutRef, siteRef, protocolRef, protocolId, lostItemsList, _i, _a, debt, itemRef, itemDoc, data, qtyLost, currentTotal;
                            var _b, _c, _d, _e;
                            return __generator(this, function (_f) {
                                switch (_f.label) {
                                    case 0:
                                        closeoutRef = (0, firestore_1.doc)(config_1.db, "closeouts", selectedCloseout.id);
                                        transaction.update(closeoutRef, {
                                            status: "ROZLICZONA",
                                            directorUid: user.uid,
                                            directorName: "".concat(user.firstName, " ").concat(user.lastName),
                                            directorSignedAt: new Date().toISOString()
                                        });
                                        siteRef = (0, firestore_1.doc)(config_1.db, "sites", selectedCloseout.siteId);
                                        transaction.update(siteRef, { status: "ZAKOŃCZONA", closedAt: new Date().toISOString() });
                                        if (!(selectedCloseout.debtsList && selectedCloseout.debtsList.length > 0)) return [3 /*break*/, 5];
                                        protocolRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        protocolId = "LIKW-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                                        lostItemsList = [];
                                        _i = 0, _a = selectedCloseout.debtsList;
                                        _f.label = 1;
                                    case 1:
                                        if (!(_i < _a.length)) return [3 /*break*/, 4];
                                        debt = _a[_i];
                                        if (!debt.id || debt.isManualEntry)
                                            return [3 /*break*/, 3];
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", debt.id);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemDoc = _f.sent();
                                        if (!itemDoc.exists())
                                            return [3 /*break*/, 3];
                                        data = itemDoc.data();
                                        qtyLost = debt.quantity || 0;
                                        // W PRZYPADKU SPRZĘTU SPORNEGO U INWESTORA: NIE NISZCZYMY/NIE LIKWIDUJEMY SPRZĘTU!
                                        if (debt.resolution === "DISPUTED_INVESTOR") {
                                            if (data.type === "UNIQUE") {
                                                transaction.update(itemRef, (_b = {
                                                        status: "spór_z_inwestorem",
                                                        currentLocation: "SP\u00D3R Z INWESTOREM (".concat(selectedCloseout.siteName, ")")
                                                    },
                                                    _b["allocations.".concat(selectedCloseout.siteId)] = 0,
                                                    _b));
                                            }
                                            else {
                                                transaction.update(itemRef, (_c = {},
                                                    _c["allocations.".concat(selectedCloseout.siteId)] = 0,
                                                    _c));
                                            }
                                            return [3 /*break*/, 3];
                                        }
                                        // W PRZYPADKU STRATY LUB ZŁOMOWANIA
                                        if (data.type === "UNIQUE") {
                                            transaction.update(itemRef, (_d = {
                                                    status: debt.resolution === "SCRAPPED" ? "złomowane" : "zagubione",
                                                    currentLocation: debt.resolution === "SCRAPPED" ? "UTYLIZACJA / ZŁOM" : "STRATY / BRAKI",
                                                    availableQuantity: 0
                                                },
                                                _d["allocations.".concat(selectedCloseout.siteId)] = 0,
                                                _d));
                                        }
                                        else {
                                            currentTotal = data.totalQuantity || 0;
                                            transaction.update(itemRef, (_e = {
                                                    totalQuantity: Math.max(0, currentTotal - qtyLost)
                                                },
                                                _e["allocations.".concat(selectedCloseout.siteId)] = 0,
                                                _e));
                                        }
                                        lostItemsList.push({
                                            inventoryId: debt.id,
                                            name: debt.name,
                                            type: data.type,
                                            inventoryNumber: debt.inventoryNumber || "BRAK",
                                            quantity: qtyLost,
                                            unit: data.unit || "szt.",
                                            finalStatus: debt.resolution === "CONSUMED" ? "ZUŻYCIE" : debt.resolution === "SCRAPPED" ? "ZŁOMOWANIE" : "STRATA",
                                            notes: debt.notes || ""
                                        });
                                        _f.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        if (lostItemsList.length > 0) {
                                            transaction.set(protocolRef, {
                                                protocolId: protocolId,
                                                type: "LIKWIDACJA",
                                                sourceId: selectedCloseout.siteId,
                                                sourceName: selectedCloseout.siteName,
                                                destinationId: "STRATY",
                                                destinationName: "Odpis w koszty",
                                                createdBy: user === null || user === void 0 ? void 0 : user.uid,
                                                createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                status: "ZAAKCEPTOWANY",
                                                createdAt: new Date().toISOString(),
                                                documentDate: new Date().toISOString().split('T')[0],
                                                items: lostItemsList,
                                                notes: selectedCloseout.generalNotes || "Odpis strat na podstawie zamknięcia budowy."
                                            });
                                        }
                                        _f.label = 5;
                                    case 5: return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 5, , 6]);
                    return [4 /*yield*/, fetch("/api/closeout-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "CLOSEOUT_FINALIZED",
                                siteName: selectedCloseout.siteName,
                                managerName: selectedCloseout.managerName || "Brak",
                                managerEmail: selectedCloseout.managerEmail || "",
                                warehousemanName: selectedCloseout.initiatedByName,
                                debtsList: selectedCloseout.debtsList,
                                detectiveList: selectedCloseout.detectiveList,
                                siteDamagesList: selectedCloseout.siteDamagesList,
                                siteExpensesList: selectedCloseout.siteExpensesList,
                                generalNotes: selectedCloseout.generalNotes,
                                managerNotes: selectedCloseout.managerNotes || managerNotes || "",
                                financialSummary: selectedCloseout.financialSummary
                            })
                        })];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 5:
                    mailError_2 = _a.sent();
                    console.error("Błąd wysyłki końcowego maila:", mailError_2);
                    return [3 /*break*/, 6];
                case 6:
                    setIsDirectorSignModalOpen(false);
                    alert("\u2705 Projekt zosta\u0142 oficjalnie rozliczony i ZAMKNI\u0118TY!\n\nRaport ko\u0144cowy zosta\u0142 przes\u0142any do sygnatariuszy, a dane zapisano trwale w archiwum.");
                    setSelectedCloseout(null);
                    fetchCloseouts();
                    return [3 /*break*/, 9];
                case 7:
                    error_5 = _a.sent();
                    alert("Błąd podczas podpisywania: " + error_5);
                    return [3 /*break*/, 9];
                case 8:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    var handleSendTestEmail = function (closeout) { return __awaiter(_this, void 0, void 0, function () {
        var emailTypeToTest, response, result, error_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsProcessing(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    emailTypeToTest = closeout.status === "OCZEKUJE_NA_KIEROWNIKA"
                        ? "CLOSEOUT_SIGNED_BY_MANAGER"
                        : "CLOSEOUT_FINALIZED";
                    return [4 /*yield*/, fetch("/api/closeout-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: emailTypeToTest,
                                siteName: closeout.siteName,
                                managerName: closeout.managerName || (user === null || user === void 0 ? void 0 : user.firstName) + " " + (user === null || user === void 0 ? void 0 : user.lastName),
                                managerEmail: closeout.managerEmail || (user === null || user === void 0 ? void 0 : user.email),
                                warehousemanName: closeout.initiatedByName,
                                debtsList: closeout.debtsList,
                                detectiveList: closeout.detectiveList,
                                siteDamagesList: closeout.siteDamagesList,
                                siteExpensesList: closeout.siteExpensesList,
                                generalNotes: closeout.generalNotes,
                                financialSummary: closeout.financialSummary
                            })
                        })];
                case 2:
                    response = _a.sent();
                    return [4 /*yield*/, response.json()];
                case 3:
                    result = _a.sent();
                    if (result.success) {
                        alert("\uD83E\uDDEA WYSY\u0141KA TESTOWA (SANDBOX):\nWiadomo\u015B\u0107 [ ".concat(emailTypeToTest, " ] zosta\u0142a pomy\u015Blnie wys\u0142ana na Twoje skrzynki testowe."));
                    }
                    else {
                        throw new Error(result.error || "Nieznany błąd serwera");
                    }
                    return [3 /*break*/, 6];
                case 4:
                    error_6 = _a.sent();
                    console.error("Błąd w handleSendTestEmail:", error_6);
                    alert("Błąd testowej wysyłki: " + error_6);
                    return [3 /*break*/, 6];
                case 5:
                    setIsProcessing(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    if (!user || !(0, permissions_1.hasPermission)("approveProjectCloseouts", user.rolePermissions, user.permissionOverrides)) {
        return <div className="p-10 text-center text-slate-500">Brak uprawnień do zatwierdzania zamknięć budów.</div>;
    }
    if (loading)
        return <div className="p-10 text-center animate-pulse">Wczytywanie spraw do zatwierdzenia...</div>;
    var canManageGlobally = (0, permissions_1.hasPermission)("manageProjectCloseouts", user.rolePermissions, user.permissionOverrides);
    // Filtrowanie pozycji wg statusu
    var lossItems = ((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.debtsList) || []).filter(function (i) { return i.resolution === "LOSS" || !i.resolution; });
    var disputedItems = ((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.debtsList) || []).filter(function (i) { return i.resolution === "DISPUTED_INVESTOR"; });
    var scrappedItems = ((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.debtsList) || []).filter(function (i) { return i.resolution === "SCRAPPED"; });
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in font-sans space-y-6">

            {/* BANER SANDBOX */}
            {isSandboxActive && (<div className="bg-orange-50 border-2 border-dashed border-orange-200 p-4 rounded-3xl flex justify-between items-center shadow-sm">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">🧪</span>
                        <div>
                            <p className="text-xs font-black text-orange-950 uppercase tracking-wider">Tryb piaskownicy (Sandbox) jest AKTYWNY</p>
                            <p className="text-[11px] text-orange-800">Wszystkie powiadomienia e-mail i wysyłki raportów są przekierowywane na Twoje adresy testowe z Ustawień Systemu.</p>
                        </div>
                    </div>
                </div>)}

            {/* PRZEŁĄCZNIK ZAKŁADEK CENTRUM SPRAW BUDOWY */}
            <div className="flex bg-slate-200 p-1.5 rounded-2xl w-fit shadow-inner">
                <link_1.default href="/dashboard/claims" className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 hover:text-slate-900 transition flex items-center gap-2">
                    <span>⚖️</span> Uszkodzenia Sprzętu & Postępowania CLS
                </link_1.default>
                <div className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white text-blue-700 shadow-sm flex items-center gap-2">
                    <span>✍️</span> Zatwierdzanie Zamknięć Budów
                </div>
            </div>

            <div>
                <h1 className="text-3xl font-black text-slate-800 tracking-tight">Centrum Spraw Budowy — Zatwierdzanie Zamknięć</h1>
                <p className="text-slate-500 text-sm mt-1">Złóż cyfrowy podpis lub nanieś swoje oświadczenie pod audytem końcowym budowy, aby zakończyć projekt.</p>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
                {/* LEWA KOLUMNA: LISTA SPRAW */}
                <div className="w-full md:w-1/3 space-y-3">
                    <div className="bg-slate-900 text-white p-4 rounded-xl shadow-md">
                        <h3 className="font-black text-xs uppercase tracking-wider">Rozliczenia budów</h3>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3 h-[55vh] overflow-y-auto space-y-2 shadow-sm">
                        {closeouts.length === 0 ? (<p className="text-slate-400 text-xs p-4 text-center">Brak spraw oczekujących na Twój podpis.</p>) : (closeouts.map(function (closeout) { return (<button key={closeout.id} onClick={function () {
                setSelectedCloseout(closeout);
                setManagerNotes(closeout.managerNotes || "");
            }} className={"w-full text-left p-4 rounded-lg border transition ".concat((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.id) === closeout.id ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-white border-slate-100 hover:border-blue-200 hover:bg-slate-50')}>
                                    <p className={"font-bold text-sm ".concat((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.id) === closeout.id ? 'text-white' : 'text-slate-800')}>{closeout.siteName}</p>
                                    <p className={"text-[10px] uppercase mt-2 font-black ".concat((selectedCloseout === null || selectedCloseout === void 0 ? void 0 : selectedCloseout.id) === closeout.id ? 'text-blue-200' : 'text-orange-600')}>
                                        {closeout.status === "OCZEKUJE_NA_KIEROWNIKA" ? "⏳ Czeka na Kierownika" : "⏳ Czeka na Dyrekcję / Prezesa"}
                                    </p>
                                </button>); }))}
                    </div>
                </div>

                {/* PRAWA KOLUMNA: SZCZEGÓŁY SPRAWY I DECYZJA */}
                <div className="w-full md:w-2/3">
                    {!selectedCloseout ? (<div className="h-full flex flex-col items-center justify-center bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-12 text-slate-400">
                            <span className="text-5xl mb-4">✍️</span>
                            <p className="font-black text-slate-700 text-center">Wybierz budowę, aby zapoznać się ze stanem strat i złożyć podpis.</p>
                        </div>) : (<div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col max-h-[88vh]">

                            {/* NAGŁÓWEK */}
                            <div className="p-6 bg-slate-900 border-b border-slate-800 text-white flex justify-between items-center">
                                <div>
                                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Szczegóły do podpisu</p>
                                    <h2 className="text-xl font-black">{selectedCloseout.siteName}</h2>
                                </div>
                                <span className="bg-orange-500 text-white font-black px-3 py-1 rounded text-[10px] uppercase">
                                    {selectedCloseout.status === "OCZEKUJE_NA_KIEROWNIKA" ? "Podpis Kierownika" : "Autoryzacja Zarządu"}
                                </span>
                            </div>

                            {/* BILANS FINANSOWY DLA SZEFA */}
                            {selectedCloseout.financialSummary && (<div className="bg-slate-800 text-white px-6 py-2.5 flex flex-wrap justify-between items-center text-xs border-b border-slate-700 gap-2">
                                    <span className="font-bold text-slate-300">Wartość strat i kosztów:</span>
                                    <div className="flex flex-wrap gap-4 font-bold">
                                        <span className="text-red-400">Straty: <b>{selectedCloseout.financialSummary.totalLossCost || 0} zł</b></span>
                                        <span className="text-amber-400">U Inwestora: <b>{selectedCloseout.financialSummary.totalDisputedCost || 0} zł</b></span>
                                        <span className="text-slate-400">Złomowane: <b>{selectedCloseout.financialSummary.totalScrappedCost || 0} zł</b></span>
                                        <span className="text-blue-400">Naprawy: <b>{selectedCloseout.financialSummary.totalRepairsCost || 0} zł</b></span>
                                        <span className="text-emerald-400">Wydatki budowy: <b>{selectedCloseout.financialSummary.totalExpensesCost || 0} zł</b></span>
                                    </div>
                                </div>)}

                            {/* UWAGI AUDYTORA */}
                            {selectedCloseout.generalNotes && (<div className="p-4 bg-blue-50 border-b border-blue-100 text-xs text-blue-900">
                                    <b>Notatka audytora:</b> {selectedCloseout.generalNotes}
                                </div>)}

                            {/* ZAKŁADKI POZYCJI */}
                            <div className="bg-slate-100 p-2 border-b flex flex-wrap gap-2 text-xs font-bold">
                                <button onClick={function () { return setActiveTab("DEBTS"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "DEBTS" ? "bg-blue-600 text-white" : "bg-white text-slate-600 border")}>
                                    ❌ Straty ({lossItems.length})
                                </button>
                                <button onClick={function () { return setActiveTab("DISPUTED"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "DISPUTED" ? "bg-amber-600 text-white" : "bg-white text-slate-600 border")}>
                                    🚧 U Inwestora ({disputedItems.length})
                                </button>
                                <button onClick={function () { return setActiveTab("SCRAPPED"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "SCRAPPED" ? "bg-slate-700 text-white" : "bg-white text-slate-600 border")}>
                                    ♻️ Złomowanie ({scrappedItems.length})
                                </button>
                                <button onClick={function () { return setActiveTab("DAMAGES"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "DAMAGES" ? "bg-orange-600 text-white" : "bg-white text-slate-600 border")}>
                                    💥 Zgłoszone Usterki ({((_a = selectedCloseout.siteDamagesList) === null || _a === void 0 ? void 0 : _a.length) || 0})
                                </button>
                                <button onClick={function () { return setActiveTab("EXPENSES"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "EXPENSES" ? "bg-emerald-600 text-white" : "bg-white text-emerald-800 border")}>
                                    💰 Wydatki Budowy ({((_b = selectedCloseout.siteExpensesList) === null || _b === void 0 ? void 0 : _b.length) || 0})
                                </button>
                                <button onClick={function () { return setActiveTab("CLAIMS"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "CLAIMS" ? "bg-blue-600 text-white" : "bg-white text-slate-600 border")}>
                                    ⚖️ Sąd ({((_c = selectedCloseout.claimsList) === null || _c === void 0 ? void 0 : _c.length) || 0})
                                </button>
                                <button onClick={function () { return setActiveTab("DETECTIVE"); }} className={"px-3 py-1.5 rounded-lg ".concat(activeTab === "DETECTIVE" ? "bg-blue-600 text-white" : "bg-white text-slate-600 border")}>
                                    🕵️ Detektyw & Naprawy ({((_d = selectedCloseout.detectiveList) === null || _d === void 0 ? void 0 : _d.length) || 0})
                                </button>
                            </div>

                            {/* ZAWARTOŚĆ POZYCJI DO PODPISU */}
                            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-3">
                                {activeTab === "DEBTS" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-slate-500 uppercase pb-1 border-b">Straty bezpośrednie obciążające budowę:</p>
                                        {lossItems.length === 0 ? <p className="text-sm italic text-green-700 font-bold p-3">Brak bezpośrednich strat.</p> : lossItems.map(function (item, idx) { return (<div key={idx} className="p-3.5 bg-white border rounded-xl flex justify-between items-center text-sm shadow-sm">
                                                <div>
                                                    <p className="font-bold text-slate-800">{item.name}</p>
                                                    <p className="text-[10px] text-slate-400 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                                                    {item.notes && <p className="text-xs text-red-700 italic mt-0.5">💬 {item.notes}</p>}
                                                </div>
                                                <div className="text-right">
                                                    <span className="bg-red-50 text-red-700 border border-red-200 text-xs font-black px-2.5 py-1 rounded-lg">
                                                        {item.quantity} {item.unit || "szt."}
                                                    </span>
                                                    {item.estimatedTotalCost ? <p className="text-xs font-bold text-slate-700 mt-1">~{item.estimatedTotalCost} zł</p> : null}
                                                </div>
                                            </div>); })}
                                    </div>)}

                                {activeTab === "DISPUTED" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-amber-800 uppercase pb-1 border-b">Sprzęt pozostawiony na budowie (spór z inwestorem / do refakturowania):</p>
                                        {disputedItems.length === 0 ? <p className="text-sm italic text-slate-500 p-3">Brak sprzętu w toku sporów z inwestorem.</p> : disputedItems.map(function (item, idx) { return (<div key={idx} className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl flex justify-between items-center text-sm shadow-sm">
                                                <div>
                                                    <p className="font-bold text-amber-950">{item.name}</p>
                                                    <p className="text-[10px] text-amber-700 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                                                    {item.notes && <p className="text-xs text-amber-800 italic mt-0.5">💬 Sytuacja: {item.notes}</p>}
                                                </div>
                                                <div className="text-right">
                                                    <span className="bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black px-2.5 py-1 rounded-lg">
                                                        {item.quantity} {item.unit || "szt."}
                                                    </span>
                                                    {item.estimatedTotalCost ? <p className="text-xs font-bold text-amber-900 mt-1">Wartość: ~{item.estimatedTotalCost} zł</p> : null}
                                                </div>
                                            </div>); })}
                                    </div>)}

                                {activeTab === "SCRAPPED" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-slate-600 uppercase pb-1 border-b">Sprzęt zutylizowany / zezłomowany:</p>
                                        {scrappedItems.length === 0 ? <p className="text-sm italic text-slate-500 p-3">Brak sprzętu do złomowania.</p> : scrappedItems.map(function (item, idx) { return (<div key={idx} className="p-3.5 bg-white border border-slate-200 rounded-xl flex justify-between items-center text-sm shadow-sm">
                                                <div>
                                                    <p className="font-bold text-slate-800">{item.name}</p>
                                                    <p className="text-[10px] text-slate-400 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                                                    <p className="text-xs text-slate-600 italic mt-0.5">⚙️ Powód: {item.notes || "Brak możliwości naprawy / części"}</p>
                                                </div>
                                                <div className="text-right">
                                                    <span className="bg-slate-100 text-slate-700 border text-xs font-black px-2.5 py-1 rounded-lg">
                                                        {item.quantity} {item.unit || "szt."}
                                                    </span>
                                                    {item.estimatedTotalCost ? <p className="text-xs font-bold text-slate-600 mt-1">~{item.estimatedTotalCost} zł</p> : null}
                                                </div>
                                            </div>); })}
                                    </div>)}

                                {activeTab === "DAMAGES" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-slate-600 uppercase pb-1 border-b">Awarie zgłoszone z placu budowy:</p>
                                        {(selectedCloseout.siteDamagesList || []).length === 0 ? <p className="text-sm italic text-slate-500 p-3">Brak zgłoszeń.</p> : (_e = selectedCloseout.siteDamagesList) === null || _e === void 0 ? void 0 : _e.map(function (dmg, idx) { return (<div key={idx} className="p-3.5 bg-orange-50 border border-orange-200 rounded-xl text-xs space-y-1">
                                                <div className="flex justify-between items-center">
                                                    <p className="font-bold text-slate-800 text-sm">{dmg.inventoryName}</p>
                                                    <span className="bg-orange-200 text-orange-900 font-bold px-2 py-0.5 rounded">{dmg.quantity} {dmg.unit || "szt."}</span>
                                                </div>
                                                <p className="text-slate-600 italic">Opis: {dmg.description}</p>
                                            </div>); })}
                                    </div>)}

                                {activeTab === "EXPENSES" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-emerald-800 uppercase pb-1 border-b">Drobne wydatki i naprawy na budowie:</p>
                                        {(selectedCloseout.siteExpensesList || []).length === 0 ? (<p className="text-sm italic text-slate-500 p-3">Brak zarejestrowanych drobnych wydatków z tej budowy.</p>) : ((_f = selectedCloseout.siteExpensesList) === null || _f === void 0 ? void 0 : _f.map(function (exp, idx) { return (<div key={idx} className="p-3.5 bg-white border rounded-xl flex justify-between items-center text-xs shadow-sm">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="font-bold text-slate-800 text-sm">{exp.title}</p>
                                                            <span className="text-[9px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded uppercase font-bold">{exp.category || "OGÓLNE"}</span>
                                                        </div>
                                                        <p className="text-[10px] text-slate-500 mt-0.5">📅 {exp.date || "-"} • Wprowadził: <b>{exp.reportedByName || "Pracownik"}</b></p>
                                                        {exp.notes && <p className="text-slate-600 italic mt-0.5">💬 {exp.notes}</p>}
                                                    </div>
                                                    <span className="text-sm font-black text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                                                        {exp.amount} zł
                                                    </span>
                                                </div>); }))}
                                    </div>)}

                                {activeTab === "CLAIMS" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-slate-500 uppercase pb-1 border-b">Sprawy w Sądzie CLS:</p>
                                        {(selectedCloseout.claimsList || []).length === 0 ? <p className="text-sm italic text-slate-500 p-3">Brak spraw.</p> : selectedCloseout.claimsList.map(function (claim, idx) { return (<div key={idx} className="p-3 bg-white border rounded-xl flex justify-between items-center text-sm">
                                                <span className="font-bold text-slate-800">{claim.inventoryName}</span>
                                                <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-black uppercase">{claim.status}</span>
                                            </div>); })}
                                    </div>)}

                                {activeTab === "DETECTIVE" && (<div className="space-y-2">
                                        <p className="text-xs font-bold text-slate-500 uppercase pb-1 border-b">Usterki & Naprawy serwisowe po zwrocie:</p>
                                        {(selectedCloseout.detectiveList || []).length === 0 ? <p className="text-sm italic text-slate-500 p-3">Brak awarii.</p> : selectedCloseout.detectiveList.map(function (item, idx) { return (<div key={idx} className="p-3.5 bg-orange-50/70 border border-orange-200 rounded-xl text-xs space-y-1.5 shadow-sm">
                                                <div className="flex justify-between items-center">
                                                    <div>
                                                        <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                                                        <p className="text-[10px] text-slate-500 font-mono">Nr Mag: {item.inventoryNumber || "-"}</p>
                                                    </div>
                                                    <span className={"text-[10px] font-black px-2 py-0.5 rounded uppercase ".concat(item.isRepaired || item.status === "sprawne"
                        ? "bg-green-100 text-green-800 border border-green-200"
                        : "bg-red-100 text-red-800 border border-red-200")}>
                                                        {item.isRepaired || item.status === "sprawne" ? "✅ Naprawione w serwisie" : "\u26A0\uFE0F W bazie: ".concat(item.status || "Uszkodzone")}
                                                    </span>
                                                </div>
                                                <div className="p-2 bg-white rounded-lg border text-slate-700 leading-relaxed">
                                                    {item.failureDescription}
                                                </div>
                                                {item.repairCost ? (<p className="text-xs font-black text-blue-700">
                                                        🔧 Koszt naprawy serwisowej: {item.repairCost} zł
                                                    </p>) : null}
                                            </div>); })}
                                    </div>)}
                            </div>

                            {/* SEKCJA UWAG I OŚWIADCZENIA KIEROWNIKA BUDOWY */}
                            <div className="p-4 bg-amber-50 border-t border-amber-200">
                                {selectedCloseout.status === "OCZEKUJE_NA_KIEROWNIKA" && !canManageGlobally ? (<div className="space-y-2">
                                        <div className="flex justify-between items-center">
                                            <label className="text-xs font-black uppercase text-amber-900 tracking-wider flex items-center gap-1.5">
                                                <span>✍️</span> Twoje uwagi i wyjaśnienia do rozliczenia (Kierownik Budowy):
                                            </label>
                                            <button onClick={handleSaveManagerNotes} disabled={isSavingNotes} className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1 rounded-lg text-[10px] uppercase transition shadow-sm">
                                                {isSavingNotes ? "Zapisuję..." : "💾 Zapisz same uwagi"}
                                            </button>
                                        </div>
                                        <textarea rows={3} value={managerNotes} onChange={function (e) { return setManagerNotes(e.target.value); }} placeholder="Możesz tutaj dopisać swoje uwagi, uzasadnienie pozostawienia sprzętu u inwestora, odniesienie do kosztów napraw lub zastrzeżenia przed złożeniem podpisu..." className="w-full text-xs font-medium text-slate-800 bg-white border border-amber-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-amber-500 transition shadow-inner"/>
                                        <p className="text-[10px] text-amber-700 italic">Twoje uwagi zostaną dołączone do oficjalnego raportu i przesłane do Dyrekcji oraz Prezesa.</p>
                                    </div>) : (<div className="text-xs space-y-1">
                                        <p className="font-bold text-amber-900 flex items-center gap-1.5">
                                            <span>✍️</span> Uwagi / Oświadczenie Kierownika Budowy ({selectedCloseout.managerName || "Kierownik"}):
                                        </p>
                                        <p className="text-slate-700 italic bg-white p-3 rounded-lg border border-amber-200 leading-relaxed">
                                            {selectedCloseout.managerNotes || managerNotes || "Kierownik nie wniósł dodatkowych zastrzeżeń do audytu (zgodność pełna)."}
                                        </p>
                                    </div>)}
                            </div>

                            {/* STOPKA Z PRZYCISKAMI PODPISU */}
                            <div className="p-5 border-t bg-slate-100 flex flex-col sm:flex-row justify-between items-center gap-4">
                                <div className="text-xs space-y-1">
                                    <p className="font-black text-slate-600 uppercase">Status sprawy:</p>
                                    <p className="text-slate-500">Zgłosił: <b>{selectedCloseout.initiatedByName}</b></p>
                                    {selectedCloseout.managerName && <p className="text-slate-500">Kierownik: <b>{selectedCloseout.managerName}</b></p>}
                                </div>

                                <div className="flex gap-2 w-full sm:w-auto flex-wrap justify-end">
                                    <button onClick={function () { return setIsPrintModalOpen(true); }} className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-3 rounded-xl transition flex items-center gap-1.5 shadow-md cursor-pointer" title="Otwórz oficjalny podgląd arkusza A4 i wydrukuj do PDF bez pasków bocznych">
                                        <span>👁️</span> Podgląd Raportu (PDF)
                                    </button>

                                    {/* PRZYCISK WERYFIKACJI LIKWIDACJI DLA MAGAZYNIERA */}
                                    <button onClick={function () { return setIsLiquidationModalOpen(true); }} className="bg-red-700 hover:bg-red-600 text-white text-xs font-bold px-4 py-3 rounded-xl transition flex items-center gap-1.5 shadow-md cursor-pointer" title="Weryfikacja stanów magazynowych przed zdjęciem strat i wydruk Protokołu Likwidacji (PL)">
                                        <span>⚖️</span> Weryfikacja Likwidacji (PL)
                                    </button>

                                    {canManageGlobally && (<>
                                            <button onClick={function () { return handleRevertToDraft(selectedCloseout); }} disabled={isProcessing} className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold px-3 py-3 rounded-xl transition flex items-center gap-1" title="Cofnij do szkicu roboczego, jeśli za parę dni ma zjechać zaległy sprzęt">
                                                <span>↩️</span> Cofnij do edycji (Czeka na sprzęt)
                                            </button>
                                            <button onClick={function () { return handleCancelCloseout(selectedCloseout); }} disabled={isProcessing} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold px-3 py-3 rounded-xl transition flex items-center gap-1" title="Całkowicie skasuj rozliczenie i przywróć budowę">
                                                <span>🗑️</span> Anuluj
                                            </button>
                                        </>)}

                                    {isSandboxActive && (<button onClick={function () { return handleSendTestEmail(selectedCloseout); }} disabled={isProcessing} className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold px-4 py-3 rounded-xl transition">
                                            🧪 Testuj e-mail PDF
                                        </button>)}

                                    {selectedCloseout.status === "OCZEKUJE_NA_KIEROWNIKA" && !canManageGlobally && (<button onClick={function () {
                    setManagerDeclarationChecked(false);
                    setIsManagerSignModalOpen(true);
                }} disabled={isProcessing} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-black px-6 py-3 rounded-xl shadow-lg uppercase text-xs tracking-wider flex items-center gap-2 justify-center">
                                            <span>✍️</span> Podpisz i wyślij do Zarządu
                                        </button>)}

                                    {selectedCloseout.status === "OCZEKUJE_NA_DYREKCJE" && canManageGlobally && (<button onClick={function () {
                    setDirectorDeclarationChecked(false);
                    setIsDirectorSignModalOpen(true);
                }} disabled={isProcessing} className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white font-black px-6 py-3 rounded-xl shadow-lg uppercase text-xs tracking-wider flex items-center gap-2 justify-center">
                                            <span>🔒</span> Autoryzuj i Zamknij Projekt
                                        </button>)}
                                </div>
                            </div>

                        </div>)}
                </div>
            </div>

            {/* MODAL PODPISU CYFROWEGO DLA KIEROWNIKA BUDOWY */}
            {isManagerSignModalOpen && selectedCloseout && (<div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white max-w-2xl w-full rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
                        {/* NAGŁÓWEK MODALA */}
                        <div className="p-6 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800">
                            <div className="flex items-center gap-3">
                                <span className="text-3xl bg-blue-600/30 w-12 h-12 rounded-2xl flex items-center justify-center border border-blue-500/40">✍️</span>
                                <div>
                                    <h3 className="text-lg font-black tracking-tight">Złożenie Podpisu Cyfrowego Kierownika</h3>
                                    <p className="text-xs text-blue-300 font-medium">Projekt: <b>{selectedCloseout.siteName}</b></p>
                                </div>
                            </div>
                            <button onClick={function () { return setIsManagerSignModalOpen(false); }} className="text-slate-400 hover:text-white text-xl font-bold p-2">
                                &times;
                            </button>
                        </div>

                        {/* TREŚĆ MODALA */}
                        <div className="p-6 space-y-4 overflow-y-auto text-xs">
                            {/* BILANS ROZLICZENIA */}
                            <div className="bg-slate-50 border rounded-2xl p-4 space-y-2">
                                <p className="font-black text-slate-700 uppercase tracking-wide text-[10px]">Bilans końcowy projektu do zatwierdzenia:</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-bold text-slate-800">
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-red-600 block uppercase">Straty (Długi):</span>
                                        <b className="text-sm text-red-700">{((_g = selectedCloseout.financialSummary) === null || _g === void 0 ? void 0 : _g.totalLossCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-amber-600 block uppercase">U Inwestora:</span>
                                        <b className="text-sm text-amber-700">{((_h = selectedCloseout.financialSummary) === null || _h === void 0 ? void 0 : _h.totalDisputedCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-slate-500 block uppercase">Złomowanie:</span>
                                        <b className="text-sm text-slate-700">{((_j = selectedCloseout.financialSummary) === null || _j === void 0 ? void 0 : _j.totalScrappedCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-blue-600 block uppercase">Naprawy serwisowe:</span>
                                        <b className="text-sm text-blue-700">{((_k = selectedCloseout.financialSummary) === null || _k === void 0 ? void 0 : _k.totalRepairsCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-emerald-600 block uppercase">Wydatki budowy:</span>
                                        <b className="text-sm text-emerald-700">{((_l = selectedCloseout.financialSummary) === null || _l === void 0 ? void 0 : _l.totalExpensesCost) || 0} zł</b>
                                    </div>
                                </div>
                            </div>

                            {/* OŚWIADCZENIE / UWAGI KIEROWNIKA */}
                            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl space-y-1">
                                <p className="font-black text-amber-900 uppercase text-[10px]">Twoje oświadczenie / uwagi kierownika do raportu:</p>
                                <p className="text-slate-800 italic bg-white p-2.5 rounded-xl border border-amber-200 leading-relaxed">
                                    {managerNotes || selectedCloseout.managerNotes || "Brak dodatkowych zastrzeżeń — potwierdzam pełną zgodność ze stanem audytu."}
                                </p>
                            </div>

                            {/* CERTYFIKAT TOŻSAMOŚCI PODPISU CYFROWEGO */}
                            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2">
                                <p className="font-black text-blue-950 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                                    <span>🔒</span> Certyfikat Tożsamości Podpisu Cyfrowego (PESAM ID):
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-700">
                                    <p>Sygnatariusz: <b className="text-slate-900">{user === null || user === void 0 ? void 0 : user.firstName} {user === null || user === void 0 ? void 0 : user.lastName}</b></p>
                                    <p>Adres e-mail: <b className="text-slate-900">{user === null || user === void 0 ? void 0 : user.email}</b></p>
                                    <p>Rola: <b className="text-blue-800">Kierownik Budowy</b></p>
                                    <p>Data podpisu: <b className="text-slate-900">{new Date().toLocaleDateString("pl-PL")} {new Date().toLocaleTimeString("pl-PL")}</b></p>
                                </div>
                            </div>

                            {/* KLAUZULA OŚWIADCZENIA WOLI - CHECKBOX */}
                            <label className="flex items-start gap-3 p-4 bg-slate-100 hover:bg-slate-200/70 border border-slate-300 rounded-2xl cursor-pointer transition select-none">
                                <input type="checkbox" checked={managerDeclarationChecked} onChange={function (e) { return setManagerDeclarationChecked(e.target.checked); }} className="w-5 h-5 mt-0.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"/>
                                <span className="text-xs text-slate-800 font-semibold leading-relaxed">
                                    Oświadczam, że zapoznałem się z audytem sprzętu budowy <b>{selectedCloseout.siteName}</b>, potwierdzam zgodność rozliczenia i składam niniejszy podpis cyfrowy w celu przekazania sprawy do ostatecznej autoryzacji przez Zarząd i Dyrekcję.
                                </span>
                            </label>
                        </div>

                        {/* STOPKA MODALA */}
                        <div className="p-5 border-t bg-slate-100 flex justify-end gap-3 items-center">
                            <button type="button" onClick={function () { return setIsManagerSignModalOpen(false); }} className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition">
                                Anuluj / Wróć
                            </button>
                            <button type="button" onClick={handleSignAsManager} disabled={!managerDeclarationChecked || isProcessing} className={"px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg transition flex items-center gap-2 ".concat(managerDeclarationChecked && !isProcessing
                ? "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/30"
                : "bg-slate-300 text-slate-500 cursor-not-allowed")}>
                                {isProcessing ? "Rejestracja podpisu..." : "✍️ Złóż Podpis Cyfrowy"}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL OSTATECZNEJ AUTORYZACJI DLA DYREKCJI / ZARZĄDU */}
            {isDirectorSignModalOpen && selectedCloseout && (<div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white max-w-2xl w-full rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
                        {/* NAGŁÓWEK MODALA */}
                        <div className="p-6 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800">
                            <div className="flex items-center gap-3">
                                <span className="text-3xl bg-green-600/30 w-12 h-12 rounded-2xl flex items-center justify-center border border-green-500/40">🔒</span>
                                <div>
                                    <h3 className="text-lg font-black tracking-tight">Ostateczna Autoryzacja i Zamknięcie Projektu</h3>
                                    <p className="text-xs text-green-300 font-medium">Budowa: <b>{selectedCloseout.siteName}</b></p>
                                </div>
                            </div>
                            <button onClick={function () { return setIsDirectorSignModalOpen(false); }} className="text-slate-400 hover:text-white text-xl font-bold p-2">
                                &times;
                            </button>
                        </div>

                        {/* TREŚĆ MODALA */}
                        <div className="p-6 space-y-4 overflow-y-auto text-xs">
                            <div className="bg-slate-50 border rounded-2xl p-4 space-y-2">
                                <p className="font-black text-slate-700 uppercase tracking-wide text-[10px]">Podsumowanie bilansu finansowego:</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-bold text-slate-800">
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-red-600 block uppercase">Straty (Odpis):</span>
                                        <b className="text-sm text-red-700">{((_m = selectedCloseout.financialSummary) === null || _m === void 0 ? void 0 : _m.totalLossCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-amber-600 block uppercase">U Inwestora:</span>
                                        <b className="text-sm text-amber-700">{((_o = selectedCloseout.financialSummary) === null || _o === void 0 ? void 0 : _o.totalDisputedCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-slate-500 block uppercase">Złomowane:</span>
                                        <b className="text-sm text-slate-700">{((_p = selectedCloseout.financialSummary) === null || _p === void 0 ? void 0 : _p.totalScrappedCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-blue-600 block uppercase">Naprawy serwisowe:</span>
                                        <b className="text-sm text-blue-700">{((_q = selectedCloseout.financialSummary) === null || _q === void 0 ? void 0 : _q.totalRepairsCost) || 0} zł</b>
                                    </div>
                                    <div className="p-2.5 bg-white border rounded-xl">
                                        <span className="text-[10px] text-emerald-600 block uppercase">Wydatki budowy:</span>
                                        <b className="text-sm text-emerald-700">{((_r = selectedCloseout.financialSummary) === null || _r === void 0 ? void 0 : _r.totalExpensesCost) || 0} zł</b>
                                    </div>
                                </div>
                            </div>

                            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl space-y-1">
                                <p className="font-black text-blue-950 uppercase text-[10px]">Podpis i oświadczenie Kierownika Budowy:</p>
                                <p className="text-slate-800 font-bold">Kierownik: {selectedCloseout.managerName || "Brak"}</p>
                                <p className="text-slate-700 italic bg-white p-2.5 rounded-xl border border-blue-200 leading-relaxed">
                                    {selectedCloseout.managerNotes || "Kierownik złożył podpis bez dodatkowych zastrzeżeń."}
                                </p>
                            </div>

                            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                                <p className="font-black text-emerald-950 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                                    <span>🔒</span> Sygnatura Autoryzacji Zarządu (Zamykający):
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-700">
                                    <p>Osoba autoryzująca: <b className="text-slate-900">{user === null || user === void 0 ? void 0 : user.firstName} {user === null || user === void 0 ? void 0 : user.lastName}</b></p>
                                    <p>Adres e-mail: <b className="text-slate-900">{user === null || user === void 0 ? void 0 : user.email}</b></p>
                                    <p>Rola: <b className="text-emerald-800">Dyrekcja / Prezes Zarządu</b></p>
                                    <p>Data autoryzacji: <b className="text-slate-900">{new Date().toLocaleDateString("pl-PL")} {new Date().toLocaleTimeString("pl-PL")}</b></p>
                                </div>
                            </div>

                            <label className="flex items-start gap-3 p-4 bg-slate-100 hover:bg-slate-200/70 border border-slate-300 rounded-2xl cursor-pointer transition select-none">
                                <input type="checkbox" checked={directorDeclarationChecked} onChange={function (e) { return setDirectorDeclarationChecked(e.target.checked); }} className="w-5 h-5 mt-0.5 text-green-600 rounded border-slate-300 focus:ring-green-500 cursor-pointer"/>
                                <span className="text-xs text-slate-800 font-semibold leading-relaxed">
                                    Jako Dyrekcja / Zarząd oświadczam, że akceptuję niniejszy raport rozliczenia końcowego, autoryzuję oficjalne zamknięcie budowy <b>{selectedCloseout.siteName}</b> w PESAM Cloud, zatwierdzam spisanie strat w koszty oraz zlecam wysyłkę protokołu do druku dla biura.
                                </span>
                            </label>
                        </div>

                        {/* STOPKA MODALA */}
                        <div className="p-5 border-t bg-slate-100 flex justify-end gap-3 items-center">
                            <button type="button" onClick={function () { return setIsDirectorSignModalOpen(false); }} className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition">
                                Anuluj / Wróć
                            </button>
                            <button type="button" onClick={handleSignAsDirector} disabled={!directorDeclarationChecked || isProcessing} className={"px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg transition flex items-center gap-2 ".concat(directorDeclarationChecked && !isProcessing
                ? "bg-green-600 hover:bg-green-700 text-white shadow-green-500/30"
                : "bg-slate-300 text-slate-500 cursor-not-allowed")}>
                                {isProcessing ? "Zamykanie projektu..." : "🔒 Autoryzuj i Zamknij Projekt"}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* DEDYKOWANY PODGLĄD I WYDRUK CZYSTEGO RAPORTU A4 (BEZ SIDEBARA) */}
            {selectedCloseout && (<PrintableCloseoutReport_1.default closeout={selectedCloseout} isOpen={isPrintModalOpen} onClose={function () { return setIsPrintModalOpen(false); }}/>)}

            {/* OKNO WERYFIKACJI LIKWIDACJI DLA MAGAZYNIERA + WYDRUK PROTOKOŁU PL */}
            {selectedCloseout && (<LiquidationModal_1.default isOpen={isLiquidationModalOpen} onClose={function () { return setIsLiquidationModalOpen(false); }} siteId={selectedCloseout.siteId} siteName={selectedCloseout.siteName} closeoutId={selectedCloseout.id} managerName={selectedCloseout.managerName} directorName={selectedCloseout.directorName} initialDebts={selectedCloseout.debtsList || []} onLiquidationComplete={function () {
                fetchCloseouts();
            }}/>)}
        </div>);
}
