// src/components/claims/ClaimInvestigationModal.tsx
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
exports.default = ClaimInvestigationModal;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var generateClaimId = function () {
    var d = new Date();
    var dd = String(d.getDate()).padStart(2, "0");
    var mm = String(d.getMonth() + 1).padStart(2, "0");
    var yy = String(d.getFullYear()).slice(-2);
    var rand = Math.floor(Math.random() * 900) + 100;
    return "SZK-".concat(dd).concat(mm).concat(yy, "-").concat(rand);
};
// ─── SZTYWNE PYTANIA AWARYJNE DLA MAGAZYNIERA (FAIL-SAFE) ───
var BACKUP_QUESTIONS = [
    "Czy urządzenie nadaje się do naprawy, czy to całkowity złom?",
    "Z którego roku jest sprzęt i czy jest na niego gwarancja?",
    "Czy urządzenie było już w zewnętrznym serwisie na wycenie? Jeśli tak, co uznał serwis i na ile wyceniono naprawę?",
    "Jaka jest orientacyjna cena rynkowa nowego takiego urządzenia?"
];
// Sztywne pytania awaryjne dla Kierownika (Używane przy starcie awaryjnym)
var KIEROWNIK_BACKUP_QUESTIONS = [
    "W jakich dokładnie okolicznościach doszło do uszkodzenia tego sprzętu na budowie i kto na nim wtedy pracował?",
    "Czy sprzęt był używany zgodnie z przeznaczeniem i instrukcją obsługi?",
    "Czy na budowie były podejmowane jakiekolwiek próby samodzielnej naprawy lub rozkręcania urządzenia?",
    "Czy przed wystąpieniem usterki były jakieś sygnały ostrzegawcze (np. przegrzewanie się, spadek mocy)?"
];
// ─── POMOCNICZA FUNKCJA FETCH Z BEZPIECZNYM TIMEOUTEM 60 SEKUND ───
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
// Kompresja/resize zdjęcia przed uploadem
var resizeImage = function (file, maxWidth) {
    if (maxWidth === void 0) { maxWidth = 1200; }
    return new Promise(function (resolve) {
        var reader = new FileReader();
        reader.onload = function (e) {
            var _a;
            var img = new Image();
            img.onload = function () {
                var canvas = document.createElement("canvas");
                var ratio = Math.min(maxWidth / img.width, 1);
                canvas.width = img.width * ratio;
                canvas.height = img.height * ratio;
                var ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                canvas.toBlob(function (blob) {
                    if (blob) {
                        resolve(new File([blob], file.name, { type: "image/jpeg" }));
                    }
                    else {
                        resolve(file);
                    }
                }, "image/jpeg", 0.85);
            };
            img.src = (_a = e.target) === null || _a === void 0 ? void 0 : _a.result;
        };
        reader.readAsDataURL(file);
    });
};
var uploadPhoto = function (file, claimTempId) { return __awaiter(void 0, void 0, void 0, function () {
    var resized, storageRef;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0: return [4 /*yield*/, resizeImage(file)];
            case 1:
                resized = _a.sent();
                storageRef = (0, storage_1.ref)(config_1.storage, "claims-evidence/".concat(claimTempId, "/").concat(Date.now(), "_").concat(file.name.replace(/\s/g, "_")));
                return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, resized)];
            case 2:
                _a.sent();
                return [2 /*return*/, (0, storage_1.getDownloadURL)(storageRef)];
        }
    });
}); };
function ClaimInvestigationModal(_a) {
    var _this = this;
    var isOpen = _a.isOpen, onClose = _a.onClose, onClaimCreated = _a.onClaimCreated, inventoryId = _a.inventoryId, inventoryName = _a.inventoryName, inventoryNumber = _a.inventoryNumber, siteName = _a.siteName, reportedByUid = _a.reportedByUid, reportedByName = _a.reportedByName, warehouseNotes = _a.warehouseNotes, declaredStatus = _a.declaredStatus;
    // Chat state
    var _b = (0, react_1.useState)([]), displayMessages = _b[0], setDisplayMessages = _b[1];
    var _c = (0, react_1.useState)([]), apiMessages = _c[0], setApiMessages = _c[1];
    var _d = (0, react_1.useState)(""), userInput = _d[0], setUserInput = _d[1];
    var _e = (0, react_1.useState)(false), isAiTyping = _e[0], setIsAiTyping = _e[1];
    var _f = (0, react_1.useState)(false), isInitialized = _f[0], setIsInitialized = _f[1];
    // Investigation state
    var _g = (0, react_1.useState)(false), isComplete = _g[0], setIsComplete = _g[1];
    var _h = (0, react_1.useState)(null), caseContext = _h[0], setCaseContext = _h[1];
    // DANE URZĄDZENIA POBRANE Z BAZY DO WYWIADU
    var _j = (0, react_1.useState)(0), purchasePrice = _j[0], setPurchasePrice = _j[1];
    var _k = (0, react_1.useState)(""), purchaseDate = _k[0], setPurchaseDate = _k[1];
    // LISTA KIEROWNIKÓW DO PRZYPISANIA NA KOŃCU
    var _l = (0, react_1.useState)([]), kierownicy = _l[0], setKierownicy = _l[1];
    var _m = (0, react_1.useState)(""), selectedKierownikId = _m[0], setSelectedKierownikId = _m[1];
    // TRYB AWARYJNY (FAIL-SAFE) DLA MAGAZYNIERA
    var _o = (0, react_1.useState)(null), backupStep = _o[0], setBackupStep = _o[1];
    var _p = (0, react_1.useState)([]), backupAnswers = _p[0], setBackupAnswers = _p[1];
    // Photo state
    var _q = (0, react_1.useState)([]), pendingFiles = _q[0], setPendingFiles = _q[1];
    var _r = (0, react_1.useState)([]), allUploadedPhotoUrls = _r[0], setAllUploadedPhotoUrls = _r[1];
    var _s = (0, react_1.useState)(false), isUploading = _s[0], setIsUploading = _s[1];
    var claimTempId = (0, react_1.useState)(function () { return "tmp_".concat(Date.now()); })[0];
    // Submission
    var _t = (0, react_1.useState)(false), isSubmitting = _t[0], setIsSubmitting = _t[1];
    var chatEndRef = (0, react_1.useRef)(null);
    var fileInputRef = (0, react_1.useRef)(null);
    var textareaRef = (0, react_1.useRef)(null);
    // Scroll to bottom on new messages
    (0, react_1.useEffect)(function () {
        var _a;
        (_a = chatEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" });
    }, [displayMessages, isAiTyping]);
    // Initialize data and chat once when opened
    (0, react_1.useEffect)(function () {
        if (isOpen && !isInitialized) {
            initializeInvestigation();
        }
        if (!isOpen) {
            resetState();
        }
    }, [isOpen, isInitialized]);
    var resetState = function () {
        setDisplayMessages([]);
        setApiMessages([]);
        setUserInput("");
        setIsAiTyping(false);
        setIsInitialized(false);
        setIsComplete(false);
        setCaseContext(null);
        setPendingFiles([]);
        setAllUploadedPhotoUrls([]);
        setIsSubmitting(false);
        setBackupStep(null);
        setBackupAnswers([]);
        setSelectedKierownikId("");
    };
    var initializeInvestigation = function () { return __awaiter(_this, void 0, void 0, function () {
        var itemSnap, pDate, pPrice, rolesSnap, rolesMap_1, usersSnap, validKierownicy, allUsers, res, data, aiReply, err_1, firstBackupQ;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsInitialized(true);
                    setIsAiTyping(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 9, 10, 11]);
                    return [4 /*yield*/, (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "inventory", inventoryId))];
                case 2:
                    itemSnap = _a.sent();
                    pDate = "";
                    pPrice = 0;
                    if (itemSnap.exists()) {
                        pDate = itemSnap.data().purchaseDate || "";
                        pPrice = itemSnap.data().purchasePrice || 0;
                        setPurchaseDate(pDate);
                        setPurchasePrice(pPrice);
                    }
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "roles"))];
                case 3:
                    rolesSnap = _a.sent();
                    rolesMap_1 = {};
                    rolesSnap.docs.forEach(function (d) {
                        rolesMap_1[d.id] = d.data().permissions || {};
                    });
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "users"))];
                case 4:
                    usersSnap = _a.sent();
                    validKierownicy = usersSnap.docs.map(function (docSnap) {
                        var userData = docSnap.data();
                        var uid = docSnap.id;
                        var name = "".concat(userData.firstName || "", " ").concat(userData.lastName || "").trim();
                        var roleId = userData.roleId || "";
                        var overrides = userData.permissionOverrides || {};
                        // Rozstrzygamy "viewClaims" (Sąd: Dostęp do panelu) identycznie jak funkcja hasPermission
                        var hasViewClaims = false;
                        // A. Najpierw sprawdzamy indywidualne wyjątki
                        if ("viewClaims" in overrides) {
                            hasViewClaims = overrides.viewClaims;
                        }
                        // B. Jeśli brak wyjątków, sprawdzamy domyślne uprawnienia Roli
                        else if (roleId && rolesMap_1[roleId]) {
                            hasViewClaims = !!rolesMap_1[roleId].viewClaims;
                        }
                        return { uid: uid, name: name, hasViewClaims: hasViewClaims };
                    }).filter(function (u) { return u.hasViewClaims; });
                    // --- KOŁO RATUNKOWE: JEŚLI BRAK KIEROWNIKÓW, POKAŻ WSZYSTKICH ---
                    if (validKierownicy.length === 0) {
                        allUsers = usersSnap.docs.map(function (d) { return ({
                            uid: d.id,
                            name: "".concat(d.data().firstName || "", " ").concat(d.data().lastName || "").trim()
                        }); });
                        setKierownicy(allUsers);
                    }
                    else {
                        setKierownicy(validKierownicy);
                    }
                    return [4 /*yield*/, fetchWithTimeout("/api/claims-ai-investigate", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                inventoryName: inventoryName,
                                inventoryNumber: inventoryNumber,
                                siteName: siteName,
                                isInitial: true,
                                warehouseNotes: warehouseNotes,
                                declaredStatus: declaredStatus,
                                purchaseDate: pDate,
                                purchasePrice: pPrice,
                                role: "MAGAZYN"
                            }),
                            timeout: 60000
                        })];
                case 5:
                    res = _a.sent();
                    if (!res.ok) return [3 /*break*/, 7];
                    return [4 /*yield*/, res.json()];
                case 6:
                    data = _a.sent();
                    aiReply = data.reply || "Analizuję usterkę...";
                    setDisplayMessages([{ role: "assistant", content: aiReply }]);
                    setApiMessages([{ role: "assistant", content: aiReply }]);
                    if (data.isComplete) {
                        setIsComplete(true);
                        setCaseContext(data.caseContext);
                    }
                    return [3 /*break*/, 8];
                case 7: throw new Error("AI Offline");
                case 8: return [3 /*break*/, 11];
                case 9:
                    err_1 = _a.sent();
                    console.error("Init error (Uruchomienie trybu awaryjnego):", err_1);
                    setBackupStep(0);
                    firstBackupQ = "Czy urządzenie nadaje się do naprawy, czy to całkowity złom?";
                    setDisplayMessages([
                        {
                            role: "assistant",
                            content: "[TRYB AWARYJNY ASYSTENTA] Serwer AI jest przeci\u0105\u017Cony. Przeprowadz\u0119 uproszczony wywiad techniczny.\n\nPytanie 1: ".concat(firstBackupQ),
                        },
                    ]);
                    setApiMessages([{ role: "assistant", content: firstBackupQ }]);
                    return [3 /*break*/, 11];
                case 10:
                    setIsAiTyping(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    var sendMessage = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var text, filesToSend, newPhotoUrls, uploadErr_1, photoNote, apiText, newDisplayMsg, newApiMsg, updatedDisplay, updatedApi, currentAnswers, nextStep, warrantyQ, age, nextContent, nextContent, priceQ, nextContent, manualReport, endContent, res, data, aiReply, aiDisplayMsg_1, aiApiMsg_1, err_2, startingStep, fallbackQ_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    text = userInput.trim();
                    filesToSend = __spreadArray([], pendingFiles, true);
                    if (!text && filesToSend.length === 0)
                        return [2 /*return*/];
                    if (isAiTyping || isUploading)
                        return [2 /*return*/];
                    setUserInput("");
                    setPendingFiles([]);
                    setIsUploading(filesToSend.length > 0);
                    setIsAiTyping(true);
                    newPhotoUrls = [];
                    if (!(filesToSend.length > 0)) return [3 /*break*/, 4];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, Promise.all(filesToSend.map(function (f) { return uploadPhoto(f, claimTempId); }))];
                case 2:
                    newPhotoUrls = _a.sent();
                    setAllUploadedPhotoUrls(function (prev) { return __spreadArray(__spreadArray([], prev, true), newPhotoUrls, true); });
                    return [3 /*break*/, 4];
                case 3:
                    uploadErr_1 = _a.sent();
                    console.error("Upload error:", uploadErr_1);
                    return [3 /*break*/, 4];
                case 4:
                    setIsUploading(false);
                    photoNote = newPhotoUrls.length > 0
                        ? "\n[Do\u0142\u0105czono ".concat(newPhotoUrls.length, " zdj\u0119cie(a) jako dow\u00F3d fotograficzny]")
                        : "";
                    apiText = text + photoNote;
                    newDisplayMsg = {
                        role: "user",
                        content: text || "[Zdj\u0119cia: ".concat(newPhotoUrls.length, " szt.]"),
                        photos: newPhotoUrls,
                    };
                    newApiMsg = { role: "user", content: apiText };
                    updatedDisplay = __spreadArray(__spreadArray([], displayMessages, true), [newDisplayMsg], false);
                    updatedApi = __spreadArray(__spreadArray([], apiMessages, true), [newApiMsg], false);
                    setDisplayMessages(updatedDisplay);
                    setApiMessages(updatedApi);
                    if (!(backupStep !== null)) return [3 /*break*/, 5];
                    currentAnswers = __spreadArray(__spreadArray([], backupAnswers, true), [text || "[Zdjęcia]"], false);
                    setBackupAnswers(currentAnswers);
                    nextStep = backupStep + 1;
                    if (nextStep === 1) {
                        warrantyQ = "Z którego roku jest sprzęt i czy jest na niego gwarancja?";
                        if (purchaseDate) {
                            age = (new Date().getTime() - new Date(purchaseDate).getTime()) / (1000 * 60 * 60 * 24 * 365);
                            warrantyQ = "Urz\u0105dzenie zakupiono: ".concat(purchaseDate, " (ma ").concat(Math.round(age), " lat). Czy na pewno jest ju\u017C po gwarancji producenta?");
                        }
                        nextContent = "Pytanie 2: ".concat(warrantyQ);
                        setDisplayMessages(__spreadArray(__spreadArray([], updatedDisplay, true), [{ role: "assistant", content: nextContent }], false));
                        setApiMessages(__spreadArray(__spreadArray([], updatedApi, true), [{ role: "assistant", content: nextContent }], false));
                        setBackupStep(1);
                        setIsAiTyping(false);
                    }
                    else if (nextStep === 2) {
                        nextContent = "Pytanie 3: Czy sprzęt był już w zewnętrznym serwisie na wycenie? Jeśli tak, co uznał serwis i na ile wyceniono naprawę?";
                        setDisplayMessages(__spreadArray(__spreadArray([], updatedDisplay, true), [{ role: "assistant", content: nextContent }], false));
                        setApiMessages(__spreadArray(__spreadArray([], updatedApi, true), [{ role: "assistant", content: nextContent }], false));
                        setBackupStep(2);
                        setIsAiTyping(false);
                    }
                    else if (nextStep === 3) {
                        priceQ = "Jaka jest orientacyjna cena rynkowa nowego takiego urządzenia?";
                        if (purchasePrice > 0)
                            priceQ = "Cena tego modelu w bazie to ".concat(purchasePrice, " z\u0142. Czy rynkowa cena nowego urz\u0105dzenia uleg\u0142a zmianie?");
                        nextContent = "Pytanie 4: ".concat(priceQ);
                        setDisplayMessages(__spreadArray(__spreadArray([], updatedDisplay, true), [{ role: "assistant", content: nextContent }], false));
                        setApiMessages(__spreadArray(__spreadArray([], updatedApi, true), [{ role: "assistant", content: nextContent }], false));
                        setBackupStep(3);
                        setIsAiTyping(false);
                    }
                    else {
                        manualReport = "RAPORT MAGAZYNU (ZABEZPIECZONY AWARYJNIE):\nSprz\u0119t: ".concat(inventoryName, "\nStan: ").concat(warehouseNotes || declaredStatus, "\nDiagnoza serwisu: ").concat(currentAnswers[0], "\nGwarancja: ").concat(currentAnswers[1], "\nPr\u00F3by naprawy: ").concat(currentAnswers[2], "\nUstalona cena rynkowa: ").concat(currentAnswers[3], "\nZdj\u0119cia: Tak (w bazie)");
                        setCaseContext(manualReport);
                        setIsComplete(true);
                        endContent = "Dziękuję. Protokół został zabezpieczony w trybie awaryjnym. Wybierz kierownika odpowiedzialnego za budowę i prześlij sprawę.";
                        setDisplayMessages(__spreadArray(__spreadArray([], updatedDisplay, true), [{ role: "assistant", content: endContent }], false));
                        setApiMessages(__spreadArray(__spreadArray([], updatedApi, true), [{ role: "assistant", content: endContent }], false));
                        setIsAiTyping(false);
                    }
                    return [3 /*break*/, 10];
                case 5:
                    _a.trys.push([5, 8, 9, 10]);
                    return [4 /*yield*/, fetchWithTimeout("/api/claims-ai-investigate", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                inventoryName: inventoryName,
                                inventoryNumber: inventoryNumber,
                                siteName: siteName,
                                messages: updatedApi,
                                warehouseNotes: warehouseNotes,
                                declaredStatus: declaredStatus,
                                purchaseDate: purchaseDate,
                                purchasePrice: purchasePrice,
                                role: "MAGAZYN"
                            }),
                            timeout: 60000
                        })];
                case 6:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 7:
                    data = _a.sent();
                    aiReply = data.reply || "Analizuję...";
                    aiDisplayMsg_1 = { role: "assistant", content: aiReply };
                    aiApiMsg_1 = { role: "assistant", content: aiReply };
                    setDisplayMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [aiDisplayMsg_1], false); });
                    setApiMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [aiApiMsg_1], false); });
                    if (data.isComplete) {
                        setIsComplete(true);
                        setCaseContext(data.caseContext);
                    }
                    return [3 /*break*/, 10];
                case 8:
                    err_2 = _a.sent();
                    console.error("Błąd zapytania, uruchamiam awaryjny tryb pytań:", err_2);
                    startingStep = 0;
                    if (updatedApi.length >= 5) {
                        startingStep = 3;
                    }
                    else if (updatedApi.length >= 3) {
                        startingStep = 2;
                    }
                    else if (updatedApi.length >= 1) {
                        startingStep = 1;
                    }
                    setBackupStep(startingStep);
                    fallbackQ_1 = BACKUP_QUESTIONS[startingStep];
                    setDisplayMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        { role: "assistant", content: "\u26A0\uFE0F Serwer AI przesta\u0142 odpowiada\u0107. Prze\u0142\u0105czam na tryb awaryjny.\n\nPytanie: ".concat(fallbackQ_1) },
                    ], false); });
                    setApiMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        { role: "assistant", content: fallbackQ_1 }
                    ], false); });
                    return [3 /*break*/, 10];
                case 9:
                    setIsAiTyping(false);
                    return [7 /*endfinally*/];
                case 10: return [2 /*return*/];
            }
        });
    }); }, [userInput, pendingFiles, displayMessages, apiMessages, isAiTyping, isUploading, inventoryName, inventoryNumber, siteName, claimTempId, warehouseNotes, declaredStatus, backupStep, backupAnswers, purchaseDate, purchasePrice]);
    var handleKeyDown = function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };
    var handleFileChange = function (e) {
        if (e.target.files) {
            var files_1 = Array.from(e.target.files);
            setPendingFiles(function (prev) { return __spreadArray(__spreadArray([], prev, true), files_1, true); });
            e.target.value = "";
        }
    };
    var removePendingFile = function (index) {
        setPendingFiles(function (prev) { return prev.filter(function (_, i) { return i !== index; }); });
    };
    // --- OBLICZANIE CZASU PRACY PRZED WYBOREM SĄDU ---
    var calculateDaysOnSiteForModal = function () { return __awaiter(_this, void 0, void 0, function () {
        var historySnap, history_2, issueDateStr, _i, history_1, entry, issueDate, currentDate, diffTime, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory/".concat(inventoryId, "/history")), (0, firestore_1.orderBy)("date", "desc")))];
                case 1:
                    historySnap = _a.sent();
                    history_2 = historySnap.docs.map(function (d) { return d.data(); });
                    issueDateStr = null;
                    for (_i = 0, history_1 = history_2; _i < history_1.length; _i++) {
                        entry = history_1[_i];
                        if (entry.type === "WYDANIE" || entry.type === "DOSTAWA_BEZP" || entry.type === "ZAKUP") {
                            issueDateStr = entry.documentDate || entry.date;
                            break;
                        }
                    }
                    if (issueDateStr) {
                        issueDate = new Date(issueDateStr);
                        currentDate = new Date();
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
    var submitToCourt = function () { return __awaiter(_this, void 0, void 0, function () {
        var claimId, days, firstQuestionForKierownik, res, data, e_2, investigationMessages, summaryMessage, initialKierownikMessage, shortDescription, docRef, emailErr_1, err_3;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!caseContext || isSubmitting)
                        return [2 /*return*/];
                    if (!selectedKierownikId)
                        return [2 /*return*/, alert("Musisz przypisać kierownika budowy odpowiedzialnego za ten sprzęt!")];
                    setIsSubmitting(true);
                    claimId = generateClaimId();
                    return [4 /*yield*/, calculateDaysOnSiteForModal()];
                case 1:
                    days = _b.sent();
                    firstQuestionForKierownik = "Witaj Kierowniku Budowy. Zg\u0142oszono uszkodzenie urz\u0105dzenia ".concat(inventoryName, " z budowy ").concat(siteName, ".\n\nProsz\u0119 o wyja\u015Bnienie okoliczno\u015Bci powstania tej usterki.");
                    _b.label = 2;
                case 2:
                    _b.trys.push([2, 7, , 8]);
                    return [4 /*yield*/, fetchWithTimeout("/api/claims-ai-investigate", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                inventoryName: inventoryName,
                                inventoryNumber: inventoryNumber,
                                siteName: siteName,
                                warehouseNotes: caseContext, // Przekazujemy gotowy raport Magazyniera!
                                role: "KIEROWNIK",
                                isInitial: true,
                                daysOnSite: days
                            }),
                            timeout: 30000
                        })];
                case 3:
                    res = _b.sent();
                    if (!res.ok) return [3 /*break*/, 5];
                    return [4 /*yield*/, res.json()];
                case 4:
                    data = _b.sent();
                    firstQuestionForKierownik = data.reply;
                    return [3 /*break*/, 6];
                case 5: throw new Error();
                case 6: return [3 /*break*/, 8];
                case 7:
                    e_2 = _b.sent();
                    firstQuestionForKierownik = "Witaj Kierowniku Budowy. S\u0105d PESAM rozpoczyna procedur\u0119 wyja\u015Bniaj\u0105c\u0105.\n\nPytanie 1: ".concat(KIEROWNIK_BACKUP_QUESTIONS[0]);
                    return [3 /*break*/, 8];
                case 8:
                    investigationMessages = displayMessages.map(function (msg, i) {
                        return {
                            id: "inv_".concat(i, "_").concat(Date.now()),
                            senderId: msg.role === "assistant" ? "system_ai" : reportedByUid,
                            senderName: msg.role === "assistant" ? "Sędzia AI CLS" : reportedByName,
                            senderRole: msg.role === "assistant" ? "AI" : "MAGAZYN",
                            text: msg.content,
                            timestamp: new Date().toISOString(),
                            visibleToWarehouse: true,
                            imageUrls: msg.photos || [],
                        };
                    });
                    summaryMessage = {
                        id: "summary_".concat(Date.now()),
                        senderId: "system_ai",
                        senderName: "Sędzia AI CLS 🤖",
                        senderRole: "AI",
                        text: "\uD83D\uDCCB PROTOK\u00D3\u0141 WST\u0118PNY \u2013 PRZEKAZANIE DO ZARZ\u0104DU\n\nUwagi magazyniera: ".concat(warehouseNotes || "Brak", "\nStatus: ").concat(declaredStatus, "\n\nAnaliza AI:\n").concat(caseContext, "\n\n\uD83D\uDCF8 \u0141\u0105cznie zebranych zdj\u0119\u0107 dowodowych: ").concat(allUploadedPhotoUrls.length),
                        timestamp: new Date().toISOString(),
                        visibleToWarehouse: false,
                        imageUrl: null,
                    };
                    initialKierownikMessage = {
                        id: "kierownik_init_".concat(Date.now()),
                        senderId: "system_ai",
                        senderName: "Sędzia AI CLS 🤖",
                        senderRole: "AI",
                        text: firstQuestionForKierownik,
                        timestamp: new Date().toISOString(),
                        visibleToWarehouse: true
                    };
                    shortDescription = "Zg\u0142oszenie: ".concat(declaredStatus, ". ").concat(warehouseNotes, " | Wnioski AI: ").concat((caseContext === null || caseContext === void 0 ? void 0 : caseContext.slice(0, 100).replace(/\n/g, " ")) || "Brak");
                    _b.label = 9;
                case 9:
                    _b.trys.push([9, 15, 16, 17]);
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "claims"), {
                            claimId: claimId,
                            inventoryId: inventoryId,
                            inventoryName: inventoryName,
                            inventoryNumber: inventoryNumber,
                            siteName: siteName,
                            reportedBy: reportedByUid,
                            reportedByName: reportedByName,
                            description: shortDescription,
                            status: "NOWA",
                            createdAt: new Date().toISOString(),
                            assignedManagers: [selectedKierownikId],
                            messages: __spreadArray(__spreadArray([], investigationMessages, true), [summaryMessage, initialKierownikMessage], false),
                            evidencePhotos: allUploadedPhotoUrls,
                            investigationComplete: true,
                            caseContext: caseContext,
                        })];
                case 10:
                    docRef = _b.sent();
                    _b.label = 11;
                case 11:
                    _b.trys.push([11, 13, , 14]);
                    return [4 /*yield*/, fetch("/api/claims-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: "NEW_CLAIM",
                                claimId: claimId,
                                inventoryName: inventoryName,
                                inventoryNumber: inventoryNumber,
                                siteName: siteName,
                                managerUid: selectedKierownikId,
                                managerName: ((_a = kierownicy.find(function (k) { return k.uid === selectedKierownikId; })) === null || _a === void 0 ? void 0 : _a.name) || "Kierownik"
                            })
                        })];
                case 12:
                    _b.sent();
                    return [3 /*break*/, 14];
                case 13:
                    emailErr_1 = _b.sent();
                    console.error("Błąd wysyłki e-mail o nowej sprawie:", emailErr_1);
                    return [3 /*break*/, 14];
                case 14:
                    onClaimCreated(claimId, docRef.id);
                    return [3 /*break*/, 17];
                case 15:
                    err_3 = _b.sent();
                    console.error("Create claim error:", err_3);
                    alert("Błąd tworzenia sprawy w bazie. Spróbuj ponownie.");
                    return [3 /*break*/, 17];
                case 16:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    }); };
    if (!isOpen)
        return null;
    var canSend = (userInput.trim() || pendingFiles.length > 0) && !isAiTyping && !isUploading;
    var steps = [
        { label: "Identyfikacja", done: displayMessages.length >= 1 },
        { label: "Okoliczności", done: displayMessages.length >= 5 },
        { label: "Dokumentacja", done: allUploadedPhotoUrls.length > 0 },
        { label: "Komplet danych", done: isComplete },
    ];
    return (<div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden border-4 border-purple-700 animate-fade-in" style={{ maxHeight: "92vh" }}>
                {/* ── HEADER ── */}
                <div className="flex-shrink-0 bg-slate-900 text-white px-6 py-4">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-purple-600 rounded-2xl flex items-center justify-center text-xl shadow-lg flex-shrink-0">
                                🕵️
                            </div>
                            <div>
                                <h2 className="font-black uppercase tracking-tighter text-base leading-tight">
                                    Protokół Przesłuchania Wstępnego
                                </h2>
                                <p className="text-slate-400 text-[10px] font-mono mt-0.5 truncate max-w-xs">
                                    {inventoryName} · Nr {inventoryNumber} · {siteName}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} className="text-slate-500 hover:text-white transition text-xl mt-0.5 flex-shrink-0">
                            ✕
                        </button>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-4 flex items-center gap-1">
                        {steps.map(function (step, i) { return (<div key={i} className="flex items-center gap-1 flex-1">
                                <div className={"flex-1 h-1 rounded-full transition-all duration-500 ".concat(step.done ? "bg-purple-400" : "bg-slate-700")}/>
                                <div className={"text-[9px] font-black uppercase whitespace-nowrap transition-colors ".concat(step.done ? "text-purple-400" : "text-slate-600")}>
                                    {step.done ? "✓ " : ""}{step.label}
                                </div>
                            </div>); })}
                    </div>
                </div>

                {/* ── CHAT AREA ── */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50 min-h-0">
                    {displayMessages.map(function (msg, i) {
            var isUser = msg.role === "user";
            return (<div key={i} className={"flex flex-col ".concat(isUser ? "items-end" : "items-start")}>
                                <div className={"max-w-[88%] rounded-2xl px-4 py-3 shadow-sm ".concat(isUser
                    ? "bg-blue-600 text-white rounded-br-sm"
                    : "bg-purple-100 border border-purple-200 text-purple-900 rounded-bl-sm")}>
                                    <div className={"text-[9px] uppercase font-black mb-1.5 tracking-wider ".concat(isUser ? "text-blue-300" : "text-purple-500")}>
                                        {isUser ? reportedByName : "Sędzia AI CLS 🤖"}
                                    </div>
                                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                                    {/* Photo thumbnails */}
                                    {msg.photos && msg.photos.length > 0 && (<div className="mt-3 flex flex-wrap gap-2">
                                            {msg.photos.map(function (url, pi) { return (<a key={pi} href={url} target="_blank" rel="noreferrer" className="block">
                                                    <img src={url} alt={"Dow\u00F3d ".concat(pi + 1)} className="w-16 h-16 rounded-xl object-cover border-2 border-white/30 shadow hover:scale-105 transition-transform"/>
                                                </a>); })}
                                        </div>)}
                                </div>
                            </div>);
        })}

                    {/* AI typing indicator */}
                    {(isAiTyping || isUploading) && (<div className="flex items-start">
                            <div className="bg-purple-100 border border-purple-200 rounded-2xl rounded-bl-sm px-5 py-3 shadow-sm">
                                <div className="flex gap-1.5 items-center">
                                    {isUploading ? (<span className="text-[10px] text-purple-600 font-bold uppercase">
                                            ⬆ Przesyłam zdjęcia...
                                        </span>) : (<>
                                            <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}/>
                                            <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}/>
                                            <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}/>
                                        </>)}
                                </div>
                            </div>
                        </div>)}

                    <div ref={chatEndRef}/>
                </div>

                {/* ── COMPLETION & ASSIGNMENT PANEL ── */}
                {isComplete && (<div className="flex-shrink-0 bg-green-50 border-t-2 border-green-300 p-5 flex flex-col gap-4">
                        {/* WYBÓR KIEROWNIKA BUDOWY */}
                        <div className="bg-white p-4 rounded-2xl border border-green-200 shadow-sm">
                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Kto odpowiada za budowę: {siteName}?</label>
                            <select required value={selectedKierownikId} onChange={function (e) { return setSelectedKierownikId(e.target.value); }} className="w-full p-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-800 text-sm outline-none focus:border-purple-500 cursor-pointer">
                                <option value="" disabled>-- Wybierz kierownika z listy --</option>
                                {kierownicy.map(function (k) { return <option key={k.uid} value={k.uid}>{k.name}</option>; })}
                            </select>
                        </div>

                        <div className="flex items-center gap-4">
                            <div className="text-2xl">✅</div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-black text-green-800 uppercase tracking-tight">
                                    Protokół Magazyniera Zamknięty
                                </p>
                                <p className="text-xs text-green-700 mt-0.5 truncate">
                                    Wywiad techniczny zakończony. Przypisz kierownika i wyślij akta.
                                </p>
                            </div>
                            <button onClick={submitToCourt} disabled={isSubmitting || !selectedKierownikId} className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white font-black px-5 py-3 rounded-xl shadow-xl transition disabled:opacity-50 disabled:bg-slate-400 text-sm uppercase tracking-wide">
                                {isSubmitting ? "Wysyłam..." : "⚖️ Wyślij do Sądu PESAM"}
                            </button>
                        </div>
                    </div>)}

                {/* ── INPUT AREA ── */}
                {!isComplete && (<div className="flex-shrink-0 bg-white border-t border-slate-200 p-4">
                        {/* Pending photo previews */}
                        {pendingFiles.length > 0 && (<div className="flex gap-2 mb-3 flex-wrap">
                                {pendingFiles.map(function (file, i) { return (<div key={i} className="relative group">
                                        <img src={URL.createObjectURL(file)} alt="" className="w-14 h-14 rounded-xl object-cover border-2 border-blue-300 shadow"/>
                                        <button onClick={function () { return removePendingFile(i); }} className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-5 h-5 text-[10px] flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-opacity">
                                            ✕
                                        </button>
                                    </div>); })}
                                <div className="text-[10px] text-slate-500 self-center font-bold">
                                    {pendingFiles.length} zdjęcie(a) do wysłania
                                </div>
                            </div>)}

                        <div className="flex gap-2 items-end">
                            {/* Photo upload button */}
                            <button onClick={function () { var _a; return (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="flex-shrink-0 w-11 h-11 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition flex items-center justify-center text-xl" title="Dołącz zdjęcia dowodowe">
                                📷
                            </button>
                            <input ref={fileInputRef} type="file" multiple accept="image/*,image/heic" onChange={handleFileChange} className="hidden" capture="environment"/>

                            {/* Text input */}
                            <textarea ref={textareaRef} value={userInput} onChange={function (e) { return setUserInput(e.target.value); }} onKeyDown={handleKeyDown} placeholder={pendingFiles.length > 0
                ? "Dodaj komentarz do zdjęć (opcjonalnie)..."
                : "Odpowiedz na pytanie agenta..."} className="flex-1 border border-slate-300 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-500 resize-none shadow-inner h-12" disabled={isAiTyping || isUploading} rows={1}/>

                            {/* Send button */}
                            <button onClick={sendMessage} disabled={!canSend} className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white font-black w-11 h-11 rounded-xl shadow transition disabled:opacity-40 flex items-center justify-center text-lg">
                                ▶
                            </button>
                        </div>

                        <p className="text-[10px] text-slate-400 mt-2 text-center">
                            Enter = wyślij · Shift+Enter = nowa linia · 📷 = dołącz zdjęcia dowodowe
                        </p>
                    </div>)}
            </div>
        </div>);
}
