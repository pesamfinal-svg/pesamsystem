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
exports.default = InventoryPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var residualCategories_1 = require("@/lib/constants/residualCategories");
var ClaimInvestigationModal_1 = require("@/components/claims/ClaimInvestigationModal");
var BulkDetailedHistoryModal_1 = require("@/components/inventory/BulkDetailedHistoryModal");
var DEFAULT_CATEGORY_TREE = {
    "Urządzenia tnące": [
        "Szlifierka kątowa mała (125mm)",
        "Szlifierka kątowa duża (230mm)",
        "Szlifierka na baterie (akumulatorowa)",
        "Piła tarczowa / Pilarka",
        "Przecinarka do betonu / stali",
        "Ukośnica do drewna / metalu",
        "Bruzdownica"
    ],
    "Urządzenia mieszające": [
        "Betoniarka 150L",
        "Betoniarka 160L",
        "Betoniarka 200L",
        "Mieszarka do zapraw / kleju"
    ],
    "Elektronarzędzia": [
        "Młotowiertarka SDS+",
        "Młot wyburzeniowy SDS-MAX",
        "Wkrętarka akumulatorowa",
        "Wiertarka udarowa",
        "Wyrzynarka / Lisica",
        "Opalarka",
        "Odkurzacz przemysłowy"
    ],
    "Agregaty i zasilanie": [
        "Agregat prądotwórczy 1-fazowy",
        "Agregat prądotwórczy 3-fazowy",
        "Rozdzielnica budowlana",
        "Przedłużacz siłowy / bębnowy"
    ],
    "Nagrzewnice i osuszacze": [
        "Nagrzewnica olejowa",
        "Nagrzewnica elektryczna",
        "Nagrzewnica gazowa",
        "Osuszacz powietrza przemysłowy"
    ],
    "Zagęszczarki i wibratory": [
        "Zagęszczarka płytowa",
        "Stopa wibracyjna (skoczek)",
        "Wibrator do betonu (buława)"
    ],
    "Ochrona osobista (BHP)": [
        "Szelki bezpieczeństwa",
        "Linka asekuracyjna z amortyzatorem",
        "Urządzenie samohamowne",
        "Statyw ewakuacyjny / trójnóg",
        "Kask ochronny z atestem"
    ],
    "Pompy i odwadnianie": [
        "Pompa szlamowa spalinowa",
        "Pompa zanurzeniowa elektryczna",
        "Wąż tłoczny / strażacki"
    ],
    "Technika pomiarowa": [
        "Niwelator optyczny",
        "Niwelator laserowy obrotowy",
        "Dalmierz laserowy"
    ],
    "Pozostałości budowlane": residualCategories_1.RESIDUAL_MAIN_CATEGORIES.map(function (c) { return c.name; })
};
var INITIAL_FORM_STATE = {
    name: "",
    type: "UNIQUE",
    subType: "SUB_ITEM",
    mainCategoryId: "",
    inventoryNumber: "",
    category: "",
    subcategory: "",
    currentLocation: "MAGAZYN PESAM",
    status: "sprawne",
    totalQuantity: 1,
    purchasePrice: 0,
    purchaseDate: "",
    invoiceNumber: "",
    imageUrl: "",
    additionalInfo: "",
    isUsingTemplateImage: true,
    requiresInspection: false,
    lastInspectionDate: "",
    inspectionIntervalMonths: 12,
    nextInspectionDate: "",
    inspectionType: ""
};
var DEFAULT_STORAGE_LOCATIONS = [
    {
        id: "loc_plac",
        name: "Plac Zewnętrzny",
        description: "Utwardzony plac – pustaki, bloczki, kable w kręgach, stal, szalunki i elementy wielkogabarytowe",
        totalCapacity: 30,
        currentOccupied: 12,
        categories: ["pustaki", "kable-elektryka", "szalunki", "stal-ogrodzenia", "kanalizacja-odwodnienia"],
        alertThreshold: 70,
        criticalThreshold: 85
    },
    {
        id: "loc_chemia",
        name: "Magazyn Farb i Chemii",
        description: "Wydzielona strefa ogrzewana – farby, grunty, silikony, pianki montażowe i chemia budowlana",
        totalCapacity: 10,
        currentOccupied: 4,
        categories: ["farby-chemia", "pianki-silikony"],
        alertThreshold: 70,
        criticalThreshold: 85
    },
    {
        id: "loc_hala_sucha",
        name: "Hala Główna - Regały Suche",
        description: "Regały paletowe pod dachem – kleje workowane, płyty GK, gładzie, wełny i folie",
        totalCapacity: 25,
        currentOccupied: 16,
        categories: ["kleje", "plyty-gk", "gipsy-gladzie", "izolacje-folie"],
        alertThreshold: 70,
        criticalThreshold: 85
    }
];
function InventoryPage() {
    var _this = this;
    var _a, _b, _c, _d, _e, _f;
    var user = (0, AuthContext_1.useAuth)().user;
    var _g = (0, react_1.useState)([]), items = _g[0], setItems = _g[1];
    var _h = (0, react_1.useState)(true), loading = _h[0], setLoading = _h[1];
    var _j = (0, react_1.useState)("UNIQUE"), activeTab = _j[0], setActiveTab = _j[1]; // Aktywne zakładki (w tym BHP)
    var _k = (0, react_1.useState)("ALL"), drobnicaFilter = _k[0], setDrobnicaFilter = _k[1];
    var _l = (0, react_1.useState)("ALL"), bhpSubFilter = _l[0], setBhpSubFilter = _l[1];
    var _m = (0, react_1.useState)(false), isCustomInterval = _m[0], setIsCustomInterval = _m[1];
    // FILTRY
    var _o = (0, react_1.useState)(""), searchTerm = _o[0], setSearchTerm = _o[1];
    var _p = (0, react_1.useState)("ALL"), locFilter = _p[0], setLocFilter = _p[1];
    var _q = (0, react_1.useState)("ALL"), statusFilter = _q[0], setStatusFilter = _q[1];
    // STANY SORTOWANIA DLA TABELI
    var _r = (0, react_1.useState)("name"), sortField = _r[0], setSortField = _r[1];
    var _s = (0, react_1.useState)("asc"), sortOrder = _s[0], setSortOrder = _s[1];
    // MODALE I FORMULARZ GŁÓWNY
    var _t = (0, react_1.useState)(false), isFormOpen = _t[0], setIsFormOpen = _t[1];
    var _u = (0, react_1.useState)(null), selectedItem = _u[0], setSelectedItem = _u[1];
    var _v = (0, react_1.useState)(null), editingItem = _v[0], setEditingItem = _v[1];
    var _w = (0, react_1.useState)(false), showSpecs = _w[0], setShowSpecs = _w[1];
    // STANY DLA KOREKTY STANU (DLA SPRZĘTU BULK)
    var _x = (0, react_1.useState)(false), isAdjustModalOpen = _x[0], setIsAdjustModalOpen = _x[1];
    var _y = (0, react_1.useState)(null), adjustItem = _y[0], setAdjustItem = _y[1];
    var _z = (0, react_1.useState)("PATH_A"), adjustType = _z[0], setAdjustType = _z[1];
    var _0 = (0, react_1.useState)("ADD"), pathAAction = _0[0], setPathAAction = _0[1];
    var _1 = (0, react_1.useState)(""), adjustQty = _1[0], setAdjustQty = _1[1];
    var _2 = (0, react_1.useState)(false), isAdjustSubmitting = _2[0], setIsAdjustSubmitting = _2[1];
    // NOWE STANY DLA NADAWANIA NUMERU PRZEZ MAGAZYNIERA
    var _3 = (0, react_1.useState)(false), isAssignNumberOpen = _3[0], setIsAssignNumberOpen = _3[1];
    var _4 = (0, react_1.useState)(""), newInvNumber = _4[0], setNewInvNumber = _4[1];
    // STANY ASYSTENTA WOLNYCH NUMERÓW
    var _5 = (0, react_1.useState)(false), showNumberAssistant = _5[0], setShowNumberAssistant = _5[1];
    var _6 = (0, react_1.useState)(""), assistantCheckNum = _6[0], setAssistantCheckNum = _6[1];
    var _7 = (0, react_1.useState)(null), assistantCheckResult = _7[0], setAssistantCheckResult = _7[1];
    // MODAL SERWISOWY
    var _8 = (0, react_1.useState)(false), isServiceModalOpen = _8[0], setIsServiceModalOpen = _8[1];
    var _9 = (0, react_1.useState)({ newStatus: "sprawne", description: "", cost: "", date: new Date().toISOString().split("T")[0] }), serviceData = _9[0], setServiceData = _9[1];
    var _10 = (0, react_1.useState)(false), isServiceSubmitting = _10[0], setIsServiceSubmitting = _10[1];
    // MODAL ZGŁOSZENIA SZKODY - ClaimInvestigationModal
    var _11 = (0, react_1.useState)(null), investigationData = _11[0], setInvestigationData = _11[1];
    // SZCZEGÓŁOWA HISTORIA DLA PRZEDMIOTÓW BULK (PROTOKOŁY + BUDOWY)
    var _12 = (0, react_1.useState)(false), isDetailedHistoryModalOpen = _12[0], setIsDetailedHistoryModalOpen = _12[1];
    var _13 = (0, react_1.useState)(null), detailedHistoryItem = _13[0], setDetailedHistoryItem = _13[1];
    var _14 = (0, react_1.useState)([]), detailedProtocols = _14[0], setDetailedProtocols = _14[1];
    var _15 = (0, react_1.useState)(false), detailedLoading = _15[0], setDetailedLoading = _15[1];
    var _16 = (0, react_1.useState)({}), sitesDictionary = _16[0], setSitesDictionary = _16[1];
    var _17 = (0, react_1.useState)(null), imageFile = _17[0], setImageFile = _17[1];
    var _18 = (0, react_1.useState)(false), isUploading = _18[0], setIsUploading = _18[1];
    // STANY KARTY POZOSTAŁOŚCI BUDOWLANYCH
    var _19 = (0, react_1.useState)(null), residualPhotoFile = _19[0], setResidualPhotoFile = _19[1];
    var _20 = (0, react_1.useState)(false), isResidualPhotoUploading = _20[0], setIsResidualPhotoUploading = _20[1];
    var _21 = (0, react_1.useState)(""), residualNoteEdit = _21[0], setResidualNoteEdit = _21[1];
    var _22 = (0, react_1.useState)(false), isResidualNoteEditing = _22[0], setIsResidualNoteEditing = _22[1];
    var _23 = (0, react_1.useState)(false), isResidualNoteSaving = _23[0], setIsResidualNoteSaving = _23[1];
    var _24 = (0, react_1.useState)([]), itemHistory = _24[0], setItemHistory = _24[1];
    var _25 = (0, react_1.useState)(false), historyLoading = _25[0], setItemHistoryLoading = _25[1];
    var _26 = (0, react_1.useState)(INITIAL_FORM_STATE), formData = _26[0], setFormData = _26[1];
    var _27 = (0, react_1.useState)(false), hasOpenClaim = _27[0], setHasOpenClaim = _27[1];
    // SPLIT-VIEW: stany dla wariantu 3 (strefy JPP, filtrowanie i drag&drop)
    var _28 = (0, react_1.useState)(null), selectedZoneFilterId = _28[0], setSelectedZoneFilterId = _28[1];
    var _29 = (0, react_1.useState)(null), splitAssignItem = _29[0], setSplitAssignItem = _29[1];
    var _30 = (0, react_1.useState)(null), draggedItem = _30[0], setDraggedItem = _30[1];
    var _31 = (0, react_1.useState)(null), dragOverZoneId = _31[0], setDragOverZoneId = _31[1];
    var _32 = (0, react_1.useState)(null), dragOverCatId = _32[0], setDragOverCatId = _32[1];
    var _33 = (0, react_1.useState)(null), dropPickerData = _33[0], setDropPickerData = _33[1];
    // STANY KATEGORII I ZDJĘĆ POGLĄDOWYCH
    var _34 = (0, react_1.useState)({}), customCategories = _34[0], setCustomCategories = _34[1];
    var _35 = (0, react_1.useState)(false), isAddingNewCategory = _35[0], setIsAddingNewCategory = _35[1];
    var _36 = (0, react_1.useState)(""), newCategoryInput = _36[0], setNewCategoryInput = _36[1];
    var _37 = (0, react_1.useState)(false), isAddingNewSubcategory = _37[0], setIsAddingNewSubcategory = _37[1];
    var _38 = (0, react_1.useState)(""), newSubcategoryInput = _38[0], setNewSubcategoryInput = _38[1];
    var _39 = (0, react_1.useState)(true), syncImageToAllMatching = _39[0], setSyncImageToAllMatching = _39[1];
    var _40 = (0, react_1.useState)(null), autoFoundImageNotice = _40[0], setAutoFoundImageNotice = _40[1];
    // PANEL ZARZĄDZANIA KATEGORIAMI
    var _41 = (0, react_1.useState)(false), isCategoryManagerOpen = _41[0], setIsCategoryManagerOpen = _41[1];
    var _42 = (0, react_1.useState)({}), managedCatImages = _42[0], setManagedCatImages = _42[1]; // key: "Kategoria" or "Kategoria::Podkategoria"
    var _43 = (0, react_1.useState)(null), cmSelectedCat = _43[0], setCmSelectedCat = _43[1];
    var _44 = (0, react_1.useState)(""), cmNewCatInput = _44[0], setCmNewCatInput = _44[1];
    var _45 = (0, react_1.useState)(""), cmNewSubInput = _45[0], setCmNewSubInput = _45[1];
    var _46 = (0, react_1.useState)(""), cmImageUrlInput = _46[0], setCmImageUrlInput = _46[1];
    // PANEL ZARZĄDZANIA REGUŁAMI AI (RULES SZEFA, MAGAZYNU I ZWROTÓW BEZ PROTOKOŁU)
    var _47 = (0, react_1.useState)(false), isRulesModalOpen = _47[0], setIsRulesModalOpen = _47[1];
    var _48 = (0, react_1.useState)("BOSS"), rulesTab = _48[0], setRulesTab = _48[1];
    var _49 = (0, react_1.useState)("RESIDUALS"), selectedRulesDepartment = _49[0], setSelectedRulesDepartment = _49[1];
    var _50 = (0, react_1.useState)("ALL"), selectedCategoryId = _50[0], setSelectedCategoryId = _50[1]; // "ALL" = ogólne wytyczne działu, lub np. "kleje"
    var _51 = (0, react_1.useState)(""), bossRulesText = _51[0], setBossRulesText = _51[1];
    var _52 = (0, react_1.useState)({}), bossCategoryRules = _52[0], setBossCategoryRules = _52[1];
    var _53 = (0, react_1.useState)({}), bossRulesMeta = _53[0], setBossRulesMeta = _53[1];
    var _54 = (0, react_1.useState)(""), warehouseRulesText = _54[0], setWarehouseRulesText = _54[1];
    var _55 = (0, react_1.useState)({}), warehouseCategoryRules = _55[0], setWarehouseCategoryRules = _55[1];
    var _56 = (0, react_1.useState)({}), warehouseRulesMeta = _56[0], setWarehouseRulesMeta = _56[1];
    var _57 = (0, react_1.useState)(""), noProtocolRulesText = _57[0], setNoProtocolRulesText = _57[1];
    var _58 = (0, react_1.useState)({}), noProtocolCategoryRules = _58[0], setNoProtocolCategoryRules = _58[1];
    var _59 = (0, react_1.useState)({}), noProtocolRulesMeta = _59[0], setNoProtocolRulesMeta = _59[1];
    var _60 = (0, react_1.useState)(false), isLoadingRules = _60[0], setIsLoadingRules = _60[1];
    var _61 = (0, react_1.useState)(false), isSavingRules = _61[0], setIsSavingRules = _61[1];
    var _62 = (0, react_1.useState)({}), categoryCapacities = _62[0], setCategoryCapacities = _62[1];
    var _63 = (0, react_1.useState)([]), storageLocations = _63[0], setStorageLocations = _63[1];
    var _64 = (0, react_1.useState)(false), isLocationModalOpen = _64[0], setIsLocationModalOpen = _64[1];
    var _65 = (0, react_1.useState)(null), editingLocation = _65[0], setEditingLocation = _65[1];
    // DYNAMICZNE KATEGORIE I PODKATEGORIE DLA RESZTEK BUDOWLANYCH
    var _66 = (0, react_1.useState)(residualCategories_1.RESIDUAL_MAIN_CATEGORIES), categoriesList = _66[0], setCategoriesList = _66[1];
    var _67 = (0, react_1.useState)(""), newSubcategoryText = _67[0], setNewSubcategoryText = _67[1];
    var _68 = (0, react_1.useState)(false), isAddingCategory = _68[0], setIsAddingCategory = _68[1];
    var _69 = (0, react_1.useState)(""), newCatName = _69[0], setNewCatName = _69[1];
    var _70 = (0, react_1.useState)("📦"), newCatIcon = _70[0], setNewCatIcon = _70[1];
    var _71 = (0, react_1.useState)(""), newCatDesc = _71[0], setNewCatDesc = _71[1];
    var isUserAdmin = Boolean(user && (((_a = user.roleName) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === "admin" ||
        ((_b = user.roleName) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes("administrator")) ||
        ((_c = user.email) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes("admin"))));
    var canManageBossRules = Boolean(user && (isUserAdmin ||
        (0, permissions_1.hasPermission)("manageRulesBoss", user.rolePermissions, user.permissionOverrides) ||
        ((_d = user.roleName) === null || _d === void 0 ? void 0 : _d.toLowerCase().includes("szef")) ||
        ((_e = user.roleName) === null || _e === void 0 ? void 0 : _e.toLowerCase().includes("dyrektor"))));
    var canManageWarehouseRules = Boolean(user && (isUserAdmin ||
        (0, permissions_1.hasPermission)("manageRulesWarehouse", user.rolePermissions, user.permissionOverrides) ||
        ((_f = user.roleName) === null || _f === void 0 ? void 0 : _f.toLowerCase().includes("magazyn"))));
    var canManageNoProtocolRules = Boolean(isUserAdmin || canManageBossRules || canManageWarehouseRules);
    var canAccessRules = canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules || isUserAdmin;
    var handleOpenAddLocation = function () {
        setEditingLocation({
            id: "loc_".concat(Date.now()),
            name: "",
            description: "",
            totalCapacity: 20,
            currentOccupied: 0,
            categories: [],
            alertThreshold: 70,
            criticalThreshold: 85
        });
        setIsLocationModalOpen(true);
    };
    var handleEditLocation = function (loc) {
        setEditingLocation(__assign({}, loc));
        setIsLocationModalOpen(true);
    };
    var handleSaveLocation = function () {
        if (!editingLocation || !editingLocation.name.trim()) {
            alert("Podaj nazwę miejsca składowania!");
            return;
        }
        setStorageLocations(function (prev) {
            var idx = prev.findIndex(function (l) { return l.id === editingLocation.id; });
            if (idx >= 0) {
                var next = __spreadArray([], prev, true);
                next[idx] = editingLocation;
                return next;
            }
            else {
                return __spreadArray(__spreadArray([], prev, true), [editingLocation], false);
            }
        });
        setIsLocationModalOpen(false);
        setEditingLocation(null);
    };
    var handleDeleteLocation = function (id, name) {
        if (!window.confirm("Czy na pewno chcesz usun\u0105\u0107 miejsce sk\u0142adowania: \"".concat(name, "\"?")))
            return;
        setStorageLocations(function (prev) { return prev.filter(function (l) { return l.id !== id; }); });
    };
    var handleQuickUpdateOccupied = function (id, deltaOrVal, isDirect) {
        if (isDirect === void 0) { isDirect = false; }
        setStorageLocations(function (prev) { return prev.map(function (loc) {
            if (loc.id !== id)
                return loc;
            var newOcc = isDirect
                ? Math.max(0, deltaOrVal)
                : Math.max(0, parseFloat(((loc.currentOccupied || 0) + deltaOrVal).toFixed(2)));
            return __assign(__assign({}, loc), { currentOccupied: newOcc });
        }); });
    };
    var handleToggleCategoryForLocation = function (catId) {
        if (!editingLocation)
            return;
        var exists = editingLocation.categories.includes(catId);
        var updatedCategories = exists
            ? editingLocation.categories.filter(function (c) { return c !== catId; })
            : __spreadArray(__spreadArray([], editingLocation.categories, true), [catId], false);
        setEditingLocation(__assign(__assign({}, editingLocation), { categories: updatedCategories }));
    };
    var fetchRules = function () { return __awaiter(_this, void 0, void 0, function () {
        var _a, rulesSnap, catSnap, capacitySnap, data, capacityData, defaultCapacities_1, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setIsLoadingRules(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, Promise.all([
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_rules")),
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories")),
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"))
                        ])];
                case 2:
                    _a = _b.sent(), rulesSnap = _a[0], catSnap = _a[1], capacitySnap = _a[2];
                    if (rulesSnap.exists()) {
                        data = rulesSnap.data();
                        setBossRulesText(data.bossRules || "");
                        setWarehouseRulesText(data.warehouseRules || "");
                        setBossCategoryRules(data.bossCategoryRules || {});
                        setWarehouseCategoryRules(data.warehouseCategoryRules || {});
                        setNoProtocolRulesText(data.noProtocolRules || "");
                        setNoProtocolCategoryRules(data.noProtocolCategoryRules || {});
                        setBossRulesMeta({
                            updatedAt: data.bossUpdatedAt || "",
                            updatedBy: data.bossUpdatedBy || ""
                        });
                        setWarehouseRulesMeta({
                            updatedAt: data.warehouseUpdatedAt || "",
                            updatedBy: data.warehouseUpdatedBy || ""
                        });
                        setNoProtocolRulesMeta({
                            updatedAt: data.noProtocolUpdatedAt || "",
                            updatedBy: data.noProtocolUpdatedBy || ""
                        });
                    }
                    if (catSnap.exists() && Array.isArray(catSnap.data().categories) && catSnap.data().categories.length > 0) {
                        setCategoriesList(catSnap.data().categories);
                    }
                    else {
                        setCategoriesList(residualCategories_1.RESIDUAL_MAIN_CATEGORIES);
                    }
                    if (capacitySnap.exists()) {
                        capacityData = capacitySnap.data() || {};
                        if (Array.isArray(capacityData.locations) && capacityData.locations.length > 0) {
                            setStorageLocations(capacityData.locations);
                        }
                        else {
                            setStorageLocations(DEFAULT_STORAGE_LOCATIONS);
                        }
                        setCategoryCapacities(capacityData.capacities || {});
                    }
                    else {
                        setStorageLocations(DEFAULT_STORAGE_LOCATIONS);
                        defaultCapacities_1 = {};
                        residualCategories_1.RESIDUAL_MAIN_CATEGORIES.forEach(function (cat) {
                            defaultCapacities_1[cat.id] = {
                                totalSlots: 0,
                                currentSlots: 0,
                                notes: "",
                                alertThreshold: 70,
                                criticalThreshold: 85
                            };
                        });
                        setCategoryCapacities(defaultCapacities_1);
                    }
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _b.sent();
                    console.error("Błąd pobierania reguł residual_rules:", err_1);
                    return [3 /*break*/, 5];
                case 4:
                    setIsLoadingRules(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleOpenRulesModal = function () {
        setIsRulesModalOpen(true);
        setSelectedRulesDepartment("RESIDUALS");
        setSelectedCategoryId("ALL");
        setIsAddingCategory(false);
        setNewSubcategoryText("");
        if (canManageBossRules) {
            setRulesTab("BOSS");
        }
        else if (canManageWarehouseRules) {
            setRulesTab("WAREHOUSE");
        }
        fetchRules();
    };
    var updateCurrentCategoryRule = function (text) {
        if (selectedCategoryId === "ALL") {
            if (rulesTab === "BOSS")
                setBossRulesText(text);
            else if (rulesTab === "WAREHOUSE")
                setWarehouseRulesText(text);
            else if (rulesTab === "NO_PROTOCOL")
                setNoProtocolRulesText(text);
        }
        else {
            if (rulesTab === "BOSS") {
                setBossCategoryRules(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[selectedCategoryId] = text, _a)));
                });
            }
            else if (rulesTab === "WAREHOUSE") {
                setWarehouseCategoryRules(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[selectedCategoryId] = text, _a)));
                });
            }
            else if (rulesTab === "NO_PROTOCOL") {
                setNoProtocolCategoryRules(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[selectedCategoryId] = text, _a)));
                });
            }
        }
    };
    var getCurrentRuleValue = function () {
        if (selectedCategoryId === "ALL") {
            if (rulesTab === "BOSS")
                return bossRulesText;
            if (rulesTab === "WAREHOUSE")
                return warehouseRulesText;
            if (rulesTab === "NO_PROTOCOL")
                return noProtocolRulesText;
            return "";
        }
        else {
            if (rulesTab === "BOSS")
                return bossCategoryRules[selectedCategoryId] || "";
            if (rulesTab === "WAREHOUSE")
                return warehouseCategoryRules[selectedCategoryId] || "";
            if (rulesTab === "NO_PROTOCOL")
                return noProtocolCategoryRules[selectedCategoryId] || "";
            return "";
        }
    };
    var handleAddSubcategory = function (categoryId) {
        var text = newSubcategoryText.trim();
        if (!text)
            return;
        setCategoriesList(function (prev) { return prev.map(function (cat) {
            if (cat.id !== categoryId)
                return cat;
            if (cat.subcategories.includes(text)) {
                alert("Ta podkategoria już istnieje w tej grupie!");
                return cat;
            }
            return __assign(__assign({}, cat), { subcategories: __spreadArray(__spreadArray([], cat.subcategories, true), [text], false) });
        }); });
        setNewSubcategoryText("");
    };
    var handleRemoveSubcategory = function (categoryId, subcategoryToRemove) {
        if (!confirm("Czy na pewno chcesz usun\u0105\u0107 podkategori\u0119 \"".concat(subcategoryToRemove, "\"?")))
            return;
        setCategoriesList(function (prev) { return prev.map(function (cat) {
            if (cat.id !== categoryId)
                return cat;
            return __assign(__assign({}, cat), { subcategories: cat.subcategories.filter(function (s) { return s !== subcategoryToRemove; }) });
        }); });
    };
    var handleCreateCategory = function () {
        var name = newCatName.trim();
        if (!name)
            return alert("Podaj nazwę nowej kategorii!");
        var id = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || "kat-".concat(Date.now());
        if (categoriesList.some(function (c) { return c.id === id || c.name.toLowerCase() === name.toLowerCase(); })) {
            return alert("Kategoria o takiej nazwie już istnieje!");
        }
        var newCat = {
            id: id,
            name: name,
            icon: newCatIcon.trim() || "📦",
            description: newCatDesc.trim() || "Kategoria materia\u0142\u00F3w: ".concat(name),
            subcategories: []
        };
        setCategoriesList(function (prev) { return __spreadArray(__spreadArray([], prev, true), [newCat], false); });
        setSelectedCategoryId(id);
        setIsAddingCategory(false);
        setNewCatName("");
        setNewCatDesc("");
        setNewCatIcon("📦");
    };
    var handleDeleteCategory = function (categoryId, categoryName) {
        if (!confirm("Czy na pewno chcesz usun\u0105\u0107 ca\u0142\u0105 kategori\u0119 \"".concat(categoryName, "\" wraz ze wszystkimi jej podpozycjami i regu\u0142ami?")))
            return;
        setCategoriesList(function (prev) { return prev.filter(function (c) { return c.id !== categoryId; }); });
        setBossCategoryRules(function (prev) {
            var next = __assign({}, prev);
            delete next[categoryId];
            return next;
        });
        setWarehouseCategoryRules(function (prev) {
            var next = __assign({}, prev);
            delete next[categoryId];
            return next;
        });
        if (selectedCategoryId === categoryId) {
            setSelectedCategoryId("ALL");
        }
    };
    // SZYBKA ZMIANA KATEGORII I PODKATEGORII RESZTEK BEZPOŚREDNIO W TABELI
    var _72 = (0, react_1.useState)(null), savingItemId = _72[0], setSavingItemId = _72[1];
    var handleQuickCategoryChange = function (itemId, newCategory, targetZoneName) { return __awaiter(_this, void 0, void 0, function () {
        var targetCatObj, validSubs, currentItem, newSub_1, resolvedLocation_1, matchedZone, updatePayload, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, 3, 4]);
                    setSavingItemId(itemId);
                    targetCatObj = categoriesList.find(function (c) { return c.name === newCategory; });
                    validSubs = (targetCatObj === null || targetCatObj === void 0 ? void 0 : targetCatObj.subcategories) || [];
                    currentItem = items.find(function (i) { return i.id === itemId; });
                    newSub_1 = validSubs.includes((currentItem === null || currentItem === void 0 ? void 0 : currentItem.subcategory) || "") ? currentItem === null || currentItem === void 0 ? void 0 : currentItem.subcategory : "";
                    resolvedLocation_1 = targetZoneName;
                    if (!resolvedLocation_1) {
                        matchedZone = storageLocations.find(function (l) {
                            return (l.categories || []).includes(newCategory) ||
                                (l.categories || []).some(function (catId) {
                                    var c = categoriesList.find(function (x) { return x.id === catId || x.name === catId; });
                                    return c && (c.name === newCategory || c.id === newCategory);
                                });
                        });
                        if (matchedZone) {
                            resolvedLocation_1 = matchedZone.name;
                        }
                    }
                    updatePayload = {
                        category: newCategory,
                        subcategory: newSub_1 || "",
                        isResidual: true,
                        updatedAt: new Date().toISOString()
                    };
                    if (resolvedLocation_1) {
                        updatePayload.currentLocation = resolvedLocation_1;
                    }
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", itemId), updatePayload)];
                case 1:
                    _a.sent();
                    setItems(function (prev) { return prev.map(function (i) { return i.id === itemId ? __assign(__assign(__assign({}, i), { category: newCategory, subcategory: newSub_1 || "", isResidual: true }), (resolvedLocation_1 ? { currentLocation: resolvedLocation_1 } : {})) : i; }); });
                    return [3 /*break*/, 4];
                case 2:
                    err_2 = _a.sent();
                    console.error("Błąd aktualizacji kategorii:", err_2);
                    alert("Błąd zapisu kategorii: " + ((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || err_2));
                    return [3 /*break*/, 4];
                case 3:
                    setSavingItemId(null);
                    return [7 /*endfinally*/];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handleQuickSubcategoryChange = function (itemId, newSubcategory) { return __awaiter(_this, void 0, void 0, function () {
        var err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, 3, 4]);
                    setSavingItemId(itemId);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", itemId), {
                            subcategory: newSubcategory,
                            isResidual: true,
                            updatedAt: new Date().toISOString()
                        })];
                case 1:
                    _a.sent();
                    setItems(function (prev) { return prev.map(function (i) { return i.id === itemId ? __assign(__assign({}, i), { subcategory: newSubcategory, isResidual: true }) : i; }); });
                    return [3 /*break*/, 4];
                case 2:
                    err_3 = _a.sent();
                    console.error("Błąd aktualizacji podkategorii:", err_3);
                    alert("Błąd zapisu podkategorii: " + ((err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || err_3));
                    return [3 /*break*/, 4];
                case 3:
                    setSavingItemId(null);
                    return [7 /*endfinally*/];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var handleSaveRules = function () { return __awaiter(_this, void 0, void 0, function () {
        var now_1, updaterName_1, updatePayload, updatedCapacities_1, updatedLocations, alertLocations, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsSavingRules(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    now_1 = new Date().toLocaleString("pl-PL");
                    updaterName_1 = (user === null || user === void 0 ? void 0 : user.firstName) && (user === null || user === void 0 ? void 0 : user.lastName)
                        ? "".concat(user.firstName, " ").concat(user.lastName)
                        : ((user === null || user === void 0 ? void 0 : user.email) || "Użytkownik");
                    updatePayload = {
                        bossRules: bossRulesText.trim(),
                        warehouseRules: warehouseRulesText.trim(),
                        bossCategoryRules: bossCategoryRules,
                        warehouseCategoryRules: warehouseCategoryRules,
                        noProtocolRules: noProtocolRulesText.trim(),
                        noProtocolCategoryRules: noProtocolCategoryRules
                    };
                    if (canManageBossRules) {
                        updatePayload.bossUpdatedAt = now_1;
                        updatePayload.bossUpdatedBy = updaterName_1;
                    }
                    if (canManageWarehouseRules) {
                        updatePayload.warehouseUpdatedAt = now_1;
                        updatePayload.warehouseUpdatedBy = updaterName_1;
                    }
                    if (canManageNoProtocolRules) {
                        updatePayload.noProtocolUpdatedAt = now_1;
                        updatePayload.noProtocolUpdatedBy = updaterName_1;
                    }
                    updatedCapacities_1 = {};
                    Object.keys(categoryCapacities).forEach(function (catId) {
                        updatedCapacities_1[catId] = __assign(__assign({}, categoryCapacities[catId]), { updatedAt: now_1, updatedBy: updaterName_1 });
                    });
                    updatedLocations = storageLocations.map(function (loc) { return (__assign(__assign({}, loc), { updatedAt: now_1, updatedBy: updaterName_1 })); });
                    return [4 /*yield*/, Promise.all([
                            (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_rules"), updatePayload, { merge: true }),
                            (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories"), { categories: categoriesList }, { merge: true }),
                            (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"), {
                                locations: updatedLocations,
                                capacities: updatedCapacities_1
                            }, { merge: true })
                        ])];
                case 2:
                    _a.sent();
                    if (canManageBossRules) {
                        setBossRulesMeta({ updatedAt: now_1, updatedBy: updaterName_1 });
                    }
                    if (canManageWarehouseRules) {
                        setWarehouseRulesMeta({ updatedAt: now_1, updatedBy: updaterName_1 });
                    }
                    setCategoryCapacities(updatedCapacities_1);
                    setStorageLocations(updatedLocations);
                    alertLocations = updatedLocations.filter(function (loc) {
                        var fillPct = loc.totalCapacity > 0 ? (loc.currentOccupied / loc.totalCapacity) * 100 : 0;
                        return fillPct >= (loc.alertThreshold || 70);
                    });
                    if (alertLocations.length > 0) {
                        // Wywołaj endpoint powiadomień e-mail w tle
                        fetch("/api/warehouse-capacity-alert", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                locations: alertLocations.map(function (l) { return ({
                                    name: l.name,
                                    totalCapacity: l.totalCapacity,
                                    currentOccupied: l.currentOccupied,
                                    fillPercentage: l.totalCapacity > 0 ? (l.currentOccupied / l.totalCapacity) * 100 : 0,
                                    alertThreshold: l.alertThreshold,
                                    criticalThreshold: l.criticalThreshold
                                }); })
                            })
                        }).catch(function (err) { return console.warn("Błąd wysyłania alertu pojemności e-mail:", err); });
                    }
                    alert("Wszystkie reguły, kategorie, podkategorie oraz miejsca składowania zostały pomyślnie zapisane!");
                    setIsRulesModalOpen(false);
                    return [3 /*break*/, 5];
                case 3:
                    err_4 = _a.sent();
                    console.error("Błąd zapisu reguł:", err_4);
                    alert("Nie udało się zapisać reguł.");
                    return [3 /*break*/, 5];
                case 4:
                    setIsSavingRules(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // STANY PRZEGLĄDÓW BHP
    var _73 = (0, react_1.useState)(false), isInspectionModalOpen = _73[0], setIsInspectionModalOpen = _73[1];
    var _74 = (0, react_1.useState)(new Date().toISOString().split("T")[0]), inspectionDate = _74[0], setInspectionDate = _74[1];
    var _75 = (0, react_1.useState)(""), inspectionNotes = _75[0], setInspectionNotes = _75[1];
    var _76 = (0, react_1.useState)(false), isInspectionSubmitting = _76[0], setIsInspectionSubmitting = _76[1];
    // STANY MODALU CZYSZCZENIA ZWROTÓW OSPRZĘTU
    var _77 = (0, react_1.useState)(false), isCleanupModalOpen = _77[0], setIsCleanupModalOpen = _77[1];
    var _78 = (0, react_1.useState)([]), cleanupItemsList = _78[0], setCleanupItemsList = _78[1];
    var _79 = (0, react_1.useState)({}), selectedCleanupIds = _79[0], setSelectedCleanupIds = _79[1];
    var _80 = (0, react_1.useState)(false), isCleanupSubmitting = _80[0], setIsCleanupSubmitting = _80[1];
    // HELPERY PRZEGLĄDOWE
    var calculateNextInspectionDate = function (lastDateStr, intervalMonths) {
        if (intervalMonths === void 0) { intervalMonths = 12; }
        if (!lastDateStr)
            return "";
        var parts = lastDateStr.split("-");
        if (parts.length !== 3)
            return "";
        var y = parseInt(parts[0], 10);
        var m = parseInt(parts[1], 10) - 1;
        var d = parseInt(parts[2], 10);
        if (isNaN(y) || isNaN(m) || isNaN(d))
            return "";
        var addMonths = Number(intervalMonths) || 12;
        var totalMonths = y * 12 + m + addMonths;
        var newYear = Math.floor(totalMonths / 12);
        var newMonth = totalMonths % 12;
        var maxDayInNewMonth = new Date(newYear, newMonth + 1, 0).getDate();
        var newDay = Math.min(d, maxDayInNewMonth);
        var yearStr = String(newYear);
        var monthStr = String(newMonth + 1).padStart(2, "0");
        var dayStr = String(newDay).padStart(2, "0");
        return "".concat(yearStr, "-").concat(monthStr, "-").concat(dayStr);
    };
    var formatIntervalLabel = function (months) {
        var m = Number(months) || 12;
        if (m === 1)
            return "Co 1 miesiąc";
        if (m === 3)
            return "Co 3 miesiące (kwartalny)";
        if (m === 6)
            return "Co 6 miesięcy (półroczny / gwarancja)";
        if (m === 12)
            return "Co 12 miesięcy (roczny / standard)";
        if (m === 24)
            return "Co 2 lata (24 miesiące)";
        if (m === 36)
            return "Co 3 lata (36 miesięcy)";
        return "Co ".concat(m, " mies.");
    };
    var getInspectionStatusBadge = function (nextDateStr) {
        if (!nextDateStr)
            return <span className="bg-slate-100 text-slate-500 text-[10px] font-bold px-2 py-0.5 rounded">Brak daty</span>;
        var today = new Date();
        today.setHours(0, 0, 0, 0);
        var parts = nextDateStr.split("-");
        var nextDate = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date(nextDateStr);
        nextDate.setHours(0, 0, 0, 0);
        var diffDays = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
        if (diffDays < 0) {
            return (<span className="bg-red-600 text-white font-black text-[10px] px-2.5 py-1 rounded-full uppercase animate-pulse inline-flex items-center gap-1 shadow-xs">
                    🔴 PRZETERMINOWANY ({Math.abs(diffDays)} dni temu)
                </span>);
        }
        else if (diffDays === 0) {
            return (<span className="bg-red-500 text-white font-black text-[10px] px-2.5 py-1 rounded-full uppercase animate-pulse inline-flex items-center gap-1 shadow-xs">
                    ⚠️ Przegląd dzisiaj!
                </span>);
        }
        else if (diffDays <= 30) {
            return (<span className="bg-amber-100 text-amber-900 font-bold text-[10px] px-2.5 py-1 rounded-full uppercase border border-amber-300 inline-flex items-center gap-1">
                    ⚠️ Przegląd za {diffDays} {diffDays === 1 ? "dzień" : "dni"}
                </span>);
        }
        else {
            return (<span className="bg-green-100 text-green-800 font-bold text-[10px] px-2.5 py-1 rounded-full uppercase inline-flex items-center gap-1 border border-green-200">
                    🟢 OK (za {diffDays} dni)
                </span>);
        }
    };
    var handleRegisterInspection = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var nextDate_1, updatedItem, error_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedItem || !inspectionDate)
                        return [2 /*return*/];
                    setIsInspectionSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    nextDate_1 = calculateNextInspectionDate(inspectionDate, selectedItem.inspectionIntervalMonths || 12);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, historyRef, isBhpItem, inspectionLabel, desc;
                            return __generator(this, function (_a) {
                                itemRef = (0, firestore_1.doc)(config_1.db, "inventory", selectedItem.id);
                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(selectedItem.id, "/history")));
                                transaction.update(itemRef, {
                                    lastInspectionDate: inspectionDate,
                                    nextInspectionDate: nextDate_1,
                                    status: "sprawne"
                                });
                                isBhpItem = (selectedItem.category || "").toUpperCase().includes("OCHRONA OSOBISTA") || (selectedItem.category || "").toUpperCase().includes("BHP");
                                inspectionLabel = isBhpItem ? "przegląd sprzętu BHP" : "przegląd techniczny / serwisowy";
                                desc = "Zarejestrowano ".concat(inspectionLabel, ". Data wykonania: ").concat(inspectionDate, ". Nast\u0119pny termin: ").concat(nextDate_1, ".").concat(inspectionNotes.trim() ? ' Uwagi: ' + inspectionNotes.trim() : '');
                                transaction.set(historyRef, {
                                    date: new Date().toISOString(),
                                    documentDate: inspectionDate,
                                    type: "PRZEGLĄD",
                                    description: desc,
                                    status: "sprawne",
                                    user: "".concat((user === null || user === void 0 ? void 0 : user.firstName) || '', " ").concat((user === null || user === void 0 ? void 0 : user.lastName) || '').trim() || "Magazynier"
                                });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Przegląd techniczny/BHP został pomyślnie zarejestrowany!");
                    updatedItem = __assign(__assign({}, selectedItem), { lastInspectionDate: inspectionDate, nextInspectionDate: nextDate_1, status: "sprawne" });
                    setSelectedItem(updatedItem);
                    setIsInspectionModalOpen(false);
                    setInspectionNotes("");
                    fetchItems();
                    return [3 /*break*/, 5];
                case 3:
                    error_1 = _a.sent();
                    alert("Błąd rejestracji przeglądu: " + (error_1.message || error_1));
                    return [3 /*break*/, 5];
                case 4:
                    setIsInspectionSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Stany dla asystenta wklejania linków z sieci (bez API)
    var _81 = (0, react_1.useState)(false), showGallerySelector = _81[0], setShowGallerySelector = _81[1];
    var _82 = (0, react_1.useState)(""), pastedUrl = _82[0], setPastedUrl = _82[1];
    var _83 = (0, react_1.useState)(false), isFetchingUrl = _83[0], setIsFetchingUrl = _83[1];
    var _84 = (0, react_1.useState)("INTERNAL"), searchActiveTab = _84[0], setSearchActiveTab = _84[1];
    // Funkcja dekodująca Base64 bezpośrednio w przeglądarce (bez wysyłania na serwer)
    var convertBase64ToBlob = function (base64Data) {
        var parts = base64Data.split(";base64,");
        var contentType = parts[0].split(":")[1];
        var raw = window.atob(parts[1]);
        var rawLength = raw.length;
        var uInt8Array = new Uint8Array(rawLength);
        for (var i = 0; i < rawLength; ++i) {
            uInt8Array[i] = raw.charCodeAt(i);
        }
        return new Blob([uInt8Array], { type: contentType });
    };
    // Pobiera zdjęcie z sieci, automatycznie obsługując Base64 lokalnie lub przez backend (omijamy 100% blokad CORS i błędu 431)
    var handleFetchImageUrl = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var urlToFetch, blob_1, file_1, localApiUrl, response, errorData, blob, file, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    urlToFetch = pastedUrl.trim();
                    if (!urlToFetch)
                        return [2 /*return*/];
                    setIsFetchingUrl(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 6, 7, 8]);
                    // Bezpieczne przechwycenie Base64 - dekodujemy całkowicie OFFLINE
                    if (urlToFetch.startsWith("data:image")) {
                        blob_1 = convertBase64ToBlob(urlToFetch);
                        file_1 = new File([blob_1], "pasted_base64_".concat(Date.now(), ".jpg"), { type: blob_1.type || "image/jpeg" });
                        setImageFile(file_1);
                        setFormData(__assign(__assign({}, formData), { imageUrl: "", isUsingTemplateImage: false }));
                        setPastedUrl("");
                        setShowGallerySelector(false);
                        alert("✅ Obraz Base64 został przetworzony lokalnie i przygotowany do zapisu!");
                        setIsFetchingUrl(false);
                        return [2 /*return*/];
                    }
                    localApiUrl = "/api/fetch-image?url=".concat(encodeURIComponent(urlToFetch));
                    return [4 /*yield*/, fetch(localApiUrl)];
                case 2:
                    response = _a.sent();
                    if (!!response.ok) return [3 /*break*/, 4];
                    return [4 /*yield*/, response.json().catch(function () { return ({}); })];
                case 3:
                    errorData = _a.sent();
                    throw new Error(errorData.error || "Wewnętrzny błąd serwera pobierania.");
                case 4: return [4 /*yield*/, response.blob()];
                case 5:
                    blob = _a.sent();
                    file = new File([blob], "web_downloaded_".concat(Date.now(), ".jpg"), { type: blob.type || "image/jpeg" });
                    setImageFile(file);
                    setFormData(__assign(__assign({}, formData), { imageUrl: "", isUsingTemplateImage: false }));
                    setPastedUrl("");
                    setShowGallerySelector(false);
                    alert("✅ Zdjęcie zostało pobrane i przygotowane do zapisu w Storage!");
                    return [3 /*break*/, 8];
                case 6:
                    error_2 = _a.sent();
                    console.error("Błąd pobierania zdjęcia:", error_2);
                    alert("\u26A0\uFE0F Nie uda\u0142o si\u0119 pobra\u0107 zdj\u0119cia: ".concat(error_2.message || "Błąd sieci", ".\n\nSpr\u00F3buj klikn\u0105\u0107 na obrazek w Google, aby otworzy\u0142 si\u0119 w wi\u0119kszym podgl\u0105dzie i skopiuj jego adres bezpo\u015Brednio, lub spr\u00F3buj innego zdj\u0119cia."));
                    return [3 /*break*/, 8];
                case 7:
                    setIsFetchingUrl(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    // Drzewo kategorii łączące predefiniowane szablony, własne dodane oraz istniejące w bazie
    var categoryTree = (0, react_1.useMemo)(function () {
        var tree = {};
        // 1. Dodaj domyślne
        Object.entries(DEFAULT_CATEGORY_TREE).forEach(function (_a) {
            var cat = _a[0], subs = _a[1];
            tree[cat] = __spreadArray([], subs, true);
        });
        // 2. Dodaj z bazy Firestore
        items.forEach(function (item) {
            if (item.category && item.category.trim()) {
                var catTrim = item.category.trim();
                if (!tree[catTrim]) {
                    tree[catTrim] = [];
                }
                if (item.subcategory && item.subcategory.trim()) {
                    var subTrim = item.subcategory.trim();
                    if (!tree[catTrim].includes(subTrim)) {
                        tree[catTrim].push(subTrim);
                    }
                }
            }
        });
        // 3. Dodaj dodane dynamicznie przez użytkownika w tej sesji
        Object.entries(customCategories).forEach(function (_a) {
            var cat = _a[0], subs = _a[1];
            if (!tree[cat])
                tree[cat] = [];
            subs.forEach(function (s) {
                if (!tree[cat].includes(s))
                    tree[cat].push(s);
            });
        });
        return tree;
    }, [items, customCategories]);
    // Wyszukiwanie wspólnego zdjęcia poglądowego na podstawie nazwy lub podkategorii
    var findMatchingImage = function (name, subcategory) {
        var cleanName = (name || "").trim().toLowerCase();
        var cleanSub = (subcategory || "").trim().toLowerCase();
        if (!cleanName && !cleanSub)
            return "";
        // Najpierw szukamy dokładnej nazwy w bazie ze sprawnym zdjęciem
        if (cleanName) {
            var matchByName = items.find(function (i) { var _a; return i.imageUrl && ((_a = i.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanName; });
            if (matchByName === null || matchByName === void 0 ? void 0 : matchByName.imageUrl)
                return matchByName.imageUrl;
        }
        // Następnie szukamy po podkategorii
        if (cleanSub) {
            var matchBySub = items.find(function (i) { var _a; return i.imageUrl && ((_a = i.subcategory) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanSub; });
            if (matchBySub === null || matchBySub === void 0 ? void 0 : matchBySub.imageUrl)
                return matchBySub.imageUrl;
        }
        return "";
    };
    // Obliczanie kolejnego wolnego numeru magazynowego
    var getNextFreeNumber = function (currentNum) {
        var occupied = new Set(items.map(function (i) { return parseInt(i.inventoryNumber, 10); }).filter(function (n) { return !isNaN(n); }));
        var candidate = 1;
        if (currentNum && !isNaN(parseInt(currentNum, 10))) {
            candidate = parseInt(currentNum, 10) + 1;
        }
        while (occupied.has(candidate)) {
            candidate++;
        }
        return String(candidate);
    };
    // Obsługa wyboru kategorii
    var handleCategorySelect = function (selectedCat) {
        var subcategoriesForCat = categoryTree[selectedCat] || [];
        setFormData(function (prev) { return (__assign(__assign({}, prev), { category: selectedCat, 
            // Resetujemy podkategorię jeśli nie pasuje do nowej kategorii
            subcategory: subcategoriesForCat.includes(prev.subcategory || "") ? prev.subcategory : "" })); });
    };
    // Obsługa wyboru podkategorii (z automatycznym uzupełnieniem zdjęcia poglądowego i nazwy)
    var handleSubcategorySelect = function (selectedSub) {
        var matchingImg = findMatchingImage(formData.name, selectedSub);
        var shouldSetName = !formData.name || Object.values(categoryTree).flat().includes(formData.name);
        setFormData(function (prev) { return (__assign(__assign({}, prev), { subcategory: selectedSub, name: shouldSetName ? selectedSub : prev.name, imageUrl: matchingImg || prev.imageUrl, isUsingTemplateImage: matchingImg ? true : prev.isUsingTemplateImage })); });
        if (matchingImg) {
            setAutoFoundImageNotice("\u2713 Automatycznie za\u0142adowano wsp\u00F3lne zdj\u0119cie pogl\u0105dowe dla \"".concat(selectedSub, "\" z bazy"));
        }
    };
    // Dodanie nowej kategorii w locie
    var handleAddCustomCategory = function () {
        var cat = newCategoryInput.trim();
        if (!cat)
            return;
        setCustomCategories(function (prev) {
            var _a;
            return (__assign(__assign({}, prev), (_a = {}, _a[cat] = prev[cat] || [], _a)));
        });
        setFormData(function (prev) { return (__assign(__assign({}, prev), { category: cat, subcategory: "" })); });
        setNewCategoryInput("");
        setIsAddingNewCategory(false);
    };
    // Dodanie nowej podkategorii w locie
    var handleAddCustomSubcategory = function () {
        var _a;
        var sub = newSubcategoryInput.trim();
        var currentCat = (_a = formData.category) === null || _a === void 0 ? void 0 : _a.trim();
        if (!sub)
            return;
        if (currentCat) {
            setCustomCategories(function (prev) {
                var _a;
                return (__assign(__assign({}, prev), (_a = {}, _a[currentCat] = __spreadArray(__spreadArray([], (prev[currentCat] || []), true), [sub], false), _a)));
            });
        }
        handleSubcategorySelect(sub);
        setNewSubcategoryInput("");
        setIsAddingNewSubcategory(false);
    };
    // Funkcja pobierająca wyłącznie sprawne zdjęcia pasujące do nazwy/kategorii
    var getGallerySuggestions = function () {
        if (!formData.name && !formData.subcategory && !formData.category)
            return [];
        var filtered = items.filter(function (item) {
            var _a, _b;
            if (!item.imageUrl)
                return false;
            if (!item.imageUrl.includes("firebasestorage"))
                return false;
            var sameName = formData.name && item.name.toLowerCase().trim() === formData.name.toLowerCase().trim();
            var sameSub = formData.subcategory && ((_a = item.subcategory) === null || _a === void 0 ? void 0 : _a.toLowerCase().trim()) === formData.subcategory.toLowerCase().trim();
            var sameCat = formData.category && ((_b = item.category) === null || _b === void 0 ? void 0 : _b.toLowerCase().trim()) === formData.category.toLowerCase().trim();
            return sameName || sameSub || sameCat;
        });
        return Array.from(new Set(filtered.map(function (item) { return item.imageUrl; })));
    };
    var fetchItems = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name", "asc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 1:
                    snap = _a.sent();
                    setItems(snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); }));
                    setLoading(false);
                    return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        fetchItems();
        fetchRules();
        if (typeof window !== "undefined") {
            var params = new URLSearchParams(window.location.search);
            var tabParam = params.get("tab");
            if (tabParam === "BHP" || tabParam === "INSPECTIONS") {
                setActiveTab("BHP");
            }
            else if (tabParam === "UNIQUE") {
                setActiveTab("UNIQUE");
            }
            else if (tabParam === "BULK") {
                setActiveTab("BULK");
            }
            else if (tabParam === "OTHER") {
                setActiveTab("OTHER");
            }
        }
    }, []);
    var uploadImage = function (file) { return __awaiter(_this, void 0, void 0, function () {
        var storageRef, snapshot;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    storageRef = (0, storage_1.ref)(config_1.storage, "inventory/".concat(Date.now(), "_").concat(file.name));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, file)];
                case 1:
                    snapshot = _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(snapshot.ref)];
                case 2: return [2 /*return*/, _a.sent()];
            }
        });
    }); };
    var generateBulkId = function (name, type, parentId) {
        if (type === "MAIN_CAT") {
            var prefix_1 = name.split(" ").map(function (w) { return w.substring(0, 2); }).join("").toLowerCase().substring(0, 4);
            var count = items.filter(function (i) { return i.subType === "MAIN_CAT" && i.inventoryNumber.startsWith(prefix_1); }).length;
            return "".concat(prefix_1).concat(String(count + 1).padStart(2, '0'));
        }
        else {
            var parent_1 = items.find(function (i) { return i.id === parentId; });
            var parentPrefix = parent_1 ? parent_1.inventoryNumber : "item";
            var count = items.filter(function (i) { return i.mainCategoryId === parentId; }).length;
            return "".concat(parentPrefix, "-").concat(String(count + 1).padStart(2, '0'));
        }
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
    var handleSave = function (e_1) {
        var args_1 = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args_1[_i - 1] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([e_1], args_1, true), void 0, function (e, addAnother) {
            var finalImageUrl_1, finalIsUsingTemplate, finalInvNumber_1, generatedDocId, isTaken, finalCategory, finalSubcategory, parent_2, qty, calculatedNextDate, itemDataToSave, isNowResidual, savedDocId_1, safeAllocations, safeAvailableQty, safeCreatedAt, updatePayload, newDocData, docRef, targetName_1, targetSub_1, matchingToUpdate, batch_1, nextFree_1, error_3;
            var _a, _b;
            if (addAnother === void 0) { addAnother = false; }
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        if (e && e.preventDefault)
                            e.preventDefault();
                        setIsUploading(true);
                        _c.label = 1;
                    case 1:
                        _c.trys.push([1, 13, 14, 15]);
                        finalImageUrl_1 = formData.imageUrl || "";
                        finalIsUsingTemplate = (_a = formData.isUsingTemplateImage) !== null && _a !== void 0 ? _a : true;
                        if (!imageFile) return [3 /*break*/, 3];
                        return [4 /*yield*/, uploadImage(imageFile)];
                    case 2:
                        finalImageUrl_1 = _c.sent();
                        finalIsUsingTemplate = false;
                        _c.label = 3;
                    case 3:
                        finalInvNumber_1 = formData.inventoryNumber || "";
                        generatedDocId = "";
                        if (formData.type === "BULK") {
                            if (formData.subType === "SUB_ITEM") {
                                if (!finalInvNumber_1 || finalInvNumber_1 === "RESZTKI") {
                                    finalInvNumber_1 = generateBulkId(formData.name || "", "SUB_ITEM", formData.mainCategoryId || "");
                                }
                            }
                            else if (formData.subType === "MAIN_CAT") {
                                if (!finalInvNumber_1 || finalInvNumber_1 === "RESZTKI") {
                                    finalInvNumber_1 = generateBulkId(formData.name || "", "MAIN_CAT", "");
                                }
                            }
                            else if (formData.subType === "MANUAL") {
                                if (!finalInvNumber_1) {
                                    finalInvNumber_1 = (editingItem === null || editingItem === void 0 ? void 0 : editingItem.inventoryNumber) || "RESZTKI";
                                }
                            }
                            generatedDocId = finalInvNumber_1;
                        }
                        // TWARDE ZABEZPIECZENIE PRZED DUBLOWANIEM (DLA SPRZĘTU UNIQUE)
                        if (formData.type === "UNIQUE" && finalInvNumber_1.trim()) {
                            isTaken = items.some(function (i) { return i.inventoryNumber.toLowerCase() === finalInvNumber_1.trim().toLowerCase() && i.id !== (editingItem === null || editingItem === void 0 ? void 0 : editingItem.id); });
                            if (isTaken) {
                                setIsUploading(false);
                                return [2 /*return*/, alert("\u26A0\uFE0F BLOKADA ZAPISU!\n\nNumer magazynowy \"".concat(finalInvNumber_1.trim().toUpperCase(), "\" jest ju\u017C przypisany do innego sprz\u0119tu w bazie. Podaj wolny kod."))];
                            }
                        }
                        finalCategory = formData.category || "";
                        finalSubcategory = formData.subcategory || "";
                        if (formData.type === "BULK" && formData.subType === "SUB_ITEM") {
                            parent_2 = items.find(function (i) { return i.id === formData.mainCategoryId; });
                            finalCategory = (parent_2 === null || parent_2 === void 0 ? void 0 : parent_2.name) || "Rusztowania i inne";
                            finalSubcategory = formData.name || "";
                        }
                        if (formData.type === "BULK" && formData.subType === "MAIN_CAT") {
                            finalCategory = formData.name || "System";
                            finalSubcategory = "";
                        }
                        // Jeśli tworzymy luźny materiał (MANUAL), to nie ma on systemu nadrzędnego
                        if (formData.type === "BULK" && formData.subType === "MANUAL") {
                            finalCategory = formData.category || ((editingItem === null || editingItem === void 0 ? void 0 : editingItem.category) || "Materiały i osprzęt");
                            finalSubcategory = formData.subcategory || ((editingItem === null || editingItem === void 0 ? void 0 : editingItem.subcategory) || "Drobnica");
                            finalInvNumber_1 = finalInvNumber_1 || "RESZTKI";
                        }
                        qty = formData.type === "UNIQUE" ? 1 : (formData.subType === "MAIN_CAT" ? 0 : Number(formData.totalQuantity));
                        calculatedNextDate = formData.nextInspectionDate || "";
                        if (formData.requiresInspection && formData.lastInspectionDate) {
                            calculatedNextDate = calculateNextInspectionDate(formData.lastInspectionDate, formData.inspectionIntervalMonths || 12);
                        }
                        itemDataToSave = __assign(__assign({}, formData), { requiresInspection: !!formData.requiresInspection, lastInspectionDate: formData.lastInspectionDate || "", inspectionIntervalMonths: Number(formData.inspectionIntervalMonths) || 12, nextInspectionDate: calculatedNextDate });
                        isNowResidual = formData.type === "BULK" && formData.subType === "MANUAL"
                            ? (editingItem ? ((_b = editingItem.isResidual) !== null && _b !== void 0 ? _b : true) : false)
                            : false;
                        savedDocId_1 = "";
                        if (!editingItem) return [3 /*break*/, 5];
                        safeAllocations = editingItem.allocations || {};
                        safeAvailableQty = editingItem.availableQuantity !== undefined ? editingItem.availableQuantity : qty;
                        safeCreatedAt = editingItem.createdAt || new Date().toISOString();
                        updatePayload = cleanFirestorePayload(__assign(__assign({}, itemDataToSave), { inventoryNumber: finalInvNumber_1 || editingItem.inventoryNumber || "RESZTKI", category: finalCategory, subcategory: finalSubcategory, imageUrl: finalImageUrl_1, isUsingTemplateImage: finalIsUsingTemplate, totalQuantity: qty, availableQuantity: safeAvailableQty, allocations: safeAllocations, createdAt: safeCreatedAt, isResidual: isNowResidual, updatedAt: new Date().toISOString() }));
                        return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", editingItem.id), updatePayload)];
                    case 4:
                        _c.sent();
                        savedDocId_1 = editingItem.id;
                        return [3 /*break*/, 9];
                    case 5:
                        newDocData = cleanFirestorePayload(__assign(__assign({}, itemDataToSave), { inventoryNumber: finalInvNumber_1, category: finalCategory, subcategory: finalSubcategory, imageUrl: finalImageUrl_1, isUsingTemplateImage: finalIsUsingTemplate, totalQuantity: qty, availableQuantity: qty, allocations: {}, isResidual: isNowResidual, createdAt: new Date().toISOString() }));
                        if (!generatedDocId) return [3 /*break*/, 7];
                        return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "inventory", generatedDocId), newDocData)];
                    case 6:
                        _c.sent();
                        savedDocId_1 = generatedDocId;
                        return [3 /*break*/, 9];
                    case 7: return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "inventory"), newDocData)];
                    case 8:
                        docRef = _c.sent();
                        savedDocId_1 = docRef.id;
                        _c.label = 9;
                    case 9:
                        if (!(syncImageToAllMatching && finalImageUrl_1)) return [3 /*break*/, 11];
                        targetName_1 = (formData.name || "").trim().toLowerCase();
                        targetSub_1 = (formData.subcategory || "").trim().toLowerCase();
                        matchingToUpdate = items.filter(function (i) {
                            var _a, _b;
                            if (i.id === savedDocId_1 || (editingItem && i.id === editingItem.id))
                                return false;
                            var nameMatch = targetName_1 && ((_a = i.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === targetName_1;
                            var subMatch = targetSub_1 && ((_b = i.subcategory) === null || _b === void 0 ? void 0 : _b.trim().toLowerCase()) === targetSub_1;
                            return nameMatch || subMatch;
                        });
                        if (!(matchingToUpdate.length > 0)) return [3 /*break*/, 11];
                        batch_1 = (0, firestore_1.writeBatch)(config_1.db);
                        matchingToUpdate.forEach(function (matchItem) {
                            batch_1.update((0, firestore_1.doc)(config_1.db, "inventory", matchItem.id), {
                                imageUrl: finalImageUrl_1,
                                isUsingTemplateImage: true
                            });
                        });
                        return [4 /*yield*/, batch_1.commit()];
                    case 10:
                        _c.sent();
                        _c.label = 11;
                    case 11: return [4 /*yield*/, fetchItems()];
                    case 12:
                        _c.sent();
                        if (addAnother) {
                            nextFree_1 = getNextFreeNumber(finalInvNumber_1);
                            setImageFile(null);
                            setEditingItem(null);
                            setFormData(function (prev) { return (__assign(__assign({}, prev), { inventoryNumber: nextFree_1, imageUrl: finalImageUrl_1, isUsingTemplateImage: true })); });
                            setAutoFoundImageNotice("\u2705 Zapisano Nr ".concat(finalInvNumber_1, "! Przygotowano kolejn\u0105 sztuk\u0119 z numerem: ").concat(nextFree_1));
                        }
                        else {
                            setIsFormOpen(false);
                            setEditingItem(null);
                            setImageFile(null);
                            setShowGallerySelector(false);
                            setFormData(INITIAL_FORM_STATE);
                            setAutoFoundImageNotice(null);
                        }
                        return [3 /*break*/, 15];
                    case 13:
                        error_3 = _c.sent();
                        alert("Błąd zapisu: " + error_3.message);
                        return [3 /*break*/, 15];
                    case 14:
                        setIsUploading(false);
                        return [7 /*endfinally*/];
                    case 15: return [2 /*return*/];
                }
            });
        });
    };
    var handleDelete = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var batch_2, subItems, error_4, error_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(item.type === "BULK" && item.subType === "MAIN_CAT")) return [3 /*break*/, 5];
                    if (!confirm("UWAGA! Usuni\u0119cie systemu \"".concat(item.name, "\" spowoduje bezpowrotne usuni\u0119cie wszystkich przypisanych do niego element\u00F3w.\n\nCzy na pewno chcesz kontynuowa\u0107?"))) return [3 /*break*/, 4];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    batch_2 = (0, firestore_1.writeBatch)(config_1.db);
                    batch_2.delete((0, firestore_1.doc)(config_1.db, "inventory", item.id));
                    subItems = items.filter(function (i) { return i.mainCategoryId === item.id; });
                    subItems.forEach(function (sub) {
                        batch_2.delete((0, firestore_1.doc)(config_1.db, "inventory", sub.id));
                    });
                    return [4 /*yield*/, batch_2.commit()];
                case 2:
                    _a.sent();
                    fetchItems();
                    return [3 /*break*/, 4];
                case 3:
                    error_4 = _a.sent();
                    alert("Błąd podczas usuwania systemu: " + error_4.message);
                    return [3 /*break*/, 4];
                case 4: return [3 /*break*/, 9];
                case 5:
                    if (!confirm("Czy na pewno usun\u0105\u0107 \"".concat(item.name, "\" trwale z bazy?"))) return [3 /*break*/, 9];
                    _a.label = 6;
                case 6:
                    _a.trys.push([6, 8, , 9]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "inventory", item.id))];
                case 7:
                    _a.sent();
                    fetchItems();
                    return [3 /*break*/, 9];
                case 8:
                    error_5 = _a.sent();
                    alert("Błąd podczas usuwania: " + error_5.message);
                    return [3 /*break*/, 9];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    // FUNKCJA: Otwieranie interaktywnej checklisty czyszczenia zwróconego osprzętu
    var handleCleanupReturnedDebts = function () {
        var debtsToClean = items.filter(function (item) {
            var isDebt = item.category === "Zaległości osprzętu" || (item.name && item.name.startsWith("[Zaległy osprzęt]")) || item.isTemporary;
            if (!isDebt)
                return false;
            var totalAllocated = Object.values(item.allocations || {}).reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
            return totalAllocated <= 0;
        });
        if (debtsToClean.length === 0) {
            alert("Brak zwróconych zaległości do wyczyszczenia – baza Drobnica jest czysta!");
            return;
        }
        var initialSelected = {};
        debtsToClean.forEach(function (i) { initialSelected[i.id] = true; });
        setCleanupItemsList(debtsToClean);
        setSelectedCleanupIds(initialSelected);
        setIsCleanupModalOpen(true);
    };
    var confirmCleanupSelected = function () { return __awaiter(_this, void 0, void 0, function () {
        var toDelete, batch_3, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    toDelete = cleanupItemsList.filter(function (i) { return selectedCleanupIds[i.id]; });
                    if (toDelete.length === 0) {
                        alert("Zaznacz przynajmniej jedną pozycję do usunięcia!");
                        return [2 /*return*/];
                    }
                    setIsCleanupSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    batch_3 = (0, firestore_1.writeBatch)(config_1.db);
                    toDelete.forEach(function (item) {
                        batch_3.delete((0, firestore_1.doc)(config_1.db, "inventory", item.id));
                    });
                    return [4 /*yield*/, batch_3.commit()];
                case 2:
                    _a.sent();
                    alert("\u2705 Pomy\u015Blnie wyczyszczono ".concat(toDelete.length, " pozycji z bazy!"));
                    setIsCleanupModalOpen(false);
                    fetchItems();
                    return [3 /*break*/, 5];
                case 3:
                    e_1 = _a.sent();
                    alert("Błąd podczas czyszczenia: " + (e_1.message || e_1));
                    return [3 /*break*/, 5];
                case 4:
                    setIsCleanupSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var isMatchingProtocolItem = function (targetItem, protoItem) {
        if (!protoItem)
            return false;
        // 1. Zgodność po ID dokumentu w Firebase
        if (protoItem.inventoryId && protoItem.inventoryId === targetItem.id)
            return true;
        var itCode = (protoItem.inventoryNumber || "").trim().toLowerCase();
        var targetCode = (targetItem.inventoryNumber || "").trim().toLowerCase();
        var isSpecialCode = function (code) { return !code || code === "ręczny" || code === "jednoraz" || code === "resztki" || code === "zwrócony osprzęt"; };
        // 2. Jeśli oba elementy mają właściwe kody magazynowe (np. og01-01)
        if (!isSpecialCode(itCode) && !isSpecialCode(targetCode)) {
            // Jeśli kody są różne (np. og01-01 dla Ramki i og01-07 dla Ramki Pełnej), to na pewno są to różne przedmioty!
            if (itCode !== targetCode)
                return false;
            // Jeśli kody są identyczne, jest to ten sam przedmiot
            return true;
        }
        // 3. Porównanie po nazwie - WYŁĄCZNIE DOKŁADNE (bez substring / includes, aby nie łączyć np. Ramka z Ramka Pełna)
        var normTarget = (targetItem.name || "").trim().toLowerCase().replace(/\s+/g, " ");
        var normProto = (protoItem.name || "").trim().toLowerCase().replace(/\s+/g, " ");
        return normTarget !== "" && normTarget === normProto;
    };
    var openItemCard = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var historySnap, rawHistory_1, isResidual, isBulk, protocolsQ, protocolsSnap, protocolHistories_1, protErr_1, sortedHistory, claimsQ, claimsSnap, latestClaim, e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setSelectedItem(item);
                    setShowSpecs(false);
                    setItemHistoryLoading(true);
                    setHasOpenClaim(false);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 8, 9, 10]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory/".concat(item.id, "/history")), (0, firestore_1.orderBy)("date", "desc")))];
                case 2:
                    historySnap = _a.sent();
                    rawHistory_1 = historySnap.docs.map(function (d) { return d.data(); });
                    isResidual = item.category === "Pozostałości budowlane" || item.inventoryNumber === "RESZTKI" || item.isResidual;
                    isBulk = item.type === "BULK";
                    if (!(isResidual || isBulk || rawHistory_1.length === 0)) return [3 /*break*/, 6];
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 5, , 6]);
                    protocolsQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.orderBy)("createdAt", "desc"), (0, firestore_1.limit)(250));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(protocolsQ)];
                case 4:
                    protocolsSnap = _a.sent();
                    protocolHistories_1 = [];
                    protocolsSnap.docs.forEach(function (docSnap) {
                        var _a, _b, _c, _d;
                        var p = docSnap.data();
                        if (!p.items || !Array.isArray(p.items))
                            return;
                        var matchingItem = p.items.find(function (it) { return isMatchingProtocolItem(item, it); });
                        if (matchingItem) {
                            var qty = Number((_d = (_c = (_b = (_a = matchingItem.quantity) !== null && _a !== void 0 ? _a : matchingItem.receivedQty) !== null && _b !== void 0 ? _b : matchingItem.declaredQty) !== null && _c !== void 0 ? _c : item.availableQuantity) !== null && _d !== void 0 ? _d : 1);
                            var unit = matchingItem.unit || item.unit || "szt.";
                            var docDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "");
                            var pId_1 = p.protocolId || docSnap.id;
                            var isIssue = p.type === "WYDANIE";
                            var site = isIssue ? (p.destinationName || "Budowa") : (p.sourceName || "Magazyn");
                            var alreadyInRaw = rawHistory_1.some(function (h) {
                                return (h.protocolId && h.protocolId === pId_1) ||
                                    (h.description && h.description.includes(pId_1));
                            });
                            if (!alreadyInRaw) {
                                protocolHistories_1.push({
                                    date: p.createdAt || new Date().toISOString(),
                                    documentDate: docDate,
                                    type: p.documentSource === "PAPER" ? (isIssue ? "WYDANIE PAPIEROWE" : "ZWROT PAPIEROWY") : (isIssue ? "WYDANIE" : "ZWROT Z BUDOWY"),
                                    siteName: site,
                                    quantity: qty,
                                    unit: unit,
                                    protocolId: pId_1,
                                    residualNotes: p.residualNotes || matchingItem.warehouseNotes || "",
                                    description: isIssue
                                        ? "Wydano ".concat(qty, " ").concat(unit, " na budow\u0119: ").concat(site, ". Protok\u00F3\u0142: ").concat(pId_1, ".").concat(matchingItem.warehouseNotes ? ' Uwagi: ' + matchingItem.warehouseNotes : '')
                                        : "Zwr\u00F3cono ".concat(qty, " ").concat(unit, " z budowy: ").concat(site, ". Protok\u00F3\u0142: ").concat(pId_1, ".").concat(matchingItem.warehouseNotes ? ' Uwagi: ' + matchingItem.warehouseNotes : ''),
                                    status: matchingItem.finalStatus || "sprawne",
                                    user: p.acceptedByName || p.createdByName || "Magazynier"
                                });
                            }
                        }
                    });
                    rawHistory_1 = __spreadArray(__spreadArray([], rawHistory_1, true), protocolHistories_1, true);
                    return [3 /*break*/, 6];
                case 5:
                    protErr_1 = _a.sent();
                    console.error("Błąd doładowywania historii z protokołów:", protErr_1);
                    return [3 /*break*/, 6];
                case 6:
                    sortedHistory = rawHistory_1.sort(function (a, b) {
                        var dateA = new Date(a.documentDate || a.date).getTime();
                        var dateB = new Date(b.documentDate || b.date).getTime();
                        return dateB - dateA;
                    });
                    setItemHistory(sortedHistory);
                    claimsQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "claims"), (0, firestore_1.where)("inventoryId", "==", item.id), (0, firestore_1.orderBy)("createdAt", "desc"), (0, firestore_1.limit)(1));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(claimsQ)];
                case 7:
                    claimsSnap = _a.sent();
                    if (!claimsSnap.empty) {
                        latestClaim = claimsSnap.docs[0].data();
                        setHasOpenClaim(latestClaim.status);
                    }
                    return [3 /*break*/, 10];
                case 8:
                    e_2 = _a.sent();
                    setItemHistory([]);
                    console.error("Błąd podczas otwierania karty urządzenia:", e_2);
                    return [3 /*break*/, 10];
                case 9:
                    setItemHistoryLoading(false);
                    return [7 /*endfinally*/];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    // =========================================================================
    // MODUŁ: SZCZEGÓŁOWA HISTORIA DLA SPRZĘTU BULK
    // =========================================================================
    var openDetailedHistoryModal = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var currentSites_1, sitesSnap, dict_1, err_5, protocolsQ, protocolsSnap, matchedProtocols_1, cleanName, cleanCode, itemId, e_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setDetailedHistoryItem(item);
                    setIsDetailedHistoryModalOpen(true);
                    setDetailedLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, 8, 9]);
                    currentSites_1 = sitesDictionary;
                    if (!(Object.keys(currentSites_1).length === 0)) return [3 /*break*/, 5];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                case 3:
                    sitesSnap = _a.sent();
                    dict_1 = {};
                    sitesSnap.docs.forEach(function (d) {
                        var data = d.data();
                        dict_1[d.id] = data.name || data.siteName || d.id;
                    });
                    currentSites_1 = dict_1;
                    setSitesDictionary(dict_1);
                    return [3 /*break*/, 5];
                case 4:
                    err_5 = _a.sent();
                    console.warn("Błąd pobierania listy budów:", err_5);
                    return [3 /*break*/, 5];
                case 5:
                    protocolsQ = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.orderBy)("createdAt", "desc"), (0, firestore_1.limit)(500));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(protocolsQ)];
                case 6:
                    protocolsSnap = _a.sent();
                    matchedProtocols_1 = [];
                    cleanName = (item.name || "").trim().toLowerCase();
                    cleanCode = (item.inventoryNumber || "").trim().toLowerCase();
                    itemId = item.id;
                    protocolsSnap.docs.forEach(function (docSnap) {
                        var _a, _b, _c;
                        var p = docSnap.data();
                        if (!p.items || !Array.isArray(p.items))
                            return;
                        var matchedItem = p.items.find(function (it) { return isMatchingProtocolItem(item, it); });
                        if (matchedItem) {
                            var isIssue = p.type === "WYDANIE";
                            var isReturn = p.type === "ZWROT";
                            var resolvedSite = isIssue
                                ? (p.destinationName || currentSites_1[p.destinationId] || p.destinationId || "Nieznana budowa")
                                : (p.sourceName || currentSites_1[p.sourceId] || p.sourceId || "Nieznana budowa");
                            var qty = Number((_c = (_b = (_a = matchedItem.quantity) !== null && _a !== void 0 ? _a : matchedItem.receivedQty) !== null && _b !== void 0 ? _b : matchedItem.declaredQty) !== null && _c !== void 0 ? _c : 1);
                            var docDate = p.documentDate || (p.createdAt ? p.createdAt.split("T")[0] : "");
                            var pId = p.protocolId || docSnap.id;
                            matchedProtocols_1.push({
                                id: docSnap.id,
                                protocolId: pId,
                                type: p.type || (isReturn ? "ZWROT" : "WYDANIE"),
                                documentDate: docDate,
                                createdAt: p.createdAt || "",
                                siteName: resolvedSite,
                                siteId: isIssue ? p.destinationId : p.sourceId,
                                quantity: qty,
                                unit: matchedItem.unit || item.unit || "szt.",
                                status: matchedItem.finalStatus || matchedItem.status || p.status || "ZAAKCEPTOWANY",
                                user: p.acceptedByName || p.createdByName || "Magazynier",
                                notes: matchedItem.warehouseNotes || p.residualNotes || p.notes || "",
                                documentSource: p.documentSource || (p.isPaper ? "PAPER" : "APP")
                            });
                        }
                    });
                    matchedProtocols_1.sort(function (a, b) {
                        var dateA = new Date(a.documentDate || a.createdAt || "").getTime();
                        var dateB = new Date(b.documentDate || b.createdAt || "").getTime();
                        return dateB - dateA;
                    });
                    setDetailedProtocols(matchedProtocols_1);
                    return [3 /*break*/, 9];
                case 7:
                    e_3 = _a.sent();
                    console.error("Błąd podczas pobierania historii protokołów:", e_3);
                    return [3 /*break*/, 9];
                case 8:
                    setDetailedLoading(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    // =========================================================================
    // MODUŁ: KOREKTA STANU DLA SPRZĘTU BULK
    // =========================================================================
    var handleAdjustSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var qtyNum, error_6;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!adjustItem || !adjustQty || Number(adjustQty) <= 0)
                        return [2 /*return*/];
                    setIsAdjustSubmitting(true);
                    qtyNum = Number(adjustQty);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, itemDoc, data, newAvailable, newTotal, allocations, sumAllocations, historyRef, desc;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        itemRef = (0, firestore_1.doc)(config_1.db, "inventory", adjustItem.id);
                                        return [4 /*yield*/, transaction.get(itemRef)];
                                    case 1:
                                        itemDoc = _a.sent();
                                        if (!itemDoc.exists())
                                            throw "Przedmiot nie istnieje w bazie!";
                                        data = itemDoc.data();
                                        newAvailable = data.availableQuantity;
                                        newTotal = data.totalQuantity;
                                        if (adjustType === "PATH_A") {
                                            if (pathAAction === "ADD") {
                                                newAvailable += qtyNum;
                                                newTotal += qtyNum;
                                            }
                                            else {
                                                newAvailable -= qtyNum;
                                                newTotal -= qtyNum;
                                                if (newAvailable < 0 && data.subType !== "MANUAL") {
                                                    throw "\u26A0\uFE0F B\u0142\u0105d: Nie mo\u017Cesz odj\u0105\u0107 ".concat(qtyNum, " szt., poniewa\u017C na magazynie dost\u0119pnych jest obecnie tylko ").concat(data.availableQuantity, " szt.!");
                                                }
                                                if (newTotal < 0)
                                                    newTotal = 0;
                                            }
                                        }
                                        else {
                                            allocations = data.allocations || {};
                                            sumAllocations = Object.values(allocations).reduce(function (sum, val) { return sum + (val || 0); }, 0);
                                            newAvailable = qtyNum;
                                            newTotal = qtyNum + sumAllocations;
                                        }
                                        transaction.update(itemRef, {
                                            availableQuantity: newAvailable,
                                            totalQuantity: newTotal
                                        });
                                        historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(adjustItem.id, "/history")));
                                        desc = adjustType === "PATH_A"
                                            ? "".concat(pathAAction === "ADD" ? "Dostawa / Dopisanie" : "Likwidacja / Odpisanie", " ilo\u015Bci o: ").concat(qtyNum, " szt. Stan po korekcie: ").concat(newAvailable, " (Dost\u0119pne) / ").concat(newTotal, " (Suma)")
                                            : "Inwentaryzacja z natury. Ustawiono fizyczny stan magazynu na: ".concat(qtyNum, " szt. Stan po korekcie: ").concat(newAvailable, " (Dost\u0119pne) / ").concat(newTotal, " (Suma) [Wszystkie budowy: ").concat(newTotal - newAvailable, " szt.]");
                                        transaction.set(historyRef, {
                                            date: new Date().toISOString(),
                                            type: "KOREKTA",
                                            description: desc,
                                            status: data.status,
                                            user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                        });
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Stan magazynowy został pomyślnie skorygowany!");
                    setIsAdjustModalOpen(false);
                    setAdjustItem(null);
                    setAdjustQty("");
                    fetchItems();
                    return [3 /*break*/, 5];
                case 3:
                    error_6 = _a.sent();
                    alert(error_6.message || error_6);
                    return [3 /*break*/, 5];
                case 4:
                    setIsAdjustSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // =========================================================================
    // FUNKCJE DO KARTY URZĄDZENIA: SERWIS
    // =========================================================================
    var openServiceModal = function () {
        if (!selectedItem)
            return;
        setServiceData({
            newStatus: selectedItem.status || "sprawne",
            description: "",
            cost: "",
            date: new Date().toISOString().split("T")[0]
        });
        setIsServiceModalOpen(true);
    };
    var openClaimInvestigation = function () {
        if (!selectedItem)
            return;
        setInvestigationData({
            inventoryId: selectedItem.id,
            inventoryName: selectedItem.name,
            inventoryNumber: selectedItem.inventoryNumber,
            siteName: selectedItem.currentLocation || "Zgłoszenie z katalogu magazynu",
            warehouseNotes: selectedItem.additionalInfo || "",
            declaredStatus: selectedItem.status,
        });
    };
    var handleServiceSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var updatedItem, error_7;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedItem)
                        return [2 /*return*/];
                    setIsServiceSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, historyRef, desc, entryDateIso;
                            return __generator(this, function (_a) {
                                itemRef = (0, firestore_1.doc)(config_1.db, "inventory", selectedItem.id);
                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(selectedItem.id, "/history")));
                                transaction.update(itemRef, { status: serviceData.newStatus.toLowerCase() });
                                desc = serviceData.description.trim() || "Zmiana statusu / Wpis serwisowy";
                                if (serviceData.cost.trim()) {
                                    desc += " | Koszt naprawy: ".concat(serviceData.cost, " PLN");
                                }
                                entryDateIso = serviceData.date ? new Date("".concat(serviceData.date, "T12:00:00")).toISOString() : new Date().toISOString();
                                transaction.set(historyRef, {
                                    date: entryDateIso,
                                    documentDate: serviceData.date || entryDateIso.split("T")[0],
                                    type: "SERWIS",
                                    description: desc,
                                    status: serviceData.newStatus.toLowerCase(),
                                    user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("Wpis serwisowy został dodany!");
                    updatedItem = __assign(__assign({}, selectedItem), { status: serviceData.newStatus.toLowerCase() });
                    setSelectedItem(updatedItem);
                    setIsServiceModalOpen(false);
                    fetchItems();
                    openItemCard(updatedItem);
                    return [3 /*break*/, 5];
                case 3:
                    error_7 = _a.sent();
                    alert("Błąd: " + error_7);
                    return [3 /*break*/, 5];
                case 4:
                    setIsServiceSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleAssignNumber = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var isTaken, error_8;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedItem || !newInvNumber.trim())
                        return [2 /*return*/];
                    isTaken = items.some(function (i) { return i.inventoryNumber.toLowerCase() === newInvNumber.trim().toLowerCase() && i.id !== selectedItem.id; });
                    if (isTaken)
                        return [2 /*return*/, alert("⚠️ Ten numer magazynowy jest już zajęty przez inny sprzęt!")];
                    setIsUploading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.runTransaction)(config_1.db, function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                            var itemRef, historyRef;
                            return __generator(this, function (_a) {
                                itemRef = (0, firestore_1.doc)(config_1.db, "inventory", selectedItem.id);
                                historyRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory/".concat(selectedItem.id, "/history")));
                                transaction.update(itemRef, {
                                    inventoryNumber: newInvNumber.trim(),
                                    status: "sprawne"
                                });
                                transaction.set(historyRef, {
                                    date: new Date().toISOString(),
                                    type: "NADAJ_KOD",
                                    description: "Nadano w\u0142a\u015Bciwy numer magazynowy urz\u0105dzenia: ".concat(newInvNumber.trim(), ". Stan zmieniony na: sprawne."),
                                    status: "sprawne",
                                    user: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)
                                });
                                return [2 /*return*/];
                            });
                        }); })];
                case 2:
                    _a.sent();
                    alert("✅ Nadano właściwy numer magazynowy!");
                    setIsAssignNumberOpen(false);
                    setSelectedItem(null);
                    fetchItems();
                    return [3 /*break*/, 5];
                case 3:
                    error_8 = _a.sent();
                    alert("Błąd: " + error_8.message);
                    return [3 /*break*/, 5];
                case 4:
                    setIsUploading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // =========================================================================
    // ASYSTENT NUMERÓW (DYNAMICZNA ANALIZA I WYKRYWANIE PRZEDZIAŁÓW)
    // =========================================================================
    var getFreeNumberSuggestions = function () {
        var occupiedNumbers = items
            .map(function (i) { return parseInt(i.inventoryNumber, 10); })
            .filter(function (n) { return !isNaN(n); })
            .sort(function (a, b) { return a - b; });
        var activeCenturies = new Set();
        activeCenturies.add(0); // Domyślna główna pula (1+)
        occupiedNumbers.forEach(function (num) {
            var century = Math.floor(num / 100) * 100;
            activeCenturies.add(century);
        });
        var suggestions = [];
        Array.from(activeCenturies).sort(function (a, b) { return a - b; }).forEach(function (century) {
            var nextFree = century === 0 ? 1 : century;
            while (occupiedNumbers.includes(nextFree)) {
                nextFree++;
            }
            var label = "";
            if (century === 0) {
                label = "Ciąg główny (1-399)";
            }
            else {
                label = "Zakres ".concat(century, "+");
            }
            suggestions.push({ rangeLabel: label, nextFreeNum: nextFree });
        });
        return suggestions;
    };
    // LOGIKA FILTROWANIA I SORTOWANIA TABELI
    var handleSort = function (field) {
        if (sortField === field) {
            setSortOrder(function (prev) { return prev === "asc" ? "desc" : "asc"; });
        }
        else {
            setSortField(field);
            setSortOrder("asc");
        }
    };
    var filteredItems = items.filter(function (item) {
        // Filtrowanie pod kątem 4 oddzielnych zakładek:
        if (activeTab === "UNIQUE") {
            if (item.type !== "UNIQUE")
                return false;
            // Sprzęt ochrony osobistej BHP trafia do zakładki BHP, natomiast narzędzia i maszyny (nawet z przeglądem) pozostają w NARZĘDZIA!
            var cat = (item.category || "").toUpperCase();
            var isBhpPersonal = cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP");
            if (isBhpPersonal)
                return false;
        }
        else if (activeTab === "BULK") {
            // Zakładka Rusztowania: Tylko BULK, które nie są manualnymi ubytkami ani zaległym osprzętem
            if (item.type !== "BULK" || item.subType === "MANUAL" || item.category === "Zaległości osprzętu")
                return false;
        }
        else if (activeTab === "OTHER") {
            // Zakładka Drobnica: Wszystkie BULK będące wpisami ręcznymi, zaległym osprzętem lub pozostałościami budowlanymi
            // "Resztka budowlana" = ma flagę isResidual LUB kategorię Pozostałości budowlane LUB inventoryNumber RESZTKI
            // WAŻNE: osprzęt (Zaległości osprzętu) NIE jest resztką, nawet jeśli ma isResidual: true przez edycję
            var isOsprzet = item.category === "Zaległości osprzętu" ||
                item.inventoryNumber === "OSPRZĘT" ||
                (item.name && item.name.startsWith("[Zaległy osprzęt]"));
            var isResidualItem = !isOsprzet && (item.isResidual === true ||
                item.category === "Pozostałości budowlane" ||
                item.inventoryNumber === "RESZTKI" ||
                categoriesList.some(function (c) { return c.name === item.category; }));
            var isLoose = isOsprzet || isResidualItem || item.subType === "MANUAL";
            if (item.type !== "BULK" || !isLoose)
                return false;
            // UKRYWANIE ROZLICZONEGO ZALEGŁEGO OSPRZĘTU (brak długu na budowach):
            if (isOsprzet) {
                var totalAllocated = Object.values(item.allocations || {}).reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
                if (totalAllocated <= 0)
                    return false;
            }
            // UKRYWANIE JEDNORAZOWYCH WPISÓW RĘCZNYCH, KTÓRE JUŻ WRÓCIŁY Z BUDOWY (nie dotyczy trwałych pozostałości):
            if (!isResidualItem && !isOsprzet && item.isTemporary && Object.values(item.allocations || {}).reduce(function (a, b) { return a + (Number(b) || 0); }, 0) <= 0) {
                return false;
            }
            // Podfiltr Drobnicy (Wszystko / Resztki / Osprzęt)
            if (drobnicaFilter === "RESIDUALS" && !isResidualItem)
                return false;
            if (drobnicaFilter === "OTHER" && !isOsprzet)
                return false;
        }
        else if (activeTab === "BHP") {
            var cat = (item.category || "").toUpperCase();
            var hasBhpCategory = cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP");
            var hasInspection = !!item.requiresInspection;
            // Pokazujemy sprzęt BHP LUB dowolny inny sprzęt (maszyny, narzędzia) z wymogiem przeglądu
            if (!hasBhpCategory && !hasInspection)
                return false;
            var today = new Date();
            today.setHours(0, 0, 0, 0);
            var todayStr = new Date().toISOString().split("T")[0];
            if (bhpSubFilter === "BHP_ONLY" && !hasBhpCategory)
                return false;
            if (bhpSubFilter === "TOOLS_ONLY" && hasBhpCategory)
                return false;
            if (bhpSubFilter === "OVERDUE") {
                if (!item.nextInspectionDate)
                    return false;
                if (item.nextInspectionDate >= todayStr)
                    return false;
            }
            if (bhpSubFilter === "DUE_30") {
                if (!item.nextInspectionDate)
                    return false;
                var parts = item.nextInspectionDate.split("-");
                var nextDate = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date(item.nextInspectionDate);
                nextDate.setHours(0, 0, 0, 0);
                var diffDays = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
                if (diffDays < 0 || diffDays > 30)
                    return false;
            }
        }
        var matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) || item.inventoryNumber.toLowerCase().includes(searchTerm.toLowerCase());
        var matchesLoc = locFilter === "ALL" || item.currentLocation === locFilter;
        var matchesStatus = true;
        if (statusFilter === "ALL") {
            matchesStatus = true;
        }
        else if (statusFilter === "INSPECTION_REQUIRED") {
            matchesStatus = !!item.requiresInspection;
        }
        else if (statusFilter === "INSPECTION_OVERDUE") {
            if (!item.requiresInspection || !item.nextInspectionDate)
                return false;
            var todayStr = new Date().toISOString().split("T")[0];
            matchesStatus = item.nextInspectionDate < todayStr;
        }
        else if (statusFilter === "INSPECTION_DUE_30") {
            if (!item.requiresInspection || !item.nextInspectionDate)
                return false;
            var today = new Date();
            today.setHours(0, 0, 0, 0);
            var parts = item.nextInspectionDate.split("-");
            var nextDate = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date(item.nextInspectionDate);
            nextDate.setHours(0, 0, 0, 0);
            var diffDays = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
            matchesStatus = diffDays >= 0 && diffDays <= 30;
        }
        else {
            matchesStatus = item.status === statusFilter;
        }
        return matchesSearch && matchesLoc && matchesStatus;
    });
    var sortedFilteredItems = __spreadArray([], filteredItems, true).sort(function (a, b) {
        var _a, _b;
        var valA = (_a = a[sortField]) !== null && _a !== void 0 ? _a : "";
        var valB = (_b = b[sortField]) !== null && _b !== void 0 ? _b : "";
        if (sortField === "inventoryNumber") {
            var numA = parseInt(a.inventoryNumber, 10);
            var numB = parseInt(b.inventoryNumber, 10);
            var isNumA = !isNaN(numA);
            var isNumB = !isNaN(numB);
            if (isNumA && isNumB) {
                return sortOrder === "asc" ? numA - numB : numB - numA;
            }
            if (isNumA)
                return sortOrder === "asc" ? -1 : 1;
            if (isNumB)
                return sortOrder === "asc" ? 1 : -1;
        }
        if (typeof valA === "string")
            valA = valA.toLowerCase();
        if (typeof valB === "string")
            valB = valB.toLowerCase();
        if (valA < valB)
            return sortOrder === "asc" ? -1 : 1;
        if (valA > valB)
            return sortOrder === "asc" ? 1 : -1;
        return 0;
    });
    var uniqueLocations = Array.from(new Set(items.filter(function (i) { return activeTab === "UNIQUE" ? i.type === "UNIQUE" : i.type === "BULK"; }).map(function (i) { return i.currentLocation; }))).sort();
    var mainSystems = items.filter(function (i) { return i.type === "BULK" && i.subType === "MAIN_CAT"; });
    // Dynamiczne pobieranie unikalnych słowników kategorii i podkategorii do comboboxów
    var existingCategories = Array.from(new Set(items.map(function (i) { return i.category; }).filter(Boolean))).sort();
    var existingSubcategories = Array.from(new Set(items.map(function (i) { return i.subcategory; }).filter(Boolean))).sort();
    // 1. Renderowanie rusztowań (Systemów i elementów systemowych)
    var renderBulkGroups = function () {
        var allMainCats = items.filter(function (i) { return i.type === "BULK" && i.subType === "MAIN_CAT"; });
        var allSubItems = items.filter(function (i) { return i.type === "BULK" && i.subType !== "MAIN_CAT" && i.subType !== "MANUAL" && i.category !== "Zaległości osprzętu"; });
        var matchesFilter = function (item) {
            var matchesSearch = !searchTerm.trim() ||
                item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (item.inventoryNumber || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (item.category && item.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
                (item.subcategory && item.subcategory.toLowerCase().includes(searchTerm.toLowerCase()));
            var matchesLoc = locFilter === "ALL" || item.currentLocation === locFilter;
            var matchesStatus = statusFilter === "ALL" || item.status === statusFilter;
            return matchesSearch && matchesLoc && matchesStatus;
        };
        // Pokazujemy te systemy (MAIN_CAT), które same pasują LUB których pod-elementy pasują do szukania/filtrów
        var visibleMainCats = allMainCats.filter(function (main) {
            var mainMatches = matchesFilter(main);
            var hasMatchingSub = allSubItems.some(function (sub) { return sub.mainCategoryId === main.id && matchesFilter(sub); });
            return mainMatches || hasMatchingSub;
        });
        // Znajdź podkategorie bez przypisanego systemu (lub o nieistniejącym systemie)
        var orphanSubItems = allSubItems.filter(function (sub) {
            return matchesFilter(sub) && (!sub.mainCategoryId || !allMainCats.some(function (m) { return m.id === sub.mainCategoryId; }));
        });
        if (visibleMainCats.length === 0 && orphanSubItems.length === 0) {
            return (<div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
                    <p className="text-lg font-bold">Brak elementów rusztowań spełniających kryteria wyszukiwania.</p>
                    <p className="text-xs text-slate-400 mt-1">Spróbuj zmienić szukaną frazę ({searchTerm}) lub wyczyścić filtry.</p>
                </div>);
        }
        return (<div className="space-y-6 animate-fade-in">
                {visibleMainCats.map(function (main) {
                var mainMatches = matchesFilter(main);
                var matchingSubs = allSubItems.filter(function (sub) {
                    if (sub.mainCategoryId !== main.id)
                        return false;
                    if (!searchTerm.trim() && locFilter === "ALL" && statusFilter === "ALL")
                        return true;
                    return matchesFilter(sub) || mainMatches;
                });
                return (<div key={main.id} className="border rounded-2xl overflow-hidden shadow-sm bg-white border-slate-200">
                            <div className="bg-slate-800 text-white p-4 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <img src={main.imageUrl || 'https://via.placeholder.com/50'} className="w-12 h-12 object-cover rounded-lg border border-slate-600" alt="kat"/>
                                    <div>
                                        <h2 className="text-lg font-black uppercase tracking-tight">{main.name}</h2>
                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">System / Kod: {main.inventoryNumber}</p>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={function () { setEditingItem(main); setFormData(__assign({}, main)); setIsFormOpen(true); }} className="text-xs bg-slate-700 text-white px-3 py-1 rounded hover:bg-slate-600 transition font-bold">Edytuj System</button>
                                    <button onClick={function () { return handleDelete(main); }} className="text-xs bg-red-900 text-red-100 px-3 py-1 rounded hover:bg-red-800 transition font-bold">Usuń System</button>
                                </div>
                            </div>
                            <table className="w-full text-left">
                                <thead className="bg-slate-50 border-b text-[10px] uppercase font-black text-slate-400">
                                    <tr><th className="p-4 w-20">Zdjęcie</th><th className="p-4">Element / Podkategoria</th><th className="p-4 text-center">Kod</th><th className="p-4 text-center">Magazyn / Razem</th><th className="p-4 text-right">Akcje</th></tr>
                                </thead>
                                <tbody className="text-sm">
                                    {matchingSubs.length > 0 ? (matchingSubs.map(function (sub) { return (<tr key={sub.id} className="border-b last:border-0 hover:bg-slate-50 transition">
                                                <td className="p-3"><img src={sub.imageUrl || 'https://via.placeholder.com/40'} className="w-12 h-12 object-cover rounded border" alt="item"/></td>
                                                <td className="p-4 cursor-pointer" onClick={function () { return openItemCard(sub); }}>
                                                    <p className="font-bold text-slate-700">{sub.name}</p>
                                                    <p className="text-[10px] text-slate-400">{sub.category} / {sub.subcategory}</p>
                                                </td>
                                                <td className="p-4 text-center font-mono text-xs text-blue-600 font-bold">{sub.inventoryNumber}</td>
                                                <td className="p-4 text-center font-black">{sub.availableQuantity} / {sub.totalQuantity}</td>
                                                <td className="p-4 text-right space-x-3 whitespace-nowrap">
                                                    <button onClick={function () { setAdjustItem(sub); setAdjustType("PATH_A"); setPathAAction("ADD"); setAdjustQty(""); setIsAdjustModalOpen(true); }} className="text-orange-600 hover:underline font-bold text-xs">
                                                        ⚙️ Korekta Stanu
                                                    </button>
                                                    <span className="text-slate-300">|</span>
                                                    <span className="text-slate-300">|</span>
                                                    <button onClick={function () { return openDetailedHistoryModal(sub); }} className="text-indigo-600 hover:underline font-bold text-xs" title="Szczegółowa historia protokołów i stanów">📜 Historia</button>
                                                    <span className="text-slate-300">|</span>
                                                    <button onClick={function () { setEditingItem(sub); setFormData(__assign({}, sub)); setIsFormOpen(true); }} className="text-blue-600 hover:underline font-bold text-xs">Edytuj</button>
                                                    <span className="text-slate-300">|</span>
                                                    <button onClick={function () { return handleDelete(sub); }} className="text-red-400 hover:underline font-bold text-xs">Usuń</button>
                                                </td>
                                            </tr>); })) : (<tr>
                                            <td colSpan={5} className="p-4 text-center text-xs text-slate-400">Brak elementów w tym systemie pasujących do wyszukiwania</td>
                                        </tr>)}
                                </tbody>
                            </table>
                        </div>);
            })}

                {/* Sekcja dla elementów nieprzypisanych do żadnego głównego systemu */}
                {orphanSubItems.length > 0 && (<div className="border rounded-2xl overflow-hidden shadow-sm bg-white border-slate-200">
                        <div className="bg-slate-700 text-white p-4">
                            <h2 className="text-lg font-black uppercase tracking-tight">Inne / Nieprzypisane elementy rusztowań</h2>
                            <p className="text-[10px] text-slate-300 font-bold uppercase tracking-widest">Elementy bez zdefiniowanego systemu nadrzędnego</p>
                        </div>
                        <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b text-[10px] uppercase font-black text-slate-400">
                                <tr><th className="p-4 w-20">Zdjęcie</th><th className="p-4">Element / Podkategoria</th><th className="p-4 text-center">Kod</th><th className="p-4 text-center">Magazyn / Razem</th><th className="p-4 text-right">Akcje</th></tr>
                            </thead>
                            <tbody className="text-sm">
                                {orphanSubItems.map(function (sub) { return (<tr key={sub.id} className="border-b last:border-0 hover:bg-slate-50 transition">
                                        <td className="p-3"><img src={sub.imageUrl || 'https://via.placeholder.com/40'} className="w-12 h-12 object-cover rounded border" alt="item"/></td>
                                        <td className="p-4 cursor-pointer" onClick={function () { return openItemCard(sub); }}>
                                            <p className="font-bold text-slate-700">{sub.name}</p>
                                            <p className="text-[10px] text-slate-400">{sub.category} / {sub.subcategory}</p>
                                        </td>
                                        <td className="p-4 text-center font-mono text-xs text-blue-600 font-bold">{sub.inventoryNumber}</td>
                                        <td className="p-4 text-center font-black">{sub.availableQuantity} / {sub.totalQuantity}</td>
                                        <td className="p-4 text-right space-x-3 whitespace-nowrap">
                                            <button onClick={function () { setAdjustItem(sub); setAdjustType("PATH_A"); setPathAAction("ADD"); setAdjustQty(""); setIsAdjustModalOpen(true); }} className="text-orange-600 hover:underline font-bold text-xs">
                                                ⚙️ Korekta Stanu
                                            </button>
                                            <span className="text-slate-300">|</span>
                                            <button onClick={function () { setEditingItem(sub); setFormData(__assign({}, sub)); setIsFormOpen(true); }} className="text-blue-600 hover:underline font-bold text-xs">Edytuj</button>
                                            <span className="text-slate-300">|</span>
                                            <button onClick={function () { return handleDelete(sub); }} className="text-red-400 hover:underline font-bold text-xs">Usuń</button>
                                        </td>
                                    </tr>); })}
                            </tbody>
                        </table>
                    </div>)}
            </div>);
    };
    // 2. Renderowanie Drobnicy / Osprzętu w widoku Split-View (Strefa JPP + Lista resztek z Drag & Drop i Filtrowaniem)
    var renderOtherItemsGroup = function () {
        var residualItems = sortedFilteredItems;
        // Funkcja pomocnicza: czy item należy do strefy
        var isItemInZone = function (item, zone) {
            if (item.currentLocation && item.currentLocation.toLowerCase() === zone.name.toLowerCase())
                return true;
            var zoneCatIds = new Set(zone.categories || []);
            if (zoneCatIds.has(item.category))
                return true;
            var matchedCat = categoriesList.find(function (c) { return c.name === item.category || c.id === item.category; });
            if (matchedCat && (zoneCatIds.has(matchedCat.id) || zoneCatIds.has(matchedCat.name))) {
                return true;
            }
            return false;
        };
        var isItemUnassigned = function (item) {
            var isResidual = item.category === "Pozostałości budowlane" || item.category === "Pozostalosci budowlane" || item.inventoryNumber === "RESZTKI" || item.isResidual;
            return isResidual && !categoriesList.some(function (c) { return c.name === item.category; });
        };
        var unassignedCount = residualItems.filter(isItemUnassigned).length;
        // Aktywna strefa filtrująca
        var selectedZone = selectedZoneFilterId && selectedZoneFilterId !== "UNASSIGNED"
            ? storageLocations.find(function (l) { return l.id === selectedZoneFilterId; })
            : null;
        // Filtrowanie listy materiałów po klikniętej strefie
        var displayedItems = selectedZoneFilterId === "UNASSIGNED"
            ? residualItems.filter(isItemUnassigned)
            : selectedZone
                ? residualItems.filter(function (item) { return isItemInZone(item, selectedZone); })
                : residualItems;
        // Obsługa upuszczenia materiału na strefę (Drag & Drop)
        var handleDropOnZone = function (itemId, zone) {
            var item = items.find(function (i) { return i.id === itemId; });
            if (!item)
                return;
            var zoneCats = (zone.categories || [])
                .map(function (catId) { return categoriesList.find(function (c) { return c.id === catId || c.name === catId; }); })
                .filter(Boolean);
            if (zoneCats.length === 0) {
                alert("Strefa \"".concat(zone.name, "\" nie ma przypisanych \u017Cadnych kategorii w regu\u0142ach magazynu."));
                return;
            }
            if (zoneCats.length === 1) {
                handleQuickCategoryChange(itemId, zoneCats[0].name, zone.name);
            }
            else {
                setDropPickerData({
                    itemId: itemId,
                    itemName: item.name,
                    zone: zone,
                    categories: zoneCats
                });
            }
        };
        return (<div className="border rounded-2xl overflow-hidden shadow-sm bg-white border-orange-200 animate-fade-in relative">
                {/* POPUP / MODAL WYBORU KATEGORII PO UPUSZCZENIU NA STREFĘ Z WIELOMA KATEGORIAMI */}
                {dropPickerData && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
                        <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
                            <div className="flex items-center justify-between border-b pb-3">
                                <div className="flex items-center gap-2.5">
                                    <span className="text-2xl">📍</span>
                                    <div>
                                        <h3 className="font-black text-slate-800 text-sm uppercase tracking-tight">Wybierz kategorię</h3>
                                        <p className="text-[10px] text-slate-400 font-bold">Strefa: {dropPickerData.zone.name}</p>
                                    </div>
                                </div>
                                <button onClick={function () { return setDropPickerData(null); }} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold flex items-center justify-center transition">
                                    ✕
                                </button>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 mb-1">Przeciągnięty materiał:</p>
                                <p className="text-sm font-black text-slate-900 bg-slate-50 p-2.5 rounded-xl border border-slate-200">{dropPickerData.itemName}</p>
                            </div>
                            <div className="space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Do której kategorii przypisać?</p>
                                {dropPickerData.categories.map(function (cat) {
                    var _a;
                    return (<button key={cat.id || cat.name} onClick={function () {
                            handleQuickCategoryChange(dropPickerData.itemId, cat.name, dropPickerData.zone.name);
                            setDropPickerData(null);
                        }} className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50/70 transition flex items-center gap-3 font-bold text-xs text-slate-800 hover:text-amber-950 group">
                                        <span className="text-xl group-hover:scale-110 transition">{cat.icon || "📦"}</span>
                                        <div className="flex-1">
                                            <div className="font-black text-slate-800 group-hover:text-amber-900">{cat.name}</div>
                                            <div className="text-[10px] text-slate-400 font-normal">{cat.description || "".concat(((_a = cat.subcategories) === null || _a === void 0 ? void 0 : _a.length) || 0, " podkategorii")}</div>
                                        </div>
                                        <span className="text-xs text-amber-600 opacity-0 group-hover:opacity-100 font-black">Wybierz ➔</span>
                                    </button>);
                })}
                            </div>
                            <button onClick={function () { return setDropPickerData(null); }} className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition">
                                Anuluj
                            </button>
                        </div>
                    </div>)}

                {/* NAGŁÓWEK */}
                <div className="bg-orange-600 text-white p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <span className="text-2xl">📦</span>
                        <div>
                            <h2 className="text-lg font-black uppercase tracking-tight">Drobnica, Osprzęt i Materiały</h2>
                            <p className="text-[10px] text-orange-200 font-bold uppercase tracking-widest">
                                Widok Split-View — kliknij strefę po lewej by przefiltrować lub przeciągnij materiał (Drag & Drop)
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        {unassignedCount > 0 && (<button onClick={function () { return setSelectedZoneFilterId(function (prev) { return prev === "UNASSIGNED" ? null : "UNASSIGNED"; }); }} className={"text-[10px] font-black px-3 py-1.5 rounded-full transition flex items-center gap-1.5 shadow-xs cursor-pointer ".concat(selectedZoneFilterId === "UNASSIGNED"
                    ? "bg-white text-red-700 ring-2 ring-red-300"
                    : "bg-red-500 hover:bg-red-400 text-white animate-pulse")} title="Kliknij, aby przefiltrować listę tylko do pozycji bez kategorii">
                                <span>⚠️</span>
                                <span>{unassignedCount} bez kategorii</span>
                                {selectedZoneFilterId === "UNASSIGNED" && <span className="ml-1 bg-red-100 text-red-800 px-1 rounded-sm text-[9px]">FILTR AKTYWNY</span>}
                            </button>)}
                        <button onClick={handleCleanupReturnedDebts} className="px-3.5 py-2 bg-white/20 hover:bg-white/30 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 border border-white/30 shadow-sm" title="Usuwa z bazy pozycje zaległego osprzętu, które mają już 0 szt. na budowach i zostały w pełni zwrócone">
                            <span>🧹</span> Wyczyść zwrócony osprzęt
                        </button>
                    </div>
                </div>

                {/* PASEK FILTRÓW */}
                <div className="bg-orange-50/80 border-b border-orange-100 p-2.5 px-4 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase text-orange-900 tracking-wider">Filtr:</span>
                        <div className="flex gap-1 bg-white p-1 rounded-xl border border-orange-200 shadow-sm">
                            <button onClick={function () { return setDrobnicaFilter("ALL"); }} className={"px-3 py-1 rounded-lg text-xs font-bold transition ".concat(drobnicaFilter === "ALL" ? "bg-orange-600 text-white shadow-sm" : "text-slate-600 hover:bg-orange-50")}>Wszystko</button>
                            <button onClick={function () { return setDrobnicaFilter("RESIDUALS"); }} className={"px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ".concat(drobnicaFilter === "RESIDUALS" ? "bg-amber-500 text-white shadow-sm" : "text-amber-800 hover:bg-amber-50")}>🧱 Pozostałości</button>
                            <button onClick={function () { return setDrobnicaFilter("OTHER"); }} className={"px-3 py-1 rounded-lg text-xs font-bold transition ".concat(drobnicaFilter === "OTHER" ? "bg-orange-600 text-white shadow-sm" : "text-slate-600 hover:bg-orange-50")}>Osprzęt</button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-500 font-bold bg-white px-2.5 py-1 rounded-lg border border-orange-200">
                            💡 Wskazówka: Złap ikonę <span className="font-black text-slate-800">⠿</span> i upuść na strefę po lewej
                        </span>
                        <a href="/plac" target="_blank" rel="noreferrer" className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm active:scale-95">
                            <span>📱</span> Plac Mobilny
                        </a>
                    </div>
                </div>

                {/* SPLIT-VIEW: 2 kolumny */}
                <div className="flex divide-x divide-slate-200 min-h-[460px]">

                    {/* ===== LEWY PANEL: STREFY JPP (FILTRY & CELE DRAG & DROP) ===== */}
                    <div className="w-80 shrink-0 bg-slate-50 p-3 space-y-2.5 overflow-y-auto max-h-[75vh]">
                        <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-200">
                            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                📍 Strefy Składowania (JPP)
                            </span>
                            {selectedZoneFilterId && (<button onClick={function () { return setSelectedZoneFilterId(null); }} className="text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:underline">
                                    ✕ Wyczyść filtr
                                </button>)}
                        </div>

                        {/* PRZYCISK WSZYSTKIE POZYCJE */}
                        <button onClick={function () { return setSelectedZoneFilterId(null); }} className={"w-full text-left p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-between ".concat(selectedZoneFilterId === null
                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100")}>
                            <span className="flex items-center gap-2">
                                <span>🌐</span> Wszystkie strefy
                            </span>
                            <span className={"text-[10px] font-black px-2 py-0.5 rounded-full ".concat(selectedZoneFilterId === null ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>
                                {residualItems.length}
                            </span>
                        </button>

                        {/* WSKAŹNIK TRYBU DRAG & DROP */}
                        {draggedItem && (<div className="p-2.5 bg-blue-100 border-2 border-dashed border-blue-400 rounded-xl text-center animate-pulse">
                                <p className="text-[11px] font-black text-blue-900">👇 Upuść materiał na strefę lub kategorię</p>
                                <p className="text-[10px] text-blue-700 truncate font-semibold mt-0.5">"{draggedItem.name}"</p>
                            </div>)}

                        {storageLocations.length === 0 ? (<div className="text-xs text-slate-400 italic p-4 text-center bg-white rounded-xl border border-dashed">
                                Brak skonfigurowanych stref.<br />Skonfiguruj je w Reguły AI (Capacity).
                            </div>) : (storageLocations.map(function (loc) {
                var totalCap = Number((loc.totalCapacity || 0).toFixed(2));
                var occupied = Number((loc.currentOccupied || 0).toFixed(2));
                var fillPct = totalCap > 0 ? Math.min(100, Math.round((occupied / totalCap) * 100)) : 0;
                var freeSlots = Math.max(0, Math.round((totalCap - occupied) * 100) / 100);
                var isCritical = fillPct >= (loc.criticalThreshold || 85);
                var isAlertPct = !isCritical && fillPct >= (loc.alertThreshold || 70);
                var barColor = isCritical ? "bg-red-500" : isAlertPct ? "bg-amber-400" : "bg-emerald-500";
                var isSelectedFilter = selectedZoneFilterId === loc.id;
                var isDragOverThisZone = dragOverZoneId === loc.id;
                // Ile pozycji z listy należy obecnie do tej strefy
                var itemsInThisZone = residualItems.filter(function (it) { return isItemInZone(it, loc); });
                var locCategoryDefs = (loc.categories || [])
                    .map(function (catId) { return categoriesList.find(function (c) { return c.id === catId || c.name === catId; }); })
                    .filter(Boolean);
                var assignableCats = splitAssignItem
                    ? (loc.categories || []).map(function (catId) { return categoriesList.find(function (c) { return c.id === catId || c.name === catId; }); }).filter(Boolean)
                    : [];
                var isAssignable = splitAssignItem != null && assignableCats.length > 0;
                return (<div key={loc.id} onDragOver={function (e) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverZoneId !== loc.id) {
                            setDragOverZoneId(loc.id);
                        }
                    }} onDragLeave={function (e) {
                        if (e.currentTarget.contains(e.relatedTarget))
                            return;
                        if (dragOverZoneId === loc.id)
                            setDragOverZoneId(null);
                    }} onDrop={function (e) {
                        e.preventDefault();
                        setDragOverZoneId(null);
                        setDragOverCatId(null);
                        var itemId = e.dataTransfer.getData("text/plain") || (draggedItem === null || draggedItem === void 0 ? void 0 : draggedItem.id);
                        if (itemId) {
                            handleDropOnZone(itemId, loc);
                        }
                        setDraggedItem(null);
                    }} onClick={function () {
                        // Jeśli kliknięto w trybie 'Przypisz' przyciskiem:
                        if (splitAssignItem) {
                            if (isAssignable) {
                                if (assignableCats.length === 1) {
                                    handleQuickCategoryChange(splitAssignItem.id, assignableCats[0].name, loc.name);
                                    setSplitAssignItem(null);
                                }
                                else {
                                    setDropPickerData({
                                        itemId: splitAssignItem.id,
                                        itemName: splitAssignItem.name,
                                        zone: loc,
                                        categories: assignableCats
                                    });
                                    setSplitAssignItem(null);
                                }
                            }
                            return;
                        }
                        // W normalnym trybie: KLIKNIĘCIE FILTRUJE LISTĘ PO PRAWEJ!
                        setSelectedZoneFilterId(function (prev) { return prev === loc.id ? null : loc.id; });
                    }} className={"rounded-2xl border p-3.5 transition-all cursor-pointer relative ".concat(isDragOverThisZone
                        ? "border-blue-500 bg-blue-100/90 ring-4 ring-blue-300 scale-[1.02] shadow-lg"
                        : isSelectedFilter
                            ? "border-blue-600 bg-blue-50/90 ring-2 ring-blue-400 shadow-md"
                            : draggedItem
                                ? "border-dashed border-2 border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/40"
                                : isCritical
                                    ? "border-red-200 bg-white hover:border-red-400"
                                    : isAlertPct
                                        ? "border-amber-200 bg-white hover:border-amber-400"
                                        : "border-slate-200 bg-white hover:border-blue-300", " ").concat(splitAssignItem && !isAssignable ? "opacity-30" : "")} title={splitAssignItem
                        ? "Kliknij, aby przypisa\u0107 \"".concat(splitAssignItem.name, "\" do strefy ").concat(loc.name)
                        : isSelectedFilter
                            ? "Kliknij, aby wyłączyć filtr tej strefy"
                            : "Kliknij, aby pokaza\u0107 tylko materia\u0142y ze strefy ".concat(loc.name)}>
                                        {/* GÓRNY PASEK KARTY STREFY */}
                                        <div className="flex items-center justify-between mb-1.5 gap-1">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="text-xs font-black text-slate-800 truncate">{loc.name}</span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                {isSelectedFilter && (<span className="text-[9px] font-black bg-blue-600 text-white px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                                                        ✓ Filtr
                                                    </span>)}
                                                <span className={"text-[10px] font-black px-1.5 py-0.5 rounded-full ".concat(isCritical ? "bg-red-100 text-red-700" : isAlertPct ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
                                                    {fillPct}%
                                                </span>
                                            </div>
                                        </div>

                                        {/* PASEK ZAPEŁNIENIA JPP */}
                                        <div className="w-full bg-slate-200 rounded-full h-1.5 mb-2">
                                            <div className={"h-1.5 rounded-full transition-all ".concat(barColor)} style={{ width: "".concat(fillPct, "%") }}/>
                                        </div>

                                        {/* POJEMNOŚĆ I LICZNIK ASORTYMENTU */}
                                        <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 mb-2">
                                            <span>Zajęte: {occupied} / {totalCap} JPP</span>
                                            <span className="text-blue-700 font-black bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                                                📦 {itemsInThisZone.length} poz.
                                            </span>
                                        </div>

                                        {/* TAGI KATEGORII STREFY - KAŻDY MOŻE BYĆ SAMODZIELNYM CELEM DROP! */}
                                        {locCategoryDefs.length > 0 && (<div className="flex flex-wrap gap-1 pt-1.5 border-t border-slate-100">
                                                {locCategoryDefs.map(function (cat) { return (<span key={cat.id || cat.name} onDragOver={function (e) {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = "move";
                                setDragOverCatId(cat.id || cat.name);
                            }} onDragLeave={function (e) {
                                e.stopPropagation();
                                setDragOverCatId(null);
                            }} onDrop={function (e) {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOverCatId(null);
                                setDragOverZoneId(null);
                                var dropId = e.dataTransfer.getData("text/plain") || (draggedItem === null || draggedItem === void 0 ? void 0 : draggedItem.id);
                                if (dropId) {
                                    handleQuickCategoryChange(dropId, cat.name, loc.name);
                                }
                                setDraggedItem(null);
                            }} className={"text-[9px] font-bold px-2 py-0.5 rounded-full border transition-all ".concat(dragOverCatId === (cat.id || cat.name)
                                ? "bg-emerald-500 text-white border-emerald-600 scale-110 shadow-md ring-2 ring-emerald-300"
                                : "bg-slate-100 text-slate-700 border-slate-200 hover:border-blue-400")} title={"Przeci\u0105gnij tutaj, aby natychmiast przypisa\u0107 kategori\u0119: \"".concat(cat.name, "\"")}>
                                                        {cat.icon || "📦"} {cat.name}
                                                    </span>); })}
                                            </div>)}
                                    </div>);
            }))}
                    </div>

                    {/* ===== PRAWY PANEL: LISTA MATERIAŁÓW (DRAGGABLE ROWS) ===== */}
                    <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[75vh]">
                        {/* BANNER AKTYWNEGO TRYBU PRZYPISYWANIA */}
                        {splitAssignItem && (<div className="sticky top-0 z-20 bg-blue-600 text-white px-4 py-2.5 flex items-center gap-3 shadow-md">
                                <span className="text-sm font-black">🎯 Przypisujesz:</span>
                                <span className="text-sm font-bold truncate max-w-xs">{splitAssignItem.name}</span>
                                <span className="text-xs text-blue-200 font-bold flex-1">➔ Kliknij strefę po lewej stronie</span>
                                <button onClick={function () { return setSplitAssignItem(null); }} className="text-xs font-black bg-white/20 hover:bg-white/30 px-3 py-1 rounded-lg">✕ Anuluj</button>
                            </div>)}

                        {/* BANNER AKTYWNEGO FILTRU STREFY */}
                        {selectedZone && (<div className="sticky top-0 z-10 bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between shadow-xs">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-amber-900">📍 Przefiltrowano wg strefy:</span>
                                    <span className="text-xs font-black text-amber-950 bg-amber-200 px-2.5 py-0.5 rounded-lg border border-amber-300">
                                        {selectedZone.name}
                                    </span>
                                    <span className="text-xs font-semibold text-amber-800">
                                        (pokazano {displayedItems.length} z {residualItems.length} pozycji)
                                    </span>
                                </div>
                                <button onClick={function () { return setSelectedZoneFilterId(null); }} className="text-xs font-black text-amber-900 hover:text-red-700 bg-white hover:bg-amber-100 px-3 py-1 rounded-lg border border-amber-300 transition">
                                    ✕ Pokaż wszystkie strefy
                                </button>
                            </div>)}

                        {selectedZoneFilterId === "UNASSIGNED" && (<div className="sticky top-0 z-10 bg-red-50 border-b border-red-200 px-4 py-2.5 flex items-center justify-between shadow-xs">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-red-900">⚠️ Pozycje bez przypisanej kategorii:</span>
                                    <span className="text-xs font-black text-red-950 bg-red-200 px-2 py-0.5 rounded-lg">
                                        {displayedItems.length} pozycji
                                    </span>
                                </div>
                                <button onClick={function () { return setSelectedZoneFilterId(null); }} className="text-xs font-black text-red-900 hover:text-red-700 bg-white hover:bg-red-100 px-3 py-1 rounded-lg border border-red-300 transition">
                                    ✕ Pokaż wszystkie
                                </button>
                            </div>)}

                        <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b text-[10px] uppercase font-black text-slate-400 sticky top-0 z-5">
                                <tr>
                                    <th className="p-3 w-8 text-center" title="Uchwyt przeciągania">⠿</th>
                                    <th className="p-3 w-12">Zdj.</th>
                                    <th className="p-3">Nazwa materiału</th>
                                    <th className="p-3 min-w-[170px]">Główna Kategoria</th>
                                    <th className="p-3 min-w-[170px]">Podkategoria</th>
                                    <th className="p-3 text-center">Kod</th>
                                    <th className="p-3 text-center">Stan</th>
                                    <th className="p-3 text-right">Akcje</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm divide-y divide-slate-100">
                                {displayedItems.length === 0 ? (<tr>
                                        <td colSpan={8} className="p-12 text-center text-slate-400 text-sm font-bold">
                                            {selectedZone
                    ? "Brak materia\u0142\u00F3w przypisanych do strefy \"".concat(selectedZone.name, "\".")
                    : selectedZoneFilterId === "UNASSIGNED"
                        ? "Świetnie! Wszystkie pozycje mają już przypisaną kategorię."
                        : "Brak materiałów spełniających kryteria filtru."}
                                        </td>
                                    </tr>) : (displayedItems.map(function (item) {
                var isOsprzet = item.category === "Zaległości osprzętu" || item.inventoryNumber === "OSPRZĘT" || (item.name && item.name.startsWith("[Zaległy osprzęt]"));
                var isResidual = !isOsprzet && (item.isResidual === true || item.category === "Pozostałości budowlane" || item.category === "Pozostalosci budowlane" || item.inventoryNumber === "RESZTKI" || categoriesList.some(function (c) { return c.name === item.category; }));
                var isSaving = savingItemId === item.id;
                var catObj = categoriesList.find(function (c) { return c.name === item.category; });
                var subList = (catObj === null || catObj === void 0 ? void 0 : catObj.subcategories) || [];
                var isUncategorized = isResidual && !categoriesList.some(function (c) { return c.name === item.category; });
                var isBeingAssigned = (splitAssignItem === null || splitAssignItem === void 0 ? void 0 : splitAssignItem.id) === item.id;
                var isBeingDragged = (draggedItem === null || draggedItem === void 0 ? void 0 : draggedItem.id) === item.id;
                return (<tr key={item.id} draggable={true} onDragStart={function (e) {
                        e.dataTransfer.setData("text/plain", item.id);
                        e.dataTransfer.effectAllowed = "move";
                        setDraggedItem(item);
                    }} onDragEnd={function () {
                        setDraggedItem(null);
                        setDragOverZoneId(null);
                        setDragOverCatId(null);
                    }} className={"hover:bg-slate-50 transition cursor-default ".concat(isBeingDragged
                        ? "opacity-30 bg-blue-100"
                        : isBeingAssigned
                            ? "bg-blue-50 outline outline-2 outline-blue-400 outline-offset-[-2px]"
                            : isUncategorized
                                ? "bg-red-50/50 border-l-4 border-l-red-500"
                                : isResidual
                                    ? "bg-amber-50/20"
                                    : "")}>
                                                {/* UCHWYT DRAG & DROP */}
                                                <td className="p-2 text-center">
                                                    <div className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-blue-600 font-black text-base select-none p-1 rounded hover:bg-slate-100 transition" title="Złap i przeciągnij na strefę po lewej stronie">
                                                        ⠿
                                                    </div>
                                                </td>

                                                {/* ZDJĘCIE */}
                                                <td className="p-2">
                                                    <div className="relative group w-10 h-10">
                                                        <img src={item.imageUrl || 'https://via.placeholder.com/40'} className="w-10 h-10 object-cover rounded border" alt="item"/>
                                                        <label title="Szybka zmiana zdjęcia" className="absolute inset-0 bg-black/60 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer rounded transition text-xs font-bold">
                                                            📷
                                                            <input type="file" accept="image/*" className="hidden" onChange={function (e) { return __awaiter(_this, void 0, void 0, function () {
                        var file, url_1, err_6;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    if (!(e.target.files && e.target.files[0])) return [3 /*break*/, 5];
                                    file = e.target.files[0];
                                    _a.label = 1;
                                case 1:
                                    _a.trys.push([1, 4, , 5]);
                                    return [4 /*yield*/, uploadImage(file)];
                                case 2:
                                    url_1 = _a.sent();
                                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", item.id), { imageUrl: url_1, updatedAt: new Date().toISOString() })];
                                case 3:
                                    _a.sent();
                                    setItems(function (prev) { return prev.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { imageUrl: url_1 }) : i; }); });
                                    return [3 /*break*/, 5];
                                case 4:
                                    err_6 = _a.sent();
                                    alert("Błąd wgrywania zdjęcia: " + ((err_6 === null || err_6 === void 0 ? void 0 : err_6.message) || err_6));
                                    return [3 /*break*/, 5];
                                case 5: return [2 /*return*/];
                            }
                        });
                    }); }}/>
                                                        </label>
                                                    </div>
                                                </td>

                                                {/* NAZWA */}
                                                <td className="p-3 cursor-pointer" onClick={function () { return openItemCard(item); }}>
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <p className="font-bold text-slate-700 text-xs">{item.name}</p>
                                                        {isUncategorized && <span className="bg-red-100 text-red-700 border border-red-300 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider animate-pulse">⚠️ bez kat.</span>}
                                                        {isResidual && !isUncategorized && <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-black px-1.5 py-0.5 rounded-full">🧱 Resztki</span>}
                                                    </div>
                                                    <p className="text-[10px] text-slate-400 mt-0.5">{item.category || "Brak kategorii"}</p>
                                                </td>

                                                {/* GŁÓWNA KATEGORIA (INLINE SELECT) */}
                                                <td className="p-2">
                                                    <select value={item.category || ""} disabled={isSaving} onChange={function (e) { return handleQuickCategoryChange(item.id, e.target.value); }} className={"w-full text-xs font-bold p-2 bg-white border rounded-xl outline-none transition cursor-pointer shadow-sm ".concat(item.category && categoriesList.some(function (c) { return c.name === item.category; })
                        ? "border-amber-400 text-amber-900 bg-amber-50/30"
                        : isUncategorized
                            ? "border-red-400 text-red-700 bg-red-50"
                            : "border-slate-300 text-slate-600 hover:border-amber-300", " ").concat(isSaving ? "opacity-50" : "")}>
                                                        <option value="">-- Wybierz kategorię --</option>
                                                        {categoriesList.map(function (cat) { return <option key={cat.id || cat.name} value={cat.name}>{cat.icon || "📦"} {cat.name}</option>; })}
                                                        {item.category && !categoriesList.some(function (c) { return c.name === item.category; }) && <option value={item.category}>{item.category}</option>}
                                                    </select>
                                                </td>

                                                {/* PODKATEGORIA (INLINE SELECT) */}
                                                <td className="p-2">
                                                    <select value={item.subcategory || ""} disabled={isSaving || !item.category} onChange={function (e) { return handleQuickSubcategoryChange(item.id, e.target.value); }} className={"w-full text-xs font-semibold p-2 bg-white border rounded-xl outline-none transition cursor-pointer shadow-sm ".concat(item.subcategory ? "border-emerald-400 text-emerald-900 bg-emerald-50/30" : "border-slate-300 text-slate-500", " disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 ").concat(isSaving ? "opacity-50" : "")}>
                                                        <option value="">-- Podkategoria --</option>
                                                        {subList.map(function (sub) { return <option key={sub} value={sub}>{sub}</option>; })}
                                                        {item.subcategory && !subList.includes(item.subcategory) && <option value={item.subcategory}>{item.subcategory}</option>}
                                                    </select>
                                                </td>

                                                {/* KOD */}
                                                <td className={"p-3 text-center font-mono text-xs font-bold ".concat(isResidual ? "text-amber-700" : "text-orange-600")}>
                                                    <div className="flex items-center justify-center gap-1">
                                                        <span>{item.inventoryNumber}</span>
                                                        {isSaving && <span className="animate-spin text-[10px]">⏳</span>}
                                                    </div>
                                                </td>

                                                {/* STAN */}
                                                <td className="p-3 text-center font-black text-xs whitespace-nowrap">
                                                    {item.availableQuantity} / {item.totalQuantity}<br />
                                                    <span className="text-[10px] text-slate-400 font-bold">{item.unit || "szt."}</span>
                                                </td>

                                                {/* AKCJE */}
                                                <td className="p-3 text-right whitespace-nowrap">
                                                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                        <button onClick={function () {
                        setSplitAssignItem(function (prev) { return (prev === null || prev === void 0 ? void 0 : prev.id) === item.id ? null : item; });
                    }} className={"text-xs font-black px-2 py-1 rounded-lg border transition ".concat(isBeingAssigned ? "bg-blue-600 text-white border-blue-600" : "text-blue-600 border-blue-200 hover:bg-blue-50")} title="Wybierz strefę JPP po lewej stronie, aby przypisać kategorię">
                                                            {isBeingAssigned ? "✕" : "📍 Przypisz"}
                                                        </button>
                                                        <button onClick={function () { setAdjustItem(item); setAdjustType("PATH_A"); setPathAAction("ADD"); setAdjustQty(""); setIsAdjustModalOpen(true); }} className="text-orange-600 hover:underline font-bold text-xs">⚙️</button>
                                                        <span className="text-slate-300">|</span>
                                                        <button onClick={function () { setEditingItem(item); setFormData(__assign({}, item)); setIsFormOpen(true); }} className="text-blue-600 hover:underline font-bold text-xs">Edytuj</button>
                                                        <span className="text-slate-300">|</span>
                                                        <button onClick={function () { return handleDelete(item); }} className="text-red-400 hover:underline font-bold text-xs">Usuń</button>
                                                    </div>
                                                </td>
                                            </tr>);
            }))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>);
    };
    // 3. Renderowanie Rejestru Przeglądów Okresowych (BHP & Maszyny / Sprzęt Techniczny)
    var renderBhpItemsGroup = function () {
        var todayStr = new Date().toISOString().split("T")[0];
        var todayDate = new Date();
        todayDate.setHours(0, 0, 0, 0);
        var allInspectionItems = items.filter(function (i) {
            var cat = (i.category || "").toUpperCase();
            var hasBhpCategory = cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP");
            return hasBhpCategory || !!i.requiresInspection;
        });
        var overdueCount = allInspectionItems.filter(function (i) { return i.nextInspectionDate && i.nextInspectionDate < todayStr; }).length;
        var dueSoonCount = allInspectionItems.filter(function (i) {
            if (!i.nextInspectionDate)
                return false;
            var parts = i.nextInspectionDate.split("-");
            var d = parts.length === 3 ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) : new Date(i.nextInspectionDate);
            d.setHours(0, 0, 0, 0);
            var diff = Math.ceil((d.getTime() - todayDate.getTime()) / (1000 * 3600 * 24));
            return diff >= 0 && diff <= 30;
        }).length;
        var bhpCount = allInspectionItems.filter(function (i) {
            var cat = (i.category || "").toUpperCase();
            return cat.includes("OCHRONA OSOBISTA") || cat.includes("BHP OSOBISTE") || cat.includes("BHP");
        }).length;
        var toolsCount = allInspectionItems.filter(function (i) {
            var cat = (i.category || "").toUpperCase();
            return !cat.includes("OCHRONA OSOBISTA") && !cat.includes("BHP OSOBISTE") && !cat.includes("BHP");
        }).length;
        return (<div className="border rounded-2xl overflow-hidden shadow-sm bg-white border-purple-200 animate-fade-in">
                <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className="text-3xl">🦺</span>
                        <div>
                            <h2 className="text-lg font-black uppercase tracking-tight">Rejestr Przeglądów Okresowych (BHP & Maszyny)</h2>
                            <p className="text-xs text-purple-200 font-medium">Szelki i ochrona osobista BHP, zagęszczarki, agregaty, elektronarzędzia oraz sprzęt z wymogiem serwisu lub gwarancji</p>
                        </div>
                    </div>
                </div>

                {/* Sub-filtry w zakładce Przeglądów */}
                <div className="p-3 bg-purple-50/70 border-b border-purple-200 flex flex-wrap gap-2 items-center text-xs">
                    <span className="text-[10px] font-bold text-purple-900 uppercase tracking-wider mr-1">Filtruj:</span>
                    <button onClick={function () { return setBhpSubFilter("ALL"); }} className={"px-3 py-1.5 rounded-xl font-bold transition ".concat(bhpSubFilter === "ALL" ? "bg-purple-700 text-white shadow-xs" : "bg-white text-purple-900 border border-purple-200 hover:bg-purple-100")}>
                        Wszystkie ({allInspectionItems.length})
                    </button>
                    <button onClick={function () { return setBhpSubFilter("BHP_ONLY"); }} className={"px-3 py-1.5 rounded-xl font-bold transition ".concat(bhpSubFilter === "BHP_ONLY" ? "bg-purple-700 text-white shadow-xs" : "bg-white text-purple-900 border border-purple-200 hover:bg-purple-100")}>
                        🦺 Tylko Ochrona Osobista BHP ({bhpCount})
                    </button>
                    <button onClick={function () { return setBhpSubFilter("TOOLS_ONLY"); }} className={"px-3 py-1.5 rounded-xl font-bold transition ".concat(bhpSubFilter === "TOOLS_ONLY" ? "bg-purple-700 text-white shadow-xs" : "bg-white text-purple-900 border border-purple-200 hover:bg-purple-100")}>
                        🛠️ Maszyny i Sprzęt ({toolsCount})
                    </button>
                    <button onClick={function () { return setBhpSubFilter("OVERDUE"); }} className={"px-3 py-1.5 rounded-xl font-bold transition ".concat(bhpSubFilter === "OVERDUE" ? "bg-red-600 text-white shadow-xs" : "bg-white text-red-700 border border-red-200 hover:bg-red-50")}>
                        🔴 Przeterminowane ({overdueCount})
                    </button>
                    <button onClick={function () { return setBhpSubFilter("DUE_30"); }} className={"px-3 py-1.5 rounded-xl font-bold transition ".concat(bhpSubFilter === "DUE_30" ? "bg-amber-500 text-white shadow-xs" : "bg-white text-amber-800 border border-amber-200 hover:bg-amber-50")}>
                        ⚠️ Do 30 dni ({dueSoonCount})
                    </button>
                </div>

                <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b text-[10px] uppercase font-black text-slate-400">
                        <tr>
                            <th className="p-4 w-16">Zdjęcie</th>
                            <th className="p-4">Nazwa Sprzętu / Kategoria</th>
                            <th className="p-4 text-center">Interwał</th>
                            <th className="p-4 text-center">Ostatni Przegląd</th>
                            <th className="p-4 text-center">Następny Przegląd</th>
                            <th className="p-4 text-center">Status Przeglądu</th>
                            <th className="p-4">Lokalizacja</th>
                            <th className="p-4 text-right">Akcje</th>
                        </tr>
                    </thead>
                    <tbody className="text-sm">
                        {sortedFilteredItems.length === 0 ? (<tr>
                                <td colSpan={8} className="p-10 text-center text-slate-400 text-sm font-bold">
                                    Brak pozycji spełniających kryteria wybranego filtru przeglądów.
                                </td>
                            </tr>) : (sortedFilteredItems.map(function (item) { return (<tr key={item.id} className="border-b last:border-0 hover:bg-slate-50 transition">
                                    <td className="p-3"><img src={item.imageUrl || 'https://via.placeholder.com/40'} className="w-12 h-12 object-cover rounded border" alt="item"/></td>
                                    <td className="p-4 cursor-pointer" onClick={function () { return openItemCard(item); }}>
                                        <p className="font-bold text-slate-800">{item.name}</p>
                                        <p className="text-xs font-mono font-bold text-purple-700">Nr Mag: {item.inventoryNumber || "BRAK"}</p>
                                        <p className="text-[10px] text-slate-400 font-bold uppercase">{item.category} / {item.subcategory}</p>
                                    </td>
                                    <td className="p-4 text-center font-bold text-xs text-slate-600">
                                        <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-mono">
                                            {formatIntervalLabel(item.inspectionIntervalMonths)}
                                        </span>
                                    </td>
                                    <td className="p-4 text-center font-mono text-xs text-slate-600 font-bold">
                                        {item.lastInspectionDate || "Brak wpisu"}
                                    </td>
                                    <td className="p-4 text-center font-mono text-xs font-bold text-slate-800">
                                        {item.nextInspectionDate || "Brak daty"}
                                    </td>
                                    <td className="p-4 text-center">
                                        {getInspectionStatusBadge(item.nextInspectionDate)}
                                    </td>
                                    <td className="p-4">
                                        {item.assignedWorkerName ? (<span className="bg-blue-100 text-blue-900 border border-blue-300 font-bold text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1 w-fit shadow-sm">
                                                👤 Wydano: {item.assignedWorkerName}
                                            </span>) : item.availableQuantity > 0 ? (<span className="bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1 w-fit shadow-sm">
                                                🏠 Na magazynie (PESAM)
                                            </span>) : (<span className="bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1 w-fit shadow-sm">
                                                🏢 {item.currentLocation || "Na budowie"}
                                            </span>)}
                                    </td>
                                    <td className="p-4 text-right space-x-2 whitespace-nowrap">
                                        <button onClick={function () { setSelectedItem(item); setInspectionDate(new Date().toISOString().split("T")[0]); setIsInspectionModalOpen(true); }} className="text-purple-700 hover:bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg font-black text-xs transition">
                                            📋 Przegląd
                                        </button>
                                        <span className="text-slate-300">|</span>
                                        <button onClick={function () { setEditingItem(item); setFormData(__assign({}, item)); setIsCustomInterval(![1, 3, 6, 12, 24, 36].includes(item.inspectionIntervalMonths || 12)); setIsFormOpen(true); }} className="text-blue-600 hover:underline font-bold text-xs">Edytuj</button>
                                        <span className="text-slate-300">|</span>
                                        <button onClick={function () { return handleDelete(item); }} className="text-red-400 hover:underline font-bold text-xs">Usuń</button>
                                    </td>
                                </tr>); }))}
                    </tbody>
                </table>
            </div>);
    };
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto">
            <div className="flex justify-between items-center mb-8 gap-3 flex-wrap">
                <h1 className="text-3xl font-bold text-slate-800 tracking-tighter">Katalog Sprzętu PESAM</h1>
                <div className="flex gap-2 flex-wrap">
                    {canAccessRules && (<button onClick={handleOpenRulesModal} className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 text-white rounded-lg font-bold text-sm shadow hover:from-amber-700 hover:to-orange-700 flex items-center gap-2 transition" title="Zarządzaj wytycznymi Szefa i Magazynu dla resztek i zwrotów">
                            📜 Reguły AI (Rules)
                        </button>)}
                    {/* Przycisk zarządzania kategoriami tylko dla uprawnionych */}
                    <button onClick={function () { setIsCategoryManagerOpen(true); setCmSelectedCat(null); }} className="px-4 py-2 bg-slate-700 text-white rounded-lg font-bold text-sm shadow hover:bg-slate-800 flex items-center gap-2 transition">
                        🗂️ Zarządzaj Kategoriami
                    </button>
                    <button onClick={function () { setEditingItem(null); setFormData(INITIAL_FORM_STATE); setIsFormOpen(true); }} className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold shadow-lg hover:bg-blue-700">
                        + Dodaj Sprzęt
                    </button>
                </div>
            </div>

            {/* CZTERY FILTRY ZAKŁADEK */}
            <div className="flex gap-2 mb-6 bg-slate-100 p-1 rounded-2xl w-fit border shadow-inner flex-wrap">
                <button onClick={function () { return setActiveTab("UNIQUE"); }} className={"px-6 py-3 rounded-xl text-xs font-black transition-all ".concat(activeTab === 'UNIQUE' ? 'bg-white text-blue-600 shadow-xl scale-105' : 'text-slate-500 hover:text-slate-700')}>NARZĘDZIA</button>
                <button onClick={function () { return setActiveTab("BULK"); }} className={"px-6 py-3 rounded-xl text-xs font-black transition-all ".concat(activeTab === 'BULK' ? 'bg-white text-orange-600 shadow-xl scale-105' : 'text-slate-500 hover:text-slate-700')}>RUSZTOWANIA</button>
                <button onClick={function () { return setActiveTab("OTHER"); }} className={"px-6 py-3 rounded-xl text-xs font-black transition-all ".concat(activeTab === 'OTHER' ? 'bg-white text-emerald-600 shadow-xl scale-105' : 'text-slate-500 hover:text-slate-700')}>DROBNICA / OSPRZĘT</button>
                <button onClick={function () { return setActiveTab("BHP"); }} className={"px-6 py-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ".concat(activeTab === 'BHP' ? 'bg-white text-purple-700 shadow-xl scale-105' : 'text-purple-700 hover:text-purple-900')}>
                    <span>🦺</span>
                    <span>BHP & PRZEGLĄDY TECHNICZNE</span>
                    {items.filter(function (i) { return (i.requiresInspection || (i.category || '').toUpperCase().includes('OCHRONA OSOBISTA') || (i.category || '').toUpperCase().includes('BHP')) && i.nextInspectionDate && i.nextInspectionDate < new Date().toISOString().split('T')[0]; }).length > 0 && (<span className="bg-red-600 text-white text-[9px] px-1.5 py-0.5 rounded-full font-black animate-pulse">
                            {items.filter(function (i) { return (i.requiresInspection || (i.category || '').toUpperCase().includes('OCHRONA OSOBISTA') || (i.category || '').toUpperCase().includes('BHP')) && i.nextInspectionDate && i.nextInspectionDate < new Date().toISOString().split('T')[0]; }).length}
                        </span>)}
                </button>
            </div>

            <div className="bg-white p-4 rounded-xl mb-6 shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
                <input type="text" placeholder="Szukaj..." className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" value={searchTerm} onChange={function (e) { return setSearchTerm(e.target.value); }}/>
                <select className="p-2 border rounded-lg bg-white" value={locFilter} onChange={function (e) { return setLocFilter(e.target.value); }}>
                    <option value="ALL">Wszystkie lokalizacje</option>
                    {uniqueLocations.map(function (loc, index) { return (<option key={loc ? String(loc) : "loc-".concat(index)} value={loc || ""}>
                            {loc || "Brak lokalizacji"}
                        </option>); })}
                </select>
                <select className="p-2 border rounded-lg bg-white" value={statusFilter} onChange={function (e) { return setStatusFilter(e.target.value); }}>
                    <option value="ALL">Wszystkie statusy</option>
                    <option value="INSPECTION_REQUIRED">🔧 Wymaga okresowych przeglądów</option>
                    <option value="INSPECTION_OVERDUE">🔴 Przegląd przeterminowany</option>
                    <option value="INSPECTION_DUE_30">⚠️ Przegląd kończy się (do 30 dni)</option>
                    <option value="sprawne">Sprawne</option>
                    <option value="do przeglądu">Do przeglądu</option>
                    <option value="uszkodzone">Uszkodzone</option>
                    <option value="złom">Złom</option>
                </select>
            </div>

            {loading ? <div className="p-20 text-center animate-pulse">Ładowanie bazy danych...</div> : (activeTab === "UNIQUE" ? (<div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-slate-50 border-b text-[10px] uppercase font-black text-slate-400 select-none">
                                <tr>
                                    <th className="p-4">Zdjęcie</th>
                                    <th onClick={function () { return handleSort("name"); }} className="p-4 cursor-pointer hover:bg-slate-100 transition">Nazwa Urządzenia {sortField === "name" ? (sortOrder === "asc" ? "▲" : "▼") : ""}</th>
                                    <th onClick={function () { return handleSort("inventoryNumber"); }} className="p-4 text-center cursor-pointer hover:bg-slate-100 transition">Nr Mag. {sortField === "inventoryNumber" ? (sortOrder === "asc" ? "▲" : "▼") : ""}</th>
                                    <th onClick={function () { return handleSort("status"); }} className="p-4 cursor-pointer hover:bg-slate-100 transition">Status {sortField === "status" ? (sortOrder === "asc" ? "▲" : "▼") : ""}</th>
                                    <th onClick={function () { return handleSort("currentLocation"); }} className="p-4 cursor-pointer hover:bg-slate-100 transition">Lokalizacja {sortField === "currentLocation" ? (sortOrder === "asc" ? "▲" : "▼") : ""}</th>
                                    <th className="p-4 text-center">Stan</th>
                                    <th className="p-4 text-right">Acje</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm">
                                {sortedFilteredItems.map(function (item) {
                var _a;
                var isPendingNumber = item.status === "do nadania numeru" || ((_a = item.inventoryNumber) === null || _a === void 0 ? void 0 : _a.startsWith("DO_NADANIA"));
                return (<tr key={item.id} className={"border-b border-slate-100 transition ".concat(isPendingNumber
                        ? "bg-red-50/70 hover:bg-red-100/80 border-l-4 border-l-red-500"
                        : "hover:bg-slate-50")}>
                                            <td className="p-4"><img src={item.imageUrl || 'https://via.placeholder.com/50'} className="w-12 h-12 object-cover rounded-md border"/></td>
                                            <td className="p-4 cursor-pointer font-bold text-slate-800" onClick={function () { return openItemCard(item); }}>
                                                <div className="flex items-center gap-2">
                                                    {item.name}
                                                    {isPendingNumber && (<span className="bg-red-600 text-white text-[9px] px-2 py-0.5 rounded-full font-black animate-pulse uppercase tracking-wider">
                                                            ⚠️ DO NADANIA
                                                        </span>)}
                                                </div>
                                                <p className="text-[10px] text-slate-400 font-bold uppercase">{item.category} / {item.subcategory}</p>
                                                {item.requiresInspection && (<div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                                        <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1">
                                                            <span>🔧</span> {formatIntervalLabel(item.inspectionIntervalMonths)}:
                                                        </span>
                                                        {getInspectionStatusBadge(item.nextInspectionDate)}
                                                    </div>)}
                                            </td>
                                            <td className={"p-4 text-center font-mono font-bold ".concat(isPendingNumber ? "text-red-600 animate-pulse font-black" : "text-blue-600")}>{item.inventoryNumber}</td>
                                            <td className="p-4">
                                                <span className={"px-2 py-0.5 rounded-full text-[10px] font-black uppercase ".concat(item.status === 'sprawne' ? 'bg-green-100 text-green-700' :
                        item.status === 'uszkodzone' ? 'bg-red-100 text-red-700' :
                            item.status === 'do przeglądu' ? 'bg-yellow-100 text-yellow-800' :
                                item.status === 'do nadania numeru' ? 'bg-red-600 text-white animate-pulse' :
                                    'bg-slate-100 text-slate-700')}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="p-4 text-slate-600">{item.currentLocation}</td>
                                            <td className="p-4 text-center font-bold">{item.availableQuantity} / {item.totalQuantity}</td>
                                            <td className="p-4 text-right space-x-2 whitespace-nowrap">
                                                {item.requiresInspection && (<button onClick={function () { setSelectedItem(item); setInspectionDate(new Date().toISOString().split("T")[0]); setIsInspectionModalOpen(true); }} className="text-purple-700 hover:bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg font-black text-xs transition" title="Zarejestruj wykonanie przeglądu">
                                                        📋 Przegląd
                                                    </button>)}
                                                <button onClick={function () { setEditingItem(item); setFormData(__assign({}, item)); setIsCustomInterval(![1, 3, 6, 12, 24, 36].includes(item.inspectionIntervalMonths || 12)); setIsFormOpen(true); }} className="text-blue-600 hover:underline font-bold text-xs">Edytuj</button>
                                                <span className="text-slate-300">|</span>
                                                <button onClick={function () { return handleDelete(item); }} className="text-red-400 hover:underline font-bold text-xs">Usuń</button>
                                            </td>
                                        </tr>);
            })}
                            </tbody>
                        </table>
                    </div>) : activeTab === "BULK" ? (<div>{renderBulkGroups()}</div>) : activeTab === "OTHER" ? (<div>{renderOtherItemsGroup()}</div>) : (<div>{renderBhpItemsGroup()}</div>))}

            {/* KARTA URZĄDZENIA / POZOSTAŁOŚCI BUDOWLANYCH */}
            {selectedItem && (function () {
            var isResidualCard = selectedItem.category === "Pozostałości budowlane" || selectedItem.inventoryNumber === "RESZTKI" || selectedItem.isResidual;
            if (isResidualCard) {
                // ===== KARTA POZOSTAŁOŚCI BUDOWLANYCH (lekka) =====
                var handleResidualPhotoUpload_1 = function (file) { return __awaiter(_this, void 0, void 0, function () {
                    var storageRef, snapshot, url, e_4;
                    return __generator(this, function (_a) {
                        switch (_a.label) {
                            case 0:
                                setIsResidualPhotoUploading(true);
                                _a.label = 1;
                            case 1:
                                _a.trys.push([1, 5, 6, 7]);
                                storageRef = (0, storage_1.ref)(config_1.storage, "inventory/residuals/".concat(Date.now(), "_").concat(file.name));
                                return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, file)];
                            case 2:
                                snapshot = _a.sent();
                                return [4 /*yield*/, (0, storage_1.getDownloadURL)(snapshot.ref)];
                            case 3:
                                url = _a.sent();
                                return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", selectedItem.id), { imageUrl: url })];
                            case 4:
                                _a.sent();
                                setSelectedItem(__assign(__assign({}, selectedItem), { imageUrl: url }));
                                setResidualPhotoFile(null);
                                alert("✅ Zdjęcie zostało zapisane!");
                                return [3 /*break*/, 7];
                            case 5:
                                e_4 = _a.sent();
                                alert("Błąd uploadu zdjęcia: " + (e_4.message || e_4));
                                return [3 /*break*/, 7];
                            case 6:
                                setIsResidualPhotoUploading(false);
                                return [7 /*endfinally*/];
                            case 7: return [2 /*return*/];
                        }
                    });
                }); };
                var handleResidualNoteSave = function () { return __awaiter(_this, void 0, void 0, function () {
                    var e_5;
                    return __generator(this, function (_a) {
                        switch (_a.label) {
                            case 0:
                                setIsResidualNoteSaving(true);
                                _a.label = 1;
                            case 1:
                                _a.trys.push([1, 3, 4, 5]);
                                return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", selectedItem.id), { additionalInfo: residualNoteEdit })];
                            case 2:
                                _a.sent();
                                setSelectedItem(__assign(__assign({}, selectedItem), { additionalInfo: residualNoteEdit }));
                                setIsResidualNoteEditing(false);
                                return [3 /*break*/, 5];
                            case 3:
                                e_5 = _a.sent();
                                alert("Błąd zapisu notatki: " + (e_5.message || e_5));
                                return [3 /*break*/, 5];
                            case 4:
                                setIsResidualNoteSaving(false);
                                return [7 /*endfinally*/];
                            case 5: return [2 /*return*/];
                        }
                    });
                }); };
                return (<div className="fixed inset-0 bg-black/60 z-40 flex justify-end" onClick={function () { return setSelectedItem(null); }}>
                            <div className="bg-white w-full max-w-xl h-full shadow-2xl animate-slide-in overflow-y-auto" onClick={function (e) { return e.stopPropagation(); }}>
                                {/* Nagłówek */}
                                <div className="bg-gradient-to-r from-amber-600 to-orange-500 p-6 text-white">
                                    <div className="flex justify-between items-start">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="text-2xl">🧱</span>
                                                <span className="bg-white/20 text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider border border-white/30">Pozostałości budowlane</span>
                                            </div>
                                            <h2 className="text-xl font-black leading-tight break-words">{selectedItem.name}</h2>
                                            <p className="text-amber-100 text-xs mt-1">{selectedItem.subcategory || "Materiały z budowy"}</p>
                                        </div>
                                        <button onClick={function () { return setSelectedItem(null); }} className="text-white/70 hover:text-white text-3xl leading-none ml-4 flex-shrink-0">&times;</button>
                                    </div>
                                </div>

                                <div className="p-6 space-y-5">
                                    {/* Stan ilościowy */}
                                    <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
                                        <div>
                                            <p className="text-[10px] font-black text-amber-700 uppercase tracking-wider">Stan magazynowy</p>
                                            <p className="text-3xl font-black text-amber-900 mt-0.5">
                                                {selectedItem.availableQuantity}
                                                <span className="text-base font-bold text-amber-600 ml-1">{selectedItem.unit || "szt."}</span>
                                            </p>
                                            <p className="text-[10px] text-amber-600 mt-0.5">Razem w systemie: {selectedItem.totalQuantity} {selectedItem.unit || "szt."}</p>
                                        </div>
                                        <div className="text-right">
                                            <button onClick={function () { setAdjustItem(selectedItem); setAdjustType("PATH_A"); setPathAAction("ADD"); setAdjustQty(""); setIsAdjustModalOpen(true); }} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-black text-xs rounded-xl shadow transition">
                                                ⚙️ Korekta stanu
                                            </button>
                                        </div>
                                    </div>

                                    {/* Zdjęcie */}
                                    <div className="rounded-2xl overflow-hidden border-2 border-dashed border-amber-200 bg-amber-50/30 relative">
                                        {selectedItem.imageUrl ? (<img src={selectedItem.imageUrl} alt="Zdjęcie pozostałości" className="w-full h-52 object-cover"/>) : (<div className="w-full h-52 flex flex-col items-center justify-center text-amber-400">
                                                <span className="text-5xl mb-2">📷</span>
                                                <p className="text-xs font-bold">Brak zdjęcia</p>
                                            </div>)}
                                        <label className="absolute bottom-3 right-3 bg-amber-600 hover:bg-amber-700 text-white text-xs font-black px-3 py-2 rounded-xl shadow-lg cursor-pointer transition flex items-center gap-1.5">
                                            {isResidualPhotoUploading ? (<><span className="animate-spin">⏳</span> Zapisywanie...</>) : (<><span>📷</span> {selectedItem.imageUrl ? "Zmień zdjęcie" : "Dodaj zdjęcie"}</>)}
                                            <input type="file" accept="image/*" className="hidden" disabled={isResidualPhotoUploading} onChange={function (e) {
                        var _a;
                        var file = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0];
                        if (file)
                            handleResidualPhotoUpload_1(file);
                    }}/>
                                        </label>
                                    </div>

                                    {/* Notatka / Opis */}
                                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                                        <div className="flex justify-between items-center mb-2">
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">📝 Notatka / Opis</p>
                                            {!isResidualNoteEditing ? (<button onClick={function () { setResidualNoteEdit(selectedItem.additionalInfo || ""); setIsResidualNoteEditing(true); }} className="text-xs font-bold text-amber-700 hover:underline">
                                                    ✏️ Edytuj
                                                </button>) : (<div className="flex gap-2">
                                                    <button onClick={function () { return setIsResidualNoteEditing(false); }} className="text-xs text-slate-400 hover:underline">Anuluj</button>
                                                    <button onClick={handleResidualNoteSave} disabled={isResidualNoteSaving} className="text-xs font-black text-white bg-amber-600 px-3 py-1 rounded-lg hover:bg-amber-700 transition disabled:opacity-50">
                                                        {isResidualNoteSaving ? "Zapisuję..." : "💾 Zapisz"}
                                                    </button>
                                                </div>)}
                                        </div>
                                        {isResidualNoteEditing ? (<textarea value={residualNoteEdit} onChange={function (e) { return setResidualNoteEdit(e.target.value); }} rows={4} className="w-full text-sm p-3 border rounded-xl outline-none focus:ring-2 focus:ring-amber-400 bg-white resize-none" placeholder="Dodaj opis, np. klej do styropianu, stan worka, data dostawy..."/>) : (<p className="text-sm text-slate-700 whitespace-pre-wrap min-h-[2.5rem]">
                                                {selectedItem.additionalInfo || <span className="text-slate-400 italic">Brak notatki — kliknij Edytuj, aby dodać opis.</span>}
                                            </p>)}
                                    </div>

                                    {/* Skąd pochodzi */}
                                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
                                        <p className="text-[10px] font-black text-blue-700 uppercase tracking-wider mb-1">📍 Aktualna lokalizacja</p>
                                        <p className="text-sm font-bold text-blue-900">{selectedItem.currentLocation || "Magazyn PESAM"}</p>
                                        <p className="text-[10px] text-blue-500 mt-0.5">Dodano: {selectedItem.createdAt ? new Date(selectedItem.createdAt).toLocaleDateString("pl-PL") : "---"}</p>
                                    </div>

                                    {/* Historia skąd przyszło */}
                                    <div>
                                        <h3 className="font-black uppercase text-[10px] text-slate-400 mb-3 tracking-widest flex items-center gap-2">
                                            <span>📋</span> Historia — skąd przyszło i ile?
                                        </h3>
                                        {historyLoading ? (<div className="text-center p-4 text-slate-400 animate-pulse text-sm">Ładowanie historii z protokołów...</div>) : itemHistory.length === 0 ? (<div className="text-center p-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                                                <p className="text-slate-400 text-sm">Brak wpisów historii dla tej pozycji.</p>
                                                <p className="text-[11px] text-slate-400 mt-1">Gdy kierownik lub magazynier przyjmie zwrot, pojawi się tutaj budowa, data i dokładna ilość.</p>
                                            </div>) : (<div className="space-y-3">
                                                {itemHistory.map(function (h, i) {
                            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
                            var site = h.siteName || ((_b = (_a = h.description) === null || _a === void 0 ? void 0 : _a.match(/z budowy:\s*([^.]+)/i)) === null || _b === void 0 ? void 0 : _b[1]) || ((_d = (_c = h.description) === null || _c === void 0 ? void 0 : _c.match(/Zwrócono z:\s*([^.]+)/i)) === null || _d === void 0 ? void 0 : _d[1]);
                            var pId = h.protocolId || ((_f = (_e = h.description) === null || _e === void 0 ? void 0 : _e.match(/Protokół:\s*([^\s.]+)/i)) === null || _f === void 0 ? void 0 : _f[1]);
                            var notes = h.residualNotes || ((_h = (_g = h.description) === null || _g === void 0 ? void 0 : _g.match(/Uwagi:\s*([^.]+)/i)) === null || _h === void 0 ? void 0 : _h[1]) || ((_k = (_j = h.description) === null || _j === void 0 ? void 0 : _j.match(/Zgłoszenie:\s*([^.]+)/i)) === null || _k === void 0 ? void 0 : _k[1]);
                            var displayDate = h.documentDate || (h.date ? h.date.split("T")[0] : "");
                            var formattedDate = displayDate ? new Date(displayDate).toLocaleDateString("pl-PL") : "---";
                            return (<div key={i} className="bg-white border-2 border-amber-100 rounded-2xl p-4 shadow-sm hover:border-amber-300 transition space-y-2">
                                                            <div className="flex justify-between items-start gap-2">
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <span className="text-[10px] font-black px-2.5 py-1 bg-amber-500 text-white rounded-lg uppercase tracking-wide">
                                                                        {h.type || "ZWROT"}
                                                                    </span>
                                                                    {h.quantity !== undefined && (<span className="text-xs font-black px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg">
                                                                            +{h.quantity} {h.unit || selectedItem.unit || "szt."}
                                                                        </span>)}
                                                                </div>
                                                                <p className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                                                                    📅 {formattedDate}
                                                                </p>
                                                            </div>

                                                            {site && (<div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/60 flex items-center gap-2.5">
                                                                    <span className="text-lg">🏗️</span>
                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="text-[9px] font-black uppercase text-amber-800 tracking-wider">Budowa źródłowa</p>
                                                                        <p className="text-xs font-black text-slate-800 truncate">{site}</p>
                                                                    </div>
                                                                </div>)}

                                                            {pId && (<p className="text-[11px] text-slate-500 font-mono">
                                                                    Nr protokołu: <strong className="text-slate-700">{pId}</strong>
                                                                </p>)}

                                                            {notes && (<div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[11px] text-slate-600">
                                                                    <span className="font-bold text-slate-700">Szczegóły / Notatka: </span>
                                                                    {notes}
                                                                </div>)}

                                                            <div className="flex justify-between items-center pt-1 text-[10px] text-slate-400 border-t border-slate-100">
                                                                {h.user && <span>👤 Przyjął: <b className="text-slate-600">{h.user}</b></span>}
                                                                <span className="capitalize">Stan: <b className="text-emerald-600">{h.status || "sprawne"}</b></span>
                                                            </div>
                                                        </div>);
                        })}
                                            </div>)}
                                    </div>

                                    {/* Akcje dolne */}
                                    <div className="flex gap-3 pt-2 border-t">
                                        <button onClick={function () { setEditingItem(selectedItem); setFormData(__assign({}, selectedItem)); setSelectedItem(null); setIsFormOpen(true); }} className="flex-1 py-3 border border-slate-200 text-slate-600 font-bold text-xs rounded-xl hover:bg-slate-50 transition flex items-center justify-center gap-2">
                                            ✏️ Edytuj dane
                                        </button>
                                        <button onClick={function () { return handleDelete(selectedItem); }} className="px-4 py-3 border border-red-200 text-red-500 font-bold text-xs rounded-xl hover:bg-red-50 transition flex items-center justify-center gap-2">
                                            🗑️ Usuń
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>);
            }
            // ===== KARTA URZĄDZENIA (standardowa) =====
            return (<div className="fixed inset-0 bg-black/60 z-40 flex justify-end" onClick={function () { return setSelectedItem(null); }}>
                        <div className="bg-white w-full max-w-xl h-full p-8 shadow-2xl animate-slide-in overflow-y-auto" onClick={function (e) { return e.stopPropagation(); }}>
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex-1">
                                    <h2 className="text-2xl font-black text-slate-800">{selectedItem.name}</h2>
                                    {selectedItem.status === "do nadania numeru" && (<span className="inline-block bg-red-100 text-red-800 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider mt-1 animate-pulse">
                                            ⚠️ Oczekuje na kod magazynowy
                                        </span>)}
                                </div>
                                <button onClick={function () { return setSelectedItem(null); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                            </div>

                            {selectedItem.status === "do nadania numeru" && (<div className="bg-yellow-50 border-2 border-yellow-200 rounded-2xl p-4 mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in shadow-sm">
                                    <div className="text-xs text-yellow-800 font-bold text-center sm:text-left">
                                        <span className="text-lg">📢</span> Ten sprzęt został kupiony bezpośrednio na budowę. <br />
                                        Nie posiada jeszcze kodu kreskowego ani numeru!
                                    </div>
                                    <button onClick={function () { setNewInvNumber(""); setIsAssignNumberOpen(true); }} className="bg-yellow-500 hover:bg-yellow-600 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow transition whitespace-nowrap">
                                        🏷️ Nadaj Numer Tymczasowo
                                    </button>
                                </div>)}

                            <div className="mb-8 space-y-2.5">
                                <div className="flex flex-wrap gap-3">
                                    <button onClick={openServiceModal} className="flex-1 py-3 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl font-bold text-xs hover:bg-blue-100 transition flex items-center justify-center gap-2">🛠️ Wpis serwisowy / Zmień stan</button>

                                    {selectedItem.status !== 'sprawne' && !hasOpenClaim && (<button onClick={openClaimInvestigation} className="flex-1 py-3 bg-red-50 text-red-700 border border-red-200 rounded-xl font-bold text-xs hover:bg-red-100 transition flex items-center justify-center gap-2 font-black">
                                            ⚖️ Zgłoś do Sądu (Szkoda)
                                        </button>)}

                                    {(hasOpenClaim === 'NOWA' || hasOpenClaim === 'W_TOKU') && (<div className="flex-1 py-3 bg-orange-100 text-orange-800 border border-orange-200 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-inner">
                                            <span>⏳</span> Sprawa w Sądzie w toku
                                        </div>)}

                                    {hasOpenClaim === 'ZAMKNIETA' && (<div className="flex-1 py-3 bg-slate-100 text-slate-500 border border-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-inner">
                                            <span>📁</span> Sprawa została zamknięta
                                        </div>)}
                                </div>

                                <button onClick={function () { return openDetailedHistoryModal(selectedItem); }} className="w-full py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-700 hover:via-indigo-700 hover:to-violet-700 text-white rounded-xl font-black text-xs shadow-md hover:shadow-lg transition flex items-center justify-center gap-2">
                                    📜 Szczegółowa historia
                                </button>
                            </div>

                            <div className="relative mb-8">
                                <img src={selectedItem.imageUrl || 'https://via.placeholder.com/400x300'} className="w-full h-64 object-cover rounded-2xl shadow-lg border"/>
                                <button onClick={function () { return setShowSpecs(!showSpecs); }} className="absolute bottom-4 right-4 bg-blue-600 text-white w-10 h-10 rounded-full flex items-center justify-center font-serif italic text-xl shadow-lg hover:scale-110 transition"> i </button>
                            </div>
                            {showSpecs && (<div className="bg-blue-50 border border-blue-200 p-5 rounded-2xl mb-8 animate-fade-in">
                                    <h4 className="text-xs font-bold text-blue-800 uppercase mb-2">Specyfikacja:</h4>
                                    <p className="text-sm text-blue-900 whitespace-pre-wrap">{selectedItem.additionalInfo || "Brak informacji."}</p>
                                </div>)}
                            {/* WIDŻET PRZEGLĄDÓW DLA KARTEK Z WYMAGANIEM PRZEGLĄDU */}
                            {(selectedItem.requiresInspection || selectedItem.lastInspectionDate) && (function () {
                    var isBhp = (selectedItem.category || "").toUpperCase().includes("OCHRONA OSOBISTA") || (selectedItem.category || "").toUpperCase().includes("BHP");
                    return (<div className="bg-purple-50 border-2 border-purple-200 p-5 rounded-2xl mb-8 animate-fade-in shadow-sm">
                                        <div className="flex justify-between items-center mb-3 border-b border-purple-200 pb-2">
                                            <h4 className="text-xs font-black text-purple-900 uppercase tracking-wider flex items-center gap-2">
                                                <span>{isBhp ? "🦺" : "🔧"}</span>
                                                <span>{isBhp ? "Okresowy Przegląd Sprzętu BHP" : "Okresowy Przegląd Techniczny / Gwarancyjny / Serwis"}</span>
                                            </h4>
                                            <div>{getInspectionStatusBadge(selectedItem.nextInspectionDate)}</div>
                                        </div>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs mb-4">
                                            <div>
                                                <p className="text-[10px] font-bold text-purple-600 uppercase">Ostatni przegląd</p>
                                                <p className="font-bold text-slate-800 font-mono text-sm">{selectedItem.lastInspectionDate || "Brak rejestracji"}</p>
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold text-purple-600 uppercase">Częstotliwość</p>
                                                <p className="font-bold text-slate-800 text-xs mt-0.5">{formatIntervalLabel(selectedItem.inspectionIntervalMonths)}</p>
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold text-purple-600 uppercase">Termin następnego</p>
                                                <p className="font-bold text-purple-900 font-mono text-sm">{selectedItem.nextInspectionDate || "Brak daty"}</p>
                                            </div>
                                        </div>
                                        <button onClick={function () { setInspectionDate(new Date().toISOString().split("T")[0]); setIsInspectionModalOpen(true); }} className="w-full py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-black text-xs rounded-xl shadow transition flex items-center justify-center gap-2">
                                            📋 Zarejestruj Wykonanie Przeglądu
                                        </button>
                                    </div>);
                })()}

                            <div className="grid grid-cols-2 gap-4 mb-10 bg-slate-50 p-6 rounded-2xl border text-sm">
                                <div><p className="text-[10px] font-bold text-slate-400 uppercase">Nr Magazynowy</p><p className="font-mono font-bold text-lg">{selectedItem.inventoryNumber}</p></div>
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase">Status</p>
                                    <p className={"font-black uppercase \n                                        ".concat(selectedItem.status === 'sprawne' ? 'text-green-600' :
                    selectedItem.status === 'uszkodzone' ? 'text-red-600' :
                        selectedItem.status === 'do przeglądu' ? 'text-yellow-600' : 'text-slate-600')}>
                                        {selectedItem.status}
                                    </p>
                                </div>
                                <div className="border-t pt-4"><p className="text-[10px] font-bold text-slate-400 uppercase">Cena / Faktura</p><p className="font-bold text-slate-800 text-xs">{selectedItem.purchasePrice} zł / {selectedItem.invoiceNumber || 'Brak'}</p></div>
                                <div className="border-t pt-4"><p className="text-[10px] font-bold text-slate-400 uppercase">Data zakupu</p><p className="font-bold text-slate-800">{selectedItem.purchaseDate || "---"}</p></div>
                            </div>
                            <h3 className="font-bold uppercase text-[10px] text-slate-400 mb-4 tracking-widest text-center border-b pb-2">Historia zdarzeń</h3>

                            {historyLoading ? (<div className="text-center p-4 text-slate-400 animate-pulse">Ładowanie historii...</div>) : (<div className="border rounded-xl overflow-hidden text-[11px]">
                                    <table className="w-full text-left">
                                        <thead className="bg-slate-100 border-b"><tr><th className="p-3">Data</th><th className="p-3">Typ</th><th className="p-3">Opis</th><th className="p-3">Osoba</th></tr></thead>
                                        <tbody>
                                            {itemHistory.length === 0 ? (<tr><td colSpan={4} className="p-4 text-center text-slate-400">Brak historii operacji.</td></tr>) : (itemHistory.map(function (h, i) { return (<tr key={i} className="border-b last:border-0 hover:bg-slate-50">
                                                        <td className="p-3 whitespace-nowrap">
                                                            {new Date(h.documentDate || h.date).toLocaleDateString()}
                                                        </td>
                                                        <td className={"p-3 font-bold ".concat(h.type.includes("SERWIS") ? 'text-blue-600' : '')}>{h.type}</td>
                                                        <td className="p-3">{h.description}</td>
                                                        <td className="p-3 text-slate-400">{h.user}</td>
                                                    </tr>); }))}
                                        </tbody>
                                    </table>
                                </div>)}
                        </div>
                    </div>);
        })()}

            {/* FORMULARZ DODAWANIA/EDYCJI (GŁÓWNY) */}
            {isFormOpen && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-8 max-h-[90vh] overflow-y-auto animate-fade-in">
                        <h2 className="text-2xl font-bold mb-6 text-slate-800">{editingItem ? "Edytuj dane" : "Dodaj sprzęt"}</h2>
                        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div className="md:col-span-2 flex bg-slate-100 p-1 rounded-xl mb-2 gap-1">
                                <button type="button" disabled={!!editingItem} onClick={function () { return setFormData(__assign(__assign({}, formData), { type: "UNIQUE", category: formData.category === "OCHRONA OSOBISTA" ? "" : formData.category })); }} className={"flex-1 py-2.5 rounded-lg font-black text-xs transition ".concat(formData.type === 'UNIQUE' && formData.category !== 'OCHRONA OSOBISTA' ? 'bg-white shadow text-blue-600' : 'text-slate-500')}>
                                    🔨 NARZĘDZIE / MASZYNA (UNIQUE)
                                </button>
                                <button type="button" disabled={!!editingItem} onClick={function () { return setFormData(__assign(__assign({}, formData), { type: "BULK", subType: "SUB_ITEM", category: formData.category === "OCHRONA OSOBISTA" ? "" : formData.category })); }} className={"flex-1 py-2.5 rounded-lg font-black text-xs transition ".concat(formData.type === 'BULK' ? 'bg-white shadow text-orange-600' : 'text-slate-500')}>
                                    🏗️ RUSZTOWANIE (BULK)
                                </button>
                                <button type="button" disabled={!!editingItem} onClick={function () { return setFormData(__assign(__assign({}, formData), { type: "UNIQUE", category: "OCHRONA OSOBISTA", requiresInspection: true, inspectionIntervalMonths: 12 })); }} className={"flex-1 py-2.5 rounded-lg font-black text-xs transition ".concat(formData.type === 'UNIQUE' && formData.category === 'OCHRONA OSOBISTA' ? 'bg-purple-700 shadow text-white' : 'text-purple-800 bg-purple-100 hover:bg-purple-200')}>
                                    🦺 BHP OSOBISTE (SZELKI/LINKI)
                                </button>
                            </div>

                            {formData.type === "BULK" && (<div className="md:col-span-2 flex gap-4 p-4 bg-orange-50 border border-orange-100 rounded-xl mb-2 text-sm">
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="subType" checked={formData.subType === "MAIN_CAT"} onChange={function () { return setFormData(__assign(__assign({}, formData), { subType: "MAIN_CAT" })); }}/><span className="font-bold text-orange-800">To jest System (np. PR firmy)</span></label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="subType" checked={formData.subType === "SUB_ITEM"} onChange={function () { return setFormData(__assign(__assign({}, formData), { subType: "SUB_ITEM" })); }}/><span className="font-bold text-orange-800">To jest Element (np. Maszt)</span></label>
                                    {/* DODANY TRZECI PRZEŁĄCZNIK DLA DROBNICY / OSPRZĘTU */}
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="subType" checked={formData.subType === "MANUAL"} onChange={function () { return setFormData(__assign(__assign({}, formData), { subType: "MANUAL" })); }}/><span className="font-bold text-emerald-800">To jest Drobnica / Osprzęt (Luźny materiał)</span></label>
                                </div>)}

                            {formData.type === "BULK" && formData.subType === "SUB_ITEM" && (<div className="md:col-span-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase">Wybierz System (Rodzica)</label>
                                    <select required value={formData.mainCategoryId} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { mainCategoryId: e.target.value })); }} className="w-full p-2 border rounded-xl bg-white outline-none">
                                        <option value="" disabled>-- Wybierz system z listy --</option>
                                        {mainSystems.map(function (sys, index) { return (<option key={sys.id || "sys-".concat(index)} value={sys.id}>
                                                {sys.name}
                                            </option>); })}
                                    </select>
                                </div>)}

                            {/* ROZBUDOWANY ASYSTENT ZDJĘĆ: PROPOZYCJE Z BAZY ORAZ FUNKCJA "KOPIUJ-WKLEJ Z GOOGLE" */}
                            <div className="md:col-span-2 border-2 border-dashed border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-4">
                                <div className="flex justify-between items-center">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">🖼️ Zdjęcie urządzenia</span>
                                    <button type="button" onClick={function () { return setShowGallerySelector(!showGallerySelector); }} className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
                                        🔎 Asystent zdjęć (Baza / Link z sieci)
                                    </button>
                                </div>

                                {/* Aktywne wybrane zdjęcie */}
                                <div className="flex items-center gap-4 bg-white p-3 rounded-xl border">
                                    <div className="w-16 h-16 bg-slate-100 rounded-lg overflow-hidden border flex-shrink-0 flex items-center justify-center relative">
                                        {imageFile ? (<span className="text-[10px] text-center font-black text-green-600 p-1">Pobrany plik</span>) : formData.imageUrl ? (<img src={formData.imageUrl} className="w-full h-full object-cover" alt="Podgląd"/>) : (<span className="text-lg text-slate-300">📷</span>)}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">
                                            {imageFile ? "Przygotowano do zapisu: ".concat(imageFile.name.substring(0, 20), "...") : (formData.imageUrl ? "Przypisane zdjęcie" : "Brak przypisanego zdjęcia")}
                                        </p>
                                        <p className="text-[10px] text-slate-400">
                                            {formData.isUsingTemplateImage && !imageFile ? "✓ Powiązane z szablonem" : "⚠️ Unikalne zdjęcie dla tej sztuki (zostanie zapisane w Storage)"}
                                        </p>
                                    </div>
                                    {(formData.imageUrl || imageFile) && (<button type="button" onClick={function () {
                    setImageFile(null);
                    setFormData(__assign(__assign({}, formData), { imageUrl: "", isUsingTemplateImage: true }));
                }} className="text-xs font-bold text-red-500 hover:bg-red-50 px-2.5 py-1.5 rounded-lg border border-red-100 transition">
                                            Wyczyść
                                        </button>)}
                                </div>

                                {/* OKNO ASYSTENTA (GALERIA Z BAZY + KOPIUJ/WKLEJ LINK) */}
                                {showGallerySelector && (<div className="bg-white p-4 rounded-xl border border-blue-100 space-y-4">
                                        {/* Zakładki */}
                                        <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-bold">
                                            <button type="button" onClick={function () { return setSearchActiveTab("INTERNAL"); }} className={"flex-1 py-1.5 rounded-md transition ".concat(searchActiveTab === "INTERNAL" ? "bg-white text-blue-600 shadow" : "text-slate-500")}>
                                                📂 Zdjęcia z Twojej Bazy ({getGallerySuggestions().length})
                                            </button>
                                            <button type="button" onClick={function () { return setSearchActiveTab("WEB"); }} className={"flex-1 py-1.5 rounded-md transition ".concat(searchActiveTab === "WEB" ? "bg-white text-blue-600 shadow" : "text-slate-500")}>
                                                🔗 Wklej link z internetu
                                            </button>
                                        </div>

                                        {/* Widok 1: Galeria wewnętrzna */}
                                        {searchActiveTab === "INTERNAL" && (<div className="space-y-2">
                                                {getGallerySuggestions().length === 0 ? (<p className="text-xs text-slate-400 text-center py-4 italic">Brak podobnych maszyn z grafiką w Twojej bazie. Wpisz nazwę sprzętu lub przełącz na zakładkę "Wklej link".</p>) : (<div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto p-1">
                                                        {getGallerySuggestions().map(function (url, idx) { return (<button key={idx} type="button" onClick={function () {
                                setImageFile(null);
                                setFormData(__assign(__assign({}, formData), { imageUrl: url, isUsingTemplateImage: true }));
                                setShowGallerySelector(false);
                            }} className={"h-14 rounded-lg overflow-hidden border-2 transition hover:scale-105 ".concat(formData.imageUrl === url && !imageFile ? "border-blue-600" : "border-slate-200")}>
                                                                <img src={url} className="w-full h-full object-cover" alt=""/>
                                                            </button>); })}
                                                    </div>)}
                                            </div>)}

                                        {/* Widok 2: Kopiuj-wklej link z sieci */}
                                        {searchActiveTab === "WEB" && (<div className="space-y-3">
                                                <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg text-[10px] text-blue-800 leading-normal">
                                                    💡 <b>Instrukcja:</b> Wyszukaj urządzenie w Google Grafika ➡️ Kliknij na nie prawym przyciskiem myszy ➡️ Wybierz <b>"Kopiuj adres obrazu"</b> ➡️ Wklej go w poniższe pole.
                                                </div>
                                                <div className="flex gap-2">
                                                    <input type="text" placeholder="Wklej skopiowany adres obrazu (link)..." value={pastedUrl} onChange={function (e) { return setPastedUrl(e.target.value); }} className="flex-1 p-2 border rounded-lg text-xs outline-none focus:border-blue-500"/>
                                                    <button type="button" onClick={handleFetchImageUrl} disabled={isFetchingUrl || !pastedUrl.trim()} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition whitespace-nowrap">
                                                        {isFetchingUrl ? "Pobieranie..." : "Zastosuj"}
                                                    </button>
                                                </div>
                                            </div>)}
                                    </div>)}

                                {/* Tradycyjny uploader pliku */}
                                <div>
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Lub wgraj plik z dysku urządzenia:</label>
                                    <input type="file" accept="image/*" onChange={function (e) {
                if (e.target.files && e.target.files[0]) {
                    setImageFile(e.target.files[0]);
                    setFormData(__assign(__assign({}, formData), { isUsingTemplateImage: false }));
                }
            }} className="w-full p-2 border rounded-xl bg-white text-xs text-slate-500"/>
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase">
                                    {formData.subType === "MAIN_CAT" ? "Nazwa Systemu" : "Nazwa urządzenia / Elementu"}
                                </label>
                                <input required value={formData.name} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { name: e.target.value })); }} className="w-full p-3 border rounded-xl outline-none focus:ring-2"/>
                            </div>

                            {formData.type === "UNIQUE" && (<>
                                    {/* UPROSZCZONY SELEKTOR — dwa selecty zamiast tablicy przycisków */}
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Kategoria główna</label>
                                        <select value={formData.category || ""} onChange={function (e) { return handleCategorySelect(e.target.value); }} className="w-full p-2 border rounded-xl outline-none focus:ring-2 focus:ring-blue-400 bg-white">
                                            <option value="">— wybierz kategorię —</option>
                                            {Object.keys(categoryTree).map(function (cat) { return (<option key={cat} value={cat}>{cat}</option>); })}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Podkategoria / Model</label>
                                        <select value={formData.subcategory || ""} onChange={function (e) { return handleSubcategorySelect(e.target.value); }} className="w-full p-2 border rounded-xl outline-none focus:ring-2 focus:ring-green-400 bg-white" disabled={!formData.category}>
                                            <option value="">— wybierz podkategorię —</option>
                                            {(categoryTree[formData.category || ""] || []).map(function (sub) { return (<option key={sub} value={sub}>{sub}</option>); })}
                                        </select>
                                        {!formData.category && (<p className="text-[10px] text-slate-400 mt-1">Najpierw wybierz kategorię główną</p>)}
                                    </div>

                                    {/* Powiadomienie o automatycznym zdjęciu */}
                                    {autoFoundImageNotice && (<div className="md:col-span-2 text-[11px] font-bold text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-xl flex items-center gap-2">
                                            <span>🖼️</span> {autoFoundImageNotice}
                                            <button type="button" onClick={function () { return setAutoFoundImageNotice(null); }} className="ml-auto text-slate-400 hover:text-slate-600">✕</button>
                                        </div>)}


                                    {/* DODANO: Asystent dynamicznego wykrywania i podpowiedzi wolnych numerów magazynowych */}
                                    <div className="relative">
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase">Nr Mag.</label>
                                            <button type="button" onClick={function () { setShowNumberAssistant(!showNumberAssistant); setAssistantCheckNum(""); setAssistantCheckResult(null); }} className="text-[10px] font-bold text-blue-600 hover:underline">
                                                🔍 Podpowiedz wolny
                                            </button>
                                        </div>
                                        <input required value={formData.inventoryNumber} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { inventoryNumber: e.target.value })); }} className="w-full p-2 border rounded-xl outline-none focus:ring-2"/>

                                        {showNumberAssistant && (<div className="absolute top-full left-0 right-0 mt-2 bg-white border-2 border-slate-300 rounded-xl p-4 shadow-xl z-50 animate-fade-in text-xs space-y-3">
                                                <div className="flex justify-between items-center border-b pb-1">
                                                    <span className="font-bold text-slate-700">Asystent Wolnych Numerów</span>
                                                    <button type="button" onClick={function () { return setShowNumberAssistant(false); }} className="text-slate-400 font-bold hover:text-slate-700">&times;</button>
                                                </div>
                                                <div className="space-y-1.5">
                                                    <p className="text-[10px] uppercase font-bold text-slate-400">Sugestie na podstawie bazy:</p>
                                                    {getFreeNumberSuggestions().map(function (sug) { return (<button key={sug.nextFreeNum} type="button" onClick={function () { setFormData(__assign(__assign({}, formData), { inventoryNumber: String(sug.nextFreeNum) })); setShowNumberAssistant(false); }} className="w-full text-left p-1.5 rounded hover:bg-blue-50 text-blue-600 font-bold flex justify-between items-center transition">
                                                            <span>{sug.rangeLabel}:</span>
                                                            <span className="bg-blue-100 px-2 py-0.5 rounded font-black text-xs">[ {sug.nextFreeNum} ]</span>
                                                        </button>); })}
                                                </div>
                                                <div className="border-t pt-2 space-y-1.5">
                                                    <p className="text-[10px] uppercase font-bold text-slate-400">Sprawdź własny kod:</p>
                                                    <div className="flex gap-2">
                                                        <input type="text" placeholder="np. KOSZBETON" value={assistantCheckNum} onChange={function (e) {
                        setAssistantCheckNum(e.target.value);
                        var exists = items.some(function (i) { return i.inventoryNumber.toLowerCase() === e.target.value.trim().toLowerCase() && i.id !== (editingItem === null || editingItem === void 0 ? void 0 : editingItem.id); });
                        setAssistantCheckResult(e.target.value.trim() ? (exists ? "TAKEN" : "FREE") : null);
                    }} className="flex-1 p-1 border rounded"/>
                                                        {assistantCheckResult === "FREE" && (<button type="button" onClick={function () { setFormData(__assign(__assign({}, formData), { inventoryNumber: assistantCheckNum.trim() })); setShowNumberAssistant(false); }} className="bg-green-600 text-white font-bold px-2 py-1 rounded text-[10px]">
                                                                Użyj
                                                            </button>)}
                                                    </div>
                                                    {assistantCheckResult === "TAKEN" && (<p className="text-[9px] text-red-600 font-bold">❌ Ten kod jest już zajęty!</p>)}
                                                    {assistantCheckResult === "FREE" && (<p className="text-[9px] text-green-600 font-bold">✅ Kod jest wolny i gotowy do użycia!</p>)}
                                                </div>
                                            </div>)}
                                    </div>

                                    <div><label className="text-[10px] font-bold text-slate-400 uppercase">Lokalizacja</label><input required value={formData.currentLocation} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { currentLocation: e.target.value })); }} className="w-full p-2 border rounded-xl"/></div>
                                </>)}

                            {formData.type === "BULK" && formData.subType === "SUB_ITEM" && (<>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Kod Elementu (Opcjonalnie)</label>
                                        <input value={formData.inventoryNumber} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { inventoryNumber: e.target.value })); }} placeholder="Automatyczny" className="w-full p-2 border rounded-xl bg-slate-50"/>
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Ilość całkowita</label>
                                        <input type="number" required value={formData.totalQuantity} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { totalQuantity: Number(e.target.value) })); }} className="w-full p-2 border rounded-xl"/>
                                    </div>
                                </>)}

                            {formData.type === "BULK" && formData.subType === "MANUAL" && (<>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Grupa / Przeznaczenie</label>
                                        <input value={formData.category} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { category: e.target.value })); }} placeholder="np. Materiały eksploatacyjne" className="w-full p-2 border rounded-xl outline-none"/>
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Stan początkowy (Dostępne)</label>
                                        <input type="number" required value={formData.totalQuantity} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { totalQuantity: Number(e.target.value) })); }} className="w-full p-2 border rounded-xl"/>
                                    </div>
                                </>)}

                            {formData.subType !== "MAIN_CAT" && (<>
                                    <div className="md:col-span-2 mt-4 border-t pt-4"><h3 className="font-bold text-sm text-slate-800">Dane Finansowe & Info</h3></div>
                                    <div className="md:col-span-2"><label className="text-[10px] font-bold text-slate-400 uppercase">Specyfikacja (Pole "i")</label><textarea value={formData.additionalInfo} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { additionalInfo: e.target.value })); }} className="w-full p-3 border rounded-xl text-sm h-16"/></div>
                                    <div><label className="text-[10px] font-bold text-slate-400 uppercase">Cena netto</label><input type="number" step="0.01" value={formData.purchasePrice} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { purchasePrice: Number(e.target.value) })); }} className="w-full p-2 border rounded-xl"/></div>
                                    <div><label className="text-[10px] font-bold text-slate-400 uppercase">Numer Faktury</label><input value={formData.invoiceNumber} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { invoiceNumber: e.target.value })); }} className="w-full p-2 border rounded-xl"/></div>
                                    <div className="md:col-span-2"><label className="text-[10px] font-bold text-slate-400 uppercase">Data zakupu</label><input type="date" value={formData.purchaseDate} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { purchaseDate: e.target.value })); }} className="w-full p-2 border rounded-xl"/></div>

                                    {/* SEKCJA PRZEGLĄDÓW OKRESOWYCH / SERWISOWYCH / GWARANCYJNYCH / BHP */}
                                    <div className="md:col-span-2 mt-4 border-t pt-4 bg-purple-50/70 p-5 rounded-2xl border-2 border-purple-200">
                                        <div className="flex items-start gap-3">
                                            <input type="checkbox" id="requiresInspectionCheck" checked={!!formData.requiresInspection} onChange={function (e) {
                    var checked = e.target.checked;
                    var interval = formData.inspectionIntervalMonths || 12;
                    var baseDate = formData.lastInspectionDate || formData.purchaseDate || "";
                    var calculatedNext = baseDate ? calculateNextInspectionDate(baseDate, interval) : "";
                    setFormData(__assign(__assign({}, formData), { requiresInspection: checked, inspectionIntervalMonths: interval, nextInspectionDate: checked ? (formData.nextInspectionDate || calculatedNext) : "" }));
                }} className="w-5 h-5 text-purple-600 rounded cursor-pointer mt-0.5"/>
                                            <div className="flex-1">
                                                <label htmlFor="requiresInspectionCheck" className="text-xs font-black text-slate-800 cursor-pointer uppercase flex items-center gap-2">
                                                    <span>🔧</span> Wymaga okresowych przeglądów technicznych / serwisowych / gwarancyjnych / BHP
                                                </label>
                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                    Zaznacz dla maszyn (np. zagęszczarka co 6 m-cy z gwarancji, agregat), elektronarzędzi z serwisem okresowym lub sprzętu BHP (szelki, liny).
                                                </p>
                                            </div>
                                        </div>

                                        {formData.requiresInspection && (<div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-3 border-t border-purple-200/80 animate-fade-in">
                                                <div>
                                                    <div className="flex justify-between items-center mb-1">
                                                        <label className="text-[10px] font-bold text-purple-800 uppercase">Data Ostatniego Przeglądu</label>
                                                        {formData.purchaseDate && !formData.lastInspectionDate && (<button type="button" onClick={function () {
                            var newLast = formData.purchaseDate || "";
                            var calculatedNext = calculateNextInspectionDate(newLast, formData.inspectionIntervalMonths || 12);
                            setFormData(__assign(__assign({}, formData), { lastInspectionDate: newLast, nextInspectionDate: calculatedNext }));
                        }} className="text-[10px] text-blue-600 hover:underline font-bold">
                                                                📅 Użyj daty zakupu
                                                            </button>)}
                                                    </div>
                                                    <input type="date" value={formData.lastInspectionDate || ""} onChange={function (e) {
                        var newLast = e.target.value;
                        var calculatedNext = calculateNextInspectionDate(newLast, formData.inspectionIntervalMonths || 12);
                        setFormData(__assign(__assign({}, formData), { lastInspectionDate: newLast, nextInspectionDate: calculatedNext }));
                    }} className="w-full p-2.5 border rounded-xl bg-white text-xs font-bold"/>
                                                    <p className="text-[10px] text-slate-400 mt-1">Data ostatniego serwisu, przeglądu lub zakupu.</p>
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-bold text-purple-800 uppercase block mb-1">Częstotliwość przeglądu</label>
                                                    <select value={isCustomInterval || ![1, 3, 6, 12, 24, 36].includes(formData.inspectionIntervalMonths || 12) ? -1 : (formData.inspectionIntervalMonths || 12)} onChange={function (e) {
                        var val = Number(e.target.value);
                        if (val === -1) {
                            setIsCustomInterval(true);
                        }
                        else {
                            setIsCustomInterval(false);
                            var baseDate = formData.lastInspectionDate || formData.purchaseDate || "";
                            var calculatedNext = baseDate ? calculateNextInspectionDate(baseDate, val) : formData.nextInspectionDate;
                            setFormData(__assign(__assign({}, formData), { inspectionIntervalMonths: val, nextInspectionDate: calculatedNext }));
                        }
                    }} className="w-full p-2.5 border rounded-xl bg-white text-xs font-bold">
                                                        <option value={1}>Co 1 miesiąc (miesięczny)</option>
                                                        <option value={3}>Co 3 miesiące (kwartalny)</option>
                                                        <option value={6}>Co 6 miesięcy (półroczny / gwarancja)</option>
                                                        <option value={12}>Co 12 miesięcy (roczny / standard)</option>
                                                        <option value={24}>Co 2 lata (24 miesiące)</option>
                                                        <option value={36}>Co 3 lata (36 miesięcy)</option>
                                                        <option value={-1}>✏️ Inny przedział (własna liczba miesięcy)...</option>
                                                    </select>

                                                    {(isCustomInterval || ![1, 3, 6, 12, 24, 36].includes(formData.inspectionIntervalMonths || 12)) && (<div className="mt-2 flex items-center gap-2">
                                                            <label className="text-[10px] font-bold text-slate-500 whitespace-nowrap">Wpisz co ile miesięcy:</label>
                                                            <input type="number" min={1} max={120} placeholder="np. 9" value={formData.inspectionIntervalMonths || ""} onChange={function (e) {
                            var newMonths = Number(e.target.value) || 1;
                            var baseDate = formData.lastInspectionDate || formData.purchaseDate || "";
                            var calculatedNext = baseDate ? calculateNextInspectionDate(baseDate, newMonths) : formData.nextInspectionDate;
                            setFormData(__assign(__assign({}, formData), { inspectionIntervalMonths: newMonths, nextInspectionDate: calculatedNext }));
                        }} className="w-24 p-2 border rounded-xl bg-white text-xs font-black text-center"/>
                                                        </div>)}
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-bold text-purple-800 uppercase block mb-1">
                                                        Termin Następnego Przeglądu (Wyznaczona Data)
                                                    </label>
                                                    <input type="date" value={formData.nextInspectionDate || ""} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { nextInspectionDate: e.target.value })); }} className="w-full p-2.5 border rounded-xl bg-white text-xs font-bold text-purple-900"/>
                                                    <p className="text-[10px] text-slate-400 mt-1">Wyliczany z interwału, z możliwością ręcznej korekty.</p>
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-bold text-purple-800 uppercase block mb-1">Aktualny Status Przeglądu</label>
                                                    <div className="p-2.5 bg-white rounded-xl border flex items-center justify-between min-h-[42px]">
                                                        <span className="text-[11px] font-bold text-slate-600">Status:</span>
                                                        <div>{getInspectionStatusBadge(formData.nextInspectionDate)}</div>
                                                    </div>
                                                </div>
                                            </div>)}
                                    </div>
                                </>)}

                            {/* Opcja masowej synchronizacji zdjęcia */}
                            {!editingItem && formData.type === "UNIQUE" && (formData.imageUrl || imageFile) && (<div className="md:col-span-2">
                                    <label className="flex items-center gap-2 cursor-pointer bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                                        <input type="checkbox" checked={syncImageToAllMatching} onChange={function (e) { return setSyncImageToAllMatching(e.target.checked); }} className="w-4 h-4 text-blue-600 rounded"/>
                                        <span className="text-[11px] font-bold text-blue-800">
                                            🔄 Zastosuj to zdjęcie poglądowe do wszystkich istniejących egzemplarzy tej samej podkategorii/nazwy
                                        </span>
                                    </label>
                                </div>)}

                            <div className="md:col-span-2 flex gap-3 pt-6 border-t mt-2">
                                <button type="button" onClick={function () { setIsFormOpen(false); setAutoFoundImageNotice(null); }} className="py-3 px-5 text-slate-500 border rounded-2xl font-bold">Anuluj</button>
                                {!editingItem && formData.type === "UNIQUE" && (<button type="button" disabled={isUploading} onClick={function (e) { return handleSave(e, true); }} className="flex-1 py-3 bg-emerald-600 text-white font-black rounded-2xl shadow-lg hover:bg-emerald-700 disabled:opacity-50 text-sm">
                                        {isUploading ? "WGRYWANIE..." : "✅ ZAPISZ + Dodaj kolejną sztukę"}
                                    </button>)}
                                <button type="submit" disabled={isUploading} className="flex-1 py-3 bg-blue-600 text-white font-black rounded-2xl shadow-lg hover:bg-blue-700 disabled:opacity-50">
                                    {isUploading ? "WGRYWANIE..." : (editingItem ? "ZAPISZ ZMIANY" : "ZAPISZ i Zamknij")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL PRZEGLĄDU TECHNICZNEGO / BHP */}
            {isInspectionModalOpen && selectedItem && (function () {
            var isBhp = (selectedItem.category || "").toUpperCase().includes("OCHRONA OSOBISTA") || (selectedItem.category || "").toUpperCase().includes("BHP");
            return (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 animate-fade-in border-2 border-purple-200">
                            <div className="flex justify-between items-center mb-4 border-b pb-3">
                                <div className="flex items-center gap-2">
                                    <span className="text-2xl">{isBhp ? "🦺" : "🔧"}</span>
                                    <h2 className="text-lg font-black text-slate-800 uppercase">
                                        {isBhp ? "Rejestracja Przeglądu BHP" : "Rejestracja Przeglądu Technicznego"}
                                    </h2>
                                </div>
                                <button onClick={function () { return setIsInspectionModalOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-800 font-bold">&times;</button>
                            </div>

                            <form onSubmit={handleRegisterInspection} className="space-y-4">
                                <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
                                    <p className="text-[10px] uppercase font-bold text-purple-600">Urządzenie / Sprzęt:</p>
                                    <p className="font-black text-slate-800 text-base">{selectedItem.name}</p>
                                    <div className="flex items-center justify-between mt-1 text-xs">
                                        <span className="font-mono font-bold text-purple-800">Nr Mag: {selectedItem.inventoryNumber || "BRAK"}</span>
                                        <span className="text-slate-500 font-bold">Interwał: {formatIntervalLabel(selectedItem.inspectionIntervalMonths)}</span>
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase">Data Wykonania Przeglądu</label>
                                    <input type="date" required value={inspectionDate} onChange={function (e) { return setInspectionDate(e.target.value); }} className="w-full p-3 border rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-purple-600"/>
                                </div>

                                {inspectionDate && (<div className="bg-green-50 p-3 rounded-xl border border-green-200 text-xs flex justify-between items-center">
                                        <span className="text-green-800 font-bold">Nowy termin następnego przeglądu:</span>
                                        <span className="font-mono font-black text-green-900 bg-green-200 px-2.5 py-1 rounded text-sm shadow-xs">
                                            {calculateNextInspectionDate(inspectionDate, selectedItem.inspectionIntervalMonths || 12)}
                                        </span>
                                    </div>)}

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase">Uwagi / Wynik Przeglądu (Opcjonalnie)</label>
                                    <textarea value={inspectionNotes} onChange={function (e) { return setInspectionNotes(e.target.value); }} placeholder="np. Pozytywny, wymieniono filtry i olej, gotowy do pracy..." className="w-full p-3 border rounded-xl text-xs h-20 outline-none focus:ring-2 focus:ring-purple-600"/>
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <button type="button" onClick={function () { return setIsInspectionModalOpen(false); }} className="flex-1 py-3 text-slate-500 border rounded-xl font-bold text-xs">Anuluj</button>
                                    <button type="submit" disabled={isInspectionSubmitting} className="flex-1 py-3 bg-purple-700 text-white font-black rounded-xl shadow-lg hover:bg-purple-800 text-xs">
                                        {isInspectionSubmitting ? "ZAPISYWANIE..." : "ZATWIERDŹ PRZEGLĄD"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>);
        })()}

            {/* MODAL SERWISOWY */}
            {isServiceModalOpen && selectedItem && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 animate-fade-in">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-black text-slate-800">🛠️ Wpis Serwisowy</h2>
                            <button onClick={function () { return setIsServiceModalOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-800">&times;</button>
                        </div>

                        <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
                            <p className="text-xs text-slate-500 uppercase font-bold mb-1">Wybrane urządzenie:</p>
                            <p className="font-bold text-slate-800">{selectedItem.name} <span className="text-blue-600 font-mono text-sm">(Nr: {selectedItem.inventoryNumber})</span></p>
                        </div>

                        <form onSubmit={handleServiceSubmit} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase mb-2">Data wpisu / wykonania serwisu:</label>
                                <input type="date" required value={serviceData.date} onChange={function (e) { return setServiceData(__assign(__assign({}, serviceData), { date: e.target.value })); }} className="w-full p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 font-bold bg-white text-sm"/>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase mb-2">Nowy status urządzenia:</label>
                                <select value={serviceData.newStatus} onChange={function (e) { return setServiceData(__assign(__assign({}, serviceData), { newStatus: e.target.value })); }} className="w-full p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 font-bold bg-white">
                                    <option value="sprawne">✅ Sprawne</option>
                                    <option value="do przeglądu">⚠️ Do przeglądu</option>
                                    <option value="uszkodzone">❌ Uszkodzone</option>
                                    <option value="złom">🗑️ Złom / Likwidacja</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase mb-2">Opis operacji / Co zostało zrobione? (Opcjonalnie):</label>
                                <textarea rows={3} placeholder="np. Wymieniono szczotki, wyczyszczono filtry..." value={serviceData.description} onChange={function (e) { return setServiceData(__assign(__assign({}, serviceData), { description: e.target.value })); }} className="w-full p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"/>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase mb-2">Koszt naprawy w PLN (Opcjonalnie):</label>
                                <input type="number" min="0" step="0.01" placeholder="np. 45.50" value={serviceData.cost} onChange={function (e) { return setServiceData(__assign(__assign({}, serviceData), { cost: e.target.value })); }} className="w-full p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"/>
                            </div>

                            <div className="flex gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={function () { return setIsServiceModalOpen(false); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                                <button type="submit" disabled={isServiceSubmitting} className="flex-1 py-3 bg-blue-600 text-white font-black rounded-xl hover:bg-blue-700 shadow-md transition disabled:opacity-50">
                                    {isServiceSubmitting ? "ZAPISYWANIE..." : "ZAPISZ WPIS"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL: NADAWANIE NUMERU MAGAZYNOWEGO */}
            {isAssignNumberOpen && selectedItem && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-sm p-6 animate-fade-in border-t-4 border-yellow-500">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-lg font-black text-slate-800">🏷️ Nadaj numer magazynowy</h2>
                            <button onClick={function () { return setIsAssignNumberOpen(false); }} className="text-2xl text-slate-400 hover:text-slate-800">&times;</button>
                        </div>

                        <div className="bg-slate-50 border p-4 rounded-xl mb-4 text-xs">
                            <span className="font-bold text-slate-400 uppercase">Nazwa urządzenia:</span>
                            <p className="font-bold text-slate-800 text-sm mt-0.5">{selectedItem.name}</p>
                            <p className="text-[10px] text-slate-400 mt-2">Cena zakupu: {selectedItem.purchasePrice} zł • FV: {selectedItem.invoiceNumber}</p>
                        </div>

                        <form onSubmit={handleAssignNumber} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Wpisz lub zeskanuj kod:</label>
                                <input required autoFocus type="text" placeholder="np. 254" value={newInvNumber} onChange={function (e) { return setNewInvNumber(e.target.value); }} className="w-full p-3 border-2 rounded-xl text-center font-bold text-xl outline-none focus:border-yellow-500 bg-slate-50 uppercase"/>
                            </div>

                            <p className="text-[10px] text-slate-400 text-center leading-relaxed">
                                Zatwierdzenie zmieni status na <span className="text-green-600 font-bold">SPRAWNE</span> i trwale przypisze ten kod do karty urządzenia w systemie.
                            </p>

                            <div className="flex gap-3 pt-4 border-t">
                                <button type="button" onClick={function () { return setIsAssignNumberOpen(false); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                                <button type="submit" disabled={isUploading || !newInvNumber.trim()} className="flex-1 py-3 bg-yellow-500 hover:bg-yellow-600 text-white font-black rounded-xl shadow-md transition disabled:opacity-50">
                                    {isUploading ? "Zapisywanie..." : "ZAPISZ KOD"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL: KOREKTA STANU (DLA SPRZĘTU BULK) */}
            {isAdjustModalOpen && adjustItem && (<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 animate-fade-in border-t-4 border-orange-500">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-black text-slate-800">⚙️ Korekta Stanu Magazynu</h2>
                            <button onClick={function () { setIsAdjustModalOpen(false); setAdjustItem(null); }} className="text-2xl text-slate-400 hover:text-slate-800">&times;</button>
                        </div>

                        <div className="bg-slate-50 border p-4 rounded-xl mb-6 text-xs">
                            <span className="font-bold text-slate-400 uppercase">Wybrany element:</span>
                            <p className="font-bold text-slate-800 text-sm mt-0.5">{adjustItem.name}</p>
                            <p className="text-[10px] text-slate-500 mt-2 font-semibold">
                                Obecny stan w systemie: <span className="text-blue-600">{adjustItem.availableQuantity}</span> (Dostępne) / <span className="text-slate-700">{adjustItem.totalQuantity}</span> (Suma)
                            </p>
                        </div>

                        {/* Zakładki wyboru ścieżki */}
                        <div className="flex bg-slate-100 p-1 rounded-xl mb-6 border">
                            <button type="button" onClick={function () { setAdjustType("PATH_A"); setAdjustQty(""); }} className={"flex-1 py-2 rounded-lg font-bold text-xs transition ".concat(adjustType === 'PATH_A' ? 'bg-white shadow text-orange-600' : 'text-slate-400')}>
                                📦 Ścieżka A (Dostawa/Odpis)
                            </button>
                            <button type="button" onClick={function () { setAdjustType("PATH_B"); setAdjustQty(""); }} className={"flex-1 py-2 rounded-lg font-bold text-xs transition ".concat(adjustType === 'PATH_B' ? 'bg-white shadow text-orange-600' : 'text-slate-400')}>
                                📋 Ścieżka B (Z Natury)
                            </button>
                        </div>

                        <form onSubmit={handleAdjustSubmit} className="space-y-5">
                            {adjustType === "PATH_A" ? (<>
                                    <div className="space-y-2">
                                        <label className="block text-xs font-bold text-slate-600 uppercase">Wybierz rodzaj zmiany:</label>
                                        <div className="flex gap-3">
                                            <button type="button" onClick={function () { return setPathAAction("ADD"); }} className={"flex-1 py-2.5 rounded-lg text-xs font-black border transition ".concat(pathAAction === 'ADD' ? 'bg-green-50 border-green-300 text-green-700' : 'bg-white border-slate-200 text-slate-500')}>
                                                ➕ Dodaj (Dostawa)
                                            </button>
                                            <button type="button" onClick={function () { return setPathAAction("SUBTRACT"); }} className={"flex-1 py-2.5 rounded-lg text-xs font-black border transition ".concat(pathAAction === 'SUBTRACT' ? 'bg-red-50 border-red-300 text-red-700' : 'bg-white border-slate-200 text-slate-500')}>
                                                ➖ Odejmij (Strata)
                                            </button>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="block text-xs font-bold text-slate-600 uppercase">
                                            {pathAAction === "ADD" ? "Ilość do dopisania na magazyn:" : "Ilość do odpisania z magazynu:"}
                                        </label>
                                        <input required type="number" min="1" value={adjustQty} onChange={function (e) { return setAdjustQty(e.target.value === "" ? "" : Number(e.target.value)); }} placeholder="np. 50" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-center text-lg bg-slate-50"/>
                                    </div>
                                    <p className="text-[10px] text-slate-400 leading-relaxed text-center">
                                        Zatwierdzenie zmieni **zarówno** ilość dostępną na magazynie, jak i całkowity stan sprzętu w systemie o wskazaną liczbę.
                                    </p>
                                </>) : (<>
                                    <div className="space-y-1.5">
                                        <label className="block text-xs font-bold text-slate-600 uppercase">
                                            Dokładna doliczona ilość na magazynie:
                                        </label>
                                        <input required type="number" min="0" value={adjustQty} onChange={function (e) { return setAdjustQty(e.target.value === "" ? "" : Number(e.target.value)); }} placeholder="np. 5" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-center text-lg bg-slate-50"/>
                                    </div>
                                    <div className="bg-orange-50 border border-orange-200 p-3 rounded-xl text-[10px] text-orange-800 leading-relaxed space-y-1">
                                        <p className="font-bold">💡 JAK TO ZADZIAŁA:</p>
                                        <p>1. Dostępna ilość na magazynie stanie się równa: <span className="font-bold">{adjustQty || 0} szt.</span></p>
                                        <p>2. Alokacje na budowach pozostaną nienaruszone.</p>
                                        <p>3. Nowa ilość całkowita zostanie wyliczona automatycznie.</p>
                                    </div>
                                </>)}

                            <div className="flex gap-3 pt-4 border-t">
                                <button type="button" onClick={function () { setIsAdjustModalOpen(false); setAdjustItem(null); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition">Anuluj</button>
                                <button type="submit" disabled={isAdjustSubmitting || !adjustQty} className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 text-white font-black rounded-xl shadow-md transition disabled:opacity-50">
                                    {isAdjustSubmitting ? "Zapisywanie..." : "Zatwierdź korektę"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL ZGŁOSZENIA SZKODY - ClaimInvestigationModal */}
            {investigationData && (<ClaimInvestigationModal_1.default isOpen={!!investigationData} onClose={function () { return setInvestigationData(null); }} onClaimCreated={function () {
                setInvestigationData(null);
                setSelectedItem(null);
                fetchItems();
            }} inventoryId={investigationData.inventoryId} inventoryName={investigationData.inventoryName} inventoryNumber={investigationData.inventoryNumber} siteName={investigationData.siteName} reportedByUid={(user === null || user === void 0 ? void 0 : user.uid) || ""} reportedByName={"".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName)} warehouseNotes={investigationData.warehouseNotes} declaredStatus={investigationData.declaredStatus}/>)}

            {/* MODAL: SZCZEGÓŁOWA HISTORIA BULK (PROTOKOŁY + BUDOWY) */}
            <BulkDetailedHistoryModal_1.default isOpen={isDetailedHistoryModalOpen} onClose={function () { return setIsDetailedHistoryModalOpen(false); }} item={detailedHistoryItem} protocols={detailedProtocols} loading={detailedLoading} sitesDictionary={sitesDictionary} onRefresh={function () { return detailedHistoryItem && openDetailedHistoryModal(detailedHistoryItem); }}/>

            {/* MODAL: Weryfikacja i czyszczenie zwróconego osprzętu */}
            {isCleanupModalOpen && (<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-fade-in border border-orange-200 flex flex-col max-h-[90vh]">
                        <div className="p-5 bg-orange-600 text-white flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <span className="text-2xl">🧹</span>
                                <div>
                                    <h3 className="text-lg font-black uppercase tracking-tight">Czyszczenie Zwróconego Osprzętu</h3>
                                    <p className="text-[11px] text-orange-200 font-bold">Sprawdź pozycje przed trwałym usunięciem z bazy Drobnicy</p>
                                </div>
                            </div>
                            <button onClick={function () { return setIsCleanupModalOpen(false); }} className="text-white text-3xl font-bold hover:text-orange-200 leading-none">&times;</button>
                        </div>

                        <div className="p-6 overflow-y-auto space-y-4 flex-1">
                            <div className="bg-orange-50 border border-orange-200 p-3.5 rounded-2xl text-xs text-orange-900 leading-relaxed flex items-start gap-2.5">
                                <span className="text-lg">💡</span>
                                <div>
                                    <p className="font-bold">Informacja dla Magazyniera:</p>
                                    <p className="text-[11px] text-orange-800">
                                        Poniższe pozycje to rozliczony zaległy osprzęt oraz wpisy jednorazowe, które posiadają obecnie <span className="font-bold">0 szt. na budowach</span>. Zostały w całości zwrócone. Odznacz elementy, których nie chcesz jeszcze usuwać z bazy.
                                    </p>
                                </div>
                            </div>

                            <div className="flex justify-between items-center px-1">
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                    Znaleziono pozycji: {cleanupItemsList.length} (Zaznaczono: {Object.values(selectedCleanupIds).filter(Boolean).length})
                                </span>
                                <button onClick={function () {
                var allSelected = Object.values(selectedCleanupIds).every(Boolean);
                var newSelected = {};
                cleanupItemsList.forEach(function (i) { newSelected[i.id] = !allSelected; });
                setSelectedCleanupIds(newSelected);
            }} className="text-xs font-bold text-orange-600 hover:underline">
                                    {Object.values(selectedCleanupIds).every(Boolean) ? "Odznacz wszystkie" : "Zaznacz wszystkie"}
                                </button>
                            </div>

                            <div className="space-y-2 max-h-80 overflow-y-auto pr-1 divide-y divide-slate-100">
                                {cleanupItemsList.map(function (item) {
                var totalAllocated = Object.values(item.allocations || {}).reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
                var isChecked = !!selectedCleanupIds[item.id];
                return (<label key={item.id} className={"flex items-start gap-3 p-3.5 border-2 rounded-2xl cursor-pointer transition ".concat(isChecked ? 'bg-orange-50/60 border-orange-300' : 'bg-slate-50 border-slate-200 opacity-60')}>
                                            <input type="checkbox" checked={isChecked} onChange={function (e) {
                    var _a;
                    return setSelectedCleanupIds(__assign(__assign({}, selectedCleanupIds), (_a = {}, _a[item.id] = e.target.checked, _a)));
                }} className="w-5 h-5 mt-0.5 text-orange-600 rounded border-slate-300 focus:ring-orange-500 cursor-pointer"/>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="font-bold text-sm text-slate-800 truncate">{item.name}</p>
                                                    <span className="font-mono text-xs font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded border border-orange-200 whitespace-nowrap">
                                                        {item.inventoryNumber || 'OSPRZĘT'}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] text-slate-500">
                                                    <span>Kategoria: <strong className="text-slate-700">{item.category || "Drobnica"}</strong></span>
                                                    <span>Magazyn / Razem: <strong className="text-slate-700">{item.availableQuantity} / {item.totalQuantity} {item.unit || "szt."}</strong></span>
                                                    <span className="text-green-700 font-bold bg-green-50 px-1.5 py-0.5 rounded border border-green-200">
                                                        ✓ Stan na budowach: {totalAllocated} szt.
                                                    </span>
                                                </div>
                                            </div>
                                        </label>);
            })}
                            </div>
                        </div>

                        <div className="p-5 border-t bg-slate-50 flex gap-3">
                            <button onClick={function () { return setIsCleanupModalOpen(false); }} className="w-1/3 py-3.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-sm transition">
                                ANULUJ
                            </button>
                            <button onClick={confirmCleanupSelected} disabled={isCleanupSubmitting || Object.values(selectedCleanupIds).filter(Boolean).length === 0} className="w-2/3 py-3.5 bg-orange-600 hover:bg-orange-700 text-white font-black rounded-xl text-sm shadow-lg disabled:bg-slate-300 transition">
                                {isCleanupSubmitting ? "USUWANIE..." : "USU\u0143 ZAZNACZONE POZYCJE (".concat(Object.values(selectedCleanupIds).filter(Boolean).length, ")")}
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* ================================================================= */}
            {/* MODAL: PANEL ZARZĄDZANIA KATEGORIAMI I ZDJĘCIAMI POGLĄDOWYMI      */}
            {/* ================================================================= */}
            {isCategoryManagerOpen && (<div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl my-8">
                        {/* Nagłówek */}
                        <div className="bg-gradient-to-r from-slate-800 to-slate-700 text-white px-8 py-6 rounded-t-3xl flex justify-between items-start">
                            <div>
                                <h2 className="text-2xl font-black tracking-tight">🗂️ Zarządzanie Kategoriami</h2>
                                <p className="text-slate-300 text-sm mt-1">Definiuj kategorie, podkategorie i przypisz zdjęcia poglądowe dla całych grup sprzętu.</p>
                            </div>
                            <button onClick={function () { return setIsCategoryManagerOpen(false); }} className="text-slate-300 hover:text-white text-2xl leading-none mt-1">✕</button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 min-h-[500px]">
                            {/* LEWA KOLUMNA: Lista kategorii */}
                            <div className="border-r border-slate-100 p-5 bg-slate-50/70">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest">Kategorie główne</h3>
                                    <span className="text-[10px] bg-slate-200 text-slate-500 font-bold px-2 py-0.5 rounded-full">{Object.keys(categoryTree).length}</span>
                                </div>

                                <div className="space-y-1 mb-4 max-h-80 overflow-y-auto pr-1">
                                    {Object.keys(categoryTree).map(function (cat) { return (<button key={cat} onClick={function () { setCmSelectedCat(cat); setCmImageUrlInput(managedCatImages[cat] || ""); }} className={"w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold transition ".concat(cmSelectedCat === cat
                    ? "bg-blue-600 text-white shadow-sm"
                    : "hover:bg-white hover:shadow-sm text-slate-700 border border-transparent hover:border-slate-200")}>
                                            <div className="flex items-center gap-2">
                                                {managedCatImages[cat] && (<img src={managedCatImages[cat]} className="w-6 h-6 rounded object-cover border border-white/30" alt=""/>)}
                                                <span className="truncate">{cat}</span>
                                                <span className={"ml-auto text-[10px] ".concat(cmSelectedCat === cat ? "text-blue-200" : "text-slate-400")}>
                                                    {(categoryTree[cat] || []).length} sub
                                                </span>
                                            </div>
                                        </button>); })}
                                </div>

                                {/* Dodaj nową kategorię */}
                                <div className="border-t pt-3">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-2">Dodaj nową kategorię</p>
                                    <div className="flex gap-1.5">
                                        <input value={cmNewCatInput} onChange={function (e) { return setCmNewCatInput(e.target.value); }} onKeyDown={function (e) {
                if (e.key === "Enter") {
                    e.preventDefault();
                    var cat_1 = cmNewCatInput.trim();
                    if (!cat_1 || categoryTree[cat_1])
                        return;
                    setCustomCategories(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[cat_1] = [], _a)));
                    });
                    setCmNewCatInput("");
                    setCmSelectedCat(cat_1);
                }
            }} placeholder="np. Wiertarki..." className="flex-1 text-xs p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-400"/>
                                        <button onClick={function () {
                var cat = cmNewCatInput.trim();
                if (!cat || categoryTree[cat])
                    return;
                setCustomCategories(function (prev) {
                    var _a;
                    return (__assign(__assign({}, prev), (_a = {}, _a[cat] = [], _a)));
                });
                setCmNewCatInput("");
                setCmSelectedCat(cat);
            }} className="px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition">
                                            Dodaj
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* ŚRODKOWA + PRAWA KOLUMNA: Podkategorie i zdjęcia */}
                            <div className="col-span-2 p-6">
                                {!cmSelectedCat ? (<div className="h-full flex flex-col items-center justify-center text-slate-400 text-center py-16">
                                        <div className="text-5xl mb-4">👈</div>
                                        <p className="font-bold">Kliknij kategorię po lewej</p>
                                        <p className="text-sm">aby zarządzać podkategoriami i zdjęciami</p>
                                    </div>) : (<div className="space-y-6">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-xl font-black text-slate-800">{cmSelectedCat}</h3>
                                            <button onClick={function () {
                    if (!confirm("Usun\u0105\u0107 kategori\u0119 \"".concat(cmSelectedCat, "\" z listy? (Nie usuwa sprz\u0119tu z bazy)")))
                        return;
                    setCustomCategories(function (prev) {
                        var next = __assign({}, prev);
                        delete next[cmSelectedCat];
                        return next;
                    });
                    setCmSelectedCat(null);
                }} className="text-xs text-red-400 hover:text-red-600 font-bold">
                                                Usuń kategorię
                                            </button>
                                        </div>

                                        {/* Zdjęcie dla kategorii */}
                                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
                                            <p className="text-[10px] font-black text-blue-600 uppercase mb-2">🖼️ Zdjęcie poglądowe dla całej kategorii</p>
                                            <div className="flex gap-3 items-start">
                                                {managedCatImages[cmSelectedCat] && (<img src={managedCatImages[cmSelectedCat]} className="w-20 h-20 object-cover rounded-xl border-2 border-blue-200 shadow" alt=""/>)}
                                                <div className="flex-1">
                                                    <input value={cmImageUrlInput} onChange={function (e) { return setCmImageUrlInput(e.target.value); }} placeholder="Wklej URL zdjęcia z internetu..." className="w-full text-xs p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-400 mb-2"/>
                                                    <div className="flex gap-2">
                                                        <button onClick={function () {
                    var url = cmImageUrlInput.trim();
                    if (!url)
                        return;
                    setManagedCatImages(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[cmSelectedCat] = url, _a)));
                    });
                    // Propaguj zdjęcie do wszystkich przedmiotów tej kategorii
                    var matchingItems = items.filter(function (i) { return i.category === cmSelectedCat && !i.imageUrl; });
                    if (matchingItems.length > 0) {
                        var batch_4 = (0, firestore_1.writeBatch)(config_1.db);
                        matchingItems.forEach(function (item) {
                            batch_4.update((0, firestore_1.doc)(config_1.db, "inventory", item.id), { imageUrl: url, isUsingTemplateImage: true });
                        });
                        batch_4.commit().then(function () { return fetchItems(); });
                    }
                    alert("\u2705 Zdj\u0119cie zapisano dla kategorii \"".concat(cmSelectedCat, "\"").concat(matchingItems.length > 0 ? " i przypisano do ".concat(matchingItems.length, " przedmiot\u00F3w bez zdj\u0119cia") : ""));
                }} className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700">
                                                            Zapisz zdjęcie
                                                        </button>
                                                        {managedCatImages[cmSelectedCat] && (<button onClick={function () { return setManagedCatImages(function (prev) { var n = __assign({}, prev); delete n[cmSelectedCat]; return n; }); }} className="px-3 py-1.5 text-red-400 text-xs font-bold border border-red-200 rounded-lg hover:bg-red-50">
                                                                Wyczyść
                                                            </button>)}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Podkategorie */}
                                        <div>
                                            <p className="text-[10px] font-black text-slate-500 uppercase mb-3">Podkategorie / Modele ({(categoryTree[cmSelectedCat] || []).length})</p>
                                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                                {(categoryTree[cmSelectedCat] || []).map(function (sub) {
                    var imgKey = "".concat(cmSelectedCat, "::").concat(sub);
                    return (<div key={sub} className="flex items-center gap-3 p-2.5 border border-slate-100 rounded-xl hover:border-slate-200 bg-white hover:shadow-sm transition">
                                                            {managedCatImages[imgKey] ? (<img src={managedCatImages[imgKey]} className="w-10 h-10 object-cover rounded-lg border" alt=""/>) : (<div className="w-10 h-10 rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-slate-300 text-lg">📷</div>)}
                                                            <div className="flex-1 min-w-0">
                                                                <p className="font-bold text-sm text-slate-700 truncate">{sub}</p>
                                                                {managedCatImages[imgKey] && (<p className="text-[10px] text-green-600 font-bold">✓ Zdjęcie przypisane</p>)}
                                                            </div>
                                                            <div className="flex gap-1.5">
                                                                <input className="text-[11px] p-1.5 border rounded-lg outline-none w-36 focus:ring-1 focus:ring-green-400" placeholder="URL zdjęcia..." defaultValue={managedCatImages[imgKey] || ""} onBlur={function (e) {
                            var url = e.target.value.trim();
                            if (url) {
                                setManagedCatImages(function (prev) {
                                    var _a;
                                    return (__assign(__assign({}, prev), (_a = {}, _a[imgKey] = url, _a)));
                                });
                            }
                        }}/>
                                                                <button onClick={function () {
                            if (!confirm("Usun\u0105\u0107 podkategori\u0119 \"".concat(sub, "\" z listy?")))
                                return;
                            setCustomCategories(function (prev) {
                                var _a;
                                return (__assign(__assign({}, prev), (_a = {}, _a[cmSelectedCat] = (prev[cmSelectedCat] || []).filter(function (s) { return s !== sub; }), _a)));
                            });
                        }} className="text-red-300 hover:text-red-500 text-sm font-bold px-1" title="Usuń podkategorię">
                                                                    ✕
                                                                </button>
                                                            </div>
                                                        </div>);
                })}
                                                {(categoryTree[cmSelectedCat] || []).length === 0 && (<p className="text-slate-400 text-sm text-center py-4">Brak podkategorii — dodaj pierwszą poniżej</p>)}
                                            </div>

                                            {/* Dodaj podkategorię */}
                                            <div className="flex gap-2 mt-3">
                                                <input value={cmNewSubInput} onChange={function (e) { return setCmNewSubInput(e.target.value); }} onKeyDown={function (e) {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        var sub_1 = cmNewSubInput.trim();
                        if (!sub_1)
                            return;
                        setCustomCategories(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[cmSelectedCat] = __spreadArray(__spreadArray([], (prev[cmSelectedCat] || []), true), [sub_1], false), _a)));
                        });
                        setCmNewSubInput("");
                    }
                }} placeholder="np. Szlifierka mała 125mm..." className="flex-1 text-sm p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-green-400"/>
                                                <button onClick={function () {
                    var sub = cmNewSubInput.trim();
                    if (!sub)
                        return;
                    setCustomCategories(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[cmSelectedCat] = __spreadArray(__spreadArray([], (prev[cmSelectedCat] || []), true), [sub], false), _a)));
                    });
                    setCmNewSubInput("");
                }} className="px-4 py-2.5 bg-green-600 text-white text-sm font-bold rounded-xl hover:bg-green-700 transition whitespace-nowrap">
                                                    + Dodaj
                                                </button>
                                            </div>
                                        </div>
                                    </div>)}
                            </div>
                        </div>

                        <div className="px-8 py-4 border-t bg-slate-50 rounded-b-3xl flex justify-between items-center">
                            <p className="text-xs text-slate-400">Kategorie i zdjęcia poglądowe są widoczne dla wszystkich użytkowników przy dodawaniu sprzętu.</p>
                            <button onClick={function () { return setIsCategoryManagerOpen(false); }} className="px-6 py-2.5 bg-slate-800 text-white font-bold rounded-xl text-sm hover:bg-slate-900 transition">
                                Gotowe
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* MODAL ZARZĄDZANIA REGUŁAMI AI (RULES SZEFA I MAGAZYNU - MODUŁOWY Z 12 KATEGORIAMI) */}
            {isRulesModalOpen && (function () {
            var _a;
            var selectedCategoryObj = categoriesList.find(function (c) { return c.id === selectedCategoryId; });
            return (<>
                        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in">
                        <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
                            {/* Nagłówek modalu */}
                            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white flex justify-between items-center">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-2xl">📜</span>
                                        <h2 className="text-lg sm:text-xl font-black tracking-tight">Kreator Reguł AI dla Zwrotów i Resztek</h2>
                                    </div>
                                    <p className="text-xs text-amber-200/80 mt-0.5">
                                        Wybierz dział i kategorię materiału, aby zdefiniować wytyczne weryfikacji dla AI
                                    </p>
                                </div>
                                <button onClick={function () { return setIsRulesModalOpen(false); }} className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg font-bold transition">
                                    ✕
                                </button>
                            </div>

                            {/* 1. PASEK WYBORU DZIAŁU / OBSZARU SYSTEMU (MODUŁOWOŚĆ) */}
                            <div className="bg-slate-950 px-6 py-2.5 flex items-center gap-2 overflow-x-auto border-b border-slate-800 text-xs font-bold scrollbar-thin">
                                <span className="text-slate-400 text-[10px] uppercase tracking-wider mr-1 shrink-0">Dział:</span>
                                <button type="button" onClick={function () { return setSelectedRulesDepartment("RESIDUALS"); }} className={"px-3 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0 transition ".concat(selectedRulesDepartment === "RESIDUALS"
                    ? "bg-amber-500 text-slate-950 font-black shadow-md"
                    : "text-slate-300 hover:bg-slate-800")}>
                                    <span>🧱</span> Pozostałości budowlane
                                </button>
                                <button type="button" disabled className="px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-slate-500 bg-slate-900/40 opacity-60 cursor-not-allowed shrink-0" title="Moduł w przygotowaniu">
                                    <span>🔧</span> Narzędzia (Wkrótce)
                                </button>
                                <button type="button" disabled className="px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-slate-500 bg-slate-900/40 opacity-60 cursor-not-allowed shrink-0" title="Moduł w przygotowaniu">
                                    <span>🏗️</span> Rusztowania (Wkrótce)
                                </button>
                                <button type="button" disabled className="px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-slate-500 bg-slate-900/40 opacity-60 cursor-not-allowed shrink-0" title="Moduł w przygotowaniu">
                                    <span>🚗</span> Flota (Wkrótce)
                                </button>
                            </div>

                            {/* 2. ZAKŁADKI RÓL: SZEF VS MAGAZYN */}
                            <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-2.5 gap-2">
                                <button type="button" onClick={function () { return setRulesTab("BOSS"); }} className={"px-5 py-2.5 rounded-t-xl text-xs font-black transition flex items-center gap-2 border-b-2 ".concat(rulesTab === "BOSS"
                    ? "bg-white text-amber-700 border-amber-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 border-transparent")}>
                                    <span>👔</span>
                                    <span>Reguły Szefa (Dyrekcja)</span>
                                    {canManageBossRules ? (<span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">Edycja</span>) : (<span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">Odczyt</span>)}
                                </button>

                                <button type="button" onClick={function () { return setRulesTab("WAREHOUSE"); }} className={"px-5 py-2.5 rounded-t-xl text-xs font-black transition flex items-center gap-2 border-b-2 ".concat(rulesTab === "WAREHOUSE"
                    ? "bg-white text-blue-700 border-blue-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 border-transparent")}>
                                    <span>📦</span>
                                    <span>Reguły Magazynu</span>
                                    {canManageWarehouseRules ? (<span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">Edycja</span>) : (<span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">Odczyt</span>)}
                                </button>

                                <button type="button" onClick={function () { return setRulesTab("CAPACITY"); }} className={"px-5 py-2.5 rounded-t-xl text-xs font-black transition flex items-center gap-2 border-b-2 ".concat(rulesTab === "CAPACITY"
                    ? "bg-white text-emerald-700 border-emerald-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 border-transparent")}>
                                    <span>📊</span>
                                    <span>Pojemność Magazynu</span>
                                    {canManageWarehouseRules ? (<span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">Edycja</span>) : (<span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">Odczyt</span>)}
                                </button>

                                <button type="button" onClick={function () { return setRulesTab("NO_PROTOCOL"); }} className={"px-5 py-2.5 rounded-t-xl text-xs font-black transition flex items-center gap-2 border-b-2 ".concat(rulesTab === "NO_PROTOCOL"
                    ? "bg-white text-purple-700 border-purple-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 border-transparent")}>
                                    <span>🔄</span>
                                    <span>Reguły Zwrotów Bez Protokołu</span>
                                    {canManageNoProtocolRules ? (<span className="text-[9px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-bold">Edycja</span>) : (<span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">Odczyt</span>)}
                                </button>
                            </div>

                            {/* 3. CIAŁO MODALU: DWUKOLUMNOWY UKŁAD (KATEGORIE + EDYTOR) LUB WIDOK MIEJSC SKŁADOWANIA */}
                            {isLoadingRules ? (<div className="py-20 text-center text-slate-400 font-bold animate-pulse flex-1 flex items-center justify-center">
                                    Wczytywanie reguł z bazy PESAM...
                                </div>) : rulesTab === "CAPACITY" ? (<div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
                                    {/* Nagłówek sekcji */}
                                    <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200 rounded-2xl p-5 shadow-xs">
                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                            <div className="flex items-start gap-3.5">
                                                <div className="text-3xl p-2.5 rounded-2xl bg-emerald-100/80 border border-emerald-300 shrink-0">📍</div>
                                                <div>
                                                    <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                                                        <span>Miejsca Składowania i Pojemność Magazynu</span>
                                                        <span className="text-[10px] bg-emerald-200/80 text-emerald-900 px-2.5 py-0.5 rounded-full font-bold">Jednostki Paletowe (JPP)</span>
                                                    </h3>
                                                    <p className="text-xs text-emerald-800/90 mt-1 max-w-2xl leading-relaxed">
                                                        Zdefiniuj fizyczne strefy magazynu (np. <strong>Plac Zewnętrzny</strong>, <strong>Magazyn Farb i Chemii</strong>, <strong>Hala Główna</strong>) i przypisz do nich kategorie materiałów. 
                                                        Gdy kierowca zwróci pustaki czy farby, AI przypisze je do odpowiedniego miejsca i poinformuje o stanie zapełnienia.
                                                    </p>
                                                </div>
                                            </div>
                                            {canManageWarehouseRules && (<button type="button" onClick={handleOpenAddLocation} className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md hover:shadow-lg transition flex items-center gap-2 shrink-0 active:scale-95">
                                                    <span className="text-base leading-none">➕</span>
                                                    <span>Dodaj Miejsce Składowania</span>
                                                </button>)}
                                        </div>
                                    </div>

                                    {/* Pasek KPI */}
                                    {(function () {
                        var totalCapacity = storageLocations.reduce(function (s, l) { return s + (l.totalCapacity || 0); }, 0);
                        var totalOccupied = storageLocations.reduce(function (s, l) { return s + (l.currentOccupied || 0); }, 0);
                        var globalPct = totalCapacity > 0 ? Math.round((totalOccupied / totalCapacity) * 100) : 0;
                        var freeSlots = Math.max(0, parseFloat((totalCapacity - totalOccupied).toFixed(1)));
                        var assignedCatIds = new Set(storageLocations.flatMap(function (l) { return l.categories || []; }));
                        var unassignedCats = categoriesList.filter(function (c) { return !assignedCatIds.has(c.id); });
                        return (<>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
                                                        <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Strefy Składowania</div>
                                                        <div className="text-xl font-black text-slate-900">{storageLocations.length} <span className="text-xs font-normal text-slate-400">miejsc</span></div>
                                                    </div>
                                                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
                                                        <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Łączna Pojemność</div>
                                                        <div className="text-xl font-black text-emerald-700">{totalCapacity} <span className="text-xs font-normal text-slate-400">JPP / palet</span></div>
                                                    </div>
                                                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
                                                        <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Aktualnie Zajęte</div>
                                                        <div className="text-xl font-black text-slate-900">{totalOccupied} <span className="text-xs font-normal text-slate-400">JPP</span></div>
                                                    </div>
                                                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
                                                        <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Średnie Zapełnienie</div>
                                                        <div className={"text-xl font-black ".concat(globalPct >= 85 ? "text-red-600" : globalPct >= 70 ? "text-amber-600" : "text-emerald-600")}>
                                                            {globalPct}% <span className="text-xs font-normal text-slate-400">({freeSlots} wolnych)</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Ostrzeżenie o nieprzypisanych kategoriach */}
                                                {unassignedCats.length > 0 && (<div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-3">
                                                        <div className="text-lg">ℹ️</div>
                                                        <div className="flex-1">
                                                            <div className="text-xs font-black text-amber-900 mb-1">
                                                                Kategorie resztek jeszcze nieprzypisane do żadnego miejsca ({unassignedCats.length}):
                                                            </div>
                                                            <div className="flex flex-wrap gap-1.5 mt-1">
                                                                {unassignedCats.map(function (c) { return (<span key={c.id} className="text-[11px] bg-white border border-amber-300 text-amber-900 px-2 py-0.5 rounded-lg font-bold flex items-center gap-1 shadow-2xs">
                                                                        <span>{c.icon}</span>
                                                                        <span>{c.name}</span>
                                                                    </span>); })}
                                                            </div>
                                                            <p className="text-[11px] text-amber-700 mt-1.5">
                                                                Kliknij „Edytuj” na odpowiednim miejscu lub stwórz nową strefę, aby AI wiedziało gdzie trafiają te materiały.
                                                            </p>
                                                        </div>
                                                    </div>)}

                                                {/* Lista kart Miejsc Składowania */}
                                                <div className="space-y-3">
                                                    <div className="flex items-center justify-between">
                                                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                            <span>📦</span>
                                                            <span>Zdefiniowane Miejsca Składowania ({storageLocations.length})</span>
                                                        </h4>
                                                    </div>

                                                    {storageLocations.length === 0 ? (<div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-3">
                                                            <div className="text-4xl">🏢</div>
                                                            <div className="text-sm font-bold text-slate-700">Brak zdefiniowanych miejsc składowania</div>
                                                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                                                                Dodaj pierwsze miejsce (np. Plac zewnętrzny na pustaki i kable lub regał na farby i chemię).
                                                            </p>
                                                            {canManageWarehouseRules && (<button type="button" onClick={handleOpenAddLocation} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm transition inline-flex items-center gap-1.5">
                                                                    <span>➕</span>
                                                                    <span>Dodaj Pierwsze Miejsce</span>
                                                                </button>)}
                                                        </div>) : (<div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                                            {storageLocations.map(function (loc) {
                                    var fillPct = loc.totalCapacity > 0
                                        ? Math.round(((loc.currentOccupied || 0) / loc.totalCapacity) * 100)
                                        : 0;
                                    var isCritical = fillPct >= (loc.criticalThreshold || 85);
                                    var isAlert = fillPct >= (loc.alertThreshold || 70) && !isCritical;
                                    var freeSlots = Math.max(0, parseFloat((loc.totalCapacity - (loc.currentOccupied || 0)).toFixed(2)));
                                    return (<div key={loc.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5 shadow-xs hover:border-slate-300 transition flex flex-col justify-between">
                                                                        <div className="space-y-3">
                                                                            {/* Nagłówek miejsca */}
                                                                            <div className="flex items-start justify-between gap-3">
                                                                                <div className="flex items-start gap-2.5">
                                                                                    <div className="text-2xl p-2 rounded-xl bg-slate-100 border border-slate-200 shrink-0">📍</div>
                                                                                    <div>
                                                                                        <h5 className="text-sm font-black text-slate-900 leading-tight">{loc.name}</h5>
                                                                                        {loc.description && (<p className="text-xs text-slate-500 mt-0.5 leading-snug">{loc.description}</p>)}
                                                                                    </div>
                                                                                </div>
                                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                                    {canManageWarehouseRules && (<>
                                                                                            <button type="button" onClick={function () { return handleEditLocation(loc); }} className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg text-xs font-bold transition flex items-center gap-1 border border-slate-200" title="Edytuj to miejsce">
                                                                                                <span>✏️</span>
                                                                                                <span className="hidden sm:inline">Edytuj</span>
                                                                                            </button>
                                                                                            <button type="button" onClick={function () { return handleDeleteLocation(loc.id, loc.name); }} className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg text-xs font-bold transition flex items-center gap-1 border border-red-200" title="Usuń to miejsce">
                                                                                                <span>🗑️</span>
                                                                                            </button>
                                                                                        </>)}
                                                                                </div>
                                                                            </div>

                                                                            {/* Pasek postępu zapełnienia */}
                                                                            <div className="space-y-1.5">
                                                                                <div className="flex items-center justify-between text-xs font-bold">
                                                                                    <div className="flex items-center gap-1.5">
                                                                                        <span className="text-slate-600">Zapełnienie:</span>
                                                                                        <span className={"px-2 py-0.5 rounded-md text-[11px] font-black ".concat(isCritical
                                            ? "bg-red-100 text-red-700 border border-red-200"
                                            : isAlert
                                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                                : "bg-emerald-100 text-emerald-800 border border-emerald-200")}>
                                                                                            {fillPct}%
                                                                                        </span>
                                                                                    </div>
                                                                                    <div className="text-slate-500 text-[11px]">
                                                                                        <strong>{loc.currentOccupied}</strong> / {loc.totalCapacity} JPP
                                                                                        <span className="text-slate-400 ml-1">({freeSlots} wolnych)</span>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200 p-0.5">
                                                                                    <div className={"h-full rounded-full transition-all duration-500 ".concat(isCritical
                                            ? "bg-gradient-to-r from-red-500 to-rose-600 animate-pulse"
                                            : isAlert
                                                ? "bg-gradient-to-r from-amber-400 to-orange-500"
                                                : "bg-gradient-to-r from-emerald-400 to-teal-500")} style={{ width: "".concat(Math.min(fillPct, 100), "%") }}/>
                                                                                </div>

                                                                                {isCritical && (<div className="flex items-center gap-1.5 text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                                                                                        <span>🚨</span>
                                                                                        <span>Przekroczono próg krytyczny ({loc.criticalThreshold || 85}%)! Brak wolnego miejsca.</span>
                                                                                    </div>)}
                                                                                {isAlert && !isCritical && (<div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                                                                                        <span>⚠️</span>
                                                                                        <span>Zbliża się do limitu (próg ostrzeżenia {loc.alertThreshold || 70}%).</span>
                                                                                    </div>)}
                                                                            </div>

                                                                            {/* Szybka zmiana zajęcia */}
                                                                            <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200 gap-2 flex-wrap">
                                                                                <span className="text-[11px] font-bold text-slate-700">Aktualnie zajęte:</span>
                                                                                <div className="flex items-center gap-1">
                                                                                    <button type="button" onClick={function () { return handleQuickUpdateOccupied(loc.id, -1); }} disabled={!canManageWarehouseRules || (loc.currentOccupied || 0) <= 0} className="w-7 h-7 bg-white hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-300 font-bold text-xs flex items-center justify-center transition disabled:opacity-30" title="-1 JPP">
                                                                                        -1
                                                                                    </button>
                                                                                    <button type="button" onClick={function () { return handleQuickUpdateOccupied(loc.id, -0.5); }} disabled={!canManageWarehouseRules || (loc.currentOccupied || 0) <= 0} className="px-1.5 h-7 bg-white hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-300 font-bold text-[10px] flex items-center justify-center transition disabled:opacity-30" title="-0.5 JPP">
                                                                                        -0.5
                                                                                    </button>
                                                                                    <input type="number" min="0" step="0.1" value={loc.currentOccupied} onChange={function (e) { return handleQuickUpdateOccupied(loc.id, parseFloat(e.target.value) || 0, true); }} disabled={!canManageWarehouseRules} className="w-16 text-center py-1 text-xs font-black border border-slate-300 rounded-lg bg-white"/>
                                                                                    <span className="text-[10px] font-bold text-slate-500 mr-1">JPP</span>
                                                                                    <button type="button" onClick={function () { return handleQuickUpdateOccupied(loc.id, 0.5); }} disabled={!canManageWarehouseRules} className="px-1.5 h-7 bg-white hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-300 font-bold text-[10px] flex items-center justify-center transition disabled:opacity-30" title="+0.5 JPP">
                                                                                        +0.5
                                                                                    </button>
                                                                                    <button type="button" onClick={function () { return handleQuickUpdateOccupied(loc.id, 1); }} disabled={!canManageWarehouseRules} className="w-7 h-7 bg-white hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-300 font-bold text-xs flex items-center justify-center transition disabled:opacity-30" title="+1 JPP">
                                                                                        +1
                                                                                    </button>
                                                                                </div>
                                                                            </div>

                                                                            {/* Przypisane kategorie */}
                                                                            <div className="space-y-1.5 pt-1">
                                                                                <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                                                                    Składowane kategorie ({(loc.categories || []).length}):
                                                                                </div>
                                                                                <div className="flex flex-wrap gap-1.5">
                                                                                    {(!loc.categories || loc.categories.length === 0) ? (<span className="text-xs text-slate-400 italic">Brak przypisanych kategorii – kliknij Edytuj aby przypisać.</span>) : (loc.categories.map(function (catId) {
                                            var cat = categoriesList.find(function (c) { return c.id === catId; });
                                            return (<span key={catId} className="text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded-lg font-medium flex items-center gap-1 shadow-2xs">
                                                                                                    <span>{(cat === null || cat === void 0 ? void 0 : cat.icon) || "📦"}</span>
                                                                                                    <span>{(cat === null || cat === void 0 ? void 0 : cat.name) || catId}</span>
                                                                                                </span>);
                                        }))}
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        {/* Metadane */}
                                                                        {loc.updatedAt && loc.updatedBy && (<div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                                                                                Ost. zmiana: <strong>{loc.updatedBy}</strong> ({loc.updatedAt})
                                                                            </div>)}
                                                                    </div>);
                                })}
                                                        </div>)}
                                                </div>
                                            </>);
                    })()}

                                    {/* Tabela przeliczników JPP */}
                                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                                        <h4 className="text-xs font-black text-slate-800 flex items-center gap-2">
                                            <span>📐</span>
                                            <span>Przelicznik Jednostek Paletowych (JPP) – ściąga informacyjna</span>
                                        </h4>
                                        <p className="text-xs text-slate-500">
                                            Użyj poniższych orientacyjnych przeliczników do szacowania ile miejsca paletowego (JPP) zajmuje towar:
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                            {[
                        { label: "Worek 25kg", jpp: "0.05" },
                        { label: "Worek 50kg", jpp: "0.08" },
                        { label: "Paleta pełna", jpp: "1.00" },
                        { label: "Karton", jpp: "0.03" },
                        { label: "Beczka 200L", jpp: "0.30" },
                        { label: "Rolka (membrana)", jpp: "0.10" },
                        { label: "Sztuka (płyta GK)", jpp: "0.02" },
                        { label: "Wiązka (profile)", jpp: "0.25" },
                    ].map(function (item) { return (<div key={item.label} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                                    <div className="text-[10px] font-bold text-slate-600 mb-0.5">{item.label}</div>
                                                    <div className="text-sm font-black text-emerald-600">{item.jpp} JPP</div>
                                                </div>); })}
                                        </div>
                                    </div>
                                </div>) : (<div className="flex-1 overflow-hidden flex flex-col md:flex-row">
                                    {/* Lewa kolumna: Lista 12 kategorii + Ogólne */}
                                    <div className="w-full md:w-80 border-r border-slate-200 bg-slate-50 overflow-y-auto p-3 space-y-1.5 shrink-0 max-h-[35vh] md:max-h-none">
                                        <div className="flex items-center justify-between px-2 py-1">
                                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                                                Kategorie materiałów ({categoriesList.length}):
                                            </p>
                                            {(canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules) && (<button type="button" onClick={function () { return setIsAddingCategory(function (prev) { return !prev; }); }} className="text-[10px] text-amber-700 hover:text-amber-900 font-bold bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded transition flex items-center gap-1">
                                                    <span>+</span> Dodaj
                                                </button>)}
                                        </div>

                                        {/* Formularz dodawania nowej kategorii głównej */}
                                        {isAddingCategory && (<div className="p-3 bg-white rounded-xl border-2 border-amber-400 shadow-md space-y-2 mb-2 animate-fade-in">
                                                <p className="text-[11px] font-black text-slate-800 uppercase tracking-wide">
                                                    ➕ Nowa Kategoria Główna
                                                </p>
                                                <div className="flex gap-2">
                                                    <input type="text" value={newCatIcon} onChange={function (e) { return setNewCatIcon(e.target.value); }} placeholder="📦" maxLength={3} className="w-10 text-center p-1.5 border rounded-lg text-sm bg-slate-50 font-bold" title="Ikonka / Emoji kategorii"/>
                                                    <input type="text" value={newCatName} onChange={function (e) { return setNewCatName(e.target.value); }} placeholder="Nazwa kategorii (np. Dachówki)" className="flex-1 p-1.5 border rounded-lg text-xs bg-slate-50 font-bold text-slate-800 outline-none focus:border-amber-500"/>
                                                </div>
                                                <input type="text" value={newCatDesc} onChange={function (e) { return setNewCatDesc(e.target.value); }} placeholder="Krótki opis materiałów..." className="w-full p-1.5 border rounded-lg text-xs bg-slate-50 text-slate-600 outline-none focus:border-amber-500"/>
                                                <div className="flex justify-end gap-1.5 pt-1">
                                                    <button type="button" onClick={function () { return setIsAddingCategory(false); }} className="text-[11px] px-2.5 py-1 text-slate-500 hover:text-slate-800 font-bold rounded">
                                                        Anuluj
                                                    </button>
                                                    <button type="button" onClick={handleCreateCategory} className="text-[11px] px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-lg shadow-sm transition">
                                                        Utwórz
                                                    </button>
                                                </div>
                                            </div>)}

                                        {/* Karta: Ogólne wytyczne działu */}
                                        <button type="button" onClick={function () { return setSelectedCategoryId("ALL"); }} className={"w-full text-left p-3 rounded-xl transition flex items-center justify-between border ".concat(selectedCategoryId === "ALL"
                        ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-600 shadow-md font-bold"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100")}>
                                            <div className="flex items-center gap-2">
                                                <span className="text-base">📋</span>
                                                <span className="text-xs">{rulesTab === "NO_PROTOCOL" ? "Ogólne reguły zwrotów" : "Ogólne zasady działu"}</span>
                                            </div>
                                            {((_a = (rulesTab === "BOSS" ? bossRulesText : rulesTab === "WAREHOUSE" ? warehouseRulesText : noProtocolRulesText)) === null || _a === void 0 ? void 0 : _a.trim()) && (<span className={"w-2.5 h-2.5 rounded-full ".concat(selectedCategoryId === "ALL" ? "bg-white" : "bg-emerald-500")} title="Zdefiniowano regułę ogólną"/>)}
                                        </button>

                                        {/* Lista Kategorii (dynamiczna) */}
                                        {categoriesList.map(function (cat) {
                        var _a, _b, _c;
                        var hasRule = Boolean(rulesTab === "BOSS"
                            ? (_a = bossCategoryRules[cat.id]) === null || _a === void 0 ? void 0 : _a.trim()
                            : rulesTab === "WAREHOUSE"
                                ? (_b = warehouseCategoryRules[cat.id]) === null || _b === void 0 ? void 0 : _b.trim()
                                : (_c = noProtocolCategoryRules[cat.id]) === null || _c === void 0 ? void 0 : _c.trim());
                        var isSelected = selectedCategoryId === cat.id;
                        return (<button key={cat.id} type="button" onClick={function () { return setSelectedCategoryId(cat.id); }} className={"w-full text-left p-2.5 rounded-xl transition flex items-center justify-between border ".concat(isSelected
                                ? "bg-slate-900 text-white border-slate-950 shadow-md font-bold"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100")}>
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span className="text-lg">{cat.icon}</span>
                                                        <div className="truncate text-xs">
                                                            <p className="font-bold truncate">{cat.name}</p>
                                                            <p className={"text-[10px] truncate ".concat(isSelected ? "text-slate-300" : "text-slate-400")}>
                                                                {cat.subcategories && cat.subcategories.length > 0
                                ? "".concat(cat.subcategories.slice(0, 2).join(", "), "...")
                                : "Brak podpozycji"}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    {hasRule && (<span className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded font-black shrink-0">
                                                            ✓ Reguła
                                                        </span>)}
                                                </button>);
                    })}
                                    </div>

                                    {/* Prawa kolumna: Edytor wybranej reguły */}
                                    <div className="flex-1 p-5 sm:p-6 overflow-y-auto space-y-4 bg-white">
                                        {selectedCategoryObj ? (
                    /* Widok konkretnej kategorii */
                    <div className="space-y-4">
                                                <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-3xl p-2 rounded-2xl bg-slate-100">{selectedCategoryObj.icon}</span>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <h3 className="text-base sm:text-lg font-black text-slate-900">{selectedCategoryObj.name}</h3>
                                                                {(canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules) && (<button type="button" onClick={function () { return handleDeleteCategory(selectedCategoryObj.id, selectedCategoryObj.name); }} className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-0.5 rounded transition" title="Usuń tę kategorię">
                                                                        🗑️ Usuń kategorię
                                                                    </button>)}
                                                            </div>
                                                            <p className="text-xs text-slate-500">{selectedCategoryObj.description}</p>
                                                        </div>
                                                    </div>
                                                    <span className={"text-xs px-3 py-1 rounded-xl font-bold border ".concat(rulesTab === "BOSS"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : rulesTab === "WAREHOUSE"
                                ? "bg-blue-50 text-blue-800 border-blue-200"
                                : "bg-purple-50 text-purple-800 border-purple-200")}>
                                                        {rulesTab === "BOSS" ? "👔 Wytyczna Szefa / Dyrekcji" : rulesTab === "WAREHOUSE" ? "📦 Wytyczna Magazynu" : "🔄 Reguła Zwrotów Bez Protokołu"}
                                                    </span>
                                                </div>

                                                {/* Podpozycje (subcategories) objęte tą grupą z możliwością dodawania i usuwania */}
                                                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                                                    <div className="flex items-center justify-between flex-wrap gap-1">
                                                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                                                            Podpozycje przypisywane do tej kategorii ({selectedCategoryObj.subcategories.length}):
                                                        </label>
                                                        <span className="text-[11px] text-slate-400 font-medium">Kliknij × aby usunąć lub wpisz nową poniżej</span>
                                                    </div>

                                                    <div className="flex flex-wrap gap-1.5 items-center">
                                                        {selectedCategoryObj.subcategories.map(function (sub) { return (<span key={sub} className="text-xs bg-white text-slate-800 pl-2.5 pr-1.5 py-1 rounded-lg border border-slate-200 font-medium shadow-2xs flex items-center gap-1.5 group hover:border-red-300 transition">
                                                                <span>• {sub}</span>
                                                                {(canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules) && (<button type="button" onClick={function () { return handleRemoveSubcategory(selectedCategoryObj.id, sub); }} className="text-slate-400 hover:text-red-600 font-black rounded-full hover:bg-red-50 w-4 h-4 flex items-center justify-center transition text-xs" title={"Usu\u0144 podkategori\u0119 \"".concat(sub, "\"")}>
                                                                        &times;
                                                                    </button>)}
                                                            </span>); })}

                                                        {/* Input dodawania nowej podkategorii */}
                                                        {(canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules) && (<div className="flex items-center gap-1">
                                                                <input type="text" placeholder="+ Nowa podkategoria..." value={newSubcategoryText} onChange={function (e) { return setNewSubcategoryText(e.target.value); }} onKeyDown={function (e) {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddSubcategory(selectedCategoryObj.id);
                                }
                            }} className="text-xs px-2.5 py-1 rounded-lg border border-dashed border-slate-300 bg-white placeholder-slate-400 text-slate-800 outline-none focus:border-amber-500 font-medium w-44"/>
                                                                <button type="button" onClick={function () { return handleAddSubcategory(selectedCategoryObj.id); }} className="text-xs bg-slate-900 hover:bg-slate-800 text-white font-bold px-2.5 py-1 rounded-lg transition">
                                                                    + Dodaj
                                                                </button>
                                                            </div>)}
                                                    </div>

                                                    <p className="text-[11px] text-slate-400 italic">
                                                        {rulesTab === "NO_PROTOCOL"
                            ? "Gdy magazynier wymieni którąś z tych rzeczy, asystent głosowy AI zweryfikuje poniższe reguły zwrotu bez protokołu i dopyta o wymagania."
                            : "Gdy kierowca wymieni w nagraniu którąś z powyższych rzeczy, AI dopasuje ją do tej kategorii i zastosuje poniższą regułę."}
                                                    </p>
                                                </div>

                                                {/* Textarea reguły */}
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <label className="font-bold text-slate-800">
                                                            Treść reguły {rulesTab === "BOSS" ? "Szefa" : rulesTab === "WAREHOUSE" ? "Magazynu" : "Zwrotu Bez Protokołu"} dla: <span className="text-amber-700">{selectedCategoryObj.name}</span>
                                                        </label>
                                                    </div>

                                                    <textarea value={getCurrentRuleValue()} onChange={function (e) { return updateCurrentCategoryRule(e.target.value); }} disabled={rulesTab === "BOSS" ? !canManageBossRules : rulesTab === "WAREHOUSE" ? !canManageWarehouseRules : !canManageNoProtocolRules} rows={6} placeholder={rulesTab === "NO_PROTOCOL"
                            ? "Wpisz wytyczne weryfikacji dla ".concat(selectedCategoryObj.name, ", o kt\u00F3re AI zapyta magazyniera na placu, np.:\n- Czy deski/drewno s\u0105 pospinane ta\u015Bmami i posegregowane wg d\u0142ugo\u015Bci?\n- Czy materia\u0142 nie ma niebezpiecznych gwo\u017Adzi i nadaje si\u0119 do magazynowania?\n- Magazynier musi potwierdzi\u0107 stan spi\u0119cia przed zatwierdzeniem zwrotu.")
                            : "Wpisz szczeg\u00F3\u0142owe wytyczne dla kategorii ".concat(selectedCategoryObj.name, ", np.:\n- Warunki przyj\u0119cia na magazyn (np. tylko pe\u0142ne lub szczelnie zabezpieczone worki)...\n- Dopuszczalny stan (np. max 1 miesi\u0105c od otwarcia, brak zbryle\u0144)...\n- Kiedy traktowa\u0107 jako odpad/z\u0142om do utylizacji...")} className={"w-full p-4 rounded-2xl border text-sm leading-relaxed outline-none transition font-sans ".concat((rulesTab === "BOSS" ? canManageBossRules : rulesTab === "WAREHOUSE" ? canManageWarehouseRules : canManageNoProtocolRules)
                            ? "border-slate-300 focus:ring-2 focus:ring-amber-500 bg-white"
                            : "border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed")}/>
                                                </div>
                                            </div>) : (
                    /* Widok ogólnych wytycznych dla całego działu */
                    <div className="space-y-4">
                                                <div className="pb-3 border-b border-slate-100">
                                                    <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                                                        <span>📋</span> {rulesTab === "NO_PROTOCOL" ? "Reguły i Wytyczne AI dla Zwrotów Bez Protokołu" : "Ogólne Zasady Działu: Pozostałości Budowlane"}
                                                    </h3>
                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                        {rulesTab === "NO_PROTOCOL"
                            ? "Te wytyczne sterują asystentem głosowym na placu: AI dopytuje o brakujące dane (budowa, kierowca) oraz sprawdza zasady odbioru."
                            : "Te zasady są nadrzędne i obowiązują dla wszystkich zwracanych z budowy materiałów i odpadów."}
                                                    </p>
                                                </div>

                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <label className="font-bold text-slate-800">
                                                            Ogólna wytyczna {rulesTab === "BOSS" ? "Dyrekcji (Szefa)" : rulesTab === "WAREHOUSE" ? "Magazynu" : "Zwrotów Bez Protokołu"}:
                                                        </label>
                                                        {(function () {
                            var meta = rulesTab === "BOSS" ? bossRulesMeta : rulesTab === "WAREHOUSE" ? warehouseRulesMeta : noProtocolRulesMeta;
                            if (!(meta === null || meta === void 0 ? void 0 : meta.updatedAt))
                                return null;
                            return (<span className="text-[11px] text-slate-400">
                                                                    Ostatnia zmiana: <strong>{meta.updatedBy || "Użytkownik"}</strong> ({meta.updatedAt})
                                                                </span>);
                        })()}
                                                    </div>

                                                    <textarea value={getCurrentRuleValue()} onChange={function (e) { return updateCurrentCategoryRule(e.target.value); }} disabled={rulesTab === "BOSS" ? !canManageBossRules : rulesTab === "WAREHOUSE" ? !canManageWarehouseRules : !canManageNoProtocolRules} rows={7} placeholder={rulesTab === "NO_PROTOCOL"
                            ? "Wpisz og\u00F3lne zasady wsp\u00F3lne dla zwrot\u00F3w bez protoko\u0142u, np.:\n- Wymagane podanie nazwy budowy \u017Ar\u00F3d\u0142owej i nazwiska kierowcy.\n- Je\u015Bli magazynier podaje deski/drewno \u2013 AI pyta, czy s\u0105 pospinane i posegregowane.\n- Przy braku spe\u0142nienia regu\u0142 AI odnotowuje zastrze\u017Cenia magazyniera w uwagach zwrotu."
                            : "Wpisz og\u00F3lne zasady wsp\u00F3lne dla wszystkich resztek, np.:\n- Wszystkie materia\u0142y musz\u0105 by\u0107 posegregowane i zabezpieczone przed deszczem.\n- Odpady niebezpieczne (farby, rozpuszczalniki) zg\u0142asza\u0107 z oznaczeniem utylizacji.\n- Ka\u017Cda zwracana resztka ma by\u0107 zwa\u017Cona lub policzona w miar\u0119 mo\u017Cliwo\u015Bci."} className={"w-full p-4 rounded-2xl border text-sm leading-relaxed outline-none transition font-sans ".concat((rulesTab === "BOSS" ? canManageBossRules : rulesTab === "WAREHOUSE" ? canManageWarehouseRules : canManageNoProtocolRules)
                            ? "border-slate-300 focus:ring-2 focus:ring-amber-500 bg-white"
                            : "border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed")}/>
                                                </div>
                                            </div>)}

                                        {/* Komunikat o braku uprawnień */}
                                        {((rulesTab === "BOSS" && !canManageBossRules) || (rulesTab === "WAREHOUSE" && !canManageWarehouseRules) || (rulesTab === "NO_PROTOCOL" && !canManageNoProtocolRules)) && (<p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
                                                🔒 Tryb podglądu. Nie posiadasz uprawnienia do edycji wytycznych dla roli: <strong>{rulesTab === "BOSS" ? "Szef / Dyrekcja" : rulesTab === "WAREHOUSE" ? "Magazyn" : "Zwroty Bez Protokołu"}</strong>.
                                            </p>)}
                                    </div>
                                </div>)}

                            {/* Stopka modalu */}
                            <div className="px-6 py-4 border-t bg-slate-50 flex justify-between items-center flex-wrap gap-2">
                                <p className="text-xs text-slate-500">
                                    Wytyczne są automatycznie przekazywane modelowi AI analizującemu nagrania kierowców.
                                </p>
                                <div className="flex gap-2">
                                    <button type="button" onClick={function () { return setIsRulesModalOpen(false); }} className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm transition">
                                        Zamknij
                                    </button>
                                    {(canManageBossRules || canManageWarehouseRules || canManageNoProtocolRules) && (<button type="button" onClick={handleSaveRules} disabled={isSavingRules} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black text-sm shadow-md active:scale-95 transition disabled:opacity-50">
                                            {isSavingRules ? "Zapisywanie..." : "💾 Zapisz Wszystkie Reguły"}
                                        </button>)}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* MODAL DODAWANIA / EDYCJI MIEJSCA SKŁADOWANIA */}
                    {isLocationModalOpen && editingLocation && (<div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-[60] flex items-center justify-center p-3 sm:p-4 animate-fade-in">
                            <div className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl border border-slate-200">
                                {/* Nagłówek */}
                                <div className="px-6 py-4 bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 text-white flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="text-2xl p-1.5 rounded-xl bg-white/10">📍</span>
                                        <div>
                                            <h4 className="text-base font-black">
                                                {storageLocations.some(function (l) { return l.id === editingLocation.id; }) ? "Edycja: ".concat(editingLocation.name) : "Nowe Miejsce Składowania"}
                                            </h4>
                                            <p className="text-xs text-emerald-100">Zdefiniuj strefę magazynu i przypisz do niej kategorie materiałów</p>
                                        </div>
                                    </div>
                                    <button type="button" onClick={function () { setIsLocationModalOpen(false); setEditingLocation(null); }} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg font-bold transition leading-none">
                                        &times;
                                    </button>
                                </div>

                                {/* Treść */}
                                <div className="p-6 overflow-y-auto space-y-4 flex-1">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Nazwa Miejsca Składowania <span className="text-red-500">*</span>
                                        </label>
                                        <input type="text" value={editingLocation.name} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { name: e.target.value })); }} placeholder="np. Plac Zewnętrzny, Magazyn Farb i Chemii, Hala A" className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"/>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Opis / Lokalizacja fizyczna
                                        </label>
                                        <input type="text" value={editingLocation.description || ""} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { description: e.target.value })); }} placeholder="np. Utwardzony plac przy bramie 2, regały ogrzewane" className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl text-slate-700 outline-none focus:ring-2 focus:ring-emerald-500"/>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Pojemność (JPP / palety) <span className="text-red-500">*</span>
                                            </label>
                                            <input type="number" min="0.1" step="0.5" value={editingLocation.totalCapacity} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { totalCapacity: parseFloat(e.target.value) || 0 })); }} className="w-full px-3.5 py-2 text-sm font-bold border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500" placeholder="np. 30"/>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Aktualnie zajęte (JPP / palety)
                                            </label>
                                            <input type="number" min="0" step="0.5" value={editingLocation.currentOccupied} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { currentOccupied: parseFloat(e.target.value) || 0 })); }} className="w-full px-3.5 py-2 text-sm font-bold border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500" placeholder="np. 12"/>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Próg ostrzeżenia (%)
                                            </label>
                                            <input type="number" min="10" max="100" value={editingLocation.alertThreshold || 70} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { alertThreshold: parseInt(e.target.value) || 70 })); }} className="w-full px-3.5 py-2 text-xs border border-amber-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"/>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Próg krytyczny (%)
                                            </label>
                                            <input type="number" min="10" max="100" value={editingLocation.criticalThreshold || 85} onChange={function (e) { return setEditingLocation(__assign(__assign({}, editingLocation), { criticalThreshold: parseInt(e.target.value) || 85 })); }} className="w-full px-3.5 py-2 text-xs border border-red-300 rounded-xl outline-none focus:ring-2 focus:ring-red-500"/>
                                        </div>
                                    </div>

                                    {/* Wybór kategorii */}
                                    <div className="space-y-2 pt-2">
                                        <div className="flex items-center justify-between">
                                            <label className="block text-xs font-black text-slate-800 uppercase tracking-wide">
                                                Kategorie materiałów w tym miejscu:
                                            </label>
                                            <span className="text-[11px] text-slate-500 font-bold">
                                                Zaznaczono: {(editingLocation.categories || []).length} z {categoriesList.length}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500">
                                            Kliknij w kategorię, aby ją przypisać lub odpiąć od tej strefy:
                                        </p>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-1.5 border rounded-xl bg-slate-50">
                                            {categoriesList.map(function (cat) {
                        var isChecked = (editingLocation.categories || []).includes(cat.id);
                        return (<button key={cat.id} type="button" onClick={function () { return handleToggleCategoryForLocation(cat.id); }} className={"p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ".concat(isChecked
                                ? "bg-emerald-50 border-emerald-500 text-emerald-950 font-bold shadow-2xs"
                                : "bg-white border-slate-200 text-slate-700 hover:border-slate-300")}>
                                                        <div className="flex items-center gap-2 truncate">
                                                            <span className="text-lg shrink-0">{cat.icon}</span>
                                                            <span className="text-xs truncate">{cat.name}</span>
                                                        </div>
                                                        <span className={"w-5 h-5 rounded-md flex items-center justify-center text-xs font-black shrink-0 ".concat(isChecked ? "bg-emerald-600 text-white" : "border border-slate-300 bg-slate-50 text-transparent")}>
                                                            ✓
                                                        </span>
                                                    </button>);
                    })}
                                        </div>
                                    </div>
                                </div>

                                {/* Stopka */}
                                <div className="px-6 py-4 border-t bg-slate-50 flex justify-end gap-2">
                                    <button type="button" onClick={function () { setIsLocationModalOpen(false); setEditingLocation(null); }} className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition">
                                        Anuluj
                                    </button>
                                    <button type="button" onClick={handleSaveLocation} className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md transition active:scale-95">
                                        💾 Zatwierdź Miejsce
                                    </button>
                                </div>
                            </div>
                        </div>)}
                </>);
        })()}
        </div>);
}
