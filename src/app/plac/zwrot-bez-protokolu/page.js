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
exports.default = ZwrotBezProtokoluPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var link_1 = require("next/link");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
function ZwrotBezProtokoluPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    // Stany asystenta i czatu
    var _a = (0, react_1.useState)([]), messages = _a[0], setMessages = _a[1];
    var _b = (0, react_1.useState)({
        siteName: "",
        siteId: "",
        driver: "",
        reasonForNoProtocol: "",
        items: [],
        missingFields: ["budowa", "kierowca"],
        isReadyToSave: false,
        shouldPromptPhoto: false,
        bypassAttempts: 0
    }), draft = _b[0], setDraft = _b[1];
    var _c = (0, react_1.useState)([
        "Budowa Tuchów",
        "Budowa Wielicka",
        "Budowa CZP",
        "Budowa Tarnów"
    ]), quickReplies = _c[0], setQuickReplies = _c[1];
    // Stany wejścia i mowy
    var _d = (0, react_1.useState)(""), inputText = _d[0], setInputText = _d[1];
    var _e = (0, react_1.useState)(""), bypassCode = _e[0], setBypassCode = _e[1];
    var _f = (0, react_1.useState)(false), isBypassModalOpen = _f[0], setIsBypassModalOpen = _f[1];
    var _g = (0, react_1.useState)(""), modalBypassInput = _g[0], setModalBypassInput = _g[1];
    var _h = (0, react_1.useState)(null), pendingSaveDraft = _h[0], setPendingSaveDraft = _h[1];
    var _j = (0, react_1.useState)(false), isListening = _j[0], setIsListening = _j[1];
    var _k = (0, react_1.useState)(false), isThinking = _k[0], setIsThinking = _k[1];
    var _l = (0, react_1.useState)(false), isSpeaking = _l[0], setIsSpeaking = _l[1];
    var _m = (0, react_1.useState)(true), handsFree = _m[0], setHandsFree = _m[1]; // Tryb ciągłego dialogu
    var _o = (0, react_1.useState)(true), isAudioEnabled = _o[0], setIsAudioEnabled = _o[1]; // Odczyt na głos
    var _p = (0, react_1.useState)(true), isSpeechSupported = _p[0], setIsSpeechSupported = _p[1];
    // Zdjęcia
    var _q = (0, react_1.useState)([]), photos = _q[0], setPhotos = _q[1];
    var _r = (0, react_1.useState)([]), photoPreviews = _r[0], setPhotoPreviews = _r[1];
    var _s = (0, react_1.useState)(false), isUploading = _s[0], setIsUploading = _s[1];
    var _t = (0, react_1.useState)(false), isSavedSuccess = _t[0], setIsSavedSuccess = _t[1];
    var _u = (0, react_1.useState)(null), savedDocId = _u[0], setSavedDocId = _u[1];
    // Referencje
    var recognitionRef = (0, react_1.useRef)(null);
    var messagesEndRef = (0, react_1.useRef)(null);
    var fileInputRef = (0, react_1.useRef)(null);
    var handsFreeRef = (0, react_1.useRef)(handsFree);
    handsFreeRef.current = handsFree;
    var isAudioEnabledRef = (0, react_1.useRef)(isAudioEnabled);
    isAudioEnabledRef.current = isAudioEnabled;
    var draftRef = (0, react_1.useRef)(draft);
    draftRef.current = draft;
    var messagesRef = (0, react_1.useRef)(messages);
    messagesRef.current = messages;
    // Inicjalizacja asystenta po wejściu
    (0, react_1.useEffect)(function () {
        // Sprawdź wsparcie mowy w przeglądarce
        if (typeof window !== "undefined") {
            var hasSynthesis = "speechSynthesis" in window;
            var hasRecognition = "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
            setIsSpeechSupported(hasSynthesis || hasRecognition);
            // Pierwsze konkretne pytanie zamiast powitania
            var openingText = "Podaj nazwę budowy, z której przyjechał zwrot.";
            setMessages([
                {
                    id: "opening",
                    role: "assistant",
                    content: openingText,
                    timestamp: new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
                }
            ]);
            // Odczytaj pierwsze pytanie na głos
            if (isAudioEnabled) {
                speakText(openingText);
            }
        }
        return function () {
            if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
            }
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.abort();
                }
                catch (_a) { }
            }
        };
    }, []);
    // Autoprzewijanie widoku rozmowy
    (0, react_1.useEffect)(function () {
        var _a;
        (_a = messagesEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" });
    }, [messages, isThinking]);
    // Funkcja syntezy mowy (Aplikacja mówi do magazyniera)
    var speakText = function (text, onEndCallback) {
        if (!isAudioEnabledRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
            if (onEndCallback)
                onEndCallback();
            return;
        }
        try {
            window.speechSynthesis.cancel();
            var cleanText = text
                .replace(/[*#_~`]/g, "")
                .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
                .trim();
            var utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.lang = "pl-PL";
            utterance.rate = 1.05;
            utterance.pitch = 1.0;
            var voices = window.speechSynthesis.getVoices();
            var plVoice = voices.find(function (v) { return v.lang.startsWith("pl") || v.lang.includes("PL"); });
            if (plVoice) {
                utterance.voice = plVoice;
            }
            utterance.onstart = function () { return setIsSpeaking(true); };
            utterance.onend = function () {
                setIsSpeaking(false);
                if (onEndCallback) {
                    onEndCallback();
                }
                else if (handsFreeRef.current) {
                    // W trybie Hands-Free po zakończeniu mowy wznów nasłuch
                    setTimeout(function () { return startListening(); }, 400);
                }
            };
            utterance.onerror = function () {
                setIsSpeaking(false);
                if (onEndCallback)
                    onEndCallback();
            };
            window.speechSynthesis.speak(utterance);
        }
        catch (e) {
            console.warn("Błąd SpeechSynthesis:", e);
            setIsSpeaking(false);
            if (onEndCallback)
                onEndCallback();
        }
    };
    // Rozpoczęcie nasłuchu mikrofonu (STT)
    var startListening = function () {
        if (typeof window === "undefined")
            return;
        var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Twoja przeglądarka nie obsługuje rozpoznawania mowy. Możesz wpisywać wiadomości w polu poniżej.");
            return;
        }
        if (isSpeaking) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
        }
        try {
            if (recognitionRef.current) {
                recognitionRef.current.abort();
            }
            var recognition = new SpeechRecognition();
            recognition.lang = "pl-PL";
            recognition.interimResults = false;
            recognition.maxAlternatives = 1;
            recognition.continuous = false;
            recognition.onstart = function () {
                setIsListening(true);
            };
            recognition.onresult = function (event) {
                var _a;
                var transcript = event.results[0][0].transcript;
                if (transcript && transcript.trim()) {
                    var clean = transcript.trim().toLowerCase();
                    if (clean.includes("aparat") || clean.includes("zrób zdjęcie") || clean.includes("fotka") || clean.includes("zdjęcie")) {
                        try {
                            (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click();
                        }
                        catch (_b) { }
                    }
                    handleSendMessage(transcript.trim());
                }
            };
            recognition.onerror = function (event) {
                console.warn("SpeechRecognition error:", event.error);
                setIsListening(false);
            };
            recognition.onend = function () {
                setIsListening(false);
            };
            recognitionRef.current = recognition;
            recognition.start();
        }
        catch (e) {
            console.error("Błąd startu mikrofonu:", e);
            setIsListening(false);
        }
    };
    var stopListening = function () {
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            }
            catch (_a) { }
        }
        setIsListening(false);
    };
    // Wysłanie wiadomości do API asystenta AI
    var handleSendMessage = function (userText) { return __awaiter(_this, void 0, void 0, function () {
        var userMsg, updatedMessages, res, data_1, assistantMsg, newMsgList, draftToSave, err_1, errorMsg_1;
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        return __generator(this, function (_m) {
            switch (_m.label) {
                case 0:
                    if (!userText.trim() || isThinking)
                        return [2 /*return*/];
                    stopListening();
                    if (typeof window !== "undefined" && "speechSynthesis" in window) {
                        window.speechSynthesis.cancel();
                        setIsSpeaking(false);
                    }
                    userMsg = {
                        id: "user_".concat(Date.now()),
                        role: "user",
                        content: userText,
                        timestamp: new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
                    };
                    updatedMessages = __spreadArray(__spreadArray([], messagesRef.current, true), [userMsg], false);
                    messagesRef.current = updatedMessages;
                    setMessages(updatedMessages);
                    setInputText("");
                    setIsThinking(true);
                    _m.label = 1;
                case 1:
                    _m.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/plac/zwrot-bez-protokolu/chat", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                userMessage: userText,
                                history: updatedMessages.slice(-10).map(function (m) { return ({ role: m.role, content: m.content }); }),
                                currentDraft: draftRef.current,
                                photosCount: photos.length
                            })
                        })];
                case 2:
                    res = _m.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data_1 = _m.sent();
                    if (data_1.speechReply) {
                        assistantMsg = {
                            id: "ai_".concat(Date.now()),
                            role: "assistant",
                            content: data_1.speechReply,
                            timestamp: new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
                        };
                        newMsgList = __spreadArray(__spreadArray([], messagesRef.current, true), [assistantMsg], false);
                        messagesRef.current = newMsgList;
                        setMessages(newMsgList);
                        if (data_1.draft) {
                            setDraft(function (prev) {
                                var _a, _b, _c;
                                var merged = {
                                    siteName: ((_a = data_1.draft.siteName) === null || _a === void 0 ? void 0 : _a.trim()) || prev.siteName || "",
                                    siteId: data_1.draft.siteId || prev.siteId || "",
                                    driver: ((_b = data_1.draft.driver) === null || _b === void 0 ? void 0 : _b.trim()) || prev.driver || "",
                                    reasonForNoProtocol: ((_c = data_1.draft.reasonForNoProtocol) === null || _c === void 0 ? void 0 : _c.trim()) || prev.reasonForNoProtocol || "",
                                    items: (Array.isArray(data_1.draft.items) && data_1.draft.items.length > 0)
                                        ? data_1.draft.items
                                        : prev.items,
                                    missingFields: data_1.draft.missingFields || [],
                                    isReadyToSave: Boolean(data_1.draft.isReadyToSave),
                                    shouldPromptPhoto: Boolean(data_1.draft.shouldPromptPhoto),
                                    bypassCode: data_1.draft.bypassCode || prev.bypassCode || "",
                                    // Przekaż licznik błędnych prób kodu z serwera
                                    bypassAttempts: typeof data_1.draft.bypassAttempts === 'number'
                                        ? data_1.draft.bypassAttempts
                                        : (prev.bypassAttempts || 0),
                                    suggestedNewRule: data_1.draft.suggestedNewRule || prev.suggestedNewRule || ""
                                };
                                draftRef.current = merged;
                                if (data_1.draft.bypassCode) {
                                    setBypassCode(data_1.draft.bypassCode);
                                }
                                return merged;
                            });
                        }
                        if (Array.isArray(data_1.quickReplies) && data_1.quickReplies.length > 0) {
                            setQuickReplies(data_1.quickReplies);
                        }
                        // Aplikacja mówi do magazyniera
                        speakText(data_1.speechReply);
                        // Jeśli AI nakazuje zrobienie zdjęcia (np. złamana reguła lub uszkodzenie):
                        if (((_a = data_1.draft) === null || _a === void 0 ? void 0 : _a.shouldPromptPhoto) && photos.length === 0) {
                            setTimeout(function () {
                                var _a;
                                try {
                                    (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click();
                                }
                                catch (e) {
                                    console.warn("Autostart aparatu zablokowany przez przeglądarkę (wymaga dotknięcia):", e);
                                }
                            }, 600);
                        }
                        // Jeśli AI ustaliło, że zwrot jest gotowy do zapisu i decyzja o kodzie zapadła
                        if ((_b = data_1.draft) === null || _b === void 0 ? void 0 : _b.isReadyToSave) {
                            draftToSave = {
                                siteName: ((_c = data_1.draft.siteName) === null || _c === void 0 ? void 0 : _c.trim()) || ((_d = draftRef.current) === null || _d === void 0 ? void 0 : _d.siteName) || "",
                                siteId: data_1.draft.siteId || ((_e = draftRef.current) === null || _e === void 0 ? void 0 : _e.siteId) || "",
                                driver: ((_f = data_1.draft.driver) === null || _f === void 0 ? void 0 : _f.trim()) || ((_g = draftRef.current) === null || _g === void 0 ? void 0 : _g.driver) || "",
                                reasonForNoProtocol: ((_h = data_1.draft.reasonForNoProtocol) === null || _h === void 0 ? void 0 : _h.trim()) || ((_j = draftRef.current) === null || _j === void 0 ? void 0 : _j.reasonForNoProtocol) || "",
                                items: (Array.isArray(data_1.draft.items) && data_1.draft.items.length > 0)
                                    ? data_1.draft.items
                                    : (((_k = draftRef.current) === null || _k === void 0 ? void 0 : _k.items) || []),
                                missingFields: [],
                                isReadyToSave: true,
                                shouldPromptPhoto: false,
                                bypassCode: data_1.draft.bypassCode || "",
                                bypassAttempts: typeof data_1.draft.bypassAttempts === 'number' ? data_1.draft.bypassAttempts : 0,
                                suggestedNewRule: data_1.draft.suggestedNewRule || ((_l = draftRef.current) === null || _l === void 0 ? void 0 : _l.suggestedNewRule) || ""
                            };
                            executeActualSave(draftToSave, draftToSave.bypassCode || "");
                        }
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _m.sent();
                    console.error("Błąd połączenia z asystentem:", err_1);
                    errorMsg_1 = {
                        id: "err_".concat(Date.now()),
                        role: "assistant",
                        content: "Przepraszam, miałem chwilowy problem z siecią. Spróbuj powtórzyć lub potwierdzić klikając przycisk.",
                        timestamp: new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
                    };
                    setMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [errorMsg_1], false); });
                    return [3 /*break*/, 6];
                case 5:
                    setIsThinking(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Obsługa dodawania zdjęć telefonem
    var handlePhotoSelect = function (e) {
        if (!e.target.files)
            return;
        var filesArray = Array.from(e.target.files);
        setPhotos(function (prev) { return __spreadArray(__spreadArray([], prev, true), filesArray, true); });
        var newPreviews = filesArray.map(function (f) { return URL.createObjectURL(f); });
        setPhotoPreviews(function (prev) { return __spreadArray(__spreadArray([], prev, true), newPreviews, true); });
    };
    var removePhoto = function (index) {
        setPhotos(function (prev) { return prev.filter(function (_, i) { return i !== index; }); });
        setPhotoPreviews(function (prev) {
            URL.revokeObjectURL(prev[index]);
            return prev.filter(function (_, i) { return i !== index; });
        });
    };
    // Zgłoszenie chęci zapisu zwrotu:
    // 1. Sprawdzenie blokady braku zdjęć przy naruszeniu reguł
    // 2. Wymuszone zapytanie i wyświetlenie okna kodu zabezpieczającego (bypass e-mail)
    var handleSaveReturn = function (overrideDraft) {
        var finalDraft = overrideDraft || draftRef.current || draft;
        // BEZWZGLĘDNA BLOKADA ZAPISU BEZ ZDJĘCIA GDY ZŁAMANO REGUŁY
        var needsPhoto = Boolean(finalDraft.shouldPromptPhoto ||
            (finalDraft.items || []).some(function (i) { return i.requiresPhoto || i.isSecured === false || i.condition === "USZKODZONY" || i.isSuspectedTransfer; }));
        if (needsPhoto && photos.length === 0) {
            speakText("Zatrzymano zapis. Zgodnie z regułami PESAM, przed zatwierdzeniem musisz wykonać zdjęcie niepospinanych materiałów lub uszkodzeń.");
            setTimeout(function () {
                var _a;
                try {
                    (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click();
                }
                catch (_b) { }
            }, 600);
            return;
        }
        // Jeśli kod bypass jest już podany lub ustalony w drafcie
        if (finalDraft.bypassCode) {
            executeActualSave(finalDraft, finalDraft.bypassCode);
            return;
        }
        // Zapytaj o kod w modalu przy ręcznym kliknięciu przycisku zapisu
        setPendingSaveDraft(finalDraft);
        setModalBypassInput(bypassCode || finalDraft.bypassCode || "");
        setIsBypassModalOpen(true);
    };
    // Właściwy zapis do bazy Firestore z wybranym kodem bypass
    var executeActualSave = function (targetDraft, effectiveBypassCode) { return __awaiter(_this, void 0, void 0, function () {
        var uploadedUrls, _i, photos_1, photo, photoRef, url, e_1, now, timestampIso, dateStr, timeStr, creatorName, protocolItems, hasSuspectedTransfer, protocolPayload, docRef, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsBypassModalOpen(false);
                    setIsUploading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 11, 12, 13]);
                    uploadedUrls = [];
                    _i = 0, photos_1 = photos;
                    _a.label = 2;
                case 2:
                    if (!(_i < photos_1.length)) return [3 /*break*/, 8];
                    photo = photos_1[_i];
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 6, , 7]);
                    photoRef = (0, storage_1.ref)(config_1.storage, "returns_no_protocol/".concat(Date.now(), "_").concat(photo.name));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(photoRef, photo)];
                case 4:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(photoRef)];
                case 5:
                    url = _a.sent();
                    uploadedUrls.push(url);
                    return [3 /*break*/, 7];
                case 6:
                    e_1 = _a.sent();
                    console.warn("Błąd uploadu zdjęcia:", e_1);
                    return [3 /*break*/, 7];
                case 7:
                    _i++;
                    return [3 /*break*/, 2];
                case 8:
                    now = new Date();
                    timestampIso = now.toISOString();
                    dateStr = now.toLocaleDateString("pl-PL");
                    timeStr = now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
                    creatorName = (user === null || user === void 0 ? void 0 : user.firstName) && (user === null || user === void 0 ? void 0 : user.lastName)
                        ? "".concat(user.firstName, " ").concat(user.lastName)
                        : ((user === null || user === void 0 ? void 0 : user.email) || "Magazynier");
                    protocolItems = (targetDraft.items || []).map(function (it, idx) {
                        var rawQty = it.quantity !== undefined && it.quantity !== null ? Number(it.quantity) : Number(it.returnQty);
                        var validQty = (!isNaN(rawQty) && rawQty > 0) ? rawQty : 1;
                        return {
                            dbId: "item_".concat(Date.now(), "_").concat(idx),
                            name: it.name,
                            quantity: validQty,
                            returnQty: validQty,
                            unit: it.unit || "szt.",
                            category: it.category || "Inne Materiały, Drewno i Odpady",
                            type: it.type || (it.inventoryNumber ? "UNIQUE" : "BULK"),
                            inventoryNumber: it.inventoryNumber || "",
                            condition: it.condition || (it.isSecured === false ? "USZKODZONY / NIEPOSPINANY" : "SPRAWNY"),
                            declaredStatus: it.condition || (it.isSecured === false ? "USZKODZONY / NIEPOSPINANY" : "SPRAWNY / POSEGREGOWANY"),
                            rulesCompliant: it.isRuleCompliant !== false && !it.isSuspectedTransfer,
                            ruleNotes: it.ruleNotes || (it.isSecured ? "Zgodne: pospinane i posegregowane" : "Zwrot bez protokołu"),
                            isSuspectedTransfer: Boolean(it.isSuspectedTransfer),
                            requiresPhoto: Boolean(it.requiresPhoto),
                            isResidual: true
                        };
                    });
                    hasSuspectedTransfer = protocolItems.some(function (it) { return it.isSuspectedTransfer; });
                    protocolPayload = {
                        protocolId: "ZBP/".concat(now.getFullYear(), "/").concat((now.getMonth() + 1).toString().padStart(2, "0"), "/").concat(Math.floor(1000 + Math.random() * 9000)),
                        type: "RETURN",
                        isWithoutProtocol: true,
                        status: "SZKIC_KIEROWCY", // Gotowy do ostatecznego zatwierdzenia w protokołach
                        siteName: targetDraft.siteName || "Budowa nieokreślona (do weryfikacji)",
                        siteId: targetDraft.siteId || "",
                        driverName: targetDraft.driver || "Kierowca nieokreślony",
                        reasonForNoProtocol: targetDraft.reasonForNoProtocol || "Brak informacji",
                        isSuspectedTransfer: hasSuspectedTransfer,
                        createdByName: creatorName,
                        createdByEmail: (user === null || user === void 0 ? void 0 : user.email) || "",
                        createdAt: timestampIso,
                        date: dateStr,
                        time: timeStr,
                        items: protocolItems,
                        photoUrls: uploadedUrls,
                        audioNotes: "Zgłoszono głosowo przez asystenta placu (zwrot bez protokołu)",
                        aiConversationTranscript: messages.map(function (m) { return "".concat(m.role === "user" ? "Magazynier" : "AI", ": ").concat(m.content); }).join("\n"),
                        notes: "Zwrot bez protoko\u0142u z budowy: ".concat(targetDraft.siteName || "Brak", ". Kierowca: ").concat(targetDraft.driver || "Brak", ". Pow\u00F3d braku protoko\u0142u: ").concat(targetDraft.reasonForNoProtocol || "Nie określono", ".").concat(hasSuspectedTransfer ? " ⚠️ WYKRYTO PODEJRZENIE PRZERZUTU MIĘDZY BUDOWAMI (brak na stanie budowy)." : "")
                    };
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "protocols"), protocolPayload)];
                case 9:
                    docRef = _a.sent();
                    // Zapisz także w kolekcji returns_without_protocol
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "returns_without_protocol", docRef.id), __assign(__assign({}, protocolPayload), { id: docRef.id }))];
                case 10:
                    // Zapisz także w kolekcji returns_without_protocol
                    _a.sent();
                    setSavedDocId(protocolPayload.protocolId);
                    setIsSavedSuccess(true);
                    setBypassCode(effectiveBypassCode.trim());
                    if (effectiveBypassCode.trim()) {
                        speakText("Zwrot bez protoko\u0142u numer ".concat(protocolPayload.protocolId, " zosta\u0142 zapisany. U\u017Cyto kodu zabezpieczaj\u0105cego, alert e-mail zosta\u0142 wy\u0142\u0105czony."));
                    }
                    else {
                        speakText("Zwrot bez protoko\u0142u numer ".concat(protocolPayload.protocolId, " zosta\u0142 pomy\u015Blnie zapisany w systemie i wys\u0142ano alert."));
                    }
                    // 3. Wysłanie alertu e-mail jeśli zdefiniowano odbiorców w ustawieniach
                    try {
                        fetch("/api/plac/zwrot-bez-protokolu/alert-email", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                protocolId: protocolPayload.protocolId,
                                siteName: targetDraft.siteName || "Nieokreślona",
                                driverName: targetDraft.driver || "Nieokreślony",
                                reasonForNoProtocol: targetDraft.reasonForNoProtocol || "Brak informacji",
                                items: protocolItems,
                                photoUrls: uploadedUrls,
                                aiConversationTranscript: protocolPayload.aiConversationTranscript,
                                bypassCode: effectiveBypassCode.trim(),
                                suggestedNewRule: targetDraft.suggestedNewRule || ""
                            })
                        }).catch(function (e) { return console.warn("Błąd wysyłania alertu e-mail:", e); });
                    }
                    catch (errEmail) {
                        console.warn("Błąd triggera maila:", errEmail);
                    }
                    return [3 /*break*/, 13];
                case 11:
                    err_2 = _a.sent();
                    console.error("Błąd zapisu zwrotu:", err_2);
                    alert("Błąd zapisu w bazie danych: " + ((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || err_2));
                    return [3 /*break*/, 13];
                case 12:
                    setIsUploading(false);
                    return [7 /*endfinally*/];
                case 13: return [2 /*return*/];
            }
        });
    }); };
    // Nowy zwrot (reset formularza)
    var handleResetAll = function () {
        photoPreviews.forEach(function (p) { return URL.revokeObjectURL(p); });
        setPhotos([]);
        setPhotoPreviews([]);
        var initialDraft = {
            siteName: "",
            siteId: "",
            driver: "",
            reasonForNoProtocol: "",
            items: [],
            missingFields: ["budowa", "kierowca"],
            isReadyToSave: false,
            shouldPromptPhoto: false,
            bypassAttempts: 0
        };
        draftRef.current = initialDraft;
        setDraft(initialDraft);
        setSavedDocId(null);
        setIsSavedSuccess(false);
        var restartText = "Podaj nazwę budowy, z której przyjechał zwrot.";
        var restartMsg = {
            id: "restart_".concat(Date.now()),
            role: "assistant",
            content: restartText,
            timestamp: new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
        };
        messagesRef.current = [restartMsg];
        setMessages([restartMsg]);
        speakText(restartText);
    };
    return (<div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none pb-20">
            {/* Sticky Header */}
            <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur shadow-xl">
                <div className="max-w-xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <link_1.default href="/plac" className="w-10 h-10 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-black text-lg transition active:scale-95 shrink-0" title="Wróć do menu placu">
                            ←
                        </link_1.default>
                        <div className="min-w-0">
                            <h1 className="text-base font-black tracking-wider text-indigo-400 leading-tight uppercase flex items-center gap-1.5 truncate">
                                <span>🎙️</span>
                                <span className="truncate">Zwrot Bez Protokołu</span>
                            </h1>
                            <p className="text-[11px] font-bold text-slate-400 tracking-wide leading-tight truncate">
                                Głosowy Asystent Magazyniera AI
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {/* Wyciszenie głosu AI */}
                        <button type="button" onClick={function () {
            var nextVal = !isAudioEnabled;
            setIsAudioEnabled(nextVal);
            if (!nextVal && typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
                setIsSpeaking(false);
            }
        }} className={"px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ".concat(isAudioEnabled
            ? "border-indigo-500/40 bg-indigo-950/80 text-indigo-300"
            : "border-slate-700 bg-slate-800 text-slate-400")} title={isAudioEnabled ? "Głos AI włączony" : "Głos AI wyciszony"}>
                            <span>{isAudioEnabled ? "🔊" : "🔇"}</span>
                            <span className="hidden sm:inline">{isAudioEnabled ? "Głos WŁ" : "Głos WYŁ"}</span>
                        </button>

                        {/* Tryb Hands-free */}
                        <button type="button" onClick={function () { return setHandsFree(!handsFree); }} className={"px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ".concat(handsFree
            ? "border-emerald-500/40 bg-emerald-950/80 text-emerald-300"
            : "border-slate-700 bg-slate-800 text-slate-400")} title="Automatyczny dialog bez dotykania ekranu">
                            <span>🤝</span>
                            <span className="hidden sm:inline">Hands-Free</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Sukces - ekran zatwierdzenia */}
            {isSavedSuccess ? (<main className="max-w-xl mx-auto w-full p-4 flex-1 space-y-4 animate-fade-in">
                    <section className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-950 p-6 text-center space-y-4 shadow-2xl">
                        <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-3xl flex items-center justify-center mx-auto animate-bounce">
                            ✓
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-white">
                                Zwrot Bez Protokołu Zapisany!
                            </h2>
                            <p className="text-xs text-emerald-300 font-mono mt-1 font-bold">
                                Numer ewidencyjny: {savedDocId}
                            </p>
                        </div>

                        <div className="bg-slate-950/80 rounded-2xl border border-slate-800 p-4 text-left text-xs space-y-2">
                            <div className="flex justify-between">
                                <span className="text-slate-400">Budowa:</span>
                                <span className="font-bold text-white">{draft.siteName || "Nieokreślona"}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-400">Kierowca / Zdający:</span>
                                <span className="font-bold text-white">{draft.driver || "Nieokreślony"}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-400">Ilość pozycji:</span>
                                <span className="font-bold text-indigo-300">{draft.items.length} pozycji</span>
                            </div>
                            {photos.length > 0 && (<div className="flex justify-between">
                                    <span className="text-slate-400">Dołączone zdjęcia:</span>
                                    <span className="font-bold text-white">{photos.length} szt.</span>
                                </div>)}
                        </div>

                        <div className="flex flex-col gap-2.5 pt-2">
                            <button type="button" onClick={handleResetAll} className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg transition active:scale-95">
                                🎙️ Zgłoś kolejny zwrot
                            </button>
                            <link_1.default href="/plac" className="w-full py-3 rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs text-center transition">
                                Wróć do menu placu
                            </link_1.default>
                        </div>
                    </section>
                </main>) : (<main className="max-w-xl mx-auto w-full p-4 flex-1 space-y-4">
                    {/* Live Return Card (Bieżący stan rozpoznany przez AI) */}
                    <section className="rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/30 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-xl space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"/>
                                Podgląd zgłoszenia w toku
                            </span>
                            {draft.items.length > 0 && (<span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-2 py-0.5 rounded-full font-bold">
                                    {draft.items.length} {draft.items.length === 1 ? "pozycja" : "pozycje"}
                                </span>)}
                        </div>

                        {/* Pasek budowy i kierowcy */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5">
                                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                                    <span>🏗️</span> Budowa:
                                </div>
                                <div className="font-black text-white truncate mt-0.5">
                                    {draft.siteName ? (<span className="text-emerald-400">{draft.siteName}</span>) : (<span className="text-amber-400/90 text-[11px] font-normal italic">⚠️ Czeka na wskazanie</span>)}
                                </div>
                            </div>

                            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5">
                                <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                                    <span>🚚</span> Kierowca:
                                </div>
                                <div className="font-black text-white truncate mt-0.5">
                                    {draft.driver ? (<span className="text-emerald-400">{draft.driver}</span>) : (<span className="text-amber-400/90 text-[11px] font-normal italic">⚠️ Czeka na nazwisko</span>)}
                                </div>
                            </div>
                        </div>

                        {/* Pasek powodu braku protokołu */}
                        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5 text-xs flex items-center justify-between gap-2">
                            <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1 shrink-0">
                                <span>📄</span> Powód braku protokołu:
                            </div>
                            <div className="font-medium text-right text-xs truncate">
                                {draft.reasonForNoProtocol ? (<span className="text-indigo-300 font-bold">{draft.reasonForNoProtocol}</span>) : (<span className="text-amber-400/80 text-[11px] italic">⚠️ Do ustalenia z kierowcą</span>)}
                            </div>
                        </div>

                        {/* Wymóg wykonania zdjęcia przy złamaniu reguł - Wielki przycisk 1-tap */}
                        {(draft.shouldPromptPhoto || draft.items.some(function (i) { return i.requiresPhoto || i.isSecured === false || i.condition === "USZKODZONY" || i.isSuspectedTransfer; })) && photos.length === 0 && (<div onClick={function () { var _a; return (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="cursor-pointer bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 text-slate-950 p-4 rounded-3xl shadow-xl shadow-amber-950/40 flex items-center justify-between gap-3 animate-pulse active:scale-95 transition border-2 border-yellow-300">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="text-3xl animate-bounce shrink-0">📸</span>
                                    <div className="min-w-0">
                                        <h4 className="font-black text-sm uppercase tracking-wide text-slate-950 leading-tight">
                                            Dotknij, aby zrobić zdjęcie
                                        </h4>
                                        <p className="text-[11px] font-bold text-amber-950 leading-tight mt-0.5 truncate">
                                            Wykryto naruszenie reguł lub uszkodzenie – aparat gotowy
                                        </p>
                                    </div>
                                </div>
                                <button type="button" onClick={function (e) {
                    var _a;
                    e.stopPropagation();
                    (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click();
                }} className="px-3.5 py-2 rounded-2xl bg-slate-950 hover:bg-slate-900 text-amber-300 font-black text-xs shrink-0 flex items-center gap-1.5 shadow-md active:scale-90 transition">
                                    <span>📷</span> Aparat
                                </button>
                            </div>)}

                        {/* Lista rozpoznanych pozycji z weryfikacją reguł */}
                        {draft.items.length > 0 ? (<div className="space-y-2 pt-1">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                    Rozpoznane materiały i zgodność z regułami:
                                </span>
                                {draft.items.map(function (it, idx) { return (<div key={idx} className={"bg-slate-950/90 border rounded-2xl p-3 flex flex-col gap-1.5 ".concat(it.isSuspectedTransfer
                        ? "border-amber-500/50 shadow-lg shadow-amber-950/20"
                        : "border-slate-800")}>
                                        <div className="flex items-center justify-between">
                                            <span className="font-black text-sm text-white flex items-center gap-1.5 flex-wrap">
                                                <span>•</span> {it.name}
                                                {it.inventoryNumber && (<span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded-md border border-cyan-700/60 font-bold">
                                                        Nr mag: {it.inventoryNumber}
                                                    </span>)}
                                            </span>
                                            <span className="text-xs font-mono font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-lg border border-amber-400/20">
                                                {it.quantity} {it.unit}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-1.5 pt-0.5">
                                            <span className="text-slate-400">Kategoria: {it.category}</span>
                                            <div className="flex items-center gap-1 flex-wrap">
                                                {it.condition === "SPRAWNY" && (<span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-700/60 px-2 py-0.5 rounded-full font-bold">
                                                        ✓ Sprawny
                                                    </span>)}
                                                {it.condition === "USZKODZONY" && (<span className="text-[10px] bg-red-950 text-red-400 border border-red-700/60 px-2 py-0.5 rounded-full font-bold">
                                                        ⚠️ Uszkodzony
                                                    </span>)}
                                                {it.isSecured === true && (<span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-700/60 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                                                        ✓ Pospinane i posegregowane
                                                    </span>)}
                                                {it.isSecured === false && (<span className="text-[10px] bg-red-950 text-red-400 border border-red-700/60 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                                                        ⚠️ Niepospinane / Naruszenie reguły
                                                    </span>)}
                                                {it.isSecured === null && !it.condition && (<span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-700/60 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                                                        ❓ Wymaga dopytania
                                                    </span>)}
                                                {it.isSuspectedTransfer && (<span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-600/70 px-2 py-0.5 rounded-full font-black flex items-center gap-1">
                                                        ⚠️ Podejrzenie przerzutu
                                                    </span>)}
                                            </div>
                                        </div>

                                        {it.ruleNotes && (<p className="text-[11px] text-slate-300 bg-slate-900/60 rounded-xl px-2.5 py-1 border border-slate-800/80 italic">
                                                {it.ruleNotes}
                                            </p>)}
                                    </div>); })}
                            </div>) : (<p className="text-xs text-slate-400 italic text-center py-2">
                                Wciśnij mikrofon i powiedz co przyjechało (np. &quot;Zapisz zwrot, kubik desek&quot;)
                            </p>)}

                        {/* Zdjęcia zwrotu */}
                        <div className="pt-1">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                    Zdjęcia zwrotu ({photos.length}):
                                </span>
                                <button type="button" onClick={function () { var _a; return (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="text-xs text-indigo-300 hover:text-indigo-200 bg-indigo-950/60 border border-indigo-700/50 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 active:scale-95 transition">
                                    <span>📸</span> Zrób zdjęcie telefonem
                                </button>
                                <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={handlePhotoSelect}/>
                            </div>

                            {photoPreviews.length > 0 && (<div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                                    {photoPreviews.map(function (url, i) { return (<div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-slate-700">
                                            <img src={url} alt={"Podgl\u0105d ".concat(i)} className="w-full h-full object-cover"/>
                                            <button type="button" onClick={function () { return removePhoto(i); }} className="absolute top-0.5 right-0.5 w-5 h-5 bg-black/80 text-white rounded-full text-xs font-black flex items-center justify-center">
                                                ✕
                                            </button>
                                        </div>); })}
                                </div>)}
                        </div>

                        {/* Opcja kodu bypass dla powiadomień e-mail */}
                        <div className="bg-slate-950/60 rounded-xl p-2.5 border border-slate-800 text-[11px] flex items-center justify-between gap-2">
                            <span className="text-slate-400 flex items-center gap-1 shrink-0 font-medium">
                                <span>🔑</span> Kod bypass alertu:
                            </span>
                            {bypassCode ? (<div className="flex items-center gap-1.5">
                                    <span className="bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono font-bold px-2 py-0.5 rounded text-[10px]">
                                        🛡️ {bypassCode} (pomiń e-mail)
                                    </span>
                                    <button type="button" onClick={function () { return setBypassCode(""); }} className="text-slate-500 hover:text-red-400 text-xs px-1" title="Usuń kod bypass">
                                        ✕
                                    </button>
                                </div>) : (<div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-500">Powiadomienie do dyrekcji aktywne</span>
                                    <button type="button" onClick={function () {
                    setModalBypassInput("");
                    setIsBypassModalOpen(true);
                }} className="bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-indigo-300 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] font-mono transition">
                                        🔐 Podaj kod
                                    </button>
                                </div>)}
                        </div>

                        {/* Przycisk natychmiastowego zapisu jeśli magazynier woli kliknąć */}
                        {draft.items.length > 0 && (<button type="button" onClick={function () { return handleSaveReturn(); }} disabled={isUploading} className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center justify-center gap-2 disabled:opacity-50">
                                <span>{isUploading ? "⏳ Zapisywanie..." : "💾 Zatwierdź i Zapisz Zwrot"}</span>
                            </button>)}
                    </section>

                    {/* Chat Log (Dymki dialogu Magazynier vs Asystent) */}
                    <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 min-h-[160px] max-h-[300px] overflow-y-auto scrollbar-thin">
                        {messages.map(function (msg) { return (<div key={msg.id} className={"flex flex-col ".concat(msg.role === "user" ? "items-end" : "items-start")}>
                                <div className={"max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed shadow-sm ".concat(msg.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-xs"
                    : "bg-slate-800 text-slate-100 border border-slate-700 rounded-bl-xs")}>
                                    {msg.role === "assistant" && (<div className="flex items-center gap-1.5 mb-1 text-[10px] font-black text-indigo-400 uppercase tracking-wider">
                                            <span>🤖 Asystent Magazynu</span>
                                        </div>)}
                                    <p>{msg.content}</p>
                                </div>
                                <span className="text-[9px] text-slate-500 px-1 mt-0.5 font-mono">
                                    {msg.timestamp}
                                </span>
                            </div>); })}

                        {isThinking && (<div className="flex items-center gap-2 text-xs text-indigo-300 animate-pulse bg-indigo-950/40 p-2.5 rounded-2xl border border-indigo-500/20 w-fit">
                                <span className="text-base animate-spin">🌀</span>
                                <span>AI analizuje zgłoszenie i reguły...</span>
                            </div>)}

                        <div ref={messagesEndRef}/>
                    </section>

                    {/* Szybkie odpowiedzi (Quick Replies) */}
                    {quickReplies.length > 0 && (<div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                            {quickReplies.map(function (reply, idx) { return (<button key={idx} type="button" onClick={function () { return handleSendMessage(reply); }} className="px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-950/50 hover:bg-indigo-900 text-indigo-200 text-xs font-bold whitespace-nowrap active:scale-95 transition shrink-0">
                                    {reply}
                                </button>); })}
                        </div>)}

                    {/* Centralny Duży Przycisk Mówienia (Voice Interaction Center) */}
                    <div className="pt-2 flex flex-col items-center justify-center space-y-3">
                        <div className="relative">
                            {/* Efekt fal dźwiękowych podczas nasłuchu */}
                            {isListening && (<span className="absolute -inset-4 rounded-full bg-red-500/30 animate-ping pointer-events-none"/>)}
                            {isSpeaking && (<span className="absolute -inset-4 rounded-full bg-indigo-500/30 animate-pulse pointer-events-none"/>)}

                            <button type="button" onClick={function () {
                if (isListening) {
                    stopListening();
                }
                else {
                    startListening();
                }
            }} className={"relative w-20 h-20 rounded-full flex items-center justify-center text-3xl shadow-2xl transition active:scale-90 ".concat(isListening
                ? "bg-red-600 hover:bg-red-500 text-white shadow-red-500/50 ring-4 ring-red-400"
                : isSpeaking
                    ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/50 ring-4 ring-indigo-400"
                    : "bg-gradient-to-tr from-indigo-600 via-blue-600 to-amber-500 hover:opacity-90 text-white shadow-indigo-500/40")} title={isListening ? "Kliknij, aby zatrzymać nasłuch" : "Kliknij i mów do asystenta"}>
                                {isListening ? "🔴" : isSpeaking ? "🔊" : "🎙️"}
                            </button>
                        </div>

                        <div className="text-center">
                            <p className="text-xs font-black tracking-wide text-white">
                                {isListening
                ? "Słucham Cię... Mów śmiało!"
                : isSpeaking
                    ? "Aplikacja mówi do Ciebie..."
                    : "Wciśnij i powiedz co chcesz zgłosić"}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                {handsFree
                ? "Tryb Hands-Free: AI samo wznawia nasłuch po zakończeniu wypowiedzi"
                : "Możesz też pisać w polu tekstowym poniżej"}
                            </p>
                        </div>

                        {/* Pole wpisywania ręcznego jako alternatywa */}
                        <form onSubmit={function (e) {
                e.preventDefault();
                handleSendMessage(inputText);
            }} className="w-full flex items-center gap-2 pt-1">
                            <input type="text" value={inputText} onChange={function (e) { return setInputText(e.target.value); }} placeholder="Wpisz lub popraw np. 'Budowa Wielicka, kubik desek'..." className="flex-1 bg-slate-900 border border-slate-700 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"/>
                            <button type="submit" disabled={!inputText.trim() || isThinking} className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-xs shrink-0 transition">
                                Wyślij
                            </button>
                        </form>
                    </div>

                    {/* PŁYWAJĄCY PRZYCISK APARATU - ZAWSZE WIDOCZNY GDY WYMAGANE JEST ZDJĘCIE */}
                    {(draft.shouldPromptPhoto || draft.items.some(function (i) { return i.requiresPhoto || i.isSecured === false || i.condition === "USZKODZONY" || i.isSuspectedTransfer; })) && photos.length === 0 && (<div className="fixed bottom-3 left-3 right-3 z-50 max-w-xl mx-auto animate-bounce">
                            <div onClick={function () { var _a; return (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="cursor-pointer bg-gradient-to-r from-red-600 via-amber-600 to-yellow-500 text-white p-3.5 rounded-2xl shadow-2xl shadow-red-950/80 border-2 border-yellow-300 flex items-center justify-between gap-3 active:scale-95 transition">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-3xl shrink-0">📸</span>
                                    <div className="min-w-0">
                                        <h4 className="font-black text-xs uppercase tracking-wide text-white leading-tight">
                                            WYMAGANE ZDJĘCIE JAKO DOWÓD!
                                        </h4>
                                        <p className="text-[10px] font-bold text-yellow-200 leading-tight mt-0.5 truncate">
                                            Dotknij tutaj, aby natychmiast otworzyć aparat
                                        </p>
                                    </div>
                                </div>
                                <span className="px-3 py-1.5 rounded-xl bg-slate-950 text-yellow-300 font-black text-xs shrink-0 shadow flex items-center gap-1">
                                    📷 Aparat
                                </span>
                            </div>
                        </div>)}
                    {/* MODAL WYMOGU DECYZJI O KODZIE ZABEZPIECZAJĄCYM PRZED ZAPISEM */}
                    {isBypassModalOpen && (<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
                            <div className="w-full max-w-md bg-slate-900 border-2 border-indigo-500/50 rounded-3xl p-5 shadow-2xl space-y-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-2xl shrink-0">
                                        🔐
                                    </div>
                                    <div>
                                        <h3 className="text-base font-black text-white">
                                            Kod Zabezpieczający (Alert E-mail)
                                        </h3>
                                        <p className="text-xs text-indigo-300 font-semibold">
                                            Potwierdzenie zapisu zwrotu bez protokołu
                                        </p>
                                    </div>
                                </div>

                                <div className="bg-slate-950/70 rounded-2xl p-3.5 border border-slate-800 text-xs text-slate-300 leading-relaxed space-y-2">
                                    <p>
                                        Zgodnie z regułami PESAM, zwrot bez protokołu zostanie zarejestrowany w systemie oraz domyślnie wyśle alert e-mail do kierownictwa.
                                    </p>
                                    <p className="font-bold text-amber-300">
                                        Jeśli posiadasz kod autoryzacyjny, podaj go poniżej, aby zablokować powiadomienie do dyrekcji.
                                    </p>
                                </div>

                                {/* Pole wpisania kodu */}
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                        Kod zabezpieczający:
                                    </label>
                                    <div className="flex gap-2">
                                        <input type="password" value={modalBypassInput} onChange={function (e) { return setModalBypassInput(e.target.value); }} placeholder="Wpisz kod zabezpieczający..." className="flex-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-indigo-300 outline-none"/>
                                    </div>
                                </div>

                                {/* Przyciski decyzyjne */}
                                <div className="space-y-2 pt-2">
                                    <button type="button" onClick={function () {
                    var codeToUse = modalBypassInput.trim();
                    executeActualSave(pendingSaveDraft || draft, codeToUse);
                }} disabled={isUploading} className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center justify-center gap-2">
                                        <span>🛡️ Zatwierdź z kodem</span>
                                    </button>

                                    <button type="button" onClick={function () {
                    executeActualSave(pendingSaveDraft || draft, "");
                }} disabled={isUploading} className="w-full py-2.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-black text-xs uppercase tracking-wider active:scale-95 transition flex items-center justify-center gap-2">
                                        <span>✉️ Zatwierdź bez kodu (Wyślij alert do dyrekcji)</span>
                                    </button>

                                    <button type="button" onClick={function () { return setIsBypassModalOpen(false); }} className="w-full py-2 text-center text-xs font-bold text-slate-400 hover:text-white transition">
                                        ✕ Anuluj i wróć do edycji
                                    </button>
                                </div>
                            </div>
                        </div>)}
                </main>)}
        </div>);
}
