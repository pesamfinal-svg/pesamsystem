// src/app/(dashboard)/dashboard/claims/page.tsx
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
exports.default = ClaimsCenter;
var react_1 = require("react");
var link_1 = require("next/link");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
// Sztywne pytania awaryjne dla Kierownika (Fail-safe)
var BACKUP_QUESTIONS = [
    "W jakich dokładnie okolicznościach doszło do uszkodzenia tego sprzętu na budowie i kto na nim wtedy pracował?",
    "Czy sprzęt był używany zgodnie z przeznaczeniem i instrukcją obsługi?",
    "Czy na budowie były podejmowane jakiekolwiek próby samodzielnej naprawy lub rozkręcania urządzenia?",
    "Czy przed wystąpieniem usterki były jakieś sygnały ostrzegawcze (np. przegrzewanie się, spadek mocy)?"
];
// ─── POMOCNICZA FUNKCJA FETCH Z LIMITU CZASOWEGO 60 SEKUND (DLA SĄDU) ───
var fetchWithTimeout = function (resource_1) {
    var args_1 = [];
    for (var _i = 1; _i < arguments.length; _i++) {
        args_1[_i - 1] = arguments[_i];
    }
    return __awaiter(void 0, __spreadArray([resource_1], args_1, true), void 0, function (resource, options) {
        var _a, timeout, controller, id, response, error_1;
        if (options === void 0) { options = {}; }
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _a = options.timeout, timeout = _a === void 0 ? 60000 : _a;
                    controller = new AbortController();
                    id = setTimeout(function () { return controller.abort(); }, timeout);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetch(resource, __assign(__assign({}, options), { signal: controller.signal }))];
                case 2:
                    response = _b.sent();
                    clearTimeout(id);
                    return [2 /*return*/, response];
                case 3:
                    error_1 = _b.sent();
                    clearTimeout(id);
                    throw error_1;
                case 4: return [2 /*return*/];
            }
        });
    });
};
function ClaimsCenter() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)([]), claims = _a[0], setClaims = _a[1];
    var _b = (0, react_1.useState)(null), selectedClaim = _b[0], setSelectedClaim = _b[1];
    var _c = (0, react_1.useState)(true), loading = _c[0], setLoading = _c[1];
    var _d = (0, react_1.useState)("AKTYWNE"), activeTab = _d[0], setActiveTab = _d[1];
    var _e = (0, react_1.useState)(""), messageText = _e[0], setMessageText = _e[1];
    var _f = (0, react_1.useState)(false), isSending = _f[0], setIsSending = _f[1];
    // KIEROWNIK CHAT Z AI
    var _g = (0, react_1.useState)([]), aiMessages = _g[0], setAiMessages = _g[1];
    var _h = (0, react_1.useState)(false), aiLoading = _h[0], setAiLoading = _h[1];
    var _j = (0, react_1.useState)(null), daysOnSite = _j[0], setDaysOnSite = _j[1];
    // TRYB AWARYJNY (FAIL-SAFE)
    var _k = (0, react_1.useState)(null), backupStep = _k[0], setBackupStep = _k[1];
    var _l = (0, react_1.useState)([]), backupAnswers = _l[0], setBackupAnswers = _l[1];
    // MODALE (SZEF)
    var _m = (0, react_1.useState)(false), isVerdictModalOpen = _m[0], setIsVerdictModalOpen = _m[1];
    var _o = (0, react_1.useState)(false), isHistoryModalOpen = _o[0], setIsHistoryModalOpen = _o[1];
    var _p = (0, react_1.useState)({ internal: "", warehouse: "" }), verdictData = _p[0], setVerdictData = _p[1];
    var chatEndRef = (0, react_1.useRef)(null);
    var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, allClaims, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!user)
                        return [2 /*return*/];
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "claims"), (0, firestore_1.orderBy)("createdAt", "desc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    allClaims = snap.docs.map(function (d) {
                        var data = d.data();
                        return __assign(__assign({ id: d.id }, data), { assignedManagers: data.assignedManagers || [], messages: data.messages || [] });
                    });
                    // Zabezpieczenie widoczności: Kierownik widzi tylko swoje sprawy
                    if (!canViewAllClaims) {
                        allClaims = allClaims.filter(function (c) { return c.assignedManagers.includes(user.uid) || c.reportedBy === user.uid; });
                    }
                    setClaims(allClaims);
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd pobierania:", error_2);
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () { if (user)
        fetchData(); }, [user]);
    (0, react_1.useEffect)(function () { var _a; (_a = chatEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" }); }, [selectedClaim === null || selectedClaim === void 0 ? void 0 : selectedClaim.messages, aiMessages]);
    // --- ZABEZPIECZENIE I WALIDACJA REAC-HOOKS (EARLY RETURN) ---
    if (!user)
        return <div className="p-10 text-center animate-pulse text-slate-500 italic">Ładowanie profilu użytkownika...</div>;
    var canManageClaims = (0, permissions_1.hasPermission)("manageClaims", user.rolePermissions, user.permissionOverrides);
    var canManageClaimsFinal = (0, permissions_1.hasPermission)("manageClaimsFinal", user.rolePermissions, user.permissionOverrides);
    var canViewAllClaims = (0, permissions_1.hasPermission)("viewAllClaims", user.rolePermissions, user.permissionOverrides);
    // ZABEZPIECZENIE: Znak zapytania przy user?.roleId
    var chatRoleName = canManageClaims ? "DYREKCJA" : (user === null || user === void 0 ? void 0 : user.roleId) === "magazynier" ? "MAGAZYN" : "KIEROWNIK";
    // OBLICZANIE ILE DNI SPRZĘT BYŁ NA BUDOWIE (Odczyt z indywidualnej historii urządzenia)
    var calculateDaysOnSite = function (claim) { return __awaiter(_this, void 0, void 0, function () {
        var historySnap, history_2, issueDateStr, _i, history_1, entry, issueDate, currentDate, diffTime, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory/".concat(claim.inventoryId, "/history")), (0, firestore_1.orderBy)("date", "desc")))];
                case 1:
                    historySnap = _a.sent();
                    history_2 = historySnap.docs.map(function (d) { return d.data(); });
                    issueDateStr = null;
                    for (_i = 0, history_1 = history_2; _i < history_1.length; _i++) {
                        entry = history_1[_i];
                        if (entry.type === "WYDANIE" || entry.type === "DOSTAWA_BEZP" || entry.type === "ZAKUP") {
                            issueDateStr = entry.documentDate || entry.date;
                            break; // Znaleźliśmy najświeższe wydanie w teren, przerywamy!
                        }
                    }
                    if (issueDateStr) {
                        issueDate = new Date(issueDateStr);
                        currentDate = new Date(claim.createdAt);
                        diffTime = Math.abs(currentDate.getTime() - issueDate.getTime());
                        return [2 /*return*/, Math.ceil(diffTime / (1000 * 60 * 60 * 24))];
                    }
                    return [3 /*break*/, 3];
                case 2:
                    e_1 = _a.sent();
                    console.error("Błąd obliczania dni:", e_1);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/, null];
            }
        });
    }); };
    var handleSelectClaim = function (claim) { return __awaiter(_this, void 0, void 0, function () {
        var isMyInvestigation, days, existingMessages, lastAiMsg;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setSelectedClaim(claim);
                    setAiMessages([]);
                    setBackupStep(null);
                    setBackupAnswers([]);
                    // PANCERNE ZABEZPIECZENIE: Zawsze odblokowujemy pole wpisywania przy wejściu w sprawę
                    setAiLoading(false);
                    isMyInvestigation = claim.status === "NOWA" && claim.assignedManagers.includes(user.uid);
                    if (!isMyInvestigation) return [3 /*break*/, 2];
                    return [4 /*yield*/, calculateDaysOnSite(claim)];
                case 1:
                    days = _a.sent();
                    setDaysOnSite(days);
                    existingMessages = claim.messages || [];
                    lastAiMsg = existingMessages[existingMessages.length - 1];
                    if (lastAiMsg && lastAiMsg.senderRole === "AI") {
                        setAiMessages([{ role: "assistant", content: lastAiMsg.text }]);
                    }
                    else {
                        setBackupStep(0);
                        setAiMessages([{ role: "assistant", content: "[TRYB AWARYJNY S\u0118DZIEGO] Witaj Kierowniku. Rozpoczynamy procedur\u0119 wyja\u015Bniaj\u0105c\u0105.\n\nPytanie 1: ".concat(BACKUP_QUESTIONS[0]) }]);
                    }
                    _a.label = 2;
                case 2: return [2 /*return*/];
            }
        });
    }); };
    // WYSYŁANIE WIADOMOŚCI W WYWIADZIE KIEROWNIK ➔ AI
    var handleSendToAi = function () { return __awaiter(_this, void 0, void 0, function () {
        var updatedMessages, userAnsw, currentAnswers, nextStep, manualReport, activeInterrogationMessages, res, data, newAiMsg, err_1, startingStep, fallbackQ;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!messageText.trim() || !selectedClaim)
                        return [2 /*return*/];
                    setAiLoading(true);
                    updatedMessages = __spreadArray(__spreadArray([], aiMessages, true), [{ role: "user", content: messageText }], false);
                    setAiMessages(updatedMessages);
                    userAnsw = messageText;
                    setMessageText("");
                    if (!(backupStep !== null)) return [3 /*break*/, 4];
                    currentAnswers = __spreadArray(__spreadArray([], backupAnswers, true), [userAnsw], false);
                    setBackupAnswers(currentAnswers);
                    nextStep = backupStep + 1;
                    if (!(nextStep < BACKUP_QUESTIONS.length)) return [3 /*break*/, 1];
                    setBackupStep(nextStep);
                    setAiMessages(__spreadArray(__spreadArray([], updatedMessages, true), [{ role: "assistant", content: "Pytanie ".concat(nextStep + 1, ": ").concat(BACKUP_QUESTIONS[nextStep]) }], false));
                    setAiLoading(false);
                    return [3 /*break*/, 3];
                case 1:
                    manualReport = "RAPORT KO\u0143COWY S\u0118DZIEGO (TRYB AWARYJNY):\nUrz\u0105dzenie: ".concat(selectedClaim.inventoryName, "\nBudowa: ").concat(selectedClaim.siteName, "\nUstalenia z Kierownikiem:\n- Okoliczno\u015Bci awarii: ").concat(currentAnswers[0], "\n- Zgodno\u015B\u0107 z instrukcj\u0105: ").concat(currentAnswers[1], "\n- Pr\u00F3by naprawy: ").concat(currentAnswers[2], "\n- Sygna\u0142y przed usterk\u0105: ").concat(currentAnswers[3]);
                    return [4 /*yield*/, finalizeInvestigation(manualReport, updatedMessages)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3: return [3 /*break*/, 13];
                case 4:
                    _a.trys.push([4, 11, 12, 13]);
                    activeInterrogationMessages = updatedMessages.map(function (m) { return ({
                        role: m.role,
                        content: m.content
                    }); });
                    return [4 /*yield*/, fetchWithTimeout("/api/claims-ai-investigate", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                inventoryName: selectedClaim.inventoryName,
                                inventoryNumber: selectedClaim.inventoryNumber,
                                siteName: selectedClaim.siteName,
                                warehouseNotes: selectedClaim.description,
                                daysOnSite: daysOnSite,
                                messages: activeInterrogationMessages,
                                isInitial: false,
                                role: "KIEROWNIK"
                            }),
                            timeout: 60000
                        })];
                case 5:
                    res = _a.sent();
                    if (!res.ok) return [3 /*break*/, 9];
                    return [4 /*yield*/, res.json()];
                case 6:
                    data = _a.sent();
                    newAiMsg = { role: "assistant", content: data.reply };
                    setAiMessages(__spreadArray(__spreadArray([], updatedMessages, true), [newAiMsg], false));
                    if (!data.isComplete) return [3 /*break*/, 8];
                    return [4 /*yield*/, finalizeInvestigation(data.caseContext, __spreadArray(__spreadArray([], updatedMessages, true), [newAiMsg], false))];
                case 7:
                    _a.sent();
                    _a.label = 8;
                case 8: return [3 /*break*/, 10];
                case 9: throw new Error("AI Offline");
                case 10: return [3 /*break*/, 13];
                case 11:
                    err_1 = _a.sent();
                    startingStep = 0;
                    if (updatedMessages.length >= 5) {
                        startingStep = 3;
                    }
                    else if (updatedMessages.length >= 3) {
                        startingStep = 2;
                    }
                    else if (updatedMessages.length >= 1) {
                        startingStep = 1;
                    }
                    setBackupStep(startingStep);
                    fallbackQ = BACKUP_QUESTIONS[startingStep];
                    setAiMessages(__spreadArray(__spreadArray([], updatedMessages, true), [{ role: "assistant", content: "\u26A0\uFE0F Serwer AI przesta\u0142 odpowiada\u0107. Prze\u0142\u0105czam na tryb awaryjny.\n\nPytanie: ".concat(fallbackQ) }], false));
                    return [3 /*break*/, 13];
                case 12:
                    setAiLoading(false);
                    return [7 /*endfinally*/];
                case 13: return [2 /*return*/];
            }
        });
    }); };
    var finalizeInvestigation = function (reportText, chatHistory) { return __awaiter(_this, void 0, void 0, function () {
        var existingMessages, formattedKierownikMessages, finalMergedMessages, emailErr_1, e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedClaim)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, , 8]);
                    existingMessages = selectedClaim.messages || [];
                    formattedKierownikMessages = chatHistory.map(function (m, idx) { return ({
                        id: "".concat(Date.now(), "-kierownik-").concat(idx),
                        senderId: m.role === "user" ? user.uid : "AI_SYSTEM",
                        senderName: m.role === "user" ? "".concat(user.firstName, " ").concat(user.lastName) : "Sędzia AI CLS 🤖",
                        senderRole: m.role === "user" ? "KIEROWNIK" : "AI",
                        text: m.content,
                        timestamp: new Date().toISOString(),
                        visibleToWarehouse: true
                    }); });
                    finalMergedMessages = __spreadArray(__spreadArray([], existingMessages, true), formattedKierownikMessages, true);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "claims", selectedClaim.id), {
                            status: "W_TOKU",
                            aiReport: reportText,
                            messages: finalMergedMessages
                        })];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 5, , 6]);
                    return [4 /*yield*/, fetch("/api/claims-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "CLAIM_FINISHED",
                                claimId: selectedClaim.claimId,
                                inventoryName: selectedClaim.inventoryName,
                                inventoryNumber: selectedClaim.inventoryNumber,
                                siteName: selectedClaim.siteName,
                                managerName: "".concat(user.firstName, " ").concat(user.lastName),
                                reportText: reportText
                            })
                        })];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 5:
                    emailErr_1 = _a.sent();
                    console.error("Błąd wysyłki e-mail o końcu wywiadu:", emailErr_1);
                    return [3 /*break*/, 6];
                case 6:
                    alert("🎉 Przesłuchanie zakończone! Raport oraz pełne zeznania zostały połączone i wysłane do Zarządu.");
                    setSelectedClaim(null);
                    fetchData();
                    return [3 /*break*/, 8];
                case 7:
                    e_2 = _a.sent();
                    alert("Błąd podczas kończenia przesłuchania i łączenia akt.");
                    return [3 /*break*/, 8];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var sendRegularMessage = function () { return __awaiter(_this, void 0, void 0, function () {
        var newMsg, e_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!messageText.trim() || !selectedClaim)
                        return [2 /*return*/];
                    setIsSending(true);
                    newMsg = {
                        id: Date.now().toString(),
                        senderId: user.uid,
                        senderName: "".concat(user.firstName, " ").concat(user.lastName),
                        senderRole: canManageClaims ? "DYREKCJA" : "KIEROWNIK",
                        text: messageText,
                        timestamp: new Date().toISOString(),
                        visibleToWarehouse: true
                    };
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "claims", selectedClaim.id), { messages: (0, firestore_1.arrayUnion)(newMsg) })];
                case 2:
                    _a.sent();
                    setSelectedClaim(__assign(__assign({}, selectedClaim), { messages: __spreadArray(__spreadArray([], (selectedClaim.messages || []), true), [newMsg], false) }));
                    setMessageText("");
                    return [3 /*break*/, 5];
                case 3:
                    e_3 = _a.sent();
                    console.error(e_3);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSending(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleVerdictSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var emailErr_2, emailErr_3, e_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedClaim)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 14, , 15]);
                    if (!canManageClaimsFinal) return [3 /*break*/, 7];
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "claims", selectedClaim.id), {
                            decisionInternal: verdictData.internal,
                            decisionWarehouse: verdictData.warehouse,
                            status: "ZAMKNIETA"
                        })];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 5, , 6]);
                    return [4 /*yield*/, fetch("/api/claims-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "VERDICT_FINAL",
                                claimId: selectedClaim.claimId,
                                inventoryName: selectedClaim.inventoryName,
                                inventoryNumber: selectedClaim.inventoryNumber,
                                siteName: selectedClaim.siteName,
                                managerUid: selectedClaim.assignedManagers[0]
                            })
                        })];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 5:
                    emailErr_2 = _a.sent();
                    console.error("Błąd wysyłki e-mail o wyroku ostatecznym:", emailErr_2);
                    return [3 /*break*/, 6];
                case 6:
                    alert("Wyrok ostateczny Szefa został ogłoszony. Sprawa zamknięta i zarchiwizowana.");
                    return [3 /*break*/, 13];
                case 7: return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "claims", selectedClaim.id), {
                        decisionInternalDyrektor: verdictData.internal,
                        decisionWarehouseDyrektor: verdictData.warehouse,
                        status: "DO_AKCEPTACJI",
                        verdictDyrektorAt: new Date().toISOString()
                    })];
                case 8:
                    _a.sent();
                    _a.label = 9;
                case 9:
                    _a.trys.push([9, 11, , 12]);
                    return [4 /*yield*/, fetch("/api/claims-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "VERDICT_DYREKTOR",
                                claimId: selectedClaim.claimId,
                                inventoryName: selectedClaim.inventoryName,
                                inventoryNumber: selectedClaim.inventoryNumber,
                                siteName: selectedClaim.siteName,
                                managerUid: selectedClaim.assignedManagers[0]
                            })
                        })];
                case 10:
                    _a.sent();
                    return [3 /*break*/, 12];
                case 11:
                    emailErr_3 = _a.sent();
                    console.error("Błąd wysyłki e-mail o wyroku Dyrektora:", emailErr_3);
                    return [3 /*break*/, 12];
                case 12:
                    alert("Wyrok I instancji Dyrektora został zapisany. Sprawa oczekuje na ostateczną decyzję Szefa.");
                    _a.label = 13;
                case 13:
                    setIsVerdictModalOpen(false);
                    fetchData();
                    setSelectedClaim(null);
                    return [3 /*break*/, 15];
                case 14:
                    e_4 = _a.sent();
                    alert("Błąd zapisu wyroku.");
                    return [3 /*break*/, 15];
                case 15: return [2 /*return*/];
            }
        });
    }); };
    var openVerdictModal = function () {
        if (!selectedClaim)
            return;
        if (canManageClaimsFinal && selectedClaim.status === "DO_AKCEPTACJI") {
            setVerdictData({
                internal: selectedClaim.decisionInternalDyrektor || "",
                warehouse: selectedClaim.decisionWarehouseDyrektor || ""
            });
        }
        else {
            setVerdictData({ internal: "", warehouse: "" });
        }
        setIsVerdictModalOpen(true);
    };
    var activeClaims = claims.filter(function (c) { return c.status !== "ZAMKNIETA"; });
    var archivedClaims = claims.filter(function (c) { return c.status === "ZAMKNIETA"; });
    var displayedClaims = activeTab === "AKTYWNE" ? activeClaims : archivedClaims;
    // INTELIGENTNE I BEZBŁĘDNE FILTROWANIE CZATU ROBOCZEGO (LIVE)
    var messages = (selectedClaim === null || selectedClaim === void 0 ? void 0 : selectedClaim.messages) || [];
    var lastAiSystemMsgIndex = messages.map(function (m) { return m.senderRole; }).lastIndexOf("AI");
    var liveMessages = lastAiSystemMsgIndex !== -1 ? messages.slice(lastAiSystemMsgIndex + 1) : messages;
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto h-[90vh] flex flex-col animate-fade-in relative">
            {/* PRZEŁĄCZNIK ZAKŁADEK CENTRUM SPRAW BUDOWY */}
            <div className="flex bg-slate-200 p-1.5 rounded-2xl w-fit mb-5 shadow-inner">
                <div className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white text-blue-700 shadow-sm flex items-center gap-2">
                    <span>⚖️</span> Uszkodzenia Sprzętu & Postępowania CLS
                </div>
                <link_1.default href="/dashboard/closeout-approvals" className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 hover:text-slate-900 transition flex items-center gap-2">
                    <span>✍️</span> Zatwierdzanie Zamknięć Budów
                </link_1.default>
            </div>

            <div className="flex items-center gap-4 mb-6">
                <div className="text-4xl shadow-lg bg-white w-14 h-14 flex items-center justify-center rounded-full">⚖️</div>
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tighter">Centrum Spraw Budowy</h1>
                    <p className="text-slate-500 text-sm font-medium italic">Postępowania wyjaśniające usterki (CLS) oraz zatwierdzanie rozliczeń i zamknięć budów</p>
                </div>
            </div>

            <div className="flex-1 flex gap-6 overflow-hidden relative">
                {/* 1. LISTA SPRAW */}
                <div className="w-1/3 bg-white rounded-3xl shadow-sm border border-slate-200 flex flex-col overflow-hidden font-sans font-medium">
                    <div className="flex bg-slate-100 p-2 m-4 rounded-xl shadow-inner">
                        <button onClick={function () { setActiveTab("AKTYWNE"); setSelectedClaim(null); }} className={"flex-1 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition ".concat(activeTab === 'AKTYWNE' ? 'bg-white text-blue-600 shadow' : 'text-slate-500')}>Wokanda ({activeClaims.length})</button>
                        <button onClick={function () { setActiveTab("ARCHIWUM"); setSelectedClaim(null); }} className={"flex-1 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition ".concat(activeTab === 'ARCHIWUM' ? 'bg-white text-slate-800 shadow' : 'text-slate-500')}>Archiwum ({archivedClaims.length})</button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3 pt-0">
                        {displayedClaims.length === 0 && <p className="text-center text-slate-400 mt-10 text-sm italic">Brak spraw.</p>}
                        {displayedClaims.map(function (claim) { return (<div key={claim.id} onClick={function () { return handleSelectClaim(claim); }} className={"p-4 border rounded-2xl cursor-pointer transition ".concat((selectedClaim === null || selectedClaim === void 0 ? void 0 : selectedClaim.id) === claim.id ? 'bg-blue-50 border-blue-400 shadow-md scale-[1.02]' : 'bg-white hover:border-slate-300 shadow-sm')}>
                                <div className="flex justify-between items-start mb-2">
                                    <span className="font-black text-slate-800 text-sm truncate">{claim.inventoryName}</span>
                                    <span className={"text-[10px] px-2 py-0.5 rounded font-black uppercase ".concat(claim.status === 'NOWA' ? 'bg-red-500 text-white animate-pulse' :
                claim.status === 'DO_AKCEPTACJI' ? 'bg-yellow-500 text-white animate-pulse' :
                    claim.status === 'W_TOKU' ? 'bg-orange-100 text-orange-700' : 'bg-slate-200 text-slate-600')}>
                                        {claim.status === "ZAMKNIETA" ? "ZAMKNIĘTA" : claim.status === "NOWA" ? "WYJAŚNIANIE" : claim.status === "DO_AKCEPTACJI" ? "U SZEFA" : claim.status}
                                    </span>
                                </div>
                                <p className="text-[10px] text-slate-500 font-mono italic">ID: {claim.claimId} • {claim.siteName}</p>
                            </div>); })}
                    </div>
                </div>

                {/* 2. OBSZAR ROZPRAWY */}
                <div className="w-2/3 bg-white rounded-3xl shadow-sm border border-slate-200 flex flex-col overflow-hidden relative">
                    {!selectedClaim ? (<div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                            <div className="text-6xl mb-4 opacity-20">🔨</div>
                            <p>Wybierz sprawę, aby otworzyć akta.</p>
                        </div>) : (<>
                            <div className="p-6 border-b bg-slate-50 shadow-sm z-10 flex justify-between items-center">
                                <div>
                                    <h2 className="text-xl font-black text-slate-800 uppercase">{selectedClaim.inventoryName} (Nr: {selectedClaim.inventoryNumber})</h2>
                                    <p className="text-xs font-bold text-red-600 mt-1">Zgłoszenie usterki: {selectedClaim.description}</p>
                                </div>

                                {/* PRZYCISKI AKCJI ZALEŻNE OD STATUSU I ROLI */}
                                <div className="flex gap-2">
                                    {selectedClaim.status !== "NOWA" && (<button onClick={function () { return setIsHistoryModalOpen(true); }} className="bg-purple-100 hover:bg-purple-200 text-purple-800 font-black px-4 py-2.5 rounded-xl border border-purple-200 text-xs shadow-sm transition">
                                            📄 Zobacz Przebieg Śledztwa
                                        </button>)}

                                    {/* Dyrektor może wydać wyrok I instancji, gdy sprawa jest W_TOKU */}
                                    {canManageClaims && !canManageClaimsFinal && selectedClaim.status === "W_TOKU" && (<button onClick={openVerdictModal} className="bg-red-600 hover:bg-red-700 text-white font-black px-5 py-2.5 rounded-xl shadow-lg transition text-xs">
                                            Wydaj Wyrok (I Instancja)
                                        </button>)}

                                    {/* Szef widzi przycisk orzekania ostatecznego zawsze, gdy sprawa jest W_TOKU lub DO_AKCEPTACJI */}
                                    {canManageClaimsFinal && (selectedClaim.status === "W_TOKU" || selectedClaim.status === "DO_AKCEPTACJI") && (<button onClick={openVerdictModal} className="bg-red-600 hover:bg-red-700 text-white font-black px-5 py-2.5 rounded-xl shadow-lg transition text-xs animate-pulse">
                                            {selectedClaim.status === "DO_AKCEPTACJI" ? "Zatwierdź / Zmień Wyrok" : "Wydaj Wyrok (Ostateczny)"}
                                        </button>)}
                                </div>
                            </div>

                            {/* SCENARIUSZ A: PRZESŁUCHANIE KIEROWNIKA PRZEZ AI */}
                            {selectedClaim.status === "NOWA" && selectedClaim.assignedManagers.includes(user.uid) && (<div className="flex-1 flex flex-col overflow-hidden bg-slate-900 text-slate-100">
                                    <div className="p-4 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
                                        <span className="text-[10px] font-black text-purple-400 uppercase tracking-widest animate-pulse">✨ Wstępne przesłuchanie techniczne prowadzone przez AI</span>
                                        {daysOnSite && <span className="text-[10px] font-bold text-slate-400 font-mono">Sprzęt był na budowie: {daysOnSite} dni</span>}
                                    </div>

                                    {/* Czat z AI */}
                                    <div className="flex-1 p-6 overflow-y-auto space-y-4">
                                        {aiMessages.map(function (msg, i) { return (<div key={i} className={"flex flex-col ".concat(msg.role === 'user' ? 'items-end' : 'items-start')}>
                                                <div className={"p-4 rounded-2xl max-w-[85%] text-sm leading-relaxed ".concat(msg.role === 'user' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-100 border border-slate-700')}>
                                                    <p className="text-[9px] uppercase tracking-widest font-black opacity-40 mb-1">{msg.role === 'user' ? 'Kierownik' : 'Sędzia AI PESAM'}</p>
                                                    <p className="whitespace-pre-wrap">{msg.content}</p>
                                                </div>
                                            </div>); })}
                                        <div ref={chatEndRef}/>
                                    </div>

                                    {/* Stopka wpisywania dla AI */}
                                    <div className="p-4 bg-slate-950 border-t border-slate-800 flex gap-3 items-center">
                                        <input type="text" disabled={aiLoading} value={messageText} onChange={function (e) { return setMessageText(e.target.value); }} onKeyDown={function (e) { return e.key === "Enter" && handleSendToAi(); }} placeholder={aiLoading ? "System analizuje Twoją odpowiedź..." : "Wpisz swoje wyjaśnienia i kliknij Enter..."} className="flex-1 p-3.5 bg-slate-900 border border-slate-800 rounded-xl text-sm outline-none focus:border-purple-500 text-white placeholder-slate-500 font-medium"/>
                                        <button onClick={handleSendToAi} disabled={aiLoading || !messageText.trim()} className="bg-purple-600 hover:bg-purple-700 text-white font-black px-6 py-3.5 rounded-xl transition">
                                            {aiLoading ? "..." : "Wyślij"}
                                        </button>
                                    </div>
                                </div>)}

                            {/* SCENARIUSZ B: SZEF / INNY UŻYTKOWNIK OTWIERA SPRAWĘ O STATUSIE "NOWA" (OCZEKIWANIĘ NA KIEROWNIKA) */}
                            {selectedClaim.status === "NOWA" && !selectedClaim.assignedManagers.includes(user.uid) && (<div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50 text-slate-500">
                                    <span className="text-5xl mb-4">⏳</span>
                                    <h4 className="text-lg font-black text-slate-700 uppercase">Oczekiwanie na wyjaśnienia</h4>
                                    <p className="text-sm max-w-md mt-2">
                                        Asystent AI CLS prowadzi obecnie wstępne przesłuchanie techniczne z Kierownikiem Budowy.
                                        Sprawa pojawi się na wokandzie i zostanie przekazana do Dyrekcji natychmiast po zakończeniu wywiadu.
                                    </p>
                                </div>)}

                            {/* SCENARIUSZ C: SPRAWA W TOKU / ZAKOŃCZONA (WIDOK PRZEBIEGU CZATU + PODSUMOWANIA) */}
                            {selectedClaim.status !== "NOWA" && (<div className="flex-1 flex flex-col overflow-hidden bg-slate-50/50">

                                    <div className="flex-1 p-6 overflow-y-auto space-y-4">

                                        {/* BOKS 1: DEDYKOWANE PODSUMOWANIE MAGAZYNU + ZDJĘCIA (NA GŁÓWNYM EKRANIE) */}
                                        {selectedClaim.caseContext && (<div className="bg-slate-100 border border-slate-200 p-5 rounded-2xl shadow-sm mb-4 animate-fade-in">
                                                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-1"><span>📋</span> 1. Ustalenia z Magazynierem (AI):</h4>
                                                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-semibold bg-white p-4 rounded-xl border border-slate-200">{selectedClaim.caseContext}</p>

                                                {/* Zdjęcia dowodowe na głównym ekranie */}
                                                {selectedClaim.evidencePhotos && selectedClaim.evidencePhotos.length > 0 && (<div className="mt-4 border-t border-slate-200/50 pt-4">
                                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">📸 Załączone dowody fotograficzne ({selectedClaim.evidencePhotos.length}):</p>
                                                        <div className="flex gap-2 overflow-x-auto pb-1">
                                                            {selectedClaim.evidencePhotos.map(function (url, i) { return (<a key={i} href={url} target="_blank" rel="noreferrer" className="shrink-0">
                                                                    <img src={url} alt={"Dow\u00F3d ".concat(i + 1)} className="w-20 h-20 rounded-xl object-cover border border-slate-200 shadow-sm hover:scale-105 transition-transform"/>
                                                                </a>); })}
                                                        </div>
                                                    </div>)}
                                            </div>)}

                                        {/* BOKS 2: DEDYKOWANE PODSUMOWANIE KIEROWNIKA (NA GŁÓWNYM EKRANIE) */}
                                        {selectedClaim.aiReport && (<div className="bg-purple-50 border border-purple-200 p-5 rounded-2xl shadow-sm animate-fade-in">
                                                <h4 className="text-xs font-black text-purple-900 uppercase tracking-widest mb-2 flex items-center gap-1"><span>✨</span> 2. Ustalenia z Kierownikiem Budowy (AI):</h4>
                                                <p className="text-xs text-purple-950 whitespace-pre-wrap leading-relaxed font-semibold bg-white p-4 rounded-xl border border-purple-200">{selectedClaim.aiReport}</p>
                                            </div>)}

                                        {/* PROPOZYCJA WYROKU DYREKTORA (Widoczna, gdy status to DO_AKCEPTACJI) */}
                                        {selectedClaim.status === "DO_AKCEPTACJI" && (<div className="bg-yellow-50 border border-yellow-200 p-5 rounded-2xl shadow-sm animate-fade-in">
                                                <h4 className="text-xs font-black text-yellow-900 uppercase tracking-widest mb-2">⏳ 3. Propozycja Wyroku Dyrekcji (I Instancja):</h4>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                                                    <div className="bg-white p-4 rounded-xl border text-xs">
                                                        <span className="font-bold text-slate-500 uppercase">Decyzja Kadrowa:</span>
                                                        <p className="mt-1 font-semibold text-slate-800">{selectedClaim.decisionInternalDyrektor || "Brak danych."}</p>
                                                    </div>
                                                    <div className="bg-white p-4 rounded-xl border text-xs">
                                                        <span className="font-bold text-slate-500 uppercase">Decyzja Magazynowa:</span>
                                                        <p className="mt-1 font-semibold text-slate-800">{selectedClaim.decisionWarehouseDyrektor || "Brak danych."}</p>
                                                    </div>
                                                </div>
                                            </div>)}

                                        {/* RENDERING TRADYCYJNEGO CZATU ROBOCZEGO (PO PRZESŁUCHANIACH) */}
                                        {liveMessages.map(function (msg) {
                    if (msg.senderRole === "AI")
                        return null;
                    var isMe = msg.senderId === user.uid;
                    return (<div key={msg.id} className={"flex flex-col ".concat(isMe ? 'items-end' : 'items-start')}>
                                                    <div className={"p-4 rounded-2xl shadow-sm max-w-[80%] ".concat(isMe ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-800')}>
                                                        <div className="flex justify-between gap-4 mb-2 opacity-50 font-black text-[9px] uppercase tracking-wider">
                                                            <span>{msg.senderName}</span>
                                                            <span>{msg.senderRole}</span>
                                                        </div>
                                                        <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
                                                    </div>
                                                </div>);
                })}
                                        <div ref={chatEndRef}/>
                                    </div>

                                    {/* WYROK SZEFA (Gdy sprawa jest całkowicie zamknięta) */}
                                    {selectedClaim.status === "ZAMKNIETA" && (<div className="p-6 bg-slate-900 text-white border-t border-slate-800">
                                            <h3 className="font-black text-xs text-slate-400 uppercase tracking-widest mb-4 font-mono">🔨 OSTATECZNE ORZECZENIE SZEFA (ZAMKNIĘTE)</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div className="bg-slate-850 p-4 rounded-xl border border-slate-850">
                                                    <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Ostateczna Decyzja Kadrowa:</h4>
                                                    <p className="text-sm">{selectedClaim.decisionInternal || "Brak decyzji."}</p>
                                                </div>
                                                <div className="bg-slate-850 p-4 rounded-xl border border-slate-850">
                                                    <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">Ostateczna Decyzja Magazynowa:</h4>
                                                    <p className="text-sm">{selectedClaim.decisionWarehouse || "Brak wytycznych."}</p>
                                                </div>
                                            </div>
                                        </div>)}

                                    {/* Panel wysyłania wiadomości (Dla spraw w toku i do akceptacji) */}
                                    {(selectedClaim.status === "W_TOKU" || selectedClaim.status === "DO_AKCEPTACJI") && (<div className="p-4 bg-white border-t border-slate-200 flex gap-3">
                                            <input type="text" disabled={isSending} value={messageText} onChange={function (e) { return setMessageText(e.target.value); }} onKeyDown={function (e) { return e.key === "Enter" && sendRegularMessage(); }} placeholder="Zadaj pytanie / odpowiedz na wątki rozprawy..." className="flex-1 p-3 border rounded-xl text-sm outline-none focus:border-blue-500"/>
                                            <button onClick={sendRegularMessage} disabled={isSending || !messageText.trim()} className="bg-blue-600 hover:bg-blue-700 text-white font-black px-6 py-3 rounded-xl transition">Wyślij</button>
                                        </div>)}
                                </div>)}
                        </>)}
                </div>
            </div>

            {/* MODAL WYDAWANIA I AKCEPTACJI WYROKU */}
            {isVerdictModalOpen && selectedClaim && (<div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-fade-in border-4 border-red-600">
                        <div className="p-6 bg-red-600 text-white flex justify-between items-center">
                            <h2 className="text-2xl font-black uppercase tracking-tighter">
                                {canManageClaimsFinal && selectedClaim.status === "DO_AKCEPTACJI" ? "Orzekanie Ostateczne (Szef)" : "Wydawanie Wyroku (I Instancja)"}
                            </h2>
                            <button onClick={function () { return setIsVerdictModalOpen(false); }} className="text-white opacity-60 hover:opacity-100">✕</button>
                        </div>

                        <form onSubmit={handleVerdictSubmit} className="p-8 space-y-6">
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3 italic">
                                    {canManageClaimsFinal ? "Ostateczna Decyzja Kadrowo-Finansowa (Zarząd/Szef)" : "1. Proponowana Decyzja Kadrowo-Finansowa (Dyrektor)"}
                                </label>
                                <textarea required rows={4} placeholder="Np. Obciążyć kosztami naprawy w 50% pracownika Jana Kowalskiego. Naganę wpisać do akt." value={verdictData.internal} onChange={function (e) { return setVerdictData(__assign(__assign({}, verdictData), { internal: e.target.value })); }} className="w-full p-4 border-2 border-slate-200 rounded-2xl outline-none focus:border-red-500 text-sm transition-all font-semibold"/>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3 italic">
                                    {canManageClaimsFinal ? "Ostateczne Wytyczne dla Magazynu (Zarząd/Szef)" : "2. Proponowane Wytyczne dla Magazynu (Dyrektor)"}
                                </label>
                                <textarea required rows={4} placeholder="Np. Sprzęt nie nadaje się do naprawy. Złomować natychmiast." value={verdictData.warehouse} onChange={function (e) { return setVerdictData(__assign(__assign({}, verdictData), { warehouse: e.target.value })); }} className="w-full p-4 border-2 border-slate-200 rounded-2xl outline-none focus:border-blue-500 text-sm transition-all font-semibold"/>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={function () { return setIsVerdictModalOpen(false); }} className="flex-1 py-4 bg-slate-100 text-slate-600 font-bold rounded-2xl hover:bg-slate-200 transition">Anuluj</button>
                                <button type="submit" className="flex-1 py-4 bg-red-600 text-white font-black rounded-2xl shadow-xl hover:bg-red-700 transition uppercase tracking-widest">
                                    {canManageClaimsFinal ? "Zatwierdź i Ogłoś Wyrok Ostateczny" : "Podpisz i Przekaż do Szefa"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL: PEŁNE AKTA ŚLEDZTWA (TRANSKRYPT BEZ PODSUMOWAŃ) */}
            {isHistoryModalOpen && selectedClaim && (<div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden border-4 border-purple-600 animate-fade-in">
                        <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-black uppercase tracking-tighter">📄 PEŁNE AKTA ŚLEDZTWA: {selectedClaim.inventoryName}</h2>
                                <p className="text-xs text-slate-400 mt-1">Pełny, szczegółowy zapis rozmów technicznych oraz zeznań bez streszczeń</p>
                            </div>
                            <button onClick={function () { return setIsHistoryModalOpen(false); }} className="text-slate-400 hover:text-white text-3xl leading-none">&times;</button>
                        </div>

                        <div className="flex-1 p-6 overflow-y-auto bg-slate-50 space-y-6">

                            {/* BOKS 1: ZGŁOSZENIE I DIAGNOZA MAGAZYNU + KARUZELA ZDJĘĆ */}
                            <div className="bg-slate-100 border border-slate-200 p-5 rounded-2xl shadow-sm">
                                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-3 pl-1">📋 1. Pierwotne Zgłoszenie i Diagnoza Magazynu:</h4>
                                <div className="bg-white p-4 rounded-xl border border-slate-200">
                                    <p className="text-sm font-bold text-slate-800">{selectedClaim.description.split(" | ")[0]}</p>
                                </div>

                                {selectedClaim.evidencePhotos && selectedClaim.evidencePhotos.length > 0 && (<div className="mt-4 border-t border-slate-200/50 pt-4">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">📸 Zabezpieczone zdjęcia dowodowe ({selectedClaim.evidencePhotos.length}):</p>
                                        <div className="flex gap-3 overflow-x-auto pb-2">
                                            {selectedClaim.evidencePhotos.map(function (url, i) { return (<a key={i} href={url} target="_blank" rel="noreferrer" className="shrink-0 group relative">
                                                    <img src={url} alt={"Dow\u00F3d ".concat(i + 1)} className="w-24 h-24 rounded-xl object-cover border border-slate-200 hover:scale-105 transition-transform shadow-sm"/>
                                                </a>); })}
                                        </div>
                                    </div>)}
                            </div>

                            {/* BOKS 2: PODSUMOWANIE WYJAŚNIEŃ KIEROWNIKA (RAPORT CLS) */}
                            {selectedClaim.aiReport && (<div className="bg-purple-50 border border-purple-200 p-5 rounded-2xl shadow-sm">
                                    <h4 className="text-xs font-black text-purple-900 uppercase tracking-widest mb-2 flex items-center gap-1"><span>✨</span> 2. Protokół ustaleń Asystenta AI (Wyjaśnienia Kierownika):</h4>
                                    <p className="text-xs text-purple-950 whitespace-pre-wrap leading-relaxed font-semibold bg-white p-4 rounded-xl border border-purple-200">{selectedClaim.aiReport}</p>
                                </div>)}

                            {/* BOKS 3: PEŁNY CZAT CHRONOLOGICZNY (Magazynier z AI, potem Kierownik z AI, potem Dyrekcja) */}
                            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm space-y-4">
                                <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-2">💬 3. Pełny zapis przebiegu przesłuchania (Czat chronologiczny):</h4>
                                <div className="space-y-4">
                                    {selectedClaim.messages.map(function (msg, i) {
                var isKierownik = msg.senderRole === "KIEROWNIK";
                var isAI = msg.senderRole === "AI";
                var isMagazyn = msg.senderRole === "MAGAZYN";
                return (<div key={i} className={"flex flex-col ".concat(isKierownik || msg.senderRole === "DYREKCJA" ? "items-end" : "items-start")}>
                                                <div className={"p-4 rounded-2xl max-w-[85%] text-sm ".concat(isKierownik
                        ? "bg-blue-600 text-white"
                        : msg.senderRole === "DYREKCJA"
                            ? "bg-slate-900 text-white"
                            : isAI
                                ? "bg-purple-100 text-purple-900 border border-purple-200"
                                : "bg-white border text-slate-800")}>
                                                    <p className="text-[9px] uppercase tracking-widest font-black opacity-40 mb-1">{msg.senderName} ({msg.senderRole})</p>

                                                    {isMagazyn && msg.imageUrls && msg.imageUrls.length > 0 && (<div className="mb-3 mt-1 rounded-xl overflow-hidden border border-black/10 shadow-md bg-black/5 flex gap-2 p-2">
                                                            {msg.imageUrls.map(function (url, imgIdx) { return (<a key={imgIdx} href={url} target="_blank" rel="noreferrer" className="block">
                                                                    <img src={url} alt={"Dow\u00F3d"} className="w-16 h-16 rounded-lg object-cover hover:scale-105 transition-transform"/>
                                                                </a>); })}
                                                        </div>)}

                                                    <p className="whitespace-pre-wrap">{msg.text}</p>
                                                </div>
                                            </div>);
            })}
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border-t bg-white flex justify-end">
                            <button onClick={function () { return setIsHistoryModalOpen(false); }} className="px-6 py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition">Zamknij Akta</button>
                        </div>
                    </div>
                </div>)}
        </div>);
}
