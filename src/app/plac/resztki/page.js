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
exports.default = PlacResidualsPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var link_1 = require("next/link");
var residualCategories_1 = require("@/lib/constants/residualCategories");
var offline_plac_photos_1 = require("@/lib/db/offline-plac-photos");
var DEFAULT_STORAGE_LOCATIONS = [
    { id: "loc_plac", name: "Plac Zewnętrzny", totalCapacity: 30, currentOccupied: 12, categories: ["pustaki", "kable-elektryka", "szalunki", "stal-ogrodzenia", "kanalizacja-odwodnienia"] },
    { id: "loc_chemia", name: "Magazyn Farb i Chemii", totalCapacity: 10, currentOccupied: 4, categories: ["farby-chemia", "pianki-silikony"] },
    { id: "loc_hala_sucha", name: "Hala Główna - Regały Suche", totalCapacity: 25, currentOccupied: 16, categories: ["kleje", "plyty-gk", "gipsy-gladzie", "izolacje-folie"] }
];
// ── Kompresja zdjęć ───────────────────────────────────────────────────────────
function compressImage(file_1) {
    return __awaiter(this, arguments, void 0, function (file, maxWidth, quality) {
        if (maxWidth === void 0) { maxWidth = 1200; }
        if (quality === void 0) { quality = 0.8; }
        return __generator(this, function (_a) {
            return [2 /*return*/, new Promise(function (resolve, reject) {
                    var reader = new FileReader();
                    reader.onload = function (event) {
                        var _a;
                        var imgElement = new Image();
                        imgElement.src = (_a = event.target) === null || _a === void 0 ? void 0 : _a.result;
                        imgElement.onload = function () {
                            var canvas = document.createElement("canvas");
                            var context = canvas.getContext("2d");
                            var width = imgElement.width;
                            var height = imgElement.height;
                            if (width > maxWidth) {
                                height = Math.round((height * maxWidth) / width);
                                width = maxWidth;
                            }
                            canvas.width = width;
                            canvas.height = height;
                            context === null || context === void 0 ? void 0 : context.drawImage(imgElement, 0, 0, width, height);
                            canvas.toBlob(function (blob) { if (blob)
                                resolve(blob);
                            else
                                resolve(file); }, "image/jpeg", quality);
                        };
                        imgElement.onerror = function () { return resolve(file); };
                    };
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                })];
        });
    });
}
// ── fileToBase64 ──────────────────────────────────────────────────────────────
function fileToBase64(file) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, new Promise(function (resolve, reject) {
                    var reader = new FileReader();
                    reader.onload = function (e) { var _a; return resolve((_a = e.target) === null || _a === void 0 ? void 0 : _a.result); };
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                })];
        });
    });
}
// ── Pomocnik: kolor paska zapełnienia ─────────────────────────────────────────
function getOccupancyColor(pct) {
    if (pct >= 90)
        return { bar: "bg-red-500", text: "text-red-400", border: "border-red-700/60" };
    if (pct >= 70)
        return { bar: "bg-amber-500", text: "text-amber-400", border: "border-amber-700/60" };
    return { bar: "bg-emerald-500", text: "text-emerald-400", border: "border-emerald-700/60" };
}
// =============================================================================
function PlacResidualsPage() {
    var _this = this;
    var _a;
    var _b = (0, AuthContext_1.useAuth)(), user = _b.user, loading = _b.loading, signOut = _b.signOut;
    var router = (0, navigation_1.useRouter)();
    // ── Dane ─────────────────────────────────────────────────────────────────
    var _c = (0, react_1.useState)([]), items = _c[0], setItems = _c[1];
    var _d = (0, react_1.useState)(""), search = _d[0], setSearch = _d[1];
    var _e = (0, react_1.useState)("ALL"), filter = _e[0], setFilter = _e[1];
    var _f = (0, react_1.useState)("resztki"), activeTab = _f[0], setActiveTab = _f[1];
    var _g = (0, react_1.useState)(true), isOnline = _g[0], setIsOnline = _g[1];
    var _h = (0, react_1.useState)(null), uploadingId = _h[0], setUploadingId = _h[1];
    var _j = (0, react_1.useState)(null), lightboxUrl = _j[0], setLightboxUrl = _j[1];
    var _k = (0, react_1.useState)(false), isPwaModalOpen = _k[0], setIsPwaModalOpen = _k[1];
    var _l = (0, react_1.useState)(false), isAddModalOpen = _l[0], setIsAddModalOpen = _l[1];
    var _m = (0, react_1.useState)(null), toast = _m[0], setToast = _m[1];
    var _o = (0, react_1.useState)(false), isSubmittingNew = _o[0], setIsSubmittingNew = _o[1];
    var _p = (0, react_1.useState)([]), pendingPhotos = _p[0], setPendingPhotos = _p[1];
    var _q = (0, react_1.useState)(false), isSyncingPhotos = _q[0], setIsSyncingPhotos = _q[1];
    // ── Kategorie i strefy ────────────────────────────────────────────────────
    var _r = (0, react_1.useState)(residualCategories_1.RESIDUAL_MAIN_CATEGORIES), categoriesList = _r[0], setCategoriesList = _r[1];
    var _s = (0, react_1.useState)(DEFAULT_STORAGE_LOCATIONS), storageLocations = _s[0], setStorageLocations = _s[1];
    var _t = (0, react_1.useState)(false), isSavingZones = _t[0], setIsSavingZones = _t[1];
    // ── AI: Scan & Identify ───────────────────────────────────────────────────
    var _u = (0, react_1.useState)(null), aiModalItem = _u[0], setAiModalItem = _u[1];
    var _v = (0, react_1.useState)(null), aiResult = _v[0], setAiResult = _v[1];
    var _w = (0, react_1.useState)(false), isAiLoading = _w[0], setIsAiLoading = _w[1];
    var _x = (0, react_1.useState)(null), aiError = _x[0], setAiError = _x[1];
    // ── AI: Auto-kategoryzacja w formularzu ───────────────────────────────────
    var _y = (0, react_1.useState)(false), isAiCategorizingName = _y[0], setIsAiCategorizingName = _y[1];
    var autoCategTimeout = (0, react_1.useRef)(null);
    // ── Formularz nowej resztki ───────────────────────────────────────────────
    var _z = (0, react_1.useState)({
        name: "",
        qty: 1,
        unit: "szt.",
        location: ((_a = DEFAULT_STORAGE_LOCATIONS[0]) === null || _a === void 0 ? void 0 : _a.name) || "Plac Zewnętrzny",
        category: "",
        subcategory: "",
        notes: "",
        photoFile: null,
        photoPreview: null
    }), newItem = _z[0], setNewItem = _z[1];
    // ── Toast ─────────────────────────────────────────────────────────────────
    var showToast = function (msg) {
        setToast(msg);
        setTimeout(function () { return setToast(null); }, 3500);
    };
    // ── Kolejka offline ───────────────────────────────────────────────────────
    var refreshPendingQueue = function () { return __awaiter(_this, void 0, void 0, function () {
        var list, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, (0, offline_plac_photos_1.getPendingPhotos)()];
                case 1:
                    list = _b.sent();
                    setPendingPhotos(list);
                    return [2 /*return*/, list];
                case 2:
                    _a = _b.sent();
                    return [2 /*return*/, []];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var syncPendingPhotos = function () { return __awaiter(_this, void 0, void 0, function () {
        var queue, successCount, _loop_1, _i, queue_1, entry;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!navigator.onLine) {
                        showToast("⚠️ Brak połączenia z internetem.");
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, (0, offline_plac_photos_1.getPendingPhotos)()];
                case 1:
                    queue = _a.sent();
                    if (queue.length === 0)
                        return [2 /*return*/];
                    setIsSyncingPhotos(true);
                    showToast("\uD83D\uDE80 Wysy\u0142anie ".concat(queue.length, " zdj\u0119\u0107 z pami\u0119ci telefonu..."));
                    successCount = 0;
                    _loop_1 = function (entry) {
                        var storageRef, downloadURL_1, docData_1, docRef_1, syncErr_1;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    _b.trys.push([0, 8, , 9]);
                                    storageRef = (0, storage_1.ref)(config_1.storage, "inventory/residuals_".concat(entry.itemId, "_").concat(Date.now(), ".jpg"));
                                    return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, entry.photoBlob)];
                                case 1:
                                    _b.sent();
                                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(storageRef)];
                                case 2:
                                    downloadURL_1 = _b.sent();
                                    if (!(entry.isNewItem && entry.newItemData)) return [3 /*break*/, 4];
                                    docData_1 = {
                                        name: entry.newItemData.name,
                                        availableQuantity: Number(entry.newItemData.qty) || 1,
                                        totalQuantity: Number(entry.newItemData.qty) || 1,
                                        unit: entry.newItemData.unit || "szt.",
                                        currentLocation: entry.newItemData.location || "Plac Zewnętrzny",
                                        category: entry.newItemData.category || "Pozostałości budowlane",
                                        subcategory: entry.newItemData.subcategory || "",
                                        additionalInfo: entry.newItemData.notes || "",
                                        imageUrl: downloadURL_1,
                                        inventoryNumber: "RESZTKI",
                                        isResidual: true,
                                        type: "BULK",
                                        subType: "MANUAL",
                                        status: "DOSTĘPNY",
                                        allocations: {},
                                        createdAt: entry.createdAt || new Date().toISOString()
                                    };
                                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "inventory"), docData_1)];
                                case 3:
                                    docRef_1 = _b.sent();
                                    setItems(function (prev) { return prev.map(function (i) { return i.id === entry.itemId
                                        ? __assign(__assign({}, i), { id: docRef_1.id, imageUrl: downloadURL_1, isPendingUpload: false, category: docData_1.category, subcategory: docData_1.subcategory, currentLocation: docData_1.currentLocation }) : i; }); });
                                    return [3 /*break*/, 6];
                                case 4: return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", entry.itemId), { imageUrl: downloadURL_1, updatedAt: new Date().toISOString() })];
                                case 5:
                                    _b.sent();
                                    setItems(function (prev) { return prev.map(function (i) { return i.id === entry.itemId ? __assign(__assign({}, i), { imageUrl: downloadURL_1, isPendingUpload: false }) : i; }); });
                                    _b.label = 6;
                                case 6: return [4 /*yield*/, (0, offline_plac_photos_1.deletePendingPhoto)(entry.id)];
                                case 7:
                                    _b.sent();
                                    successCount++;
                                    return [3 /*break*/, 9];
                                case 8:
                                    syncErr_1 = _b.sent();
                                    console.warn("B\u0142\u0105d synchronizacji ".concat(entry.id, ":"), syncErr_1);
                                    return [3 /*break*/, 9];
                                case 9: return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, queue_1 = queue;
                    _a.label = 2;
                case 2:
                    if (!(_i < queue_1.length)) return [3 /*break*/, 5];
                    entry = queue_1[_i];
                    return [5 /*yield**/, _loop_1(entry)];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: return [4 /*yield*/, refreshPendingQueue()];
                case 6:
                    _a.sent();
                    setIsSyncingPhotos(false);
                    if (successCount > 0) {
                        showToast("\u2705 Zsynchronizowano ".concat(successCount, " zdj\u0119\u0107!"));
                        fetchFreshData();
                    }
                    return [2 /*return*/];
            }
        });
    }); };
    // ── Inicjalizacja ─────────────────────────────────────────────────────────
    (0, react_1.useEffect)(function () {
        setIsOnline(navigator.onLine);
        var manifestLink = document.querySelector("link[rel~='manifest']");
        if (manifestLink) {
            manifestLink.href = "/manifest-plac.json";
        }
        else {
            manifestLink = document.createElement("link");
            manifestLink.rel = "manifest";
            manifestLink.href = "/manifest-plac.json";
            document.head.appendChild(manifestLink);
        }
        document.title = "PESAM Plac & Resztki";
        refreshPendingQueue();
        var cachedItems = localStorage.getItem("pesam_residuals_cache");
        if (cachedItems) {
            try {
                setItems(JSON.parse(cachedItems));
            }
            catch (e) {
                console.error(e);
            }
        }
        var cachedCats = localStorage.getItem("pesam_residual_categories_cache");
        if (cachedCats) {
            try {
                setCategoriesList(JSON.parse(cachedCats));
            }
            catch (e) {
                console.error(e);
            }
        }
        var cachedLocs = localStorage.getItem("pesam_storage_locations_cache");
        if (cachedLocs) {
            try {
                setStorageLocations(JSON.parse(cachedLocs));
            }
            catch (e) {
                console.error(e);
            }
        }
        var handleOnline = function () { setIsOnline(true); showToast("🟢 Połączono z siecią"); fetchFreshData(); syncPendingPhotos(); };
        var handleOffline = function () { setIsOnline(false); showToast("🟠 Tryb offline"); };
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        if (!loading && !user && localStorage.getItem("pesam_logged_in") !== "true") {
            router.push("/login?redirect=/plac");
        }
        else if (user) {
            localStorage.setItem("pesam_logged_in", "true");
            fetchFreshData();
        }
        return function () { window.removeEventListener("online", handleOnline); window.removeEventListener("offline", handleOffline); };
    }, [loading, user, router]);
    var fetchFreshData = function () { return __awaiter(_this, void 0, void 0, function () {
        var _a, querySnapshot, catSnap, capacitySnap, filteredItems_1, error_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, Promise.all([
                            (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "inventory"), (0, firestore_1.orderBy)("name"))),
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_categories")),
                            (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"))
                        ])];
                case 1:
                    _a = _b.sent(), querySnapshot = _a[0], catSnap = _a[1], capacitySnap = _a[2];
                    filteredItems_1 = querySnapshot.docs
                        .map(function (docSnap) { return (__assign({ id: docSnap.id }, docSnap.data())); })
                        .filter(function (item) { return item.category === "Pozostałości budowlane" || item.inventoryNumber === "RESZTKI" || item.isResidual; });
                    setItems(filteredItems_1);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(filteredItems_1));
                    if (catSnap.exists() && Array.isArray(catSnap.data().categories) && catSnap.data().categories.length > 0) {
                        setCategoriesList(catSnap.data().categories);
                        localStorage.setItem("pesam_residual_categories_cache", JSON.stringify(catSnap.data().categories));
                    }
                    if (capacitySnap.exists() && Array.isArray(capacitySnap.data().locations) && capacitySnap.data().locations.length > 0) {
                        setStorageLocations(capacitySnap.data().locations);
                        localStorage.setItem("pesam_storage_locations_cache", JSON.stringify(capacitySnap.data().locations));
                    }
                    return [3 /*break*/, 3];
                case 2:
                    error_1 = _b.sent();
                    console.warn("Błąd pobierania danych:", error_1);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    // ── Zdjęcie aparatem (istniejąca pozycja) ────────────────────────────────
    var handleCameraCapture = function (item, file) { return __awaiter(_this, void 0, void 0, function () {
        var compressedBlob_1, previewUrl_1, updatedItems_1, uploadPromise, downloadURL_2, updatedItems, error_2, compressedBlob, previewUrl_2, updatedItems, saveErr_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 8, 16, 17]);
                    setUploadingId(item.id);
                    showToast("⏳ Zapisywanie zdjęcia z placu...");
                    return [4 /*yield*/, compressImage(file, 1200, 0.8)];
                case 1:
                    compressedBlob_1 = _a.sent();
                    return [4 /*yield*/, (0, offline_plac_photos_1.blobToDataUrl)(compressedBlob_1)];
                case 2:
                    previewUrl_1 = _a.sent();
                    if (!!navigator.onLine) return [3 /*break*/, 5];
                    return [4 /*yield*/, (0, offline_plac_photos_1.savePendingPhoto)({ id: "PHOTO_".concat(item.id, "_").concat(Date.now()), itemId: item.id, itemName: item.name, photoBlob: compressedBlob_1, previewDataUrl: previewUrl_1, createdAt: new Date().toISOString(), status: "PENDING" })];
                case 3:
                    _a.sent();
                    updatedItems_1 = items.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { imageUrl: previewUrl_1, isPendingUpload: true }) : i; });
                    setItems(updatedItems_1);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems_1));
                    return [4 /*yield*/, refreshPendingQueue()];
                case 4:
                    _a.sent();
                    showToast("💾 Zdjęcie zapisane offline!");
                    return [2 /*return*/];
                case 5:
                    uploadPromise = function () { return __awaiter(_this, void 0, void 0, function () {
                        var storageRef;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    storageRef = (0, storage_1.ref)(config_1.storage, "inventory/residuals_".concat(item.id, "_").concat(Date.now(), ".jpg"));
                                    return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, compressedBlob_1)];
                                case 1:
                                    _a.sent();
                                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(storageRef)];
                                case 2: return [2 /*return*/, _a.sent()];
                            }
                        });
                    }); };
                    return [4 /*yield*/, Promise.race([
                            uploadPromise(),
                            new Promise(function (_, reject) { return setTimeout(function () { return reject(new Error("TIMEOUT")); }, 7000); })
                        ])];
                case 6:
                    downloadURL_2 = _a.sent();
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", item.id), { imageUrl: downloadURL_2, updatedAt: new Date().toISOString() })];
                case 7:
                    _a.sent();
                    updatedItems = items.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { imageUrl: downloadURL_2, isPendingUpload: false }) : i; });
                    setItems(updatedItems);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems));
                    showToast("✅ Zdjęcie zaktualizowane!");
                    return [3 /*break*/, 17];
                case 8:
                    error_2 = _a.sent();
                    _a.label = 9;
                case 9:
                    _a.trys.push([9, 14, , 15]);
                    return [4 /*yield*/, compressImage(file, 1200, 0.8)];
                case 10:
                    compressedBlob = _a.sent();
                    return [4 /*yield*/, (0, offline_plac_photos_1.blobToDataUrl)(compressedBlob)];
                case 11:
                    previewUrl_2 = _a.sent();
                    return [4 /*yield*/, (0, offline_plac_photos_1.savePendingPhoto)({ id: "PHOTO_".concat(item.id, "_").concat(Date.now()), itemId: item.id, itemName: item.name, photoBlob: compressedBlob, previewDataUrl: previewUrl_2, createdAt: new Date().toISOString(), status: "PENDING" })];
                case 12:
                    _a.sent();
                    updatedItems = items.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { imageUrl: previewUrl_2, isPendingUpload: true }) : i; });
                    setItems(updatedItems);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems));
                    return [4 /*yield*/, refreshPendingQueue()];
                case 13:
                    _a.sent();
                    showToast("💾 Słaby zasięg – zapisano offline!");
                    return [3 /*break*/, 15];
                case 14:
                    saveErr_1 = _a.sent();
                    alert("Błąd zapisu zdjęcia: " + saveErr_1);
                    return [3 /*break*/, 15];
                case 15: return [3 /*break*/, 17];
                case 16:
                    setUploadingId(null);
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    }); };
    // ── +/- ilość ────────────────────────────────────────────────────────────
    var handleQuickDelta = function (item, delta) { return __awaiter(_this, void 0, void 0, function () {
        var newAvail_1, newTotal_1, updatedItems, error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    newAvail_1 = Math.max(0, (Number(item.availableQuantity) || 0) + delta);
                    newTotal_1 = Math.max(0, (Number(item.totalQuantity) || 0) + delta);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", item.id), { availableQuantity: newAvail_1, totalQuantity: newTotal_1, updatedAt: new Date().toISOString() })];
                case 1:
                    _a.sent();
                    updatedItems = items.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { availableQuantity: newAvail_1, totalQuantity: newTotal_1 }) : i; });
                    setItems(updatedItems);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems));
                    showToast("Zaktualizowano: ".concat(newAvail_1, " ").concat(item.unit || "szt."));
                    return [3 /*break*/, 3];
                case 2:
                    error_3 = _a.sent();
                    alert("Błąd aktualizacji: " + ((error_3 === null || error_3 === void 0 ? void 0 : error_3.message) || error_3));
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var handleExactQty = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var promptVal, parsed_1, updatedItems, error_4;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    promptVal = prompt("Podaj aktualny stan:\n".concat(item.name, "\n(Obecnie: ").concat(item.availableQuantity, " ").concat(item.unit || "szt.", ")"), String((_a = item.availableQuantity) !== null && _a !== void 0 ? _a : 0));
                    if (!(promptVal !== null)) return [3 /*break*/, 4];
                    parsed_1 = parseFloat(promptVal.replace(",", "."));
                    if (!(!isNaN(parsed_1) && parsed_1 >= 0)) return [3 /*break*/, 4];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "inventory", item.id), { availableQuantity: parsed_1, totalQuantity: parsed_1, updatedAt: new Date().toISOString() })];
                case 2:
                    _b.sent();
                    updatedItems = items.map(function (i) { return i.id === item.id ? __assign(__assign({}, i), { availableQuantity: parsed_1, totalQuantity: parsed_1 }) : i; });
                    setItems(updatedItems);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems));
                    showToast("\u2705 Zapisano: ".concat(parsed_1, " ").concat(item.unit || "szt."));
                    return [3 /*break*/, 4];
                case 3:
                    error_4 = _b.sent();
                    alert("Błąd: " + error_4.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // ═════════════════════════════════════════════════════════════════════════
    // 🤖 AI SCAN & IDENTIFY — rozpoznaj materiał ze zdjęcia
    // ═════════════════════════════════════════════════════════════════════════
    var handleAiIdentify = function (imageFile, hint) { return __awaiter(_this, void 0, void 0, function () {
        var base64, res, data, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsAiLoading(true);
                    setAiResult(null);
                    setAiError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, fileToBase64(imageFile)];
                case 2:
                    base64 = _a.sent();
                    return [4 /*yield*/, fetch("/api/ai-identify-material", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ imageBase64: base64, hint: hint })
                        })];
                case 3:
                    res = _a.sent();
                    if (!res.ok)
                        throw new Error("HTTP ".concat(res.status));
                    return [4 /*yield*/, res.json()];
                case 4:
                    data = _a.sent();
                    if (data.error)
                        throw new Error(data.error);
                    setAiResult(data);
                    return [3 /*break*/, 7];
                case 5:
                    err_1 = _a.sent();
                    setAiError((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || "Błąd rozpoznawania");
                    return [3 /*break*/, 7];
                case 6:
                    setIsAiLoading(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    // Otwórz modal AI dla istniejącej pozycji (ma zdjęcie → od razu identyfikuj)
    var openAiModal = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var res, blob, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setAiModalItem(item);
                    setAiResult(null);
                    setAiError(null);
                    if (!item.imageUrl) return [3 /*break*/, 6];
                    setIsAiLoading(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 5, , 6]);
                    return [4 /*yield*/, fetch(item.imageUrl)];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.blob()];
                case 3:
                    blob = _b.sent();
                    return [4 /*yield*/, handleAiIdentify(blob, item.name)];
                case 4:
                    _b.sent();
                    return [3 /*break*/, 6];
                case 5:
                    _a = _b.sent();
                    setIsAiLoading(false);
                    setAiError("Nie udało się pobrać zdjęcia. Zrób nowe zdjęcie poniżej.");
                    return [3 /*break*/, 6];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // ═════════════════════════════════════════════════════════════════════════
    // 🏷️ AUTO-KATEGORYZACJA — AI sugeruje kategorię po wpisaniu nazwy
    // ═════════════════════════════════════════════════════════════════════════
    var handleAutoCategorizeName = (0, react_1.useCallback)(function (name) { return __awaiter(_this, void 0, void 0, function () {
        var _this = this;
        return __generator(this, function (_a) {
            if (name.trim().length < 4)
                return [2 /*return*/];
            if (autoCategTimeout.current)
                clearTimeout(autoCategTimeout.current);
            autoCategTimeout.current = setTimeout(function () { return __awaiter(_this, void 0, void 0, function () {
                var res, data_1, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            setIsAiCategorizingName(true);
                            _b.label = 1;
                        case 1:
                            _b.trys.push([1, 4, 5, 6]);
                            return [4 /*yield*/, fetch("/api/ai-identify-material", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        imageBase64: "",
                                        hint: "Tylko na podstawie nazwy: \"".concat(name, "\". Nie masz zdj\u0119cia. Zaproponuj kategori\u0119 i jednostk\u0119 miary.")
                                    })
                                })];
                        case 2:
                            res = _b.sent();
                            if (!res.ok)
                                return [2 /*return*/];
                            return [4 /*yield*/, res.json()];
                        case 3:
                            data_1 = _b.sent();
                            if (data_1.category) {
                                setNewItem(function (prev) { return (__assign(__assign({}, prev), { category: prev.category || data_1.category, unit: prev.unit !== "szt." ? prev.unit : (data_1.unit || prev.unit) })); });
                                showToast("\uD83E\uDD16 AI sugeruje: ".concat(data_1.category));
                            }
                            return [3 /*break*/, 6];
                        case 4:
                            _a = _b.sent();
                            return [3 /*break*/, 6];
                        case 5:
                            setIsAiCategorizingName(false);
                            return [7 /*endfinally*/];
                        case 6: return [2 /*return*/];
                    }
                });
            }); }, 1200);
            return [2 /*return*/];
        });
    }); }, []);
    // ── AI identyfikacja ze zdjęcia w formularzu Dodaj nową resztkę ──────────
    var handleAiIdentifyForForm = (0, react_1.useCallback)(function (file) { return __awaiter(_this, void 0, void 0, function () {
        var base64, response, data_2, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, fileToBase64(file)];
                case 1:
                    base64 = _b.sent();
                    return [4 /*yield*/, fetch("/api/ai-identify-material", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ imageBase64: base64 })
                        })];
                case 2:
                    response = _b.sent();
                    if (!response.ok)
                        return [2 /*return*/];
                    return [4 /*yield*/, response.json()];
                case 3:
                    data_2 = _b.sent();
                    if (data_2.name || data_2.category) {
                        setNewItem(function (prev) { return (__assign(__assign({}, prev), { name: prev.name.trim() ? prev.name : (data_2.name || prev.name), category: prev.category || data_2.category || "", unit: prev.unit !== "szt." ? prev.unit : (data_2.unit || prev.unit), notes: prev.notes || data_2.additionalInfo || "" })); });
                        showToast("\uD83E\uDD16 AI rozpozna\u0142o: ".concat(data_2.name, " (").concat(Math.round(data_2.confidence * 100), "% pewno\u015Bci)"));
                    }
                    return [3 /*break*/, 5];
                case 4:
                    _a = _b.sent();
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); }, []);
    // ═════════════════════════════════════════════════════════════════════════
    // 🎚️ STREFY MAGAZYNOWE — zapis suwaków do Firebase
    // ═════════════════════════════════════════════════════════════════════════
    var handleZoneSliderChange = function (zoneId, newOccupied) {
        setStorageLocations(function (prev) {
            return prev.map(function (loc) { return loc.id === zoneId ? __assign(__assign({}, loc), { currentOccupied: newOccupied }) : loc; });
        });
    };
    var saveZonesToFirebase = function () { return __awaiter(_this, void 0, void 0, function () {
        var overloaded, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsSavingZones(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "settings", "warehouse_capacity"), {
                            locations: storageLocations,
                            updatedAt: new Date().toISOString()
                        })];
                case 2:
                    _a.sent();
                    localStorage.setItem("pesam_storage_locations_cache", JSON.stringify(storageLocations));
                    showToast("✅ Zapełnienie stref zapisane!");
                    overloaded = storageLocations.filter(function (l) {
                        return l.totalCapacity && l.currentOccupied !== undefined &&
                            (l.currentOccupied / l.totalCapacity) >= 0.8;
                    });
                    if (overloaded.length > 0) {
                        showToast("\u26A0\uFE0F Uwaga: ".concat(overloaded.map(function (l) { return l.name; }).join(", "), " przekracza 80% pojemno\u015Bci!"));
                    }
                    return [3 /*break*/, 5];
                case 3:
                    err_2 = _a.sent();
                    showToast("❌ Błąd zapisu: " + err_2.message);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSavingZones(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // ── Dodanie nowej pozycji ─────────────────────────────────────────────────
    var handleCreateNew = function () { return __awaiter(_this, void 0, void 0, function () {
        var finalImageUrl, photoBlobToSave_1, previewUrl, tempId, createdItem_1, updatedItems_2, uploadPromise, docData, docRef, createdItem, updatedItems, error_5;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!newItem.name.trim()) {
                        alert("Podaj nazwę resztki!");
                        return [2 /*return*/];
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 12, 13, 14]);
                    setIsSubmittingNew(true);
                    finalImageUrl = "";
                    photoBlobToSave_1 = null;
                    previewUrl = "";
                    if (!newItem.photoFile) return [3 /*break*/, 4];
                    showToast("⏳ Zapisywanie zdjęcia...");
                    return [4 /*yield*/, compressImage(newItem.photoFile, 1200, 0.8)];
                case 2:
                    photoBlobToSave_1 = _a.sent();
                    return [4 /*yield*/, (0, offline_plac_photos_1.blobToDataUrl)(photoBlobToSave_1)];
                case 3:
                    previewUrl = _a.sent();
                    _a.label = 4;
                case 4:
                    if (!!navigator.onLine) return [3 /*break*/, 8];
                    tempId = "OFFLINE_".concat(Date.now());
                    if (!photoBlobToSave_1) return [3 /*break*/, 7];
                    return [4 /*yield*/, (0, offline_plac_photos_1.savePendingPhoto)({ id: "PHOTO_NEW_".concat(Date.now()), itemId: tempId, itemName: newItem.name.trim(), photoBlob: photoBlobToSave_1, previewDataUrl: previewUrl, isNewItem: true, newItemData: { name: newItem.name.trim(), qty: Number(newItem.qty) || 1, unit: newItem.unit || "szt.", location: newItem.location || "Plac Zewnętrzny", category: newItem.category || "Pozostałości budowlane", subcategory: newItem.subcategory || "", notes: newItem.notes || "" }, createdAt: new Date().toISOString(), status: "PENDING" })];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, refreshPendingQueue()];
                case 6:
                    _a.sent();
                    _a.label = 7;
                case 7:
                    createdItem_1 = { id: tempId, name: newItem.name.trim(), availableQuantity: Number(newItem.qty) || 1, totalQuantity: Number(newItem.qty) || 1, unit: newItem.unit || "szt.", currentLocation: newItem.location || "Plac Zewnętrzny", category: newItem.category || "Pozostałości budowlane", subcategory: newItem.subcategory || "", additionalInfo: newItem.notes || "", imageUrl: previewUrl || "", inventoryNumber: "RESZTKI", isResidual: true, isPendingUpload: !!photoBlobToSave_1, createdAt: new Date().toISOString() };
                    updatedItems_2 = __spreadArray([createdItem_1], items, true).sort(function (a, b) { return a.name.localeCompare(b.name); });
                    setItems(updatedItems_2);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems_2));
                    showToast("💾 Nowa resztka zapisana offline!");
                    resetAddForm();
                    return [2 /*return*/];
                case 8:
                    if (!photoBlobToSave_1) return [3 /*break*/, 10];
                    uploadPromise = function () { return __awaiter(_this, void 0, void 0, function () {
                        var storageRef;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    storageRef = (0, storage_1.ref)(config_1.storage, "inventory/residuals_new_".concat(Date.now(), ".jpg"));
                                    return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, photoBlobToSave_1)];
                                case 1:
                                    _a.sent();
                                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(storageRef)];
                                case 2: return [2 /*return*/, _a.sent()];
                            }
                        });
                    }); };
                    return [4 /*yield*/, Promise.race([uploadPromise(), new Promise(function (_, reject) { return setTimeout(function () { return reject(new Error("TIMEOUT")); }, 7000); })])];
                case 9:
                    finalImageUrl = _a.sent();
                    _a.label = 10;
                case 10:
                    docData = { name: newItem.name.trim(), availableQuantity: Number(newItem.qty) || 1, totalQuantity: Number(newItem.qty) || 1, unit: newItem.unit || "szt.", currentLocation: newItem.location || "Plac Zewnętrzny", category: newItem.category || "Pozostałości budowlane", subcategory: newItem.subcategory || "", additionalInfo: newItem.notes || "", imageUrl: finalImageUrl, inventoryNumber: "RESZTKI", isResidual: true, type: "BULK", subType: "MANUAL", status: "DOSTĘPNY", allocations: {}, createdAt: new Date().toISOString() };
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "inventory"), docData)];
                case 11:
                    docRef = _a.sent();
                    createdItem = __assign({ id: docRef.id }, docData);
                    updatedItems = __spreadArray([createdItem], items, true).sort(function (a, b) { return a.name.localeCompare(b.name); });
                    setItems(updatedItems);
                    localStorage.setItem("pesam_residuals_cache", JSON.stringify(updatedItems));
                    showToast("🎉 Nowa resztka dodana!");
                    resetAddForm();
                    return [3 /*break*/, 14];
                case 12:
                    error_5 = _a.sent();
                    console.warn("Błąd handleCreateNew:", error_5);
                    showToast("❌ Błąd zapisu: " + ((error_5 === null || error_5 === void 0 ? void 0 : error_5.message) || error_5));
                    return [3 /*break*/, 14];
                case 13:
                    setIsSubmittingNew(false);
                    return [7 /*endfinally*/];
                case 14: return [2 /*return*/];
            }
        });
    }); };
    var resetAddForm = function () {
        var _a;
        setIsAddModalOpen(false);
        setNewItem({ name: "", qty: 1, unit: "szt.", location: ((_a = storageLocations[0]) === null || _a === void 0 ? void 0 : _a.name) || "Plac Zewnętrzny", category: "", subcategory: "", notes: "", photoFile: null, photoPreview: null });
    };
    // ── Filtry ────────────────────────────────────────────────────────────────
    var filteredItems = (0, react_1.useMemo)(function () {
        var q = search.toLowerCase().trim();
        return items.filter(function (item) {
            var matchesSearch = !q || (item.name && item.name.toLowerCase().includes(q)) || (item.currentLocation && item.currentLocation.toLowerCase().includes(q)) || (item.additionalInfo && item.additionalInfo.toLowerCase().includes(q));
            if (!matchesSearch)
                return false;
            if (filter === "NO_PHOTO")
                return !item.imageUrl;
            if (filter === "LOW_STOCK")
                return (item.availableQuantity || 0) <= 1;
            return true;
        });
    }, [items, search, filter]);
    var countNoPhoto = (0, react_1.useMemo)(function () { return items.filter(function (i) { return !i.imageUrl; }).length; }, [items]);
    var countLowStock = (0, react_1.useMemo)(function () { return items.filter(function (i) { return (i.availableQuantity || 0) <= 1; }).length; }, [items]);
    // ═════════════════════════════════════════════════════════════════════════
    // RENDER
    // ═════════════════════════════════════════════════════════════════════════
    return (<div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans pb-20 select-none">

            {/* ── STICKY HEADER ──────────────────────────────────────────────── */}
            <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 shadow-xl px-4 py-3">
                <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                        <link_1.default href="/plac" title="Wróć" className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-700 text-sm active:scale-95 transition">🔙</link_1.default>
                        <span className="text-2xl">🏗️</span>
                        <div>
                            <h1 className="text-lg font-black tracking-wider text-amber-400 uppercase leading-none">PESAM PLAC</h1>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Magazyn Resztek & Pozostałości</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={"text-[10px] font-black px-2 py-1 rounded-full uppercase tracking-wider border ".concat(isOnline ? "bg-emerald-950/80 text-emerald-400 border-emerald-700/60" : "bg-amber-950/80 text-amber-400 border-amber-700/60")}>
                            {isOnline ? "🟢 Online" : "🟠 Pamięć"}
                        </span>
                        <button onClick={fetchFreshData} title="Odśwież" className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-700 text-sm active:scale-95 transition">🔄</button>
                        <button onClick={function () { return setIsPwaModalOpen(true); }} title="Zainstaluj" className="h-9 px-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 flex items-center gap-1 border border-blue-500/30 text-xs font-bold active:scale-95 transition">📱 <span className="hidden sm:inline">Na telefon</span></button>
                        <link_1.default href="/dashboard/inventory" className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center border border-slate-700 text-sm active:scale-95 transition">🖥️</link_1.default>
                    </div>
                </div>

                {/* Dodaj + Zakładki nawigacyjne */}
                <button onClick={function () { return setIsAddModalOpen(true); }} className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-sm uppercase tracking-wider rounded-2xl shadow-lg shadow-orange-600/30 flex items-center justify-center gap-2 active:scale-[0.98] transition border border-amber-300/40">
                    <span className="text-xl">➕</span>
                    <span>Dodaj nową pozycję z placu</span>
                </button>

                {/* Tabs: Resztki / Strefy */}
                <div className="mt-3 flex gap-1.5">
                    <button onClick={function () { return setActiveTab("resztki"); }} className={"flex-1 py-2 rounded-xl font-black text-xs uppercase tracking-wider transition ".concat(activeTab === "resztki" ? "bg-amber-500 text-slate-950 shadow" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>
                        🧱 Resztki ({items.length})
                    </button>
                    <button onClick={function () { return setActiveTab("strefy"); }} className={"flex-1 py-2 rounded-xl font-black text-xs uppercase tracking-wider transition ".concat(activeTab === "strefy" ? "bg-amber-500 text-slate-950 shadow" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>
                        🏭 Strefy ({storageLocations.length})
                    </button>
                </div>

                {/* Wyszukiwarka + Filtry — tylko w zakładce Resztki */}
                {activeTab === "resztki" && (<>
                        <div className="mt-3 flex gap-2">
                            <div className="relative flex-1">
                                <input type="text" value={search} onChange={function (e) { return setSearch(e.target.value); }} placeholder="Szukaj resztki (np. Klej, Folia, 25x4)..." className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3 py-2 pl-9 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition"/>
                                <span className="absolute left-3 top-2.5 text-xs text-slate-400">🔍</span>
                                {search && (<button onClick={function () { return setSearch(""); }} className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-white p-0.5">✕</button>)}
                            </div>
                        </div>
                        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
                            {["ALL", "NO_PHOTO", "LOW_STOCK"].map(function (f) { return (<button key={f} onClick={function () { return setFilter(f); }} className={"px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition ".concat(filter === f ? "bg-amber-500 text-slate-950 font-black shadow" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>
                                    {f === "ALL" && "Wszystko (".concat(items.length, ")")}
                                    {f === "NO_PHOTO" && "\uD83D\uDCF7 Bez fotki (".concat(countNoPhoto, ")")}
                                    {f === "LOW_STOCK" && "\u26A0\uFE0F Ko\u0144cz\u0105ce si\u0119 (".concat(countLowStock, ")")}
                                </button>); })}
                        </div>
                    </>)}

                {/* Baner offline */}
                {pendingPhotos.length > 0 && (<div className="mt-3 bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border border-amber-500/50 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-lg animate-fade-in">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-2xl">📸</span>
                            <div className="min-w-0">
                                <p className="text-xs font-black text-amber-300 truncate">Zdjęcia w pamięci: {pendingPhotos.length}</p>
                                <p className="text-[10px] text-slate-300 truncate">{isOnline ? "Kliknij, aby zsynchronizować" : "Offline – wyślesz po powrocie zasięgu."}</p>
                            </div>
                        </div>
                        <button onClick={syncPendingPhotos} disabled={isSyncingPhotos || !isOnline} className="shrink-0 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider active:scale-95 transition disabled:opacity-50 flex items-center gap-1.5 shadow">
                            {isSyncingPhotos ? <><span className="inline-block animate-spin text-sm">🔄</span><span>Wysyłanie...</span></> : <span>🚀 Wyślij</span>}
                        </button>
                    </div>)}
            </header>

            {/* ── MAIN CONTENT ──────────────────────────────────────────────── */}
            <main className="flex-1 p-3 max-w-4xl mx-auto w-full">

                {/* ══ ZAKŁADKA: RESZTKI ══════════════════════════════════════ */}
                {activeTab === "resztki" && (filteredItems.length === 0 ? (<div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center mt-6">
                            <span className="text-4xl block mb-2">🧱</span>
                            <h3 className="text-base font-black text-slate-200">Brak pozycji</h3>
                            <p className="text-xs text-slate-400 mt-1">Zmień wyszukiwaną frazę lub dodaj nową resztkę.</p>
                        </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {filteredItems.map(function (item) {
                var isThisUploading = uploadingId === item.id;
                var hasPhoto = !!item.imageUrl;
                var isPending = item.isPendingUpload || pendingPhotos.some(function (p) { return p.itemId === item.id; });
                return (<div key={item.id} className="bg-slate-900 border border-slate-800/90 rounded-2xl p-3.5 shadow-md flex flex-col justify-between relative overflow-hidden transition hover:border-slate-700">
                                        {isThisUploading && (<div className="absolute inset-0 bg-slate-950/85 z-20 flex flex-col items-center justify-center gap-2 backdrop-blur-sm animate-fade-in">
                                                <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                                                <span className="text-xs font-black text-amber-400 uppercase tracking-wider">Wgrywanie zdjęcia...</span>
                                            </div>)}

                                        <div className="flex gap-3 items-start">
                                            {/* Zdjęcie / aparat */}
                                            <div className="relative flex-shrink-0">
                                                {hasPhoto ? (<div onClick={function () { return setLightboxUrl(item.imageUrl); }} className="w-18 h-18 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-700 bg-slate-800 cursor-pointer shadow relative group">
                                                        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition"/>
                                                        {isPending && <span className="absolute top-1 left-1 bg-amber-500 text-slate-950 text-[8px] font-black px-1 py-0.5 rounded shadow">⏳ Offline</span>}
                                                        <span className="absolute bottom-0 right-0 bg-black/60 text-white text-[9px] px-1 rounded-tl font-bold">🔍</span>
                                                    </div>) : (<label htmlFor={"camera-".concat(item.id)} className="w-18 h-18 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-amber-500/50 hover:border-amber-400 bg-amber-500/10 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition">
                                                        <span className="text-2xl">📸</span>
                                                        <span className="text-[9px] font-black text-amber-300 uppercase tracking-tighter mt-0.5">Zrób foto</span>
                                                    </label>)}
                                                <input id={"camera-".concat(item.id)} type="file" accept="image/*" capture="environment" className="hidden" onChange={function (e) { var _a; if ((_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0])
                    handleCameraCapture(item, e.target.files[0]); }}/>
                                            </div>

                                            {/* Info */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">🧱 Resztki</span>
                                                    <span className="text-[10px] text-slate-400 truncate">📍 {item.currentLocation || "Plac"}</span>
                                                </div>
                                                <h3 className="font-black text-sm text-slate-100 mt-1 leading-snug line-clamp-2">{item.name}</h3>
                                                {item.additionalInfo && <p className="text-[10px] text-slate-400 mt-0.5 italic line-clamp-1">{item.additionalInfo}</p>}

                                                {/* Przyciski pod nazwą */}
                                                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                                    {hasPhoto && (<label htmlFor={"camera-".concat(item.id)} className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer active:scale-95 transition">
                                                            <span>📸 Zmień zdjęcie</span>
                                                        </label>)}
                                                    {/* 🤖 ZAPYTAJ AI — przycisk przy każdej pozycji */}
                                                    <button onClick={function () { return openAiModal(item); }} className="inline-flex items-center gap-1 text-[10px] font-black text-purple-400 hover:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 px-2 py-0.5 rounded-lg active:scale-95 transition">
                                                        🤖 Zapytaj AI
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Dolny wiersz: stan + przyciski */}
                                        <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                                            <div onClick={function () { return handleExactQty(item); }} className="cursor-pointer group flex flex-col" title="Kliknij, aby wpisać stan">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Stan na placu:</span>
                                                <div className="flex items-baseline gap-1">
                                                    <span className="text-base font-black text-amber-400 group-hover:underline">{item.availableQuantity}</span>
                                                    <span className="text-xs font-bold text-slate-300">{item.unit || "szt."}</span>
                                                    <span className="text-[10px] text-slate-500">✏️</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button onClick={function () { return handleQuickDelta(item, -1); }} className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-red-400 border border-slate-700 font-black text-lg flex items-center justify-center active:scale-90 transition shadow-sm" title="Odejmij 1">−</button>
                                                <button onClick={function () { return handleExactQty(item); }} className="h-11 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-amber-300 border border-slate-700 font-bold text-xs flex items-center justify-center active:scale-90 transition shadow-sm" title="Wpisz stan">Wpisz</button>
                                                <button onClick={function () { return handleQuickDelta(item, 1); }} className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-emerald-400 border border-slate-700 font-black text-lg flex items-center justify-center active:scale-90 transition shadow-sm" title="Dodaj 1">+</button>
                                            </div>
                                        </div>
                                    </div>);
            })}
                        </div>))}

                {/* ══ ZAKŁADKA: STREFY ═══════════════════════════════════════ */}
                {activeTab === "strefy" && (<div className="space-y-4 mt-2">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-black text-white">🏭 Zapełnienie Stref</h2>
                                <p className="text-[10px] text-slate-400">Przesuń suwak, aby zaktualizować poziom zapełnienia strefy</p>
                            </div>
                            <button onClick={saveZonesToFirebase} disabled={isSavingZones} className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg disabled:opacity-50 flex items-center gap-1.5 active:scale-95 transition">
                                {isSavingZones ? <><span className="animate-spin inline-block">🔄</span> Zapis...</> : "💾 Zapisz"}
                            </button>
                        </div>

                        {storageLocations.map(function (loc) {
                var _a;
                var cap = loc.totalCapacity || 1;
                var occ = (_a = loc.currentOccupied) !== null && _a !== void 0 ? _a : 0;
                var pct = Math.round((occ / cap) * 100);
                var colors = getOccupancyColor(pct);
                return (<div key={loc.id} className={"bg-slate-900 border rounded-2xl p-4 shadow-md ".concat(colors.border)}>
                                    {/* Nagłówek strefy */}
                                    <div className="flex items-center justify-between mb-3">
                                        <div>
                                            <h3 className="font-black text-sm text-white">{loc.name}</h3>
                                            {loc.description && <p className="text-[10px] text-slate-400">{loc.description}</p>}
                                        </div>
                                        <div className={"text-right ".concat(colors.text)}>
                                            <span className="text-2xl font-black">{pct}%</span>
                                            <p className="text-[10px] font-bold">{occ} / {cap} jedn.</p>
                                        </div>
                                    </div>

                                    {/* Pasek postępu */}
                                    <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden mb-3">
                                        <div className={"h-full rounded-full transition-all duration-300 ".concat(colors.bar)} style={{ width: "".concat(Math.min(100, pct), "%") }}/>
                                    </div>

                                    {/* Suwak */}
                                    <div className="flex items-center gap-3">
                                        <span className="text-[10px] text-slate-500 w-4 text-right">0</span>
                                        <input type="range" min={0} max={cap} step={1} value={occ} onChange={function (e) { return handleZoneSliderChange(loc.id, Number(e.target.value)); }} className="flex-1 h-2 accent-amber-500 cursor-pointer"/>
                                        <span className="text-[10px] text-slate-500 w-8">{cap}</span>
                                    </div>

                                    {/* Szybkie przyciski 25/50/75/100% */}
                                    <div className="flex gap-1.5 mt-3 flex-wrap">
                                        {[0, 25, 50, 75, 100].map(function (p) { return (<button key={p} onClick={function () { return handleZoneSliderChange(loc.id, Math.round((p / 100) * cap)); }} className={"px-2.5 py-1 rounded-lg text-[10px] font-black transition active:scale-90 border ".concat(pct === p ? "bg-amber-500 text-slate-950 border-amber-400" : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700")}>
                                                {p}%
                                            </button>); })}
                                    </div>

                                    {/* Alert > 80% */}
                                    {pct >= 80 && (<div className="mt-3 bg-red-950/60 border border-red-700/50 rounded-xl px-3 py-2 text-[10px] text-red-300 font-bold flex items-center gap-2">
                                            <span>⚠️</span>
                                            <span>Strefa {pct >= 100 ? "PEŁNA" : "prawie pełna"}! Rozważ przeniesienie materiałów.</span>
                                        </div>)}

                                    {/* Kategorie strefy */}
                                    {loc.categories && loc.categories.length > 0 && (<div className="mt-2 flex flex-wrap gap-1">
                                            {loc.categories.map(function (cat) { return (<span key={cat} className="bg-slate-800 text-slate-400 border border-slate-700 text-[9px] px-1.5 py-0.5 rounded font-bold">
                                                    {cat}
                                                </span>); })}
                                        </div>)}
                                </div>);
            })}

                        <p className="text-[10px] text-slate-500 text-center pb-2">
                            Zmiany zapisują się do Firebase po kliknięciu „Zapisz" 💾
                        </p>
                    </div>)}
            </main>

            {/* ══ MODAL: Dodaj nową resztkę ════════════════════════════════════ */}
            {isAddModalOpen && (<div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
                    <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <span className="text-2xl">🧱</span>
                                <h2 className="text-base font-black text-white uppercase tracking-wider">Nowa resztka z placu</h2>
                            </div>
                            <button onClick={resetAddForm} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center font-bold">✕</button>
                        </div>

                        <form onSubmit={function (e) { e.preventDefault(); handleCreateNew(); }} className="mt-4 space-y-3.5">

                            {/* Nazwa + auto-kategoryzacja */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                    Nazwa resztki / materiału *
                                    {isAiCategorizingName && <span className="ml-2 text-purple-400 animate-pulse">🤖 AI analizuje...</span>}
                                </label>
                                <input type="text" required value={newItem.name} onChange={function (e) {
                var val = e.target.value;
                setNewItem(__assign(__assign({}, newItem), { name: val, category: newItem.category })); // nie resetuj kategorii
                handleAutoCategorizeName(val);
            }} placeholder="np. Klej Sopro S (25kg), Bednarka 25x4..." className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"/>
                                <p className="text-[10px] text-slate-500 mt-0.5">🤖 AI automatycznie zaproponuje kategorię po wpisaniu nazwy</p>
                            </div>

                            {/* Ilość i Jednostka */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Ilość *</label>
                                    <input type="number" step="any" required min="0" value={newItem.qty} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { qty: parseFloat(e.target.value) || 0 })); }} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm font-black text-amber-400 outline-none focus:border-amber-500"/>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Jednostka</label>
                                    <select value={newItem.unit} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { unit: e.target.value })); }} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-amber-500">
                                        <option value="szt.">szt. (sztuki)</option>
                                        <option value="worki">worki / worek</option>
                                        <option value="rolki">rolki / rolka</option>
                                        <option value="krąg">krąg / zwoje</option>
                                        <option value="mb">mb (metry bieżące)</option>
                                        <option value="m2">m2 (metry kw.)</option>
                                        <option value="op.">op. (opakowania)</option>
                                        <option value="kg">kg (kilogramy)</option>
                                        <option value="litry">litry</option>
                                        <option value="paleta">paleta</option>
                                    </select>
                                </div>
                            </div>

                            {/* Zdjęcie + przycisk Zapytaj AI z formularza */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Zdjęcie z placu</label>
                                <div className="flex items-center gap-3">
                                    <label htmlFor="new-item-camera" className="flex-1 py-3 px-4 rounded-xl border-2 border-dashed border-amber-500/50 hover:border-amber-400 bg-amber-500/10 text-amber-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition">
                                        <span className="text-xl">📸</span>
                                        <span>{newItem.photoFile ? "Zmień zdjęcie" : "Zrób zdjęcie aparatem"}</span>
                                    </label>
                                    <input id="new-item-camera" type="file" accept="image/*" capture="environment" className="hidden" onChange={function (e) {
                var _a;
                if ((_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]) {
                    var file = e.target.files[0];
                    setNewItem(__assign(__assign({}, newItem), { photoFile: file, photoPreview: URL.createObjectURL(file) }));
                    // Auto-identyfikacja ze zdjęcia w formularzu
                    handleAiIdentifyForForm(file);
                }
            }}/>
                                    {newItem.photoPreview && (<div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-700 bg-slate-800 flex-shrink-0 relative">
                                            <img src={newItem.photoPreview} alt="Podgląd" className="w-full h-full object-cover"/>
                                        </div>)}
                                </div>
                                {newItem.photoFile && (<p className="text-[10px] text-purple-400 mt-1 flex items-center gap-1">
                                        🤖 AI rozpoznaje materiał ze zdjęcia...
                                    </p>)}
                            </div>

                            {/* Kategoria + Podkategoria */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                        Kategoria Główna
                                        {newItem.category && <span className="ml-1 text-purple-400 text-[9px]">✨ AI</span>}
                                    </label>
                                    <select value={newItem.category} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { category: e.target.value, subcategory: "" })); }} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white font-semibold outline-none focus:border-amber-500">
                                        <option value="">-- Wybierz kategorię --</option>
                                        {categoriesList.map(function (cat) { return <option key={cat.id || cat.name} value={cat.name}>{cat.icon || "📦"} {cat.name}</option>; })}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Podkategoria</label>
                                    {(function () {
                var selectedCatDef = categoriesList.find(function (c) { return c.name === newItem.category || c.id === newItem.category; });
                var subList = (selectedCatDef === null || selectedCatDef === void 0 ? void 0 : selectedCatDef.subcategories) || [];
                return (<select value={newItem.subcategory} disabled={!newItem.category || subList.length === 0} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { subcategory: e.target.value })); }} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white font-semibold outline-none focus:border-amber-500 disabled:opacity-40 disabled:bg-slate-900">
                                                <option value="">{!newItem.category ? "-- Najpierw kategoria --" : subList.length === 0 ? "-- Brak podkategorii --" : "-- Wybierz podkategorię --"}</option>
                                                {subList.map(function (sub) { return <option key={sub} value={sub}>{sub}</option>; })}
                                            </select>);
            })()}
                                </div>
                            </div>

                            {/* Strefa */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Strefa składowania</label>
                                <select value={newItem.location} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { location: e.target.value })); }} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-amber-500">
                                    {storageLocations.map(function (loc) { return <option key={loc.id} value={loc.name}>📍 {loc.name} {loc.description ? "(".concat(loc.description, ")") : ""}</option>; })}
                                    {newItem.location && !storageLocations.some(function (l) { return l.name === newItem.location; }) && <option value={newItem.location}>📍 {newItem.location}</option>}
                                    <option value="Plac Główny">📍 Inne: Plac Główny</option>
                                </select>
                            </div>

                            {/* Uwagi */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Uwagi</label>
                                <textarea value={newItem.notes} onChange={function (e) { return setNewItem(__assign(__assign({}, newItem), { notes: e.target.value })); }} placeholder="np. Zwrot z budowy Grunwaldzka, otwarty worek..." rows={2} className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500"/>
                            </div>

                            {/* Przyciski */}
                            <div className="pt-3 flex gap-2">
                                <button type="button" onClick={resetAddForm} className="py-3 px-4 rounded-xl border border-slate-700 text-slate-300 font-bold text-xs">Anuluj</button>
                                <button type="submit" disabled={isSubmittingNew} className="flex-1 py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg disabled:opacity-50 flex items-center justify-center gap-2">
                                    {isSubmittingNew ? "ZAPISYWANIE..." : "✅ Zapisz na placu"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* ══ MODAL: AI Scan & Identify ════════════════════════════════════ */}
            {aiModalItem && (<div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
                    <div className="bg-slate-900 border border-purple-700/50 w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <span className="text-2xl">🤖</span>
                                <div>
                                    <h2 className="text-base font-black text-white uppercase tracking-wider">Zapytaj AI</h2>
                                    <p className="text-[10px] text-slate-400 truncate max-w-[200px]">{aiModalItem.name}</p>
                                </div>
                            </div>
                            <button onClick={function () { setAiModalItem(null); setAiResult(null); setAiError(null); }} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center font-bold">✕</button>
                        </div>

                        <div className="mt-4 space-y-4">
                            {/* Stan ładowania AI */}
                            {isAiLoading && (<div className="flex flex-col items-center justify-center py-8 gap-3">
                                    <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
                                    <p className="text-sm font-black text-purple-400 animate-pulse uppercase tracking-wider">Gemini AI analizuje zdjęcie...</p>
                                    <p className="text-[10px] text-slate-500">Rozpoznawanie materiału budowlanego</p>
                                </div>)}

                            {/* Błąd */}
                            {aiError && !isAiLoading && (<div className="bg-red-950/60 border border-red-700/50 rounded-2xl p-4 text-center">
                                    <span className="text-3xl block mb-2">❌</span>
                                    <p className="text-xs font-bold text-red-300">{aiError}</p>
                                </div>)}

                            {/* Wynik identyfikacji */}
                            {aiResult && !isAiLoading && (<div className="bg-purple-950/30 border border-purple-700/40 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                        <span className="text-2xl">✨</span>
                                        <div>
                                            <p className="text-[10px] font-bold text-purple-400 uppercase tracking-wider">AI Rozpoznał:</p>
                                            <p className="font-black text-white text-sm leading-tight">{aiResult.name}</p>
                                        </div>
                                        {/* Wskaźnik pewności */}
                                        <div className="ml-auto text-right">
                                            <p className="text-[10px] text-slate-400">Pewność</p>
                                            <p className={"font-black text-sm ".concat(aiResult.confidence >= 0.8 ? "text-emerald-400" : aiResult.confidence >= 0.5 ? "text-amber-400" : "text-red-400")}>
                                                {Math.round(aiResult.confidence * 100)}%
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="bg-slate-800/60 rounded-xl p-2.5">
                                            <p className="text-[9px] text-slate-400 uppercase tracking-wider">Kategoria</p>
                                            <p className="font-black text-xs text-purple-300 mt-0.5">📦 {aiResult.category}</p>
                                        </div>
                                        <div className="bg-slate-800/60 rounded-xl p-2.5">
                                            <p className="text-[9px] text-slate-400 uppercase tracking-wider">Jednostka</p>
                                            <p className="font-black text-xs text-purple-300 mt-0.5">📐 {aiResult.unit}</p>
                                        </div>
                                    </div>

                                    {aiResult.description && (<div className="bg-slate-800/40 rounded-xl p-3">
                                            <p className="text-[9px] text-slate-400 uppercase tracking-wider mb-1">Opis</p>
                                            <p className="text-xs text-slate-200 leading-relaxed">{aiResult.description}</p>
                                        </div>)}

                                    {aiResult.additionalInfo && (<div className="bg-amber-950/30 border border-amber-700/30 rounded-xl p-3">
                                            <p className="text-[9px] text-amber-400 uppercase tracking-wider mb-1">💡 Uwagi AI</p>
                                            <p className="text-xs text-amber-200 leading-relaxed">{aiResult.additionalInfo}</p>
                                        </div>)}
                                </div>)}

                            {/* Zrób nowe zdjęcie do analizy (gdy brak zdjęcia lub chcesz przeskanować inaczej) */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                                    {aiResult ? "🔄 Zrób nowe zdjęcie do ponownej analizy" : "📸 Zrób zdjęcie, aby AI rozpoznało materiał"}
                                </label>
                                <label htmlFor="ai-modal-camera" className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-purple-500/50 hover:border-purple-400 bg-purple-500/10 text-purple-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition">
                                    <span className="text-xl">📸</span>
                                    <span>Zrób zdjęcie aparatem</span>
                                </label>
                                <input id="ai-modal-camera" type="file" accept="image/*" capture="environment" className="hidden" onChange={function (e) {
                var _a;
                if ((_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]) {
                    handleAiIdentify(e.target.files[0]);
                }
            }}/>
                            </div>

                            <button onClick={function () { setAiModalItem(null); setAiResult(null); setAiError(null); }} className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition">
                                Zamknij
                            </button>
                        </div>
                    </div>
                </div>)}

            {/* ══ LIGHTBOX ══════════════════════════════════════════════════════ */}
            {lightboxUrl && (<div onClick={function () { return setLightboxUrl(null); }} className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 cursor-pointer animate-fade-in">
                    <button onClick={function () { return setLightboxUrl(null); }} className="absolute top-4 right-4 text-white font-bold bg-slate-800/80 px-4 py-2 rounded-full text-sm">✕ Zamknij</button>
                    <img src={lightboxUrl} alt="Powiększenie" className="max-w-full max-h-[85vh] object-contain rounded-2xl border border-slate-800 shadow-2xl"/>
                </div>)}

            {/* ══ MODAL PWA ═════════════════════════════════════════════════════ */}
            {isPwaModalOpen && (<div onClick={function () { return setIsPwaModalOpen(false); }} className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div onClick={function (e) { return e.stopPropagation(); }} className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-5 shadow-2xl text-left">
                        <div className="flex items-center gap-2 mb-3">
                            <span className="text-3xl">📱</span>
                            <div>
                                <h3 className="font-black text-sm text-white uppercase">Aplikacja na telefon</h3>
                                <p className="text-[10px] text-slate-400">Instalacja ikony na pulpicie</p>
                            </div>
                        </div>
                        <div className="space-y-3 text-xs text-slate-300 bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 leading-relaxed">
                            <div>
                                <p className="font-bold text-amber-400 mb-0.5">🍏 iPhone (Safari):</p>
                                <p>1. Kliknij ikonę <b>Udostępnij</b> (kwadrat ze strzałką).</p>
                                <p>2. Wybierz <b>„Do ekranu początkowego"</b>.</p>
                            </div>
                            <div className="border-t border-slate-700/60 pt-2">
                                <p className="font-bold text-amber-400 mb-0.5">🤖 Android (Chrome):</p>
                                <p>1. Kliknij <b>trzy kropki</b> w prawym górnym rogu.</p>
                                <p>2. Wybierz <b>„Dodaj do ekranu głównego"</b>.</p>
                            </div>
                        </div>
                        <button onClick={function () { return setIsPwaModalOpen(false); }} className="w-full mt-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition">Rozumiem</button>
                    </div>
                </div>)}

            {/* ══ TOAST ═════════════════════════════════════════════════════════ */}
            {toast && (<div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 bg-amber-500 text-slate-950 font-black text-xs py-2.5 px-4 rounded-2xl shadow-xl flex items-center justify-between animate-bounce">
                    <span>{toast}</span>
                    <button onClick={function () { return setToast(null); }} className="ml-3 font-bold text-slate-900">✕</button>
                </div>)}
        </div>);
}
