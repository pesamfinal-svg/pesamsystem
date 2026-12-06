// src/app/(dashboard)/protocols/page.tsx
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
exports.default = ProtocolsHub;
var react_1 = require("react");
var react_dom_1 = require("react-dom");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var ClaimInvestigationModal_1 = require("@/components/claims/ClaimInvestigationModal");
var permissions_1 = require("@/lib/auth/permissions");
var residualCategories_1 = require("@/lib/constants/residualCategories");
function ProtocolsHub() {
    var _this = this;
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    var user = (0, AuthContext_1.useAuth)().user;
    var _k = (0, react_1.useState)([]), sites = _k[0], setSites = _k[1];
    var _l = (0, react_1.useState)([]), inventory = _l[0], setInventory = _l[1];
    var _m = (0, react_1.useState)(true), loading = _m[0], setLoading = _m[1];
    // Stany dla WYDANIA
    var _o = (0, react_1.useState)(false), isIssueModalOpen = _o[0], setIsIssueModalOpen = _o[1];
    var _p = (0, react_1.useState)(""), issueSiteInput = _p[0], setIssueSiteInput = _p[1];
    var _q = (0, react_1.useState)([]), cart = _q[0], setCart = _q[1];
    var _r = (0, react_1.useState)(null), bulkPickModal = _r[0], setBulkPickModal = _r[1];
    // Stany dla WPISU RĘCZNEGO (Wydania)
    var _s = (0, react_1.useState)(false), isManualModalOpen = _s[0], setIsManualModalOpen = _s[1];
    var _t = (0, react_1.useState)(""), manualName = _t[0], setManualName = _t[1];
    var _u = (0, react_1.useState)(""), manualQty = _u[0], setManualQty = _u[1];
    var _v = (0, react_1.useState)("szt."), manualUnit = _v[0], setManualUnit = _v[1];
    var _w = (0, react_1.useState)(false), manualIsPermanent = _w[0], setManualIsPermanent = _w[1];
    var _x = (0, react_1.useState)(""), manualLocation = _x[0], setManualLocation = _x[1];
    var _y = (0, react_1.useState)(""), manualCategory = _y[0], setManualCategory = _y[1];
    var _z = (0, react_1.useState)(""), manualSubcategory = _z[0], setManualSubcategory = _z[1];
    var resetManualFields = function () {
        setManualName("");
        setManualQty("");
        setManualUnit("szt.");
        setManualIsPermanent(false);
        setManualLocation("");
        setManualCategory("");
        setManualSubcategory("");
        setManualSuggestions([]);
        setSelectedManualItem(null);
    };
    var renderManualPermanentSettings = function (accentColor) {
        if (accentColor === void 0) { accentColor = "orange"; }
        if (!manualIsPermanent)
            return null;
        var borderFocus = accentColor === "blue"
            ? "focus:border-blue-500"
            : accentColor === "purple"
                ? "focus:border-purple-500"
                : "focus:border-orange-500";
        var currentCatObj = categoriesList.find(function (c) { return c.name === manualCategory || c.id === manualCategory; });
        var subList = (currentCatObj === null || currentCatObj === void 0 ? void 0 : currentCatObj.subcategories) || [];
        return (<div className="space-y-3 p-3 bg-amber-50/80 border border-amber-200 rounded-xl animate-fade-in text-left">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-900 uppercase tracking-tight">
                    <span>📍</span>
                    <span>Przypisz do strefy i kategorii</span>
                </div>

                {/* 1. Strefa składowania (Sektor placu) */}
                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                        Strefa składowania (Sektor placu)
                    </label>
                    <select value={manualLocation} onChange={function (e) {
                var locName = e.target.value;
                setManualLocation(locName);
                // Inteligentna podpowiedź kategorii ze strefy (jeśli użytkownik jeszcze nie wybrał):
                if (locName && !manualCategory) {
                    var locObj = warehouseStorageLocations.find(function (l) { return l.name === locName; });
                    if (locObj && Array.isArray(locObj.categories) && locObj.categories.length > 0) {
                        var firstCatId_1 = locObj.categories[0];
                        var matched = categoriesList.find(function (c) { return c.id === firstCatId_1 || c.name === firstCatId_1; });
                        if (matched)
                            setManualCategory(matched.name);
                    }
                }
            }} className={"w-full p-2.5 border-2 border-amber-300 rounded-xl outline-none ".concat(borderFocus, " text-xs font-bold bg-white text-slate-800 cursor-pointer")}>
                        <option value="">-- Wybierz strefę na placu --</option>
                        {warehouseStorageLocations.map(function (loc) { return (<option key={loc.id || loc.name} value={loc.name}>
                                📍 {loc.name} {loc.capacityJpp ? "(max ".concat(loc.capacityJpp, " JPP)") : ""}
                            </option>); })}
                    </select>
                </div>

                {/* 2. Główna Kategoria */}
                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                        Główna Kategoria
                    </label>
                    <select value={manualCategory} onChange={function (e) {
                setManualCategory(e.target.value);
                setManualSubcategory("");
            }} className={"w-full p-2.5 border-2 border-amber-300 rounded-xl outline-none ".concat(borderFocus, " text-xs font-bold bg-white text-slate-800 cursor-pointer")}>
                        <option value="">-- Wybierz kategorię --</option>
                        {categoriesList.map(function (cat) { return (<option key={cat.id || cat.name} value={cat.name}>
                                {cat.icon || "📦"} {cat.name}
                            </option>); })}
                    </select>
                </div>

                {/* 3. Podkategoria (dynamiczna wg kategorii) */}
                {manualCategory && subList.length > 0 && (<div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                            Podkategoria
                        </label>
                        <select value={manualSubcategory} onChange={function (e) { return setManualSubcategory(e.target.value); }} className={"w-full p-2.5 border-2 border-amber-300 rounded-xl outline-none ".concat(borderFocus, " text-xs font-bold bg-white text-slate-800 cursor-pointer")}>
                            <option value="">-- Wybierz podkategorię --</option>
                            {subList.map(function (sub) { return (<option key={sub} value={sub}>{sub}</option>); })}
                        </select>
                    </div>)}
            </div>);
    };
    // --- NOWE: Wyszukiwarka dla wpisów ręcznych ---
    var _0 = (0, react_1.useState)([]), manualSuggestions = _0[0], setManualSuggestions = _0[1];
    var _1 = (0, react_1.useState)(null), selectedManualItem = _1[0], setSelectedManualItem = _1[1];
    var normalizeString = function (str) {
        return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, "");
    };
    var handleManualNameChange = function (val) {
        setManualName(val);
        setSelectedManualItem(null);
        var cleanQuery = normalizeString(val);
        if (cleanQuery.trim().length > 1) {
            var queryWords_1 = cleanQuery.split(/\s+/).filter(function (w) { return w !== ""; });
            var matched = inventory.filter(function (item) {
                // Podpowiadamy tylko z przedmiotów masowych (BULK), bo wpisy ręczne nie mogą być unikalnymi maszynami
                if (item.type !== "BULK")
                    return false;
                var cleanItemName = normalizeString(item.name);
                return queryWords_1.every(function (word) { return cleanItemName.includes(word); });
            });
            setManualSuggestions(matched.slice(0, 5));
        }
        else {
            setManualSuggestions([]);
        }
    };
    var selectManualSuggestion = function (item) {
        setManualName(item.name);
        setSelectedManualItem(item);
        setManualUnit(item.unit || "szt.");
        setManualSuggestions([]);
    };
    // Stany dla ZWROTU APLIKACYJNEGO
    var _2 = (0, react_1.useState)(false), isReturnModalOpen = _2[0], setIsReturnModalOpen = _2[1];
    var _3 = (0, react_1.useState)(""), returnSiteId = _3[0], setReturnSiteId = _3[1];
    var _4 = (0, react_1.useState)([]), returnCart = _4[0], setReturnCart = _4[1];
    var _5 = (0, react_1.useState)("UNIQUE"), returnActiveTab = _5[0], setReturnActiveTab = _5[1];
    var _6 = (0, react_1.useState)(false), isReturnManualModalOpen = _6[0], setIsReturnManualModalOpen = _6[1];
    // Stany dla AKCEPTACJI ZWROTÓW
    var _7 = (0, react_1.useState)(false), isAcceptModalOpen = _7[0], setIsAcceptModalOpen = _7[1];
    var _8 = (0, react_1.useState)([]), pendingProtocols = _8[0], setPendingProtocols = _8[1];
    var _9 = (0, react_1.useState)(null), selectedProtocol = _9[0], setSelectedProtocol = _9[1];
    var _10 = (0, react_1.useState)({}), acceptInputs = _10[0], setAcceptInputs = _10[1];
    var _11 = (0, react_1.useState)(false), isSubmitting = _11[0], setIsSubmitting = _11[1];
    // Stany dla Zdjęć i Dopisywania w Akceptacji
    var _12 = (0, react_1.useState)([]), returnPhotos = _12[0], setReturnPhotos = _12[1];
    var _13 = (0, react_1.useState)(false), isAddFromSiteOpen = _13[0], setIsAddFromSiteOpen = _13[1];
    var _14 = (0, react_1.useState)("UNIQUE"), acceptSiteTab = _14[0], setAcceptSiteTab = _14[1];
    var _15 = (0, react_1.useState)(false), isAddManualToAcceptOpen = _15[0], setIsAddManualToAcceptOpen = _15[1];
    var _16 = (0, react_1.useState)(function () { return new Date().toISOString().split('T')[0]; }), acceptReturnDocDate = _16[0], setAcceptReturnDocDate = _16[1];
    // Stany dla Pozostałości budowlanych (Krok 1, 2, 3)
    var _17 = (0, react_1.useState)(false), isResidualModalOpen = _17[0], setIsResidualModalOpen = _17[1];
    var _18 = (0, react_1.useState)(""), returnResidualNotes = _18[0], setReturnResidualNotes = _18[1];
    var _19 = (0, react_1.useState)(false), isParsingResiduals = _19[0], setIsParsingResiduals = _19[1];
    var _20 = (0, react_1.useState)(false), isParsingReturnResiduals = _20[0], setIsParsingReturnResiduals = _20[1];
    var _21 = (0, react_1.useState)(false), isVerifyingPhoto = _21[0], setIsVerifyingPhoto = _21[1];
    var _22 = (0, react_1.useState)(null), aiPhotoReport = _22[0], setAiPhotoReport = _22[1];
    // Stany dla ZWROTÓW PAPIEROWYCH
    var _23 = (0, react_1.useState)(false), isPaperReturnModalOpen = _23[0], setIsPaperReturnModalOpen = _23[1];
    var _24 = (0, react_1.useState)(""), paperReturnSiteId = _24[0], setPaperReturnSiteId = _24[1];
    var _25 = (0, react_1.useState)(""), paperDocReference = _25[0], setPaperDocReference = _25[1];
    var _26 = (0, react_1.useState)("KIEROWNIK"), paperDocSource = _26[0], setPaperDocSource = _26[1];
    var _27 = (0, react_1.useState)([]), paperReturnCart = _27[0], setPaperReturnCart = _27[1];
    var _28 = (0, react_1.useState)("UNIQUE"), paperReturnActiveTab = _28[0], setPaperReturnActiveTab = _28[1];
    var _29 = (0, react_1.useState)(false), isPaperManualModalOpen = _29[0], setIsPaperManualModalOpen = _29[1];
    var _30 = (0, react_1.useState)(null), paperBulkPickModal = _30[0], setPaperBulkPickModal = _30[1];
    // Stany dla Szkiców Protokołów od Kierowców
    var _31 = (0, react_1.useState)([]), driverDrafts = _31[0], setDriverDrafts = _31[1];
    var _32 = (0, react_1.useState)(false), isLoadingDriverDrafts = _32[0], setIsLoadingDriverDrafts = _32[1];
    var _33 = (0, react_1.useState)(false), isDriverDraftsModalOpen = _33[0], setIsDriverDraftsModalOpen = _33[1];
    var _34 = (0, react_1.useState)(null), loadedDraftId = _34[0], setLoadedDraftId = _34[1];
    var _35 = (0, react_1.useState)(null), loadedDraftDriverName = _35[0], setLoadedDraftDriverName = _35[1];
    var _36 = (0, react_1.useState)(null), loadedDraftTranscription = _36[0], setLoadedDraftTranscription = _36[1];
    var _37 = (0, react_1.useState)(null), loadedDraftAudioUrl = _37[0], setLoadedDraftAudioUrl = _37[1];
    var _38 = (0, react_1.useState)([]), loadedDraftAudioUrls = _38[0], setLoadedDraftAudioUrls = _38[1];
    var _39 = (0, react_1.useState)([]), loadedDraftPhotos = _39[0], setLoadedDraftPhotos = _39[1];
    var _40 = (0, react_1.useState)(null), isDeletingDraft = _40[0], setIsDeletingDraft = _40[1];
    // Stany dla Drukowania Protokołów
    var _41 = (0, react_1.useState)(null), protocolToPrint = _41[0], setProtocolToPrint = _41[1];
    var _42 = (0, react_1.useState)(false), showPrintSuccessModal = _42[0], setShowPrintSuccessModal = _42[1];
    // Stany dla Pozostałości budowlanych (Zwrot papierowy)
    var _43 = (0, react_1.useState)(false), isPaperResidualModalOpen = _43[0], setIsPaperResidualModalOpen = _43[1];
    var _44 = (0, react_1.useState)(""), paperResidualNotes = _44[0], setPaperResidualNotes = _44[1];
    var _45 = (0, react_1.useState)(false), isParsingPaperResiduals = _45[0], setIsParsingPaperResiduals = _45[1];
    var _46 = (0, react_1.useState)(false), isVerifyingPaperPhoto = _46[0], setIsVerifyingPaperPhoto = _46[1];
    var _47 = (0, react_1.useState)(null), paperAiPhotoReport = _47[0], setPaperAiPhotoReport = _47[1];
    // Stany dla Zwrotów Bez Protokołu (Zgłoszeń Głosowych z placu)
    var _48 = (0, react_1.useState)([]), voiceReturns = _48[0], setVoiceReturns = _48[1];
    var _49 = (0, react_1.useState)(false), isLoadingVoiceReturns = _49[0], setIsLoadingVoiceReturns = _49[1];
    var _50 = (0, react_1.useState)(false), isVoiceReturnsModalOpen = _50[0], setIsVoiceReturnsModalOpen = _50[1];
    var _51 = (0, react_1.useState)(false), isVoiceModalMinimized = _51[0], setIsVoiceModalMinimized = _51[1];
    var _52 = (0, react_1.useState)(null), selectedVoiceReturnForPreview = _52[0], setSelectedVoiceReturnForPreview = _52[1];
    var _53 = (0, react_1.useState)(null), investigationData = _53[0], setInvestigationData = _53[1];
    // DATY I TRYB RATUNKOWY
    var _54 = (0, react_1.useState)(function () { return new Date().toISOString().split('T')[0]; }), issueDocDate = _54[0], setIssueDocDate = _54[1];
    var _55 = (0, react_1.useState)(false), isIssueArchival = _55[0], setIsIssueArchival = _55[1];
    var _56 = (0, react_1.useState)(function () { return new Date().toISOString().split('T')[0]; }), paperDocDate = _56[0], setPaperDocDate = _56[1];
    var _57 = (0, react_1.useState)(function () { return new Date().toISOString().split('T')[0]; }), returnDocDate = _57[0], setReturnDocDate = _57[1];
    var _58 = (0, react_1.useState)(""), paperSearchName = _58[0], setPaperSearchName = _58[1];
    var _59 = (0, react_1.useState)(""), paperSearchInvNumber = _59[0], setPaperSearchInvNumber = _59[1];
    // Stany dla formularza braków w zwrotach papierowych
    var _60 = (0, react_1.useState)(null), paperDebtFormOpenFor = _60[0], setPaperDebtFormOpenFor = _60[1];
    var _61 = (0, react_1.useState)(""), paperDebtName = _61[0], setPaperDebtName = _61[1];
    var _62 = (0, react_1.useState)(1), paperDebtQty = _62[0], setPaperDebtQty = _62[1];
    // Stany dla formularza braków w akceptacji zwrotów aplikacyjnych
    var _63 = (0, react_1.useState)(null), acceptDebtFormOpenFor = _63[0], setAcceptDebtFormOpenFor = _63[1];
    var _64 = (0, react_1.useState)(""), acceptDebtName = _64[0], setAcceptDebtName = _64[1];
    var _65 = (0, react_1.useState)(1), acceptDebtQty = _65[0], setAcceptDebtQty = _65[1];
    var _66 = (0, react_1.useState)(false), investigationDone = _66[0], setInvestigationDone = _66[1];
    // STANY DLA MODALU KOREKT PROTOKOŁÓW
    var _67 = (0, react_1.useState)(false), isCorrectionModalOpen = _67[0], setIsCorrectionModalOpen = _67[1];
    var _68 = (0, react_1.useState)(null), correctionParentProtocol = _68[0], setCorrectionParentProtocol = _68[1];
    var _69 = (0, react_1.useState)([]), correctionCart = _69[0], setCorrectionCart = _69[1];
    var _70 = (0, react_1.useState)(false), isCorrectionSubmitting = _70[0], setIsCorrectionSubmitting = _70[1];
    var _71 = (0, react_1.useState)({}), correctionSearchQueries = _71[0], setCorrectionSearchQueries = _71[1]; // Szukarka w korekcie (indeks -> tekst)
    // STANY DLA INTELIGENTNEGO ANULOWANIA PROTOKOŁÓW
    var _72 = (0, react_1.useState)(false), isCancelModalOpen = _72[0], setIsCancelModalOpen = _72[1];
    var _73 = (0, react_1.useState)(null), cancelProtocol = _73[0], setCancelProtocol = _73[1];
    var _74 = (0, react_1.useState)({}), cancelItemHistories = _74[0], setCancelItemHistories = _74[1];
    var _75 = (0, react_1.useState)({}), cancelItemDestinations = _75[0], setCancelItemDestinations = _75[1]; // inventoryId -> docelowe sourceId lub "MAGAZYN"
    var _76 = (0, react_1.useState)({}), resolvedLastOpDates = _76[0], setResolvedLastOpDates = _76[1]; // Przechowuje sprawdzoną chronologię
    // STANY DLA TRWAŁEGO USUWANIA PROTOKOŁÓW Z BAZY (KREATOR)
    var _77 = (0, react_1.useState)(false), isHardDeleteModalOpen = _77[0], setIsHardDeleteModalOpen = _77[1];
    var _78 = (0, react_1.useState)(null), hardDeleteProtocol = _78[0], setHardDeleteProtocol = _78[1];
    var _79 = (0, react_1.useState)({}), hardDeleteItemHistories = _79[0], setHardDeleteItemHistories = _79[1];
    var _80 = (0, react_1.useState)({}), hardDeleteItemDestinations = _80[0], setHardDeleteItemDestinations = _80[1];
    var _81 = (0, react_1.useState)({}), hardDeleteResolvedLastOpDates = _81[0], setHardDeleteResolvedLastOpDates = _81[1];
    // Filtry (Wydania)
    var _82 = (0, react_1.useState)(""), searchName = _82[0], setSearchName = _82[1];
    var _83 = (0, react_1.useState)(""), searchInvNumber = _83[0], setSearchInvNumber = _83[1];
    var _84 = (0, react_1.useState)("UNIQUE"), activeTab = _84[0], setActiveTab = _84[1];
    // Stany dla formularza osprzętu
    var _85 = (0, react_1.useState)(null), accessoryFormOpenFor = _85[0], setAccessoryFormOpenFor = _85[1];
    var _86 = (0, react_1.useState)(""), accName = _86[0], setAccName = _86[1];
    var _87 = (0, react_1.useState)(1), accQty = _87[0], setAccQty = _87[1];
    var _88 = (0, react_1.useState)(true), accMustReturn = _88[0], setAccMustReturn = _88[1];
    // --- NOWE STANY DLA HISTORII PROTOKOŁÓW ---
    var _89 = (0, react_1.useState)([]), historyProtocols = _89[0], setHistoryProtocols = _89[1];
    var _90 = (0, react_1.useState)(false), historyLoading = _90[0], setHistoryLoading = _90[1];
    var _91 = (0, react_1.useState)(null), expandedProtocolId = _91[0], setExpandedProtocolId = _91[1];
    var _92 = (0, react_1.useState)(""), histFilterSite = _92[0], setHistFilterSite = _92[1];
    var _93 = (0, react_1.useState)("ALL"), histFilterType = _93[0], setHistFilterType = _93[1];
    var _94 = (0, react_1.useState)(""), histFilterSearch = _94[0], setHistFilterSearch = _94[1];
    var _95 = (0, react_1.useState)(""), histFilterDateFrom = _95[0], setHistFilterDateFrom = _95[1];
    var _96 = (0, react_1.useState)(""), histFilterDateTo = _96[0], setHistFilterDateTo = _96[1];
    var _97 = (0, react_1.useState)(false), isDuplicateCheckModalOpen = _97[0], setIsDuplicateCheckModalOpen = _97[1];
    var _98 = (0, react_1.useState)([]), residualDuplicateSuggestions = _98[0], setResidualDuplicateSuggestions = _98[1];
    var _99 = (0, react_1.useState)({}), residualDuplicateDecisions = _99[0], setResidualDuplicateDecisions = _99[1];
    var _100 = (0, react_1.useState)(null), pendingSubmitContext = _100[0], setPendingSubmitContext = _100[1];
    var _101 = (0, react_1.useState)(residualCategories_1.RESIDUAL_MAIN_CATEGORIES), categoriesList = _101[0], setCategoriesList = _101[1];
    var _102 = (0, react_1.useState)([]), warehouseStorageLocations = _102[0], setWarehouseStorageLocations = _102[1];
    var normalizeRoot = function (w) {
        var s = w.toLowerCase().trim();
        s = s.replace(/(ów|om|ami|ach|em|ie|owi|ego|emu|ych|ymi|ym|e|y|a|u|i)$/g, '');
        if (s.endsWith('ek'))
            s = s.slice(0, -2) + 'k';
        return s;
    };
    var matchesStem = function (w1, w2) {
        if (!w1 || !w2)
            return false;
        if (w1 === w2)
            return true;
        if (w1.length >= 4 && w2.includes(w1))
            return true;
        if (w2.length >= 4 && w1.includes(w2))
            return true;
        var r1 = normalizeRoot(w1);
        var r2 = normalizeRoot(w2);
        if (r1.length >= 3 && r2.length >= 3 && (r1 === r2 || r1.includes(r2) || r2.includes(r1)))
            return true;
        if (w1.length >= 4 && w2.length >= 4) {
            return w1.slice(0, 4) === w2.slice(0, 4);
        }
        return false;
    };
    var fetchData = function () { return __awaiter(_this, void 0, void 0, function () {
        var sitesSnap, invSnap, _a, catSnap, capSnap, catErr_1, error_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setLoading(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 9, 10, 11]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                case 2:
                    sitesSnap = _b.sent();
                    setSites(sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name", "asc")))];
                case 3:
                    invSnap = _b.sent();
                    setInventory(invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    _b.label = 4;
                case 4:
                    _b.trys.push([4, 6, , 7]);
                    return [4 /*yield*/, Promise.all([
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories")),
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"))
                        ])];
                case 5:
                    _a = _b.sent(), catSnap = _a[0], capSnap = _a[1];
                    if (catSnap.exists() && Array.isArray(catSnap.data().categories) && catSnap.data().categories.length > 0) {
                        setCategoriesList(catSnap.data().categories);
                    }
                    else {
                        setCategoriesList(residualCategories_1.RESIDUAL_MAIN_CATEGORIES);
                    }
                    if (capSnap.exists() && Array.isArray(capSnap.data().locations)) {
                        setWarehouseStorageLocations(capSnap.data().locations);
                    }
                    return [3 /*break*/, 7];
                case 6:
                    catErr_1 = _b.sent();
                    console.warn("Błąd pobierania residual_categories / warehouse_capacity:", catErr_1);
                    return [3 /*break*/, 7];
                case 7: return [4 /*yield*/, fetchHistoryProtocols()];
                case 8:
                    _b.sent();
                    return [3 /*break*/, 11];
                case 9:
                    error_1 = _b.sent();
                    console.error("Błąd podczas pobierania danych:", error_1);
                    return [3 /*break*/, 11];
                case 10:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    var fetchHistoryProtocols = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setHistoryLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.orderBy)("createdAt", "desc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    setHistoryProtocols(snap.docs.map(function (d) { return (__assign({ dbId: d.id }, d.data())); }));
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd podczas pobierania historii protokołów:", error_2);
                    return [3 /*break*/, 5];
                case 4:
                    setHistoryLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWY SYSTEM TRWAŁEGO USUWANIA PROTOKOŁÓW (ODZYSKIWANIE STANÓW) ---
    var initiateHardDelete = function (p) { return __awaiter(_this, void 0, void 0, function () {
        var pDate, resolvedItems, resolvedProtocol, histories, defaultDestinations, lastOpDates, _loop_1, _i, resolvedItems_1, item, error_3;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    pDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "");
                    setIsSubmitting(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 6, 7, 8]);
                    resolvedItems = p.items.map(function (item) {
                        var dbItem = inventory.find(function (inv) { return inv.id === item.inventoryId; });
                        return __assign(__assign({}, item), { type: dbItem ? dbItem.type : (item.type || "BULK") });
                    });
                    resolvedProtocol = __assign(__assign({}, p), { items: resolvedItems });
                    histories = {};
                    defaultDestinations = {};
                    lastOpDates = {};
                    _loop_1 = function (item) {
                        var localItem, lastOp, historyRef, q, snap, historyDocs;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    if (item.isNewManual || item.type !== "UNIQUE" || !item.inventoryId)
                                        return [2 /*return*/, "continue"];
                                    localItem = inventory.find(function (i) { return i.id === item.inventoryId; });
                                    lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                    historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history"));
                                    q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(3));
                                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                case 1:
                                    snap = _c.sent();
                                    historyDocs = snap.docs.map(function (doc) { return doc.data(); });
                                    histories[item.inventoryId] = historyDocs;
                                    if (!lastOp) {
                                        lastOp = historyDocs.length > 0 ? (historyDocs[0].documentDate || ((_a = historyDocs[0].date) === null || _a === void 0 ? void 0 : _a.split('T')[0]) || "") : "";
                                    }
                                    lastOpDates[item.inventoryId] = lastOp;
                                    if (resolvedProtocol.type === "WYDANIE") {
                                        defaultDestinations[item.inventoryId] = "MAGAZYN";
                                    }
                                    else if (resolvedProtocol.type === "ZWROT") {
                                        defaultDestinations[item.inventoryId] = resolvedProtocol.sourceId;
                                    }
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, resolvedItems_1 = resolvedItems;
                    _b.label = 2;
                case 2:
                    if (!(_i < resolvedItems_1.length)) return [3 /*break*/, 5];
                    item = resolvedItems_1[_i];
                    return [5 /*yield**/, _loop_1(item)];
                case 3:
                    _b.sent();
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5:
                    setHardDeleteItemHistories(histories);
                    setHardDeleteItemDestinations(defaultDestinations);
                    setHardDeleteResolvedLastOpDates(lastOpDates);
                    setHardDeleteProtocol(resolvedProtocol);
                    setIsHardDeleteModalOpen(true);
                    return [3 /*break*/, 8];
                case 6:
                    error_3 = _b.sent();
                    alert("Błąd podczas analizy protokołu przed usunięciem: " + error_3);
                    return [3 /*break*/, 8];
                case 7:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var confirmHardDelete = function () { return __awaiter(_this, void 0, void 0, function () {
        var pDate, error_4;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!hardDeleteProtocol)
                        return [2 /*return*/];
                    setIsSubmitting(true);
                    pDate = hardDeleteProtocol.documentDate || (hardDeleteProtocol.createdAt ? hardDeleteProtocol.createdAt.split("T")[0] : "");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var protocolRef, itemDocs, _i, _a, item, itemRef, itemDoc, _loop_2, _b, _c, item;
                            var _d;
                            return __generator(this, function (_e) {
                                switch (_e.label) {
                                    case 0:
                                        protocolRef = (0, firestore_1.doc)(config_1.db, "protocols", hardDeleteProtocol.dbId);
                                        itemDocs = {};
                                        _i = 0, _a = hardDeleteProtocol.items;
                                        _e.label = 1;
                                    case 1:
                                        if (!(_i < _a.length)) return [3 /*break*/, 4];
                                        item = _a[_i];
                                        if (!item.inventoryId || item.isNewManual)
                                            return [3 /*break*/, 3];
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.inventoryId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemDoc = _e.sent();
                                        itemDocs[item.inventoryId] = { ref: itemRef, doc: itemDoc };
                                        _e.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        _loop_2 = function (item) {
                                            var _f;
                                            if (item.isNewManual || !item.inventoryId)
                                                return "continue";
                                            // Resztki magazynowe i materiały budowlane / odpady:
                                            // Zgodnie z wytycznymi - nie korygujemy ich stanów magazynowych, protokół jest po prostu kasowany
                                            var isResidualOrWaste = item.isResidual ||
                                                item.isWaste ||
                                                item.inventoryNumber === "RESZTKI" ||
                                                item.inventoryNumber === "ODPAD" ||
                                                item.finalStatus === "odpad_utylizacja" ||
                                                item.category === "Pozostałości budowlane";
                                            if (isResidualOrWaste) {
                                                return "continue";
                                            }
                                            var _g = itemDocs[item.inventoryId], itemRef = _g.ref, itemDoc = _g.doc;
                                            if (!itemDoc.exists())
                                                return "continue";
                                            var itemData = itemDoc.data();
                                            var qty = item.receivedQty !== undefined ? item.receivedQty : (item.quantity !== undefined ? item.quantity : 1);
                                            if (itemData.type === "BULK") {
                                                if (hardDeleteProtocol.type === "WYDANIE") {
                                                    var newAvailable = itemData.availableQuantity + qty;
                                                    var newAllocations = __assign({}, (itemData.allocations || {}));
                                                    var oldSiteQty = newAllocations[hardDeleteProtocol.destinationId] || 0;
                                                    newAllocations[hardDeleteProtocol.destinationId] = Math.max(0, oldSiteQty - qty);
                                                    transaction.update(itemRef, { availableQuantity: newAvailable, allocations: newAllocations });
                                                }
                                                else if (hardDeleteProtocol.type === "ZWROT") {
                                                    var newAvailable = Math.max(0, itemData.availableQuantity - qty);
                                                    var newAllocations = __assign({}, (itemData.allocations || {}));
                                                    newAllocations[hardDeleteProtocol.sourceId] = (newAllocations[hardDeleteProtocol.sourceId] || 0) + qty;
                                                    transaction.update(itemRef, { availableQuantity: newAvailable, allocations: newAllocations });
                                                }
                                            }
                                            else if (itemData.type === "UNIQUE") {
                                                var lastOpDate = itemData.lastOperationDate || hardDeleteResolvedLastOpDates[item.inventoryId] || "";
                                                var isNewerOrEqual = !lastOpDate || (pDate >= lastOpDate);
                                                var historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history")));
                                                if (isNewerOrEqual) {
                                                    var selectedDestId_1 = hardDeleteItemDestinations[item.inventoryId] || "MAGAZYN";
                                                    var isGoingToWarehouse = selectedDestId_1 === "MAGAZYN";
                                                    var destSiteName = isGoingToWarehouse ? "MAGAZYN" : ((_d = sites.find(function (s) { return s.id === selectedDestId_1; })) === null || _d === void 0 ? void 0 : _d.name) || "Nieznana";
                                                    transaction.update(itemRef, {
                                                        currentLocation: destSiteName,
                                                        availableQuantity: isGoingToWarehouse ? 1 : 0,
                                                        allocations: isGoingToWarehouse ? {} : (_f = {}, _f[selectedDestId_1] = 1, _f)
                                                    });
                                                    transaction.set(historyRef, {
                                                        date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                        description: "[USUNI\u0118CIE PROTOKO\u0141U] Trwale skasowano dokument ".concat(hardDeleteProtocol.protocolId, ". Sprz\u0119t cofni\u0119to fizycznie na: ").concat(destSiteName)
                                                    });
                                                }
                                                else {
                                                    transaction.set(historyRef, {
                                                        date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                        description: "[RETROSPEKTYWNE USUNI\u0118CIE PROTOKO\u0141U] Trwale skasowano dokument ".concat(hardDeleteProtocol.protocolId, ". Zmiana fizyczna zablokowana (nowsza historia).")
                                                    });
                                                }
                                            }
                                        };
                                        for (_b = 0, _c = hardDeleteProtocol.items; _b < _c.length; _b++) {
                                            item = _c[_b];
                                            _loop_2(item);
                                        }
                                        transaction.delete(protocolRef);
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Protokół i jego wpływ na stany zostały trwale usunięte z bazy danych.");
                    setIsHardDeleteModalOpen(false);
                    setHardDeleteProtocol(null);
                    setExpandedProtocolId(null);
                    fetchHistoryProtocols();
                    fetchData();
                    return [3 /*break*/, 5];
                case 3:
                    error_4 = _a.sent();
                    alert("Błąd trwałego usuwania: " + error_4);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () { fetchData(); }, []);
    var fetchPendingProtocols = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, error_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("status", "==", "OCZEKUJACY"), (0, firestore_1.where)("type", "==", "ZWROT"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 1:
                    snap = _a.sent();
                    setPendingProtocols(snap.docs.map(function (d) { return (__assign({ dbId: d.id }, d.data())); }));
                    return [3 /*break*/, 3];
                case 2:
                    error_5 = _a.sent();
                    console.error("Błąd pobierania oczekujących protokołów:", error_5);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    // Obliczamy zablokowane ilości na podstawie oczekujących protokołów zwrotu
    var lockedInPending = {};
    pendingProtocols.forEach(function (p) {
        p.items.forEach(function (i) {
            if (i.inventoryId && !i.isNewManual) {
                lockedInPending[i.inventoryId] = (lockedInPending[i.inventoryId] || 0) + (i.declaredQty || 1);
            }
        });
    });
    var closeModal = function () {
        setIsIssueModalOpen(false);
        setIsReturnModalOpen(false);
        setIsAcceptModalOpen(false);
        setIsPaperReturnModalOpen(false);
        setCart([]);
        setReturnCart([]);
        setPaperReturnCart([]);
        setIssueSiteInput("");
        setReturnSiteId("");
        setPaperReturnSiteId("");
        setPaperDocReference("");
        setPaperDocSource("KIEROWNIK");
        setSelectedProtocol(null);
        setAcceptInputs({});
        setAccessoryFormOpenFor(null);
        setBulkPickModal(null);
        setIsManualModalOpen(false);
        setIsReturnManualModalOpen(false);
        setIsPaperManualModalOpen(false);
        setReturnActiveTab("UNIQUE");
        setPaperReturnActiveTab("UNIQUE");
        setReturnPhotos([]);
        setIsAddFromSiteOpen(false);
        setIsAddManualToAcceptOpen(false);
        setIsResidualModalOpen(false);
        setReturnResidualNotes("");
        setIsParsingResiduals(false);
        setIsVerifyingPhoto(false);
        setAiPhotoReport(null);
        setIsPaperResidualModalOpen(false);
        setPaperResidualNotes("");
        setIsParsingPaperResiduals(false);
        setIsVerifyingPaperPhoto(false);
        setPaperAiPhotoReport(null);
        setPaperBulkPickModal(null);
        setIsHardDeleteModalOpen(false);
        setHardDeleteProtocol(null);
        setIsDriverDraftsModalOpen(false);
        setLoadedDraftId(null);
        // --- NOWE: Czyszczenie autocomplete'a wpisu ręcznego ---
        setManualSuggestions([]);
        setSelectedManualItem(null);
        // Czyszczenie stanów po zamknięciu okien
        setIssueDocDate(new Date().toISOString().split('T')[0]);
        setIsIssueArchival(false);
        setPaperDocDate(new Date().toISOString().split('T')[0]);
        setPaperSearchName("");
        setPaperSearchInvNumber("");
    };
    // Budowy dla zwykłych akcji
    var userSites = sites.filter(function (s) {
        var sitesArray = (user === null || user === void 0 ? void 0 : user.assignedSites) || [];
        var isAssigned = sitesArray.includes("ALL") || sitesArray.includes(s.id);
        var isRealActiveSite = s.location !== "Wpis ręczny" && s.status !== "ZAKOŃCZONA";
        return isAssigned && isRealActiveSite;
    });
    // Budowy do auto-uzupełniania w Wydaniach
    var activeRealSites = sites.filter(function (s) { return s.location !== "Wpis ręczny" && s.status !== "ZAKOŃCZONA"; });
    // -------------------------------------------------------------------------
    // LOGIKA KOSZYKA WYDANIA
    // -------------------------------------------------------------------------
    var filteredInventory = inventory.filter(function (item) {
        if (activeTab === "UNIQUE") {
            if (item.type !== "UNIQUE")
                return false;
        }
        else if (activeTab === "BULK") {
            if (item.type !== "BULK" || item.subType === "MAIN_CAT" || item.subType === "MANUAL")
                return false;
        }
        else if (activeTab === "OTHER") {
            var isLoose = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT" || (!item.subType && item.type === "BULK");
            if (item.type !== "BULK" || !isLoose)
                return false;
        }
        var matchesName = item.name.toLowerCase().includes(searchName.toLowerCase());
        var matchesInvNum = true;
        if (searchInvNumber)
            matchesInvNum = (item.inventoryNumber || "").toLowerCase().includes(searchInvNumber.toLowerCase());
        return matchesName && matchesInvNum;
    });
    var addToCart = function (item) {
        var isLooseMaterial = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || (!item.subType && item.type === "BULK");
        if (item.availableQuantity <= 0 && !isLooseMaterial) {
            if (item.type === "UNIQUE") {
                var confirmTransfer = window.confirm("\u26A0\uFE0F BEZPO\u015AREDNIE PRZENIESIENIE SPRZ\u0118TU!\n\n" +
                    "Urz\u0105dzenie \"".concat(item.name, "\" przebywa obecnie na budowie: ").concat(item.currentLocation || "nieznanej", ".\n\n") +
                    "Czy chcesz dokona\u0107 bezpo\u015Bredniego przeniesienia tego urz\u0105dzenia na now\u0105 budow\u0119 (bez tworzenia sztucznego zwrotu na magazyn)?");
                if (!confirmTransfer)
                    return;
            }
            else {
                return alert("Przedmiot w lokalizacji: ".concat(item.currentLocation, ". Najpierw zr\u00F3b zwrot!"));
            }
        }
        if (item.status !== "sprawne")
            return alert("Przedmiot ma status: ".concat(item.status.toUpperCase(), "!"));
        if (cart.find(function (i) { return i.dbId === item.id; }))
            return alert("Ten przedmiot jest już w koszyku!");
        if (item.type === "BULK") {
            setBulkPickModal({ item: item, qty: 1 });
            return;
        }
        setCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                cartItemId: Date.now().toString(), isManual: false, dbId: item.id, type: item.type,
                inventoryNumber: item.inventoryNumber, availableQuantity: item.availableQuantity,
                currentLocation: item.currentLocation, status: item.status, name: item.name,
                issueQty: 1, unit: item.unit || "szt.", accessories: []
            }], false); });
    };
    var confirmBulkAdd = function () {
        if (!bulkPickModal)
            return;
        var item = bulkPickModal.item, qty = bulkPickModal.qty;
        if (qty <= 0 || qty > item.availableQuantity) {
            return alert("Podaj ilo\u015B\u0107 od 1 do ".concat(item.availableQuantity));
        }
        setCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                cartItemId: Date.now().toString(), isManual: false, dbId: item.id, type: item.type,
                inventoryNumber: item.inventoryNumber, availableQuantity: item.availableQuantity,
                currentLocation: item.currentLocation, status: item.status, name: item.name,
                issueQty: qty, unit: item.unit || "szt.", accessories: []
            }], false); });
        setBulkPickModal(null);
    };
    var confirmManualAdd = function () {
        if (!manualName.trim() || !manualQty || Number(manualQty) <= 0) {
            return alert("Podaj prawidłową nazwę oraz ilość większą od 0!");
        }
        var cleanName = normalizeString(manualName);
        var foundExistingItem = selectedManualItem;
        if (!foundExistingItem) {
            foundExistingItem = inventory.find(function (i) {
                return (i.subType === "MANUAL" || (!i.subType && i.type === "BULK")) &&
                    normalizeString(i.name) === cleanName;
            }) || null;
        }
        setCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                cartItemId: Date.now().toString(),
                isManual: true,
                isPermanent: manualIsPermanent,
                dbId: foundExistingItem ? foundExistingItem.id : undefined,
                inventoryNumber: foundExistingItem
                    ? foundExistingItem.inventoryNumber
                    : (manualIsPermanent ? "RĘCZNY" : "JEDNORAZ"),
                name: foundExistingItem ? foundExistingItem.name : manualName.trim(),
                issueQty: Number(manualQty),
                unit: manualUnit,
                location: manualLocation,
                category: manualCategory,
                subcategory: manualSubcategory,
                accessories: []
            }], false); });
        setIsManualModalOpen(false);
        resetManualFields();
    };
    var removeFromCart = function (cartItemId) { return setCart(cart.filter(function (i) { return i.cartItemId !== cartItemId; })); };
    var updateCartQty = function (cartItemId, qty) { return setCart(cart.map(function (i) { return i.cartItemId === cartItemId ? __assign(__assign({}, i), { issueQty: qty }) : i; })); };
    var saveAccessory = function (cartItemId) {
        if (!accName.trim())
            return;
        setCart(cart.map(function (item) {
            if (item.cartItemId === cartItemId) {
                return __assign(__assign({}, item), { accessories: __spreadArray(__spreadArray([], item.accessories, true), [{ id: Date.now().toString(), name: accName, quantity: accQty, mustReturn: accMustReturn }], false) });
            }
            return item;
        }));
        setAccessoryFormOpenFor(null);
        setAccName("");
        setAccQty(1);
        setAccMustReturn(true);
    };
    var removeAccessory = function (cartItemId, accId) {
        setCart(cart.map(function (item) { return item.cartItemId === cartItemId ? __assign(__assign({}, item), { accessories: item.accessories.filter(function (a) { return a.id !== accId; }) }) : item; }));
    };
    var handleIssueSubmit = function () { return __awaiter(_this, void 0, void 0, function () {
        var resolvedLastOpDates, _loop_3, _i, cart_1, cartItem, err_1, conflictingItems, _a, cart_2, cartItem, lastOp, proceed, error_6;
        var _this = this;
        var _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    if (!issueSiteInput.trim() || cart.length === 0)
                        return [2 /*return*/, alert("Podaj budowę i wybierz przedmioty!")];
                    setIsSubmitting(true);
                    resolvedLastOpDates = {};
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 6, , 7]);
                    _loop_3 = function (cartItem) {
                        var localItem, lastOp, historyRef, q, snap, lastDoc;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0:
                                    if (cartItem.isManual || cartItem.type !== "UNIQUE" || !cartItem.dbId)
                                        return [2 /*return*/, "continue"];
                                    localItem = inventory.find(function (i) { return i.id === cartItem.dbId; });
                                    lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                    if (!!lastOp) return [3 /*break*/, 2];
                                    historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(cartItem.dbId, "/history"));
                                    q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(1));
                                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                case 1:
                                    snap = _d.sent();
                                    if (!snap.empty) {
                                        lastDoc = snap.docs[0].data();
                                        lastOp = lastDoc.documentDate || ((_b = lastDoc.date) === null || _b === void 0 ? void 0 : _b.split('T')[0]) || "";
                                    }
                                    else {
                                        lastOp = "";
                                    }
                                    _d.label = 2;
                                case 2:
                                    resolvedLastOpDates[cartItem.dbId] = lastOp;
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, cart_1 = cart;
                    _c.label = 2;
                case 2:
                    if (!(_i < cart_1.length)) return [3 /*break*/, 5];
                    cartItem = cart_1[_i];
                    return [5 /*yield**/, _loop_3(cartItem)];
                case 3:
                    _c.sent();
                    _c.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: return [3 /*break*/, 7];
                case 6:
                    err_1 = _c.sent();
                    console.error("Błąd podczas badania chronologii historycznej przed transakcją:", err_1);
                    return [3 /*break*/, 7];
                case 7:
                    // --- INTELIGENTNE OSTRZEŻENIE DLA MAGAZYNIERA (SOFT-WARNING) ---
                    if (!isIssueArchival) {
                        conflictingItems = [];
                        for (_a = 0, cart_2 = cart; _a < cart_2.length; _a++) {
                            cartItem = cart_2[_a];
                            if (cartItem.isManual || cartItem.type !== "UNIQUE" || !cartItem.dbId)
                                continue;
                            lastOp = resolvedLastOpDates[cartItem.dbId];
                            if (lastOp && issueDocDate < lastOp) {
                                conflictingItems.push("- ".concat(cartItem.name, " (nr Mag: ").concat(cartItem.inventoryNumber || 'brak', "): posiada ju\u017C nowszy ruch z dnia ").concat(lastOp));
                            }
                        }
                        if (conflictingItems.length > 0) {
                            proceed = window.confirm("\u26A0\uFE0F DETEKCJA WPISU WSTECZNEGO / POTENCJALNY B\u0141\u0104D!\n\n" +
                                "System wykry\u0142, \u017Ce poni\u017Cszy sprz\u0119t posiada ju\u017C nowsze operacje w bazie ni\u017C wpisywana data wydania (".concat(issueDocDate, "):\n\n") +
                                conflictingItems.join("\n") +
                                "\n\nMo\u017Cliwe przyczyny:\n" +
                                "1. Wprowadzasz zaleg\u0142y papier wstecz (Wtedy kliknij [ OK ] aby kontynuowa\u0107).\n" +
                                "2. Pomyli\u0142e\u015B numer magazynowy sprz\u0119tu na p\u00F3\u0142ce (Wtedy kliknij [ ANULUJ ], aby sprawdzi\u0107 sprz\u0119t).\n\n" +
                                "Czy chcesz kontynuowa\u0107 zapis?");
                            if (!proceed) {
                                setIsSubmitting(false);
                                return [2 /*return*/]; // Przerywa wysyłkę i pozwala magazynierowi poprawić dane
                            }
                        }
                    }
                    _c.label = 8;
                case 8:
                    _c.trys.push([8, 10, 11, 12]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemDocs, _i, cart_3, cartItem, itemRef, itemDoc, siteId, siteName, existingSite, newSiteRef, protocolRef, protocolId, finalProtocolItems, _loop_4, _a, cart_4, cartItem;
                            var _b;
                            return __generator(this, function (_c) {
                                switch (_c.label) {
                                    case 0:
                                        itemDocs = {};
                                        _i = 0, cart_3 = cart;
                                        _c.label = 1;
                                    case 1:
                                        if (!(_i < cart_3.length)) return [3 /*break*/, 4];
                                        cartItem = cart_3[_i];
                                        if (!cartItem.dbId)
                                            return [3 /*break*/, 3]; // POBIERAMY DOKUMENT NAWET JEŚLI TO isManual (jeśli wybrano go z listy podpowiedzi)
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", cartItem.dbId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemDoc = _c.sent();
                                        if (!itemDoc.exists())
                                            throw "Przedmiot ".concat(cartItem.name, " nie istnieje w bazie!");
                                        itemDocs[cartItem.dbId] = { ref: itemRef, doc: itemDoc };
                                        _c.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        siteId = "";
                                        siteName = issueSiteInput.trim();
                                        existingSite = sites.find(function (s) { return s.name.toLowerCase() === siteName.toLowerCase(); });
                                        newSiteRef = null;
                                        if (existingSite) {
                                            siteId = existingSite.id;
                                            siteName = existingSite.name;
                                        }
                                        else {
                                            newSiteRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "sites"));
                                            siteId = newSiteRef.id;
                                        }
                                        if (newSiteRef) {
                                            transaction.set(newSiteRef, {
                                                name: siteName, location: "Wpis ręczny", status: "aktywna", createdAt: new Date().toISOString()
                                            });
                                        }
                                        protocolRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        protocolId = "WYD-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                                        finalProtocolItems = [];
                                        _loop_4 = function (cartItem) {
                                            var _d, _e;
                                            if (cartItem.isManual) {
                                                // SCENARIUSZ 1: Wybrano ISTNIEJĄCY wpis ręczny z podpowiedzi w koszyku
                                                if (cartItem.dbId && itemDocs[cartItem.dbId]) {
                                                    var _f = itemDocs[cartItem.dbId], itemRef = _f.ref, itemDoc = _f.doc;
                                                    var data = itemDoc.data();
                                                    var currentSiteQty = ((_b = data.allocations) === null || _b === void 0 ? void 0 : _b[siteId]) || 0;
                                                    // Zwiększamy całkowitą ilość w bazie i alokację na budowie
                                                    transaction.update(itemRef, (_d = {
                                                            totalQuantity: data.totalQuantity + cartItem.issueQty
                                                        },
                                                        _d["allocations.".concat(siteId)] = currentSiteQty + cartItem.issueQty,
                                                        _d));
                                                    finalProtocolItems.push({
                                                        inventoryId: cartItem.dbId,
                                                        isManual: true, // Zostaje true by w protokole wciąż wyświetlało "RĘCZNY"
                                                        name: cartItem.name,
                                                        inventoryNumber: cartItem.inventoryNumber || "RĘCZNY",
                                                        quantity: cartItem.issueQty,
                                                        unit: cartItem.unit || "szt.",
                                                        accessories: cartItem.accessories
                                                    });
                                                }
                                                else {
                                                    // SCENARIUSZ 2: Całkowicie nowy wpis z palca, którego w bazie nie ma
                                                    var isPermanent = cartItem.isPermanent === true;
                                                    var newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                    var resolvedCategory = isPermanent
                                                        ? (cartItem.category || "Drobnica i materiały")
                                                        : "Wpis ręczny jednorazowy";
                                                    transaction.set(newDocRef, {
                                                        name: cartItem.name,
                                                        type: "BULK",
                                                        subType: "MANUAL",
                                                        inventoryNumber: isPermanent ? "RĘCZNY" : "JEDNORAZ",
                                                        category: resolvedCategory,
                                                        subcategory: cartItem.subcategory || "",
                                                        currentLocation: cartItem.location || "",
                                                        isPermanent: isPermanent,
                                                        isTemporary: !isPermanent,
                                                        isResidual: isPermanent && !!cartItem.category && cartItem.category !== "Drobnica i materiały",
                                                        unit: cartItem.unit || "szt.",
                                                        availableQuantity: 0,
                                                        totalQuantity: cartItem.issueQty,
                                                        status: "sprawne",
                                                        allocations: (_e = {}, _e[siteId] = cartItem.issueQty, _e),
                                                        createdAt: new Date().toISOString()
                                                    });
                                                    finalProtocolItems.push({
                                                        inventoryId: newDocRef.id,
                                                        isManual: true,
                                                        isPermanent: isPermanent,
                                                        name: cartItem.name,
                                                        inventoryNumber: isPermanent ? "RĘCZNY" : "JEDNORAZ",
                                                        quantity: cartItem.issueQty,
                                                        unit: cartItem.unit || "szt.",
                                                        category: resolvedCategory,
                                                        subcategory: cartItem.subcategory || "",
                                                        location: cartItem.location || "",
                                                        accessories: cartItem.accessories
                                                    });
                                                }
                                            }
                                            else {
                                                var _g = itemDocs[cartItem.dbId], itemRef = _g.ref, itemDoc = _g.doc;
                                                var data = itemDoc.data();
                                                // Ochrona chronologiczna dla UNIQUE
                                                var lastOpDate = data.lastOperationDate || resolvedLastOpDates[cartItem.dbId] || "";
                                                var isNewerOrEqual = !lastOpDate || (issueDocDate >= lastOpDate);
                                                // 1. Zmiana stanów aktywnych magazynu zachodzi tylko gdy:
                                                // - Nie jest to protokół archiwalny ORAZ
                                                // - Wpis jest nowszy lub równy chronologicznie ostatniemu znanemu ruchowi
                                                if (!isIssueArchival && isNewerOrEqual) {
                                                    var newAvailable = data.availableQuantity - cartItem.issueQty;
                                                    // Przeniesienie bezpośrednie sprzętu UNIQUE:
                                                    // Jeśli sprzęt UNIQUE był na innej budowie (dostępność = 0), po przeniesieniu jego dostępność w magazynie nadal wynosi 0
                                                    var isLooseMaterial = data.subType === "MANUAL" || data.category === "Zaległości osprzętu" || (!data.subType && data.type === "BULK");
                                                    if (data.type === "UNIQUE" && data.availableQuantity === 0) {
                                                        newAvailable = 0; // Przeniesienie
                                                    }
                                                    else if (newAvailable < 0 && !isLooseMaterial) {
                                                        throw "Brak wystarczaj\u0105cej ilo\u015Bci dla: ".concat(data.name, ". Aby m\u00F3c wydawa\u0107 na minus, sprz\u0119t musi znajdowa\u0107 si\u0119 w zak\u0142adce \"Drobnica / Osprz\u0119t\".");
                                                    }
                                                    var currentAllocations = data.allocations || {};
                                                    var newAllocations_1 = __assign({}, currentAllocations);
                                                    // Dla sprzętu UNIQUE czyścimy poprzednie alokacje budów, aby zachować idealny porządek
                                                    if (data.type === "UNIQUE") {
                                                        Object.keys(newAllocations_1).forEach(function (k) { return delete newAllocations_1[k]; });
                                                    }
                                                    newAllocations_1[siteId] = (newAllocations_1[siteId] || 0) + cartItem.issueQty;
                                                    var updateData = {
                                                        availableQuantity: newAvailable,
                                                        allocations: newAllocations_1,
                                                        lastOperationDate: issueDocDate // Zapisujemy nową najświeższą datę operacji
                                                    };
                                                    if (data.type === "UNIQUE") {
                                                        updateData.currentLocation = siteName;
                                                    }
                                                    transaction.update(itemRef, updateData);
                                                }
                                                else if (data.type === "UNIQUE" && !isNewerOrEqual) {
                                                    // Samouzdrawianie danych: zapisujemy dotychczasową (wykrytą jako nowszą) datę na stałe do karty urządzenia
                                                    transaction.update(itemRef, {
                                                        lastOperationDate: lastOpDate
                                                    });
                                                }
                                                // 2. Dodawanie wpisu do historii
                                                if (data.type === "UNIQUE") {
                                                    var historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(cartItem.dbId, "/history")));
                                                    var wasOnOtherSite = data.availableQuantity === 0 && data.currentLocation && data.currentLocation !== "MAGAZYN";
                                                    var historyDescription = "";
                                                    if (isIssueArchival) {
                                                        historyDescription = "[ZALEG\u0141Y WPIS - BEZ ZMIANY STAN\u00D3W] Wydano na budow\u0119: ".concat(siteName);
                                                    }
                                                    else if (isNewerOrEqual) {
                                                        if (wasOnOtherSite) {
                                                            historyDescription = "[Przeniesienie bezpo\u015Brednie] Pobrano z budowy ".concat(data.currentLocation, " i wydano na budow\u0119: ").concat(siteName);
                                                        }
                                                        else {
                                                            historyDescription = "Wydano na budow\u0119: ".concat(siteName);
                                                        }
                                                    }
                                                    else {
                                                        historyDescription = "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Wydano na budow\u0119: ".concat(siteName);
                                                    }
                                                    transaction.set(historyRef, {
                                                        date: new Date().toISOString(),
                                                        documentDate: issueDocDate,
                                                        type: "WYDANIE",
                                                        description: historyDescription,
                                                        status: data.status,
                                                        user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                    });
                                                }
                                                finalProtocolItems.push({
                                                    inventoryId: cartItem.dbId,
                                                    isManual: false,
                                                    name: cartItem.name,
                                                    inventoryNumber: cartItem.inventoryNumber || "",
                                                    quantity: cartItem.issueQty,
                                                    unit: cartItem.unit || "szt.",
                                                    accessories: cartItem.accessories
                                                });
                                            }
                                        };
                                        for (_a = 0, cart_4 = cart; _a < cart_4.length; _a++) {
                                            cartItem = cart_4[_a];
                                            _loop_4(cartItem);
                                        }
                                        transaction.set(protocolRef, {
                                            protocolId: protocolId,
                                            type: "WYDANIE", sourceId: "MAGAZYN", destinationId: siteId, destinationName: siteName,
                                            createdBy: user === null || user === void 0 ? void 0 : user.uid, createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName), status: "ZAAKCEPTOWANY",
                                            createdAt: new Date().toISOString(),
                                            documentDate: issueDocDate,
                                            isArchival: isIssueArchival,
                                            items: finalProtocolItems
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 9:
                    _c.sent();
                    alert("Protokół wydania został utworzony!");
                    closeModal();
                    fetchData();
                    return [3 /*break*/, 12];
                case 10:
                    error_6 = _c.sent();
                    alert("Błąd: " + error_6);
                    return [3 /*break*/, 12];
                case 11:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 12: return [2 /*return*/];
            }
        });
    }); };
    // -------------------------------------------------------------------------
    // ZGŁASZANIE ZWROTU APLIKACYJNEGO
    // -------------------------------------------------------------------------
    var openReturnModal = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, fetchPendingProtocols()];
                case 1:
                    _a.sent();
                    if (userSites.length === 1)
                        setReturnSiteId(userSites[0].id);
                    setReturnActiveTab("UNIQUE");
                    setIsReturnModalOpen(true);
                    fetchDriverDrafts(userSites.length === 1 ? userSites[0].id : undefined);
                    return [2 /*return*/];
            }
        });
    }); };
    var fetchItemAccessoriesFromLastIssue = function (itemId, siteId) { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, sortedDocs, _i, sortedDocs_1, protocol, foundItem, error_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", siteId), (0, firestore_1.where)("type", "==", "WYDANIE"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 1:
                    snap = _a.sent();
                    sortedDocs = snap.docs
                        .map(function (d) { return d.data(); })
                        .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                    for (_i = 0, sortedDocs_1 = sortedDocs; _i < sortedDocs_1.length; _i++) {
                        protocol = sortedDocs_1[_i];
                        foundItem = protocol.items.find(function (i) { return i.inventoryId === itemId; });
                        if (foundItem && foundItem.accessories && foundItem.accessories.length > 0) {
                            return [2 /*return*/, foundItem.accessories
                                    .filter(function (acc) { return acc.mustReturn; })
                                    .map(function (acc) { return ({
                                    name: acc.name,
                                    mustReturn: true,
                                    isReturning: true,
                                    quantity: acc.quantity || 1
                                }); })];
                        }
                    }
                    return [3 /*break*/, 3];
                case 2:
                    error_7 = _a.sent();
                    console.error("Błąd podczas wyszukiwania osprzętu:", error_7);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/, []];
            }
        });
    }); };
    var addToReturnCart = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var expectedAccessories;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (returnCart.find(function (i) { return i.dbId === item.id; }))
                        return [2 /*return*/];
                    return [4 /*yield*/, fetchItemAccessoriesFromLastIssue(item.id, returnSiteId)];
                case 1:
                    expectedAccessories = _a.sent();
                    setReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                            dbId: item.id, isManual: false, name: item.name, type: item.type, inventoryNumber: item.inventoryNumber,
                            maxQty: item.availableToReturn, returnQty: 1, unit: item.unit || "szt.", declaredStatus: "sprawne", accessories: expectedAccessories,
                            isReturningMainItem: true
                        }], false); });
                    return [2 /*return*/];
            }
        });
    }); };
    var confirmReturnManualAdd = function () {
        if (!manualName.trim() || !manualQty || Number(manualQty) <= 0)
            return alert("Podaj prawidłową nazwę oraz ilość większą od 0!");
        var cleanName = normalizeString(manualName);
        var foundExistingItem = inventory.find(function (i) {
            return (i.subType === "MANUAL" || (!i.subType && i.type === "BULK")) &&
                normalizeString(i.name) === cleanName;
        }) || null;
        setReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                dbId: foundExistingItem ? foundExistingItem.id : "temp-manual-".concat(Date.now()),
                isManual: !foundExistingItem,
                isPermanent: manualIsPermanent,
                name: foundExistingItem ? foundExistingItem.name : manualName.trim(),
                type: "BULK",
                inventoryNumber: foundExistingItem
                    ? foundExistingItem.inventoryNumber
                    : (manualIsPermanent ? "RĘCZNY ZWROT" : "JEDNORAZ"),
                unit: manualUnit, maxQty: 999999, returnQty: Number(manualQty), declaredStatus: "sprawne", accessories: [],
                category: manualCategory,
                subcategory: manualSubcategory,
                storageLocation: manualLocation
            }], false); });
        setIsReturnManualModalOpen(false);
        resetManualFields();
    };
    var cleanFirestorePayload = function (obj) {
        if (obj === undefined)
            return null;
        if (obj === null)
            return null;
        if (Array.isArray(obj)) {
            return obj.map(cleanFirestorePayload).filter(function (x) { return x !== undefined; });
        }
        if (typeof obj === "object" && !(obj instanceof Date)) {
            var cleaned = {};
            for (var _i = 0, _a = Object.entries(obj); _i < _a.length; _i++) {
                var _b = _a[_i], k = _b[0], v = _b[1];
                if (v !== undefined) {
                    cleaned[k] = cleanFirestorePayload(v);
                }
            }
            return cleaned;
        }
        return obj;
    };
    // --- NOWOŚĆ: Funkcja zdejmująca zwrócony osprzęt z panelu kierownika ---
    var clearReturnedAccessoriesFromIssue = function (siteId, ghostItems) { return __awaiter(_this, void 0, void 0, function () {
        var _loop_5, _i, ghostItems_1, ghost, error_8;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 5, , 6]);
                    _loop_5 = function (ghost) {
                        var q, snap, sortedDocs, targetProtocol, updatedItems;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    if (!ghost.parentInventoryId || !ghost.returnedAccessoryName)
                                        return [2 /*return*/, "continue"];
                                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", siteId), (0, firestore_1.where)("type", "==", "WYDANIE"));
                                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                case 1:
                                    snap = _b.sent();
                                    sortedDocs = snap.docs.map(function (d) { return (__assign({ docId: d.id }, d.data())); }).sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                                    targetProtocol = sortedDocs.find(function (p) { return p.items.some(function (i) { return i.inventoryId === ghost.parentInventoryId; }); });
                                    if (!targetProtocol) return [3 /*break*/, 3];
                                    updatedItems = targetProtocol.items.map(function (i) {
                                        if (i.inventoryId === ghost.parentInventoryId && i.accessories) {
                                            var newAccessories = i.accessories.map(function (acc) {
                                                if (acc.name === ghost.returnedAccessoryName) {
                                                    var remaining = Math.max(0, acc.quantity - ghost.returnedAccessoryQty);
                                                    return __assign(__assign({}, acc), { quantity: remaining, mustReturn: remaining > 0 });
                                                }
                                                return acc;
                                            }).filter(function (acc) { return acc.quantity > 0; }); // Usuń całkowicie jeśli oddano wszystkie
                                            return __assign(__assign({}, i), { accessories: newAccessories });
                                        }
                                        return i;
                                    });
                                    // Aktualizuj protokół wydania (Wykreśla osprzęt z listy kierownika)
                                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "protocols", targetProtocol.docId), cleanFirestorePayload({ items: updatedItems }), { merge: true })];
                                case 2:
                                    // Aktualizuj protokół wydania (Wykreśla osprzęt z listy kierownika)
                                    _b.sent();
                                    _b.label = 3;
                                case 3: return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, ghostItems_1 = ghostItems;
                    _a.label = 1;
                case 1:
                    if (!(_i < ghostItems_1.length)) return [3 /*break*/, 4];
                    ghost = ghostItems_1[_i];
                    return [5 /*yield**/, _loop_5(ghost)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _i++;
                    return [3 /*break*/, 1];
                case 4: return [3 /*break*/, 6];
                case 5:
                    error_8 = _a.sent();
                    console.error("Błąd podczas czyszczenia osprzętu z Wydania:", error_8);
                    return [3 /*break*/, 6];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Funkcja usuwająca wirtualne długi [Zaległy osprzęt] z bazy po ich fizycznym zwrocie ---
    var clearReturnedAccessoriesAndDebts = function (siteId, itemsList) { return __awaiter(_this, void 0, void 0, function () {
        var returnedAccList, _i, itemsList_1, item, _a, _b, acc, invSnap, _loop_6, _c, _d, docSnap, err_2;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    _e.trys.push([0, 6, , 7]);
                    returnedAccList = [];
                    for (_i = 0, itemsList_1 = itemsList; _i < itemsList_1.length; _i++) {
                        item = itemsList_1[_i];
                        if (item.isGhostItem && item.returnedAccessoryName) {
                            returnedAccList.push({ accName: normalizeString(item.returnedAccessoryName) });
                        }
                        if (item.accessories && item.accessories.length > 0) {
                            for (_a = 0, _b = item.accessories; _a < _b.length; _a++) {
                                acc = _b[_a];
                                if (acc.isReturning !== false && acc.verifiedReturning !== false) {
                                    returnedAccList.push({ accName: normalizeString(acc.name) });
                                }
                            }
                        }
                    }
                    if (returnedAccList.length === 0)
                        return [2 /*return*/];
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.where)("category", "==", "Zaległości osprzętu")))];
                case 1:
                    invSnap = _e.sent();
                    _loop_6 = function (docSnap) {
                        var data, allocations, siteQty, cleanDebtName, match, otherAllocations, newAlloc, newTotal;
                        return __generator(this, function (_f) {
                            switch (_f.label) {
                                case 0:
                                    data = docSnap.data();
                                    allocations = data.allocations || {};
                                    siteQty = allocations[siteId] || 0;
                                    cleanDebtName = normalizeString(data.name || "");
                                    match = returnedAccList.find(function (r) { return cleanDebtName.includes(r.accName); });
                                    if (!match) return [3 /*break*/, 4];
                                    otherAllocations = Object.entries(allocations).filter(function (_a) {
                                        var sId = _a[0], q = _a[1];
                                        return sId !== siteId && Number(q) > 0;
                                    });
                                    if (!(otherAllocations.length === 0 || siteQty >= (data.totalQuantity || 1))) return [3 /*break*/, 2];
                                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "inventory", docSnap.id))];
                                case 1:
                                    _f.sent();
                                    return [3 /*break*/, 4];
                                case 2:
                                    newAlloc = __assign({}, allocations);
                                    delete newAlloc[siteId];
                                    newTotal = otherAllocations.reduce(function (sum, _a) {
                                        var q = _a[1];
                                        return sum + Number(q);
                                    }, 0);
                                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "inventory", docSnap.id), cleanFirestorePayload({
                                            allocations: newAlloc,
                                            totalQuantity: newTotal,
                                            availableQuantity: 0
                                        }), { merge: true })];
                                case 3:
                                    _f.sent();
                                    _f.label = 4;
                                case 4: return [2 /*return*/];
                            }
                        });
                    };
                    _c = 0, _d = invSnap.docs;
                    _e.label = 2;
                case 2:
                    if (!(_c < _d.length)) return [3 /*break*/, 5];
                    docSnap = _d[_c];
                    return [5 /*yield**/, _loop_6(docSnap)];
                case 3:
                    _e.sent();
                    _e.label = 4;
                case 4:
                    _c++;
                    return [3 /*break*/, 2];
                case 5: return [3 /*break*/, 7];
                case 6:
                    err_2 = _e.sent();
                    console.error("Błąd podczas czyszczenia dokumentów zaległego osprzętu:", err_2);
                    return [3 /*break*/, 7];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Funkcja czyszcząca kartoteki wydanego sprzętu BHP u pracowników przy zwrocie ---
    var clearReturnedWorkerPpe = function (items) { return __awaiter(_this, void 0, void 0, function () {
        var workersSnap, _i, _a, workerDoc, workerId, issuesSnap, activeIssues, _loop_7, _b, items_1, item, err_3;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    _c.trys.push([0, 9, , 10]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "workers"))];
                case 1:
                    workersSnap = _c.sent();
                    _i = 0, _a = workersSnap.docs;
                    _c.label = 2;
                case 2:
                    if (!(_i < _a.length)) return [3 /*break*/, 8];
                    workerDoc = _a[_i];
                    workerId = workerDoc.id;
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "workers/".concat(workerId, "/issues")))];
                case 3:
                    issuesSnap = _c.sent();
                    activeIssues = issuesSnap.docs.map(function (d) { return (__assign({ issueId: d.id }, d.data())); });
                    _loop_7 = function (item) {
                        var itemId, issueRecord, returnLogRef;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0:
                                    itemId = item.inventoryId || item.dbId;
                                    if (!itemId)
                                        return [2 /*return*/, "continue"];
                                    issueRecord = activeIssues.find(function (i) { return i.itemId === itemId && i.type === "ISSUE"; });
                                    if (!issueRecord) return [3 /*break*/, 2];
                                    returnLogRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "workers/".concat(workerId, "/issues")));
                                    return [4 /*yield*/, (0, firestore_1.setDoc)(returnLogRef, cleanFirestorePayload({
                                            itemId: itemId,
                                            itemName: item.name || issueRecord.itemName,
                                            qty: item.receivedQty || item.declaredQty || issueRecord.qty,
                                            date: new Date().toISOString(),
                                            issuedBy: "Magazyn (Zwrot z budowy)",
                                            notes: "Automatyczne rozliczenie po zwrocie z budowy protoko\u0142em",
                                            source: "MAGAZYN",
                                            type: "RETURN"
                                        }))];
                                case 1:
                                    _d.sent();
                                    _d.label = 2;
                                case 2: return [2 /*return*/];
                            }
                        });
                    };
                    _b = 0, items_1 = items;
                    _c.label = 4;
                case 4:
                    if (!(_b < items_1.length)) return [3 /*break*/, 7];
                    item = items_1[_b];
                    return [5 /*yield**/, _loop_7(item)];
                case 5:
                    _c.sent();
                    _c.label = 6;
                case 6:
                    _b++;
                    return [3 /*break*/, 4];
                case 7:
                    _i++;
                    return [3 /*break*/, 2];
                case 8: return [3 /*break*/, 10];
                case 9:
                    err_3 = _c.sent();
                    console.error("Błąd czyszczenia kartoteki BHP pracowników:", err_3);
                    return [3 /*break*/, 10];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    var handleReturnSubmit = function () { return __awaiter(_this, void 0, void 0, function () {
        var finalReturnItems, _i, returnCart_1, i, returnedAccs, _a, returnedAccs_1, acc, siteName, protocolRef, protocolId, rawData, audiosToClean, _b, audiosToClean_1, aUrl, audioRef, audDelErr_1, _1, _2, draftErr_1, error_9;
        var _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    if (!returnSiteId || (returnCart.length === 0 && !returnResidualNotes.trim())) {
                        return [2 /*return*/, alert("Wybierz budowę i dodaj przedmioty lub wpisz notatkę pozostałości budowlanych!")];
                    }
                    finalReturnItems = [];
                    for (_i = 0, returnCart_1 = returnCart; _i < returnCart_1.length; _i++) {
                        i = returnCart_1[_i];
                        if (i.isReturningMainItem === false) {
                            returnedAccs = (i.accessories || []).filter(function (a) { return a.isReturning; });
                            if (returnedAccs.length === 0)
                                return [2 /*return*/, alert("Zwracasz sam osprz\u0119t od \"".concat(i.name, "\", ale nie zaznaczy\u0142e\u015B co wr\u00F3ci\u0142o!"))];
                            for (_a = 0, returnedAccs_1 = returnedAccs; _a < returnedAccs_1.length; _a++) {
                                acc = returnedAccs_1[_a];
                                finalReturnItems.push({
                                    inventoryId: "ghost-".concat(Date.now(), "-").concat(Math.random()),
                                    isNewManual: false,
                                    isGhostItem: true,
                                    isPermanent: false,
                                    parentInventoryId: i.dbId || "",
                                    returnedAccessoryName: acc.name || "",
                                    returnedAccessoryQty: Number(acc.quantity) || 1, // ZNACZNIKI DLA SPRZĄTACZA
                                    name: "".concat(acc.name, " (od: ").concat(i.name || '', " ").concat(i.inventoryNumber ? 'nr ' + i.inventoryNumber : '', ")").trim(),
                                    type: "BULK",
                                    inventoryNumber: "ZWRÓCONY OSPRZĘT",
                                    unit: "szt.",
                                    declaredQty: Number(acc.quantity) || 1,
                                    declaredStatus: "sprawne",
                                    accessories: []
                                });
                            }
                        }
                        else {
                            finalReturnItems.push({
                                inventoryId: i.dbId || "",
                                isNewManual: Boolean(i.isManual),
                                isPermanent: Boolean(i.isPermanent),
                                isResidual: Boolean(i.isResidual),
                                isWaste: Boolean(i.isWaste),
                                name: i.name || "",
                                category: i.category || "",
                                subcategory: i.subcategory || "",
                                rulesCompliant: i.rulesCompliant !== undefined ? i.rulesCompliant : null,
                                ruleNotes: i.ruleNotes || null,
                                type: i.type || "UNIQUE",
                                inventoryNumber: i.inventoryNumber || "",
                                unit: i.unit || "szt.",
                                declaredQty: Number(i.returnQty) || 1,
                                declaredStatus: i.type === "UNIQUE" ? (i.declaredStatus || "sprawne") : (i.declaredStatus || null),
                                accessories: (i.accessories || []).map(function (acc) { return ({
                                    name: acc.name || "",
                                    mustReturn: Boolean(acc.mustReturn),
                                    isReturning: Boolean(acc.isReturning),
                                    quantity: Number(acc.quantity) || 1
                                }); })
                            });
                        }
                    }
                    setIsSubmitting(true);
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 18, 19, 20]);
                    siteName = ((_c = sites.find(function (s) { return s.id === returnSiteId; })) === null || _c === void 0 ? void 0 : _c.name) || "Nieznana budowa";
                    protocolRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                    protocolId = "ZWR-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                    rawData = {
                        protocolId: protocolId,
                        type: "ZWROT",
                        documentSource: "APP_ELECTRONIC",
                        sourceId: returnSiteId,
                        sourceName: siteName,
                        destinationId: "MAGAZYN",
                        createdBy: (user === null || user === void 0 ? void 0 : user.uid) || "",
                        createdByName: "".concat((user === null || user === void 0 ? void 0 : user.firstName) || '', " ").concat((user === null || user === void 0 ? void 0 : user.lastName) || '').trim() || (user === null || user === void 0 ? void 0 : user.email) || "Użytkownik",
                        driverName: loadedDraftDriverName || undefined,
                        voiceTranscription: loadedDraftTranscription || undefined,
                        status: "OCZEKUJACY",
                        createdAt: new Date().toISOString(),
                        documentDate: returnDocDate || new Date().toISOString().split("T")[0],
                        items: finalReturnItems,
                        residualNotes: returnResidualNotes.trim() || null,
                        photos: loadedDraftPhotos.length > 0 ? loadedDraftPhotos : undefined
                    };
                    return [4 /*yield*/, (0, firestore_1.setDoc)(protocolRef, cleanFirestorePayload(rawData))];
                case 2:
                    _d.sent();
                    if (!loadedDraftId) return [3 /*break*/, 17];
                    _d.label = 3;
                case 3:
                    _d.trys.push([3, 16, , 17]);
                    audiosToClean = loadedDraftAudioUrls.length > 0
                        ? loadedDraftAudioUrls
                        : (loadedDraftAudioUrl ? [loadedDraftAudioUrl] : []);
                    _b = 0, audiosToClean_1 = audiosToClean;
                    _d.label = 4;
                case 4:
                    if (!(_b < audiosToClean_1.length)) return [3 /*break*/, 9];
                    aUrl = audiosToClean_1[_b];
                    _d.label = 5;
                case 5:
                    _d.trys.push([5, 7, , 8]);
                    audioRef = (0, storage_1.ref)(config_1.storage, aUrl);
                    return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                case 6:
                    _d.sent();
                    console.log("Nagranie audio trwale usunięte z Firebase Storage:", aUrl);
                    return [3 /*break*/, 8];
                case 7:
                    audDelErr_1 = _d.sent();
                    console.warn("Błąd usuwania nagrania ze Storage:", audDelErr_1);
                    return [3 /*break*/, 8];
                case 8:
                    _b++;
                    return [3 /*break*/, 4];
                case 9:
                    _d.trys.push([9, 11, , 12]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "driver_drafts", loadedDraftId))];
                case 10:
                    _d.sent();
                    return [3 /*break*/, 12];
                case 11:
                    _1 = _d.sent();
                    return [3 /*break*/, 12];
                case 12:
                    _d.trys.push([12, 14, , 15]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "protocols", loadedDraftId))];
                case 13:
                    _d.sent();
                    return [3 /*break*/, 15];
                case 14:
                    _2 = _d.sent();
                    return [3 /*break*/, 15];
                case 15:
                    setLoadedDraftId(null);
                    setLoadedDraftDriverName(null);
                    setLoadedDraftTranscription(null);
                    setLoadedDraftAudioUrl(null);
                    setLoadedDraftAudioUrls([]);
                    setLoadedDraftPhotos([]);
                    return [3 /*break*/, 17];
                case 16:
                    draftErr_1 = _d.sent();
                    console.error("Błąd usuwania szkicu kierowcy:", draftErr_1);
                    return [3 /*break*/, 17];
                case 17:
                    setReturnResidualNotes("");
                    closeModal();
                    fetchPendingProtocols();
                    fetchHistoryProtocols();
                    // Ustawienie protokołu do podglądu/wydruku i otwarcie modalu sukcesu
                    setProtocolToPrint(__assign(__assign({}, rawData), { docId: protocolRef.id, items: finalReturnItems }));
                    setShowPrintSuccessModal(true);
                    return [3 /*break*/, 20];
                case 18:
                    error_9 = _d.sent();
                    alert("Błąd: " + error_9.message);
                    return [3 /*break*/, 20];
                case 19:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 20: return [2 /*return*/];
            }
        });
    }); };
    var inventoryOnSelectedSite = inventory
        .map(function (i) {
        var _a;
        var siteQty = ((_a = i.allocations) === null || _a === void 0 ? void 0 : _a[returnSiteId]) || 0;
        var lockedQty = lockedInPending[i.id] || 0;
        var availableToReturn = siteQty - lockedQty;
        return __assign(__assign({}, i), { availableToReturn: availableToReturn });
    })
        .filter(function (i) {
        var isLoose = i.subType === "MANUAL" || i.category === "Zaległości osprzętu" || (!i.subType && i.type === "BULK");
        return returnSiteId && (i.availableToReturn > 0 || (isLoose && i.availableToReturn !== 0)); // Drobnica wymusza wyświetlenie na minusie, ale ukrywa nieobecne (0)
    });
    var filteredReturnInventory = inventoryOnSelectedSite.filter(function (item) {
        var cat = (item.category || "").toUpperCase();
        var isBhp = cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP") || (item.name || "").toLowerCase().includes("szelki") || (item.name || "").toLowerCase().includes("linka asekur");
        if (returnActiveTab === "BHP")
            return isBhp;
        if (returnActiveTab === "UNIQUE")
            return item.type === "UNIQUE" && !isBhp;
        if (returnActiveTab === "BULK")
            return item.type === "BULK" && item.subType !== "MANUAL" && item.category !== "Zaległości osprzętu" && !isBhp;
        if (returnActiveTab === "OTHER") {
            var isLoose = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT" || (!item.subType && item.type === "BULK");
            return item.type === "BULK" && isLoose && !isBhp;
        }
        return true;
    });
    // -------------------------------------------------------------------------
    // WPROWADŹ ZWROT Z PAPIERU
    // -------------------------------------------------------------------------
    var fetchVoiceReturns = function () { return __awaiter(_this, void 0, void 0, function () {
        var items_2, seenIds_1, snap1, e_1, q2, snap2, _3, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsLoadingVoiceReturns(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 9, 10, 11]);
                    items_2 = [];
                    seenIds_1 = new Set();
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "returns_without_protocol"), (0, firestore_1.limit)(40)))];
                case 3:
                    snap1 = _a.sent();
                    snap1.docs.forEach(function (d) {
                        seenIds_1.add(d.id);
                        items_2.push(__assign({ docId: d.id }, d.data()));
                    });
                    return [3 /*break*/, 5];
                case 4:
                    e_1 = _a.sent();
                    console.warn("Błąd pobierania returns_without_protocol:", e_1);
                    return [3 /*break*/, 5];
                case 5:
                    _a.trys.push([5, 7, , 8]);
                    q2 = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("isWithoutProtocol", "==", true), (0, firestore_1.limit)(40));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q2)];
                case 6:
                    snap2 = _a.sent();
                    snap2.docs.forEach(function (d) {
                        if (!seenIds_1.has(d.id)) {
                            seenIds_1.add(d.id);
                            items_2.push(__assign({ docId: d.id }, d.data()));
                        }
                    });
                    return [3 /*break*/, 8];
                case 7:
                    _3 = _a.sent();
                    return [3 /*break*/, 8];
                case 8:
                    items_2.sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                    setVoiceReturns(items_2);
                    if (items_2.length > 0) {
                        setSelectedVoiceReturnForPreview(items_2[0]);
                    }
                    return [3 /*break*/, 11];
                case 9:
                    err_4 = _a.sent();
                    console.error("Błąd pobierania zgłoszeń głosowych bez protokołu:", err_4);
                    return [3 /*break*/, 11];
                case 10:
                    setIsLoadingVoiceReturns(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteVoiceReturn = function (vr) { return __awaiter(_this, void 0, void 0, function () {
        var confirmDelete, targetId_1, e_2, e_3, err_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!vr)
                        return [2 /*return*/];
                    confirmDelete = window.confirm("Czy na pewno chcesz usun\u0105\u0107 zg\u0142oszenie g\u0142osowe ".concat(vr.protocolId || "", "? Ta operacja jest nieodwracalna."));
                    if (!confirmDelete)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 9, , 10]);
                    targetId_1 = vr.docId || vr.id;
                    if (!targetId_1) return [3 /*break*/, 8];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "returns_without_protocol", targetId_1))];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 5];
                case 4:
                    e_2 = _a.sent();
                    console.warn("Błąd usuwania z returns_without_protocol:", e_2);
                    return [3 /*break*/, 5];
                case 5:
                    _a.trys.push([5, 7, , 8]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "protocols", targetId_1))];
                case 6:
                    _a.sent();
                    return [3 /*break*/, 8];
                case 7:
                    e_3 = _a.sent();
                    console.warn("Błąd usuwania z protocols:", e_3);
                    return [3 /*break*/, 8];
                case 8:
                    setVoiceReturns(function (prev) { return prev.filter(function (item) { return item.docId !== targetId_1 && item.protocolId !== vr.protocolId; }); });
                    if ((selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.docId) === targetId_1 || (selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.protocolId) === vr.protocolId) {
                        setSelectedVoiceReturnForPreview(null);
                    }
                    alert("Zg\u0142oszenie ".concat(vr.protocolId || "", " zosta\u0142o pomy\u015Blnie usuni\u0119te."));
                    return [3 /*break*/, 10];
                case 9:
                    err_5 = _a.sent();
                    console.error("Błąd usuwania zgłoszenia:", err_5);
                    alert("Nie udało się usunąć zgłoszenia: " + ((err_5 === null || err_5 === void 0 ? void 0 : err_5.message) || err_5));
                    return [3 /*break*/, 10];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    var importVoiceReturnToPaperForm = function (vr) {
        if (!vr)
            return;
        // 1. Ustaw źródło dokumentu na brak protokołu
        setPaperDocSource("BRAK_PROTOKOLU");
        // 2. Ustaw numer dokumentu / uwagi
        var refText = vr.driverName
            ? "Kierowca: ".concat(vr.driverName, " (").concat(vr.protocolId || "ZBP", ")")
            : (vr.protocolId || "Zwrot z głosu");
        setPaperDocReference(refText);
        // 3. Dopasuj budowę jeśli rozpoznano
        var targetSiteId = paperReturnSiteId;
        if (vr.siteName) {
            var cleanSite_1 = vr.siteName.toLowerCase().trim();
            var matchedSite = sites.find(function (s) {
                return s.name.toLowerCase().includes(cleanSite_1) || cleanSite_1.includes(s.name.toLowerCase());
            });
            if (matchedSite) {
                targetSiteId = matchedSite.id;
                setPaperReturnSiteId(matchedSite.id);
            }
        }
        // 4. Zaimportuj pozycje do koszyka zwrotu papierowego z inteligentnym dopasowaniem do katalogu
        if (Array.isArray(vr.items) && vr.items.length > 0) {
            var newCartItems_1 = vr.items.map(function (it, idx) {
                var _a, _b, _c;
                var cleanNr = it.inventoryNumber ? it.inventoryNumber.toString().trim().toLowerCase() : "";
                var cleanName = normalizeString(it.name || "");
                var invMatch = inventory.find(function (inv) {
                    if (cleanNr && inv.inventoryNumber && inv.inventoryNumber.toString().trim().toLowerCase() === cleanNr) {
                        return true;
                    }
                    if (cleanName && normalizeString(inv.name) === cleanName) {
                        return true;
                    }
                    return false;
                });
                if (invMatch) {
                    var isUnique = invMatch.type === "UNIQUE";
                    return {
                        cartItemId: "".concat(Date.now(), "_vr_").concat(idx),
                        inventoryId: invMatch.id,
                        name: invMatch.name,
                        type: invMatch.type || (isUnique ? "UNIQUE" : "BULK"),
                        inventoryNumber: invMatch.inventoryNumber || it.inventoryNumber || "",
                        unit: invMatch.unit || it.unit || "szt.",
                        maxQty: isUnique ? 1 : (((_a = invMatch.allocations) === null || _a === void 0 ? void 0 : _a[targetSiteId]) || 999999),
                        declaredQty: Number(it.returnQty || it.quantity) || 1,
                        receivedQty: Number(it.returnQty || it.quantity) || 1,
                        finalStatus: (((_b = it.declaredStatus) === null || _b === void 0 ? void 0 : _b.includes("USZKODZ")) || it.condition === "USZKODZONY") ? "uszkodzone" : "sprawne",
                        notes: it.ruleNotes || (it.rulesCompliant ? "Zgodne z regułami z głosu" : "Zgłoszone głosowo bez protokołu"),
                        isReturningMainItem: true,
                        category: invMatch.category || it.category || "Inne",
                        subcategory: invMatch.subcategory || it.subcategory || "",
                        storageLocation: it.storageLocation || "",
                        isManual: false,
                        isPermanent: invMatch.isPermanent || false,
                        isResidual: false,
                        accessories: (invMatch.accessories || [])
                    };
                }
                // Wpis ręczny / resztki jeśli brak w katalogu
                return {
                    cartItemId: "".concat(Date.now(), "_vr_").concat(idx),
                    isManual: true,
                    isPermanent: false,
                    isResidual: true,
                    name: it.name || "Materiał ze zgłoszenia głosowego",
                    type: it.type || "BULK",
                    inventoryNumber: it.inventoryNumber || "Z_GŁOSU",
                    unit: it.unit || "szt.",
                    maxQty: 999999,
                    declaredQty: Number(it.returnQty || it.quantity) || 1,
                    receivedQty: Number(it.returnQty || it.quantity) || 1,
                    finalStatus: (((_c = it.declaredStatus) === null || _c === void 0 ? void 0 : _c.includes("USZKODZ")) || it.condition === "USZKODZONY") ? "uszkodzone" : "sprawne",
                    notes: it.ruleNotes || (it.rulesCompliant ? "Zgodne z regułami z głosu" : "Zgłoszone głosowo bez protokołu"),
                    isReturningMainItem: true,
                    category: it.category || "Inne Materiały, Drewno i Odpady",
                    subcategory: it.subcategory || "",
                    storageLocation: it.storageLocation || ""
                };
            });
            setPaperReturnCart(function (prev) {
                var existingKeys = new Set(prev.map(function (p) { return "".concat(p.name, "_").concat(p.inventoryNumber); }));
                var filteredNew = newCartItems_1.filter(function (n) { return !existingKeys.has("".concat(n.name, "_").concat(n.inventoryNumber)); });
                return __spreadArray(__spreadArray([], prev, true), filteredNew, true);
            });
        }
        setIsVoiceReturnsModalOpen(false);
        setIsVoiceModalMinimized(false);
    };
    var openPaperReturnModal = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, fetchPendingProtocols()];
                case 1:
                    _a.sent();
                    fetchVoiceReturns();
                    setPaperReturnActiveTab("UNIQUE");
                    setReturnPhotos([]);
                    setIsPaperReturnModalOpen(true);
                    return [2 /*return*/];
            }
        });
    }); };
    var fetchDriverDrafts = function (siteId) { return __awaiter(_this, void 0, void 0, function () {
        var drafts_1, qNew, snapNew, errNew_1, qOld, snapOld, oldDrafts, existingIds_1, _4, currentUid_1, isFullAdmin, err_6;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    setIsLoadingDriverDrafts(true);
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 9, 10, 11]);
                    drafts_1 = [];
                    _c.label = 2;
                case 2:
                    _c.trys.push([2, 4, , 5]);
                    qNew = siteId
                        ? (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "driver_drafts"), (0, firestore_1.where)("sourceId", "==", siteId))
                        : (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "driver_drafts"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(qNew)];
                case 3:
                    snapNew = _c.sent();
                    drafts_1 = snapNew.docs.map(function (d) { return (__assign({ docId: d.id }, d.data())); });
                    return [3 /*break*/, 5];
                case 4:
                    errNew_1 = _c.sent();
                    console.warn("Błąd odczytu z driver_drafts:", errNew_1);
                    return [3 /*break*/, 5];
                case 5:
                    _c.trys.push([5, 7, , 8]);
                    qOld = siteId
                        ? (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("type", "==", "ZWROT"), (0, firestore_1.where)("status", "==", "SZKIC_KIEROWCY"), (0, firestore_1.where)("sourceId", "==", siteId))
                        : (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("type", "==", "ZWROT"), (0, firestore_1.where)("status", "==", "SZKIC_KIEROWCY"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(qOld)];
                case 6:
                    snapOld = _c.sent();
                    oldDrafts = snapOld.docs.map(function (d) { return (__assign({ docId: d.id }, d.data())); });
                    existingIds_1 = new Set(drafts_1.map(function (d) { return d.docId; }));
                    oldDrafts.forEach(function (od) {
                        if (!existingIds_1.has(od.docId)) {
                            drafts_1.push(od);
                        }
                    });
                    return [3 /*break*/, 8];
                case 7:
                    _4 = _c.sent();
                    return [3 /*break*/, 8];
                case 8:
                    // Sortowanie od najnowszych
                    drafts_1.sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                    currentUid_1 = user === null || user === void 0 ? void 0 : user.uid;
                    isFullAdmin = user && ((0, permissions_1.hasPermission)("manageRoles", user.rolePermissions, user.permissionOverrides) ||
                        ((_a = user.roleName) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes("szef")) ||
                        ((_b = user.roleName) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes("admin")));
                    if (!isFullAdmin && currentUid_1) {
                        drafts_1 = drafts_1.filter(function (draft) {
                            if (draft.targetManagerUids && Array.isArray(draft.targetManagerUids) && draft.targetManagerUids.length > 0) {
                                return draft.targetManagerUids.includes(currentUid_1);
                            }
                            // Starsze szkice bez określonego kierownika pozostają widoczne
                            return true;
                        });
                    }
                    setDriverDrafts(drafts_1);
                    return [3 /*break*/, 11];
                case 9:
                    err_6 = _c.sent();
                    console.error("Błąd pobierania szkiców kierowców:", err_6);
                    return [3 /*break*/, 11];
                case 10:
                    setIsLoadingDriverDrafts(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    var loadDriverDraft = function (draft) {
        if (draft.sourceId) {
            setReturnSiteId(draft.sourceId);
        }
        var mappedItems = (draft.items || []).map(function (it) {
            var _a;
            var inventoryMatch = inventory.find(function (inv) { return inv.id === it.inventoryId; });
            var siteQty = ((_a = inventoryMatch === null || inventoryMatch === void 0 ? void 0 : inventoryMatch.allocations) === null || _a === void 0 ? void 0 : _a[draft.sourceId]) || 0;
            var lockedQty = lockedInPending[it.inventoryId] || 0;
            var availableToReturn = Math.max(1, siteQty - lockedQty);
            return {
                dbId: it.inventoryId,
                isManual: false,
                name: it.name,
                type: it.type || "UNIQUE",
                inventoryNumber: it.inventoryNumber || "",
                unit: it.unit || "szt.",
                maxQty: availableToReturn,
                returnQty: it.returnQty || it.declaredQty || 1,
                declaredStatus: it.declaredStatus || "sprawne",
                accessories: it.accessories ? it.accessories.map(function (acc) { return ({
                    name: acc.name,
                    mustReturn: !!acc.mustReturn,
                    isReturning: acc.isReturning !== false,
                    quantity: acc.quantity || 1
                }); }) : [],
                isReturningMainItem: true
            };
        });
        // Mapujemy rozpoznane resztki bezpośrednio do koszyka zwrotu jako pozycje:
        var mappedResiduals = (draft.residuals || []).map(function (res, idx) { return ({
            dbId: "temp-driver-res-".concat(Date.now(), "-").concat(idx),
            isManual: true,
            isResidual: true,
            isPermanent: true,
            isWaste: Boolean(res.isWaste),
            name: res.name || "Resztka budowlana",
            category: res.category || "Pozostałości budowlane",
            subcategory: res.subcategory || "",
            rulesCompliant: res.rulesCompliant,
            ruleNotes: res.ruleNotes,
            storageLocation: res.storageLocation,
            storageFillPercentage: res.storageFillPercentage,
            estimatedJpp: typeof res.estimatedJpp === 'number' ? res.estimatedJpp : (res.quantity ? Math.round(Number(res.quantity) * 0.05 * 100) / 100 : 0.05),
            type: "BULK",
            inventoryNumber: "RESZTKI",
            unit: res.unit || "szt.",
            maxQty: 999999,
            returnQty: Number(res.quantity) || 1,
            declaredStatus: "sprawne",
            accessories: [],
            isReturningMainItem: true
        }); });
        // Zostawiamy również pełną notatkę tekstową dla archiwum i weryfikacji
        var newResidualNotes = returnResidualNotes.trim();
        if (draft.voiceTranscription) {
            newResidualNotes = newResidualNotes
                ? "".concat(newResidualNotes, "\n[Notatka g\u0142osowa kierowcy]: ").concat(draft.voiceTranscription)
                : "[Notatka g\u0142osowa kierowcy]: ".concat(draft.voiceTranscription);
        }
        var residualLines = (draft.residuals || []).map(function (r) {
            return "".concat(r.name, " (").concat(r.quantity, " ").concat(r.unit || 'szt.').concat(r.isWaste ? ' - odpad' : '', ")");
        });
        if (residualLines.length > 0) {
            var joinedResiduals = residualLines.join(", ");
            newResidualNotes = newResidualNotes
                ? "".concat(newResidualNotes, "\n[Rozpoznane pozycje resztek]: ").concat(joinedResiduals)
                : joinedResiduals;
        }
        setReturnCart(__spreadArray(__spreadArray([], mappedItems, true), mappedResiduals, true));
        setReturnResidualNotes(newResidualNotes);
        setLoadedDraftId(draft.docId);
        setLoadedDraftDriverName(draft.driverName || draft.driverFullName || null);
        setLoadedDraftTranscription(draft.voiceTranscription || null);
        setLoadedDraftAudioUrl(draft.audioNoteUrl || null);
        setLoadedDraftAudioUrls(draft.audioNoteUrls || (draft.audioNoteUrl ? [draft.audioNoteUrl] : []));
        setLoadedDraftPhotos(draft.photos || []);
        setIsDriverDraftsModalOpen(false);
        alert("\u2705 Za\u0142adowano szkic kierowcy (".concat(draft.driverName || 'Kierowca', ")!\nWczytano ").concat(mappedItems.length, " pozycji sprz\u0119tu oraz ").concat(mappedResiduals.length, " pozycji resztek jako pozycje zwrotu."));
    };
    var handleDeleteDriverDraft = function (draft) { return __awaiter(_this, void 0, void 0, function () {
        var audiosToDelete, _i, audiosToDelete_1, aUrl, audioRef, audErr_1, _a, _b, pUrl, pRef, photoErr_1, _5, _6, err_7;
        var _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    if (!confirm("Czy na pewno chcesz bezpowrotnie usun\u0105\u0107 ten szkic protoko\u0142u (budowa: ".concat(draft.sourceName, ")? Pliki nagra\u0144 audio i zdj\u0119cia zostan\u0105 trwale skasowane z serwera.")))
                        return [2 /*return*/];
                    setIsDeletingDraft(draft.docId);
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 20, 21, 22]);
                    audiosToDelete = ((_c = draft.audioNoteUrls) === null || _c === void 0 ? void 0 : _c.length) > 0
                        ? draft.audioNoteUrls
                        : (draft.audioNoteUrl ? [draft.audioNoteUrl] : []);
                    _i = 0, audiosToDelete_1 = audiosToDelete;
                    _d.label = 2;
                case 2:
                    if (!(_i < audiosToDelete_1.length)) return [3 /*break*/, 7];
                    aUrl = audiosToDelete_1[_i];
                    _d.label = 3;
                case 3:
                    _d.trys.push([3, 5, , 6]);
                    audioRef = (0, storage_1.ref)(config_1.storage, aUrl);
                    return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                case 4:
                    _d.sent();
                    return [3 /*break*/, 6];
                case 5:
                    audErr_1 = _d.sent();
                    console.warn("Błąd usuwania pliku audio:", audErr_1);
                    return [3 /*break*/, 6];
                case 6:
                    _i++;
                    return [3 /*break*/, 2];
                case 7:
                    if (!(draft.photos && Array.isArray(draft.photos))) return [3 /*break*/, 13];
                    _a = 0, _b = draft.photos;
                    _d.label = 8;
                case 8:
                    if (!(_a < _b.length)) return [3 /*break*/, 13];
                    pUrl = _b[_a];
                    _d.label = 9;
                case 9:
                    _d.trys.push([9, 11, , 12]);
                    pRef = (0, storage_1.ref)(config_1.storage, pUrl);
                    return [4 /*yield*/, (0, storage_1.deleteObject)(pRef)];
                case 10:
                    _d.sent();
                    return [3 /*break*/, 12];
                case 11:
                    photoErr_1 = _d.sent();
                    console.warn("Błąd usuwania zdjęcia:", photoErr_1);
                    return [3 /*break*/, 12];
                case 12:
                    _a++;
                    return [3 /*break*/, 8];
                case 13:
                    _d.trys.push([13, 15, , 16]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "driver_drafts", draft.docId))];
                case 14:
                    _d.sent();
                    return [3 /*break*/, 16];
                case 15:
                    _5 = _d.sent();
                    return [3 /*break*/, 16];
                case 16:
                    _d.trys.push([16, 18, , 19]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "protocols", draft.docId))];
                case 17:
                    _d.sent();
                    return [3 /*break*/, 19];
                case 18:
                    _6 = _d.sent();
                    return [3 /*break*/, 19];
                case 19:
                    setDriverDrafts(function (prev) { return prev.filter(function (d) { return d.docId !== draft.docId; }); });
                    alert("Szkic oraz powiązane pliki zostały trwale usunięte.");
                    return [3 /*break*/, 22];
                case 20:
                    err_7 = _d.sent();
                    alert("Błąd podczas usuwania: " + (err_7.message || err_7));
                    return [3 /*break*/, 22];
                case 21:
                    setIsDeletingDraft(null);
                    return [7 /*endfinally*/];
                case 22: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteDraftAudioOnly = function (draft) { return __awaiter(_this, void 0, void 0, function () {
        var audiosToDelete, _i, audiosToDelete_2, aUrl, audioRef, audErr_2, _7, _8, err_8;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!confirm("Czy na pewno chcesz trwale usunąć pliki nagrań audio z tego szkicu? Zwolnisz miejsce na serwerze."))
                        return [2 /*return*/];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 14, , 15]);
                    audiosToDelete = ((_a = draft.audioNoteUrls) === null || _a === void 0 ? void 0 : _a.length) > 0
                        ? draft.audioNoteUrls
                        : (draft.audioNoteUrl ? [draft.audioNoteUrl] : []);
                    _i = 0, audiosToDelete_2 = audiosToDelete;
                    _b.label = 2;
                case 2:
                    if (!(_i < audiosToDelete_2.length)) return [3 /*break*/, 7];
                    aUrl = audiosToDelete_2[_i];
                    _b.label = 3;
                case 3:
                    _b.trys.push([3, 5, , 6]);
                    audioRef = (0, storage_1.ref)(config_1.storage, aUrl);
                    return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                case 4:
                    _b.sent();
                    return [3 /*break*/, 6];
                case 5:
                    audErr_2 = _b.sent();
                    console.warn("Błąd usuwania ze storage:", audErr_2);
                    return [3 /*break*/, 6];
                case 6:
                    _i++;
                    return [3 /*break*/, 2];
                case 7:
                    _b.trys.push([7, 9, , 10]);
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "driver_drafts", draft.docId), {
                            audioNoteUrl: null,
                            audioNoteUrls: [],
                            audioDeleted: true
                        }, { merge: true })];
                case 8:
                    _b.sent();
                    return [3 /*break*/, 10];
                case 9:
                    _7 = _b.sent();
                    return [3 /*break*/, 10];
                case 10:
                    _b.trys.push([10, 12, , 13]);
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "protocols", draft.docId), {
                            audioNoteUrl: null,
                            audioNoteUrls: [],
                            audioDeleted: true
                        }, { merge: true })];
                case 11:
                    _b.sent();
                    return [3 /*break*/, 13];
                case 12:
                    _8 = _b.sent();
                    return [3 /*break*/, 13];
                case 13:
                    setDriverDrafts(function (prev) { return prev.map(function (d) { return d.docId === draft.docId ? __assign(__assign({}, d), { audioNoteUrl: null, audioNoteUrls: [] }) : d; }); });
                    alert("Pliki nagrań audio zostały trwale usunięte.");
                    return [3 /*break*/, 15];
                case 14:
                    err_8 = _b.sent();
                    alert("Błąd podczas usuwania nagrania: " + (err_8.message || err_8));
                    return [3 /*break*/, 15];
                case 15: return [2 /*return*/];
            }
        });
    }); };
    var filteredPaperInventory = inventory.filter(function (item) {
        var _a;
        var cat = (item.category || "").toUpperCase();
        var isBhp = cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP") || (item.name || "").toLowerCase().includes("szelki") || (item.name || "").toLowerCase().includes("linka asekur");
        if (paperReturnActiveTab === "BHP") {
            if (!isBhp)
                return false;
        }
        else if (paperReturnActiveTab === "UNIQUE") {
            if (item.type !== "UNIQUE" || isBhp)
                return false;
        }
        else if (paperReturnActiveTab === "BULK") {
            if (item.type !== "BULK" || item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || isBhp)
                return false;
        }
        else if (paperReturnActiveTab === "OTHER") {
            var isLoose_1 = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT" || (!item.subType && item.type === "BULK");
            if (item.type !== "BULK" || !isLoose_1 || isBhp)
                return false;
        }
        var isSearching = paperSearchName.trim() !== "" || paperSearchInvNumber.trim() !== "";
        if (paperReturnActiveTab === "UNIQUE" && isSearching) {
            var matchName = item.name.toLowerCase().includes(paperSearchName.toLowerCase());
            var matchInv = (item.inventoryNumber || "").toLowerCase().includes(paperSearchInvNumber.toLowerCase());
            return matchName && matchInv;
        }
        if (!paperReturnSiteId)
            return false;
        var siteQty = ((_a = item.allocations) === null || _a === void 0 ? void 0 : _a[paperReturnSiteId]) || 0;
        var lockedQty = lockedInPending[item.id] || 0;
        var availableToReturn = siteQty - lockedQty;
        var isLoose = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || (!item.subType && item.type === "BULK");
        return availableToReturn > 0 || (isLoose && availableToReturn !== 0);
    }).map(function (item) {
        var _a;
        var siteQty = ((_a = item.allocations) === null || _a === void 0 ? void 0 : _a[paperReturnSiteId]) || 0;
        var lockedQty = lockedInPending[item.id] || 0;
        var realSiteQty = siteQty - lockedQty;
        return __assign(__assign({}, item), { siteQtyOnSelectedSite: siteQty, availableToReturn: Math.max(0, realSiteQty) });
    });
    var addToPaperReturnCart = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var expectedAccessories;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (paperReturnCart.find(function (i) { return i.dbId === item.id; }))
                        return [2 /*return*/];
                    if (item.type === "BULK") {
                        setPaperBulkPickModal({ item: item, qty: 1 });
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, fetchItemAccessoriesFromLastIssue(item.id, paperReturnSiteId)];
                case 1:
                    expectedAccessories = _a.sent();
                    setPaperReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                            cartItemId: Date.now().toString(), dbId: item.id, isManual: false, name: item.name, type: item.type,
                            inventoryNumber: item.inventoryNumber || "", unit: item.unit || "szt.", maxQty: item.availableToReturn,
                            declaredQty: 1,
                            receivedQty: 1,
                            finalStatus: "sprawne", notes: "",
                            accessories: expectedAccessories.map(function (acc) { return (__assign(__assign({}, acc), { isReturning: true })); }),
                            manualDebts: [],
                            isReturningMainItem: true
                        }], false); });
                    return [2 /*return*/];
            }
        });
    }); };
    var confirmPaperBulkAdd = function () {
        if (!paperBulkPickModal)
            return;
        var item = paperBulkPickModal.item, qty = paperBulkPickModal.qty;
        if (qty <= 0 || qty > item.availableToReturn) {
            return alert("Podaj ilo\u015B\u0107 od 1 do ".concat(item.availableToReturn));
        }
        setPaperReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                cartItemId: Date.now().toString(), dbId: item.id, isManual: false, name: item.name, type: item.type,
                inventoryNumber: item.inventoryNumber || "", unit: item.unit || "szt.", maxQty: item.availableToReturn,
                declaredQty: qty,
                receivedQty: qty,
                finalStatus: "sprawne", notes: ""
            }], false); });
        setPaperBulkPickModal(null);
    };
    var updatePaperReturnItem = function (cartItemId, field, value) {
        setPaperReturnCart(function (prev) { return prev.map(function (item) {
            var _a;
            return item.cartItemId === cartItemId ? __assign(__assign({}, item), (_a = {}, _a[field] = value, _a)) : item;
        }); });
    };
    var removePaperReturnItem = function (cartItemId) {
        setPaperReturnCart(function (prev) { return prev.filter(function (item) { return item.cartItemId !== cartItemId; }); });
    };
    var confirmPaperManualAdd = function () {
        if (!manualName.trim() || !manualQty || Number(manualQty) <= 0)
            return alert("Podaj prawidłową nazwę oraz ilość większą od 0!");
        var cleanName = normalizeString(manualName);
        var foundExistingItem = inventory.find(function (i) {
            return (i.subType === "MANUAL" || (!i.subType && i.type === "BULK")) &&
                normalizeString(i.name) === cleanName;
        }) || null;
        setPaperReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{
                cartItemId: Date.now().toString(),
                dbId: foundExistingItem ? foundExistingItem.id : undefined,
                isManual: !foundExistingItem,
                isPermanent: manualIsPermanent,
                name: foundExistingItem ? foundExistingItem.name : manualName.trim(),
                type: "BULK",
                inventoryNumber: foundExistingItem
                    ? (foundExistingItem.inventoryNumber || "RĘCZNY PAPIER")
                    : (manualIsPermanent ? "RĘCZNY PAPIER" : "JEDNORAZ"),
                unit: manualUnit,
                maxQty: 999999,
                declaredQty: Number(manualQty),
                receivedQty: Number(manualQty),
                finalStatus: "sprawne",
                notes: foundExistingItem ? "Dopisane z papieru (istniejący)" : "Dopisane z papieru",
                isReturningMainItem: true,
                category: manualCategory,
                subcategory: manualSubcategory,
                storageLocation: manualLocation
            }], false); });
        setIsPaperManualModalOpen(false);
        resetManualFields();
    };
    // Funkcja aktualizująca stan zajętości stref magazynowych (JPP) po akceptacji zwrotu resztek
    var applyStorageLocationJppUpdates = function (decisions) { return __awaiter(_this, void 0, void 0, function () {
        var deltasByLocation_1, _i, _a, dec, locationIds, capRef, capSnap, capData, existingLocations, alertLocationsToSend_1, updatedLocations, e_4;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    deltasByLocation_1 = {};
                    for (_i = 0, _a = Object.values(decisions); _i < _a.length; _i++) {
                        dec = _a[_i];
                        if (dec.applyJpp !== false && dec.storageLocationId && dec.jppDelta && dec.jppDelta > 0) {
                            deltasByLocation_1[dec.storageLocationId] = (deltasByLocation_1[dec.storageLocationId] || 0) + dec.jppDelta;
                        }
                    }
                    locationIds = Object.keys(deltasByLocation_1);
                    if (locationIds.length === 0)
                        return [2 /*return*/];
                    capRef = (0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity");
                    return [4 /*yield*/, (0, firestore_1.getDoc)(capRef)];
                case 1:
                    capSnap = _b.sent();
                    if (!capSnap.exists())
                        return [2 /*return*/];
                    capData = capSnap.data() || {};
                    existingLocations = Array.isArray(capData.locations) ? capData.locations : [];
                    alertLocationsToSend_1 = [];
                    updatedLocations = existingLocations.map(function (loc) {
                        var addJpp = deltasByLocation_1[loc.id];
                        if (!addJpp)
                            return loc;
                        var prevOcc = Number(loc.currentOccupied || 0);
                        var newOcc = Math.round((prevOcc + addJpp) * 100) / 100;
                        var totalCap = Number(loc.totalCapacity || 0);
                        var fillPct = totalCap > 0 ? Math.round((newOcc / totalCap) * 100) : 0;
                        var isCritical = fillPct >= (loc.criticalThreshold || 85);
                        var isAlert = fillPct >= (loc.alertThreshold || 70);
                        if (isAlert || isCritical) {
                            alertLocationsToSend_1.push({
                                name: loc.name,
                                totalCapacity: totalCap,
                                currentOccupied: newOcc,
                                fillPercentage: fillPct,
                                alertThreshold: loc.alertThreshold || 70,
                                criticalThreshold: loc.criticalThreshold || 85,
                                thresholdType: isCritical ? "CRITICAL" : "ALERT",
                                categories: loc.categories
                            });
                        }
                        return __assign(__assign({}, loc), { currentOccupied: newOcc, updatedAt: new Date().toISOString(), updatedBy: user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() || user.email : "Magazynier" });
                    });
                    return [4 /*yield*/, (0, firestore_1.setDoc)(capRef, { locations: updatedLocations }, { merge: true })];
                case 2:
                    _b.sent();
                    setWarehouseStorageLocations(updatedLocations);
                    // Jeśli po zwiększeniu strefa przekracza limit, wyślij alert e-mail w tle
                    if (alertLocationsToSend_1.length > 0) {
                        fetch("/api/warehouse-capacity-alert", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                locations: alertLocationsToSend_1,
                                updaterName: user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() || user.email : "Magazynier"
                            })
                        }).catch(function (err) { return console.warn("Błąd wysyłki alertu pojemności po akceptacji zwrotu:", err); });
                    }
                    return [3 /*break*/, 4];
                case 3:
                    e_4 = _b.sent();
                    console.warn("Błąd aktualizacji stref JPP w warehouse_capacity:", e_4);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handlePaperReturnSubmit = function () {
        var args_1 = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            args_1[_i] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([], args_1, true), void 0, function (skipDuplicateCheckParam) {
            var skipDuplicateCheck, processedCart, _a, paperReturnCart_1, item, returnedAccs, _b, returnedAccs_2, acc, resolvedLastOpDates, residualsToCheck, existingResiduals, suggestions, _loop_8, _c, residualsToCheck_1, ri, defaultDecisions, _loop_9, _d, suggestions_1, s, _loop_10, _e, processedCart_1, cartItem, err_9, conflictingItems, _f, processedCart_2, cartItem, lastOp, proceed, isBackdoorUsed, finalPaperSource_1, requiresManagerAlert_1, finalPaperReference_1, photoURLs_1, storage_2, i, file, fileRef, url, ghostItems, audiosToClean, _g, audiosToClean_2, aUrl, audioRef, audDelErr_2, _9, _10, draftErr_2, error_10;
            var _this = this;
            var _h, _j, _k;
            if (skipDuplicateCheckParam === void 0) { skipDuplicateCheckParam = false; }
            return __generator(this, function (_l) {
                switch (_l.label) {
                    case 0:
                        skipDuplicateCheck = typeof skipDuplicateCheckParam === "boolean" ? skipDuplicateCheckParam : false;
                        if (!paperReturnSiteId || paperReturnCart.length === 0)
                            return [2 /*return*/, alert("Wybierz budowę i dodaj przynajmniej jeden przedmiot!")];
                        processedCart = [];
                        for (_a = 0, paperReturnCart_1 = paperReturnCart; _a < paperReturnCart_1.length; _a++) {
                            item = paperReturnCart_1[_a];
                            if (item.isReturningMainItem === false) {
                                returnedAccs = (item.accessories || []).filter(function (a) { return a.isReturning; });
                                if (returnedAccs.length === 0)
                                    return [2 /*return*/, alert("Wybra\u0142e\u015B zwrot osprz\u0119tu od \"".concat(item.name, "\", ale nie zaznaczy\u0142e\u015B co wr\u00F3ci\u0142o!"))];
                                for (_b = 0, returnedAccs_2 = returnedAccs; _b < returnedAccs_2.length; _b++) {
                                    acc = returnedAccs_2[_b];
                                    processedCart.push({
                                        cartItemId: "ghost-".concat(Date.now(), "-").concat(Math.random()), isManual: false, isGhostItem: true,
                                        parentInventoryId: item.dbId, returnedAccessoryName: acc.name, returnedAccessoryQty: acc.quantity || 1, // ZNACZNIKI DLA SPRZĄTACZA
                                        name: "".concat(acc.name, " (od: ").concat(item.name, " ").concat(item.inventoryNumber ? 'nr ' + item.inventoryNumber : '', ")"),
                                        type: "BULK", inventoryNumber: "ZWRÓCONY OSPRZĘT", unit: "szt.",
                                        maxQty: 999999, declaredQty: acc.quantity || 1, receivedQty: acc.quantity || 1,
                                        finalStatus: item.finalStatus || "sprawne", notes: item.notes, accessories: [], manualDebts: []
                                    });
                                }
                            }
                            else {
                                processedCart.push(item);
                            }
                        }
                        setIsSubmitting(true);
                        resolvedLastOpDates = {};
                        // Sprawdzenie duplikatów i kategoryzacja pozostałości — przed zapisem do Firestore
                        if (!isDuplicateCheckModalOpen && !skipDuplicateCheck) {
                            residualsToCheck = processedCart.filter(function (ci) { return ci.isResidual && ci.finalStatus !== 'odpad_utylizacja'; });
                            existingResiduals = inventory.filter(function (i) {
                                return i.category === 'Pozostałości budowlane' || i.inventoryNumber === 'RESZTKI' || i.isResidual;
                            });
                            suggestions = [];
                            _loop_8 = function (ri) {
                                var cleanNew = normalizeString(ri.name);
                                var newWords = cleanNew.split(/\s+/).filter(function (w) { return w.length >= 3; });
                                var cleanNewCat = normalizeString(ri.category || "");
                                var cleanNewSub = normalizeString(ri.subcategory || "");
                                var matches = existingResiduals.filter(function (ex) {
                                    var cleanEx = normalizeString(ex.name);
                                    var exWords = cleanEx.split(/\s+/).filter(function (w) { return w.length >= 3; });
                                    var cleanExCat = normalizeString(ex.category || "");
                                    var cleanExSub = normalizeString(ex.subcategory || "");
                                    if (cleanEx === cleanNew)
                                        return true;
                                    if (cleanNew.length >= 4 && cleanEx.includes(cleanNew))
                                        return true;
                                    if (cleanEx.length >= 4 && cleanNew.includes(cleanEx))
                                        return true;
                                    var hasCommonStem = newWords.some(function (nw) {
                                        return exWords.some(function (ew) { return matchesStem(nw, ew); });
                                    });
                                    if (hasCommonStem)
                                        return true;
                                    if (cleanNewSub && cleanExSub && cleanNewSub.length >= 3 && cleanNewSub === cleanExSub)
                                        return true;
                                    if (cleanNewSub && cleanNewSub.length >= 4 && (cleanEx.includes(cleanNewSub) || cleanExSub.includes(cleanNewSub)))
                                        return true;
                                    if (cleanExSub && cleanExSub.length >= 4 && (cleanNew.includes(cleanExSub) || cleanExSub.includes(cleanExSub)))
                                        return true;
                                    if (cleanNewCat && cleanExCat && cleanNewCat === cleanExCat && cleanNewCat !== "pozostalosci budowlane") {
                                        return true;
                                    }
                                    return false;
                                });
                                // Zawsze dodajemy do weryfikacji i kategoryzacji magazynowej
                                // Szukamy domyślnej strefy składowania pasującej do kategorii
                                var matchedCategoryName = ri.category || "";
                                var locMatch = warehouseStorageLocations.find(function (l) {
                                    return Array.isArray(l.categories) && l.categories.some(function (cId) {
                                        return matchedCategoryName.toLowerCase().includes(cId.toLowerCase());
                                    });
                                }) || warehouseStorageLocations[0];
                                var calcJpp = typeof ri.estimatedJpp === 'number'
                                    ? ri.estimatedJpp
                                    : (ri.receivedQty ? Math.round(Number(ri.receivedQty) * 0.05 * 100) / 100 : 0.05);
                                suggestions.push({
                                    cartId: ri.cartItemId,
                                    name: ri.name,
                                    receivedQty: ri.receivedQty,
                                    unit: ri.unit || 'szt.',
                                    matches: matches,
                                    category: ri.category || "",
                                    subcategory: ri.subcategory || "",
                                    storageLocationId: (locMatch === null || locMatch === void 0 ? void 0 : locMatch.id) || "",
                                    suggestedJpp: calcJpp
                                });
                            };
                            for (_c = 0, residualsToCheck_1 = residualsToCheck; _c < residualsToCheck_1.length; _c++) {
                                ri = residualsToCheck_1[_c];
                                _loop_8(ri);
                            }
                            if (suggestions.length > 0) {
                                setIsSubmitting(false);
                                defaultDecisions = {};
                                _loop_9 = function (s) {
                                    if (s.matches.length > 0) {
                                        defaultDecisions[s.cartId] = {
                                            action: 'merge',
                                            targetId: s.matches[0].id,
                                            category: s.matches[0].category || "Pozostałości budowlane",
                                            subcategory: s.matches[0].subcategory || "",
                                            storageLocationId: s.storageLocationId || ((_h = warehouseStorageLocations[0]) === null || _h === void 0 ? void 0 : _h.id) || "",
                                            jppDelta: s.suggestedJpp || 0,
                                            applyJpp: true
                                        };
                                    }
                                    else {
                                        var matchedCat = categoriesList.find(function (c) {
                                            var cName = c.name.toLowerCase();
                                            var sName = s.name.toLowerCase();
                                            return sName.includes(cName) || c.subcategories.some(function (sub) { return sName.includes(sub.toLowerCase()); });
                                        }) || categoriesList[0];
                                        defaultDecisions[s.cartId] = {
                                            action: 'new',
                                            category: s.category || (matchedCat === null || matchedCat === void 0 ? void 0 : matchedCat.name) || "Kleje i Zaprawy",
                                            subcategory: s.subcategory || (matchedCat === null || matchedCat === void 0 ? void 0 : matchedCat.subcategories[0]) || "",
                                            storageLocationId: s.storageLocationId || ((_j = warehouseStorageLocations[0]) === null || _j === void 0 ? void 0 : _j.id) || "",
                                            jppDelta: s.suggestedJpp || 0,
                                            applyJpp: true
                                        };
                                    }
                                };
                                for (_d = 0, suggestions_1 = suggestions; _d < suggestions_1.length; _d++) {
                                    s = suggestions_1[_d];
                                    _loop_9(s);
                                }
                                setResidualDuplicateSuggestions(suggestions);
                                setResidualDuplicateDecisions(defaultDecisions);
                                setPendingSubmitContext('paper');
                                setIsDuplicateCheckModalOpen(true);
                                return [2 /*return*/];
                            }
                        }
                        _l.label = 1;
                    case 1:
                        _l.trys.push([1, 6, , 7]);
                        _loop_10 = function (cartItem) {
                            var localItem, lastOp, historyRef, q, snap, lastDoc;
                            return __generator(this, function (_m) {
                                switch (_m.label) {
                                    case 0:
                                        if (cartItem.isManual || cartItem.isGhostItem || cartItem.type !== "UNIQUE" || !cartItem.dbId)
                                            return [2 /*return*/, "continue"];
                                        localItem = inventory.find(function (i) { return i.id === cartItem.dbId; });
                                        lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                        if (!!lastOp) return [3 /*break*/, 2];
                                        historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(cartItem.dbId, "/history"));
                                        q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(1));
                                        return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                    case 1:
                                        snap = _m.sent();
                                        if (!snap.empty) {
                                            lastDoc = snap.docs[0].data();
                                            lastOp = lastDoc.documentDate || ((_k = lastDoc.date) === null || _k === void 0 ? void 0 : _k.split('T')[0]) || "";
                                        }
                                        _m.label = 2;
                                    case 2:
                                        resolvedLastOpDates[cartItem.dbId] = lastOp;
                                        return [2 /*return*/];
                                }
                            });
                        };
                        _e = 0, processedCart_1 = processedCart;
                        _l.label = 2;
                    case 2:
                        if (!(_e < processedCart_1.length)) return [3 /*break*/, 5];
                        cartItem = processedCart_1[_e];
                        return [5 /*yield**/, _loop_10(cartItem)];
                    case 3:
                        _l.sent();
                        _l.label = 4;
                    case 4:
                        _e++;
                        return [3 /*break*/, 2];
                    case 5: return [3 /*break*/, 7];
                    case 6:
                        err_9 = _l.sent();
                        console.error("Błąd badania chronologii dla zwrotu papierowego:", err_9);
                        return [3 /*break*/, 7];
                    case 7:
                        conflictingItems = [];
                        for (_f = 0, processedCart_2 = processedCart; _f < processedCart_2.length; _f++) {
                            cartItem = processedCart_2[_f];
                            if (cartItem.isManual || cartItem.isGhostItem || cartItem.type !== "UNIQUE" || !cartItem.dbId)
                                continue;
                            lastOp = resolvedLastOpDates[cartItem.dbId];
                            if (lastOp && paperDocDate < lastOp)
                                conflictingItems.push("- ".concat(cartItem.name, " (nr Mag: ").concat(cartItem.inventoryNumber || 'brak', "): posiada ju\u017C nowszy ruch z dnia ").concat(lastOp));
                        }
                        if (conflictingItems.length > 0) {
                            proceed = window.confirm("\u26A0\uFE0F DETEKCJA ZWROTU WSTECZNY / POTENCJALNY B\u0141\u0104D!\n\n" +
                                "System wykry\u0142, \u017Ce wprowadzany zwrot z dnia ".concat(paperDocDate, " jest starszy ni\u017C nowsze operacje na tym sprz\u0119cie w bazie:\n\n") +
                                conflictingItems.join("\n") +
                                "\n\nMo\u017Cliwe przyczyny:\n" +
                                "1. Wprowadzasz zaleg\u0142y papier zwrotu wstecz (Wtedy kliknij [ OK ] aby kontynuowa\u0107).\n" +
                                "2. Pomyli\u0142e\u015B numer magazynowy sprz\u0119tu (Wtedy kliknij [ ANULUJ ], aby zweryfikowa\u0107 dane).\n\n" +
                                "Czy chcesz kontynuowa\u0107 zapis?");
                            if (!proceed) {
                                setIsSubmitting(false);
                                return [2 /*return*/];
                            }
                        }
                        _l.label = 8;
                    case 8:
                        _l.trys.push([8, 36, 37, 38]);
                        isBackdoorUsed = paperDocSource === "BRAK_PROTOKOLU" && paperDocReference.trim().toLowerCase() === "jebacto";
                        finalPaperSource_1 = isBackdoorUsed ? "KIEROWCA" : paperDocSource;
                        requiresManagerAlert_1 = (finalPaperSource_1 === "BRAK_PROTOKOLU");
                        finalPaperReference_1 = isBackdoorUsed
                            ? "[Obejście - Wpisano jako Kierowca]"
                            : paperDocReference;
                        photoURLs_1 = [];
                        if (!(returnPhotos.length > 0)) return [3 /*break*/, 13];
                        storage_2 = (0, storage_1.getStorage)();
                        i = 0;
                        _l.label = 9;
                    case 9:
                        if (!(i < returnPhotos.length)) return [3 /*break*/, 13];
                        file = returnPhotos[i];
                        fileRef = (0, storage_1.ref)(storage_2, "protocols/paper/".concat(Date.now(), "_").concat(file.name));
                        return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, file)];
                    case 10:
                        _l.sent();
                        return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                    case 11:
                        url = _l.sent();
                        photoURLs_1.push(url);
                        _l.label = 12;
                    case 12:
                        i++;
                        return [3 /*break*/, 9];
                    case 13: return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var siteName, protocolRef, protocolId, itemDocs, _i, processedCart_3, item, itemRef, itemDoc, finalProtocolItems, _loop_11, _a, processedCart_4, cartItem;
                            var _b, _c;
                            return __generator(this, function (_d) {
                                switch (_d.label) {
                                    case 0:
                                        siteName = ((_b = sites.find(function (s) { return s.id === paperReturnSiteId; })) === null || _b === void 0 ? void 0 : _b.name) || "Nieznana budowa";
                                        protocolRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        protocolId = "PAP-ZWR-".concat(new Date().toISOString().slice(2, 10).replace(/-/g, ""), "-").concat(Math.floor(100 + Math.random() * 900));
                                        itemDocs = {};
                                        _i = 0, processedCart_3 = processedCart;
                                        _d.label = 1;
                                    case 1:
                                        if (!(_i < processedCart_3.length)) return [3 /*break*/, 4];
                                        item = processedCart_3[_i];
                                        if (!(!item.isManual && !item.isGhostItem && item.dbId)) return [3 /*break*/, 3];
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.dbId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemDoc = _d.sent();
                                        if (!itemDoc.exists())
                                            throw "Przedmiot ".concat(item.name, " nie istnieje!");
                                        itemDocs[item.dbId] = { ref: itemRef, doc: itemDoc };
                                        _d.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        finalProtocolItems = [];
                                        _loop_11 = function (cartItem) {
                                            var decision, existingRef, existingDoc, existingData, newQty, historyRef_1, chosenCategory, chosenSubcategory, newDocRef, historyRef, newDocRef, resolvedCat, _e, itemRef, itemDoc, itemData, isDebt, isTempManual, currentSiteQty, newSiteQty_1, currentAllocations, remainingAllSites, newAvailable, lastOpDate, isNewerOrEqual, wasOnWarehouse, prevLocation, isForceful, forceWarning, historyRef, historyRef, finalizedAccessories, missingAccessoriesNote, missing, _f, _g, acc, _h, missing_1, mAcc, debtRef, _j, _k, debt, debtRef, manualDebtsNote;
                                            var _l, _m, _o, _p;
                                            return __generator(this, function (_q) {
                                                switch (_q.label) {
                                                    case 0:
                                                        if (cartItem.isGhostItem) {
                                                            finalProtocolItems.push({
                                                                inventoryId: cartItem.cartItemId, isGhostItem: true, name: cartItem.name,
                                                                type: "BULK", inventoryNumber: "ZWRÓCONY OSPRZĘT", unit: cartItem.unit,
                                                                declaredQty: cartItem.declaredQty, receivedQty: cartItem.receivedQty,
                                                                finalStatus: cartItem.finalStatus, warehouseNotes: cartItem.notes, accessories: []
                                                            });
                                                            return [2 /*return*/, "continue"];
                                                        }
                                                        if (!cartItem.isManual) return [3 /*break*/, 5];
                                                        if (!(cartItem.isResidual && cartItem.finalStatus !== "odpad_utylizacja")) return [3 /*break*/, 3];
                                                        decision = residualDuplicateDecisions[cartItem.cartItemId];
                                                        if (!((decision === null || decision === void 0 ? void 0 : decision.action) === 'merge' && decision.targetId)) return [3 /*break*/, 2];
                                                        existingRef = (0, firestore_1.doc)(config_1.db, 'inventory', decision.targetId);
                                                        return [4 /*yield*/, transaction.get(existingRef)];
                                                    case 1:
                                                        existingDoc = _q.sent();
                                                        if (existingDoc.exists()) {
                                                            existingData = existingDoc.data();
                                                            newQty = (existingData.availableQuantity || 0) + (cartItem.receivedQty || 0);
                                                            transaction.update(existingRef, {
                                                                availableQuantity: newQty,
                                                                totalQuantity: Math.max(existingData.totalQuantity || 0, newQty)
                                                            });
                                                            historyRef_1 = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(decision.targetId, "/history")));
                                                            transaction.set(historyRef_1, cleanFirestorePayload({
                                                                date: new Date().toISOString(),
                                                                documentDate: paperDocDate,
                                                                type: "ZWROT PAPIEROWY (SCALENIE)",
                                                                siteName: siteName,
                                                                quantity: cartItem.receivedQty,
                                                                unit: cartItem.unit || "szt.",
                                                                protocolId: protocolId,
                                                                residualNotes: paperResidualNotes.trim() || cartItem.notes || "",
                                                                description: "Przyj\u0119to i scalono ".concat(cartItem.receivedQty, " ").concat(cartItem.unit || "szt.", " z budowy: ").concat(siteName, ". Protok\u00F3\u0142: ").concat(protocolId, ".").concat(cartItem.notes ? ' Uwagi: ' + cartItem.notes : ''),
                                                                status: cartItem.finalStatus || "sprawne",
                                                                user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                            }));
                                                            finalProtocolItems.push({
                                                                inventoryId: decision.targetId,
                                                                isMergedResidual: true,
                                                                isPermanent: true,
                                                                isResidual: true,
                                                                isWaste: false,
                                                                name: cartItem.name,
                                                                type: "BULK",
                                                                inventoryNumber: "RESZTKI",
                                                                unit: cartItem.unit || "szt.",
                                                                declaredQty: cartItem.declaredQty,
                                                                receivedQty: cartItem.receivedQty,
                                                                finalStatus: cartItem.finalStatus || "sprawne",
                                                                warehouseNotes: (cartItem.notes || "") + " [scalono z istniejącym wpisem]",
                                                                accessories: []
                                                            });
                                                            return [2 /*return*/, "continue"];
                                                        }
                                                        _q.label = 2;
                                                    case 2:
                                                        chosenCategory = (decision === null || decision === void 0 ? void 0 : decision.category) || cartItem.category || "Pozostałości budowlane";
                                                        chosenSubcategory = (decision === null || decision === void 0 ? void 0 : decision.subcategory) || cartItem.subcategory || "";
                                                        newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                        transaction.set(newDocRef, cleanFirestorePayload({
                                                            name: cartItem.name,
                                                            type: "BULK",
                                                            subType: "MANUAL",
                                                            inventoryNumber: "RESZTKI",
                                                            category: chosenCategory,
                                                            subcategory: chosenSubcategory,
                                                            unit: cartItem.unit || "szt.",
                                                            availableQuantity: cartItem.receivedQty,
                                                            totalQuantity: cartItem.receivedQty,
                                                            status: "sprawne",
                                                            allocations: {},
                                                            createdAt: new Date().toISOString(),
                                                            isPermanent: true,
                                                            isResidual: true
                                                        }));
                                                        historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(newDocRef.id, "/history")));
                                                        transaction.set(historyRef, cleanFirestorePayload({
                                                            date: new Date().toISOString(),
                                                            documentDate: paperDocDate,
                                                            type: "ZWROT PAPIEROWY",
                                                            siteName: siteName,
                                                            quantity: cartItem.receivedQty,
                                                            unit: cartItem.unit || "szt.",
                                                            protocolId: protocolId,
                                                            residualNotes: paperResidualNotes.trim() || cartItem.notes || "",
                                                            description: "Przyj\u0119to ".concat(cartItem.receivedQty, " ").concat(cartItem.unit || "szt.", " z budowy: ").concat(siteName, ". Protok\u00F3\u0142: ").concat(protocolId, ".").concat(cartItem.notes ? ' Uwagi: ' + cartItem.notes : ''),
                                                            status: cartItem.finalStatus || "sprawne",
                                                            user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                        }));
                                                        finalProtocolItems.push({
                                                            inventoryId: newDocRef.id,
                                                            isNewManual: true,
                                                            isPermanent: true,
                                                            isResidual: true,
                                                            isWaste: false,
                                                            name: cartItem.name,
                                                            type: "BULK",
                                                            inventoryNumber: "RESZTKI",
                                                            unit: cartItem.unit || "szt.",
                                                            declaredQty: cartItem.declaredQty,
                                                            receivedQty: cartItem.receivedQty,
                                                            finalStatus: cartItem.finalStatus || "sprawne",
                                                            warehouseNotes: cartItem.notes,
                                                            accessories: []
                                                        });
                                                        return [3 /*break*/, 4];
                                                    case 3:
                                                        if (cartItem.isResidual && cartItem.finalStatus === "odpad_utylizacja") {
                                                            finalProtocolItems.push({
                                                                inventoryId: "residual-waste-".concat(Date.now(), "-").concat(Math.random()),
                                                                isNewManual: true,
                                                                isPermanent: false,
                                                                isResidual: true,
                                                                isWaste: true,
                                                                name: cartItem.name,
                                                                type: "BULK",
                                                                inventoryNumber: "ODPAD",
                                                                unit: cartItem.unit || "szt.",
                                                                declaredQty: cartItem.declaredQty,
                                                                receivedQty: cartItem.receivedQty,
                                                                finalStatus: "odpad_utylizacja",
                                                                warehouseNotes: cartItem.notes || "Odpad budowlany do utylizacji",
                                                                accessories: []
                                                            });
                                                        }
                                                        else if (cartItem.isPermanent) {
                                                            newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                            resolvedCat = cartItem.category || "Drobnica i materiały";
                                                            transaction.set(newDocRef, cleanFirestorePayload({
                                                                name: cartItem.name,
                                                                type: "BULK",
                                                                subType: "MANUAL",
                                                                inventoryNumber: "RĘCZNY ZWROT",
                                                                category: resolvedCat,
                                                                subcategory: cartItem.subcategory || "",
                                                                currentLocation: cartItem.storageLocation || cartItem.location || "",
                                                                isResidual: !!cartItem.category && cartItem.category !== "Drobnica i materiały",
                                                                unit: cartItem.unit || "szt.",
                                                                availableQuantity: cartItem.receivedQty,
                                                                totalQuantity: cartItem.receivedQty,
                                                                status: "sprawne",
                                                                allocations: {},
                                                                createdAt: new Date().toISOString(),
                                                                isPermanent: true
                                                            }));
                                                            finalProtocolItems.push({
                                                                inventoryId: newDocRef.id,
                                                                isNewManual: true,
                                                                isPermanent: true,
                                                                name: cartItem.name,
                                                                type: "BULK",
                                                                inventoryNumber: "RĘCZNY ZWROT",
                                                                unit: cartItem.unit,
                                                                declaredQty: cartItem.declaredQty,
                                                                receivedQty: cartItem.receivedQty,
                                                                finalStatus: "sprawne",
                                                                warehouseNotes: cartItem.notes,
                                                                accessories: []
                                                            });
                                                        }
                                                        else {
                                                            finalProtocolItems.push({
                                                                inventoryId: "manual-temp-".concat(Date.now()),
                                                                isNewManual: true,
                                                                isTemporary: true,
                                                                name: cartItem.name,
                                                                type: "BULK",
                                                                inventoryNumber: "RĘCZNY ZWROT",
                                                                unit: cartItem.unit,
                                                                declaredQty: cartItem.declaredQty,
                                                                receivedQty: cartItem.receivedQty,
                                                                finalStatus: "sprawne",
                                                                warehouseNotes: cartItem.notes,
                                                                accessories: []
                                                            });
                                                        }
                                                        _q.label = 4;
                                                    case 4: return [3 /*break*/, 6];
                                                    case 5:
                                                        _e = itemDocs[cartItem.dbId], itemRef = _e.ref, itemDoc = _e.doc;
                                                        itemData = itemDoc.data();
                                                        if (itemData.type === "BULK") {
                                                            isDebt = itemData.category === "Zaległości osprzętu" || (itemData.name && itemData.name.startsWith("[Zaległy osprzęt]"));
                                                            isTempManual = itemData.isTemporary || itemData.category === "Wpis ręczny jednorazowy";
                                                            currentSiteQty = ((_c = itemData.allocations) === null || _c === void 0 ? void 0 : _c[paperReturnSiteId]) || 0;
                                                            newSiteQty_1 = Math.max(0, currentSiteQty - cartItem.receivedQty);
                                                            if (isDebt || isTempManual) {
                                                                currentAllocations = itemData.allocations || {};
                                                                remainingAllSites = Object.entries(currentAllocations).reduce(function (sum, _a) {
                                                                    var sId = _a[0], qty = _a[1];
                                                                    return sId === paperReturnSiteId ? sum + newSiteQty_1 : sum + (Number(qty) || 0);
                                                                }, 0);
                                                                if (remainingAllSites <= 0) {
                                                                    transaction.delete(itemRef);
                                                                }
                                                                else {
                                                                    transaction.update(itemRef, (_l = {},
                                                                        _l["allocations.".concat(paperReturnSiteId)] = newSiteQty_1,
                                                                        _l.totalQuantity = remainingAllSites,
                                                                        _l.availableQuantity = 0,
                                                                        _l));
                                                                }
                                                            }
                                                            else {
                                                                newAvailable = itemData.availableQuantity + cartItem.receivedQty;
                                                                transaction.update(itemRef, (_m = {},
                                                                    _m["allocations.".concat(paperReturnSiteId)] = newSiteQty_1,
                                                                    _m.availableQuantity = newAvailable,
                                                                    _m));
                                                            }
                                                        }
                                                        else if (itemData.type === "UNIQUE") {
                                                            lastOpDate = itemData.lastOperationDate || resolvedLastOpDates[cartItem.dbId] || "";
                                                            isNewerOrEqual = !lastOpDate || (paperDocDate >= lastOpDate);
                                                            if (isNewerOrEqual) {
                                                                wasOnWarehouse = itemData.availableQuantity === 1;
                                                                prevLocation = itemData.currentLocation || "Nieznana";
                                                                isForceful = prevLocation !== siteName && !wasOnWarehouse;
                                                                forceWarning = "";
                                                                if (wasOnWarehouse) {
                                                                    forceWarning = "[⚠️ WYMUSZONY ZWROT - Wg systemu był w Magazynie] ";
                                                                }
                                                                else if (isForceful) {
                                                                    forceWarning = "[\u26A0\uFE0F WYMUSZONY ZWROT - \u015Aci\u0105gni\u0119to systemowo z innej budowy: ".concat(prevLocation, "] ");
                                                                }
                                                                transaction.update(itemRef, {
                                                                    currentLocation: "MAGAZYN",
                                                                    status: cartItem.finalStatus,
                                                                    availableQuantity: 1,
                                                                    allocations: {},
                                                                    lastOperationDate: paperDocDate
                                                                });
                                                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(cartItem.dbId, "/history")));
                                                                transaction.set(historyRef, {
                                                                    date: new Date().toISOString(),
                                                                    documentDate: paperDocDate,
                                                                    type: "ZWROT",
                                                                    description: "".concat(forceWarning, "Zwrot papierowy z: ").concat(siteName, ". Nr Dok: ").concat(finalPaperReference_1 || 'Brak', ". \u0179r\u00F3d\u0142o: ").concat(finalPaperSource_1, ". Przyj\u0119to jako: ").concat(cartItem.finalStatus, ". Uwagi: ").concat(cartItem.notes),
                                                                    status: cartItem.finalStatus, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                                });
                                                            }
                                                            else {
                                                                // Samouzdrawianie danych: starsza operacja wsteczna nie zmienia lokalizacji aktywnej, uzdrawia pole daty
                                                                transaction.update(itemRef, {
                                                                    lastOperationDate: lastOpDate
                                                                });
                                                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(cartItem.dbId, "/history")));
                                                                transaction.set(historyRef, {
                                                                    date: new Date().toISOString(),
                                                                    documentDate: paperDocDate,
                                                                    type: "ZWROT",
                                                                    description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Zwrot papierowy z: ".concat(siteName, ". Nr Dok: ").concat(finalPaperReference_1 || 'Brak', ". Przyj\u0119to jako: ").concat(cartItem.finalStatus, ". Uwagi: ").concat(cartItem.notes),
                                                                    status: cartItem.finalStatus, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                                });
                                                            }
                                                        }
                                                        finalizedAccessories = [];
                                                        missingAccessoriesNote = "";
                                                        if (cartItem.accessories && cartItem.accessories.length > 0) {
                                                            missing = [];
                                                            for (_f = 0, _g = cartItem.accessories; _f < _g.length; _f++) {
                                                                acc = _g[_f];
                                                                finalizedAccessories.push(__assign(__assign({}, acc), { verifiedReturning: acc.isReturning }));
                                                                if (!acc.isReturning) {
                                                                    missing.push(acc);
                                                                }
                                                            }
                                                            if (missing.length > 0) {
                                                                missingAccessoriesNote = " | ZALEG\u0141O\u015ACI OSPRZ\u0118TU: ".concat(missing.map(function (a) { return a.name; }).join(", "));
                                                                for (_h = 0, missing_1 = missing; _h < missing_1.length; _h++) {
                                                                    mAcc = missing_1[_h];
                                                                    debtRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                                    transaction.set(debtRef, {
                                                                        name: "[Zaleg\u0142y osprz\u0119t] ".concat(mAcc.name, " (od: ").concat(cartItem.name, " ").concat(cartItem.inventoryNumber ? 'nr ' + cartItem.inventoryNumber : '', ")"),
                                                                        type: "BULK",
                                                                        subType: "MANUAL",
                                                                        inventoryNumber: "OSPRZĘT",
                                                                        category: "Zaległości osprzętu",
                                                                        subcategory: cartItem.type === "UNIQUE" ? "Osprzęt narzędzi" : "Osprzęt rusztowań",
                                                                        unit: "szt.",
                                                                        availableQuantity: 0,
                                                                        totalQuantity: mAcc.quantity || 1,
                                                                        status: "sprawne",
                                                                        allocations: (_o = {}, _o[paperReturnSiteId] = mAcc.quantity || 1, _o),
                                                                        createdAt: new Date().toISOString()
                                                                    });
                                                                }
                                                            }
                                                        }
                                                        // Generowanie wirtualnych dokumentów długu w bazie dla ręcznie dopisanych braków osprzętu
                                                        if (cartItem.manualDebts && cartItem.manualDebts.length > 0) {
                                                            for (_j = 0, _k = cartItem.manualDebts; _j < _k.length; _j++) {
                                                                debt = _k[_j];
                                                                debtRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                                transaction.set(debtRef, {
                                                                    name: "[Zaleg\u0142y osprz\u0119t] ".concat(debt.name, " (od: ").concat(cartItem.name, " ").concat(cartItem.inventoryNumber ? 'nr ' + cartItem.inventoryNumber : '', ")"),
                                                                    type: "BULK",
                                                                    subType: "MANUAL",
                                                                    inventoryNumber: "OSPRZĘT",
                                                                    category: "Zaległości osprzętu",
                                                                    subcategory: cartItem.type === "UNIQUE" ? "Osprzęt narzędzi" : "Osprzęt rusztowań",
                                                                    unit: "szt.",
                                                                    availableQuantity: 0,
                                                                    totalQuantity: debt.quantity,
                                                                    status: "sprawne",
                                                                    allocations: (_p = {}, _p[paperReturnSiteId] = debt.quantity, _p),
                                                                    createdAt: new Date().toISOString()
                                                                });
                                                            }
                                                        }
                                                        manualDebtsNote = cartItem.manualDebts && cartItem.manualDebts.length > 0
                                                            ? " | MANUALNE BRAKI OSPRZ\u0118TU: ".concat(cartItem.manualDebts.map(function (d) { return "".concat(d.name, " (").concat(d.quantity, " szt.)"); }).join(", "))
                                                            : "";
                                                        finalProtocolItems.push({
                                                            inventoryId: cartItem.dbId,
                                                            name: cartItem.name,
                                                            type: cartItem.type,
                                                            inventoryNumber: cartItem.inventoryNumber,
                                                            unit: cartItem.unit,
                                                            declaredQty: cartItem.declaredQty,
                                                            receivedQty: cartItem.receivedQty,
                                                            finalStatus: cartItem.finalStatus,
                                                            warehouseNotes: cartItem.notes + missingAccessoriesNote + manualDebtsNote,
                                                            // Łączymy zweryfikowany osprzęt systemowy z tym dodanym ręcznie jako braki
                                                            accessories: finalizedAccessories.concat(cartItem.manualDebts ? cartItem.manualDebts.map(function (d) { return ({ name: d.name, quantity: d.quantity, mustReturn: true, isReturning: false, verifiedReturning: false }); }) : [])
                                                        });
                                                        _q.label = 6;
                                                    case 6: return [2 /*return*/];
                                                }
                                            });
                                        };
                                        _a = 0, processedCart_4 = processedCart;
                                        _d.label = 5;
                                    case 5:
                                        if (!(_a < processedCart_4.length)) return [3 /*break*/, 8];
                                        cartItem = processedCart_4[_a];
                                        return [5 /*yield**/, _loop_11(cartItem)];
                                    case 6:
                                        _d.sent();
                                        _d.label = 7;
                                    case 7:
                                        _a++;
                                        return [3 /*break*/, 5];
                                    case 8:
                                        transaction.set(protocolRef, cleanFirestorePayload(__assign({ protocolId: protocolId, type: "ZWROT", documentSource: "PAPER", paperDocumentSource: finalPaperSource_1, paperReference: finalPaperReference_1, sourceId: paperReturnSiteId, sourceName: siteName, destinationId: "MAGAZYN", createdBy: user === null || user === void 0 ? void 0 : user.uid, createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName), acceptedBy: user === null || user === void 0 ? void 0 : user.uid, acceptedByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName), status: "ZAAKCEPTOWANY", createdAt: new Date().toISOString(), documentDate: paperDocDate, acceptedAt: new Date().toISOString(), items: finalProtocolItems, requiresManagerAlert: requiresManagerAlert_1, residualNotes: paperResidualNotes.trim() || null, aiInspectionReport: paperAiPhotoReport || null }, (photoURLs_1.length > 0 && { photos: photoURLs_1 }))));
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                    case 14:
                        _l.sent();
                        ghostItems = processedCart.filter(function (i) { return i.isGhostItem; });
                        if (!(ghostItems.length > 0)) return [3 /*break*/, 16];
                        return [4 /*yield*/, clearReturnedAccessoriesFromIssue(paperReturnSiteId, ghostItems)];
                    case 15:
                        _l.sent();
                        _l.label = 16;
                    case 16: return [4 /*yield*/, clearReturnedAccessoriesAndDebts(paperReturnSiteId, processedCart)];
                    case 17:
                        _l.sent();
                        return [4 /*yield*/, clearReturnedWorkerPpe(processedCart)];
                    case 18:
                        _l.sent();
                        if (!loadedDraftId) return [3 /*break*/, 33];
                        _l.label = 19;
                    case 19:
                        _l.trys.push([19, 32, , 33]);
                        audiosToClean = loadedDraftAudioUrls.length > 0
                            ? loadedDraftAudioUrls
                            : (loadedDraftAudioUrl ? [loadedDraftAudioUrl] : []);
                        _g = 0, audiosToClean_2 = audiosToClean;
                        _l.label = 20;
                    case 20:
                        if (!(_g < audiosToClean_2.length)) return [3 /*break*/, 25];
                        aUrl = audiosToClean_2[_g];
                        _l.label = 21;
                    case 21:
                        _l.trys.push([21, 23, , 24]);
                        audioRef = (0, storage_1.ref)(config_1.storage, aUrl);
                        return [4 /*yield*/, (0, storage_1.deleteObject)(audioRef)];
                    case 22:
                        _l.sent();
                        console.log("Nagranie audio trwale usunięte z Firebase Storage:", aUrl);
                        return [3 /*break*/, 24];
                    case 23:
                        audDelErr_2 = _l.sent();
                        console.warn("Błąd usuwania nagrania ze Storage:", audDelErr_2);
                        return [3 /*break*/, 24];
                    case 24:
                        _g++;
                        return [3 /*break*/, 20];
                    case 25:
                        _l.trys.push([25, 27, , 28]);
                        return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "driver_drafts", loadedDraftId))];
                    case 26:
                        _l.sent();
                        return [3 /*break*/, 28];
                    case 27:
                        _9 = _l.sent();
                        return [3 /*break*/, 28];
                    case 28:
                        _l.trys.push([28, 30, , 31]);
                        return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "protocols", loadedDraftId))];
                    case 29:
                        _l.sent();
                        return [3 /*break*/, 31];
                    case 30:
                        _10 = _l.sent();
                        return [3 /*break*/, 31];
                    case 31:
                        setLoadedDraftId(null);
                        setLoadedDraftAudioUrl(null);
                        setLoadedDraftAudioUrls([]);
                        setLoadedDraftPhotos([]);
                        return [3 /*break*/, 33];
                    case 32:
                        draftErr_2 = _l.sent();
                        console.error("Błąd usuwania szkicu kierowcy:", draftErr_2);
                        return [3 /*break*/, 33];
                    case 33:
                        if (!(residualDuplicateDecisions && Object.keys(residualDuplicateDecisions).length > 0)) return [3 /*break*/, 35];
                        return [4 /*yield*/, applyStorageLocationJppUpdates(residualDuplicateDecisions)];
                    case 34:
                        _l.sent();
                        _l.label = 35;
                    case 35:
                        alert("Papierowy protokół zwrotu został wprowadzony i zaakceptowany!");
                        closeModal();
                        fetchData();
                        return [3 /*break*/, 38];
                    case 36:
                        error_10 = _l.sent();
                        alert("Błąd: " + (error_10.message || error_10));
                        return [3 /*break*/, 38];
                    case 37:
                        setIsSubmitting(false);
                        return [7 /*endfinally*/];
                    case 38: return [2 /*return*/];
                }
            });
        });
    };
    // -------------------------------------------------------------------------
    // AKCEPTACJA ZWROTU PRZEZ MAGAZYNIERA (Aplikacyjna)
    // -------------------------------------------------------------------------
    var openAcceptModal = function () {
        fetchPendingProtocols();
        setIsAcceptModalOpen(true);
    };
    var openProtocolDetails = function (protocol) {
        var initialInputs = {};
        protocol.items.forEach(function (i) {
            var verAcc = {};
            if (i.accessories) {
                i.accessories.forEach(function (a, idx) { verAcc[idx] = a.isReturning; });
            }
            initialInputs[i.inventoryId] = {
                receivedQty: i.declaredQty,
                finalStatus: i.isResidual ? "sprawne" : (i.declaredStatus || "sprawne"),
                notes: "",
                createClaim: false,
                verifiedAccessories: verAcc,
                manualDebts: [] // <-- ZAINICJOWANO TABLICĘ
            };
        });
        setAcceptInputs(initialInputs);
        setSelectedProtocol(protocol);
        setReturnPhotos([]);
        setAiPhotoReport(protocol.aiInspectionReport || null);
        setIsParsingResiduals(false);
        setIsVerifyingPhoto(false);
        // Domyślnie ustawiamy datę fizycznego przyjęcia na datę zgłoszenia zwrotu przez kierownika
        var protocolDate = protocol.createdAt ? protocol.createdAt.split('T')[0] : new Date().toISOString().split('T')[0];
        setAcceptReturnDocDate(protocolDate);
    };
    // --- NOWOŚĆ: Parsowanie zadeklarowanych pozostałości budowlanych przez Gemini Flash ---
    var handleParseResiduals = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, data, newItems_1, newInputs_1, err_10;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!((_a = selectedProtocol === null || selectedProtocol === void 0 ? void 0 : selectedProtocol.residualNotes) === null || _a === void 0 ? void 0 : _a.trim()))
                        return [2 /*return*/];
                    setIsParsingResiduals(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/protocols/parse-residuals", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ text: selectedProtocol.residualNotes })
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _b.sent();
                    if (!res.ok)
                        throw new Error(data.error || "Błąd parsowania pozostałości");
                    if (!data.items || data.items.length === 0) {
                        alert("AI nie rozpoznało żadnych konkretnych pozycji w notatce.");
                        return [2 /*return*/];
                    }
                    newItems_1 = [];
                    newInputs_1 = __assign({}, acceptInputs);
                    data.items.forEach(function (item, idx) {
                        var tempId = "temp-residual-".concat(Date.now(), "-").concat(idx);
                        newItems_1.push({
                            inventoryId: tempId,
                            isNewManual: true,
                            isManual: true,
                            isResidual: true,
                            isPermanent: false,
                            isWaste: Boolean(item.isWaste),
                            name: item.name || "Pozostałość budowlana",
                            type: "BULK",
                            unit: item.unit || "szt.",
                            declaredQty: Number(item.quantity) || 1,
                            declaredStatus: item.isWaste ? "odpad_utylizacja" : "sprawne",
                            condition: item.condition || "",
                            accessories: []
                        });
                        newInputs_1[tempId] = {
                            receivedQty: Number(item.quantity) || 1,
                            finalStatus: item.isWaste ? "odpad_utylizacja" : "sprawne",
                            notes: "[Pozosta\u0142o\u015Bci] ".concat(item.condition ? item.condition + ' ' : '').concat(item.isWaste ? '(Odpad do utylizacji)' : '').trim(),
                            createClaim: false,
                            verifiedAccessories: {},
                            manualDebts: []
                        };
                    });
                    setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { items: __spreadArray(__spreadArray([], prev.items, true), newItems_1, true) })); });
                    setAcceptInputs(newInputs_1);
                    alert("AI pomy\u015Blnie rozpozna\u0142o i doda\u0142o ".concat(newItems_1.length, " pozycji pozosta\u0142o\u015Bci do listy!"));
                    return [3 /*break*/, 6];
                case 4:
                    err_10 = _b.sent();
                    console.error("Błąd parsowania:", err_10);
                    alert("Błąd analizy AI: " + err_10.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingResiduals(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Weryfikacja zdjęcia paki/palety z notatką przez Gemini Flash Multimodal ---
    var handleVerifyPhotoWithAi = function () { return __awaiter(_this, void 0, void 0, function () {
        var firstPhoto_1, reader_1, base64Promise, photoBase64, declaredItemNames, res, data_1, err_11;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (returnPhotos.length === 0) {
                        alert("Najpierw wybierz co najmniej jedno zdjęcie do protokołu!");
                        return [2 /*return*/];
                    }
                    setIsVerifyingPhoto(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    firstPhoto_1 = returnPhotos[0];
                    reader_1 = new FileReader();
                    base64Promise = new Promise(function (resolve, reject) {
                        reader_1.onload = function () { return resolve(reader_1.result); };
                        reader_1.onerror = reject;
                        reader_1.readAsDataURL(firstPhoto_1);
                    });
                    return [4 /*yield*/, base64Promise];
                case 2:
                    photoBase64 = _a.sent();
                    declaredItemNames = ((selectedProtocol === null || selectedProtocol === void 0 ? void 0 : selectedProtocol.items) || []).map(function (i) { return "".concat(i.name, " (").concat(i.declaredQty || 1, " ").concat(i.unit || 'szt.', ")"); });
                    return [4 /*yield*/, fetch("/api/protocols/verify-residuals-photo", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                photoBase64: photoBase64,
                                mimeType: firstPhoto_1.type || 'image/jpeg',
                                residualNotes: (selectedProtocol === null || selectedProtocol === void 0 ? void 0 : selectedProtocol.residualNotes) || "",
                                declaredItems: declaredItemNames
                            })
                        })];
                case 3:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 4:
                    data_1 = _a.sent();
                    if (!res.ok)
                        throw new Error(data_1.error || "Błąd analizy zdjęcia");
                    setAiPhotoReport(data_1);
                    setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { aiInspectionReport: data_1 })); });
                    return [3 /*break*/, 7];
                case 5:
                    err_11 = _a.sent();
                    console.error("Błąd weryfikacji zdjęcia:", err_11);
                    alert("Błąd analizy zdjęcia: " + err_11.message);
                    return [3 /*break*/, 7];
                case 6:
                    setIsVerifyingPhoto(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Parsowanie zadeklarowanych pozostałości w Zwrocie Elektronicznym przez Gemini Flash ---
    var handleParseReturnResiduals = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, data, newCartItems_2, err_12;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!returnResidualNotes.trim())
                        return [2 /*return*/];
                    setIsParsingReturnResiduals(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/protocols/parse-residuals", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ text: returnResidualNotes })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    if (!res.ok)
                        throw new Error(data.error || "Błąd parsowania pozostałości");
                    if (!data.items || data.items.length === 0) {
                        alert("AI nie rozpoznało żadnych konkretnych pozycji w notatce.");
                        return [2 /*return*/];
                    }
                    newCartItems_2 = data.items.map(function (item, idx) { return ({
                        dbId: "temp-residual-".concat(Date.now(), "-").concat(idx),
                        isManual: true,
                        isResidual: true,
                        isPermanent: true,
                        isWaste: Boolean(item.isWaste),
                        name: item.name || "Pozostałość budowlana",
                        type: "BULK",
                        inventoryNumber: item.isWaste ? "ODPAD" : "RESZTKI",
                        unit: item.unit || "szt.",
                        maxQty: 999999,
                        returnQty: Number(item.quantity) || 1,
                        declaredStatus: item.isWaste ? "odpad_utylizacja" : "sprawne",
                        accessories: [],
                        isReturningMainItem: true
                    }); });
                    setReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), newCartItems_2, true); });
                    alert("AI pomy\u015Blnie rozpozna\u0142o i doda\u0142o ".concat(newCartItems_2.length, " pozycji pozosta\u0142o\u015Bci do koszyka zwrotu!"));
                    return [3 /*break*/, 6];
                case 4:
                    err_12 = _a.sent();
                    console.error("Błąd parsowania pozostałości zwrotu elektronicznego:", err_12);
                    alert("Błąd analizy AI: " + err_12.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingReturnResiduals(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Parsowanie zadeklarowanych pozostałości w Zwrocie Papierowym przez Gemini Flash ---
    var handleParsePaperResiduals = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, data, newCartItems_3, err_13;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!paperResidualNotes.trim())
                        return [2 /*return*/];
                    setIsParsingPaperResiduals(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/protocols/parse-residuals", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ text: paperResidualNotes })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    if (!res.ok)
                        throw new Error(data.error || "Błąd parsowania pozostałości");
                    if (!data.items || data.items.length === 0) {
                        alert("AI nie rozpoznało żadnych konkretnych pozycji w notatce.");
                        return [2 /*return*/];
                    }
                    newCartItems_3 = data.items.map(function (item, idx) { return ({
                        cartItemId: "paper-res-".concat(Date.now(), "-").concat(idx),
                        isManual: true,
                        isResidual: true,
                        isPermanent: true,
                        isWaste: Boolean(item.isWaste),
                        name: item.name || "Pozostałość budowlana",
                        type: "BULK",
                        inventoryNumber: item.isWaste ? "ODPAD" : "RESZTKI",
                        unit: item.unit || "szt.",
                        maxQty: 999999,
                        declaredQty: Number(item.quantity) || 1,
                        receivedQty: Number(item.quantity) || 1,
                        finalStatus: item.isWaste ? "odpad_utylizacja" : "sprawne",
                        notes: "[Pozosta\u0142o\u015Bci] ".concat(item.condition ? item.condition + ' ' : '').concat(item.isWaste ? '(Odpad do utylizacji)' : '').trim(),
                        isReturningMainItem: true
                    }); });
                    setPaperReturnCart(function (prev) { return __spreadArray(__spreadArray([], prev, true), newCartItems_3, true); });
                    alert("AI pomy\u015Blnie rozpozna\u0142o i doda\u0142o ".concat(newCartItems_3.length, " pozycji pozosta\u0142o\u015Bci do koszyka zwrotu!"));
                    return [3 /*break*/, 6];
                case 4:
                    err_13 = _a.sent();
                    console.error("Błąd parsowania pozostałości papierowych:", err_13);
                    alert("Błąd analizy AI: " + err_13.message);
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingPaperResiduals(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // --- NOWOŚĆ: Weryfikacja zdjęć w Zwrocie Papierowym przez Gemini Flash Multimodal ---
    var handleVerifyPaperPhotoWithAi = function () { return __awaiter(_this, void 0, void 0, function () {
        var firstPhoto_2, reader_2, base64Promise, photoBase64, declaredItemNames, res, data, err_14;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (returnPhotos.length === 0) {
                        alert("Najpierw wybierz co najmniej jedno zdjęcie do protokołu!");
                        return [2 /*return*/];
                    }
                    setIsVerifyingPaperPhoto(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    firstPhoto_2 = returnPhotos[0];
                    reader_2 = new FileReader();
                    base64Promise = new Promise(function (resolve, reject) {
                        reader_2.onload = function () { return resolve(reader_2.result); };
                        reader_2.onerror = reject;
                        reader_2.readAsDataURL(firstPhoto_2);
                    });
                    return [4 /*yield*/, base64Promise];
                case 2:
                    photoBase64 = _a.sent();
                    declaredItemNames = paperReturnCart.map(function (i) { return "".concat(i.name, " (").concat(i.receivedQty || i.declaredQty || 1, " ").concat(i.unit || 'szt.', ")"); });
                    return [4 /*yield*/, fetch("/api/protocols/verify-residuals-photo", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                photoBase64: photoBase64,
                                mimeType: firstPhoto_2.type || 'image/jpeg',
                                residualNotes: paperResidualNotes || "",
                                declaredItems: declaredItemNames
                            })
                        })];
                case 3:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 4:
                    data = _a.sent();
                    if (!res.ok)
                        throw new Error(data.error || "Błąd analizy zdjęcia");
                    setPaperAiPhotoReport(data);
                    return [3 /*break*/, 7];
                case 5:
                    err_14 = _a.sent();
                    console.error("Błąd weryfikacji zdjęcia w zwrocie papierowym:", err_14);
                    alert("Błąd analizy zdjęcia: " + err_14.message);
                    return [3 /*break*/, 7];
                case 6:
                    setIsVerifyingPaperPhoto(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handlePhotoSelect = function (e) {
        if (e.target.files)
            setReturnPhotos(function (prev) { return __spreadArray(__spreadArray([], prev, true), Array.from(e.target.files), true); });
    };
    var removePhoto = function (index) { return setReturnPhotos(function (prev) { return prev.filter(function (_, i) { return i !== index; }); }); };
    var inventoryOnSelectedProtocolSite = inventory.filter(function (i) {
        return selectedProtocol && i.allocations && i.allocations[selectedProtocol.sourceId] > 0 && !selectedProtocol.items.some(function (pi) { return pi.inventoryId === i.id; });
    });
    var filteredAcceptAddInventory = inventoryOnSelectedProtocolSite.filter(function (item) {
        if (acceptSiteTab === "UNIQUE")
            return item.type === "UNIQUE";
        if (acceptSiteTab === "BULK")
            return item.type === "BULK" && item.subType !== "MANUAL" && item.category !== "Zaległości osprzętu";
        if (acceptSiteTab === "OTHER") {
            var isLoose = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT" || (!item.subType && item.type === "BULK");
            return item.type === "BULK" && isLoose;
        }
        return true;
    });
    var addItemToAcceptProtocol = function (item) {
        var newItem = {
            inventoryId: item.id, name: item.name, type: item.type, inventoryNumber: item.inventoryNumber, unit: item.unit || "szt.",
            declaredQty: 0,
            declaredStatus: item.type === "UNIQUE" ? "sprawne" : null, accessories: []
        };
        setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { items: __spreadArray(__spreadArray([], prev.items, true), [newItem], false) })); });
        setAcceptInputs(function (prev) {
            var _a;
            return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = { receivedQty: 1, finalStatus: "sprawne", notes: "Dodano przez magazyn (Zapomniane)", createClaim: false, verifiedAccessories: {} }, _a)));
        });
        setIsAddFromSiteOpen(false);
    };
    var openAddManualToAccept = function () { resetManualFields(); setIsAddManualToAcceptOpen(true); };
    var confirmAddManualToAccept = function () {
        if (!manualName.trim() || !manualQty || Number(manualQty) <= 0)
            return alert("Podaj prawidłową nazwę oraz ilość większą od 0!");
        var tempId = "temp-".concat(Date.now());
        var newItem = {
            inventoryId: tempId, isNewManual: true, isManual: true, isPermanent: manualIsPermanent, name: manualName.trim(), type: "BULK", unit: manualUnit,
            declaredQty: 0, declaredStatus: null, accessories: [],
            category: manualCategory,
            subcategory: manualSubcategory,
            location: manualLocation,
            storageLocation: manualLocation
        };
        setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { items: __spreadArray(__spreadArray([], prev.items, true), [newItem], false) })); });
        setAcceptInputs(function (prev) {
            var _a;
            return (__assign(__assign({}, prev), (_a = {}, _a[tempId] = { receivedQty: Number(manualQty), finalStatus: "sprawne", notes: "Wpis ręczny (Dopisane przez magazyn)", createClaim: false, verifiedAccessories: {} }, _a)));
        });
        setIsAddManualToAcceptOpen(false);
        resetManualFields();
    };
    var removeItemFromAcceptProtocol = function (inventoryIdToRemove) {
        setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { items: prev.items.filter(function (item) { return item.inventoryId !== inventoryIdToRemove; }) })); });
    };
    var handleAcceptSubmit = function () {
        var args_1 = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            args_1[_i] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([], args_1, true), void 0, function (skipInvestigationCheckParam, skipDuplicateCheckParam) {
            var skipInvestigationCheck, skipDuplicateCheck, itemNeedingInvestigation, residualsToCheck, existingResiduals, suggestions, _loop_12, _a, residualsToCheck_2, ri, defaultDecisions, _loop_13, _b, suggestions_2, s, resolvedLastOpDates, acceptDate, _loop_14, _c, _d, item, err_15, conflictingItems, _e, _f, item, lastOp, proceed, photoURLs_2, storage_3, i, file, fileRef, url, finalAcceptedItems_1, ghostItems, violations, error_11;
            var _this = this;
            var _g, _h, _j, _k, _l;
            if (skipInvestigationCheckParam === void 0) { skipInvestigationCheckParam = false; }
            if (skipDuplicateCheckParam === void 0) { skipDuplicateCheckParam = false; }
            return __generator(this, function (_m) {
                switch (_m.label) {
                    case 0:
                        skipInvestigationCheck = typeof skipInvestigationCheckParam === "boolean" ? skipInvestigationCheckParam : false;
                        skipDuplicateCheck = typeof skipDuplicateCheckParam === "boolean" ? skipDuplicateCheckParam : false;
                        if (!selectedProtocol)
                            return [2 /*return*/];
                        if (!investigationDone && !skipInvestigationCheck) {
                            itemNeedingInvestigation = selectedProtocol.items.find(function (item) {
                                var input = acceptInputs[item.inventoryId];
                                return item.type === "UNIQUE" && (input === null || input === void 0 ? void 0 : input.finalStatus) === "uszkodzone" && (input === null || input === void 0 ? void 0 : input.createClaim);
                            });
                            if (itemNeedingInvestigation) {
                                setInvestigationData({
                                    inventoryId: itemNeedingInvestigation.inventoryId,
                                    inventoryName: itemNeedingInvestigation.name,
                                    inventoryNumber: itemNeedingInvestigation.inventoryNumber || "",
                                    siteName: selectedProtocol.sourceName,
                                    warehouseNotes: ((_g = acceptInputs[itemNeedingInvestigation.inventoryId]) === null || _g === void 0 ? void 0 : _g.notes) || "",
                                    declaredStatus: ((_h = acceptInputs[itemNeedingInvestigation.inventoryId]) === null || _h === void 0 ? void 0 : _h.finalStatus) || "uszkodzone",
                                });
                                return [2 /*return*/];
                            }
                        }
                        setIsSubmitting(true);
                        // Sprawdzenie duplikatów i kategoryzacja pozostałości przed zapisem
                        if (!isDuplicateCheckModalOpen && !skipDuplicateCheck) {
                            residualsToCheck = selectedProtocol.items.filter(function (item) { return item.isResidual || item.inventoryNumber === "RESZTKI"; });
                            existingResiduals = inventory.filter(function (i) {
                                return i.category === 'Pozostałości budowlane' || i.inventoryNumber === 'RESZTKI' || i.isResidual;
                            });
                            suggestions = [];
                            _loop_12 = function (ri) {
                                var input = acceptInputs[ri.inventoryId];
                                if (!input || input.finalStatus === 'odpad_utylizacja')
                                    return "continue";
                                var cleanNew = normalizeString(ri.name);
                                var newWords = cleanNew.split(/\s+/).filter(function (w) { return w.length >= 3; });
                                var cleanNewCat = normalizeString(ri.category || "");
                                var cleanNewSub = normalizeString(ri.subcategory || "");
                                var matches = existingResiduals.filter(function (ex) {
                                    var cleanEx = normalizeString(ex.name);
                                    var exWords = cleanEx.split(/\s+/).filter(function (w) { return w.length >= 3; });
                                    var cleanExCat = normalizeString(ex.category || "");
                                    var cleanExSub = normalizeString(ex.subcategory || "");
                                    // 1. Dokładne lub zawierające dopasowanie nazwy
                                    if (cleanEx === cleanNew)
                                        return true;
                                    if (cleanNew.length >= 4 && cleanEx.includes(cleanNew))
                                        return true;
                                    if (cleanEx.length >= 4 && cleanNew.includes(cleanEx))
                                        return true;
                                    // 2. Wspólne słowa lub rdzenie słów w języku polskim (np. "kleju" vs "klej", "bloczków" vs "bloczek")
                                    var hasCommonStem = newWords.some(function (nw) {
                                        return exWords.some(function (ew) { return matchesStem(nw, ew); });
                                    });
                                    if (hasCommonStem)
                                        return true;
                                    // 3. Dopasowanie po podkategorii (np. "Klej do wełny" lub "Bloczek gazobeton")
                                    if (cleanNewSub && cleanExSub && cleanNewSub.length >= 3 && cleanNewSub === cleanExSub)
                                        return true;
                                    if (cleanNewSub && cleanNewSub.length >= 4 && (cleanEx.includes(cleanNewSub) || cleanExSub.includes(cleanNewSub)))
                                        return true;
                                    if (cleanExSub && cleanExSub.length >= 4 && (cleanNew.includes(cleanExSub) || cleanNewSub.includes(cleanExSub)))
                                        return true;
                                    // 4. Ta sama kategoria główna (np. obie pozycje w "Kleje i Zaprawy" lub "Pustaki, Bloczki i Cegły")
                                    if (cleanNewCat && cleanExCat && cleanNewCat === cleanExCat && cleanNewCat !== "pozostalosci budowlane") {
                                        return true;
                                    }
                                    return false;
                                });
                                // Zawsze dodajemy do weryfikacji i kategoryzacji magazynowej
                                // Szukamy domyślnej strefy składowania pasującej do kategorii lub z notatki AI
                                var matchedCatName = ri.category || "";
                                var locMatch = warehouseStorageLocations.find(function (l) {
                                    var _a;
                                    return (ri.storageLocation && ((_a = l.name) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === ri.storageLocation.toLowerCase()) ||
                                        (Array.isArray(l.categories) && l.categories.some(function (cId) { return matchedCatName.toLowerCase().includes(cId.toLowerCase()); }));
                                }) || warehouseStorageLocations[0];
                                var calcJpp = typeof ri.estimatedJpp === 'number'
                                    ? ri.estimatedJpp
                                    : (input.receivedQty ? Math.round(Number(input.receivedQty) * 0.05 * 100) / 100 : 0.05);
                                suggestions.push({
                                    cartId: ri.inventoryId,
                                    name: ri.name,
                                    receivedQty: input.receivedQty,
                                    unit: ri.unit || 'szt.',
                                    matches: matches,
                                    category: ri.category || "",
                                    subcategory: ri.subcategory || "",
                                    storageLocationId: (locMatch === null || locMatch === void 0 ? void 0 : locMatch.id) || "",
                                    suggestedJpp: calcJpp
                                });
                            };
                            for (_a = 0, residualsToCheck_2 = residualsToCheck; _a < residualsToCheck_2.length; _a++) {
                                ri = residualsToCheck_2[_a];
                                _loop_12(ri);
                            }
                            if (suggestions.length > 0) {
                                setIsSubmitting(false);
                                defaultDecisions = {};
                                _loop_13 = function (s) {
                                    if (s.matches.length > 0) {
                                        defaultDecisions[s.cartId] = {
                                            action: 'merge',
                                            targetId: s.matches[0].id,
                                            category: s.matches[0].category || "Pozostałości budowlane",
                                            subcategory: s.matches[0].subcategory || "",
                                            storageLocationId: s.storageLocationId || ((_j = warehouseStorageLocations[0]) === null || _j === void 0 ? void 0 : _j.id) || "",
                                            jppDelta: s.suggestedJpp || 0,
                                            applyJpp: true
                                        };
                                    }
                                    else {
                                        var matchedCat = categoriesList.find(function (c) {
                                            var cName = c.name.toLowerCase();
                                            var sName = s.name.toLowerCase();
                                            return sName.includes(cName) || c.subcategories.some(function (sub) { return sName.includes(sub.toLowerCase()); });
                                        }) || categoriesList[0];
                                        defaultDecisions[s.cartId] = {
                                            action: 'new',
                                            category: s.category || (matchedCat === null || matchedCat === void 0 ? void 0 : matchedCat.name) || "Kleje i Zaprawy",
                                            subcategory: s.subcategory || (matchedCat === null || matchedCat === void 0 ? void 0 : matchedCat.subcategories[0]) || "",
                                            storageLocationId: s.storageLocationId || ((_k = warehouseStorageLocations[0]) === null || _k === void 0 ? void 0 : _k.id) || "",
                                            jppDelta: s.suggestedJpp || 0,
                                            applyJpp: true
                                        };
                                    }
                                };
                                for (_b = 0, suggestions_2 = suggestions; _b < suggestions_2.length; _b++) {
                                    s = suggestions_2[_b];
                                    _loop_13(s);
                                }
                                setResidualDuplicateSuggestions(suggestions);
                                setResidualDuplicateDecisions(defaultDecisions);
                                setPendingSubmitContext('accept');
                                setIsDuplicateCheckModalOpen(true);
                                return [2 /*return*/];
                            }
                        }
                        resolvedLastOpDates = {};
                        acceptDate = acceptReturnDocDate;
                        _m.label = 1;
                    case 1:
                        _m.trys.push([1, 6, , 7]);
                        _loop_14 = function (item) {
                            var localItem, lastOp, historyRef, q, snap, lastDoc;
                            return __generator(this, function (_o) {
                                switch (_o.label) {
                                    case 0:
                                        if (item.isNewManual || item.type !== "UNIQUE" || !item.inventoryId)
                                            return [2 /*return*/, "continue"];
                                        localItem = inventory.find(function (i) { return i.id === item.inventoryId; });
                                        lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                        if (!!lastOp) return [3 /*break*/, 2];
                                        historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history"));
                                        q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(1));
                                        return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                    case 1:
                                        snap = _o.sent();
                                        if (!snap.empty) {
                                            lastDoc = snap.docs[0].data();
                                            lastOp = lastDoc.documentDate || ((_l = lastDoc.date) === null || _l === void 0 ? void 0 : _l.split('T')[0]) || "";
                                        }
                                        else {
                                            lastOp = "";
                                        }
                                        _o.label = 2;
                                    case 2:
                                        resolvedLastOpDates[item.inventoryId] = lastOp;
                                        return [2 /*return*/];
                                }
                            });
                        };
                        _c = 0, _d = selectedProtocol.items;
                        _m.label = 2;
                    case 2:
                        if (!(_c < _d.length)) return [3 /*break*/, 5];
                        item = _d[_c];
                        return [5 /*yield**/, _loop_14(item)];
                    case 3:
                        _m.sent();
                        _m.label = 4;
                    case 4:
                        _c++;
                        return [3 /*break*/, 2];
                    case 5: return [3 /*break*/, 7];
                    case 6:
                        err_15 = _m.sent();
                        console.error("Błąd badania chronologii dla akceptacji zwrotu:", err_15);
                        return [3 /*break*/, 7];
                    case 7:
                        conflictingItems = [];
                        for (_e = 0, _f = selectedProtocol.items; _e < _f.length; _e++) {
                            item = _f[_e];
                            if (item.isNewManual || item.type !== "UNIQUE" || !item.inventoryId)
                                continue;
                            lastOp = resolvedLastOpDates[item.inventoryId];
                            if (lastOp && acceptDate < lastOp) {
                                conflictingItems.push("- ".concat(item.name, " (nr Mag: ").concat(item.inventoryNumber || 'brak', "): posiada nowszy ruch z dnia ").concat(lastOp));
                            }
                        }
                        if (conflictingItems.length > 0) {
                            proceed = window.confirm("\u26A0\uFE0F OSTRZE\u017BENIE: ZWROT WSTECZNY DLA AKTYWNEGO SPRZ\u0118TU!\n\n" +
                                "System wykry\u0142, \u017Ce wprowadzana fizyczna data zwrotu (".concat(acceptDate, ") jest starsza ni\u017C nowsze operacje na tym sprz\u0119cie w bazie:\n\n") +
                                conflictingItems.join("\n") +
                                "\n\nSprz\u0119t ten zosta\u0142 ju\u017C wydany na kolejn\u0105 budow\u0119. Je\u015Bli klikniesz [ OK ], zwrot zostanie zarejestrowany jako wpis wsteczny w historii, ale system NIE \u015ACI\u0104GNIE tego sprz\u0119tu z obecnej budowy.\n\n" +
                                "Czy chcesz kontynuowa\u0107 akceptacj\u0119?");
                            if (!proceed) {
                                setIsSubmitting(false);
                                return [2 /*return*/];
                            }
                        }
                        _m.label = 8;
                    case 8:
                        _m.trys.push([8, 21, 22, 23]);
                        photoURLs_2 = [];
                        if (!(returnPhotos.length > 0)) return [3 /*break*/, 13];
                        storage_3 = (0, storage_1.getStorage)();
                        i = 0;
                        _m.label = 9;
                    case 9:
                        if (!(i < returnPhotos.length)) return [3 /*break*/, 13];
                        file = returnPhotos[i];
                        fileRef = (0, storage_1.ref)(storage_3, "protocols/".concat(selectedProtocol.protocolId, "/").concat(Date.now(), "_").concat(file.name));
                        return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, file)];
                    case 10:
                        _m.sent();
                        return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                    case 11:
                        url = _m.sent();
                        photoURLs_2.push(url);
                        _m.label = 12;
                    case 12:
                        i++;
                        return [3 /*break*/, 9];
                    case 13:
                        finalAcceptedItems_1 = [];
                        return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                                var protocolRef, protocolDoc, itemDocs, _i, _a, item, itemRef, itemDoc, updatedItemsForProtocol, _loop_15, _b, _c, item;
                                return __generator(this, function (_d) {
                                    switch (_d.label) {
                                        case 0:
                                            protocolRef = (0, firestore_1.doc)(config_1.db, "protocols", selectedProtocol.dbId);
                                            return [4 /*yield*/, transaction.get(protocolRef)];
                                        case 1:
                                            protocolDoc = _d.sent();
                                            if (!protocolDoc.exists() || protocolDoc.data().status !== "OCZEKUJACY") {
                                                throw "Ten protokół został już przetworzony lub nie istnieje.";
                                            }
                                            itemDocs = {};
                                            _i = 0, _a = selectedProtocol.items;
                                            _d.label = 2;
                                        case 2:
                                            if (!(_i < _a.length)) return [3 /*break*/, 5];
                                            item = _a[_i];
                                            if (!item.inventoryId || item.isNewManual || item.isGhostItem)
                                                return [3 /*break*/, 4];
                                            itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.inventoryId);
                                            return [4 /*yield*/, transaction.get(itemRef)];
                                        case 3:
                                            itemDoc = _d.sent();
                                            itemDocs[item.inventoryId] = { ref: itemRef, doc: itemDoc };
                                            _d.label = 4;
                                        case 4:
                                            _i++;
                                            return [3 /*break*/, 2];
                                        case 5:
                                            updatedItemsForProtocol = [];
                                            _loop_15 = function (item) {
                                                var workerInput, decision, existingRef, existingDoc, existingData, newQty, historyRef_2, chosenCategory, chosenSubcategory, newDocRef, historyRef, newDocRef, resolvedCat, _e, itemRef, itemDoc, itemData, missingAccessoriesNote, finalizedAccessories, missing, idx, acc, isVerifiedReturning, _f, missing_2, mAcc, debtRef, isDebt, isTempManual, currentAllocations, currentSiteQty, newSiteQty_2, remainingAllSites, newAvailable, _g, _h, debt, debtRef, lastOpDate, isNewerOrEqual, manualDebtsNote_1, historyRef, historyRef, manualDebtsNote;
                                                var _j, _k, _l, _m, _o;
                                                return __generator(this, function (_p) {
                                                    switch (_p.label) {
                                                        case 0:
                                                            workerInput = acceptInputs[item.inventoryId];
                                                            if (item.isGhostItem) {
                                                                updatedItemsForProtocol.push(__assign(__assign({}, item), { receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: workerInput.notes, accessories: [] }));
                                                                return [2 /*return*/, "continue"];
                                                            }
                                                            if (!item.isNewManual) return [3 /*break*/, 5];
                                                            if (!(item.isResidual && workerInput.finalStatus !== "odpad_utylizacja")) return [3 /*break*/, 3];
                                                            decision = residualDuplicateDecisions[item.inventoryId];
                                                            if (!((decision === null || decision === void 0 ? void 0 : decision.action) === 'merge' && decision.targetId)) return [3 /*break*/, 2];
                                                            existingRef = (0, firestore_1.doc)(config_1.db, 'inventory', decision.targetId);
                                                            return [4 /*yield*/, transaction.get(existingRef)];
                                                        case 1:
                                                            existingDoc = _p.sent();
                                                            if (existingDoc.exists()) {
                                                                existingData = existingDoc.data();
                                                                newQty = (existingData.availableQuantity || 0) + (workerInput.receivedQty || 0);
                                                                transaction.update(existingRef, {
                                                                    availableQuantity: newQty,
                                                                    totalQuantity: Math.max(existingData.totalQuantity || 0, newQty)
                                                                });
                                                                historyRef_2 = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(decision.targetId, "/history")));
                                                                transaction.set(historyRef_2, cleanFirestorePayload({
                                                                    date: new Date().toISOString(),
                                                                    documentDate: acceptDate,
                                                                    type: "ZWROT Z BUDOWY (SCALENIE)",
                                                                    siteName: selectedProtocol.sourceName,
                                                                    quantity: workerInput.receivedQty,
                                                                    unit: item.unit || "szt.",
                                                                    protocolId: selectedProtocol.protocolId,
                                                                    residualNotes: selectedProtocol.residualNotes || workerInput.notes || "",
                                                                    description: "Przyj\u0119to i scalono ".concat(workerInput.receivedQty, " ").concat(item.unit || "szt.", " z budowy: ").concat(selectedProtocol.sourceName, ". Protok\u00F3\u0142: ").concat(selectedProtocol.protocolId, ".").concat(workerInput.notes ? ' Uwagi: ' + workerInput.notes : ''),
                                                                    status: workerInput.finalStatus || "sprawne",
                                                                    user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                                }));
                                                                updatedItemsForProtocol.push(__assign(__assign({}, item), { inventoryId: decision.targetId, isMergedResidual: true, isPermanent: true, isResidual: true, isWaste: false, receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: (workerInput.notes || '') + ' [scalono z istniejącym]', accessories: [] }));
                                                                return [2 /*return*/, "continue"];
                                                            }
                                                            _p.label = 2;
                                                        case 2:
                                                            chosenCategory = (decision === null || decision === void 0 ? void 0 : decision.category) || item.category || "Pozostałości budowlane";
                                                            chosenSubcategory = (decision === null || decision === void 0 ? void 0 : decision.subcategory) || item.subcategory || "";
                                                            newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                            transaction.set(newDocRef, cleanFirestorePayload({
                                                                name: item.name,
                                                                type: "BULK",
                                                                subType: "MANUAL",
                                                                inventoryNumber: "RESZTKI",
                                                                category: chosenCategory,
                                                                subcategory: chosenSubcategory,
                                                                unit: item.unit || "szt.",
                                                                availableQuantity: workerInput.receivedQty,
                                                                totalQuantity: workerInput.receivedQty,
                                                                status: "sprawne",
                                                                allocations: {},
                                                                createdAt: new Date().toISOString(),
                                                                isPermanent: true,
                                                                isResidual: true
                                                            }));
                                                            historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(newDocRef.id, "/history")));
                                                            transaction.set(historyRef, cleanFirestorePayload({
                                                                date: new Date().toISOString(),
                                                                documentDate: acceptDate,
                                                                type: "ZWROT Z BUDOWY",
                                                                siteName: selectedProtocol.sourceName,
                                                                quantity: workerInput.receivedQty,
                                                                unit: item.unit || "szt.",
                                                                protocolId: selectedProtocol.protocolId,
                                                                residualNotes: selectedProtocol.residualNotes || workerInput.notes || "",
                                                                description: "Przyj\u0119to ".concat(workerInput.receivedQty, " ").concat(item.unit || "szt.", " z budowy: ").concat(selectedProtocol.sourceName, " do kategorii \"").concat(chosenCategory).concat(chosenSubcategory ? ' / ' + chosenSubcategory : '', "\". Protok\u00F3\u0142: ").concat(selectedProtocol.protocolId, ".").concat(workerInput.notes ? ' Uwagi: ' + workerInput.notes : ''),
                                                                status: workerInput.finalStatus || "sprawne",
                                                                user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                            }));
                                                            updatedItemsForProtocol.push(__assign(__assign({}, item), { inventoryId: newDocRef.id, category: chosenCategory, subcategory: chosenSubcategory, isPermanent: true, isResidual: true, isWaste: false, receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: workerInput.notes, accessories: [] }));
                                                            return [3 /*break*/, 4];
                                                        case 3:
                                                            if (item.isResidual && workerInput.finalStatus === "odpad_utylizacja") {
                                                                updatedItemsForProtocol.push(__assign(__assign({}, item), { isResidual: true, isWaste: true, receivedQty: workerInput.receivedQty, finalStatus: "odpad_utylizacja", warehouseNotes: workerInput.notes || "Odpad budowlany do utylizacji", accessories: [] }));
                                                            }
                                                            else if (item.isPermanent) {
                                                                newDocRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                                resolvedCat = item.category || "Drobnica i materiały";
                                                                transaction.set(newDocRef, cleanFirestorePayload({
                                                                    name: item.name,
                                                                    type: "BULK",
                                                                    subType: "MANUAL",
                                                                    inventoryNumber: "RĘCZNY ZWROT",
                                                                    category: resolvedCat,
                                                                    subcategory: item.subcategory || "",
                                                                    currentLocation: item.storageLocation || item.location || "",
                                                                    isResidual: !!item.category && item.category !== "Drobnica i materiały",
                                                                    unit: item.unit || "szt.",
                                                                    availableQuantity: workerInput.receivedQty,
                                                                    totalQuantity: workerInput.receivedQty,
                                                                    status: "sprawne",
                                                                    allocations: {},
                                                                    createdAt: new Date().toISOString(),
                                                                    isPermanent: true
                                                                }));
                                                                updatedItemsForProtocol.push(__assign(__assign({}, item), { inventoryId: newDocRef.id, receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: workerInput.notes, accessories: [] }));
                                                            }
                                                            else {
                                                                updatedItemsForProtocol.push(__assign(__assign({}, item), { receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: workerInput.notes, accessories: [] }));
                                                            }
                                                            _p.label = 4;
                                                        case 4: return [2 /*return*/, "continue"];
                                                        case 5:
                                                            if (!item.inventoryId)
                                                                return [2 /*return*/, "continue"];
                                                            _e = itemDocs[item.inventoryId], itemRef = _e.ref, itemDoc = _e.doc;
                                                            if (!itemDoc.exists())
                                                                return [2 /*return*/, "continue"];
                                                            itemData = itemDoc.data();
                                                            missingAccessoriesNote = "";
                                                            finalizedAccessories = [];
                                                            if (item.accessories && item.accessories.length > 0) {
                                                                missing = [];
                                                                for (idx = 0; idx < item.accessories.length; idx++) {
                                                                    acc = item.accessories[idx];
                                                                    isVerifiedReturning = workerInput.verifiedAccessories[idx];
                                                                    finalizedAccessories.push(__assign(__assign({}, acc), { verifiedReturning: isVerifiedReturning }));
                                                                    if (!isVerifiedReturning)
                                                                        missing.push(acc);
                                                                }
                                                                if (missing.length > 0) {
                                                                    missingAccessoriesNote = " | ZALEG\u0141O\u015ACI OSPRZ\u0118TU: ".concat(missing.map(function (a) { return a.name; }).join(", "));
                                                                    for (_f = 0, missing_2 = missing; _f < missing_2.length; _f++) {
                                                                        mAcc = missing_2[_f];
                                                                        debtRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                                        transaction.set(debtRef, {
                                                                            name: "[Zaleg\u0142y osprz\u0119t] ".concat(mAcc.name, " (od: ").concat(item.name, " ").concat(item.inventoryNumber ? 'nr ' + item.inventoryNumber : '', ")"),
                                                                            type: "BULK",
                                                                            subType: "MANUAL",
                                                                            inventoryNumber: "OSPRZĘT",
                                                                            category: "Zaległości osprzętu",
                                                                            subcategory: item.type === "UNIQUE" ? "Osprzęt narzędzi" : "Osprzęt rusztowań",
                                                                            unit: "szt.",
                                                                            availableQuantity: 0,
                                                                            totalQuantity: mAcc.quantity || 1,
                                                                            status: "sprawne",
                                                                            allocations: (_j = {}, _j[selectedProtocol.sourceId] = mAcc.quantity || 1, _j),
                                                                            createdAt: new Date().toISOString()
                                                                        });
                                                                    }
                                                                }
                                                            }
                                                            if (itemData.type === "BULK") {
                                                                isDebt = itemData.category === "Zaległości osprzętu" || (itemData.name && itemData.name.startsWith("[Zaległy osprzęt]"));
                                                                isTempManual = itemData.isTemporary || itemData.category === "Wpis ręczny jednorazowy";
                                                                currentAllocations = itemData.allocations || {};
                                                                currentSiteQty = currentAllocations[selectedProtocol.sourceId] || 0;
                                                                newSiteQty_2 = Math.max(0, currentSiteQty - workerInput.receivedQty);
                                                                if (isDebt || isTempManual) {
                                                                    remainingAllSites = Object.entries(currentAllocations).reduce(function (sum, _a) {
                                                                        var sId = _a[0], qty = _a[1];
                                                                        return sId === selectedProtocol.sourceId ? sum + newSiteQty_2 : sum + (Number(qty) || 0);
                                                                    }, 0);
                                                                    if (remainingAllSites <= 0) {
                                                                        transaction.delete(itemRef);
                                                                    }
                                                                    else {
                                                                        transaction.update(itemRef, (_k = {},
                                                                            _k["allocations.".concat(selectedProtocol.sourceId)] = newSiteQty_2,
                                                                            _k.totalQuantity = remainingAllSites,
                                                                            _k.availableQuantity = 0,
                                                                            _k));
                                                                    }
                                                                }
                                                                else {
                                                                    newAvailable = itemData.availableQuantity + workerInput.receivedQty;
                                                                    transaction.update(itemRef, (_l = {},
                                                                        _l["allocations.".concat(selectedProtocol.sourceId)] = newSiteQty_2,
                                                                        _l.availableQuantity = newAvailable,
                                                                        _l));
                                                                }
                                                            }
                                                            else if (itemData.type === "UNIQUE") {
                                                                // Generowanie długu dla manualnie zgłoszonych braków osprzętu przy akceptacji
                                                                if (workerInput.manualDebts && workerInput.manualDebts.length > 0) {
                                                                    for (_g = 0, _h = workerInput.manualDebts; _g < _h.length; _g++) {
                                                                        debt = _h[_g];
                                                                        debtRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                                                                        transaction.set(debtRef, {
                                                                            name: "[Zaleg\u0142y osprz\u0119t] ".concat(debt.name, " (od: ").concat(item.name, " ").concat(item.inventoryNumber ? 'nr ' + item.inventoryNumber : '', ")"),
                                                                            type: "BULK",
                                                                            subType: "MANUAL",
                                                                            inventoryNumber: "OSPRZĘT",
                                                                            category: "Zaległości osprzętu",
                                                                            subcategory: item.type === "UNIQUE" ? "Osprzęt narzędzi" : "Osprzęt rusztowań",
                                                                            unit: "szt.",
                                                                            availableQuantity: 0,
                                                                            totalQuantity: debt.quantity,
                                                                            status: "sprawne",
                                                                            allocations: (_m = {}, _m[selectedProtocol.sourceId] = debt.quantity, _m),
                                                                            createdAt: new Date().toISOString()
                                                                        });
                                                                    }
                                                                }
                                                                lastOpDate = itemData.lastOperationDate || resolvedLastOpDates[item.inventoryId] || "";
                                                                isNewerOrEqual = !lastOpDate || (acceptDate >= lastOpDate);
                                                                manualDebtsNote_1 = workerInput.manualDebts && workerInput.manualDebts.length > 0
                                                                    ? " | MANUALNE BRAKI OSPRZ\u0118TU: ".concat(workerInput.manualDebts.map(function (d) { return "".concat(d.name, " (").concat(d.quantity, " szt.)"); }).join(", "))
                                                                    : "";
                                                                if (isNewerOrEqual) {
                                                                    transaction.update(itemRef, (_o = {
                                                                            currentLocation: "MAGAZYN",
                                                                            status: workerInput.finalStatus,
                                                                            availableQuantity: 1
                                                                        },
                                                                        _o["allocations.".concat(selectedProtocol.sourceId)] = 0,
                                                                        _o.lastOperationDate = acceptDate,
                                                                        _o));
                                                                    historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history")));
                                                                    transaction.set(historyRef, {
                                                                        date: new Date().toISOString(),
                                                                        documentDate: acceptDate,
                                                                        type: "ZWROT",
                                                                        description: "Zwr\u00F3cono z: ".concat(selectedProtocol.sourceName, ". Zg\u0142oszono stan: ").concat(item.declaredStatus, ", przyj\u0119to jako: ").concat(workerInput.finalStatus, ". Uwagi: ").concat(workerInput.notes).concat(missingAccessoriesNote).concat(manualDebtsNote_1).concat(workerInput.createClaim ? ' [Zgłoszono do Centrum Likwidacji Szkód]' : ''),
                                                                        status: workerInput.finalStatus,
                                                                        user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                                    });
                                                                }
                                                                else {
                                                                    // Samouzdrawianie danych przy akceptacji: starsza operacja wsteczna nie zmienia stanu aktywnego
                                                                    transaction.update(itemRef, {
                                                                        lastOperationDate: lastOpDate
                                                                    });
                                                                    historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history")));
                                                                    transaction.set(historyRef, {
                                                                        date: new Date().toISOString(),
                                                                        documentDate: acceptDate,
                                                                        type: "ZWROT",
                                                                        description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Zwr\u00F3cono z: ".concat(selectedProtocol.sourceName, ". Przyj\u0119to jako: ").concat(workerInput.finalStatus, ". Uwagi: ").concat(workerInput.notes).concat(missingAccessoriesNote).concat(manualDebtsNote_1),
                                                                        status: workerInput.finalStatus,
                                                                        user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                                                    });
                                                                }
                                                            }
                                                            manualDebtsNote = workerInput.manualDebts && workerInput.manualDebts.length > 0
                                                                ? " | MANUALNE BRAKI OSPRZ\u0118TU: ".concat(workerInput.manualDebts.map(function (d) { return "".concat(d.name, " (").concat(d.quantity, " szt.)"); }).join(", "))
                                                                : "";
                                                            updatedItemsForProtocol.push(__assign(__assign({}, item), { receivedQty: workerInput.receivedQty, finalStatus: workerInput.finalStatus, warehouseNotes: workerInput.notes + missingAccessoriesNote + manualDebtsNote, 
                                                                // Łączymy zweryfikowany osprzęt systemowy z tym dodanym ręcznie jako braki
                                                                accessories: finalizedAccessories.concat(workerInput.manualDebts ? workerInput.manualDebts.map(function (d) { return ({ name: d.name, quantity: d.quantity, mustReturn: true, isReturning: false, verifiedReturning: false }); }) : []) }));
                                                            return [2 /*return*/];
                                                    }
                                                });
                                            };
                                            _b = 0, _c = selectedProtocol.items;
                                            _d.label = 6;
                                        case 6:
                                            if (!(_b < _c.length)) return [3 /*break*/, 9];
                                            item = _c[_b];
                                            return [5 /*yield**/, _loop_15(item)];
                                        case 7:
                                            _d.sent();
                                            _d.label = 8;
                                        case 8:
                                            _b++;
                                            return [3 /*break*/, 6];
                                        case 9:
                                            finalAcceptedItems_1 = updatedItemsForProtocol;
                                            transaction.update(protocolRef, cleanFirestorePayload(__assign(__assign(__assign({ status: "ZAAKCEPTOWANY", acceptedBy: (user === null || user === void 0 ? void 0 : user.uid) || null, acceptedByName: "".concat((user === null || user === void 0 ? void 0 : user.firstName) || '', " ").concat((user === null || user === void 0 ? void 0 : user.lastName) || '').trim() || (user === null || user === void 0 ? void 0 : user.email) || "Magazynier", acceptedAt: new Date().toISOString(), documentDate: acceptReturnDocDate, items: updatedItemsForProtocol }, (photoURLs_2.length > 0 && { photos: photoURLs_2 })), (selectedProtocol.residualNotes && { residualNotes: selectedProtocol.residualNotes })), (aiPhotoReport && { aiInspectionReport: aiPhotoReport }))));
                                            return [2 /*return*/];
                                    }
                                });
                            }); })];
                    case 14:
                        _m.sent();
                        ghostItems = selectedProtocol.items.filter(function (i) { return i.isGhostItem; });
                        if (!(ghostItems.length > 0)) return [3 /*break*/, 16];
                        return [4 /*yield*/, clearReturnedAccessoriesFromIssue(selectedProtocol.sourceId, ghostItems)];
                    case 15:
                        _m.sent();
                        _m.label = 16;
                    case 16: return [4 /*yield*/, clearReturnedAccessoriesAndDebts(selectedProtocol.sourceId, selectedProtocol.items)];
                    case 17:
                        _m.sent();
                        return [4 /*yield*/, clearReturnedWorkerPpe(selectedProtocol.items)];
                    case 18:
                        _m.sent();
                        // Wysyłka powiadomienia e-mail o naruszeniach reguł / odpadach PO AKCEPTACJI PRZEZ MAGAZYNIERA
                        try {
                            violations = finalAcceptedItems_1.filter(function (it) {
                                return it.rulesCompliant === false || it.isWaste || it.finalStatus === 'odpad_utylizacja' || (it.ruleNotes && it.rulesCompliant !== true);
                            });
                            if (violations.length > 0) {
                                fetch("/api/residual-violation-email", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        siteName: selectedProtocol.sourceName || "Budowa",
                                        driverName: selectedProtocol.driverName || selectedProtocol.createdByName || "Kierowca",
                                        documentDate: acceptReturnDocDate || new Date().toISOString().split("T")[0],
                                        voiceTranscription: selectedProtocol.voiceTranscription || undefined,
                                        violations: violations.map(function (v) {
                                            var _a, _b;
                                            return ({
                                                name: v.name,
                                                category: v.category,
                                                subcategory: v.subcategory,
                                                quantity: (_b = (_a = v.receivedQty) !== null && _a !== void 0 ? _a : v.declaredQty) !== null && _b !== void 0 ? _b : 1,
                                                unit: v.unit || "szt.",
                                                ruleNotes: v.ruleNotes || (v.finalStatus === 'odpad_utylizacja' ? "Oznaczono przez magazyniera jako odpad do utylizacji" : "Naruszenie reguł przyjęcia materiałów"),
                                                isWaste: Boolean(v.isWaste || v.finalStatus === 'odpad_utylizacja')
                                            });
                                        })
                                    })
                                }).catch(function (emailErr) {
                                    console.warn("Błąd wysyłki e-maila o naruszeniu reguł przy akceptacji:", emailErr);
                                });
                            }
                        }
                        catch (vErr) {
                            console.warn("Błąd weryfikacji naruszeń reguł do alertu:", vErr);
                        }
                        if (!(residualDuplicateDecisions && Object.keys(residualDuplicateDecisions).length > 0)) return [3 /*break*/, 20];
                        return [4 /*yield*/, applyStorageLocationJppUpdates(residualDuplicateDecisions)];
                    case 19:
                        _m.sent();
                        _m.label = 20;
                    case 20:
                        alert("Zwrot został pomyślnie przyjęty!");
                        setSelectedProtocol(null);
                        setInvestigationDone(false);
                        setReturnPhotos([]);
                        fetchPendingProtocols();
                        fetchData();
                        return [3 /*break*/, 23];
                    case 21:
                        error_11 = _m.sent();
                        alert("Błąd akceptacji: " + error_11);
                        return [3 /*break*/, 23];
                    case 22:
                        setIsSubmitting(false);
                        return [7 /*endfinally*/];
                    case 23: return [2 /*return*/];
                }
            });
        });
    };
    // OTWIERANIE MODALU ANULOWANIA (Dynamiczne uzdrawianie typów z bazy)
    var handleCancelProtocol = function (p) { return __awaiter(_this, void 0, void 0, function () {
        var pDate, resolvedItems, resolvedProtocol, histories, defaultDestinations, lastOpDates, _loop_16, _i, resolvedItems_2, item, error_12;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    pDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "");
                    setIsSubmitting(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 6, 7, 8]);
                    resolvedItems = p.items.map(function (item) {
                        var dbItem = inventory.find(function (inv) { return inv.id === item.inventoryId; });
                        return __assign(__assign({}, item), { type: dbItem ? dbItem.type : (item.type || "BULK") });
                    });
                    resolvedProtocol = __assign(__assign({}, p), { items: resolvedItems });
                    histories = {};
                    defaultDestinations = {};
                    lastOpDates = {};
                    _loop_16 = function (item) {
                        var localItem, lastOp, historyRef, q, snap, historyDocs, previousRecord, match_1, foundSite;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    if (item.isNewManual || item.type !== "UNIQUE" || !item.inventoryId)
                                        return [2 /*return*/, "continue"];
                                    localItem = inventory.find(function (i) { return i.id === item.inventoryId; });
                                    lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                    historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history"));
                                    q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(3));
                                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                case 1:
                                    snap = _c.sent();
                                    historyDocs = snap.docs.map(function (doc) { return doc.data(); });
                                    histories[item.inventoryId] = historyDocs;
                                    if (!lastOp) {
                                        lastOp = historyDocs.length > 0 ? (historyDocs[0].documentDate || ((_a = historyDocs[0].date) === null || _a === void 0 ? void 0 : _a.split('T')[0]) || "") : "";
                                    }
                                    lastOpDates[item.inventoryId] = lastOp;
                                    // 3. Inteligentne podpowiadanie lokalizacji docelowej przy wycofaniu Wydania
                                    if (resolvedProtocol.type === "WYDANIE") {
                                        previousRecord = historyDocs.find(function (h) { return h.documentDate < pDate || (h.documentDate === pDate && h.type !== "WYDANIE"); });
                                        if (previousRecord && previousRecord.description.includes("Pobrano z budowy")) {
                                            match_1 = previousRecord.description.match(/budowy (.*?) i wydano/);
                                            if (match_1 && match_1[1]) {
                                                foundSite = sites.find(function (s) { return s.name === match_1[1]; });
                                                defaultDestinations[item.inventoryId] = foundSite ? foundSite.id : "MAGAZYN";
                                            }
                                            else {
                                                defaultDestinations[item.inventoryId] = "MAGAZYN";
                                            }
                                        }
                                        else {
                                            defaultDestinations[item.inventoryId] = "MAGAZYN";
                                        }
                                    }
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, resolvedItems_2 = resolvedItems;
                    _b.label = 2;
                case 2:
                    if (!(_i < resolvedItems_2.length)) return [3 /*break*/, 5];
                    item = resolvedItems_2[_i];
                    return [5 /*yield**/, _loop_16(item)];
                case 3:
                    _b.sent();
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5:
                    setCancelItemHistories(histories);
                    setCancelItemDestinations(defaultDestinations);
                    setResolvedLastOpDates(lastOpDates);
                    setCancelProtocol(resolvedProtocol); // Zapisujemy protokół ze zweryfikowanymi typami!
                    setIsCancelModalOpen(true);
                    return [3 /*break*/, 8];
                case 6:
                    error_12 = _b.sent();
                    alert("Błąd podczas przygotowywania anulowania: " + error_12);
                    return [3 /*break*/, 8];
                case 7:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    // FAKTYCZNE WYKONANIE ANULOWANIA Z MODALU
    var confirmCancellation = function () { return __awaiter(_this, void 0, void 0, function () {
        var pDate, error_13;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!cancelProtocol)
                        return [2 /*return*/];
                    setIsSubmitting(true);
                    pDate = cancelProtocol.documentDate || (cancelProtocol.createdAt ? cancelProtocol.createdAt.split("T")[0] : "");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var protocolRef, itemDocs, _i, _a, item, itemRef, itemDoc, _loop_17, _b, _c, item, cancellationRef, cancellationId;
                            var _d;
                            return __generator(this, function (_e) {
                                switch (_e.label) {
                                    case 0:
                                        protocolRef = (0, firestore_1.doc)(config_1.db, "protocols", cancelProtocol.dbId);
                                        itemDocs = {};
                                        _i = 0, _a = cancelProtocol.items;
                                        _e.label = 1;
                                    case 1:
                                        if (!(_i < _a.length)) return [3 /*break*/, 4];
                                        item = _a[_i];
                                        if (!item.inventoryId || item.isNewManual)
                                            return [3 /*break*/, 3];
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.inventoryId);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 2:
                                        itemDoc = _e.sent();
                                        itemDocs[item.inventoryId] = { ref: itemRef, doc: itemDoc };
                                        _e.label = 3;
                                    case 3:
                                        _i++;
                                        return [3 /*break*/, 1];
                                    case 4:
                                        _loop_17 = function (item) {
                                            var _f, _g;
                                            if (item.isNewManual || !item.inventoryId)
                                                return "continue";
                                            var _h = itemDocs[item.inventoryId], itemRef = _h.ref, itemDoc = _h.doc;
                                            if (!itemDoc.exists())
                                                return "continue";
                                            var itemData = itemDoc.data();
                                            var qty = item.receivedQty !== undefined ? item.receivedQty : (item.quantity !== undefined ? item.quantity : 1);
                                            // --- LOGIKA DLA BULK (Bez zmian, po staremu, matematyka zdejmuje/dodaje ilości) ---
                                            if (itemData.type === "BULK") {
                                                if (cancelProtocol.type === "WYDANIE") {
                                                    var newAvailable = itemData.availableQuantity + qty;
                                                    var currentAllocations = itemData.allocations || {};
                                                    var newAllocations = __assign({}, currentAllocations);
                                                    var oldSiteQty = newAllocations[cancelProtocol.destinationId] || 0;
                                                    newAllocations[cancelProtocol.destinationId] = Math.max(0, oldSiteQty - qty);
                                                    transaction.update(itemRef, { availableQuantity: newAvailable, allocations: newAllocations });
                                                }
                                                else if (cancelProtocol.type === "ZWROT") {
                                                    var newAvailable = Math.max(0, itemData.availableQuantity - qty);
                                                    var currentAllocations = itemData.allocations || {};
                                                    var newAllocations = __assign({}, currentAllocations);
                                                    newAllocations[cancelProtocol.sourceId] = (newAllocations[cancelProtocol.sourceId] || 0) + qty;
                                                    transaction.update(itemRef, { availableQuantity: newAvailable, allocations: newAllocations });
                                                }
                                            }
                                            // --- LOGIKA DLA UNIQUE (Inteligentne wycofywanie z wyborem) ---
                                            else if (itemData.type === "UNIQUE") {
                                                var lastOpDate = itemData.lastOperationDate || resolvedLastOpDates[item.inventoryId] || "";
                                                var isNewerOrEqual = !lastOpDate || (pDate >= lastOpDate);
                                                var historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history")));
                                                if (isNewerOrEqual) {
                                                    // Ruch jest "świeży". Fizycznie zmieniamy stan (zgodnie z wyborem usera)
                                                    if (cancelProtocol.type === "WYDANIE") {
                                                        var selectedDestId_2 = cancelItemDestinations[item.inventoryId] || "MAGAZYN";
                                                        var isGoingToWarehouse = selectedDestId_2 === "MAGAZYN";
                                                        var destSiteName = isGoingToWarehouse ? "MAGAZYN" : ((_d = sites.find(function (s) { return s.id === selectedDestId_2; })) === null || _d === void 0 ? void 0 : _d.name) || "Nieznana";
                                                        transaction.update(itemRef, {
                                                            currentLocation: destSiteName,
                                                            availableQuantity: isGoingToWarehouse ? 1 : 0,
                                                            allocations: isGoingToWarehouse ? {} : (_f = {}, _f[selectedDestId_2] = 1, _f)
                                                        });
                                                        transaction.set(historyRef, {
                                                            date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                            description: "[Wycofano / Anulowano protok\u00F3\u0142] Anulowano wydanie na budow\u0119: ".concat(cancelProtocol.destinationName, ". Sprz\u0119t cofni\u0119to fizycznie na: ").concat(destSiteName)
                                                        });
                                                    }
                                                    else if (cancelProtocol.type === "ZWROT") {
                                                        transaction.update(itemRef, {
                                                            currentLocation: cancelProtocol.sourceName,
                                                            availableQuantity: 0,
                                                            allocations: (_g = {}, _g[cancelProtocol.sourceId] = 1, _g)
                                                        });
                                                        transaction.set(historyRef, {
                                                            date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                            description: "[Wycofano / Anulowano protok\u00F3\u0142] Anulowano zwrot z budowy. Sprz\u0119t przywr\u00F3cono fizycznie na budow\u0119: ".concat(cancelProtocol.sourceName)
                                                        });
                                                    }
                                                }
                                                else {
                                                    // Samouzdrawianie i ominięcie! Sprzęt ma już nowszą historię, nie dotykamy jego fizycznej lokalizacji.
                                                    transaction.update(itemRef, { lastOperationDate: lastOpDate }); // Tylko stabilizacja daty
                                                    transaction.set(historyRef, {
                                                        date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                        description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Anulowano protok\u00F3\u0142 ".concat(cancelProtocol.protocolId, " z dnia ").concat(pDate, ". Sprz\u0119t jest ju\u017C obj\u0119ty nowszymi operacjami.")
                                                    });
                                                }
                                            }
                                        };
                                        for (_b = 0, _c = cancelProtocol.items; _b < _c.length; _b++) {
                                            item = _c[_b];
                                            _loop_17(item);
                                        }
                                        cancellationRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                        cancellationId = "ANUL-".concat(cancelProtocol.protocolId);
                                        transaction.set(cancellationRef, {
                                            protocolId: cancellationId,
                                            parentProtocolId: cancelProtocol.protocolId,
                                            type: "ANULOWANIE",
                                            sourceId: cancelProtocol.sourceId || "MAGAZYN",
                                            sourceName: cancelProtocol.sourceName || "MAGAZYN",
                                            destinationId: cancelProtocol.destinationId || "MAGAZYN",
                                            destinationName: cancelProtocol.destinationName || "MAGAZYN",
                                            createdBy: user === null || user === void 0 ? void 0 : user.uid,
                                            createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            status: "ZAAKCEPTOWANY",
                                            createdAt: new Date().toISOString(),
                                            documentDate: pDate,
                                            items: [], // brak aktywnych pozycji
                                            cancelledItems: cancelProtocol.items.map(function (item) { return (__assign(__assign({}, item), { warehouseNotes: "[Anulowano w ramach wycofania protoko\u0142u ".concat(cancelProtocol.protocolId, "]") })); })
                                        });
                                        // Oznaczamy dokument pierwotny jako ANULOWANY
                                        transaction.update(protocolRef, {
                                            status: "ANULOWANY",
                                            cancelledAt: new Date().toISOString(),
                                            cancelledByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Protokół został pomyślnie anulowany! Zmiany zostały naniesione.");
                    setIsCancelModalOpen(false);
                    setCancelProtocol(null);
                    fetchHistoryProtocols();
                    fetchData();
                    return [3 /*break*/, 5];
                case 3:
                    error_13 = _a.sent();
                    alert("Błąd anulowania: " + error_13);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // FUNKCJA OTWIERAJĄCA MODAL KOREKTY (Dynamiczne rozpoznawanie typu z Katalogu)
    var openCorrectionModal = function (protocol) {
        setCorrectionParentProtocol(protocol);
        // Tworzymy kopię pozycji protokołu, weryfikując rzeczywisty typ (UNIQUE/BULK) bezpośrednio z Katalogu
        var itemsCopy = protocol.items.map(function (i) {
            var dbItem = inventory.find(function (inv) { return inv.id === i.inventoryId; });
            var resolvedType = dbItem ? dbItem.type : (i.type || "BULK");
            return {
                inventoryId: i.inventoryId,
                name: i.name,
                type: resolvedType, // Pobieramy aktualny typ bezpośrednio z bazy danych (zapobiega to błędom ze starych protokołów)
                inventoryNumber: i.inventoryNumber || "",
                unit: i.unit || "szt.",
                quantity: i.declaredQty !== undefined ? i.declaredQty : (i.quantity !== undefined ? i.quantity : 1),
                receivedQty: i.receivedQty !== undefined ? i.receivedQty : (i.declaredQty || 1),
                finalStatus: i.finalStatus || i.declaredStatus || "sprawne",
                warehouseNotes: i.warehouseNotes || "",
                action: "KEEP" // Domyślna akcja: Pozostaw pozycję na protokole
            };
        });
        setCorrectionCart(itemsCopy);
        setIsCorrectionModalOpen(true);
    };
    // FUNKCJA ZAPISU KOREKTY (ZABEZPIECZONA TRANSAKCJĄ I STRAŻNIKIEM CHRONOLOGII)
    var handleCorrectionSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var pDate, resolvedLastOpDates_1, _loop_18, _i, correctionCart_1, item, error_14;
        var _this = this;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    e.preventDefault();
                    if (!correctionParentProtocol)
                        return [2 /*return*/];
                    setIsCorrectionSubmitting(true);
                    pDate = correctionParentProtocol.documentDate || (correctionParentProtocol.createdAt ? correctionParentProtocol.createdAt.split("T")[0] : "");
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 7, 8, 9]);
                    resolvedLastOpDates_1 = {};
                    _loop_18 = function (item) {
                        var localItem, lastOp, historyRef, q, snap, lastDoc;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    if (item.type !== "UNIQUE" || !item.inventoryId)
                                        return [2 /*return*/, "continue"];
                                    localItem = inventory.find(function (i) { return i.id === item.inventoryId; });
                                    lastOp = (localItem === null || localItem === void 0 ? void 0 : localItem.lastOperationDate) || "";
                                    if (!!lastOp) return [3 /*break*/, 2];
                                    historyRef = (0, firestore_1.collection)(config_1.db, "inventory/".concat(item.inventoryId, "/history"));
                                    q = (0, firestore_1.query)(historyRef, (0, firestore_1.orderBy)("documentDate", "desc"), (0, firestore_1.limit)(1));
                                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                                case 1:
                                    snap = _c.sent();
                                    if (!snap.empty) {
                                        lastDoc = snap.docs[0].data();
                                        lastOp = lastDoc.documentDate || ((_a = lastDoc.date) === null || _a === void 0 ? void 0 : _a.split('T')[0]) || "";
                                    }
                                    else {
                                        lastOp = "";
                                    }
                                    _c.label = 2;
                                case 2:
                                    resolvedLastOpDates_1[item.inventoryId] = lastOp;
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, correctionCart_1 = correctionCart;
                    _b.label = 2;
                case 2:
                    if (!(_i < correctionCart_1.length)) return [3 /*break*/, 5];
                    item = correctionCart_1[_i];
                    return [5 /*yield**/, _loop_18(item)];
                case 3:
                    _b.sent();
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: 
                // 2. TRANSAKCJA KORYGOWANIA
                return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                        var parentRef, parentDoc, originalProtocol, itemDocs, _i, correctionCart_2, item, itemRef, itemDoc, updatedProtocolItems, cancelledProtocolItems, idx, correctedItem, originalItem, _a, itemRef, itemDoc, itemData, lastOpDate, isNewerOrEqual, historyRef, qty, currentAllocations, newAllocations, oldSiteQty, currentAllocations, newAllocations, oldQty, newQty, delta, newAvailable, currentAllocations, newAllocations, oldSiteQty, newAvailable, currentAllocations, newAllocations, oldSiteQty, hasIdChanged, lastOpDate, isNewerOrEqual, oldItemRef, oldItemDoc, oldItemData, oldLastOpDate, isOldNewerOrEqual, oldHistoryRef, newLocation, newAllocations, newHistoryRef, correctionRef, correctionId;
                        var _b, _c, _d;
                        return __generator(this, function (_e) {
                            switch (_e.label) {
                                case 0:
                                    parentRef = (0, firestore_1.doc)(config_1.db, "protocols", correctionParentProtocol.dbId);
                                    return [4 /*yield*/, transaction.get(parentRef)];
                                case 1:
                                    parentDoc = _e.sent();
                                    if (!parentDoc.exists())
                                        throw "Dokument nadrzędny nie istnieje!";
                                    originalProtocol = parentDoc.data();
                                    itemDocs = {};
                                    _i = 0, correctionCart_2 = correctionCart;
                                    _e.label = 2;
                                case 2:
                                    if (!(_i < correctionCart_2.length)) return [3 /*break*/, 5];
                                    item = correctionCart_2[_i];
                                    if (!item.inventoryId)
                                        return [3 /*break*/, 4];
                                    itemRef = (0, firestore_1.doc)(config_1.db, "inventory", item.inventoryId);
                                    return [4 /*yield*/, transaction.get(itemRef)];
                                case 3:
                                    itemDoc = _e.sent();
                                    itemDocs[item.inventoryId] = { ref: itemRef, doc: itemDoc };
                                    _e.label = 4;
                                case 4:
                                    _i++;
                                    return [3 /*break*/, 2];
                                case 5:
                                    updatedProtocolItems = [];
                                    cancelledProtocolItems = [];
                                    idx = 0;
                                    _e.label = 6;
                                case 6:
                                    if (!(idx < correctionCart.length)) return [3 /*break*/, 12];
                                    correctedItem = correctionCart[idx];
                                    originalItem = originalProtocol.items[idx];
                                    if (!correctedItem.inventoryId)
                                        return [3 /*break*/, 11];
                                    _a = itemDocs[correctedItem.inventoryId], itemRef = _a.ref, itemDoc = _a.doc;
                                    if (!itemDoc.exists())
                                        return [3 /*break*/, 11];
                                    itemData = itemDoc.data();
                                    // --- OBSŁUGA CAŁKOWITEGO USUNIĘCIA ELEMENTU Z PROTOKOŁU ---
                                    if (correctedItem.action === "DELETE") {
                                        lastOpDate = itemData.lastOperationDate || resolvedLastOpDates_1[correctedItem.inventoryId] || "";
                                        isNewerOrEqual = !lastOpDate || (pDate >= lastOpDate);
                                        historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(correctedItem.inventoryId, "/history")));
                                        qty = originalItem.quantity !== undefined ? originalItem.quantity : (originalItem.receivedQty || 1);
                                        if (isNewerOrEqual) {
                                            if (originalProtocol.type === "WYDANIE") {
                                                // Wycofujemy całkowicie na magazyn (ponieważ wydano je przez pomyłkę)
                                                if (itemData.type === "UNIQUE") {
                                                    transaction.update(itemRef, { currentLocation: "MAGAZYN", availableQuantity: 1, allocations: {} });
                                                }
                                                else {
                                                    currentAllocations = itemData.allocations || {};
                                                    newAllocations = __assign({}, currentAllocations);
                                                    oldSiteQty = newAllocations[originalProtocol.destinationId] || 0;
                                                    newAllocations[originalProtocol.destinationId] = Math.max(0, oldSiteQty - qty);
                                                    transaction.update(itemRef, { availableQuantity: itemData.availableQuantity + qty, allocations: newAllocations });
                                                }
                                            }
                                            else if (originalProtocol.type === "ZWROT") {
                                                // Wycofujemy z powrotem na budowę (ponieważ zwrot zrobiono przez pomyłkę)
                                                if (itemData.type === "UNIQUE") {
                                                    transaction.update(itemRef, { currentLocation: originalProtocol.sourceName, availableQuantity: 0, allocations: (_b = {}, _b[originalProtocol.sourceId] = 1, _b) });
                                                }
                                                else {
                                                    currentAllocations = itemData.allocations || {};
                                                    newAllocations = __assign({}, currentAllocations);
                                                    newAllocations[originalProtocol.sourceId] = (newAllocations[originalProtocol.sourceId] || 0) + qty;
                                                    transaction.update(itemRef, { availableQuantity: Math.max(0, itemData.availableQuantity - qty), allocations: newAllocations });
                                                }
                                            }
                                            transaction.set(historyRef, {
                                                date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status || "sprawne", user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                description: "[Korekta protoko\u0142u ".concat(originalProtocol.protocolId, "] Usuni\u0119to t\u0119 pozycj\u0119 z dokumentu g\u0142\u00F3wnego. Sprz\u0119t wycofano systemowo.")
                                            });
                                        }
                                        else {
                                            // Retrospektywny zapis chronologiczny
                                            transaction.update(itemRef, { lastOperationDate: lastOpDate });
                                            transaction.set(historyRef, {
                                                date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: itemData.status || "sprawne", user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY STAN\u00D3W] Pozycja zosta\u0142a usuni\u0119ta z protoko\u0142u ".concat(originalProtocol.protocolId, " poprzez korekt\u0119.")
                                            });
                                        }
                                        // Zapisujemy wycofaną pozycję do śladu audytowego
                                        cancelledProtocolItems.push({
                                            inventoryId: correctedItem.inventoryId,
                                            name: correctedItem.name,
                                            inventoryNumber: correctedItem.inventoryNumber || "",
                                            unit: correctedItem.unit || "szt.",
                                            quantity: qty,
                                            warehouseNotes: correctedItem.warehouseNotes || "Wycofano pozycję z protokołu głównego korektą."
                                        });
                                        // WAŻNE: Robimy "continue", czyli omijamy dodawanie tego przedmiotu do tablicy `updatedProtocolItems`. Przedmiot zostaje całkowicie skasowany!
                                        return [3 /*break*/, 11];
                                    }
                                    if (!(itemData.type === "BULK")) return [3 /*break*/, 7];
                                    oldQty = originalItem.quantity !== undefined ? originalItem.quantity : (originalItem.receivedQty || 1);
                                    newQty = correctedItem.quantity;
                                    delta = newQty - oldQty;
                                    if (delta !== 0) {
                                        if (originalProtocol.type === "WYDANIE") {
                                            newAvailable = itemData.availableQuantity - delta;
                                            if (newAvailable < 0)
                                                throw "Brak wystarczaj\u0105cej ilo\u015Bci na magazynie dla: ".concat(itemData.name);
                                            currentAllocations = itemData.allocations || {};
                                            newAllocations = __assign({}, currentAllocations);
                                            oldSiteQty = newAllocations[originalProtocol.destinationId] || 0;
                                            newAllocations[originalProtocol.destinationId] = Math.max(0, oldSiteQty + delta);
                                            transaction.update(itemRef, {
                                                availableQuantity: newAvailable,
                                                allocations: newAllocations
                                            });
                                        }
                                        else if (originalProtocol.type === "ZWROT") {
                                            newAvailable = Math.max(0, itemData.availableQuantity + delta);
                                            currentAllocations = itemData.allocations || {};
                                            newAllocations = __assign({}, currentAllocations);
                                            oldSiteQty = newAllocations[originalProtocol.sourceId] || 0;
                                            newAllocations[originalProtocol.sourceId] = Math.max(0, oldSiteQty - delta);
                                            transaction.update(itemRef, {
                                                availableQuantity: newAvailable,
                                                allocations: newAllocations
                                            });
                                        }
                                    }
                                    updatedProtocolItems.push(__assign(__assign({}, originalItem), { quantity: newQty, declaredQty: newQty, receivedQty: newQty, warehouseNotes: correctedItem.warehouseNotes }));
                                    return [3 /*break*/, 11];
                                case 7:
                                    if (!(itemData.type === "UNIQUE")) return [3 /*break*/, 11];
                                    hasIdChanged = originalItem.inventoryId !== correctedItem.inventoryId;
                                    lastOpDate = itemData.lastOperationDate || resolvedLastOpDates_1[correctedItem.inventoryId] || "";
                                    isNewerOrEqual = !lastOpDate || (pDate >= lastOpDate);
                                    if (!hasIdChanged) return [3 /*break*/, 9];
                                    oldItemRef = (0, firestore_1.doc)(config_1.db, "inventory", originalItem.inventoryId);
                                    return [4 /*yield*/, transaction.get(oldItemRef)];
                                case 8:
                                    oldItemDoc = _e.sent();
                                    oldItemData = oldItemDoc.exists() ? oldItemDoc.data() : null;
                                    oldLastOpDate = (oldItemData === null || oldItemData === void 0 ? void 0 : oldItemData.lastOperationDate) || resolvedLastOpDates_1[originalItem.inventoryId] || "";
                                    isOldNewerOrEqual = !oldLastOpDate || (pDate >= oldLastOpDate);
                                    oldHistoryRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(originalItem.inventoryId, "/history")));
                                    if (isOldNewerOrEqual) {
                                        if (originalProtocol.type === "WYDANIE") {
                                            // Jeśli korygujemy WYDANIE - stare urządzenie wraca na magazyn (bo jednak nie wyjechało na budowę)
                                            transaction.update(oldItemRef, {
                                                currentLocation: "MAGAZYN",
                                                availableQuantity: 1,
                                                allocations: {}
                                            });
                                            transaction.set(oldHistoryRef, {
                                                date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: "sprawne", user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                description: "[Korekta protoko\u0142u ".concat(originalProtocol.protocolId, "] Wyrejestrowano urz\u0105dzenie z wydania i przywr\u00F3cono na magazyn.")
                                            });
                                        }
                                        else if (originalProtocol.type === "ZWROT") {
                                            // Jeśli korygujemy ZWROT - stare urządzenie wraca na budowę (bo jednak nie zjechało na magazyn)
                                            transaction.update(oldItemRef, {
                                                currentLocation: originalProtocol.sourceName,
                                                availableQuantity: 0,
                                                allocations: (_c = {}, _c[originalProtocol.sourceId] = 1, _c)
                                            });
                                            transaction.set(oldHistoryRef, {
                                                date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: "sprawne", user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                                description: "[Korekta protoko\u0142u ".concat(originalProtocol.protocolId, "] Wyrejestrowano urz\u0105dzenie ze zwrotu i przywr\u00F3cono na budow\u0119: ").concat(originalProtocol.sourceName, ".")
                                            });
                                        }
                                    }
                                    else {
                                        transaction.update(oldItemRef, { lastOperationDate: oldLastOpDate }); // Uzdrawianie starego
                                        transaction.set(oldHistoryRef, {
                                            date: new Date().toISOString(), documentDate: pDate, type: "WYCOFANIE", status: "sprawne", user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Usuni\u0119to z protoko\u0142u ".concat(originalProtocol.protocolId, " poprzez korekt\u0119.")
                                        });
                                    }
                                    newLocation = originalProtocol.type === "WYDANIE" ? originalProtocol.destinationName : "MAGAZYN";
                                    newAllocations = originalProtocol.type === "WYDANIE" ? (_d = {}, _d[originalProtocol.destinationId] = 1, _d) : {};
                                    newHistoryRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(correctedItem.inventoryId, "/history")));
                                    if (isNewerOrEqual) {
                                        transaction.update(itemRef, { currentLocation: newLocation, availableQuantity: originalProtocol.type === "WYDANIE" ? 0 : 1, allocations: newAllocations, status: correctedItem.finalStatus });
                                        transaction.set(newHistoryRef, {
                                            date: new Date().toISOString(), documentDate: pDate, type: originalProtocol.type, status: correctedItem.finalStatus, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            description: "[Korekta protoko\u0142u ".concat(originalProtocol.protocolId, "] Zarejestrowano fizycznie w lokalizacji: ").concat(newLocation, ". Stan: ").concat(correctedItem.finalStatus, ".")
                                        });
                                    }
                                    else {
                                        transaction.update(itemRef, { lastOperationDate: lastOpDate }); // Uzdrawianie nowego
                                        transaction.set(newHistoryRef, {
                                            date: new Date().toISOString(), documentDate: pDate, type: originalProtocol.type, status: correctedItem.finalStatus, user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                            description: "[WPIS RETROSPEKTYWNY - BEZ ZMIANY OBECNEGO STANU] Zarejestrowano w protokole ".concat(originalProtocol.protocolId, " z dat\u0105 w przesz\u0142o\u015Bci.")
                                        });
                                    }
                                    return [3 /*break*/, 10];
                                case 9:
                                    // Jeśli ID się nie zmieniło, ale poprawiono status
                                    if (isNewerOrEqual) {
                                        transaction.update(itemRef, { status: correctedItem.finalStatus });
                                    }
                                    _e.label = 10;
                                case 10:
                                    updatedProtocolItems.push(__assign(__assign({}, originalItem), { inventoryId: correctedItem.inventoryId, name: correctedItem.name, inventoryNumber: correctedItem.inventoryNumber, finalStatus: correctedItem.finalStatus, warehouseNotes: correctedItem.warehouseNotes }));
                                    _e.label = 11;
                                case 11:
                                    idx++;
                                    return [3 /*break*/, 6];
                                case 12:
                                    correctionRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "protocols"));
                                    correctionId = "KOR-".concat(originalProtocol.protocolId);
                                    transaction.set(correctionRef, {
                                        protocolId: correctionId,
                                        parentProtocolId: originalProtocol.protocolId,
                                        type: "KOREKTA",
                                        sourceId: originalProtocol.sourceId || "MAGAZYN",
                                        sourceName: originalProtocol.sourceName || "MAGAZYN",
                                        destinationId: originalProtocol.destinationId || "MAGAZYN",
                                        destinationName: originalProtocol.destinationName || "MAGAZYN",
                                        createdBy: user === null || user === void 0 ? void 0 : user.uid,
                                        createdByName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                                        status: "ZAAKCEPTOWANY",
                                        createdAt: new Date().toISOString(),
                                        documentDate: pDate,
                                        items: updatedProtocolItems,
                                        cancelledItems: cancelledProtocolItems // Dołączamy usunięte pozycje
                                    });
                                    // Aktualizujemy pozycje w dokumencie głównym do stanu faktycznego (skorygowanego)
                                    transaction.update(parentRef, {
                                        items: updatedProtocolItems,
                                        cancelledItems: cancelledProtocolItems // Dołączamy usunięte pozycje
                                    });
                                    return [2 /*return*/];
                            }
                        });
                    }); })];
                case 6:
                    // 2. TRANSAKCJA KORYGOWANIA
                    _b.sent();
                    alert("✅ Protokół został pomyślnie skorygowany!");
                    setIsCorrectionModalOpen(false);
                    setCorrectionParentProtocol(null);
                    setExpandedProtocolId(null);
                    fetchHistoryProtocols();
                    fetchData();
                    return [3 /*break*/, 9];
                case 7:
                    error_14 = _b.sent();
                    alert("Błąd zapisu korekty: " + error_14);
                    return [3 /*break*/, 9];
                case 8:
                    setIsCorrectionSubmitting(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    // Funkcja badająca niezgodności ilościowe/statusowe/brak protokołów papierowych
    var checkDiscrepancies = function (protocol) {
        var _a;
        if (protocol.type !== "ZWROT" || protocol.status === "OCZEKUJACY")
            return false;
        if (protocol.documentSource === "PAPER" && protocol.paperDocumentSource === "BRAK_PROTOKOLU")
            return true;
        return ((_a = protocol.items) === null || _a === void 0 ? void 0 : _a.some(function (item) {
            var decQty = item.declaredQty !== undefined ? item.declaredQty : (item.quantity !== undefined ? item.quantity : 1);
            var recQty = item.receivedQty !== undefined ? item.receivedQty : decQty;
            var decStatus = item.declaredStatus || "sprawne";
            var finStatus = item.finalStatus || decStatus;
            var hasNotes = !!item.warehouseNotes;
            return (decQty !== recQty ||
                decStatus !== finStatus ||
                finStatus === "uszkodzone" ||
                hasNotes ||
                item.isNewManual);
        })) || false;
    };
    // --- FILTROWANIE DLA HISTORII PROTOKOŁÓW ---
    var filteredHistoryProtocols = historyProtocols.filter(function (p) {
        var _a;
        // Szkice robocze kierowców nie są oficjalnymi protokołami magazynu - wykluczamy je z historii
        if (p.status === "SZKIC_KIEROWCY" || p.status === "WCZYTANY" || p.documentSource === "KIEROWCA")
            return false;
        // Filtrowanie po budowie
        if (histFilterSite) {
            var isMatch = p.destinationId === histFilterSite || p.sourceId === histFilterSite;
            if (!isMatch)
                return false;
        }
        // Filtrowanie po typie
        if (histFilterType !== "ALL") {
            if (histFilterType === "WYDANIE" && p.type !== "WYDANIE")
                return false;
            if (histFilterType === "ZWROT_APP" && (p.type !== "ZWROT" || p.documentSource === "PAPER"))
                return false;
            if (histFilterType === "ZWROT_PAPER" && (p.type !== "ZWROT" || p.documentSource !== "PAPER"))
                return false;
        }
        // Zaawansowane przeszukiwanie (id, nazwa sprzętu, nr inwentarzowy)
        if (histFilterSearch.trim()) {
            var searchLower_1 = histFilterSearch.toLowerCase();
            var idMatches = (p.protocolId || "").toLowerCase().includes(searchLower_1);
            var refMatches = (p.paperReference || "").toLowerCase().includes(searchLower_1);
            var creatorMatches = (p.createdByName || "").toLowerCase().includes(searchLower_1);
            var itemMatches = (_a = p.items) === null || _a === void 0 ? void 0 : _a.some(function (item) {
                return (item.name || "").toLowerCase().includes(searchLower_1) ||
                    (item.inventoryNumber || "").toLowerCase().includes(searchLower_1);
            });
            if (!idMatches && !refMatches && !itemMatches && !creatorMatches)
                return false;
        }
        // Zakres dat na podstawie daty protokołu (documentDate lub createdAt)
        var pDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "");
        if (histFilterDateFrom && pDate < histFilterDateFrom)
            return false;
        if (histFilterDateTo && pDate > histFilterDateTo)
            return false;
        return true;
    });
    if (loading)
        return <div className="p-10 text-center animate-pulse">Ładowanie modułu protokołów...</div>;
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in">
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight mb-8">Centrum Protokołów</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
                {/* 1. WYDANIE */}
                {user && (0, permissions_1.hasPermission)("protocolsIssue", user.rolePermissions, user.permissionOverrides) && (<div onClick={function () { return setIsIssueModalOpen(true); }} className="bg-green-50 hover:bg-green-100 border border-green-200 p-6 rounded-2xl cursor-pointer transition shadow-sm group">
                        <div className="text-3xl mb-2 group-hover:scale-110 transition">📤</div><h3 className="font-bold text-green-900">Wystaw Wydanie</h3><p className="text-xs text-green-700 mt-1">Z magazynu na budowę</p>
                    </div>)}

                {/* 2. ZWROT APLIKACYJNY */}
                {user && (0, permissions_1.hasPermission)("protocolsReturnApp", user.rolePermissions, user.permissionOverrides) && (<div onClick={openReturnModal} className="bg-blue-50 hover:bg-blue-100 border border-blue-200 p-6 rounded-2xl cursor-pointer transition shadow-sm group">
                        <div className="text-3xl mb-2 group-hover:scale-110 transition">📲</div><h3 className="font-bold text-blue-900">Zgłoś Zwrot</h3><p className="text-xs text-blue-700 mt-1">Kierownik: z budowy do magazynu</p>
                    </div>)}

                {/* 3. ZWROT PAPIEROWY */}
                {user && (0, permissions_1.hasPermission)("protocolsReturnPaper", user.rolePermissions, user.permissionOverrides) && (<div onClick={openPaperReturnModal} className="bg-orange-50 hover:bg-orange-100 border border-orange-200 p-6 rounded-2xl cursor-pointer transition shadow-sm group">
                        <div className="text-3xl mb-2 group-hover:scale-110 transition">📝</div><h3 className="font-bold text-orange-900">Wprowadź Zwrot</h3><p className="text-xs text-orange-700 mt-1">Przepisz z papieru</p>
                    </div>)}

                {/* 4. AKCEPTACJA */}
                {user && (0, permissions_1.hasPermission)("acceptReturns", user.rolePermissions, user.permissionOverrides) && (<div onClick={openAcceptModal} className="bg-purple-50 hover:bg-purple-100 border border-purple-200 p-6 rounded-2xl cursor-pointer transition shadow-sm group relative">
                        <div className="text-3xl mb-2 group-hover:scale-110 transition">✅</div><h3 className="font-bold text-purple-900">Akceptuj Zwroty</h3><p className="text-xs text-purple-700 mt-1">Magazyn: weryfikacja i przyjęcie</p>
                    </div>)}
            </div>

            {/* --- SEKCJA: HISTORIA PROTOKOŁÓW --- */}
            {user && (0, permissions_1.hasPermission)("viewProtocolHistory", user.rolePermissions, user.permissionOverrides) ? (<div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mt-8">
                    <div className="border-b pb-4 mb-6">
                        <h2 className="text-xl font-bold text-slate-800">Historia Protokołów</h2>
                        <p className="text-xs text-slate-500 mt-0.5">Wyszukiwarka i pełne zestawienie dokumentów operacyjnych magazynu</p>
                    </div>

                    {/* FILTRY WYSZUKIWARKI */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Wybierz budowę</label>
                            <select value={histFilterSite} onChange={function (e) { return setHistFilterSite(e.target.value); }} className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg outline-none font-semibold text-slate-700">
                                <option value="">-- Wszystkie budowy --</option>
                                {sites.map(function (s) { return (<option key={s.id} value={s.id}>{s.name}</option>); })}
                            </select>
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Typ protokołu</label>
                            <select value={histFilterType} onChange={function (e) { return setHistFilterType(e.target.value); }} className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg outline-none font-semibold text-slate-700">
                                <option value="ALL">Wszystkie dokumenty</option>
                                <option value="WYDANIE">📤 Wydania na budowę</option>
                                <option value="ZWROT_APP">📲 Zwroty aplikacyjne</option>
                                <option value="ZWROT_PAPER">📝 Zwroty papierowe</option>
                            </select>
                        </div>

                        <div className="lg:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Szukaj (ID, Nazwa sprzętu, Nr inwentarzowy, Pracownik)</label>
                            <input type="text" placeholder="Wpisz szukaną frazę..." value={histFilterSearch} onChange={function (e) { return setHistFilterSearch(e.target.value); }} className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg outline-none font-semibold text-slate-700"/>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Od daty</label>
                                <input type="date" value={histFilterDateFrom} onChange={function (e) { return setHistFilterDateFrom(e.target.value); }} className="w-full p-2 text-xs bg-white border border-slate-200 rounded-lg outline-none font-semibold text-slate-700"/>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Do daty</label>
                                <input type="date" value={histFilterDateTo} onChange={function (e) { return setHistFilterDateTo(e.target.value); }} className="w-full p-2 text-xs bg-white border border-slate-200 rounded-lg outline-none font-semibold text-slate-700"/>
                            </div>
                        </div>
                    </div>

                    {/* LISTA WYNIKÓW */}
                    {historyLoading ? (<div className="text-center py-12 text-slate-500 animate-pulse text-sm">Pobieranie historii...</div>) : filteredHistoryProtocols.length === 0 ? (<div className="text-center py-12 text-slate-400 border border-dashed rounded-xl bg-slate-50 text-sm">
                            Brak protokołów spełniających kryteria wyszukiwania.
                        </div>) : (<div className="border border-slate-100 rounded-xl overflow-hidden shadow-sm">
                            <table className="w-full text-left border-collapse bg-white">
                                <thead className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100">
                                    <tr>
                                        <th className="p-4">Kod Protokołu</th>
                                        <th className="p-4">Typ</th>
                                        <th className="p-4">Budowa</th>
                                        <th className="p-4">Data dokumentu</th>
                                        <th className="p-4">Wystawił</th>
                                        <th className="p-4">Ilość pozycji</th>
                                        <th className="p-4 text-right">Szczegóły</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                                    {__spreadArray([], filteredHistoryProtocols, true).sort(function (a, b) {
                    var dateA = a.documentDate || (a.createdAt ? a.createdAt.split("T")[0] : "");
                    var dateB = b.documentDate || (b.createdAt ? b.createdAt.split("T")[0] : "");
                    // Sortowanie główne: data dokumentu malejąco (od najnowszej)
                    if (dateA !== dateB) {
                        return dateB.localeCompare(dateA);
                    }
                    // Sortowanie pomocnicze: data systemowa malejąco (remisy)
                    return (b.createdAt || "").localeCompare(a.createdAt || "");
                })
                    .map(function (p) {
                    var _a, _b;
                    var isExpanded = expandedProtocolId === p.dbId;
                    var pDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "-");
                    var totalItems = ((_a = p.items) === null || _a === void 0 ? void 0 : _a.length) || 0;
                    var hasAlert = checkDiscrepancies(p);
                    var isNoDoc = p.documentSource === "PAPER" && p.paperDocumentSource === "BRAK_PROTOKOLU";
                    return (<react_1.Fragment key={p.dbId}>
                                                    <tr className={"transition cursor-pointer \n                                                        ".concat(p.status === "ANULOWANY" ? 'bg-slate-100/50 opacity-60 text-slate-400' : '', "\n                                                        ").concat(isExpanded ? 'bg-slate-50/70' : 'hover:bg-slate-50/50', " \n                                                        ").concat(hasAlert && p.status !== "ANULOWANY" ? 'bg-red-50/30 hover:bg-red-50/50 border-l-4 border-l-red-500' : '')} onClick={function () { return setExpandedProtocolId(isExpanded ? null : p.dbId); }}>
                                                        <td className="p-4 font-bold font-mono text-slate-800">
                                                            <div className="flex items-center gap-2">
                                                                <span className={p.status === "ANULOWANY" ? "line-through text-slate-400" : ""}>{p.protocolId}</span>
                                                                {p.status === "ANULOWANY" && (<span className="bg-red-100 text-red-700 text-[9px] px-2 py-0.5 rounded font-black uppercase tracking-wider whitespace-nowrap">
                                                                        🚫 ANULOWANY
                                                                    </span>)}
                                                                {hasAlert && p.status !== "ANULOWANY" && (<span className="bg-red-100 text-red-700 text-[9px] px-2 py-0.5 rounded font-black uppercase tracking-wider animate-pulse whitespace-nowrap">
                                                                        {isNoDoc ? '⚠️ BRAK PROTOKOŁU' : '⚠️ NIEZGODNOŚĆ'}
                                                                    </span>)}
                                                            </div>
                                                        </td>
                                                        <td className="p-4">
                                                            {p.status === "ANULOWANY" ? (<span className="bg-slate-200 text-slate-600 text-[10px] font-black px-2 py-1 rounded uppercase">ANULOWANY</span>) : p.type === "ANULOWANIE" ? (<span className="bg-red-100 text-red-800 text-[10px] font-black px-2 py-1 rounded uppercase">Protokół Anulujący</span>) : p.type === "KOREKTA" ? (<span className="bg-purple-100 text-purple-800 text-[10px] font-black px-2 py-1 rounded uppercase">Korekta</span>) : p.type === "WYDANIE" ? (<span className="bg-green-100 text-green-800 text-[10px] font-black px-2 py-1 rounded uppercase">Wydanie</span>) : p.documentSource === "PAPER" ? (<span className="bg-orange-100 text-orange-800 text-[10px] font-black px-2 py-1 rounded uppercase">Zwrot (Papier)</span>) : (<span className="bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-1 rounded uppercase">Zwrot (App)</span>)}
                                                        </td>
                                                        <td className="p-4 font-semibold text-slate-800">
                                                            {p.type === "WYDANIE" ? p.destinationName : p.sourceName}
                                                        </td>
                                                        <td className="p-4 font-bold text-slate-600">{pDate}</td>
                                                        <td className="p-4 text-xs text-slate-500">{p.createdByName || "System"}</td>
                                                        <td className="p-4 text-xs font-semibold">{totalItems} szt.</td>
                                                        <td className="p-4 text-right">
                                                            <button className="text-slate-400 hover:text-slate-800 text-xs font-black">
                                                                {isExpanded ? "▲ UKRYJ" : "▼ POKAŻ"}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                    {isExpanded && (<tr>
                                                            <td colSpan={7} className="p-5 bg-slate-50 border-t border-b border-slate-100">
                                                                <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-inner space-y-4">
                                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-b pb-3 mb-3 text-xs text-slate-500">
                                                                        <div>
                                                                            <span className="font-bold uppercase text-slate-400 block text-[9px] tracking-wider">Metadane systemowe</span>
                                                                            <p className="mt-1 font-semibold text-slate-800">Data utworzenia w bazie: <span className="font-normal text-slate-600">{new Date(p.createdAt).toLocaleString()}</span></p>
                                                                            {p.acceptedAt && <p className="font-semibold text-slate-800">Zaakceptowano: <span className="font-normal text-slate-600">{new Date(p.acceptedAt).toLocaleString()}</span></p>}
                                                                        </div>
                                                                        <div>
                                                                            <span className="font-bold uppercase text-slate-400 block text-[9px] tracking-wider">Szczegóły dokumentu papierowego</span>
                                                                            <p className="mt-1 font-semibold text-slate-800">Nr Kwitu/Odnośnik: <span className="font-bold text-orange-700">{p.paperReference || "Brak / Nie dotyczy"}</span></p>
                                                                            {p.paperDocumentSource && <p className="font-semibold text-slate-800">Przekazał: <span className="font-semibold text-slate-600">{p.paperDocumentSource}</span></p>}
                                                                        </div>
                                                                        {p.photos && p.photos.length > 0 && (<div>
                                                                                <span className="font-bold uppercase text-slate-400 block text-[9px] tracking-wider">Załączone zdjęcia</span>
                                                                                <div className="flex gap-2 mt-1">
                                                                                    {p.photos.map(function (url, index) { return (<a key={index} href={url} target="_blank" rel="noreferrer" className="w-10 h-10 border rounded bg-slate-100 overflow-hidden flex items-center justify-center hover:opacity-80 transition">
                                                                                            <img src={url} alt="zalacznik" className="object-cover w-full h-full"/>
                                                                                        </a>); })}
                                                                                </div>
                                                                            </div>)}
                                                                    </div>

                                                                    <div>
                                                                        <p className="font-bold text-xs uppercase text-slate-400 tracking-wider mb-2">Spis sprzętu i materiałów</p>
                                                                        <div className="space-y-1.5">
                                                                            {/* 1. AKTYWNE POZYCJE */}
                                                                            {(_b = p.items) === null || _b === void 0 ? void 0 : _b.map(function (item, idx) {
                                var _a, _b;
                                return (<div key={idx} className="flex justify-between items-center p-2.5 rounded-lg border border-slate-100 text-xs bg-white">
                                                                                    <div>
                                                                                        <span className="font-bold text-slate-800">{item.name}</span>
                                                                                        <span className="font-mono text-[10px] text-slate-500 ml-2">Nr: {item.inventoryNumber || "BRAK"}</span>
                                                                                    </div>
                                                                                    <div className="text-right flex items-center gap-4">
                                                                                        {p.type === "WYDANIE" ? (<span className="font-bold text-slate-700">Wydana ilość: <span className="text-sm font-black text-green-600">{item.quantity} {item.unit}</span></span>) : (<div className="flex items-center gap-3">
                                                                                                {item.declaredQty !== undefined && (<span className="text-[11px] text-slate-500">Zadeklarowane: <b>{item.declaredQty} {item.unit}</b></span>)}
                                                                                                <span className="font-bold text-slate-700">Przyjęte fizycznie: <span className="text-sm font-black text-blue-600">{(_b = (_a = item.receivedQty) !== null && _a !== void 0 ? _a : item.declaredQty) !== null && _b !== void 0 ? _b : 1} {item.unit}</span></span>
                                                                                                {item.finalStatus && (<span className={"px-1.5 py-0.5 rounded font-bold uppercase text-[9px] ".concat(item.finalStatus === 'sprawne' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700')}>
                                                                                                        {item.finalStatus}
                                                                                                    </span>)}
                                                                                            </div>)}
                                                                                        {item.warehouseNotes && (<span className="italic text-[11px] text-slate-500 border-l pl-2">Notatka: {item.warehouseNotes}</span>)}
                                                                                    </div>
                                                                                </div>);
                            })}

                                                                            {/* 2. WYCOFANE / ANULOWANE POZYCJE (Rysowane przekreślone z czerwoną etykietą) */}
                                                                            {p.cancelledItems && p.cancelledItems.length > 0 && (<div className="mt-4 pt-3 border-t border-dashed border-red-200">
                                                                                    <p className="font-black text-[10px] uppercase text-red-500 tracking-wider mb-2 flex items-center gap-1.5">
                                                                                        <span>🚫</span> Pozycje wycofane / anulowane w ramach korekty:
                                                                                    </p>
                                                                                    <div className="space-y-1.5">
                                                                                        {p.cancelledItems.map(function (item, idx) { return (<div key={idx} className="flex justify-between items-center p-2.5 rounded-lg border border-red-100 text-xs bg-red-50/20 text-slate-400">
                                                                                                <div>
                                                                                                    <span className="font-bold line-through text-slate-500">{item.name}</span>
                                                                                                    <span className="font-mono text-[10px] text-slate-400 ml-2 line-through">Nr: {item.inventoryNumber || "BRAK"}</span>
                                                                                                    <span className="ml-3 bg-red-100 text-red-700 text-[9px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider">
                                                                                                        WYCOFANO KOREKTĄ
                                                                                                    </span>
                                                                                                </div>
                                                                                                <div className="text-right flex items-center gap-4">
                                                                                                    <span className="font-bold line-through text-slate-400">
                                                                                                        Ilość pierwotna: {item.quantity || item.receivedQty || 1} {item.unit || "szt."}
                                                                                                    </span>
                                                                                                    {item.warehouseNotes && (<span className="italic text-[11px] text-red-500/70 border-l border-red-200 pl-2">Powód: {item.warehouseNotes}</span>)}
                                                                                                </div>
                                                                                            </div>); })}
                                                                                    </div>
                                                                                </div>)}
                                                                        </div>
                                                                    </div>

                                                                    <div className="border-t pt-3 flex justify-end gap-3 flex-wrap">
                                                                        {/* 1. Drukuj */}
                                                                        <div className="relative group">
                                                                            <button type="button" disabled={isSubmitting} onClick={function (e) { e.stopPropagation(); setProtocolToPrint(p); }} className="bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition flex items-center gap-1.5 shadow-sm disabled:opacity-50">
                                                                                🖨️ Drukuj Protokół
                                                                            </button>
                                                                            <div className="pointer-events-none absolute bottom-full mb-2 right-0 hidden group-hover:flex flex-col items-center z-30 w-56">
                                                                                <div className="bg-slate-900 text-white text-[11px] rounded-lg p-2 shadow-xl border border-slate-700 text-center leading-snug">
                                                                                    Generuje wersję do druku / PDF bez ingerencji w stany magazynowe.
                                                                                </div>
                                                                                <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1"></div>
                                                                            </div>
                                                                        </div>

                                                                        {p.status !== "ANULOWANY" && p.type !== "KOREKTA" && (<>
                                                                                {/* 2. Korekta */}
                                                                                <div className="relative group">
                                                                                    <button type="button" disabled={isSubmitting} onClick={function (e) { e.stopPropagation(); openCorrectionModal(p); }} className="bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition flex items-center gap-1.5 shadow-sm disabled:opacity-50">
                                                                                        ✏️ Wystaw Korektę (Popraw pozycje)
                                                                                    </button>
                                                                                    <div className="pointer-events-none absolute bottom-full mb-2 right-0 hidden group-hover:flex flex-col items-center z-30 w-64">
                                                                                        <div className="bg-slate-900 text-white text-[11px] rounded-lg p-2 shadow-xl border border-slate-700 text-center leading-snug">
                                                                                            <b className="text-orange-300">Poprawia ilości lub pozycje:</b> Tworzy oficjalny dokument korygujący (np. KOR) ze śladem audytowym.
                                                                                        </div>
                                                                                        <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1"></div>
                                                                                    </div>
                                                                                </div>

                                                                                {/* 3. Anulowanie (ze statusem) */}
                                                                                <div className="relative group">
                                                                                    <button type="button" disabled={isSubmitting} onClick={function (e) { e.stopPropagation(); handleCancelProtocol(p); }} className="bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition flex items-center gap-1.5 shadow-sm disabled:opacity-50">
                                                                                        🚫 Anuluj Protokół (Wycofaj stany)
                                                                                    </button>
                                                                                    <div className="pointer-events-none absolute bottom-full mb-2 right-0 hidden group-hover:flex flex-col items-center z-30 w-64">
                                                                                        <div className="bg-slate-900 text-white text-[11px] rounded-lg p-2 shadow-xl border border-slate-700 text-center leading-snug">
                                                                                            <b className="text-red-300">Cofa stany i oznacza jako ANULOWANY:</b> Protokół pozostaje w historii jako przekreślony/anulowany.
                                                                                        </div>
                                                                                        <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1"></div>
                                                                                    </div>
                                                                                </div>
                                                                            </>)}

                                                                        {/* 4. Trwałe usunięcie */}
                                                                        <div className="relative group">
                                                                            <button type="button" disabled={isSubmitting} onClick={function (e) { e.stopPropagation(); initiateHardDelete(p); }} className="bg-red-700 hover:bg-red-800 text-white px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition flex items-center gap-1.5 shadow-sm disabled:opacity-50 border border-red-900">
                                                                                🗑️ Usuń z historii (Odzyskaj stany)
                                                                            </button>
                                                                            <div className="pointer-events-none absolute bottom-full mb-2 right-0 hidden group-hover:flex flex-col items-center z-30 w-72">
                                                                                <div className="bg-slate-900 text-white text-[11px] rounded-lg p-2.5 shadow-xl border border-slate-700 text-center leading-snug">
                                                                                    <b className="text-red-400">Całkowicie kasuje dokument z bazy:</b>
                                                                                    <div className="text-[10px] text-slate-300 mt-1 text-left space-y-0.5">
                                                                                        • <b>Narzędzia i rusztowania (Bulk/Unique):</b> Automatycznie cofa stany magazynowe sprzed dokumentu.<br />
                                                                                        • <b>Resztki / Odpady budowlane:</b> Kasuje wpis bez korygowania stanów.<br />
                                                                                        • <b>Historia:</b> Protokół znika bezpowrotnie.
                                                                                    </div>
                                                                                </div>
                                                                                <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1"></div>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        </tr>)}
                                                </react_1.Fragment>);
                })}
                                </tbody>
                            </table>
                        </div>)}
                </div>) : (<div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center text-slate-400 mt-8">
                    Brak uprawnień do przeglądania historii protokołów.
                </div>)}

            {/* MODAL 1: WYDANIE */}
            {isIssueModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-[95vw] h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-6 bg-slate-50 border-b flex justify-between items-center">
                            <h2 className="text-2xl font-black text-slate-800">Wystaw Protokół Wydania</h2>
                            <button onClick={closeModal} className="text-4xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>
                        <div className="flex-1 flex overflow-hidden">
                            {/* LEWA — lista sprzętu */}
                            <div className="w-[55%] border-r flex flex-col bg-white">
                                <div className="p-6 border-b bg-slate-50">
                                    <div className="flex gap-2 mb-4 bg-slate-200 p-1 rounded-xl w-fit">
                                        <button onClick={function () { return setActiveTab("UNIQUE"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(activeTab === 'UNIQUE' ? 'bg-white text-blue-600 shadow-md' : 'text-slate-500')}>NARZĘDZIA</button>
                                        <button onClick={function () { return setActiveTab("BULK"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(activeTab === 'BULK' ? 'bg-white text-orange-600 shadow-md' : 'text-slate-500')}>RUSZTOWANIA</button>
                                        <button onClick={function () { return setActiveTab("OTHER"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(activeTab === 'OTHER' ? 'bg-white text-emerald-600 shadow-md' : 'text-slate-500')}>DROBNICA / OSPRZĘT</button>
                                    </div>
                                    <div className="flex gap-4">
                                        <div className="flex-1">
                                            <input type="text" placeholder="Szukaj po nazwie..." className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-green-500 bg-white" value={searchName} onChange={function (e) { return setSearchName(e.target.value); }}/>
                                        </div>
                                        <div className="w-1/3">
                                            <input type="text" placeholder="Szukaj po Nr Mag..." className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white font-mono" value={searchInvNumber} onChange={function (e) { return setSearchInvNumber(e.target.value); }}/>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                                    {filteredInventory.map(function (item) {
                var isLooseMaterial = item.subType === "MANUAL" || item.category === "Zaległości osprzętu" || (!item.subType && item.type === "BULK");
                var isAvailable = item.availableQuantity > 0 || isLooseMaterial; // Drobnica traktowana jako zawsze dostępna
                var isBroken = item.status !== "sprawne";
                var isInCart = !!cart.find(function (i) { return i.dbId === item.id; });
                // Sprzęt jest zdatny do dodania jeśli: jest dostępny na magazynie LUB to luźny materiał LUB jest typu UNIQUE i nie jest uszkodzony
                var canAdd = isAvailable || (item.type === "UNIQUE" && !isBroken);
                return (<div key={item.id} className={"flex justify-between items-center p-3 border rounded-xl shadow-sm transition\n                                                ".concat(isInCart ? 'bg-green-50 border-green-300' : isAvailable ? 'bg-white' : 'bg-slate-100 opacity-60', "\n                                                ").concat(isBroken ? 'border-red-300 bg-red-50' : '')}>
                                                <div>
                                                    <p className="font-bold text-sm text-slate-800">
                                                        {item.name}
                                                        {item.inventoryNumber && <span className="text-blue-600 font-mono ml-2 font-bold text-sm">Nr Mag: {item.inventoryNumber}</span>}
                                                    </p>
                                                    {!isAvailable && !isLooseMaterial && <p className="text-[10px] text-red-600 font-bold uppercase">📍 Poza magazynem: {item.currentLocation}</p>}
                                                    {(isAvailable || isLooseMaterial) && <p className="text-[10px] text-green-600 font-bold">Dostępne: {item.availableQuantity} {item.unit || "szt."}</p>}
                                                </div>
                                                {isInCart ? (<span className="text-[10px] bg-green-100 text-green-700 font-black px-2 py-1 rounded-lg uppercase">W koszyku</span>) : canAdd ? (<button onClick={function () { return addToCart(item); }} className={"w-10 h-10 rounded-lg font-black text-lg transition flex items-center justify-center ".concat(isAvailable
                            ? 'bg-slate-100 hover:bg-green-600 hover:text-white text-green-600'
                            : 'bg-orange-50 hover:bg-orange-600 hover:text-white text-orange-600 border border-orange-200')} title={!isAvailable && !isLooseMaterial ? "Przenieś bezpośrednio z innej budowy" : "Dodaj do koszyka"}>
                                                        {isAvailable ? "+" : "🔄"}
                                                    </button>) : (<div className="text-[10px] text-red-500 font-bold text-center uppercase leading-tight">Zablokowane</div>)}
                                            </div>);
            })}
                                </div>
                            </div>

                            {/* PRAWA — budowa + koszyk */}
                            <div className="w-[45%] flex flex-col bg-white">
                                <div className="p-6 border-b bg-slate-50">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">1. Wybierz lub wpisz budowę</label>
                                    <input list="sites-list" placeholder="Wybierz z listy lub wpisz nową budowę..." value={issueSiteInput} onChange={function (e) { return setIssueSiteInput(e.target.value); }} className="w-full p-4 border rounded-xl outline-none focus:ring-2 focus:ring-green-500 font-bold shadow-sm"/>
                                    <datalist id="sites-list">{activeRealSites.map(function (s) { return <option key={s.id} value={s.name}/>; })}</datalist>
                                </div>
                                <div className="flex-1 p-6 overflow-y-auto">
                                    <div className="flex justify-between items-center mb-4 border-b pb-4">
                                        <div className="flex flex-col gap-2 w-[70%]">
                                            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest">2. Koszyk wydania</label>
                                            <div className="flex items-center gap-3">
                                                <input type="date" value={issueDocDate} onChange={function (e) { return setIssueDocDate(e.target.value); }} className="p-2 text-xs border-2 border-slate-200 rounded-lg outline-none focus:border-green-500 font-bold bg-slate-50" title="Data z papierowego dokumentu"/>
                                                <label className="flex items-center gap-2 cursor-pointer bg-yellow-50 hover:bg-yellow-100 px-2 py-1.5 rounded-lg border border-yellow-200 transition">
                                                    <input type="checkbox" checked={isIssueArchival} onChange={function (e) { return setIsIssueArchival(e.target.checked); }} className="w-4 h-4 text-yellow-600 rounded"/>
                                                    <span className="text-[10px] font-bold text-yellow-800 leading-tight">Protokół archiwalny<br /><span className="font-normal text-yellow-700">Nie zdejmuj sprzętu z półki</span></span>
                                                </label>
                                            </div>
                                        </div>
                                        <button onClick={function () { return setIsManualModalOpen(true); }} className="bg-orange-100 hover:bg-orange-200 text-orange-800 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm h-fit">+ Wpis ręczny</button>
                                    </div>
                                    {cart.length === 0 ? (<div className="text-center p-10 text-slate-400 border-2 border-dashed rounded-xl">KOSZYK PUSTY</div>) : (<div className="space-y-3">
                                            {cart.map(function (cItem) { return (<div key={cItem.cartItemId} className={"p-4 border rounded-xl shadow-sm ".concat(cItem.isManual ? 'bg-orange-50 border-orange-200' : 'bg-slate-50')}>
                                                    <div className="flex items-center justify-between gap-4">
                                                        <div className="flex-1">
                                                            <p className="font-bold text-sm text-slate-800">
                                                                {cItem.name}
                                                                {cItem.isManual && (<span className={"ml-2 text-[9px] px-2 py-0.5 rounded font-black uppercase ".concat(cItem.isPermanent ? 'bg-amber-200 text-amber-900 border border-amber-300' : 'bg-orange-200 text-orange-800')}>
                                                                        {cItem.isPermanent ? "STAŁY (DROBNICA)" : "JEDNORAZ"}
                                                                    </span>)}
                                                                {!cItem.isManual && cItem.inventoryNumber && <span className="text-slate-500 font-mono ml-2 font-bold text-sm">Nr Mag: {cItem.inventoryNumber}</span>}
                                                            </p>
                                                            {cItem.isManual && cItem.isPermanent && (cItem.location || cItem.category) && (<p className="text-[10px] text-slate-500 font-bold mt-1 flex items-center gap-1.5 flex-wrap">
                                                                    {cItem.location && <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">📍 {cItem.location}</span>}
                                                                    {cItem.category && <span className="text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">📦 {cItem.category}{cItem.subcategory ? " / ".concat(cItem.subcategory) : ""}</span>}
                                                                </p>)}
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            {cItem.type === "BULK" || cItem.isManual ? (<div className="flex items-center gap-1">
                                                                    <input type="number" min="0.01" step="any" max={cItem.isManual ? 999999 : cItem.availableQuantity} value={cItem.issueQty} onChange={function (e) { return updateCartQty(cItem.cartItemId, Number(e.target.value)); }} className="w-16 p-2 border rounded-lg text-center font-bold outline-none"/>
                                                                    <span className="text-xs font-bold text-slate-500">{cItem.unit || "szt."}</span>
                                                                </div>) : (<span className="font-bold text-sm bg-white px-3 py-2 rounded-lg border">1 szt.</span>)}
                                                            <button onClick={function () { return removeFromCart(cItem.cartItemId); }} className="bg-red-100 hover:bg-red-500 text-red-600 hover:text-white w-8 h-8 rounded-lg font-bold">&times;</button>
                                                        </div>
                                                    </div>
                                                    <div className="mt-3 pl-4 border-l-2 border-blue-200">
                                                        {cItem.accessories.map(function (acc) { return (<div key={acc.id} className="flex justify-between items-center text-xs bg-white p-2 rounded border mb-1">
                                                                <span>↳ {acc.name} <b>({acc.quantity} szt.)</b></span>
                                                                <div className="flex gap-3">
                                                                    <span className={acc.mustReturn ? "text-red-600 font-bold" : "text-slate-400"}>{acc.mustReturn ? "Musi wrócić!" : "Zużywalny"}</span>
                                                                    <button onClick={function () { return removeAccessory(cItem.cartItemId, acc.id); }} className="text-red-400 font-bold">X</button>
                                                                </div>
                                                            </div>); })}
                                                        {accessoryFormOpenFor === cItem.cartItemId ? (<div className="flex items-center gap-2 mt-2 bg-blue-50 p-2 rounded border border-blue-100">
                                                                <input type="text" placeholder="Nazwa (np. Klucz)" className="flex-1 p-1.5 text-xs border" value={accName} onChange={function (e) { return setAccName(e.target.value); }}/>
                                                                <input type="number" min="1" className="w-12 p-1.5 text-xs text-center border" value={accQty} onChange={function (e) { return setAccQty(Number(e.target.value)); }}/>
                                                                <label className="text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                                                                    <input type="checkbox" checked={accMustReturn} onChange={function (e) { return setAccMustReturn(e.target.checked); }}/> Ma wrócić?
                                                                </label>
                                                                <button onClick={function () { return saveAccessory(cItem.cartItemId); }} className="bg-blue-600 text-white text-xs font-bold px-3 py-1.5 rounded">OK</button>
                                                                <button onClick={function () { return setAccessoryFormOpenFor(null); }} className="text-slate-500 text-xs">Anuluj</button>
                                                            </div>) : (<button onClick={function () { return setAccessoryFormOpenFor(cItem.cartItemId); }} className="text-[10px] font-bold text-blue-600 hover:underline mt-2">+ Dodaj osprzęt</button>)}
                                                    </div>
                                                </div>); })}
                                        </div>)}
                                </div>
                                <div className="p-6 border-t bg-slate-50 flex gap-4">
                                    <button onClick={closeModal} className="w-1/3 py-4 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl">ANULUJ</button>
                                    <button onClick={handleIssueSubmit} disabled={isSubmitting || cart.length === 0 || !issueSiteInput.trim() || accessoryFormOpenFor !== null} title={accessoryFormOpenFor !== null ? "Najpierw zatwierdź lub anuluj dodawanie osprzętu!" : ""} className="w-2/3 py-4 bg-green-600 hover:bg-green-700 text-white font-black rounded-xl shadow-xl disabled:bg-slate-300 disabled:shadow-none transition">
                                        {isSubmitting ? "ZAPISYWANIE..." : accessoryFormOpenFor !== null ? "⚠️ DOKOŃCZ DODAWANIE OSPRZĘTU" : "ZATWIERDŹ I WYDAJ"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Wybór ilości dla BULK */}
            {bulkPickModal && (<div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-fade-in">
                        <h3 className="text-lg font-black text-slate-800 mb-1">Podaj ilość</h3>
                        <p className="text-sm text-slate-500 mb-1">
                            <span className="font-bold text-slate-700">{bulkPickModal.item.name}</span>
                        </p>
                        <p className="text-[11px] font-mono text-blue-600 mb-5">
                            Nr Mag: {bulkPickModal.item.inventoryNumber}
                        </p>
                        <div className="flex items-center gap-3 mb-2">
                            <button onClick={function () { return setBulkPickModal(function (p) { return p && p.qty > 1 ? __assign(__assign({}, p), { qty: p.qty - 1 }) : p; }); }} className="w-12 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-2xl font-black text-slate-700 transition flex items-center justify-center">−</button>
                            <input type="number" min="1" max={bulkPickModal.item.availableQuantity} value={bulkPickModal.qty} onChange={function (e) { return setBulkPickModal(function (p) { return p ? __assign(__assign({}, p), { qty: Math.max(1, Math.min(Number(e.target.value), p.item.availableQuantity)) }) : p; }); }} className="flex-1 text-center text-2xl font-black p-2 border-2 rounded-xl outline-none focus:border-green-500"/>
                            <button onClick={function () { return setBulkPickModal(function (p) { return p && p.qty < p.item.availableQuantity ? __assign(__assign({}, p), { qty: p.qty + 1 }) : p; }); }} className="w-12 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-2xl font-black text-slate-700 transition flex items-center justify-center">+</button>
                        </div>
                        <p className="text-[11px] text-slate-400 text-center mb-6">
                            Dostępne na magazynie: <span className="font-bold text-slate-600">{bulkPickModal.item.availableQuantity} {bulkPickModal.item.unit || "szt."}</span>
                        </p>
                        <div className="flex gap-3">
                            <button onClick={function () { return setBulkPickModal(null); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmBulkAdd} className="flex-1 py-3 bg-green-600 text-white font-black rounded-xl hover:bg-green-700 shadow-md transition">Dodaj do koszyka</button>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Wpis ręczny (Wydania) */}
            {isManualModalOpen && (<div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 animate-fade-in">
                        <h3 className="text-lg font-black text-orange-600 mb-4 flex items-center gap-2">
                            <span>📝</span> Wpis ręczny (poza bazą)
                        </h3>
                        <div className="space-y-4 mb-6">
                            <div className="relative">
                                <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Nazwa przedmiotu / materiału</label>
                                <input type="text" value={manualName} onChange={function (e) { return handleManualNameChange(e.target.value); }} placeholder="np. Drut wiązałkowy fi 1.2" className={"w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold ".concat(selectedManualItem ? 'bg-green-50 border-green-300 text-green-900' : '')}/>
                                {selectedManualItem && (<p className="text-[10px] text-green-600 font-bold mt-1.5 ml-1">✓ Powiązano z istniejącym produktem.</p>)}

                                {manualSuggestions.length > 0 && (<div className="absolute left-0 right-0 mt-1 bg-white border-2 border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden divide-y">
                                        <div className="p-2 bg-slate-50 text-[9px] font-black text-slate-400 uppercase tracking-wider">Sugestie z całej bazy:</div>
                                        {manualSuggestions.map(function (s) {
                    var _a, _b;
                    // Sprawdzamy, czy przedmiot jest na wpisanej budowie
                    var currentSiteId = (_a = sites.find(function (site) { return site.name.toLowerCase() === issueSiteInput.trim().toLowerCase(); })) === null || _a === void 0 ? void 0 : _a.id;
                    var siteQty = currentSiteId ? (((_b = s.allocations) === null || _b === void 0 ? void 0 : _b[currentSiteId]) || 0) : 0;
                    return (<div key={s.id} onClick={function () { return selectManualSuggestion(s); }} className="p-2.5 hover:bg-orange-50 cursor-pointer flex justify-between items-center transition">
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-bold text-slate-700">{s.name}</span>
                                                        <span className="text-[10px] text-slate-400 font-mono">Nr: {s.inventoryNumber}</span>
                                                    </div>

                                                    {/* ZIELONA ETYKIETA: Pokazuje czy i ile sztuk jest już na wybranej budowie */}
                                                    {siteQty > 0 && (<span className="bg-green-100 text-green-800 text-[9px] px-2 py-0.5 rounded-md font-black uppercase tracking-wider border border-green-200">
                                                            Na tej budowie: {siteQty} {s.unit || 'szt.'}
                                                        </span>)}
                                                </div>);
                })}
                                    </div>)}
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Ilość</label>
                                    <input type="number" min="0.01" step="any" value={manualQty} onChange={function (e) { return setManualQty(e.target.value === "" ? "" : Number(e.target.value)); }} placeholder="0" className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold text-center"/>
                                </div>
                                <div className="w-[45%]">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Jednostka</label>
                                    <select value={manualUnit} onChange={function (e) { return setManualUnit(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold bg-white text-center cursor-pointer">
                                        <option value="szt.">szt.</option><option value="kg">kg</option><option value="mb">mb</option><option value="m²">m²</option><option value="m³">m³</option><option value="kpl.">kpl.</option><option value="opak.">opak.</option>
                                    </select>
                                </div>
                            </div>
                            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-orange-50/80 border border-orange-200 cursor-pointer hover:bg-orange-100/80 transition">
                                <input type="checkbox" checked={manualIsPermanent} onChange={function (e) {
                var checked = e.target.checked;
                setManualIsPermanent(checked);
                if (!checked) {
                    setManualLocation("");
                    setManualCategory("");
                    setManualSubcategory("");
                }
            }} className="w-4 h-4 mt-0.5 text-orange-600 rounded border-slate-300 focus:ring-orange-500"/>
                                <div className="flex flex-col">
                                    <span className="text-xs font-bold text-slate-800">
                                        Dodaj do stałych pozycji w dziale Drobnica / Materiały
                                    </span>
                                    <span className="text-[10px] text-slate-500 leading-tight">
                                        {manualIsPermanent ? "Pozycja zostanie na stałe w bazie magazynu" : "Wpis doraźny (zostanie usunięty z bazy po rozliczeniu/zwrocie)"}
                                    </span>
                                </div>
                            </label>
                            {renderManualPermanentSettings("orange")}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={function () { setIsManualModalOpen(false); resetManualFields(); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmManualAdd} className="flex-1 py-3 bg-orange-500 text-white font-black rounded-xl hover:bg-orange-600 shadow-md transition">Zatwierdź</button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL 2: ZGŁOSZENIE ZWROTU APLIKACYJNEGO */}
            {isReturnModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-[95vw] h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-6 bg-slate-50 border-b flex justify-between items-center">
                            <div>
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                    <h2 className="text-2xl font-black text-blue-600">Zgłoś Zwrot Sprzętu</h2>
                                    <button type="button" onClick={function () { return alert("\uD83E\uDD16 KONTROLA I OCENA SYSTEMOWA PESAM AI\n\n" +
                "Zgodnie z bezpo\u015Brednim zaleceniem Dyrekcji oraz Prezesa firmy, ca\u0142y proces zwrotu materia\u0142\u00F3w, osprz\u0119tu i narz\u0119dzi podlega weryfikacji i ocenie przez modu\u0142 sztucznej inteligencji (PESAM AI).\n\n" +
                "Zasady zwrot\u00F3w i konsekwencje dla Kierownik\u00F3w:\n" +
                "1. AI automatycznie weryfikuje kompletno\u015B\u0107 zdawanego sprz\u0119tu (rozlicza osprz\u0119t przypisany przy wydaniu).\n" +
                "2. System wychwytuje i blokuje pr\u00F3by zwo\u017Cenia na magazyn resztek materia\u0142\u00F3w, odpad\u00F3w oraz zniszczonych element\u00F3w niezdatnych do ponownego u\u017Cycia (\u201E\u015Bmieci\u201D).\n" +
                "3. Ka\u017Cda pr\u00F3ba za\u015Bmiecenia magazynu lub zdania niekompletnego sprz\u0119tu generuje automatyczny raport niezgodno\u015Bci wysy\u0142any bezpo\u015Brednio do Szefa i Dyrekcji.\n\n" +
                "Szanujmy czas i porz\u0105dek na magazynie. Zwozimy wy\u0142\u0105cznie sprz\u0119t sprawny, czysty i kompletny!"); }} className="bg-purple-100 hover:bg-purple-200 border border-purple-200 text-purple-800 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider animate-pulse flex items-center gap-1 w-fit transition shadow-sm">
                                        🤖 PESAM AI: Weryfikacja Aktywna (Kliknij po szczegóły)
                                    </button>
                                </div>
                                <p className="text-sm text-slate-500 mt-1">Wybierz co zjeżdża z budowy na magazyn.</p>
                            </div>
                            <button onClick={closeModal} className="text-4xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>
                        <div className="flex-1 flex overflow-hidden">
                            <div className="w-[50%] border-r flex flex-col bg-white">
                                <div className="p-6 border-b bg-blue-50">
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="block text-[11px] font-black text-blue-800 uppercase tracking-widest">1. Z jakiej budowy zwracasz?</label>
                                        <button type="button" onClick={function () {
                fetchDriverDrafts(returnSiteId || undefined);
                setIsDriverDraftsModalOpen(true);
            }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-sm transition active:scale-95">
                                            <span>📲</span>
                                            <span>Wczytaj protokół kierowcy</span>
                                            {driverDrafts.length > 0 && (<span className="bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded-full text-[10px] font-black">
                                                    {driverDrafts.length}
                                                </span>)}
                                        </button>
                                    </div>
                                    <select value={returnSiteId} onChange={function (e) {
                var val = e.target.value;
                setReturnSiteId(val);
                setReturnCart([]);
                fetchDriverDrafts(val);
            }} className="w-full p-4 border-2 border-blue-200 rounded-xl outline-none focus:border-blue-500 font-bold bg-white">
                                        <option value="" disabled>-- Wybierz budowę --</option>
                                        {userSites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                                    </select>
                                    <div className="mt-4 flex gap-2 bg-blue-100/50 p-1 rounded-xl w-fit border border-blue-200">
                                        <button onClick={function () { return setReturnActiveTab("UNIQUE"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(returnActiveTab === 'UNIQUE' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500')}>NARZĘDZIA</button>
                                        <button onClick={function () { return setReturnActiveTab("BULK"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(returnActiveTab === 'BULK' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500')}>RUSZTOWANIA</button>
                                        <button onClick={function () { return setReturnActiveTab("OTHER"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(returnActiveTab === 'OTHER' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500')}>DROBNICA / OSPRZĘT</button>
                                        <button onClick={function () { return setReturnActiveTab("BHP"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(returnActiveTab === 'BHP' ? 'bg-purple-600 text-white shadow-sm' : 'text-purple-700 hover:bg-purple-100')}>🦺 SPRZĘT BHP</button>
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                                    {!returnSiteId ? (<div className="text-center p-10 text-slate-400">Wybierz budowę z listy powyżej.</div>) : filteredReturnInventory.length === 0 ? (<div className="text-center p-10 text-slate-400">Brak dostępnego sprzętu w tej kategorii.</div>) : filteredReturnInventory.map(function (item) { return (<div key={item.id} className="flex justify-between items-center p-3 border rounded-xl bg-white hover:border-blue-300 transition shadow-sm">
                                            <div>
                                                <p className="font-bold text-sm text-slate-800">
                                                    {item.name}
                                                    {item.inventoryNumber && <span className="text-blue-600 font-mono ml-2 font-bold text-sm">Nr Mag: {item.inventoryNumber}</span>}
                                                </p>
                                                <p className="text-[11px] font-mono text-slate-500">
                                                    Na budowie (Dostępne): <b className="text-blue-600">{item.availableToReturn}</b> {item.unit || "szt."}
                                                </p>
                                            </div>
                                            <button onClick={function () { return addToReturnCart(item); }} className="bg-slate-100 hover:bg-blue-600 hover:text-white text-blue-600 w-10 h-10 rounded-lg font-black text-xl transition">+</button>
                                        </div>); })}
                                </div>
                            </div>
                            <div className="w-[50%] flex flex-col bg-white">
                                <div className="p-6 border-b bg-white flex justify-between items-center">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest">2. Koszyk Zwrotu</label>
                                    <div className="flex items-center gap-2">
                                        <button type="button" onClick={function () { return setIsResidualModalOpen(true); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm border flex items-center gap-1.5 ".concat(returnResidualNotes.trim()
                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-400'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300')}>
                                            <span>🧱</span> Pozostałości budowlane
                                            {returnResidualNotes.trim() && <span className="w-2 h-2 rounded-full bg-amber-600 animate-pulse"></span>}
                                        </button>
                                        <button onClick={function () { setManualName(""); setManualQty(""); setIsReturnManualModalOpen(true); }} className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm border border-blue-200">
                                            + Dodaj z palca (Wpis Ręczny)
                                        </button>
                                    </div>
                                </div>
                                <div className="flex-1 p-6 overflow-y-auto">
                                    {/* KROK 1: KARTA ZADEKLAROWANYCH POZOSTAŁOŚCI BUDOWLANYCH */}
                                    {returnResidualNotes.trim() && (<div className="p-4 border-2 border-amber-300 bg-amber-50/90 rounded-2xl shadow-sm mb-4">
                                            <div className="flex justify-between items-center mb-1.5 flex-wrap gap-2">
                                                <span className="text-xs font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                                                    <span>🧱</span> Zadeklarowane pozostałości budowlane:
                                                </span>
                                                <div className="flex items-center gap-1.5">
                                                    <button type="button" disabled={isParsingReturnResiduals} onClick={handleParseReturnResiduals} className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-black shadow transition flex items-center gap-1">
                                                        {isParsingReturnResiduals ? "⏳ AI analizuje..." : "✨ Rozpoznaj pozycje (AI)"}
                                                    </button>
                                                    <button type="button" onClick={function () { return setIsResidualModalOpen(true); }} className="text-[11px] font-bold text-amber-900 hover:bg-amber-200 px-2 py-0.5 bg-amber-100 rounded transition">
                                                        Edytuj
                                                    </button>
                                                    <button type="button" onClick={function () { return setReturnResidualNotes(""); }} className="text-[11px] font-bold text-red-600 hover:bg-red-100 px-2 py-0.5 bg-white/70 rounded transition">
                                                        Usuń
                                                    </button>
                                                </div>
                                            </div>
                                            <p className="text-xs text-slate-800 italic bg-white/90 p-2.5 rounded-xl border border-amber-200 font-medium whitespace-pre-wrap">
                                                "{returnResidualNotes}"
                                            </p>
                                            <p className="text-[10px] text-amber-800 mt-1.5 font-semibold flex items-center gap-1">
                                                <span>ℹ️</span> Notatka zostanie zapisana w protokole. Kliknij "Rozpoznaj pozycje (AI)", aby utworzyć z niej edytowalne pozycje w koszyku.
                                            </p>
                                        </div>)}

                                    {returnCart.length === 0 && !returnResidualNotes.trim() ? (<div className="text-center p-10 text-slate-400 border-2 border-dashed rounded-xl">Wybierz przedmioty z lewej strony lub dodaj ręcznie / pozostałości</div>) : (<div className="space-y-3">
                                            {returnCart.map(function (cItem) { return (<div key={cItem.dbId} className={"p-4 border rounded-xl shadow-sm ".concat(cItem.isResidual ? 'bg-amber-50/80 border-amber-300' : cItem.isManual ? 'bg-blue-50 border-blue-200' : 'bg-slate-50')}>
                                                    <div className="flex items-start justify-between gap-4 mb-2">
                                                        <div className="flex-1">
                                                            {cItem.type === "UNIQUE" && cItem.accessories && cItem.accessories.length > 0 && (<label className={"flex items-center gap-2 mb-3 p-2 rounded-lg cursor-pointer border transition ".concat(cItem.isReturningMainItem !== false ? 'bg-blue-50 border-blue-200' : 'bg-slate-100 border-slate-300')}>
                                                                    <input type="checkbox" checked={cItem.isReturningMainItem !== false} onChange={function (e) { return setReturnCart(returnCart.map(function (i) { return i.dbId === cItem.dbId ? __assign(__assign({}, i), { isReturningMainItem: e.target.checked }) : i; })); }} className="w-5 h-5 text-blue-600 rounded border-slate-300"/>
                                                                    <span className={"text-xs font-bold ".concat(cItem.isReturningMainItem !== false ? 'text-blue-800' : 'text-slate-500')}>
                                                                        {cItem.isReturningMainItem !== false ? "✅ Zwracam główne urządzenie" : "⚠️ Urządzenie zostaje (Zwracam sam osprzęt)"}
                                                                    </span>
                                                                </label>)}
                                                            <p className={"font-bold text-sm text-slate-800 ".concat(cItem.isReturningMainItem === false ? 'opacity-40 line-through' : '')}>
                                                                {cItem.name}
                                                                {cItem.isResidual && <span className="ml-2 text-[9px] bg-amber-200 text-amber-950 px-2 py-0.5 rounded font-black uppercase border border-amber-400">🧱 Resztki (AI)</span>}
                                                                {cItem.isManual && !cItem.isResidual && <span className="ml-2 text-[9px] bg-blue-200 text-blue-800 px-2 rounded uppercase border border-blue-300">Ręczny</span>}
                                                                {!cItem.isManual && cItem.inventoryNumber && <span className={"text-slate-500 font-mono ml-2 font-bold ".concat(cItem.isReturningMainItem === false ? 'opacity-40' : '')}>Nr Mag: {cItem.inventoryNumber}</span>}
                                                            </p>
                                                            {cItem.type === "UNIQUE" && cItem.isReturningMainItem !== false && (<select value={cItem.declaredStatus} onChange={function (e) { return setReturnCart(returnCart.map(function (i) { return i.dbId === cItem.dbId ? __assign(__assign({}, i), { declaredStatus: e.target.value }) : i; })); }} className="text-xs p-1 border rounded bg-white text-slate-700 outline-none">
                                                                    <option value="sprawne">✅ Sprawne</option>
                                                                    <option value="do przeglądu">⚠️ Do przeglądu</option>
                                                                    <option value="uszkodzone">❌ Uszkodzone</option>
                                                                </select>)}
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            {cItem.type === "BULK" || cItem.isManual ? (<div className="flex items-center gap-1">
                                                                    <input type="number" min="0.01" step="any" max={cItem.isManual ? undefined : cItem.maxQty} value={cItem.returnQty} onChange={function (e) { return setReturnCart(returnCart.map(function (i) { return i.dbId === cItem.dbId ? __assign(__assign({}, i), { returnQty: Number(e.target.value) }) : i; })); }} className="w-16 p-2 border rounded-lg text-center font-bold outline-none"/>
                                                                    <span className="text-[10px] text-slate-500 font-bold">{cItem.unit || "szt."}</span>
                                                                </div>) : <span className="font-bold text-sm bg-white px-3 py-2 rounded-lg border">1 szt.</span>}
                                                            <button onClick={function () { return setReturnCart(returnCart.filter(function (i) { return i.dbId !== cItem.dbId; })); }} className="bg-red-100 text-red-600 hover:bg-red-500 hover:text-white transition w-8 h-8 rounded-lg font-bold">&times;</button>
                                                        </div>
                                                    </div>
                                                    {cItem.accessories && cItem.accessories.length > 0 && (<div className="mt-4 pl-4 border-l-4 border-orange-400 bg-orange-50/80 p-3 rounded-r-xl">
                                                            <p className="text-[10px] font-black text-orange-800 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                                                <span>⚠️</span> Powiązany osprzęt (Zaznacz co zwracasz)
                                                            </p>
                                                            <div className="space-y-2">
                                                                {cItem.accessories.map(function (acc, idx) { return (<label key={idx} className={"flex items-center gap-3 cursor-pointer p-2 rounded-lg transition-colors border ".concat(acc.isReturning ? 'bg-orange-100 border-orange-300' : 'bg-white border-slate-200 hover:border-orange-300')}>
                                                                        <input type="checkbox" checked={acc.isReturning || false} onChange={function (e) {
                                // Aktualizacja zmuszająca React do przerysowania
                                setReturnCart(function (prevCart) { return prevCart.map(function (cartItem) {
                                    if (cartItem.dbId === cItem.dbId) {
                                        var newAccessories = __spreadArray([], cartItem.accessories, true);
                                        newAccessories[idx] = __assign(__assign({}, newAccessories[idx]), { isReturning: e.target.checked });
                                        return __assign(__assign({}, cartItem), { accessories: newAccessories });
                                    }
                                    return cartItem;
                                }); });
                            }} className="w-5 h-5 text-orange-600 rounded border-slate-300 focus:ring-orange-500"/>
                                                                        <span className={"text-sm font-semibold ".concat(acc.isReturning ? 'text-orange-900' : 'text-slate-600')}>
                                                                            {acc.name} <span className="font-normal opacity-70">({acc.quantity} szt.)</span>
                                                                        </span>
                                                                    </label>); })}
                                                            </div>
                                                        </div>)}
                                                </div>); })}
                                        </div>)}
                                </div>
                                <div className="p-6 border-t bg-slate-50 flex gap-4">
                                    <button onClick={closeModal} className="w-1/3 py-4 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl">ANULUJ</button>
                                    <button onClick={handleReturnSubmit} disabled={isSubmitting || (returnCart.length === 0 && !returnResidualNotes.trim())} className="w-2/3 py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl text-lg shadow-xl disabled:bg-slate-300">WYŚLIJ ZGŁOSZENIE ZWROTU</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Pozostałości budowlane dla protokołu zwrotu (Kierownik) */}
            {isResidualModalOpen && (<div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-fade-in border-2 border-amber-300">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-lg font-black text-amber-950 flex items-center gap-2">
                                <span>🧱</span> Pozostałości budowlane / Resztki z budowy
                            </h3>
                            <button type="button" onClick={function () { return setIsResidualModalOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-700 leading-none">
                                &times;
                            </button>
                        </div>
                        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                            Wpisz jednym ciągiem lub podyktuj to, co zwracasz w resztkach, otwartych workach, napoczętej chemii budowlanej itp.
                            <br />
                            <span className="text-[11px] text-amber-800 font-semibold">
                                Przykład: "4 worki cementu po połowie, 2 regipsy, 3 worki szpachli, pół wiadra gruntu"
                            </span>
                        </p>
                        <div className="mb-4">
                            <textarea rows={4} value={returnResidualNotes} onChange={function (e) { return setReturnResidualNotes(e.target.value); }} placeholder="Wpisz listę pozostałości jednym ciągiem..." className="w-full p-3 border-2 rounded-xl outline-none focus:border-amber-500 font-medium text-slate-800 text-sm bg-slate-50 focus:bg-white transition"/>
                        </div>
                        <div className="flex gap-3">
                            <button type="button" onClick={function () { return setIsResidualModalOpen(false); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm">
                                Anuluj
                            </button>
                            <button type="button" onClick={function () { return setIsResidualModalOpen(false); }} className="flex-1 py-3 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-xl shadow-md transition text-sm flex items-center justify-center gap-2">
                                <span>✅</span> Zapisz notatkę zwrotu
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Wpis ręczny dla protokołu zwrotu (Aplikacyjnego) */}
            {isReturnManualModalOpen && (<div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 animate-fade-in border border-blue-300">
                        <h3 className="text-lg font-black text-blue-700 mb-4 flex items-center gap-2"><span>📝</span> Dodaj wpis z palca</h3>
                        <div className="space-y-4 mb-6">
                            <div>
                                <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Nazwa</label>
                                <input type="text" value={manualName} onChange={function (e) { return setManualName(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold"/>
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Zwracana Ilość</label>
                                    <input type="number" min="0.01" step="any" value={manualQty} onChange={function (e) { return setManualQty(e.target.value === "" ? "" : Number(e.target.value)); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-blue-500 font-bold text-center"/>
                                </div>
                                <div className="w-[45%]">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Jednostka</label>
                                    <select value={manualUnit} onChange={function (e) { return setManualUnit(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold bg-white text-center cursor-pointer">
                                        <option value="szt.">szt.</option><option value="kg">kg</option><option value="mb">mb</option><option value="m²">m²</option><option value="m³">m³</option><option value="kpl.">kpl.</option><option value="opak.">opak.</option>
                                    </select>
                                </div>
                            </div>
                            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/80 border border-blue-200 cursor-pointer hover:bg-blue-100/80 transition">
                                <input type="checkbox" checked={manualIsPermanent} onChange={function (e) {
                var checked = e.target.checked;
                setManualIsPermanent(checked);
                if (!checked) {
                    setManualLocation("");
                    setManualCategory("");
                    setManualSubcategory("");
                }
            }} className="w-4 h-4 mt-0.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500"/>
                                <div className="flex flex-col">
                                    <span className="text-xs font-bold text-slate-800">
                                        Dodaj do stałych pozycji w dziale Drobnica / Materiały
                                    </span>
                                    <span className="text-[10px] text-slate-500 leading-tight">
                                        {manualIsPermanent ? "Pozycja zostanie na stałe w bazie magazynu" : "Wpis doraźny (zostanie usunięty z bazy po rozliczeniu/zwrocie)"}
                                    </span>
                                </div>
                            </label>
                            {renderManualPermanentSettings("blue")}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={function () { setIsReturnManualModalOpen(false); resetManualFields(); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmReturnManualAdd} className="flex-1 py-3 bg-blue-600 text-white font-black rounded-xl hover:bg-blue-700 shadow-md transition">Dodaj</button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL: WPROWADŹ ZWROT Z PAPIERU */}
            {isPaperReturnModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-[95vw] h-[90vh] flex flex-col overflow-hidden animate-fade-in border border-orange-200">
                        <div className="p-6 bg-orange-50 border-b border-orange-200 flex justify-between items-center">
                            <div>
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                    <h2 className="text-2xl font-black text-orange-700">Wprowadź Zwrot (Z papieru)</h2>
                                    <button type="button" onClick={function () { return alert("\uD83E\uDD16 KONTROLA I OCENA SYSTEMOWA PESAM AI\n\n" +
                "Zgodnie z bezpo\u015Brednim zaleceniem Dyrekcji oraz Prezesa firmy, ca\u0142y proces zwrotu materia\u0142\u00F3w, osprz\u0119tu i narz\u0119dzi podlega weryfikacji i ocenie przez modu\u0142 sztucznej inteligencji (PESAM AI).\n\n" +
                "Zasady zwrot\u00F3w i konsekwencje dla Kierownik\u00F3w:\n" +
                "1. AI automatycznie weryfikuje kompletno\u015B\u0107 zdawanego sprz\u0119tu (rozlicza osprz\u0119t przypisany przy wydaniu).\n" +
                "2. System wychwytuje i blokuje pr\u00F3by zwo\u017Cenia na magazyn resztek materia\u0142\u00F3w, odpad\u00F3w oraz zniszczonych element\u00F3w niezdatnych do ponownego u\u017Cycia (\u201E\u015Bmieci\u201D).\n" +
                "3. Ka\u017Cda pr\u00F3ba za\u015Bmiecenia magazynu lub zdania niekompletnego sprz\u0119tu generuje automatyczny raport niezgodno\u015Bci wysy\u0142any bezpo\u015Brednio do Szefa i Dyrekcji.\n\n" +
                "Szanujmy czas i porz\u0105dek na magazynie. Zwozimy wy\u0142\u0105cznie sprz\u0119t sprawny, czysty i kompletny!"); }} className="bg-purple-100 hover:bg-purple-200 border border-purple-200 text-purple-800 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider animate-pulse flex items-center gap-1 w-fit transition shadow-sm">
                                        🤖 PESAM AI: Weryfikacja Aktywna (Kliknij po szczegóły)
                                    </button>

                                    {/* Przycisk podglądu zwrotów głosowych z placu */}
                                    <button type="button" onClick={function () {
                fetchVoiceReturns();
                setIsVoiceReturnsModalOpen(true);
            }} className={"px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-sm border cursor-pointer active:scale-95 ".concat(voiceReturns.length > 0
                ? "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500 animate-pulse"
                : "bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border-indigo-300")} title="Pokaż protokoły i materiały zgłoszone głosowo z placu">
                                        <span>🎙️</span>
                                        <span>Zgłoszenia z głosu {voiceReturns.length > 0 ? "(".concat(voiceReturns.length, ")") : ""}</span>
                                    </button>
                                </div>
                                <p className="text-sm text-orange-600 mt-1">Przepisz fizyczny dokument. Protokół od razu zostanie zaakceptowany i sprzęt wróci na magazyn.</p>
                            </div>
                            <button onClick={closeModal} className="text-4xl text-orange-400 hover:text-orange-800 leading-none">&times;</button>
                        </div>

                        {/* Baner informacyjny o nagraniach głosowych z placu */}
                        {voiceReturns.length > 0 && (<div className="bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 border-b border-indigo-700/60 px-6 py-2.5 flex items-center justify-between text-xs text-indigo-100 gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-xl animate-bounce">🎙️</span>
                                    <div className="min-w-0">
                                        <span className="font-black text-amber-300 mr-1.5 uppercase tracking-wide">
                                            Zgłoszenia z placu bez protokołu:
                                        </span>
                                        <span className="text-slate-200">
                                            Magazynierzy zgłosili głosowo <strong>{voiceReturns.length}</strong> {voiceReturns.length === 1 ? "zwrot" : "zwroty"}.
                                        </span>
                                        {paperReturnSiteId && (function () {
                    var currentSite = sites.find(function (s) { return s.id === paperReturnSiteId; });
                    if (!currentSite)
                        return null;
                    var matchCount = voiceReturns.filter(function (vr) {
                        return vr.siteName && (vr.siteName.toLowerCase().includes(currentSite.name.toLowerCase()) ||
                            currentSite.name.toLowerCase().includes(vr.siteName.toLowerCase()));
                    }).length;
                    if (matchCount > 0) {
                        return (<span className="ml-2 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full font-bold text-[10px]">
                                                        ✓ {matchCount} pasuje do wybranej budowy: {currentSite.name}
                                                    </span>);
                    }
                    return null;
                })()}
                                    </div>
                                </div>
                                <button type="button" onClick={function () {
                    fetchVoiceReturns();
                    setIsVoiceReturnsModalOpen(true);
                }} className="bg-indigo-600 hover:bg-indigo-500 text-white font-black px-3.5 py-1.5 rounded-xl shadow-md text-xs transition active:scale-95 flex items-center gap-1.5 shrink-0">
                                    <span>👁️ Zobacz nagrania głosowe</span>
                                    <span>→</span>
                                </button>
                            </div>)}
                        <div className="flex-1 flex overflow-hidden">
                            {/* LEWA STRONA */}
                            <div className="w-[45%] border-r flex flex-col bg-white">
                                <div className="p-6 border-b bg-orange-50/50">
                                    <label className="block text-[11px] font-black text-orange-800 uppercase tracking-widest mb-2">1. Wybierz Budowę</label>
                                    <select value={paperReturnSiteId} onChange={function (e) {
                var val = e.target.value;
                setPaperReturnSiteId(val);
                setPaperReturnCart([]);
            }} className="w-full p-4 border-2 border-orange-200 rounded-xl outline-none focus:border-orange-500 font-bold bg-white mb-4">
                                        <option value="" disabled>-- Wybierz budowę / Cel --</option>
                                        {sites.map(function (s) { return (<option key={s.id} value={s.id}>
                                                {s.name} {s.location === "Wpis ręczny" ? "(Prywatne / Ręczne)" : s.status === "ZAKOŃCZONA" ? "(Zakończona)" : ""}
                                            </option>); })}
                                    </select>
                                    <div className="flex gap-2 bg-orange-100/50 p-1 rounded-xl w-fit border border-orange-200 mb-3">
                                        <button onClick={function () { return setPaperReturnActiveTab("UNIQUE"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(paperReturnActiveTab === 'UNIQUE' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500')}>NARZĘDZIA</button>
                                        <button onClick={function () { return setPaperReturnActiveTab("BULK"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(paperReturnActiveTab === 'BULK' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500')}>RUSZTOWANIA</button>
                                        <button onClick={function () { return setPaperReturnActiveTab("OTHER"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(paperReturnActiveTab === 'OTHER' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500')}>DROBNICA / OSPRZĘT</button>
                                        <button onClick={function () { return setPaperReturnActiveTab("BHP"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(paperReturnActiveTab === 'BHP' ? 'bg-purple-600 text-white shadow-sm' : 'text-purple-700 hover:bg-purple-100')}>🦺 SPRZĘT BHP</button>
                                    </div>

                                    {/* WYSZUKIWARKA RATUNKOWA */}
                                    {paperReturnActiveTab === "UNIQUE" && (<div className="flex gap-2">
                                            <input type="text" placeholder="Szukaj nazwy..." value={paperSearchName} onChange={function (e) { return setPaperSearchName(e.target.value); }} className="w-full p-2 border rounded-lg text-sm bg-white outline-none focus:border-orange-400"/>
                                            <input type="text" placeholder="Nr Mag..." value={paperSearchInvNumber} onChange={function (e) { return setPaperSearchInvNumber(e.target.value); }} className="w-1/2 p-2 border rounded-lg text-sm bg-white outline-none focus:border-orange-400 font-mono"/>
                                        </div>)}
                                </div>
                                <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                                    {!paperReturnSiteId ? (<div className="text-center p-10 text-slate-400">Wybierz budowę, by zobaczyć co na niej jest.</div>) : filteredPaperInventory.length === 0 ? (<div className="text-center p-10 text-slate-400">Brak sprzętu na budowie.</div>) : (filteredPaperInventory.map(function (item) {
                var _a, _b;
                var isFormallyOnSite = item.availableToReturn > 0;
                return (<div key={item.id} className={"flex justify-between items-center p-3 border rounded-xl shadow-sm transition ".concat(isFormallyOnSite ? 'bg-white hover:border-orange-300' : 'bg-red-50 border-red-200')}>
                                                    <div>
                                                        <p className="font-bold text-sm text-slate-800">
                                                            {item.name}
                                                            {item.inventoryNumber && <span className="text-orange-600 font-mono ml-2 font-bold text-sm">Nr Mag: {item.inventoryNumber}</span>}
                                                        </p>
                                                        {paperReturnSiteId && item.type === "BULK" && (<p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                                                Na budowie: <b className="text-orange-700 font-bold text-xs">{(((_a = item.allocations) === null || _a === void 0 ? void 0 : _a[paperReturnSiteId]) || 0)} {item.unit || "szt."}</b>
                                                                {lockedInPending[item.id] > 0 && <span className="text-slate-400 font-normal"> (w tym {lockedInPending[item.id]} w toku)</span>}
                                                            </p>)}
                                                        {paperReturnSiteId && item.type === "UNIQUE" && (<p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                                                Wg systemu na: <b className={item.currentLocation === ((_b = sites.find(function (s) { return s.id === paperReturnSiteId; })) === null || _b === void 0 ? void 0 : _b.name) ? "text-green-700 font-bold" : "text-red-600 font-bold"}>{item.currentLocation || "MAGAZYN"}</b>
                                                            </p>)}
                                                    </div>
                                                    <button onClick={function () { return addToPaperReturnCart(__assign(__assign({}, item), { availableToReturn: isFormallyOnSite ? item.availableToReturn : 1 })); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition ".concat(isFormallyOnSite ? 'bg-orange-100 hover:bg-orange-500 text-orange-700 hover:text-white' : 'bg-red-500 text-white hover:bg-red-600 shadow')}>
                                                        {isFormallyOnSite ? "Dodaj do zwrotu" : "Wymuś Zwrot"}
                                                    </button>
                                                </div>);
            }))}
                                </div>
                            </div>

                            {/* PRAWA STRONA */}
                            <div className="w-[55%] flex flex-col bg-white">
                                <div className="p-4 border-b bg-white flex flex-col gap-3">
                                    <div className="flex gap-4 items-start">
                                        <div className="w-1/4">
                                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Data z Kwitu</label>
                                            <input type="date" value={paperDocDate} onChange={function (e) { return setPaperDocDate(e.target.value); }} className="w-full p-2 text-sm border-2 rounded-lg outline-none focus:border-orange-500 font-bold bg-slate-50"/>
                                        </div>

                                        <div className="flex-1">
                                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Źródło dokumentu
                                            </label>
                                            <div className="flex gap-1.5">
                                                <button onClick={function () { return setPaperDocSource("KIEROWNIK"); }} className={"flex-1 py-2 px-2 rounded-lg text-[10px] font-black border-2 transition text-center leading-tight ".concat(paperDocSource === "KIEROWNIK"
                ? "bg-green-600 text-white border-green-600 shadow-sm"
                : "bg-white text-slate-500 border-slate-200 hover:border-green-400 hover:text-green-700")}>
                                                    📋 Kierownik
                                                </button>
                                                <button onClick={function () { return setPaperDocSource("KIEROWCA"); }} className={"flex-1 py-2 px-2 rounded-lg text-[10px] font-black border-2 transition text-center leading-tight ".concat(paperDocSource === "KIEROWCA"
                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                : "bg-white text-slate-500 border-slate-200 hover:border-blue-400 hover:text-blue-700")}>
                                                    🚛 Kierowca
                                                </button>
                                                <button onClick={function () { return setPaperDocSource("BRAK_PROTOKOLU"); }} className={"flex-1 py-2 px-2 rounded-lg text-[10px] font-black border-2 transition text-center leading-tight ".concat(paperDocSource === "BRAK_PROTOKOLU"
                ? "bg-red-500 text-white border-red-500 shadow-sm"
                : "bg-white text-slate-500 border-slate-200 hover:border-red-400 hover:text-red-600")}>
                                                    ⚠️ Brak
                                                </button>
                                            </div>
                                        </div>

                                        <div className="flex-1">
                                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                                                Nr dokumentu / Uwagi (Opcj.)
                                            </label>
                                            <input type="text" placeholder={paperDocSource === "BRAK_PROTOKOLU" ? "Wpisz numer lub zostaw puste..." : "np. WZ 12/05/2026"} value={paperDocReference} onChange={function (e) { return setPaperDocReference(e.target.value); }} className="w-full p-2 text-sm border-2 rounded-lg outline-none focus:border-orange-500 font-bold bg-slate-50"/>
                                        </div>
                                    </div>

                                    {paperDocSource === "BRAK_PROTOKOLU" && (<div className="bg-red-50 border border-red-200 rounded-lg p-2 text-[11px] text-red-700 font-bold flex items-center gap-2">
                                            <span>⚠️ System powiadomi kierownictwo o braku protokołu.</span>
                                        </div>)}
                                </div>

                                <div className="flex justify-between items-center px-4 py-2.5 bg-slate-100 border-b border-slate-200">
                                    <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">Koszyk Zwrotu</span>
                                    <div className="flex gap-2">
                                        <button type="button" onClick={function () {
                fetchVoiceReturns();
                setIsVoiceReturnsModalOpen(true);
            }} className={"px-3 py-1.5 rounded-lg text-[11px] font-black transition shadow-sm border flex items-center gap-1 active:scale-95 ".concat(voiceReturns.length > 0
                ? "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500 animate-pulse"
                : "bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200")} title="Podgląd zgłoszeń głosowych z placu bez protokołu">
                                            <span>🎙️</span> Z głosu {voiceReturns.length > 0 && "(".concat(voiceReturns.length, ")")}
                                        </button>
                                        <label className="bg-orange-100 hover:bg-orange-200 text-orange-800 px-3 py-1.5 rounded-lg text-[11px] font-bold transition shadow-sm border border-orange-200 cursor-pointer flex items-center gap-1">
                                            📸 Zdjęcia {returnPhotos.length > 0 && "(".concat(returnPhotos.length, ")")}
                                            <input type="file" multiple accept="image/*" onChange={handlePhotoSelect} className="hidden"/>
                                        </label>
                                        <button type="button" onClick={function () { return setIsPaperResidualModalOpen(true); }} className={"px-3 py-1.5 rounded-lg text-[11px] font-black transition shadow-sm border flex items-center gap-1 ".concat(paperResidualNotes.trim()
                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-400'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300')}>
                                            <span>🧱</span> Pozostałości budowlane
                                            {paperResidualNotes.trim() && <span className="w-2 h-2 rounded-full bg-amber-600 animate-pulse"></span>}
                                        </button>
                                        <button onClick={function () { setManualName(""); setManualQty(""); setIsPaperManualModalOpen(true); }} className="bg-white hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-[11px] font-bold transition shadow-sm border border-slate-300">
                                            + Dodaj z palca
                                        </button>
                                    </div>
                                </div>

                                {returnPhotos.length > 0 && (<div className="px-4 py-2 border-b bg-slate-50">
                                        <div className="flex gap-2 overflow-x-auto pb-1">
                                            {returnPhotos.map(function (photo, index) { return (<div key={index} className="relative w-12 h-12 shrink-0 rounded border bg-white shadow-sm overflow-hidden flex items-center justify-center">
                                                    <img src={URL.createObjectURL(photo)} alt="preview" className="object-cover w-full h-full"/>
                                                    <button onClick={function () { return removePhoto(index); }} className="absolute top-0.5 right-0.5 bg-red-500 text-white w-4 h-4 rounded-full text-[10px] font-bold leading-none flex items-center justify-center">&times;</button>
                                                </div>); })}
                                        </div>
                                        {(paperResidualNotes.trim() || paperReturnCart.length > 0) && (<button type="button" disabled={isVerifyingPaperPhoto} onClick={handleVerifyPaperPhotoWithAi} className="mt-2 w-full py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-[11px] font-black rounded-lg shadow transition flex items-center justify-center gap-1.5">
                                                {isVerifyingPaperPhoto ? "⏳ AI analizuje zdjęcia ładunku..." : "🔍 Zweryfikuj zdjęcia z notatką (AI Gemini)"}
                                            </button>)}
                                        {paperAiPhotoReport && (<div className={"mt-2 p-2.5 rounded-lg border text-xs ".concat(paperAiPhotoReport.verdict === 'ZGODNY' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900')}>
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="font-black text-[10px] uppercase tracking-wide">
                                                        {paperAiPhotoReport.verdict === 'ZGODNY' ? '✅ Wynik AI: ZGODNY' : '⚠️ Wynik AI: ROZBIEŻNOŚĆ / UWAGI'}
                                                    </span>
                                                    <button onClick={function () { return setPaperAiPhotoReport(null); }} className="text-[10px] text-slate-400 hover:text-slate-600">&times; Zamknij</button>
                                                </div>
                                                <p className="text-[11px] mb-1">{paperAiPhotoReport.summary}</p>
                                                {paperAiPhotoReport.detectedItems && paperAiPhotoReport.detectedItems.length > 0 && (<div className="text-[10px] font-mono text-slate-600 bg-white/60 p-1 rounded mb-1">
                                                        <b>Wykryto na zdjęciu:</b> {paperAiPhotoReport.detectedItems.join(", ")}
                                                    </div>)}
                                                {paperAiPhotoReport.recommendations && (<p className="text-[10px] text-purple-700 font-semibold italic">💡 {paperAiPhotoReport.recommendations}</p>)}
                                            </div>)}
                                    </div>)}

                                <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-2">
                                    {/* KROK 1: KARTA ZADEKLAROWANYCH POZOSTAŁOŚCI BUDOWLANYCH */}
                                    {paperResidualNotes.trim() && (<div className="p-3 bg-amber-50 border-2 border-amber-200 rounded-xl mb-3 shadow-sm animate-fade-in">
                                            <div className="flex justify-between items-center mb-1 flex-wrap gap-2">
                                                <span className="text-[11px] font-black text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                                                    <span>🧱</span> Zadeklarowane pozostałości budowlane:
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <button type="button" onClick={function () { return setIsPaperResidualModalOpen(true); }} className="text-amber-800 hover:text-amber-950 font-bold text-xs underline">
                                                        Edytuj notatkę
                                                    </button>
                                                    <button type="button" disabled={isParsingPaperResiduals} onClick={handleParsePaperResiduals} className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-black shadow transition flex items-center gap-1.5">
                                                        {isParsingPaperResiduals ? "⏳ AI analizuje..." : "✨ Rozpoznaj pozycje (AI)"}
                                                    </button>
                                                </div>
                                            </div>
                                            <p className="text-xs text-amber-900 italic font-mono bg-white/80 p-2 rounded border border-amber-200 whitespace-pre-wrap">
                                                {paperResidualNotes}
                                            </p>
                                        </div>)}

                                    {paperReturnCart.length === 0 && !paperResidualNotes.trim() ? (<div className="text-center p-8 text-slate-400 border-2 border-dashed rounded-xl">Wybierz pozycje z lewej strony lub dodaj ręcznie.</div>) : (paperReturnCart.map(function (cItem) { return (<div key={cItem.cartItemId} className={"p-3 border rounded-xl shadow-sm bg-white ".concat(cItem.isManual ? 'border-dashed border-orange-300' : 'border-slate-200')}>
                                                <div className="flex justify-between items-start mb-2">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-3 flex-wrap">
                                                            {cItem.type === "UNIQUE" && cItem.accessories && cItem.accessories.length > 0 && (<label className={"w-full flex items-center gap-2 mb-2 p-2 rounded-lg cursor-pointer border transition ".concat(cItem.isReturningMainItem !== false ? 'bg-orange-50 border-orange-200' : 'bg-slate-100 border-slate-300')}>
                                                                    <input type="checkbox" checked={cItem.isReturningMainItem !== false} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'isReturningMainItem', e.target.checked); }} className="w-5 h-5 text-orange-600 rounded border-slate-300"/>
                                                                    <span className={"text-xs font-bold ".concat(cItem.isReturningMainItem !== false ? 'text-orange-800' : 'text-slate-500')}>
                                                                        {cItem.isReturningMainItem !== false ? "✅ Zwracam główne urządzenie" : "⚠️ Urządzenie zostaje na budowie (Zwracam sam osprzęt)"}
                                                                    </span>
                                                                </label>)}
                                                            {cItem.isResidual ? (<div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="text-sm">🧱</span>
                                                                    <input type="text" value={cItem.name} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'name', e.target.value); }} className="font-bold text-sm text-slate-800 border-b border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 rounded outline-none focus:bg-white focus:border-amber-600" title="Kliknij, aby doprecyzować nazwę resztki (np. klej do styropianu)"/>
                                                                    <span className="text-[9px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full uppercase border border-amber-300 font-black">
                                                                        Resztki
                                                                    </span>
                                                                </div>) : (<p className={"font-bold text-sm text-slate-800 ".concat(cItem.isReturningMainItem === false ? 'opacity-40 line-through' : '')}>
                                                                    {cItem.name}
                                                                    {cItem.isManual && <span className="ml-2 text-[9px] bg-orange-100 text-orange-800 px-2 py-0.5 rounded uppercase border border-orange-200">Ręczny</span>}
                                                                    {!cItem.isManual && cItem.inventoryNumber && <span className={"text-slate-500 font-mono ml-2 font-bold text-sm ".concat(cItem.isReturningMainItem === false ? 'opacity-40' : '')}>Nr Mag: {cItem.inventoryNumber}</span>}
                                                                </p>)}
                                                            {!cItem.isManual && cItem.isReturningMainItem !== false && (<button type="button" onClick={function () { setPaperDebtFormOpenFor(cItem.cartItemId); setPaperDebtName(""); setPaperDebtQty(1); }} className="bg-orange-100 hover:bg-orange-200 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-md text-[10px] font-black tracking-wide transition whitespace-nowrap ml-2 flex items-center gap-1">
                                                                    ⚠️ Zgłoś brak osprzętu
                                                                </button>)}
                                                        </div>
                                                        {!cItem.isManual && <p className={"text-[10px] font-mono text-slate-500 mt-1 ".concat(cItem.isReturningMainItem === false ? 'opacity-40' : '')}>Max do zwrotu: {cItem.maxQty} {cItem.unit}</p>}
                                                    </div>
                                                    <button onClick={function () { return removePaperReturnItem(cItem.cartItemId); }} className="text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2 py-1 rounded text-[10px] font-bold">&times; Usuń</button>
                                                </div>

                                                {/* WYŚWIETLANIE SPODZIEWANEGO OSPRZĘTU SYSTEMOWEGO W ZWROCIE PAPIEROWYM */}
                                                {cItem.accessories && cItem.accessories.length > 0 && (<div className="my-2 pl-3 border-l-2 border-orange-400 bg-orange-50/50 p-2 rounded-r-lg space-y-1.5 text-xs">
                                                        <p className="text-[10px] font-black text-orange-800 uppercase tracking-wider">⚠️ Powiązany osprzęt (Zaznacz co zwrócono):</p>
                                                        {cItem.accessories.map(function (acc, idx) { return (<label key={idx} className="flex items-center gap-2 cursor-pointer p-1 hover:bg-orange-100 rounded transition">
                                                                <input type="checkbox" checked={acc.isReturning} onChange={function (e) {
                            setPaperReturnCart(function (prevCart) { return prevCart.map(function (cartItem) {
                                if (cartItem.cartItemId === cItem.cartItemId) {
                                    var newAcc = __spreadArray([], (cartItem.accessories || []), true);
                                    newAcc[idx] = __assign(__assign({}, newAcc[idx]), { isReturning: e.target.checked });
                                    return __assign(__assign({}, cartItem), { accessories: newAcc });
                                }
                                return cartItem;
                            }); });
                        }} className="w-4 h-4 text-orange-600 rounded border-slate-300 focus:ring-orange-500"/>
                                                                <span className={acc.isReturning ? "text-slate-800 font-semibold" : "text-slate-500 line-through"}>
                                                                    {acc.name} ({acc.quantity || 1} szt.)
                                                                </span>
                                                            </label>); })}
                                                    </div>)}

                                                {/* FORMULARZ INLINE DLA WPISYWANIA BRAKÓW */}
                                                {paperDebtFormOpenFor === cItem.cartItemId && (<div className="my-2 p-2.5 bg-red-50 border border-red-200 rounded-lg space-y-2 text-xs animate-fade-in">
                                                        <p className="font-bold text-red-800">Dopisz brakujący element / osprzęt:</p>
                                                        <div className="flex gap-2">
                                                            <input type="text" placeholder="np. przedłużka, wiertło, osłona..." value={paperDebtName} onChange={function (e) { return setPaperDebtName(e.target.value); }} className="flex-1 p-1.5 border rounded bg-white outline-none focus:border-red-400 font-semibold"/>
                                                            <input type="number" min="1" value={paperDebtQty} onChange={function (e) { return setPaperDebtQty(Number(e.target.value)); }} className="w-16 p-1.5 border rounded bg-white text-center font-bold outline-none"/>
                                                            <button type="button" onClick={function () {
                        if (!paperDebtName.trim())
                            return;
                        var updatedCart = paperReturnCart.map(function (cartItem) {
                            if (cartItem.cartItemId === cItem.cartItemId) {
                                var currentDebts = cartItem.manualDebts || [];
                                return __assign(__assign({}, cartItem), { manualDebts: __spreadArray(__spreadArray([], currentDebts, true), [{ id: Date.now().toString(), name: paperDebtName.trim(), quantity: paperDebtQty }], false) });
                            }
                            return cartItem;
                        });
                        setPaperReturnCart(updatedCart);
                        setPaperDebtFormOpenFor(null);
                        setPaperDebtName("");
                        setPaperDebtQty(1);
                    }} className="bg-red-600 text-white font-bold px-3 py-1 rounded hover:bg-red-700 transition">
                                                                Dodaj
                                                            </button>
                                                            <button type="button" onClick={function () { return setPaperDebtFormOpenFor(null); }} className="text-slate-500 hover:text-slate-700">Anuluj</button>
                                                        </div>
                                                    </div>)}

                                                {/* LISTA DODANYCH BRAKÓW DLA TEGO SPRZĘTU */}
                                                {cItem.manualDebts && cItem.manualDebts.length > 0 && (<div className="my-2 pl-3 border-l-2 border-red-500 bg-red-50/50 p-2 rounded-r-lg space-y-1 text-xs">
                                                        <p className="text-[10px] font-black text-red-800 uppercase tracking-wider">🚨 Zgłoszone braki (Dług budowy):</p>
                                                        {cItem.manualDebts.map(function (debt) { return (<div key={debt.id} className="flex justify-between items-center bg-white p-1 rounded border border-red-100">
                                                                <span className="font-semibold text-slate-800">↳ {debt.name} ({debt.quantity} szt.)</span>
                                                                <button type="button" onClick={function () {
                            var updatedCart = paperReturnCart.map(function (cartItem) {
                                var _a;
                                if (cartItem.cartItemId === cItem.cartItemId) {
                                    return __assign(__assign({}, cartItem), { manualDebts: (_a = cartItem.manualDebts) === null || _a === void 0 ? void 0 : _a.filter(function (d) { return d.id !== debt.id; }) });
                                }
                                return cartItem;
                            });
                            setPaperReturnCart(updatedCart);
                        }} className="text-red-500 hover:text-red-700 font-bold text-[10px] px-1.5">
                                                                    Usuń
                                                                </button>
                                                            </div>); })}
                                                    </div>)}
                                                <div className="flex flex-wrap gap-2 items-center bg-slate-50 p-2 rounded border border-slate-100">
                                                    {cItem.isReturningMainItem === false ? (<span className="text-[11px] font-bold text-slate-400 px-2 uppercase border-r border-slate-200 mr-2">↳ Parametry urządzenia zablokowane</span>) : cItem.type === "BULK" || cItem.isManual ? (<div className="flex items-center gap-3 flex-wrap">
                                                            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-200">
                                                                <label className="text-[10px] text-slate-500 font-bold uppercase">Kwity:</label>
                                                                <input type="number" min="0.01" step="any" value={cItem.declaredQty} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'declaredQty', Number(e.target.value)); }} className="w-12 text-center text-sm font-bold outline-none text-slate-700"/>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 bg-orange-50 px-2 py-1 rounded border border-orange-200">
                                                                <label className="text-[10px] text-orange-800 font-bold uppercase">Fizycznie:</label>
                                                                <input type="number" min="0.01" step="any" max={cItem.isManual ? undefined : cItem.maxQty} value={cItem.receivedQty} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'receivedQty', Number(e.target.value)); }} className="w-12 bg-transparent text-center text-sm font-bold outline-none text-red-600"/>
                                                                <span className="text-[10px] font-bold text-orange-700">{cItem.unit}</span>
                                                            </div>
                                                            {cItem.isResidual && (<div className="flex items-center gap-1.5 bg-amber-50 px-2 py-1 rounded border border-amber-300">
                                                                    <label className="text-[10px] text-amber-900 font-black uppercase">Stan:</label>
                                                                    <select value={cItem.finalStatus} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'finalStatus', e.target.value); }} className="bg-transparent text-[11px] font-bold outline-none text-amber-950 cursor-pointer">
                                                                        <option value="sprawne">✅ Użyteczne (Na magazyn)</option>
                                                                        <option value="odpad_utylizacja">🗑️ Odpad (Do utylizacji)</option>
                                                                    </select>
                                                                </div>)}
                                                        </div>) : (<div className="flex items-center gap-1.5">
                                                            <label className="text-[11px] text-slate-600 font-bold">Status:</label>
                                                            <select value={cItem.finalStatus} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'finalStatus', e.target.value); }} className="p-1 border rounded text-[11px] font-bold outline-none bg-white">
                                                                <option value="sprawne">✅ Sprawne</option>
                                                                <option value="do przeglądu">⚠️ Przegląd</option>
                                                                <option value="uszkodzone">❌ Uszkodz.</option>
                                                            </select>
                                                        </div>)}
                                                    <input type="text" placeholder="Notatka magazyniera..." value={cItem.notes} onChange={function (e) { return updatePaperReturnItem(cItem.cartItemId, 'notes', e.target.value); }} className="flex-1 text-[11px] p-1 border rounded bg-white outline-none min-w-[120px]"/>
                                                </div>
                                            </div>); }))}
                                </div>

                                <div className="p-4 border-t bg-white flex gap-3">
                                    <button onClick={closeModal} className="w-1/3 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl border border-slate-200 transition">ANULUJ</button>
                                    <button onClick={function () { return handlePaperReturnSubmit(); }} disabled={isSubmitting || paperReturnCart.length === 0} className="w-2/3 py-3 bg-orange-500 hover:bg-orange-600 text-white text-sm font-black rounded-xl shadow-md disabled:bg-slate-300 transition">
                                        {isSubmitting ? "ZAPISYWANIE..." : "ZATWIERDŹ ZWROT PAPIEROWY"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* MODAL: WYBÓR SZKICU PROTOKOŁU OD KIEROWCY */}
            {isDriverDraftsModalOpen && (<div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in border border-purple-300">
                        <div className="p-5 bg-purple-50 border-b border-purple-200 flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <span className="text-3xl" aria-hidden="true">📲</span>
                                <div>
                                    <h2 className="text-xl font-black text-purple-900">Protokoły od Kierowców (Szkice)</h2>
                                    <p className="text-xs text-purple-700">Wybierz protokół nadesłany z terenu, aby automatycznie zaczytać sprzęt i resztki</p>
                                </div>
                            </div>
                            <button onClick={function () { return setIsDriverDraftsModalOpen(false); }} className="text-3xl text-purple-400 hover:text-purple-800 leading-none">
                                &times;
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
                            {/* Filtrowanie / Odświeżanie */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-2xl border border-slate-200 text-xs">
                                <div className="text-slate-600">
                                    {returnSiteId ? (<span>Pokazuję szkice dla: <strong className="text-purple-800">{((_a = sites.find(function (s) { return s.id === returnSiteId; })) === null || _a === void 0 ? void 0 : _a.name) || "wybranej budowy"}</strong></span>) : (<span>Pokazuję <strong className="text-purple-800">wszystkie oczekujące szkice</strong></span>)}
                                </div>
                                <div className="flex gap-2">
                                    {returnSiteId && (<button type="button" onClick={function () { return fetchDriverDrafts(); }} className="px-2.5 py-1 rounded-lg border border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100 font-bold">
                                            Pokaż ze wszystkich budów
                                        </button>)}
                                    <button type="button" onClick={function () { return fetchDriverDrafts(returnSiteId || undefined); }} className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 bg-slate-100 hover:bg-slate-200 font-bold flex items-center gap-1">
                                        <span>🔄</span>
                                        <span>Odśwież</span>
                                    </button>
                                </div>
                            </div>

                            {isLoadingDriverDrafts ? (<div className="p-10 text-center text-slate-400 text-sm animate-pulse">
                                    Ładowanie nadesłanych protokołów...
                                </div>) : driverDrafts.length === 0 ? (<div className="p-12 text-center text-slate-400 space-y-2">
                                    <div className="text-4xl">📭</div>
                                    <p className="font-bold text-slate-600">Brak oczekujących szkiców od kierowców</p>
                                    <p className="text-xs">Gdy kierowca wyśle protokół z telefonu ze statusem zwrotu, pojawi się on na tej liście.</p>
                                </div>) : (driverDrafts.map(function (draft) {
                var _a, _b, _c, _d, _e, _f, _g;
                var createdFormatted = draft.createdAt
                    ? new Date(draft.createdAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })
                    : "Brak daty";
                var itemsCount = ((_a = draft.items) === null || _a === void 0 ? void 0 : _a.length) || 0;
                var residualsCount = ((_b = draft.residuals) === null || _b === void 0 ? void 0 : _b.length) || 0;
                var violationsCount = (draft.residuals || []).filter(function (r) { return r.rulesCompliant === false || r.isWaste === true; }).length;
                var hasViolations = violationsCount > 0;
                return (<div key={draft.docId} className={"bg-white rounded-2xl border-2 p-4 shadow-sm transition space-y-3 ".concat(hasViolations ? 'border-red-400 shadow-red-100' : 'border-purple-200 hover:border-purple-400')}>
                                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-black text-base text-slate-800">
                                                            {draft.sourceName || "Nieznana budowa"}
                                                        </span>
                                                        <span className="bg-purple-100 text-purple-800 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-purple-200">
                                                            Szkic Kierowcy
                                                        </span>
                                                        {hasViolations && (<span className="bg-red-100 text-red-700 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-red-300 flex items-center gap-1 animate-pulse">
                                                                <span>🚨</span>
                                                                <span>{violationsCount} NARUSZE{violationsCount === 1 ? 'NIE' : 'NIA'} REGUŁ</span>
                                                            </span>)}
                                                    </div>
                                                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                                                        <span>🚚 Kierowca: <strong className="text-slate-700">{draft.driverName || "Kierowca"}</strong></span>
                                                        <span>🕒 {createdFormatted}</span>
                                                        {(((_c = draft.targetManagerNames) === null || _c === void 0 ? void 0 : _c.length) > 0 || draft.targetManagerName) && (<span>👤 Dla kierownika: <strong className="text-purple-800">{((_d = draft.targetManagerNames) === null || _d === void 0 ? void 0 : _d.join(", ")) || draft.targetManagerName}</strong></span>)}
                                                    </div>
                                                    {draft.voiceTranscription && (<div className="mt-1.5 text-xs text-blue-900 bg-blue-50 p-2.5 rounded-xl border border-blue-200">
                                                            🎙️ <strong>Notatka głosowa kierowcy (transkrypcja AI):</strong> &quot;{draft.voiceTranscription}&quot;
                                                        </div>)}
                                                    {draft.driverNotes && (<div className="mt-1.5 text-xs text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">
                                                            💬 Notatka: {draft.driverNotes}
                                                        </div>)}
                                                    {hasViolations && (<div className="mt-2 text-xs text-red-800 bg-red-50 p-2.5 rounded-xl border border-red-300 font-semibold flex items-start gap-2">
                                                            <span className="text-base shrink-0">🚨</span>
                                                            <span>
                                                                <strong>UWAGA – Naruszenia reguł AI ({violationsCount}):</strong>{' '}
                                                                {(draft.residuals || []).filter(function (r) { return r.rulesCompliant === false || r.isWaste; }).map(function (r) { return r.name; }).join(', ')}
                                                            </span>
                                                        </div>)}
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button type="button" disabled={isDeletingDraft === draft.docId} onClick={function () { return handleDeleteDriverDraft(draft); }} className="px-3 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs transition active:scale-95 flex items-center gap-1 disabled:opacity-50" title="Usuń ten szkic i zwolnij miejsce w chmurze">
                                                        <span>🗑️</span>
                                                        <span>{isDeletingDraft === draft.docId ? "Usuwanie..." : "Usuń szkic"}</span>
                                                    </button>
                                                    <button type="button" onClick={function () { return loadDriverDraft(draft); }} className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md transition active:scale-95 flex items-center gap-1.5">
                                                        <span>📥</span>
                                                        <span>Załaduj ten protokół</span>
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Sekcja sprzętu */}
                                            {itemsCount > 0 && (<div className="space-y-1.5">
                                                    <div className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1">
                                                        <span>🛠️</span>
                                                        <span>Zwracany sprzęt ({itemsCount}):</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                        {draft.items.map(function (it, iIdx) { return (<div key={iIdx} className="text-xs p-2 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                                                                <span className="font-semibold text-slate-800 truncate mr-2">
                                                                    {it.name}
                                                                    {it.inventoryNumber && <span className="font-mono text-purple-700 ml-1">#{it.inventoryNumber}</span>}
                                                                </span>
                                                                <span className="font-bold text-slate-600 shrink-0">
                                                                    {it.returnQty || it.declaredQty || 1} {it.unit || "szt."}
                                                                </span>
                                                            </div>); })}
                                                    </div>
                                                </div>)}

                                            {/* Sekcja resztek rozpoznanych przez AI */}
                                            {residualsCount > 0 && (<div className={"space-y-1.5 p-3 rounded-xl border ".concat(hasViolations ? 'bg-red-50/60 border-red-300' : 'bg-amber-50/70 border-amber-200')}>
                                                    <div className={"text-[11px] font-black uppercase tracking-wide flex items-center gap-1.5 ".concat(hasViolations ? 'text-red-900' : 'text-amber-900')}>
                                                        <span>{hasViolations ? '🚨' : '🤖'}</span>
                                                        <span>Rozpoznane resztki budowlane przez AI ({residualsCount}){hasViolations ? " \u2013 ".concat(violationsCount, " narusze\u0144 regu\u0142!") : ''}:</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 gap-1.5">
                                                        {draft.residuals.map(function (res, rIdx) {
                            var isViolation = res.rulesCompliant === false;
                            var isWaste = res.isWaste === true;
                            return (<div key={rIdx} className={"text-xs p-2 rounded-lg border flex flex-col gap-1 ".concat(isViolation ? 'bg-red-50 border-red-300' : isWaste ? 'bg-orange-50 border-orange-300' : 'bg-white border-amber-200')}>
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className="font-semibold text-slate-800 truncate">
                                                                            {isViolation ? '❌' : isWaste ? '🗑️' : '✅'} {res.name}
                                                                        </span>
                                                                        <span className={"font-bold shrink-0 ".concat(isViolation ? 'text-red-700' : isWaste ? 'text-orange-700' : 'text-amber-800')}>
                                                                            {res.quantity} {res.unit}
                                                                        </span>
                                                                    </div>
                                                                    {(isViolation || isWaste) && res.ruleNotes && (<div className={"text-[10px] px-1.5 py-0.5 rounded font-medium ".concat(isViolation ? 'text-red-700 bg-red-100' : 'text-orange-700 bg-orange-100')}>
                                                                            ⚠️ {res.ruleNotes}
                                                                        </div>)}
                                                                    {res.category && (<div className="text-[10px] text-slate-500">
                                                                            {res.category}{res.subcategory ? " \u203A ".concat(res.subcategory) : ''}
                                                                        </div>)}
                                                                </div>);
                        })}
                                                    </div>
                                                </div>)}

                                            {/* Zdjęcia załączone przez kierowcę */}
                                            {draft.photos && Array.isArray(draft.photos) && draft.photos.length > 0 && (<div className="space-y-1.5 pt-2 border-t border-slate-100">
                                                    <div className="text-[11px] font-black text-emerald-800 uppercase tracking-wide flex items-center gap-1">
                                                        <span>📸</span>
                                                        <span>Zdjęcia z budowy ({draft.photos.length}):</span>
                                                    </div>
                                                    <div className="flex gap-2 flex-wrap">
                                                        {draft.photos.map(function (pUrl, pIdx) { return (<a key={pIdx} href={pUrl} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-xl border-2 border-slate-200 overflow-hidden block shadow-sm hover:opacity-80 transition relative bg-black aspect-square">
                                                                <img src={pUrl} alt={"Foto ".concat(pIdx + 1)} className="w-full h-full object-cover"/>
                                                            </a>); })}
                                                    </div>
                                                </div>)}

                                            {/* Opcjonalny odsłuch nagrania z opcją usunięcia audio */}
                                            {(((_e = draft.audioNoteUrls) === null || _e === void 0 ? void 0 : _e.length) > 0 || draft.audioNoteUrl) && (<div className="pt-2 border-t border-slate-100 text-xs text-slate-500 bg-slate-50/70 p-2.5 rounded-xl space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                                                            <span>🎙️</span>
                                                            <span>
                                                                {(((_f = draft.audioNoteUrls) === null || _f === void 0 ? void 0 : _f.length) || 0) > 1
                            ? "Nagrania g\u0142osowe kierowcy (".concat(draft.audioNoteUrls.length, "):")
                            : "Nagranie głosowe kierowcy:"}
                                                            </span>
                                                        </span>
                                                        <button type="button" onClick={function () { return handleDeleteDraftAudioOnly(draft); }} className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[11px] font-bold transition shrink-0" title="Usuń nagrania ze Storage">
                                                            🗑️ Usuń nagrania
                                                        </button>
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        {(((_g = draft.audioNoteUrls) === null || _g === void 0 ? void 0 : _g.length) > 0 ? draft.audioNoteUrls : [draft.audioNoteUrl]).map(function (aUrl, aIdx) { return (<div key={aIdx} className="flex items-center gap-2 bg-white p-1.5 rounded-lg border border-slate-200">
                                                                <span className="text-[11px] font-mono font-bold text-purple-700 shrink-0 w-12">
                                                                    Poz. #{aIdx + 1}:
                                                                </span>
                                                                <audio src={aUrl} controls className="h-7 flex-1 max-w-sm"/>
                                                            </div>); })}
                                                    </div>
                                                </div>)}
                                        </div>);
            }))}
                        </div>

                        <div className="p-4 bg-white border-t border-slate-200 flex justify-end">
                            <button type="button" onClick={function () { return setIsDriverDraftsModalOpen(false); }} className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition">
                                Zamknij
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* PŁYWAJĄCY ZMINIMALIZOWANY PASEK ZGŁOSZEŃ GŁOSOWYCH */}
            {isVoiceReturnsModalOpen && isVoiceModalMinimized && (<div className="fixed bottom-6 right-6 z-[90] bg-slate-900/95 text-white p-3.5 rounded-2xl shadow-2xl border-2 border-indigo-500 backdrop-blur-md flex items-center gap-3 animate-slide-up max-w-lg">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-2xl shrink-0">🎙️</span>
                        <div className="min-w-0 text-left">
                            <div className="flex items-center gap-2">
                                <strong className="text-indigo-400 font-mono text-xs">{(selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.protocolId) || "ZBP"}</strong>
                                <span className="text-[10px] bg-purple-950 text-purple-300 border border-purple-700/60 px-1.5 py-0.2 rounded font-bold">Z głosu</span>
                            </div>
                            <p className="text-[11px] text-slate-300 truncate">
                                {selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.siteName} ({((_b = selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.items) === null || _b === void 0 ? void 0 : _b.length) || 0} poz.)
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={function () { return importVoiceReturnToPaperForm(selectedVoiceReturnForPreview); }} className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow active:scale-95 transition">
                            📥 Wstaw
                        </button>
                        <button type="button" onClick={function () { return setIsVoiceModalMinimized(false); }} className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl border border-slate-700 transition" title="Rozwiń pełny podgląd">
                            🗖 Rozwiń
                        </button>
                        <button type="button" onClick={function () {
                setIsVoiceReturnsModalOpen(false);
                setIsVoiceModalMinimized(false);
            }} className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center font-bold" title="Zamknij">
                            ✕
                        </button>
                    </div>
                </div>)}

            {/* MODAL: PODGLĄD ZGŁOSZEŃ GŁOSOWYCH Z PLACU (ZWROTY BEZ PROTOKOŁU) */}
            {isVoiceReturnsModalOpen && !isVoiceModalMinimized && (<div className="fixed inset-0 bg-black/70 z-[80] flex items-center justify-center p-3 sm:p-6 animate-fade-in">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden border-2 border-indigo-300">
                        {/* Nagłówek okna */}
                        <div className="p-5 bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 text-white flex justify-between items-center shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="text-3xl p-2 bg-indigo-500/20 border border-indigo-400/30 rounded-2xl shrink-0" aria-hidden="true">
                                    🎙️
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-lg sm:text-xl font-black text-indigo-300 tracking-tight">
                                            Zgłoszenia Głosowe z Placu (Zwroty Bez Protokołu)
                                        </h2>
                                        <span className="text-[10px] bg-indigo-500/30 text-indigo-200 border border-indigo-400/40 px-2 py-0.5 rounded-full font-bold">
                                            {voiceReturns.length} {voiceReturns.length === 1 ? "nagranie" : "nagrań"}
                                        </span>
                                    </div>
                                    <p className="text-xs text-indigo-200/80 mt-0.5 truncate">
                                        Podgląd materiałów, stanu pospinania według reguł oraz transkrypcji rozmowy magazyniera z AI
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={fetchVoiceReturns} disabled={isLoadingVoiceReturns} className="px-3 py-1.5 rounded-xl border border-indigo-700/60 bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 text-xs font-bold transition flex items-center gap-1.5 active:scale-95 disabled:opacity-50">
                                    <span>🔄</span>
                                    <span className="hidden sm:inline">Odśwież</span>
                                </button>
                                <button type="button" onClick={function () { return setIsVoiceModalMinimized(true); }} className="px-3 py-1.5 rounded-xl border border-indigo-700/60 bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 text-xs font-bold transition flex items-center gap-1.5 active:scale-95" title="Zwiń do małego paska, aby widzieć formularz zwrotu">
                                    <span>🗕</span>
                                    <span className="hidden sm:inline">Zwiń</span>
                                </button>
                                <button type="button" onClick={function () {
                setIsVoiceReturnsModalOpen(false);
                setIsVoiceModalMinimized(false);
            }} className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg font-bold transition">
                                    ✕
                                </button>
                            </div>
                        </div>

                        {/* Zawartość: 2 kolumny (Lista zgłoszeń + Szczegóły wybranego) */}
                        <div className="flex-1 flex overflow-hidden bg-slate-100">
                            {isLoadingVoiceReturns ? (<div className="flex-1 flex items-center justify-center text-slate-400 font-bold animate-pulse text-sm">
                                    Wczytywanie nagrań głosowych z bazy...
                                </div>) : voiceReturns.length === 0 ? (<div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                                    <span className="text-5xl">📭</span>
                                    <h3 className="text-base font-black text-slate-700">Brak oczekujących zgłoszeń głosowych</h3>
                                    <p className="text-xs text-slate-500 max-w-md">
                                        Gdy pracownik placu użyje kafelka <strong>&bdquo;Zgłoś Zwrot Bez Protokołu&rdquo;</strong> w telefonie, jego nagranie i spis materiałów pojawią się w tym miejscu.
                                    </p>
                                </div>) : (<>
                                    {/* Lewa kolumna: Lista nagrań */}
                                    <div className="w-full sm:w-[38%] border-r border-slate-200 bg-white flex flex-col overflow-y-auto p-3 space-y-2.5">
                                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                                            Wybierz zgłoszenie do podglądu ({voiceReturns.length}):
                                        </div>
                                        {voiceReturns.map(function (vr) {
                    var _a;
                    var isSelected = (selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.docId) === vr.docId || (selectedVoiceReturnForPreview === null || selectedVoiceReturnForPreview === void 0 ? void 0 : selectedVoiceReturnForPreview.protocolId) === vr.protocolId;
                    var itemsCount = ((_a = vr.items) === null || _a === void 0 ? void 0 : _a.length) || 0;
                    var hasViolations = (vr.items || []).some(function (it) { return it.rulesCompliant === false || it.isSecured === false; });
                    return (<div key={vr.docId || vr.protocolId} onClick={function () { return setSelectedVoiceReturnForPreview(vr); }} className={"p-3.5 rounded-2xl border transition cursor-pointer text-left flex flex-col gap-2 ".concat(isSelected
                            ? "bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-400/30 shadow-md"
                            : "bg-slate-50 hover:bg-slate-100 border-slate-200")}>
                                                    <div className="flex items-center justify-between">
                                                        <span className="font-mono text-xs font-black text-indigo-700">
                                                            {vr.protocolId || "ZBP/..."}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400 font-mono">
                                                            {vr.date} {vr.time}
                                                        </span>
                                                    </div>

                                                    <div className="space-y-0.5 text-xs">
                                                        <div className="font-bold text-slate-800 flex items-center gap-1.5 truncate">
                                                            <span>🏗️</span>
                                                            <span className="truncate">{vr.siteName || "Brak budowy"}</span>
                                                        </div>
                                                        <div className="text-slate-600 text-[11px] flex items-center gap-1.5 truncate">
                                                            <span>🚚</span>
                                                            <span className="truncate">Kierowca: {vr.driverName || "Nieokreślony"}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60">
                                                        <span className="font-bold text-slate-500">
                                                            📦 {itemsCount} {itemsCount === 1 ? "pozycja" : "pozycji"}
                                                        </span>
                                                        {hasViolations ? (<span className="text-[9px] bg-red-100 text-red-800 font-black px-2 py-0.5 rounded-full border border-red-200">
                                                                ⚠️ Naruszenie reguł
                                                            </span>) : (<span className="text-[9px] bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-full border border-emerald-200">
                                                                ✓ Zgodne z regułami
                                                            </span>)}
                                                    </div>
                                                </div>);
                })}
                                    </div>

                                    {/* Prawa kolumna: Szczegóły wybranego zgłoszenia */}
                                    <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
                                        {selectedVoiceReturnForPreview ? (<div className="space-y-4">
                                                {/* Karta podsumowania nagrania */}
                                                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                                                    <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <h3 className="font-mono font-black text-indigo-700 text-base">
                                                                    {selectedVoiceReturnForPreview.protocolId}
                                                                </h3>
                                                                <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full">
                                                                    Zgłoszone głosowo
                                                                </span>
                                                            </div>
                                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                                Zarejestrowano: {selectedVoiceReturnForPreview.date} o {selectedVoiceReturnForPreview.time} przez <strong>{selectedVoiceReturnForPreview.createdByName || "Magazynier"}</strong>
                                                            </p>
                                                        </div>

                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            {/* Przycisk wstawienia do koszyka */}
                                                            <button type="button" onClick={function () { return importVoiceReturnToPaperForm(selectedVoiceReturnForPreview); }} className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-md transition active:scale-95 flex items-center gap-1.5 cursor-pointer">
                                                                <span>📥</span>
                                                                <span>Wstaw do koszyka</span>
                                                            </button>

                                                            {/* Przycisk zwinięcia do paska */}
                                                            <button type="button" onClick={function () { return setIsVoiceModalMinimized(true); }} className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition active:scale-95 flex items-center gap-1 cursor-pointer" title="Zwiń do małego paska, aby widzieć formularz zwrotu">
                                                                <span>🗕</span>
                                                                <span>Zwiń</span>
                                                            </button>

                                                            {/* Przycisk usunięcia zgłoszenia */}
                                                            <button type="button" onClick={function () { return handleDeleteVoiceReturn(selectedVoiceReturnForPreview); }} className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs rounded-xl border border-red-200 transition active:scale-95 flex items-center gap-1 cursor-pointer" title="Usuń trwale to zgłoszenie z systemu">
                                                                <span>🗑️</span>
                                                                <span>Usuń</span>
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Dane budowy, kierowcy i powodu braku protokołu */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Budowa:</span>
                                                            <span className="font-black text-slate-800 text-sm">{selectedVoiceReturnForPreview.siteName || "Nieokreślona"}</span>
                                                        </div>
                                                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Kierowca / Zdający:</span>
                                                            <span className="font-black text-slate-800 text-sm">{selectedVoiceReturnForPreview.driverName || "Nieokreślony"}</span>
                                                        </div>
                                                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Powód braku protokołu:</span>
                                                            <span className="font-bold text-indigo-700 text-xs">{selectedVoiceReturnForPreview.reasonForNoProtocol || "Nie określono"}</span>
                                                        </div>
                                                    </div>

                                                    {/* Alert o podejrzeniu przerzutu między budowami */}
                                                    {Boolean(selectedVoiceReturnForPreview.isSuspectedTransfer || (selectedVoiceReturnForPreview.items || []).some(function (i) { return i.isSuspectedTransfer; })) && (<div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-center gap-2.5 text-xs text-amber-900">
                                                            <span className="text-base">⚠️</span>
                                                            <div>
                                                                <strong className="font-black">Wykryto podejrzenie przerzutu sprzętu między budowami bez protokołu!</strong>
                                                                <p className="text-[11px] text-amber-800 mt-0.5">
                                                                    Część zwracanego sprzętu nie figurowała na stanie budowy {selectedVoiceReturnForPreview.siteName} w systemie.
                                                                </p>
                                                            </div>
                                                        </div>)}
                                                </div>

                                                {/* Lista pozycji ze statusem reguł */}
                                                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2.5">
                                                    <div className="flex items-center justify-between">
                                                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                            <span>📦</span>
                                                            <span>Pozycje zgłoszone z głosu ({((_c = selectedVoiceReturnForPreview.items) === null || _c === void 0 ? void 0 : _c.length) || 0}):</span>
                                                        </h4>
                                                    </div>

                                                    <div className="space-y-2">
                                                        {(selectedVoiceReturnForPreview.items || []).map(function (it, idx) {
                        var isCompliant = it.rulesCompliant !== false && it.isSecured !== false && !it.isSuspectedTransfer;
                        return (<div key={idx} className={"p-3 rounded-xl border flex flex-col gap-1.5 text-xs ".concat(it.isSuspectedTransfer
                                ? "bg-amber-50/50 border-amber-300"
                                : "bg-slate-50 border-slate-200")}>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                                                            <span>•</span> {it.name}
                                                                            {it.inventoryNumber && (<span className="text-[10px] font-mono font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 px-2 py-0.5 rounded-md">
                                                                                    Nr mag: {it.inventoryNumber}
                                                                                </span>)}
                                                                            {it.condition && (<span className={"text-[10px] font-bold px-2 py-0.5 rounded-md border ".concat(it.condition === "SPRAWNY"
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                    : "bg-red-100 text-red-800 border-red-300")}>
                                                                                    {it.condition}
                                                                                </span>)}
                                                                        </span>
                                                                        <span className="font-mono font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg">
                                                                            {it.returnQty || it.quantity} {it.unit || "szt."}
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                                                                        <span className="text-slate-500">Kategoria: {it.category}</span>
                                                                        <div className="flex items-center gap-1.5">
                                                                            {it.isSuspectedTransfer && (<span className="text-[10px] bg-amber-100 text-amber-900 font-black px-2 py-0.5 rounded-full border border-amber-300">
                                                                                    ⚠️ Podejrzenie przerzutu
                                                                                </span>)}
                                                                            {isCompliant ? (<span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                                                                                    ✓ Zgodne z regułami
                                                                                </span>) : (<span className="text-[10px] bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded-full border border-red-200">
                                                                                    ⚠️ Naruszenie reguły
                                                                                </span>)}
                                                                        </div>
                                                                    </div>
                                                                    {it.ruleNotes && (<p className="text-[11px] text-slate-600 bg-white p-2 rounded-lg border border-slate-200/80 italic">
                                                                            {it.ruleNotes}
                                                                        </p>)}
                                                                </div>);
                    })}
                                                    </div>
                                                </div>

                                                {/* Transkrypcja rozmowy z asystentem AI */}
                                                {selectedVoiceReturnForPreview.aiConversationTranscript && (<div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
                                                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                            <span>💬</span>
                                                            <span>Zapis rozmowy z telefonem (Transkrypcja AI):</span>
                                                        </h4>
                                                        <div className="bg-slate-900 text-slate-100 p-3.5 rounded-xl font-mono text-xs leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap">
                                                            {selectedVoiceReturnForPreview.aiConversationTranscript}
                                                        </div>
                                                    </div>)}

                                                {/* Zdjęcia ładunku jeśli dołączono */}
                                                {Array.isArray(selectedVoiceReturnForPreview.photoUrls) && selectedVoiceReturnForPreview.photoUrls.length > 0 && (<div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
                                                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                            <span>📸</span>
                                                            <span>Zdjęcia ładunku z telefonu ({selectedVoiceReturnForPreview.photoUrls.length}):</span>
                                                        </h4>
                                                        <div className="flex gap-2.5 overflow-x-auto pb-1">
                                                            {selectedVoiceReturnForPreview.photoUrls.map(function (pUrl, pIdx) { return (<a key={pIdx} href={pUrl} target="_blank" rel="noopener noreferrer" className="w-20 h-20 rounded-xl overflow-hidden border border-slate-300 hover:opacity-80 transition shrink-0 block" title="Kliknij, aby otworzyć zdjęcie w pełnym rozmiarze">
                                                                    <img src={pUrl} alt={"Foto ".concat(pIdx + 1)} className="w-full h-full object-cover"/>
                                                                </a>); })}
                                                        </div>
                                                    </div>)}
                                            </div>) : (<div className="h-full flex items-center justify-center text-slate-400 text-xs">
                                                Wybierz zgłoszenie z listy po lewej stronie.
                                            </div>)}
                                    </div>
                                </>)}
                        </div>

                        {/* Stopka okna */}
                        <div className="p-4 bg-white border-t border-slate-200 flex justify-between items-center">
                            <span className="text-xs text-slate-500">
                                Możesz podejrzeć nagranie lub zaimportować jego pozycje bezpośrednio do koszyka zwrotu papierowego.
                            </span>
                            <button type="button" onClick={function () { return setIsVoiceReturnsModalOpen(false); }} className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition">
                                Zamknij
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Wpis ręczny dla protokołu papierowego */}
            {isPaperManualModalOpen && (<div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 animate-fade-in border border-orange-300">
                        <h3 className="text-lg font-black text-orange-700 mb-4 flex items-center gap-2"><span>📝</span> Dodaj wpis z palca</h3>
                        <div className="space-y-4 mb-6">
                            <div>
                                <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Nazwa</label>
                                <input type="text" value={manualName} onChange={function (e) { return setManualName(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold"/>
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Przyjęta Ilość</label>
                                    <input type="number" min="0.01" step="any" value={manualQty} onChange={function (e) { return setManualQty(e.target.value === "" ? "" : Number(e.target.value)); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold text-center"/>
                                </div>
                                <div className="w-[45%]">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Jednostka</label>
                                    <select value={manualUnit} onChange={function (e) { return setManualUnit(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-orange-500 font-bold bg-white text-center cursor-pointer">
                                        <option value="szt.">szt.</option><option value="kg">kg</option><option value="mb">mb</option><option value="m²">m²</option><option value="m³">m³</option><option value="kpl.">kpl.</option><option value="opak.">opak.</option>
                                    </select>
                                </div>
                            </div>
                            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-orange-50/80 border border-orange-200 cursor-pointer hover:bg-orange-100/80 transition">
                                <input type="checkbox" checked={manualIsPermanent} onChange={function (e) {
                var checked = e.target.checked;
                setManualIsPermanent(checked);
                if (!checked) {
                    setManualLocation("");
                    setManualCategory("");
                    setManualSubcategory("");
                }
            }} className="w-4 h-4 mt-0.5 text-orange-600 rounded border-slate-300 focus:ring-orange-500"/>
                                <div className="flex flex-col">
                                    <span className="text-xs font-bold text-slate-800">
                                        Dodaj do stałych pozycji w dziale Drobnica / Materiały
                                    </span>
                                    <span className="text-[10px] text-slate-500 leading-tight">
                                        {manualIsPermanent ? "Pozycja zostanie na stałe w bazie magazynu" : "Wpis doraźny (zostanie usunięty z bazy po rozliczeniu/zwrocie)"}
                                    </span>
                                </div>
                            </label>
                            {renderManualPermanentSettings("orange")}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={function () { setIsPaperManualModalOpen(false); resetManualFields(); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmPaperManualAdd} className="flex-1 py-3 bg-orange-500 text-white font-black rounded-xl hover:bg-orange-600 shadow-md transition">Dodaj</button>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Pozostałości budowlane dla protokołu zwrotu z papieru */}
            {isPaperResidualModalOpen && (<div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-fade-in border-2 border-amber-300">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-lg font-black text-amber-950 flex items-center gap-2">
                                <span>🧱</span> Pozostałości budowlane (Zwrot z papieru)
                            </h3>
                            <button type="button" onClick={function () { return setIsPaperResidualModalOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-700 leading-none">
                                &times;
                            </button>
                        </div>
                        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                            Przepisz z papierowego kwitu lub wpisz odręcznie listę resztek budowlanych (otwarte worki, chemia, płyty).
                            <br />
                            <span className="text-[11px] text-amber-800 font-semibold">
                                Po zapisaniu kliknij <b>"✨ Rozpoznaj pozycje (AI)"</b> w koszyku zwrotu, aby automatycznie dodać je do listy!
                            </span>
                        </p>
                        <div className="mb-4">
                            <textarea rows={4} value={paperResidualNotes} onChange={function (e) { return setPaperResidualNotes(e.target.value); }} placeholder="np. 4 worki kleju do styropianu po połowie, 2 regipsy, 3 worki szpachli..." className="w-full p-3 border-2 rounded-xl outline-none focus:border-amber-500 font-medium text-slate-800 text-sm bg-slate-50 focus:bg-white transition"/>
                        </div>
                        <div className="flex gap-3">
                            <button type="button" onClick={function () { return setIsPaperResidualModalOpen(false); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition text-sm">
                                Anuluj
                            </button>
                            <button type="button" onClick={function () { return setIsPaperResidualModalOpen(false); }} className="flex-1 py-3 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-xl shadow-md transition text-sm flex items-center justify-center gap-2">
                                <span>💾</span> Zapisz notatkę
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL 3: AKCEPTACJA ZWROTU APLIKACYJNEGO */}
            {isAcceptModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-[95vw] h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-6 bg-purple-50 border-b flex justify-between items-center">
                            <div><h2 className="text-2xl font-black text-purple-900">Akceptacja Zwrotów</h2><p className="text-sm text-purple-700">Weryfikuj ilości i statusy tego, co zjechało z budowy.</p></div>
                            <button onClick={closeModal} className="text-4xl text-purple-400 hover:text-purple-900 leading-none">&times;</button>
                        </div>

                        <div className="flex-1 flex overflow-hidden">
                            <div className="w-[35%] border-r flex flex-col bg-slate-50 p-4 overflow-y-auto space-y-3">
                                {pendingProtocols.length === 0 ? (<div className="text-center p-10 text-slate-400">Brak oczekujących zwrotów.</div>) : (pendingProtocols.map(function (p) { return (<div key={p.dbId} onClick={function () { return openProtocolDetails(p); }} className={"p-4 rounded-xl border cursor-pointer transition ".concat((selectedProtocol === null || selectedProtocol === void 0 ? void 0 : selectedProtocol.dbId) === p.dbId ? 'bg-purple-100 border-purple-400 shadow-md' : 'bg-white border-slate-200 hover:border-purple-300 shadow-sm')}>
                                            <div className="flex justify-between items-start mb-2">
                                                <span className="font-bold text-sm text-slate-800">{p.protocolId}</span>
                                                <span className="text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded font-bold uppercase">{p.status}</span>
                                            </div>
                                            <p className="text-xs text-slate-600 mb-1">Z budowy: <b className="text-slate-800">{p.sourceName}</b></p>
                                            <p className="text-[10px] text-slate-400">Zgłosił: {p.createdByName} • {new Date(p.createdAt).toLocaleDateString()}</p>
                                        </div>); }))}
                            </div>

                            <div className="w-[65%] flex flex-col bg-white">
                                {!selectedProtocol ? (<div className="flex-1 flex items-center justify-center text-slate-400">Wybierz protokół z listy po lewej.</div>) : (<>
                                        <div className="flex-1 p-6 overflow-y-auto bg-white">
                                            <h3 className="font-black text-lg text-slate-800 mb-4 border-b pb-2">Pozycje w protokole: {selectedProtocol.protocolId}</h3>

                                            {/* KROK 2: SEKCJA POZOSTAŁOŚCI BUDOWLANYCH DEKLAROWANYCH PRZEZ KIEROWNIKA */}
                                            {selectedProtocol.residualNotes && (<div className="mb-6 p-4 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 shadow-sm">
                                                    <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-2xl">🧱</span>
                                                            <div>
                                                                <h4 className="font-black text-amber-950 text-sm uppercase tracking-wide">
                                                                    Pozostałości budowlane (Deklaracja kierownika)
                                                                </h4>
                                                                <p className="text-[10px] text-amber-800">
                                                                    Kierownik zgłosił poniższy tekst jako zjeżdżające resztki / materiały
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button type="button" onClick={handleParseResiduals} disabled={isParsingResiduals} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-black transition shadow flex items-center gap-2 disabled:bg-amber-300">
                                                            {isParsingResiduals ? (<>
                                                                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                                                    <span>Analizowanie AI...</span>
                                                                </>) : (<>
                                                                    <span>✨</span> Rozpoznaj pozycje (AI)
                                                                </>)}
                                                        </button>
                                                    </div>
                                                    <div className="p-3 bg-white/90 rounded-xl border border-amber-200 text-xs font-semibold text-slate-800 italic whitespace-pre-wrap">
                                                        "{selectedProtocol.residualNotes}"
                                                    </div>
                                                </div>)}

                                            <div className="space-y-4 mb-8">
                                                {selectedProtocol.items.map(function (item) {
                    var _a;
                    var inputState = acceptInputs[item.inventoryId] || { receivedQty: item.declaredQty, finalStatus: item.declaredStatus || "sprawne", notes: "", createClaim: false, verifiedAccessories: {} };
                    var isQtyDifferent = item.type === "BULK" && inputState.receivedQty !== item.declaredQty;
                    var isStatusDifferent = item.type === "UNIQUE" && inputState.finalStatus !== item.declaredStatus;
                    var invItem = inventory.find(function (inv) { return inv.id === item.inventoryId; });
                    var maxAllowed = 999999;
                    if (!item.isNewManual && invItem && invItem.type === "BULK") {
                        maxAllowed = ((_a = invItem.allocations) === null || _a === void 0 ? void 0 : _a[selectedProtocol.sourceId]) || 0;
                    }
                    return (<div key={item.inventoryId} className={"p-4 border rounded-xl shadow-sm relative ".concat(isQtyDifferent || isStatusDifferent ? 'bg-orange-50 border-orange-300' : item.isResidual ? 'bg-amber-50/60 border-amber-300' : 'bg-slate-50')}>

                                                            <div className="flex items-start justify-between mb-3">
                                                                <div className="flex-1">
                                                                    <div className="flex items-center gap-3 flex-wrap">
                                                                        {item.isNewManual || item.isResidual ? (<div className="flex items-center gap-2 flex-wrap">
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <input type="text" value={item.name} onChange={function (e) {
                                var updatedName = e.target.value;
                                setSelectedProtocol(function (prev) { return (__assign(__assign({}, prev), { items: prev.items.map(function (it) {
                                        return it.inventoryId === item.inventoryId ? __assign(__assign({}, it), { name: updatedName }) : it;
                                    }) })); });
                            }} placeholder="Wpisz / doprecyzuj nazwę materiału..." title="Kliknij, aby dopisać szczegóły (np. klej do styropianu)" className="font-bold text-sm text-slate-900 bg-white border border-amber-300 focus:border-purple-600 rounded-lg px-2.5 py-1 outline-none shadow-xs w-64 sm:w-80"/>
                                                                                    <span className="text-[10px] text-amber-700 font-bold whitespace-nowrap">✏️ Edytuj nazwę</span>
                                                                                </div>
                                                                                {item.isResidual && (<div className="flex items-center gap-1.5 flex-wrap">
                                                                                        <span className="text-[9px] bg-amber-200 text-amber-950 px-2 py-0.5 rounded font-black uppercase border border-amber-400">🧱 Resztki (AI)</span>
                                                                                        {(item.rulesCompliant === false || item.isWaste) && (<span className="text-[9px] bg-red-100 text-red-800 px-2 py-0.5 rounded font-bold border border-red-300">
                                                                                                ⚠️ {item.ruleNotes || "Niezgodne z regułami"}
                                                                                            </span>)}
                                                                                    </div>)}
                                                                                {item.isNewManual && !item.isResidual && <span className="text-[9px] bg-orange-200 text-orange-800 px-2 rounded uppercase">Dopisany Ręczny</span>}
                                                                            </div>) : (<p className="font-bold text-slate-800 pr-4">
                                                                                {item.name}
                                                                                {!item.isNewManual && item.inventoryNumber && <span className="text-purple-700 font-mono ml-2 font-bold text-sm">Nr Mag: {item.inventoryNumber}</span>}
                                                                                {item.isGhostItem && <span className="ml-2 text-[9px] bg-slate-200 text-slate-700 px-2 rounded uppercase border border-slate-300">Tylko Osprzęt</span>}
                                                                                {item.declaredQty === 0 && !item.isNewManual && !item.isGhostItem && <span className="ml-2 text-[9px] bg-purple-200 text-purple-800 px-2 rounded uppercase">ZAPOMNIANY (Z BUDOWY)</span>}
                                                                            </p>)}
                                                                        {/* PRZYCISK ZGŁASZANIA NOWYCH BRAKÓW DLA AKCEPTACJI ZWROTÓW */}
                                                                        {!item.isNewManual && (<button type="button" onClick={function () {
                                setAcceptDebtFormOpenFor(item.inventoryId);
                                setAcceptDebtName("");
                                setAcceptDebtQty(1);
                            }} className="bg-orange-100 hover:bg-orange-200 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-md text-[10px] font-black tracking-wide transition whitespace-nowrap flex items-center gap-1">
                                                                                ⚠️ Zgłoś brak osprzętu
                                                                            </button>)}
                                                                    </div>
                                                                    <p className="text-[10px] font-mono text-slate-500 mt-1">Nr Mag: {item.inventoryNumber || "BRAK"}</p>
                                                                </div>

                                                                <div className="flex flex-col items-end gap-1">
                                                                    <button onClick={function () { return removeItemFromAcceptProtocol(item.inventoryId); }} className="bg-red-50 hover:bg-red-500 text-red-500 hover:text-white border border-red-200 hover:border-red-500 rounded px-2 py-0.5 text-[10px] font-bold uppercase transition-colors">
                                                                        &times; Usuń
                                                                    </button>
                                                                    <div className="text-right mt-1">
                                                                        <p className="text-[10px] text-slate-500 uppercase">Kierownik Zgłosił:</p>
                                                                        {item.type === "BULK" ? (<p className={"font-black ".concat(item.declaredQty === 0 ? 'text-purple-600' : 'text-slate-700')}>{item.declaredQty} {item.unit || "szt."}</p>) : (<p className={"font-bold text-sm ".concat(item.declaredQty === 0 ? 'text-purple-600' : '')}>Status: {item.declaredStatus || "Brak"}</p>)}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="bg-white p-3 rounded border border-slate-200 flex flex-wrap gap-4 items-center">
                                                                <div className="text-xs font-bold text-purple-800 uppercase w-full mb-1">Weryfikacja Magazynu:</div>

                                                                {item.type === "BULK" && (<div className="flex flex-col gap-1">
                                                                        <div className="flex items-center gap-2">
                                                                            <label className="text-xs text-slate-600">Przyjęto:</label>
                                                                            <input type="number" min="0" step="any" max={maxAllowed} value={inputState.receivedQty} onChange={function (e) {
                                var _a;
                                var val = Number(e.target.value);
                                if (val > maxAllowed)
                                    val = maxAllowed;
                                if (val < 0)
                                    val = 0;
                                setAcceptInputs(__assign(__assign({}, acceptInputs), (_a = {}, _a[item.inventoryId] = __assign(__assign({}, inputState), { receivedQty: val }), _a)));
                            }} className={"w-20 p-1.5 border rounded text-center font-bold outline-none ".concat(isQtyDifferent ? 'bg-orange-100 text-orange-900 border-orange-400' : 'bg-slate-50')}/>
                                                                            <span className="text-[10px] font-bold text-slate-500">{item.unit || "szt."}</span>
                                                                        </div>
                                                                        {!item.isNewManual && (<span className="text-[9px] text-slate-400 block ml-14">Max na budowie: {maxAllowed} {item.unit || "szt."}</span>)}
                                                                    </div>)}

                                                                {/* WYBÓR STATUSU / PRZEZNACZENIA DLA RESZTEK BUDOWLANYCH */}
                                                                {item.isResidual && (<div className="flex items-center gap-2">
                                                                        <label className="text-xs font-bold text-slate-600">Przeznaczenie:</label>
                                                                        <select value={inputState.finalStatus || "sprawne"} onChange={function (e) {
                                var _a;
                                var val = e.target.value;
                                setAcceptInputs(__assign(__assign({}, acceptInputs), (_a = {}, _a[item.inventoryId] = __assign(__assign({}, inputState), { finalStatus: val }), _a)));
                            }} className={"p-1.5 border rounded-lg text-xs font-black outline-none transition cursor-pointer shadow-xs ".concat(inputState.finalStatus === "odpad_utylizacja"
                                ? "bg-red-50 text-red-800 border-red-300"
                                : "bg-emerald-50 text-emerald-800 border-emerald-300")}>
                                                                            <option value="sprawne">🧱 Przyjmij na stan (Resztka do użycia)</option>
                                                                            <option value="odpad_utylizacja">🗑️ Odpad / Utylizacja (Wyrzuć)</option>
                                                                        </select>
                                                                    </div>)}

                                                                {item.type === "UNIQUE" && (<div className="flex flex-col gap-2">
                                                                        <div className="flex items-center gap-2">
                                                                            <label className="text-xs text-slate-600">Ostateczny status:</label>
                                                                            <select value={inputState.finalStatus} onChange={function (e) {
                            var _a;
                            return setAcceptInputs(__assign(__assign({}, acceptInputs), (_a = {}, _a[item.inventoryId] = __assign(__assign({}, inputState), { finalStatus: e.target.value }), _a)));
                        }} className={"p-1.5 border rounded text-xs font-bold outline-none ".concat(isStatusDifferent ? 'bg-orange-100 text-orange-900 border-orange-400' : 'bg-slate-50')}>
                                                                                <option value="sprawne">✅ Sprawne</option>
                                                                                <option value="do przeglądu">⚠️ Do przeglądu</option>
                                                                                <option value="uszkodzone">❌ Uszkodzone</option>
                                                                            </select>
                                                                        </div>
                                                                        {inputState.finalStatus === "uszkodzone" && (<label className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded cursor-pointer mt-1 animate-fade-in">
                                                                                <input type="checkbox" checked={inputState.createClaim || false} onChange={function (e) {
                                var _a;
                                return setAcceptInputs(__assign(__assign({}, acceptInputs), (_a = {}, _a[item.inventoryId] = __assign(__assign({}, inputState), { createClaim: e.target.checked }), _a)));
                            }} className="w-4 h-4 text-red-600 rounded border-red-300 focus:ring-red-500"/>
                                                                                <span className="text-xs font-bold text-red-800">⚖️ Zgłoś od razu do CLS</span>
                                                                            </label>)}
                                                                    </div>)}

                                                                <div className="flex-1 min-w-[200px]">
                                                                    <input type="text" placeholder="Notatka magazyniera (np. brak wtyczki)..." value={inputState.notes} onChange={function (e) {
                        var _a;
                        return setAcceptInputs(__assign(__assign({}, acceptInputs), (_a = {}, _a[item.inventoryId] = __assign(__assign({}, inputState), { notes: e.target.value }), _a)));
                    }} className="w-full text-xs p-1.5 border rounded bg-slate-50 outline-none"/>
                                                                </div>
                                                            </div>

                                                            {item.accessories && item.accessories.length > 0 && (<div className="mt-3 p-3 bg-orange-50 border-orange-200 rounded text-xs">
                                                                    <p className="font-bold text-orange-800 mb-2">Fizyczna weryfikacja osprzętu z wydania:</p>
                                                                    <div className="space-y-1">
                                                                        {item.accessories.map(function (acc, i) { return (<label key={i} className="flex items-center gap-2 cursor-pointer p-1 hover:bg-orange-100 rounded transition">
                                                                                <input type="checkbox" checked={inputState.verifiedAccessories[i] !== undefined ? inputState.verifiedAccessories[i] : acc.isReturning} onChange={function (e) {
                                var _a, _b;
                                var newVerified = __assign(__assign({}, inputState.verifiedAccessories), (_a = {}, _a[i] = e.target.checked, _a));
                                setAcceptInputs(__assign(__assign({}, acceptInputs), (_b = {}, _b[item.inventoryId] = __assign(__assign({}, inputState), { verifiedAccessories: newVerified }), _b)));
                            }} className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"/>
                                                                                <span className={"text-sm ".concat(inputState.verifiedAccessories[i] !== undefined ? (inputState.verifiedAccessories[i] ? 'text-slate-800' : 'text-slate-500 line-through') : (acc.isReturning ? 'text-slate-800' : 'text-slate-500 line-through'))}>
                                                                                    {acc.name} ({acc.quantity || 1} szt.)
                                                                                </span>
                                                                                <span className={"text-[10px] ml-auto px-1.5 py-0.5 rounded ".concat(acc.isReturning ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700')}>
                                                                                    Kierownik: {acc.isReturning ? "✅ Zgłosił" : "❌ Brak"}
                                                                                </span>
                                                                            </label>); })}
                                                                    </div>
                                                                </div>)}

                                                            {/* FORMULARZ INLINE DLA WPISYWANIA BRAKÓW W AKCEPTACJI */}
                                                            {acceptDebtFormOpenFor === item.inventoryId && (<div className="mt-3 p-2.5 bg-red-50 border border-red-200 rounded-lg space-y-2 text-xs animate-fade-in">
                                                                    <p className="font-bold text-red-800">Dopisz brakujący element / osprzęt:</p>
                                                                    <div className="flex gap-2">
                                                                        <input type="text" placeholder="np. przedłużka, wiertło, osłona..." value={acceptDebtName} onChange={function (e) { return setAcceptDebtName(e.target.value); }} className="flex-1 p-1.5 border rounded bg-white outline-none focus:border-red-400 font-semibold"/>
                                                                        <input type="number" min="1" value={acceptDebtQty} onChange={function (e) { return setAcceptDebtQty(Number(e.target.value)); }} className="w-16 p-1.5 border rounded bg-white text-center font-bold outline-none"/>
                                                                        <button type="button" onClick={function () {
                                if (!acceptDebtName.trim())
                                    return;
                                var updatedInputs = __assign({}, acceptInputs);
                                var currentDebts = updatedInputs[item.inventoryId].manualDebts || [];
                                updatedInputs[item.inventoryId].manualDebts = __spreadArray(__spreadArray([], currentDebts, true), [
                                    { id: Date.now().toString(), name: acceptDebtName.trim(), quantity: acceptDebtQty }
                                ], false);
                                setAcceptInputs(updatedInputs);
                                setAcceptDebtFormOpenFor(null);
                                setAcceptDebtName("");
                                setAcceptDebtQty(1);
                            }} className="bg-red-600 text-white font-bold px-3 py-1 rounded hover:bg-red-700 transition">
                                                                            Dodaj
                                                                        </button>
                                                                        <button type="button" onClick={function () { return setAcceptDebtFormOpenFor(null); }} className="text-slate-500 hover:text-slate-700">Anuluj</button>
                                                                    </div>
                                                                </div>)}

                                                            {/* LISTA DODANYCH BRAKÓW W AKCEPTACJI */}
                                                            {inputState.manualDebts && inputState.manualDebts.length > 0 && (<div className="mt-3 pl-3 border-l-2 border-red-500 bg-red-50/50 p-2 rounded-r-lg space-y-1 text-xs">
                                                                    <p className="text-[10px] font-black text-red-800 uppercase tracking-wider">🚨 Zgłoszone braki (Dług budowy):</p>
                                                                    {inputState.manualDebts.map(function (debt) { return (<div key={debt.id} className="flex justify-between items-center bg-white p-1 rounded border border-red-100">
                                                                            <span className="font-semibold text-slate-800">↳ {debt.name} ({debt.quantity} szt.)</span>
                                                                            <button type="button" onClick={function () {
                                    var _a;
                                    var updatedInputs = __assign({}, acceptInputs);
                                    updatedInputs[item.inventoryId].manualDebts =
                                        (_a = updatedInputs[item.inventoryId].manualDebts) === null || _a === void 0 ? void 0 : _a.filter(function (d) { return d.id !== debt.id; });
                                    setAcceptInputs(updatedInputs);
                                }} className="text-red-500 hover:text-red-700 font-bold text-[10px] px-1.5">
                                                                                Usuń
                                                                            </button>
                                                                        </div>); })}
                                                                </div>)}
                                                        </div>);
                })}
                                            </div>

                                            <div className="flex gap-4">
                                                <div className="flex-1 bg-slate-50 border-2 border-purple-200 p-4 rounded-xl">
                                                    <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                                                        <div>
                                                            <h4 className="text-xs font-black text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
                                                                <span>📸</span> Zdjęcia przywiezionych materiałów / dostawy
                                                            </h4>
                                                            <p className="text-[10px] text-slate-500">
                                                                Dodaj zdjęcia paki auta, palety lub worków, aby AI porównało je ze zgłoszeniem kierownika.
                                                            </p>
                                                        </div>
                                                        {returnPhotos.length > 0 && (<button type="button" onClick={handleVerifyPhotoWithAi} disabled={isVerifyingPhoto} className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-black px-3.5 py-1.5 rounded-lg shadow transition flex items-center gap-1.5 disabled:bg-purple-300">
                                                                {isVerifyingPhoto ? (<>
                                                                        <span className="w-2.5 h-2.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                                                        <span>Weryfikacja AI...</span>
                                                                    </>) : (<>
                                                                        <span>🔍</span> Zweryfikuj zdjęcia z notatką (AI)
                                                                    </>)}
                                                            </button>)}
                                                    </div>
                                                    <div className="mb-3">
                                                        <label className="flex items-center justify-center gap-2 w-full p-2.5 bg-white hover:bg-purple-50 text-purple-700 border-2 border-dashed border-purple-300 rounded-xl text-xs font-bold cursor-pointer transition shadow-2xs">
                                                            <span>📷</span> Wybierz / zrób zdjęcia przywiezionych materiałów
                                                            <input type="file" multiple accept="image/*" onChange={handlePhotoSelect} className="hidden"/>
                                                        </label>
                                                    </div>
                                                    {returnPhotos.length > 0 && (<div className="flex gap-2 flex-wrap">
                                                            {returnPhotos.map(function (photo, index) { return (<div key={index} className="relative w-16 h-16 rounded border bg-white shadow-sm overflow-hidden flex items-center justify-center">
                                                                    <img src={URL.createObjectURL(photo)} alt="preview" className="object-cover w-full h-full"/>
                                                                    <button onClick={function () { return removePhoto(index); }} className="absolute top-1 right-1 bg-red-500 text-white w-4 h-4 rounded-full text-[10px] font-bold leading-none">&times;</button>
                                                                </div>); })}
                                                        </div>)}

                                                    {/* KROK 3: RAPORT WERYFIKACJI WIZUALNEJ AI */}
                                                    {aiPhotoReport && (<div className={"mt-3 p-3.5 rounded-xl border text-xs animate-fade-in ".concat(aiPhotoReport.verdict === 'ZGODNE'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : aiPhotoReport.verdict === 'ROZBIEŻNOŚCI'
                            ? 'bg-red-50 border-red-300 text-red-950'
                            : 'bg-amber-50 border-amber-300 text-amber-950')}>
                                                            <div className="flex items-center justify-between mb-1.5">
                                                                <span className="font-black text-xs uppercase tracking-wide flex items-center gap-1.5">
                                                                    <span>🤖</span> Raport weryfikacji ze zdjęciem (AI):
                                                                </span>
                                                                <span className={"px-2 py-0.5 rounded font-black text-[10px] uppercase border ".concat(aiPhotoReport.verdict === 'ZGODNE'
                        ? 'bg-emerald-200 border-emerald-400 text-emerald-950'
                        : aiPhotoReport.verdict === 'ROZBIEŻNOŚCI'
                            ? 'bg-red-200 border-red-400 text-red-950 animate-pulse'
                            : 'bg-amber-200 border-amber-400 text-amber-950')}>
                                                                    {aiPhotoReport.verdict}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs mb-2 font-medium leading-relaxed">{aiPhotoReport.summary}</p>
                                                            {aiPhotoReport.detectedItems && aiPhotoReport.detectedItems.length > 0 && (<div className="text-[11px] opacity-90 mb-1.5">
                                                                    <b>Wykryte obiekty/materiały:</b> {aiPhotoReport.detectedItems.join(', ')}
                                                                </div>)}
                                                            {aiPhotoReport.recommendations && (<div className="text-[11px] font-bold mt-1.5 pt-1.5 border-t border-black/10">
                                                                    💡 Zalecenie dla magazyniera: {aiPhotoReport.recommendations}
                                                                </div>)}
                                                        </div>)}
                                                </div>

                                                <div className="flex-1 bg-purple-50 border-2 border-dashed border-purple-200 p-4 rounded-xl flex flex-col justify-center">
                                                    <h4 className="text-xs font-bold text-purple-800 mb-3 uppercase tracking-wider text-center">Zapomniał czegoś zgłosić?</h4>
                                                    <div className="flex flex-col gap-2">
                                                        <button onClick={function () { return setIsAddFromSiteOpen(true); }} className="py-2 px-4 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition shadow-sm w-full">
                                                            + Dodaj to z zapasów {selectedProtocol.sourceName}
                                                        </button>
                                                        <button onClick={openAddManualToAccept} className="py-2 px-4 bg-purple-100 hover:bg-purple-200 text-purple-800 text-xs font-bold rounded-lg transition border border-purple-300 w-full">
                                                            + Dodaj nowy wpis ręczny
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="p-6 border-t bg-slate-50 flex gap-4 items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">Fizyczna data przyjęcia:</label>
                                                <input type="date" value={acceptReturnDocDate} onChange={function (e) { return setAcceptReturnDocDate(e.target.value); }} className="p-2 border-2 rounded-lg text-xs font-bold outline-none focus:border-purple-500 bg-white"/>
                                            </div>
                                            <button onClick={function () { return handleAcceptSubmit(false); }} disabled={isSubmitting} className="px-8 py-3 bg-purple-600 hover:bg-purple-700 text-white font-black rounded-xl shadow-xl disabled:bg-slate-300 transition">
                                                {isSubmitting ? "ZAPISYWANIE..." : "AKCEPTUJ ZWROT"}
                                            </button>
                                        </div>
                                    </>)}
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* SUB-MODAL WEWNĄTRZ AKCEPTACJI ZWROTÓW (Wybór z budowy) */}
            {isAddFromSiteOpen && (<div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-fade-in flex flex-col max-h-[80vh]">
                        <div className="p-5 bg-purple-50 border-b flex justify-between items-center">
                            <div><h3 className="text-lg font-black text-purple-900">Sprzęt fizycznie na budowie</h3><p className="text-xs text-purple-700">Wybierz to, co przyjechało niespodziewanie.</p></div>
                            <button onClick={function () { return setIsAddFromSiteOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>
                        <div className="p-4 bg-white border-b flex justify-center">
                            <div className="flex gap-2 bg-purple-100/50 p-1 rounded-xl w-fit border border-purple-200">
                                <button onClick={function () { return setAcceptSiteTab("UNIQUE"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(acceptSiteTab === 'UNIQUE' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-500')}>NARZĘDZIA</button>
                                <button onClick={function () { return setAcceptSiteTab("BULK"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(acceptSiteTab === 'BULK' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500')}>RUSZTOWANIA</button>
                                <button onClick={function () { return setAcceptSiteTab("OTHER"); }} className={"px-4 py-2 rounded-lg text-xs font-black transition-all ".concat(acceptSiteTab === 'OTHER' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500')}>DROBNICA / OSPRZĘT</button>
                            </div>
                        </div>
                        <div className="p-4 overflow-y-auto flex-1 space-y-2 bg-slate-50">
                            {filteredAcceptAddInventory.length === 0 ? (<div className="text-center p-10 text-slate-400 text-sm">Brak innych sprzętów w tej kategorii przypisanych do tej budowy.</div>) : (filteredAcceptAddInventory.map(function (item) { return (<div key={item.id} className="flex justify-between items-center p-3 border rounded-xl bg-white shadow-sm hover:border-purple-300">
                                        <div>
                                            <p className="font-bold text-sm text-slate-800">{item.name}</p>
                                            <p className="text-[11px] font-mono text-slate-500">Na budowie: <b className="text-purple-600">{item.allocations[selectedProtocol.sourceId]}</b> {item.unit || "szt."}</p>
                                        </div>
                                        <button onClick={function () { return addItemToAcceptProtocol(item); }} className="bg-purple-100 hover:bg-purple-600 text-purple-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition">Dodaj</button>
                                    </div>); }))}
                        </div>
                    </div>
                </div>)}

            {/* SUB-MODAL WEWNĄTRZ AKCEPTACJI ZWROTÓW (Wpis całkowicie ręczny) */}
            {isAddManualToAcceptOpen && (<div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 animate-fade-in">
                        <h3 className="text-lg font-black text-purple-700 mb-4 flex items-center gap-2"><span>📝</span> Dodaj nowy wpis z palca</h3>
                        <div className="space-y-4 mb-6">
                            <div>
                                <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Nazwa przedmiotu / materiału</label>
                                <input type="text" value={manualName} onChange={function (e) { return setManualName(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-purple-500 font-bold"/>
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Przyjęta Ilość</label>
                                    <input type="number" min="0.01" step="any" value={manualQty} onChange={function (e) { return setManualQty(e.target.value === "" ? "" : Number(e.target.value)); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-purple-500 font-bold text-center"/>
                                </div>
                                <div className="w-[45%]">
                                    <label className="block text-[11px] font-black text-slate-400 uppercase mb-1">Jednostka</label>
                                    <select value={manualUnit} onChange={function (e) { return setManualUnit(e.target.value); }} className="w-full p-3 border-2 rounded-xl outline-none focus:border-purple-500 font-bold bg-white text-center cursor-pointer">
                                        <option value="szt.">szt.</option><option value="kg">kg</option><option value="mb">mb</option><option value="m²">m²</option><option value="m³">m³</option><option value="kpl.">kpl.</option><option value="opak.">opak.</option>
                                    </select>
                                </div>
                            </div>
                            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-purple-50/80 border border-purple-200 cursor-pointer hover:bg-purple-100/80 transition">
                                <input type="checkbox" checked={manualIsPermanent} onChange={function (e) {
                var checked = e.target.checked;
                setManualIsPermanent(checked);
                if (!checked) {
                    setManualLocation("");
                    setManualCategory("");
                    setManualSubcategory("");
                }
            }} className="w-4 h-4 mt-0.5 text-purple-600 rounded border-slate-300 focus:ring-purple-500"/>
                                <div className="flex flex-col">
                                    <span className="text-xs font-bold text-slate-800">
                                        Dodaj do stałych pozycji w dziale Drobnica / Materiały
                                    </span>
                                    <span className="text-[10px] text-slate-500 leading-tight">
                                        {manualIsPermanent ? "Pozycja zostanie na stałe w bazie magazynu" : "Wpis doraźny (zostanie usunięty z bazy po rozliczeniu/zwrocie)"}
                                    </span>
                                </div>
                            </label>
                            {renderManualPermanentSettings("purple")}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={function () { setIsAddManualToAcceptOpen(false); resetManualFields(); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmAddManualToAccept} className="flex-1 py-3 bg-purple-600 text-white font-black rounded-xl hover:bg-purple-700 shadow-md transition">Zatwierdź wpis</button>
                        </div>
                    </div>
                </div>)}

            {/* MINI-MODAL: Wybór ilości dla ZWROTU PAPIEROWEGO */}
            {paperBulkPickModal && (<div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-fade-in border-2 border-orange-300">
                        <h3 className="text-lg font-black text-orange-800 mb-1">Ilość z dokumentu papierowego</h3>
                        <p className="text-sm text-slate-500 mb-5">
                            <span className="font-bold text-slate-700">{paperBulkPickModal.item.name}</span>
                        </p>
                        <input type="number" min="1" max={paperBulkPickModal.item.availableToReturn} value={paperBulkPickModal.qty} onChange={function (e) { return setPaperBulkPickModal(function (p) { return p ? __assign(__assign({}, p), { qty: Math.max(1, Math.min(Number(e.target.value), p.item.availableToReturn)) }) : p; }); }} className="w-full text-center text-3xl font-black p-3 border-2 rounded-xl outline-none focus:border-orange-500 mb-2" autoFocus/>
                        <p className="text-[11px] text-slate-400 text-center mb-6">
                            Na budowie jest (max do zwrotu): <span className="font-bold text-slate-600">{paperBulkPickModal.item.availableToReturn} {paperBulkPickModal.item.unit || "szt."}</span>
                        </p>
                        <div className="flex gap-3">
                            <button onClick={function () { return setPaperBulkPickModal(null); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                            <button onClick={confirmPaperBulkAdd} className="flex-1 py-3 bg-orange-500 text-white font-black rounded-xl hover:bg-orange-600 shadow-md transition">Zatwierdź ilość</button>
                        </div>
                    </div>
                </div>)}

            {investigationData && (<ClaimInvestigationModal_1.default isOpen={!!investigationData} onClose={function () { setAcceptInputs(function (prev) {
            var _a;
            return (__assign(__assign({}, prev), (_a = {}, _a[investigationData.inventoryId] = __assign(__assign({}, prev[investigationData.inventoryId]), { createClaim: false }), _a)));
        }); setInvestigationData(null); }} onClaimCreated={function (_claimId, _docId) { setInvestigationData(null); setInvestigationDone(true); setTimeout(function () { return handleAcceptSubmit(true); }, 100); }} inventoryId={investigationData.inventoryId} inventoryName={investigationData.inventoryName} inventoryNumber={investigationData.inventoryNumber} siteName={investigationData.siteName} reportedByUid={(user === null || user === void 0 ? void 0 : user.uid) || ""} reportedByName={"".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)} warehouseNotes={investigationData.warehouseNotes} declaredStatus={investigationData.declaredStatus}/>)}

            {/* MODAL KOREKTY PROTOKOŁU (DEDYKOWANY FORMULARZ KORYGUJĄCY) */}
            {isCorrectionModalOpen && correctionParentProtocol && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-8 max-h-[90vh] overflow-y-auto animate-fade-in border-t-4 border-orange-500">
                        <div className="flex justify-between items-start mb-6 border-b pb-4">
                            <div>
                                <h2 className="text-xl font-black text-slate-800">✏️ Wystaw Korektę Dokumentu</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Korygujesz: <span className="font-bold text-orange-600">{correctionParentProtocol.protocolId}</span> (Lokalizacja: {correctionParentProtocol.destinationName || correctionParentProtocol.sourceName})</p>
                            </div>
                            <button onClick={function () { setIsCorrectionModalOpen(false); setCorrectionParentProtocol(null); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <form onSubmit={handleCorrectionSubmit} className="space-y-5">
                            <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2">
                                {correctionCart.map(function (cItem, index) {
                var isUnique = cItem.type === "UNIQUE";
                var originalItem = correctionParentProtocol.items[index];
                var hasIdChanged = originalItem && originalItem.inventoryId !== cItem.inventoryId;
                var isDeleted = cItem.action === "DELETE";
                // --- 🤖 PROJEKTOWANIE WIZUALNYCH KART URZĄDZEŃ I RUCHÓW SYSTEMOWYCH (Korekta + Usuwanie) ---
                var previewCards = null;
                if (isDeleted && originalItem) {
                    // --- PRZYPADEK 0: CAŁKOWITE WYCOFANIE POZYCJI Z PROTOKOŁU (KASOWANIE POMYŁKOWEGO WYDANIA/ZWROTU) ---
                    if (correctionParentProtocol.type === "WYDANIE") {
                        previewCards = (<div className="bg-white border border-red-200 rounded-xl overflow-hidden shadow-sm flex flex-col w-full animate-fade-in">
                                                    <div className="bg-red-50 px-3 py-1.5 border-b border-red-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-red-600">
                                                        <span>🚨 Usunięcie pozycji z wydania</span>
                                                    </div>
                                                    <div className="p-3 flex-1 space-y-1">
                                                        <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                        <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                            <p>Nr Mag: <b className="text-slate-700">{cItem.inventoryNumber || "brak"}</b></p>
                                                            <p>Status: <b className="text-red-600">WYCOFANA</b></p>
                                                        </div>
                                                    </div>
                                                    <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                        <span>📥</span> Sprzęt zostanie całkowicie skasowany z protokołu i wycofany z budowy na MAGAZYN GŁÓWNY.
                                                    </div>
                                                </div>);
                    }
                    else {
                        // ANULOWANIE JEDNEGO ZE ZWROTÓW
                        previewCards = (<div className="bg-white border border-red-200 rounded-xl overflow-hidden shadow-sm flex flex-col w-full animate-fade-in">
                                                    <div className="bg-red-50 px-3 py-1.5 border-b border-red-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-red-600">
                                                        <span>🚨 Usunięcie pozycji ze zwrotu</span>
                                                    </div>
                                                    <div className="p-3 flex-1 space-y-1">
                                                        <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                        <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                            <p>Nr Mag: <b className="text-slate-700">{cItem.inventoryNumber || "brak"}</b></p>
                                                            <p>Status: <b className="text-red-600">WYCOFANA</b></p>
                                                        </div>
                                                    </div>
                                                    <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                        <span>📤</span> Zwrócenie tego sprzętu zostanie anulowane. Wróci on jako dłużny na budowę: {correctionParentProtocol.sourceName}.
                                                    </div>
                                                </div>);
                    }
                }
                else if (isUnique && originalItem) {
                    if (!hasIdChanged) {
                        // --- PRZYPADEK A: BEZ PODMIANY URZĄDZENIA ---
                        var currentLoc = correctionParentProtocol.type === "WYDANIE"
                            ? correctionParentProtocol.destinationName
                            : "MAGAZYN";
                        previewCards = (<div className="space-y-3 w-full animate-fade-in">
                                                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                                                        <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-slate-400">
                                                            <span>Karta Urządzenia (Korekta Danych)</span>
                                                        </div>
                                                        <div className="p-3 flex-1 space-y-1">
                                                            <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                            <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                                <p>Nr Mag: <b className="text-slate-700">{cItem.inventoryNumber || "brak"}</b></p>
                                                                <p>Lokalizacja w bazie: <b className="text-slate-700">{currentLoc}</b></p>
                                                            </div>
                                                        </div>
                                                        <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                            <span>⚙️</span> Zostaną zaktualizowane tylko uwagi i status techniczny na: {cItem.finalStatus.toUpperCase()}
                                                        </div>
                                                    </div>
                                                </div>);
                    }
                    else {
                        // --- PRZYPADEK B: PODMIANA URZĄDZENIA (hasIdChanged === true) ---
                        var foundNewInv = inventory.find(function (inv) { return inv.id === cItem.inventoryId; });
                        var newLocName = (foundNewInv === null || foundNewInv === void 0 ? void 0 : foundNewInv.currentLocation) || "MAGAZYN";
                        if (correctionParentProtocol.type === "WYDANIE") {
                            previewCards = (<div className="grid grid-cols-1 gap-3 w-full animate-fade-in">
                                                        {/* Karta 1: Urządzenie Wycofywane */}
                                                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                                                            <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-red-500">
                                                                <span>1. Urządzenie Wycofywane (Zostaje na Magazynie)</span>
                                                            </div>
                                                            <div className="p-3 flex-1 space-y-1">
                                                                <p className="font-bold text-slate-800 text-xs">{originalItem.name}</p>
                                                                <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                                    <p>Nr Mag: <b className="text-slate-700">{originalItem.inventoryNumber || "brak"}</b></p>
                                                                    <p>Lokalizacja przed korektą: <b className="text-slate-700">{correctionParentProtocol.destinationName}</b></p>
                                                                </div>
                                                            </div>
                                                            <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                                <span>📥</span> Zostanie zdjęte z budowy i wróci na: MAGAZYN GŁÓWNY
                                                            </div>
                                                        </div>

                                                        {/* Karta 2: Urządzenie Podmieniane */}
                                                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                                                            <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-green-600">
                                                                <span>2. Urządzenie Podmieniane (Jedzie na Budowę)</span>
                                                            </div>
                                                            <div className="p-3 flex-1 space-y-1">
                                                                <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                                <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                                    <p>Nr Mag: <b className="text-slate-700">{cItem.inventoryNumber || "brak"}</b></p>
                                                                    <p>Obecnie w bazie: <b className="text-slate-700">{newLocName}</b></p>
                                                                </div>
                                                            </div>
                                                            <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                                <span>📤</span> Zostanie pobrane i wydane na budowę: {correctionParentProtocol.destinationName}
                                                            </div>
                                                        </div>
                                                    </div>);
                        }
                        else {
                            // KOREKTA ZWROTU
                            previewCards = (<div className="grid grid-cols-1 gap-3 w-full animate-fade-in">
                                                        {/* Karta 1: Urządzenie Wycofywane ze Zwrotu */}
                                                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                                                            <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-red-500">
                                                                <span>1. Wyrejestrowanie Błędnego Zwrotu</span>
                                                            </div>
                                                            <div className="p-3 flex-1 space-y-1">
                                                                <p className="font-bold text-slate-800 text-xs">{originalItem.name}</p>
                                                                <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                                    <p>Nr Mag: <b className="text-slate-700">{originalItem.inventoryNumber || "brak"}</b></p>
                                                                    <p>Zarejestrowane jako: <b className="text-slate-700">Zwrot (na magazynie)</b></p>
                                                                </div>
                                                            </div>
                                                            <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                                <span>📤</span> Zostanie usunięte z magazynu i cofnięte na budowę: {correctionParentProtocol.sourceName}
                                                            </div>
                                                        </div>

                                                        {/* Karta 2: Urządzenie które faktycznie zjechało */}
                                                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                                                            <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-green-600">
                                                                <span>2. Urządzenie Faktycznie Zwracane</span>
                                                            </div>
                                                            <div className="p-3 flex-1 space-y-1">
                                                                <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                                <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                                    <p>Nr Mag: <b className="text-slate-700">{cItem.inventoryNumber || "brak"}</b></p>
                                                                    <p>Obecnie w bazie: <b className="text-slate-700">{newLocName}</b></p>
                                                                </div>
                                                            </div>
                                                            <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                                <span>📥</span> Zostanie zdjęte z budowy i poprawnie zwrócone na: MAGAZYN ({cItem.finalStatus.toUpperCase()})
                                                            </div>
                                                        </div>
                                                    </div>);
                        }
                    }
                }
                else if (originalItem) {
                    // --- PRZYPADEK C: ELEMENTY ILOŚCIOWE (BULK) ---
                    var oldQty = originalItem.quantity !== undefined ? originalItem.quantity : (originalItem.receivedQty || 1);
                    var newQty = cItem.quantity;
                    var delta = newQty - oldQty;
                    var actionText = "";
                    if (delta === 0)
                        actionText = "⚙️ Brak zmian ilościowych. Korygowane są wyłącznie notatki.";
                    else if (correctionParentProtocol.type === "WYDANIE") {
                        actionText = delta > 0
                            ? "\uD83D\uDCE4 Z magazynu zostanie doci\u0105gni\u0119te i wydane: +".concat(delta, " ").concat(cItem.unit, " na budow\u0119")
                            : "\uD83D\uDCE5 Na magazyn wr\u00F3ci nadwy\u017Cka z budowy: ".concat(Math.abs(delta), " ").concat(cItem.unit);
                    }
                    else {
                        actionText = delta > 0
                            ? "\uD83D\uDCE5 Na magazyn wp\u0142ynie dodatkowo: +".concat(delta, " ").concat(cItem.unit, " (budowa rozliczona)")
                            : "\uD83D\uDCE4 Z magazynu zostanie wycofane: ".concat(Math.abs(delta), " ").concat(cItem.unit, " (d\u0142ug budowy wzro\u015Bnie)");
                    }
                    previewCards = (<div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col w-full animate-fade-in">
                                                <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-orange-500">
                                                    <span>Materiały Ilościowe (BULK) - Automatyczne Wycofanie</span>
                                                </div>
                                                <div className="p-3 flex-1 space-y-1">
                                                    <p className="font-bold text-slate-800 text-xs">{cItem.name}</p>
                                                    <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                        <p>Ilość na protokole: <b className="text-slate-700">{oldQty} {cItem.unit}</b></p>
                                                        <p>Typ materiału: <b className="text-slate-700">Ilościowy (BULK)</b></p>
                                                    </div>
                                                </div>
                                                <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                    {actionText}
                                                </div>
                                            </div>);
                }
                return (<div key={index} className="p-5 border border-slate-200 rounded-2xl bg-slate-50/50 space-y-3 relative">
                                            <div className="flex justify-between items-start border-b pb-2 mb-2">
                                                <div>
                                                    <p className="font-black text-sm text-slate-800">{cItem.name}</p>
                                                    <p className="text-[10px] font-mono text-slate-500 mt-0.5">Typ: {isUnique ? 'Narzędzie (UNIQUE)' : 'Rusztowanie (BULK)'} • Obecny kod: {cItem.inventoryNumber || "brak"}</p>
                                                </div>
                                            </div>

                                            {/* UKŁAD 50/50: Lewa to Formularz, Prawa to Podgląd w postaci Kart */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-4 rounded-xl border border-slate-100">

                                                {/* --- LEWA KOLUMNA: EDYCJA DANYCH --- */}
                                                <div className="space-y-4">
                                                    {/* Nowy Selektor Wyboru Akcji dla tej pozycji na protokole */}
                                                    <div>
                                                        <label className="block text-[10px] font-black text-red-600 uppercase mb-1.5">Akcja dla tej pozycji protokołu:</label>
                                                        <select value={cItem.action || "KEEP"} onChange={function (e) {
                        var updatedCart = __spreadArray([], correctionCart, true);
                        updatedCart[index].action = e.target.value;
                        setCorrectionCart(updatedCart);
                    }} className="w-full p-2 border-2 border-red-200 rounded-lg text-xs font-bold outline-none bg-red-50/20 focus:border-red-500">
                                                            <option value="KEEP">✅ Pozostaw na dokumencie (lub podmień urządzenie)</option>
                                                            <option value="DELETE">❌ Wycofaj i skasuj tę pozycję z dokumentu</option>
                                                        </select>
                                                    </div>

                                                    {/* Pola konfiguracji wyboru pokazujemy tylko wtedy, gdy NIE usuwamy pozycji */}
                                                    {!isDeleted && (<>
                                                            {isUnique ? (<>
                                                                    {/* Wyszukiwarka inline nad selectem */}
                                                                    <div>
                                                                        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">1. Szukaj urządzenia:</label>
                                                                        <input type="text" placeholder="🔍 Wpisz nazwę lub nr magazynowy..." value={correctionSearchQueries[index] || ""} onChange={function (e) { return setCorrectionSearchQueries(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[index] = e.target.value, _a)));
                        }); }} className="w-full p-2 border-2 border-slate-200 rounded-lg text-xs font-semibold outline-none bg-slate-50 focus:border-orange-500 focus:bg-white transition"/>
                                                                    </div>

                                                                    <div>
                                                                        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">2. Wybierz urządzenie do podmiany:</label>
                                                                        <select value={cItem.inventoryId} onChange={function (e) {
                                var selectedId = e.target.value;
                                var foundInv = inventory.find(function (i) { return i.id === selectedId; });
                                var updatedCart = __spreadArray([], correctionCart, true);
                                updatedCart[index].inventoryId = selectedId;
                                updatedCart[index].name = (foundInv === null || foundInv === void 0 ? void 0 : foundInv.name) || cItem.name;
                                updatedCart[index].inventoryNumber = (foundInv === null || foundInv === void 0 ? void 0 : foundInv.inventoryNumber) || "";
                                setCorrectionCart(updatedCart);
                            }} className="w-full p-2 border rounded-lg text-xs font-bold outline-none bg-white">
                                                                            <option value={cItem.inventoryId}>
                                                                                {cItem.name} (nr {cItem.inventoryNumber}) [Obecna lokalizacja w bazie: {cItem.currentLocation || "MAGAZYN"}]
                                                                            </option>
                                                                            <optgroup label="Te same urządzenia w systemie">
                                                                                {inventory
                                .filter(function (inv) {
                                if (inv.type !== "UNIQUE" || inv.name !== cItem.name || inv.id === cItem.inventoryId)
                                    return false;
                                var search = (correctionSearchQueries[index] || "").toLowerCase();
                                if (!search)
                                    return true;
                                return inv.name.toLowerCase().includes(search) || (inv.inventoryNumber || "").toLowerCase().includes(search);
                            })
                                .map(function (inv) { return (<option key={inv.id} value={inv.id}>
                                                                                            {inv.name} (nr {inv.inventoryNumber}) [Lokalizacja: {inv.currentLocation || "MAGAZYN"}]
                                                                                        </option>); })}
                                                                            </optgroup>
                                                                            <optgroup label="Inne urządzenia UNIQUE w systemie">
                                                                                {inventory
                                .filter(function (inv) {
                                if (inv.type !== "UNIQUE" || inv.name === cItem.name || inv.id === cItem.inventoryId)
                                    return false;
                                var search = (correctionSearchQueries[index] || "").toLowerCase();
                                if (!search)
                                    return true;
                                return inv.name.toLowerCase().includes(search) || (inv.inventoryNumber || "").toLowerCase().includes(search);
                            })
                                .sort(function (a, b) { return a.name.localeCompare(b.name); })
                                .map(function (inv) { return (<option key={inv.id} value={inv.id}>
                                                                                            {inv.name} (nr {inv.inventoryNumber}) [Lokalizacja: {inv.currentLocation || "MAGAZYN"}]
                                                                                        </option>); })}
                                                                            </optgroup>
                                                                        </select>
                                                                    </div>

                                                                    {correctionParentProtocol.type === "ZWROT" && (<div>
                                                                            <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Popraw stan techniczny przy zwrocie:</label>
                                                                            <select value={cItem.finalStatus} onChange={function (e) {
                                    var updatedCart = __spreadArray([], correctionCart, true);
                                    updatedCart[index].finalStatus = e.target.value;
                                    setCorrectionCart(updatedCart);
                                }} className="p-2 border rounded-lg text-xs font-bold outline-none bg-white w-full">
                                                                                <option value="sprawne">✅ Sprawne</option>
                                                                                <option value="do przeglądu">⚠️ Do przeglądu</option>
                                                                                <option value="uszkodzone">❌ Uszkodzone</option>
                                                                            </select>
                                                                        </div>)}
                                                                </>) : (
                        /* Korekta ilościowa dla BULK */
                        <div>
                                                                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Skorygowana Ilość:</label>
                                                                    <div className="flex items-center gap-1.5">
                                                                        <input type="number" min="1" step="any" value={cItem.quantity} onChange={function (e) {
                                var updatedCart = __spreadArray([], correctionCart, true);
                                updatedCart[index].quantity = Number(e.target.value);
                                setCorrectionCart(updatedCart);
                            }} className="w-20 p-1.5 border rounded-lg text-center font-bold outline-none bg-slate-50"/>
                                                                        <span className="text-xs font-bold text-slate-500">{cItem.unit}</span>
                                                                    </div>
                                                                </div>)}
                                                        </>)}

                                                    {/* Wpis uwag pozostaje zawsze aktywny */}
                                                    <div>
                                                        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Uwagi do korektora (notatki):</label>
                                                        <input type="text" placeholder={isDeleted ? "Wpisz np. usunięto z powodu pomyłki magazyniera..." : "np. korekta pomyłki seryjnej..."} value={cItem.warehouseNotes} onChange={function (e) {
                        var updatedCart = __spreadArray([], correctionCart, true);
                        updatedCart[index].warehouseNotes = e.target.value;
                        setCorrectionCart(updatedCart);
                    }} className="w-full text-xs p-2 border-2 rounded-lg outline-none focus:border-orange-500"/>
                                                    </div>
                                                </div>

                                                {/* --- PRAWA KOLUMNA: PODGLĄD SYSTEMOWY W POSTACI KART --- */}
                                                <div className="bg-slate-50/50 border border-slate-200 p-4 rounded-xl flex flex-col justify-between">
                                                    <div>
                                                        <p className="font-bold text-xs text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                                                            <span>📋</span> Podgląd operacji systemowych
                                                        </p>
                                                        <div className="space-y-3">
                                                            {previewCards}
                                                        </div>
                                                    </div>
                                                    <div className="text-[10px] text-blue-500 font-bold bg-blue-100/30 p-2 rounded border border-blue-100 text-center mt-4">
                                                        Zabezpieczenie chronologii bazy aktywne
                                                    </div>
                                                </div>

                                            </div>
                                        </div>);
            })}
                            </div>

                            <div className="border-t border-slate-100 pt-4 flex justify-end gap-3">
                                <button type="button" onClick={function () { setIsCorrectionModalOpen(false); setCorrectionParentProtocol(null); }} className="px-5 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg">Anuluj</button>
                                <button type="submit" disabled={isCorrectionSubmitting} className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white font-black rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-2">
                                    {isCorrectionSubmitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                                    {isCorrectionSubmitting ? "Zapisywanie..." : "Zatwierdź Korektę"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL INTELIGENTNEGO ANULOWANIA PROTOKOŁU */}
            {isCancelModalOpen && cancelProtocol && (<div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl p-8 max-h-[90vh] overflow-y-auto animate-fade-in border-t-4 border-red-500">
                        <div className="flex justify-between items-start mb-6 border-b pb-4">
                            <div>
                                <h2 className="text-xl font-black text-red-600">🚫 Konfigurator Anulowania</h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Anulujesz dokument: <span className="font-bold">{cancelProtocol.protocolId}</span>
                                    (Z dnia: {cancelProtocol.documentDate || ((_d = cancelProtocol.createdAt) === null || _d === void 0 ? void 0 : _d.split('T')[0])})
                                </p>
                            </div>
                            <button onClick={function () { setIsCancelModalOpen(false); setCancelProtocol(null); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <div className="bg-blue-50 text-blue-800 text-xs p-4 rounded-xl border border-blue-200 mb-6 flex gap-3">
                            <span className="text-xl">ℹ️</span>
                            <p>
                                Weryfikacja chronologiczna (PESAM AI): Elementy ilościowe ("Bulk") wrócą automatycznie na stan. Dla urządzeń unikalnych ("Unique") system sprawdza, czy anulowanie odbywa się w odpowiedniej kolejności. Przejrzyj historię urządzeń i zdecyduj, dokąd fizycznie wycofać sprzęt (jeśli dotyczy).
                            </p>
                        </div>

                        <div className="space-y-6">
                            {cancelProtocol.items.filter(function (i) { return i.type === "UNIQUE" && !i.isNewManual; }).map(function (item) {
                var _a, _b;
                var pDate = cancelProtocol.documentDate || ((_a = cancelProtocol.createdAt) === null || _a === void 0 ? void 0 : _a.split('T')[0]);
                var lastOp = resolvedLastOpDates[item.inventoryId];
                var isRetroactive = lastOp && pDate < lastOp;
                var histories = cancelItemHistories[item.inventoryId] || [];
                var selectedDestId = cancelItemDestinations[item.inventoryId] || "MAGAZYN";
                var isGoingToWarehouse = selectedDestId === "MAGAZYN";
                var destSiteName = isGoingToWarehouse ? "MAGAZYN GŁÓWNY" : (((_b = sites.find(function (s) { return s.id === selectedDestId; })) === null || _b === void 0 ? void 0 : _b.name) || "Nieznana budowa");
                // --- DYNAMICZNY GENERATOR PASZPORTÓW I ZIELONYCH PODSUMOWAŃ DLA ANULOWANIA ---
                var passportTitle = "";
                var passportActionText = "";
                var passportActionColor = "";
                var passportLoc = "";
                if (isRetroactive) {
                    passportTitle = "Karta Urządzenia (Wpis Retrospektywny)";
                    passportActionText = "\u26A0\uFE0F Sprz\u0119t ma nowszy ruch z dnia ".concat(lastOp, ". System wycofa histori\u0119 tego dokumentu, ale nie zmieni fizycznego przypisania urz\u0105dzenia w bazie.");
                    passportActionColor = "bg-yellow-50 text-yellow-800 border-yellow-200";
                    passportLoc = "Obecnie na innej budowie w bazie";
                }
                else {
                    if (cancelProtocol.type === "WYDANIE") {
                        passportTitle = "Karta Urządzenia (Wycofanie z Budowy)";
                        passportActionText = "\uD83D\uDCE5 Zostanie zdj\u0119te z budowy i zwr\u00F3cone na: ".concat(destSiteName);
                        passportActionColor = "bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5";
                        passportLoc = cancelProtocol.destinationName;
                    }
                    else {
                        passportTitle = "Karta Urządzenia (Cofnięcie Zwrotu)";
                        passportActionText = "\uD83D\uDCE4 Zostanie zdj\u0119te z magazynu i przywr\u00F3cone jako d\u0142u\u017Cne na budow\u0119: ".concat(cancelProtocol.sourceName);
                        passportActionColor = "bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5";
                        passportLoc = "MAGAZYN GŁÓWNY";
                    }
                }
                return (<div key={item.inventoryId} className="p-5 border border-slate-200 rounded-2xl bg-slate-50/50 space-y-3 relative">
                                        <div className="flex justify-between items-start border-b pb-2 mb-2">
                                            <div>
                                                <p className="font-black text-sm text-slate-800">{item.name}</p>
                                                <p className="text-[10px] font-mono text-slate-500 mt-0.5">Typ: Narzędzie (UNIQUE) • Obecny kod: {item.inventoryNumber || "brak"}</p>
                                            </div>
                                        </div>

                                        {/* UKŁAD 50/50: Lewa to konfiguracja i historia, Prawa to paszport urządzenia z zielonym ruchem */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-4 rounded-xl border border-slate-100">

                                            {/* --- LEWA STRONA: DECYZJA I HISTORIA --- */}
                                            <div className="space-y-4">
                                                {!isRetroactive && cancelProtocol.type === "WYDANIE" ? (<div>
                                                        <label className="block text-[10px] font-black text-red-600 uppercase mb-1.5">Gdzie fizycznie odłożyć ten sprzęt?</label>
                                                        <select value={cancelItemDestinations[item.inventoryId] || "MAGAZYN"} onChange={function (e) { return setCancelItemDestinations(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[item.inventoryId] = e.target.value, _a)));
                    }); }} className="w-full text-xs font-bold p-2 border-2 border-red-200 rounded-lg outline-none focus:border-red-500 bg-red-50/30">
                                                            <option value="MAGAZYN">MAGAZYN GŁÓWNY</option>
                                                            <optgroup label="Aktywne budowy (Bezpośredni zwrot na inną budowę)">
                                                                {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                                                            </optgroup>
                                                        </select>
                                                    </div>) : (<div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                        {isRetroactive
                            ? "Urządzenie poszło już dalej w obieg. Parametry docelowe są zablokowane ze względów bezpieczeństwa bazy."
                            : "Wycofanie zwrotu: Sprz\u0119t zostanie \u015Bci\u0105gni\u0119ty z magazynu i przypisany z powrotem do budowy: ".concat(cancelProtocol.sourceName, ".")}
                                                    </div>)}

                                                {/* Krótka historia dla ułatwienia decyzji */}
                                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                    <p className="text-[10px] font-black uppercase text-slate-400 mb-2 border-b pb-1">Historia urządzenia (Ostatnie wpisy)</p>
                                                    <div className="space-y-2 max-h-24 overflow-y-auto pr-1 text-[10px]">
                                                        {histories.length === 0 ? <p className="text-slate-400 italic">Brak wpisów.</p> : histories.map(function (h, idx) {
                        var _a;
                        return (<div key={idx} className="flex gap-2 items-start">
                                                                <span className="font-bold text-slate-500 w-16 shrink-0">{h.documentDate || ((_a = h.date) === null || _a === void 0 ? void 0 : _a.split('T')[0])}</span>
                                                                <span className="text-slate-700">{h.description}</span>
                                                            </div>);
                    })}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* --- PRAWA STRONA: PASZPORT URZĄDZENIA --- */}
                                            <div className="bg-slate-50/50 border border-slate-200 p-4 rounded-xl flex flex-col justify-between">
                                                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col w-full">
                                                    <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-slate-400">
                                                        <span>{passportTitle}</span>
                                                    </div>
                                                    <div className="p-3 flex-1 space-y-1">
                                                        <p className="font-bold text-slate-800 text-xs">{item.name}</p>
                                                        <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                            <p>Nr Mag: <b className="text-slate-700">{item.inventoryNumber || "brak"}</b></p>
                                                            <p>Lokalizacja przed anulowaniem: <b className="text-slate-700">{passportLoc}</b></p>
                                                        </div>
                                                    </div>
                                                    <div className={"p-2.5 px-3 border-t text-[10px] font-bold ".concat(passportActionColor)}>
                                                        {passportActionText}
                                                    </div>
                                                </div>
                                                <div className="text-[10px] text-red-500 font-bold bg-red-100/30 p-2 rounded border border-red-100 text-center mt-4 uppercase tracking-wider">
                                                    Wycofanie transakcji
                                                </div>
                                            </div>

                                        </div>
                                    </div>);
            })}

                            {/* Grupa dla BULK */}
                            {cancelProtocol.items.filter(function (i) { return i.type === "BULK"; }).length > 0 && (<div className="grid grid-cols-1 gap-3">
                                    {cancelProtocol.items.filter(function (i) { return i.type === "BULK"; }).map(function (item, idx) {
                    var qty = item.receivedQty !== undefined ? item.receivedQty : (item.quantity !== undefined ? item.quantity : 1);
                    var actionText = cancelProtocol.type === "WYDANIE"
                        ? "\uD83D\uDCE5 Z alokacji budowy ".concat(cancelProtocol.destinationName, " zostanie zdj\u0119te i zwr\u00F3cone na MAGAZYN: ").concat(qty, " ").concat(item.unit)
                        : "\uD83D\uDCE4 Z magazynu zostanie odj\u0119te i przywr\u00F3cone na budow\u0119 ".concat(cancelProtocol.sourceName, ": ").concat(qty, " ").concat(item.unit);
                    return (<div key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col w-full animate-fade-in">
                                                <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[9px] font-black uppercase tracking-wider text-orange-500">
                                                    <span>Materiały Ilościowe (BULK) - Automatyczne Wycofanie</span>
                                                </div>
                                                <div className="p-3 flex-1 space-y-1">
                                                    <p className="font-bold text-slate-800 text-xs">{item.name}</p>
                                                    <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                                                        <p>Ilość na protokole: <b className="text-slate-700">{qty} {item.unit}</b></p>
                                                        <p>Typ materiału: <b className="text-slate-700">Ilościowy (BULK)</b></p>
                                                    </div>
                                                </div>
                                                <div className="p-2.5 px-3 border-t text-[10px] font-bold bg-green-50 text-green-700 border-green-100 flex items-center gap-1.5">
                                                    {actionText}
                                                </div>
                                            </div>);
                })}
                                </div>)}
                        </div>

                        <div className="border-t border-slate-200 mt-6 pt-5 flex justify-end gap-3">
                            <button onClick={function () { setIsCancelModalOpen(false); setCancelProtocol(null); }} className="px-6 py-2.5 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition">Przerwij i wróć</button>
                            <button onClick={confirmCancellation} disabled={isSubmitting} className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl shadow-md disabled:bg-slate-400 transition flex items-center gap-2">
                                {isSubmitting ? "Przetwarzanie..." : "Potwierdź Anulowanie"}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL: KREATOR TRWAŁEGO USUWANIA */}
            {isHardDeleteModalOpen && hardDeleteProtocol && (<div className="fixed inset-0 bg-black/80 z-[80] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl p-8 max-h-[90vh] overflow-y-auto animate-fade-in border-t-8 border-red-700">
                        <div className="flex justify-between items-start mb-6 border-b pb-4">
                            <div>
                                <h2 className="text-2xl font-black text-red-700 flex items-center gap-2">
                                    <span>⚠️</span> Trwałe Kasowanie i Odzyskiwanie Stanów
                                </h2>
                                <p className="text-xs text-slate-500 mt-1">
                                    Kasujesz dokument: <span className="font-bold">{hardDeleteProtocol.protocolId}</span>
                                    (Data operacji: {hardDeleteProtocol.documentDate || ((_e = hardDeleteProtocol.createdAt) === null || _e === void 0 ? void 0 : _e.split('T')[0])})
                                </p>
                            </div>
                            <button onClick={function () { setIsHardDeleteModalOpen(false); setHardDeleteProtocol(null); }} className="text-3xl text-slate-400 hover:text-red-600 leading-none">&times;</button>
                        </div>

                        <div className="bg-red-50 text-red-900 text-xs p-4 rounded-xl border border-red-200 mb-6 flex gap-3 shadow-inner">
                            <span className="text-2xl">🚨</span>
                            <p className="font-medium">
                                Ta operacja całkowicie wykasuje protokół z bazy. System spróbuje automatycznie cofnąć sprzęt do poprzednich lokalizacji i odzyskać ilości (BULK). <br />
                                <strong className="font-black underline">Przejrzyj poniższe kroki przed ostatecznym zatwierdzeniem.</strong>
                            </p>
                        </div>

                        <div className="space-y-6">
                            {hardDeleteProtocol.items.map(function (item, idx) {
                var _a, _b, _c, _d, _e;
                if (item.isNewManual || item.isGhostItem)
                    return null;
                var isResidualOrWaste = item.isResidual ||
                    item.isWaste ||
                    item.inventoryNumber === "RESZTKI" ||
                    item.inventoryNumber === "ODPAD" ||
                    item.finalStatus === "odpad_utylizacja" ||
                    item.category === "Pozostałości budowlane";
                if (isResidualOrWaste) {
                    return (<div key={idx} className="p-4 border-2 border-amber-200 rounded-2xl bg-amber-50/70 space-y-1">
                                            <div className="flex justify-between items-center">
                                                <p className="font-black text-sm text-amber-950">🧱 {item.name}</p>
                                                <span className="text-[10px] font-black uppercase bg-amber-200 text-amber-900 px-2 py-0.5 rounded border border-amber-300">
                                                    Resztki / Odpady
                                                </span>
                                            </div>
                                            <p className="text-xs text-amber-900">
                                                Ilość: <b>{(_c = (_b = (_a = item.receivedQty) !== null && _a !== void 0 ? _a : item.declaredQty) !== null && _b !== void 0 ? _b : item.quantity) !== null && _c !== void 0 ? _c : 1} {item.unit || "szt."}</b>. 
                                                Wpis zostanie całkowicie wykasowany z historii bez modyfikowania bieżących stanów magazynowych.
                                            </p>
                                        </div>);
                }
                var localItem = inventory.find(function (i) { return i.id === item.inventoryId; });
                if (!localItem)
                    return (<div key={idx} className="p-4 bg-slate-100 text-slate-500 rounded-xl text-xs">
                                        Sprzęt: <b>{item.name}</b> został w międzyczasie usunięty z bazy. Przeliczanie dla tej pozycji zostanie pominięte.
                                    </div>);
                // WIDOK DLA SPRZĘTU UNIQUE
                if (localItem.type === "UNIQUE") {
                    var pDate = hardDeleteProtocol.documentDate || ((_d = hardDeleteProtocol.createdAt) === null || _d === void 0 ? void 0 : _d.split('T')[0]);
                    var lastOp = hardDeleteResolvedLastOpDates[item.inventoryId];
                    var isRetroactive = lastOp && pDate < lastOp;
                    var histories = hardDeleteItemHistories[item.inventoryId] || [];
                    return (<div key={idx} className="p-5 border-2 border-slate-200 rounded-2xl bg-white space-y-4">
                                            <div className="flex justify-between items-center border-b pb-2">
                                                <div>
                                                    <p className="font-black text-sm text-slate-800">{item.name}</p>
                                                    <p className="text-[10px] font-mono text-slate-500">Narzędzie (UNIQUE) • Nr Mag: {item.inventoryNumber || "brak"}</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <div className="space-y-3">
                                                    {!isRetroactive ? (<div className="bg-orange-50 p-3 rounded-lg border border-orange-200">
                                                            <label className="block text-[10px] font-black text-orange-800 uppercase mb-2">Gdzie ma trafić fizycznie po usunięciu z protokołu?</label>
                                                            <select value={hardDeleteItemDestinations[item.inventoryId] || "MAGAZYN"} onChange={function (e) { return setHardDeleteItemDestinations(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[item.inventoryId] = e.target.value, _a)));
                        }); }} className="w-full text-xs font-bold p-2 border border-orange-300 rounded outline-none">
                                                                <option value="MAGAZYN">Wraca na MAGAZYN GŁÓWNY</option>
                                                                <optgroup label="Cofnij na wybraną budowę">
                                                                    {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                                                                </optgroup>
                                                            </select>
                                                        </div>) : (<div className="text-xs text-yellow-800 bg-yellow-50 p-3 rounded-lg border border-yellow-200 font-bold">
                                                            ⚠️ Urządzenie ma już nowszą historię po dacie tego dokumentu. Zmiana jego fizycznej lokalizacji z tego poziomu jest zablokowana by uniknąć bałaganu. System zapisze tylko historię.
                                                        </div>)}
                                                </div>
                                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                    <p className="text-[10px] font-black uppercase text-slate-400 mb-1 border-b pb-1">Ostatnia historia dla kontekstu:</p>
                                                    <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1 text-[10px]">
                                                        {histories.length === 0 ? <p className="text-slate-400">Brak wpisów.</p> : histories.map(function (h, i) {
                            var _a;
                            return (<div key={i} className="flex gap-2">
                                                                <span className="font-bold text-slate-500 shrink-0">{h.documentDate || ((_a = h.date) === null || _a === void 0 ? void 0 : _a.split('T')[0])}</span>
                                                                <span className="text-slate-700 leading-tight">{h.description}</span>
                                                            </div>);
                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>);
                }
                // WIDOK DLA SPRZĘTU BULK
                if (localItem.type === "BULK") {
                    var qty = item.receivedQty !== undefined ? item.receivedQty : (item.quantity !== undefined ? item.quantity : 1);
                    var oldWh = localItem.availableQuantity;
                    var newWh = oldWh;
                    var siteId = hardDeleteProtocol.type === "WYDANIE" ? hardDeleteProtocol.destinationId : hardDeleteProtocol.sourceId;
                    var siteName = hardDeleteProtocol.type === "WYDANIE" ? hardDeleteProtocol.destinationName : hardDeleteProtocol.sourceName;
                    var oldSite = ((_e = localItem.allocations) === null || _e === void 0 ? void 0 : _e[siteId]) || 0;
                    var newSite = oldSite;
                    var arrowSign = "";
                    if (hardDeleteProtocol.type === "WYDANIE") {
                        newWh = oldWh + qty;
                        newSite = Math.max(0, oldSite - qty);
                        arrowSign = "Pobrane wydanie zostanie wycofane. Sprz\u0119t wr\u00F3ci na magazyn, a zejdzie z budowy.";
                    }
                    else {
                        newWh = Math.max(0, oldWh - qty);
                        newSite = oldSite + qty;
                        arrowSign = "Zarejestrowany zwrot zostanie cofni\u0119ty. Zdejmie to ze stanu magazynu i zn\u00F3w dopisze jako d\u0142ug budowy.";
                    }
                    return (<div key={idx} className="p-4 border-2 border-slate-200 rounded-2xl bg-slate-50 space-y-3">
                                            <div className="flex justify-between items-center border-b pb-2">
                                                <div>
                                                    <p className="font-black text-sm text-slate-800">{item.name}</p>
                                                    <p className="text-[10px] font-mono text-slate-500">Ilościowy (BULK) • Anulowana ilość: <b className="text-red-600">{qty} {item.unit}</b></p>
                                                </div>
                                                <div className="text-[9px] font-black uppercase bg-blue-100 text-blue-700 px-2 py-1 rounded">
                                                    Automatyczne Przeliczenie
                                                </div>
                                            </div>

                                            <p className="text-xs font-bold text-slate-600">{arrowSign}</p>

                                            <div className="grid grid-cols-2 gap-4 mt-2">
                                                <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-col items-center justify-center text-center">
                                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Stan: Magazyn Główny</p>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-bold text-slate-400 line-through">{oldWh}</span>
                                                        <span className="text-lg">➔</span>
                                                        <span className="text-lg font-black text-blue-600">{newWh} {item.unit}</span>
                                                    </div>
                                                </div>
                                                <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-col items-center justify-center text-center">
                                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Stan: {siteName}</p>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-bold text-slate-400 line-through">{oldSite}</span>
                                                        <span className="text-lg">➔</span>
                                                        <span className="text-lg font-black text-orange-600">{newSite} {item.unit}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>);
                }
                return null;
            })}
                        </div>

                        <div className="border-t border-slate-200 mt-8 pt-5 flex justify-end gap-3 bg-slate-50 -mx-8 -mb-8 p-6 rounded-b-3xl">
                            <button onClick={function () { setIsHardDeleteModalOpen(false); setHardDeleteProtocol(null); }} className="px-6 py-3 text-slate-700 font-bold bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition shadow-sm">
                                Przerwij
                            </button>
                            <button onClick={confirmHardDelete} disabled={isSubmitting} className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl shadow-md disabled:bg-slate-400 transition flex items-center gap-2">
                                {isSubmitting ? "Usuwanie z bazy..." : "Potwierdzam, Usuń Trwale"}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL SPRAWDZANIA DUPLIKATÓW I KATEGORYZACJI POZOSTAŁOŚCI BUDOWLANYCH */}
            {isDuplicateCheckModalOpen && residualDuplicateSuggestions.length > 0 && (<div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto animate-fade-in flex flex-col">
                        <div className="bg-gradient-to-r from-amber-600 via-orange-500 to-amber-700 p-6 rounded-t-3xl text-white shrink-0">
                            <div className="flex items-center gap-3">
                                <span className="text-3xl">🧱</span>
                                <div>
                                    <h2 className="text-xl font-black">Weryfikacja i Kategoryzacja Zwracanych Resztek</h2>
                                    <p className="text-amber-100 text-xs sm:text-sm mt-0.5">
                                        Scal zwrócone materiały z istniejącymi zapasami lub przypisz kategorię dla nowej kartoteki magazynowej.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                            {residualDuplicateSuggestions.map(function (suggestion) {
                var _a, _b, _c;
                var decision = residualDuplicateDecisions[suggestion.cartId] || {
                    action: suggestion.matches.length > 0 ? 'merge' : 'new',
                    targetId: (_a = suggestion.matches[0]) === null || _a === void 0 ? void 0 : _a.id,
                    category: ((_b = categoriesList[0]) === null || _b === void 0 ? void 0 : _b.name) || "Kleje i Zaprawy",
                    subcategory: ""
                };
                var hasMatches = suggestion.matches && suggestion.matches.length > 0;
                var selectedCatDef = categoriesList.find(function (c) { return c.name === decision.category; });
                return (<div key={suggestion.cartId} className="border-2 border-amber-200 rounded-2xl p-5 bg-amber-50/60 shadow-sm">
                                        {/* Nagłówek pozycji */}
                                        <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b border-amber-200">
                                            <div className="flex items-center gap-2.5">
                                                <span className="text-2xl">📦</span>
                                                <div>
                                                    <p className="font-black text-base text-slate-800">{suggestion.name}</p>
                                                    <p className="text-xs text-slate-600">
                                                        Do przyjęcia na stan: <strong className="text-amber-800">{suggestion.receivedQty} {suggestion.unit}</strong>
                                                    </p>
                                                </div>
                                            </div>
                                            <span className={"text-[11px] font-bold px-2.5 py-1 rounded-full ".concat(hasMatches ? "bg-amber-100 text-amber-800 border border-amber-300" : "bg-blue-100 text-blue-800 border border-blue-300")}>
                                                {hasMatches ? "\uD83D\uDD0D Znaleziono w bazie (".concat(suggestion.matches.length, ")") : "✨ Nowa pozycja (brak w bazie)"}
                                            </span>
                                        </div>

                                        {/* Jeśli znaleziono pasujące pozycje w bazie */}
                                        {hasMatches && (<div className="mb-4">
                                                <p className="text-xs font-black text-amber-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                                    <span>🔗</span>
                                                    <span>Scal z istniejącym towarem na magazynie:</span>
                                                </p>
                                                <div className="space-y-2">
                                                    {suggestion.matches.map(function (match) { return (<label key={match.id} className={"flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition ".concat(decision.action === 'merge' && decision.targetId === match.id
                                ? 'border-amber-500 bg-amber-100/90 shadow-sm'
                                : 'border-slate-200 bg-white hover:border-amber-300')}>
                                                            <input type="radio" name={"residual-decision-".concat(suggestion.cartId)} checked={decision.action === 'merge' && decision.targetId === match.id} onChange={function () { return setResidualDuplicateDecisions(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { action: 'merge', targetId: match.id, category: match.category || "Pozostałości budowlane", subcategory: match.subcategory || "" }), _a)));
                            }); }} className="accent-amber-600 w-4 h-4"/>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-bold text-sm text-slate-800 truncate">{match.name}</p>
                                                                    {match.category && (<span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200 font-mono">
                                                                            {match.category}
                                                                        </span>)}
                                                                </div>
                                                                <p className="text-xs text-slate-600 mt-0.5">
                                                                    Aktualny stan: <strong>{match.availableQuantity} {match.unit || 'szt.'}</strong>
                                                                    {" → "}
                                                                    <strong className="text-amber-800 font-black">{(match.availableQuantity || 0) + suggestion.receivedQty} {match.unit || 'szt.'}</strong>
                                                                    {" po scaleniu"}
                                                                </p>
                                                            </div>
                                                            <span className="text-xs font-black text-amber-800 bg-amber-200 px-2.5 py-1 rounded-lg shrink-0">➕ Scalaj</span>
                                                        </label>); })}
                                                </div>
                                            </div>)}

                                        {/* Opcja nowego wpisu (dla pozycji ze znalezionymi dopasowaniami lub jedyna opcja dla pozycji bez dopasowań) */}
                                        <div className="space-y-3">
                                            {hasMatches && (<label className={"flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition ".concat(decision.action === 'new'
                            ? 'border-blue-500 bg-blue-50/80 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-blue-300')}>
                                                    <input type="radio" name={"residual-decision-".concat(suggestion.cartId)} checked={decision.action === 'new'} onChange={function () { return setResidualDuplicateDecisions(function (prev) {
                            var _a;
                            var _b, _c, _d;
                            return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { action: 'new', category: ((_b = prev[suggestion.cartId]) === null || _b === void 0 ? void 0 : _b.category) || ((_c = categoriesList[0]) === null || _c === void 0 ? void 0 : _c.name) || "Kleje i Zaprawy", subcategory: ((_d = prev[suggestion.cartId]) === null || _d === void 0 ? void 0 : _d.subcategory) || "" }), _a)));
                        }); }} className="accent-blue-600 w-4 h-4"/>
                                                    <div className="flex-1">
                                                        <p className="font-bold text-sm text-blue-900">Utwórz nowy oddzielny wpis w kartotece</p>
                                                        <p className="text-xs text-slate-500">Np. inny producent, inny rodzaj lub stan otwarcia</p>
                                                    </div>
                                                    <span className="text-xs font-black text-blue-700 bg-blue-100 px-2.5 py-1 rounded-lg shrink-0">Nowa pozycja</span>
                                                </label>)}

                                            {!hasMatches && (<div className="p-3 bg-amber-100/70 border border-amber-300 rounded-xl text-xs text-amber-900 font-medium">
                                                    ℹ️ System nie znalazł tego artykułu w bazie resztek. Przypisz kategorię magazynową, aby utworzyć nową pozycję w ewidencji:
                                                </div>)}

                                            {/* Formularz wyboru kategorii i podkategorii (widoczny gdy action === 'new') */}
                                            {decision.action === 'new' && (<div className="p-4 bg-white rounded-xl border border-blue-200 space-y-3 mt-2 shadow-inner">
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {/* Wybór kategorii głównej */}
                                                        <div>
                                                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                                                                Kategoria Główna <span className="text-red-500">*</span>
                                                            </label>
                                                            <select value={decision.category || ""} onChange={function (e) {
                            var newCat = e.target.value;
                            var catObj = categoriesList.find(function (c) { return c.name === newCat; });
                            setResidualDuplicateDecisions(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { action: 'new', category: newCat, subcategory: (catObj === null || catObj === void 0 ? void 0 : catObj.subcategories[0]) || "" }), _a)));
                            });
                        }} className="w-full text-xs font-bold p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none">
                                                                <option value="" disabled>-- Wybierz kategorię --</option>
                                                                {categoriesList.map(function (c) { return (<option key={c.id || c.name} value={c.name}>
                                                                        {c.icon ? "".concat(c.icon, " ") : ""}{c.name}
                                                                    </option>); })}
                                                            </select>
                                                        </div>

                                                        {/* Wybór podkategorii */}
                                                        <div>
                                                            <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                                                                Podkategoria (lub pusta / inne)
                                                            </label>
                                                            <div className="space-y-1.5">
                                                                <select value={decision.subcategory || ""} onChange={function (e) {
                            setResidualDuplicateDecisions(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { subcategory: e.target.value }), _a)));
                            });
                        }} className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none">
                                                                    <option value="">-- Brak / Inne --</option>
                                                                    {(_c = selectedCatDef === null || selectedCatDef === void 0 ? void 0 : selectedCatDef.subcategories) === null || _c === void 0 ? void 0 : _c.map(function (sub) { return (<option key={sub} value={sub}>{sub}</option>); })}
                                                                </select>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Przycisk dodania nowej kategorii */}
                                                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                                                        <span className="text-slate-500 text-[11px]">Nie ma odpowiedniej kategorii na liście?</span>
                                                        <button type="button" onClick={function () {
                            var newCatPrompt = window.prompt("Podaj nazwę nowej kategorii głównej (np. 'Narzędzia ręczne i drobiazgi'):");
                            if (newCatPrompt && newCatPrompt.trim()) {
                                var trimmed_1 = newCatPrompt.trim();
                                if (categoriesList.some(function (c) { return c.name.toLowerCase() === trimmed_1.toLowerCase(); })) {
                                    alert("Taka kategoria już istnieje!");
                                    return;
                                }
                                var newCatDef = {
                                    id: "cat_".concat(Date.now()),
                                    name: trimmed_1,
                                    icon: "📦",
                                    description: "Kategoria dodana przez magazyniera",
                                    subcategories: ["Inne / Ogólne"]
                                };
                                var updated = __spreadArray(__spreadArray([], categoriesList, true), [newCatDef], false);
                                setCategoriesList(updated);
                                setResidualDuplicateDecisions(function (prev) {
                                    var _a;
                                    return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { action: 'new', category: trimmed_1, subcategory: "Inne / Ogólne" }), _a)));
                                });
                                (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories"), { categories: updated }, { merge: true });
                            }
                        }} className="text-blue-600 hover:text-blue-800 font-bold hover:underline flex items-center gap-1">
                                                            <span>➕</span>
                                                            <span>Utwórz nową kategorię</span>
                                                        </button>
                                                    </div>
                                                </div>)}
                                        </div>

                                        {/* SEKCJA ZWIĘKSZENIA ZAJĘTOŚCI STREFY MAGAZYNOWEJ (JPP) */}
                                        <div className="mt-4 pt-3.5 border-t border-amber-300/80 bg-white/80 p-3.5 rounded-xl border border-amber-200 shadow-xs">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xl">📍</span>
                                                    <div>
                                                        <span className="text-[11px] font-black text-slate-800 uppercase tracking-wider block">
                                                            Strefa składowania & obciążenie JPP
                                                        </span>
                                                        <span className="text-[11px] text-slate-500">
                                                            Wybierz strefę i określ, o ile miejsc paletowych (JPP) zwiększyć jej stan:
                                                        </span>
                                                    </div>
                                                </div>

                                                <label className="flex items-center gap-2 cursor-pointer select-none bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                                                    <input type="checkbox" checked={decision.applyJpp !== false} onChange={function (e) { return setResidualDuplicateDecisions(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { applyJpp: e.target.checked }), _a)));
                    }); }} className="w-4 h-4 accent-amber-600 rounded cursor-pointer"/>
                                                    <span className="text-xs font-black text-amber-900">Zaktualizuj JPP</span>
                                                </label>
                                            </div>

                                            {decision.applyJpp !== false && (<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-2.5 border-t border-slate-100">
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                                            Docelowa strefa składowania:
                                                        </label>
                                                        <select value={decision.storageLocationId || ""} onChange={function (e) { return setResidualDuplicateDecisions(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { storageLocationId: e.target.value }), _a)));
                        }); }} className="w-full text-xs font-bold p-2 rounded-lg border border-slate-300 bg-white focus:border-amber-500 outline-none">
                                                            {warehouseStorageLocations.length === 0 ? (<option value="">Brak skonfigurowanych stref</option>) : (warehouseStorageLocations.map(function (loc) {
                            var free = Math.round(Math.max(0, (loc.totalCapacity || 0) - (loc.currentOccupied || 0)) * 100) / 100;
                            return (<option key={loc.id} value={loc.id}>
                                                                            {loc.name} (zajęte: {loc.currentOccupied}/{loc.totalCapacity} JPP, wolne: {free} JPP)
                                                                        </option>);
                        }))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <div className="flex justify-between items-center mb-1">
                                                            <label className="text-[10px] font-bold text-slate-600 uppercase">
                                                                Zwiększ zajętość strefy o:
                                                            </label>
                                                            {suggestion.suggestedJpp !== undefined && (<span className="text-[10px] text-amber-700 font-bold">
                                                                    (AI szacuje: +{suggestion.suggestedJpp} JPP)
                                                                </span>)}
                                                        </div>
                                                        <div className="flex items-center gap-1.5">
                                                            <input type="number" step="0.05" min="0" value={decision.jppDelta !== undefined ? decision.jppDelta : (suggestion.suggestedJpp || 0)} onChange={function (e) {
                            var val = parseFloat(e.target.value);
                            setResidualDuplicateDecisions(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[suggestion.cartId] = __assign(__assign({}, prev[suggestion.cartId]), { jppDelta: isNaN(val) ? 0 : val }), _a)));
                            });
                        }} className="w-full text-xs font-mono font-black p-2 rounded-lg border border-slate-300 bg-white focus:border-amber-500 outline-none text-slate-800"/>
                                                            <span className="text-xs font-black text-slate-500">JPP</span>
                                                        </div>
                                                    </div>
                                                </div>)}
                                        </div>
                                    </div>);
            })}
                        </div>

                        <div className="border-t p-5 bg-slate-50 rounded-b-3xl flex justify-between items-center gap-3 shrink-0">
                            <button type="button" onClick={function () {
                setIsDuplicateCheckModalOpen(false);
                setResidualDuplicateSuggestions([]);
                setPendingSubmitContext(null);
            }} className="px-5 py-2.5 text-slate-600 font-bold border border-slate-300 rounded-xl hover:bg-slate-100 transition">
                                Anuluj
                            </button>
                            <button type="button" onClick={function () {
                for (var _i = 0, residualDuplicateSuggestions_1 = residualDuplicateSuggestions; _i < residualDuplicateSuggestions_1.length; _i++) {
                    var s = residualDuplicateSuggestions_1[_i];
                    var dec = residualDuplicateDecisions[s.cartId];
                    if ((dec === null || dec === void 0 ? void 0 : dec.action) === 'new' && (!dec.category || dec.category.trim() === '')) {
                        alert("Wska\u017C kategori\u0119 g\u0142\u00F3wn\u0105 dla pozycji: \"".concat(s.name, "\". System nie mo\u017Ce zapisa\u0107 nieskategoryzowanej resztki."));
                        return;
                    }
                }
                var ctx = pendingSubmitContext;
                setIsDuplicateCheckModalOpen(false);
                if (ctx === 'paper')
                    handlePaperReturnSubmit(true);
                else if (ctx === 'accept')
                    handleAcceptSubmit(true, true);
            }} className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black rounded-xl shadow-lg transition flex items-center gap-2 active:scale-95">
                                <span>✅</span>
                                <span>Zatwierdź i Zapisz</span>
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL SUKCESU PO WYSTAWIENIU PROTOKOŁU: OPCJA WYDRUKU */}
            {showPrintSuccessModal && protocolToPrint && (<div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 print:hidden animate-fade-in">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-8 space-y-6 text-center">
                        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto shadow-inner">
                            ✅
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-2xl font-black text-slate-800">
                                Protokół Zwrotu Został Wysłany!
                            </h2>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Zgłoszenie zwrotu dla budowy{" "}
                                <strong className="text-slate-900">{protocolToPrint.sourceName}</strong> zostało
                                pomyślnie zarejestrowane w systemie (status: <span className="text-blue-600 font-bold">Oczekujący na magazynie</span>).
                            </p>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Numer / ID:</span>
                                <span className="font-mono font-bold text-slate-700">{protocolToPrint.docId || protocolToPrint.protocolId || "-"}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Liczba pozycji sprzętu:</span>
                                <span className="font-bold text-slate-700">{((_f = protocolToPrint.items) === null || _f === void 0 ? void 0 : _f.length) || 0} pozycji</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Data wystawienia:</span>
                                <span className="font-bold text-slate-700">{protocolToPrint.documentDate || new Date().toISOString().split("T")[0]}</span>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button type="button" onClick={function () {
                setShowPrintSuccessModal(false);
            }} className="flex-1 py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm shadow-lg transition active:scale-95 flex items-center justify-center gap-2">
                                <span>🖨️</span>
                                <span>DRUKUJ PROTOKÓŁ</span>
                            </button>
                            <button type="button" onClick={function () {
                setShowPrintSuccessModal(false);
            }} className="py-3.5 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm transition">
                                Zamknij
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL PODGLĄDU I WYDRUKU PROTOKOŁU (Działa po kliknięciu 'Drukuj Protokół' lub po wysłaniu) */}
            {protocolToPrint && !showPrintSuccessModal && (<div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 print:hidden animate-fade-in">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
                        <div className="p-4 sm:p-5 bg-slate-900 text-white flex justify-between items-center shrink-0">
                            <div className="flex items-center gap-2.5">
                                <span className="text-xl">🖨️</span>
                                <div>
                                    <h3 className="font-black text-sm sm:text-base">Podgląd Protokołu do Wydruku</h3>
                                    <p className="text-[11px] text-slate-400">Możesz wydrukować ten protokół na drukarce lub zapisać jako PDF</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button type="button" onClick={function () { return window.print(); }} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs shadow-md transition active:scale-95 flex items-center gap-1.5">
                                    <span>🖨️</span>
                                    <span>Drukuj (Ctrl+P)</span>
                                </button>
                                <button type="button" onClick={function () { return setProtocolToPrint(null); }} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition">
                                    Zamknij
                                </button>
                            </div>
                        </div>

                        {/* Obszar podglądu dokumentu */}
                        <div className="p-6 sm:p-8 overflow-y-auto bg-slate-100 flex-1">
                            <div className="max-w-3xl mx-auto bg-white p-6 sm:p-8 rounded-2xl shadow-md border border-slate-200 text-slate-900 font-sans text-xs space-y-6">
                                {/* Nagłówek protokołu */}
                                <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-black text-lg tracking-wider text-slate-900">PESAM</span>
                                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest border-l pl-2 border-slate-300">
                                                System Magazynowy
                                            </span>
                                        </div>
                                        <h1 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900 mt-1">
                                            {protocolToPrint.type === "WYDANIE" ? "PROTOKÓŁ WYDANIA SPRZĘTU" : "PROTOKÓŁ ZWROTU SPRZĘTU"}
                                        </h1>
                                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                                            Nr ID: {protocolToPrint.docId || protocolToPrint.protocolId || "-"}
                                        </p>
                                    </div>
                                    <div className="text-right space-y-0.5">
                                        <p className="font-bold text-slate-800">
                                            Data: {protocolToPrint.documentDate || ((_g = protocolToPrint.createdAt) === null || _g === void 0 ? void 0 : _g.split("T")[0]) || new Date().toISOString().split("T")[0]}
                                        </p>
                                        <p className="text-[10px] text-slate-500">
                                            Status: <strong>{protocolToPrint.status || "OCZEKUJĄCY"}</strong>
                                        </p>
                                    </div>
                                </div>

                                {/* Strony protokołu */}
                                <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                    <div>
                                        <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">
                                            {protocolToPrint.type === "WYDANIE" ? "ŹRÓDŁO (WYDAJĄCY):" : "ŹRÓDŁO (BUDOWA / ZDAJĄCY):"}
                                        </span>
                                        <p className="font-black text-sm text-slate-900 mt-0.5">
                                            {protocolToPrint.sourceName || "MAGAZYN GŁÓWNY"}
                                        </p>
                                        <p className="text-[11px] text-slate-600 mt-0.5">
                                            Wystawił: <strong>{protocolToPrint.createdByName || "Kierownik"}</strong>
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">
                                            {protocolToPrint.type === "WYDANIE" ? "MIEJSCE DOCELOWE (BUDOWA):" : "MIEJSCE DOCELOWE (PRZYJMUJĄCY):"}
                                        </span>
                                        <p className="font-black text-sm text-slate-900 mt-0.5">
                                            {protocolToPrint.destinationName || "MAGAZYN GŁÓWNY"}
                                        </p>
                                    </div>
                                </div>

                                {/* Tabela pozycji */}
                                <div>
                                    <h4 className="font-black text-xs uppercase tracking-wider text-slate-800 mb-2">
                                        Wykaz pozycji ({((_h = protocolToPrint.items) === null || _h === void 0 ? void 0 : _h.length) || 0}):
                                    </h4>
                                    <table className="w-full text-left border-collapse border border-slate-300">
                                        <thead>
                                            <tr className="bg-slate-100 text-slate-800 text-[10px] font-black uppercase border-b border-slate-300">
                                                <th className="p-2 border border-slate-300 w-8 text-center">Lp.</th>
                                                <th className="p-2 border border-slate-300">Nazwa sprzętu / artykułu</th>
                                                <th className="p-2 border border-slate-300 text-center w-28">Nr Magazynowy</th>
                                                <th className="p-2 border border-slate-300 text-center w-20">Ilość</th>
                                                <th className="p-2 border border-slate-300 text-center w-16">Jedn.</th>
                                                <th className="p-2 border border-slate-300 w-28 text-center">Stan</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200">
                                            {protocolToPrint.items && protocolToPrint.items.length > 0 ? (protocolToPrint.items.map(function (it, idx) {
                var _a, _b, _c, _d;
                var qty = (_d = (_c = (_b = (_a = it.returnQty) !== null && _a !== void 0 ? _a : it.declaredQty) !== null && _b !== void 0 ? _b : it.quantity) !== null && _c !== void 0 ? _c : it.receivedQty) !== null && _d !== void 0 ? _d : 1;
                var status = it.finalStatus || it.declaredStatus || "sprawne";
                return (<tr key={idx} className="border-b border-slate-200">
                                                            <td className="p-2 border border-slate-300 text-center text-slate-500 font-mono">
                                                                {idx + 1}
                                                            </td>
                                                            <td className="p-2 border border-slate-300 font-bold text-slate-900">
                                                                <div>{it.name}</div>
                                                                {it.accessories && Array.isArray(it.accessories) && it.accessories.length > 0 && (<div className="mt-1 pl-2 border-l border-slate-300 text-[9px] text-slate-500">
                                                                        <span className="font-semibold text-slate-600">Osprzęt: </span>
                                                                        {it.accessories.map(function (acc, aIdx) { return (<span key={aIdx} className={acc.isReturning ? "text-slate-700 font-medium" : "text-slate-400 line-through"}>
                                                                                {acc.name} ({acc.quantity || 1} szt.){aIdx < it.accessories.length - 1 ? ", " : ""}
                                                                            </span>); })}
                                                                    </div>)}
                                                            </td>
                                                            <td className="p-2 border border-slate-300 text-center font-mono text-[11px] text-slate-700">
                                                                {it.inventoryNumber || "-"}
                                                            </td>
                                                            <td className="p-2 border border-slate-300 text-center font-black text-slate-900">
                                                                {qty}
                                                            </td>
                                                            <td className="p-2 border border-slate-300 text-center text-slate-600">
                                                                {it.unit || "szt."}
                                                            </td>
                                                            <td className="p-2 border border-slate-300 text-center capitalize text-[10px] text-slate-700">
                                                                {status}
                                                            </td>
                                                        </tr>);
            })) : (<tr>
                                                    <td colSpan={6} className="p-4 text-center text-slate-400 italic">
                                                        Brak pozycji sprzętowych w protokole
                                                    </td>
                                                </tr>)}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Pozostałości budowlane / notatka */}
                                {protocolToPrint.residualNotes && (<div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200">
                                        <span className="text-[10px] font-black uppercase text-amber-900 block tracking-wider">
                                            Pozostałości materiałowe / Resztki / Notatka:
                                        </span>
                                        <p className="text-slate-800 text-xs mt-1 whitespace-pre-line">
                                            {protocolToPrint.residualNotes}
                                        </p>
                                    </div>)}

                                {/* Sekcja podpisów */}
                                <div className="pt-8 border-t border-slate-300 grid grid-cols-2 gap-12 mt-8">
                                    <div className="text-center">
                                        <div className="border-b border-dashed border-slate-400 pb-8 mb-2"></div>
                                        <p className="font-bold text-slate-800 text-[11px]">Zdający (Kierownik Budowy)</p>
                                        <p className="text-[9px] text-slate-400">czytelny podpis i data</p>
                                    </div>
                                    <div className="text-center">
                                        <div className="border-b border-dashed border-slate-400 pb-8 mb-2"></div>
                                        <p className="font-bold text-slate-800 text-[11px]">Przyjmujący (Magazynier)</p>
                                        <p className="text-[9px] text-slate-400">czytelny podpis i data</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* ARKUSZ WYDRUKU PROTOKOŁU (WIDOCZNY TYLKO W TRYBIE DRUKOWANIA, ZAMONTOWANY W PORTALU BODY) */}
            {typeof document !== "undefined" && protocolToPrint && (0, react_dom_1.createPortal)(<div id="printable-protocol" className="hidden print:block p-8 bg-white text-black font-sans leading-tight">
                    {/* Nagłówek protokołu */}
                    <div className="border-b-4 border-slate-900 pb-4 mb-6 flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="font-black text-xl tracking-wider text-slate-900">PESAM</span>
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-widest border-l-2 pl-2 border-slate-400">
                                    System Zarządzania Magazynem
                                </span>
                            </div>
                            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900 mt-2">
                                {protocolToPrint.type === "WYDANIE" ? "PROTOKÓŁ WYDANIA SPRZĘTU" : "PROTOKÓŁ ZWROTU SPRZĘTU"}
                            </h1>
                            <p className="text-xs font-mono text-slate-600 mt-1">
                                Numer ID: {protocolToPrint.docId || protocolToPrint.protocolId || "-"}
                            </p>
                        </div>
                        <div className="text-right space-y-1">
                            <p className="text-sm font-bold text-slate-900">
                                Data: {protocolToPrint.documentDate || ((_j = protocolToPrint.createdAt) === null || _j === void 0 ? void 0 : _j.split("T")[0]) || new Date().toISOString().split("T")[0]}
                            </p>
                            <p className="text-xs text-slate-600">
                                Status: <strong>{protocolToPrint.status || "OCZEKUJĄCY"}</strong>
                            </p>
                        </div>
                    </div>

                    {/* Strony protokołu */}
                    <div className="grid grid-cols-2 gap-6 bg-slate-100 p-4 rounded-xl border border-slate-300 mb-6">
                        <div>
                            <span className="text-[10px] font-black uppercase text-slate-500 block tracking-wider">
                                {protocolToPrint.type === "WYDANIE" ? "ŹRÓDŁO (WYDAJĄCY):" : "ŹRÓDŁO (BUDOWA / ZDAJĄCY):"}
                            </span>
                            <p className="font-black text-sm text-slate-900 mt-0.5">
                                {protocolToPrint.sourceName || "MAGAZYN GŁÓWNY"}
                            </p>
                            <p className="text-xs text-slate-700 mt-0.5">
                                Wystawił: <strong>{protocolToPrint.createdByName || "Kierownik"}</strong>
                            </p>
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase text-slate-500 block tracking-wider">
                                {protocolToPrint.type === "WYDANIE" ? "MIEJSCE DOCELOWE (BUDOWA):" : "MIEJSCE DOCELOWE (PRZYJMUJĄCY):"}
                            </span>
                            <p className="font-black text-sm text-slate-900 mt-0.5">
                                {protocolToPrint.destinationName || "MAGAZYN GŁÓWNY"}
                            </p>
                        </div>
                    </div>

                    {/* Tabela pozycji */}
                    <div className="mb-6">
                        <table className="w-full text-left border-collapse border-2 border-slate-800">
                            <thead>
                                <tr className="bg-slate-200 text-slate-900 text-xs font-black uppercase border-b-2 border-slate-800">
                                    <th className="p-2.5 border border-slate-400 w-10 text-center">Lp.</th>
                                    <th className="p-2.5 border border-slate-400">Przedmiot / Nazwa sprzętu</th>
                                    <th className="p-2.5 border border-slate-400 text-center w-36">Nr Magazynowy</th>
                                    <th className="p-2.5 border border-slate-400 text-center w-24">Ilość</th>
                                    <th className="p-2.5 border border-slate-400 text-center w-20">Jedn.</th>
                                    <th className="p-2.5 border border-slate-400 text-center w-32">Stan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-300 text-xs">
                                {protocolToPrint.items && protocolToPrint.items.length > 0 ? (protocolToPrint.items.map(function (it, idx) {
                var _a, _b, _c, _d;
                var qty = (_d = (_c = (_b = (_a = it.returnQty) !== null && _a !== void 0 ? _a : it.declaredQty) !== null && _b !== void 0 ? _b : it.quantity) !== null && _c !== void 0 ? _c : it.receivedQty) !== null && _d !== void 0 ? _d : 1;
                var status = it.finalStatus || it.declaredStatus || "sprawne";
                return (<tr key={idx} className="border-b border-slate-300">
                                                <td className="p-2 border border-slate-300 text-center font-mono">
                                                    {idx + 1}
                                                </td>
                                                <td className="p-2 border border-slate-300 font-bold text-slate-900">
                                                    <div>{it.name}</div>
                                                    {it.accessories && Array.isArray(it.accessories) && it.accessories.length > 0 && (<div className="mt-1 pl-2 border-l-2 border-slate-400 text-[10px] text-slate-600">
                                                            <span className="font-semibold">Osprzęt: </span>
                                                            {it.accessories.map(function (acc, aIdx) { return (<span key={aIdx} className={acc.isReturning ? "text-slate-800 font-medium" : "text-slate-400 line-through"}>
                                                                    {acc.name} ({acc.quantity || 1} szt.){aIdx < it.accessories.length - 1 ? ", " : ""}
                                                                </span>); })}
                                                        </div>)}
                                                </td>
                                                <td className="p-2 border border-slate-300 text-center font-mono text-xs">
                                                    {it.inventoryNumber || "-"}
                                                </td>
                                                <td className="p-2 border border-slate-300 text-center font-black text-sm">
                                                    {qty}
                                                </td>
                                                <td className="p-2 border border-slate-300 text-center">
                                                    {it.unit || "szt."}
                                                </td>
                                                <td className="p-2 border border-slate-300 text-center capitalize font-medium">
                                                    {status}
                                                </td>
                                            </tr>);
            })) : (<tr>
                                        <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                                            Brak pozycji sprzętowych w protokole
                                        </td>
                                    </tr>)}
                            </tbody>
                        </table>
                    </div>

                    {/* Pozostałości budowlane / notatka */}
                    {protocolToPrint.residualNotes && (<div className="p-3 bg-slate-50 rounded-xl border border-slate-300 mb-6 text-xs">
                            <span className="font-black uppercase text-slate-600 block mb-1">
                                Pozostałości materiałowe / Resztki / Notatka:
                            </span>
                            <p className="text-slate-800 whitespace-pre-line">
                                {protocolToPrint.residualNotes}
                            </p>
                        </div>)}

                    {/* Sekcja podpisów na wydruku */}
                    <div className="pt-10 grid grid-cols-2 gap-16 mt-12">
                        <div className="text-center">
                            <div className="border-b-2 border-slate-800 pb-10 mb-2"></div>
                            <p className="font-bold text-slate-900 text-xs">Zdający (Kierownik Budowy)</p>
                            <p className="text-[10px] text-slate-500">czytelny podpis i data</p>
                        </div>
                        <div className="text-center">
                            <div className="border-b-2 border-slate-800 pb-10 mb-2"></div>
                            <p className="font-bold text-slate-900 text-xs">Przyjmujący (Magazynier)</p>
                            <p className="text-[10px] text-slate-500">czytelny podpis i data</p>
                        </div>
                    </div>
                </div>, document.body)}

            <style jsx global>{"\n                @media print {\n                    @page {\n                        size: A4 portrait;\n                        margin: 10mm;\n                    }\n                    html, body {\n                        background: #ffffff !important;\n                        color: #000000 !important;\n                        margin: 0 !important;\n                        padding: 0 !important;\n                        height: auto !important;\n                        min-height: 0 !important;\n                    }\n                    /* Ukryj ca\u0142\u0105 struktur\u0119 aplikacji, stron\u0119 w tle i modale */\n                    body > *:not(#printable-protocol) {\n                        display: none !important;\n                    }\n                    #printable-protocol {\n                        display: block !important;\n                        position: static !important;\n                        width: 100% !important;\n                        background: #ffffff !important;\n                        color: #000000 !important;\n                        box-shadow: none !important;\n                        border: none !important;\n                        padding: 0 !important;\n                        margin: 0 !important;\n                    }\n                    button, .print\\:hidden, [role=\"dialog\"], aside, nav, header {\n                        display: none !important;\n                    }\n                }\n            "}</style>
        </div>);
}
