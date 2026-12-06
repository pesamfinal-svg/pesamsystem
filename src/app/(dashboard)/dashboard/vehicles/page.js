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
exports.default = VehiclesHub;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var link_1 = require("next/link");
function VehiclesHub() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)([]), vehicles = _a[0], setVehicles = _a[1];
    var _b = (0, react_1.useState)(true), loading = _b[0], setLoading = _b[1];
    var _c = (0, react_1.useState)(""), searchQuery = _c[0], setSearchQuery = _c[1];
    // Uprawnienia
    var canManage = user ? (0, permissions_1.hasPermission)("manageVehicles", user.rolePermissions, user.permissionOverrides) : false;
    // --- STANY DLA POJAZDÓW ---
    var _d = (0, react_1.useState)(false), isVehicleModalOpen = _d[0], setIsVehicleModalOpen = _d[1];
    var _e = (0, react_1.useState)(false), isEditing = _e[0], setIsEditing = _e[1];
    var _f = (0, react_1.useState)({
        summerTires: "Tak", winterTires: "Tak", currentTires: "Letnie",
        dateAdded: new Date().toISOString().split("T")[0], initialMileage: 0
    }), vehicleForm = _f[0], setVehicleForm = _f[1];
    var _g = (0, react_1.useState)(false), isSubmitting = _g[0], setIsSubmitting = _g[1];
    // --- STANY DLA NAPRAW ---
    var _h = (0, react_1.useState)(null), selectedVehicle = _h[0], setSelectedVehicle = _h[1];
    var _j = (0, react_1.useState)([]), repairs = _j[0], setRepairs = _j[1];
    var _k = (0, react_1.useState)(false), isRepairsLoading = _k[0], setIsRepairsLoading = _k[1];
    var _l = (0, react_1.useState)(false), isEditingRepair = _l[0], setIsEditingRepair = _l[1];
    var _m = (0, react_1.useState)(null), editingRepairId = _m[0], setEditingRepairId = _m[1];
    var _o = (0, react_1.useState)({
        date: new Date().toISOString().split("T")[0], cost: 0, accountingNumber: "",
        mileage: 0, comments: "", location: "", category: "",
        partsList: []
    }), repairForm = _o[0], setRepairForm = _o[1];
    var _p = (0, react_1.useState)([]), invoiceFiles = _p[0], setInvoiceFiles = _p[1];
    var _q = (0, react_1.useState)(false), isAiParsing = _q[0], setIsAiParsing = _q[1];
    var _r = (0, react_1.useState)(false), showAiSuccessBanner = _r[0], setShowAiSuccessBanner = _r[1];
    // --- STANY IMPORTERA CSV ---
    var _s = (0, react_1.useState)(false), isImportModalOpen = _s[0], setIsImportModalOpen = _s[1];
    var _t = (0, react_1.useState)(""), vehiclesCsv = _t[0], setVehiclesCsv = _t[1];
    var _u = (0, react_1.useState)(""), repairsCsv = _u[0], setRepairsCsv = _u[1];
    // --- STANY MASOWEGO IMPORTERA SKANÓW ---
    var _v = (0, react_1.useState)(false), isBulkUploading = _v[0], setIsBulkUploading = _v[1];
    var _w = (0, react_1.useState)(""), bulkUploadProgress = _w[0], setBulkUploadProgress = _w[1];
    // --- STANY MASOWEGO AUTOMATU UZUPEŁNIANIA AI ---
    var _x = (0, react_1.useState)(false), isProcessingEnrich = _x[0], setIsProcessingEnrich = _x[1];
    var _y = (0, react_1.useState)(0), enrichIndex = _y[0], setEnrichIndex = _y[1];
    var _z = (0, react_1.useState)(0), enrichTotal = _z[0], setEnrichTotal = _z[1];
    var _0 = (0, react_1.useState)([]), enrichLogs = _0[0], setEnrichLogs = _0[1];
    // ==========================================
    // LOGIKA BAZODANOWA (POBIERANIE)
    // ==========================================
    var fetchVehicles = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, querySnapshot, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "vehicles"), (0, firestore_1.orderBy)("brand", "asc"));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    querySnapshot = _a.sent();
                    setVehicles(querySnapshot.docs.map(function (doc) { return (__assign({ id: doc.id }, doc.data())); }));
                    return [3 /*break*/, 5];
                case 3:
                    error_1 = _a.sent();
                    console.error("Błąd podczas pobierania pojazdów:", error_1);
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () { fetchVehicles(); }, []);
    var filteredVehicles = vehicles.filter(function (v) {
        return "".concat(v.brand, " ").concat(v.model, " ").concat(v.registration).toLowerCase().replace(/\s/g, '').includes(searchQuery.toLowerCase().replace(/\s/g, ''));
    });
    var handleSaveVehicle = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var docRef, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    if (vehicleForm.currentTires === "Letnie" && vehicleForm.summerTires === "Nie")
                        throw new Error("Pojazd nie posiada opon letnich.");
                    if (vehicleForm.currentTires === "Zimowe" && vehicleForm.winterTires === "Nie")
                        throw new Error("Pojazd nie posiada opon zimowych.");
                    docRef = isEditing && vehicleForm.id ? (0, firestore_1.doc)(config_1.db, "vehicles", vehicleForm.id) : (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "vehicles"));
                    return [4 /*yield*/, (0, firestore_1.setDoc)(docRef, {
                            brand: vehicleForm.brand, model: vehicleForm.model, year: Number(vehicleForm.year),
                            registration: vehicleForm.registration, summerTires: vehicleForm.summerTires,
                            winterTires: vehicleForm.winterTires, currentTires: vehicleForm.currentTires,
                            inspectionDate: vehicleForm.inspectionDate, dateAdded: vehicleForm.dateAdded,
                            initialMileage: Number(vehicleForm.initialMileage),
                            updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                        }, { merge: true })];
                case 2:
                    _a.sent();
                    alert(isEditing ? "Pojazd zaktualizowany." : "Pojazd dodany.");
                    setIsVehicleModalOpen(false);
                    fetchVehicles();
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    alert("Błąd: " + error_2.message);
                    return [3 /*break*/, 5];
                case 4:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteVehicle = function (vehicleId, vehicleName) { return __awaiter(_this, void 0, void 0, function () {
        var error_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("\u26A0\uFE0F Czy na pewno chcesz trwale usun\u0105\u0107 pojazd ".concat(vehicleName, " z bazy?")))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, "vehicles", vehicleId))];
                case 2:
                    _a.sent();
                    alert("Pojazd usunięty.");
                    fetchVehicles();
                    return [3 /*break*/, 4];
                case 3:
                    error_3 = _a.sent();
                    alert("Błąd usuwania: " + error_3.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var openAddModal = function () {
        setVehicleForm({
            brand: "", model: "", year: new Date().getFullYear(), registration: "",
            summerTires: "Tak", winterTires: "Tak", currentTires: "Letnie",
            inspectionDate: "", dateAdded: new Date().toISOString().split("T")[0], initialMileage: 0
        });
        setIsEditing(false);
        setIsVehicleModalOpen(true);
    };
    var openEditModal = function (vehicle) {
        setVehicleForm(vehicle);
        setIsEditing(true);
        setIsVehicleModalOpen(true);
    };
    var fetchRepairs = function (vehicleId) { return __awaiter(_this, void 0, void 0, function () {
        var q, querySnapshot, loadedRepairs, error_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsRepairsLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "repairs"), (0, firestore_1.where)("vehicleId", "==", vehicleId));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    querySnapshot = _a.sent();
                    loadedRepairs = querySnapshot.docs.map(function (doc) { return (__assign({ id: doc.id }, doc.data())); });
                    loadedRepairs.sort(function (a, b) { return new Date(b.date).getTime() - new Date(a.date).getTime(); });
                    setRepairs(loadedRepairs);
                    return [3 /*break*/, 5];
                case 3:
                    error_4 = _a.sent();
                    console.error("Błąd pobierania napraw:", error_4);
                    return [3 /*break*/, 5];
                case 4:
                    setIsRepairsLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var openHistoryModal = function (vehicle) {
        setSelectedVehicle(vehicle);
        setRepairForm({
            date: new Date().toISOString().split("T")[0],
            cost: 0, accountingNumber: "", mileage: vehicle.initialMileage,
            comments: "", location: "", category: "",
            partsList: []
        });
        setInvoiceFiles([]);
        fetchRepairs(vehicle.id);
    };
    var closeHistoryModal = function () {
        setSelectedVehicle(null);
        setRepairs([]);
        handleCancelEditRepair();
    };
    var handleStartEditRepair = function (repair) {
        setIsEditingRepair(true);
        setEditingRepairId(repair.id);
        setRepairForm({
            date: repair.date,
            cost: repair.cost,
            accountingNumber: repair.accountingNumber,
            mileage: repair.mileage,
            comments: repair.comments,
            location: repair.location,
            category: repair.category || repair.repairType || "",
            invoiceUrl: repair.invoiceUrl,
            legacyId: repair.legacyId,
            partsList: repair.partsList || []
        });
        setInvoiceFiles([]);
        setShowAiSuccessBanner(false);
    };
    var handleCancelEditRepair = function () {
        setIsEditingRepair(false);
        setEditingRepairId(null);
        setRepairForm({
            date: new Date().toISOString().split("T")[0],
            cost: 0, accountingNumber: "", mileage: selectedVehicle ? selectedVehicle.initialMileage : 0,
            comments: "", location: "", category: "",
            partsList: []
        });
        setInvoiceFiles([]);
        setShowAiSuccessBanner(false);
    };
    var handleClipboardPaste = function (e) {
        var items = e.clipboardData.items;
        var _loop_1 = function (i) {
            if (items[i].type.indexOf("image") !== -1) {
                var blob = items[i].getAsFile();
                if (blob) {
                    var pastedFile_1 = new File([blob], "Screenshot_".concat(new Date().toISOString().replace(/[:.]/g, "-"), ".png"), { type: blob.type });
                    setInvoiceFiles(function (prev) { return __spreadArray(__spreadArray([], prev, true), [pastedFile_1], false); });
                }
            }
        };
        for (var i = 0; i < items.length; i++) {
            _loop_1(i);
        }
    };
    // ==========================================
    // POJEDYNCZE DODAWANIE NAPRAWY - AI
    // ==========================================
    var handleParseInvoiceWithAI = function () { return __awaiter(_this, void 0, void 0, function () {
        var filePromises, processedFiles, response, data_1, error_5;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (invoiceFiles.length === 0)
                        return [2 /*return*/, alert("Najpierw dodaj przynajmniej jeden plik (lub wklej zrzut ekranu)!")];
                    setIsAiParsing(true);
                    setShowAiSuccessBanner(false);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    filePromises = invoiceFiles.map(function (file) { return __awaiter(_this, void 0, void 0, function () {
                        var base64;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4 /*yield*/, new Promise(function (resolve, reject) {
                                        var reader = new FileReader();
                                        reader.readAsDataURL(file);
                                        reader.onload = function () { return resolve(reader.result.split(',')[1]); };
                                        reader.onerror = function (error) { return reject(error); };
                                    })];
                                case 1:
                                    base64 = _a.sent();
                                    return [2 /*return*/, { fileBase64: base64, mimeType: file.type }];
                            }
                        });
                    }); });
                    return [4 /*yield*/, Promise.all(filePromises)];
                case 2:
                    processedFiles = _a.sent();
                    return [4 /*yield*/, fetch('/api/parse-invoice', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ files: processedFiles })
                        })];
                case 3:
                    response = _a.sent();
                    return [4 /*yield*/, response.json()];
                case 4:
                    data_1 = _a.sent();
                    if (!response.ok)
                        throw new Error(data_1.error || "Nieudana analiza plików przez AI");
                    setRepairForm(function (prev) { return (__assign(__assign({}, prev), { date: data_1.date || prev.date, cost: data_1.cost || prev.cost, accountingNumber: data_1.accountingNumber || prev.accountingNumber, mileage: data_1.mileage || prev.mileage, comments: data_1.comments || prev.comments, category: data_1.category || prev.category, location: data_1.location || prev.location, partsList: data_1.partsList || [] })); });
                    setShowAiSuccessBanner(true);
                    return [3 /*break*/, 7];
                case 5:
                    error_5 = _a.sent();
                    alert("Błąd analizy AI: " + error_5.message);
                    return [3 /*break*/, 7];
                case 6:
                    setIsAiParsing(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    // ==========================================
    // ZAPIS NAPRAWY DO BAZY (DODAWANIE/EDYCJA)
    // ==========================================
    var handleSaveRepair = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var storage, finalInvoiceUrl, fileToUpload, fileNameToUpload, filePromises, processedFiles, mergeResponse, mergeData, byteCharacters, byteNumbers, i, byteArray, fileRef, repairRef, error_6;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!selectedVehicle)
                        return [2 /*return*/];
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 11, 12, 13]);
                    storage = (0, storage_1.getStorage)();
                    finalInvoiceUrl = repairForm.invoiceUrl || "";
                    if (!(invoiceFiles.length > 0)) return [3 /*break*/, 9];
                    fileToUpload = void 0;
                    fileNameToUpload = void 0;
                    if (!(invoiceFiles.length === 1 && invoiceFiles[0].type === "application/pdf")) return [3 /*break*/, 2];
                    fileToUpload = invoiceFiles[0];
                    fileNameToUpload = invoiceFiles[0].name;
                    return [3 /*break*/, 6];
                case 2:
                    filePromises = invoiceFiles.map(function (file) { return __awaiter(_this, void 0, void 0, function () {
                        var base64;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4 /*yield*/, new Promise(function (resolve, reject) {
                                        var reader = new FileReader();
                                        reader.readAsDataURL(file);
                                        reader.onload = function () { return resolve(reader.result.split(',')[1]); };
                                        reader.onerror = function (error) { return reject(error); };
                                    })];
                                case 1:
                                    base64 = _a.sent();
                                    return [2 /*return*/, { fileBase64: base64, mimeType: file.type }];
                            }
                        });
                    }); });
                    return [4 /*yield*/, Promise.all(filePromises)];
                case 3:
                    processedFiles = _a.sent();
                    return [4 /*yield*/, fetch('/api/merge-attachments', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ files: processedFiles })
                        })];
                case 4:
                    mergeResponse = _a.sent();
                    return [4 /*yield*/, mergeResponse.json()];
                case 5:
                    mergeData = _a.sent();
                    if (!mergeResponse.ok)
                        throw new Error(mergeData.error || "Błąd łączenia plików");
                    byteCharacters = atob(mergeData.pdfBase64);
                    byteNumbers = new Array(byteCharacters.length);
                    for (i = 0; i < byteCharacters.length; i++) {
                        byteNumbers[i] = byteCharacters.charCodeAt(i);
                    }
                    byteArray = new Uint8Array(byteNumbers);
                    fileToUpload = new Blob([byteArray], { type: 'application/pdf' });
                    fileNameToUpload = "Polaczone_Dokumenty_".concat(Date.now(), ".pdf");
                    _a.label = 6;
                case 6:
                    fileRef = (0, storage_1.ref)(storage, "vehicles/invoices/".concat(Date.now(), "_").concat(fileNameToUpload));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, fileToUpload)];
                case 7:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                case 8:
                    finalInvoiceUrl = _a.sent();
                    _a.label = 9;
                case 9:
                    repairRef = void 0;
                    if (isEditingRepair && editingRepairId) {
                        repairRef = (0, firestore_1.doc)(config_1.db, "repairs", editingRepairId);
                    }
                    else {
                        repairRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "repairs"));
                    }
                    return [4 /*yield*/, (0, firestore_1.setDoc)(repairRef, __assign({ vehicleId: selectedVehicle.id, date: repairForm.date, cost: Number(repairForm.cost), accountingNumber: repairForm.accountingNumber, mileage: Number(repairForm.mileage), comments: repairForm.comments, location: repairForm.location, category: repairForm.category || "Inne", invoiceUrl: finalInvoiceUrl, partsList: repairForm.partsList || [], updatedAt: new Date().toISOString() }, (repairForm.legacyId && { legacyId: repairForm.legacyId })), { merge: true })];
                case 10:
                    _a.sent();
                    alert(isEditingRepair ? "Wpis naprawy został pomyślnie zaktualizowany." : "Naprawa została pomyślnie zapisana w systemie!");
                    handleCancelEditRepair();
                    if (!isEditingRepair) {
                        closeHistoryModal();
                        fetchVehicles();
                    }
                    else {
                        fetchRepairs(selectedVehicle.id);
                    }
                    return [3 /*break*/, 13];
                case 11:
                    error_6 = _a.sent();
                    alert("Błąd podczas zapisywania naprawy: " + error_6.message);
                    return [3 /*break*/, 13];
                case 12:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 13: return [2 /*return*/];
            }
        });
    }); };
    var handleDeleteRepair = function (repairId) { return __awaiter(_this, void 0, void 0, function () {
        var repairRef, repairSnap, repairData, invoiceUrl, storage, fileRef, error_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("⚠️ Czy na pewno chcesz trwale usunąć ten wpis o naprawie?"))
                        return [2 /*return*/];
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 6, 7, 8]);
                    repairRef = (0, firestore_1.doc)(config_1.db, "repairs", repairId);
                    return [4 /*yield*/, (0, firestore_1.getDoc)(repairRef)];
                case 2:
                    repairSnap = _a.sent();
                    if (!repairSnap.exists()) return [3 /*break*/, 4];
                    repairData = repairSnap.data();
                    invoiceUrl = repairData.invoiceUrl;
                    if (!(invoiceUrl && invoiceUrl.includes("firebasestorage.googleapis.com"))) return [3 /*break*/, 4];
                    storage = (0, storage_1.getStorage)();
                    fileRef = (0, storage_1.ref)(storage, invoiceUrl);
                    return [4 /*yield*/, (0, storage_1.deleteObject)(fileRef)];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [4 /*yield*/, (0, firestore_1.deleteDoc)(repairRef)];
                case 5:
                    _a.sent();
                    alert("Wpis naprawy oraz powiązany skan PDF zostały trwale usunięte z systemu.");
                    if (selectedVehicle)
                        fetchRepairs(selectedVehicle.id);
                    return [3 /*break*/, 8];
                case 6:
                    error_7 = _a.sent();
                    alert("Błąd podczas usuwania: " + error_7.message);
                    return [3 /*break*/, 8];
                case 7:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var handleUploadLegacyInvoice = function (repairDocId, legacyId, file) { return __awaiter(_this, void 0, void 0, function () {
        var storage, fileRef, downloadUrl, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsSubmitting(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    storage = (0, storage_1.getStorage)();
                    fileRef = (0, storage_1.ref)(storage, "vehicles/invoices/legacy_Naprawa_".concat(legacyId, "_").concat(file.name));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, file)];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                case 3:
                    downloadUrl = _a.sent();
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "repairs", repairDocId), {
                            invoiceUrl: downloadUrl,
                            updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                        }, { merge: true })];
                case 4:
                    _a.sent();
                    alert("Skan faktury dla starego wpisu Naprawa_".concat(legacyId, " zosta\u0142 pomy\u015Blnie wgrany i podpi\u0119ty!"));
                    if (selectedVehicle)
                        fetchRepairs(selectedVehicle.id);
                    return [3 /*break*/, 7];
                case 5:
                    e_1 = _a.sent();
                    alert("Błąd wgrywania skanu: " + e_1.message);
                    return [3 /*break*/, 7];
                case 6:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handleBulkUploadInvoices = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var files, successCount, notFoundCount, storage, i, file, match, legacyId, q, snap, fileRef, downloadUrl, _i, _a, docSnap, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    files = e.target.files;
                    if (!files || files.length === 0)
                        return [2 /*return*/];
                    if (!confirm("Wybrano ".concat(files.length, " plik\u00F3w.\nCzy chcesz rozpocz\u0105\u0107 masowe wgrywanie? System dopasuje pliki \"Naprawa_X.pdf\" do odpowiednich wpis\u00F3w w bazie.\n\nPROSZ\u0118 NIE ZAMYKA\u0106 ZAK\u0141ADKI W TRAKCIE PROCESU!"))) {
                        e.target.value = "";
                        return [2 /*return*/];
                    }
                    setIsBulkUploading(true);
                    successCount = 0;
                    notFoundCount = 0;
                    storage = (0, storage_1.getStorage)();
                    i = 0;
                    _b.label = 1;
                case 1:
                    if (!(i < files.length)) return [3 /*break*/, 12];
                    file = files[i];
                    setBulkUploadProgress("Wgrywanie: ".concat(i + 1, " z ").concat(files.length, " (").concat(file.name, ")..."));
                    match = file.name.match(/Naprawa_(\d+)/i);
                    if (!match) {
                        console.warn("Plik ".concat(file.name, " pomini\u0119ty - nie pasuje do schematu \"Naprawa_X\""));
                        return [3 /*break*/, 11];
                    }
                    legacyId = match[1];
                    _b.label = 2;
                case 2:
                    _b.trys.push([2, 10, , 11]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "repairs"), (0, firestore_1.where)("legacyId", "==", legacyId));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 3:
                    snap = _b.sent();
                    if (snap.empty) {
                        notFoundCount++;
                        return [3 /*break*/, 11];
                    }
                    fileRef = (0, storage_1.ref)(storage, "vehicles/invoices/legacy_".concat(file.name));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, file)];
                case 4:
                    _b.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                case 5:
                    downloadUrl = _b.sent();
                    _i = 0, _a = snap.docs;
                    _b.label = 6;
                case 6:
                    if (!(_i < _a.length)) return [3 /*break*/, 9];
                    docSnap = _a[_i];
                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "repairs", docSnap.id), {
                            invoiceUrl: downloadUrl,
                            updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                        }, { merge: true })];
                case 7:
                    _b.sent();
                    _b.label = 8;
                case 8:
                    _i++;
                    return [3 /*break*/, 6];
                case 9:
                    successCount++;
                    return [3 /*break*/, 11];
                case 10:
                    err_1 = _b.sent();
                    console.error("B\u0142\u0105d wgrywania pliku ".concat(file.name, ":"), err_1);
                    return [3 /*break*/, 11];
                case 11:
                    i++;
                    return [3 /*break*/, 1];
                case 12:
                    setIsBulkUploading(false);
                    setBulkUploadProgress("");
                    e.target.value = "";
                    alert("\u2705 Masowy import skan\u00F3w zako\u0144czony!\n\nPodpi\u0119to poprawnie: ".concat(successCount, " plik\u00F3w.\nNie znaleziono naprawy w bazie dla: ").concat(notFoundCount, " plik\u00F3w."));
                    if (selectedVehicle)
                        fetchRepairs(selectedVehicle.id);
                    return [2 /*return*/];
            }
        });
    }); };
    var handleImportCSV = function () { return __awaiter(_this, void 0, void 0, function () {
        var parseCSV, storage, vDelimiter, vehicleRows, idMap, i, cols, oldId, brand, model, year, registration, summerTires, winterTires, currentTires, inspectionDate, dateAdded, initialMileage, vehicleRef, rDelimiter, repairRows, i, cols, legacyId, oldVehicleId, dateRaw, date, cost, accountingNumber, mileage, comments, location_1, category, newVehicleId, invoiceUrl, fileRef, err_2, repairRef, e_2;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!vehiclesCsv.trim())
                        return [2 /*return*/, alert("Wklej przynajmniej dane pojazdów!")];
                    setIsSubmitting(true);
                    parseCSV = function (text, delimiter) {
                        var lines = [];
                        var row = [""];
                        var inQuotes = false;
                        for (var i = 0; i < text.length; i++) {
                            var c = text[i];
                            var next = text[i + 1];
                            if (c === '"') {
                                if (inQuotes && next === '"') {
                                    row[row.length - 1] += '"';
                                    i++;
                                }
                                else {
                                    inQuotes = !inQuotes;
                                }
                            }
                            else if (c === delimiter && !inQuotes) {
                                row.push("");
                            }
                            else if ((c === '\r' || c === '\n') && !inQuotes) {
                                if (c === '\r' && next === '\n')
                                    i++;
                                lines.push(row);
                                row = [""];
                            }
                            else {
                                row[row.length - 1] += c;
                            }
                        }
                        if (row.length > 1 || row[0] !== "") {
                            lines.push(row);
                        }
                        return lines;
                    };
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 14, 15, 16]);
                    storage = (0, storage_1.getStorage)();
                    vDelimiter = vehiclesCsv.includes(';') ? ';' : ',';
                    vehicleRows = parseCSV(vehiclesCsv, vDelimiter);
                    idMap = {};
                    i = 1;
                    _b.label = 2;
                case 2:
                    if (!(i < vehicleRows.length)) return [3 /*break*/, 5];
                    cols = vehicleRows[i].map(function (c) { return c.trim(); });
                    if (cols.length < 5 || !cols[0])
                        return [3 /*break*/, 4];
                    oldId = cols[0];
                    brand = cols[1];
                    model = cols[2];
                    year = Number(cols[3]) || 2000;
                    registration = cols[4];
                    summerTires = (cols[5] === "Tak" || cols[5] === "TAK" || cols[5] === "Tak") ? "Tak" : "Nie";
                    winterTires = (cols[6] === "Tak" || cols[6] === "TAK" || cols[6] === "Tak") ? "Tak" : "Nie";
                    currentTires = cols[7] === "Zimowe" ? "Zimowe" : "Letnie";
                    inspectionDate = cols[8] || "";
                    dateAdded = cols[9] || new Date().toISOString().split("T")[0];
                    initialMileage = Number(cols[10]) || 0;
                    vehicleRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "vehicles"));
                    return [4 /*yield*/, (0, firestore_1.setDoc)(vehicleRef, {
                            brand: brand,
                            model: model,
                            year: year,
                            registration: registration,
                            summerTires: summerTires,
                            winterTires: winterTires,
                            currentTires: currentTires,
                            inspectionDate: inspectionDate,
                            dateAdded: dateAdded,
                            initialMileage: initialMileage,
                            updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                        })];
                case 3:
                    _b.sent();
                    idMap[oldId] = vehicleRef.id;
                    _b.label = 4;
                case 4:
                    i++;
                    return [3 /*break*/, 2];
                case 5:
                    if (!repairsCsv.trim()) return [3 /*break*/, 13];
                    rDelimiter = repairsCsv.includes(';') ? ';' : ',';
                    repairRows = parseCSV(repairsCsv, rDelimiter);
                    i = 1;
                    _b.label = 6;
                case 6:
                    if (!(i < repairRows.length)) return [3 /*break*/, 13];
                    cols = repairRows[i].map(function (c) { return c.trim(); });
                    if (cols.length < 3 || !cols[0])
                        return [3 /*break*/, 12];
                    legacyId = cols[0];
                    oldVehicleId = cols[1];
                    dateRaw = cols[2];
                    date = dateRaw ? dateRaw.split(" ")[0] : "";
                    cost = parseFloat((_a = cols[3]) === null || _a === void 0 ? void 0 : _a.replace(',', '.')) || 0;
                    accountingNumber = cols[4] || "";
                    mileage = Number(cols[5]) || 0;
                    comments = cols[6] || "";
                    location_1 = cols[7] || "";
                    category = cols[8] || cols[9] || "Inne";
                    newVehicleId = idMap[oldVehicleId];
                    if (!newVehicleId) {
                        return [3 /*break*/, 12];
                    }
                    invoiceUrl = "";
                    _b.label = 7;
                case 7:
                    _b.trys.push([7, 9, , 10]);
                    fileRef = (0, storage_1.ref)(storage, "vehicles/invoices/legacy_Naprawa_".concat(legacyId, ".pdf"));
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                case 8:
                    invoiceUrl = _b.sent();
                    return [3 /*break*/, 10];
                case 9:
                    err_2 = _b.sent();
                    return [3 /*break*/, 10];
                case 10:
                    repairRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "repairs"));
                    return [4 /*yield*/, (0, firestore_1.setDoc)(repairRef, __assign(__assign({ vehicleId: newVehicleId, date: date, cost: cost, accountingNumber: accountingNumber, mileage: mileage, comments: comments, location: location_1, category: category, legacyId: legacyId }, (invoiceUrl && { invoiceUrl: invoiceUrl })), { updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                         }))];
                case 11:
                    _b.sent();
                    _b.label = 12;
                case 12:
                    i++;
                    return [3 /*break*/, 6];
                case 13:
                    alert("✅ Import zakończony pomyślnie! Baza pojazdów i napraw została zmigrowana, a istniejące pliki PDF zostały automatycznie zlinkowane.");
                    setIsImportModalOpen(false);
                    setVehiclesCsv("");
                    setRepairsCsv("");
                    fetchVehicles();
                    return [3 /*break*/, 16];
                case 14:
                    e_2 = _b.sent();
                    alert("Błąd podczas importu: " + e_2.message);
                    return [3 /*break*/, 16];
                case 15:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 16: return [2 /*return*/];
            }
        });
    }); };
    // =========================================================================
    // MASOWY AUTOMAT UZUPEŁNIANIA DANYCH AI BEZPOŚREDNIO W IMPORTERZE
    // =========================================================================
    var handleStartEnrichment = function () { return __awaiter(_this, void 0, void 0, function () {
        var q, snap, allRepairs, targets, _loop_2, i, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsProcessingEnrich(true);
                    setEnrichLogs(["[START] Skanowanie bazy danych..."]);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, 8, 9]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "repairs"), (0, firestore_1.where)("legacyId", "!=", ""));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 2:
                    snap = _a.sent();
                    allRepairs = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    targets = allRepairs.filter(function (r) { return !!r.invoiceUrl; });
                    setEnrichTotal(targets.length);
                    if (targets.length === 0) {
                        addEnrichLog("✓ Wszystkie zaimportowane naprawy mają już wyodrębnione części i opisy! Brak pracy.");
                        setIsProcessingEnrich(false);
                        return [2 /*return*/];
                    }
                    addEnrichLog("Znaleziono ".concat(targets.length, " napraw wymagaj\u0105cych analizy i uzupe\u0142nienia."));
                    _loop_2 = function (i) {
                        var repair, fileRes, blob_1, base64, response, data, partsFound, err_4;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    repair = targets[i];
                                    setEnrichIndex(i + 1);
                                    addEnrichLog("\u2699\uFE0F [".concat(i + 1, "/").concat(targets.length, "] Pobieranie i analiza faktury o starym ID: ").concat(repair.legacyId, "..."));
                                    _b.label = 1;
                                case 1:
                                    _b.trys.push([1, 9, , 10]);
                                    return [4 /*yield*/, fetch(repair.invoiceUrl)];
                                case 2:
                                    fileRes = _b.sent();
                                    return [4 /*yield*/, fileRes.blob()];
                                case 3:
                                    blob_1 = _b.sent();
                                    return [4 /*yield*/, new Promise(function (resolve, reject) {
                                            var reader = new FileReader();
                                            reader.readAsDataURL(blob_1);
                                            reader.onload = function () { return resolve(reader.result.split(',')[1]); };
                                            reader.onerror = function (error) { return reject(error); };
                                        })];
                                case 4:
                                    base64 = _b.sent();
                                    return [4 /*yield*/, fetch('/api/parse-invoice', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ files: [{ fileBase64: base64, mimeType: blob_1.type }] })
                                        })];
                                case 5:
                                    response = _b.sent();
                                    return [4 /*yield*/, response.json()];
                                case 6:
                                    data = _b.sent();
                                    if (!response.ok)
                                        throw new Error(data.error || "Błąd API Gemini");
                                    return [4 /*yield*/, (0, firestore_1.setDoc)((0, firestore_1.doc)(config_1.db, "repairs", repair.id), {
                                            comments: data.comments || repair.comments,
                                            category: data.category || repair.category || repair.repairType || "Inne",
                                            partsList: data.partsList || [],
                                            registrationNumberFromInvoice: data.registrationNumber || "",
                                            hasAiData: true,
                                            updatedAt: new Date().toISOString() // 🔄 DODANO: updatedAt dla Dexie Sync
                                        }, { merge: true })];
                                case 7:
                                    _b.sent();
                                    partsFound = data.partsList && data.partsList.length > 0 ? data.partsList.join(", ") : "brak";
                                    addEnrichLog("\u2705 [SUKCES] Kategoria: ".concat(data.category, " | Wykryte cz\u0119\u015Bci: [").concat(partsFound, "]"));
                                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, 3000); })];
                                case 8:
                                    _b.sent();
                                    return [3 /*break*/, 10];
                                case 9:
                                    err_4 = _b.sent();
                                    addEnrichLog("\u274C [B\u0141\u0104D] Naprawa o starym ID ".concat(repair.legacyId, ": ").concat(err_4.message));
                                    return [3 /*break*/, 10];
                                case 10: return [2 /*return*/];
                            }
                        });
                    };
                    i = 0;
                    _a.label = 3;
                case 3:
                    if (!(i < targets.length)) return [3 /*break*/, 6];
                    return [5 /*yield**/, _loop_2(i)];
                case 4:
                    _a.sent();
                    _a.label = 5;
                case 5:
                    i++;
                    return [3 /*break*/, 3];
                case 6:
                    addEnrichLog("🎉 [ZAKOŃCZONO] Wszystkie naprawy zostały pomyślnie uaktualnione przez AI!");
                    return [3 /*break*/, 9];
                case 7:
                    err_3 = _a.sent();
                    addEnrichLog("❌ Błąd krytyczny skanowania bazy: " + err_3.message);
                    return [3 /*break*/, 9];
                case 8:
                    setIsProcessingEnrich(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    var addEnrichLog = function (msg) {
        setEnrichLogs(function (prev) { return __spreadArray([msg], prev, true); });
    };
    if (loading)
        return <div className="p-10 text-center animate-pulse">Ładowanie modułu floty...</div>;
    return (<div className="p-6 md:p-10 max-w-7xl mx-auto animate-fade-in space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-200 pb-6">
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">Flota i Pojazdy</h1>
                    <p className="text-sm text-slate-500 mt-1">Zarządzanie samochodami firmowymi, przeglądami i naprawami.</p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <input type="text" placeholder="Szukaj (marka, rejestracja)..." value={searchQuery} onChange={function (e) { return setSearchQuery(e.target.value); }} className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm outline-none focus:border-blue-500 font-medium w-full md:w-64"/>
                    <link_1.default href="/dashboard/vehicles/reports" className="bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 px-5 py-3 rounded-xl font-bold transition flex items-center gap-1.5 shadow-sm">
                        📊 Raporty Floty
                    </link_1.default>
                    {canManage && (<>
                            <button onClick={function () { return setIsImportModalOpen(true); }} className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-5 py-3 rounded-xl font-bold transition">
                                📥 Import z Excela (CSV)
                            </button>
                            <button onClick={openAddModal} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold shadow-md transition whitespace-nowrap">
                                + Dodaj Pojazd
                            </button>
                        </>)}
                </div>
            </div>

            {/* LISTA POJAZDÓW */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredVehicles.length === 0 ? (<div className="col-span-full p-10 text-center text-slate-400 bg-slate-50 rounded-2xl border border-dashed">
                        Brak pojazdów spełniających kryteria.
                    </div>) : (filteredVehicles.map(function (vehicle) {
            var today = new Date();
            var inspDate = new Date(vehicle.inspectionDate);
            var daysToInspection = Math.ceil((inspDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
            var needsInspectionSoon = daysToInspection <= 60 && daysToInspection >= 0;
            var inspectionOverdue = daysToInspection < 0;
            return (<div key={vehicle.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between group relative overflow-hidden">
                                {inspectionOverdue && <div className="absolute top-0 left-0 w-full h-1.5 bg-red-600"></div>}
                                {needsInspectionSoon && <div className="absolute top-0 left-0 w-full h-1.5 bg-orange-400"></div>}

                                <div>
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="text-lg font-black text-slate-800 leading-tight">{vehicle.brand} {vehicle.model}</h3>
                                            <span className="inline-block mt-1 bg-slate-100 border border-slate-200 text-slate-700 font-mono font-bold text-xs px-2 py-0.5 rounded uppercase tracking-widest">
                                                {vehicle.registration}
                                            </span>
                                        </div>
                                        <span className="text-3xl opacity-20">🚙</span>
                                    </div>

                                    <div className="space-y-2 text-sm text-slate-600 mb-6">
                                        <div className="flex justify-between border-b pb-1">
                                            <span className="text-slate-400">Rok produkcji:</span>
                                            <span className="font-bold">{vehicle.year}</span>
                                        </div>
                                        <div className="flex justify-between border-b pb-1">
                                            <span className="text-slate-400">Założone opony:</span>
                                            <span className="font-bold flex items-center gap-1">
                                                {vehicle.currentTires === "Zimowe" ? "❄️ Zimowe" : "☀️ Letnie"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between border-b pb-1">
                                            <span className="text-slate-400">Ważność przeglądu:</span>
                                            <span className={"font-bold ".concat(inspectionOverdue ? 'text-red-600' : needsInspectionSoon ? 'text-orange-600' : 'text-green-600')}>
                                                {vehicle.inspectionDate}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-2 mt-auto pt-4 border-t border-slate-100">
                                    <button onClick={function () { return openHistoryModal(vehicle); }} className="flex-1 bg-slate-100 hover:bg-purple-100 text-purple-700 font-bold py-2 rounded-lg text-xs transition border border-slate-200 hover:border-purple-300">
                                        🛠️ Historia i Naprawy
                                    </button>

                                    {canManage && (<>
                                            <button onClick={function () { return openEditModal(vehicle); }} className="bg-slate-100 hover:bg-blue-100 text-blue-700 font-bold px-3 py-2 rounded-lg text-xs transition">
                                                Edytuj
                                            </button>
                                            <button onClick={function () { return handleDeleteVehicle(vehicle.id, "".concat(vehicle.brand, " ").concat(vehicle.model)); }} className="bg-slate-100 hover:bg-red-100 text-red-600 font-bold px-3 py-2 rounded-lg text-xs transition">
                                                Usuń
                                            </button>
                                        </>)}
                                </div>
                            </div>);
        }))}
            </div>

            {/* MODAL: HISTORIA I NAPRAWY */}
            {selectedVehicle && (<div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden animate-fade-in border-t-8 border-purple-600">
                        <div className="p-6 bg-slate-50 border-b flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-black text-slate-800">Karta Pojazdu: {selectedVehicle.brand} {selectedVehicle.model}</h2>
                                <p className="text-sm text-slate-500 font-mono font-bold mt-1">Nr rej: <span className="text-blue-600">{selectedVehicle.registration}</span> | Baza od: {selectedVehicle.dateAdded}</p>
                            </div>
                            <button onClick={closeHistoryModal} className="text-4xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <div className="flex-1 flex overflow-hidden">
                            {/* LEWA STRONA: Lista napraw */}
                            <div className="w-2/3 border-r flex flex-col bg-slate-50/50">
                                <div className="p-4 border-b bg-white flex justify-between items-center">
                                    <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Historia serwisowa ({repairs.length})</span>
                                </div>
                                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                    {isRepairsLoading ? (<div className="text-center p-10 text-slate-400 animate-pulse">Pobieranie historii napraw...</div>) : repairs.length === 0 ? (<div className="text-center p-10 bg-white border-2 border-dashed rounded-2xl text-slate-400">
                                            Brak wpisów o naprawach dla tego pojazdu.
                                        </div>) : (repairs.map(function (repair) { return (<div key={repair.id} className="bg-white p-5 border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition">
                                                <div className="flex justify-between items-start mb-3 border-b border-slate-100 pb-3">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-black text-lg text-slate-800">{repair.date}</span>
                                                            <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2 py-0.5 rounded uppercase">{repair.category || repair.repairType || "Nieznany typ"}</span>
                                                            {repair.legacyId && <span className="bg-yellow-100 text-yellow-800 text-[10px] font-black px-2 py-0.5 rounded uppercase border border-yellow-200">Stare ID: {repair.legacyId} (Migracja)</span>}
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-400 uppercase mt-1 block">
                                                            Przebieg: <span className="text-blue-600">{repair.mileage.toLocaleString()} km</span>
                                                        </span>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="block font-black text-xl text-red-600">{repair.cost.toLocaleString()} PLN</span>
                                                        {repair.accountingNumber && <span className="text-[10px] text-slate-400 font-mono">Faktura: {repair.accountingNumber}</span>}
                                                    </div>
                                                </div>

                                                <div className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100 mb-3">
                                                    <span className="font-bold text-slate-500 text-xs uppercase block mb-1">Opis prac / Wymienione części:</span>
                                                    {repair.comments || <i className="text-slate-400">Brak opisu</i>}
                                                </div>

                                                {/* --- LISTA CZĘŚCI (TAGI) W HISTORII LEWEGO PANELU --- */}
                                                {repair.partsList && repair.partsList.length > 0 && (<div className="flex flex-wrap gap-1.5 mb-3">
                                                        {repair.partsList.map(function (part, index) { return (<span key={index} className="bg-slate-100 border border-slate-200 text-slate-600 font-semibold px-2 py-0.5 rounded-full text-[10px] flex items-center gap-1">
                                                                ⚙️ {part}
                                                            </span>); })}
                                                    </div>)}

                                                <div className="flex flex-col gap-2">
                                                    <div className="flex justify-between items-center">
                                                        <div className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                                                            <span>📍 Warsztat:</span> {repair.location || "Nieznany"}
                                                        </div>
                                                        <div className="flex gap-2">
                                                            {repair.invoiceUrl && (<a href={repair.invoiceUrl} target="_blank" rel="noreferrer" className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition border border-blue-200">
                                                                    📄 Zobacz Skan
                                                                </a>)}
                                                            {canManage && (<button onClick={function () { return handleStartEditRepair(repair); }} className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition border border-blue-200">
                                                                    Edytuj
                                                                </button>)}
                                                            {canManage && (<button onClick={function () { return handleDeleteRepair(repair.id); }} className="bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition border border-red-200">
                                                                    Usuń
                                                                </button>)}
                                                        </div>
                                                    </div>

                                                    {/* ŻÓŁTY PANEL WGRYWANIA STARYCH SKANÓW DLA ZAIMPORTOWANYCH REKORDÓW */}
                                                    {repair.legacyId && !repair.invoiceUrl && canManage && (<div className="mt-2 bg-yellow-50 p-3 rounded-xl border border-yellow-200 flex items-center justify-between gap-4 animate-pulse">
                                                            <div>
                                                                <p className="text-xs font-bold text-yellow-800">Brak skanu faktury</p>
                                                                <p className="text-[10px] text-yellow-600 mt-0.5">Wgraj plik: <code className="bg-yellow-100 px-1 py-0.5 rounded font-black font-mono">Naprawa_{repair.legacyId}</code></p>
                                                            </div>
                                                            <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={function (e) {
                        var _a;
                        var file = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0];
                        if (file)
                            handleUploadLegacyInvoice(repair.id, repair.legacyId, file);
                    }} className="text-xs text-slate-500 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:bg-yellow-200 file:text-yellow-800 cursor-pointer"/>
                                                        </div>)}
                                                </div>
                                            </div>); }))}
                                </div>
                            </div>

                            {/* PRAWA STRONA: Formularz nowej naprawy / Edycji */}
                            <div onPaste={handleClipboardPaste} className="w-1/3 flex flex-col bg-white relative">
                                {/* ASYSTENT ŁADOWANIA AI (OVERLAY) */}
                                {isAiParsing && (<div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-6 text-center animate-fade-in">
                                        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                                        <h4 className="text-sm font-black text-indigo-900 uppercase tracking-wider">Sztuczna Inteligencja czyta fakturę...</h4>
                                        <p className="text-xs text-indigo-600 mt-1 max-w-[200px]">Trwa wyciąganie danych OCR i mapowanie formularza. Proszę czekać.</p>
                                    </div>)}

                                <div className={"p-4 border-b flex justify-between items-center ".concat(isEditingRepair ? 'bg-orange-50' : 'bg-purple-50')}>
                                    <span className={"text-xs font-black uppercase tracking-wider ".concat(isEditingRepair ? 'text-orange-800' : 'text-purple-800')}>
                                        {isEditingRepair ? "✏️ Edytuj Wpis Serwisowy" : "➕ Zarejestruj Naprawę"}
                                    </span>
                                    {isEditingRepair && (<button type="button" onClick={handleCancelEditRepair} className="text-[10px] font-bold text-orange-700 hover:underline">
                                            Anuluj edycję
                                        </button>)}
                                </div>
                                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                                    {/* FIOLETOWY BANER SUKCESU AI */}
                                    {showAiSuccessBanner && (<div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 text-xs text-indigo-950 font-bold flex items-start gap-3 shadow-sm animate-fade-in">
                                            <span className="text-lg">✨</span>
                                            <div>
                                                <p className="text-indigo-900 font-black uppercase text-[10px]">Sukces odczytu AI!</p>
                                                <p className="font-medium text-indigo-700 mt-0.5 leading-relaxed">Dane z załączników zostały automatycznie wczytane. Zweryfikuj ich poprawność przed kliknięciem Zapisz.</p>
                                            </div>
                                        </div>)}

                                    <form id="newRepairForm" onSubmit={handleSaveRepair} className="space-y-4">
                                        <div>
                                            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Data naprawy / FV</label>
                                            <input type="date" required value={repairForm.date} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { date: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-purple-500"/>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Stan Licznika (km)</label>
                                                <input type="number" required min="0" value={repairForm.mileage !== undefined && repairForm.mileage !== null ? repairForm.mileage : ""} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { mileage: e.target.value === "" ? 0 : Number(e.target.value) })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-purple-500"/>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Koszt Netto (PLN)</label>
                                                <input type="number" step="0.01" required value={repairForm.cost !== undefined && repairForm.cost !== null ? repairForm.cost : ""} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { cost: e.target.value === "" ? 0 : Number(e.target.value) })); }} className="w-full p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg font-black outline-none focus:border-red-500"/>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Numer Faktury</label>
                                                <input type="text" placeholder="np. FV 123/2026" value={repairForm.accountingNumber || ""} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { accountingNumber: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-purple-500"/>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Warsztat</label>
                                                <input type="text" placeholder="np. Auto-Serwis Jan" value={repairForm.location || ""} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { location: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-purple-500"/>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Typ Usterki (Kategoria)</label>
                                            <select required value={repairForm.category} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { category: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-purple-500">
                                                <option value="" disabled>Wybierz typ naprawy...</option>
                                                <option value="Mechaniczna">Mechaniczna (Skrzynia, Sprzęgło, Ogólne)</option>
                                                <option value="Silnik">Silnik (Rozrząd, Wydech, Turbina, DPF)</option>
                                                <option value="Układ hamulcowy">Układ hamulcowy (Klocki, Tarcze, Płyn)</option>
                                                <option value="Zawieszenie i Układ kierowniczy">Zawieszenie i Układ kierowniczy (Amortyzatory, Zbieżność)</option>
                                                <option value="Elektryczna i Elektronika">Elektryczna i Elektronika (Czujniki, Diagnostyka, Wiązki)</option>
                                                <option value="Klimatyzacja">Klimatyzacja (Serwis, Nabijanie, Kompresor)</option>
                                                <option value="Opony i Wulkanizacja">Opony i Wulkanizacja (Zakup, Wymiana, Wyważanie)</option>
                                                <option value="Akumulatory">Akumulatory (Zakup, Alternator, Rozruch)</option>
                                                <option value="Eksploatacyjna (Oleje / Filtry / Płyny)">Eksploatacyjna (Oleje / Filtry / Płyny)</option>
                                                <option value="Blacharsko-Lakiernicza">Blacharsko-Lakiernicza (Blacharka, Szyby, Lakierowanie)</option>
                                                <option value="Przeglądy i Badania">Przeglądy i Badania (Rejestracyjne, Tachograf)</option>
                                                <option value="Inne">Inne (Wycieraczki, Towar, Płyn spryskiwaczy)</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Uwagi / Zakres prac</label>
                                            <textarea rows={3} placeholder="Co dokładnie zostało zrobione..." value={repairForm.comments || ""} onChange={function (e) { return setRepairForm(__assign(__assign({}, repairForm), { comments: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-medium outline-none focus:border-purple-500 resize-none"></textarea>
                                        </div>

                                        {/* PODGLĄD CZĘŚCI WYKRYTYCH PRZEZ AI W FORMULARZU */}
                                        {repairForm.partsList && repairForm.partsList.length > 0 && (<div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                                                <label className="block text-[9px] font-black text-slate-500 uppercase mb-2">⚙️ Wykryte części i usługi ({repairForm.partsList.length})</label>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {repairForm.partsList.map(function (part, index) { return (<span key={index} className="bg-white border text-[10px] font-bold text-slate-600 px-2 py-0.5 rounded-full shadow-sm">
                                                            {part}
                                                        </span>); })}
                                                </div>
                                            </div>)}

                                        <div onPaste={handleClipboardPaste} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 focus-within:border-purple-300 transition-colors">
                                            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Załączniki (Skany / Zdjęcia)</label>
                                            <p className="text-[10px] text-slate-400 mb-3">Wybierz pliki z dysku lub **kliknij tu i wklej zrzut ekranu (Ctrl+V)**.</p>

                                            <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={function (e) {
                if (e.target.files) {
                    setInvoiceFiles(function (prev) { return __spreadArray(__spreadArray([], prev, true), Array.from(e.target.files), true); });
                }
            }} className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer mb-3"/>

                                            {/* LISTA PODGLĄDU ZAŁĄCZONYCH PLIKÓW / SCREENSHOTÓW */}
                                            {invoiceFiles.length > 0 && (<div className="space-y-1.5 mb-3">
                                                    {invoiceFiles.map(function (file, index) { return (<div key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border text-xs shadow-sm">
                                                            <span className="truncate pr-2 font-semibold text-slate-700">📄 {file.name}</span>
                                                            <button type="button" onClick={function () { return setInvoiceFiles(function (prev) { return prev.filter(function (_, i) { return i !== index; }); }); }} className="text-red-500 font-bold hover:text-red-700 px-1">
                                                                &times;
                                                            </button>
                                                        </div>); })}
                                                </div>)}

                                            {/* PRZYCISK ANALIZY AI */}
                                            {invoiceFiles.length > 0 && (<button type="button" onClick={handleParseInvoiceWithAI} disabled={isAiParsing} className="w-full bg-indigo-100 hover:bg-indigo-200 text-indigo-800 border border-indigo-300 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50">
                                                    {isAiParsing ? (<span className="animate-pulse">🤖 Czytanie z {invoiceFiles.length} plików...</span>) : (<span>✨ Odczytaj dane z faktur (AI)</span>)}
                                                </button>)}
                                        </div>
                                    </form>
                                </div>
                                <div className="p-4 border-t bg-slate-50">
                                    <button type="submit" form="newRepairForm" disabled={isSubmitting || !canManage} className="w-full py-4 bg-purple-600 hover:bg-purple-700 text-white font-black rounded-xl shadow-md disabled:bg-slate-300 transition">
                                        {isSubmitting ? "Wgrywanie do bazy..." : "ZAPISZ NAPRAWĘ"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>)}

            {/* MODAL: DODAJ / EDYTUJ POJAZD */}
            {isVehicleModalOpen && (<div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-fade-in border-t-8 border-blue-600">
                        <div className="p-6 bg-slate-50 border-b flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-black text-slate-800">{isEditing ? "Edytuj Pojazd" : "Dodaj Nowy Pojazd"}</h2>
                                <p className="text-xs text-slate-500 mt-1">Uzupełnij metrykę pojazdu firmowego.</p>
                            </div>
                            <button onClick={function () { return setIsVehicleModalOpen(false); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <form onSubmit={handleSaveVehicle} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Marka</label>
                                    <input type="text" required value={vehicleForm.brand || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { brand: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Model</label>
                                    <input type="text" required value={vehicleForm.model || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { model: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Numer Rejestracyjny</label>
                                    <input type="text" required value={vehicleForm.registration || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { registration: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-mono font-bold uppercase outline-none focus:border-blue-500"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Rok produkcji</label>
                                    <input type="number" required min="1990" max="2100" value={vehicleForm.year || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { year: Number(e.target.value) })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4 p-4 bg-blue-50 border border-blue-100 rounded-xl">
                                <div>
                                    <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">Posiada opony letnie?</label>
                                    <select value={vehicleForm.summerTires} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { summerTires: e.target.value })); }} className="w-full p-2 border border-blue-200 rounded-lg text-sm font-bold bg-white">
                                        <option value="Tak">Tak</option>
                                        <option value="Nie">Nie</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">Posiada opony zimowe?</label>
                                    <select value={vehicleForm.winterTires} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { winterTires: e.target.value })); }} className="w-full p-2 border border-blue-200 rounded-lg text-sm font-bold bg-white">
                                        <option value="Tak">Tak</option>
                                        <option value="Nie">Nie</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">Aktualnie założone</label>
                                    <select value={vehicleForm.currentTires} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { currentTires: e.target.value })); }} className="w-full p-2 border border-blue-400 rounded-lg text-sm font-black bg-white text-blue-800 shadow-sm outline-none">
                                        <option value="Letnie">☀️ Letnie</option>
                                        <option value="Zimowe">❄️ Zimowe</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Ważność przeglądu</label>
                                    <input type="date" required value={vehicleForm.inspectionDate || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { inspectionDate: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">Data dodania do systemu</label>
                                    <input type="date" required value={vehicleForm.dateAdded || ""} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { dateAdded: e.target.value })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-500 uppercase mb-1">Początkowy stan licznika (km)</label>
                                <input type="number" required min="0" value={vehicleForm.initialMileage || 0} onChange={function (e) { return setVehicleForm(__assign(__assign({}, vehicleForm), { initialMileage: Number(e.target.value) })); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-bold outline-none focus:border-blue-500"/>
                            </div>

                            <div className="flex gap-3 pt-4 border-t mt-6">
                                <button type="button" onClick={function () { return setIsVehicleModalOpen(false); }} className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition w-1/3">
                                    Anuluj
                                </button>
                                <button type="submit" disabled={isSubmitting} className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md transition w-2/3 disabled:opacity-50">
                                    {isSubmitting ? "Zapisywanie..." : "Zapisz Pojazd w Bazie"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>)}

            {/* MODAL: IMPORTER Z EXCELA (CSV) */}
            {isImportModalOpen && (<div className="fixed inset-0 bg-black/60 z-[80] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden animate-fade-in border-t-8 border-emerald-600">
                        <div className="p-6 bg-slate-50 border-b flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-black text-slate-800">📥 Masowy Importer z Excela / Google Sheets (CSV)</h2>
                                <p className="text-xs text-slate-500 mt-1">Szybka migracja danych floty ze starego systemu.</p>
                            </div>
                            <button onClick={function () { return setIsImportModalOpen(false); }} className="text-3xl text-slate-400 hover:text-slate-900 leading-none">&times;</button>
                        </div>

                        <div className="p-6 space-y-5">
                            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs p-4 rounded-xl leading-relaxed">
                                <span className="font-black">Jak zaimportować dane:</span>
                                <ol className="list-decimal pl-4 mt-1.5 space-y-1">
                                    <li>Wejdź w swój Arkusz Google.</li>
                                    <li>Wybierz <span className="font-bold">Plik ➔ Pobierz ➔ Wartości rozdzielane przecinkami (.csv)</span> - osobno dla zakładki <strong>Pojazdy</strong> i <strong>Naprawy</strong>.</li>
                                    <li>Otwórz pobrany plik CSV za pomocą zwykłego Notatnika (lub TextEdit), skopiuj całą zawartość i wklej w odpowiednie pola poniżej.</li>
                                </ol>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">1. Dane z zakładki POJAZDY (CSV)</label>
                                    <textarea rows={8} placeholder="ID POJAZDU,MARKA,MODEL,ROK,REJESTRACJA..." value={vehiclesCsv} onChange={function (e) { return setVehiclesCsv(e.target.value); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-mono text-[10px] outline-none focus:border-emerald-500 resize-none"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase mb-1">2. Dane z zakładki NAPRAWY (CSV)</label>
                                    <textarea rows={8} placeholder="ID NAPRAWY,ID POJAZDU,DATA NAPRAWY,KOSZT,NR KSIĘGOWY..." value={repairsCsv} onChange={function (e) { return setRepairsCsv(e.target.value); }} className="w-full p-2.5 bg-slate-50 border rounded-lg font-mono text-[10px] outline-none focus:border-emerald-500 resize-none"/>
                                </div>
                            </div>

                            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl mt-4">
                                <label className="block text-xs font-black text-blue-800 uppercase mb-2">3. Masowy Import Skanów Faktur (Po wgraniu CSV)</label>
                                <p className="text-[10px] text-blue-600 mb-3">Zaznacz na dysku wszystkie pliki typu <b>"Naprawa_X.pdf"</b>. System sam przypisze je do odpowiednich napraw w bazie.</p>

                                {isBulkUploading ? (<div className="bg-blue-600 text-white font-bold p-3 rounded-lg text-center animate-pulse text-xs">
                                        {bulkUploadProgress}
                                    </div>) : (<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={handleBulkUploadInvoices} className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"/>)}
                            </div>

                            {/* KROK 4: MASOWY AUTOMAT UZUPEŁNIANIA DANYCH AI (MIGRACJA) */}
                            <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl mt-4 space-y-3">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <label className="block text-xs font-black text-purple-800 uppercase">4. Inteligentne Uzupełnianie Bazy przez AI</label>
                                        <p className="text-[10px] text-purple-600 font-bold">Zaktualizuj opisy prac, części oraz poprawny typ usterki na podstawie wgranych wcześniej skanów faktur PDF.</p>
                                    </div>
                                    {!isProcessingEnrich && (<button type="button" onClick={handleStartEnrichment} className="bg-purple-600 hover:bg-purple-700 text-white font-black text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-lg shadow-sm transition">
                                            Uruchom Automat AI
                                        </button>)}
                                </div>

                                {isProcessingEnrich && (<div className="space-y-1 animate-pulse">
                                        <div className="flex justify-between text-[10px] font-bold text-purple-800">
                                            <span>Trwa analiza faktur przez Gemini 3...</span>
                                            <span>{enrichIndex} / {enrichTotal}</span>
                                        </div>
                                        <div className="w-full bg-purple-100 h-2 rounded-full overflow-hidden">
                                            <div className="bg-purple-600 h-full transition-all duration-300 rounded-full" style={{ width: "".concat(enrichTotal > 0 ? (enrichIndex / enrichTotal) * 100 : 0, "%") }}></div>
                                        </div>
                                    </div>)}

                                {enrichLogs.length > 0 && (<div className="bg-slate-900 text-slate-200 p-3 rounded-xl font-mono text-[10px] h-32 overflow-y-auto space-y-1 shadow-inner border border-slate-800">
                                        {enrichLogs.map(function (log, idx) { return (<div key={idx} className={log.includes("❌") ? "text-red-400" : log.includes("✅") ? "text-emerald-400" : ""}>
                                                {log}
                                            </div>); })}
                                    </div>)}
                            </div>

                            <div className="flex gap-3 pt-4 border-t">
                                <button type="button" onClick={function () { return setIsImportModalOpen(false); }} className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition w-1/3">
                                    Anuluj
                                </button>
                                <button onClick={handleImportCSV} disabled={isSubmitting || !vehiclesCsv.trim()} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md transition w-2/3 disabled:opacity-50">
                                    {isSubmitting ? "Przetwarzanie..." : "Rozpocznij Masowy Import"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>)}
        </div>);
}
