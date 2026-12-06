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
exports.default = EstimatorPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var navigation_1 = require("next/navigation");
var uploadTenderDocument_1 = require("@/lib/kosztorysant/uploadTenderDocument");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
function EstimatorPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var canUseEstimator = (0, permissions_1.hasPermission)("useEstimatingPanel", user === null || user === void 0 ? void 0 : user.rolePermissions, user === null || user === void 0 ? void 0 : user.permissionOverrides);
    (0, react_1.useEffect)(function () {
        if (canUseEstimator === false) {
            alert("Brak uprawnień do profesjonalnego panelu kosztorysowania.");
            router.push("/dashboard/shop");
        }
    }, [canUseEstimator, router]);
    // --- STANY APLIKACJI ---
    var _a = (0, react_1.useState)(null), activeTenderId = _a[0], setActiveTenderId = _a[1];
    var _b = (0, react_1.useState)("Nowy Przetarg"), tenderName = _b[0], setTenderName = _b[1];
    var _c = (0, react_1.useState)("UPLOADING"), tenderStatus = _c[0], setTenderStatus = _c[1];
    var _d = (0, react_1.useState)({ maxBudgetUSD: 5.0, currentCostUSD: 0, limitReached: false, iterationCount: 0, maxIterations: 50 }), budgetGuard = _d[0], setBudgetGuard = _d[1];
    var _e = (0, react_1.useState)(null), brainState = _e[0], setBrainState = _e[1];
    var _f = (0, react_1.useState)([]), sections = _f[0], setSections = _f[1];
    var _g = (0, react_1.useState)([]), tasks = _g[0], setTasks = _g[1];
    var _h = (0, react_1.useState)([]), conflicts = _h[0], setConflicts = _h[1];
    var _j = (0, react_1.useState)([]), documents = _j[0], setDocuments = _j[1];
    var _k = (0, react_1.useState)([]), chatMessages = _k[0], setChatMessages = _k[1];
    var _l = (0, react_1.useState)([]), technologistFindings = _l[0], setTechnologistFindings = _l[1];
    var _m = (0, react_1.useState)(""), inputText = _m[0], setInputText = _m[1];
    var _o = (0, react_1.useState)(false), isLoading = _o[0], setIsLoading = _o[1];
    var _p = (0, react_1.useState)(false), isUploading = _p[0], setIsUploading = _p[1];
    var _q = (0, react_1.useState)(""), uploadMsg = _q[0], setUploadMsg = _q[1];
    var _r = (0, react_1.useState)([]), savedTendersList = _r[0], setSavedTendersList = _r[1];
    var _s = (0, react_1.useState)(false), assumptionsAccepted = _s[0], setAssumptionsAccepted = _s[1];
    // Stany dla Podglądu PDF
    var _t = (0, react_1.useState)(null), previewUrl = _t[0], setPreviewUrl = _t[1];
    var _u = (0, react_1.useState)(false), isLoadingPreview = _u[0], setIsLoadingPreview = _u[1];
    var chatEndRef = (0, react_1.useRef)(null);
    // Automatyczne przewijanie czatu
    (0, react_1.useEffect)(function () {
        var _a;
        (_a = chatEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" });
    }, [chatMessages]);
    // Resetowanie stanu akceptacji przy zmianie przetargu
    (0, react_1.useEffect)(function () {
        setAssumptionsAccepted(false);
    }, [activeTenderId]);
    // 1. Pobieranie listy dostępnych przetargów na starcie
    (0, react_1.useEffect)(function () {
        var fetchTenders = function () { return __awaiter(_this, void 0, void 0, function () {
            var snap, list, e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "tenders")))];
                    case 1:
                        snap = _a.sent();
                        list = snap.docs.map(function (d) { return ({
                            id: d.id,
                            name: d.data().objectType || "Przetarg ".concat(d.id.slice(0, 6))
                        }); });
                        setSavedTendersList(list);
                        return [3 /*break*/, 3];
                    case 2:
                        e_1 = _a.sent();
                        console.error("Błąd pobierania przetargów:", e_1);
                        return [3 /*break*/, 3];
                    case 3: return [2 /*return*/];
                }
            });
        }); };
        fetchTenders();
    }, []);
    // 2. Real-Time nasłuchiwanie stanu Roju (Event-Driven State Machine)
    (0, react_1.useEffect)(function () {
        if (!activeTenderId)
            return;
        console.log("[PESAM 3.0] Inicjalizacja nas\u0142uchu dla przetargu: ".concat(activeTenderId));
        // A. Nasłuch głównego dokumentu przetargu (Budżet i Status)
        var unsubTender = (0, firestore_1.onSnapshot)((0, firestore_1.doc)(config_1.db, "tenders", activeTenderId), function (snap) {
            if (snap.exists()) {
                var data = snap.data();
                setTenderName(data.objectType || "Nieznany Obiekt");
                setTenderStatus(data.status || "UNKNOWN");
                if (data.budgetGuard)
                    setBudgetGuard(data.budgetGuard);
            }
        });
        // B. Nasłuch Zadań (Szyna Komunikacyjna)
        var unsubTasks = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/tasks")), function (snap) {
            var updatedTasks = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            setTasks(updatedTasks);
        });
        // C. Nasłuch Konfliktów (Sąd Roju)
        var unsubConflicts = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/conflicts")), function (snap) {
            var list = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            setConflicts(list);
        });
        // D. Nasłuch Kosztorysu (Żywy Kosztorys)
        var unsubEstimate = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/estimate")), function (snap) {
            var initialSections = snap.docs.map(function (d) {
                var data = d.data();
                return {
                    id: d.id,
                    section: data.section || "Brak nazwy",
                    status: data.status || "UNKNOWN",
                    totalValue: data.totalValue || 0,
                    items: [] // Inicjalizacja pustej tablicy na start
                };
            });
            // Ustawiamy główny szkielet sekcji w interfejsie
            setSections(initialSections);
            // Reaktywny nasłuch podkolekcji 'items' dla KAŻDEJ z sekcji
            initialSections.forEach(function (section) {
                (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/estimate/").concat(section.id, "/items")), function (itemsSnap) {
                    var fetchedItems = itemsSnap.docs.map(function (itemDoc) {
                        var itemData = itemDoc.data();
                        return {
                            id: itemDoc.id,
                            pozycja: itemData.pozycja || "",
                            opis: itemData.opis || "",
                            ilosc: itemData.ilosc || 0,
                            jednostka: itemData.jednostka || "j.m.",
                            cenaJed: itemData.cenaJed || 0,
                            KNR_ref: itemData.KNR_ref || "",
                            confidence: itemData.confidence || "",
                            sourceTrack: itemData.sourceTrack || ""
                        };
                    });
                    // Podmieniamy tylko pozycje wewnątrz konkretnej sekcji
                    setSections(function (prevSections) { return prevSections.map(function (s) {
                        return s.id === section.id ? __assign(__assign({}, s), { items: fetchedItems }) : s;
                    }); });
                });
            });
        });
        // E. Nasłuch Czatu (Interfejs z Użytkownikiem)
        var qChat = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/chat")), (0, firestore_1.orderBy)("timestamp", "asc"));
        var unsubChat = (0, firestore_1.onSnapshot)(qChat, function (snap) {
            var msgs = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            setChatMessages(msgs);
        });
        // F. Nasłuch Dokumentów (Klasyfikacja)
        var unsubDocs = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/documents")), function (snap) {
            var docs = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            setDocuments(docs);
        });
        // G. Nasłuch Stanu Umysłu (Mózg)
        var unsubBrain = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/brain")), function (snap) {
            if (!snap.empty) {
                setBrainState(snap.docs[0].data());
            }
        });
        // H. Nasłuch Ustaleń Technologa (Nowość!)
        var unsubFindings = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/technologistFindings")), function (snap) {
            var list = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            setTechnologistFindings(list);
        });
        return function () {
            unsubTender();
            unsubTasks();
            unsubConflicts();
            unsubEstimate();
            unsubChat();
            unsubDocs();
            unsubBrain();
            unsubFindings();
        };
    }, [activeTenderId]);
    // --- AKCJE ---
    var handleFileUpload = function (files) { return __awaiter(_this, void 0, void 0, function () {
        var result, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (files.length === 0)
                        return [2 /*return*/];
                    setIsUploading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, uploadTenderDocument_1.uploadTenderDocument)(files, { laborAdjustment: 0, materialAdjustment: 0, equipmentAdjustment: 0, kp: 65, zysk: 12 }, function (p) {
                            setUploadMsg(p.message);
                        })];
                case 2:
                    result = _a.sent();
                    if (result.tenderId) {
                        setActiveTenderId(result.tenderId);
                    }
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _a.sent();
                    alert("Błąd przesyłania: " + err_1.message);
                    return [3 /*break*/, 5];
                case 4:
                    setIsUploading(false);
                    setUploadMsg("");
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleSendMessage = function () { return __awaiter(_this, void 0, void 0, function () {
        var text, e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!inputText.trim() || !activeTenderId)
                        return [2 /*return*/];
                    text = inputText;
                    setInputText("");
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/chat")), {
                            role: "user",
                            content: text,
                            timestamp: (0, firestore_1.serverTimestamp)(),
                            intent: "GENERAL"
                        })];
                case 1:
                    _a.sent();
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, fetch('/api/kosztorysant/glowny-kosztorysant', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ tenderId: activeTenderId, trigger: "USER_MESSAGE" })
                        })];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 5];
                case 4:
                    e_2 = _a.sent();
                    console.error("Błąd komunikacji z Mózgiem:", e_2);
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleAcceptAssumptions = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!activeTenderId)
                        return [2 /*return*/];
                    setAssumptionsAccepted(true); // Natychmiastowe ukrycie na UI przed wywołaniem API
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/chat")), {
                            role: "user",
                            content: "AKCEPTUJĘ TRYB ZAŁOŻEŃ RYNKOWYCH. Proszę o kontynuację wyceny koncepcyjnej na podstawie norm rynkowych.",
                            timestamp: (0, firestore_1.serverTimestamp)(),
                            intent: "ACCEPT_ASSUMPTIONS"
                        })];
                case 1:
                    _a.sent();
                    fetch('/api/kosztorysant/glowny-kosztorysant', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tenderId: activeTenderId, trigger: "USER_MESSAGE" })
                    }).catch(console.error);
                    return [2 /*return*/];
            }
        });
    }); };
    var handleRejectAssumptions = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!activeTenderId)
                        return [2 /*return*/];
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "tenders/".concat(activeTenderId, "/chat")), {
                            role: "user",
                            content: "NIE AKCEPTUJĘ TRYBU ZAŁOŻEŃ. Proszę wstrzymać prace do czasu dostarczenia rzetelnej dokumentacji.",
                            timestamp: (0, firestore_1.serverTimestamp)(),
                            intent: "REJECT_ASSUMPTIONS"
                        })];
                case 1:
                    _a.sent();
                    fetch('/api/kosztorysant/glowny-kosztorysant', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tenderId: activeTenderId, trigger: "USER_MESSAGE" })
                    }).catch(console.error);
                    return [2 /*return*/];
            }
        });
    }); };
    var handleStopTender = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, e_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!activeTenderId)
                        return [2 /*return*/];
                    if (!confirm("Czy na pewno chcesz zatrzymać ten przetarg i anulować aktywne zadania agentów?"))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetch("/api/kosztorysant/zatrzymaj", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: activeTenderId })
                        })];
                case 2:
                    res = _a.sent();
                    if (res.ok)
                        alert("Przetarg zatrzymany pomyślnie. Status: HALTED.");
                    return [3 /*break*/, 4];
                case 3:
                    e_3 = _a.sent();
                    alert("Błąd podczas awaryjnego zatrzymywania.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteTender = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, e_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!activeTenderId)
                        return [2 /*return*/];
                    if (!confirm("Czy na pewno chcesz bezpowrotnie usunąć ten przetarg wraz ze wszystkimi plikami, pamięcią i kosztorysem? Tej operacji NIE DA SIĘ COFNĄĆ!"))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetch("/api/kosztorysant/usun-przetarg", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: activeTenderId })
                        })];
                case 2:
                    res = _a.sent();
                    if (res.ok) {
                        alert("Przetarg i jego subkolekcje zostały całkowicie usunięte z bazy danych.");
                        setActiveTenderId(null);
                        setSavedTendersList(function (prev) { return prev.filter(function (t) { return t.id !== activeTenderId; }); });
                    }
                    return [3 /*break*/, 4];
                case 3:
                    e_4 = _a.sent();
                    alert("Błąd podczas usuwania dokumentacji z bazy.");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var resolveConflict = function (conflictId, decision, justification) { return __awaiter(_this, void 0, void 0, function () {
        var e_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, fetch("/api/kosztorysant/scope-manifest/resolve-conflict", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: activeTenderId, conflictId: conflictId, decision: decision, justification: justification })
                        })];
                case 1:
                    _a.sent();
                    return [3 /*break*/, 3];
                case 2:
                    e_5 = _a.sent();
                    console.error("Błąd zapisu konsensusu:", e_5);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var totals = sections.reduce(function (acc, sec) { return acc + (sec.totalValue || 0); }, 0);
    return (<div className="p-4 md:p-6 max-w-[1800px] mx-auto h-[90vh] flex flex-col relative bg-slate-950 text-slate-200 overflow-hidden font-sans">

            {/* NAGŁÓWEK SYSTEMOWY PESAM 3.0 */}
            <div className="flex justify-between items-center mb-4 border-b border-slate-800 pb-4 bg-slate-900/50 p-4 rounded-3xl shadow-sm flex-shrink-0">
                <div>
                    <div className="flex items-center gap-3">
                        <span className="text-3xl animate-pulse">🧠</span>
                        <div>
                            <h1 className="text-xl font-black tracking-tighter uppercase italic leading-none text-white">PESAM 3.0 – Rój Kosztorysowy</h1>
                            <div className="flex items-center gap-2 mt-1">
                                <span className={"w-2 h-2 rounded-full ".concat(tenderStatus === 'DONE' ? 'bg-green-500' : tenderStatus === 'HALTED' ? 'bg-red-500' : 'bg-blue-500 animate-ping')}></span>
                                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
                                    Status: <span className="text-slate-200">{tenderStatus}</span>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex gap-4 items-center">
                    {/* BEZPIECZNIK BUDŻETOWY (BudgetGuard) */}
                    {activeTenderId && (<div className={"text-right px-4 py-2 rounded-2xl border ".concat(budgetGuard.limitReached ? "bg-red-500/10 border-red-500/50 text-red-400" : "bg-slate-900 border-slate-800")}>
                            <span className="text-[9px] font-black uppercase text-slate-500 block mb-0.5">Koszt API (Budget Guard)</span>
                            <div className="flex items-center gap-2">
                                <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                    <div className={"h-full ".concat(budgetGuard.limitReached ? 'bg-red-500' : 'bg-blue-500')} style={{ width: "".concat(Math.min((budgetGuard.currentCostUSD / budgetGuard.maxBudgetUSD) * 100, 100), "%") }}/>
                                </div>
                                <span className="text-xs font-bold font-mono">{budgetGuard.currentCostUSD.toFixed(3)} / {budgetGuard.maxBudgetUSD.toFixed(2)} $</span>
                            </div>
                        </div>)}

                    <select onChange={function (e) { return setActiveTenderId(e.target.value); }} value={activeTenderId || ""} className="text-xs font-bold border border-slate-800 rounded-xl bg-slate-900 text-slate-300 px-3 py-2.5 outline-none cursor-pointer max-w-[200px] truncate">
                        <option value="">📂 Wczytaj przetarg...</option>
                        {savedTendersList.map(function (t) { return (<option key={t.id} value={t.id}>{t.name}</option>); })}
                    </select>

                    {activeTenderId && (<div className="flex gap-2">
                            <button onClick={handleStopTender} className="bg-red-600 hover:bg-red-700 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-md transition-all uppercase tracking-wider">
                                🛑 STOP
                            </button>
                            <button onClick={handleDeleteTender} className="bg-slate-900 hover:bg-red-950/40 hover:text-red-400 border border-slate-800 hover:border-red-900 text-slate-400 font-bold text-xs px-4 py-2.5 rounded-xl shadow-md transition-all">
                                🗑️ USUŃ
                            </button>
                        </div>)}

                    <div className="text-right bg-blue-600 text-white px-5 py-2.5 rounded-2xl shadow-md">
                        <span className="text-[9px] font-black text-blue-200 uppercase block">Wartość Kosztorysu</span>
                        <span className="text-lg font-black tracking-tight">{Math.round(totals).toLocaleString()} PLN</span>
                    </div>
                </div>
            </div>

            {/* TRZYKOLUMNOWY UKŁAD ROBOCZY */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-hidden min-h-0">

                {/* LEWA KOLUMNA: Pliki, Zadania i Konflikty */}
                <div className="lg:col-span-3 bg-slate-900/50 border border-slate-800/80 rounded-3xl p-4 flex flex-col gap-4 overflow-y-auto custom-scrollbar">

                    {/* Upload */}
                    <div>
                        <span className="text-[9px] font-black uppercase text-slate-500 block mb-1">Baza Wiedzy Projektu</span>
                        <div onClick={function () { var _a; return (_a = document.getElementById("file-upload-input")) === null || _a === void 0 ? void 0 : _a.click(); }} className="border-2 border-dashed border-slate-800 hover:border-blue-500/40 rounded-2xl p-4 text-center cursor-pointer transition-all bg-slate-950/40 min-h-[80px] flex flex-col items-center justify-center">
                            {isUploading ? (<span className="text-[10px] text-blue-400 animate-pulse font-bold">{uploadMsg}</span>) : (<>
                                    <span className="text-lg mb-1">📥</span>
                                    <span className="text-[10px] font-bold text-slate-400">Przeciągnij ZIP (SWZ + Rysunki)</span>
                                </>)}
                            <input type="file" id="file-upload-input" onChange={function (e) { return e.target.files && handleFileUpload(e.target.files); }} className="hidden" accept=".zip,.pdf" multiple/>
                        </div>
                    </div>

                    {/* Lista Dokumentów */}
                    {documents.length > 0 && (<div className="space-y-1.5">
                            {documents.map(function (doc) {
                var _a;
                return (<div key={doc.id} onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                        var res, data, e_6;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    if (doc.tags.includes("INNY"))
                                        return [2 /*return*/]; // Zabezpieczenie przed dziwnymi plikami
                                    setIsLoadingPreview(true);
                                    setPreviewUrl(null); // Reset
                                    _a.label = 1;
                                case 1:
                                    _a.trys.push([1, 4, , 5]);
                                    return [4 /*yield*/, fetch("/api/kosztorysant/dokumenty/podglad", {
                                            method: "POST", headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({ storagePath: doc.storagePath })
                                        })];
                                case 2:
                                    res = _a.sent();
                                    return [4 /*yield*/, res.json()];
                                case 3:
                                    data = _a.sent();
                                    if (data.url)
                                        setPreviewUrl(data.url);
                                    return [3 /*break*/, 5];
                                case 4:
                                    e_6 = _a.sent();
                                    alert("Nie udało się pobrać podglądu.");
                                    return [3 /*break*/, 5];
                                case 5:
                                    setIsLoadingPreview(false);
                                    return [2 /*return*/];
                            }
                        });
                    }); }} className="bg-slate-950 p-2 rounded-xl border border-slate-800/50 flex flex-col gap-1 cursor-pointer hover:border-blue-500/50 transition-colors group">
                                    <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-1.5 truncate">
                                            <span className="text-[10px] group-hover:text-blue-400 transition-colors">📄</span>
                                            <span className="text-[10px] text-slate-300 font-semibold truncate max-w-[150px] group-hover:text-blue-300">{doc.fileName}</span>
                                        </div>
                                        <span className="text-[10px] text-slate-300 font-semibold truncate max-w-[180px]">{doc.fileName}</span>
                                        <span className="text-[8px] text-slate-500 uppercase">{doc.status}</span>
                                    </div>
                                    <div className="flex gap-1 flex-wrap items-center">
                                        {(_a = doc.tags) === null || _a === void 0 ? void 0 : _a.map(function (tag) { return (<span key={tag} className="text-[8px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">{tag}</span>); })}
                                        {doc.detailedElement && doc.detailedElement !== "NIE_DOTYCZY" && (<span className="text-[8px] bg-blue-950/60 text-blue-300 border border-blue-900/40 px-1.5 py-0.5 rounded font-bold uppercase tracking-tight flex items-center gap-1">
                                                🔍 {doc.detailedElement}
                                            </span>)}
                                    </div>
                                </div>);
            })}
                        </div>)}

                    {/* Szyna Zadań (Tasks) */}
                    {tasks.length > 0 && (<div className="space-y-2 border-t border-slate-800/60 pt-3">
                            <span className="text-[9px] font-black uppercase text-slate-500 block">Aktywność Agentów</span>
                            <div className="space-y-1.5 bg-slate-950 p-3 rounded-2xl border border-slate-800/40 max-h-48 overflow-y-auto custom-scrollbar">
                                {tasks.map(function (t) {
                var _a, _b;
                return (<div key={t.id} className="flex flex-col gap-1 border-b border-slate-800/50 pb-1.5 last:border-0 last:pb-0">
                                        <div className="flex justify-between items-center text-[10px] mb-0.5">
                                            <span className="text-blue-400 font-black tracking-tight">{t.agentType}</span>
                                            <span className={"px-1.5 py-0.5 rounded text-[8px] font-black uppercase ".concat(t.status === "DONE" ? "bg-green-500/20 text-green-400" : t.status === "IN_PROGRESS" ? "bg-blue-500/20 text-blue-400 animate-pulse" : t.status === "ERROR" ? "bg-red-500/20 text-red-400" : "bg-slate-800 text-slate-500")}>{t.status}</span>
                                        </div>

                                        <div className="flex flex-col gap-1 text-[9px] leading-tight">
                                            <span className="text-slate-400 font-mono italic">
                                                💬 Polecenie: "{t.instruction || t.description || "Planowanie..."}"
                                            </span>

                                            {t.status === "DONE" && ((_a = t.rawResult) === null || _a === void 0 ? void 0 : _a.summary) && (<span className="text-green-400 font-bold bg-green-950/20 px-1.5 py-1 rounded border border-green-900/30 text-[8px] mt-0.5">
                                                    ✓ Wynik: {t.rawResult.summary}
                                                </span>)}

                                            {t.status === "ERROR" && ((_b = t.rawResult) === null || _b === void 0 ? void 0 : _b.error) && (<span className="text-red-400 font-bold bg-red-950/20 px-1.5 py-1 rounded border border-red-900/30 text-[8px] mt-0.5">
                                                    ❌ Błąd: {t.rawResult.error}
                                                </span>)}
                                        </div>
                                    </div>);
            })}
                            </div>
                        </div>)}

                    {/* Kognitywna Checklista Technologa */}
                    {technologistFindings.length > 0 && (<div className="space-y-2 border-t border-slate-800/60 pt-3">
                            <span className="text-[9px] font-black uppercase text-blue-400 block flex items-center gap-1">
                                🏗️ Checklista Technologa (Wymogi Projektu)
                            </span>
                            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                                {technologistFindings.map(function (finding) { return (<div key={finding.id} className="p-3 bg-slate-950/80 border border-slate-800/80 rounded-2xl text-[10px] flex flex-col gap-1.5 hover:border-blue-500/30 transition-colors">
                                        <div className="flex justify-between items-center">
                                            <span className="font-black text-blue-400 uppercase text-[8px] tracking-wider px-1.5 py-0.5 bg-blue-950/40 rounded border border-blue-900/30">
                                                {finding.category}
                                            </span>
                                            <span className="text-[8px] text-slate-500 font-bold font-mono">
                                                Pewność: {finding.confidence}%
                                            </span>
                                        </div>

                                        <div className="space-y-1 text-slate-300">
                                            {Object.entries(finding.facts || {}).map(function (_a) {
                    var key = _a[0], val = _a[1];
                    return (<div key={key} className="flex justify-between border-b border-slate-900/50 py-0.5 last:border-0 last:pb-0">
                                                    <span className="text-slate-500 font-mono text-[8px]">{key}:</span>
                                                    <span className="text-slate-200 font-medium font-sans truncate max-w-[120px]">{String(val)}</span>
                                                </div>);
                })}
                                        </div>

                                        {finding.normBasis && (<div className="text-[8px] text-slate-500 italic mt-1 border-t border-slate-900/50 pt-1 flex items-center gap-1">
                                                ⚖️ Podstawa: {finding.normBasis}
                                            </div>)}
                                    </div>); })}
                            </div>
                        </div>)}

                    {/* Sąd Roju (Konflikty) */}
                    {conflicts.length > 0 && (<div className="space-y-2 border-t border-slate-800/60 pt-3">
                            <span className="text-[9px] font-black uppercase text-red-500 block flex items-center gap-1">
                                <span className="animate-ping w-1.5 h-1.5 bg-red-500 rounded-full inline-block"></span>
                                Sąd Roju (Wymagana Decyzja)
                            </span>
                            <div className="space-y-2">
                                {conflicts.map(function (c) {
                var _a;
                return (<div key={c.id} className="p-3 bg-red-950/20 border border-red-500/20 rounded-2xl text-[10px]">
                                        <p className="font-bold text-red-400 mb-1.5">{c.topic}</p>
                                        <div className="space-y-1.5 text-slate-400 mb-2">
                                            {c.parties.map(function (p, idx) { return (<div key={idx} className="bg-slate-950/50 p-1.5 rounded border border-slate-800/50">
                                                    <span className="font-bold text-slate-300">{p.agent}:</span> <span className="text-white">"{p.claim}"</span>
                                                    <div className="text-[8px] text-slate-500 mt-0.5">Źródło: {p.sourceDoc}</div>
                                                </div>); })}
                                        </div>
                                        {c.status !== "RESOLVED" ? (<div className="flex flex-col gap-1.5">
                                                {c.parties.map(function (p, idx) { return (<button key={idx} onClick={function () { return resolveConflict(c.id, p.claim, "Decyzja: ".concat(p.claim)); }} className="bg-red-900/30 hover:bg-red-900/60 border border-red-900/50 text-red-200 px-2 py-1.5 rounded-lg text-[9px] font-bold transition-colors text-left">
                                                        Zatwierdź: {p.claim}
                                                    </button>); })}
                                            </div>) : (<p className="mt-2 text-green-400 font-bold bg-green-900/20 p-1.5 rounded border border-green-900/30">✓ Wybrano: {(_a = c.resolution) === null || _a === void 0 ? void 0 : _a.decision}</p>)}
                                    </div>);
            })}
                            </div>
                        </div>)}
                </div>

                {/* ŚRODKOWA KOLUMNA: Konsola Mózgu (Orkiestrator) */}
                <div className="lg:col-span-4 bg-slate-900 rounded-3xl flex flex-col overflow-hidden border border-slate-800 shadow-lg">
                    <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-base shadow-[0_0_15px_rgba(37,99,235,0.5)]">🧠</div>
                            <div>
                                <h3 className="font-black text-white text-xs uppercase tracking-wider">Orkiestrator (Gemini Pro)</h3>
                                <p className="text-[9px] text-blue-400 font-bold">
                                    Faza: <span className="text-white">{(brainState === null || brainState === void 0 ? void 0 : brainState.phase) || "OCZEKIWANIE"}</span>
                                </p>
                            </div>
                        </div>
                        {(brainState === null || brainState === void 0 ? void 0 : brainState.currentGoal) && (<div className="text-right max-w-[150px]">
                                <span className="text-[8px] text-slate-500 uppercase block">Aktualny Cel</span>
                                <span className="text-[9px] text-slate-300 truncate block">{brainState.currentGoal}</span>
                            </div>)}
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-950/40 custom-scrollbar">
                        {/* BANER DLA TRYBU WYCENY KONCEPCYJNEJ */}
                        {(brainState === null || brainState === void 0 ? void 0 : brainState.assumptionMode) && !assumptionsAccepted && (<div className="bg-amber-950/95 border-2 border-amber-500/50 p-5 rounded-3xl text-amber-200 text-xs mb-6 shadow-[0_0_20px_rgba(245,158,11,0.2)] animate-in fade-in zoom-in duration-300 flex-shrink-0">
                                <div className="font-black mb-3 uppercase flex items-center gap-2 text-amber-400">
                                    <span className="text-lg">⚠️</span> TRYB WYCENY KONCEPCYJNEJ AKTYWNY
                                </div>
                                <p className="leading-relaxed mb-4 font-medium italic opacity-90 border-l-2 border-amber-500/30 pl-3">
                                    "{brainState.assumptionDisclaimer}"
                                </p>

                                <div className="flex gap-2">
                                    <button onClick={handleAcceptAssumptions} className="flex-1 bg-amber-600 hover:bg-amber-500 text-white px-4 py-3 rounded-2xl text-[10px] font-black uppercase transition-all shadow-md active:scale-95">
                                        ✅ Akceptuję założenia
                                    </button>
                                    <button onClick={handleRejectAssumptions} className="bg-slate-900 hover:bg-red-950 border border-slate-700 hover:border-red-500/50 px-4 py-3 rounded-2xl text-[10px] font-black uppercase text-slate-400 hover:text-red-400 transition-all active:scale-95">
                                        🛑 Wstrzymaj
                                    </button>
                                </div>
                            </div>)}

                        {chatMessages.length === 0 && (<div className="text-center text-slate-500 text-xs mt-10">
                                Wgraj dokumentację lub zadaj pytanie, aby wybudzić Mózg.
                            </div>)}
                        {chatMessages.map(function (msg) { return (<div key={msg.id} className={"flex flex-col max-w-[90%] ".concat(msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start")}>
                                <span className="text-[8px] text-slate-500 mb-1 px-1 uppercase font-bold">{msg.role === "user" ? "Ty" : "Mózg"}</span>
                                <div className={"p-3 rounded-2xl text-xs leading-relaxed shadow-sm ".concat(msg.role === "user" ? "bg-blue-600 text-white rounded-br-none" : "bg-slate-800 text-slate-200 rounded-bl-none border border-slate-700/50")}>
                                    {msg.content}
                                </div>
                            </div>); })}
                        <div ref={chatEndRef}/>
                    </div>

                    <div className="p-3 bg-slate-950 border-t border-slate-800 flex gap-2">
                        <input type="text" value={inputText} onChange={function (e) { return setInputText(e.target.value); }} onKeyDown={function (e) { return e.key === 'Enter' && handleSendMessage(); }} placeholder="Wydaj polecenie Mózgowi..." className="flex-1 bg-slate-900 text-white border border-slate-700 rounded-xl px-3 py-2.5 text-xs outline-none focus:border-blue-500 transition-colors"/>
                        <button onClick={handleSendMessage} className="bg-blue-600 hover:bg-blue-500 text-white font-black text-xs px-5 rounded-xl transition-all shadow-md">WYŚLIJ</button>
                    </div>
                </div>

                {/* PRAWA KOLUMNA: Żywy Kosztorys (Estimate) */}
                <div className="lg:col-span-5 bg-slate-900/20 border border-slate-800/80 rounded-3xl p-5 flex flex-col overflow-hidden">
                    <div className="border-b border-slate-800 pb-3 mb-4 flex justify-between items-center">
                        <h3 className="font-black text-xs text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            📋 Żywy Kosztorys (Broker Cenowy)
                        </h3>
                    </div>

                    <div className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-1 custom-scrollbar">
                        {sections.length === 0 && (<div className="text-center text-slate-500 text-xs mt-10 border border-dashed border-slate-800 p-6 rounded-2xl">
                                Brak wycenionych pozycji. Mózg analizuje dokumentację i zleca zadania agentom.
                            </div>)}
                        {sections.map(function (sec) {
            var _a;
            return (<div key={sec.id} className="space-y-2">
                                <div className="bg-slate-900/80 px-3 py-2.5 rounded-xl flex justify-between items-center border border-slate-800 shadow-sm">
                                    <span className="text-[10px] font-black uppercase text-slate-300">{sec.section}</span>
                                    <span className="text-xs font-black text-blue-400">{Math.round(sec.totalValue).toLocaleString()} zł</span>
                                </div>
                                <div className="space-y-1.5 pl-2">
                                    {(_a = sec.items) === null || _a === void 0 ? void 0 : _a.map(function (item) { return (<div key={item.id} className="border border-slate-800/60 p-3 rounded-2xl bg-slate-950/60 flex justify-between items-center gap-3 hover:border-slate-700 transition-colors">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">{item.pozycja}</span>
                                                    {item.KNR_ref && <span className="text-[8px] text-blue-400 font-mono bg-blue-900/20 px-1 rounded">{item.KNR_ref}</span>}
                                                </div>
                                                <p className="text-[10px] text-slate-300 font-medium leading-tight">{item.opis}</p>
                                                {item.sourceTrack && (<p className="text-[8px] text-slate-500 mt-1.5 font-mono truncate">Źródło: {item.sourceTrack}</p>)}
                                            </div>
                                            <div className="text-right flex-shrink-0 bg-slate-900 p-2 rounded-xl border border-slate-800/50 min-w-[80px]">
                                                <span className="text-xs font-bold text-white block">
                                                    {item.ilosc} <span className="text-[10px] text-slate-400 font-normal">{item.jednostka || 'j.m.'}</span>
                                                </span>
                                                <span className="text-[9px] text-slate-400 font-medium block mt-0.5">x {item.cenaJed} zł</span>
                                            </div>
                                        </div>); })}
                                </div>
                            </div>);
        })}
                    </div>
                </div>
            </div>

            {/* BOCZNY DRAWER PODGLĄDU PDF */}
            <div className={"absolute top-0 right-0 h-full bg-slate-900 border-l border-slate-700 shadow-2xl transition-all duration-300 ease-in-out z-50 flex flex-col ".concat(previewUrl || isLoadingPreview ? 'w-1/2 translate-x-0' : 'w-0 translate-x-full')}>
                <div className="flex justify-between items-center p-3 border-b border-slate-800 bg-slate-950 flex-shrink-0">
                    <h3 className="text-xs font-black uppercase text-blue-400 flex items-center gap-2">
                        👁️ Podgląd Dokumentu
                    </h3>
                    <button onClick={function () { return setPreviewUrl(null); }} className="bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 px-3 py-1 rounded text-[10px] font-bold uppercase transition-colors">
                        Zamknij ✕
                    </button>
                </div>
                <div className="flex-1 bg-slate-950/50 flex items-center justify-center relative">
                    {isLoadingPreview && (<div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                            <span className="text-3xl animate-spin mb-3">⚙️</span>
                            <span className="text-xs font-bold uppercase">Pobieranie pliku z chmury...</span>
                        </div>)}
                    {previewUrl && (<iframe src={previewUrl} className="w-full h-full border-none" title="PDF Preview"/>)}
                </div>
            </div>

            {/* Style dla customowego scrollbara */}
            <style dangerouslySetInnerHTML={{
            __html: "\n                .custom-scrollbar::-webkit-scrollbar { width: 4px; }\n                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }\n                .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }\n                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #475569; }\n            "
        }}/>
        </div>);
}
